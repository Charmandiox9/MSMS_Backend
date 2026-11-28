import type { NotificationMessage } from '../notifications/notifications.service';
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

const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) => htmlEntities[character] ?? character,
  );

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
  const html = [
    `<h1>${escapeHtml(title)}</h1><p>${intro}</p>`,
    ...rows.map(
      (row) =>
        `<h2>${escapeHtml(row.title)}</h2><p>${row.period}</p>` +
        '<table><thead><tr><th scope="col">Mes</th><th scope="col">Horas programadas</th><th scope="col">Monto estimado</th></tr></thead>' +
        `<tbody>${row.months.map((item) => `<tr><th scope="row">${item.label}</th><td>${item.hours}</td><td>${item.amount}</td></tr>`).join('')}</tbody></table>` +
        `<p><strong>${row.total}</strong></p>`,
    ),
    `<p><strong>${total}</strong></p><p>${conform}</p>`,
  ].join('');

  return { to, subject: title, text, html, ...(replyTo ? { replyTo } : {}) };
}
