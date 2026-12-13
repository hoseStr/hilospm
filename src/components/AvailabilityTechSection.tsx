import React, { useState } from 'react';
import { Invitation, InvitationDelivery, TeamMember, TeamRole } from '../types';
import {
  Clock,
  Cpu,
  ShieldAlert,
  X,
  Globe,
  Github,
  Crown,
  MailPlus,
  Mail,
  RotateCw,
  Copy,
  CheckCircle2,
  AlertTriangle,
  UserMinus,
  UserCog,
  Loader2,
} from 'lucide-react';
import { TEAM_ROLES, UNASSIGNED_ROLE } from '../lib/roles';
import { formatShortDate } from '../lib/dates';

interface AvailabilityTechSectionProps {
  members: TeamMember[];
  invitations: Invitation[];
  currentUserId: string;
  /** El líder invita, asigna roles y quita miembros; los demás solo editan su perfil. */
  isLeader: boolean;
  teamName: string;
  onInvite: (email: string, role: string) => Promise<InvitationDelivery | null>;
  onResendInvitation: (invitationId: string) => Promise<InvitationDelivery | null>;
  onRevokeInvitation: (invitationId: string) => void;
  onUpdateMember: (updatedMember: TeamMember) => void;
  onChangeTeamRole: (userId: string, teamRole: TeamRole) => void;
  onRemoveMember: (userId: string) => void;
  onEditProfile: () => void;
}

type SkillLevel = 'Básico' | 'Intermedio' | 'Avanzado' | 'Experto';

const inputClass =
  'w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]';

/** Muestra si el correo salió o, si no, el enlace para compartir a mano. */
const DeliveryNotice: React.FC<{ delivery: InvitationDelivery }> = ({ delivery }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(delivery.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* el usuario puede seleccionarlo a mano */
    }
  };
  if (delivery.emailSent) {
    return (
      <p className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 text-xs flex gap-2">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        Invitación enviada por correo a {delivery.invitation.email}.
      </p>
    );
  }
  return (
    <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-800/40 text-amber-200 text-xs space-y-2">
      <p className="flex gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          {delivery.emailError ?? 'No se envió correo (el servidor no tiene SMTP configurado, o es un espacio demo).'} Comparte este
          enlace con <strong>{delivery.invitation.email}</strong>: al entrar con Google usando ese correo verá la invitación.
        </span>
      </p>
      <div className="flex gap-2">
        <input readOnly value={delivery.link} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono`} aria-label="Enlace" />
        <button
          type="button"
          onClick={copy}
          className="px-3 rounded-xl bg-slate-900 border border-slate-700/60 text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0"
        >
          {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
    </div>
  );
};

export const AvailabilityTechSection: React.FC<AvailabilityTechSectionProps> = ({
  members,
  invitations,
  currentUserId,
  isLeader,
  teamName,
  onInvite,
  onResendInvitation,
  onRevokeInvitation,
  onUpdateMember,
  onChangeTeamRole,
  onRemoveMember,
  onEditProfile,
}) => {
  const canEdit = (member: TeamMember) => isLeader || member.id === currentUserId;

  // Invitar
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState(UNASSIGNED_ROLE);
  const [isInviting, setIsInviting] = useState(false);
  const [lastDelivery, setLastDelivery] = useState<InvitationDelivery | null>(null);

  // Habilidades
  const [selectedMemberForSkill, setSelectedMemberForSkill] = useState<TeamMember | null>(null);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState<SkillLevel>('Avanzado');

  // Acciones del líder sobre un miembro
  const [managing, setManaging] = useState<TeamMember | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const openInvite = () => {
    setInviteEmail('');
    setInviteRole(UNASSIGNED_ROLE);
    setLastDelivery(null);
    setIsInviteOpen(true);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setIsInviting(true);
    const delivery = await onInvite(inviteEmail.trim(), inviteRole);
    setIsInviting(false);
    if (delivery) {
      setLastDelivery(delivery);
      setInviteEmail('');
    }
  };

  const handleResend = async (invitationId: string) => {
    const delivery = await onResendInvitation(invitationId);
    if (delivery) {
      setLastDelivery(delivery);
      setIsInviteOpen(true);
    }
  };

  const handleAddSkillToMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberForSkill || !newSkillName.trim()) return;
    onUpdateMember({
      ...selectedMemberForSkill,
      technologies: [...selectedMemberForSkill.technologies, { name: newSkillName.trim(), level: newSkillLevel }],
    });
    setNewSkillName('');
    setSelectedMemberForSkill(null);
  };

  const removeSkill = (member: TeamMember, index: number) =>
    onUpdateMember({ ...member, technologies: member.technologies.filter((_, i) => i !== index) });

  // Métricas de capacidad
  const totalSquadHours = members.reduce((acc, m) => acc + m.weeklyHours, 0);
  const totalAssignedHours = members.reduce((acc, m) => acc + m.assignedHours, 0);
  const squadLoadPercentage = totalSquadHours > 0 ? Math.round((totalAssignedHours / totalSquadHours) * 100) : 0;
  const leaderCount = members.filter((m) => m.teamRole === 'leader').length;

  const roleOptions = (current: string) => {
    const base: string[] = [UNASSIGNED_ROLE, ...TEAM_ROLES];
    return base.includes(current) ? base : [current, ...base];
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">Equipo, roles y disponibilidad</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{teamName}</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
            {isLeader
              ? 'Invita a tu equipo por correo y asigna a cada persona su rol. La carga se calcula con las tareas abiertas de cada uno.'
              : 'Mantén al día tu perfil, tu GitHub y tus tecnologías: el líder los usa para repartir el trabajo.'}
          </p>
        </div>

        <div className="flex gap-2 shrink-0">
          <button
            onClick={onEditProfile}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 border border-purple-900/50 hover:border-purple-600/60 text-slate-200 rounded-xl text-xs font-semibold min-h-[44px]"
          >
            <UserCog className="w-4 h-4 text-purple-400" />
            Mi perfil
          </button>
          {isLeader && (
            <button
              onClick={openInvite}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-purple-900/40 min-h-[44px]"
            >
              <MailPlus className="w-4 h-4" />
              Invitar miembro
            </button>
          )}
        </div>
      </div>

      {/* Capacidad */}
      <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 mb-8 shadow-xl">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-950/60 border border-purple-900/30 rounded-xl p-4">
            <span className="text-xs text-slate-400 block mb-1">Capacidad semanal del equipo</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white font-mono tabular-nums">{totalSquadHours}h</span>
              <span className="text-xs text-slate-500 font-mono">{members.length} personas</span>
            </div>
          </div>
          <div className="bg-slate-950/60 border border-purple-900/30 rounded-xl p-4">
            <span className="text-xs text-slate-400 block mb-1">Carga comprometida</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-purple-300 font-mono tabular-nums">{totalAssignedHours}h</span>
              <span className="text-xs text-slate-500 font-mono">en tareas abiertas</span>
            </div>
          </div>
          <div className="bg-slate-950/60 border border-purple-900/30 rounded-xl p-4">
            <span className="text-xs text-slate-400 block mb-1">Saturación del equipo</span>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">{squadLoadPercentage}%</span>
              <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    squadLoadPercentage > 90 ? 'bg-rose-500' : squadLoadPercentage > 75 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(squadLoadPercentage, 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Invitaciones pendientes */}
      {invitations.length > 0 && (
        <div className="bg-[#121422]/90 border border-sky-900/40 rounded-2xl p-4 sm:p-5 mb-8 shadow-xl">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-sky-400" /> Invitaciones pendientes
            <span className="text-xs font-mono text-slate-400">({invitations.length})</span>
          </h3>
          <div className="space-y-2">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/60 border border-purple-900/30 text-xs"
              >
                <div className="min-w-0">
                  <p className="text-white font-mono truncate">{inv.email}</p>
                  <p className="text-[11px] text-slate-400">
                    {inv.role} · enviada por {inv.invitedByName || 'el líder'} el {formatShortDate(inv.createdAt.slice(0, 10))}
                    {inv.expired ? (
                      <span className="ml-2 text-rose-300">vencida</span>
                    ) : (
                      <span className="ml-2 text-slate-500">vence el {formatShortDate(inv.expiresAt.slice(0, 10))}</span>
                    )}
                  </p>
                </div>
                {isLeader && (
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => handleResend(inv.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700/60 text-slate-200 hover:bg-slate-800"
                    >
                      <RotateCw className="w-3 h-3" /> Reenviar
                    </button>
                    <button
                      onClick={() => onRevokeInvitation(inv.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-950/40"
                    >
                      <X className="w-3 h-3" /> Cancelar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Perfiles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {members.map((member) => {
          const loadPercent = member.weeklyHours > 0 ? Math.round((member.assignedHours / member.weeklyHours) * 100) : 0;
          const isOverloaded = loadPercent >= 90;
          const isMe = member.id === currentUserId;

          return (
            <div
              key={member.id}
              className="bg-[#121422]/90 border border-purple-900/30 hover:border-purple-600/50 rounded-2xl p-5 shadow-xl transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-purple-900/20">
                  <div className="flex items-center gap-3 min-w-0">
                    {member.avatar ? (
                      <img
                        src={member.avatar}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-purple-500/50 shadow-md shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-purple-900/80 border border-purple-600/50 flex items-center justify-center text-sm font-bold text-purple-200 shrink-0">
                        {member.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                        {member.name}
                        {isMe && <span className="text-[10px] font-medium text-slate-400">(tú)</span>}
                        {member.teamRole === 'leader' && (
                          <span title="Líder del equipo" className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-300">
                            <Crown className="w-3 h-3" /> Líder
                          </span>
                        )}
                      </h3>
                      {isLeader ? (
                        <select
                          value={member.role}
                          onChange={(e) => onUpdateMember({ ...member, role: e.target.value })}
                          aria-label={`Rol de ${member.name}`}
                          className={`mt-0.5 max-w-full bg-transparent text-xs font-medium border-b border-dashed border-purple-700/60 focus:outline-none cursor-pointer ${
                            member.role === UNASSIGNED_ROLE ? 'text-amber-300' : 'text-purple-400'
                          }`}
                        >
                          {roleOptions(member.role).map((r) => (
                            <option key={r} value={r} className="bg-slate-900 text-white">
                              {r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className={`text-xs font-medium ${member.role === UNASSIGNED_ROLE ? 'text-amber-300' : 'text-purple-400'}`}>
                          {member.role}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500 font-mono truncate">{member.email}</p>
                      {member.githubUsername ? (
                        <a
                          href={`https://github.com/${member.githubUsername}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-slate-400 hover:text-white font-mono inline-flex items-center gap-1"
                        >
                          <Github className="w-3 h-3" /> {member.githubUsername}
                        </a>
                      ) : (
                        <span className="text-[11px] text-amber-300/80 inline-flex items-center gap-1">
                          <Github className="w-3 h-3" /> sin GitHub
                          {isMe && (
                            <button onClick={onEditProfile} className="underline underline-offset-2 hover:text-white">
                              añadir
                            </button>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        member.activeStatus === 'Disponible'
                          ? 'text-emerald-300 bg-emerald-950/60 border-emerald-800/40'
                          : member.activeStatus === 'En reunión'
                          ? 'text-amber-300 bg-amber-950/60 border-amber-800/40'
                          : 'text-slate-400 bg-slate-900/60 border-slate-800/40'
                      }`}
                    >
                      {member.activeStatus}
                    </span>
                    {isLeader && !isMe && (
                      <button
                        onClick={() => {
                          setManaging(member);
                          setConfirmRemove(false);
                        }}
                        className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
                      >
                        <UserCog className="w-3.5 h-3.5" /> Gestionar
                      </button>
                    )}
                  </div>
                </div>

                <div className="py-3 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>Horario: {member.schedule}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px]">
                    <Globe className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>Zona horaria: {member.timezone}</span>
                  </div>
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                      <span className="text-slate-400">Carga semanal:</span>
                      <span className={isOverloaded ? 'text-rose-400 font-bold' : 'text-slate-200'}>
                        {member.assignedHours}h de {member.weeklyHours}h ({loadPercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isOverloaded ? 'bg-rose-500' : loadPercent > 75 ? 'bg-amber-400' : 'bg-purple-500'
                        }`}
                        style={{ width: `${Math.min(loadPercent, 100)}%` }}
                      />
                    </div>
                    {isOverloaded && (
                      <p className="text-[10px] text-rose-400 mt-1 flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" />
                        <span>Al 90 % o más de su capacidad. Evita asignarle tareas pesadas.</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-purple-900/20">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Cpu className="w-3.5 h-3.5 text-purple-400" />
                      <span>Stack tecnológico</span>
                    </div>
                    {canEdit(member) && (
                      <button
                        type="button"
                        onClick={() => setSelectedMemberForSkill(member)}
                        className="text-[11px] text-purple-400 hover:text-purple-300 font-medium"
                      >
                        + Agregar habilidad
                      </button>
                    )}
                  </div>
                  {member.technologies.length === 0 && <p className="text-[11px] text-slate-500">Sin tecnologías registradas.</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {member.technologies.map((tech, idx) => (
                      <div
                        key={idx}
                        className="group inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-900/90 border border-purple-900/40 rounded-lg text-xs"
                      >
                        <span className="text-white font-medium">{tech.name}</span>
                        <span className="text-[10px] font-mono text-purple-400">· {tech.level}</span>
                        {canEdit(member) && (
                          <button
                            onClick={() => removeSkill(member, idx)}
                            aria-label={`Quitar ${tech.name}`}
                            className="text-slate-600 hover:text-rose-400 opacity-0 group-hover:opacity-100 focus:opacity-100"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {canEdit(member) && (
                <div className="mt-4 pt-3 border-t border-purple-900/20 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-500">Estado:</span>
                  <div className="flex items-center gap-1">
                    {(['Disponible', 'En reunión', 'Fuera de horario'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateMember({ ...member, activeStatus: st })}
                        className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                          member.activeStatus === st ? 'bg-purple-900/80 text-white font-bold' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal: invitar */}
      {isInviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setIsInviteOpen(false)}
        >
          <div role="dialog" aria-modal="true" className="bg-[#121422] border border-purple-800/50 rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-purple-900/30 mb-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <MailPlus className="w-5 h-5 text-purple-400" /> Invitar a {teamName}
              </h3>
              <button onClick={() => setIsInviteOpen(false)} aria-label="Cerrar" className="text-slate-400 hover:text-white p-1 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="space-y-3.5">
              <div>
                <label htmlFor="invite-email" className="block text-xs font-medium text-slate-300 mb-1">
                  Correo de su cuenta de Google *
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="persona@empresa.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="invite-role" className="block text-xs font-medium text-slate-300 mb-1">
                  Rol en el equipo
                </label>
                <select id="invite-role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} className={inputClass}>
                  <option value={UNASSIGNED_ROLE}>Asignar después</option>
                  {TEAM_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {lastDelivery && <DeliveryNotice delivery={lastDelivery} />}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-purple-900/30">
                <button type="button" onClick={() => setIsInviteOpen(false)} className="px-4 py-2 text-xs text-slate-400 hover:text-white">
                  {lastDelivery ? 'Listo' : 'Cancelar'}
                </button>
                <button
                  type="submit"
                  disabled={isInviting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 rounded-xl shadow-md shadow-purple-900/40 min-h-[40px] inline-flex items-center gap-2"
                >
                  {isInviting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Enviar invitación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: gestionar miembro (líder) */}
      {managing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setManaging(null)}
        >
          <div role="dialog" aria-modal="true" className="bg-[#121422] border border-purple-800/50 rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-purple-900/30">
              <h3 className="text-sm font-bold text-white">Gestionar a {managing.name}</h3>
              <button onClick={() => setManaging(null)} aria-label="Cerrar" className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {managing.teamRole === 'leader' ? (
              <button
                disabled={leaderCount <= 1}
                onClick={() => {
                  onChangeTeamRole(managing.id, 'member');
                  setManaging(null);
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700/60 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 flex items-center gap-2"
              >
                <Crown className="w-4 h-4 text-slate-400" /> Quitarle el liderazgo
              </button>
            ) : (
              <button
                onClick={() => {
                  onChangeTeamRole(managing.id, 'leader');
                  setManaging(null);
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700/60 text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2"
              >
                <Crown className="w-4 h-4 text-amber-300" /> Hacerlo líder (podrá invitar y asignar roles)
              </button>
            )}

            {!confirmRemove ? (
              <button
                onClick={() => setConfirmRemove(true)}
                className="w-full text-left px-3 py-2.5 rounded-xl text-xs text-rose-300 hover:bg-rose-950/40 flex items-center gap-2"
              >
                <UserMinus className="w-4 h-4" /> Quitar del equipo
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/40 text-xs text-rose-200 space-y-2">
                <p>{managing.name} perderá el acceso a los proyectos del equipo y sus tareas quedarán sin responsable. ¿Continuar?</p>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setConfirmRemove(false)} className="px-3 py-1.5 text-slate-300 hover:text-white">
                    No
                  </button>
                  <button
                    onClick={() => {
                      onRemoveMember(managing.id);
                      setManaging(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                  >
                    Sí, quitar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: agregar habilidad */}
      {selectedMemberForSkill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedMemberForSkill(null)}
        >
          <div role="dialog" aria-modal="true" className="bg-[#121422] border border-purple-800/50 rounded-2xl p-5 w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-purple-900/30">
              <h3 className="text-sm font-bold text-white">Agregar tecnología a {selectedMemberForSkill.name}</h3>
              <button onClick={() => setSelectedMemberForSkill(null)} aria-label="Cerrar" className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSkillToMember} className="space-y-3">
              <div>
                <label htmlFor="skill-name" className="block text-xs font-medium text-slate-300 mb-1">
                  Tecnología / herramienta
                </label>
                <input
                  id="skill-name"
                  type="text"
                  required
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  placeholder="Ej: Docker, GraphQL, Kubernetes..."
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="skill-level" className="block text-xs font-medium text-slate-300 mb-1">
                  Nivel de dominio
                </label>
                <select
                  id="skill-level"
                  value={newSkillLevel}
                  onChange={(e) => setNewSkillLevel(e.target.value as SkillLevel)}
                  className={inputClass}
                >
                  <option value="Básico">Básico</option>
                  <option value="Intermedio">Intermedio</option>
                  <option value="Avanzado">Avanzado</option>
                  <option value="Experto">Experto</option>
                </select>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-purple-900/30">
                <button type="button" onClick={() => setSelectedMemberForSkill(null)} className="px-3 py-1.5 text-xs text-slate-400 hover:text-white">
                  Cancelar
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-xl shadow min-h-[40px]">
                  Añadir
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
