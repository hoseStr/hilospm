export type TaskStatus = 'backlog' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'baja' | 'media' | 'alta' | 'urgente';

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
}

export interface TechnologySkill {
  name: string;
  level: 'Básico' | 'Intermedio' | 'Avanzado' | 'Experto';
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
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
}

export type MeetingType = 'daily' | 'sprint_planning' | 'retrospective' | 'demo';

export interface ScheduledMeeting {
  id: string;
  title: string;
  type: MeetingType;
  /** Inicio en ISO 8601. */
  startISO: string;
  durationMinutes: number;
  attendees: string[];
  meetLink?: string;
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
  suggestedPoints: number;
  suggestedRole: string;
  suggestedTech: string[];
  priority?: TaskPriority;
  suggestedAssigneeId?: string;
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

export type View = 'landing' | 'kanban' | 'voice' | 'team' | 'init' | 'auth';
