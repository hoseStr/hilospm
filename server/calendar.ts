/**
 * Google Calendar y Meet.
 *
 * Cada persona conecta su propio calendario (permisos calendar.events y
 * calendar.freebusy, con acceso sin conexión). Con su token:
 * - se consultan SUS bloques ocupados (solo horas, nunca el contenido), y
 * - si organiza una reunión, se crea el evento en SU calendario con enlace de
 *   Meet; Google envía las invitaciones a los asistentes.
 * Así funciona también con cuentas personales de Gmail, donde no se puede leer
 * la disponibilidad de otras personas.
 */
import { one, run } from './db.ts';
import { HttpError } from './validate.ts';

export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.freebusy',
];
const API = 'https://www.googleapis.com/calendar/v3';

interface TokenRow {
  user_id: string;
  access_token: string;
  refresh_token: string | null;
  scope: string;
  expires_at: number;
}

/** SQL reutilizable: 1 si el usuario tiene el calendario conectado. */
export const CALENDAR_CONNECTED_SQL = (userCol: string) =>
  `EXISTS (SELECT 1 FROM oauth_tokens o WHERE o.user_id = ${userCol} AND o.refresh_token IS NOT NULL
             AND o.scope LIKE '%calendar.events%' AND o.scope LIKE '%calendar.freebusy%')`;

export function hasCalendar(userId: string): boolean {
  return Boolean(one(`SELECT 1 WHERE ${CALENDAR_CONNECTED_SQL(':userId')}`, { userId }));
}

/** Devuelve un access token vigente, renovándolo con el refresh token si hace falta. */
async function accessToken(userId: string): Promise<string> {
  const t = one<TokenRow>('SELECT * FROM oauth_tokens WHERE user_id = :userId', { userId });
  if (!t?.refresh_token || !t.scope.includes('calendar.events')) {
    throw new HttpError(409, 'Google Calendar no está conectado.');
  }
  if (t.expires_at > Date.now() + 60_000) return t.access_token;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      refresh_token: t.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const data = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !data.access_token) {
    if (data.error === 'invalid_grant') {
      // El usuario revocó el acceso desde su cuenta de Google: se marca como desconectado.
      run('UPDATE oauth_tokens SET refresh_token = NULL WHERE user_id = :userId', { userId });
      throw new HttpError(409, 'Se perdió el acceso a Google Calendar. Vuelve a conectarlo.');
    }
    throw new HttpError(502, 'Google no respondió al renovar el acceso al calendario.');
  }
  run('UPDATE oauth_tokens SET access_token = :access, expires_at = :exp WHERE user_id = :userId', {
    userId,
    access: data.access_token,
    exp: Date.now() + (data.expires_in ?? 3600) * 1000,
  });
  return data.access_token;
}

async function calendarFetch<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken(userId);
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 204 || res.status === 410) return undefined as T; // 410: el evento ya no existía
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: { message?: string } }).error?.message ?? `HTTP ${res.status}`;
    console.error(`[calendar] ${init.method ?? 'GET'} ${path}: ${message}`);
    if (res.status === 401 || res.status === 403) {
      throw new HttpError(409, 'Google rechazó el acceso al calendario. Vuelve a conectarlo.');
    }
    throw new HttpError(502, 'Google Calendar no pudo completar la operación.');
  }
  return data as T;
}

export interface BusyInterval {
  start: string;
  end: string;
}

/** Bloques ocupados del calendario principal del usuario entre timeMin y timeMax. */
export async function freeBusy(userId: string, timeMin: string, timeMax: string): Promise<BusyInterval[]> {
  const data = await calendarFetch<{ calendars?: Record<string, { busy?: BusyInterval[]; errors?: unknown[] }> }>(
    userId,
    '/freeBusy',
    { method: 'POST', body: JSON.stringify({ timeMin, timeMax, items: [{ id: 'primary' }] }) }
  );
  const cal = data.calendars?.primary;
  if (cal?.errors?.length) throw new HttpError(502, 'Google no devolvió la disponibilidad.');
  return cal?.busy ?? [];
}

export interface NewEvent {
  requestId: string;
  title: string;
  description: string;
  startISO: string;
  durationMinutes: number;
  attendeeEmails: string[];
}

/** Crea el evento con enlace de Meet en el calendario del organizador y envía las invitaciones. */
export async function createEvent(organizerId: string, e: NewEvent) {
  const start = new Date(e.startISO);
  const end = new Date(start.getTime() + e.durationMinutes * 60_000);
  const event = await calendarFetch<{
    id: string;
    htmlLink?: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: { entryPointType: string; uri: string }[] };
  }>(organizerId, '/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all', {
    method: 'POST',
    body: JSON.stringify({
      summary: e.title,
      description: e.description,
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
      attendees: e.attendeeEmails.map((email) => ({ email })),
      conferenceData: { createRequest: { requestId: e.requestId, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
      reminders: { useDefault: true },
    }),
  });
  const meetLink = event.hangoutLink ?? event.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri ?? '';
  return { eventId: event.id, meetLink, calendarUrl: event.htmlLink ?? '' };
}

/** Cancela el evento y avisa a los invitados. */
export async function deleteEvent(organizerId: string, eventId: string) {
  await calendarFetch(organizerId, `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: 'DELETE',
  });
}

/** Revoca el acceso a Google y olvida el refresh token. */
export async function disconnectCalendar(userId: string) {
  const t = one<TokenRow>('SELECT * FROM oauth_tokens WHERE user_id = :userId', { userId });
  if (t?.refresh_token) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t.refresh_token)}`, { method: 'POST' }).catch(
      () => undefined
    );
  }
  // Al revocar, Google invalida también el resto de permisos de este token.
  run("UPDATE oauth_tokens SET refresh_token = NULL, scope = '' WHERE user_id = :userId", { userId });
}
