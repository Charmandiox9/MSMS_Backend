import { JustificationStatus } from '@prisma/client';
import { academicScheduleBlocks } from '../academic/schedule-blocks';
import type { NotificationMessage } from '../notifications/notifications.service';
import { escapeHtml, renderMarsysEmail } from '../notifications/email-layout';

export interface DecisionEmailDetails {
  id: string;
  status: JustificationStatus;
  studentEmail: string;
  subjectName: string;
  subjectCode: string | null;
  nrc: string | null;
  parallel: string | null;
  rejectionReason: string | null;
  reasonCategory?: string | null;
  absenceDate?: Date;
  decidedAt?: Date | null;
  absenceBlocks?: string[];
}

type Recipient = {
  email: string;
  name?: string;
  role: 'student' | 'teacher' | 'assistant';
};
const time = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** Renders recipient-specific content without disclosing evidence or private reasons to staff. */
export function decisionEmail(
  details: DecisionEmailDetails,
  recipient: Recipient,
): NotificationMessage {
  const approved = details.status === JustificationStatus.ACCEPTED;
  const outcome = approved ? 'Aprobada' : 'Rechazada';
  const isStudent = recipient.role === 'student';
  const greeting = recipient.name ? `Hola, ${recipient.name}:` : 'Hola:';
  const introduction = isStudent
    ? `Tu justificación de inasistencia fue ${outcome.toLowerCase()}. A continuación encontrarás el detalle de la decisión.`
    : `Se aprobó la justificación de inasistencia de ${details.studentEmail}. Recibes este aviso como ${recipient.role === 'assistant' ? 'ayudante de la asignatura con horario coincidente con la inasistencia' : 'docente de la asignatura'}.`;
  const rows: [string, string][] = [
    ['Estado', outcome],
    ['Referencia de solicitud', details.id],
    ['Estudiante', details.studentEmail],
    ['Asignatura', details.subjectName],
  ];
  if (details.subjectCode)
    rows.push(['Código de asignatura', details.subjectCode]);
  if (details.nrc) rows.push(['NRC de asignatura', details.nrc]);
  if (details.parallel) rows.push(['Paralelo', details.parallel]);
  if (details.absenceDate)
    rows.push([
      'Fecha de inasistencia',
      `${new Intl.DateTimeFormat('es-CL', { weekday: 'long', timeZone: 'UTC' }).format(details.absenceDate)}, ${details.absenceDate.toISOString().slice(0, 10)}`,
    ]);
  rows.push([
    'Bloques declarados en el formulario',
    details.absenceBlocks?.length
      ? [...new Set(details.absenceBlocks)]
          .map((code) => {
            const block = academicScheduleBlocks.find(
              (item) => item.code === code,
            );
            return block
              ? `${code} (${time(block.startsAtMinute)}–${time(block.endsAtMinute)})`
              : code;
          })
          .join(', ')
      : approved
        ? 'No informados; el aviso a ayudantes considera todas las ayudantías de la asignatura de ese día.'
        : 'No informados.',
  ]);
  if (details.decidedAt)
    rows.push([
      'Fecha de resolución (hora de Chile)',
      new Intl.DateTimeFormat('es-CL', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'America/Santiago',
      }).format(details.decidedAt),
    ]);
  if (isStudent && !approved && details.rejectionReason)
    rows.push(['Motivo', details.rejectionReason]);
  const nextStep = isStudent
    ? approved
      ? 'La decisión quedó registrada en MARSYS. Esta resolución se comunica a los docentes asociados y, cuando corresponde, a los ayudantes con horario coincidente. Conserva este correo como referencia de tu solicitud.'
      : 'Revisa el motivo indicado. Si necesitas aclarar la decisión o aportar antecedentes, contacta a la Encargada de Apoyo Docente e indica la referencia de solicitud.'
    : 'Considera esta resolución al revisar la inasistencia del estudiante en la asignatura. Este aviso no incluye documentos de respaldo ni antecedentes personales de la solicitud.';
  const footer =
    'MARSYS · Facultad de Ciencias del Mar · Universidad Católica del Norte\nNotificación automática sobre una justificación de inasistencia.';
  const title = `Justificación de inasistencia ${outcome.toLowerCase()}`;
  const bodyHtml =
    `<p style="margin:0 0 10px;font-size:15px;font-weight:600;color:#12334f">${escapeHtml(greeting)}</p>` +
    `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#172b42">${escapeHtml(introduction)}</p>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #d6e2ec;border-radius:8px;overflow:hidden">${rows
      .map(
        ([label, value], index) =>
          `<tr style="background:${index % 2 === 0 ? '#ffffff' : '#f8fbfd'}">` +
          `<th scope="row" style="padding:11px 12px;text-align:left;vertical-align:top;border-bottom:1px solid #e2ebf2;font-size:13px;color:#51687e;width:38%">${escapeHtml(label)}</th>` +
          `<td style="padding:11px 12px;border-bottom:1px solid #e2ebf2;font-size:14px;color:#172b42;overflow-wrap:anywhere;white-space:pre-line">${escapeHtml(value)}</td>` +
          `</tr>`,
      )
      .join('')}</table>`;

  return {
    to: recipient.email,
    subject:
      `[MARSYS] ${outcome}: ${details.subjectName}${details.nrc ? ` · NRC ${details.nrc}` : ''}`.replace(
        /[\r\n]+/g,
        ' ',
      ),
    text: [
      greeting,
      introduction,
      rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
      nextStep,
      footer,
    ].join('\n\n'),
    html: renderMarsysEmail({
      module: 'Justificaciones de inasistencia',
      badge: { label: outcome, tone: approved ? 'teal' : 'coral' },
      title,
      titleColor: approved ? '#08766d' : '#a43b32',
      bodyHtml,
      callout: nextStep,
      footer,
    }),
  };
}
