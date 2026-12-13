/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Task, TaskStatus, TeamMember, TeamRole, Sprint, ScheduledMeeting, MeetingInput, VoiceCommandLog, View, Workspace, ProjectState, InvitationDelivery } from './types';
import { Navbar } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { OnboardingView } from './components/OnboardingView';
import { ProfileModal } from './components/ProfileModal';
import { KanbanBoard } from './components/KanbanBoard';
import { VoiceAgentSection } from './components/VoiceAgentSection';
import { MeetingsView } from './components/MeetingsView';
import { AvailabilityTechSection } from './components/AvailabilityTechSection';
import { ProjectInitSection } from './components/ProjectInitSection';
import { ToastStack, ToastItem } from './components/ToastStack';
import { downloadJson, usePersistentState } from './lib/storage';
import { todayISODate } from './lib/dates';
import { backend, BackendError, SESSION_EXPIRED_EVENT } from './lib/backend';

/** Horas de trabajo estimadas por story point, para calcular la carga de cada persona. */
export const HOURS_PER_POINT = 4;

const PROJECT_VIEWS: View[] = ['kanban', 'meetings', 'voice', 'team', 'init'];
const PRIVATE_VIEWS: View[] = [...PROJECT_VIEWS, 'onboarding'];
const ALL_VIEWS: View[] = ['landing', 'auth', ...PRIVATE_VIEWS];

/** Vista a la que volver tras iniciar sesión (p. ej. el enlace de una invitación). */
const RETURN_TO_KEY = 'hilospm:returnTo';

function viewFromHash(): View {
  const v = window.location.hash.replace(/^#\/?/, '') as View;
  return ALL_VIEWS.includes(v) ? v : 'landing';
}

/**
 * Lee y borra los parámetros que deja el servidor al volver de Google:
 * ?auth_error= (inicio de sesión) y ?calendar= / ?calendar_error= (conexión del calendario).
 */
function takeOAuthResult() {
  const params = new URLSearchParams(window.location.search);
  const result = {
    authError: params.get('auth_error'),
    calendarConnected: params.get('calendar') === 'conectado',
    calendarError: params.get('calendar_error'),
  };
  if (window.location.search) window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  return result;
}

const CALENDAR_ERRORS: Record<string, string> = {
  cancelado: 'No se conectó el calendario: cancelaste el permiso en Google.',
  permisos_incompletos: 'Para conectar el calendario hay que marcar los dos permisos de Google Calendar.',
  cuenta_distinta: 'Elige en Google la misma cuenta con la que iniciaste sesión en HiloSPM.',
  demo: 'La demo no se puede conectar a Google Calendar. Entra con tu cuenta de Google.',
  google_no_configurado: 'El servidor no tiene configurado el acceso a Google.',
};

const defaultSprintId = (sprints: Sprint[]) =>
  sprints.find((s) => s.status === 'active')?.id ?? sprints.find((s) => !s.isBacklog && s.status !== 'completed')?.id ?? sprints[0]?.id ?? 'all';

type Phase = 'loading' | 'anonymous' | 'ready';

export default function App() {
  const [currentView, setCurrentViewState] = useState<View>(viewFromHash);
  const [oauthResult] = useState(takeOAuthResult);
  const authError = oauthResult.authError;

  const navigate = useCallback((view: View) => {
    if (window.location.hash !== `#/${view}`) window.location.hash = `/${view}`;
    setCurrentViewState(view);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onHash = () => setCurrentViewState(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /* ---------------------------- Notificaciones ---------------------------- */

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = toastTimers.current.get(id);
    if (timer) clearTimeout(timer);
    toastTimers.current.delete(id);
  }, []);

  const showToast = useCallback(
    (message: string, opts: Omit<ToastItem, 'id' | 'message'> = {}) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-2), { id, message, ...opts }]);
      toastTimers.current.set(id, setTimeout(() => dismissToast(id), opts.action ? 7000 : 4000));
    },
    [dismissToast]
  );

  /* --------------------------- Sesión y proyecto -------------------------- */

  const [phase, setPhase] = useState<Phase>('loading');
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [projectId, setProjectId] = usePersistentState<string | null>('projectId', null);
  const [state, setState] = useState<ProjectState | null>(null);
  const [activeSprintId, setActiveSprintId] = useState<string>('all');
  const isAuthenticated = phase === 'ready';

  const loadWorkspace = useCallback(async () => {
    try {
      const ws = await backend.me();
      setWorkspace(ws);
      setPhase(ws ? 'ready' : 'anonymous');
      return ws;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo conectar con el servidor.', { tone: 'warning' });
      setPhase('anonymous');
      return null;
    }
  }, [showToast]);

  useEffect(() => {
    loadWorkspace();
    const onExpired = () => {
      setWorkspace(null);
      setState(null);
      setPhase('anonymous');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [loadWorkspace]);

  // Proyecto seleccionado: el guardado si sigue siendo accesible, si no el primero.
  const projects = workspace?.projects ?? [];
  const currentProjectId = projects.some((p) => p.id === projectId) ? projectId : projects[0]?.id ?? null;

  const loadProject = useCallback(
    async (id: string, opts: { resetSprint?: boolean } = {}) => {
      try {
        const data = await backend.projectState(id);
        setState(data);
        if (opts.resetSprint) setActiveSprintId(defaultSprintId(data.sprints));
      } catch (err) {
        if (err instanceof BackendError && err.status === 401) return;
        showToast(err instanceof Error ? err.message : 'No se pudo cargar el proyecto.', { tone: 'warning' });
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (currentProjectId && currentProjectId !== projectId) setProjectId(currentProjectId);
  }, [currentProjectId, projectId, setProjectId]);

  useEffect(() => {
    setState(null);
    if (currentProjectId) loadProject(currentProjectId, { resetSprint: true });
  }, [currentProjectId, loadProject]);

  // Ver los cambios de los compañeros al volver a la pestaña.
  useEffect(() => {
    if (!currentProjectId) return;
    const onFocus = () => loadProject(currentProjectId);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [currentProjectId, loadProject]);

  // Aviso al volver de conectar Google Calendar.
  const calendarNoticeShown = useRef(false);
  useEffect(() => {
    if (phase !== 'ready' || calendarNoticeShown.current) return;
    calendarNoticeShown.current = true;
    if (oauthResult.calendarConnected) showToast('Google Calendar conectado. Ya puedes crear reuniones con Meet.');
    else if (oauthResult.calendarError) {
      showToast(CALENDAR_ERRORS[oauthResult.calendarError] ?? 'Google no permitió conectar el calendario. Inténtalo de nuevo.', {
        tone: 'warning',
      });
    }
  }, [phase, oauthResult, showToast]);

  // Redirecciones según la sesión.
  useEffect(() => {
    if (phase === 'anonymous' && PRIVATE_VIEWS.includes(currentView)) {
      sessionStorage.setItem(RETURN_TO_KEY, currentView);
      navigate('auth');
    }
    if (phase === 'ready') {
      const returnTo = sessionStorage.getItem(RETURN_TO_KEY) as View | null;
      sessionStorage.removeItem(RETURN_TO_KEY);
      if (returnTo && PRIVATE_VIEWS.includes(returnTo) && returnTo !== currentView) navigate(returnTo);
      else if (currentView === 'auth') navigate('kanban');
    }
    if (phase === 'ready' && workspace && workspace.projects.length === 0 && PROJECT_VIEWS.includes(currentView)) navigate('onboarding');
  }, [phase, currentView, workspace, navigate]);

  /** Muestra el error de una petición y recarga el proyecto para deshacer cambios optimistas. */
  const fail = useCallback(
    (err: unknown) => {
      if (err instanceof BackendError && err.status === 401) return;
      showToast(err instanceof Error ? err.message : 'Algo salió mal.', { tone: 'warning' });
      if (currentProjectId) loadProject(currentProjectId);
    },
    [showToast, currentProjectId, loadProject]
  );

  const patchState = (fn: (s: ProjectState) => ProjectState) => setState((prev) => (prev ? fn(prev) : prev));

  /* -------------------------------- Sesión -------------------------------- */

  const handleDemoLogin = async () => {
    try {
      await backend.demoLogin();
      setProjectId(null);
      await loadWorkspace();
      navigate('kanban');
      showToast('Espacio demo listo. Tus cambios se guardan en el servidor.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo abrir la demo.', { tone: 'warning' });
    }
  };

  const handleLogout = async () => {
    await backend.logout().catch(() => undefined);
    setWorkspace(null);
    setState(null);
    setPhase('anonymous');
    navigate('landing');
    showToast('Sesión cerrada.');
  };

  const handleSelectProject = (id: string) => {
    setProjectId(id);
    if (!PROJECT_VIEWS.includes(currentView)) navigate('kanban');
  };

  const handleCreated = async (newProjectId: string) => {
    // Primero recargar la lista: si no, el id nuevo aún no existe en ella y se descartaría.
    await loadWorkspace();
    setProjectId(newProjectId);
    navigate('kanban');
    showToast('Proyecto creado. Ya puedes registrar a tu equipo y levantar requerimientos.');
  };

  const handleResetDemo = async () => {
    if (!currentProjectId) return;
    try {
      await backend.resetDemo(currentProjectId);
      await loadProject(currentProjectId, { resetSprint: true });
      showToast('Datos de ejemplo restaurados.');
    } catch (err) {
      fail(err);
    }
  };

  const handleExport = () => {
    if (!state) return;
    downloadJson(`hilospm-${state.project.name.toLowerCase().replace(/\W+/g, '-')}-${todayISODate()}.json`, {
      exportedAt: new Date().toISOString(),
      ...state,
    });
    showToast('Copia de seguridad descargada.');
  };

  /* --------------------------- Datos del proyecto -------------------------- */

  const tasks = state?.tasks ?? [];
  const sprints = state?.sprints ?? [];
  const meetings = state?.meetings ?? [];
  const voiceLogs = state?.voiceLogs ?? [];
  const pid = state?.project.id ?? '';

  // La carga de cada persona se calcula a partir de sus tareas abiertas.
  const members = useMemo(
    () =>
      (state?.members ?? []).map((m) => ({
        ...m,
        assignedHours:
          tasks
            .filter((t) => t.assigneeId === m.id && t.status !== 'done')
            .reduce((acc, t) => acc + (t.storyPoints || 0), 0) * HOURS_PER_POINT,
      })),
    [state?.members, tasks]
  );

  /* -------------------------------- Tareas -------------------------------- */

  const updateTaskLocally = (taskId: string, fields: Partial<Task>) =>
    patchState((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, ...fields } : t)) }));

  const handleUpdateTaskStatus = (taskId: string, newStatus: TaskStatus) => {
    updateTaskLocally(taskId, { status: newStatus });
    backend.updateTask(pid, taskId, { status: newStatus }).catch(fail);
  };

  const handleAssignTask = (taskId: string, memberId: string) => {
    const member = members.find((m) => m.id === memberId);
    updateTaskLocally(taskId, { assigneeId: memberId });
    backend
      .updateTask(pid, taskId, { assigneeId: memberId })
      .then(() => member && showToast(`Tarea asignada a ${member.name}.`))
      .catch(fail);
  };

  const insertTasks = (created: Task[], at = 0) =>
    patchState((s) => {
      const copy = s.tasks.filter((t) => !created.some((c) => c.id === t.id));
      copy.splice(Math.min(at, copy.length), 0, ...created);
      return { ...s, tasks: copy };
    });

  const handleCreateTask = async (data: Omit<Task, 'id' | 'createdAt'>) => {
    try {
      const { task } = await backend.createTask(pid, data);
      insertTasks([task]);
      showToast(`Tarea "${task.title}" creada.`);
    } catch (err) {
      fail(err);
    }
  };

  const handleUpdateTask = async (updated: Task) => {
    const { id, createdAt: _createdAt, ...fields } = updated;
    updateTaskLocally(id, fields);
    try {
      await backend.updateTask(pid, id, fields);
      showToast('Tarea actualizada.');
    } catch (err) {
      fail(err);
    }
  };

  const handleDeleteTask = (taskId: string) => {
    const index = tasks.findIndex((t) => t.id === taskId);
    const removed = tasks[index];
    if (!removed) return;
    patchState((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== taskId) }));
    backend
      .deleteTask(pid, taskId)
      .then(() =>
        showToast(`Tarea "${removed.title}" eliminada.`, {
          tone: 'warning',
          action: {
            label: 'Deshacer',
            onClick: () => {
              const { id: _id, createdAt: _c, ...data } = removed;
              backend
                .createTask(pid, data)
                .then(({ task }) => insertTasks([task], index))
                .catch(fail);
            },
          },
        })
      )
      .catch(fail);
  };

  const handleImportTasksToKanban = async (newTasks: Omit<Task, 'id' | 'createdAt'>[]) => {
    try {
      const { tasks: created } = await backend.importTasks(pid, newTasks);
      insertTasks(created);
      showToast(`${created.length} requerimientos importados al tablero.`);
    } catch (err) {
      fail(err);
    }
  };

  /* ------------------------------- Sprints -------------------------------- */

  const handleCreateSprint = async (sprint: Omit<Sprint, 'id'>) => {
    try {
      const { sprint: created } = await backend.createSprint(pid, {
        name: sprint.name,
        goal: sprint.goal,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
      });
      patchState((s) => ({
        ...s,
        sprints: [...s.sprints.filter((x) => !x.isBacklog), created, ...s.sprints.filter((x) => x.isBacklog)],
      }));
      setActiveSprintId(created.id);
      showToast(`Sprint "${created.name}" creado.`);
    } catch (err) {
      fail(err);
    }
  };

  const handleCompleteSprint = async (sprintId: string, moveOpenTo: string) => {
    try {
      const result = await backend.completeSprint(pid, sprintId, moveOpenTo);
      patchState((s) => ({ ...s, sprints: result.sprints, tasks: result.tasks }));
      setActiveSprintId(moveOpenTo);
      showToast(`Sprint cerrado. ${result.moved} tareas abiertas pasaron al siguiente.`);
    } catch (err) {
      fail(err);
    }
  };

  /* ------------------------------ Reuniones ------------------------------- */

  const insertMeeting = (meeting: ScheduledMeeting) =>
    patchState((s) => ({
      ...s,
      meetings: [...s.meetings.filter((m) => m.id !== meeting.id), meeting].sort((a, b) => a.startISO.localeCompare(b.startISO)),
    }));

  const handleAddMeeting = async (input: MeetingInput): Promise<boolean> => {
    try {
      const { meeting } = await backend.createMeeting(pid, input);
      insertMeeting(meeting);
      showToast(
        meeting.onCalendar
          ? `"${meeting.title}" creada en Google Calendar con Meet. Google envió las invitaciones.`
          : `Reunión "${meeting.title}" agendada.`
      );
      return true;
    } catch (err) {
      fail(err);
      // 409: el calendario se desconectó o perdió el permiso; se actualiza el estado de la cuenta.
      if (err instanceof BackendError && err.status === 409) loadWorkspace();
      return false;
    }
  };

  const handleDeleteMeeting = (removed: ScheduledMeeting) => {
    patchState((s) => ({ ...s, meetings: s.meetings.filter((m) => m.id !== removed.id) }));
    backend
      .deleteMeeting(pid, removed.id)
      .then(({ warning }) => {
        if (warning) return showToast(warning, { tone: 'warning' });
        if (removed.onCalendar) return showToast(`"${removed.title}" cancelada. Google avisó a los invitados.`, { tone: 'warning' });
        // Las que no están en Calendar se pueden recuperar.
        showToast(`Reunión "${removed.title}" cancelada.`, {
          tone: 'warning',
          action: {
            label: 'Deshacer',
            onClick: () => {
              backend
                .createMeeting(pid, {
                  title: removed.title,
                  type: removed.type,
                  startISO: removed.startISO,
                  durationMinutes: removed.durationMinutes,
                  attendeeIds: removed.attendeeIds,
                  guestEmails: removed.guestEmails,
                  agenda: removed.agenda,
                  meetLink: removed.meetLink,
                  useCalendar: false,
                })
                .then(({ meeting }) => insertMeeting(meeting))
                .catch(fail);
            },
          },
        });
      })
      .catch(fail);
  };

  const loadAvailability = useCallback(
    async (from: string, to: string) => (await backend.availability(pid, from, to)).members,
    [pid]
  );

  const handleDisconnectCalendar = async () => {
    try {
      await backend.disconnectCalendar();
      await loadWorkspace();
      if (currentProjectId) await loadProject(currentProjectId);
      showToast('Google Calendar desconectado.');
    } catch (err) {
      fail(err);
    }
  };

  const handleAddVoiceLog = ({ id: _id, timestamp: _t, ...log }: VoiceCommandLog) => {
    backend
      .addVoiceLog(pid, log)
      .then(({ voiceLog }) => patchState((s) => ({ ...s, voiceLogs: [voiceLog, ...s.voiceLogs].slice(0, 50) })))
      .catch(fail);
  };

  /* -------------------------------- Equipo -------------------------------- */

  const teamId = state?.team.id ?? '';
  const replaceMember = (member: TeamMember) =>
    patchState((s) => ({ ...s, members: s.members.map((m) => (m.id === member.id ? member : m)) }));

  const handleUpdateMember = async (updated: TeamMember) => {
    const before = state?.members.find((m) => m.id === updated.id);
    if (!before) return;
    // Solo se envían los campos que cambiaron: así un miembro puede editar su perfil sin tocar su rol.
    const keys = ['role', 'activeStatus', 'technologies', 'schedule', 'timezone', 'weeklyHours', 'githubUsername'] as const;
    const changed: Partial<TeamMember> = {};
    for (const k of keys) {
      if (JSON.stringify(updated[k]) !== JSON.stringify(before[k])) (changed as Record<string, unknown>)[k] = updated[k];
    }
    if (Object.keys(changed).length === 0) return;
    replaceMember({ ...before, ...changed });
    try {
      const { member } = await backend.updateMember(teamId, updated.id, changed);
      replaceMember(member);
      showToast(`Perfil de ${member.name} actualizado.`);
    } catch (err) {
      fail(err);
    }
  };

  const handleChangeTeamRole = async (userId: string, teamRole: TeamRole) => {
    try {
      const { member } = await backend.updateMember(teamId, userId, { teamRole });
      replaceMember(member);
      showToast(teamRole === 'leader' ? `${member.name} ahora es líder del equipo.` : `${member.name} ya no es líder.`);
      // Si me quité el liderazgo a mí mismo (no debería poder desde la UI), recargar permisos.
      if (userId === workspace?.user.id) loadWorkspace();
    } catch (err) {
      fail(err);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    const member = state?.members.find((m) => m.id === userId);
    try {
      await backend.removeMember(teamId, userId);
      patchState((s) => ({
        ...s,
        members: s.members.filter((m) => m.id !== userId),
        tasks: s.tasks.map((t) => (t.assigneeId === userId ? { ...t, assigneeId: '' } : t)),
      }));
      showToast(`${member?.name ?? 'La persona'} ya no es parte del equipo.`, { tone: 'warning' });
    } catch (err) {
      fail(err);
    }
  };

  /* ----------------------------- Invitaciones ----------------------------- */

  const afterDelivery = (d: InvitationDelivery) => {
    patchState((s) => ({ ...s, invitations: [d.invitation, ...s.invitations.filter((i) => i.id !== d.invitation.id && i.email !== d.invitation.email)] }));
    showToast(d.emailSent ? `Invitación enviada a ${d.invitation.email}.` : `Invitación creada para ${d.invitation.email}. Comparte el enlace.`);
    return d;
  };

  const handleInvite = (email: string, role: string) =>
    backend
      .invite(teamId, email, role)
      .then(afterDelivery)
      .catch((err) => {
        fail(err);
        return null;
      });

  const handleResendInvitation = (invitationId: string) =>
    backend
      .resendInvitation(teamId, invitationId)
      .then(afterDelivery)
      .catch((err) => {
        fail(err);
        return null;
      });

  const handleRevokeInvitation = (invitationId: string) => {
    patchState((s) => ({ ...s, invitations: s.invitations.filter((i) => i.id !== invitationId) }));
    backend
      .revokeInvitation(teamId, invitationId)
      .then(() => showToast('Invitación cancelada.'))
      .catch(fail);
  };

  const handleAcceptInvitation = async (invitationId: string) => {
    try {
      const { projectId: joinedProject } = await backend.acceptInvitation(invitationId);
      await loadWorkspace();
      if (joinedProject) {
        setProjectId(joinedProject);
        navigate('kanban');
        showToast('¡Bienvenido al equipo!');
      } else {
        showToast('Te uniste al equipo. Aún no tiene proyectos: el líder los creará pronto.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo aceptar la invitación.', { tone: 'warning' });
      loadWorkspace();
    }
  };

  const handleDeclineInvitation = async (invitationId: string) => {
    try {
      await backend.declineInvitation(invitationId);
      await loadWorkspace();
      showToast('Invitación rechazada.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo rechazar la invitación.', { tone: 'warning' });
    }
  };

  /* --------------------------------- Perfil -------------------------------- */

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const handleProfileSaved = async () => {
    setIsProfileOpen(false);
    await loadWorkspace();
    if (currentProjectId) await loadProject(currentProjectId);
    showToast('Perfil actualizado.');
  };

  /* -------------------------------- Vistas -------------------------------- */

  const workSprintId = activeSprintId === 'all' ? defaultSprintId(sprints) : activeSprintId;
  const showProjectView = isAuthenticated && state !== null && PROJECT_VIEWS.includes(currentView);

  return (
    <div className="min-h-screen bg-[#0c0d14] text-slate-100 flex flex-col font-sans selection:bg-purple-600 selection:text-white">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {currentView !== 'auth' && (
        <Navbar
          currentView={currentView}
          onNavigate={navigate}
          isAuthenticated={isAuthenticated}
          onLogout={handleLogout}
          onResetDemo={state?.project.isDemo ? handleResetDemo : undefined}
          onExport={state ? handleExport : undefined}
          user={workspace?.user}
          projects={projects}
          currentProjectId={currentProjectId}
          onSelectProject={handleSelectProject}
          onNewProject={() => navigate('onboarding')}
          onEditProfile={() => setIsProfileOpen(true)}
          invitationCount={workspace?.invitations.length ?? 0}
        />
      )}

      {isProfileOpen && workspace && (
        <ProfileModal
          user={workspace.user}
          member={state?.members.find((m) => m.id === workspace.user.id)}
          onClose={() => setIsProfileOpen(false)}
          onSaved={handleProfileSaved}
        />
      )}

      <main className="flex-1">
        {currentView === 'landing' && (
          <LandingPage onStart={() => navigate(isAuthenticated ? 'kanban' : 'auth')} onQuickDemo={handleDemoLogin} />
        )}

        {currentView === 'auth' && (
          <AuthView initialError={authError} onDemoLogin={handleDemoLogin} onBackToLanding={() => navigate('landing')} />
        )}

        {isAuthenticated && currentView === 'onboarding' && workspace && (
          <OnboardingView
            workspace={workspace}
            onCreated={handleCreated}
            onCancel={workspace.projects.length > 0 ? () => navigate('kanban') : undefined}
            onAcceptInvitation={handleAcceptInvitation}
            onDeclineInvitation={handleDeclineInvitation}
          />
        )}

        {(phase === 'loading' || (isAuthenticated && PROJECT_VIEWS.includes(currentView) && !state && projects.length > 0)) &&
          currentView !== 'landing' && (
            <div className="flex items-center justify-center py-32 text-xs text-slate-400 gap-2">
              <span className="w-4 h-4 border-2 border-purple-400/30 border-t-purple-400 rounded-full animate-spin" />
              Cargando tu espacio de trabajo...
            </div>
          )}

        {showProjectView && currentView === 'kanban' && (
          <KanbanBoard
            tasks={tasks}
            members={members}
            sprints={sprints}
            activeSprintId={activeSprintId}
            onSelectSprint={setActiveSprintId}
            onUpdateTaskStatus={handleUpdateTaskStatus}
            onAssignTask={handleAssignTask}
            onCreateTask={handleCreateTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onCreateSprint={handleCreateSprint}
            onCompleteSprint={handleCompleteSprint}
          />
        )}

        {showProjectView && currentView === 'meetings' && workspace && (
          <MeetingsView
            meetings={meetings}
            members={members}
            user={workspace.user}
            isLeader={state?.team.teamRole === 'leader'}
            projectName={state?.project.name ?? ''}
            calendarAvailable={workspace.calendarAvailable}
            loadAvailability={loadAvailability}
            onCreate={handleAddMeeting}
            onDelete={handleDeleteMeeting}
            onConnectCalendar={() => window.location.assign(backend.connectCalendarUrl)}
            onDisconnectCalendar={handleDisconnectCalendar}
          />
        )}

        {showProjectView && currentView === 'voice' && (
          <VoiceAgentSection
            tasks={tasks}
            members={members}
            meetings={meetings}
            voiceLogs={voiceLogs}
            activeSprintId={workSprintId}
            onUpdateTaskStatus={handleUpdateTaskStatus}
            onAssignTask={handleAssignTask}
            onCreateTask={handleCreateTask}
            onAddMeeting={handleAddMeeting}
            onOpenMeetings={() => navigate('meetings')}
            calendarConnected={workspace?.user.calendarConnected ?? false}
            onAddVoiceLog={handleAddVoiceLog}
          />
        )}

        {showProjectView && currentView === 'team' && (
          <AvailabilityTechSection
            members={members}
            invitations={state?.invitations ?? []}
            currentUserId={workspace?.user.id ?? ''}
            isLeader={state?.team.teamRole === 'leader'}
            teamName={state?.team.name ?? ''}
            onInvite={handleInvite}
            onResendInvitation={handleResendInvitation}
            onRevokeInvitation={handleRevokeInvitation}
            onUpdateMember={handleUpdateMember}
            onChangeTeamRole={handleChangeTeamRole}
            onRemoveMember={handleRemoveMember}
            onEditProfile={() => setIsProfileOpen(true)}
          />
        )}

        {showProjectView && currentView === 'init' && (
          <ProjectInitSection
            key={pid}
            members={members}
            sprints={sprints}
            activeSprintId={workSprintId}
            onImportTasksToKanban={handleImportTasksToKanban}
            onNavigateToKanban={() => navigate('kanban')}
          />
        )}
      </main>
    </div>
  );
}
