import { Task, TeamMember, Sprint, ScheduledMeeting, VoiceCommandLog } from '../types';
import { addDays, atTime, nextWorkday, toDateInput } from '../lib/dates';

// Las fechas de ejemplo se calculan respecto a hoy para que la demo nunca quede desactualizada.
const today = new Date();
const day = (offset: number) => toDateInput(addDays(today, offset));
import heroImage from '../assets/images/rapidito_hero_preview_1793027287185.jpg';
import sofiaAvatar from '../assets/images/avatar_sofia_lead_1793027286534.jpg';
import mateoAvatar from '../assets/images/avatar_mateo_backend_1793027286462.jpg';
import camilaAvatar from '../assets/images/avatar_camila_frontend_1793027286742.jpg';

export const INITIAL_HERO_IMAGE = heroImage;

export const INITIAL_MEMBERS: TeamMember[] = [
  {
    id: 'mem-1',
    name: 'Sofía Rivera',
    role: 'Tech Lead & Arquitecta',
    email: 'sofia.rivera@hilospm.com',
    avatar: sofiaAvatar,
    timezone: 'UTC-5 (Bogotá / Lima / CDMX)',
    schedule: 'Lunes a Viernes · 08:30 - 16:30',
    weeklyHours: 40,
    assignedHours: 32,
    activeStatus: 'Disponible',
    technologies: [
      { name: 'TypeScript', level: 'Experto' },
      { name: 'Node.js', level: 'Experto' },
      { name: 'Arquitectura Cloud', level: 'Avanzado' },
      { name: 'PostgreSQL', level: 'Avanzado' },
      { name: 'Docker', level: 'Avanzado' },
    ],
  },
  {
    id: 'mem-2',
    name: 'Mateo Castro',
    role: 'Backend & DevOps',
    email: 'mateo.castro@hilospm.com',
    avatar: mateoAvatar,
    timezone: 'UTC-5 (Bogotá / Lima / CDMX)',
    schedule: 'Lunes a Viernes · 09:00 - 17:00',
    weeklyHours: 40,
    assignedHours: 36,
    activeStatus: 'Disponible',
    technologies: [
      { name: 'Go', level: 'Avanzado' },
      { name: 'PostgreSQL', level: 'Experto' },
      { name: 'Docker / K8s', level: 'Avanzado' },
      { name: 'Redis', level: 'Avanzado' },
      { name: 'CI/CD Pipelines', level: 'Experto' },
    ],
  },
  {
    id: 'mem-3',
    name: 'Camila Chen',
    role: 'Frontend & UI Specialist',
    email: 'camila.chen@hilospm.com',
    avatar: camilaAvatar,
    timezone: 'UTC-4 (Santiago / La Paz)',
    schedule: 'Lunes a Viernes · 10:00 - 18:00',
    weeklyHours: 40,
    assignedHours: 28,
    activeStatus: 'Disponible',
    technologies: [
      { name: 'React 19', level: 'Experto' },
      { name: 'Tailwind CSS', level: 'Experto' },
      { name: 'TypeScript', level: 'Avanzado' },
      { name: 'Next.js', level: 'Avanzado' },
      { name: 'Figma to Code', level: 'Experto' },
    ],
  },
  {
    id: 'mem-4',
    name: 'Lucas Valencia',
    role: 'Fullstack & QA Automation',
    email: 'lucas.valencia@hilospm.com',
    avatar: '', // Fallback avatar container test
    timezone: 'UTC-3 (Buenos Aires)',
    schedule: 'Lunes a Viernes · 09:00 - 17:00',
    weeklyHours: 30,
    assignedHours: 18,
    activeStatus: 'En reunión',
    technologies: [
      { name: 'Python', level: 'Avanzado' },
      { name: 'Playwright', level: 'Experto' },
      { name: 'React', level: 'Intermedio' },
      { name: 'FastAPI', level: 'Avanzado' },
    ],
  },
];

export const INITIAL_SPRINTS: Sprint[] = [
  {
    id: 'sprint-14',
    name: 'Sprint 14 — Core API & Autenticación',
    goal: 'Cerrar el flujo de autenticación JWT segura, migración de base de datos y diseño responsive del dashboard.',
    startDate: day(-7),
    endDate: day(7),
    status: 'active',
  },
  {
    id: 'sprint-15',
    name: 'Sprint 15 — Integración de Pasarela & Webhooks',
    goal: 'Conectar pagos recurrentes, webhooks de Stripe y notificaciones transaccionales automáticas.',
    startDate: day(8),
    endDate: day(22),
    status: 'planning',
  },
  {
    id: 'sprint-backlog',
    name: 'Backlog General del Producto',
    goal: 'Bandeja de requerimientos sin asignar a sprint específico.',
    startDate: '—',
    endDate: '—',
    status: 'planning',
  },
];

export const INITIAL_TASKS: Task[] = [
  {
    id: 'tsk-101',
    title: 'Migrar base de datos a PostgreSQL 16 y crear índices',
    description: 'Actualizar esquemas de usuarios y tareas con constraints de unicidad y optimización de consultas.',
    status: 'in_progress',
    sprintId: 'sprint-14',
    storyPoints: 5,
    priority: 'alta',
    assigneeId: 'mem-2',
    tags: ['Database', 'PostgreSQL', 'Performance'],
    createdAt: day(-5),
  },
  {
    id: 'tsk-102',
    title: 'Configurar pipeline CI/CD en GitHub Actions',
    description: 'Automatizar tests de unidad, linter y despliegue continuo en ambiente de staging.',
    status: 'review',
    sprintId: 'sprint-14',
    storyPoints: 3,
    priority: 'media',
    assigneeId: 'mem-2',
    tags: ['DevOps', 'GitHub Actions', 'CI/CD'],
    createdAt: day(-6),
  },
  {
    id: 'tsk-103',
    title: 'Componente de entrada por voz con Web Speech API',
    description: 'Implementar captura de audio por micrófono y fallback de texto con retroalimentación háptica.',
    status: 'in_progress',
    sprintId: 'sprint-14',
    storyPoints: 8,
    priority: 'alta',
    assigneeId: 'mem-3',
    tags: ['Frontend', 'Voice AI', 'Web Audio'],
    createdAt: day(-4),
  },
  {
    id: 'tsk-104',
    title: 'Auditoría de seguridad en tokens de autenticación',
    description: 'Verificar expiración de tokens, rotación de refresh tokens y protección CSRF/XSS.',
    status: 'done',
    sprintId: 'sprint-14',
    storyPoints: 5,
    priority: 'urgente',
    assigneeId: 'mem-1',
    tags: ['Security', 'Auth', 'Architecture'],
    createdAt: day(-7),
  },
  {
    id: 'tsk-105',
    title: 'Diseñar vista mobile responsive para el tablero Kanban',
    description: 'Garantizar que las columnas se puedan cambiar con pestañas horizontales táctiles de 44px.',
    status: 'done',
    sprintId: 'sprint-14',
    storyPoints: 3,
    priority: 'media',
    assigneeId: 'mem-3',
    tags: ['UI/UX', 'Mobile', 'Tailwind'],
    createdAt: day(-6),
  },
  {
    id: 'tsk-106',
    title: 'Suite de pruebas end-to-end para flujo de sprint planning',
    description: 'Automatizar con Playwright la creación de tareas y reasignación por voz.',
    status: 'backlog',
    sprintId: 'sprint-14',
    storyPoints: 5,
    priority: 'baja',
    assigneeId: 'mem-4',
    tags: ['QA', 'Automation', 'Playwright'],
    createdAt: day(-3),
  },
  {
    id: 'tsk-107',
    title: 'Levantamiento de endpoints para módulo de webhooks',
    description: 'Definir contratos de API y tipado OpenAPI para la sincronización de eventos externos.',
    status: 'backlog',
    sprintId: 'sprint-15',
    storyPoints: 5,
    priority: 'media',
    assigneeId: 'mem-1',
    tags: ['API', 'OpenAPI', 'Backend'],
    createdAt: day(-2),
  },
];

export const INITIAL_MEETINGS: ScheduledMeeting[] = [
  {
    id: 'meet-1',
    title: 'Daily Standup de Equipo (15m)',
    type: 'daily',
    startISO: atTime(0, 9, 15).toISOString(),
    durationMinutes: 15,
    attendees: ['Sofía Rivera', 'Mateo Castro', 'Camila Chen', 'Lucas Valencia'],
  },
  {
    id: 'meet-2',
    title: 'Sprint Planning: Sprint 15',
    type: 'sprint_planning',
    startISO: (() => {
      const d = atTime(1, 10);
      while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
      return d.toISOString();
    })(),
    durationMinutes: 60,
    attendees: ['Sofía Rivera', 'Mateo Castro', 'Camila Chen'],
  },
  {
    id: 'meet-3',
    title: 'Revisión Técnica de Arquitectura Cloud',
    type: 'demo',
    startISO: (() => {
      const d = nextWorkday(today);
      d.setHours(15, 30, 0, 0);
      return d.toISOString();
    })(),
    durationMinutes: 45,
    attendees: ['Sofía Rivera', 'Mateo Castro'],
  },
];

export const INITIAL_VOICE_LOGS: VoiceCommandLog[] = [
  {
    id: 'vlog-1',
    rawVoice: 'Asignar "Configurar pipeline CI/CD" a Mateo',
    interpretedAction: 'Reasignación de tsk-102 a Mateo Castro ejecutada con éxito',
    timestamp: atTime(0, 9, 34).toISOString(),
    status: 'éxito',
  },
  {
    id: 'vlog-2',
    rawVoice: 'Marcar "Auditoría de seguridad" como completada',
    interpretedAction: 'Estado de tsk-104 actualizado a "Completado"',
    timestamp: atTime(0, 9, 35).toISOString(),
    status: 'éxito',
  },
  {
    id: 'vlog-3',
    rawVoice: 'Agendar Daily Standup para mañana a las 9:15 am',
    interpretedAction: 'Daily Standup agendada para el equipo',
    timestamp: atTime(-1, 17, 10).toISOString(),
    status: 'éxito',
  },
];

export const SAMPLE_AUDIO_NOTES = [
  {
    id: 'sample-audio-1',
    title: 'Audio cliente: Módulo de Facturación y Comprobantes Electrónicos',
    duration: '01:42 min',
    audioSimulatedUrl: 'audio-facturacion.mp3',
    transcript: 'Hola equipo, les resumo lo que habló gerencia hoy: necesitamos urgente el módulo para emitir facturas electrónicas en formato PDF y XML. El cliente debe poder ingresar su NIT o cédula, calcular el IVA del 19% automáticamente, enviar copia al correo del comprador y almacenar el histórico en una tabla con estados "Emitida", "Anulada" y "Pendiente DIAN". Los reportes mensuales en Excel son para la fase 2 pero la emisión debe estar lista en el próximo sprint.',
  },
  {
    id: 'sample-audio-2',
    title: 'Audio CTO: Migración a Microservicios y Caché con Redis',
    duration: '02:15 min',
    audioSimulatedUrl: 'audio-redis-cache.mp3',
    transcript: 'Revisamos los picos de tráfico del fin de semana y la base de datos se saturó con las búsquedas frecuentes de productos. Necesitamos implementar una capa de caché con Redis para las consultas de catálogo con un TTL de 15 minutos, e invalidar la caché cada vez que el panel administrativo actualice el stock. Además, necesitamos un worker en segundo plano para procesar imágenes pesadas sin bloquear el hilo principal de Node.',
  },
  {
    id: 'sample-audio-3',
    title: 'Audio Lead: Onboarding de Desarrolladores y Autenticación con Google',
    duration: '00:58 min',
    audioSimulatedUrl: 'audio-onboarding.mp3',
    transcript: 'Para reducir la fricción de entrada de nuevos programadores y clientes, queremos que puedan iniciar sesión con Google Workspace en un solo clic. Si el correo pertenece al dominio corporativo, se le asigna rol Developer automáticamente con acceso a los repositorios, y si es externo queda en rol Viewer hasta aprobación.',
  },
];
