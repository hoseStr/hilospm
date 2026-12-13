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
  'w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]';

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
      <p className="p-3 rounded-xl bg-success-soft border border-success-line text-success text-xs flex gap-2">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        Invitación enviada por correo a {delivery.invitation.email}.
      </p>
    );
  }
  return (
    <div className="p-3 rounded-xl bg-warning-soft border border-warning-line text-warning text-xs space-y-2">
      <p className="flex gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          {delivery.emailError ?? 'No se envió correo (el servidor no tiene SMTP configurado, o es un espacio demo).'} Comparte este
          enlace con <strong>{delivery.invitation.email}</strong>: al entrar con Google usando ese correo verá la invitación.
        </span>
      </p>
      <div className="flex gap-2">
        <input readOnly value={delivery.link} onFocus={(e) => e.target.select()} className={`${inputClass} tabular-nums`} aria-label="Enlace" />
        <button
          type="button"
          onClick={copy}
          className="px-3 rounded-xl bg-surface-2 border border-line text-ink hover:bg-surface-3 inline-flex items-center gap-1.5 shrink-0"
        >
          {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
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
            <span className="text-xs font-semibold text-brand-ink uppercase tracking-wider">Equipo, roles y disponibilidad</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">{teamName}</h1>
          <p className="text-xs sm:text-sm text-ink-3 mt-1 max-w-2xl">
            {isLeader
              ? 'Invita a tu equipo por correo y asigna a cada persona su rol. La carga se calcula con las tareas abiertas de cada uno.'
              : 'Mantén al día tu perfil, tu GitHub y tus tecnologías: el líder los usa para repartir el trabajo.'}
          </p>
        </div>

        <div className="flex gap-2 shrink-0">
          <button
            onClick={onEditProfile}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-surface-2 border border-line hover:border-brand text-ink rounded-xl text-xs font-semibold min-h-[44px]"
          >
            <UserCog className="w-4 h-4 text-brand-ink" />
            Mi perfil
          </button>
          {isLeader && (
            <button
              onClick={openInvite}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-brand hover:bg-brand-hover text-on-brand rounded-xl text-xs font-semibold shadow-card min-h-[44px]"
            >
              <MailPlus className="w-4 h-4" />
              Invitar miembro
            </button>
          )}
        </div>
      </div>

      {/* Capacidad */}
      <div className="bg-surface border border-line rounded-xl p-5 mb-8 shadow-card">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-surface-2 border border-line rounded-xl p-4">
            <span className="text-xs text-ink-3 block mb-1">Capacidad semanal del equipo</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-ink tabular-nums">{totalSquadHours}h</span>
              <span className="text-xs text-ink-4 tabular-nums">{members.length} personas</span>
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-4">
            <span className="text-xs text-ink-3 block mb-1">Carga comprometida</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-brand-ink tabular-nums">{totalAssignedHours}h</span>
              <span className="text-xs text-ink-4 tabular-nums">en tareas abiertas</span>
            </div>
          </div>
          <div className="bg-surface-2 border border-line rounded-xl p-4">
            <span className="text-xs text-ink-3 block mb-1">Saturación del equipo</span>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-bold text-success tabular-nums">{squadLoadPercentage}%</span>
              <div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    squadLoadPercentage > 90 ? 'bg-danger-solid' : squadLoadPercentage > 75 ? 'bg-warning-solid' : 'bg-success-solid'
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
        <div className="bg-surface border border-info-line rounded-xl p-4 sm:p-5 mb-8 shadow-card">
          <h3 className="text-sm font-bold text-ink flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-info" /> Invitaciones pendientes
            <span className="text-xs tabular-nums text-ink-3">({invitations.length})</span>
          </h3>
          <div className="space-y-2">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-surface-2 border border-line text-xs"
              >
                <div className="min-w-0">
                  <p className="text-ink tabular-nums truncate">{inv.email}</p>
                  <p className="text-[11px] text-ink-3">
                    {inv.role} · enviada por {inv.invitedByName || 'el líder'} el {formatShortDate(inv.createdAt.slice(0, 10))}
                    {inv.expired ? (
                      <span className="ml-2 text-danger">vencida</span>
                    ) : (
                      <span className="ml-2 text-ink-4">vence el {formatShortDate(inv.expiresAt.slice(0, 10))}</span>
                    )}
                  </p>
                </div>
                {isLeader && (
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => handleResend(inv.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-2 border border-line text-ink hover:bg-surface-3"
                    >
                      <RotateCw className="w-3 h-3" /> Reenviar
                    </button>
                    <button
                      onClick={() => onRevokeInvitation(inv.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-ink-3 hover:text-danger hover:bg-danger-soft"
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
              className="bg-surface border border-line hover:border-brand rounded-xl p-5 shadow-card transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-line">
                  <div className="flex items-center gap-3 min-w-0">
                    {member.avatar ? (
                      <img
                        src={member.avatar}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-brand shadow-card shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-brand-soft border border-brand flex items-center justify-center text-sm font-bold text-brand-ink shrink-0">
                        {member.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-ink flex items-center gap-1.5 flex-wrap">
                        {member.name}
                        {isMe && <span className="text-[10px] font-medium text-ink-3">(tú)</span>}
                        {member.teamRole === 'leader' && (
                          <span title="Líder del equipo" className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-warning">
                            <Crown className="w-3 h-3" /> Líder
                          </span>
                        )}
                      </h3>
                      {isLeader ? (
                        <select
                          value={member.role}
                          onChange={(e) => onUpdateMember({ ...member, role: e.target.value })}
                          aria-label={`Rol de ${member.name}`}
                          className={`mt-0.5 max-w-full bg-transparent text-xs font-medium border-b border-dashed border-brand-line focus:outline-none cursor-pointer ${
                            member.role === UNASSIGNED_ROLE ? 'text-warning' : 'text-brand-ink'
                          }`}
                        >
                          {roleOptions(member.role).map((r) => (
                            <option key={r} value={r} className="bg-surface-2 text-ink">
                              {r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className={`text-xs font-medium ${member.role === UNASSIGNED_ROLE ? 'text-warning' : 'text-brand-ink'}`}>
                          {member.role}
                        </p>
                      )}
                      <p className="text-[11px] text-ink-4 tabular-nums truncate">{member.email}</p>
                      {member.githubUsername ? (
                        <a
                          href={`https://github.com/${member.githubUsername}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-ink-3 hover:text-ink tabular-nums inline-flex items-center gap-1"
                        >
                          <Github className="w-3 h-3" /> {member.githubUsername}
                        </a>
                      ) : (
                        <span className="text-[11px] text-warning inline-flex items-center gap-1">
                          <Github className="w-3 h-3" /> sin GitHub
                          {isMe && (
                            <button onClick={onEditProfile} className="underline underline-offset-2 hover:text-ink">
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
                          ? 'text-success bg-success-soft border-success-line'
                          : member.activeStatus === 'En reunión'
                          ? 'text-warning bg-warning-soft border-warning-line'
                          : 'text-ink-3 bg-surface-2 border-line'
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
                        className="text-[11px] text-ink-3 hover:text-ink inline-flex items-center gap-1"
                      >
                        <UserCog className="w-3.5 h-3.5" /> Gestionar
                      </button>
                    )}
                  </div>
                </div>

                <div className="py-3 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-ink-2">
                    <Clock className="w-3.5 h-3.5 text-brand-ink shrink-0" />
                    <span>Horario: {member.schedule}</span>
                  </div>
                  <div className="flex items-center gap-2 text-ink-3 tabular-nums text-[11px]">
                    <Globe className="w-3.5 h-3.5 text-brand-ink shrink-0" />
                    <span>Zona horaria: {member.timezone}</span>
                  </div>
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums mb-1">
                      <span className="text-ink-3">Carga semanal:</span>
                      <span className={isOverloaded ? 'text-danger font-bold' : 'text-ink'}>
                        {member.assignedHours}h de {member.weeklyHours}h ({loadPercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isOverloaded ? 'bg-danger-solid' : loadPercent > 75 ? 'bg-warning-solid' : 'bg-brand-hover'
                        }`}
                        style={{ width: `${Math.min(loadPercent, 100)}%` }}
                      />
                    </div>
                    {isOverloaded && (
                      <p className="text-[10px] text-danger mt-1 flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" />
                        <span>Al 90 % o más de su capacidad. Evita asignarle tareas pesadas.</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-line">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
                      <Cpu className="w-3.5 h-3.5 text-brand-ink" />
                      <span>Stack tecnológico</span>
                    </div>
                    {canEdit(member) && (
                      <button
                        type="button"
                        onClick={() => setSelectedMemberForSkill(member)}
                        className="text-[11px] text-brand-ink hover:text-brand-ink font-medium"
                      >
                        + Agregar habilidad
                      </button>
                    )}
                  </div>
                  {member.technologies.length === 0 && <p className="text-[11px] text-ink-4">Sin tecnologías registradas.</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {member.technologies.map((tech, idx) => (
                      <div
                        key={idx}
                        className="group inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-2 border border-line rounded-lg text-xs"
                      >
                        <span className="text-ink font-medium">{tech.name}</span>
                        <span className="text-[10px] tabular-nums text-brand-ink">· {tech.level}</span>
                        {canEdit(member) && (
                          <button
                            onClick={() => removeSkill(member, idx)}
                            aria-label={`Quitar ${tech.name}`}
                            className="text-ink-4 hover:text-danger opacity-0 group-hover:opacity-100 focus:opacity-100"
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
                <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-xs">
                  <span className="text-[11px] text-ink-4">Estado:</span>
                  <div className="flex items-center gap-1">
                    {(['Disponible', 'En reunión', 'Fuera de horario'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateMember({ ...member, activeStatus: st })}
                        className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                          member.activeStatus === st ? 'bg-brand-soft text-ink font-bold' : 'text-ink-3 hover:text-ink'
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setIsInviteOpen(false)}
        >
          <div role="dialog" aria-modal="true" className="bg-surface border border-brand-line rounded-xl p-6 w-full max-w-md shadow-pop">
            <div className="flex items-center justify-between pb-4 border-b border-line mb-4">
              <h3 className="text-base font-bold text-ink flex items-center gap-2">
                <MailPlus className="w-5 h-5 text-brand-ink" /> Invitar a {teamName}
              </h3>
              <button onClick={() => setIsInviteOpen(false)} aria-label="Cerrar" className="text-ink-3 hover:text-ink p-1 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="space-y-3.5">
              <div>
                <label htmlFor="invite-email" className="block text-xs font-medium text-ink-2 mb-1">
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
                <label htmlFor="invite-role" className="block text-xs font-medium text-ink-2 mb-1">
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

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
                <button type="button" onClick={() => setIsInviteOpen(false)} className="px-4 py-2 text-xs text-ink-3 hover:text-ink">
                  {lastDelivery ? 'Listo' : 'Cancelar'}
                </button>
                <button
                  type="submit"
                  disabled={isInviting}
                  className="px-5 py-2 text-xs font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-50 rounded-xl shadow-card min-h-[40px] inline-flex items-center gap-2"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setManaging(null)}
        >
          <div role="dialog" aria-modal="true" className="bg-surface border border-brand-line rounded-xl p-5 w-full max-w-sm shadow-pop space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <h3 className="text-sm font-bold text-ink">Gestionar a {managing.name}</h3>
              <button onClick={() => setManaging(null)} aria-label="Cerrar" className="text-ink-3 hover:text-ink">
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
                className="w-full text-left px-3 py-2.5 rounded-xl bg-surface-2 border border-line text-xs text-ink hover:bg-surface-3 disabled:opacity-40 flex items-center gap-2"
              >
                <Crown className="w-4 h-4 text-ink-3" /> Quitarle el liderazgo
              </button>
            ) : (
              <button
                onClick={() => {
                  onChangeTeamRole(managing.id, 'leader');
                  setManaging(null);
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl bg-surface-2 border border-line text-xs text-ink hover:bg-surface-3 flex items-center gap-2"
              >
                <Crown className="w-4 h-4 text-warning" /> Hacerlo líder (podrá invitar y asignar roles)
              </button>
            )}

            {!confirmRemove ? (
              <button
                onClick={() => setConfirmRemove(true)}
                className="w-full text-left px-3 py-2.5 rounded-xl text-xs text-danger hover:bg-danger-soft flex items-center gap-2"
              >
                <UserMinus className="w-4 h-4" /> Quitar del equipo
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-danger-soft border border-danger-line text-xs text-danger space-y-2">
                <p>{managing.name} perderá el acceso a los proyectos del equipo y sus tareas quedarán sin responsable. ¿Continuar?</p>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setConfirmRemove(false)} className="px-3 py-1.5 text-ink-2 hover:text-ink">
                    No
                  </button>
                  <button
                    onClick={() => {
                      onRemoveMember(managing.id);
                      setManaging(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-danger-solid hover:bg-danger-solid text-on-brand font-semibold"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedMemberForSkill(null)}
        >
          <div role="dialog" aria-modal="true" className="bg-surface border border-brand-line rounded-xl p-5 w-full max-w-sm shadow-pop">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-line">
              <h3 className="text-sm font-bold text-ink">Agregar tecnología a {selectedMemberForSkill.name}</h3>
              <button onClick={() => setSelectedMemberForSkill(null)} aria-label="Cerrar" className="text-ink-3 hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSkillToMember} className="space-y-3">
              <div>
                <label htmlFor="skill-name" className="block text-xs font-medium text-ink-2 mb-1">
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
                <label htmlFor="skill-level" className="block text-xs font-medium text-ink-2 mb-1">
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
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                <button type="button" onClick={() => setSelectedMemberForSkill(null)} className="px-3 py-1.5 text-xs text-ink-3 hover:text-ink">
                  Cancelar
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-on-brand bg-brand hover:bg-brand-hover rounded-xl shadow min-h-[40px]">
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
