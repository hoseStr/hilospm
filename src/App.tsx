/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Task, TaskStatus, TeamMember, Sprint, ScheduledMeeting, VoiceCommandLog, View } from './types';
import {
  INITIAL_MEMBERS,
  INITIAL_SPRINTS,
  INITIAL_TASKS,
  INITIAL_MEETINGS,
  INITIAL_VOICE_LOGS,
} from './data/initialData';
import { Navbar } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { KanbanBoard } from './components/KanbanBoard';
import { VoiceAgentSection } from './components/VoiceAgentSection';
import { AvailabilityTechSection } from './components/AvailabilityTechSection';
import { ProjectInitSection } from './components/ProjectInitSection';
import { ToastStack, ToastItem } from './components/ToastStack';
import { clearPersistedState, downloadJson, usePersistentState } from './lib/storage';
import { todayISODate } from './lib/dates';

/** Horas de trabajo estimadas por story point, para calcular la carga de cada persona. */
export const HOURS_PER_POINT = 4;

const PRIVATE_VIEWS: View[] = ['kanban', 'voice', 'team', 'init'];
const ALL_VIEWS: View[] = ['landing', 'auth', ...PRIVATE_VIEWS];

function viewFromHash(): View {
  const v = window.location.hash.replace(/^#\/?/, '') as View;
  return ALL_VIEWS.includes(v) ? v : 'landing';
}

export default function App() {
  // Sesión (demo) y navegación por hash: recargar o usar "atrás" mantiene la vista.
  const [session, setSession] = usePersistentState<{ email: string } | null>('session', null);
  const isAuthenticated = session !== null;
  const [currentView, setCurrentViewState] = useState<View>(viewFromHash);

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

  // Las vistas privadas exigen sesión.
  useEffect(() => {
    if (!isAuthenticated && PRIVATE_VIEWS.includes(currentView)) navigate('auth');
  }, [isAuthenticated, currentView, navigate]);

  // Estado de la app, guardado en localStorage.
  const [tasks, setTasks] = usePersistentState<Task[]>('tasks', INITIAL_TASKS);
  const [baseMembers, setMembers] = usePersistentState<TeamMember[]>('members', INITIAL_MEMBERS);
  const [sprints, setSprints] = usePersistentState<Sprint[]>('sprints', INITIAL_SPRINTS);
  const [meetings, setMeetings] = usePersistentState<ScheduledMeeting[]>('meetings', INITIAL_MEETINGS);
  const [voiceLogs, setVoiceLogs] = usePersistentState<VoiceCommandLog[]>('voiceLogs', INITIAL_VOICE_LOGS);
  const [activeSprintId, setActiveSprintId] = usePersistentState<string>('activeSprint', 'sprint-14');

  // La carga de cada persona se calcula a partir de sus tareas abiertas.
  const members = useMemo(
    () =>
      baseMembers.map((m) => ({
        ...m,
        assignedHours:
          tasks
            .filter((t) => t.assigneeId === m.id && t.status !== 'done')
            .reduce((acc, t) => acc + (t.storyPoints || 0), 0) * HOURS_PER_POINT,
      })),
    [baseMembers, tasks]
  );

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

  /* -------------------------------- Sesión -------------------------------- */

  const handleLoginSuccess = (email: string) => {
    setSession({ email });
    navigate('kanban');
    showToast('Bienvenido a HiloSPM. Workspace ágil activo.');
  };

  const handleLogout = () => {
    setSession(null);
    navigate('landing');
    showToast('Sesión cerrada.');
  };

  const handleDirectDemoAccess = () => {
    setSession({ email: 'dev@hilospm.com' });
    navigate('kanban');
    showToast('Modo demo activo. Tus cambios se guardan en este navegador.');
  };

  const handleResetDemo = () => {
    clearPersistedState();
    setTasks(INITIAL_TASKS);
    setMembers(INITIAL_MEMBERS);
    setSprints(INITIAL_SPRINTS);
    setMeetings(INITIAL_MEETINGS);
    setVoiceLogs(INITIAL_VOICE_LOGS);
    setActiveSprintId('sprint-14');
    showToast('Datos de ejemplo restaurados.');
  };

  const handleExport = () => {
    downloadJson(`hilospm-backup-${todayISODate()}.json`, {
      exportedAt: new Date().toISOString(),
      tasks,
      members: baseMembers,
      sprints,
      meetings,
      voiceLogs,
    });
    showToast('Copia de seguridad descargada.');
  };

  /* -------------------------------- Tareas -------------------------------- */

  const handleUpdateTaskStatus = (taskId: string, newStatus: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)));
  };

  const handleAssignTask = (taskId: string, memberId: string) => {
    const member = members.find((m) => m.id === memberId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, assigneeId: memberId } : t)));
    if (member) showToast(`Tarea asignada a ${member.name}.`);
  };

  const handleCreateTask = (data: Omit<Task, 'id' | 'createdAt'>) => {
    const created: Task = { ...data, id: `tsk-${Date.now()}`, createdAt: todayISODate() };
    setTasks((prev) => [created, ...prev]);
    showToast(`Tarea "${created.title}" creada.`);
  };

  const handleUpdateTask = (updated: Task) => {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    showToast('Tarea actualizada.');
  };

  const handleDeleteTask = (taskId: string) => {
    const index = tasks.findIndex((t) => t.id === taskId);
    const removed = tasks[index];
    if (!removed) return;
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    showToast(`Tarea "${removed.title}" eliminada.`, {
      tone: 'warning',
      action: {
        label: 'Deshacer',
        onClick: () =>
          setTasks((prev) => {
            if (prev.some((t) => t.id === removed.id)) return prev;
            const copy = [...prev];
            copy.splice(Math.min(index, copy.length), 0, removed);
            return copy;
          }),
      },
    });
  };

  const handleImportTasksToKanban = (newTasks: Omit<Task, 'id' | 'createdAt'>[]) => {
    const stamp = Date.now();
    const created = newTasks.map((t, idx) => ({ ...t, id: `tsk-req-${stamp}-${idx}`, createdAt: todayISODate() }));
    setTasks((prev) => [...created, ...prev]);
    showToast(`${created.length} requerimientos importados al tablero.`);
  };

  /* ------------------------------- Sprints -------------------------------- */

  const handleCreateSprint = (sprint: Omit<Sprint, 'id'>) => {
    const created: Sprint = { ...sprint, id: `sprint-${Date.now()}` };
    setSprints((prev) => [...prev.filter((s) => s.id !== 'sprint-backlog'), created, ...prev.filter((s) => s.id === 'sprint-backlog')]);
    setActiveSprintId(created.id);
    showToast(`Sprint "${created.name}" creado.`);
  };

  const handleCompleteSprint = (sprintId: string, moveOpenTo: string) => {
    const open = tasks.filter((t) => t.sprintId === sprintId && t.status !== 'done');
    setSprints((prev) =>
      prev.map((s) => {
        if (s.id === sprintId) return { ...s, status: 'completed' };
        if (s.id === moveOpenTo && s.status === 'planning' && s.id !== 'sprint-backlog') return { ...s, status: 'active' };
        return s;
      })
    );
    setTasks((prev) => prev.map((t) => (t.sprintId === sprintId && t.status !== 'done' ? { ...t, sprintId: moveOpenTo } : t)));
    setActiveSprintId(moveOpenTo);
    showToast(`Sprint cerrado. ${open.length} tareas abiertas pasaron al siguiente.`);
  };

  /* ------------------------------ Reuniones ------------------------------- */

  const handleAddMeeting = (meeting: ScheduledMeeting) => {
    setMeetings((prev) => [...prev, meeting].sort((a, b) => a.startISO.localeCompare(b.startISO)));
    showToast(`Reunión "${meeting.title}" agendada.`);
  };

  const handleDeleteMeeting = (meetingId: string) => {
    const removed = meetings.find((m) => m.id === meetingId);
    if (!removed) return;
    setMeetings((prev) => prev.filter((m) => m.id !== meetingId));
    showToast(`Reunión "${removed.title}" cancelada.`, {
      tone: 'warning',
      action: {
        label: 'Deshacer',
        onClick: () =>
          setMeetings((prev) =>
            prev.some((m) => m.id === removed.id)
              ? prev
              : [...prev, removed].sort((a, b) => a.startISO.localeCompare(b.startISO))
          ),
      },
    });
  };

  const handleAddVoiceLog = (log: VoiceCommandLog) => {
    setVoiceLogs((prev) => [log, ...prev].slice(0, 50));
  };

  /* -------------------------------- Equipo -------------------------------- */

  const handleAddMember = (member: TeamMember) => {
    setMembers((prev) => [...prev, member]);
    showToast(`${member.name} se unió al equipo.`);
  };

  const handleUpdateMember = (updated: TeamMember) => {
    setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    showToast(`Perfil de ${updated.name} actualizado.`);
  };

  return (
    <div className="min-h-screen bg-[#0c0d14] text-slate-100 flex flex-col font-sans selection:bg-purple-600 selection:text-white">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {currentView !== 'auth' && (
        <Navbar
          currentView={currentView}
          onNavigate={navigate}
          isAuthenticated={isAuthenticated}
          onLogout={handleLogout}
          onResetDemo={handleResetDemo}
          onExport={handleExport}
          userEmail={session?.email}
        />
      )}

      <main className="flex-1">
        {currentView === 'landing' && (
          <LandingPage onStart={() => navigate(isAuthenticated ? 'kanban' : 'auth')} onQuickDemo={handleDirectDemoAccess} />
        )}

        {currentView === 'auth' && (
          <AuthView onSuccessLogin={handleLoginSuccess} onBackToLanding={() => navigate('landing')} />
        )}

        {isAuthenticated && currentView === 'kanban' && (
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

        {isAuthenticated && currentView === 'voice' && (
          <VoiceAgentSection
            tasks={tasks}
            members={members}
            meetings={meetings}
            voiceLogs={voiceLogs}
            activeSprintId={activeSprintId === 'all' ? sprints[0]?.id ?? 'sprint-backlog' : activeSprintId}
            onUpdateTaskStatus={handleUpdateTaskStatus}
            onAssignTask={handleAssignTask}
            onCreateTask={handleCreateTask}
            onAddMeeting={handleAddMeeting}
            onDeleteMeeting={handleDeleteMeeting}
            onAddVoiceLog={handleAddVoiceLog}
          />
        )}

        {isAuthenticated && currentView === 'team' && (
          <AvailabilityTechSection members={members} onAddMember={handleAddMember} onUpdateMember={handleUpdateMember} />
        )}

        {isAuthenticated && currentView === 'init' && (
          <ProjectInitSection
            members={members}
            sprints={sprints}
            activeSprintId={activeSprintId === 'all' ? sprints[0]?.id ?? 'sprint-backlog' : activeSprintId}
            onImportTasksToKanban={handleImportTasksToKanban}
            onNavigateToKanban={() => navigate('kanban')}
          />
        )}
      </main>
    </div>
  );
}
