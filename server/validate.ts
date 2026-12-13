/**
 * Validación mínima de entradas. Cada función lanza HttpError(400) con un mensaje
 * en español que el frontend muestra tal cual.
 */

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const TASK_STATUSES = ['backlog', 'in_progress', 'review', 'done'] as const;
export const PRIORITIES = ['baja', 'media', 'alta', 'urgente'] as const;
export const POINTS = [1, 2, 3, 5, 8, 13] as const;
/** Áreas técnicas de una historia: determinan qué rol la recibe al planificar. */
export const AREAS = ['Frontend', 'Backend', 'Base de datos', 'QA', 'Diseño UI/UX', 'DevOps', 'Gestión'] as const;
export const MEETING_TYPES = ['requirements', 'daily', 'sprint_planning', 'retrospective', 'demo'] as const;
export const ACTIVE_STATUSES = ['Disponible', 'En reunión', 'Fuera de horario'] as const;
export const SKILL_LEVELS = ['Básico', 'Intermedio', 'Avanzado', 'Experto'] as const;

export function str(value: unknown, field: string, opts: { max?: number; required?: boolean } = {}): string {
  const { max = 500, required = false } = opts;
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `Falta el campo "${field}".`);
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `"${field}" debe ser texto.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new HttpError(400, `"${field}" no puede estar vacío.`);
  if (trimmed.length > max) throw new HttpError(400, `"${field}" supera los ${max} caracteres.`);
  return trimmed;
}

export function oneOf<T extends readonly (string | number)[]>(value: unknown, allowed: T, field: string): T[number] {
  if (!allowed.includes(value as T[number])) {
    throw new HttpError(400, `"${field}" debe ser uno de: ${allowed.join(', ')}.`);
  }
  return value as T[number];
}

export function int(value: unknown, field: string, min: number, max: number): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
    throw new HttpError(400, `"${field}" debe ser un entero entre ${min} y ${max}.`);
  }
  return n;
}

export function stringList(value: unknown, field: string, maxItems = 20, maxLen = 60): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HttpError(400, `"${field}" debe ser una lista.`);
  return value
    .slice(0, maxItems)
    .map((v) => str(v, field, { max: maxLen }))
    .filter(Boolean);
}

export function isoDate(value: unknown, field: string): string {
  const s = str(value, field, { required: true, max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) {
    throw new HttpError(400, `"${field}" debe tener el formato AAAA-MM-DD.`);
  }
  return s;
}

export function isoDateTime(value: unknown, field: string): string {
  const s = str(value, field, { required: true, max: 40 });
  const t = Date.parse(s);
  if (Number.isNaN(t)) throw new HttpError(400, `"${field}" no es una fecha válida.`);
  return new Date(t).toISOString();
}

export function technologies(value: unknown): { name: string; level: string }[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HttpError(400, '"technologies" debe ser una lista.');
  return value.slice(0, 30).map((t) => ({
    name: str(t?.name, 'technologies.name', { required: true, max: 60 }),
    level: oneOf(t?.level ?? 'Avanzado', SKILL_LEVELS, 'technologies.level'),
  }));
}

/** Usuario de GitHub: letras, números y guiones, máximo 39 caracteres. */
export function githubUsername(value: unknown): string {
  const s = str(value, 'githubUsername', { max: 39 }).replace(/^@/, '');
  if (s && !/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(s)) {
    throw new HttpError(400, 'El usuario de GitHub no es válido.');
  }
  return s;
}

export function email(value: unknown, field = 'email'): string {
  const s = str(value, field, { max: 254 }).toLowerCase();
  if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new HttpError(400, 'El correo no es válido.');
  return s;
}
