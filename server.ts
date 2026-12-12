/**
 * Servidor de HiloSPM.
 *
 * Sirve el frontend (Vite en desarrollo, `dist/` en producción) y expone la API
 * que habla con Gemini. La clave GEMINI_API_KEY solo vive aquí: el navegador
 * nunca la recibe.
 */
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

// AI Studio inyecta las variables en tiempo de ejecución; en local se leen de .env.local.
dotenv.config({ path: ['.env.local', '.env'], quiet: true });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';

const apiKey = process.env.GEMINI_API_KEY;
const hasRealKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
const ai = hasRealKey ? new GoogleGenAI({ apiKey }) : null;

// Gemini acepta hasta ~20 MB por petición con audio en línea.
const MAX_AUDIO_BYTES = 18 * 1024 * 1024;

const app = express();
app.use(express.json({ limit: '26mb' }));

/* ------------------------------------------------------------------ */
/* Esquemas de salida estructurada                                     */
/* ------------------------------------------------------------------ */

const requirementsSchema = {
  type: 'object',
  properties: {
    transcript: {
      type: 'string',
      description: 'Transcripción literal del audio. Si la entrada ya era texto, repítela tal cual.',
    },
    projectTitle: { type: 'string' },
    summary: { type: 'string', description: 'Resumen ejecutivo de 2 o 3 frases.' },
    techStack: { type: 'array', items: { type: 'string' } },
    requirements: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          userStory: { type: 'string', description: 'Formato: Como <rol>, quiero <acción> para <beneficio>.' },
          acceptanceCriteria: { type: 'array', items: { type: 'string' } },
          suggestedPoints: { type: 'integer', enum: [1, 2, 3, 5, 8, 13] },
          priority: { type: 'string', enum: ['baja', 'media', 'alta', 'urgente'] },
          suggestedRole: { type: 'string' },
          suggestedTech: { type: 'array', items: { type: 'string' } },
          suggestedAssigneeId: {
            type: 'string',
            description: 'id del miembro del equipo más adecuado según tecnologías y carga, o cadena vacía.',
          },
        },
        required: [
          'title',
          'userStory',
          'acceptanceCriteria',
          'suggestedPoints',
          'priority',
          'suggestedRole',
          'suggestedTech',
          'suggestedAssigneeId',
        ],
      },
    },
  },
  required: ['transcript', 'projectTitle', 'summary', 'techStack', 'requirements'],
};

const voiceSchema = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['update_status', 'assign', 'create_task', 'schedule_meeting', 'unknown'],
    },
    taskId: { type: 'string', description: 'id exacto de una tarea existente, o cadena vacía.' },
    status: { type: 'string', enum: ['backlog', 'in_progress', 'review', 'done', ''] },
    memberId: { type: 'string', description: 'id exacto de un miembro existente, o cadena vacía.' },
    newTask: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        storyPoints: { type: 'integer', enum: [1, 2, 3, 5, 8, 13] },
        priority: { type: 'string', enum: ['baja', 'media', 'alta', 'urgente'] },
        assigneeId: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
    },
    meeting: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        type: { type: 'string', enum: ['daily', 'sprint_planning', 'retrospective', 'demo'] },
        startISO: { type: 'string', description: 'Fecha y hora de inicio en ISO 8601 con desfase horario.' },
        durationMinutes: { type: 'integer' },
      },
    },
    reply: {
      type: 'string',
      description: 'Respuesta breve en español: confirma lo hecho o pide la aclaración que falta.',
    },
  },
  required: ['action', 'reply'],
};

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function sendError(res: Response, status: number, message: string) {
  res.status(status).json({ error: message });
}

function parseJson(text: string | undefined) {
  if (!text) throw new Error('Gemini devolvió una respuesta vacía.');
  return JSON.parse(text);
}

function describeGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return { status: 429, message: 'Se agotó la cuota de Gemini. Espera un momento y vuelve a intentarlo.' };
  }
  if (/API key|PERMISSION_DENIED|401|403/i.test(raw)) {
    return { status: 401, message: 'La clave de Gemini no es válida o no tiene permisos.' };
  }
  return { status: 502, message: 'Gemini no pudo procesar la petición. Inténtalo de nuevo.' };
}

/* ------------------------------------------------------------------ */
/* Rutas                                                               */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ai: hasRealKey, model: hasRealKey ? MODEL : null });
});

/**
 * Convierte una transcripción o un audio en historias de usuario.
 * Cuerpo: { transcript?: string, audio?: { data: base64, mimeType }, members: [...] }
 */
app.post('/api/requirements', async (req: Request, res: Response) => {
  if (!ai) return sendError(res, 503, 'La IA no está configurada en el servidor.');

  const { transcript, audio, members = [] } = req.body ?? {};
  const hasText = typeof transcript === 'string' && transcript.trim().length > 0;
  const hasAudio = audio && typeof audio.data === 'string' && typeof audio.mimeType === 'string';

  if (!hasText && !hasAudio) return sendError(res, 400, 'Envía una transcripción o un audio.');
  if (hasText && transcript.length > 30000) return sendError(res, 413, 'La transcripción es demasiado larga.');
  if (hasAudio && Buffer.byteLength(audio.data, 'base64') > MAX_AUDIO_BYTES) {
    return sendError(res, 413, 'El audio supera los 18 MB. Recórtalo o súbelo por partes.');
  }

  const team = (members as Array<Record<string, unknown>>).slice(0, 30).map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    technologies: m.technologies,
    freeHours: m.freeHours,
  }));

  const instructions = [
    'Eres un analista ágil senior. A partir de la nota del cliente o la reunión, extrae requerimientos accionables.',
    'Escribe todo en español neutro. Divide el trabajo en historias pequeñas e independientes (entre 2 y 8).',
    'Cada historia lleva entre 2 y 5 criterios de aceptación verificables (preferiblemente en formato Dado/Cuando/Entonces).',
    'Estima en puntos Fibonacci. Marca como "urgente" o "alta" solo lo que el hablante declare urgente o bloqueante.',
    'Lo que el hablante deje explícitamente para una fase posterior, inclúyelo con prioridad "baja".',
    'No inventes funcionalidades que no se mencionen.',
    `Equipo disponible (elige suggestedAssigneeId entre estos ids según tecnologías y horas libres): ${JSON.stringify(team)}`,
  ].join('\n');

  const parts: Array<Record<string, unknown>> = [];
  if (hasAudio) {
    parts.push({ inlineData: { data: audio.data, mimeType: audio.mimeType } });
    parts.push({ text: 'Transcribe el audio y luego extrae los requerimientos.' });
  } else {
    parts.push({ text: `Transcripción:\n"""\n${transcript.trim()}\n"""` });
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: instructions,
        responseMimeType: 'application/json',
        responseJsonSchema: requirementsSchema,
        temperature: 0.3,
      },
    });
    res.json(parseJson(response.text));
  } catch (err) {
    console.error('[requirements]', err);
    const { status, message } = describeGeminiError(err);
    sendError(res, status, message);
  }
});

/**
 * Interpreta un comando en lenguaje natural y devuelve una acción estructurada.
 * El cliente valida los ids y aplica el cambio; el servidor no guarda estado.
 */
app.post('/api/voice-command', async (req: Request, res: Response) => {
  if (!ai) return sendError(res, 503, 'La IA no está configurada en el servidor.');

  const { command, tasks = [], members = [], now, timeZone } = req.body ?? {};
  if (typeof command !== 'string' || !command.trim()) return sendError(res, 400, 'El comando está vacío.');
  if (command.length > 1000) return sendError(res, 413, 'El comando es demasiado largo.');

  const context = {
    ahora: typeof now === 'string' ? now : new Date().toISOString(),
    zonaHoraria: typeof timeZone === 'string' ? timeZone : 'UTC',
    tareas: (tasks as Array<Record<string, unknown>>).slice(0, 200).map((t) => ({
      id: t.id,
      titulo: t.title,
      estado: t.status,
      responsable: t.assigneeId,
    })),
    miembros: (members as Array<Record<string, unknown>>).slice(0, 50).map((m) => ({ id: m.id, nombre: m.name, rol: m.role })),
  };

  const instructions = [
    'Eres el asistente de un tablero Kanban. Convierte la orden del usuario en UNA acción.',
    'Acciones: update_status (mover una tarea), assign (cambiar responsable), create_task, schedule_meeting, unknown.',
    'Estados válidos: backlog (por hacer), in_progress (en progreso), review (en revisión/QA), done (completada).',
    'Usa solo ids que existan en el contexto. Si la tarea o la persona es ambigua o no existe, usa action "unknown" y pregunta en reply.',
    'Para reuniones, calcula startISO a partir de "ahora" y la zona horaria; si no dicen hora, usa 09:30 del siguiente día hábil.',
    'Duraciones por defecto: daily 15, sprint_planning 60, retrospective 45, demo 45 minutos.',
    'Para create_task usa 3 puntos y prioridad media si no se indican.',
    `Contexto: ${JSON.stringify(context)}`,
  ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [{ role: 'user', parts: [{ text: command.trim() }] }],
      config: {
        systemInstruction: instructions,
        responseMimeType: 'application/json',
        responseJsonSchema: voiceSchema,
        temperature: 0.1,
      },
    });
    res.json(parseJson(response.text));
  } catch (err) {
    console.error('[voice-command]', err);
    const { status, message } = describeGeminiError(err);
    sendError(res, status, message);
  }
});

app.use('/api', (_req: Request, res: Response) => sendError(res, 404, 'Ruta de API no encontrada.'));

/* ------------------------------------------------------------------ */
/* Frontend                                                            */
/* ------------------------------------------------------------------ */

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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HiloSPM escuchando en http://localhost:${PORT}`);
    console.log(hasRealKey ? `IA activa con el modelo ${MODEL}` : 'IA desactivada: falta GEMINI_API_KEY (se usa el modo local).');
  });
}

start();
