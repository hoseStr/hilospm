import React, { useEffect, useState } from 'react';
import { Github, Loader2, Mail, UserCog, X } from 'lucide-react';
import { TeamMember, User } from '../types';
import { backend, ProfileInput } from '../lib/backend';

interface ProfileModalProps {
  user: User;
  /** Mi ficha en el equipo actual, para precargar horario y zona horaria. */
  member?: TeamMember;
  onClose: () => void;
  onSaved: () => void;
}

const TIMEZONES = [
  'UTC-6 (Ciudad de México / Centroamérica)',
  'UTC-5 (Bogotá / Lima / CDMX)',
  'UTC-4 (Santiago / La Paz / Caracas)',
  'UTC-3 (Buenos Aires / São Paulo / Montevideo)',
  'UTC+0 (Londres / Lisboa)',
  'UTC+1 (Madrid / Barcelona)',
];

const inputClass =
  'w-full px-3 py-2.5 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]';

/** Perfil de la persona: el correo viene de Google; GitHub se verifica en el servidor. */
export const ProfileModal: React.FC<ProfileModalProps> = ({ user, member, onClose, onSaved }) => {
  const [name, setName] = useState(user.name);
  const [github, setGithub] = useState(user.githubUsername);
  const [timezone, setTimezone] = useState(member?.timezone ?? TIMEZONES[1]);
  const [schedule, setSchedule] = useState(member?.schedule ?? 'Lunes a Viernes · 09:00 - 17:00');
  const [weeklyHours, setWeeklyHours] = useState(member?.weeklyHours ?? 40);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    const fields: ProfileInput = {
      name: name.trim(),
      githubUsername: github.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, ''),
      timezone,
      schedule: schedule.trim(),
      weeklyHours: Number(weeklyHours),
    };
    try {
      await backend.updateMe(fields);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el perfil.');
      setIsSaving(false);
    }
  };

  const tzOptions = TIMEZONES.includes(timezone) ? TIMEZONES : [timezone, ...TIMEZONES];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
        onSubmit={handleSubmit}
        className="bg-[#121422] border border-purple-800/50 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-purple-900/30">
          <h3 id="profile-title" className="text-base font-bold text-white flex items-center gap-2">
            <UserCog className="w-5 h-5 text-purple-400" /> Mi perfil
          </h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="text-slate-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          {user.avatar ? (
            <img src={user.avatar} alt="" referrerPolicy="no-referrer" className="w-12 h-12 rounded-xl border border-purple-600/50" />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-purple-900/80 border border-purple-600/50 flex items-center justify-center text-sm font-bold text-purple-200">
              {user.name.substring(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" /> Correo de Google
            </p>
            <p className="text-sm text-white font-mono truncate">{user.email}</p>
          </div>
        </div>

        <div>
          <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300 mb-1">
            Nombre
          </label>
          <input id="profile-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label htmlFor="profile-github" className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
            <Github className="w-3.5 h-3.5" /> Usuario de GitHub
          </label>
          <input
            id="profile-github"
            value={github}
            onChange={(e) => setGithub(e.target.value)}
            placeholder="tu-usuario"
            autoComplete="off"
            className={`${inputClass} font-mono`}
          />
          <p className="text-[11px] text-slate-500 mt-1">Se usa para invitarte a los repositorios del proyecto. Lo verificamos con GitHub.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="profile-tz" className="block text-xs font-medium text-slate-300 mb-1">
              Zona horaria
            </label>
            <select id="profile-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} className={inputClass}>
              {tzOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="profile-hours" className="block text-xs font-medium text-slate-300 mb-1">
              Horas por semana
            </label>
            <input
              id="profile-hours"
              type="number"
              min={1}
              max={80}
              required
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value))}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="profile-schedule" className="block text-xs font-medium text-slate-300 mb-1">
            Horario de disponibilidad
          </label>
          <input
            id="profile-schedule"
            required
            maxLength={80}
            value={schedule}
            onChange={(e) => setSchedule(e.target.value)}
            className={inputClass}
          />
        </div>

        {error && <p className="text-xs text-amber-300">{error}</p>}

        <div className="flex justify-end gap-3 pt-2 border-t border-purple-900/30">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-slate-400 hover:text-white">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 rounded-xl inline-flex items-center gap-2"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
};
