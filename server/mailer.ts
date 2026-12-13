/**
 * Envío de correos por SMTP. Se configura con SMTP_URL (ver .env.example).
 * Sin SMTP_URL, sendMail devuelve false y la app ofrece el enlace para copiarlo.
 * Lo usan las invitaciones (paso 2) y lo usarán las actas y reportes (paso 6).
 */
import nodemailer from 'nodemailer';

const SMTP_URL = process.env.SMTP_URL ?? '';
const transport = SMTP_URL ? nodemailer.createTransport(SMTP_URL) : null;
export const mailEnabled = transport !== null;

/** Remitente: MAIL_FROM o, si no está, el usuario de la URL SMTP. */
function defaultFrom(): string {
  if (process.env.MAIL_FROM) return process.env.MAIL_FROM;
  try {
    return `"HiloSPM" <${decodeURIComponent(new URL(SMTP_URL).username)}>`;
  } catch {
    return 'HiloSPM <no-reply@localhost>';
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export interface Mail {
  /** Uno o varios destinatarios separados por coma. */
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

/** Envía un correo. Devuelve true si salió, false si no hay SMTP configurado. Lanza si el SMTP falla. */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!transport) return false;
  await transport.sendMail({ from: defaultFrom(), ...mail });
  return true;
}

/** Plantilla HTML sencilla con un botón, compatible con la mayoría de clientes de correo. */
export function layout(opts: { title: string; paragraphs: string[]; buttonLabel: string; buttonUrl: string; footer: string }): string {
  return emailFrame({
    title: opts.title,
    body: opts.paragraphs.map((t) => para(t)).join(''),
    buttonLabel: opts.buttonLabel,
    buttonUrl: opts.buttonUrl,
    footer: opts.footer,
  });
}

/* Piezas para correos más largos (actas y reportes). Todo el texto que reciben ya debe venir escapado. */
export const para = (html: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;color:#334155">${html}</p>`;
export const heading = (html: string) =>
  `<h2 style="margin:22px 0 8px;font-size:16px;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:6px">${html}</h2>`;
export const list = (items: string[]) =>
  items.length
    ? `<ul style="margin:0 0 14px;padding-left:20px;font-size:14px;line-height:1.55;color:#334155">${items.map((i) => `<li style="margin-bottom:4px">${i}</li>`).join('')}</ul>`
    : para('<span style="color:#94a3b8">Nada que reportar.</span>');
export const muted = (html: string) => `<span style="color:#64748b">${html}</span>`;

export function emailFrame(opts: { title: string; body: string; buttonLabel?: string; buttonUrl?: string; footer: string }): string {
  const button =
    opts.buttonLabel && opts.buttonUrl
      ? `<p style="margin:24px 0"><a href="${escapeHtml(opts.buttonUrl)}" style="background:#5345d0;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;display:inline-block">${opts.buttonLabel}</a></p>`
      : '';
  return `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" style="max-width:600px;background:#ffffff;border-radius:16px;padding:32px" cellpadding="0" cellspacing="0"><tr><td>
      <p style="margin:0 0 20px;font-size:20px;font-weight:700;color:#0f172a">Hilo<span style="color:#5345d0">SPM</span></p>
      <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a">${opts.title}</h1>
      ${opts.body}
      ${button}
      <p style="margin:16px 0 0;font-size:12px;color:#64748b">${opts.footer}</p>
    </td></tr></table>
  </td></tr></table></body></html>`;
}
