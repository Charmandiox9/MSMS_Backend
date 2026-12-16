import type { NotificationMessage } from '../notifications/notifications.service';
import { escapeHtml, renderMarsysEmail } from '../notifications/email-layout';

export interface ScheduleEmailItem {
  dayName: string;
  timeRange: string;
  location: string | null;
}

export interface ScheduleEmailPaymentMonth {
  monthLabel: string;
  amountLabel: string;
}

export function assistantshipScheduleEmail({
  to,
  courseName,
  semesterName,
  startsOnLabel,
  endsOnLabel,
  schedules,
  teacherContext,
  paymentMonths,
  totalAmountLabel,
}: {
  to: string;
  courseName: string;
  semesterName: string;
  startsOnLabel: string;
  endsOnLabel: string;
  schedules: readonly ScheduleEmailItem[];
  teacherContext?: { assistantName: string; nrc: string };
  paymentMonths: readonly ScheduleEmailPaymentMonth[];
  totalAmountLabel: string | null;
}): NotificationMessage {
  const subject = 'Horario de ayudantía confirmado';
  const intro = teacherContext
    ? `Se confirmó la ayudantía de ${teacherContext.assistantName} en ${courseName} (NRC ${teacherContext.nrc}) para el semestre ${semesterName}.`
    : `Se confirmó el horario de tu ayudantía de ${courseName} para el semestre ${semesterName}.`;
  const periodLine = `Vigencia: ${startsOnLabel} al ${endsOnLabel}.`;
  const scheduleTextLines = schedules.map(
    ({ dayName, timeRange, location }) =>
      `- ${dayName} ${timeRange}${location ? ` · ${location}` : ''}`,
  );
  const includePayments = !teacherContext && totalAmountLabel && paymentMonths.length;
  const paymentTextLines =
    includePayments
      ? [
          '',
          'Desglose mensual del pago estimado (CLP)',
          ...paymentMonths.map(
            ({ monthLabel, amountLabel }) => `- ${monthLabel}: ${amountLabel}`,
          ),
          `Total estimado: ${totalAmountLabel}`,
        ]
      : [];

  const text = [
    intro,
    periodLine,
    '',
    ...scheduleTextLines,
    ...paymentTextLines,
  ].join('\n');

  const scheduleRowsHtml = schedules
    .map(
      ({ dayName, timeRange, location }) =>
        `<tr>` +
        `<td style="padding:10px 12px;border-bottom:1px solid #e2ebf2;font-size:14px;font-weight:700;color:#12334f;text-transform:capitalize">${escapeHtml(dayName)}</td>` +
        `<td style="padding:10px 12px;border-bottom:1px solid #e2ebf2;font-size:14px;color:#172b42;font-variant-numeric:tabular-nums">${escapeHtml(timeRange)}</td>` +
        `<td style="padding:10px 12px;border-bottom:1px solid #e2ebf2;font-size:14px;color:#51687e;text-align:right">${escapeHtml(location || 'Por confirmar')}</td>` +
        `</tr>`,
    )
    .join('');

  const paymentHtml =
    includePayments
      ? `<div style="margin:22px 0 0">` +
        `<h2 style="margin:0 0 10px;font-size:15px;color:#12334f">Desglose mensual del pago estimado (CLP)</h2>` +
        `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #d6e2ec;border-radius:8px;overflow:hidden">` +
        `<thead><tr style="background:#f4f8fb">` +
        `<th scope="col" style="padding:10px 12px;text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Mes</th>` +
        `<th scope="col" style="padding:10px 12px;text-align:right;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Monto estimado</th>` +
        `</tr></thead>` +
        `<tbody>${paymentMonths
          .map(
            ({ monthLabel, amountLabel }) =>
              `<tr>` +
              `<td style="padding:10px 12px;border-bottom:1px solid #e2ebf2;font-size:14px;color:#172b42;text-transform:capitalize">${escapeHtml(monthLabel)}</td>` +
              `<td style="padding:10px 12px;border-bottom:1px solid #e2ebf2;font-size:14px;font-weight:600;color:#172b42;text-align:right;font-variant-numeric:tabular-nums">${escapeHtml(amountLabel)}</td>` +
              `</tr>`,
          )
          .join('')}</tbody>` +
        `<tfoot><tr style="background:#edf6f5">` +
        `<th scope="row" style="padding:11px 12px;text-align:left;font-size:14px;color:#08766d">Total estimado</th>` +
        `<td style="padding:11px 12px;text-align:right;font-size:15px;font-weight:700;color:#08766d;font-variant-numeric:tabular-nums">${escapeHtml(totalAmountLabel)}</td>` +
        `</tr></tfoot>` +
        `</table></div>`
      : '';

  const bodyHtml =
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#172b42">${escapeHtml(intro)}</p>` +
    `<div style="margin:0 0 18px;padding:12px 14px;border-radius:8px;background:#f4f8fb;border:1px solid #dce5ed;font-size:14px;color:#172b42">` +
    `<strong style="color:#12334f">Vigencia:</strong> ${escapeHtml(startsOnLabel)} al ${escapeHtml(endsOnLabel)}` +
    `</div>` +
    `<h2 style="margin:0 0 10px;font-size:15px;color:#12334f">Horario asignado</h2>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #d6e2ec;border-radius:8px;overflow:hidden">` +
    `<thead><tr style="background:#f4f8fb">` +
    `<th scope="col" style="padding:10px 12px;text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Día</th>` +
    `<th scope="col" style="padding:10px 12px;text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Bloque</th>` +
    `<th scope="col" style="padding:10px 12px;text-align:right;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Sala o lugar</th>` +
    `</tr></thead>` +
    `<tbody>${scheduleRowsHtml}</tbody>` +
    `</table>` +
    paymentHtml;

  const html = renderMarsysEmail({
    module: `Ayudantías · Semestre ${semesterName}`,
    badge: { label: 'Horario confirmado', tone: 'teal' },
    title: courseName,
    bodyHtml,
    callout: teacherContext
      ? 'Conserva este correo como respaldo del horario de la ayudantía.'
      : 'Conserva este correo como respaldo de tu horario confirmado y estimación de pago.',
  });

  return { to, subject, text, html };
}
