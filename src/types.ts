export type TaskStatus = 'backlog' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'baja' | 'media' | 'alta' | 'urgente';

/** Área técnica de una historia: decide qué rol la recibe al planificar. */
export type Area = 'Frontend' | 'Backend' | 'Base de datos' | 'QA' | 'Diseño UI/UX' | 'DevOps' | 'Gestión';

/** Punto de la Definición de Listo de una historia. */
export interface DoneItem {
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  sprintId: string;
  storyPoints: number;
  priority: TaskPriority;
  assigneeId: string;
  tags: string[];
  createdAt: string;
  /** Criterios de aceptación de la historia de usuario. */
  acceptanceCriteria?: string[];
  /** Definición de Listo: condiciones para darla por terminada. */
  definitionOfDone?: DoneItem[];
  area?: Area | '';
  /** Reunión de la que salió (levantamiento de requerimientos). */
  sourceMeetingId?: string;
}

export interface TechnologySkill {
  name: string;
  level: 'Básico' | 'Intermedio' | 'Avanzado' | 'Experto';
}

export type TeamRole = 'leader' | 'member';

export interface TeamMember {
  /** id del usuario. */
  id: string;
  name: string;
  /** Rol técnico en el equipo: Frontend, Backend, QA, Scrum Master... */
  role: string;
  /** Rol de permisos: el líder gestiona miembros, roles y proyectos. */
  teamRole?: TeamRole;
  githubUsername?: string;
  /** Tiene Google Calendar conectado: se puede consultar su disponibilidad. */
  calendarConnected?: boolean;
  email: string;
  avatar: string;
  timezone: string;
  schedule: string;
  weeklyHours: number;
  assignedHours: number;
  technologies: TechnologySkill[];
  activeStatus: 'Disponible' | 'En reunión' | 'Fuera de horario';
}

export interface Sprint {
  id: string;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'planning' | 'completed';
  /** Bandeja general de requerimientos sin sprint. No se puede cerrar. */
  isBacklog?: boolean;
}

export type MeetingType = 'requirements' | 'daily' | 'sprint_planning' | 'retrospective' | 'demo';

export interface ScheduledMeeting {
  id: string;
  title: string;
  type: MeetingType;
  /** Inicio en ISO 8601. */
  startISO: string;
  durationMinutes: number;
  /** Miembros del equipo invitados. */
  attendeeIds: string[];
  /** Invitados externos (por ejemplo, el cliente). */
  guestEmails: string[];
  agenda: string;
  /** Notas o transcripción de la reunión: la fuente del backlog con IA. */
  notes: string;
  minutes: Minutes | null;
  /** Cuándo se envió el acta (vacío si no se ha enviado). */
  minutesSentAt: string;
  organizerId: string;
  organizerName: string;
  /** true si se creó en Google Calendar (con Meet e invitaciones enviadas por Google). */
  onCalendar: boolean;
  meetLink?: string;
  calendarUrl?: string;
}

/** Datos para crear una reunión. */
export interface MeetingInput {
  title: string;
  type: MeetingType;
  startISO: string;
  durationMinutes: number;
  attendeeIds: string[];
  guestEmails: string[];
  agenda: string;
  meetLink?: string;
  /** Crearla en el Google Calendar de quien la organiza, con Meet. */
  useCalendar: boolean;
}

export interface BusyInterval {
  start: string;
  end: string;
}

export interface MemberAvailability {
  id: string;
  connected: boolean;
  busy: BusyInterval[];
  error?: string;
}

export interface VoiceCommandLog {
  id: string;
  rawVoice: string;
  interpretedAction: string;
  /** ISO 8601. */
  timestamp: string;
  status: 'éxito' | 'advertencia';
  source?: 'ia' | 'local';
}

export interface ExtractedRequirement {
  id: string;
  title: string;
  userStory: string;
  acceptanceCriteria: string[];
  definitionOfDone: string[];
  suggestedPoints: number;
  priority?: TaskPriority;
  area: Area | '';
  tags: string[];
}

export interface ExtractionResult {
  transcript?: string;
  projectTitle: string;
  summary: string;
  techStack: string[];
  requirements: ExtractedRequirement[];
  source: 'ia' | 'local';
}

/** Acción que devuelve el intérprete de comandos (IA o parser local). */
export interface VoiceAction {
  action: 'update_status' | 'assign' | 'create_task' | 'schedule_meeting' | 'unknown';
  taskId?: string;
  status?: TaskStatus | '';
  memberId?: string;
  newTask?: {
    title?: string;
    description?: string;
    storyPoints?: number;
    priority?: TaskPriority;
    assigneeId?: string;
    tags?: string[];
  };
  meeting?: {
    title?: string;
    type?: MeetingType;
    startISO?: string;
    durationMinutes?: number;
  };
  reply: string;
  source?: 'ia' | 'local';
}

export type View = 'landing' | 'kanban' | 'meetings' | 'voice' | 'team' | 'init' | 'reports' | 'auth' | 'onboarding';

/* ------------------------- Cuenta y espacio de trabajo ------------------------- */

export interface User {
  id: string;
  email: string;
  name: string;
  avatar: string;
  githubUsername: string;
  isDemo: boolean;
  calendarConnected: boolean;
}

export interface TeamSummary {
  id: string;
  name: string;
  teamRole: TeamRole;
  jobRole: string;
}

export interface Project {
  id: string;
  teamId: string;
  name: string;
  description: string;
  githubRepo: string;
  isDemo: boolean;
  createdAt: string;
  /** Envíos automáticos (solo los cambia el líder). Opcional en el resumen de /api/me. */
  settings?: ProjectSettings;
}

export interface ProjectSettings {
  /** Redactar y enviar el acta al guardar las notas de una reunión ya terminada. */
  autoMinutes: boolean;
  /** Reporte de progreso cada viernes por la tarde. */
  weeklyReport: boolean;
  /** Clientes u otras personas que reciben los reportes. */
  reportEmails: string[];
  /** Límite de tareas por columna del tablero (trabajo en curso). Sin clave = sin límite. */
  wipLimits: Partial<Record<TaskStatus, number>>;
}

export interface ActionItem {
  task: string;
  owner: string;
  due: string;
}

/** Acta de una reunión. */
export interface Minutes {
  summary: string;
  decisions: string[];
  actionItems: ActionItem[];
  nextSteps: string[];
  source: 'ia' | 'local';
  generatedAt: string;
}

export type CommunicationKind = 'acta' | 'planificacion' | 'progreso';

/** Registro de un correo de actas o reportes (trazabilidad). */
export interface Communication {
  id: string;
  kind: CommunicationKind;
  subject: string;
  recipients: string[];
  status: 'enviado' | 'simulado' | 'sin_smtp' | 'error';
  detail: string;
  automatic: boolean;
  createdByName: string;
  createdAt: string;
}

export interface ProgressReport {
  subject: string;
  html: string;
  data: {
    sprint: { id: string; name: string; goal: string; startDate: string; endDate: string; status: string };
    totalPoints: number;
    donePoints: number;
    percent: number;
    elapsedPercent: number | null;
    workdaysLeft: number | null;
    risks: string[];
  };
}

/** Invitación pendiente de un equipo, vista por su líder. */
export interface Invitation {
  id: string;
  email: string;
  /** Rol técnico propuesto; "Por asignar" si el líder no eligió uno. */
  role: string;
  invitedByName: string;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

/** Invitación dirigida al usuario actual. */
export interface MyInvitation {
  id: string;
  teamId: string;
  teamName: string;
  role: string;
  invitedByName: string;
  createdAt: string;
}

/** Resultado de crear o reenviar una invitación. */
export interface InvitationDelivery {
  invitation: Invitation;
  emailSent: boolean;
  /** Enlace para compartir a mano si el correo no salió. */
  link: string;
  emailError?: string;
}

/** Respuesta de GET /api/me. */
export interface Workspace {
  user: User;
  teams: TeamSummary[];
  projects: Project[];
  invitations: MyInvitation[];
  /** El servidor tiene Google configurado y la cuenta no es demo. */
  calendarAvailable: boolean;
}

/** Respuesta de GET /api/projects/:id: todo lo que muestra la app de un proyecto. */
export interface ProjectState {
  project: Project;
  team: { id: string; name: string; teamRole: TeamRole };
  members: TeamMember[];
  sprints: Sprint[];
  tasks: Task[];
  meetings: ScheduledMeeting[];
  voiceLogs: VoiceCommandLog[];
  invitations: Invitation[];
  communications: Communication[];
}
