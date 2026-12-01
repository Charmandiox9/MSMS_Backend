import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { AssistantshipApplicationReportService } from './assistantship-application-report.service';

describe('Assistantship application report', () => {
  const semesterId = 'semester-1';
  const nrc = '00001';
  const firstAssignment = {
    id: 'assignment-1',
    semesterId,
    nrc,
    course: { name: 'Asignatura' },
    teacher: { id: 'teacher-1', name: 'Docente uno' },
  };
  const secondAssignment = {
    ...firstAssignment,
    id: 'assignment-2',
    teacher: { id: 'teacher-2', name: 'Docente dos' },
  };
  const applicant = {
    id: 'applicant-1',
    name: 'Persona de prueba',
    submittedCareer: 'Carrera de prueba',
    ppa: '5,80',
  };
  const teachingAssignment = { findMany: jest.fn() };
  const assistantshipApplication = { findMany: jest.fn() };
  const service = new AssistantshipApplicationReportService({
    teachingAssignment,
    assistantshipApplication,
  } as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    assistantshipApplication.findMany.mockResolvedValue([applicant]);
  });

  it('loads only the requested semester, assignment and one status with a minimal projection', async () => {
    teachingAssignment.findMany.mockResolvedValue([firstAssignment]);
    await expect(service.report({ semesterId, nrc })).resolves.toEqual({
      assignments: [
        {
          id: firstAssignment.id,
          courseName: firstAssignment.course.name,
          nrc,
          teacherName: firstAssignment.teacher.name,
        },
      ],
      selectedAssignmentId: firstAssignment.id,
      applicants: [applicant],
    });
    expect(teachingAssignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { semesterId, nrc } }),
    );
    expect(assistantshipApplication.findMany).toHaveBeenCalledWith({
      where: {
        semesterId,
        teachingAssignmentId: firstAssignment.id,
        status: 'PENDING',
      },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, submittedCareer: true, ppa: true },
    });
  });

  it('requires explicitly selecting a teaching assignment for a shared NRC', async () => {
    teachingAssignment.findMany.mockResolvedValue([
      firstAssignment,
      secondAssignment,
    ]);
    await expect(service.report({ semesterId, nrc })).resolves.toMatchObject({
      assignments: [{ id: firstAssignment.id }, { id: secondAssignment.id }],
      selectedAssignmentId: null,
      applicants: [],
    });
    expect(assistantshipApplication.findMany).not.toHaveBeenCalled();
    await expect(
      service.report({
        semesterId,
        nrc,
        assignmentId: secondAssignment.id,
        status: 'APPROVED',
      }),
    ).resolves.toMatchObject({ selectedAssignmentId: secondAssignment.id });
    expect(assistantshipApplication.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          semesterId,
          teachingAssignmentId: secondAssignment.id,
          status: 'APPROVED',
        },
      }),
    );
  });

  it('rejects an assignment ID outside the searched NRC and semester', async () => {
    teachingAssignment.findMany.mockResolvedValue([firstAssignment]);
    await expect(
      service.report({ semesterId, nrc, assignmentId: secondAssignment.id }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(assistantshipApplication.findMany).not.toHaveBeenCalled();
  });
});
