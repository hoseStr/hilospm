import React, { useState } from 'react';
import { Check, FolderPlus, Loader2, Mail, Users, X } from 'lucide-react';
import { Workspace } from '../types';
import { backend } from '../lib/backend';

interface OnboardingViewProps {
  workspace: Workspace;
  /** Recibe el id del proyecto creado. */
  onCreated: (projectId: string) => void;
  /** Si se omite, no hay botón de cancelar (el usuario aún no tiene proyectos). */
  onCancel?: () => void;
  onAcceptInvitation: (invitationId: string) => Promise<void>;
  onDeclineInvitation: (invitationId: string) => Promise<void>;
}

const NEW_TEAM = '__new__';

/**
 * Unirse a un equipo (aceptando una invitación) o crear un proyecto: en un
 * equipo que la persona lidera o en uno nuevo, del que queda como líder.
 */
export const OnboardingView: React.FC<OnboardingViewProps> = ({
  workspace,
  onCreated,
  onCancel,
  onAcceptInvitation,
  onDeclineInvitation,
}) => {
  const [busyInvitation, setBusyInvitation] = useState<string | null>(null);
  const respond = async (id: string, fn: (id: string) => Promise<void>) => {
    setBusyInvitation(id);
    await fn(id);
    setBusyInvitation(null);
  };
  const invitations = workspace.invitations;
  const leaderTeams = workspace.teams.filter((t) => t.teamRole === 'leader');
  const [teamChoice, setTeamChoice] = useState(leaderTeams[0]?.id ?? NEW_TEAM);
  const [teamName, setTeamName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isNewTeam = teamChoice === NEW_TEAM;
  const firstTime = workspace.projects.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const project = isNewTeam
        ? (await backend.createTeam(teamName, { name: projectName, description })).project
        : (await backend.createProject(teamChoice, projectName, description)).project;
      if (project) onCreated(project.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el proyecto.');
      setIsSaving(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 bg-slate-900/90 border border-purple-900/40 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500/80 min-h-[44px]';

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 pb-24">
      {invitations.length > 0 && (
        <section className="mb-8 bg-[#121422]/90 border border-sky-800/50 rounded-2xl p-5 shadow-xl">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-sky-400" />
            {invitations.length === 1 ? 'Tienes una invitación' : `Tienes ${invitations.length} invitaciones`}
          </h2>
          <div className="space-y-2">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/60 border border-purple-900/30"
              >
                <div className="text-xs">
                  <p className="text-white font-semibold text-sm">{inv.teamName}</p>
                  <p className="text-slate-400">
                    {inv.invitedByName || 'El líder'} te invitó
                    {inv.role && inv.role !== 'Por asignar' ? ` como ${inv.role}` : ''}.
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => respond(inv.id, onDeclineInvitation)}
                    disabled={busyInvitation !== null}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" /> Rechazar
                  </button>
                  <button
                    onClick={() => respond(inv.id, onAcceptInvitation)}
                    disabled={busyInvitation !== null}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50"
                  >
                    {busyInvitation === inv.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    Unirme
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mb-6">
        <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">
          {firstTime ? `Hola, ${workspace.user.name.split(' ')[0]}` : 'Nuevo proyecto'}
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
          {firstTime && invitations.length > 0
            ? 'O crea tu propio equipo'
            : firstTime
            ? 'Crea tu equipo y tu primer proyecto'
            : 'Crea un proyecto'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-2">
          Quedarás como <strong className="text-slate-200">Líder de Proyecto</strong>: podrás invitar a tu equipo y asignar
          roles. ¿Esperabas una invitación y no la ves? Pídele al líder que invite a{' '}
          <span className="font-mono text-slate-300">{workspace.user.email}</span>.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl">
        <fieldset className="space-y-3">
          <legend className="text-sm font-bold text-white flex items-center gap-2 mb-2">
            <Users className="w-4 h-4 text-purple-400" /> Equipo
          </legend>
          {leaderTeams.length > 0 && (
            <select value={teamChoice} onChange={(e) => setTeamChoice(e.target.value)} className={inputClass} aria-label="Equipo">
              {leaderTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
              <option value={NEW_TEAM}>+ Crear un equipo nuevo</option>
            </select>
          )}
          {isNewTeam && (
            <input
              required
              maxLength={80}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Nombre del equipo (ej: Squad Pagos)"
              aria-label="Nombre del equipo"
              className={inputClass}
            />
          )}
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-bold text-white flex items-center gap-2 mb-2">
            <FolderPlus className="w-4 h-4 text-purple-400" /> Proyecto
          </legend>
          <input
            required
            maxLength={80}
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Nombre del proyecto"
            aria-label="Nombre del proyecto"
            className={inputClass}
          />
          <textarea
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contexto: ¿qué se va a construir, para quién y por qué?"
            aria-label="Contexto del proyecto"
            className={`${inputClass} text-xs leading-relaxed`}
          />
          <p className="text-[11px] text-slate-500">Se crea con un backlog general y un primer sprint de dos semanas.</p>
        </fieldset>

        {error && <p className="text-xs text-amber-300">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className="px-4 py-2 text-xs text-slate-400 hover:text-white">
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 min-h-[44px]"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            Crear proyecto
          </button>
        </div>
      </form>
    </div>
  );
};
