import React, { useEffect, useRef, useState } from 'react';
import { Kanban, Mic, Users, FileAudio, LogOut, LogIn, Zap, MoreVertical, RotateCcw, Download } from 'lucide-react';
import { View } from '../types';
import { getAiStatus, AiStatus } from '../lib/api';

interface NavbarProps {
  currentView: View;
  onNavigate: (view: View) => void;
  isAuthenticated: boolean;
  onLogout: () => void;
  onResetDemo: () => void;
  onExport: () => void;
  userEmail?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  isAuthenticated,
  onLogout,
  onResetDemo,
  onExport,
  userEmail,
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
            <nav className="hidden md:flex items-center gap-1 sm:gap-2 text-sm font-medium">
              <button
                onClick={() => onNavigate('kanban')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
                  currentView === 'kanban'
                    ? 'bg-purple-900/40 text-purple-200 border border-purple-700/50 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Kanban className="w-4 h-4 text-purple-400" />
                <span>Tablero Kanban</span>
              </button>

              <button
                onClick={() => onNavigate('voice')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
                  currentView === 'voice'
                    ? 'bg-purple-900/40 text-purple-200 border border-purple-700/50 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Mic className="w-4 h-4 text-purple-400" />
                <span>Agente de Voz</span>
              </button>

              <button
                onClick={() => onNavigate('team')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
                  currentView === 'team'
                    ? 'bg-purple-900/40 text-purple-200 border border-purple-700/50 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Users className="w-4 h-4 text-purple-400" />
                <span>Equipo & Tecnologías</span>
              </button>

              <button
                onClick={() => onNavigate('init')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
                  currentView === 'init'
                    ? 'bg-purple-900/40 text-purple-200 border border-purple-700/50 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <FileAudio className="w-4 h-4 text-purple-400" />
                <span>Inicializar Proyecto</span>
              </button>
            </nav>
          )}

          {/* Zone 3: Primary Action / User */}
          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                {aiStatus && (
                  <span
                    title={aiStatus.ai ? `Gemini activo (${aiStatus.model})` : 'Sin GEMINI_API_KEY: se usan intérpretes locales'}
                    className={`hidden lg:inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-1 rounded-full border ${
                      aiStatus.ai
                        ? 'text-emerald-300 border-emerald-800/50 bg-emerald-950/40'
                        : 'text-amber-300 border-amber-800/50 bg-amber-950/40'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${aiStatus.ai ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    {aiStatus.ai ? 'IA activa' : 'IA local'}
                  </span>
                )}
                <span className="hidden xl:inline-block text-xs text-slate-400 font-mono tabular-nums">
                  {userEmail || 'dev@hilospm.com'}
                </span>
                <div className="relative" ref={menuRef}>
                  <button
                    onClick={() => setMenuOpen((o) => !o)}
                    title="Opciones de datos"
                    aria-label="Opciones de datos"
                    aria-expanded={menuOpen}
                    className="flex items-center justify-center w-10 h-10 text-slate-300 bg-slate-900/80 border border-slate-700/60 rounded-lg hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-xl border border-purple-900/50 bg-[#121422] shadow-2xl p-1.5 text-xs z-50">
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
                    </div>
                  )}
                </div>
                <button
                  onClick={onLogout}
                  title="Cerrar sesión"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-900/80 border border-slate-700/60 rounded-lg hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap min-h-[40px]"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-400" />
                  <span className="hidden sm:inline">Cerrar sesión</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onNavigate('auth')}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg hover:from-purple-500 hover:to-indigo-500 transition-all shadow-md shadow-purple-900/30 whitespace-nowrap min-h-[44px]"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Ingresar a Demo</span>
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
          <div className="grid grid-cols-4 gap-1">
            <button
              onClick={() => onNavigate('kanban')}
              className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium transition-colors min-h-[48px] ${
                currentView === 'kanban' ? 'text-purple-300 bg-purple-950/60' : 'text-slate-400'
              }`}
            >
              <Kanban className="w-5 h-5 mb-0.5" />
              <span>Kanban</span>
            </button>

            <button
              onClick={() => onNavigate('voice')}
              className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium transition-colors min-h-[48px] ${
                currentView === 'voice' ? 'text-purple-300 bg-purple-950/60' : 'text-slate-400'
              }`}
            >
              <Mic className="w-5 h-5 mb-0.5" />
              <span>Voz LN</span>
            </button>

            <button
              onClick={() => onNavigate('team')}
              className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium transition-colors min-h-[48px] ${
                currentView === 'team' ? 'text-purple-300 bg-purple-950/60' : 'text-slate-400'
              }`}
            >
              <Users className="w-5 h-5 mb-0.5" />
              <span>Equipo</span>
            </button>

            <button
              onClick={() => onNavigate('init')}
              className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium transition-colors min-h-[48px] ${
                currentView === 'init' ? 'text-purple-300 bg-purple-950/60' : 'text-slate-400'
              }`}
            >
              <FileAudio className="w-5 h-5 mb-0.5" />
              <span>Audios</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
