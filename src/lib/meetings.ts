import type { MeetingType } from '../types';

export const MEETING_TYPES: MeetingType[] = ['requirements', 'daily', 'sprint_planning', 'retrospective', 'demo'];

export const MEETING_LABEL: Record<MeetingType, string> = {
  requirements: 'Levantamiento',
  daily: 'Daily',
  sprint_planning: 'Sprint Planning',
  retrospective: 'Retrospectiva',
  demo: 'Demo',
};

export const MEETING_TITLE: Record<MeetingType, string> = {
  requirements: 'Levantamiento de requerimientos',
  daily: 'Daily Standup',
  sprint_planning: 'Sprint Planning',
  retrospective: 'Retrospectiva del Sprint',
  demo: 'Sprint Demo',
};

export const DEFAULT_DURATION: Record<MeetingType, number> = {
  requirements: 60,
  daily: 15,
  sprint_planning: 60,
  retrospective: 45,
  demo: 45,
};

/** Jornada en la que se buscan huecos (hora local de quien agenda). */
export const WORKDAY = { startHour: 8, endHour: 19 };
const STEP_MINUTES = 30;

export interface Interval {
  start: number;
  end: number;
}

export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/** Horas de inicio, cada 30 minutos dentro de la jornada, que no chocan con ningún bloque ocupado. */
export function freeSlots(day: Date, durationMinutes: number, busy: Interval[], now = Date.now()): Date[] {
  const from = new Date(day);
  from.setHours(WORKDAY.startHour, 0, 0, 0);
  const until = new Date(day);
  until.setHours(WORKDAY.endHour, 0, 0, 0);
  const slots: Date[] = [];
  for (let t = from.getTime(); t + durationMinutes * 60_000 <= until.getTime(); t += STEP_MINUTES * 60_000) {
    if (t < now) continue;
    const slot = { start: t, end: t + durationMinutes * 60_000 };
    if (!busy.some((b) => overlaps(slot, b))) slots.push(new Date(t));
  }
  return slots;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Separa una lista de correos escrita a mano. Devuelve los válidos y los que no lo son. */
export function parseEmails(text: string): { valid: string[]; invalid: string[] } {
  const parts = text
    .split(/[\s,;]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  return {
    valid: [...new Set(parts.filter((p) => EMAIL_RE.test(p)))],
    invalid: parts.filter((p) => !EMAIL_RE.test(p)),
  };
}
