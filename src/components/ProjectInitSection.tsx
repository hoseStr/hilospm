import React, { useEffect, useRef, useState } from 'react';
import { SAMPLE_AUDIO_NOTES } from '../data/initialData';
import { Area, Task, TaskPriority, TeamMember, Sprint, ExtractionResult, ExtractedRequirement, ScheduledMeeting } from '../types';
import {
  FileAudio,
  Mic,
  Square,
  Upload,
  Sparkles,
  CheckCircle2,
  Layers,
  Kanban,
  RotateCcw,
  Cpu,
  FileText,
  AlertTriangle,
  Loader2,
  X,
  CalendarDays,
  Save,
  CalendarRange,
} from 'lucide-react';
import { extractRequirements, blobToBase64, getAiStatus } from '../lib/api';
import { formatSeconds, prepareAudioForGemini } from '../lib/audio';
import { AREAS, AREA_STYLE, HOURS_PER_POINT, pickAssignee } from '../lib/planning';
import { formatMeetingRange } from '../lib/dates';

interface ProjectInitSectionProps {
  members: TeamMember[];
  sprints: Sprint[];
  meetings: ScheduledMeeting[];
  project: { name: string; description: string };
  /** Reunión elegida desde la vista Reuniones ("Generar backlog"). */
  initialMeetingId: string | null;
  isLeader: boolean;
  onImportTasksToKanban: (newTasks: Omit<Task, 'id' | 'createdAt'>[]) => Promise<boolean>;
  onSaveMeetingNotes: (meetingId: string, notes: string) => Promise<boolean>;
  onNavigateToKanban: () => void;
  onOpenPlanning: () => void;
}

const MAX_RECORDING_SECONDS = 5 * 60;
const MAX_UPLOAD_BYTES = 18 * 1024 * 1024;

interface EditableRequirement extends ExtractedRequirement {
  selected: boolean;
  assigneeId: string;
  /** Por qué se sugirió ese responsable. */
  reason: string;
  priority: TaskPriority;
}

/** Responsable sugerido por rol, teniendo en cuenta la carga que ya tiene cada persona esta semana. */
function suggestAssignee(req: Pick<ExtractedRequirement, 'area' | 'tags' | 'suggestedPoints'>, members: TeamMember[]) {
  const load = new Map(members.map((m) => [m.id, m.assignedHours / HOURS_PER_POINT]));
  const capacity = new Map(members.map((m) => [m.id, m.weeklyHours / HOURS_PER_POINT]));
  return pickAssignee({ area: req.area, tags: req.tags, storyPoints: req.suggestedPoints }, members, load, capacity);
}

/** Quita marcas de tiempo y numeración de los subtítulos .vtt/.srt para dejar solo el texto. */
function cleanTranscriptFile(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((l) => !/^(WEBVTT|NOTE\b)|-->|^\d+$/.test(l.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const ProjectInitSection: React.FC<ProjectInitSectionProps> = ({
  members,
  sprints,
  meetings,
  project,
  initialMeetingId,
  isLeader,
  onImportTasksToKanban,
  onSaveMeetingNotes,
  onNavigateToKanban,
  onOpenPlanning,
}) => {
  const backlogSprintId = sprints.find((s) => s.isBacklog)?.id ?? sprints.find((s) => s.status !== 'completed')?.id ?? '';
  const sourceMeetings = [...meetings]
    .filter((m) => m.type === 'requirements' || m.notes)
    .sort((a, b) => b.startISO.localeCompare(a.startISO));
  const [sourceMeetingId, setSourceMeetingId] = useState('');
  const sourceMeeting = meetings.find((m) => m.id === sourceMeetingId);
  const textFileRef = useRef<HTMLInputElement>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(SAMPLE_AUDIO_NOTES[0].id);
  const [transcript, setTranscript] = useState(SAMPLE_AUDIO_NOTES[0].transcript);
  const [audio, setAudio] = useState<{ blob: Blob; name: string; url: string } | null>(null);
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Omit<ExtractionResult, 'requirements'> | null>(null);
  const [requirements, setRequirements] = useState<EditableRequirement[]>([]);
  const [targetSprint, setTargetSprint] = useState(backlogSprintId);
  const [importedCount, setImportedCount] = useState(0);

  useEffect(() => {
    getAiStatus().then((s) => setAiEnabled(s.ai));
  }, []);

  const chooseMeeting = (id: string) => {
    setSourceMeetingId(id);
    const m = meetings.find((x) => x.id === id);
    if (m) {
      setTranscript(m.notes);
      setSelectedSampleId(null);
      setAudio(null);
    }
    resetResult();
  };

  // Al llegar desde "Generar backlog" en una reunión.
  useEffect(() => {
    if (initialMeetingId && meetings.some((m) => m.id === initialMeetingId)) chooseMeeting(initialMeetingId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMeetingId]);

  const handleTextFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setError('El archivo de texto es demasiado grande (máximo 2 MB).');
    const text = cleanTranscriptFile(await file.text());
    setTranscript(text.slice(0, 50000));
    setSelectedSampleId(null);
    setAudio(null);
    resetResult();
  };

  const saveNotesToMeeting = async () => {
    if (!sourceMeeting) return;
    setSavingNotes(true);
    await onSaveMeetingNotes(sourceMeeting.id, transcript);
    setSavingNotes(false);
  };

  // Liberar el micrófono y la URL del audio al salir.
  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current);
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    },
    []
  );
  useEffect(() => () => {
    if (audio) URL.revokeObjectURL(audio.url);
  }, [audio]);

  const resetResult = () => {
    setResult(null);
    setRequirements([]);
    setImportedCount(0);
    setError(null);
  };

  const setAudioBlob = (blob: Blob, name: string) => {
    setAudio({ blob, name, url: URL.createObjectURL(blob) });
    setSelectedSampleId(null);
    resetResult();
  };

  /* ------------------------------ Grabación ------------------------------ */

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    setIsRecording(false);
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Este navegador no permite grabar audio. Sube un archivo o pega la transcripción.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) setAudioBlob(blob, `Grabación ${new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`);
      };
      recorderRef.current = recorder;
      recorder.start(1000);
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => {
          if (s + 1 >= MAX_RECORDING_SECONDS) stopRecording();
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      setError(
        name === 'NotAllowedError'
          ? 'No hay permiso para usar el micrófono. Actívalo en el navegador y vuelve a intentarlo.'
          : 'No se pudo acceder al micrófono.'
      );
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|flac|aac|webm|aiff?)$/i.test(file.name)) {
      setError('El archivo no parece ser de audio.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES * 3) {
      setError('El archivo es demasiado grande. Usa audios de menos de 15 minutos.');
      return;
    }
    setAudioBlob(file, file.name);
  };

  /* ------------------------------- Análisis ------------------------------ */

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    resetResult();
    try {
      let input: Parameters<typeof extractRequirements>[0];
      if (audio && aiEnabled) {
        const prepared = await prepareAudioForGemini(audio.blob);
        if (prepared.size > MAX_UPLOAD_BYTES) {
          throw new Error('El audio convertido supera los 18 MB. Recórtalo a menos de 9 minutos.');
        }
        input = { audio: { data: await blobToBase64(prepared), mimeType: prepared.type } };
      } else {
        if (!transcript.trim()) throw new Error('Escribe o pega una transcripción.');
        input = { transcript };
      }

      const data = await extractRequirements(input, project);
      if (data.transcript && audio) setTranscript(data.transcript);
      const { requirements: reqs, ...meta } = data;
      setResult(meta);
      setRequirements(
        reqs.map((r) => {
          const pick = suggestAssignee(r, members);
          return { ...r, selected: true, assigneeId: pick.id, reason: pick.reason, priority: r.priority ?? 'media' };
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo analizar el contenido.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const updateReq = (id: string, patch: Partial<EditableRequirement>) =>
    setRequirements((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const selected = requirements.filter((r) => r.selected);
  const selectedPoints = selected.reduce((acc, r) => acc + r.suggestedPoints, 0);

  const handleImport = async () => {
    if (selected.length === 0) return;
    const ok = await onImportTasksToKanban(
      selected.map((req) => ({
        title: req.title,
        description: req.userStory,
        status: 'backlog',
        sprintId: targetSprint,
        storyPoints: req.suggestedPoints,
        priority: req.priority,
        assigneeId: req.assigneeId,
        tags: req.tags.slice(0, 4),
        area: req.area,
        acceptanceCriteria: req.acceptanceCriteria,
        definitionOfDone: req.definitionOfDone.map((text) => ({ text, done: false })),
        sourceMeetingId: sourceMeeting?.id ?? '',
      }))
    );
    if (!ok) return;
    setImportedCount(selected.length);
    setRequirements((prev) => prev.map((r) => ({ ...r, selected: false })));
  };

  const changeArea = (req: EditableRequirement, area: Area | '') => {
    const pick = suggestAssignee({ ...req, area }, members);
    updateReq(req.id, { area, assigneeId: pick.id, reason: pick.reason });
  };

  const canUseAudio = aiEnabled !== false;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold text-brand-ink uppercase tracking-wider">Inicialización de proyectos</span>
          <span className="text-xs text-ink-4">·</span>
          <span className="text-xs text-ink-3">Levantamiento de requerimientos</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">De audios y transcripciones al backlog</h1>
        <p className="text-xs sm:text-sm text-ink-3 mt-1 max-w-2xl">
          Elige la reunión de levantamiento con su transcripción de Meet, sube el audio o pega las notas. La IA redacta las historias de
          usuario con criterios de aceptación, Definición de Listo y área técnica; las revisas, apruebas el backlog y lo planificas en
          sprints con asignación por rol.
        </p>
      </div>

      {aiEnabled === false && (
        <div className="mb-6 p-3.5 rounded-xl border border-warning-line bg-warning-soft text-warning text-xs flex gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            El servidor no tiene <code className="tabular-nums">GEMINI_API_KEY</code>. Se mostrarán plantillas de ejemplo en vez de un
            análisis real, y el audio no se puede procesar. Configura la clave en el panel Secrets de AI Studio o en{' '}
            <code className="tabular-nums">.env.local</code>.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Entrada */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-surface border border-line rounded-xl p-5 shadow-card">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2 mb-3">
              <FileAudio className="w-4 h-4 text-brand-ink" /> 1. Reunión, audio o transcripción
            </h3>

            <label className="block mb-4">
              <span className="text-[11px] text-ink-3 flex items-center gap-1.5 mb-1.5">
                <CalendarDays className="w-3.5 h-3.5" /> Reunión de levantamiento (opcional)
              </span>
              <select
                value={sourceMeetingId}
                onChange={(e) => (e.target.value ? chooseMeeting(e.target.value) : setSourceMeetingId(''))}
                className="w-full px-3 py-2.5 bg-surface-2 border border-line rounded-xl text-xs text-ink"
              >
                <option value="">Ninguna: nota suelta o audio</option>
                {sourceMeetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} · {formatMeetingRange(m.startISO, m.durationMinutes)}
                    {m.notes ? ' · con notas' : ''}
                  </option>
                ))}
              </select>
              {sourceMeeting && !sourceMeeting.notes && (
                <span className="block text-[11px] text-ink-4 mt-1.5">
                  Esta reunión aún no tiene notas. Pega abajo la transcripción de Meet (o cárgala como archivo) y guárdala en la reunión.
                </span>
              )}
              {sourceMeeting && (
                <span className="block text-[11px] text-ink-4 mt-1.5">Las historias quedarán enlazadas a esta reunión.</span>
              )}
            </label>

            <div className="grid grid-cols-2 gap-2 mb-4">
              <button
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                disabled={!canUseAudio || isAnalyzing}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold border transition-colors min-h-[48px] disabled:opacity-40 ${
                  isRecording
                    ? 'bg-danger-solid border-danger-solid text-ink glow-voice-active'
                    : 'bg-surface-2 border-line text-ink hover:border-brand'
                }`}
              >
                {isRecording ? <Square className="w-4 h-4 fill-white" /> : <Mic className="w-4 h-4 text-brand-ink" />}
                {isRecording ? `Detener · ${formatSeconds(recordingSeconds)}` : 'Grabar nota'}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!canUseAudio || isRecording || isAnalyzing}
                className="flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold border bg-surface-2 border-line text-ink hover:border-brand min-h-[48px] disabled:opacity-40"
              >
                <Upload className="w-4 h-4 text-brand-ink" /> Subir audio
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.m4a,.mp3,.wav,.ogg,.flac,.aac,.webm"
                className="hidden"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {audio && (
              <div className="mb-4 p-3 rounded-xl bg-surface-2 border border-brand-line">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs text-ink font-medium truncate">{audio.name}</span>
                  <button onClick={() => setAudio(null)} aria-label="Quitar audio" className="text-ink-3 hover:text-ink">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <audio controls src={audio.url} className="w-full h-9" />
                <p className="text-[11px] text-ink-4 mt-2">Se analizará este audio. Quítalo para usar el texto de abajo.</p>
              </div>
            )}

            <span className="text-[11px] text-ink-3 block mb-2">O usa una transcripción de ejemplo:</span>
            <div className="space-y-2 mb-4">
              {SAMPLE_AUDIO_NOTES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    setSelectedSampleId(sample.id);
                    setTranscript(sample.transcript);
                    setAudio(null);
                    resetResult();
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border text-[11px] transition-colors ${
                    selectedSampleId === sample.id
                      ? 'bg-brand-soft border-brand text-ink'
                      : 'bg-surface-2 border-line text-ink-2 hover:border-brand-line'
                  }`}
                >
                  {sample.title}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="transcript" className="text-[11px] text-ink-3 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Transcripción
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => textFileRef.current?.click()}
                  title="Transcripción de Meet exportada como .txt, o subtítulos .vtt/.srt"
                  className="text-[11px] text-ink-3 hover:text-ink inline-flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" /> Cargar archivo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTranscript('');
                    setSelectedSampleId(null);
                    resetResult();
                  }}
                  className="text-[11px] text-ink-4 hover:text-ink inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Limpiar
                </button>
              </div>
              <input
                ref={textFileRef}
                type="file"
                accept=".txt,.vtt,.srt,.md,text/plain"
                className="hidden"
                aria-label="Archivo de transcripción"
                onChange={(e) => {
                  handleTextFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
            <textarea
              id="transcript"
              rows={7}
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                setSelectedSampleId(null);
              }}
              placeholder="Pega aquí la transcripción de la reunión o el mensaje del cliente..."
              className="w-full px-3.5 py-3 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 leading-relaxed focus:outline-none focus:ring-1 focus:ring-brand"
            />
            {sourceMeeting && transcript.trim() && transcript.trim() !== sourceMeeting.notes && (
              <button
                type="button"
                onClick={saveNotesToMeeting}
                disabled={savingNotes}
                className="mt-2 text-[11px] text-brand-ink hover:text-ink inline-flex items-center gap-1 disabled:opacity-50"
              >
                {savingNotes ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} Guardar como notas de «
                {sourceMeeting.title}»
              </button>
            )}

            {error && (
              <p className="mt-3 text-xs text-warning flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing || isRecording || (!audio && !transcript.trim())}
              className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-50 min-h-[48px]"
            >
              {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {isAnalyzing ? (audio ? 'Transcribiendo y analizando...' : 'Analizando...') : 'Extraer requerimientos'}
            </button>
          </div>
        </div>

        {/* Resultado */}
        <div className="lg:col-span-7">
          <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 shadow-card min-h-[400px]">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2 mb-4">
              <Layers className="w-4 h-4 text-brand-ink" /> 2. Revisa y envía al tablero
            </h3>

            {!result && !isAnalyzing && (
              <div className="h-72 border border-dashed border-line rounded-xl flex flex-col items-center justify-center text-center p-6">
                <Cpu className="w-8 h-8 text-brand-ink mb-3" />
                <p className="text-xs text-ink-3 max-w-xs">
                  Aquí aparecerán las historias de usuario. Podrás desmarcar las que no quieras y cambiar puntos, prioridad o responsable.
                </p>
              </div>
            )}

            {isAnalyzing && (
              <div className="space-y-3 animate-pulse">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-surface-2 border border-line" />
                ))}
              </div>
            )}

            {result && (
              <>
                <div className="mb-4 p-4 rounded-xl bg-brand-soft border border-brand-line">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-sm font-bold text-ink">{result.projectTitle}</h4>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                        result.source === 'ia'
                          ? 'text-success border-success-line bg-success-soft'
                          : 'text-warning border-warning-line bg-warning-soft'
                      }`}
                    >
                      {result.source === 'ia' ? 'Gemini' : 'Plantilla de ejemplo'}
                    </span>
                  </div>
                  <p className="text-xs text-ink-2 leading-relaxed">{result.summary}</p>
                  {result.techStack.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {result.techStack.map((t) => (
                        <span key={t} className="text-[10px] text-brand-ink bg-brand-soft border border-brand-line px-2 py-0.5 rounded">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 mb-5">
                  {requirements.map((req) => (
                    <div
                      key={req.id}
                      className={`rounded-xl border p-4 transition-colors ${
                        req.selected ? 'bg-surface-2 border-brand-line' : 'bg-surface-2 border-line opacity-60'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={req.selected}
                          onChange={(e) => updateReq(req.id, { selected: e.target.checked })}
                          className="mt-1 accent-brand w-4 h-4"
                        />
                        <div className="flex-1 min-w-0">
                          <h5 className="text-xs sm:text-sm font-semibold text-ink">{req.title}</h5>
                          <p className="text-xs text-ink-3 mt-1 italic">{req.userStory}</p>
                        </div>
                      </label>
                      <div className="mt-2 ml-7 flex flex-wrap items-center gap-1.5">
                        <select
                          value={req.area}
                          onChange={(e) => changeArea(req, e.target.value as Area | '')}
                          aria-label="Área técnica"
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            req.area ? AREA_STYLE[req.area] : 'text-ink-2 bg-surface-2 border-line'
                          }`}
                        >
                          <option value="">Sin área</option>
                          {AREAS.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                        {req.tags.map((t) => (
                          <span key={t} className="text-[10px] text-brand-ink bg-brand-soft border border-brand-line px-1.5 py-0.5 rounded">
                            {t}
                          </span>
                        ))}
                      </div>
                      <div className="mt-3 ml-7 grid sm:grid-cols-2 gap-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-ink-4 font-semibold mb-1">Criterios de aceptación</p>
                          <ul className="space-y-1">
                            {req.acceptanceCriteria.map((c, i) => (
                              <li key={i} className="text-[11px] text-ink-2 flex gap-1.5">
                                <CheckCircle2 className="w-3 h-3 text-success mt-0.5 shrink-0" />
                                <span>{c}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-ink-4 font-semibold mb-1">Definición de Listo</p>
                          <ul className="space-y-1">
                            {req.definitionOfDone.map((c, i) => (
                              <li key={i} className="text-[11px] text-ink-2 flex gap-1.5">
                                <span className="w-3 h-3 mt-0.5 shrink-0 rounded-sm border border-line-strong" />
                                <span>{c}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      <div className="mt-3 ml-7 grid grid-cols-3 gap-2">
                        <select
                          value={req.suggestedPoints}
                          onChange={(e) => updateReq(req.id, { suggestedPoints: Number(e.target.value) })}
                          aria-label="Story points"
                          className="px-2 py-1.5 bg-surface-2 border border-line rounded-lg text-[11px] text-ink"
                        >
                          {[1, 2, 3, 5, 8, 13].map((p) => (
                            <option key={p} value={p}>
                              {p} pts
                            </option>
                          ))}
                        </select>
                        <select
                          value={req.priority}
                          onChange={(e) => updateReq(req.id, { priority: e.target.value as TaskPriority })}
                          aria-label="Prioridad"
                          className="px-2 py-1.5 bg-surface-2 border border-line rounded-lg text-[11px] text-ink"
                        >
                          {(['baja', 'media', 'alta', 'urgente'] as TaskPriority[]).map((p) => (
                            <option key={p} value={p}>
                              {p.charAt(0).toUpperCase() + p.slice(1)}
                            </option>
                          ))}
                        </select>
                        <select
                          value={req.assigneeId}
                          onChange={(e) => updateReq(req.id, { assigneeId: e.target.value, reason: e.target.value ? 'elegido a mano' : '' })}
                          aria-label="Responsable"
                          className="px-2 py-1.5 bg-surface-2 border border-line rounded-lg text-[11px] text-ink"
                        >
                          <option value="">Sin asignar</option>
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name.split(' ')[0]} · {m.role}
                            </option>
                          ))}
                        </select>
                      </div>
                      {req.assigneeId && req.reason && (
                        <p className="mt-1.5 ml-7 text-[10px] text-ink-4 text-right">Sugerido: {req.reason}</p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-4 border-t border-line">
                  <select
                    value={targetSprint}
                    onChange={(e) => setTargetSprint(e.target.value)}
                    aria-label="Sprint de destino"
                    className="px-3 py-2.5 bg-surface-2 border border-line rounded-xl text-xs text-ink sm:flex-1"
                  >
                    {sprints
                      .filter((s) => s.status !== 'completed')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.isBacklog ? 'Backlog del producto (aprobar y planificar después)' : s.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleImport}
                    disabled={selected.length === 0}
                    className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-40 min-h-[44px]"
                  >
                    <Kanban className="w-4 h-4" />
                    {targetSprint === backlogSprintId ? 'Aprobar' : 'Importar'} {selected.length} ({selectedPoints} pts)
                  </button>
                </div>

                {importedCount > 0 && (
                  <div className="mt-4 p-3 rounded-xl bg-success-soft border border-success-line text-success text-xs flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" /> {importedCount} historias añadidas
                      {targetSprint === backlogSprintId ? ' al backlog del producto.' : ' al sprint.'}
                    </span>
                    <span className="flex items-center gap-3">
                      {isLeader && targetSprint === backlogSprintId && (
                        <button
                          onClick={onOpenPlanning}
                          className="inline-flex items-center gap-1 font-semibold text-on-brand bg-success-solid hover:bg-success-solid px-2.5 py-1 rounded-lg"
                        >
                          <CalendarRange className="w-3.5 h-3.5" /> Planificar sprints
                        </button>
                      )}
                      <button onClick={onNavigateToKanban} className="font-semibold underline underline-offset-2 hover:text-ink">
                        Ver tablero
                      </button>
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
