import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Task, TaskStatus, TeamMember, ScheduledMeeting, VoiceCommandLog, VoiceAction, MeetingInput } from '../types';
import { DEFAULT_DURATION, MEETING_LABEL, MEETING_TITLE } from '../lib/meetings';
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
  Loader2,
} from 'lucide-react';
import { interpretCommand } from '../lib/api';
import { formatMeetingRange, formatTimestamp } from '../lib/dates';

interface VoiceAgentSectionProps {
  tasks: Task[];
  members: TeamMember[];
  meetings: ScheduledMeeting[];
  voiceLogs: VoiceCommandLog[];
  activeSprintId: string;
  onUpdateTaskStatus: (taskId: string, newStatus: TaskStatus) => void;
  onAssignTask: (taskId: string, memberId: string) => void;
  onCreateTask: (newTask: Omit<Task, 'id' | 'createdAt'>) => void;
  onAddMeeting: (meeting: MeetingInput) => void;
  onOpenMeetings: () => void;
  /** Las reuniones dictadas se crean en Google Calendar si está conectado. */
  calendarConnected: boolean;
  onAddVoiceLog: (log: VoiceCommandLog) => void;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  backlog: 'Por hacer',
  in_progress: 'En progreso',
  review: 'En revisión',
  done: 'Completado',
};

const QUICK_COMMANDS = [
  'Asignar "Migrar base de datos" a Mateo',
  'Marcar "Configurar pipeline CI/CD" como completada',
  'Mover "Componente de entrada por voz" a En Revisión',
  'Agendar retrospectiva para el viernes a las 4 pm',
  'Agendar levantamiento con el cliente el jueves a las 10',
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
  onOpenMeetings,
  calendarConnected,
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
        const meeting: MeetingInput = {
          title: m.title || MEETING_TITLE[type],
          type,
          startISO: start.toISOString(),
          durationMinutes: m.durationMinutes || DEFAULT_DURATION[type],
          attendeeIds: currentMembers.map((x) => x.id),
          guestEmails: [],
          agenda: '',
          useCalendar: calendarConnected,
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

  const upcoming = [...meetings]
    .filter((m) => Date.parse(m.startISO) + m.durationMinutes * 60000 >= Date.now())
    .sort((a, b) => a.startISO.localeCompare(b.startISO));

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
                <h3 className="text-sm font-bold text-white">Próximas reuniones</h3>
              </div>
              <span className="text-xs text-purple-400 font-mono tabular-nums">{upcoming.length}</span>
            </div>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Prueba: <span className="font-mono text-slate-300">"Agendar levantamiento con el cliente el jueves a las 10"</span>.
              {calendarConnected
                ? ' Se crea en tu Google Calendar con enlace de Meet.'
                : ' Conecta tu Google Calendar en Reuniones para crearlas con enlace de Meet.'}
            </p>
            {upcoming.length === 0 && <p className="text-xs text-slate-500 mb-3">No hay reuniones próximas.</p>}
            <ul className="space-y-2">
              {upcoming.slice(0, 4).map((m) => (
                <li key={m.id} className="bg-slate-950/70 border border-purple-900/30 rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-purple-400 font-semibold">{MEETING_LABEL[m.type]}</span>
                    {m.meetLink && (
                      <a href={m.meetLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-purple-300 hover:text-white">
                        <Video className="w-3 h-3" /> Meet
                      </a>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-white truncate">{m.title}</p>
                  <p className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    <Clock className="w-3 h-3 text-purple-400" />
                    {formatMeetingRange(m.startISO, m.durationMinutes)}
                  </p>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onOpenMeetings}
              className="mt-4 w-full py-2.5 px-3 rounded-xl bg-purple-900/30 hover:bg-purple-900/50 border border-purple-700/40 text-purple-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <CalendarPlus className="w-4 h-4 text-purple-400" /> Ver y agendar reuniones
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
