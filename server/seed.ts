/**
 * Espacio de trabajo de ejemplo. Cada acceso demo crea uno propio, aislado,
 * para que varias personas puedan probar la app a la vez sin pisarse.
 * Las fechas se calculan respecto a hoy para que la demo nunca se vea vieja.
 */
import { newId, nowISO, run, transaction } from './db.ts';

const DAY = 864e5;
const dateOnly = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * DAY);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const at = (offsetDays: number, h: number, m = 0) => {
  const d = new Date(Date.now() + offsetDays * DAY);
  d.setHours(h, m, 0, 0);
  return d;
};
const nextWeekday = (from: Date, weekday?: number) => {
  const d = new Date(from);
  do d.setDate(d.getDate() + 1);
  while (weekday === undefined ? d.getDay() === 0 || d.getDay() === 6 : d.getDay() !== weekday);
  return d;
};

// Los correos de ejemplo usan el dominio reservado .example: nunca recibirán invitaciones reales.
const DEMO_MEMBERS = [
  {
    key: 'sofia',
    name: 'Sofía Rivera',
    jobRole: 'Tech Lead & Arquitecta',
    email: 'sofia.rivera@hilospm.example',
    avatar: '/images/avatar_sofia_lead_1793027286534.jpg',
    github: 'sofia-rivera-dev',
    timezone: 'UTC-5 (Bogotá / Lima / CDMX)',
    schedule: 'Lunes a Viernes · 08:30 - 16:30',
    weeklyHours: 40,
    status: 'Disponible',
    tech: [
      ['TypeScript', 'Experto'],
      ['Node.js', 'Experto'],
      ['Arquitectura Cloud', 'Avanzado'],
      ['PostgreSQL', 'Avanzado'],
      ['Docker', 'Avanzado'],
    ],
  },
  {
    key: 'mateo',
    name: 'Mateo Castro',
    jobRole: 'Backend & DevOps',
    email: 'mateo.castro@hilospm.example',
    avatar: '/images/avatar_mateo_backend_1793027286462.jpg',
    github: 'mateo-castro-ops',
    timezone: 'UTC-5 (Bogotá / Lima / CDMX)',
    schedule: 'Lunes a Viernes · 09:00 - 17:00',
    weeklyHours: 40,
    status: 'Disponible',
    tech: [
      ['Go', 'Avanzado'],
      ['PostgreSQL', 'Experto'],
      ['Docker / K8s', 'Avanzado'],
      ['Redis', 'Avanzado'],
      ['CI/CD Pipelines', 'Experto'],
    ],
  },
  {
    key: 'camila',
    name: 'Camila Chen',
    jobRole: 'Frontend & UI Specialist',
    email: 'camila.chen@hilospm.example',
    avatar: '/images/avatar_camila_frontend_1793027286742.jpg',
    github: 'camila-chen-ui',
    timezone: 'UTC-4 (Santiago / La Paz)',
    schedule: 'Lunes a Viernes · 10:00 - 18:00',
    weeklyHours: 40,
    status: 'Disponible',
    tech: [
      ['React 19', 'Experto'],
      ['Tailwind CSS', 'Experto'],
      ['TypeScript', 'Avanzado'],
      ['Next.js', 'Avanzado'],
      ['Figma to Code', 'Experto'],
    ],
  },
  {
    key: 'lucas',
    name: 'Lucas Valencia',
    jobRole: 'Fullstack & QA Automation',
    email: 'lucas.valencia@hilospm.example',
    avatar: '',
    github: '',
    timezone: 'UTC-3 (Buenos Aires)',
    schedule: 'Lunes a Viernes · 09:00 - 17:00',
    weeklyHours: 30,
    status: 'En reunión',
    tech: [
      ['Python', 'Avanzado'],
      ['Playwright', 'Experto'],
      ['React', 'Intermedio'],
      ['FastAPI', 'Avanzado'],
    ],
  },
] as const;

type MemberKey = (typeof DEMO_MEMBERS)[number]['key'];

/** Rellena un proyecto con sprints, tareas, reuniones e historial de ejemplo. */
export function seedDemoProjectData(projectId: string, memberIds: Record<MemberKey, string>) {
  const sprint = (name: string, goal: string, start: string, end: string, status: string, position: number, backlog = 0) => {
    const id = newId();
    run(
      `INSERT INTO sprints (id, project_id, name, goal, start_date, end_date, status, is_backlog, position)
       VALUES (:id, :projectId, :name, :goal, :start, :end, :status, :backlog, :position)`,
      { id, projectId, name, goal, start, end, status, backlog, position }
    );
    return id;
  };

  const s14 = sprint(
    'Sprint 14 — Core API & Autenticación',
    'Cerrar el flujo de autenticación JWT segura, migración de base de datos y diseño responsive del dashboard.',
    dateOnly(-7),
    dateOnly(7),
    'active',
    1
  );
  const s15 = sprint(
    'Sprint 15 — Integración de Pasarela & Webhooks',
    'Conectar pagos recurrentes, webhooks de Stripe y notificaciones transaccionales automáticas.',
    dateOnly(8),
    dateOnly(22),
    'planning',
    2
  );
  sprint('Backlog General del Producto', 'Bandeja de requerimientos sin asignar a sprint específico.', '—', '—', 'planning', 99, 1);

  const tasks: [string, string, string, string, number, string, MemberKey, string[], number][] = [
    ['Migrar base de datos a PostgreSQL 16 y crear índices', 'Actualizar esquemas de usuarios y tareas con constraints de unicidad y optimización de consultas.', 'in_progress', s14, 5, 'alta', 'mateo', ['Database', 'PostgreSQL', 'Performance'], -5],
    ['Configurar pipeline CI/CD en GitHub Actions', 'Automatizar tests de unidad, linter y despliegue continuo en ambiente de staging.', 'review', s14, 3, 'media', 'mateo', ['DevOps', 'GitHub Actions', 'CI/CD'], -6],
    ['Componente de entrada por voz con Web Speech API', 'Implementar captura de audio por micrófono y fallback de texto con retroalimentación háptica.', 'in_progress', s14, 8, 'alta', 'camila', ['Frontend', 'Voice AI', 'Web Audio'], -4],
    ['Auditoría de seguridad en tokens de autenticación', 'Verificar expiración de tokens, rotación de refresh tokens y protección CSRF/XSS.', 'done', s14, 5, 'urgente', 'sofia', ['Security', 'Auth', 'Architecture'], -7],
    ['Diseñar vista mobile responsive para el tablero Kanban', 'Garantizar que las columnas se puedan cambiar con pestañas horizontales táctiles de 44px.', 'done', s14, 3, 'media', 'camila', ['UI/UX', 'Mobile', 'Tailwind'], -6],
    ['Suite de pruebas end-to-end para flujo de sprint planning', 'Automatizar con Playwright la creación de tareas y reasignación por voz.', 'backlog', s14, 5, 'baja', 'lucas', ['QA', 'Automation', 'Playwright'], -3],
    ['Levantamiento de endpoints para módulo de webhooks', 'Definir contratos de API y tipado OpenAPI para la sincronización de eventos externos.', 'backlog', s15, 5, 'media', 'sofia', ['API', 'OpenAPI', 'Backend'], -2],
  ];
  tasks.forEach(([title, description, status, sprintId, points, priority, who, tags, created], i) => {
    run(
      `INSERT INTO tasks (id, project_id, sprint_id, title, description, status, story_points, priority, assignee_id, tags, created_at, position)
       VALUES (:id, :projectId, :sprintId, :title, :description, :status, :points, :priority, :assignee, :tags, :created, :position)`,
      {
        id: newId(),
        projectId,
        sprintId,
        title,
        description,
        status,
        points,
        priority,
        assignee: memberIds[who],
        tags: JSON.stringify(tags),
        created: dateOnly(created),
        position: tasks.length - i,
      }
    );
  });

  const all4 = Object.values(memberIds);
  const planning = nextWeekday(at(0, 10), 1);
  const review = nextWeekday(new Date());
  review.setHours(15, 30, 0, 0);
  const requirements = nextWeekday(at(0, 11), 2);
  const meetings: [string, string, Date, number, string[], string[], string][] = [
    ['Daily Standup de Equipo (15m)', 'daily', at(0, 9, 15), 15, all4, [], ''],
    ['Sprint Planning: Sprint 15', 'sprint_planning', planning, 60, all4.slice(0, 3), [], 'Revisar el backlog priorizado y comprometer el alcance del Sprint 15.'],
    ['Revisión Técnica de Arquitectura Cloud', 'demo', review, 45, all4.slice(0, 2), [], ''],
    [
      'Levantamiento: conciliación bancaria',
      'requirements',
      requirements,
      60,
      [memberIds.sofia, memberIds.camila],
      ['finanzas@cliente-pagos.example'],
      'Entender cómo concilia hoy el equipo de finanzas los pagos con el banco y qué reportes necesita.',
    ],
  ];
  for (const [title, type, start, duration, attendeeIds, guests, agenda] of meetings) {
    run(
      `INSERT INTO meetings (id, project_id, title, type, start_iso, duration_minutes, attendee_ids, guest_emails, agenda)
       VALUES (:id, :projectId, :title, :type, :start, :duration, :attendeeIds, :guests, :agenda)`,
      {
        id: newId(),
        projectId,
        title,
        type,
        start: start.toISOString(),
        duration,
        attendeeIds: JSON.stringify(attendeeIds),
        guests: JSON.stringify(guests),
        agenda,
      }
    );
  }

  const logs: [string, string, Date][] = [
    ['Asignar "Configurar pipeline CI/CD" a Mateo', 'Reasignación a Mateo Castro ejecutada con éxito', at(0, 9, 34)],
    ['Marcar "Auditoría de seguridad" como completada', 'Estado actualizado a "Completado"', at(0, 9, 35)],
    ['Agendar Daily Standup para mañana a las 9:15 am', 'Daily Standup agendada para el equipo', at(-1, 17, 10)],
  ];
  for (const [raw, action, ts] of logs) {
    run(
      `INSERT INTO voice_logs (id, project_id, raw_voice, interpreted_action, timestamp, status)
       VALUES (:id, :projectId, :raw, :action, :ts, 'éxito')`,
      { id: newId(), projectId, raw, action, ts: ts.toISOString() }
    );
  }
}

/** Crea un usuario demo con su propio equipo y proyecto de ejemplo. Devuelve el id del usuario. */
export function seedDemoWorkspace(): string {
  return transaction(() => {
    const now = nowISO();
    const userId = newId();
    run(
      `INSERT INTO users (id, email, name, github_username, technologies, is_demo, created_at)
       VALUES (:id, :email, 'Invitado Demo', 'invitado-demo', :tech, 1, :now)`,
      {
        id: userId,
        email: `demo-${userId.slice(0, 8)}@hilospm.example`,
        tech: JSON.stringify([
          { name: 'Scrum', level: 'Avanzado' },
          { name: 'Product Discovery', level: 'Avanzado' },
        ]),
        now,
      }
    );

    const teamId = newId();
    run('INSERT INTO teams (id, name, created_by, created_at) VALUES (:id, :name, :userId, :now)', {
      id: teamId,
      name: 'Squad Demo',
      userId,
      now,
    });
    run(
      `INSERT INTO memberships (team_id, user_id, team_role, job_role, joined_at)
       VALUES (:teamId, :userId, 'leader', 'Líder de Proyecto', :now)`,
      { teamId, userId, now }
    );

    const memberIds = {} as Record<MemberKey, string>;
    for (const m of DEMO_MEMBERS) {
      const id = newId();
      memberIds[m.key] = id;
      run(
        `INSERT INTO users (id, email, name, avatar_url, github_username, timezone, schedule, weekly_hours, technologies, active_status, is_demo, created_at)
         VALUES (:id, :email, :name, :avatar, :github, :tz, :schedule, :hours, :tech, :status, 1, :now)`,
        {
          id,
          email: m.email,
          name: m.name,
          avatar: m.avatar,
          github: m.github,
          tz: m.timezone,
          schedule: m.schedule,
          hours: m.weeklyHours,
          tech: JSON.stringify(m.tech.map(([name, level]) => ({ name, level }))),
          status: m.status,
          now,
        }
      );
      run(
        `INSERT INTO memberships (team_id, user_id, team_role, job_role, joined_at)
         VALUES (:teamId, :id, 'member', :jobRole, :now)`,
        { teamId, id, jobRole: m.jobRole, now }
      );
    }

    // Una invitación pendiente de ejemplo (dominio .example: nunca se envía).
    run(
      `INSERT INTO invitations (id, team_id, email, job_role, invited_by, created_at, expires_at)
       VALUES (:id, :teamId, 'valentina.ruiz@hilospm.example', 'Diseñador UI/UX', :userId, :now, :exp)`,
      { id: newId(), teamId, userId, now, exp: new Date(Date.now() + 14 * DAY).toISOString() }
    );

    const projectId = newId();
    run(
      `INSERT INTO projects (id, team_id, name, description, is_demo, created_at)
       VALUES (:id, :teamId, 'Plataforma de Pagos', 'Proyecto de ejemplo para explorar HiloSPM.', 1, :now)`,
      { id: projectId, teamId, now }
    );
    seedDemoProjectData(projectId, memberIds);
    return userId;
  });
}

/** Ids de los miembros de ejemplo de un equipo demo, por nombre, para reiniciar sus datos. */
export function demoMemberIdsByName(members: { id: string; name: string }[]): Record<MemberKey, string> | null {
  const ids = {} as Record<MemberKey, string>;
  for (const m of DEMO_MEMBERS) {
    const found = members.find((x) => x.name === m.name);
    if (!found) return null;
    ids[m.key] = found.id;
  }
  return ids;
}
