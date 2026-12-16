import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { PiiStorageCodec } from '../privacy/pii-storage-codec';
import { testPiiCrypto } from '../privacy/pii-test-config';
import { AssistantshipApplicationsController } from './assistantship-applications.controller';
import { AssistantshipApplicationReportService } from './assistantship-application-report.service';
import {
  AssistantshipApplicationDecisionDto,
  AssistantshipApplicationSubmissionDto,
} from './assistantship-applications.dto';
import {
  AssistantshipApplicationsService,
  CertificateAccessMode,
} from './assistantship-applications.service';
import { AssistantshipsGuard } from './assistantships.guard';
import type { StorageService } from '../storage/storage.service';

const form = {
  externalResponseId: 'form:response',
  studentEmail: ' Alumna@example.test ',
  name: 'Persona de prueba',
  rut: '12.345.678-5',
  phone: '+56 9 5555 0202',
  submittedCareer: 'Programa académico',
  address: 'Dirección de prueba',
  subject: 'Asignatura de prueba',
  motivation: 'Apoyar a estudiantes.',
  ppa: '5,80',
  submittedAt: '2026-11-19T12:00:00.000Z',
};

const assignment = {
  id: 'a0123456-8e0a-4490-abc9-a19eb0d8edd1',
  semesterId: 'f0123456-8e0a-4490-abc9-a19eb0d8edd1',
  nrc: '10001',
  course: { name: 'Asignatura vinculada' },
  teacher: { id: 'teacher-1', name: 'Docente de prueba' },
};

describe('Postulaciones de ayudantía', () => {
  const app = {
    create: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  };
  const student = { findUnique: jest.fn() };
  const teachingAssignment = { findUnique: jest.fn(), findMany: jest.fn() };
  const transact = jest.fn();
  const config = new ConfigService({
    ASSISTANTSHIP_FORMS_WEBHOOK_SECRET: 'forms-secret-test',
  });
  const prisma = {
    assistantshipApplication: app,
    $transaction: transact,
    student,
    teachingAssignment,
  } as unknown as PrismaService;
  const storage = {
    requireFormsEvidence: jest.fn().mockResolvedValue('application/pdf'),
    createPresignedDownload: jest
      .fn()
      .mockResolvedValue({ downloadUrl: 'https://storage.example/cert.pdf', expiresIn: 300 }),
  };
  const service = new AssistantshipApplicationsService(
    prisma,
    storage as unknown as StorageService,
  );
  const controller = new AssistantshipApplicationsController(
    service,
    config,
    new AssistantshipApplicationReportService(prisma),
  );
  const linked = {
    id: 'student-1',
    name: 'Registro académico',
    email: 'alumna@example.test',
    career: null,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    student.findUnique.mockResolvedValue(linked);
    app.findUnique.mockResolvedValue({
      id: 'app',
      status: 'PENDING',
      teachingAssignmentId: assignment.id,
      teachingAssignment: assignment,
      studentEmail: 'alumna@example.test',
      student: null,
    });
    app.updateMany.mockResolvedValue({ count: 1 });
    teachingAssignment.findUnique.mockResolvedValue(assignment);
    teachingAssignment.findMany.mockResolvedValue([]);
  });

  it('protects the webhook and deduplicates retries with a normalized student link', async () => {
    expect(() => controller.receive('bad', form)).toThrow(
      UnauthorizedException,
    );
    expect(app.create).not.toHaveBeenCalled();
    await expect(
      controller.receive('forms-secret-test', form),
    ).resolves.toEqual({ received: true, duplicate: false });
    expect(student.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'alumna@example.test' } }),
    );
    expect(app.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          studentId: linked.id,
          submittedAt: new Date(form.submittedAt),
        }),
      }),
    );
    app.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      controller.receive('forms-secret-test', form),
    ).resolves.toMatchObject({ duplicate: true });
  });

  it.each([
    ['  ASIGNATÚRA   vinculada  ', { not: '' }],
    ['Asignatura vinculada · NRC 10001', '10001'],
    ['Asignatura vinculada (NRC: 10001)', '10001'],
    ['Asignatura vinculada - NRC 10001', '10001'],
  ] as const)('matches a unique active assignment for %s', async (subject, nrc) => {
    teachingAssignment.findMany.mockResolvedValue([assignment]);
    await service.receive({ ...form, subject });
    expect(teachingAssignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { semester: { isActive: true }, teacher: { isActive: true }, nrc },
      }),
    );
    expect(app.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        subject,
        semesterId: assignment.semesterId,
        teachingAssignmentId: assignment.id,
      }),
    }));
  });

  it.each([
    { subject: 'Asignatura vinculada', candidates: [assignment, { ...assignment, id: 'other', nrc: '2' }] },
    { subject: 'Asignatura vinculada · NRC 10001', candidates: [assignment, { ...assignment, id: 'other' }] },
    { subject: 'Otra asignatura · NRC 10001', candidates: [assignment] },
    { subject: 'Asignatura vinculada · NRC 99999', candidates: [] },
    { subject: 'Asignatura', candidates: [assignment] },
  ])('leaves ambiguous or unmatched $subject for manual review', async ({ subject, candidates }) => {
    teachingAssignment.findMany.mockResolvedValue(candidates);
    await service.receive({ ...form, subject });
    expect(app.create.mock.calls[0][0].data).not.toHaveProperty('teachingAssignmentId');
    expect(app.create.mock.calls[0][0].data).not.toHaveProperty('semesterId');
  });

  it('links incoming responses to the semester of the exact teaching assignment', async () => {
    await service.receive({ ...form, teachingAssignmentId: assignment.id });
    expect(teachingAssignment.findMany).not.toHaveBeenCalled();
    expect(app.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          semesterId: assignment.semesterId,
          teachingAssignmentId: assignment.id,
        }),
      }),
    );
  });

  it('stores a valid certificate and returns its Drive link in the guarded detail', async () => {
    const fileId = 'drive_file-id';
    const input = plainToInstance(AssistantshipApplicationSubmissionDto, {
      ...form,
      inductionCertificateFileId: fileId,
    });
    expect(await validate(input)).toEqual([]);
    await controller.receive('forms-secret-test', input);
    expect(app.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ inductionCertificateFileId: fileId }),
      }),
    );
    app.findUnique.mockResolvedValueOnce({
      id: 'app',
      student: linked,
      inductionCertificateFileId: fileId,
    });
    const detail = await controller.detail('app');
    expect(detail.inductionCertificateUrl).toBe(
      `https://drive.google.com/file/d/${fileId}/view`,
    );
    expect(detail).not.toHaveProperty('inductionCertificateFileId');
    input.inductionCertificateFileId = 'https://unexpected.test/file';
    expect(await validate(input)).toEqual([
      expect.objectContaining({ property: 'inductionCertificateFileId' }),
    ]);
  });

  it('recovers a missing certificate on retry and updates a linked assistantship', async () => {
    const fileId = 'drive_file-id';
    app.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const assistantship = { update: jest.fn() };
    const transaction = { assistantshipApplication: app, assistantship };
    transact.mockImplementation(
      (run: (client: typeof transaction) => Promise<unknown>) =>
        run(transaction),
    );
    app.findFirst.mockResolvedValueOnce({
      id: 'app',
      assistantshipId: 'assistantship-1',
    });

    const retry = { ...form, inductionCertificateFileId: fileId };
    await expect(service.receive(retry)).resolves.toEqual({
      received: true,
      duplicate: true,
    });
    expect(app.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          externalResponseId: form.externalResponseId,
          inductionCertificateKey: null,
          inductionCertificateFileId: null,
        },
      }),
    );
    expect(app.update).toHaveBeenCalledWith({
      where: { id: 'app' },
      data: { inductionCertificateFileId: fileId },
    });
    expect(assistantship.update).toHaveBeenCalledWith({
      where: { id: 'assistantship-1' },
      data: { hasInductionCertificate: true },
    });

    app.findFirst.mockResolvedValueOnce(null);
    await service.receive({
      ...retry,
      inductionCertificateFileId: 'different-id',
    });
    expect(app.update).toHaveBeenCalledTimes(1);
  });

  it('verifies and stores an S3/R2 induction certificate key and generates preview/download URLs', async () => {
    student.findUnique.mockResolvedValueOnce(linked);
    app.create.mockResolvedValueOnce({ id: 'app-s3' });
    storage.requireFormsEvidence.mockResolvedValueOnce('image/png');

    await expect(
      service.receive({
        ...form,
        inductionCertificateKey: 'uploads/cert.png',
      }),
    ).resolves.toEqual({ received: true, duplicate: false });

    expect(storage.requireFormsEvidence).toHaveBeenCalledWith(
      form.externalResponseId,
      'uploads/cert.png',
    );
    expect(app.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          inductionCertificateKey: 'uploads/cert.png',
          inductionCertificateContentType: 'image/png',
        }),
      }),
    );

    app.findUnique.mockResolvedValueOnce({
      inductionCertificateKey: 'uploads/cert.png',
      inductionCertificateContentType: 'image/png',
    });
    storage.createPresignedDownload.mockResolvedValueOnce({
      downloadUrl: 'https://storage.example/cert.pdf',
      expiresIn: 300,
    });
    await expect(
      controller.certificateUrl('f0123456-8e0a-4490-abc9-a19eb0d8edd1', CertificateAccessMode.PREVIEW),
    ).resolves.toEqual({
      downloadUrl: 'https://storage.example/cert.pdf',
      expiresIn: 300,
    });
    expect(storage.createPresignedDownload).toHaveBeenCalledWith(
      'uploads/cert.png',
      'image/png',
    );
  });

  it('rejects an unrecognized assignment without creating the application', async () => {
    teachingAssignment.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.receive({ ...form, teachingAssignmentId: assignment.id }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(app.create).not.toHaveBeenCalled();
  });

  it('requires management permission for reports, grouping and decisions', () => {
    for (const handler of [
      controller.list,
      controller.detail,
      controller.report,
      controller.assign,
      controller.decide,
    ])
      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
        AssistantshipsGuard,
      );
    expect(() =>
      controller.decide(
        'app',
        { status: 'APPROVED', notify: false },
        undefined,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('validates form values without coercing the notification checkbox', async () => {
    expect(
      await validate(
        plainToInstance(AssistantshipApplicationSubmissionDto, form),
      ),
    ).toHaveLength(0);
    const errors = await validate(
      plainToInstance(AssistantshipApplicationSubmissionDto, {
        ...form,
        rut: 'no',
        phone: '---...---',
        ppa: '5.999',
        motivation: '  ',
      }),
    );
    expect(errors.map(({ property }) => property)).toEqual(
      expect.arrayContaining(['rut', 'phone', 'ppa', 'motivation']),
    );
    expect(
      await validate(
        plainToInstance(AssistantshipApplicationDecisionDto, {
          status: 'PENDING',
          notify: 'false',
        }),
      ),
    ).toHaveLength(2);
  });

  it('encrypts the response including the certificate reference', () => {
    const codec = new PiiStorageCodec(testPiiCrypto());
    const input = {
      ...form,
      reviewNote: 'Nota privada',
      inductionCertificateFileId: 'drive_file-id',
    };
    const encrypted = codec.write('AssistantshipApplication', input);
    expect(encrypted).toMatchObject({
      piiVersion: 1,
      externalResponseIdHash: expect.any(String),
    });
    for (const field of [
      'name',
      'rut',
      'phone',
      'address',
      'ppa',
      'motivation',
      'reviewNote',
      'inductionCertificateFileId',
    ] as const)
      expect(encrypted).not.toHaveProperty(field, input[field]);
    expect(codec.read('AssistantshipApplication', encrypted)).toMatchObject(
      input,
    );
  });

  it('records who communicated and recorded the selection without requesting an email', async () => {
    await expect(
      service.decide('app', 'reviewer', { status: 'APPROVED', notify: true }),
    ).resolves.toMatchObject({
      student: linked,
      assignment: { id: assignment.id, nrc: assignment.nrc },
    });
    expect(app.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'app',
        status: 'PENDING',
        teachingAssignmentId: assignment.id,
      },
      data: {
        status: 'APPROVED',
        reviewedById: 'reviewer',
        reviewedAt: expect.any(Date),
        reviewNote: null,
        studentId: linked.id,
        selectionTeacherId: assignment.teacher.id,
        notification: 'NOT_REQUESTED',
      },
    });
  });

  it('requires assignment before approval of a submission with only subject text', async () => {
    app.findUnique.mockResolvedValueOnce({
      id: 'app',
      status: 'PENDING',
      teachingAssignmentId: null,
      teachingAssignment: null,
      student: linked,
    });
    await expect(
      service.decide('app', 'reviewer', { status: 'APPROVED' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(app.updateMany).not.toHaveBeenCalled();
  });

  it('does not persist a decision superseded by a concurrent assignment or review', async () => {
    app.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.decide('app', 'other', { status: 'APPROVED' }),
    ).rejects.toThrow(ConflictException);
  });

  it('records the teacher on rejection without requesting an email', async () => {
    await service.decide('app', 'reviewer', {
      status: 'REJECTED',
      notify: true,
    });
    expect(app.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'REJECTED',
          selectionTeacherId: assignment.teacher.id,
          notification: 'NOT_REQUESTED',
        }),
      }),
    );
  });

  it('assigns historical applications only before selection or before a legacy approval is completed', async () => {
    await expect(service.assign('app', assignment.id)).resolves.toMatchObject({
      assignment: { id: assignment.id, semesterId: assignment.semesterId },
    });
    expect(app.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'app',
        assistantshipId: null,
        OR: [
          { status: 'PENDING' },
          { status: 'APPROVED', teachingAssignmentId: null },
        ],
      },
      data: {
        semesterId: assignment.semesterId,
        teachingAssignmentId: assignment.id,
      },
    });
    app.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.assign('app', assignment.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
