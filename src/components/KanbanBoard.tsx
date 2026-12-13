import React, { useState } from 'react';
import { Area, DoneItem, Task, TaskStatus, TaskPriority, TeamMember, Sprint } from '../types';
import { AREAS, AREA_STYLE, defaultDefinitionOfDone } from '../lib/planning';
import { 
  Plus, 
  Search, 
  Filter, 
  ChevronRight, 
  ChevronLeft, 
  ChevronDown,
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
  GripVertical,
  ListChecks,
  Trash2,
} from 'lucide-react';
import { addDays, formatShortDate, toDateInput, workdaysUntil } from '../lib/dates';
import { usePersistentState } from '../lib/storage';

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
  /** Solo para el líder: abre la planificación del backlog en sprints. */
  onPlanSprints?: () => void;
  /** Historias del backlog del producto pendientes de planificar. */
  backlogPending?: number;
  /** Límite de tareas por columna (trabajo en curso). */
  wipLimits?: Partial<Record<TaskStatus, number>>;
  /** Solo para el líder: cambiar el límite WIP de una columna (0 = sin límite). */
  onChangeWipLimit?: (status: TaskStatus, limit: number) => void;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  backlog: 'Por hacer',
  in_progress: 'En progreso',
  review: 'En revisión',
  done: 'Completado',
};

const COLUMNS: { id: TaskStatus; label: string; short: string; dotColor: string; topBorder: string }[] = [
  { id: 'backlog', label: 'Por hacer', short: 'Por hacer', dotColor: 'bg-line-strong', topBorder: 'border-t-line-strong' },
  { id: 'in_progress', label: 'En progreso', short: 'En curso', dotColor: 'bg-info-solid', topBorder: 'border-t-info-solid' },
  { id: 'review', label: 'En revisión', short: 'Revisión', dotColor: 'bg-warning-solid', topBorder: 'border-t-warning-solid' },
  { id: 'done', label: 'Completado', short: 'Hechas', dotColor: 'bg-success-solid', topBorder: 'border-t-success-solid' },
];

/** Prioridad: franja de color a la izquierda de la tarjeta (el color solo marca lo que importa). */
const PRIORITY: Record<TaskPriority, { bar: string }> = {
  urgente: { bar: 'bg-danger-solid' },
  alta: { bar: 'bg-warning-solid' },
  media: { bar: 'bg-info-solid' },
  baja: { bar: 'bg-line' },
};

type Density = 'compacta' | 'normal' | 'detallada';
type GroupBy = 'ninguno' | 'persona';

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
  onPlanSprints,
  backlogPending = 0,
  wipLimits = {},
  onChangeWipLimit,
}) => {
  const [density, setDensity] = usePersistentState<Density>('densidadTablero', 'normal');
  const [groupBy, setGroupBy] = usePersistentState<GroupBy>('agruparTablero', 'ninguno');
  const [collapsedLanes, setCollapsedLanes] = useState<string[]>([]);
  const [editingWip, setEditingWip] = useState<TaskStatus | null>(null);
  const [wipDraft, setWipDraft] = useState('');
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
  const [newArea, setNewArea] = useState<Area | ''>('');
  const [newCriteria, setNewCriteria] = useState('');
  const [newDoD, setNewDoD] = useState<DoneItem[]>([]);

  // Arrastrar y soltar
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);

  // Sprints
  const [isSprintModalOpen, setIsSprintModalOpen] = useState(false);
  const [sprintName, setSprintName] = useState('');
  const [sprintGoal, setSprintGoal] = useState('');
  const [sprintStart, setSprintStart] = useState(toDateInput(new Date()));
  const [sprintEnd, setSprintEnd] = useState(toDateInput(addDays(new Date(), 14)));
  const [isCloseSprintOpen, setIsCloseSprintOpen] = useState(false);
  const [closeTarget, setCloseTarget] = useState('');

  const openCreateModal = (status: TaskStatus = 'backlog') => {
    setEditingTask(null);
    setNewTitle('');
    setNewDesc('');
    setNewPoints(3);
    setNewPriority('media');
    setNewAssignee(members[0]?.id || '');
    setNewStatus(status);
    setNewTags('');
    setNewArea('');
    setNewCriteria('');
    setNewDoD(defaultDefinitionOfDone('').map((text) => ({ text, done: false })));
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
    setNewArea(task.area ?? '');
    setNewCriteria((task.acceptanceCriteria ?? []).join('\n'));
    setNewDoD(task.definitionOfDone ?? []);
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

  /** Soltar en una columna cambia el estado; en el carril de otra persona, además la reasigna. */
  const handleDrop = (status: TaskStatus, e: React.DragEvent, laneAssignee?: string) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== status) onUpdateTaskStatus(task.id, status);
    if (task && laneAssignee !== undefined && task.assigneeId !== laneAssignee) onAssignTask(task.id, laneAssignee);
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
      sprintId: newSprintId || sprints[0]?.id || '',
      storyPoints: Number(newPoints) || 3,
      priority: newPriority,
      assigneeId: newAssignee,
      tags: newTags.split(',').map((t) => t.trim()).filter(Boolean),
      area: newArea,
      acceptanceCriteria: newCriteria.split('\n').map((c) => c.trim()).filter(Boolean),
      definitionOfDone: newDoD.map((d) => ({ ...d, text: d.text.trim() })).filter((d) => d.text),
    };

    if (editingTask) onUpdateTask({ ...editingTask, ...data });
    else onCreateTask(data);
    closeTaskModal();
  };

  const getPriorityStyle = (priority: TaskPriority) => {
    switch (priority) {
      case 'urgente':
        return 'text-danger bg-danger-soft border-danger-line';
      case 'alta':
        return 'text-warning bg-warning-soft border-warning-line';
      case 'media':
        return 'text-brand-ink bg-brand-soft border-brand-line';
      case 'baja':
        return 'text-ink-3 bg-surface-2 border-line';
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

  /* ------------------------------ Tarjeta ------------------------------ */
  const renderCard = (task: Task) => {
    const assignee = members.find((m) => m.id === task.assigneeId);
    const prevStatus = getPrevStatus(task.status);
    const nextStatus = getNextStatus(task.status);
    const dod = task.definitionOfDone ?? [];
    const dodDone = dod.filter((d) => d.done).length;
    const showChips = density !== 'compacta';
    const detailed = density === 'detallada';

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
        className={`group relative bg-surface border border-line rounded-lg shadow-card hover:border-line-strong/50 hover:shadow-pop transition-[box-shadow,border-color] cursor-grab active:cursor-grabbing pl-3.5 pr-2.5 ${
          density === 'compacta' ? 'py-2' : 'py-2.5'
        } ${draggingId === task.id ? 'opacity-40' : ''}`}
      >
        <span
          className={`absolute left-0 top-2 bottom-2 w-[3px] rounded-r ${PRIORITY[task.priority].bar}`}
          title={`Prioridad ${task.priority}`}
          aria-hidden
        />
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => openEditModal(task)}
            className="flex-1 min-w-0 text-left text-[13px] font-medium text-ink leading-snug hover:text-brand-ink"
            title="Editar tarea"
          >
            <span className="sr-only">Prioridad {task.priority}. </span>
            {task.title}
          </button>
          <span className="shrink-0 mt-px text-[11px] font-semibold tabular-nums text-ink-3 bg-surface-3 rounded px-1.5 py-px" title="Story points">
            {task.storyPoints}
          </span>
        </div>

        {detailed && task.description && <p className="text-xs text-ink-3 line-clamp-2 leading-relaxed mt-1.5">{task.description}</p>}

        {showChips && (task.area || dod.length > 0 || task.priority === 'urgente' || (detailed && task.tags.length > 0)) && (
          <div className="flex flex-wrap items-center gap-1 mt-2">
            {task.priority === 'urgente' && (
              <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-px rounded text-danger bg-danger-soft">Urgente</span>
            )}
            {task.area && <span className={`text-[10px] font-medium px-1.5 py-px rounded border ${AREA_STYLE[task.area]}`}>{task.area}</span>}
            {dod.length > 0 && (
              <span
                title="Definición de Listo"
                className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-px rounded ${
                  dodDone === dod.length ? 'text-success bg-success-soft' : 'text-ink-3 bg-surface-3'
                }`}
              >
                <ListChecks className="w-3 h-3" />
                Listo {dodDone}/{dod.length}
              </span>
            )}
            {detailed &&
              task.tags.map((tag) => (
                <span key={tag} className="text-[10px] text-ink-3 px-1.5 py-px rounded border border-line">
                  {tag}
                </span>
              ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mt-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {assignee?.avatar ? (
              <img src={assignee.avatar} alt="" referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover shrink-0" />
            ) : (
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${
                  assignee ? 'bg-brand-soft text-brand-ink' : 'border border-dashed border-line-strong text-ink-4'
                }`}
                aria-hidden
              >
                {assignee ? assignee.name.substring(0, 2).toUpperCase() : <User className="w-3 h-3" />}
              </span>
            )}
            <select
              value={task.assigneeId}
              onChange={(e) => onAssignTask(task.id, e.target.value)}
              className="text-[11px] bg-transparent text-ink-3 border-none focus:outline-none hover:text-ink cursor-pointer max-w-[110px] truncate p-0"
              title="Reasignar tarea"
              aria-label={`Responsable de ${task.title}`}
            >
              <option value="">Sin asignar</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name.split(' ')[0]}
                </option>
              ))}
            </select>
          </div>

          {/* En escritorio aparecen al pasar el mouse o con el teclado; en táctil siempre se ven */}
          <div className="flex items-center gap-0.5 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
            {prevStatus && (
              <button
                onClick={() => onUpdateTaskStatus(task.id, prevStatus)}
                title={`Mover a ${STATUS_LABEL[prevStatus]}`}
                aria-label={`Mover a ${STATUS_LABEL[prevStatus]}`}
                className="w-6 h-6 rounded-md hover:bg-surface-3 flex items-center justify-center text-ink-4 hover:text-ink"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}
            {nextStatus && (
              <button
                onClick={() => onUpdateTaskStatus(task.id, nextStatus)}
                title={`Mover a ${STATUS_LABEL[nextStatus]}`}
                aria-label={`Mover a ${STATUS_LABEL[nextStatus]}`}
                className="w-6 h-6 rounded-md hover:bg-brand-soft flex items-center justify-center text-ink-4 hover:text-brand-ink"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => openEditModal(task)}
              title="Editar tarea"
              aria-label="Editar tarea"
              className="w-6 h-6 rounded-md hover:bg-surface-3 text-ink-4 hover:text-ink flex items-center justify-center"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              onClick={() => onDeleteTask(task.id)}
              title="Eliminar tarea"
              aria-label="Eliminar tarea"
              className="w-6 h-6 rounded-md hover:bg-danger-soft text-ink-4 hover:text-danger flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  /* -------------------- Celda de columna (con o sin carril) -------------------- */
  const renderCell = (status: TaskStatus, cellTasks: Task[], laneAssignee?: string) => {
    const key = `${status}:${laneAssignee ?? '*'}`;
    const over = dragOverColumn === key;
    return (
      <div
        key={key}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverColumn !== key) setDragOverColumn(key);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverColumn(null);
        }}
        onDrop={(e) => handleDrop(status, e, laneAssignee)}
        className={`flex flex-col gap-2 rounded-lg p-1.5 min-h-[88px] transition-colors ${
          over ? 'bg-brand-soft ring-2 ring-brand/40' : ''
        } ${selectedMobileColumn === status ? 'flex' : 'hidden lg:flex'}`}
      >
        {cellTasks.map(renderCard)}
        {cellTasks.length === 0 && (
          <div className="flex-1 min-h-[72px] rounded-lg border border-dashed border-line flex items-center justify-center text-[11px] text-ink-4">
            {draggingId ? 'Suelta la tarea aquí' : 'Sin tareas'}
          </div>
        )}
        {!laneAssignee && (
          <button
            onClick={() => openCreateModal(status)}
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium text-ink-4 hover:text-ink hover:bg-surface-3"
          >
            <Plus className="w-3.5 h-3.5" /> Añadir tarea
          </button>
        )}
      </div>
    );
  };

  const lanes =
    groupBy === 'persona'
      ? [
          ...members
            .filter((m) => sprintTasks.some((t) => t.assigneeId === m.id))
            .map((m) => ({ id: m.id, name: m.name, role: m.role, avatar: m.avatar })),
          ...(sprintTasks.some((t) => !members.some((m) => m.id === t.assigneeId))
            ? [{ id: '', name: 'Sin asignar', role: '', avatar: '' }]
            : []),
        ]
      : [];

  const segmented = (value: string, options: { value: string; label: string }[], onChange: (v: string) => void, label: string) => (
    <div role="radiogroup" aria-label={label} className="inline-flex p-0.5 rounded-lg bg-surface-3">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`px-2.5 h-7 rounded-md text-xs font-medium ${value === o.value ? 'bg-surface text-ink shadow-card' : 'text-ink-3 hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );

  const sprintStateLabel = !currentSprint
    ? 'Todos los sprints'
    : currentSprint.status === 'active'
    ? 'Sprint activo'
    : currentSprint.status === 'completed'
    ? 'Sprint cerrado'
    : 'En planeación';

  return (
    <div className="pb-24 lg:pb-10">
      {/* Encabezado del sprint */}
      <header className="bg-surface border-b border-line px-4 lg:px-6 pt-5 pb-4">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3 mb-1">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  currentSprint?.status === 'active' ? 'text-success' : currentSprint?.status === 'completed' ? 'text-ink-4' : 'text-info'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    currentSprint?.status === 'active' ? 'bg-success-solid' : currentSprint?.status === 'completed' ? 'bg-line-strong' : 'bg-info-solid'
                  }`}
                />
                {sprintStateLabel}
              </span>
              {currentSprint && currentSprint.startDate !== '—' && (
                <>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarRange className="w-3.5 h-3.5" />
                    {formatShortDate(currentSprint.startDate)} – {formatShortDate(currentSprint.endDate)}
                  </span>
                  {currentSprint.status === 'active' && daysLeft !== null && (
                    <span className={`font-semibold px-1.5 py-px rounded ${daysLeft <= 2 ? 'text-danger bg-danger-soft' : 'text-ink-2 bg-surface-3'}`}>
                      {daysLeft > 0 ? `${daysLeft} días hábiles restantes` : 'Vencido'}
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-ink tracking-tight truncate">{currentSprint?.name ?? 'Vista general del producto'}</h1>
              <span className="relative shrink-0 w-8 h-8 rounded-md hover:bg-surface-3 text-ink-3 hover:text-ink flex items-center justify-center">
                <ChevronDown className="w-4 h-4" aria-hidden />
                <select
                  value={activeSprintId}
                  onChange={(e) => onSelectSprint(e.target.value)}
                  aria-label="Cambiar de sprint"
                  title="Cambiar de sprint"
                  className="absolute inset-0 opacity-0 cursor-pointer"
                >
                  {sprints.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  <option value="all">Todas las tareas (todos los sprints)</option>
                </select>
              </span>
            </div>
            <p className="text-[13px] text-ink-3 mt-0.5 max-w-3xl line-clamp-1" title={currentSprint?.goal}>
              {currentSprint ? `Objetivo: ${currentSprint.goal}` : 'Todas las tareas de todos los sprints.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onPlanSprints && (
              <button
                onClick={onPlanSprints}
                title="Repartir el backlog aprobado en sprints y asignar por rol"
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-[13px] font-medium text-brand-ink bg-brand-soft hover:brightness-95"
              >
                <Sparkles className="w-4 h-4" />
                Planificar sprints{backlogPending > 0 ? ` (${backlogPending})` : ''}
              </button>
            )}
            <button
              onClick={() => setIsSprintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-[13px] font-medium text-ink-2 bg-surface border border-line hover:bg-surface-3"
            >
              <CalendarRange className="w-4 h-4" /> Nuevo sprint
            </button>
            {currentSprint && currentSprint.status !== 'completed' && !currentSprint.isBacklog && (
              <button
                onClick={() => {
                  setCloseTarget(closeCandidates.find((s) => !s.isBacklog)?.id || closeCandidates[0]?.id || '');
                  setIsCloseSprintOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-[13px] font-medium text-ink-2 bg-surface border border-line hover:bg-surface-3"
              >
                <Flag className="w-4 h-4" /> Cerrar sprint
              </button>
            )}
            <button
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg text-[13px] font-semibold text-on-brand bg-brand hover:bg-brand-hover"
            >
              <Plus className="w-4 h-4" /> Nueva tarea
            </button>
          </div>
        </div>

        {/* Avance del sprint */}
        <div className="mt-4 flex flex-col md:flex-row md:items-center gap-x-6 gap-y-2">
          <div className="flex-1 max-w-xl">
            <div className="flex items-baseline justify-between text-xs mb-1">
              <span className="text-ink-3">
                <span className="text-ink font-semibold tabular-nums">{completedPoints}</span> de <span className="tabular-nums">{totalPoints}</span> puntos completados
              </span>
              <span className="font-semibold text-ink tabular-nums">{progressPercent}%</span>
            </div>
            <div className="h-2 rounded-full bg-surface-3 overflow-hidden" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del sprint">
              <div className="h-full rounded-full bg-success-solid transition-all duration-500" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
          <dl className="hidden lg:flex items-center gap-5 text-xs">
            {COLUMNS.map((c) => (
              <div key={c.id} className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${c.dotColor}`} aria-hidden />
                <dt className="text-ink-3">{c.short}</dt>
                <dd className="font-semibold text-ink tabular-nums">{sprintTasks.filter((t) => t.status === c.id).length}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      {/* Barra de herramientas */}
      <div className="px-4 lg:px-6 py-3 flex flex-wrap items-center gap-3 border-b border-line bg-canvas">
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-4 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar tareas…"
            aria-label="Buscar tareas"
            className="w-full pl-8 pr-3 h-8 bg-surface border border-line rounded-lg text-[13px] text-ink placeholder:text-ink-4 focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Filtrar por persona">
          {members.map((m) => {
            const active = assigneeFilter === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setAssigneeFilter(active ? 'all' : m.id)}
                aria-pressed={active}
                aria-label={`Ver solo las tareas de ${m.name}`}
                title={active ? `Quitar filtro: ${m.name}` : `Ver solo las tareas de ${m.name}`}
                className={`rounded-full transition-all ${active ? 'ring-2 ring-brand ring-offset-2 ring-offset-canvas' : 'opacity-80 hover:opacity-100'}`}
              >
                {m.avatar ? (
                  <img src={m.avatar} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full object-cover border-2 border-surface" />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-brand-soft text-brand-ink border-2 border-surface flex items-center justify-center text-[10px] font-bold">
                    {m.name.substring(0, 2).toUpperCase()}
                  </span>
                )}
              </button>
            );
          })}
          {assigneeFilter !== 'all' && (
            <button onClick={() => setAssigneeFilter('all')} className="ml-1 text-xs text-ink-3 hover:text-ink underline underline-offset-2">
              Quitar filtro
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto">
          <span className="hidden md:inline text-xs text-ink-4">Agrupar</span>
          {segmented(
            groupBy,
            [
              { value: 'ninguno', label: 'Columnas' },
              { value: 'persona', label: 'Por persona' },
            ],
            (v) => setGroupBy(v as GroupBy),
            'Agrupar tareas'
          )}
          <span className="hidden md:inline text-xs text-ink-4">Vista</span>
          {segmented(
            density,
            [
              { value: 'compacta', label: 'Compacta' },
              { value: 'normal', label: 'Normal' },
              { value: 'detallada', label: 'Detallada' },
            ],
            (v) => setDensity(v as Density),
            'Densidad de las tarjetas'
          )}
        </div>
      </div>

      {/* Pestañas de columnas en móvil */}
      <div className="lg:hidden px-4 pt-3 overflow-x-auto">
        <div className="flex items-center gap-1 p-0.5 bg-surface-3 rounded-lg w-max">
          {COLUMNS.map((col) => {
            const count = sprintTasks.filter((t) => t.status === col.id).length;
            const isActive = selectedMobileColumn === col.id;
            return (
              <button
                key={col.id}
                onClick={() => setSelectedMobileColumn(col.id)}
                className={`flex items-center gap-1.5 px-3 min-h-[40px] rounded-md text-xs font-medium whitespace-nowrap ${
                  isActive ? 'bg-surface text-ink shadow-card' : 'text-ink-3'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${col.dotColor}`} aria-hidden />
                {col.label}
                <span className="tabular-nums text-ink-4">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tablero */}
      <div className="px-4 lg:px-6 pt-4 overflow-x-auto">
        <div className="lg:grid lg:grid-cols-[repeat(4,minmax(260px,1fr))] lg:gap-3 lg:min-w-[1080px]">
          {/* Encabezados de columna */}
          {COLUMNS.map((column) => {
            const colTasks = sprintTasks.filter((t) => t.status === column.id);
            const points = colTasks.reduce((acc, t) => acc + (t.storyPoints || 0), 0);
            const limit = wipLimits[column.id];
            const overLimit = Boolean(limit && colTasks.length > limit);
            return (
              <div
                key={column.id}
                className={`${selectedMobileColumn === column.id ? 'flex' : 'hidden lg:flex'} items-center justify-between gap-2 px-3 py-2 mb-2 lg:mb-0 rounded-lg bg-surface border-t-[3px] border-x border-b border-line ${
                  overLimit ? '!border-t-danger-solid' : column.topBorder
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-[13px] font-semibold text-ink truncate">{column.label}</h3>
                  <span className="text-xs font-medium text-ink-3 tabular-nums bg-surface-3 rounded-full px-2" aria-label={`${colTasks.length} tareas`}>
                    {colTasks.length}
                    {limit ? <span className="text-ink-3">/{limit}</span> : null}
                  </span>
                  {overLimit && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-danger" title="Hay más tareas que el límite de trabajo en curso: terminad antes de empezar otras.">
                      <AlertCircle className="w-3.5 h-3.5" /> WIP
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-ink-4 tabular-nums">{points} pts</span>
                  {onChangeWipLimit && editingWip !== column.id && (
                    <button
                      onClick={() => {
                        setEditingWip(column.id);
                        setWipDraft(limit ? String(limit) : '');
                      }}
                      title="Límite de trabajo en curso (WIP)"
                      aria-label={`Límite WIP de ${column.label}`}
                      className="text-[11px] text-ink-4 hover:text-ink px-1 rounded hover:bg-surface-3"
                    >
                      {limit ? `máx. ${limit}` : 'Límite'}
                    </button>
                  )}
                  {onChangeWipLimit && editingWip === column.id && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onChangeWipLimit(column.id, Math.max(0, Math.min(99, Number(wipDraft) || 0)));
                        setEditingWip(null);
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        autoFocus
                        type="number"
                        min={0}
                        max={99}
                        value={wipDraft}
                        onChange={(e) => setWipDraft(e.target.value)}
                        onKeyDown={(e) => e.key === 'Escape' && setEditingWip(null)}
                        placeholder="0"
                        aria-label={`Límite WIP de ${column.label} (0 = sin límite)`}
                        className="w-12 h-6 px-1.5 text-xs bg-surface border border-line rounded text-ink"
                      />
                      <button type="submit" aria-label="Guardar límite WIP" className="text-[11px] font-semibold text-brand-ink">
                        OK
                      </button>
                    </form>
                  )}
                </div>
              </div>
            );
          })}

          {/* Sin carriles: una celda por columna */}
          {groupBy === 'ninguno' &&
            COLUMNS.map((column) => (
              <div key={column.id} className="lg:bg-surface-2 lg:rounded-lg lg:mt-1">
                {renderCell(column.id, sprintTasks.filter((t) => t.status === column.id))}
              </div>
            ))}

          {/* Carriles por persona */}
          {groupBy === 'persona' &&
            lanes.map((lane) => {
              const laneTasks = sprintTasks.filter((t) => (lane.id ? t.assigneeId === lane.id : !members.some((m) => m.id === t.assigneeId)));
              const collapsedLane = collapsedLanes.includes(lane.id);
              const lanePoints = laneTasks.reduce((a, t) => a + t.storyPoints, 0);
              return (
                <React.Fragment key={lane.id || 'sin'}>
                  <button
                    onClick={() =>
                      setCollapsedLanes((c) => (c.includes(lane.id) ? c.filter((x) => x !== lane.id) : [...c, lane.id]))
                    }
                    aria-expanded={!collapsedLane}
                    className="lg:col-span-4 w-full flex items-center gap-2 mt-4 mb-1 px-1 text-left group/lane"
                  >
                    <ChevronRight className={`w-4 h-4 text-ink-4 transition-transform ${collapsedLane ? '' : 'rotate-90'}`} />
                    {lane.avatar ? (
                      <img src={lane.avatar} alt="" referrerPolicy="no-referrer" className="w-6 h-6 rounded-full object-cover" />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-surface-3 text-ink-3 flex items-center justify-center text-[10px] font-bold">
                        {lane.id ? lane.name.substring(0, 2).toUpperCase() : <User className="w-3.5 h-3.5" />}
                      </span>
                    )}
                    <span className="text-[13px] font-semibold text-ink">{lane.name}</span>
                    {lane.role && <span className="text-xs text-ink-4 truncate">{lane.role}</span>}
                    <span className="text-xs text-ink-4 tabular-nums ml-1">
                      · {laneTasks.length} tareas · {lanePoints} pts
                    </span>
                    <span className="flex-1 h-px bg-line ml-2" aria-hidden />
                  </button>
                  {!collapsedLane &&
                    COLUMNS.map((column) => (
                      <div key={column.id} className="lg:bg-surface-2 lg:rounded-lg">
                        {renderCell(
                          column.id,
                          laneTasks.filter((t) => t.status === column.id),
                          lane.id
                        )}
                      </div>
                    ))}
                </React.Fragment>
              );
            })}
          {groupBy === 'persona' && lanes.length === 0 && (
            <p className="lg:col-span-4 text-center text-[13px] text-ink-4 py-10">No hay tareas con estos filtros.</p>
          )}
        </div>
      </div>

      {/* Modal: Crear Nueva Tarea */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && closeTaskModal()}
        >
          <div role="dialog" aria-modal="true" className="bg-surface border border-brand-line rounded-xl p-6 w-full max-w-lg shadow-pop max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-line mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand-soft border border-brand flex items-center justify-center text-brand-ink">
                  <Plus className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-ink">{editingTask ? 'Editar tarea' : 'Nueva tarea'}</h3>
              </div>
              <button
                onClick={closeTaskModal}
                aria-label="Cerrar"
                className="text-ink-3 hover:text-ink p-1 rounded-lg hover:bg-surface-3 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-2 mb-1">
                  Título de la tarea *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej: Conectar pasarela Stripe y webhooks"
                  className="w-full px-3.5 py-2.5 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-2 mb-1">
                  Historia de usuario o descripción
                </label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Como <rol>, quiero <acción> para <beneficio>."
                  className="w-full px-3.5 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <div>
                <label htmlFor="task-criteria" className="block text-xs font-medium text-ink-2 mb-1">
                  Criterios de aceptación (uno por línea)
                </label>
                <textarea
                  id="task-criteria"
                  rows={3}
                  value={newCriteria}
                  onChange={(e) => setNewCriteria(e.target.value)}
                  placeholder="Dado ..., cuando ..., entonces ..."
                  className="w-full px-3.5 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <fieldset>
                <legend className="block text-xs font-medium text-ink-2 mb-1">Definición de Listo</legend>
                <ul className="space-y-1.5">
                  {newDoD.map((item, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(e) => setNewDoD((list) => list.map((d, j) => (j === i ? { ...d, done: e.target.checked } : d)))}
                        aria-label={`Cumplido: ${item.text || 'condición'}`}
                        className="accent-success-solid w-4 h-4"
                      />
                      <input
                        value={item.text}
                        onChange={(e) => setNewDoD((list) => list.map((d, j) => (j === i ? { ...d, text: e.target.value } : d)))}
                        aria-label="Condición"
                        maxLength={300}
                        className={`flex-1 px-2.5 py-1.5 bg-surface-2 border border-line rounded-lg text-xs ${
                          item.done ? 'text-ink-4 line-through' : 'text-ink'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setNewDoD((list) => list.filter((_, j) => j !== i))}
                        aria-label="Quitar condición"
                        className="text-ink-4 hover:text-danger"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
                {newDoD.length < 12 && (
                  <button
                    type="button"
                    onClick={() => setNewDoD((list) => [...list, { text: '', done: false }])}
                    className="mt-1.5 text-[11px] text-brand-ink hover:text-ink"
                  >
                    + Añadir condición
                  </button>
                )}
              </fieldset>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink-2 mb-1">
                    Story Points (Fibonacci)
                  </label>
                  <select
                    value={newPoints}
                    onChange={(e) => setNewPoints(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]"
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
                  <label className="block text-xs font-medium text-ink-2 mb-1">
                    Prioridad
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]"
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
                  <label className="block text-xs font-medium text-ink-2 mb-1">
                    Asignar a
                  </label>
                  <select
                    value={newAssignee}
                    onChange={(e) => setNewAssignee(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-2 mb-1">
                    Estado Inicial
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]"
                  >
                    <option value="backlog">Por Hacer / Backlog</option>
                    <option value="in_progress">En Progreso</option>
                    <option value="review">En Revisión</option>
                    <option value="done">Completado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-2 mb-1">Sprint</label>
                <select
                  value={newSprintId}
                  onChange={(e) => setNewSprintId(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]"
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
                <label htmlFor="task-area" className="block text-xs font-medium text-ink-2 mb-1">
                  Área técnica (decide el rol al planificar)
                </label>
                <select
                  id="task-area"
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value as Area | '')}
                  className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand min-h-[40px]"
                >
                  <option value="">Sin área</option>
                  {AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-2 mb-1">
                  Etiquetas / Tecnologías (separadas por coma)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="Backend, Stripe, Node.js"
                  className="w-full px-3.5 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
                {editingTask && (
                  <span className="mr-auto text-[11px] text-ink-4">Creada el {formatShortDate(editingTask.createdAt)}</span>
                )}
                <button
                  type="button"
                  onClick={closeTaskModal}
                  className="px-4 py-2 text-xs text-ink-3 hover:text-ink transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold text-on-brand bg-brand hover:bg-brand-hover rounded-xl transition-all shadow-card min-h-[40px]"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setIsSprintModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleSprintSubmit}
            className="bg-surface border border-brand-line rounded-xl p-6 w-full max-w-md shadow-pop space-y-4"
          >
            <h3 className="text-base font-bold text-ink">Nuevo sprint</h3>
            <div>
              <label className="block text-xs font-medium text-ink-2 mb-1">Nombre *</label>
              <input
                required
                value={sprintName}
                onChange={(e) => setSprintName(e.target.value)}
                placeholder={`Sprint ${sprints.filter((s) => !s.isBacklog).length + 1}`}
                className="w-full px-3.5 py-2.5 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-2 mb-1">Objetivo</label>
              <textarea
                rows={2}
                value={sprintGoal}
                onChange={(e) => setSprintGoal(e.target.value)}
                className="w-full px-3.5 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink-2 mb-1">Inicio</label>
                <input
                  type="date"
                  required
                  value={sprintStart}
                  onChange={(e) => setSprintStart(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-2 mb-1">Fin</label>
                <input
                  type="date"
                  required
                  min={sprintStart}
                  value={sprintEnd}
                  onChange={(e) => setSprintEnd(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setIsSprintModalOpen(false)} className="px-4 py-2 text-xs text-ink-3 hover:text-ink">
                Cancelar
              </button>
              <button type="submit" className="px-5 py-2.5 text-xs font-semibold text-on-brand bg-brand hover:bg-brand-hover rounded-xl">
                Crear sprint
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Cerrar sprint */}
      {isCloseSprintOpen && currentSprint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setIsCloseSprintOpen(false)}
        >
          <div role="dialog" aria-modal="true" className="bg-surface border border-brand-line rounded-xl p-6 w-full max-w-md shadow-pop space-y-4">
            <h3 className="text-base font-bold text-ink">Cerrar {currentSprint.name}</h3>
            <p className="text-xs text-ink-3 leading-relaxed">
              Se completaron <strong className="text-success">{completedPoints} de {totalPoints} puntos</strong>.{' '}
              {sprintTasks.filter((t) => t.status !== 'done').length} tareas siguen abiertas: elige a dónde moverlas.
            </p>
            <select
              value={closeTarget}
              onChange={(e) => setCloseTarget(e.target.value)}
              className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink"
            >
              {closeCandidates.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setIsCloseSprintOpen(false)} className="px-4 py-2 text-xs text-ink-3 hover:text-ink">
                Cancelar
              </button>
              <button
                disabled={!closeTarget}
                onClick={() => {
                  onCompleteSprint(currentSprint.id, closeTarget);
                  setIsCloseSprintOpen(false);
                }}
                className="px-5 py-2.5 text-xs font-semibold text-on-brand bg-success-solid hover:bg-success-solid rounded-xl"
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
