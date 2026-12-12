import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Task, TaskStatus, TeamMember, ScheduledMeeting, VoiceCommandLog, VoiceAction, MeetingType } from '../types';
import {
  Mic,
  Send,
  CheckCircle2,
  Clock,
  Calendar,
  CalendarPlus,
  AlertTriangle,
  Volume2,
  VolumeX,
  History,
  Video,
  Download,
  Trash2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { interpretCommand } from '../lib/api';
import {
  downloadIcs,
  formatMeetingRange,
  formatTimestamp,
  googleCalendarUrl,
  nextWorkday,
  toDateInput,
} from '../lib/dates';

interface VoiceAgentSectionProps {
  tasks: Task[];
  members: TeamMember[];
  meetings: ScheduledMeeting[];
  voiceLogs: VoiceCommandLog[];
  activeSprintId: string;
  onUpdateTaskStatus: (taskId: string, newStatus: TaskStatus) => void;
  onAssignTask: (taskId: string, memberId: string) => void;
  onCreateTask: (newTask: Omit<Task, 'id' | 'createdAt'>) => void;
  onAddMeeting: (meeting: ScheduledMeeting) => void;
  onDeleteMeeting: (meetingId: string) => void;
  onAddVoiceLog: (log: VoiceCommandLog) => void;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  backlog: 'Por hacer',
  in_progress: 'En progreso',
  review: 'En revisión',
  done: 'Completado',
};

const MEETING_LABEL: Record<MeetingType, string> = {
  daily: 'Daily',
  sprint_planning: 'Sprint Planning',
  retrospective: 'Retrospectiva',
  demo: 'Demo',
};

const DEFAULT_DURATION: Record<MeetingType, number> = { daily: 15, sprint_planning: 60, retrospective: 45, demo: 45 };

const QUICK_COMMANDS = [
  'Asignar "Migrar base de datos" a Mateo',
  'Marcar "Configurar pipeline CI/CD" como completada',
  'Mover "Componente de entrada por voz" a En Revisión',
  'Agendar retrospectiva para el viernes a las 4 pm',
  'Crear tarea "Refactorizar pasarela de pagos" para Camila con 5 puntos',
];

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
};

function speechLang(): string {
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'es-ES';
  return nav.toLowerCase().startsWith('es') ? nav : 'es-ES';
}

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'El navegador bloqueó el micrófono. Dale permiso en la barra de direcciones y vuelve a intentarlo.',
  'service-not-allowed': 'El navegador bloqueó el micrófono. Dale permiso en la barra de direcciones y vuelve a intentarlo.',
  'no-speech': 'No se escuchó nada. Acércate al micrófono e inténtalo otra vez.',
  'audio-capture': 'No se encontró ningún micrófono.',
  network: 'El reconocimiento de voz necesita conexión a internet.',
};

export const VoiceAgentSection: React.FC<VoiceAgentSectionProps> = ({
  tasks,
  members,
  meetings,
  voiceLogs,
  activeSprintId,
  onUpdateTaskStatus,
  onAssignTask,
  onCreateTask,
  onAddMeeting,
  onDeleteMeeting,
  onAddVoiceLog,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speakReplies, setSpeakReplies] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [commandFeedback, setCommandFeedback] = useState<{
    type: 'success' | 'warning';
    message: string;
    detail?: string;
  } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTextRef = useRef('');
  // Refs para que el reconocimiento de voz use siempre los datos más recientes.
  const stateRef = useRef({ tasks, members });
  stateRef.current = { tasks, members };

  const speechSupported = useMemo(
    () => typeof window !== 'undefined' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition),
    []
  );

  /* ------------------------- Ejecución de comandos ------------------------ */

  const speak = (text: string) => {
    if (!speakReplies || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLang();
    window.speechSynthesis.speak(utterance);
  };

  /** Valida la acción contra los datos reales y la aplica. Devuelve el texto del resultado. */
  const applyAction = (action: VoiceAction): { ok: boolean; message: string } => {
    const { tasks: currentTasks, members: currentMembers } = stateRef.current;
    const task = action.taskId ? currentTasks.find((t) => t.id === action.taskId) : undefined;
    const member = action.memberId ? currentMembers.find((m) => m.id === action.memberId) : undefined;

    switch (action.action) {
      case 'update_status': {
        if (!task || !action.status) return { ok: false, message: action.reply || 'No encontré la tarea.' };
        onUpdateTaskStatus(task.id, action.status);
        return { ok: true, message: `"${task.title}" movida a ${STATUS_LABEL[action.status].toUpperCase()}.` };
      }
      case 'assign': {
        if (!task || !member) return { ok: false, message: action.reply || 'Falta la tarea o la persona.' };
        onAssignTask(task.id, member.id);
        return { ok: true, message: `"${task.title}" asignada a ${member.name}.` };
      }
      case 'create_task': {
        const nt = action.newTask;
        if (!nt?.title) return { ok: false, message: action.reply || 'Falta el título de la tarea.' };
        const assignee = currentMembers.find((m) => m.id === nt.assigneeId);
        onCreateTask({
          title: nt.title,
          description: nt.description || 'Creada por comando de voz.',
          status: 'backlog',
          sprintId: activeSprintId,
          storyPoints: nt.storyPoints || 3,
          priority: nt.priority || 'media',
          assigneeId: assignee?.id ?? currentMembers[0]?.id ?? '',
          tags: nt.tags?.length ? nt.tags : ['Voz'],
        });
        return { ok: true, message: `Tarea "${nt.title}" creada${assignee ? ` y asignada a ${assignee.name}` : ''}.` };
      }
      case 'schedule_meeting': {
        const m = action.meeting;
        const start = m?.startISO ? new Date(m.startISO) : null;
        if (!m || !start || Number.isNaN(start.getTime())) {
          return { ok: false, message: action.reply || 'No pude entender la fecha de la reunión.' };
        }
        const type = m.type ?? 'daily';
        const meeting: ScheduledMeeting = {
          id: `meet-${Date.now()}`,
          title: m.title || MEETING_LABEL[type],
          type,
          startISO: start.toISOString(),
          durationMinutes: m.durationMinutes || DEFAULT_DURATION[type],
          attendees: currentMembers.map((x) => x.name),
        };
        onAddMeeting(meeting);
        return { ok: true, message: `"${meeting.title}" agendada: ${formatMeetingRange(meeting.startISO, meeting.durationMinutes)}.` };
      }
      default:
        return { ok: false, message: action.reply || 'No entendí la orden.' };
    }
  };

  const executeCommand = async (raw: string) => {
    const text = raw.trim();
    if (!text || isProcessing) return;
    setIsProcessing(true);
    setCommandFeedback(null);
    try {
      const { action, notice } = await interpretCommand(text, stateRef.current.tasks, stateRef.current.members);
      const result = applyAction(action);
      setCommandFeedback({
        type: result.ok ? 'success' : 'warning',
        message: result.message,
        detail: notice ?? (result.ok ? 'El cambio ya se ve en el tablero y el calendario.' : undefined),
      });
      onAddVoiceLog({
        id: `vlog-${Date.now()}`,
        rawVoice: text,
        interpretedAction: result.message,
        timestamp: new Date().toISOString(),
        status: result.ok ? 'éxito' : 'advertencia',
        source: action.source,
      });
      speak(result.message);
      if (result.ok) setTranscript('');
    } finally {
      setIsProcessing(false);
    }
  };

  // Ref para llamar a la versión más reciente desde los callbacks del reconocimiento.
  const executeRef = useRef(executeCommand);
  executeRef.current = executeCommand;

  /* ---------------------------- Micrófono ---------------------------- */

  useEffect(() => {
    if (!speechSupported) return;
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition: SpeechRecognitionLike = new Ctor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = speechLang();

    recognition.onstart = () => {
      finalTextRef.current = '';
      setMicError(null);
      setIsListening(true);
    };
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTextRef.current += piece;
        else interim += piece;
      }
      setTranscript((finalTextRef.current + interim).trim());
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error !== 'aborted') setMicError(MIC_ERRORS[event.error] ?? `Error del micrófono: ${event.error}`);
    };
    recognition.onend = () => {
      setIsListening(false);
      const said = finalTextRef.current.trim();
      if (said) executeRef.current(said);
    };

    recognitionRef.current = recognition;
    return () => {
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        /* ya estaba detenido */
      }
    };
  }, [speechSupported]);

  const toggleListening = () => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      setMicError('Tu navegador no permite dictado por voz (prueba con Chrome o Edge). Puedes escribir el comando abajo.');
      return;
    }
    if (isListening) {
      recognition.stop();
      return;
    }
    try {
      setTranscript('');
      recognition.start();
    } catch {
      setMicError('No se pudo iniciar el micrófono. Recarga la página e inténtalo de nuevo.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeCommand(transcript);
  };

  /* ---------------------------- Reuniones ---------------------------- */

  const [showPast, setShowPast] = useState(false);
  const [isMeetingFormOpen, setIsMeetingFormOpen] = useState(false);
  const [mTitle, setMTitle] = useState('');
  const [mType, setMType] = useState<MeetingType>('daily');
  const [mDate, setMDate] = useState(toDateInput(nextWorkday()));
  const [mTime, setMTime] = useState('09:15');
  const [mDuration, setMDuration] = useState(15);
  const [mAttendees, setMAttendees] = useState<string[]>(() => members.map((m) => m.name));
  const [mLink, setMLink] = useState('');

  const now = Date.now();
  const sortedMeetings = [...meetings].sort((a, b) => a.startISO.localeCompare(b.startISO));
  const isPast = (m: ScheduledMeeting) => new Date(m.startISO).getTime() + m.durationMinutes * 60000 < now;
  const pastCount = sortedMeetings.filter(isPast).length;
  const visibleMeetings = showPast ? sortedMeetings : sortedMeetings.filter((m) => !isPast(m));

  const emailsFor = (names: string[]) =>
    names.map((n) => members.find((m) => m.name === n)?.email).filter((e): e is string => Boolean(e));

  const handleMeetingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = new Date(`${mDate}T${mTime}`);
    if (Number.isNaN(start.getTime())) return;
    onAddMeeting({
      id: `meet-${Date.now()}`,
      title: mTitle.trim() || MEETING_LABEL[mType],
      type: mType,
      startISO: start.toISOString(),
      durationMinutes: mDuration,
      attendees: mAttendees,
      meetLink: /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(mLink.trim()) ? mLink.trim() : undefined,
    });
    setMTitle('');
    setMLink('');
    setIsMeetingFormOpen(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">Copiloto por lenguaje natural</span>
          <span className="text-xs text-slate-500">·</span>
          <span className="text-xs text-slate-400">Control por voz manos libres</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Agente de Voz HiloSPM</h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
          Habla o escribe en español: asigna tareas, cámbialas de columna, crea nuevas o agenda reuniones. El agente valida cada
          orden contra el tablero antes de aplicarla.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Panel principal */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[#121422]/90 border border-purple-900/40 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
            <div
              className={`absolute -top-12 -right-12 w-48 h-48 rounded-full blur-[70px] pointer-events-none transition-all duration-700 ${
                isListening ? 'bg-purple-500/40 scale-125' : 'bg-purple-900/20'
              }`}
            />

            <div className="flex flex-col items-center text-center max-w-md mx-auto relative z-10">
              <div className="relative my-4">
                {isListening && <div className="absolute inset-0 rounded-full bg-purple-500/30 animate-ping" />}
                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={isProcessing}
                  aria-pressed={isListening}
                  className={`w-24 h-24 rounded-full flex items-center justify-center text-white transition-all shadow-xl disabled:opacity-60 ${
                    isListening
                      ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-900/60 glow-voice-active scale-105'
                      : 'bg-gradient-to-tr from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-purple-900/50'
                  }`}
                  title={isListening ? 'Detener micrófono' : 'Hablar'}
                  aria-label={isListening ? 'Detener micrófono' : 'Hablar'}
                >
                  {isProcessing ? (
                    <Loader2 className="w-10 h-10 animate-spin" />
                  ) : (
                    <Mic className={`w-10 h-10 ${isListening ? 'animate-pulse' : ''}`} />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-3 mb-3">
                <span className="text-xs font-semibold text-white">
                  {isProcessing ? 'Interpretando...' : isListening ? 'Escuchando... suelta la frase y espera' : 'Presiona para hablar'}
                </span>
                <button
                  type="button"
                  onClick={() => setSpeakReplies((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                  title="Leer en voz alta las respuestas"
                >
                  {speakReplies ? <Volume2 className="w-3.5 h-3.5 text-purple-400" /> : <VolumeX className="w-3.5 h-3.5" />}
                  {speakReplies ? 'Voz activada' : 'Voz desactivada'}
                </button>
              </div>

              {!speechSupported && !micError && (
                <p className="text-[11px] text-amber-300/90 mb-3">
                  Este navegador no permite dictado. Escribe los comandos o usa Chrome/Edge.
                </p>
              )}
              {micError && <p className="text-[11px] text-amber-300 mb-3">{micError}</p>}

              {isListening && (
                <div className="flex items-center justify-center gap-1.5 h-8 mb-4" aria-hidden>
                  {[24, 38, 16, 42, 28, 48, 20, 36, 44, 26, 32].map((height, i) => (
                    <div
                      key={i}
                      className="w-1 bg-purple-400 rounded-full animate-pulse"
                      style={{ height: `${height}px`, animationDelay: `${i * 120}ms` }}
                    />
                  ))}
                </div>
              )}

              <form onSubmit={handleManualSubmit} className="w-full mt-2">
                <div className="relative">
                  <input
                    type="text"
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    placeholder='Di o escribe: "Asignar Migrar base de datos a Mateo"'
                    aria-label="Comando"
                    className="w-full pl-4 pr-12 py-3 bg-slate-900/90 border border-purple-900/40 rounded-2xl text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500/80 min-h-[48px]"
                  />
                  <button
                    type="submit"
                    title="Ejecutar comando"
                    aria-label="Ejecutar comando"
                    disabled={isProcessing || !transcript.trim()}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 flex items-center justify-center text-white transition-colors"
                  >
                    {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </form>

              {commandFeedback && (
                <div
                  className={`w-full mt-4 p-3.5 rounded-xl border text-xs text-left flex items-start gap-2.5 ${
                    commandFeedback.type === 'success'
                      ? 'bg-emerald-950/40 border-emerald-800/40 text-emerald-300'
                      : 'bg-amber-950/40 border-amber-800/40 text-amber-300'
                  }`}
                >
                  {commandFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <p className="font-semibold">{commandFeedback.message}</p>
                    {commandFeedback.detail && <p className="text-[11px] opacity-80 mt-0.5">{commandFeedback.detail}</p>}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 pt-6 border-t border-purple-900/30">
              <span className="text-xs font-semibold text-slate-300 block mb-3">💡 Comandos de ejemplo (un clic):</span>
              <div className="flex flex-wrap gap-2">
                {QUICK_COMMANDS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    disabled={isProcessing}
                    onClick={() => {
                      setTranscript(sample);
                      executeCommand(sample);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-purple-900/40 border border-purple-900/40 hover:border-purple-600/50 text-[11px] text-slate-300 hover:text-white transition-all text-left flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Volume2 className="w-3 h-3 text-purple-400 shrink-0" />
                    <span>{sample}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Historial */}
          <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-4 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-purple-900/30">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white">Historial de comandos</h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">{voiceLogs.length} registrados</span>
            </div>

            {voiceLogs.length === 0 && <p className="text-xs text-slate-500">Aún no hay comandos.</p>}
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {voiceLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-950/60 border border-purple-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="text-slate-200 font-medium font-mono text-[11px] break-words">"{log.rawVoice}"</p>
                    <p className="text-slate-400 text-[11px] mt-0.5">→ {log.interpretedAction}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {log.source && (
                      <span
                        className="text-[10px] font-mono text-slate-400 border border-slate-700/60 px-1.5 py-0.5 rounded"
                        title={log.source === 'ia' ? 'Interpretado con Gemini' : 'Interpretado sin IA'}
                      >
                        {log.source === 'ia' ? 'IA' : 'local'}
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">{formatTimestamp(log.timestamp)}</span>
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                        log.status === 'éxito'
                          ? 'text-emerald-400 bg-emerald-950/60 border-emerald-800/40'
                          : 'text-amber-400 bg-amber-950/60 border-amber-800/40'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Reuniones */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-purple-900/30">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white">Reuniones del equipo</h3>
              </div>
              <span className="text-xs text-purple-400 font-mono tabular-nums">
                {sortedMeetings.length - pastCount} próximas
              </span>
            </div>

            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Añádelas a Google Calendar o descarga el .ics para Outlook y Apple Calendar. Las invitaciones salen desde tu calendario.
            </p>

            {visibleMeetings.length === 0 && <p className="text-xs text-slate-500 mb-3">No hay reuniones próximas.</p>}

            <div className="space-y-3">
              {visibleMeetings.map((meeting) => {
                const past = isPast(meeting);
                const details = `Asistentes: ${meeting.attendees.join(', ')}\nOrganizado con HiloSPM.${
                  meeting.meetLink ? `\nVideollamada: ${meeting.meetLink}` : ''
                }`;
                return (
                  <div
                    key={meeting.id}
                    className={`bg-slate-950/70 border border-purple-900/30 rounded-xl p-3.5 hover:border-purple-600/40 transition-colors ${
                      past ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-purple-400 font-semibold">{MEETING_LABEL[meeting.type]}</span>
                        <h4 className="text-xs font-semibold text-white">{meeting.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-purple-950/80 border border-purple-800/40 text-purple-300">
                          {meeting.durationMinutes} min
                        </span>
                        <button
                          onClick={() => onDeleteMeeting(meeting.id)}
                          title="Cancelar reunión"
                          aria-label="Cancelar reunión"
                          className="w-6 h-6 rounded-md flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-rose-950/50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-3 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-purple-400" />
                      <span>{formatMeetingRange(meeting.startISO, meeting.durationMinutes)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-purple-900/20">
                      <span className="text-[11px] text-slate-400 mr-auto" title={meeting.attendees.join(', ')}>
                        {meeting.attendees.length} asistentes
                      </span>
                      <a
                        href={googleCalendarUrl({
                          title: meeting.title,
                          startISO: meeting.startISO,
                          durationMinutes: meeting.durationMinutes,
                          details,
                          attendeesEmails: emailsFor(meeting.attendees),
                        })}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-purple-300 bg-purple-950/60 border border-purple-700/40 rounded-lg hover:bg-purple-900/80"
                      >
                        <CalendarPlus className="w-3 h-3" /> Calendar
                      </a>
                      <button
                        onClick={() =>
                          downloadIcs({
                            id: meeting.id,
                            title: meeting.title,
                            startISO: meeting.startISO,
                            durationMinutes: meeting.durationMinutes,
                            description: details,
                            attendees: meeting.attendees.map((n) => ({
                              name: n,
                              email: members.find((m) => m.name === n)?.email ?? '',
                            })).filter((a) => a.email),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-300 bg-slate-900 border border-slate-700/60 rounded-lg hover:bg-slate-800"
                      >
                        <Download className="w-3 h-3" /> .ics
                      </button>
                      <a
                        href={meeting.meetLink ?? 'https://meet.google.com/new'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-300 bg-slate-900 border border-slate-700/60 rounded-lg hover:bg-slate-800"
                        title={meeting.meetLink ? 'Entrar a la videollamada' : 'Crear una sala nueva de Google Meet'}
                      >
                        <Video className="w-3 h-3" /> {meeting.meetLink ? 'Entrar' : 'Crear Meet'}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {pastCount > 0 && (
              <button onClick={() => setShowPast((v) => !v)} className="mt-3 text-[11px] text-slate-400 hover:text-white">
                {showPast ? 'Ocultar reuniones pasadas' : `Mostrar ${pastCount} reuniones pasadas`}
              </button>
            )}

            <div className="mt-5 pt-4 border-t border-purple-900/30">
              {!isMeetingFormOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setMAttendees(members.map((m) => m.name));
                    setIsMeetingFormOpen(true);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-purple-900/30 hover:bg-purple-900/50 border border-purple-700/40 text-purple-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors min-h-[44px]"
                >
                  <CalendarPlus className="w-4 h-4 text-purple-400" />
                  <span>Agendar reunión</span>
                </button>
              ) : (
                <form onSubmit={handleMeetingSubmit} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={mType}
                      onChange={(e) => {
                        const t = e.target.value as MeetingType;
                        setMType(t);
                        setMDuration(DEFAULT_DURATION[t]);
                      }}
                      className="px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-white"
                      aria-label="Tipo de reunión"
                    >
                      {(Object.keys(MEETING_LABEL) as MeetingType[]).map((t) => (
                        <option key={t} value={t}>
                          {MEETING_LABEL[t]}
                        </option>
                      ))}
                    </select>
                    <input
                      value={mTitle}
                      onChange={(e) => setMTitle(e.target.value)}
                      placeholder={MEETING_LABEL[mType]}
                      aria-label="Título"
                      className="px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-white placeholder-slate-500"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="date"
                      required
                      value={mDate}
                      onChange={(e) => setMDate(e.target.value)}
                      aria-label="Fecha"
                      className="px-2 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-white [color-scheme:dark]"
                    />
                    <input
                      type="time"
                      required
                      value={mTime}
                      onChange={(e) => setMTime(e.target.value)}
                      aria-label="Hora"
                      className="px-2 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-white [color-scheme:dark]"
                    />
                    <select
                      value={mDuration}
                      onChange={(e) => setMDuration(Number(e.target.value))}
                      aria-label="Duración"
                      className="px-2 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-white"
                    >
                      {[15, 30, 45, 60, 90].map((d) => (
                        <option key={d} value={d}>
                          {d} min
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    value={mLink}
                    onChange={(e) => setMLink(e.target.value)}
                    placeholder="Enlace de Meet existente (opcional)"
                    aria-label="Enlace de Google Meet"
                    className="w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-white placeholder-slate-500"
                  />
                  <fieldset className="flex flex-wrap gap-1.5">
                    <legend className="text-[11px] text-slate-400 mb-1">Asistentes</legend>
                    {members.map((m) => {
                      const on = mAttendees.includes(m.name);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setMAttendees((prev) => (on ? prev.filter((n) => n !== m.name) : [...prev, m.name]))}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                            on ? 'bg-purple-900/50 border-purple-600/60 text-white' : 'bg-slate-900 border-slate-700/60 text-slate-400'
                          }`}
                        >
                          {m.name.split(' ')[0]}
                        </button>
                      );
                    })}
                  </fieldset>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setIsMeetingFormOpen(false)} className="px-3 py-2 text-slate-400 hover:text-white">
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={mAttendees.length === 0}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-semibold inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Agendar
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
