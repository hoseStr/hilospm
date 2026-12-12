import { ExtractionResult, Task, TeamMember, VoiceAction } from '../types';
import { parseCommandLocally } from './localCommandParser';
import { extractRequirementsLocally } from './localRequirements';
import { userTimeZone } from './dates';

export interface AiStatus {
  ai: boolean;
  model: string | null;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function postJson<T>(url: string, body: unknown, timeoutMs = 60000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(data.error || `Error ${res.status}`, res.status);
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('La IA tardó demasiado en responder.', 504);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

let statusPromise: Promise<AiStatus> | null = null;

/** Pregunta una sola vez al servidor si hay IA disponible. */
export function getAiStatus(): Promise<AiStatus> {
  if (!statusPromise) {
    statusPromise = fetch('/api/health')
      .then((r) => (r.ok ? r.json() : { ai: false, model: null }))
      .catch(() => ({ ai: false, model: null }));
  }
  return statusPromise;
}

/**
 * Interpreta un comando. Usa Gemini si está disponible y, si no, el parser local.
 * Devuelve también un aviso cuando hubo que recurrir al modo local por un error.
 */
export async function interpretCommand(
  command: string,
  tasks: Task[],
  members: TeamMember[]
): Promise<{ action: VoiceAction; notice?: string }> {
  const status = await getAiStatus();
  if (status.ai) {
    try {
      const action = await postJson<VoiceAction>(
        '/api/voice-command',
        {
          command,
          tasks: tasks.map(({ id, title, status, assigneeId }) => ({ id, title, status, assigneeId })),
          members: members.map(({ id, name, role }) => ({ id, name, role })),
          now: new Date().toISOString(),
          timeZone: userTimeZone(),
        },
        30000
      );
      return { action: { ...action, source: 'ia' } };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      return {
        action: parseCommandLocally(command, tasks, members),
        notice: `${message} Se usó el intérprete local.`,
      };
    }
  }
  return { action: parseCommandLocally(command, tasks, members) };
}

export interface AudioPayload {
  data: string; // base64 sin prefijo
  mimeType: string;
}

/** Convierte un Blob/File en base64 sin el prefijo data:. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Extrae historias de usuario de un texto o un audio.
 * Sin IA, el audio no se puede procesar y el texto usa las plantillas locales.
 */
export async function extractRequirements(
  input: { transcript?: string; audio?: AudioPayload },
  members: TeamMember[]
): Promise<ExtractionResult> {
  const status = await getAiStatus();
  if (!status.ai) {
    if (!input.transcript?.trim()) {
      throw new ApiError('Para analizar audio hace falta configurar GEMINI_API_KEY en el servidor. Pega la transcripción como texto.', 503);
    }
    await new Promise((r) => setTimeout(r, 500));
    return extractRequirementsLocally(input.transcript);
  }

  const result = await postJson<Omit<ExtractionResult, 'source'>>(
    '/api/requirements',
    {
      ...input,
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        technologies: m.technologies.map((t) => `${t.name} (${t.level})`),
        freeHours: Math.max(0, m.weeklyHours - m.assignedHours),
      })),
    },
    120000
  );

  return {
    ...result,
    requirements: (result.requirements ?? []).map((r, i) => ({ ...r, id: `req-${Date.now()}-${i}` })),
    source: 'ia',
  };
}
