import { createHash } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isEmail } from 'class-validator';
import { estimateScheduledAssistantshipPayment } from './assistantship-payment-calculator';

const assistantshipSelect = {
  id: true,
  semesterId: true,
  teachingAssignmentId: true,
  startsOn: true,
  endsOn: true,
  tariffRateClp: true,
  tariffBasis: true,
  tariffReferenceMonthlyHours: true,
  course: { select: { name: true } },
  teachingAssignment: { select: { nrc: true } },
  schedules: {
    select: { weekday: true, startsAtMinute: true, endsAtMinute: true },
  },
} satisfies Prisma.AssistantshipSelect;

const applicationSelect = {
  teachingAssignmentId: true,
  status: true,
  assistantship: {
    select: assistantshipSelect,
  },
} satisfies Prisma.AssistantshipApplicationSelect;

type AssistantshipEntry = Prisma.AssistantshipGetPayload<{
  select: typeof assistantshipSelect;
}>;

type Application = Prisma.AssistantshipApplicationGetPayload<{
  select: typeof applicationSelect;
}>;

export type AssistantshipLoadRow = {
  id: string;
  course: string;
  nrc: string;
  startsOn: string;
  endsOn: string;
  months: { month: string; scheduledMinutes: number; amountClp: number }[];
  totalAmountClp: number;
};

export type AssistantshipLoadScope = {
  studentId: string;
  semesterId: string;
};

function entryPaymentRow(
  entry: AssistantshipEntry | null,
  semesterId: string,
): AssistantshipLoadRow | null {
  if (!entry?.endsOn || entry.semesterId !== semesterId) return null;

  const payment = estimateScheduledAssistantshipPayment(entry, entry.endsOn);
  if (!payment?.totalScheduledMinutes) return null;

  return {
    id: entry.id,
    course: entry.course.name,
    nrc: entry.teachingAssignment?.nrc ?? '',
    startsOn: entry.startsOn.toISOString().slice(0, 10),
    endsOn: entry.endsOn.toISOString().slice(0, 10),
    months: payment.months.map((item) => ({
      ...item,
      amountClp: Number(item.amountClp),
    })),
    totalAmountClp: Number(payment.totalAmountClp),
  };
}

function paymentRow(
  application: Application,
  semesterId: string,
): AssistantshipLoadRow | null {
  const entry = application.assistantship;
  if (
    !entry ||
    !application.teachingAssignmentId ||
    application.teachingAssignmentId !== entry.teachingAssignmentId
  )
    return null;

  return entryPaymentRow(entry, semesterId);
}

export async function buildAssistantshipLoad(
  prisma: Prisma.TransactionClient,
  scope: AssistantshipLoadScope,
) {
  const [semester, student, applications, unlinked, directAssistantships] =
    await Promise.all([
      prisma.academicSemester.findUnique({
        where: { id: scope.semesterId },
        select: { name: true },
      }),
      prisma.student.findUnique({
        where: { id: scope.studentId },
        select: { email: true },
      }),
      prisma.assistantshipApplication.findMany({
        where: {
          studentId: scope.studentId,
          OR: [
            { semesterId: scope.semesterId },
            { semesterId: null, status: 'PENDING' },
          ],
          status: { in: ['PENDING', 'APPROVED'] },
        },
        select: applicationSelect,
        orderBy: { id: 'asc' },
      }),
      prisma.assistantshipApplication.findMany({
        where: {
          studentId: null,
          status: 'PENDING',
          OR: [{ semesterId: scope.semesterId }, { semesterId: null }],
        },
        select: { studentEmail: true },
      }),
      prisma.assistantship.findMany({
        where: {
          semesterId: scope.semesterId,
          approval: { assistant: { studentId: scope.studentId } },
        },
        select: assistantshipSelect,
        orderBy: { id: 'asc' },
      }),
    ]);
  if (!semester || !student)
    throw new NotFoundException('No se encontró el estudiante o el semestre');

  const approvals = applications.filter(({ status }) => status === 'APPROVED');
  const seenAssistantshipIds = new Set<string>();
  const applicationRows = approvals.flatMap((application) => {
    const row = paymentRow(application, scope.semesterId);
    if (row) seenAssistantshipIds.add(row.id);
    return row ? [row] : [];
  });
  const manualEntries = directAssistantships.filter(
    (entry) => !seenAssistantshipIds.has(entry.id),
  );
  const manualRows = manualEntries.flatMap((entry) => {
    const row = entryPaymentRow(entry, scope.semesterId);
    return row ? [row] : [];
  });
  const rows = [...applicationRows, ...manualRows];
  const studentEmail = student.email?.trim().toLowerCase() ?? '';
  const email = isEmail(studentEmail) ? studentEmail : null;
  const unlinkedPending = email
    ? unlinked.filter(
        (item) => item.studentEmail.trim().toLowerCase() === email,
      ).length
    : 0;
  const pendingCount = applications.length - approvals.length + unlinkedPending;
  const incompleteCount =
    approvals.length -
    applicationRows.length +
    (manualEntries.length - manualRows.length);
  const totalAmountClp = rows.reduce((sum, row) => sum + row.totalAmountClp, 0);
  const snapshot = { semesterName: semester.name, rows, totalAmountClp };
  const revision = createHash('sha256')
    .update(JSON.stringify([scope, snapshot, email]))
    .digest('hex');
  const readiness = pendingCount
    ? 'PENDING'
    : approvals.length === 0 && manualEntries.length === 0
      ? 'NO_APPROVALS'
      : incompleteCount || !email
        ? 'INCOMPLETE'
        : 'READY';

  return {
    email,
    revision,
    snapshot,
    readiness,
    pendingCount,
    incompleteCount,
  } as const;
}
