import React, { useEffect, useRef, useState } from 'react';
import { Kanban, Mic, Users, FileAudio, LogOut, LogIn, Zap, MoreVertical, RotateCcw, Download, FolderPlus, UserCog, Mail, CalendarDays } from 'lucide-react';
import { Project, User, View } from '../types';
import { getAiStatus, AiStatus } from '../lib/api';

const NAV_ITEMS: { view: View; label: string; shortLabel: string; Icon: typeof Kanban }[] = [
  { view: 'kanban', label: 'Tablero', shortLabel: 'Tablero', Icon: Kanban },
  { view: 'meetings', label: 'Reuniones', shortLabel: 'Reuniones', Icon: CalendarDays },
  { view: 'voice', label: 'Agente de Voz', shortLabel: 'Voz', Icon: Mic },
  { view: 'team', label: 'Equipo', shortLabel: 'Equipo', Icon: Users },
  { view: 'init', label: 'Inicializar', shortLabel: 'Audios', Icon: FileAudio },
];

interface NavbarProps {
  currentView: View;
  onNavigate: (view: View) => void;
  isAuthenticated: boolean;
  onLogout: () => void;
  /** Solo en proyectos de ejemplo. */
  onResetDemo?: () => void;
  onExport?: () => void;
  user?: User;
  projects: Project[];
  currentProjectId: string | null;
  onSelectProject: (projectId: string) => void;
  onNewProject: () => void;
  onEditProfile: () => void;
  /** Invitaciones a equipos pendientes de responder. */
  invitationCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  isAuthenticated,
  onLogout,
  onResetDemo,
  onExport,
  user,
  projects,
  currentProjectId,
  onSelectProject,
  onNewProject,
  onEditProfile,
  invitationCount,
}) => {
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getAiStatus().then(setAiStatus);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  return (
    <>
    <header className="sticky top-0 z-40 w-full bg-[#0e101a]/90 backdrop-blur-md border-b border-purple-900/30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4 sm:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button 
            onClick={() => onNavigate('landing')}
            className="flex items-center gap-2 text-left shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded-lg p-1"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-900/40 group-hover:scale-105 transition-transform">
              <Zap className="w-5 h-5 text-white fill-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white whitespace-nowrap">
              Hilo<span className="text-purple-400">SPM</span>
            </span>
          </button>

          {/* Zone 2: Navigation Links (Desktop) */}
          {isAuthenticated && (
            <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
              {NAV_ITEMS.map(({ view, label, Icon }) => (
                <button
                  key={view}
                  onClick={() => onNavigate(view)}
                  aria-current={currentView === view ? 'page' : undefined}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors whitespace-nowrap ${
                    currentView === view
                      ? 'bg-purple-900/40 text-purple-200 border border-purple-700/50 shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-4 h-4 text-purple-400" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          )}

          {/* Zone 3: Primary Action / User */}
          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                {aiStatus && (
                  <span
                    title={aiStatus.ai ? `Gemini activo (${aiStatus.model})` : 'Sin GEMINI_API_KEY: se usan intérpretes locales'}
                    className={`hidden xl:inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-1 rounded-full border ${
                      aiStatus.ai
                        ? 'text-emerald-300 border-emerald-800/50 bg-emerald-950/40'
                        : 'text-amber-300 border-amber-800/50 bg-amber-950/40'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${aiStatus.ai ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    {aiStatus.ai ? 'IA activa' : 'IA local'}
                  </span>
                )}
                {invitationCount > 0 && (
                  <button
                    onClick={() => onNavigate('onboarding')}
                    title="Responder invitaciones"
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-[11px] font-semibold text-sky-200 bg-sky-950/60 border border-sky-700/50 hover:bg-sky-900/60 min-h-[40px]"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {invitationCount}
                    <span className="hidden sm:inline">{invitationCount === 1 ? 'invitación' : 'invitaciones'}</span>
                  </button>
                )}
                {projects.length > 0 && (
                  <select
                    value={currentProjectId ?? ''}
                    onChange={(e) => onSelectProject(e.target.value)}
                    aria-label="Proyecto"
                    title="Cambiar de proyecto"
                    className="max-w-[9rem] sm:max-w-[12rem] px-2.5 py-2 bg-slate-900/80 border border-slate-700/60 rounded-lg text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 min-h-[40px]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                {user && (
                  <span className="hidden 2xl:flex items-center gap-2 text-xs text-slate-300" title={user.email}>
                    {user.avatar ? (
                      <img src={user.avatar} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full border border-purple-700/50" />
                    ) : (
                      <span className="w-7 h-7 rounded-full bg-purple-900/80 border border-purple-600/50 flex items-center justify-center text-[10px] font-bold text-purple-200">
                        {user.name.substring(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="max-w-[8rem] truncate">{user.name}</span>
                  </span>
                )}
                <div className="relative" ref={menuRef}>
                  <button
                    onClick={() => setMenuOpen((o) => !o)}
                    title="Más opciones"
                    aria-label="Más opciones"
                    aria-expanded={menuOpen}
                    className="flex items-center justify-center w-10 h-10 text-slate-300 bg-slate-900/80 border border-slate-700/60 rounded-lg hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-xl border border-purple-900/50 bg-[#121422] shadow-2xl p-1.5 text-xs z-50">
                      {user && (
                        <p className="px-3 py-2 text-[11px] text-slate-500 font-mono truncate border-b border-purple-900/30 mb-1">{user.email}</p>
                      )}
                      <button
                        onClick={() => {
                          onEditProfile();
                          setMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-slate-200 hover:bg-slate-800/80 text-left"
                      >
                        <UserCog className="w-4 h-4 text-purple-400" />
                        Mi perfil
                      </button>
                      <button
                        onClick={() => {
                          onNewProject();
                          setMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-slate-200 hover:bg-slate-800/80 text-left"
                      >
                        <FolderPlus className="w-4 h-4 text-purple-400" />
                        Nuevo proyecto
                      </button>
                      {onExport && (
                      <button
                        onClick={() => {
                          onExport();
                          setMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-slate-200 hover:bg-slate-800/80 text-left"
                      >
                        <Download className="w-4 h-4 text-purple-400" />
                        Descargar copia (JSON)
                      </button>
                      )}
                      {onResetDemo && (
                      <button
                        onClick={() => {
                          onResetDemo();
                          setMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-amber-200 hover:bg-amber-950/40 text-left"
                      >
                        <RotateCcw className="w-4 h-4 text-amber-400" />
                        Restaurar datos de ejemplo
                      </button>
                      )}
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-slate-200 hover:bg-slate-800/80 text-left border-t border-purple-900/30 mt-1"
                      >
                        <LogOut className="w-4 h-4 text-slate-400" />
                        Cerrar sesión
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onNavigate('auth')}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg hover:from-purple-500 hover:to-indigo-500 transition-all shadow-md shadow-purple-900/30 whitespace-nowrap min-h-[44px]"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Ingresar</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

    </header>

      {/* Barra inferior móvil. Va fuera del <header>: su backdrop-blur haría que "fixed" se posicionara respecto al header. */}
      {isAuthenticated && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0e101a]/95 backdrop-blur-md border-t border-purple-900/40 px-2 py-1.5">
          <div className="grid grid-cols-5 gap-1">
            {NAV_ITEMS.map(({ view, shortLabel, Icon }) => (
              <button
                key={view}
                onClick={() => onNavigate(view)}
                aria-current={currentView === view ? 'page' : undefined}
                className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium transition-colors min-h-[48px] ${
                  currentView === view ? 'text-purple-300 bg-purple-950/60' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span>{shortLabel}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
