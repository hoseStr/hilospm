import React, { useState } from 'react';
import { FileText, Loader2, Pencil, Send, Sparkles } from 'lucide-react';
import type { ActionItem, Minutes } from '../types';

type EditableMinutes = Omit<Minutes, 'source' | 'generatedAt'>;

interface MinutesPanelProps {
  title: string;
  minutes: Minutes | null;
  sentAt: string;
  recipients: number;
  canSend: boolean;
  onGenerate: () => Promise<boolean>;
  onSave: (minutes: EditableMinutes) => Promise<boolean>;
  onSend: () => Promise<boolean>;
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Compromisos en texto: "tarea | responsable | plazo", uno por línea. */
const itemsToText = (items: ActionItem[]) => items.map((a) => [a.task, a.owner, a.due].filter((x, i) => x || i === 0).join(' | ')).join('\n');
const textToItems = (text: string): ActionItem[] =>
  lines(text).map((l) => {
    const [task = '', owner = '', due = ''] = l.split('|').map((x) => x.trim());
    return { task, owner, due };
  });

const fieldClass =
  'w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:border-brand';

const Section: React.FC<{ title: string; items: React.ReactNode[] }> = ({ title, items }) => (
  <div>
    <h5 className="text-[10px] uppercase tracking-wider font-semibold text-brand-ink mb-1">{title}</h5>
    {items.length ? (
      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-ink-2 leading-relaxed">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    ) : (
      <p className="text-[11px] text-ink-4">Nada registrado.</p>
    )}
  </div>
);

/** Acta de una reunión: generarla desde las notas, revisarla, editarla y enviarla por correo. */
export const MinutesPanel: React.FC<MinutesPanelProps> = ({ title, minutes, sentAt, recipients, canSend, onGenerate, onSave, onSend }) => {
  const [busy, setBusy] = useState<'' | 'generate' | 'save' | 'send'>('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ summary: '', decisions: '', actionItems: '', nextSteps: '' });

  const run = async (kind: typeof busy, fn: () => Promise<boolean>) => {
    setBusy(kind);
    const ok = await fn();
    setBusy('');
    return ok;
  };

  if (!minutes) {
    return (
      <div className="mt-3 rounded-xl border border-dashed border-brand-line bg-brand-soft p-3 flex flex-wrap items-center gap-3">
        <p className="text-[11px] text-ink-2 flex-1 min-w-[180px]">
          Redacta el acta a partir de las notas: resumen, decisiones, compromisos con responsable y próximos pasos.
        </p>
        <button
          disabled={busy !== ''}
          onClick={() => run('generate', onGenerate)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-50"
        >
          {busy === 'generate' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
          {busy === 'generate' ? 'Redactando…' : 'Generar acta'}
        </button>
      </div>
    );
  }

  if (editing) {
    return (
      <div className="mt-3 rounded-xl border border-brand-line bg-surface-2 p-3 space-y-2">
        <label className="block text-[11px] text-ink-3">
          Resumen
          <textarea rows={3} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} className={`${fieldClass} mt-1`} />
        </label>
        <label className="block text-[11px] text-ink-3">
          Decisiones y acuerdos (uno por línea)
          <textarea rows={3} value={draft.decisions} onChange={(e) => setDraft({ ...draft, decisions: e.target.value })} className={`${fieldClass} mt-1`} />
        </label>
        <label className="block text-[11px] text-ink-3">
          Compromisos (uno por línea: tarea | responsable | plazo)
          <textarea rows={3} value={draft.actionItems} onChange={(e) => setDraft({ ...draft, actionItems: e.target.value })} className={`${fieldClass} mt-1 font-mono`} />
        </label>
        <label className="block text-[11px] text-ink-3">
          Próximos pasos (uno por línea)
          <textarea rows={2} value={draft.nextSteps} onChange={(e) => setDraft({ ...draft, nextSteps: e.target.value })} className={`${fieldClass} mt-1`} />
        </label>
        <div className="flex justify-end gap-2">
          <button onClick={() => setEditing(false)} className="px-3 py-1.5 text-[11px] text-ink-3 hover:text-ink">
            Cancelar
          </button>
          <button
            disabled={busy !== '' || !draft.summary.trim()}
            onClick={async () => {
              const ok = await run('save', () =>
                onSave({
                  summary: draft.summary.trim(),
                  decisions: lines(draft.decisions),
                  actionItems: textToItems(draft.actionItems).filter((a) => a.task),
                  nextSteps: lines(draft.nextSteps),
                })
              );
              if (ok) setEditing(false);
            }}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-50"
          >
            Guardar acta
          </button>
        </div>
      </div>
    );
  }

  const sentLabel = sentAt
    ? `Enviada el ${new Date(sentAt).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
    : 'Sin enviar';

  return (
    <section aria-label={`Acta de ${title}`} className="mt-3 rounded-xl border border-brand-line bg-surface-2 p-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-xs font-bold text-ink flex items-center gap-1.5 mr-auto">
          <FileText className="w-3.5 h-3.5 text-brand-ink" /> Acta
          <span className="text-[10px] font-normal text-ink-4">{minutes.source === 'ia' ? '· redactada con IA' : '· resumen automático sin IA'}</span>
        </h4>
        <span className={`text-[10px] px-2 py-0.5 rounded-md border ${sentAt ? 'text-success border-success-line bg-success-soft' : 'text-warning border-warning-line bg-warning-soft'}`}>
          {sentLabel}
        </span>
      </div>

      <p className="text-[11px] text-ink leading-relaxed">{minutes.summary}</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <Section title="Decisiones" items={minutes.decisions} />
        <Section
          title="Compromisos"
          items={minutes.actionItems.map((a) => (
            <>
              {a.task}
              {a.owner && <b className="text-ink"> — {a.owner}</b>}
              {a.due && <span className="text-ink-4"> ({a.due})</span>}
            </>
          ))}
        />
      </div>
      <Section title="Próximos pasos" items={minutes.nextSteps} />

      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-line">
        <button
          disabled={busy !== ''}
          onClick={() => run('generate', onGenerate)}
          title="Volver a redactar desde las notas (reemplaza el acta actual)"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-ink-2 bg-surface-2 border border-line rounded-lg hover:bg-surface-3 disabled:opacity-50"
        >
          {busy === 'generate' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Regenerar
        </button>
        <button
          disabled={busy !== ''}
          onClick={() => {
            setDraft({
              summary: minutes.summary,
              decisions: minutes.decisions.join('\n'),
              actionItems: itemsToText(minutes.actionItems),
              nextSteps: minutes.nextSteps.join('\n'),
            });
            setEditing(true);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-ink-2 bg-surface-2 border border-line rounded-lg hover:bg-surface-3 disabled:opacity-50"
        >
          <Pencil className="w-3 h-3" /> Editar acta
        </button>
        {canSend && (
          <button
            disabled={busy !== '' || recipients === 0}
            onClick={() => run('send', onSend)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-on-brand bg-brand rounded-lg hover:bg-brand-hover disabled:opacity-50"
          >
            {busy === 'send' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
            {sentAt ? 'Reenviar' : 'Enviar'} a {recipients} {recipients === 1 ? 'asistente' : 'asistentes'}
          </button>
        )}
      </div>
    </section>
  );
};
