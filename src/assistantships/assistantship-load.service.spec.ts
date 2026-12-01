import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Prisma,
  type AssistantshipApplicationStatus,
  type AssistantshipLoadConfirmation,
} from '@prisma/client';
import {
  NotificationRejectedError,
  type NotificationsService,
} from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { AssistantshipLoadService } from './assistantship-load.service';

const scope = { studentId: 'student-1', semesterId: 'semester-1' };
const recipient = 'student@example.test';

function assistantship(id: string, minutes: number, rate: number) {
  return {
    id,
    semesterId: scope.semesterId,
    teachingAssignmentId: `assignment-${id}`,
    startsOn: new Date('2026-03-30'),
    endsOn: new Date('2026-04-06'),
    tariffRateClp: new Prisma.Decimal(rate),
    tariffBasis: 'SCHEDULED_HOURLY' as const,
    tariffReferenceMonthlyHours: null,
    course: { name: `Course ${id}` },
    teachingAssignment: { nrc: id },
    schedules: [
      { weekday: 1, startsAtMinute: 540, endsAtMinute: 540 + minutes },
    ],
  };
}

type Application = {
  studentId: string | null;
  studentEmail?: string;
  semesterId: string | null;
  teachingAssignmentId: string | null;
  status: AssistantshipApplicationStatus;
  assistantship: ReturnType<typeof assistantship> | null;
};

function application(
  status: AssistantshipApplicationStatus,
  entry: Application['assistantship'],
): Application {
  return {
    ...scope,
    status,
    teachingAssignmentId: entry?.teachingAssignmentId ?? null,
    assistantship: entry,
  };
}

function createFixture(...applications: Application[]) {
  let confirmation: AssistantshipLoadConfirmation | null = null;
  const findApplications = jest.fn(
    ({ where }: { where: Prisma.AssistantshipApplicationWhereInput }) =>
      Promise.resolve(
        applications.filter(
          ({ status, studentId, semesterId }) =>
            studentId === where.studentId &&
            (where.status === status ||
              (typeof where.status === 'object' &&
                Array.isArray(where.status.in) &&
                where.status.in.includes(status))) &&
            where.OR?.some(
              (condition) =>
                condition.semesterId === semesterId &&
                (condition.status === undefined || condition.status === status),
            ),
        ),
      ),
  );
  const create = jest.fn(
    ({
      data,
    }: {
      data: Pick<
        AssistantshipLoadConfirmation,
        | 'studentId'
        | 'semesterId'
        | 'confirmedById'
        | 'confirmedAt'
        | 'snapshot'
      >;
    }) => {
      confirmation = {
        ...data,
        id: 'confirmation-1',
        sendState: 'READY',
        sendAttemptAt: null,
        sentAt: null,
      };
      return Promise.resolve(confirmation);
    },
  );
  const updateMany = jest.fn(
    ({
      where,
      data,
    }: {
      where: Pick<AssistantshipLoadConfirmation, 'id' | 'sendState'>;
      data: Partial<AssistantshipLoadConfirmation>;
    }) => {
      if (
        confirmation?.id !== where.id ||
        confirmation.sendState !== where.sendState
      )
        return Promise.resolve({ count: 0 });
      confirmation = { ...confirmation, ...data };
      return Promise.resolve({ count: 1 });
    },
  );
  const update = jest.fn(
    ({ data }: { data: Partial<AssistantshipLoadConfirmation> }) => {
      if (!confirmation) throw new Error('The load has not been confirmed');
      confirmation = { ...confirmation, ...data };
      return Promise.resolve(confirmation);
    },
  );
  const findDirect = jest.fn(() =>
    Promise.resolve(
      applications
        .filter((item) => item.status !== 'REJECTED')
        .map((item) => item.assistantship)
        .filter((entry): entry is NonNullable<Application['assistantship']> =>
          Boolean(entry),
        ),
    ),
  );
  const prisma = {
    academicSemester: {
      findUnique: jest.fn().mockResolvedValue({ name: '2026-1' }),
    },
    student: { findUnique: jest.fn().mockResolvedValue({ email: recipient }) },
    assistantshipApplication: { findMany: findApplications },
    assistantship: { findMany: findDirect },
    assistantshipLoadConfirmation: {
      findUnique: jest.fn(() => Promise.resolve(confirmation)),
      create,
      updateMany,
      update,
    },
    $transaction: jest.fn((work: (tx: unknown) => Promise<unknown>) =>
      work(prisma),
    ),
  };
  const send = jest.fn().mockResolvedValue(undefined);
  const service = new AssistantshipLoadService(
    prisma as unknown as PrismaService,
    { send } as unknown as NotificationsService,
    new ConfigService({ ASSISTANTSHIP_LOAD_REPLY_TO: 'staff@example.test' }),
  );
  return { service, applications, findApplications, findDirect, create, send };
}

describe('Student assistantship load', () => {
  const approved = () =>
    application('APPROVED', assistantship('10101', 60, 1000));

  it('estimates each approved assignment by month and excludes the rejected applications', async () => {
    const { service, findApplications } = createFixture(
      approved(),
      application('APPROVED', assistantship('10102', 90, 2000)),
      application('REJECTED', assistantship('10103', 60, 1000)),
    );

    await expect(service.preview(scope)).resolves.toMatchObject({
      state: 'READY',
      rows: [
        {
          course: 'Course 10101',
          months: [
            { month: '2026-03', scheduledMinutes: 60, amountClp: 1000 },
            { month: '2026-04', scheduledMinutes: 60, amountClp: 1000 },
          ],
          totalAmountClp: 2000,
        },
        {
          course: 'Course 10102',
          months: [
            { month: '2026-03', scheduledMinutes: 90, amountClp: 3000 },
            { month: '2026-04', scheduledMinutes: 90, amountClp: 3000 },
          ],
          totalAmountClp: 6000,
        },
      ],
      totalAmountClp: 8000,
      pendingCount: 0,
      incompleteCount: 0,
      hasRecipient: true,
    });
    expect(findApplications).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          studentId: scope.studentId,
          OR: [
            { semesterId: scope.semesterId },
            { semesterId: null, status: 'PENDING' },
          ],
          status: { in: ['PENDING', 'APPROVED'] },
        },
      }),
    );
  });

  it('blocks confirmation while an application identified only by its subject is unresolved', async () => {
    const { service, create } = createFixture(approved(), {
      ...application('PENDING', null),
      semesterId: null,
    });
    const preview = await service.preview(scope);
    expect(preview).toMatchObject({ state: 'PENDING', pendingCount: 1 });
    await expect(
      service.confirm(scope, 'coordinator-1', preview.revision),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(create).not.toHaveBeenCalled();
  });

  it('waits for a pending application submitted before the student record was linked', async () => {
    const { service } = createFixture(approved(), {
      ...application('PENDING', null),
      studentId: null,
      studentEmail: recipient.toUpperCase(),
    });
    await expect(service.preview(scope)).resolves.toMatchObject({
      state: 'PENDING',
      pendingCount: 1,
    });
  });

  it('requires explicit confirmation and sends the consolidated email only once', async () => {
    const { service, send, create } = createFixture(
      approved(),
      application('APPROVED', assistantship('10102', 90, 2000)),
    );
    const { revision } = await service.preview(scope);
    await expect(service.send(scope, revision)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      service.confirm(scope, 'coordinator-1', revision),
    ).resolves.toMatchObject({ state: 'CONFIRMED' });
    expect(send).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith({
      data: {
        ...scope,
        confirmedById: 'coordinator-1',
        confirmedAt: expect.any(Date),
        snapshot: expect.objectContaining({ revision, totalAmountClp: 8000 }),
      },
    });

    await expect(service.send(scope, revision)).resolves.toMatchObject({
      state: 'SENT',
      sentAt: expect.any(Date),
    });
    await expect(service.send(scope, revision)).resolves.toMatchObject({
      state: 'SENT',
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: recipient,
        replyTo: 'staff@example.test',
        text: expect.stringMatching(/Course 10101[\s\S]+Course 10102/),
      }),
      'assistantship-load/confirmation-1',
    );
  });

  it('requires the coordinator to review a changed schedule again before sending', async () => {
    const { service, applications, send } = createFixture(approved());
    const { revision } = await service.preview(scope);
    await service.confirm(scope, 'coordinator-1', revision);
    applications[0] = application(
      'APPROVED',
      assistantship('10101', 120, 1000),
    );

    const updated = await service.preview(scope);
    expect(updated).toMatchObject({ state: 'STALE', totalAmountClp: 4000 });
    expect(updated.revision).not.toBe(revision);
    await expect(service.send(scope, revision)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.send(scope, updated.revision)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('allows a retry after a definite rejection and keeps the same provider key', async () => {
    const { service, send } = createFixture(approved());
    send.mockRejectedValueOnce(new NotificationRejectedError('rejection'));
    const { revision } = await service.preview(scope);
    await service.confirm(scope, 'coordinator-1', revision);

    await expect(service.send(scope, revision)).resolves.toMatchObject({
      state: 'FAILED',
    });
    await expect(service.send(scope, revision)).resolves.toMatchObject({
      state: 'SENT',
    });
    expect(send).toHaveBeenCalledTimes(2);
    for (const attempt of [1, 2])
      expect(send).toHaveBeenNthCalledWith(
        attempt,
        expect.any(Object),
        'assistantship-load/confirmation-1',
      );
  });

  it('blocks repeat sends if the provider outcome is uncertain', async () => {
    const { service, send } = createFixture(approved());
    send.mockRejectedValueOnce(new Error('timeout'));
    const { revision } = await service.preview(scope);
    await service.confirm(scope, 'coordinator-1', revision);

    await expect(service.send(scope, revision)).resolves.toMatchObject({
      state: 'UNKNOWN',
    });
    await expect(service.send(scope, revision)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('includes manually registered assistantships in the consolidated load and email', async () => {
    const { service, findDirect, send } = createFixture();
    findDirect.mockResolvedValue([
      assistantship('20101', 60, 1000),
      assistantship('20102', 90, 2000),
    ]);

    const preview = await service.preview(scope);
    expect(preview).toMatchObject({
      state: 'READY',
      totalAmountClp: 8000,
    });
    expect(preview.rows).toHaveLength(2);

    await service.confirm(scope, 'coordinator-1', preview.revision);
    await expect(service.send(scope, preview.revision)).resolves.toMatchObject({
      state: 'SENT',
    });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: recipient,
        text: expect.stringContaining('Course 20101'),
      }),
      'assistantship-load/confirmation-1',
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('Course 20102'),
      }),
      'assistantship-load/confirmation-1',
    );
  });
});
