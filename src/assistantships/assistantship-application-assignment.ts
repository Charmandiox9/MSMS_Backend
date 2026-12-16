import type { Prisma } from '@prisma/client';

export function parseApplicationSubject(subject: string) {
  const text = subject.trim();
  const suffix = /\s*(?:[·–—-]|\()\s*NRC\s*:?\s*([a-z0-9-]+)\s*\)?$/i.exec(text);
  return {
    courseName: suffix ? text.slice(0, suffix.index).trim() : text,
    nrc: suffix?.[1],
  };
}

export function courseNameKey(name: string) {
  return name.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('es');
}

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
