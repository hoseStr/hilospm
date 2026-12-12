import React, { useState } from 'react';
import { TeamMember, TechnologySkill } from '../types';
import { 
  Users, 
  Clock, 
  Cpu, 
  Plus, 
  Calendar, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldAlert, 
  X, 
  Zap, 
  Award, 
  Globe 
} from 'lucide-react';

interface AvailabilityTechSectionProps {
  members: TeamMember[];
  onAddMember: (newMember: TeamMember) => void;
  onUpdateMember: (updatedMember: TeamMember) => void;
}

export const AvailabilityTechSection: React.FC<AvailabilityTechSectionProps> = ({
  members,
  onAddMember,
  onUpdateMember,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedMemberForSkill, setSelectedMemberForSkill] = useState<TeamMember | null>(null);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState<'Básico' | 'Intermedio' | 'Avanzado' | 'Experto'>('Avanzado');

  // New Member Form State
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Fullstack Developer');
  const [newEmail, setNewEmail] = useState('');
  const [newSchedule, setNewSchedule] = useState('Lunes a Viernes · 09:00 - 17:00');
  const [newWeeklyHours, setNewWeeklyHours] = useState(40);
  const [newTimezone, setNewTimezone] = useState('UTC-5 (Bogotá / Lima / CDMX)');
  const [newTechInput, setNewTechInput] = useState('React, TypeScript, Node.js');

  const handleCreateMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const parsedTechs: TechnologySkill[] = newTechInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => ({ name: t, level: 'Avanzado' }));

    const newMember: TeamMember = {
      id: `mem-${Date.now()}`,
      name: newName.trim(),
      role: newRole.trim(),
      email: newEmail.trim() || `${newName.toLowerCase().replace(/\s+/g, '.')}@hilospm.com`,
      avatar: '',
      timezone: newTimezone,
      schedule: newSchedule,
      weeklyHours: Number(newWeeklyHours) || 40,
      assignedHours: 0, // se calcula a partir de sus tareas abiertas
      activeStatus: 'Disponible',
      technologies: parsedTechs.length > 0 ? parsedTechs : [{ name: 'JavaScript', level: 'Avanzado' }],
    };

    onAddMember(newMember);
    setNewName('');
    setNewTechInput('React, TypeScript, Node.js');
    setIsAddModalOpen(false);
  };

  const handleAddSkillToMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberForSkill || !newSkillName.trim()) return;

    const updatedTechs = [
      ...selectedMemberForSkill.technologies,
      { name: newSkillName.trim(), level: newSkillLevel },
    ];

    onUpdateMember({
      ...selectedMemberForSkill,
      technologies: updatedTechs,
    });

    setNewSkillName('');
    setSelectedMemberForSkill(null);
  };

  // Metrics for team capacity
  const totalSquadHours = members.reduce((acc, m) => acc + m.weeklyHours, 0);
  const totalAssignedHours = members.reduce((acc, m) => acc + m.assignedHours, 0);
  const squadLoadPercentage = totalSquadHours > 0 ? Math.round((totalAssignedHours / totalSquadHours) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">
              Gestión de Recursos & Habilidades
            </span>
            <span className="text-xs text-slate-500">·</span>
            <span className="text-xs text-slate-400">Sin hojas de cálculo</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Disponibilidad & Tecnologías del Squad
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
            Controla las franjas horarias de disponibilidad y el stack tecnológico de cada programador para balancear la carga de trabajo y evitar el burnout.
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-purple-900/40 transition-all min-h-[44px] shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>+ Registrar Desarrollador</span>
        </button>
      </div>

      {/* Squad Capacity Metrics Bar */}
      <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 mb-8 shadow-xl">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-950/60 border border-purple-900/30 rounded-xl p-4">
            <span className="text-xs text-slate-400 block mb-1">Capacidad Semanal del Squad</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white font-mono tabular-nums">{totalSquadHours}h</span>
              <span className="text-xs text-slate-500 font-mono">disponibles / semana</span>
            </div>
          </div>

          <div className="bg-slate-950/60 border border-purple-900/30 rounded-xl p-4">
            <span className="text-xs text-slate-400 block mb-1">Carga Comprometida en Sprint</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-purple-300 font-mono tabular-nums">{totalAssignedHours}h</span>
              <span className="text-xs text-slate-500 font-mono">horas en backlog</span>
            </div>
          </div>

          <div className="bg-slate-950/60 border border-purple-900/30 rounded-xl p-4">
            <span className="text-xs text-slate-400 block mb-1">Índice de Saturación del Equipo</span>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">{squadLoadPercentage}%</span>
              <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    squadLoadPercentage > 90 ? 'bg-rose-500' : squadLoadPercentage > 75 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${squadLoadPercentage}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Developer Profiles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {members.map((member) => {
          const loadPercent = Math.round((member.assignedHours / member.weeklyHours) * 100);
          const isOverloaded = loadPercent >= 90;

          return (
            <div
              key={member.id}
              className="bg-[#121422]/90 border border-purple-900/30 hover:border-purple-600/50 rounded-2xl p-5 shadow-xl transition-all flex flex-col justify-between"
            >
              <div>
                {/* Header: Avatar, Name, Role, Status */}
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-purple-900/20">
                  <div className="flex items-center gap-3">
                    {member.avatar ? (
                      <img
                        src={member.avatar}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-purple-500/50 shadow-md"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-purple-900/80 border border-purple-600/50 flex items-center justify-center text-sm font-bold text-purple-200">
                        {member.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h3 className="text-sm font-bold text-white">{member.name}</h3>
                      <p className="text-xs text-purple-400 font-medium">{member.role}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{member.email}</p>
                    </div>
                  </div>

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
                </div>

                {/* Availability & Working Hours Strip */}
                <div className="py-3 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>Horario: {member.schedule}</span>
                  </div>

                  <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px]">
                    <Globe className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>Zona Horaria: {member.timezone}</span>
                  </div>

                  {/* Workload Progress Bar */}
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                      <span className="text-slate-400">Carga Semanal:</span>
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
                        <span>Alerta: Desarrollador al 90%+ de su capacidad. Evitar asignar tareas pesadas.</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Tech Stack Skills Section */}
                <div className="pt-3 border-t border-purple-900/20">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Cpu className="w-3.5 h-3.5 text-purple-400" />
                      <span>Stack Tecnológico</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedMemberForSkill(member)}
                      className="text-[11px] text-purple-400 hover:text-purple-300 font-medium"
                    >
                      + Agregar habilidad
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {member.technologies.map((tech, idx) => (
                      <div
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-900/90 border border-purple-900/40 rounded-lg text-xs"
                      >
                        <span className="text-white font-medium">{tech.name}</span>
                        <span className="text-[10px] font-mono text-purple-400">· {tech.level}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Status Updater */}
              <div className="mt-4 pt-3 border-t border-purple-900/20 flex items-center justify-between text-xs">
                <span className="text-[11px] text-slate-500">Cambiar estado rápido:</span>
                <div className="flex items-center gap-1">
                  {(['Disponible', 'En reunión', 'Fuera de horario'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateMember({ ...member, activeStatus: st })}
                      className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                        member.activeStatus === st
                          ? 'bg-purple-900/80 text-white font-bold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Agregar Desarrollador */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#121422] border border-purple-800/50 rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-purple-900/30 mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-400" />
                <h3 className="text-base font-bold text-white">Registrar Desarrollador</h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMember} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Nombre completo *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Elena Gómez"
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Rol en el Squad</label>
                <input
                  type="text"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder="Ej: Backend & Cloud Engineer"
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Horas Semanales</label>
                  <input
                    type="number"
                    value={newWeeklyHours}
                    onChange={(e) => setNewWeeklyHours(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Zona Horaria</label>
                  <select
                    value={newTimezone}
                    onChange={(e) => setNewTimezone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                  >
                    <option value="UTC-5 (Bogotá / Lima / CDMX)">UTC-5 (Bogotá / Lima / CDMX)</option>
                    <option value="UTC-4 (Santiago / La Paz)">UTC-4 (Santiago / La Paz)</option>
                    <option value="UTC-3 (Buenos Aires / São Paulo)">UTC-3 (Buenos Aires)</option>
                    <option value="UTC+1 (Madrid / Barcelona)">UTC+1 (Madrid)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Franja Horaria de Disponibilidad</label>
                <input
                  type="text"
                  value={newSchedule}
                  onChange={(e) => setNewSchedule(e.target.value)}
                  placeholder="Lunes a Viernes · 09:00 - 17:00"
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Stack Tecnológico (separado por coma)
                </label>
                <input
                  type="text"
                  value={newTechInput}
                  onChange={(e) => setNewTechInput(e.target.value)}
                  placeholder="React, TypeScript, Go, PostgreSQL"
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-purple-900/30">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-xl transition-all shadow-md shadow-purple-900/40 min-h-[40px]"
                >
                  Guardar Perfil
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Agregar Habilidad a Miembro Específico */}
      {selectedMemberForSkill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#121422] border border-purple-800/50 rounded-2xl p-5 w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-purple-900/30">
              <h3 className="text-sm font-bold text-white">
                Agregar Tecnología a {selectedMemberForSkill.name}
              </h3>
              <button
                onClick={() => setSelectedMemberForSkill(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSkillToMember} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Tecnología / Herramienta</label>
                <input
                  type="text"
                  required
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  placeholder="Ej: Docker, GraphQL, Kubernetes..."
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Nivel de Dominio</label>
                <select
                  value={newSkillLevel}
                  onChange={(e) => setNewSkillLevel(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                >
                  <option value="Básico">Básico</option>
                  <option value="Intermedio">Intermedio</option>
                  <option value="Avanzado">Avanzado</option>
                  <option value="Experto">Experto</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-purple-900/30">
                <button
                  type="button"
                  onClick={() => setSelectedMemberForSkill(null)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-xl shadow min-h-[40px]"
                >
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
