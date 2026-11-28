import type { Prisma } from '@prisma/client';

export const applicationAssignmentSelect = {
  id: true,
  semesterId: true,
  nrc: true,
  course: { select: { name: true } },
  teacher: { select: { id: true, name: true } },
} satisfies Prisma.TeachingAssignmentSelect;

export type ApplicationAssignment = Prisma.TeachingAssignmentGetPayload<{
  select: typeof applicationAssignmentSelect;
}>;

export function presentApplicationAssignment(
  assignment: ApplicationAssignment,
) {
  return {
    id: assignment.id,
    semesterId: assignment.semesterId,
    courseName: assignment.course.name,
    nrc: assignment.nrc,
    teacherName: assignment.teacher.name,
  };
}
