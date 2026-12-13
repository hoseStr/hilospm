/**
 * Cliente de la API de HiloSPM (datos, equipos y sesión).
 * La cookie de sesión es HttpOnly: el navegador la envía sola en cada petición.
 */
import type {
  Communication,
  InvitationDelivery,
  Minutes,
  ProgressReport,
  ProjectSettings,
  MeetingInput,
  MemberAvailability,
  Project,
  ProjectState,
  ScheduledMeeting,
  Sprint,
  Task,
  TeamMember,
  TeamSummary,
  User,
  VoiceCommandLog,
  Workspace,
} from '../types';
import type { PlanPayload } from '../components/PlanningModal';

export class BackendError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Se dispara cuando el servidor responde 401: la app vuelve a la pantalla de acceso. */
export const SESSION_EXPIRED_EVENT = 'hilospm:session-expired';

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new BackendError('No hay conexión con el servidor.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/me')) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw new BackendError(data.error || `Error ${res.status}`, res.status);
  }
  return data as T;
}

const get = <T>(url: string) => request<T>('GET', url);
const post = <T>(url: string, body: unknown = {}) => request<T>('POST', url, body);
const patch = <T>(url: string, body: unknown) => request<T>('PATCH', url, body);
const del = <T>(url: string) => request<T>('DELETE', url);

type TaskInput = Omit<Task, 'id' | 'createdAt'>;
/** Campos de perfil que cada persona edita de sí misma. */
export type ProfileInput = Partial<Pick<TeamMember, 'githubUsername' | 'timezone' | 'schedule' | 'weeklyHours'>> & { name?: string };

const p = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}`;

export const backend = {
  /* Sesión */
  authConfig: () => get<{ google: boolean; demo: boolean }>('/api/auth/config'),
  demoLogin: () => post<{ ok: true }>('/api/auth/demo'),
  logout: () => post<{ ok: true }>('/api/auth/logout'),
  /** Devuelve null si no hay sesión. */
  me: async (): Promise<Workspace | null> => {
    try {
      return await get<Workspace>('/api/me');
    } catch (err) {
      if (err instanceof BackendError && err.status === 401) return null;
      throw err;
    }
  },
  updateMe: (fields: ProfileInput) => patch<{ user: User }>('/api/me', fields),

  /* Equipos y proyectos */
  createTeam: (name: string, project?: { name: string; description: string }) =>
    post<{ team: TeamSummary; project: Project | null }>('/api/teams', { name, project }),
  createProject: (teamId: string, name: string, description: string) =>
    post<{ project: Project }>(`/api/teams/${encodeURIComponent(teamId)}/projects`, { name, description }),
  updateMember: (teamId: string, userId: string, fields: Partial<TeamMember>) =>
    patch<{ member: TeamMember }>(`/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`, fields),

  removeMember: (teamId: string, userId: string) =>
    del<{ ok: true }>(`/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`),

  /* Invitaciones */
  invite: (teamId: string, email: string, role: string) =>
    post<InvitationDelivery>(`/api/teams/${encodeURIComponent(teamId)}/invitations`, { email, role }),
  resendInvitation: (teamId: string, invitationId: string) =>
    post<InvitationDelivery>(`/api/teams/${encodeURIComponent(teamId)}/invitations/${encodeURIComponent(invitationId)}/resend`),
  revokeInvitation: (teamId: string, invitationId: string) =>
    del<{ ok: true }>(`/api/teams/${encodeURIComponent(teamId)}/invitations/${encodeURIComponent(invitationId)}`),
  acceptInvitation: (invitationId: string) =>
    post<{ teamId: string; projectId: string | null }>(`/api/invitations/${encodeURIComponent(invitationId)}/accept`),
  declineInvitation: (invitationId: string) => post<{ ok: true }>(`/api/invitations/${encodeURIComponent(invitationId)}/decline`),

  /* Proyecto */
  projectState: (projectId: string) => get<ProjectState>(p(projectId)),
  resetDemo: (projectId: string) => post<{ ok: true }>(`${p(projectId)}/reset-demo`),

  createTask: (projectId: string, task: TaskInput) => post<{ task: Task }>(`${p(projectId)}/tasks`, task),
  importTasks: (projectId: string, tasks: TaskInput[]) => post<{ tasks: Task[] }>(`${p(projectId)}/tasks/import`, { tasks }),
  updateTask: (projectId: string, taskId: string, fields: Partial<TaskInput>) =>
    patch<{ task: Task }>(`${p(projectId)}/tasks/${encodeURIComponent(taskId)}`, fields),
  deleteTask: (projectId: string, taskId: string) => del<{ ok: true }>(`${p(projectId)}/tasks/${encodeURIComponent(taskId)}`),

  createSprint: (projectId: string, sprint: Omit<Sprint, 'id' | 'status' | 'isBacklog'>) =>
    post<{ sprint: Sprint }>(`${p(projectId)}/sprints`, sprint),
  completeSprint: (projectId: string, sprintId: string, moveOpenTo: string) =>
    post<{ sprints: Sprint[]; tasks: Task[]; moved: number }>(`${p(projectId)}/sprints/${encodeURIComponent(sprintId)}/complete`, {
      moveOpenTo,
    }),

  createMeeting: (projectId: string, meeting: MeetingInput) => post<{ meeting: ScheduledMeeting }>(`${p(projectId)}/meetings`, meeting),
  deleteMeeting: (projectId: string, meetingId: string) =>
    del<{ ok: true; warning?: string }>(`${p(projectId)}/meetings/${encodeURIComponent(meetingId)}`),
  updateMeetingNotes: (projectId: string, meetingId: string, notes: string) =>
    patch<{ meeting: ScheduledMeeting }>(`${p(projectId)}/meetings/${encodeURIComponent(meetingId)}`, { notes }),
  applyPlan: (projectId: string, plan: PlanPayload) =>
    post<{ sprints: Sprint[]; tasks: Task[]; communication?: Communication }>(`${p(projectId)}/plan`, plan),

  generateMinutes: (projectId: string, meetingId: string) =>
    post<{ meeting: ScheduledMeeting }>(`${p(projectId)}/meetings/${encodeURIComponent(meetingId)}/minutes`),
  saveMinutes: (projectId: string, meetingId: string, minutes: Omit<Minutes, 'source' | 'generatedAt'>) =>
    request<{ meeting: ScheduledMeeting }>('PUT', `${p(projectId)}/meetings/${encodeURIComponent(meetingId)}/minutes`, minutes),
  sendMinutes: (projectId: string, meetingId: string) =>
    post<{ meeting: ScheduledMeeting; communication: Communication }>(`${p(projectId)}/meetings/${encodeURIComponent(meetingId)}/minutes/send`),
  progressReport: (projectId: string, sprintId?: string) =>
    get<{ report: ProgressReport }>(`${p(projectId)}/reports/progress${sprintId ? `?sprintId=${encodeURIComponent(sprintId)}` : ''}`),
  sendProgressReport: (projectId: string, sprintId: string, includeClients: boolean) =>
    post<{ communication: Communication }>(`${p(projectId)}/reports/progress/send`, { sprintId, includeClients }),
  updateSettings: (projectId: string, settings: Partial<ProjectSettings>) =>
    patch<{ project: Project }>(`${p(projectId)}/settings`, settings),
  communicationHtml: (projectId: string, id: string) => get<{ html: string }>(`${p(projectId)}/communications/${encodeURIComponent(id)}`),
  availability: (projectId: string, from: string, to: string) =>
    get<{ from: string; to: string; members: MemberAvailability[] }>(
      `${p(projectId)}/availability?${new URLSearchParams({ from, to })}`
    ),
  /** Redirige a Google para pedir los permisos de Calendar. */
  connectCalendarUrl: '/api/auth/google/calendar',
  disconnectCalendar: () => del<{ user: User }>('/api/me/calendar'),

  addVoiceLog: (projectId: string, log: Omit<VoiceCommandLog, 'id' | 'timestamp'>) =>
    post<{ voiceLog: VoiceCommandLog }>(`${p(projectId)}/voice-logs`, log),
};
