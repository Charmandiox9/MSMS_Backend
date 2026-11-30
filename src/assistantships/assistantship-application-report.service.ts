import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  applicationAssignmentSelect,
  presentApplicationAssignment,
} from './assistantship-application-assignment';
import type { AssistantshipApplicationReportQuery } from './assistantship-applications.dto';

@Injectable()
export class AssistantshipApplicationReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report({
    semesterId,
    nrc,
    assignmentId,
    status = 'PENDING',
  }: AssistantshipApplicationReportQuery) {
    const matches = await this.prisma.teachingAssignment.findMany({
      where: { semesterId, nrc },
      orderBy: { id: 'asc' },
      select: applicationAssignmentSelect,
    });
    const assignments = matches.map((match) => {
      const { id, courseName, nrc, teacherName } =
        presentApplicationAssignment(match);
      return { id, courseName, nrc, teacherName };
    });

    if (assignmentId && !assignments.some(({ id }) => id === assignmentId))
      throw new BadRequestException({ code: 'INVALID_REPORT_ASSIGNMENT' });

    const selectedAssignmentId =
      assignmentId ?? (assignments.length === 1 ? assignments[0].id : null);
    const applicants = selectedAssignmentId
      ? await this.prisma.assistantshipApplication.findMany({
          where: {
            semesterId,
            teachingAssignmentId: selectedAssignmentId,
            status,
          },
          orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
          select: { id: true, name: true, submittedCareer: true, ppa: true },
        })
      : [];

    return { assignments, selectedAssignmentId, applicants };
  }
}
