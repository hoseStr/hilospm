import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarRange, Loader2, Sparkles, X } from 'lucide-react';
import type { Sprint, Task, TeamMember } from '../types';
import { AREA_STYLE, backlogToPlan, memberCapacity, planSprints, teamCapacity, type PlannedSprint } from '../lib/planning';
import { formatShortDate } from '../lib/dates';

export interface PlanPayload {
  newSprints: { key: string; name: string; goal: string; startDate: string; endDate: string }[];
  moves: { taskId: string; sprint: string; assigneeId: string }[];
  /** Enviar el resumen de la planificación por correo al equipo. */
  notify: boolean;
}

interface PlanningModalProps {
  tasks: Task[];
  sprints: Sprint[];
  members: TeamMember[];
  onClose: () => void;
  onApply: (plan: PlanPayload) => Promise<boolean>;
}

const firstName = (name: string) => name.split(' ')[0];

/**
 * Propone un cronograma: reparte el backlog aprobado en sprints según prioridad y capacidad,
 * y asigna cada historia por rol (área de la historia → rol de la persona).
 */
export const PlanningModal: React.FC<PlanningModalProps> = ({ tasks, sprints, members, onClose, onApply }) => {
  const [weeks, setWeeks] = useState(2);
  const suggestedCapacity = teamCapacity(members, weeks);
  const [capacity, setCapacity] = useState(suggestedCapacity);
  const [reassignAll, setReassignAll] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [notify, setNotify] = useState(true);

  useEffect(() => setCapacity(teamCapacity(members, weeks)), [weeks, members]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pending = backlogToPlan(tasks, sprints);
  const plan = useMemo(
    () => planSprints(tasks, sprints, members, { sprintWeeks: weeks, capacity, reassignAll }),
    [tasks, sprints, members, weeks, capacity, reassignAll]
  );
  const assigneeOf = (taskId: string, planned: string) => overrides[taskId] ?? planned;

  // Carga por persona en cada sprint (con los cambios hechos a mano).
  const loadIn = (s: PlannedSprint) => {
    const load = new Map<string, number>();
    for (const t of tasks.filter((t) => t.sprintId === s.key && t.status !== 'done' && t.assigneeId)) {
      load.set(t.assigneeId, (load.get(t.assigneeId) ?? 0) + t.storyPoints);
    }
    for (const p of s.tasks) {
      const id = assigneeOf(p.task.id, p.assigneeId);
      if (id) load.set(id, (load.get(id) ?? 0) + p.task.storyPoints);
    }
    return load;
  };

  const apply = async () => {
    setSaving(true);
    const ok = await onApply({
      newSprints: plan.sprints
        .filter((s) => s.isNew)
        .map((s) => ({ key: s.key, name: s.name, goal: s.goal, startDate: s.startDate, endDate: s.endDate })),
      moves: plan.sprints.flatMap((s) =>
        s.tasks.map((p) => ({ taskId: p.task.id, sprint: s.key, assigneeId: assigneeOf(p.task.id, p.assigneeId) }))
      ),
      notify,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="planning-title"
        className="w-full max-w-4xl bg-surface border border-brand-line rounded-xl shadow-pop my-6"
      >
        <div className="flex items-start justify-between gap-4 p-5 border-b border-line">
          <div>
            <h2 id="planning-title" className="text-lg font-bold text-ink flex items-center gap-2">
              <CalendarRange className="w-5 h-5 text-brand-ink" /> Planificar sprints
            </h2>
            <p className="text-xs text-ink-3 mt-1 max-w-2xl">
              Reparte las historias aprobadas del backlog en sprints, de la más prioritaria a la menos, sin pasar la capacidad del
              equipo. Cada historia va a la persona cuyo rol encaja con su área (por ejemplo, Base de datos → Backend), equilibrando la
              carga. Revisa y cambia lo que quieras antes de aplicar.
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="text-ink-3 hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        {pending.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-3">
            No hay historias pendientes en el backlog del producto. Genera y aprueba historias en <b>Inicializar</b> primero.
          </div>
        ) : (
          <>
            <div className="p-5 grid sm:grid-cols-3 gap-3 text-xs border-b border-line">
              <label className="space-y-1">
                <span className="text-[11px] text-ink-3">Duración de cada sprint</span>
                <select
                  value={weeks}
                  onChange={(e) => setWeeks(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-ink"
                >
                  {[1, 2, 3, 4].map((w) => (
                    <option key={w} value={w}>
                      {w} {w === 1 ? 'semana' : 'semanas'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-3">Capacidad por sprint (puntos)</span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={capacity}
                  onChange={(e) => setCapacity(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-ink"
                />
                <span className="text-[10px] text-ink-4">Sugerida según las horas del equipo: {suggestedCapacity} pts</span>
              </label>
              <label className="flex items-start gap-2 pt-5">
                <input type="checkbox" checked={reassignAll} onChange={(e) => setReassignAll(e.target.checked)} className="mt-0.5 accent-brand" />
                <span className="text-[11px] text-ink-2">Reasignar por rol también las historias que ya tienen responsable</span>
              </label>
            </div>

            <div className="p-5 space-y-4 max-h-[55vh] overflow-y-auto">
              {plan.sprints.map((s) => {
                const used = s.committed + s.tasks.reduce((acc, t) => acc + t.task.storyPoints, 0);
                const load = loadIn(s);
                const overloaded = members.filter((m) => (load.get(m.id) ?? 0) > memberCapacity(m, weeks));
                return (
                  <section key={s.key} className="rounded-xl border border-line bg-surface-2">
                    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 border-b border-line">
                      <h3 className="text-sm font-semibold text-ink">{s.name}</h3>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border ${
                          s.isNew ? 'text-success border-success-line bg-success-soft' : 'text-ink-2 border-line bg-surface-2'
                        }`}
                      >
                        {s.isNew ? 'Nuevo' : 'Ya existe'}
                      </span>
                      <span className="text-[11px] text-ink-3 tabular-nums">
                        {formatShortDate(s.startDate)} → {formatShortDate(s.endDate)}
                      </span>
                      <span className={`ml-auto text-[11px] tabular-nums ${used > s.capacity ? 'text-warning' : 'text-ink-2'}`}>
                        {used} / {s.capacity} pts
                      </span>
                    </header>
                    <ul className="divide-y divide-line">
                      {s.tasks.map((p) => {
                        const value = assigneeOf(p.task.id, p.assigneeId);
                        return (
                          <li key={p.task.id} className="px-4 py-2.5 flex flex-wrap items-center gap-2">
                            <span className="text-[10px] tabular-nums text-ink-3 w-10">{p.task.storyPoints} pts</span>
                            <span className="flex-1 min-w-[12rem] text-xs text-ink">{p.task.title}</span>
                            {p.area && (
                              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${AREA_STYLE[p.area]}`}>{p.area}</span>
                            )}
                            <select
                              value={value}
                              onChange={(e) => setOverrides((o) => ({ ...o, [p.task.id]: e.target.value }))}
                              aria-label={`Responsable de ${p.task.title}`}
                              className="px-2 py-1 bg-surface-2 border border-line rounded-lg text-[11px] text-ink"
                            >
                              <option value="">Sin asignar</option>
                              {members.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {firstName(m.name)} · {m.role}
                                </option>
                              ))}
                            </select>
                            <span className="w-28 text-[10px] text-ink-4 truncate" title={p.reason}>
                              {overrides[p.task.id] !== undefined ? 'elegido a mano' : p.reason}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {overloaded.length > 0 && (
                      <p className="px-4 py-2 text-[11px] text-warning flex items-center gap-1.5 border-t border-line">
                        <AlertTriangle className="w-3.5 h-3.5" /> Con más carga de la que cabe en el sprint:{' '}
                        {overloaded.map((m) => firstName(m.name)).join(', ')}
                      </p>
                    )}
                  </section>
                );
              })}
              {plan.leftover.length > 0 && (
                <p className="text-xs text-warning flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> {plan.leftover.length} historias no caben en los próximos 12 sprints; aumenta la
                  capacidad o la duración.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-t border-line">
              <div className="space-y-1">
                <span className="block text-[11px] text-ink-3">
                  {pending.length} historias · {plan.sprints.filter((s) => s.isNew).length} sprints nuevos
                </span>
                <label className="flex items-center gap-2 text-[11px] text-ink-2">
                  <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="accent-brand" />
                  Enviar el resumen de la planificación por correo al equipo
                </label>
              </div>
              <div className="flex gap-2">
                <button onClick={onClose} className="px-4 py-2 text-xs text-ink-3 hover:text-ink">
                  Cancelar
                </button>
                <button
                  onClick={apply}
                  disabled={saving || plan.sprints.length === 0}
                  className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 text-on-brand text-xs font-semibold inline-flex items-center gap-2"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Aplicar planificación
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
