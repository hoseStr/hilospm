/**
 * Paso 6: comunicación automatizada.
 * - Actas de reunión (IA, o un resumen local sin IA), editables y enviadas a los asistentes.
 * - Resumen de la planificación de sprints para el equipo.
 * - Reporte de progreso del sprint, a pedido o cada viernes.
 * Cada envío queda en el historial del proyecto (trazabilidad), salga o no el correo.
 */
import type { Request, Router } from 'express';
import { all, newId, nowISO, one, parseJsonArray, run } from './db.ts';
import {
  getMeeting,
  listMeetings,
  listMembers,
  listSprints,
  listTasks,
  parseMinutes,
  toMeeting,
  toProject,
  type ProjectRow,
} from './models.ts';
import { handle } from './http.ts';
import { aiMinutes, type MinutesContent } from './ai.ts';
import { emailFrame, escapeHtml, heading, list, mailEnabled, muted, para, sendMail } from './mailer.ts';
import { HttpError, email as emailField, int, str, stringList } from './validate.ts';

export type CommKind = 'acta' | 'planificacion' | 'progreso';
type Member = ReturnType<typeof listMembers>[number];
type MeetingRow = NonNullable<ReturnType<typeof getMeeting>>;

/** URL de la app para los enlaces de los correos (también en los envíos automáticos, sin request). */
export function baseUrl(req?: Request): string {
  const configured = process.env.APP_URL;
  if (configured && configured !== 'MY_APP_URL') return configured.replace(/\/$/, '');
  if (req) return `${req.protocol}://${req.get('host')}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

const dateFmt = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return y ? new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d)) : iso;
};
const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const e = escapeHtml;

/* ------------------------------------------------------------------------ */
/* Historial y envío                                                         */
/* ------------------------------------------------------------------------ */

interface CommRow {
  id: string;
  kind: CommKind;
  subject: string;
  recipients: string;
  status: 'enviado' | 'simulado' | 'sin_smtp' | 'error';
  detail: string;
  automatic: number;
  created_at: string;
  created_by_name: string | null;
}

const toCommunication = (c: CommRow) => ({
  id: c.id,
  kind: c.kind,
  subject: c.subject,
  recipients: parseJsonArray<string>(c.recipients),
  status: c.status,
  detail: c.detail,
  automatic: c.automatic === 1,
  createdByName: c.created_by_name ?? '',
  createdAt: c.created_at,
});
export type Communication = ReturnType<typeof toCommunication>;

const COMM_SELECT = `SELECT c.id, c.kind, c.subject, c.recipients, c.status, c.detail, c.automatic, c.created_at, u.name AS created_by_name
  FROM communications c LEFT JOIN users u ON u.id = c.created_by`;

export const listCommunications = (projectId: string) =>
  all<CommRow>(`${COMM_SELECT} WHERE c.project_id = :projectId ORDER BY c.created_at DESC LIMIT 50`, { projectId }).map(toCommunication);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function record(
  project: ProjectRow,
  data: Omit<CommRow, 'id' | 'created_at' | 'created_by_name'> & { html: string; createdBy: string | null },
  createdAt = nowISO()
) {
  const id = newId();
  run(
    `INSERT INTO communications (id, project_id, kind, subject, recipients, status, detail, html, automatic, created_by, created_at)
     VALUES (:id, :p, :kind, :subject, :recipients, :status, :detail, :html, :automatic, :createdBy, :now)`,
    { id, p: project.id, ...data, now: createdAt }
  );
  return toCommunication(one<CommRow>(`${COMM_SELECT} WHERE c.id = :id`, { id })!);
}

/**
 * Envía un correo a varios destinatarios y lo registra en el historial. No lanza: si el SMTP
 * falla, queda registrado como error. En proyectos de ejemplo y con direcciones .example
 * nunca sale un correo real.
 */
export async function communicate(opts: {
  project: ProjectRow;
  kind: CommKind;
  subject: string;
  text: string;
  html: string;
  recipients: string[];
  userId: string | null;
  replyTo?: string;
  automatic?: boolean;
}): Promise<Communication> {
  const recipients = [...new Set(opts.recipients.map((r) => r.trim().toLowerCase()).filter((r) => EMAIL_RE.test(r)))];
  const real = recipients.filter((r) => !r.endsWith('.example'));
  let status: CommRow['status'];
  let detail = '';
  if (opts.project.is_demo) {
    status = 'simulado';
    detail = 'Proyecto de ejemplo: no se envían correos reales.';
  } else if (real.length === 0) {
    status = 'simulado';
    detail = 'No hay destinatarios con un correo real.';
  } else if (!mailEnabled) {
    status = 'sin_smtp';
    detail = 'El servidor no tiene SMTP_URL configurado: el correo no salió.';
  } else {
    try {
      await sendMail({ to: real.join(', '), subject: opts.subject, text: opts.text, html: opts.html, replyTo: opts.replyTo });
      status = 'enviado';
      if (real.length < recipients.length) detail = `${recipients.length - real.length} direcciones de ejemplo omitidas.`;
    } catch (err) {
      console.error(`[communications] Falló el envío de "${opts.subject}":`, err);
      status = 'error';
      detail = 'El servidor de correo rechazó el envío.';
    }
  }
  return record(opts.project, {
    kind: opts.kind,
    subject: opts.subject,
    recipients: JSON.stringify(recipients),
    status,
    detail,
    html: opts.html,
    automatic: opts.automatic ? 1 : 0,
    createdBy: opts.userId,
  });
}

/* ------------------------------------------------------------------------ */
/* Actas                                                                     */
/* ------------------------------------------------------------------------ */

/** Acta sin IA: resumen con las primeras frases y acuerdos o compromisos por palabras clave. */
export function localMinutes(notes: string, people: string[]): MinutesContent {
  const sentences = notes
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[\p{L} ]{2,40}(\([^)]*\))?:\s*/u, '').trim()) // quita "Laura (finanzas): "
    .filter((s) => s.length > 3);
  const pick = (re: RegExp) => sentences.filter((s) => re.test(s)).slice(0, 8);
  const firstNames = people.map((p) => p.split(' ')[0]).filter((n) => n.length > 2);
  const actionItems = sentences
    .filter((s) => /\b(har[áa]|haremos|se encarga|prepara|enviar[áa]|revisar[áa]|debe|tiene que|queda a cargo)\b/i.test(s))
    .slice(0, 8)
    .map((task) => ({ task, owner: firstNames.find((n) => task.includes(n)) ?? '', due: '' }));
  return {
    summary: sentences.slice(0, 3).join(' ').slice(0, 600),
    decisions: pick(/\b(acord|decid|aprob|necesit|vamos a|se har[áa]|prioridad|primero)/i),
    actionItems,
    nextSteps: pick(/\b(pr[óo]xim|siguiente|despu[ée]s|segunda fase|fase 2|puede esperar|pendiente)/i),
  };
}

function meetingPeople(meeting: MeetingRow, members: Member[]) {
  const ids: string[] = parseJsonArray<string>(meeting.attendee_ids);
  const attendees = members.filter((m) => ids.includes(m.id) || m.id === meeting.organizer_id);
  const guests: string[] = parseJsonArray<string>(meeting.guest_emails);
  return { attendees, guests };
}

async function generateMinutes(project: ProjectRow, meeting: MeetingRow) {
  if (!meeting.notes.trim()) throw new HttpError(400, 'La reunión no tiene notas ni transcripción para redactar el acta.');
  const { attendees, guests } = meetingPeople(meeting, listMembers(project.team_id));
  const names = [...attendees.map((a) => a.name), ...guests];
  const ai = await aiMinutes({
    title: meeting.title,
    date: dateFmt.format(new Date(meeting.start_iso)),
    attendees: names,
    notes: meeting.notes,
  });
  const minutes = { ...(ai ?? localMinutes(meeting.notes, names)), source: ai ? 'ia' : 'local', generatedAt: nowISO() };
  run("UPDATE meetings SET minutes = :minutes, minutes_sent_at = '' WHERE id = :id", { id: meeting.id, minutes: JSON.stringify(minutes) });
  return minutes;
}

function minutesEmail(project: ProjectRow, meeting: MeetingRow, url: string) {
  const minutes = parseMinutes(meeting.minutes)!;
  const { attendees, guests } = meetingPeople(meeting, listMembers(project.team_id));
  const when = dateFmt.format(new Date(meeting.start_iso));
  const who = [...attendees.map((a) => a.name), ...guests].join(', ') || 'sin registrar';
  const items = minutes.actionItems.map(
    (a) => `${e(a.task)}${a.owner ? ` — <b>${e(a.owner)}</b>` : ''}${a.due ? ` ${muted(`(${e(a.due)})`)}` : ''}`
  );
  const subject = `Acta: ${meeting.title} · ${project.name}`;
  const html = emailFrame({
    title: `Acta de reunión: ${e(meeting.title)}`,
    body: [
      para(`${muted('Proyecto:')} ${e(project.name)}<br>${muted('Fecha:')} ${e(when)}<br>${muted('Asistentes:')} ${e(who)}`),
      heading('Resumen'),
      para(e(minutes.summary)),
      heading('Decisiones y acuerdos'),
      list(minutes.decisions.map(e)),
      heading('Compromisos'),
      list(items),
      heading('Próximos pasos'),
      list(minutes.nextSteps.map(e)),
    ].join(''),
    buttonLabel: 'Ver en HiloSPM',
    buttonUrl: `${url}/#/meetings`,
    footer: `Acta ${minutes.source === 'ia' ? 'redactada con IA a partir de' : 'resumida a partir de'} las notas de la reunión. Si algo no es correcto, responde a este correo.`,
  });
  const text = [
    `ACTA DE REUNIÓN: ${meeting.title}`,
    `Proyecto: ${project.name}`,
    `Fecha: ${when}`,
    `Asistentes: ${who}`,
    '',
    'RESUMEN',
    minutes.summary,
    '',
    'DECISIONES Y ACUERDOS',
    ...minutes.decisions.map((d) => `- ${d}`),
    '',
    'COMPROMISOS',
    ...minutes.actionItems.map((a) => `- ${a.task}${a.owner ? ` (${a.owner})` : ''}${a.due ? ` [${a.due}]` : ''}`),
    '',
    'PRÓXIMOS PASOS',
    ...minutes.nextSteps.map((n) => `- ${n}`),
    '',
    `Ver en HiloSPM: ${url}/#/meetings`,
  ].join('\n');
  return { subject, text, html, recipients: [...attendees.map((a) => a.email), ...guests] };
}

async function sendMinutes(project: ProjectRow, meeting: MeetingRow, url: string, userId: string | null, replyTo?: string, automatic = false) {
  const mail = minutesEmail(project, meeting, url);
  const communication = await communicate({ project, kind: 'acta', ...mail, userId, replyTo, automatic });
  if (communication.status !== 'error') {
    run('UPDATE meetings SET minutes_sent_at = :now WHERE id = :id', { id: meeting.id, now: communication.createdAt });
  }
  return communication;
}

/**
 * Envío automático del acta (si el proyecto lo tiene activo): al guardar las notas de una
 * reunión que ya terminó y cuya acta aún no se envió. Corre en segundo plano.
 */
export function maybeAutoMinutes(project: ProjectRow, meetingId: string, url: string): Promise<void> | undefined {
  if (!project.auto_minutes) return;
  const meeting = getMeeting(project.id, meetingId);
  if (!meeting || !meeting.notes.trim() || meeting.minutes_sent_at) return;
  if (Date.parse(meeting.start_iso) + meeting.duration_minutes * 60_000 > Date.now()) return; // aún no termina
  return (async () => {
    try {
      await generateMinutes(project, meeting);
      await sendMinutes(project, getMeeting(project.id, meetingId)!, url, null, undefined, true);
    } catch (err) {
      console.error('[communications] Falló el acta automática:', err);
      record(project, {
        kind: 'acta',
        subject: `Acta: ${meeting.title} · ${project.name}`,
        recipients: '[]',
        status: 'error',
        detail: `No se pudo generar el acta: ${err instanceof Error ? err.message : 'error desconocido'}`,
        html: '',
        automatic: 1,
        createdBy: null,
      });
    }
  })();
}

function minutesFromBody(body: Record<string, unknown>, previous: ReturnType<typeof parseMinutes>) {
  const raw = Array.isArray(body.actionItems) ? body.actionItems.slice(0, 30) : [];
  return {
    summary: str(body.summary, 'summary', { max: 3000, required: true }),
    decisions: stringList(body.decisions, 'decisions', 30, 500),
    actionItems: raw
      .map((a: Record<string, unknown>) => ({
        task: str(a?.task, 'actionItems.task', { max: 500 }),
        owner: str(a?.owner, 'actionItems.owner', { max: 100 }),
        due: str(a?.due, 'actionItems.due', { max: 60 }),
      }))
      .filter((a) => a.task),
    nextSteps: stringList(body.nextSteps, 'nextSteps', 30, 500),
    source: previous?.source ?? 'local',
    generatedAt: previous?.generatedAt ?? nowISO(),
  };
}

/* ------------------------------------------------------------------------ */
/* Reporte de progreso                                                       */
/* ------------------------------------------------------------------------ */

const STATUS_LABEL: Record<string, string> = { backlog: 'Por hacer', in_progress: 'En progreso', review: 'En revisión', done: 'Completada' };

export function buildProgressReport(project: ProjectRow, sprintId: string | undefined, url: string, now = new Date()) {
  const sprints = listSprints(project.id);
  const timeline = sprints.filter((s) => !s.isBacklog);
  const sprint =
    (sprintId && timeline.find((s) => s.id === sprintId)) ||
    timeline.find((s) => s.status === 'active') ||
    timeline.find((s) => s.status === 'planning') ||
    timeline.at(-1);
  if (!sprint) throw new HttpError(400, 'El proyecto todavía no tiene sprints.');

  const members = listMembers(project.team_id);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? 'Sin asignar';
  const tasks = listTasks(project.id).filter((t) => t.sprintId === sprint.id);
  const totalPoints = tasks.reduce((a, t) => a + t.storyPoints, 0);
  const donePoints = tasks.filter((t) => t.status === 'done').reduce((a, t) => a + t.storyPoints, 0);
  const percent = totalPoints ? Math.round((donePoints / totalPoints) * 100) : 0;

  // Tiempo transcurrido y días hábiles restantes.
  let elapsedPercent: number | null = null;
  let workdaysLeft: number | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(sprint.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(sprint.endDate)) {
    const [sy, sm, sd] = sprint.startDate.split('-').map(Number);
    const [ey, em, ed] = sprint.endDate.split('-').map(Number);
    const start = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed, 23, 59);
    elapsedPercent = Math.round(Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / (end.getTime() - start.getTime()))) * 100);
    workdaysLeft = 0;
    for (const d = new Date(Math.max(now.getTime(), start.getTime())); d <= end; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== 0 && d.getDay() !== 6) workdaysLeft++;
    }
  }

  const counts = Object.fromEntries(Object.keys(STATUS_LABEL).map((s) => [s, tasks.filter((t) => t.status === s).length]));
  const byMember = members
    .map((m) => {
      const own = tasks.filter((t) => t.assigneeId === m.id);
      return {
        name: m.name,
        role: m.role,
        total: own.reduce((a, t) => a + t.storyPoints, 0),
        done: own.filter((t) => t.status === 'done').reduce((a, t) => a + t.storyPoints, 0),
      };
    })
    .filter((m) => m.total > 0);

  const risks: string[] = [];
  if (sprint.status === 'active' && elapsedPercent !== null && percent + 20 < elapsedPercent) {
    risks.push(`El avance (${percent}%) va por detrás del tiempo transcurrido del sprint (${elapsedPercent}%).`);
  }
  const unassigned = tasks.filter((t) => t.status !== 'done' && !t.assigneeId);
  if (unassigned.length) risks.push(`${unassigned.length} historias abiertas sin responsable.`);
  const notReady = tasks.filter((t) => t.status === 'done' && t.definitionOfDone.some((d) => !d.done));
  if (notReady.length) risks.push(`${notReady.length} historias completadas sin cumplir toda su Definición de Listo.`);
  const inReview = tasks.filter((t) => t.status === 'review');
  if (inReview.length >= 3) risks.push(`${inReview.length} historias esperando revisión: puede formarse un cuello de botella en QA.`);

  const weekAhead = now.getTime() + 7 * 864e5;
  const meetings = listMeetings(project.id).filter((m) => {
    const t = Date.parse(m.startISO);
    return t >= now.getTime() && t <= weekAhead;
  });

  const open = tasks.filter((t) => t.status !== 'done');
  const data = {
    sprint: { id: sprint.id, name: sprint.name, goal: sprint.goal, startDate: sprint.startDate, endDate: sprint.endDate, status: sprint.status },
    totalPoints,
    donePoints,
    percent,
    elapsedPercent,
    workdaysLeft,
    counts,
    members: byMember,
    completed: tasks.filter((t) => t.status === 'done').map((t) => ({ title: t.title, assignee: nameOf(t.assigneeId), points: t.storyPoints })),
    open: open.map((t) => ({ title: t.title, assignee: nameOf(t.assigneeId), points: t.storyPoints, status: STATUS_LABEL[t.status] })),
    risks,
    meetings: meetings.map((m) => ({ title: m.title, startISO: m.startISO })),
  };

  const subject = `Reporte de progreso · ${project.name} · ${sprint.name} (${percent}%)`;
  const dates = /^\d{4}/.test(sprint.startDate) ? `${shortDate(sprint.startDate)} → ${shortDate(sprint.endDate)}` : '';
  const bar = `<div style="background:#e2e8f0;border-radius:8px;height:12px;margin:6px 0 16px"><div style="background:#5345d0;border-radius:8px;height:12px;width:${percent}%"></div></div>`;
  const html = emailFrame({
    title: `Reporte de progreso: ${e(sprint.name)}`,
    body: [
      para(
        `${muted('Proyecto:')} ${e(project.name)}${dates ? `<br>${muted('Sprint:')} ${e(dates)}` : ''}${
          sprint.goal ? `<br>${muted('Objetivo:')} ${e(sprint.goal)}` : ''
        }`
      ),
      para(
        `<b style="font-size:22px;color:#0f172a">${percent}%</b> completado · ${donePoints} de ${totalPoints} puntos${
          workdaysLeft !== null && sprint.status !== 'completed' ? ` · quedan ${workdaysLeft} días hábiles` : ''
        }`
      ),
      bar,
      para(
        Object.entries(counts)
          .map(([s, n]) => `${STATUS_LABEL[s]}: <b>${n}</b>`)
          .join(' · ')
      ),
      heading('Riesgos y alertas'),
      list(risks.map(e)),
      heading('Avance por persona'),
      list(byMember.map((m) => `${e(m.name)} ${muted(`(${e(m.role)})`)}: ${m.done} de ${m.total} pts`)),
      heading('Completadas'),
      list(data.completed.map((t) => `${e(t.title)} ${muted(`— ${e(t.assignee)}`)}`)),
      heading('En curso y pendientes'),
      list(data.open.map((t) => `${e(t.title)} ${muted(`— ${e(t.assignee)} · ${t.status} · ${t.points} pts`)}`)),
      heading('Próximas reuniones'),
      list(data.meetings.map((m) => `${e(m.title)} ${muted(`— ${e(dateFmt.format(new Date(m.startISO)))}`)}`)),
    ].join(''),
    buttonLabel: 'Abrir el tablero',
    buttonUrl: `${url}/#/kanban`,
    footer: 'Reporte generado por HiloSPM con los datos del tablero.',
  });
  const text = [
    `REPORTE DE PROGRESO: ${sprint.name} (${project.name})`,
    dates && `Sprint: ${dates}`,
    `Avance: ${percent}% (${donePoints} de ${totalPoints} puntos)${workdaysLeft !== null ? ` · quedan ${workdaysLeft} días hábiles` : ''}`,
    '',
    'RIESGOS Y ALERTAS',
    ...(risks.length ? risks.map((r) => `- ${r}`) : ['- Ninguno']),
    '',
    'AVANCE POR PERSONA',
    ...byMember.map((m) => `- ${m.name}: ${m.done} de ${m.total} pts`),
    '',
    'COMPLETADAS',
    ...data.completed.map((t) => `- ${t.title} (${t.assignee})`),
    '',
    'EN CURSO Y PENDIENTES',
    ...data.open.map((t) => `- ${t.title} (${t.assignee}, ${t.status})`),
    '',
    `Tablero: ${url}/#/kanban`,
  ]
    .filter((l) => l !== '')
    .join('\n');
  return { subject, text, html, data };
}

function reportRecipients(project: ProjectRow, includeClients: boolean) {
  const team = listMembers(project.team_id).map((m) => m.email);
  return includeClients ? [...team, ...parseJsonArray<string>(project.report_emails)] : team;
}

/** Reporte semanal automático: los viernes desde las 16:00 (hora del servidor), una vez por proyecto. */
export async function runScheduledReports(now = new Date()): Promise<Communication[]> {
  if (now.getDay() !== 5 || now.getHours() < 16) return [];
  const today = toISODate(now);
  const projects = all<ProjectRow>('SELECT * FROM projects WHERE weekly_report = 1 AND last_weekly_report < :today', { today });
  const sent: Communication[] = [];
  for (const project of projects) {
    run('UPDATE projects SET last_weekly_report = :today WHERE id = :id', { id: project.id, today });
    try {
      const report = buildProgressReport(project, undefined, baseUrl(), now);
      sent.push(
        await communicate({
          project,
          kind: 'progreso',
          subject: `[Semanal] ${report.subject}`,
          text: report.text,
          html: report.html,
          recipients: reportRecipients(project, true),
          userId: null,
          automatic: true,
        })
      );
    } catch (err) {
      console.error(`[communications] Reporte semanal de ${project.name}:`, err);
    }
  }
  return sent;
}

/* ------------------------------------------------------------------------ */
/* Resumen de planificación                                                  */
/* ------------------------------------------------------------------------ */

export async function sendPlanningSummary(project: ProjectRow, taskIds: string[], url: string, userId: string, replyTo: string) {
  const members = listMembers(project.team_id);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? 'Sin asignar';
  const tasks = listTasks(project.id).filter((t) => taskIds.includes(t.id));
  const sprints = listSprints(project.id).filter((s) => tasks.some((t) => t.sprintId === s.id));
  const sections = sprints.map((s) => {
    const own = tasks.filter((t) => t.sprintId === s.id);
    return { sprint: s, tasks: own, points: own.reduce((a, t) => a + t.storyPoints, 0) };
  });
  const loads = members
    .map((m) => ({ name: m.name, points: tasks.filter((t) => t.assigneeId === m.id).reduce((a, t) => a + t.storyPoints, 0) }))
    .filter((m) => m.points > 0);

  const subject = `Planificación de sprints · ${project.name}`;
  const html = emailFrame({
    title: `Nueva planificación: ${e(project.name)}`,
    body: [
      para(`Se planificaron <b>${tasks.length}</b> historias en <b>${sections.length}</b> ${sections.length === 1 ? 'sprint' : 'sprints'}. Cada una se asignó según el rol de la persona y el área de la historia.`),
      ...sections.flatMap(({ sprint, tasks: own, points }) => [
        heading(`${e(sprint.name)} ${muted(`· ${shortDate(sprint.startDate)} → ${shortDate(sprint.endDate)} · ${points} pts`)}`),
        list(own.map((t) => `${e(t.title)} ${muted(`— ${e(nameOf(t.assigneeId))} · ${t.storyPoints} pts${t.area ? ` · ${e(t.area)}` : ''}`)}`)),
      ]),
      heading('Carga asignada'),
      list(loads.map((l) => `${e(l.name)}: ${l.points} pts`)),
    ].join(''),
    buttonLabel: 'Ver el tablero',
    buttonUrl: `${url}/#/kanban`,
    footer: 'Si una asignación no encaja con tu disponibilidad, avísale al líder respondiendo a este correo.',
  });
  const text = [
    `PLANIFICACIÓN DE SPRINTS: ${project.name}`,
    ...sections.flatMap(({ sprint, tasks: own, points }) => [
      '',
      `${sprint.name} (${sprint.startDate} → ${sprint.endDate}, ${points} pts)`,
      ...own.map((t) => `- ${t.title} — ${nameOf(t.assigneeId)} (${t.storyPoints} pts)`),
    ]),
    '',
    `Tablero: ${url}/#/kanban`,
  ].join('\n');
  return communicate({ project, kind: 'planificacion', subject, text, html, recipients: members.map((m) => m.email), userId, replyTo });
}

/* ------------------------------------------------------------------------ */
/* Datos de la demo                                                          */
/* ------------------------------------------------------------------------ */

const DEMO_MINUTES: MinutesContent = {
  summary:
    'Finanzas del cliente explicó que hoy concilia a mano los pagos con el extracto bancario en Excel, lo que le toma dos horas diarias. Se acordó automatizar la carga del extracto CSV y el cruce de cada pago con su movimiento, y una pantalla de pendientes. El reporte mensual para el comité queda para una segunda fase.',
  decisions: [
    'Primera entrega: subir el extracto CSV y enlazar automáticamente cada pago con su movimiento bancario.',
    'Lo que no cuadre en 48 horas queda marcado como pendiente.',
    'Habrá una pantalla de pendientes con filtro por fechas y exportación.',
    'El reporte mensual para el comité se hará en una segunda fase.',
  ],
  actionItems: [
    { task: 'Confirmar el formato del extracto (referencia, fecha y valor)', owner: 'Mateo', due: '' },
    { task: 'Probar el flujo completo antes de cada despliegue', owner: 'Sofía', due: 'antes de cada despliegue' },
    { task: 'Enviar un extracto CSV de ejemplo', owner: 'Laura (finanzas)', due: 'esta semana' },
  ],
  nextSteps: ['Convertir los acuerdos en historias de usuario y planificarlas.', 'Segunda fase: reporte mensual para el comité.'],
};

/** Acta ya enviada, resumen de planificación y un reporte en el historial del proyecto de ejemplo. */
export function seedDemoCommunications(projectId: string, requirementsMeetingId: string) {
  const project = one<ProjectRow>('SELECT * FROM projects WHERE id = :id', { id: projectId });
  const meeting = requirementsMeetingId && getMeeting(projectId, requirementsMeetingId);
  if (!project || !meeting) return;
  const url = baseUrl();
  const sentAt = new Date(Date.parse(meeting.start_iso) + 2 * 3600_000).toISOString();
  const minutes = { ...DEMO_MINUTES, source: 'ia', generatedAt: sentAt };
  run('UPDATE meetings SET minutes = :m, minutes_sent_at = :at WHERE id = :id', { id: meeting.id, m: JSON.stringify(minutes), at: sentAt });
  run(`UPDATE projects SET report_emails = '["finanzas@cliente-pagos.example"]', wip_limits = '{"in_progress":3,"review":2}' WHERE id = :id`, { id: projectId });
  const simulated = { status: 'simulado' as const, detail: 'Proyecto de ejemplo: no se envían correos reales.', createdBy: null };

  const mail = minutesEmail(project, getMeeting(projectId, meeting.id)!, url);
  record(project, { kind: 'acta', subject: mail.subject, recipients: JSON.stringify(mail.recipients), html: mail.html, automatic: 1, ...simulated }, sentAt);

  const lastWeek = new Date(Date.now() - 6 * 864e5);
  const report = buildProgressReport(project, undefined, url, lastWeek);
  const team = listMembers(project.team_id).map((m) => m.email);
  record(
    project,
    {
      kind: 'progreso',
      subject: `[Semanal] ${report.subject}`,
      recipients: JSON.stringify([...team, 'finanzas@cliente-pagos.example']),
      html: report.html,
      automatic: 1,
      ...simulated,
    },
    lastWeek.toISOString()
  );
}

/* ------------------------------------------------------------------------ */
/* Rutas (cuelgan del router de proyectos: ya validó la membresía)          */
/* ------------------------------------------------------------------------ */

export function registerCommunicationRoutes(router: Router) {
  const meetingOr404 = (req: Request) => {
    const m = getMeeting(req.project!.id, req.params.meetingId);
    if (!m) throw new HttpError(404, 'La reunión no existe.');
    return m;
  };
  const meetingOut = (req: Request, id: string) => toMeeting(getMeeting(req.project!.id, id)!);

  router.post(
    '/projects/:projectId/meetings/:meetingId/minutes',
    handle(async (req) => {
      const m = meetingOr404(req);
      await generateMinutes(req.project!, m);
      return { meeting: meetingOut(req, m.id) };
    })
  );

  router.put(
    '/projects/:projectId/meetings/:meetingId/minutes',
    handle((req) => {
      const m = meetingOr404(req);
      const minutes = minutesFromBody(req.body ?? {}, parseMinutes(m.minutes));
      run('UPDATE meetings SET minutes = :minutes WHERE id = :id', { id: m.id, minutes: JSON.stringify(minutes) });
      return { meeting: meetingOut(req, m.id) };
    })
  );

  router.post(
    '/projects/:projectId/meetings/:meetingId/minutes/send',
    handle(async (req) => {
      const m = meetingOr404(req);
      if (m.organizer_id && m.organizer_id !== req.user!.id && req.teamRole !== 'leader') {
        throw new HttpError(403, 'Solo quien organizó la reunión o el líder envían el acta.');
      }
      if (!parseMinutes(m.minutes)) throw new HttpError(400, 'Primero genera el acta.');
      const communication = await sendMinutes(req.project!, m, baseUrl(req), req.user!.id, req.user!.email);
      return { meeting: meetingOut(req, m.id), communication };
    })
  );

  router.get(
    '/projects/:projectId/reports/progress',
    handle((req) => {
      const sprintId = typeof req.query.sprintId === 'string' ? req.query.sprintId : undefined;
      const { subject, html, data } = buildProgressReport(req.project!, sprintId, baseUrl(req));
      return { report: { subject, html, data } };
    })
  );

  router.post(
    '/projects/:projectId/reports/progress/send',
    handle(async (req) => {
      if (req.teamRole !== 'leader') throw new HttpError(403, 'Solo el líder envía reportes.');
      const body = req.body ?? {};
      const sprintId = str(body.sprintId, 'sprintId', { max: 64 }) || undefined;
      const report = buildProgressReport(req.project!, sprintId, baseUrl(req));
      const communication = await communicate({
        project: req.project!,
        kind: 'progreso',
        subject: report.subject,
        text: report.text,
        html: report.html,
        recipients: reportRecipients(req.project!, body.includeClients === true),
        userId: req.user!.id,
        replyTo: req.user!.email,
      });
      return { communication };
    })
  );

  router.patch(
    '/projects/:projectId/settings',
    handle((req) => {
      if (req.teamRole !== 'leader') throw new HttpError(403, 'Solo el líder cambia los ajustes del proyecto.');
      const body = req.body ?? {};
      const p = req.project!;
      const autoMinutes = 'autoMinutes' in body ? (body.autoMinutes === true ? 1 : 0) : p.auto_minutes;
      const weeklyReport = 'weeklyReport' in body ? (body.weeklyReport === true ? 1 : 0) : p.weekly_report;
      const reportEmails =
        'reportEmails' in body
          ? JSON.stringify([...new Set(stringList(body.reportEmails, 'reportEmails', 20, 254).map((x) => emailField(x, 'reportEmails')))])
          : p.report_emails;
      let wipLimits = p.wip_limits;
      if ('wipLimits' in body) {
        const raw = body.wipLimits;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(400, 'wipLimits debe ser un objeto.');
        const clean: Record<string, number> = {};
        for (const status of ['backlog', 'in_progress', 'review', 'done']) {
          if (status in raw) {
            const n = int((raw as Record<string, unknown>)[status], `wipLimits.${status}`, 0, 99);
            if (n > 0) clean[status] = n;
          }
        }
        wipLimits = JSON.stringify(clean);
      }
      run('UPDATE projects SET auto_minutes = :a, weekly_report = :w, report_emails = :r, wip_limits = :wip WHERE id = :id', {
        id: p.id,
        a: autoMinutes,
        w: weeklyReport,
        r: reportEmails,
        wip: wipLimits,
      });
      return { project: toProject(one<ProjectRow>('SELECT * FROM projects WHERE id = :id', { id: p.id })!) };
    })
  );

  router.get(
    '/projects/:projectId/communications/:communicationId',
    handle((req) => {
      const row = one<{ html: string }>('SELECT html FROM communications WHERE id = :id AND project_id = :p', {
        id: req.params.communicationId,
        p: req.project!.id,
      });
      if (!row) throw new HttpError(404, 'El envío no existe.');
      return { html: row.html };
    })
  );
}
