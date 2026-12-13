/**
 * Utilidades de GitHub. Por ahora solo verifica que un usuario existe, usando
 * la API pública (sin token, 60 consultas por hora por IP). El paso 4 añadirá
 * la vinculación de repositorios y las invitaciones de colaboradores.
 */
import { HttpError } from './validate.ts';

/**
 * Devuelve el nombre de usuario tal como lo escribe GitHub (mayúsculas incluidas).
 * Si GitHub no responde o se agotó el límite, acepta el nombre sin verificar.
 */
export async function verifyGithubUser(username: string): Promise<string> {
  if (!username) return '';
  try {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'HiloSPM' },
      signal: AbortSignal.timeout(4000),
    });
    if (res.status === 404) throw new HttpError(400, `No existe ningún usuario de GitHub llamado "${username}".`);
    if (res.ok) {
      const data = (await res.json()) as { login?: string; type?: string };
      if (data.type && data.type !== 'User') throw new HttpError(400, `"${username}" es una organización, no un usuario de GitHub.`);
      return data.login ?? username;
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
  }
  return username;
}
