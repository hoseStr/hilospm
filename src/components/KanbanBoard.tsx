import React, { useState } from 'react';
import { 
  Task, 
  TaskStatus, 
  TaskPriority, 
  TeamMember, 
  Sprint 
} from '../types';
import { 
  Plus, 
  Search, 
  Filter, 
  ChevronRight, 
  ChevronLeft, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  User, 
  Sparkles,
  X,
  Layers,
  ArrowRight,
  Pencil,
  Flag,
  CalendarRange,
  GripVertical
} from 'lucide-react';
import { addDays, formatShortDate, toDateInput, workdaysUntil } from '../lib/dates';

interface KanbanBoardProps {
  tasks: Task[];
  members: TeamMember[];
  sprints: Sprint[];
  activeSprintId: string;
  onSelectSprint: (sprintId: string) => void;
  onUpdateTaskStatus: (taskId: string, newStatus: TaskStatus) => void;
  onAssignTask: (taskId: string, memberId: string) => void;
  onCreateTask: (newTask: Omit<Task, 'id' | 'createdAt'>) => void;
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onCreateSprint: (sprint: Omit<Sprint, 'id'>) => void;
  onCompleteSprint: (sprintId: string, moveOpenTo: string) => void;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  backlog: 'Por hacer',
  in_progress: 'En progreso',
  review: 'En revisión',
  done: 'Completado',
};

const COLUMNS: { id: TaskStatus; label: string; dotColor: string }[] = [
  { id: 'backlog', label: 'Por Hacer / Backlog', dotColor: 'bg-slate-400' },
  { id: 'in_progress', label: 'En Progreso', dotColor: 'bg-purple-400' },
  { id: 'review', label: 'En Revisión (QA)', dotColor: 'bg-amber-400' },
  { id: 'done', label: 'Completado', dotColor: 'bg-emerald-400' },
];

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  tasks,
  members,
  sprints,
  activeSprintId,
  onSelectSprint,
  onUpdateTaskStatus,
  onAssignTask,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onCreateSprint,
  onCompleteSprint,
}) => {
  const [selectedMobileColumn, setSelectedMobileColumn] = useState<TaskStatus>('in_progress');
  const [searchQuery, setSearchQuery] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Form State for new task
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPoints, setNewPoints] = useState<number>(3);
  const [newPriority, setNewPriority] = useState<TaskPriority>('media');
  const [newAssignee, setNewAssignee] = useState(members[0]?.id || '');
  const [newStatus, setNewStatus] = useState<TaskStatus>('backlog');
  const [newTags, setNewTags] = useState('Frontend, React');
  const [newSprintId, setNewSprintId] = useState(activeSprintId);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  // Arrastrar y soltar
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  // Sprints
  const [isSprintModalOpen, setIsSprintModalOpen] = useState(false);
  const [sprintName, setSprintName] = useState('');
  const [sprintGoal, setSprintGoal] = useState('');
  const [sprintStart, setSprintStart] = useState(toDateInput(new Date()));
  const [sprintEnd, setSprintEnd] = useState(toDateInput(addDays(new Date(), 14)));
  const [isCloseSprintOpen, setIsCloseSprintOpen] = useState(false);
  const [closeTarget, setCloseTarget] = useState('sprint-backlog');

  const openCreateModal = (status: TaskStatus = 'backlog') => {
    setEditingTask(null);
    setNewTitle('');
    setNewDesc('');
    setNewPoints(3);
    setNewPriority('media');
    setNewAssignee(members[0]?.id || '');
    setNewStatus(status);
    setNewTags('');
    setNewSprintId(activeSprintId === 'all' ? sprints.find((s) => s.status === 'active')?.id || sprints[0]?.id || '' : activeSprintId);
    setIsCreateModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setNewTitle(task.title);
    setNewDesc(task.description);
    setNewPoints(task.storyPoints);
    setNewPriority(task.priority);
    setNewAssignee(task.assigneeId);
    setNewStatus(task.status);
    setNewTags(task.tags.join(', '));
    setNewSprintId(task.sprintId);
    setIsCreateModalOpen(true);
  };

  const closeTaskModal = () => {
    setIsCreateModalOpen(false);
    setEditingTask(null);
  };

  // Cerrar modales con Escape
  React.useEffect(() => {
    if (!isCreateModalOpen && !isSprintModalOpen && !isCloseSprintOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setIsCreateModalOpen(false);
      setEditingTask(null);
      setIsSprintModalOpen(false);
      setIsCloseSprintOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCreateModalOpen, isSprintModalOpen, isCloseSprintOpen]);

  const handleDrop = (status: TaskStatus, e: React.DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== status) onUpdateTaskStatus(task.id, status);
    setDraggingId(null);
    setDragOverColumn(null);
  };

  const handleSprintSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sprintName.trim()) return;
    onCreateSprint({
      name: sprintName.trim(),
      goal: sprintGoal.trim() || 'Sin objetivo definido.',
      startDate: sprintStart,
      endDate: sprintEnd,
      status: sprints.some((s) => s.status === 'active') ? 'planning' : 'active',
    });
    setSprintName('');
    setSprintGoal('');
    setIsSprintModalOpen(false);
  };

  const currentSprint = activeSprintId === 'all' ? undefined : sprints.find((s) => s.id === activeSprintId) || sprints[0];
  const daysLeft = currentSprint ? workdaysUntil(currentSprint.endDate) : null;
  const closeCandidates = sprints.filter((s) => s.id !== currentSprint?.id && s.status !== 'completed');

  // Filter tasks
  const sprintTasks = tasks.filter((task) => {
    const matchesSprint = activeSprintId === 'all' || task.sprintId === activeSprintId;
    const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          task.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesAssignee = assigneeFilter === 'all' || task.assigneeId === assigneeFilter;
    return matchesSprint && matchesSearch && matchesAssignee;
  });

  // Calculate metrics
  const totalPoints = sprintTasks.reduce((acc, t) => acc + (t.storyPoints || 0), 0);
  const completedPoints = sprintTasks
    .filter((t) => t.status === 'done')
    .reduce((acc, t) => acc + (t.storyPoints || 0), 0);
  const progressPercent = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const data = {
      title: newTitle.trim(),
      description: newDesc.trim() || 'Sin descripción adicional.',
      status: newStatus,
      sprintId: newSprintId || sprints[0]?.id || 'sprint-backlog',
      storyPoints: Number(newPoints) || 3,
      priority: newPriority,
      assigneeId: newAssignee,
      tags: newTags.split(',').map((t) => t.trim()).filter(Boolean),
    };

    if (editingTask) onUpdateTask({ ...editingTask, ...data });
    else onCreateTask(data);
    closeTaskModal();
  };

  const getPriorityStyle = (priority: TaskPriority) => {
    switch (priority) {
      case 'urgente':
        return 'text-rose-400 bg-rose-950/50 border-rose-800/40';
      case 'alta':
        return 'text-amber-400 bg-amber-950/50 border-amber-800/40';
      case 'media':
        return 'text-purple-400 bg-purple-950/50 border-purple-800/40';
      case 'baja':
        return 'text-slate-400 bg-slate-900/60 border-slate-800/40';
    }
  };

  const getNextStatus = (current: TaskStatus): TaskStatus | null => {
    if (current === 'backlog') return 'in_progress';
    if (current === 'in_progress') return 'review';
    if (current === 'review') return 'done';
    return null;
  };

  const getPrevStatus = (current: TaskStatus): TaskStatus | null => {
    if (current === 'done') return 'review';
    if (current === 'review') return 'in_progress';
    if (current === 'in_progress') return 'backlog';
    return null;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      {/* Sprint Header & Filter Bar */}
      <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-4 sm:p-6 mb-6 shadow-xl backdrop-blur-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-purple-900/30">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">
                {!currentSprint
                  ? 'Todos los sprints'
                  : currentSprint.status === 'active'
                  ? 'Sprint activo'
                  : currentSprint.status === 'completed'
                  ? 'Sprint cerrado'
                  : 'En planeación'}
              </span>
              {currentSprint && currentSprint.startDate !== '—' && (
                <>
                  <span className="text-xs text-slate-500">·</span>
                  <span className="text-xs text-slate-400">
                    {formatShortDate(currentSprint.startDate)} al {formatShortDate(currentSprint.endDate)}
                  </span>
                  {currentSprint.status === 'active' && daysLeft !== null && (
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${daysLeft <= 2 ? 'text-rose-300 border-rose-800/50 bg-rose-950/40' : 'text-slate-300 border-slate-700/60 bg-slate-900/60'}`}>
                      {daysLeft > 0 ? `${daysLeft} días hábiles restantes` : 'Vencido'}
                    </span>
                  )}
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {currentSprint?.name ?? 'Vista general del producto'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
              {currentSprint ? `🎯 Objetivo: ${currentSprint.goal}` : 'Todas las tareas de todos los sprints.'}
            </p>
          </div>

          {/* Action buttons & Sprint Switcher */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeSprintId}
              onChange={(e) => onSelectSprint(e.target.value)}
              className="px-3 py-2 bg-slate-900 border border-purple-900/50 rounded-xl text-xs font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 min-h-[44px]"
            >
              {sprints.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              <option value="all">Ver todas las tareas (Todos los Sprints)</option>
            </select>

            <button
              onClick={() => setIsSprintModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 border border-purple-900/50 hover:border-purple-600/60 text-slate-200 rounded-xl text-xs font-medium transition-all min-h-[44px]"
            >
              <CalendarRange className="w-4 h-4 text-purple-400" />
              <span>Nuevo sprint</span>
            </button>

            {currentSprint && currentSprint.status !== 'completed' && currentSprint.id !== 'sprint-backlog' && (
              <button
                onClick={() => {
                  setCloseTarget(closeCandidates.find((s) => s.id !== 'sprint-backlog')?.id || 'sprint-backlog');
                  setIsCloseSprintOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 border border-purple-900/50 hover:border-emerald-600/60 text-slate-200 rounded-xl text-xs font-medium transition-all min-h-[44px]"
              >
                <Flag className="w-4 h-4 text-emerald-400" />
                <span>Cerrar sprint</span>
              </button>
            )}

            <button
              onClick={() => openCreateModal()}
              className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-purple-900/40 transition-all min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva Tarea</span>
            </button>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 text-xs">
          <div className="bg-slate-950/50 border border-purple-900/30 rounded-xl p-3">
            <span className="text-slate-400 block mb-0.5">Story Points Totales</span>
            <span className="text-lg font-bold text-white font-mono tabular-nums">{totalPoints} pts</span>
          </div>

          <div className="bg-slate-950/50 border border-purple-900/30 rounded-xl p-3">
            <span className="text-slate-400 block mb-0.5">Puntos Completados</span>
            <span className="text-lg font-bold text-emerald-400 font-mono tabular-nums">{completedPoints} pts</span>
          </div>

          <div className="bg-slate-950/50 border border-purple-900/30 rounded-xl p-3">
            <span className="text-slate-400 block mb-0.5">Avance del Sprint</span>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-purple-300 font-mono tabular-nums">{progressPercent}%</span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-purple-500 to-emerald-400 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="bg-slate-950/50 border border-purple-900/30 rounded-xl p-3">
            <span className="text-slate-400 block mb-0.5">{currentSprint ? 'Tareas en sprint' : 'Tareas en total'}</span>
            <span className="text-lg font-bold text-white font-mono tabular-nums">{sprintTasks.length} tareas</span>
          </div>
        </div>

        {/* Search & Assignee Filter */}
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 mt-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar tarea o tecnología..."
              className="w-full pl-9 pr-3 py-2 bg-slate-900/80 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
            />
          </div>

          <div className="w-full sm:w-auto flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 bg-slate-900/80 border border-purple-900/40 rounded-xl text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
            >
              <option value="all">Todos los desarrolladores</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.role.split('&')[0]})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Mobile Column Segmented Control (Tabs) */}
      <div className="lg:hidden mb-4 overflow-x-auto pb-1">
        <div className="flex items-center gap-1.5 p-1 bg-slate-900/90 border border-purple-900/30 rounded-xl w-max">
          {COLUMNS.map((col) => {
            const count = sprintTasks.filter((t) => t.status === col.id).length;
            const isActive = selectedMobileColumn === col.id;
            return (
              <button
                key={col.id}
                onClick={() => setSelectedMobileColumn(col.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap min-h-[44px] ${
                  isActive
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>{col.label}</span>
                <span className="font-mono tabular-nums px-1.5 py-0.2 text-[10px] bg-black/30 rounded-full">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Kanban Columns Grid (Desktop: 4 columns, Mobile: Active Tab) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {COLUMNS.map((column) => {
          const colTasks = sprintTasks.filter((t) => t.status === column.id);
          const colStoryPoints = colTasks.reduce((acc, t) => acc + (t.storyPoints || 0), 0);

          return (
            <div
              key={column.id}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverColumn !== column.id) setDragOverColumn(column.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverColumn(null);
              }}
              onDrop={(e) => handleDrop(column.id, e)}
              className={`flex flex-col bg-[#111320]/80 border rounded-2xl p-3.5 min-h-[450px] transition-colors ${
                dragOverColumn === column.id ? 'border-purple-500/80 bg-purple-950/30' : 'border-purple-900/30'
              } ${selectedMobileColumn === column.id ? 'block' : 'hidden lg:flex'}`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-purple-900/20">
                <div className="flex items-center gap-2">
                  <div className={`w-2.5 h-2.5 rounded-full ${column.dotColor}`} />
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    {column.label}
                  </h3>
                </div>
                <div className="text-[11px] text-slate-400 font-mono tabular-nums flex items-center gap-1">
                  <span>{colTasks.length} tareas</span>
                  <span>·</span>
                  <span className="text-purple-300">{colStoryPoints} pts</span>
                </div>
              </div>

              {/* Task Cards List */}
              <div className="flex-1 space-y-3 overflow-y-auto">
                {colTasks.length === 0 ? (
                  <div className="h-40 border border-dashed border-purple-900/30 rounded-xl flex flex-col items-center justify-center p-4 text-center">
                    <p className="text-xs text-slate-500">
                      {draggingId ? 'Suelta la tarea aquí' : 'No hay tareas en esta columna'}
                    </p>
                    <button
                      onClick={() => openCreateModal(column.id)}
                      className="mt-2 text-xs text-purple-400 hover:text-purple-300 font-medium"
                    >
                      + Añadir tarea
                    </button>
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const assignee = members.find((m) => m.id === task.assigneeId);
                    const prevStatus = getPrevStatus(task.status);
                    const nextStatus = getNextStatus(task.status);

                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', task.id);
                          e.dataTransfer.effectAllowed = 'move';
                          setDraggingId(task.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverColumn(null);
                        }}
                        className={`bg-[#17192a] border border-purple-900/40 hover:border-purple-600/60 rounded-xl p-3.5 shadow-md transition-all group relative cursor-grab active:cursor-grabbing ${
                          draggingId === task.id ? 'opacity-40' : ''
                        }`}
                      >
                        {/* Header: Priority and Story Points */}
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${getPriorityStyle(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>

                          <div className="flex items-center gap-1">
                            <span className="text-[11px] font-mono tabular-nums font-semibold text-purple-300 bg-purple-950/60 border border-purple-800/40 px-2 py-0.5 rounded">
                              {task.storyPoints} pts
                            </span>
                            <GripVertical className="w-3.5 h-3.5 text-slate-600 hidden lg:block" aria-hidden />
                          </div>
                        </div>

                        {/* Title & Description */}
                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="block w-full text-left text-xs sm:text-sm font-semibold text-white leading-snug mb-1.5 hover:text-purple-200 transition-colors"
                          title="Editar tarea"
                        >
                          {task.title}
                        </button>
                        <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-3">
                          {task.description}
                        </p>

                        {/* Tags */}
                        {task.tags && task.tags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mb-3">
                            {task.tags.map((tag) => (
                              <span
                                key={tag}
                                className="text-[10px] text-slate-300 bg-slate-900/90 border border-purple-900/30 px-2 py-0.5 rounded"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Footer: Assignee & Move Buttons */}
                        <div className="flex items-center justify-between pt-2.5 border-t border-purple-900/30">
                          {/* Assignee selector/avatar */}
                          <div className="flex items-center gap-2">
                            {assignee?.avatar ? (
                              <img
                                src={assignee.avatar}
                                alt={assignee.name}
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 rounded-full object-cover border border-purple-500/40"
                              />
                            ) : (
                              <div className="w-6 h-6 rounded-full bg-purple-900/80 border border-purple-600/40 flex items-center justify-center text-[10px] text-purple-200 font-bold">
                                {assignee?.name.substring(0, 2).toUpperCase() || 'SP'}
                              </div>
                            )}
                            <select
                              value={task.assigneeId}
                              onChange={(e) => onAssignTask(task.id, e.target.value)}
                              className="text-[11px] bg-transparent text-slate-300 border-none focus:outline-none hover:text-white cursor-pointer max-w-[100px] truncate"
                              title="Reasignar tarea"
                            >
                              {members.map((m) => (
                                <option key={m.id} value={m.id} className="bg-slate-900 text-white">
                                  {m.name.split(' ')[0]}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Quick Move Workflow Buttons */}
                          <div className="flex items-center gap-1">
                            {prevStatus && (
                              <button
                                onClick={() => onUpdateTaskStatus(task.id, prevStatus)}
                                title={`Mover a ${STATUS_LABEL[prevStatus]}`}
                                aria-label={`Mover a ${STATUS_LABEL[prevStatus]}`}
                                className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-purple-900/40 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {nextStatus && (
                              <button
                                onClick={() => onUpdateTaskStatus(task.id, nextStatus)}
                                title={`Mover a ${STATUS_LABEL[nextStatus]}`}
                                aria-label={`Mover a ${STATUS_LABEL[nextStatus]}`}
                                className="w-7 h-7 rounded-lg bg-purple-900/50 hover:bg-purple-600 border border-purple-700/50 flex items-center justify-center text-purple-200 hover:text-white transition-colors"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              onClick={() => openEditModal(task)}
                              title="Editar tarea"
                              aria-label="Editar tarea"
                              className="w-7 h-7 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-purple-300 flex items-center justify-center transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => onDeleteTask(task.id)}
                              title="Eliminar tarea"
                              aria-label="Eliminar tarea"
                              className="w-7 h-7 rounded-lg hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 flex items-center justify-center transition-colors text-xs ml-1"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Crear Nueva Tarea */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && closeTaskModal()}
        >
          <div role="dialog" aria-modal="true" className="bg-[#121422] border border-purple-800/50 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-purple-900/30 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-900/40 border border-purple-600/40 flex items-center justify-center text-purple-300">
                  <Plus className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-white">{editingTask ? 'Editar tarea' : 'Nueva tarea'}</h3>
              </div>
              <button
                onClick={closeTaskModal}
                aria-label="Cerrar"
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Título de la tarea *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej: Conectar pasarela Stripe y webhooks"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Descripción o Criterios de Aceptación
                </label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Detalla lo que debe validar el desarrollador..."
                  className="w-full px-3.5 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Story Points (Fibonacci)
                  </label>
                  <select
                    value={newPoints}
                    onChange={(e) => setNewPoints(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                  >
                    <option value={1}>1 pt (Trivial)</option>
                    <option value={2}>2 pts (Pequeña)</option>
                    <option value={3}>3 pts (Mediana)</option>
                    <option value={5}>5 pts (Compleja)</option>
                    <option value={8}>8 pts (Grande)</option>
                    <option value={13}>13 pts (Épica, conviene dividir)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Prioridad
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                  >
                    <option value="baja">Baja</option>
                    <option value="media">Media</option>
                    <option value="alta">Alta</option>
                    <option value="urgente">Urgente</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Asignar a
                  </label>
                  <select
                    value={newAssignee}
                    onChange={(e) => setNewAssignee(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Estado Inicial
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                  >
                    <option value="backlog">Por Hacer / Backlog</option>
                    <option value="in_progress">En Progreso</option>
                    <option value="review">En Revisión</option>
                    <option value="done">Completado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Sprint</label>
                <select
                  value={newSprintId}
                  onChange={(e) => setNewSprintId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500 min-h-[40px]"
                >
                  {sprints.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.status === 'completed' ? ' (cerrado)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Etiquetas / Tecnologías (separadas por coma)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="Backend, Stripe, Node.js"
                  className="w-full px-3.5 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-purple-900/30">
                {editingTask && (
                  <span className="mr-auto text-[11px] text-slate-500">Creada el {formatShortDate(editingTask.createdAt)}</span>
                )}
                <button
                  type="button"
                  onClick={closeTaskModal}
                  className="px-4 py-2 text-xs text-slate-400 hover:text-white transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-xl transition-all shadow-md shadow-purple-900/40 min-h-[40px]"
                >
                  {editingTask ? 'Guardar cambios' : 'Crear tarea'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Nuevo sprint */}
      {isSprintModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setIsSprintModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleSprintSubmit}
            className="bg-[#121422] border border-purple-800/50 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-white">Nuevo sprint</h3>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Nombre *</label>
              <input
                required
                value={sprintName}
                onChange={(e) => setSprintName(e.target.value)}
                placeholder={`Sprint ${sprints.filter((s) => s.id !== 'sprint-backlog').length + 14}`}
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Objetivo</label>
              <textarea
                rows={2}
                value={sprintGoal}
                onChange={(e) => setSprintGoal(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Inicio</label>
                <input
                  type="date"
                  required
                  value={sprintStart}
                  onChange={(e) => setSprintStart(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white [color-scheme:dark]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Fin</label>
                <input
                  type="date"
                  required
                  min={sprintStart}
                  value={sprintEnd}
                  onChange={(e) => setSprintEnd(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white [color-scheme:dark]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setIsSprintModalOpen(false)} className="px-4 py-2 text-xs text-slate-400 hover:text-white">
                Cancelar
              </button>
              <button type="submit" className="px-5 py-2.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-xl">
                Crear sprint
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Cerrar sprint */}
      {isCloseSprintOpen && currentSprint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setIsCloseSprintOpen(false)}
        >
          <div role="dialog" aria-modal="true" className="bg-[#121422] border border-purple-800/50 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">Cerrar {currentSprint.name}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Se completaron <strong className="text-emerald-300">{completedPoints} de {totalPoints} puntos</strong>.{' '}
              {sprintTasks.filter((t) => t.status !== 'done').length} tareas siguen abiertas: elige a dónde moverlas.
            </p>
            <select
              value={closeTarget}
              onChange={(e) => setCloseTarget(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white"
            >
              {closeCandidates.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setIsCloseSprintOpen(false)} className="px-4 py-2 text-xs text-slate-400 hover:text-white">
                Cancelar
              </button>
              <button
                onClick={() => {
                  onCompleteSprint(currentSprint.id, closeTarget);
                  setIsCloseSprintOpen(false);
                }}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl"
              >
                Cerrar sprint
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
