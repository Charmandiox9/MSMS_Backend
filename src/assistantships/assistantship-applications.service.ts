import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Prisma, type AssistantshipApplicationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isEvidencePreviewType } from '../storage/evidence-response';
import { StorageService } from '../storage/storage.service';

export enum CertificateAccessMode {
  PREVIEW = 'PREVIEW',
  DOWNLOAD = 'DOWNLOAD',
}
import {
  applicationAssignmentSelect,
  courseNameKey,
  parseApplicationSubject,
  presentApplicationAssignment,
} from './assistantship-application-assignment';
import type {
  AssistantshipApplicationDecisionDto,
  AssistantshipApplicationSubmissionDto,
} from './assistantship-applications.dto';

const PAGE_SIZE = 20;
const studentSelect = {
  id: true,
  name: true,
  email: true,
  career: { select: { id: true, name: true } },
} satisfies Prisma.StudentSelect;

const listSelect = {
  id: true,
  name: true,
  subject: true,
  submittedAt: true,
  status: true,
  studentId: true,
  assistantshipId: true,
  semesterId: true,
  teachingAssignmentId: true,
  selectionTeacherId: true,
  teachingAssignment: { select: applicationAssignmentSelect },
} satisfies Prisma.AssistantshipApplicationSelect;

const detailSelect = {
  ...listSelect,
  studentEmail: true,
  rut: true,
  phone: true,
  submittedCareer: true,
  address: true,
  motivation: true,
  ppa: true,
  inductionCertificateFileId: true,
  inductionCertificateKey: true,
  inductionCertificateContentType: true,
  reviewedAt: true,
  reviewNote: true,
  notification: true,
  student: { select: studentSelect },
} satisfies Prisma.AssistantshipApplicationSelect;

function presentApplication<
  T extends Prisma.AssistantshipApplicationGetPayload<{
    select: typeof listSelect;
  }>,
>({ teachingAssignment, ...application }: T) {
  return {
    ...application,
    assignment: teachingAssignment
      ? presentApplicationAssignment(teachingAssignment)
      : null,
  };
}

@Injectable()
export class AssistantshipApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async receive(input: AssistantshipApplicationSubmissionDto) {
    const { teachingAssignmentId, ...response } = input;
    const studentEmail = response.studentEmail.trim().toLowerCase();
    const inductionCertificateContentType = response.inductionCertificateKey
      ? await this.storage.requireFormsEvidence(
          response.externalResponseId,
          response.inductionCertificateKey,
        )
      : undefined;
    const [student, assignment] = await Promise.all([
      this.prisma.student.findUnique({
        where: { email: studentEmail },
        select: { id: true },
      }),
      teachingAssignmentId
        ? this.getAssignment(teachingAssignmentId)
        : this.matchActiveAssignment(response.subject),
    ]);
    try {
      await this.prisma.assistantshipApplication.create({
        data: {
          ...response,
          ...(inductionCertificateContentType && {
            inductionCertificateContentType,
          }),
          studentEmail,
          submittedAt: new Date(response.submittedAt),
          studentId: student?.id,
          ...(assignment && {
            semesterId: assignment.semesterId,
            teachingAssignmentId: assignment.id,
          }),
        },
        select: { id: true },
      });
      return { received: true, duplicate: false };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        if (response.inductionCertificateKey || response.inductionCertificateFileId)
          await this.attachMissingCertificate(response.externalResponseId, {
            fileId: response.inductionCertificateFileId,
            key: response.inductionCertificateKey,
            contentType: inductionCertificateContentType,
          });
        return { received: true, duplicate: true };
      }
      throw error;
    }
  }

  private async attachMissingCertificate(
    externalResponseId: string,
    certificate: { fileId?: string; key?: string; contentType?: string },
  ) {
    await this.prisma.$transaction(
      async (transaction) => {
        const application =
          await transaction.assistantshipApplication.findFirst({
            where: {
              externalResponseId,
              inductionCertificateKey: null,
              inductionCertificateFileId: null,
            },
            select: { id: true, assistantshipId: true },
          });
        if (!application) return;

        await transaction.assistantshipApplication.update({
          where: { id: application.id },
          data: {
            ...(certificate.fileId && {
              inductionCertificateFileId: certificate.fileId,
            }),
            ...(certificate.key && {
              inductionCertificateKey: certificate.key,
              inductionCertificateContentType: certificate.contentType ?? null,
            }),
          },
        });
        if (application.assistantshipId)
          await transaction.assistantship.update({
            where: { id: application.assistantshipId },
            data: { hasInductionCertificate: true },
          });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async list(
    status: AssistantshipApplicationStatus,
    page: number,
    semesterId?: string,
  ) {
    const records = await this.prisma.assistantshipApplication.findMany({
      where: { status, ...(semesterId && { semesterId }) },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
      select: listSelect,
    });
    return {
      items: records.slice(0, PAGE_SIZE).map(presentApplication),
      hasMore: records.length > PAGE_SIZE,
    };
  }

  async detail(id: string) {
    const {
      inductionCertificateFileId,
      inductionCertificateKey,
      inductionCertificateContentType,
      ...application
    } = await this.getDetail(id);
    return {
      ...presentApplication(application),
      inductionCertificateStored: Boolean(inductionCertificateKey),
      inductionCertificateContentType: inductionCertificateContentType ?? null,
      inductionCertificateUrl:
        !inductionCertificateKey && inductionCertificateFileId
          ? `https://drive.google.com/file/d/${encodeURIComponent(inductionCertificateFileId)}/view`
          : null,
    };
  }

  async getCertificateUrl(
    id: string,
    mode: CertificateAccessMode = CertificateAccessMode.DOWNLOAD,
  ) {
    const application = await this.prisma.assistantshipApplication.findUnique({
      where: { id },
      select: {
        inductionCertificateKey: true,
        inductionCertificateContentType: true,
      },
    });
    if (!application) throw new NotFoundException('La postulación no existe');
    if (!application.inductionCertificateKey)
      throw new NotFoundException('La postulación no tiene certificado almacenado');

    if (mode === CertificateAccessMode.PREVIEW) {
      const contentType = application.inductionCertificateContentType;
      if (!isEvidencePreviewType(contentType)) {
        throw new UnsupportedMediaTypeException(
          'Este formato solo se puede descargar',
        );
      }
      return this.storage.createPresignedDownload(
        application.inductionCertificateKey,
        contentType,
      );
    }

    return this.storage.createPresignedDownload(
      application.inductionCertificateKey,
    );
  }

  async assign(id: string, teachingAssignmentId: string) {
    const assignment = await this.getAssignment(teachingAssignmentId);
    const { count } = await this.prisma.assistantshipApplication.updateMany({
      where: {
        id,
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
    if (!count) {
      const exists = await this.prisma.assistantshipApplication.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!exists) throw new NotFoundException('La postulación no existe');
      throw new ConflictException({ code: 'APPLICATION_ASSIGNMENT_LOCKED' });
    }
    return this.detail(id);
  }

  async decide(
    id: string,
    reviewerId: string,
    input: AssistantshipApplicationDecisionDto,
  ) {
    const application = await this.getDetail(id);
    if (application.status !== 'PENDING')
      throw new ConflictException('La postulación ya fue revisada');
    if (input.status === 'APPROVED' && !application.teachingAssignment)
      throw new BadRequestException({
        code: 'APPLICATION_ASSIGNMENT_REQUIRED',
      });

    const result = await this.prisma.assistantshipApplication.updateMany({
      where: {
        id,
        status: 'PENDING',
        teachingAssignmentId: application.teachingAssignmentId,
      },
      data: {
        status: input.status,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        reviewNote: input.reviewNote?.trim() || null,
        studentId: application.student?.id,
        selectionTeacherId: application.teachingAssignment?.teacher.id ?? null,
        notification: 'NOT_REQUESTED',
      },
    });
    if (!result.count)
      throw new ConflictException({ code: 'APPLICATION_DECISION_CONFLICT' });
    return this.detail(id);
  }

  private async matchActiveAssignment(subject: string) {
    const { courseName, nrc } = parseApplicationSubject(subject);
    const key = courseNameKey(courseName);
    if (!key) return null;
    const candidates = await this.prisma.teachingAssignment.findMany({
      where: {
        semester: { isActive: true },
        teacher: { isActive: true },
        nrc: nrc ?? { not: '' },
      },
      select: {
        id: true,
        semesterId: true,
        course: { select: { name: true } },
      },
    });
    const matches = candidates.filter(
      ({ course }) => courseNameKey(course.name) === key,
    );
    return matches.length === 1 ? matches[0] : null;
  }

  private async getAssignment(id: string) {
    const assignment = await this.prisma.teachingAssignment.findUnique({
      where: { id },
      select: { id: true, semesterId: true, nrc: true },
    });
    if (!assignment?.nrc.trim())
      throw new BadRequestException({ code: 'INVALID_APPLICATION_ASSIGNMENT' });
    return assignment;
  }

  private async getDetail(id: string) {
    const application = await this.prisma.assistantshipApplication.findUnique({
      where: { id },
      select: detailSelect,
    });
    if (!application) throw new NotFoundException('La postulación no existe');
    const student =
      application.student ??
      (await this.prisma.student.findUnique({
        where: { email: application.studentEmail },
        select: studentSelect,
      }));
    return { ...application, student };
  }
}
