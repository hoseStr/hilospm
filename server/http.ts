import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './validate.ts';

type Handler = (req: Request, res: Response) => unknown | Promise<unknown>;

/**
 * Envuelve un manejador: si devuelve un valor, se envía como JSON; si lanza
 * HttpError, se responde con su estado y mensaje; cualquier otro error es un 500.
 */
export const handle =
  (fn: Handler) =>
  async (req: Request, res: Response, _next: NextFunction) => {
    try {
      const result = await fn(req, res);
      if (!res.headersSent) res.json(result ?? { ok: true });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error(`[${req.method} ${req.originalUrl}]`, err);
      res.status(500).json({ error: 'Error interno del servidor.' });
    }
  };

/** Límite sencillo de peticiones por usuario en memoria (ventana deslizante). */
export function rateLimit(maxPerMinute: number, message = 'Demasiadas peticiones a la IA. Espera un minuto.') {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.user?.id ?? req.ip ?? 'anon';
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= maxPerMinute) {
      res.status(429).json({ error: message });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
