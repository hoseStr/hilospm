import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileAudio,
  FolderPlus,
  Kanban,
  LogIn,
  LogOut,
  Mail,
  Mic,
  Monitor,
  Moon,
  MoreHorizontal,
  RotateCcw,
  Sun,
  UserCog,
  Users,
  Zap,
} from 'lucide-react';
import type { Project, User, View } from '../types';
import { getAiStatus, type AiStatus } from '../lib/api';
import type { ThemePreference } from '../lib/theme';

type NavItem = { view: View; label: string; shortLabel: string; Icon: typeof Kanban };

/** Secciones agrupadas como en las herramientas ágiles: trabajo, equipo y asistentes de IA. */
const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Trabajo',
    items: [
      { view: 'kanban', label: 'Tablero', shortLabel: 'Tablero', Icon: Kanban },
      { view: 'reports', label: 'Reportes', shortLabel: 'Reportes', Icon: BarChart3 },
    ],
  },
  {
    title: 'Equipo',
    items: [
      { view: 'meetings', label: 'Reuniones', shortLabel: 'Reuniones', Icon: CalendarDays },
      { view: 'team', label: 'Equipo', shortLabel: 'Equipo', Icon: Users },
    ],
  },
  {
    title: 'Asistentes IA',
    items: [
      { view: 'init', label: 'Requerimientos', shortLabel: 'Requisitos', Icon: FileAudio },
      { view: 'voice', label: 'Agente de voz', shortLabel: 'Voz', Icon: Mic },
    ],
  },
];
const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const THEMES: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'claro', label: 'Claro', Icon: Sun },
  { value: 'oscuro', label: 'Oscuro', Icon: Moon },
  { value: 'sistema', label: 'Sistema', Icon: Monitor },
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
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  /** Barra lateral (escritorio) en lugar de la barra superior. */
  sidebar: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

const Logo: React.FC<{ compact?: boolean; onClick: () => void }> = ({ compact, onClick }) => (
  <button onClick={onClick} className="flex items-center gap-2.5 text-left rounded-lg p-1 shrink-0" title="HiloSPM">
    <span className="w-8 h-8 rounded-lg bg-brand flex items-center justify-center shrink-0">
      <Zap className="w-[18px] h-[18px] text-on-brand fill-current" />
    </span>
    {!compact && (
      <span className="text-[17px] font-bold tracking-tight text-ink whitespace-nowrap">
        Hilo<span className="text-brand-ink">SPM</span>
      </span>
    )}
  </button>
);

const Avatar: React.FC<{ user: User; size?: string }> = ({ user, size = 'w-8 h-8' }) =>
  user.avatar ? (
    <img src={user.avatar} alt="" referrerPolicy="no-referrer" className={`${size} rounded-full object-cover shrink-0`} />
  ) : (
    <span className={`${size} rounded-full bg-brand-soft text-brand-ink flex items-center justify-center text-[11px] font-bold shrink-0`}>
      {user.name.substring(0, 2).toUpperCase()}
    </span>
  );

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
  theme,
  onChangeTheme,
  sidebar,
  collapsed,
  onToggleCollapsed,
}) => {
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [menuOpen, setMenuOpen] = useState<'' | 'lateral' | 'movil'>('');
  const sideMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const hasProjects = projects.length > 0;

  useEffect(() => {
    getAiStatus().then(setAiStatus);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const ref = menuOpen === 'lateral' ? sideMenuRef : mobileMenuRef;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setMenuOpen('');
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen('');
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const toggleMenu = (where: 'lateral' | 'movil') => setMenuOpen((o) => (o === where ? '' : where));
  const act = (fn: () => void) => () => {
    setMenuOpen('');
    fn();
  };
  const menuItem = 'w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-ink hover:bg-surface-3 text-left';

  /** Menú de usuario: perfil, proyectos, tema y sesión. */
  const userMenu = (where: 'lateral' | 'movil', placement: string) =>
    menuOpen === where && (
      <div role="menu" aria-label="Menú de usuario" className={`absolute ${placement} w-64 rounded-xl border border-line bg-surface shadow-pop p-1.5 text-[13px] z-50`}>
        {user && (
          <div className="px-3 py-2 border-b border-line mb-1">
            <p className="font-semibold text-ink truncate">{user.name}</p>
            <p className="text-xs text-ink-4 truncate">{user.email}</p>
          </div>
        )}
        <button onClick={act(onEditProfile)} className={menuItem}>
          <UserCog className="w-4 h-4 text-ink-3" /> Mi perfil
        </button>
        <button onClick={act(onNewProject)} className={menuItem}>
          <FolderPlus className="w-4 h-4 text-ink-3" /> Nuevo proyecto
        </button>
        {onExport && (
          <button onClick={act(onExport)} className={menuItem}>
            <Download className="w-4 h-4 text-ink-3" /> Descargar copia (JSON)
          </button>
        )}
        {onResetDemo && (
          <button onClick={act(onResetDemo)} className={`${menuItem} !text-warning hover:!bg-warning-soft`}>
            <RotateCcw className="w-4 h-4" /> Restaurar datos de ejemplo
          </button>
        )}
        <div className="px-3 pt-2.5 pb-1.5 mt-1 border-t border-line">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-4 mb-1.5">Tema</p>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-surface-3" role="radiogroup" aria-label="Tema">
            {THEMES.map(({ value, label, Icon }) => (
              <button
                key={value}
                role="radio"
                aria-checked={theme === value}
                onClick={() => onChangeTheme(value)}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium ${
                  theme === value ? 'bg-surface text-ink shadow-card' : 'text-ink-3 hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
        <button onClick={act(onLogout)} className={`${menuItem} border-t border-line mt-1`}>
          <LogOut className="w-4 h-4 text-ink-3" /> Cerrar sesión
        </button>
      </div>
    );

  const projectSelect = (className: string) =>
    hasProjects && (
      <select
        value={currentProjectId ?? ''}
        onChange={(e) => onSelectProject(e.target.value)}
        aria-label="Proyecto"
        title="Cambiar de proyecto"
        className={`px-2.5 py-2 bg-surface border border-line hover:border-line-strong rounded-lg text-[13px] font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-brand ${className}`}
      >
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    );

  const aiBadge = (compact: boolean) =>
    aiStatus && (
      <span
        title={aiStatus.ai ? `Gemini activo (${aiStatus.model})` : 'Sin GEMINI_API_KEY: se usan intérpretes locales'}
        className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${aiStatus.ai ? 'text-success' : 'text-warning'}`}
      >
        <span className={`w-2 h-2 rounded-full ${aiStatus.ai ? 'bg-success-solid' : 'bg-warning-solid'}`} />
        {compact ? <span className="sr-only">{aiStatus.ai ? 'IA activa' : 'IA local'}</span> : aiStatus.ai ? 'IA activa' : 'IA local'}
      </span>
    );

  /* --------------------------- Barra lateral --------------------------- */
  if (isAuthenticated && sidebar) {
    return (
      <>
        <aside
          className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col bg-surface border-r border-line transition-[width] duration-200 ${
            collapsed ? 'w-16' : 'w-60'
          }`}
          aria-label="Navegación principal"
        >
          <div className={`flex items-center h-14 px-3 border-b border-line ${collapsed ? 'justify-center' : 'justify-between'}`}>
            <Logo compact={collapsed} onClick={() => onNavigate('kanban')} />
            {!collapsed && (
              <button onClick={onToggleCollapsed} title="Contraer menú" aria-label="Contraer menú" className="p-1.5 rounded-md text-ink-4 hover:text-ink hover:bg-surface-3">
                <ChevronsLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          {!collapsed && hasProjects && (
            <div className="px-3 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-4 mb-1 px-1">Proyecto</p>
              {projectSelect('w-full')}
            </div>
          )}

          <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
            {hasProjects &&
              NAV_GROUPS.map((group) => (
                <div key={group.title}>
                  {!collapsed && <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-4 mb-1 px-3">{group.title}</p>}
                  <ul className="space-y-0.5">
                    {group.items.map(({ view, label, Icon }) => {
                      const active = currentView === view;
                      return (
                        <li key={view}>
                          <button
                            onClick={() => onNavigate(view)}
                            aria-current={active ? 'page' : undefined}
                            aria-label={label}
                            title={collapsed ? label : undefined}
                            className={`relative w-full flex items-center gap-3 rounded-lg text-[13px] font-medium transition-colors ${
                              collapsed ? 'justify-center h-10' : 'px-3 h-9'
                            } ${active ? 'bg-brand-soft text-brand-ink' : 'text-ink-2 hover:bg-surface-3 hover:text-ink'}`}
                          >
                            {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand" aria-hidden />}
                            <Icon className="w-[18px] h-[18px] shrink-0" />
                            {!collapsed && <span>{label}</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
          </nav>

          <div className="border-t border-line p-2 space-y-1">
            {invitationCount > 0 && (
              <button
                onClick={() => onNavigate('onboarding')}
                title="Responder invitaciones"
                className={`w-full flex items-center gap-2 rounded-lg text-[13px] font-medium text-info bg-info-soft ${collapsed ? 'justify-center h-10' : 'px-3 h-9'}`}
              >
                <Mail className="w-4 h-4 shrink-0" />
                {collapsed ? (
                  <span className="sr-only">{invitationCount} invitaciones</span>
                ) : (
                  `${invitationCount} ${invitationCount === 1 ? 'invitación' : 'invitaciones'}`
                )}
              </button>
            )}
            <div className={`flex items-center h-7 ${collapsed ? 'justify-center' : 'px-3'}`}>{aiBadge(collapsed)}</div>
            <div className="relative" ref={sideMenuRef}>
              <button
                onClick={() => toggleMenu('lateral')}
                aria-label="Menú de usuario"
                aria-expanded={menuOpen === 'lateral'}
                className={`w-full flex items-center gap-2.5 rounded-lg hover:bg-surface-3 text-left ${collapsed ? 'justify-center p-1.5' : 'px-2 py-1.5'}`}
              >
                {user && <Avatar user={user} />}
                {!collapsed && user && (
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-ink truncate">{user.name}</span>
                    <span className="block text-[11px] text-ink-4 truncate">{user.email}</span>
                  </span>
                )}
                {!collapsed && <MoreHorizontal className="w-4 h-4 text-ink-4 shrink-0" />}
              </button>
              {userMenu('lateral', collapsed ? 'left-full bottom-0 ml-2' : 'left-0 bottom-full mb-2')}
            </div>
            {collapsed && (
              <button onClick={onToggleCollapsed} title="Expandir menú" aria-label="Expandir menú" className="w-full flex justify-center p-2 rounded-md text-ink-4 hover:text-ink hover:bg-surface-3">
                <ChevronsRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </aside>

        {/* Móvil y tableta: barra superior compacta y pestañas abajo */}
        <header className="lg:hidden sticky top-0 z-40 bg-surface border-b border-line">
          <div className="flex items-center gap-2 h-14 px-3">
            <Logo compact onClick={() => onNavigate('kanban')} />
            {projectSelect('flex-1 min-w-0 max-w-[16rem]')}
            <span className="ml-auto">{aiBadge(true)}</span>
            {invitationCount > 0 && (
              <button onClick={() => onNavigate('onboarding')} aria-label={`${invitationCount} invitaciones`} className="relative p-2 rounded-lg text-info hover:bg-info-soft">
                <Mail className="w-5 h-5" />
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-info-solid text-[10px] font-bold text-on-brand flex items-center justify-center">
                  {invitationCount}
                </span>
              </button>
            )}
            <div className="relative" ref={mobileMenuRef}>
              <button onClick={() => toggleMenu('movil')} aria-label="Menú de usuario" aria-expanded={menuOpen === 'movil'} className="p-1 rounded-full hover:bg-surface-3">
                {user ? <Avatar user={user} /> : <MoreHorizontal className="w-5 h-5 text-ink-3" />}
              </button>
              {userMenu('movil', 'right-0 top-full mt-2')}
            </div>
          </div>
        </header>
        {hasProjects && (
          <nav aria-label="Navegación móvil" className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-line px-1 pb-[env(safe-area-inset-bottom)]">
            <div className="grid grid-cols-6">
              {NAV_ITEMS.map(({ view, shortLabel, Icon }) => {
                const active = currentView === view;
                return (
                  <button
                    key={view}
                    onClick={() => onNavigate(view)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[10px] font-medium ${active ? 'text-brand-ink' : 'text-ink-3'}`}
                  >
                    <span className={`px-3 py-1 rounded-full ${active ? 'bg-brand-soft' : ''}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </>
    );
  }

  /* ------------------ Barra superior (portada y acceso) ------------------ */
  return (
    <header className="sticky top-0 z-40 w-full bg-surface/90 backdrop-blur border-b border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Logo onClick={() => onNavigate('landing')} />
        <button
          onClick={() => onNavigate(isAuthenticated ? (hasProjects ? 'kanban' : 'onboarding') : 'auth')}
          className="inline-flex items-center gap-2 px-4 h-10 text-[13px] font-semibold text-on-brand bg-brand hover:bg-brand-hover rounded-lg"
        >
          {isAuthenticated ? <Kanban className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
          {isAuthenticated ? 'Ir a mi tablero' : 'Ingresar'}
        </button>
      </div>
    </header>
  );
};
