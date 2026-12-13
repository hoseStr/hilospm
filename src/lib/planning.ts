/**
 * Asignación por rol y planificación de sprints.
 * Funciones puras: el cliente calcula la propuesta, el líder la revisa y el servidor la guarda.
 */
import type { Area, Sprint, Task, TaskPriority, TeamMember } from '../types';

/** Horas de trabajo estimadas por story point, para calcular la carga de cada persona. */
export const HOURS_PER_POINT = 4;
/** Parte de la jornada que se dedica a las historias (el resto: reuniones, soporte...). */
export const FOCUS_FACTOR = 0.8;

export const AREAS: Area[] = ['Frontend', 'Backend', 'Base de datos', 'QA', 'Diseño UI/UX', 'DevOps', 'Gestión'];

export const AREA_STYLE: Record<Area, string> = {
  Frontend: 'text-info bg-info-soft border-info-line',
  Backend: 'text-success bg-success-soft border-success-line',
  'Base de datos': 'text-warning bg-warning-soft border-warning-line',
  QA: 'text-danger bg-danger-soft border-danger-line',
  'Diseño UI/UX': 'text-pink bg-pink-soft border-pink-line',
  DevOps: 'text-orange bg-orange-soft border-orange-line',
  Gestión: 'text-ink bg-surface-3 border-line-strong',
};

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Palabras del rol de una persona que indican cada área, con su peso (3 = rol principal). */
const ROLE_KEYWORDS: Record<Area, [string, number][]> = {
  Frontend: [['frontend', 3], ['front', 3], ['ui', 2], ['fullstack', 2], ['mobile', 2], ['web', 1]],
  Backend: [['backend', 3], ['back', 3], ['fullstack', 2], ['api', 2], ['arquitect', 1]],
  'Base de datos': [['dba', 3], ['datos', 3], ['data', 3], ['backend', 2], ['fullstack', 1]],
  QA: [['qa', 3], ['tester', 3], ['test', 3], ['calidad', 3]],
  'Diseño UI/UX': [['disenador', 3], ['diseno', 3], ['ux', 3], ['ui', 2], ['frontend', 1]],
  DevOps: [['devops', 3], ['sre', 3], ['infra', 2], ['cloud', 2], ['backend', 1]],
  Gestión: [['scrum', 3], ['product owner', 3], ['lider', 2], ['lead', 2], ['manager', 2]],
};

/** Qué tan bien encaja un rol (texto libre) con un área: 0 a 3. */
export function roleScore(area: Area | '', jobRole: string): number {
  if (!area) return 0;
  const role = normalize(jobRole);
  return ROLE_KEYWORDS[area].reduce((best, [kw, w]) => (new RegExp(`\\b${kw}`).test(role) ? Math.max(best, w) : best), 0);
}

/** Palabras del título o las etiquetas de una historia que delatan su área (para tareas sin área). */
const TASK_KEYWORDS: [Area, RegExp][] = [
  ['Base de datos', /\b(base de datos|database|sql|postgres|mysql|mongo|indices|migracion|esquema|tabla)/],
  ['QA', /\b(qa|pruebas?|tests?|testing|playwright|cypress|e2e|calidad)\b/],
  ['DevOps', /\b(devops|ci\/cd|ci|cd|pipeline|docker|kubernetes|k8s|despliegue|deploy|infraestructura|github actions)\b/],
  ['Diseño UI/UX', /\b(ux|ui\/ux|figma|prototipo|wireframe|diseno)\b/],
  ['Frontend', /\b(frontend|react|vue|angular|css|tailwind|pantalla|vista|componente|mobile|responsive)\b/],
  ['Backend', /\b(backend|api|endpoint|webhook|servidor|auth|autenticacion|seguridad|security|integracion)\b/],
];

export function inferArea(task: Pick<Task, 'title' | 'tags'> & { area?: string }): Area | '' {
  if (task.area && AREAS.includes(task.area as Area)) return task.area as Area;
  const text = normalize([task.title, ...task.tags].join(' '));
  return TASK_KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? '';
}

/** Puntos que una persona puede asumir en un sprint de `weeks` semanas. */
export const memberCapacity = (m: TeamMember, weeks: number) =>
  Math.round(((m.weeklyHours || 0) * weeks * FOCUS_FACTOR) / HOURS_PER_POINT);

export interface AssigneePick {
  id: string;
  reason: string;
}

/**
 * Elige responsable: primero el rol que encaja con el área, luego las tecnologías
 * que coinciden con las etiquetas y, a igualdad, quien tenga menos carga.
 * `load` y `capacity` están en puntos.
 */
export function pickAssignee(
  task: { area: Area | ''; tags: string[]; storyPoints?: number },
  members: TeamMember[],
  load: Map<string, number> = new Map(),
  capacity: Map<string, number> = new Map()
): AssigneePick {
  const tags = task.tags.map(normalize);
  let best: AssigneePick = { id: '', reason: '' };
  let bestScore = -Infinity;
  for (const m of members) {
    const rs = roleScore(task.area, m.role);
    const techs = m.technologies.map((t) => normalize(t.name));
    const tech = Math.min(2, tags.filter((tag) => techs.some((t) => t.includes(tag) || tag.includes(t))).length);
    const cap = capacity.get(m.id) ?? memberCapacity(m, 1);
    const used = (load.get(m.id) ?? 0) + (task.storyPoints ?? 0);
    const ratio = cap > 0 ? used / cap : 2;
    const score = rs * 10 + tech * 3 - ratio * 6 - (ratio > 1 ? 15 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = {
        id: m.id,
        reason: rs > 0 ? `rol ${m.role}` : tech > 0 ? 'por sus tecnologías' : 'menor carga',
      };
    }
  }
  return best;
}

/** Definición de Listo por defecto (cuando no la propone la IA). */
export function defaultDefinitionOfDone(area: Area | ''): string[] {
  const specific: Record<Area, string> = {
    Frontend: 'Probado en móvil y escritorio',
    Backend: 'Pruebas automatizadas de los endpoints',
    'Base de datos': 'Migración probada en el entorno de pruebas',
    QA: 'Casos de prueba documentados y ejecutados',
    'Diseño UI/UX': 'Prototipo validado con el cliente',
    DevOps: 'Desplegado en el entorno de pruebas',
    Gestión: 'Acordado con el equipo y el cliente',
  };
  return ['Criterios de aceptación verificados', 'Código revisado en un pull request', ...(area ? [specific[area]] : [])];
}

/* ------------------------------------------------------------------------ */
/* Planificación de sprints                                                  */
/* ------------------------------------------------------------------------ */

const PRIORITY_RANK: Record<TaskPriority, number> = { urgente: 0, alta: 1, media: 2, baja: 3 };
const DAY = 864e5;
const MAX_NEW_SPRINTS = 12;

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseISODate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export interface PlannedTask {
  task: Task;
  area: Area | '';
  assigneeId: string;
  reason: string;
}

export interface PlannedSprint {
  /** id del sprint existente, o una clave temporal para los nuevos. */
  key: string;
  isNew: boolean;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
  /** Puntos que ya tenía comprometidos antes de planificar. */
  committed: number;
  capacity: number;
  tasks: PlannedTask[];
}

export interface PlanOptions {
  sprintWeeks: number;
  /** Capacidad del equipo por sprint, en puntos. */
  capacity: number;
  /** Volver a asignar por rol también las historias que ya tienen responsable. */
  reassignAll: boolean;
  today?: Date;
}

/** Capacidad del equipo por sprint, en puntos. */
export const teamCapacity = (members: TeamMember[], weeks: number) => members.reduce((acc, m) => acc + memberCapacity(m, weeks), 0);

/** Historias del backlog general que faltan por planificar, en orden de prioridad. */
export function backlogToPlan(tasks: Task[], sprints: Sprint[]): Task[] {
  const backlogIds = new Set(sprints.filter((s) => s.isBacklog).map((s) => s.id));
  return tasks
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => backlogIds.has(t.sprintId) && t.status !== 'done')
    .sort((a, b) => PRIORITY_RANK[a.t.priority] - PRIORITY_RANK[b.t.priority] || a.i - b.i)
    .map(({ t }) => t);
}

/**
 * Reparte las historias del backlog en sprints respetando la prioridad: llena primero los
 * sprints en planeación que ya existen y después crea los necesarios, uno tras otro.
 * Dentro de cada sprint asigna responsables por rol sin pasarse de la capacidad de cada uno.
 */
export function planSprints(
  tasks: Task[],
  sprints: Sprint[],
  members: TeamMember[],
  opts: PlanOptions
): { sprints: PlannedSprint[]; leftover: Task[] } {
  const today = opts.today ?? new Date();
  const capacity = Math.max(1, opts.capacity);
  const toPlan = backlogToPlan(tasks, sprints);
  const memberCap = new Map(members.map((m) => [m.id, memberCapacity(m, opts.sprintWeeks)]));
  const memberIds = new Set(members.map((m) => m.id));

  const timeline = sprints.filter((s) => !s.isBacklog).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const planned: PlannedSprint[] = timeline
    .filter((s) => s.status === 'planning')
    .map((s) => {
      const own = tasks.filter((t) => t.sprintId === s.id && t.status !== 'done');
      return {
        key: s.id,
        isNew: false,
        name: s.name,
        goal: s.goal,
        startDate: s.startDate,
        endDate: s.endDate,
        committed: own.reduce((acc, t) => acc + t.storyPoints, 0),
        capacity,
        tasks: [],
      };
    });
  // Carga por persona en cada sprint, empezando por lo que ya tenían.
  const loads = new Map<string, Map<string, number>>(
    planned.map((p) => {
      const load = new Map<string, number>();
      for (const t of tasks.filter((t) => t.sprintId === p.key && t.status !== 'done' && t.assigneeId)) {
        load.set(t.assigneeId, (load.get(t.assigneeId) ?? 0) + t.storyPoints);
      }
      return [p.key, load];
    })
  );

  let lastNumber = Math.max(0, ...timeline.map((s) => Number(s.name.match(/sprint\s*(\d+)/i)?.[1] ?? 0)));
  if (lastNumber === 0) lastNumber = timeline.length;
  const lastEnd = timeline.reduce<Date | null>((acc, s) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.endDate)) return acc;
    const d = parseISODate(s.endDate);
    return !acc || d > acc ? d : acc;
  }, null);
  let nextStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (lastEnd && lastEnd.getTime() + DAY > nextStart.getTime()) nextStart = new Date(lastEnd.getTime() + DAY);

  const addSprint = (): PlannedSprint | null => {
    if (planned.filter((p) => p.isNew).length >= MAX_NEW_SPRINTS) return null;
    const start = new Date(nextStart);
    const end = new Date(start.getTime() + (opts.sprintWeeks * 7 - 1) * DAY);
    nextStart = new Date(end.getTime() + DAY);
    lastNumber += 1;
    const s: PlannedSprint = {
      key: `nuevo-${lastNumber}`,
      isNew: true,
      name: `Sprint ${lastNumber}`,
      goal: '',
      startDate: toISODate(start),
      endDate: toISODate(end),
      committed: 0,
      capacity,
      tasks: [],
    };
    planned.push(s);
    loads.set(s.key, new Map());
    return s;
  };

  const leftover: Task[] = [];
  let index = 0;
  for (const task of toPlan) {
    // Avanza solo hacia adelante: así una historia más prioritaria nunca queda después de otra menos prioritaria.
    let target: PlannedSprint | undefined = planned[index];
    while (target && target.committed + sumPoints(target) + task.storyPoints > target.capacity && sumPoints(target) + target.committed > 0) {
      target = planned[++index];
    }
    if (!target) target = addSprint() ?? undefined;
    if (!target) {
      leftover.push(task);
      continue;
    }
    index = planned.indexOf(target);

    const area = inferArea(task);
    const load = loads.get(target.key)!;
    let pick: AssigneePick;
    if (!opts.reassignAll && task.assigneeId && memberIds.has(task.assigneeId)) {
      pick = { id: task.assigneeId, reason: 'ya asignada' };
    } else {
      pick = pickAssignee({ area, tags: task.tags, storyPoints: task.storyPoints }, members, load, memberCap);
    }
    if (pick.id) load.set(pick.id, (load.get(pick.id) ?? 0) + task.storyPoints);
    target.tasks.push({ task, area, assigneeId: pick.id, reason: pick.reason });
  }

  for (const s of planned) {
    if (s.isNew && s.tasks.length) {
      s.goal = `Entregar: ${s.tasks
        .slice(0, 3)
        .map((t) => t.task.title)
        .join('; ')}`.slice(0, 480);
    }
  }
  return { sprints: planned.filter((s) => s.tasks.length > 0), leftover };
}

const sumPoints = (s: PlannedSprint) => s.tasks.reduce((acc, t) => acc + t.task.storyPoints, 0);
