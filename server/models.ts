/**
 * Conversión entre filas de SQLite y los objetos que espera el frontend
 * (mismas formas que src/types.ts).
 */
import { all, one, parseJsonArray } from './db.ts';
import { CALENDAR_CONNECTED_SQL, hasCalendar } from './calendar.ts';

export type TeamRole = 'leader' | 'member';

export interface UserRow {
  id: string;
  google_sub: string | null;
  email: string;
  name: string;
  avatar_url: string;
  github_username: string;
  timezone: string;
  schedule: string;
  weekly_hours: number;
  technologies: string;
  active_status: string;
  is_demo: number;
  created_at: string;
}

interface MemberRow extends UserRow {
  team_role: TeamRole;
  job_role: string;
  calendar_connected: number;
}

interface SprintRow {
  id: string;
  name: string;
  goal: string;
  start_date: string;
  end_date: string;
  status: string;
  is_backlog: number;
}

interface TaskRow {
  id: string;
  sprint_id: string;
  title: string;
  description: string;
  status: string;
  story_points: number;
  priority: string;
  assignee_id: string;
  tags: string;
  created_at: string;
  acceptance_criteria: string;
  definition_of_done: string;
  area: string;
  source_meeting_id: string;
}

interface MeetingRow {
  id: string;
  title: string;
  type: string;
  start_iso: string;
  duration_minutes: number;
  attendee_ids: string;
  guest_emails: string;
  agenda: string;
  meet_link: string;
  organizer_id: string | null;
  organizer_name: string | null;
  google_event_id: string;
  calendar_url: string;
  notes: string;
  minutes: string;
  minutes_sent_at: string;
}

interface VoiceLogRow {
  id: string;
  raw_voice: string;
  interpreted_action: string;
  timestamp: string;
  status: string;
  source: string;
}

export interface ProjectRow {
  id: string;
  team_id: string;
  name: string;
  description: string;
  github_repo: string;
  is_demo: number;
  created_at: string;
  auto_minutes: number;
  weekly_report: number;
  report_emails: string;
  last_weekly_report: string;
  wip_limits: string;
}

export const toUser = (u: UserRow) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  avatar: u.avatar_url,
  githubUsername: u.github_username,
  isDemo: u.is_demo === 1,
  calendarConnected: hasCalendar(u.id),
});

const toMember = (m: MemberRow) => ({
  id: m.id,
  name: m.name,
  role: m.job_role,
  teamRole: m.team_role,
  email: m.email,
  avatar: m.avatar_url,
  githubUsername: m.github_username,
  timezone: m.timezone,
  schedule: m.schedule,
  weeklyHours: m.weekly_hours,
  assignedHours: 0, // el cliente la calcula a partir de las tareas abiertas
  technologies: parseJsonArray(m.technologies),
  activeStatus: m.active_status,
  calendarConnected: m.calendar_connected === 1,
});

const toSprint = (s: SprintRow) => ({
  id: s.id,
  name: s.name,
  goal: s.goal,
  startDate: s.start_date,
  endDate: s.end_date,
  status: s.status,
  isBacklog: s.is_backlog === 1,
});

export const toTask = (t: TaskRow) => ({
  id: t.id,
  title: t.title,
  description: t.description,
  status: t.status,
  sprintId: t.sprint_id,
  storyPoints: t.story_points,
  priority: t.priority,
  assigneeId: t.assignee_id,
  tags: parseJsonArray<string>(t.tags),
  createdAt: t.created_at,
  acceptanceCriteria: parseJsonArray<string>(t.acceptance_criteria),
  definitionOfDone: parseJsonArray<{ text: string; done: boolean }>(t.definition_of_done),
  area: t.area,
  sourceMeetingId: t.source_meeting_id,
});

export const toMeeting = (m: MeetingRow) => ({
  id: m.id,
  title: m.title,
  type: m.type,
  startISO: m.start_iso,
  durationMinutes: m.duration_minutes,
  attendeeIds: parseJsonArray<string>(m.attendee_ids),
  guestEmails: parseJsonArray<string>(m.guest_emails),
  agenda: m.agenda,
  notes: m.notes,
  minutes: parseMinutes(m.minutes),
  minutesSentAt: m.minutes_sent_at,
  organizerId: m.organizer_id ?? '',
  organizerName: m.organizer_name ?? '',
  onCalendar: Boolean(m.google_event_id),
  ...(m.meet_link ? { meetLink: m.meet_link } : {}),
  ...(m.calendar_url ? { calendarUrl: m.calendar_url } : {}),
});

const MEETING_SELECT = `SELECT mt.*, u.name AS organizer_name FROM meetings mt LEFT JOIN users u ON u.id = mt.organizer_id`;

export const getMeeting = (projectId: string, meetingId: string) => {
  const row = one<MeetingRow & { project_id: string }>(`${MEETING_SELECT} WHERE mt.id = :meetingId AND mt.project_id = :projectId`, {
    projectId,
    meetingId,
  });
  return row;
};

export const toVoiceLog = (l: VoiceLogRow) => ({
  id: l.id,
  rawVoice: l.raw_voice,
  interpretedAction: l.interpreted_action,
  timestamp: l.timestamp,
  status: l.status,
  ...(l.source ? { source: l.source } : {}),
});

export const toProject = (p: ProjectRow) => ({
  id: p.id,
  teamId: p.team_id,
  name: p.name,
  description: p.description,
  githubRepo: p.github_repo,
  isDemo: p.is_demo === 1,
  createdAt: p.created_at,
  settings: {
    autoMinutes: p.auto_minutes === 1,
    weeklyReport: p.weekly_report === 1,
    reportEmails: parseJsonArray<string>(p.report_emails),
    wipLimits: parseWipLimits(p.wip_limits),
  },
});

/** Límites WIP por estado del tablero; 0 o ausente = sin límite. */
export function parseWipLimits(raw: string): Record<string, number> {
  try {
    const v = JSON.parse(raw || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Acta guardada como JSON en la reunión (vacío si aún no se genera). */
export function parseMinutes(raw: string) {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as {
      summary: string;
      decisions: string[];
      actionItems: { task: string; owner: string; due: string }[];
      nextSteps: string[];
      source: 'ia' | 'local';
      generatedAt: string;
    };
  } catch {
    return null;
  }
}

/* ------------------------------ Consultas ------------------------------ */

export const getUser = (id: string) => one<UserRow>('SELECT * FROM users WHERE id = :id', { id });

export const getMembership = (teamId: string, userId: string) =>
  one<{ team_role: TeamRole; job_role: string }>(
    'SELECT team_role, job_role FROM memberships WHERE team_id = :teamId AND user_id = :userId',
    { teamId, userId }
  );

export const listMembers = (teamId: string) =>
  all<MemberRow>(
    `SELECT u.*, m.team_role, m.job_role, ${CALENDAR_CONNECTED_SQL('u.id')} AS calendar_connected
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.team_id = :teamId ORDER BY m.team_role = 'leader' DESC, m.joined_at, u.name`,
    { teamId }
  ).map(toMember);

export const getMember = (teamId: string, userId: string) => {
  const row = one<MemberRow>(
    `SELECT u.*, m.team_role, m.job_role, ${CALENDAR_CONNECTED_SQL('u.id')} AS calendar_connected
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.team_id = :teamId AND m.user_id = :userId`,
    { teamId, userId }
  );
  return row ? toMember(row) : undefined;
};

export const listSprints = (projectId: string) =>
  all<SprintRow>('SELECT * FROM sprints WHERE project_id = :projectId ORDER BY is_backlog, position, start_date', { projectId }).map(
    toSprint
  );

export const getSprint = (projectId: string, id: string) => {
  const row = one<SprintRow>('SELECT * FROM sprints WHERE project_id = :projectId AND id = :id', { projectId, id });
  return row ? toSprint(row) : undefined;
};

export const listTasks = (projectId: string) =>
  all<TaskRow>('SELECT * FROM tasks WHERE project_id = :projectId ORDER BY position DESC, created_at DESC', { projectId }).map(toTask);

export const getTask = (projectId: string, id: string) => {
  const row = one<TaskRow>('SELECT * FROM tasks WHERE project_id = :projectId AND id = :id', { projectId, id });
  return row ? toTask(row) : undefined;
};

export const listMeetings = (projectId: string) =>
  all<MeetingRow>(`${MEETING_SELECT} WHERE mt.project_id = :projectId ORDER BY mt.start_iso`, { projectId }).map(toMeeting);

export const listVoiceLogs = (projectId: string) =>
  all<VoiceLogRow>('SELECT * FROM voice_logs WHERE project_id = :projectId ORDER BY timestamp DESC LIMIT 50', { projectId }).map(
    toVoiceLog
  );

/** Equipos y proyectos visibles para un usuario. */
export function workspaceFor(userId: string) {
  const teams = all<{ id: string; name: string; team_role: TeamRole; job_role: string }>(
    `SELECT t.id, t.name, m.team_role, m.job_role FROM teams t JOIN memberships m ON m.team_id = t.id
      WHERE m.user_id = :userId ORDER BY t.created_at`,
    { userId }
  ).map((t) => ({ id: t.id, name: t.name, teamRole: t.team_role, jobRole: t.job_role }));

  const projects = all<ProjectRow>(
    `SELECT p.* FROM projects p JOIN memberships m ON m.team_id = p.team_id
      WHERE m.user_id = :userId ORDER BY p.created_at`,
    { userId }
  ).map(toProject);

  return { teams, projects };
}
