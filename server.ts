/**
 * Servidor de HiloSPM.
 *
 * Sirve el frontend (Vite en desarrollo, `dist/` en producción) y expone la API:
 *   /api/auth/*     inicio de sesión con Google, acceso demo y cierre de sesión
 *   /api/health     estado de la IA (público)
 *   /api/me, /api/teams/*          usuario, equipos, proyectos, miembros e invitaciones
 *   /api/invitations/*             aceptar o rechazar invitaciones propias
 *   /api/projects/:projectId/*     sprints, tareas, reuniones e historial
 *   /api/requirements, /api/voice-command   IA con Gemini
 *
 * Todo lo que no es /api/auth ni /api/health exige sesión.
 */
import './server/env.ts';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cleanup } from './server/db.ts';
import { authRouter, demoEnabled, googleEnabled, requireUser } from './server/auth.ts';
import { workspaceRouter } from './server/workspace.ts';
import { boardRouter } from './server/board.ts';
import { invitationsRouter } from './server/invitations.ts';
import { mailEnabled } from './server/mailer.ts';
import { aiHealth, aiRouter, hasRealKey } from './server/ai.ts';
import { rateLimit } from './server/http.ts';
import { runScheduledReports } from './server/communications.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1); // Cloud Run y otros proxies: respeta X-Forwarded-Proto para las cookies seguras.
app.use(express.json({ limit: '26mb' }));

app.use('/api/auth', authRouter);
app.get('/api/health', aiHealth);

app.use('/api', requireUser);
app.use(['/api/requirements', '/api/voice-command'], rateLimit(20));
// Actas con IA y correos de actas o reportes.
app.use(/^\/api\/projects\/[^/]+\/(meetings\/[^/]+\/minutes(\/send)?|reports\/progress\/send)$/, rateLimit(10, 'Demasiadas actas o reportes seguidos. Espera un minuto.'));
// Cada consulta de disponibilidad llama a Google una vez por miembro.
app.use(/^\/api\/projects\/[^/]+\/(availability|meetings)$/, rateLimit(30, 'Demasiadas consultas al calendario. Espera un minuto.'));
app.use('/api', workspaceRouter, invitationsRouter, boardRouter, aiRouter);
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Ruta de API no encontrada.' });
});

async function start() {
  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(distDir)) {
      console.error('No existe dist/. Ejecuta "npm run build" antes de "npm start".');
      process.exit(1);
    }
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.get(/.*/, (_req: Request, res: Response) => res.sendFile(path.join(distDir, 'index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  cleanup();
  setInterval(cleanup, 6 * 60 * 60 * 1000).unref();
  // Reportes semanales automáticos: se revisa cada hora (los viernes desde las 16:00).
  const scheduled = () => runScheduledReports().catch((err) => console.error('[reportes]', err));
  scheduled();
  setInterval(scheduled, 60 * 60 * 1000).unref();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HiloSPM escuchando en http://localhost:${PORT}`);
    console.log(hasRealKey ? 'IA activa (Gemini).' : 'IA desactivada: falta GEMINI_API_KEY (se usa el modo local).');
    console.log(
      googleEnabled
        ? 'Inicio de sesión con Google activo.'
        : 'Inicio de sesión con Google desactivado: faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.'
    );
    console.log(mailEnabled ? 'Envío de correos activo (SMTP).' : 'Envío de correos desactivado: falta SMTP_URL (las invitaciones muestran el enlace para copiarlo).');
    if (demoEnabled) console.log('Acceso demo activo (desactívalo con ALLOW_DEMO_LOGIN=false).');
  });
}

start();
