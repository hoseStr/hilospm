/**
 * Espacio de trabajo de ejemplo. Cada acceso demo crea uno propio, aislado,
 * para que varias personas puedan probar la app a la vez sin pisarse.
 * Las fechas se calculan respecto a hoy para que la demo nunca se vea vieja.
 */
import { newId, nowISO, run, transaction } from './db.ts';
import { seedDemoCommunications } from './communications.ts';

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

const DEMO_REQUIREMENTS_NOTES = `Transcripción (resumen) — Levantamiento con finanzas del cliente.
Laura (finanzas): Hoy conciliamos a mano: bajamos el extracto del banco en CSV y lo cruzamos en Excel con los pagos de la plataforma. Nos toma dos horas diarias.
Sofía: ¿Qué necesitarían primero?
Laura: Poder subir el extracto CSV y que el sistema enlace solo cada pago con su movimiento. Lo que no cuadre en 48 horas debería quedar marcado como pendiente.
Mateo: El extracto trae referencia, fecha y valor, con eso podemos cruzar.
Laura: Y una pantalla donde veamos lo pendiente, filtrar por fechas y exportar. El reporte mensual para el comité es importante, pero puede esperar a una segunda fase.
Sofía: Antes de cada despliegue haremos pruebas del flujo completo para no romper la conciliación.`;

const DEMO_DAILY_NOTES = `Mateo: Terminé los índices de PostgreSQL; hoy reviso el pipeline de CI que quedó en revisión.
Camila: Sigo con la entrada por voz; me bloquea el permiso del micrófono en Safari, lo investigo hoy.
Lucas: Empiezo la suite end-to-end con Playwright. Necesito que alguien me revise el primer PR.
Sofía: Acordamos que Lucas y Camila revisan juntos el tema de Safari después de la daily. Mateo revisará el PR de Lucas mañana.`;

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
  const backlog = sprint('Backlog General del Producto', 'Bandeja de requerimientos sin asignar a sprint específico.', '—', '—', 'planning', 99, 1);

  const tasks: [string, string, string, string, number, string, MemberKey, string[], number][] = [
    ['Migrar base de datos a PostgreSQL 16 y crear índices', 'Actualizar esquemas de usuarios y tareas con constraints de unicidad y optimización de consultas.', 'in_progress', s14, 5, 'alta', 'mateo', ['Database', 'PostgreSQL', 'Performance'], -5],
    ['Configurar pipeline CI/CD en GitHub Actions', 'Automatizar tests de unidad, linter y despliegue continuo en ambiente de staging.', 'review', s14, 3, 'media', 'mateo', ['DevOps', 'GitHub Actions', 'CI/CD'], -6],
    ['Componente de entrada por voz con Web Speech API', 'Implementar captura de audio por micrófono y fallback de texto con retroalimentación háptica.', 'in_progress', s14, 8, 'alta', 'camila', ['Frontend', 'Voice AI', 'Web Audio'], -4],
    ['Auditoría de seguridad en tokens de autenticación', 'Verificar expiración de tokens, rotación de refresh tokens y protección CSRF/XSS.', 'done', s14, 5, 'urgente', 'sofia', ['Security', 'Auth', 'Architecture'], -7],
    ['Diseñar vista mobile responsive para el tablero Kanban', 'Garantizar que las columnas se puedan cambiar con pestañas horizontales táctiles de 44px.', 'done', s14, 3, 'media', 'camila', ['UI/UX', 'Mobile', 'Tailwind'], -6],
    ['Suite de pruebas end-to-end para flujo de sprint planning', 'Automatizar con Playwright la creación de tareas y reasignación por voz.', 'backlog', s14, 5, 'baja', 'lucas', ['QA', 'Automation', 'Playwright'], -3],
    ['Levantamiento de endpoints para módulo de webhooks', 'Definir contratos de API y tipado OpenAPI para la sincronización de eventos externos.', 'backlog', s15, 5, 'media', 'sofia', ['API', 'OpenAPI', 'Backend'], -2],
  ];
  const areas = ['Base de datos', 'DevOps', 'Frontend', 'Backend', 'Diseño UI/UX', 'QA', 'Backend'];
  const doneByStatus: Record<string, number> = { done: 3, review: 2, in_progress: 1, backlog: 0 };
  tasks.forEach(([title, description, status, sprintId, points, priority, who, tags, created], i) => {
    const dod = ['Criterios de aceptación verificados', 'Código revisado en un pull request', 'Desplegado en el entorno de pruebas'].map(
      (text, j) => ({ text, done: j < doneByStatus[status] })
    );
    run(
      `INSERT INTO tasks (id, project_id, sprint_id, title, description, status, story_points, priority, assignee_id, tags, created_at, position,
                          area, definition_of_done)
       VALUES (:id, :projectId, :sprintId, :title, :description, :status, :points, :priority, :assignee, :tags, :created, :position,
               :area, :dod)`,
      {
        area: areas[i],
        dod: JSON.stringify(dod),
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
    [
      'Levantamiento inicial: conciliación de pagos',
      'requirements',
      at(-3, 10),
      60,
      [memberIds.sofia, memberIds.mateo],
      ['finanzas@cliente-pagos.example'],
      'Primer levantamiento con el área de finanzas del cliente.',
    ],
    ['Daily Standup de Equipo (15m)', 'daily', at(-1, 9, 15), 15, all4, [], ''],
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
  let firstRequirementsId = '';
  let dailyWithNotes = false;
  for (const [title, type, start, duration, attendeeIds, guests, agenda] of meetings) {
    const id = newId();
    const notes =
      firstRequirementsId === '' && type === 'requirements'
        ? DEMO_REQUIREMENTS_NOTES
        : type === 'daily' && !dailyWithNotes
          ? DEMO_DAILY_NOTES // solo la de ayer: su acta queda pendiente
          : '';
    if (notes && type === 'requirements') firstRequirementsId = id;
    if (notes && type === 'daily') dailyWithNotes = true;
    run(
      `INSERT INTO meetings (id, project_id, title, type, start_iso, duration_minutes, attendee_ids, guest_emails, agenda, notes)
       VALUES (:id, :projectId, :title, :type, :start, :duration, :attendeeIds, :guests, :agenda, :notes)`,
      {
        id,
        notes,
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

  // Historias aprobadas en el backlog, aún sin sprint ni responsable: listas para "Planificar sprints".
  const stories: [string, string, string, number, string, string[], string[]][] = [
    [
      'Tabla de conciliación de pagos con el banco',
      'Como analista de finanzas, quiero que cada pago quede enlazado con su movimiento bancario para saber qué falta por conciliar.',
      'Base de datos',
      5,
      'alta',
      ['PostgreSQL', 'Conciliación'],
      ['Dado un pago aprobado, cuando llega su movimiento bancario, entonces ambos quedan enlazados.', 'Los pagos sin movimiento en 48 h se marcan como pendientes.'],
    ],
    [
      'Importar el extracto bancario en CSV',
      'Como analista de finanzas, quiero subir el extracto del banco en CSV para no digitar los movimientos a mano.',
      'Backend',
      3,
      'alta',
      ['Node.js', 'CSV'],
      ['Acepta el formato CSV del banco y rechaza filas inválidas con un mensaje claro.', 'No duplica movimientos ya importados.'],
    ],
    [
      'Pantalla de conciliación para finanzas',
      'Como analista de finanzas, quiero ver los pagos pendientes de conciliar y filtrarlos por fecha para cerrar el día rápido.',
      'Frontend',
      5,
      'media',
      ['React', 'Tablas'],
      ['Lista los pagos con su estado de conciliación.', 'Permite filtrar por rango de fechas y exportar a CSV.'],
    ],
    [
      'Pruebas de regresión del flujo de conciliación',
      'Como QA, quiero pruebas automáticas del flujo de conciliación para detectar errores antes de cada despliegue.',
      'QA',
      3,
      'media',
      ['Playwright'],
      ['Cubre importación, enlace automático y conciliación manual.', 'Se ejecutan en el pipeline de CI.'],
    ],
    [
      'Prototipo del reporte mensual de conciliación',
      'Como gerente financiero, quiero un reporte mensual con lo conciliado y lo pendiente para presentarlo al comité.',
      'Diseño UI/UX',
      2,
      'baja',
      ['Figma'],
      ['El prototipo muestra totales conciliados y pendientes por banco.', 'El cliente lo valida antes de construirlo.'],
    ],
  ];
  stories.forEach(([title, description, area, points, priority, tags, criteria], i) => {
    run(
      `INSERT INTO tasks (id, project_id, sprint_id, title, description, status, story_points, priority, assignee_id, tags, created_at, position,
                          acceptance_criteria, definition_of_done, area, source_meeting_id)
       VALUES (:id, :projectId, :sprintId, :title, :description, 'backlog', :points, :priority, '', :tags, :created, :position,
               :criteria, :dod, :area, :meeting)`,
      {
        id: newId(),
        projectId,
        sprintId: backlog,
        title,
        description,
        points,
        priority,
        tags: JSON.stringify(tags),
        created: dateOnly(-3),
        position: -i,
        criteria: JSON.stringify(criteria),
        dod: JSON.stringify(
          ['Criterios de aceptación verificados', 'Código revisado en un pull request', 'Validado con finanzas'].map((text) => ({ text, done: false }))
        ),
        area,
        meeting: firstRequirementsId,
      }
    );
  });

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

  seedDemoCommunications(projectId, firstRequirementsId);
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
