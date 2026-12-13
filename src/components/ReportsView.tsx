import React, { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Bot, CheckCircle2, Eye, FileText, History, Loader2, Mail, Send, Settings2, X } from 'lucide-react';
import type { Communication, CommunicationKind, ProgressReport, ProjectSettings, ScheduledMeeting, Sprint } from '../types';
import { parseEmails } from '../lib/meetings';

interface ReportsViewProps {
  sprints: Sprint[];
  meetings: ScheduledMeeting[];
  communications: Communication[];
  settings: ProjectSettings;
  isLeader: boolean;
  teamSize: number;
  /** El servidor puede enviar correos de verdad (SMTP configurado y proyecto real). */
  isDemo: boolean;
  loadReport: (sprintId: string) => Promise<ProgressReport | null>;
  loadHtml: (communicationId: string) => Promise<string | null>;
  onSendReport: (sprintId: string, includeClients: boolean) => Promise<boolean>;
  onSaveSettings: (settings: Partial<ProjectSettings>) => Promise<boolean>;
  onOpenMeetings: () => void;
}

const KIND_LABEL: Record<CommunicationKind, string> = { acta: 'Acta', planificacion: 'Planificación', progreso: 'Progreso' };
const KIND_STYLE: Record<CommunicationKind, string> = {
  acta: 'text-info bg-info-soft border-info-line',
  planificacion: 'text-success bg-success-soft border-success-line',
  progreso: 'text-brand-ink bg-brand-soft border-brand-line',
};
const STATUS: Record<Communication['status'], { label: string; style: string }> = {
  enviado: { label: 'Enviado', style: 'text-success' },
  simulado: { label: 'Simulado', style: 'text-ink-3' },
  sin_smtp: { label: 'Sin SMTP', style: 'text-warning' },
  error: { label: 'Error', style: 'text-danger' },
};

const card = 'bg-surface border border-line rounded-xl p-5';
const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Vista previa de un correo: el HTML va en un iframe aislado (sin scripts). */
const EmailPreview: React.FC<{ html: string; title: string; height?: number }> = ({ html, title, height = 520 }) => (
  <iframe title={title} srcDoc={html} sandbox="" className="w-full rounded-xl border border-line bg-white" style={{ height }} />
);

const Toggle: React.FC<{ checked: boolean; disabled: boolean; onChange: (v: boolean) => void; label: string; hint: string }> = ({
  checked,
  disabled,
  onChange,
  label,
  hint,
}) => (
  <label className={`flex items-start gap-3 ${disabled ? 'opacity-70' : 'cursor-pointer'}`}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 accent-brand" />
    <span>
      <span className="block text-xs font-semibold text-ink">{label}</span>
      <span className="block text-[11px] text-ink-3 leading-relaxed">{hint}</span>
    </span>
  </label>
);

export const ReportsView: React.FC<ReportsViewProps> = ({
  sprints,
  meetings,
  communications,
  settings,
  isLeader,
  teamSize,
  isDemo,
  loadReport,
  loadHtml,
  onSendReport,
  onSaveSettings,
  onOpenMeetings,
}) => {
  const timeline = sprints.filter((s) => !s.isBacklog);
  const defaultSprint = timeline.find((s) => s.status === 'active') ?? timeline.find((s) => s.status === 'planning') ?? timeline.at(-1);
  const [sprintId, setSprintId] = useState(defaultSprint?.id ?? '');
  const [report, setReport] = useState<ProgressReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [includeClients, setIncludeClients] = useState(settings.reportEmails.length > 0);
  const [draft, setDraft] = useState({ ...settings, emailsText: settings.reportEmails.join(', ') });
  const [savingSettings, setSavingSettings] = useState(false);
  const [viewing, setViewing] = useState<{ subject: string; html: string } | null>(null);

  useEffect(() => {
    if (!sprintId) return;
    let alive = true;
    setLoading(true);
    loadReport(sprintId).then((r) => {
      if (!alive) return;
      setReport(r);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
    // Se recarga también cuando cambia el historial (p. ej. tras planificar o enviar).
  }, [sprintId, loadReport, communications.length]);

  useEffect(() => {
    setDraft({ ...settings, emailsText: settings.reportEmails.join(', ') });
  }, [settings]);

  useEffect(() => {
    if (!viewing) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setViewing(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewing]);

  const now = Date.now();
  const pendingMinutes = meetings.filter(
    (m) => m.notes && !m.minutesSentAt && Date.parse(m.startISO) + m.durationMinutes * 60_000 < now
  );
  const parsedEmails = parseEmails(draft.emailsText);
  const settingsChanged =
    draft.autoMinutes !== settings.autoMinutes ||
    draft.weeklyReport !== settings.weeklyReport ||
    parsedEmails.valid.join(',') !== settings.reportEmails.join(',');
  const recipients = teamSize + (includeClients ? settings.reportEmails.length : 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-28 md:pb-10 space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-ink flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-brand-ink" /> Reportes y actas
        </h1>
        <p className="text-sm text-ink-3 mt-1 max-w-3xl">
          Reportes de progreso del sprint, actas de las reuniones y resúmenes de planificación, enviados por correo al equipo y a los
          clientes. Cada envío queda registrado abajo.
        </p>
        {isDemo && (
          <p className="mt-3 inline-flex items-center gap-2 text-[11px] text-warning bg-warning-soft border border-warning-line rounded-lg px-3 py-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> En la demo los correos se simulan: quedan en el historial pero no salen.
          </p>
        )}
      </header>

      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        {/* Reporte de progreso */}
        <section className={card} aria-label="Reporte de progreso">
          <div className="flex flex-wrap items-center gap-3 pb-4 mb-4 border-b border-line">
            <h2 className="text-sm font-bold text-ink mr-auto">Reporte de progreso</h2>
            <label className="text-[11px] text-ink-3 flex items-center gap-2">
              Sprint
              <select
                value={sprintId}
                onChange={(e) => setSprintId(e.target.value)}
                className="px-3 py-1.5 bg-surface-2 border border-line rounded-lg text-xs text-ink"
              >
                {timeline.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.status === 'active' ? ' (activo)' : s.status === 'completed' ? ' (cerrado)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {timeline.length === 0 && <p className="text-xs text-ink-4">Crea un sprint para ver su reporte.</p>}
          {loading && !report && (
            <p className="flex items-center gap-2 text-xs text-ink-3">
              <Loader2 className="w-4 h-4 animate-spin" /> Calculando el reporte…
            </p>
          )}

          {report && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="rounded-xl bg-surface-2 border border-line p-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-4">Avance</p>
                  <p className="text-xl font-bold text-ink tabular-nums">{report.data.percent}%</p>
                </div>
                <div className="rounded-xl bg-surface-2 border border-line p-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-4">Puntos</p>
                  <p className="text-xl font-bold text-ink tabular-nums">
                    {report.data.donePoints}
                    <span className="text-sm text-ink-4">/{report.data.totalPoints}</span>
                  </p>
                </div>
                <div className="rounded-xl bg-surface-2 border border-line p-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-4">Tiempo usado</p>
                  <p className="text-xl font-bold text-ink tabular-nums">{report.data.elapsedPercent ?? '—'}{report.data.elapsedPercent !== null && '%'}</p>
                </div>
                <div className="rounded-xl bg-surface-2 border border-line p-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-4">Alertas</p>
                  <p className={`text-xl font-bold tabular-nums ${report.data.risks.length ? 'text-warning' : 'text-success'}`}>
                    {report.data.risks.length}
                  </p>
                </div>
              </div>

              <EmailPreview html={report.html} title={`Vista previa: ${report.subject}`} />

              {isLeader ? (
                <div className="flex flex-wrap items-center gap-3 mt-4">
                  {settings.reportEmails.length > 0 && (
                    <label className="flex items-center gap-2 text-[11px] text-ink-2">
                      <input type="checkbox" checked={includeClients} onChange={(e) => setIncludeClients(e.target.checked)} className="accent-brand" />
                      Incluir clientes ({settings.reportEmails.length})
                    </label>
                  )}
                  <button
                    disabled={sending}
                    onClick={async () => {
                      setSending(true);
                      await onSendReport(report.data.sprint.id, includeClients);
                      setSending(false);
                    }}
                    className="ml-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Enviar reporte a {recipients} {recipients === 1 ? 'persona' : 'personas'}
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-ink-4 mt-3">Solo el líder del equipo envía los reportes.</p>
              )}
            </>
          )}
        </section>

        <div className="space-y-6">
          {/* Envíos automáticos */}
          <section className={card} aria-label="Envíos automáticos">
            <h2 className="text-sm font-bold text-ink flex items-center gap-2 pb-3 mb-4 border-b border-line">
              <Settings2 className="w-4 h-4 text-brand-ink" /> Envíos automáticos
            </h2>
            <div className="space-y-4">
              <Toggle
                checked={draft.autoMinutes}
                disabled={!isLeader}
                onChange={(v) => setDraft({ ...draft, autoMinutes: v })}
                label="Acta automática de cada reunión"
                hint="Al guardar las notas de una reunión que ya terminó, se redacta el acta y se envía a sus asistentes."
              />
              <Toggle
                checked={draft.weeklyReport}
                disabled={!isLeader}
                onChange={(v) => setDraft({ ...draft, weeklyReport: v })}
                label="Reporte semanal de progreso"
                hint="Cada viernes por la tarde, al equipo y a los clientes de abajo."
              />
              <label className="block">
                <span className="block text-xs font-semibold text-ink">Clientes que reciben reportes</span>
                <textarea
                  rows={2}
                  disabled={!isLeader}
                  value={draft.emailsText}
                  onChange={(e) => setDraft({ ...draft, emailsText: e.target.value })}
                  placeholder="cliente@empresa.com, otra@empresa.com"
                  className="mt-1 w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:border-brand disabled:opacity-70"
                />
                {parsedEmails.invalid.length > 0 && (
                  <span className="block text-[11px] text-danger mt-1">No parecen correos: {parsedEmails.invalid.join(', ')}</span>
                )}
              </label>
              {isLeader && (
                <button
                  disabled={!settingsChanged || savingSettings || parsedEmails.invalid.length > 0}
                  onClick={async () => {
                    setSavingSettings(true);
                    await onSaveSettings({ autoMinutes: draft.autoMinutes, weeklyReport: draft.weeklyReport, reportEmails: parsedEmails.valid });
                    setSavingSettings(false);
                  }}
                  className="w-full px-4 py-2 rounded-xl text-xs font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-40"
                >
                  Guardar envíos automáticos
                </button>
              )}
            </div>
          </section>

          {/* Actas pendientes */}
          <section className={card} aria-label="Actas pendientes">
            <h2 className="text-sm font-bold text-ink flex items-center gap-2 pb-3 mb-3 border-b border-line">
              <FileText className="w-4 h-4 text-brand-ink" /> Actas sin enviar
              <span className="ml-auto text-xs tabular-nums text-brand-ink">{pendingMinutes.length}</span>
            </h2>
            {pendingMinutes.length === 0 ? (
              <p className="text-[11px] text-ink-4 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Todas las reuniones con notas tienen su acta enviada.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {pendingMinutes.map((m) => (
                  <li key={m.id} className="text-[11px] text-ink-2 flex items-center justify-between gap-2">
                    <span className="truncate">{m.title}</span>
                    <span className="text-ink-4 shrink-0">{formatWhen(m.startISO)}</span>
                  </li>
                ))}
              </ul>
            )}
            {pendingMinutes.length > 0 && (
              <button onClick={onOpenMeetings} className="mt-3 text-[11px] font-semibold text-brand-ink hover:text-ink">
                Ir a Reuniones para generarlas →
              </button>
            )}
          </section>
        </div>
      </div>

      {/* Historial */}
      <section className={card} aria-label="Historial de envíos">
        <h2 className="text-sm font-bold text-ink flex items-center gap-2 pb-3 mb-3 border-b border-line">
          <History className="w-4 h-4 text-brand-ink" /> Historial de envíos
          <span className="ml-auto text-xs tabular-nums text-brand-ink">{communications.length}</span>
        </h2>
        {communications.length === 0 ? (
          <p className="text-xs text-ink-4">Todavía no se ha enviado ningún acta ni reporte.</p>
        ) : (
          <ul className="divide-y divide-line">
            {communications.map((c) => (
              <li key={c.id} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${KIND_STYLE[c.kind]}`}>{KIND_LABEL[c.kind]}</span>
                <span className="text-xs text-ink flex-1 min-w-[200px] truncate" title={c.subject}>
                  {c.subject}
                </span>
                <span className="text-[11px] text-ink-3 inline-flex items-center gap-1" title={c.recipients.join(', ')}>
                  <Mail className="w-3 h-3" /> {c.recipients.length}
                </span>
                <span className={`text-[11px] font-semibold ${STATUS[c.status].style}`} title={c.detail}>
                  {STATUS[c.status].label}
                </span>
                <span className="text-[11px] text-ink-4 inline-flex items-center gap-1 w-40 justify-end">
                  {c.automatic && <Bot className="w-3 h-3 text-brand-ink" aria-label="Automático" />}
                  {c.automatic ? 'Automático' : c.createdByName} · {formatWhen(c.createdAt)}
                </span>
                <button
                  onClick={async () => {
                    const html = await loadHtml(c.id);
                    if (html) setViewing({ subject: c.subject, html });
                  }}
                  aria-label={`Ver ${c.subject}`}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-3 hover:text-ink hover:bg-surface-3"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {viewing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setViewing(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={viewing.subject}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-surface border border-brand-line rounded-xl p-4"
          >
            <div className="flex items-center gap-3 mb-3">
              <h3 className="text-sm font-semibold text-ink flex-1 truncate">{viewing.subject}</h3>
              <button onClick={() => setViewing(null)} aria-label="Cerrar" className="text-ink-3 hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>
            <EmailPreview html={viewing.html} title={viewing.subject} height={600} />
          </div>
        </div>
      )}
    </div>
  );
};
