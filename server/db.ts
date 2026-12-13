/**
 * Base de datos de HiloSPM: SQLite con el módulo nativo de Node (node:sqlite),
 * sin dependencias que compilar. El archivo vive en DATA_DIR (por defecto ./data).
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'hilospm.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

/**
 * Migraciones en orden. Cada una se aplica una sola vez (PRAGMA user_version).
 * Para cambiar el esquema, añade una entrada nueva al final; no edites las anteriores.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id              TEXT PRIMARY KEY,
    google_sub      TEXT UNIQUE,              -- NULL: miembro registrado a mano que aún no ha iniciado sesión
    email           TEXT NOT NULL,
    name            TEXT NOT NULL,
    avatar_url      TEXT NOT NULL DEFAULT '',
    github_username TEXT NOT NULL DEFAULT '',
    timezone        TEXT NOT NULL DEFAULT 'UTC-5 (Bogotá / Lima / CDMX)',
    schedule        TEXT NOT NULL DEFAULT 'Lunes a Viernes · 09:00 - 17:00',
    weekly_hours    INTEGER NOT NULL DEFAULT 40,
    technologies    TEXT NOT NULL DEFAULT '[]', -- JSON: [{ name, level }]
    active_status   TEXT NOT NULL DEFAULT 'Disponible',
    is_demo         INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL
  );
  CREATE INDEX users_email ON users(email);

  -- Tokens de Google del usuario, para Calendar y Gmail en los siguientes pasos.
  CREATE TABLE oauth_tokens (
    user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    access_token  TEXT NOT NULL,
    refresh_token TEXT,
    scope         TEXT NOT NULL DEFAULT '',
    expires_at    INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE sessions (
    id         TEXT PRIMARY KEY,              -- hash SHA-256 del token de la cookie
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE teams (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
  );

  CREATE TABLE memberships (
    team_id   TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    team_role TEXT NOT NULL DEFAULT 'member' CHECK (team_role IN ('leader', 'member')),
    job_role  TEXT NOT NULL DEFAULT 'Fullstack Developer', -- Frontend, Backend, QA, Scrum Master...
    joined_at TEXT NOT NULL,
    PRIMARY KEY (team_id, user_id)
  );
  CREATE INDEX memberships_user ON memberships(user_id);

  CREATE TABLE projects (
    id          TEXT PRIMARY KEY,
    team_id     TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    github_repo TEXT NOT NULL DEFAULT '',
    is_demo     INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX projects_team ON projects(team_id);

  CREATE TABLE sprints (
    id         TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    goal       TEXT NOT NULL DEFAULT '',
    start_date TEXT NOT NULL DEFAULT '—',
    end_date   TEXT NOT NULL DEFAULT '—',
    status     TEXT NOT NULL CHECK (status IN ('active', 'planning', 'completed')),
    is_backlog INTEGER NOT NULL DEFAULT 0,
    position   INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX sprints_project ON sprints(project_id);

  CREATE TABLE tasks (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sprint_id    TEXT NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL CHECK (status IN ('backlog', 'in_progress', 'review', 'done')),
    story_points INTEGER NOT NULL DEFAULT 3,
    priority     TEXT NOT NULL CHECK (priority IN ('baja', 'media', 'alta', 'urgente')),
    assignee_id  TEXT NOT NULL DEFAULT '',
    tags         TEXT NOT NULL DEFAULT '[]',
    created_at   TEXT NOT NULL,
    position     INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX tasks_project ON tasks(project_id);

  CREATE TABLE meetings (
    id               TEXT PRIMARY KEY,
    project_id       TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title            TEXT NOT NULL,
    type             TEXT NOT NULL CHECK (type IN ('daily', 'sprint_planning', 'retrospective', 'demo')),
    start_iso        TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL,
    attendees        TEXT NOT NULL DEFAULT '[]',
    meet_link        TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX meetings_project ON meetings(project_id);

  CREATE TABLE voice_logs (
    id                 TEXT PRIMARY KEY,
    project_id         TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    raw_voice          TEXT NOT NULL,
    interpreted_action TEXT NOT NULL,
    timestamp          TEXT NOT NULL,
    status             TEXT NOT NULL,
    source             TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX voice_logs_project ON voice_logs(project_id, timestamp);
  `,

  // v2: invitaciones por correo. Reemplazan a los "perfiles provisionales" de la v1.
  `
  CREATE TABLE invitations (
    id           TEXT PRIMARY KEY,
    team_id      TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    email        TEXT NOT NULL,
    job_role     TEXT NOT NULL DEFAULT '',
    invited_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'revoked')),
    created_at   TEXT NOT NULL,
    expires_at   TEXT NOT NULL,
    responded_at TEXT
  );
  CREATE INDEX invitations_email ON invitations(email, status);
  CREATE INDEX invitations_team ON invitations(team_id, status);
  CREATE UNIQUE INDEX invitations_one_pending ON invitations(team_id, email) WHERE status = 'pending';

  -- Los perfiles provisionales (registrados a mano, sin cuenta) pasan a ser invitaciones pendientes.
  INSERT OR IGNORE INTO invitations (id, team_id, email, job_role, invited_by, created_at, expires_at)
  SELECT lower(hex(randomblob(16))), m.team_id, u.email, m.job_role,
         (SELECT l.user_id FROM memberships l WHERE l.team_id = m.team_id AND l.team_role = 'leader' LIMIT 1),
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+14 days')
    FROM memberships m JOIN users u ON u.id = m.user_id
   WHERE u.google_sub IS NULL AND u.is_demo = 0;
  UPDATE tasks SET assignee_id = '' WHERE assignee_id IN (SELECT id FROM users WHERE google_sub IS NULL AND is_demo = 0);
  DELETE FROM users WHERE google_sub IS NULL AND is_demo = 0;
  `,

  // v3: reuniones con Google Calendar. Asistentes por id (no por nombre), invitados externos,
  // agenda, organizador y el evento de Google; nuevo tipo "requirements" (levantamiento).
  `
  CREATE TABLE meetings_v3 (
    id               TEXT PRIMARY KEY,
    project_id       TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title            TEXT NOT NULL,
    type             TEXT NOT NULL CHECK (type IN ('requirements', 'daily', 'sprint_planning', 'retrospective', 'demo')),
    start_iso        TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL,
    attendee_ids     TEXT NOT NULL DEFAULT '[]', -- ids de miembros del equipo
    guest_emails     TEXT NOT NULL DEFAULT '[]', -- clientes u otros invitados externos
    agenda           TEXT NOT NULL DEFAULT '',
    meet_link        TEXT NOT NULL DEFAULT '',
    organizer_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
    google_event_id  TEXT NOT NULL DEFAULT '',
    calendar_url     TEXT NOT NULL DEFAULT ''
  );
  INSERT INTO meetings_v3 (id, project_id, title, type, start_iso, duration_minutes, attendee_ids, meet_link)
  SELECT m.id, m.project_id, m.title, m.type, m.start_iso, m.duration_minutes,
         COALESCE((SELECT json_group_array(u.id) FROM json_each(m.attendees) a
                     JOIN users u ON u.name = a.value
                     JOIN memberships ms ON ms.user_id = u.id AND ms.team_id = p.team_id), '[]'),
         m.meet_link
    FROM meetings m JOIN projects p ON p.id = m.project_id;
  DROP TABLE meetings;
  ALTER TABLE meetings_v3 RENAME TO meetings;
  CREATE INDEX meetings_project ON meetings(project_id);
  `,

  // v4: backlog con IA. Historias con criterios de aceptación, Definición de Listo (lista
  // marcable), área técnica (para asignar por rol) y reunión de origen; notas de las reuniones.
  `
  ALTER TABLE tasks ADD COLUMN acceptance_criteria TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE tasks ADD COLUMN definition_of_done TEXT NOT NULL DEFAULT '[]'; -- [{ text, done }]
  ALTER TABLE tasks ADD COLUMN area TEXT NOT NULL DEFAULT '';
  ALTER TABLE tasks ADD COLUMN source_meeting_id TEXT NOT NULL DEFAULT '';
  ALTER TABLE meetings ADD COLUMN notes TEXT NOT NULL DEFAULT '';
  `,

  // v5: actas, reportes y su historial de envíos; ajustes de envío automático por proyecto.
  `
  ALTER TABLE meetings ADD COLUMN minutes TEXT NOT NULL DEFAULT '';           -- JSON del acta, o vacío
  ALTER TABLE meetings ADD COLUMN minutes_sent_at TEXT NOT NULL DEFAULT '';
  ALTER TABLE projects ADD COLUMN auto_minutes INTEGER NOT NULL DEFAULT 0;     -- enviar el acta al guardar las notas
  ALTER TABLE projects ADD COLUMN weekly_report INTEGER NOT NULL DEFAULT 0;    -- reporte de progreso cada viernes
  ALTER TABLE projects ADD COLUMN report_emails TEXT NOT NULL DEFAULT '[]';    -- clientes que reciben los reportes
  ALTER TABLE projects ADD COLUMN last_weekly_report TEXT NOT NULL DEFAULT '';
  CREATE TABLE communications (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('acta', 'planificacion', 'progreso')),
    subject     TEXT NOT NULL,
    recipients  TEXT NOT NULL DEFAULT '[]',
    status      TEXT NOT NULL CHECK (status IN ('enviado', 'simulado', 'sin_smtp', 'error')),
    detail      TEXT NOT NULL DEFAULT '',
    html        TEXT NOT NULL DEFAULT '',
    automatic   INTEGER NOT NULL DEFAULT 0,
    created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX communications_project ON communications(project_id, created_at);
  `,

  // v6: límites de trabajo en curso (WIP) por columna del tablero.
  `
  ALTER TABLE projects ADD COLUMN wip_limits TEXT NOT NULL DEFAULT '{}'; -- {"in_progress": 4, "review": 3}
  `,
];

function migrate() {
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let v = current; v < MIGRATIONS.length; v++) {
    transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

/** Ejecuta fn dentro de una transacción; si lanza, deshace todo. */
export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export const newId = () => randomUUID();
export const nowISO = () => new Date().toISOString();

type Params = Record<string, string | number | null>;

export const one = <T>(sql: string, params: Params = {}) => db.prepare(sql).get(params) as T | undefined;
export const all = <T>(sql: string, params: Params = {}) => db.prepare(sql).all(params) as T[];
export const run = (sql: string, params: Params = {}) => db.prepare(sql).run(params);

export function parseJsonArray<T>(raw: string): T[] {
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** Borra sesiones caducadas y, de paso, los espacios demo abandonados hace más de 7 días. */
export function cleanup() {
  run('DELETE FROM sessions WHERE expires_at < :now', { now: Date.now() });
  const staleDemoUsers = all<{ id: string }>(
    `SELECT u.id FROM users u
      WHERE u.is_demo = 1 AND u.created_at < :cutoff
        AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id)`,
    { cutoff: new Date(Date.now() - 7 * 864e5).toISOString() }
  );
  for (const { id } of staleDemoUsers) {
    transaction(() => {
      const teams = all<{ team_id: string }>('SELECT team_id FROM memberships WHERE user_id = :id', { id });
      for (const { team_id } of teams) {
        const members = all<{ user_id: string }>('SELECT user_id FROM memberships WHERE team_id = :team_id', { team_id });
        run('DELETE FROM teams WHERE id = :team_id', { team_id });
        // Los miembros de ejemplo solo existen dentro de ese equipo demo.
        for (const m of members) {
          run('DELETE FROM users WHERE id = :uid AND google_sub IS NULL AND NOT EXISTS (SELECT 1 FROM memberships WHERE user_id = :uid)', {
            uid: m.user_id,
          });
        }
      }
      run('DELETE FROM users WHERE id = :id', { id });
    });
  }
}

migrate();
