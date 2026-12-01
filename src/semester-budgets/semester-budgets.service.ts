import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSemesterBudgetDto } from './semester-budgets.dto';
import { SemesterBudgetCategoryCode } from '@prisma/client';
import { calculateHourlyPayment } from '../academic/hourly-payment-calculator';
import {
  estimateScheduledAssistantshipPayment,
  legacyAssistantshipAmount,
  usesScheduledAssistantshipTariff,
} from '../assistantships/assistantship-payment-calculator';

const inferredCategoryCode = (
  name: string,
): SemesterBudgetCategoryCode | undefined => {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (normalized === 'ayudantias' || normalized === 'assistantships')
    return SemesterBudgetCategoryCode.ASSISTANTSHIPS;
  if (normalized === 'profesores por hora' || normalized === 'hourly teachers')
    return SemesterBudgetCategoryCode.HOURLY_TEACHERS;
  return undefined;
};

function findCategoryAllocation<
  T extends { name: string; code: SemesterBudgetCategoryCode | null },
>(allocations: T[], code: SemesterBudgetCategoryCode) {
  return (
    allocations.find((item) => item.code === code) ??
    allocations.find(
      (item) => item.code === null && inferredCategoryCode(item.name) === code,
    )
  );
}

const BUDGET_INCLUDE = {
  allocations: { orderBy: { name: 'asc' as const } },
  thresholds: {
    orderBy: { percentage: 'asc' as const },
    include: { recipientRoles: { include: { role: true } } },
  },
};

const MILLISECONDS_PER_DAY = 86_400_000;

const assistantshipBudgetFields = {
  weeklyHours: true,
  tariffBasis: true,
  tariffRateClp: true,
  tariffReferenceMonthlyHours: true,
  startsOn: true,
  endsOn: true,
  schedules: {
    select: { weekday: true, startsAtMinute: true, endsAtMinute: true },
  },
} as const;

const hourlyContractBudgetFields = {
  hourlyRateClp: true,
  directHours: true,
  startsOn: true,
  endsOn: true,
} as const;

@Injectable()
export class SemesterBudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(semesterId: string) {
    const semester = await this.prisma.academicSemester.findUnique({
      where: { id: semesterId },
      include: { budget: { include: BUDGET_INCLUDE } },
    });
    if (!semester) throw new NotFoundException('Semestre no encontrado');
    const roles = await this.prisma.role.findMany({ orderBy: { name: 'asc' } });
    const budget = semester.budget;
    return {
      semesterId,
      semesterName: semester.name,
      totalAmountClp: budget?.totalAmountClp.toNumber() ?? 0,
      allocations:
        budget?.allocations.map((item) => ({
          ...item,
          code: item.code ?? inferredCategoryCode(item.name) ?? null,
          amountClp: item.amountClp.toNumber(),
        })) ?? [],
      thresholds:
        budget?.thresholds.map((item) => ({
          id: item.id,
          percentage: item.percentage,
          roleCodes: item.recipientRoles.map(({ role }) => role.code),
        })) ?? [],
      roleOptions: roles.map(({ code, name }) => ({ code, name })),
    };
  }

  async update(semesterId: string, dto: UpdateSemesterBudgetDto) {
    if (
      dto.allocations.some(
        ({ code, name }) => code === null && inferredCategoryCode(name),
      )
    ) {
      throw new BadRequestException(
        'Para dejar una categoría sin vínculo, usa un nombre distinto de Ayudantías o Profesores por hora',
      );
    }
    const allocations = dto.allocations.map((item) => ({
      ...item,
      code: item.code ?? inferredCategoryCode(item.name),
    }));
    const names = allocations.map(({ name }) =>
      name.trim().toLocaleLowerCase(),
    );
    const categoryCodes = allocations.flatMap(({ code }) =>
      code ? [code] : [],
    );
    const percentages = dto.thresholds.map(({ percentage }) => percentage);
    if (new Set(names).size !== names.length)
      throw new BadRequestException(
        'Los nombres de categorías deben ser únicos',
      );
    if (new Set(categoryCodes).size !== categoryCodes.length)
      throw new BadRequestException(
        'Cada categoría presupuestaria solo puede aparecer una vez',
      );
    if (new Set(percentages).size !== percentages.length)
      throw new BadRequestException('Los umbrales deben ser únicos');
    const allocated = dto.allocations.reduce(
      (sum, item) => sum + item.amountClp,
      0,
    );
    if (allocated > dto.totalAmountClp)
      throw new BadRequestException(
        'Las asignaciones superan el presupuesto total',
      );

    const roleCodes = [
      ...new Set(dto.thresholds.flatMap(({ roleCodes: codes }) => codes)),
    ];
    const [semester, roles] = await Promise.all([
      this.prisma.academicSemester.findUnique({
        where: { id: semesterId },
        select: { id: true },
      }),
      this.prisma.role.findMany({
        where: { code: { in: roleCodes } },
        select: { id: true, code: true },
      }),
    ]);
    if (!semester) throw new NotFoundException('Semestre no encontrado');
    if (roles.length !== roleCodes.length)
      throw new BadRequestException('Uno o más roles no existen');
    const roleIds = new Map(roles.map((role) => [role.code, role.id]));

    await this.prisma.$transaction(async (tx) => {
      const budget = await tx.semesterBudget.upsert({
        where: { semesterId },
        create: {
          semesterId,
          totalAmountClp: new Prisma.Decimal(dto.totalAmountClp),
        },
        update: { totalAmountClp: new Prisma.Decimal(dto.totalAmountClp) },
      });
      await tx.semesterBudgetAllocation.deleteMany({
        where: { budgetId: budget.id },
      });
      await tx.semesterBudgetThreshold.deleteMany({
        where: { budgetId: budget.id },
      });
      await tx.semesterBudgetAllocation.createMany({
        data: allocations.map(({ name, amountClp, code }) => ({
          budgetId: budget.id,
          name: name.trim(),
          amountClp: new Prisma.Decimal(amountClp),
          code,
        })),
      });
      for (const threshold of dto.thresholds) {
        await tx.semesterBudgetThreshold.create({
          data: {
            budgetId: budget.id,
            percentage: threshold.percentage,
            recipientRoles: {
              create: threshold.roleCodes.map((code) => ({
                roleId: roleIds.get(code)!,
              })),
            },
          },
        });
      }
    });
    return this.get(semesterId);
  }

  async alerts(userRoles: string[]) {
    const semesters = await this.prisma.academicSemester.findMany({
      where: { isActive: true, budget: { isNot: null } },
      include: { budget: { include: BUDGET_INCLUDE } },
    });
    return semesters.flatMap((semester) => {
      const budget = semester.budget;
      if (!budget || budget.totalAmountClp.isZero()) return [];
      const allocatedAmountClp = budget.allocations.reduce(
        (sum, item) => sum + item.amountClp.toNumber(),
        0,
      );
      const currentPercentage = Math.floor(
        (allocatedAmountClp / budget.totalAmountClp.toNumber()) * 100,
      );
      const reached = budget.thresholds.filter(
        (threshold) =>
          threshold.percentage <= currentPercentage &&
          threshold.recipientRoles.some(({ role }) =>
            userRoles.includes(role.code),
          ),
      );
      const threshold = reached.sort((a, b) => b.percentage - a.percentage)[0];
      return threshold
        ? [
            {
              semesterId: semester.id,
              semesterName: semester.name,
              totalAmountClp: budget.totalAmountClp.toNumber(),
              allocatedAmountClp,
              currentPercentage,
              thresholdPercentage: threshold.percentage,
            },
          ]
        : [];
    });
  }

  async assistantshipSummary(semesterId: string) {
    const semester = await this.prisma.academicSemester.findUnique({
      where: { id: semesterId },
      include: { budget: { include: { allocations: true } } },
    });
    if (!semester) throw new NotFoundException('Semestre no encontrado');
    const allocation = findCategoryAllocation(
      semester.budget?.allocations ?? [],
      SemesterBudgetCategoryCode.ASSISTANTSHIPS,
    );
    const records = await this.prisma.assistantship.findMany({
      where: { semesterId },
      select: assistantshipBudgetFields,
    });
    let unpricedCount = 0;
    const occupied = records.reduce((sum, record) => {
      if (usesScheduledAssistantshipTariff(record.tariffBasis)) {
        const payment = estimateScheduledAssistantshipPayment(
          record,
          semester.endsOn,
        );
        if (payment) return sum.add(payment.totalAmountClp);
      } else if (record.weeklyHours && record.tariffRateClp) {
        return sum.add(
          legacyAssistantshipAmount(
            record.tariffRateClp,
            record.weeklyHours,
            record.startsOn,
            record.endsOn ?? semester.endsOn,
          ),
        );
      }
      unpricedCount++;
      return sum;
    }, new Prisma.Decimal(0));
    const allocatedAmountClp = allocation?.amountClp ?? new Prisma.Decimal(0);
    const occupiedAmountClp = occupied.toDecimalPlaces(
      0,
      Prisma.Decimal.ROUND_HALF_UP,
    );
    return {
      semesterId,
      semesterName: semester.name,
      allocatedAmountClp: allocatedAmountClp.toNumber(),
      occupiedAmountClp: occupiedAmountClp.toNumber(),
      percentage: allocatedAmountClp.isZero()
        ? 0
        : occupied
            .div(allocatedAmountClp)
            .mul(100)
            .toDecimalPlaces(1, Prisma.Decimal.ROUND_HALF_UP)
            .toNumber(),
      assistantships: records.length,
      unpricedCount,
    };
  }

  async hourlyTeachersSummary(semesterId: string) {
    const semester = await this.prisma.academicSemester.findUnique({
      where: { id: semesterId },
      select: { name: true, budget: { include: { allocations: true } } },
    });
    if (!semester) throw new NotFoundException('Semestre no encontrado');

    const allocation = findCategoryAllocation(
      semester.budget?.allocations ?? [],
      SemesterBudgetCategoryCode.HOURLY_TEACHERS,
    );
    const contracts = await this.prisma.hourlyTeachingContract.findMany({
      where: { semesterId },
      select: hourlyContractBudgetFields,
    });
    const estimatedClp = contracts.reduce(
      (total, contract) =>
        total + Number(calculateHourlyPayment(contract).totalAmountClp),
      0,
    );

    return {
      semesterName: semester.name,
      categoryName: allocation?.name ?? null,
      allocatedClp: allocation?.amountClp.toNumber() ?? null,
      estimatedClp,
    };
  }

  async overview() {
    const semester = await this.prisma.academicSemester.findFirst({
      where: { isActive: true },
      orderBy: { startsOn: 'desc' },
      select: {
        id: true,
        name: true,
        endsOn: true,
        budget: {
          select: {
            totalAmountClp: true,
            allocations: { orderBy: { name: 'asc' } },
          },
        },
      },
    });
    if (!semester) return { state: 'no-semester' as const };
    if (!semester.budget)
      return { state: 'no-budget' as const, semesterName: semester.name };

    const [contracts, assistantships] = await Promise.all([
      this.prisma.hourlyTeachingContract.findMany({
        where: { semesterId: semester.id },
        select: hourlyContractBudgetFields,
      }),
      this.prisma.assistantship.findMany({
        where: { semesterId: semester.id },
        select: assistantshipBudgetFields,
      }),
    ]);
    const months = new Map<
      string,
      { hourly: number; assistants: Prisma.Decimal }
    >();
    const monthAmounts = (month: string) => {
      const amounts = months.get(month) ?? {
        hourly: 0,
        assistants: new Prisma.Decimal(0),
      };
      months.set(month, amounts);
      return amounts;
    };
    for (const contract of contracts) {
      for (const month of calculateHourlyPayment(contract).months)
        monthAmounts(month.month).hourly += Number(month.amountClp);
    }

    let unpricedAssistantships = 0;
    for (const record of assistantships) {
      if (usesScheduledAssistantshipTariff(record.tariffBasis)) {
        const payment = estimateScheduledAssistantshipPayment(
          record,
          semester.endsOn,
        );
        if (payment) {
          for (const month of payment.months) {
            const amounts = monthAmounts(month.month);
            amounts.assistants = amounts.assistants.add(month.amountClp);
          }
        } else {
          unpricedAssistantships++;
        }
        continue;
      }
      const { weeklyHours, tariffRateClp, startsOn, endsOn } = record;
      if (!weeklyHours || !tariffRateClp) {
        unpricedAssistantships++;
        continue;
      }
      const end = endsOn ?? semester.endsOn;
      for (const cursor = new Date(startsOn); cursor <= end;) {
        const nextMonth = new Date(
          Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1),
        );
        const lastDay = new Date(
          Math.min(end.getTime(), nextMonth.getTime() - MILLISECONDS_PER_DAY),
        );
        const amounts = monthAmounts(cursor.toISOString().slice(0, 7));
        amounts.assistants = amounts.assistants.add(
          legacyAssistantshipAmount(
            tariffRateClp,
            weeklyHours,
            cursor,
            lastDay,
          ),
        );
        cursor.setTime(nextMonth.getTime());
      }
    }

    let assistantshipTotal = new Prisma.Decimal(0);
    let roundedAssistantshipTotal = 0;
    let hourlyTotal = 0;
    const monthly = [...months.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amounts]) => {
        const previous = roundedAssistantshipTotal;
        assistantshipTotal = assistantshipTotal.add(amounts.assistants);
        // Round the cumulative estimate so the visible monthly sums reconcile with the total.
        roundedAssistantshipTotal = assistantshipTotal
          .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
          .toNumber();
        hourlyTotal += amounts.hourly;
        return {
          month,
          hourlyClp: amounts.hourly,
          assistantshipsClp: roundedAssistantshipTotal - previous,
          accumulatedClp: hourlyTotal + roundedAssistantshipTotal,
        };
      });
    const estimatedByCategory = {
      [SemesterBudgetCategoryCode.ASSISTANTSHIPS]: roundedAssistantshipTotal,
      [SemesterBudgetCategoryCode.HOURLY_TEACHERS]: hourlyTotal,
    };
    const allocations = semester.budget.allocations.map(
      ({ id, name, code, amountClp }) => {
        const category = code ?? inferredCategoryCode(name);
        return {
          id,
          name,
          allocatedClp: amountClp.toNumber(),
          estimatedClp: category ? estimatedByCategory[category] : null,
        };
      },
    );
    const totalClp = semester.budget.totalAmountClp.toNumber();
    const allocatedClp = allocations.reduce(
      (total, item) => total + item.allocatedClp,
      0,
    );
    return {
      state: 'ready' as const,
      semesterName: semester.name,
      totalClp,
      allocatedClp,
      unallocatedClp: totalClp - allocatedClp,
      estimatedClp: hourlyTotal + roundedAssistantshipTotal,
      unpricedAssistantships,
      allocations,
      monthly,
    };
  }
}
