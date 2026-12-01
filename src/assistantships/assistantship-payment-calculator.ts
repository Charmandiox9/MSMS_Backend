import { BadRequestException } from '@nestjs/common';
import { Prisma, type AssistantshipTariffBasis } from '@prisma/client';

export type ScheduledAssistantshipRate =
  | { basis: 'SCHEDULED_HOURLY'; amountClp: Prisma.Decimal }
  | {
      basis: 'SCHEDULED_MONTHLY_REFERENCE';
      amountClp: Prisma.Decimal;
      referenceMonthlyHours: Prisma.Decimal;
    };

interface ScheduledSession {
  weekday: number;
  startsAtMinute: number;
  endsAtMinute: number;
}

export interface AssistantshipPaymentCalculation {
  months: { month: string; scheduledMinutes: number; amountClp: string }[];
  totalScheduledMinutes: number;
  totalAmountClp: string;
}

interface AssistantshipPaymentRecord {
  tariffBasis: AssistantshipTariffBasis;
  tariffRateClp: Prisma.Decimal | null;
  tariffReferenceMonthlyHours: Prisma.Decimal | null;
  startsOn: Date;
  endsOn: Date | null;
  schedules: readonly ScheduledSession[];
}

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const DAYS_PER_WEEK = 7;
const MILLISECONDS_PER_DAY = 86_400_000;
const MAX_MONTHS = 120;

export function legacyAssistantshipAmount(
  monthlyRateClp: Prisma.Decimal,
  weeklyHours: Prisma.Decimal,
  startsOn: Date,
  endsOn: Date,
): Prisma.Decimal {
  const days = Math.max(
    0,
    Math.floor((endsOn.getTime() - startsOn.getTime()) / MILLISECONDS_PER_DAY) +
      1,
  );
  return monthlyRateClp.mul(weeklyHours).mul(days).div(30);
}

export function* legacyAssistantshipMonths(
  monthlyRateClp: Prisma.Decimal,
  weeklyHours: Prisma.Decimal,
  startsOn: Date,
  endsOn: Date,
) {
  for (const cursor = new Date(startsOn); cursor <= endsOn;) {
    const nextMonth = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1),
    );
    const lastDay = new Date(
      Math.min(endsOn.getTime(), nextMonth.getTime() - MILLISECONDS_PER_DAY),
    );
    yield {
      month: cursor.toISOString().slice(0, 7),
      lastDay,
      amountClp: legacyAssistantshipAmount(
        monthlyRateClp,
        weeklyHours,
        cursor,
        lastDay,
      ),
    };
    cursor.setTime(nextMonth.getTime());
  }
}

function utcDay(date: Date): Date {
  const day = new Date(date);
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

function minutesByWeekday(schedules: readonly ScheduledSession[]): number[] {
  if (!schedules.length)
    throw new BadRequestException('Agrega al menos un horario');

  const schedulesByStart = [...schedules].sort(
    (a, b) => a.weekday - b.weekday || a.startsAtMinute - b.startsAtMinute,
  );
  const minutes = Array<number>(DAYS_PER_WEEK).fill(0);
  let previous: ScheduledSession | undefined;
  for (const session of schedulesByStart) {
    const { weekday, startsAtMinute, endsAtMinute } = session;
    if (
      !Number.isInteger(weekday) ||
      weekday < 1 ||
      weekday > DAYS_PER_WEEK ||
      !Number.isInteger(startsAtMinute) ||
      !Number.isInteger(endsAtMinute) ||
      startsAtMinute < 0 ||
      endsAtMinute > MINUTES_PER_DAY ||
      endsAtMinute <= startsAtMinute
    )
      throw new BadRequestException('El horario de la ayudantía no es válido');
    if (previous?.weekday === weekday && previous.endsAtMinute > startsAtMinute)
      throw new BadRequestException(
        'Los horarios de la ayudantía se superponen',
      );

    minutes[weekday % DAYS_PER_WEEK] += endsAtMinute - startsAtMinute;
    previous = session;
  }
  return minutes;
}

export function calculateAssistantshipPayment(input: {
  startsOn: Date;
  endsOn: Date;
  schedules: readonly ScheduledSession[];
  rate: ScheduledAssistantshipRate;
}): AssistantshipPaymentCalculation {
  const startsOn = utcDay(input.startsOn);
  const endsOn = utcDay(input.endsOn);
  if (
    !Number.isFinite(startsOn.getTime()) ||
    !Number.isFinite(endsOn.getTime()) ||
    endsOn < startsOn
  )
    throw new BadRequestException('La vigencia de la ayudantía no es válida');

  const { rate } = input;
  const rateMinutes =
    rate.basis === 'SCHEDULED_HOURLY'
      ? new Prisma.Decimal(MINUTES_PER_HOUR)
      : rate.referenceMonthlyHours.mul(MINUTES_PER_HOUR);
  if (
    !rate.amountClp.isFinite() ||
    rate.amountClp.lte(0) ||
    !rateMinutes.isFinite() ||
    rateMinutes.lte(0)
  )
    throw new BadRequestException('La tarifa de la ayudantía no es válida');

  const weeklyMinutes = minutesByWeekday(input.schedules);
  const weekTotal = weeklyMinutes.reduce(
    (total, minutes) => total + minutes,
    0,
  );
  const months: AssistantshipPaymentCalculation['months'] = [];
  let totalScheduledMinutes = 0;
  let totalAmountClp = new Prisma.Decimal(0);
  let monthStart = new Date(startsOn);
  monthStart.setUTCDate(1);
  while (monthStart <= endsOn) {
    if (months.length >= MAX_MONTHS)
      throw new BadRequestException('La ayudantía no puede superar 120 meses');
    const nextMonth = new Date(monthStart);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const first = startsOn > monthStart ? startsOn : monthStart;
    const last = new Date(
      Math.min(endsOn.getTime(), nextMonth.getTime() - MILLISECONDS_PER_DAY),
    );
    const days = (last.getTime() - first.getTime()) / MILLISECONDS_PER_DAY + 1;
    let scheduledMinutes = Math.floor(days / DAYS_PER_WEEK) * weekTotal;
    for (let day = 0; day < days % DAYS_PER_WEEK; day++)
      scheduledMinutes +=
        weeklyMinutes[(first.getUTCDay() + day) % DAYS_PER_WEEK];

    const amountClp = rate.amountClp
      .mul(scheduledMinutes)
      .div(rateMinutes)
      .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
    months.push({
      month: monthStart.toISOString().slice(0, 7),
      scheduledMinutes,
      amountClp: amountClp.toFixed(0),
    });
    totalScheduledMinutes += scheduledMinutes;
    totalAmountClp = totalAmountClp.add(amountClp);
    monthStart = nextMonth;
  }

  return {
    months,
    totalScheduledMinutes,
    totalAmountClp: totalAmountClp.toFixed(0),
  };
}

export function usesScheduledAssistantshipTariff(
  basis: AssistantshipTariffBasis,
): basis is ScheduledAssistantshipRate['basis'] {
  return (
    basis === 'SCHEDULED_HOURLY' || basis === 'SCHEDULED_MONTHLY_REFERENCE'
  );
}

export function estimateScheduledAssistantshipPayment(
  record: AssistantshipPaymentRecord,
  semesterEndsOn: Date,
): AssistantshipPaymentCalculation | null {
  const {
    tariffBasis,
    tariffRateClp,
    tariffReferenceMonthlyHours,
    startsOn,
    endsOn,
    schedules,
  } = record;
  if (
    !usesScheduledAssistantshipTariff(tariffBasis) ||
    !tariffRateClp ||
    !schedules.length
  )
    return null;
  const period = { startsOn, endsOn: endsOn ?? semesterEndsOn, schedules };
  if (tariffBasis === 'SCHEDULED_HOURLY')
    return calculateAssistantshipPayment({
      ...period,
      rate: { basis: tariffBasis, amountClp: tariffRateClp },
    });
  if (!tariffReferenceMonthlyHours) return null;
  return calculateAssistantshipPayment({
    ...period,
    rate: {
      basis: tariffBasis,
      amountClp: tariffRateClp,
      referenceMonthlyHours: tariffReferenceMonthlyHours,
    },
  });
}
