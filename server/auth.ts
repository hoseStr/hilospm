/**
 * Autenticación: Google OAuth 2.0 (flujo "authorization code" en el servidor)
 * y sesiones en una cookie HttpOnly. El token de la cookie nunca se guarda en
 * claro: la tabla sessions solo tiene su hash.
 *
 * También ofrece un acceso demo que crea un espacio de trabajo aislado con
 * datos de ejemplo, útil para presentaciones sin credenciales de Google.
 */
import { Router, type NextFunction, type Request, type Response } from 'express';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { newId, nowISO, one, run } from './db.ts';
import { getUser, type UserRow } from './models.ts';
import { seedDemoWorkspace } from './seed.ts';
import { CALENDAR_SCOPES } from './calendar.ts';

const SESSION_COOKIE = 'hilospm_sid';
const STATE_COOKIE = 'hilospm_oauth_state';
const SESSION_DAYS = 30;
const DEMO_SESSION_DAYS = 3;

const IS_PROD = process.env.NODE_ENV === 'production';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? '';
export const googleEnabled = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
export const demoEnabled = process.env.ALLOW_DEMO_LOGIN !== 'false';

/** Permisos básicos de identidad. Calendar y Gmail se pedirán en sus propios pasos. */
const GOOGLE_SCOPES = ['openid', 'email', 'profile'];

/** URL pública de la app: APP_URL o, si no está, la del propio request. */
export function appUrl(req: Request): string {
  const configured = process.env.APP_URL;
  if (configured && configured !== 'MY_APP_URL') return configured.replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

/* ------------------------------- Cookies -------------------------------- */

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

function setCookie(res: Response, name: string, value: string, maxAgeSeconds: number) {
  res.cookie(name, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PROD,
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  });
}

/* ------------------------------- Sesiones ------------------------------- */

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

function startSession(res: Response, userId: string, days: number) {
  const token = randomBytes(32).toString('base64url');
  run('INSERT INTO sessions (id, user_id, expires_at) VALUES (:id, :userId, :exp)', {
    id: hashToken(token),
    userId,
    exp: Date.now() + days * 864e5,
  });
  setCookie(res, SESSION_COOKIE, token, days * 86400);
}

function userFromRequest(req: Request): UserRow | undefined {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return undefined;
  const session = one<{ user_id: string; expires_at: number }>('SELECT user_id, expires_at FROM sessions WHERE id = :id', {
    id: hashToken(token),
  });
  if (!session || session.expires_at < Date.now()) return undefined;
  return getUser(session.user_id);
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: UserRow;
    }
  }
}

/** Exige sesión. Deja el usuario en req.user. */
export function requireUser(req: Request, res: Response, next: NextFunction) {
  const user = userFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
    return;
  }
  req.user = user;
  next();
}

/* ------------------------------ Google OAuth ----------------------------- */

interface GoogleIdToken {
  iss: string;
  aud: string;
  sub: string;
  exp: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

/**
 * Lee el id_token recibido directamente del endpoint de tokens de Google por
 * HTTPS. Según la documentación de Google, en ese caso basta con comprobar
 * emisor, audiencia y caducidad (no hace falta verificar la firma).
 */
function readIdToken(idToken: string): GoogleIdToken {
  const payload = JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as GoogleIdToken;
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss)) throw new Error('Emisor inválido');
  if (payload.aud !== GOOGLE_CLIENT_ID) throw new Error('Audiencia inválida');
  if (payload.exp * 1000 < Date.now()) throw new Error('Token caducado');
  return payload;
}

/** Crea o actualiza el usuario de Google. Devuelve su id. */
function upsertGoogleUser(profile: GoogleIdToken): string {
  const email = (profile.email ?? '').toLowerCase();
  const name = profile.name || email.split('@')[0];
  const avatar = profile.picture ?? '';
  const existing = one<UserRow>('SELECT * FROM users WHERE google_sub = :sub', { sub: profile.sub });
  if (existing) {
    run('UPDATE users SET email = :email, name = :name, avatar_url = :avatar WHERE id = :id', { id: existing.id, email, name, avatar });
    return existing.id;
  }
  const id = newId();
  run(
    `INSERT INTO users (id, google_sub, email, name, avatar_url, created_at)
     VALUES (:id, :sub, :email, :name, :avatar, :now)`,
    { id, sub: profile.sub, email, name, avatar, now: nowISO() }
  );
  return id;
}

/* --------------------------------- Rutas -------------------------------- */

export const authRouter = Router();

authRouter.get('/config', (_req, res) => {
  res.json({ google: googleEnabled, demo: demoEnabled });
});

/**
 * Para qué se pidió el permiso a Google: iniciar sesión o conectar el calendario.
 * Viaja en la cookie de estado junto al valor anti-CSRF.
 */
type OAuthPurpose = 'login' | 'calendar';

function redirectToGoogle(req: Request, res: Response, purpose: OAuthPurpose, extra: Record<string, string>) {
  const state = randomBytes(24).toString('base64url');
  setCookie(res, STATE_COOKIE, `${state}|${purpose}`, 600);
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: `${appUrl(req)}/api/auth/google/callback`,
    response_type: 'code',
    state,
    include_granted_scopes: 'true',
    ...extra,
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

authRouter.get('/google', (req, res) => {
  if (!googleEnabled) {
    res.redirect('/?auth_error=google_no_configurado#/auth');
    return;
  }
  redirectToGoogle(req, res, 'login', { scope: GOOGLE_SCOPES.join(' '), prompt: 'select_account' });
});

/** Pide los permisos de Calendar a quien ya inició sesión con Google (autorización incremental). */
authRouter.get('/google/calendar', (req, res) => {
  const user = userFromRequest(req);
  if (!googleEnabled) return res.redirect('/?calendar_error=google_no_configurado#/meetings');
  if (!user) return res.redirect('/?auth_error=sesion#/auth');
  if (!user.google_sub) return res.redirect('/?calendar_error=demo#/meetings');
  redirectToGoogle(req, res, 'calendar', {
    scope: [...GOOGLE_SCOPES, ...CALENDAR_SCOPES].join(' '),
    access_type: 'offline', // para recibir el refresh token y crear eventos sin que la persona esté conectada
    prompt: 'consent',
    login_hint: user.email,
  });
});

authRouter.get('/google/callback', async (req, res) => {
  const [expected, purposeRaw] = (readCookie(req, STATE_COOKIE) ?? '').split('|');
  const purpose: OAuthPurpose = purposeRaw === 'calendar' ? 'calendar' : 'login';
  const fail = (code: string) =>
    res.redirect(purpose === 'calendar' ? `/?calendar_error=${code}#/meetings` : `/?auth_error=${code}#/auth`);
  const { code, state, error } = req.query as Record<string, string | undefined>;
  res.clearCookie(STATE_COOKIE, { path: '/' });

  if (error) return fail(error === 'access_denied' ? 'cancelado' : 'google');
  if (
    !code ||
    !state ||
    !expected ||
    state.length !== expected.length ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(expected))
  ) {
    return fail('estado_invalido');
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: `${appUrl(req)}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });
    const tokens = (await tokenRes.json()) as {
      id_token?: string;
      access_token?: string;
      refresh_token?: string;
      scope?: string;
      expires_in?: number;
      error?: string;
    };
    if (!tokenRes.ok || !tokens.id_token || !tokens.access_token) {
      console.error('[auth] Google rechazó el código:', tokens.error);
      return fail('google');
    }

    const profile = readIdToken(tokens.id_token);
    if (!profile.email || profile.email_verified === false) return fail('correo_no_verificado');

    if (purpose === 'calendar') {
      // El calendario debe ser de la misma cuenta con la que se inició sesión.
      const current = userFromRequest(req);
      if (!current || current.google_sub !== profile.sub) return fail('cuenta_distinta');
      const granted = tokens.scope ?? '';
      if (!CALENDAR_SCOPES.every((s) => granted.includes(s))) return fail('permisos_incompletos');
    }

    const userId = upsertGoogleUser(profile);
    run(
      `INSERT INTO oauth_tokens (user_id, access_token, refresh_token, scope, expires_at)
       VALUES (:userId, :access, :refresh, :scope, :exp)
       ON CONFLICT(user_id) DO UPDATE SET
         access_token = excluded.access_token,
         refresh_token = COALESCE(excluded.refresh_token, oauth_tokens.refresh_token),
         scope = excluded.scope,
         expires_at = excluded.expires_at`,
      {
        userId,
        access: tokens.access_token,
        refresh: tokens.refresh_token ?? null,
        scope: tokens.scope ?? '',
        exp: Date.now() + (tokens.expires_in ?? 3600) * 1000,
      }
    );

    if (purpose === 'calendar') {
      res.redirect('/?calendar=conectado#/meetings');
      return;
    }
    startSession(res, userId, SESSION_DAYS);
    res.redirect('/#/kanban');
  } catch (err) {
    console.error('[auth] Error en el callback de Google:', err);
    fail('google');
  }
});

authRouter.post('/demo', (_req, res) => {
  if (!demoEnabled) {
    res.status(403).json({ error: 'El acceso demo está desactivado en este servidor.' });
    return;
  }
  const userId = seedDemoWorkspace();
  startSession(res, userId, DEMO_SESSION_DAYS);
  res.json({ ok: true });
});

authRouter.post('/logout', (req, res) => {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) run('DELETE FROM sessions WHERE id = :id', { id: hashToken(token) });
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});
