/**
 * Datos de un proyecto: sprints, tareas, reuniones e historial de comandos.
 * Todas las rutas cuelgan de /api/projects/:projectId y exigen ser miembro
 * del equipo dueño del proyecto.
 */
import { Router } from 'express';
import { newId, one, run, transaction } from './db.ts';
import {
  getMembership,
  getSprint,
  getTask,
  getMeeting,
  listMeetings,
  listMembers,
  listSprints,
  listTasks,
  listVoiceLogs,
  toMeeting,
  toProject,
  type ProjectRow,
  type TeamRole,
} from './models.ts';
import { handle } from './http.ts';
import { appUrl } from './auth.ts';
import { createEvent, deleteEvent, freeBusy, hasCalendar } from './calendar.ts';
import { baseUrl, listCommunications, maybeAutoMinutes, registerCommunicationRoutes, sendPlanningSummary } from './communications.ts';
import { listTeamInvitations } from './invitations.ts';
import { demoMemberIdsByName, seedDemoProjectData } from './seed.ts';
import {
  AREAS,
  HttpError,
  MEETING_TYPES,
  POINTS,
  PRIORITIES,
  TASK_STATUSES,
  email,
  int,
  isoDate,
  isoDateTime,
  oneOf,
  str,
  stringList,
} from './validate.ts';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      project?: ProjectRow;
      teamRole?: TeamRole;
    }
  }
}

export const boardRouter = Router();

// Carga el proyecto y comprueba que el usuario pertenece a su equipo.
boardRouter.param('projectId', (req, res, next, projectId: string) => {
  const project = one<ProjectRow>('SELECT * FROM projects WHERE id = :projectId', { projectId });
  const membership = project && getMembership(project.team_id, req.user!.id);
  if (!project || !membership) {
    res.status(404).json({ error: 'Proyecto no encontrado.' });
    return;
  }
  req.project = project;
  req.teamRole = membership.team_role;
  next();
});

const isTeamMember = (teamId: string, userId: string) => Boolean(getMembership(teamId, userId));

/* -------------------------------- Estado -------------------------------- */

boardRouter.get(
  '/projects/:projectId',
  handle((req) => {
    const p = req.project!;
    const team = one<{ id: string; name: string }>('SELECT id, name FROM teams WHERE id = :id', { id: p.team_id })!;
    return {
      project: toProject(p),
      team: { ...team, teamRole: req.teamRole },
      members: listMembers(p.team_id),
      sprints: listSprints(p.id),
      tasks: listTasks(p.id),
      meetings: listMeetings(p.id),
      voiceLogs: listVoiceLogs(p.id),
      invitations: listTeamInvitations(p.team_id),
      communications: listCommunications(p.id),
    };
  })
);

/* -------------------------------- Tareas -------------------------------- */

interface TaskFields {
  title: string;
  description: string;
  status: string;
  sprint_id: string;
  story_points: number;
  priority: string;
  assignee_id: string;
  tags: string;
  acceptance_criteria: string;
  definition_of_done: string;
  area: string;
  source_meeting_id: string;
}

const TASK_DEFAULTS = { acceptance_criteria: '[]', definition_of_done: '[]', area: '', source_meeting_id: '' };

function definitionOfDone(value: unknown): string {
  if (value === undefined || value === null) return '[]';
  if (!Array.isArray(value)) throw new HttpError(400, '"definitionOfDone" debe ser una lista.');
  return JSON.stringify(
    value.slice(0, 12).map((item) => ({
      text: str(item?.text, 'definitionOfDone.text', { max: 300, required: true }),
      done: item?.done === true,
    }))
  );
}

/** Valida los campos de una tarea. Con partial, solo los que vengan en body. */
function taskFields(body: Record<string, unknown>, project: ProjectRow, partial: boolean): Partial<TaskFields> {
  const f: Partial<TaskFields> = {};
  const has = (k: string) => !partial || k in body;
  if (has('title')) f.title = str(body.title, 'title', { max: 200, required: true });
  if (has('description')) f.description = str(body.description, 'description', { max: 5000 });
  if (has('status')) f.status = oneOf(body.status ?? 'backlog', TASK_STATUSES, 'status');
  if (has('storyPoints')) f.story_points = oneOf(Number(body.storyPoints ?? 3), POINTS, 'storyPoints');
  if (has('priority')) f.priority = oneOf(body.priority ?? 'media', PRIORITIES, 'priority');
  if (has('tags')) f.tags = JSON.stringify(stringList(body.tags, 'tags', 10, 40));
  if (has('acceptanceCriteria')) f.acceptance_criteria = JSON.stringify(stringList(body.acceptanceCriteria, 'acceptanceCriteria', 12, 500));
  if (has('definitionOfDone')) f.definition_of_done = definitionOfDone(body.definitionOfDone);
  if (has('area')) f.area = body.area ? oneOf(body.area, AREAS, 'area') : '';
  if (has('sourceMeetingId')) {
    const meetingId = str(body.sourceMeetingId, 'sourceMeetingId', { max: 64 });
    if (meetingId && !getMeeting(project.id, meetingId)) throw new HttpError(400, 'La reunión de origen no existe en este proyecto.');
    f.source_meeting_id = meetingId;
  }
  if (has('sprintId')) {
    const sprintId = str(body.sprintId, 'sprintId', { required: true, max: 64 });
    if (!getSprint(project.id, sprintId)) throw new HttpError(400, 'El sprint no existe en este proyecto.');
    f.sprint_id = sprintId;
  }
  if (has('assigneeId')) {
    const assigneeId = str(body.assigneeId, 'assigneeId', { max: 64 });
    if (assigneeId && !isTeamMember(project.team_id, assigneeId)) throw new HttpError(400, 'El responsable no es parte del equipo.');
    f.assignee_id = assigneeId;
  }
  return f;
}

function insertTask(project: ProjectRow, f: Partial<TaskFields>) {
  const id = newId();
  const { pos } = one<{ pos: number }>('SELECT COALESCE(MAX(position), 0) + 1 AS pos FROM tasks WHERE project_id = :p', {
    p: project.id,
  })!;
  run(
    `INSERT INTO tasks (id, project_id, sprint_id, title, description, status, story_points, priority, assignee_id, tags, created_at, position,
                        acceptance_criteria, definition_of_done, area, source_meeting_id)
     VALUES (:id, :projectId, :sprint_id, :title, :description, :status, :story_points, :priority, :assignee_id, :tags, :createdAt, :pos,
             :acceptance_criteria, :definition_of_done, :area, :source_meeting_id)`,
    {
      ...TASK_DEFAULTS,
      ...(f as TaskFields),
      id,
      projectId: project.id,
      createdAt: new Date().toISOString().slice(0, 10),
      pos,
    }
  );
  return getTask(project.id, id)!;
}

boardRouter.post(
  '/projects/:projectId/tasks',
  handle((req, res) => {
    const task = insertTask(req.project!, taskFields(req.body ?? {}, req.project!, false));
    res.status(201);
    return { task };
  })
);

/** Importa varias tareas a la vez (requerimientos generados por la IA). */
boardRouter.post(
  '/projects/:projectId/tasks/import',
  handle((req, res) => {
    const list = req.body?.tasks;
    if (!Array.isArray(list) || list.length === 0) throw new HttpError(400, 'Envía al menos una tarea.');
    if (list.length > 50) throw new HttpError(400, 'Máximo 50 tareas por importación.');
    const fields = list.map((t) => taskFields(t ?? {}, req.project!, false));
    // Se insertan al revés para que la primera de la lista quede arriba en el tablero.
    const tasks = transaction(() => fields.reverse().map((f) => insertTask(req.project!, f))).reverse();
    res.status(201);
    return { tasks };
  })
);

boardRouter.patch(
  '/projects/:projectId/tasks/:taskId',
  handle((req) => {
    const { taskId } = req.params;
    if (!getTask(req.project!.id, taskId)) throw new HttpError(404, 'La tarea no existe.');
    const f = taskFields(req.body ?? {}, req.project!, true) as Record<string, string | number>;
    const keys = Object.keys(f);
    if (keys.length) {
      run(`UPDATE tasks SET ${keys.map((k) => `${k} = :${k}`).join(', ')} WHERE id = :taskId AND project_id = :projectId`, {
        ...f,
        taskId,
        projectId: req.project!.id,
      });
    }
    return { task: getTask(req.project!.id, taskId) };
  })
);

boardRouter.delete(
  '/projects/:projectId/tasks/:taskId',
  handle((req) => {
    const r = run('DELETE FROM tasks WHERE id = :taskId AND project_id = :projectId', {
      taskId: req.params.taskId,
      projectId: req.project!.id,
    });
    if (r.changes === 0) throw new HttpError(404, 'La tarea no existe.');
    return { ok: true };
  })
);

/* -------------------------------- Sprints ------------------------------- */

boardRouter.post(
  '/projects/:projectId/sprints',
  handle((req, res) => {
    const p = req.project!;
    const body = req.body ?? {};
    const name = str(body.name, 'name', { max: 100, required: true });
    const goal = str(body.goal, 'goal', { max: 500 }) || 'Sin objetivo definido.';
    const startDate = isoDate(body.startDate, 'startDate');
    const endDate = isoDate(body.endDate, 'endDate');
    if (endDate < startDate) throw new HttpError(400, 'La fecha de fin es anterior a la de inicio.');

    const hasActive = Boolean(one("SELECT 1 FROM sprints WHERE project_id = :p AND status = 'active'", { p: p.id }));
    const { pos } = one<{ pos: number }>(
      'SELECT COALESCE(MAX(position), 0) + 1 AS pos FROM sprints WHERE project_id = :p AND is_backlog = 0',
      { p: p.id }
    )!;
    const id = newId();
    run(
      `INSERT INTO sprints (id, project_id, name, goal, start_date, end_date, status, position)
       VALUES (:id, :p, :name, :goal, :startDate, :endDate, :status, :pos)`,
      { id, p: p.id, name, goal, startDate, endDate, status: hasActive ? 'planning' : 'active', pos }
    );
    res.status(201);
    return { sprint: getSprint(p.id, id) };
  })
);

/** Cierra un sprint y mueve sus tareas abiertas a otro. Si el destino estaba en planeación, pasa a activo. */
boardRouter.post(
  '/projects/:projectId/sprints/:sprintId/complete',
  handle((req) => {
    const p = req.project!;
    const sprint = getSprint(p.id, req.params.sprintId);
    if (!sprint) throw new HttpError(404, 'El sprint no existe.');
    if (sprint.isBacklog) throw new HttpError(400, 'El backlog general no se puede cerrar.');
    const target = getSprint(p.id, str(req.body?.moveOpenTo, 'moveOpenTo', { required: true, max: 64 }));
    if (!target || target.id === sprint.id || target.status === 'completed') {
      throw new HttpError(400, 'Elige un sprint abierto de destino.');
    }
    const moved = transaction(() => {
      run("UPDATE sprints SET status = 'completed' WHERE id = :id", { id: sprint.id });
      if (target.status === 'planning' && !target.isBacklog) {
        run("UPDATE sprints SET status = 'active' WHERE id = :id", { id: target.id });
      }
      return run("UPDATE tasks SET sprint_id = :to WHERE sprint_id = :from AND status != 'done'", {
        to: target.id,
        from: sprint.id,
      }).changes;
    });
    return { sprints: listSprints(p.id), tasks: listTasks(p.id), moved: Number(moved) };
  })
);

/* ------------------------------- Reuniones ------------------------------ */

const MAX_AVAILABILITY_DAYS = 14;

/** Bloques ocupados de cada miembro con el calendario conectado (solo horas, sin detalles). */
boardRouter.get(
  '/projects/:projectId/availability',
  handle(async (req) => {
    const from = isoDateTime(req.query.from, 'from');
    const to = isoDateTime(req.query.to, 'to');
    const span = Date.parse(to) - Date.parse(from);
    if (span <= 0 || span > MAX_AVAILABILITY_DAYS * 864e5) {
      throw new HttpError(400, `El rango debe ser de máximo ${MAX_AVAILABILITY_DAYS} días.`);
    }
    const members = listMembers(req.project!.team_id);
    const result = await Promise.all(
      members.map(async (m) => {
        if (!m.calendarConnected) return { id: m.id, connected: false, busy: [] };
        try {
          return { id: m.id, connected: true, busy: await freeBusy(m.id, from, to) };
        } catch {
          return { id: m.id, connected: true, busy: [], error: 'No se pudo leer su calendario.' };
        }
      })
    );
    return { from, to, members: result };
  })
);

boardRouter.post(
  '/projects/:projectId/meetings',
  handle(async (req, res) => {
    const p = req.project!;
    const user = req.user!;
    const body = req.body ?? {};
    const type = oneOf(body.type ?? 'daily', MEETING_TYPES, 'type');
    const title = str(body.title, 'title', { max: 150, required: true });
    const start = isoDateTime(body.startISO, 'startISO');
    const duration = int(body.durationMinutes ?? 30, 'durationMinutes', 5, 480);
    const agenda = str(body.agenda, 'agenda', { max: 2000 });

    const members = listMembers(p.team_id);
    const attendeeIds = [...new Set(stringList(body.attendeeIds, 'attendeeIds', 50, 64))];
    if (attendeeIds.some((id) => !members.some((m) => m.id === id))) {
      throw new HttpError(400, 'Uno de los asistentes no es parte del equipo.');
    }
    const memberEmails = new Set(members.map((m) => m.email));
    const guestEmails = [...new Set(stringList(body.guestEmails, 'guestEmails', 20, 254).map((e) => email(e, 'guestEmails')))].filter(
      (e) => !memberEmails.has(e)
    );
    if (attendeeIds.length + guestEmails.length === 0) throw new HttpError(400, 'Elige al menos un asistente.');

    let meetLink = str(body.meetLink, 'meetLink', { max: 200 });
    if (meetLink && !/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(meetLink)) {
      throw new HttpError(400, 'El enlace debe ser de Google Meet (https://meet.google.com/...).');
    }

    const id = newId();
    let eventId = '';
    let calendarUrl = '';
    if (body.useCalendar === true) {
      if (user.is_demo) throw new HttpError(400, 'La demo no se conecta con Google Calendar.');
      if (!hasCalendar(user.id)) throw new HttpError(409, 'Conecta tu Google Calendar para crear la reunión con Meet.');
      // Google envía la invitación a cada asistente (nunca a los correos de ejemplo .example).
      const emails = [
        ...members.filter((m) => attendeeIds.includes(m.id) && m.id !== user.id).map((m) => m.email),
        ...guestEmails,
      ].filter((e) => e && !e.endsWith('.example'));
      const description = [agenda, `Proyecto: ${p.name}`, `Organizada con HiloSPM: ${appUrl(req)}/#/meetings`]
        .filter(Boolean)
        .join('\n\n');
      const event = await createEvent(user.id, {
        requestId: id,
        title,
        description,
        startISO: start,
        durationMinutes: duration,
        attendeeEmails: [...new Set(emails)],
      });
      eventId = event.eventId;
      calendarUrl = event.calendarUrl;
      meetLink = event.meetLink || meetLink;
    }

    run(
      `INSERT INTO meetings (id, project_id, title, type, start_iso, duration_minutes, attendee_ids, guest_emails, agenda,
                             meet_link, organizer_id, google_event_id, calendar_url)
       VALUES (:id, :p, :title, :type, :start, :duration, :attendeeIds, :guestEmails, :agenda,
               :meetLink, :organizer, :eventId, :calendarUrl)`,
      {
        id,
        p: p.id,
        title,
        type,
        start,
        duration,
        attendeeIds: JSON.stringify(attendeeIds),
        guestEmails: JSON.stringify(guestEmails),
        agenda,
        meetLink,
        organizer: user.id,
        eventId,
        calendarUrl,
      }
    );
    res.status(201);
    return { meeting: toMeeting(getMeeting(p.id, id)!) };
  })
);

boardRouter.delete(
  '/projects/:projectId/meetings/:meetingId',
  handle(async (req) => {
    const p = req.project!;
    const m = getMeeting(p.id, req.params.meetingId);
    if (!m) throw new HttpError(404, 'La reunión no existe.');
    if (m.organizer_id && m.organizer_id !== req.user!.id && req.teamRole !== 'leader') {
      throw new HttpError(403, 'Solo quien organizó la reunión o el líder pueden cancelarla.');
    }
    let warning: string | undefined;
    if (m.google_event_id && m.organizer_id) {
      try {
        await deleteEvent(m.organizer_id, m.google_event_id);
      } catch (err) {
        // Sin acceso al calendario del organizador (lo desconectó): se quita de HiloSPM igualmente.
        // Si Google falló por otra razón, no se borra nada para poder reintentar.
        if (!(err instanceof HttpError) || err.status !== 409) throw err;
        warning = 'Se quitó de HiloSPM, pero no se pudo cancelar en Google Calendar: hazlo desde el calendario del organizador.';
      }
    }
    run('DELETE FROM meetings WHERE id = :id', { id: m.id });
    return { ok: true, ...(warning ? { warning } : {}) };
  })
);

/** Notas o transcripción de la reunión: la fuente para generar el backlog con IA. */
boardRouter.patch(
  '/projects/:projectId/meetings/:meetingId',
  handle((req) => {
    const p = req.project!;
    const m = getMeeting(p.id, req.params.meetingId);
    if (!m) throw new HttpError(404, 'La reunión no existe.');
    const notes = str(req.body?.notes, 'notes', { max: 50000 });
    run('UPDATE meetings SET notes = :notes WHERE id = :id', { id: m.id, notes });
    // Si el proyecto tiene activadas las actas automáticas, se redacta y envía en segundo plano.
    if (notes && notes !== m.notes) maybeAutoMinutes(p, m.id, baseUrl(req));
    return { meeting: toMeeting(getMeeting(p.id, m.id)!) };
  })
);

/* ----------------------------- Planificación ---------------------------- */

/**
 * Aplica una planificación: crea los sprints nuevos y reparte las historias (sprint y responsable).
 * La propuesta la calcula el cliente con las reglas de asignación por rol; aquí se valida y se
 * guarda todo en una sola transacción.
 */
boardRouter.post(
  '/projects/:projectId/plan',
  handle(async (req) => {
    const p = req.project!;
    if (req.teamRole !== 'leader') throw new HttpError(403, 'Solo el líder del equipo planifica los sprints.');
    const body = req.body ?? {};
    const rawSprints: unknown[] = Array.isArray(body.newSprints) ? body.newSprints : [];
    const rawMoves: unknown[] = Array.isArray(body.moves) ? body.moves : [];
    if (rawSprints.length > 12) throw new HttpError(400, 'Máximo 12 sprints nuevos por planificación.');
    if (rawMoves.length === 0) throw new HttpError(400, 'No hay historias para planificar.');
    if (rawMoves.length > 300) throw new HttpError(400, 'Demasiadas historias en una sola planificación.');

    const newSprints = rawSprints.map((raw) => {
      const s = (raw ?? {}) as Record<string, unknown>;
      const startDate = isoDate(s.startDate, 'startDate');
      const endDate = isoDate(s.endDate, 'endDate');
      if (endDate < startDate) throw new HttpError(400, 'Un sprint termina antes de empezar.');
      return {
        key: str(s.key, 'key', { required: true, max: 20 }),
        name: str(s.name, 'name', { required: true, max: 100 }),
        goal: str(s.goal, 'goal', { max: 500 }) || 'Sin objetivo definido.',
        startDate,
        endDate,
      };
    });
    const keys = new Set(newSprints.map((s) => s.key));
    if (keys.size !== newSprints.length) throw new HttpError(400, 'Hay sprints repetidos.');

    const openSprints = new Set(listSprints(p.id).filter((s) => s.status !== 'completed').map((s) => s.id));
    const memberIds = new Set(listMembers(p.team_id).map((m) => m.id));
    const seen = new Set<string>();
    const moves = rawMoves.map((raw) => {
      const m = (raw ?? {}) as Record<string, unknown>;
      const taskId = str(m.taskId, 'taskId', { required: true, max: 64 });
      const sprint = str(m.sprint, 'sprint', { required: true, max: 64 });
      const assigneeId = str(m.assigneeId, 'assigneeId', { max: 64 });
      if (seen.has(taskId)) throw new HttpError(400, 'Una historia aparece dos veces.');
      seen.add(taskId);
      if (!getTask(p.id, taskId)) throw new HttpError(400, 'Una de las historias no existe en este proyecto.');
      if (!keys.has(sprint) && !openSprints.has(sprint)) throw new HttpError(400, 'Uno de los sprints de destino no existe o ya se cerró.');
      if (assigneeId && !memberIds.has(assigneeId)) throw new HttpError(400, 'Uno de los responsables no es parte del equipo.');
      return { taskId, sprint, assigneeId };
    });

    transaction(() => {
      const ids = new Map<string, string>();
      let hasActive = Boolean(one("SELECT 1 FROM sprints WHERE project_id = :p AND status = 'active'", { p: p.id }));
      let { pos } = one<{ pos: number }>(
        'SELECT COALESCE(MAX(position), 0) AS pos FROM sprints WHERE project_id = :p AND is_backlog = 0',
        { p: p.id }
      )!;
      for (const s of newSprints) {
        const id = newId();
        ids.set(s.key, id);
        run(
          `INSERT INTO sprints (id, project_id, name, goal, start_date, end_date, status, position)
           VALUES (:id, :p, :name, :goal, :startDate, :endDate, :status, :pos)`,
          { id, p: p.id, name: s.name, goal: s.goal, startDate: s.startDate, endDate: s.endDate, status: hasActive ? 'planning' : 'active', pos: ++pos }
        );
        hasActive = true;
      }
      for (const m of moves) {
        run('UPDATE tasks SET sprint_id = :sprint, assignee_id = :assignee WHERE id = :id AND project_id = :p', {
          id: m.taskId,
          p: p.id,
          sprint: ids.get(m.sprint) ?? m.sprint,
          assignee: m.assigneeId,
        });
      }
    });
    const communication =
      body.notify === true
        ? await sendPlanningSummary(p, moves.map((m) => m.taskId), baseUrl(req), req.user!.id, req.user!.email)
        : undefined;
    return { sprints: listSprints(p.id), tasks: listTasks(p.id), ...(communication ? { communication } : {}) };
  })
);

registerCommunicationRoutes(boardRouter);

/* ------------------------- Historial de comandos ------------------------ */

boardRouter.post(
  '/projects/:projectId/voice-logs',
  handle((req, res) => {
    const p = req.project!;
    const body = req.body ?? {};
    const log = {
      id: newId(),
      rawVoice: str(body.rawVoice, 'rawVoice', { max: 1000, required: true }),
      interpretedAction: str(body.interpretedAction, 'interpretedAction', { max: 500 }),
      timestamp: new Date().toISOString(),
      status: oneOf(body.status, ['éxito', 'advertencia'] as const, 'status'),
      source: body.source ? oneOf(body.source, ['ia', 'local'] as const, 'source') : '',
    };
    transaction(() => {
      run(
        `INSERT INTO voice_logs (id, project_id, raw_voice, interpreted_action, timestamp, status, source)
         VALUES (:id, :p, :rawVoice, :interpretedAction, :timestamp, :status, :source)`,
        { ...log, p: p.id }
      );
      // Solo se guardan los 50 más recientes por proyecto.
      run(
        `DELETE FROM voice_logs WHERE project_id = :p AND id NOT IN
           (SELECT id FROM voice_logs WHERE project_id = :p ORDER BY timestamp DESC LIMIT 50)`,
        { p: p.id }
      );
    });
    res.status(201);
    return { voiceLog: { ...log, source: log.source || undefined } };
  })
);

/* ---------------------------------- Demo -------------------------------- */

/** Restaura los datos de ejemplo. Solo para proyectos demo. */
boardRouter.post(
  '/projects/:projectId/reset-demo',
  handle((req) => {
    const p = req.project!;
    if (!p.is_demo) throw new HttpError(400, 'Solo los proyectos de ejemplo se pueden restaurar.');
    const memberIds = demoMemberIdsByName(listMembers(p.team_id));
    if (!memberIds) throw new HttpError(409, 'El equipo de ejemplo cambió y ya no se puede restaurar.');
    transaction(() => {
      for (const table of ['tasks', 'meetings', 'voice_logs', 'sprints', 'communications']) {
        run(`DELETE FROM ${table} WHERE project_id = :p`, { p: p.id });
      }
      seedDemoProjectData(p.id, memberIds);
    });
    return { ok: true };
  })
);
