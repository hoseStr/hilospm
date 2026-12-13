/**
 * Usuario actual, equipos, proyectos y miembros.
 *
 * Reglas de permisos:
 * - Cualquier miembro ve el equipo y sus proyectos.
 * - Solo el líder crea proyectos, invita o quita miembros y asigna roles (ver invitations.ts).
 * - Cada persona edita su propio perfil; el líder puede editar cualquiera.
 */
import { Router } from 'express';
import { newId, nowISO, one, run, transaction } from './db.ts';
import { getMember, getMembership, getUser, toProject, toUser, workspaceFor, type ProjectRow } from './models.ts';
import { listMyInvitations } from './invitations.ts';
import { verifyGithubUser } from './github.ts';
import { handle } from './http.ts';
import { googleEnabled } from './auth.ts';
import { disconnectCalendar } from './calendar.ts';
import {
  ACTIVE_STATUSES,
  HttpError,
  githubUsername,
  int,
  oneOf,
  str,
  technologies,
} from './validate.ts';

export const workspaceRouter = Router();

/** Crea un proyecto con su backlog general y un primer sprint activo de dos semanas. */
export function createProject(teamId: string, name: string, description: string): ProjectRow {
  const id = newId();
  const now = nowISO();
  run('INSERT INTO projects (id, team_id, name, description, created_at) VALUES (:id, :teamId, :name, :description, :now)', {
    id,
    teamId,
    name,
    description,
    now,
  });
  const today = new Date();
  const end = new Date(today.getTime() + 13 * 864e5);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  run(
    `INSERT INTO sprints (id, project_id, name, goal, start_date, end_date, status, position)
     VALUES (:id, :projectId, 'Sprint 1', :goal, :start, :end, 'active', 1)`,
    { id: newId(), projectId: id, goal: description || 'Primer incremento del producto.', start: ymd(today), end: ymd(end) }
  );
  run(
    `INSERT INTO sprints (id, project_id, name, goal, status, is_backlog, position)
     VALUES (:id, :projectId, 'Backlog General del Producto', 'Requerimientos sin asignar a un sprint.', 'planning', 1, 99)`,
    { id: newId(), projectId: id }
  );
  return one<ProjectRow>('SELECT * FROM projects WHERE id = :id', { id })!;
}

function requireMembership(teamId: string, userId: string) {
  const membership = getMembership(teamId, userId);
  if (!membership) throw new HttpError(404, 'Equipo no encontrado.');
  return membership;
}

function requireLeader(teamId: string, userId: string) {
  const membership = requireMembership(teamId, userId);
  if (membership.team_role !== 'leader') throw new HttpError(403, 'Solo el líder del equipo puede hacer esto.');
  return membership;
}

/** Campos de perfil editables (comunes a /me y a /members/:id). */
function profilePatch(body: Record<string, unknown>) {
  const patch: Record<string, string | number> = {};
  if ('githubUsername' in body) patch.github_username = githubUsername(body.githubUsername);
  if ('timezone' in body) patch.timezone = str(body.timezone, 'timezone', { max: 60, required: true });
  if ('schedule' in body) patch.schedule = str(body.schedule, 'schedule', { max: 80, required: true });
  if ('weeklyHours' in body) patch.weekly_hours = int(body.weeklyHours, 'weeklyHours', 1, 80);
  if ('technologies' in body) patch.technologies = JSON.stringify(technologies(body.technologies));
  if ('activeStatus' in body) patch.active_status = oneOf(body.activeStatus, ACTIVE_STATUSES, 'activeStatus');
  return patch;
}

function applyUserPatch(userId: string, patch: Record<string, string | number>) {
  const keys = Object.keys(patch);
  if (keys.length === 0) return;
  run(`UPDATE users SET ${keys.map((k) => `${k} = :${k}`).join(', ')} WHERE id = :id`, { ...patch, id: userId });
}

/* --------------------------------- /me ---------------------------------- */

workspaceRouter.get(
  '/me',
  handle((req) => ({
    user: toUser(req.user!),
    ...workspaceFor(req.user!.id),
    invitations: listMyInvitations(req.user!.email),
    calendarAvailable: googleEnabled && !req.user!.is_demo,
  }))
);

/** Desconecta Google Calendar: revoca el permiso en Google y olvida el token. */
workspaceRouter.delete(
  '/me/calendar',
  handle(async (req) => {
    await disconnectCalendar(req.user!.id);
    return { user: toUser(getUser(req.user!.id)!) };
  })
);

workspaceRouter.patch(
  '/me',
  handle(async (req) => {
    const body = req.body ?? {};
    const patch = profilePatch(body);
    if ('name' in body) patch.name = str(body.name, 'name', { max: 80, required: true });
    if (patch.github_username) patch.github_username = await verifyGithubUser(String(patch.github_username));
    applyUserPatch(req.user!.id, patch);
    return { user: toUser(getUser(req.user!.id)!) };
  })
);

/* -------------------------------- Equipos ------------------------------- */

/** Crea un equipo (quien lo crea queda como líder) y, opcionalmente, su primer proyecto. */
workspaceRouter.post(
  '/teams',
  handle((req) => {
    const body = req.body ?? {};
    const name = str(body.name, 'name', { max: 80, required: true });
    const jobRole = str(body.jobRole, 'jobRole', { max: 60 }) || 'Líder de Proyecto';
    const projectName = body.project ? str(body.project.name, 'project.name', { max: 80, required: true }) : '';
    const projectDescription = body.project ? str(body.project.description, 'project.description', { max: 1000 }) : '';

    return transaction(() => {
      const teamId = newId();
      const now = nowISO();
      run('INSERT INTO teams (id, name, created_by, created_at) VALUES (:id, :name, :userId, :now)', {
        id: teamId,
        name,
        userId: req.user!.id,
        now,
      });
      run(
        `INSERT INTO memberships (team_id, user_id, team_role, job_role, joined_at)
         VALUES (:teamId, :userId, 'leader', :jobRole, :now)`,
        { teamId, userId: req.user!.id, jobRole, now }
      );
      const project = projectName ? toProject(createProject(teamId, projectName, projectDescription)) : null;
      return { team: { id: teamId, name, teamRole: 'leader', jobRole }, project };
    });
  })
);

workspaceRouter.post(
  '/teams/:teamId/projects',
  handle((req) => {
    requireLeader(req.params.teamId, req.user!.id);
    const name = str(req.body?.name, 'name', { max: 80, required: true });
    const description = str(req.body?.description, 'description', { max: 1000 });
    return { project: toProject(transaction(() => createProject(req.params.teamId, name, description))) };
  })
);

/* -------------------------------- Miembros ------------------------------ */

workspaceRouter.patch(
  '/teams/:teamId/members/:userId',
  handle(async (req) => {
    const { teamId, userId } = req.params;
    const mine = requireMembership(teamId, req.user!.id);
    const target = getMembership(teamId, userId);
    if (!target) throw new HttpError(404, 'Esa persona no es parte del equipo.');
    const isLeader = mine.team_role === 'leader';
    if (!isLeader && userId !== req.user!.id) throw new HttpError(403, 'Solo puedes editar tu propio perfil.');

    const body = req.body ?? {};
    const membershipPatch: Record<string, string> = {};
    if ('role' in body) {
      if (!isLeader) throw new HttpError(403, 'Solo el líder asigna roles.');
      membershipPatch.job_role = str(body.role, 'role', { max: 60, required: true });
    }
    if ('teamRole' in body) {
      if (!isLeader) throw new HttpError(403, 'Solo el líder asigna roles.');
      membershipPatch.team_role = oneOf(body.teamRole, ['leader', 'member'] as const, 'teamRole');
      if (membershipPatch.team_role === 'member' && target.team_role === 'leader') {
        const leaders = one<{ n: number }>(
          "SELECT COUNT(*) AS n FROM memberships WHERE team_id = :teamId AND team_role = 'leader'",
          { teamId }
        )!.n;
        if (leaders <= 1) throw new HttpError(400, 'El equipo necesita al menos un líder.');
      }
    }

    const patch = profilePatch(body);
    if (patch.github_username) patch.github_username = await verifyGithubUser(String(patch.github_username));
    transaction(() => {
      applyUserPatch(userId, patch);
      const keys = Object.keys(membershipPatch);
      if (keys.length) {
        run(`UPDATE memberships SET ${keys.map((k) => `${k} = :${k}`).join(', ')} WHERE team_id = :teamId AND user_id = :userId`, {
          ...membershipPatch,
          teamId,
          userId,
        });
      }
    });
    return { member: getMember(teamId, userId) };
  })
);

workspaceRouter.delete(
  '/teams/:teamId/members/:userId',
  handle((req) => {
    const { teamId, userId } = req.params;
    requireLeader(teamId, req.user!.id);
    if (userId === req.user!.id) throw new HttpError(400, 'No puedes quitarte a ti mismo del equipo.');
    if (!getMembership(teamId, userId)) throw new HttpError(404, 'Esa persona no es parte del equipo.');
    transaction(() => {
      run('DELETE FROM memberships WHERE team_id = :teamId AND user_id = :userId', { teamId, userId });
      run(
        `UPDATE tasks SET assignee_id = '' WHERE assignee_id = :userId
           AND project_id IN (SELECT id FROM projects WHERE team_id = :teamId)`,
        { teamId, userId }
      );
    });
    return { ok: true };
  })
);
