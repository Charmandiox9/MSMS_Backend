import { createHash } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isEmail } from 'class-validator';
import { estimateScheduledAssistantshipPayment } from './assistantship-payment-calculator';

const applicationSelect = {
  teachingAssignmentId: true,
  status: true,
  assistantship: {
    select: {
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
    },
  },
} satisfies Prisma.AssistantshipApplicationSelect;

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

function paymentRow(
  application: Application,
  semesterId: string,
): AssistantshipLoadRow | null {
  const entry = application.assistantship;
  if (
    !entry?.endsOn ||
    entry.semesterId !== semesterId ||
    !application.teachingAssignmentId ||
    application.teachingAssignmentId !== entry.teachingAssignmentId
  )
    return null;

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

export async function buildAssistantshipLoad(
  prisma: Prisma.TransactionClient,
  scope: AssistantshipLoadScope,
) {
  const [semester, student, applications, unlinked] = await Promise.all([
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
  ]);
  if (!semester || !student)
    throw new NotFoundException('No se encontró el estudiante o el semestre');

  const approvals = applications.filter(({ status }) => status === 'APPROVED');
  const rows = approvals.flatMap((application) => {
    const row = paymentRow(application, scope.semesterId);
    return row ? [row] : [];
  });
  const studentEmail = student.email?.trim().toLowerCase() ?? '';
  const email = isEmail(studentEmail) ? studentEmail : null;
  const unlinkedPending = email
    ? unlinked.filter(
        (item) => item.studentEmail.trim().toLowerCase() === email,
      ).length
    : 0;
  const pendingCount = applications.length - approvals.length + unlinkedPending;
  const incompleteCount = approvals.length - rows.length;
  const totalAmountClp = rows.reduce((sum, row) => sum + row.totalAmountClp, 0);
  const snapshot = { semesterName: semester.name, rows, totalAmountClp };
  const revision = createHash('sha256')
    .update(JSON.stringify([scope, snapshot, email]))
    .digest('hex');
  const readiness = pendingCount
    ? 'PENDING'
    : approvals.length === 0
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
