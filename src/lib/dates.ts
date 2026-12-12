/** Utilidades de fechas sin dependencias externas. */

const DAY_MS = 24 * 60 * 60 * 1000;

export const userTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

/** Fecha local en formato YYYY-MM-DD. */
export function toDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Hora local en formato HH:MM. */
export function toTimeInput(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function todayISODate(): string {
  return toDateInput(new Date());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Fecha y hora relativas a hoy, útil para datos de ejemplo. */
export function atTime(daysFromToday: number, hours: number, minutes = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

/** Siguiente día hábil (lunes a viernes) a partir de mañana. */
export function nextWorkday(from = new Date()): Date {
  const d = new Date(from);
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 0 || d.getDay() === 6);
  return d;
}

const dayFormatter = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'short' });
const timeFormatter = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });
const shortDateFormatter = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });

function startOfDay(d: Date) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

/** "Hoy", "Mañana", "Ayer" o el día de la semana con fecha. */
export function relativeDayLabel(date: Date): string {
  const diff = Math.round((startOfDay(date).getTime() - startOfDay(new Date()).getTime()) / DAY_MS);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  if (diff === -1) return 'Ayer';
  const label = dayFormatter.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** "Mañana · 09:15 - 09:30" */
export function formatMeetingRange(startISO: string, durationMinutes: number): string {
  const start = new Date(startISO);
  if (Number.isNaN(start.getTime())) return 'Fecha por definir';
  const end = new Date(start.getTime() + durationMinutes * 60000);
  return `${relativeDayLabel(start)} · ${timeFormatter.format(start)} - ${timeFormatter.format(end)}`;
}

/** "Hoy, 09:34" */
export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso; // compatibilidad con textos antiguos
  return `${relativeDayLabel(d)}, ${timeFormatter.format(d)}`;
}

/** "9 dic 2026" a partir de YYYY-MM-DD. */
export function formatShortDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return shortDateFormatter.format(new Date(y, m - 1, d));
}

/** Días hábiles restantes hasta una fecha YYYY-MM-DD (incluida). */
export function workdaysUntil(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const end = new Date(y, m - 1, d);
  let count = 0;
  for (let cur = startOfDay(new Date()); cur <= end; cur = addDays(cur, 1)) {
    if (cur.getDay() !== 0 && cur.getDay() !== 6) count++;
  }
  return count;
}

/* ------------------------------------------------------------------ */
/* Calendario                                                          */
/* ------------------------------------------------------------------ */

/** 20261209T143000Z */
function toCalendarStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Enlace que abre Google Calendar con el evento precargado. */
export function googleCalendarUrl(opts: {
  title: string;
  startISO: string;
  durationMinutes: number;
  details?: string;
  attendeesEmails?: string[];
}): string {
  const start = new Date(opts.startISO);
  const end = new Date(start.getTime() + opts.durationMinutes * 60000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${toCalendarStamp(start)}/${toCalendarStamp(end)}`,
    details: opts.details ?? '',
  });
  if (opts.attendeesEmails?.length) params.set('add', opts.attendeesEmails.join(','));
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Descarga un archivo .ics válido para Outlook, Apple Calendar o Google. */
export function downloadIcs(opts: {
  id: string;
  title: string;
  startISO: string;
  durationMinutes: number;
  description?: string;
  attendees?: { name: string; email: string }[];
}): void {
  const start = new Date(opts.startISO);
  const end = new Date(start.getTime() + opts.durationMinutes * 60000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HiloSPM//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${opts.id}@hilospm`,
    `DTSTAMP:${toCalendarStamp(new Date())}`,
    `DTSTART:${toCalendarStamp(start)}`,
    `DTEND:${toCalendarStamp(end)}`,
    `SUMMARY:${escapeIcs(opts.title)}`,
    `DESCRIPTION:${escapeIcs(opts.description ?? '')}`,
    ...(opts.attendees ?? []).map((a) => `ATTENDEE;CN=${escapeIcs(a.name)}:mailto:${a.email}`),
    'BEGIN:VALARM',
    'TRIGGER:-PT10M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(opts.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${opts.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'reunion'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
