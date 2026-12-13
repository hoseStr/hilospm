import { MeetingType, Task, TaskStatus, TeamMember, VoiceAction } from '../types';
import { nextWorkday } from './dates';

/**
 * Intérprete de comandos sin IA. Se usa cuando el servidor no tiene clave de
 * Gemini o la llamada falla. Si no identifica con seguridad la tarea o la
 * persona, devuelve "unknown" en vez de adivinar.
 */

const STOPWORDS = new Set([
  'para', 'como', 'con', 'los', 'las', 'del', 'una', 'uno', 'que', 'por', 'sus', 'este', 'esta',
  'tarea', 'tareas', 'mover', 'marcar', 'asignar', 'pasar', 'poner', 'crear', 'nueva', 'agendar',
  'completada', 'completado', 'terminada', 'hecha', 'hecho', 'revision', 'progreso', 'curso',
]);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function keywords(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

/** Tarea cuyo título comparte más palabras con el comando. Exige al menos 1 coincidencia clara. */
export function findTask(command: string, tasks: Task[]): Task | null {
  // Si el comando trae el título entre comillas, se usa solo esa parte.
  const quoted = command.match(/["“”«»']([^"“”«»']{3,})["“”«»']/);
  const source = quoted ? quoted[1] : command;
  const words = new Set(keywords(source));
  if (words.size === 0) return null;

  let best: { task: Task; score: number } | null = null;
  let tie = false;
  for (const task of tasks) {
    const titleWords = keywords(task.title);
    const score = titleWords.filter((w) => words.has(w)).length / Math.max(1, Math.min(words.size, titleWords.length));
    if (score === 0) continue;
    if (!best || score > best.score) {
      best = { task, score };
      tie = false;
    } else if (score === best.score) {
      tie = true;
    }
  }
  if (!best || tie || best.score < 0.34) return null;
  return best.task;
}

export function findMember(command: string, members: TeamMember[]): TeamMember | null {
  const text = ` ${normalize(command)} `;
  const matches = members.filter((m) => {
    const first = normalize(m.name).split(' ')[0];
    return first.length > 1 && text.includes(` ${first} `);
  });
  return matches.length === 1 ? matches[0] : null;
}

function detectStatus(text: string): TaskStatus | null {
  if (/\b(completad[ao]|terminad[ao]|finalizad[ao]|hech[ao]|lista|cerrad[ao]|done)\b/.test(text)) return 'done';
  if (/\b(revision|qa|review)\b/.test(text)) return 'review';
  if (/\b(en progreso|en curso|in progress|empezar|iniciar|trabajando)\b/.test(text)) return 'in_progress';
  if (/\b(backlog|por hacer|pendiente)\b/.test(text)) return 'backlog';
  return null;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6,
};

/** Entiende "hoy", "mañana", "pasado mañana", "el jueves" y "a las 9:30 am". */
export function parseMeetingDate(text: string, now = new Date()): Date {
  let date: Date | null = null;
  if (/\bpasado manana\b/.test(text)) {
    date = new Date(now);
    date.setDate(date.getDate() + 2);
  } else if (/\bmanana\b/.test(text)) {
    date = new Date(now);
    date.setDate(date.getDate() + 1);
  } else if (/\bhoy\b/.test(text)) {
    date = new Date(now);
  } else {
    for (const [name, dow] of Object.entries(WEEKDAYS)) {
      if (new RegExp(`\\b${name}\\b`).test(text)) {
        date = new Date(now);
        const diff = (dow - date.getDay() + 7) % 7 || 7;
        date.setDate(date.getDate() + diff);
        break;
      }
    }
  }
  if (!date) date = nextWorkday(now);

  let hours = 9;
  let minutes = 30;
  // normalize() convierte "09:30" en "09 30", por eso se acepta espacio como separador.
  const time = text.match(/\b(?:a las|a la)\s+(\d{1,2})(?:[:.h ](\d{2}))?\s*(am|pm|a m|p m)?\b/);
  if (time) {
    hours = Number(time[1]);
    minutes = time[2] ? Number(time[2]) : 0;
    const suffix = time[3]?.replace(' ', '');
    if (suffix === 'pm' && hours < 12) hours += 12;
    if (suffix === 'am' && hours === 12) hours = 0;
    if (!suffix && hours >= 1 && hours <= 6) hours += 12; // "a las 3" en horario laboral = 15:00
  }
  date.setHours(hours, minutes, 0, 0);
  return date;
}

const DEFAULT_DURATION: Record<MeetingType, number> = {
  requirements: 60,
  daily: 15,
  sprint_planning: 60,
  retrospective: 45,
  demo: 45,
};

const MEETING_TITLES: Record<MeetingType, string> = {
  requirements: 'Levantamiento de requerimientos',
  daily: 'Daily Standup',
  sprint_planning: 'Sprint Planning',
  retrospective: 'Retrospectiva del Sprint',
  demo: 'Sprint Demo',
};

export function parseCommandLocally(command: string, tasks: Task[], members: TeamMember[]): VoiceAction {
  const text = normalize(command);
  const unknown = (reply: string): VoiceAction => ({ action: 'unknown', reply, source: 'local' });

  // Reuniones
  if (/\b(agendar|agenda|programar|convocar)\b/.test(text) || /\b(reunion|daily|planning|retro|retrospectiva|demo|levantamiento)\b/.test(text) && !/\btarea\b/.test(text)) {
    let type: MeetingType = 'daily';
    if (/levantamiento|requerimientos|requisitos|cliente/.test(text)) type = 'requirements';
    else if (/planning|planeacion|planificacion/.test(text)) type = 'sprint_planning';
    else if (/retro/.test(text)) type = 'retrospective';
    else if (/\bdemo\b|review|revision de sprint/.test(text)) type = 'demo';
    const start = parseMeetingDate(text);
    const minutes = text.match(/(\d+)\s*(min|minutos)/);
    return {
      action: 'schedule_meeting',
      meeting: {
        title: MEETING_TITLES[type],
        type,
        startISO: start.toISOString(),
        durationMinutes: minutes ? Number(minutes[1]) : DEFAULT_DURATION[type],
      },
      reply: `${MEETING_TITLES[type]} agendada.`,
      source: 'local',
    };
  }

  // Crear tarea
  if (/\b(crear|nueva|agregar|anadir)\b.*\btarea\b|\btarea nueva\b/.test(text)) {
    const quoted = command.match(/["“”«»']([^"“”«»']{3,})["“”«»']/);
    const member = findMember(command, members);
    const points = text.match(/(\d+)\s*(puntos|pts|pt)\b/);
    let title = quoted?.[1] ?? command
      .replace(/(crear|nueva|agregar|añadir|anadir)\s+(una\s+)?tarea(\s+nueva)?/i, '')
      .replace(/\s+para\s+\p{L}+/iu, '')
      .replace(/\s+con\s+\d+\s*(puntos|pts|pt)\b/i, '')
      .replace(/\s+(con\s+)?(prioridad\s+)?(urgente|alta|media|baja)\s*$/i, '')
      .trim();
    title = title.replace(/^[:\-\s]+/, '');
    if (title.length < 4) return unknown('¿Cómo se llama la tarea? Prueba: Crear tarea "Optimizar queries" para Sofía con 3 puntos.');
    const priority = /\burgente\b/.test(text) ? 'urgente' : /\balta\b/.test(text) ? 'alta' : /\bbaja\b/.test(text) ? 'baja' : 'media';
    return {
      action: 'create_task',
      newTask: {
        title: title.charAt(0).toUpperCase() + title.slice(1),
        description: `Creada por comando: "${command.trim()}"`,
        storyPoints: points ? Number(points[1]) : 3,
        priority,
        assigneeId: member?.id ?? '',
        tags: ['Voz'],
      },
      reply: member ? `Tarea creada y asignada a ${member.name}.` : 'Tarea creada sin responsable.',
      source: 'local',
    };
  }

  // Asignar
  if (/\b(asignar|asigna|asignale|pasa|pasale|ponle|reasignar|reasigna)\b/.test(text)) {
    const member = findMember(command, members);
    // Se quita el nombre de la persona para que no cuente como palabra del título.
    const withoutName = member ? command.split(member.name.split(' ')[0]).join(' ') : command;
    const task = findTask(withoutName, tasks);
    if (!member) return unknown('No identifiqué a quién asignar la tarea. Usa el nombre de pila de un miembro del equipo.');
    if (!task) return unknown('No encontré esa tarea. Escribe parte del título entre comillas.');
    return {
      action: 'assign',
      taskId: task.id,
      memberId: member.id,
      reply: `"${task.title}" asignada a ${member.name}.`,
      source: 'local',
    };
  }

  // Cambiar estado
  const status = detectStatus(text);
  if (status) {
    const task = findTask(command, tasks);
    if (!task) return unknown('No encontré esa tarea. Escribe parte del título entre comillas.');
    return { action: 'update_status', taskId: task.id, status, reply: `"${task.title}" actualizada.`, source: 'local' };
  }

  return unknown('No entendí la orden. Prueba con: Asignar "Migrar base de datos" a Mateo, o Marcar "Pipeline CI/CD" como completada.');
}
