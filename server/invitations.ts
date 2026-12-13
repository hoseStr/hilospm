/**
 * Invitaciones a equipos.
 *
 * El líder invita por correo (con un rol opcional). La persona ve la invitación
 * al iniciar sesión con Google usando ese correo y decide si la acepta. Al
 * aceptarla se crea su membresía; el líder puede asignarle o cambiarle el rol.
 */
import { Router, type Request } from 'express';
import { all, newId, nowISO, one, run, transaction } from './db.ts';
import { getMembership } from './models.ts';
import { handle } from './http.ts';
import { HttpError, email as emailField, str } from './validate.ts';
import { escapeHtml, layout, sendMail } from './mailer.ts';
import { appUrl } from './auth.ts';

const INVITE_DAYS = 14;
const MAX_INVITES_PER_HOUR = 30;
export const UNASSIGNED_ROLE = 'Por asignar';

export const invitationsRouter = Router();

interface InvitationRow {
  id: string;
  team_id: string;
  email: string;
  job_role: string;
  invited_by: string | null;
  status: string;
  created_at: string;
  expires_at: string;
}

export const toInvitation = (i: InvitationRow & { invited_by_name?: string | null }) => ({
  id: i.id,
  email: i.email,
  role: i.job_role,
  invitedByName: i.invited_by_name ?? '',
  createdAt: i.created_at,
  expiresAt: i.expires_at,
  expired: i.expires_at < nowISO(),
});

/** Invitaciones pendientes de un equipo (incluidas las vencidas, para poder reenviarlas). */
export const listTeamInvitations = (teamId: string) =>
  all<InvitationRow & { invited_by_name: string | null }>(
    `SELECT i.*, u.name AS invited_by_name FROM invitations i LEFT JOIN users u ON u.id = i.invited_by
      WHERE i.team_id = :teamId AND i.status = 'pending' ORDER BY i.created_at DESC`,
    { teamId }
  ).map(toInvitation);

/** Invitaciones vigentes dirigidas al correo del usuario. */
export const listMyInvitations = (email: string) =>
  all<{ id: string; team_id: string; team_name: string; job_role: string; invited_by_name: string | null; created_at: string }>(
    `SELECT i.id, i.team_id, t.name AS team_name, i.job_role, u.name AS invited_by_name, i.created_at
       FROM invitations i JOIN teams t ON t.id = i.team_id LEFT JOIN users u ON u.id = i.invited_by
      WHERE i.email = :email AND i.status = 'pending' AND i.expires_at > :now
      ORDER BY i.created_at DESC`,
    { email: email.toLowerCase(), now: nowISO() }
  ).map((i) => ({
    id: i.id,
    teamId: i.team_id,
    teamName: i.team_name,
    role: i.job_role,
    invitedByName: i.invited_by_name ?? '',
    createdAt: i.created_at,
  }));

function requireLeader(teamId: string, userId: string) {
  const m = getMembership(teamId, userId);
  if (!m) throw new HttpError(404, 'Equipo no encontrado.');
  if (m.team_role !== 'leader') throw new HttpError(403, 'Solo el líder del equipo puede gestionar invitaciones.');
}

/**
 * Envía el correo de una invitación. Devuelve si salió y el enlace, para que el
 * líder pueda compartirlo a mano si no hay SMTP o si es una cuenta demo.
 */
async function deliver(req: Request, inv: InvitationRow): Promise<{ emailSent: boolean; link: string; emailError?: string }> {
  const link = `${appUrl(req)}/#/onboarding`;
  // Desde la demo nunca se envían correos reales: evita que se use para mandar spam.
  if (req.user!.is_demo || inv.email.endsWith('.example')) return { emailSent: false, link };

  const team = one<{ name: string }>('SELECT name FROM teams WHERE id = :id', { id: inv.team_id })!;
  const inviter = req.user!.name;
  const role = inv.job_role && inv.job_role !== UNASSIGNED_ROLE ? inv.job_role : '';
  const intro = `${inviter} te invitó a unirte al equipo «${team.name}» en HiloSPM${role ? ` como ${role}` : ''}.`;
  const how = `Para aceptar, entra con tu cuenta de Google usando este correo (${inv.email}). La invitación vence en ${INVITE_DAYS} días.`;
  try {
    const emailSent = await sendMail({
      to: inv.email,
      replyTo: req.user!.email,
      subject: `${inviter} te invitó a ${team.name} en HiloSPM`,
      text: `${intro}\n\n${how}\n\nAceptar invitación: ${link}\n`,
      html: layout({
        title: `Te invitaron a ${escapeHtml(team.name)}`,
        paragraphs: [escapeHtml(intro), escapeHtml(how)],
        buttonLabel: 'Ver invitación',
        buttonUrl: link,
        footer: 'Si no esperabas este correo, puedes ignorarlo.',
      }),
    });
    return { emailSent, link };
  } catch (err) {
    console.error('[invitations] No se pudo enviar el correo:', err);
    return { emailSent: false, link, emailError: 'El servidor de correo rechazó el envío. Comparte el enlace a mano.' };
  }
}

/** Límite de correos de invitación por usuario y hora (envíos y reenvíos), para evitar abusos. */
const sends = new Map<string, number[]>();
function checkRateLimit(userId: string) {
  const now = Date.now();
  const recent = (sends.get(userId) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= MAX_INVITES_PER_HOUR) throw new HttpError(429, 'Has enviado demasiadas invitaciones. Espera un rato.');
  recent.push(now);
  sends.set(userId, recent);
}

/* ------------------------------ Del líder ------------------------------- */

invitationsRouter.post(
  '/teams/:teamId/invitations',
  handle(async (req, res) => {
    const { teamId } = req.params;
    requireLeader(teamId, req.user!.id);
    checkRateLimit(req.user!.id);
    const email = emailField(req.body?.email);
    if (!email) throw new HttpError(400, 'Escribe el correo de la persona.');
    const role = str(req.body?.role, 'role', { max: 60 }) || UNASSIGNED_ROLE;

    const isMember = one(
      'SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.team_id = :teamId AND u.email = :email',
      { teamId, email }
    );
    if (isMember) throw new HttpError(409, `${email} ya es parte del equipo.`);

    const now = new Date();
    const inv: InvitationRow = {
      id: newId(),
      team_id: teamId,
      email,
      job_role: role,
      invited_by: req.user!.id,
      status: 'pending',
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + INVITE_DAYS * 864e5).toISOString(),
    };
    transaction(() => {
      // Si ya había una pendiente para ese correo, se reemplaza (equivale a reenviarla).
      run("UPDATE invitations SET status = 'revoked' WHERE team_id = :teamId AND email = :email AND status = 'pending'", {
        teamId,
        email,
      });
      run(
        `INSERT INTO invitations (id, team_id, email, job_role, invited_by, status, created_at, expires_at)
         VALUES (:id, :team_id, :email, :job_role, :invited_by, :status, :created_at, :expires_at)`,
        { ...inv }
      );
    });
    const delivery = await deliver(req, inv);
    res.status(201);
    return { invitation: toInvitation({ ...inv, invited_by_name: req.user!.name }), ...delivery };
  })
);

invitationsRouter.post(
  '/teams/:teamId/invitations/:invitationId/resend',
  handle(async (req) => {
    const { teamId, invitationId } = req.params;
    requireLeader(teamId, req.user!.id);
    checkRateLimit(req.user!.id);
    const inv = one<InvitationRow>("SELECT * FROM invitations WHERE id = :id AND team_id = :teamId AND status = 'pending'", {
      id: invitationId,
      teamId,
    });
    if (!inv) throw new HttpError(404, 'La invitación ya no está pendiente.');
    inv.expires_at = new Date(Date.now() + INVITE_DAYS * 864e5).toISOString();
    run('UPDATE invitations SET expires_at = :exp WHERE id = :id', { exp: inv.expires_at, id: inv.id });
    const delivery = await deliver(req, inv);
    return { invitation: toInvitation({ ...inv, invited_by_name: req.user!.name }), ...delivery };
  })
);

invitationsRouter.delete(
  '/teams/:teamId/invitations/:invitationId',
  handle((req) => {
    const { teamId, invitationId } = req.params;
    requireLeader(teamId, req.user!.id);
    const r = run(
      "UPDATE invitations SET status = 'revoked', responded_at = :now WHERE id = :id AND team_id = :teamId AND status = 'pending'",
      { id: invitationId, teamId, now: nowISO() }
    );
    if (r.changes === 0) throw new HttpError(404, 'La invitación ya no está pendiente.');
    return { ok: true };
  })
);

/* ---------------------------- De quien la recibe ---------------------------- */

function myPendingInvitation(req: Request): InvitationRow {
  const inv = one<InvitationRow>("SELECT * FROM invitations WHERE id = :id AND email = :email AND status = 'pending'", {
    id: req.params.invitationId,
    email: req.user!.email.toLowerCase(),
  });
  if (!inv) throw new HttpError(404, 'La invitación no existe o ya fue respondida.');
  if (inv.expires_at < nowISO()) throw new HttpError(410, 'La invitación venció. Pídele al líder que te la reenvíe.');
  return inv;
}

invitationsRouter.post(
  '/invitations/:invitationId/accept',
  handle((req) => {
    const inv = myPendingInvitation(req);
    transaction(() => {
      run(
        `INSERT OR IGNORE INTO memberships (team_id, user_id, team_role, job_role, joined_at)
         VALUES (:teamId, :userId, 'member', :role, :now)`,
        { teamId: inv.team_id, userId: req.user!.id, role: inv.job_role || UNASSIGNED_ROLE, now: nowISO() }
      );
      run("UPDATE invitations SET status = 'accepted', responded_at = :now WHERE id = :id", { id: inv.id, now: nowISO() });
    });
    const firstProject = one<{ id: string }>('SELECT id FROM projects WHERE team_id = :teamId ORDER BY created_at LIMIT 1', {
      teamId: inv.team_id,
    });
    return { teamId: inv.team_id, projectId: firstProject?.id ?? null };
  })
);

invitationsRouter.post(
  '/invitations/:invitationId/decline',
  handle((req) => {
    const inv = myPendingInvitation(req);
    run("UPDATE invitations SET status = 'declined', responded_at = :now WHERE id = :id", { id: inv.id, now: nowISO() });
    return { ok: true };
  })
);
