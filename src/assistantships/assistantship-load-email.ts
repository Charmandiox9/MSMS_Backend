import type { NotificationMessage } from '../notifications/notifications.service';
import { escapeHtml, renderMarsysEmail } from '../notifications/email-layout';
import type { AssistantshipLoadRow } from './assistantship-load-preview';

const money = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});
const hours = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
const month = new Intl.DateTimeFormat('es-CL', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function assistantshipLoadEmail(
  to: string,
  snapshot: {
    semesterName: string;
    rows: AssistantshipLoadRow[];
    totalAmountClp: number;
  },
  replyTo?: string,
): NotificationMessage {
  const title = `Confirmación de ayudantías · ${snapshot.semesterName}`;
  const intro =
    'Estas son tus ayudantías aprobadas y la proyección de pago según las horas programadas.';
  const conform = replyTo
    ? 'Responde a este correo para darnos tu conformidad.'
    : 'Comunica tu conformidad al equipo de Apoyo Docente por el canal institucional.';
  const total = `Total estimado del semestre: ${money.format(snapshot.totalAmountClp)}`;
  const rows = snapshot.rows.map((row) => ({
    title: row.nrc ? `${row.course} · NRC ${row.nrc}` : row.course,
    period: `${date.format(new Date(row.startsOn))} al ${date.format(new Date(row.endsOn))}`,
    months: row.months.map((item) => ({
      label: month.format(new Date(`${item.month}-01`)),
      hours: hours.format(item.scheduledMinutes / 60),
      amount: money.format(item.amountClp),
    })),
    total: `Total por ayudantía: ${money.format(row.totalAmountClp)}`,
  }));
  const text = [
    title,
    '',
    intro,
    ...rows.flatMap((row) => [
      '',
      row.title,
      row.period,
      ...row.months.map(
        (item) => `${item.label}: ${item.hours} h · ${item.amount}`,
      ),
      row.total,
    ]),
    '',
    total,
    '',
    conform,
  ].join('\n');
  const bodyHtml =
    `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#172b42">${escapeHtml(intro)}</p>` +
    rows
      .map(
        (row) =>
          `<div style="margin:0 0 18px;padding:16px;border:1px solid #d6e2ec;border-radius:10px;background:#ffffff">` +
          `<h2 style="margin:0 0 4px;font-size:16px;color:#12334f">${escapeHtml(row.title)}</h2>` +
          `<p style="margin:0 0 12px;font-size:13px;color:#51687e">Vigencia: ${escapeHtml(row.period)}</p>` +
          `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #e2ebf2;border-radius:8px;overflow:hidden">` +
          `<thead><tr style="background:#f4f8fb">` +
          `<th scope="col" style="padding:9px 10px;text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Mes</th>` +
          `<th scope="col" style="padding:9px 10px;text-align:right;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Horas programadas</th>` +
          `<th scope="col" style="padding:9px 10px;text-align:right;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;color:#51687e;border-bottom:1px solid #d6e2ec">Monto estimado</th>` +
          `</tr></thead>` +
          `<tbody>${row.months
            .map(
              (item) =>
                `<tr>` +
                `<th scope="row" style="padding:9px 10px;text-align:left;font-weight:500;font-size:13px;color:#172b42;border-bottom:1px solid #e2ebf2;text-transform:capitalize">${escapeHtml(item.label)}</th>` +
                `<td style="padding:9px 10px;text-align:right;font-size:13px;color:#51687e;border-bottom:1px solid #e2ebf2;font-variant-numeric:tabular-nums">${escapeHtml(item.hours)} h</td>` +
                `<td style="padding:9px 10px;text-align:right;font-size:13px;font-weight:600;color:#172b42;border-bottom:1px solid #e2ebf2;font-variant-numeric:tabular-nums">${escapeHtml(item.amount)}</td>` +
                `</tr>`,
            )
            .join('')}</tbody></table>` +
          `<p style="margin:10px 0 0;text-align:right;font-size:13px;font-weight:700;color:#12334f">${escapeHtml(row.total)}</p>` +
          `</div>`,
      )
      .join('') +
    `<div style="margin:18px 0 0;padding:14px 16px;border-radius:8px;background:#12334f;color:#ffffff;font-size:15px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums">${escapeHtml(total)}</div>`;

  const html = renderMarsysEmail({
    module: `Ayudantías · Semestre ${snapshot.semesterName}`,
    badge: { label: 'Confirmación de carga', tone: 'navy' },
    title,
    bodyHtml,
    callout: conform,
  });

  return { to, subject: title, text, html, ...(replyTo ? { replyTo } : {}) };
}
