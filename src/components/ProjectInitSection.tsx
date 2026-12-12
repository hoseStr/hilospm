import React, { useEffect, useRef, useState } from 'react';
import { SAMPLE_AUDIO_NOTES } from '../data/initialData';
import { Task, TaskPriority, TeamMember, Sprint, ExtractionResult, ExtractedRequirement } from '../types';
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
} from 'lucide-react';
import { extractRequirements, blobToBase64, getAiStatus } from '../lib/api';
import { formatSeconds, prepareAudioForGemini } from '../lib/audio';

interface ProjectInitSectionProps {
  members: TeamMember[];
  sprints: Sprint[];
  activeSprintId: string;
  onImportTasksToKanban: (newTasks: Omit<Task, 'id' | 'createdAt'>[]) => void;
  onNavigateToKanban: () => void;
}

const MAX_RECORDING_SECONDS = 5 * 60;
const MAX_UPLOAD_BYTES = 18 * 1024 * 1024;

interface EditableRequirement extends ExtractedRequirement {
  selected: boolean;
  assigneeId: string;
  priority: TaskPriority;
}

/** Busca al miembro cuyo rol o tecnologías encajan mejor con el requerimiento. */
function guessAssignee(req: ExtractedRequirement, members: TeamMember[]): string {
  if (req.suggestedAssigneeId && members.some((m) => m.id === req.suggestedAssigneeId)) return req.suggestedAssigneeId;
  const needles = [req.suggestedRole, ...req.suggestedTech].map((t) => t.toLowerCase());
  let best = members[0]?.id ?? '';
  let bestScore = -1;
  for (const m of members) {
    const hay = [m.role, ...m.technologies.map((t) => t.name)].join(' ').toLowerCase();
    const score =
      needles.reduce((acc, n) => acc + n.split(/[\s/&,]+/).filter((w) => w.length > 2 && hay.includes(w)).length, 0) +
      Math.max(0, m.weeklyHours - m.assignedHours) / 100; // desempate: más horas libres
    if (score > bestScore) {
      best = m.id;
      bestScore = score;
    }
  }
  return best;
}

export const ProjectInitSection: React.FC<ProjectInitSectionProps> = ({
  members,
  sprints,
  activeSprintId,
  onImportTasksToKanban,
  onNavigateToKanban,
}) => {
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
  const [targetSprint, setTargetSprint] = useState(activeSprintId);
  const [importedCount, setImportedCount] = useState(0);

  useEffect(() => {
    getAiStatus().then((s) => setAiEnabled(s.ai));
  }, []);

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

      const data = await extractRequirements(input, members);
      if (data.transcript && audio) setTranscript(data.transcript);
      const { requirements: reqs, ...meta } = data;
      setResult(meta);
      setRequirements(
        reqs.map((r) => ({
          ...r,
          selected: true,
          assigneeId: guessAssignee(r, members),
          priority: r.priority ?? 'media',
        }))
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

  const handleImport = () => {
    if (selected.length === 0) return;
    onImportTasksToKanban(
      selected.map((req) => ({
        title: req.title,
        description: `${req.userStory}\n\nCriterios de aceptación:\n- ${req.acceptanceCriteria.join('\n- ')}`,
        status: 'backlog',
        sprintId: targetSprint,
        storyPoints: req.suggestedPoints,
        priority: req.priority,
        assigneeId: req.assigneeId,
        tags: [...req.suggestedTech.slice(0, 3), 'Requerimiento'],
      }))
    );
    setImportedCount(selected.length);
    setRequirements((prev) => prev.map((r) => ({ ...r, selected: false })));
  };

  const canUseAudio = aiEnabled !== false;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">Inicialización de proyectos</span>
          <span className="text-xs text-slate-500">·</span>
          <span className="text-xs text-slate-400">Levantamiento de requerimientos</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">De audios y transcripciones al backlog</h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
          Graba o sube la nota de voz del cliente, o pega la transcripción. La IA la convierte en historias de usuario con criterios de
          aceptación; revisas, ajustas y las mandas al tablero.
        </p>
      </div>

      {aiEnabled === false && (
        <div className="mb-6 p-3.5 rounded-xl border border-amber-800/40 bg-amber-950/30 text-amber-200 text-xs flex gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            El servidor no tiene <code className="font-mono">GEMINI_API_KEY</code>. Se mostrarán plantillas de ejemplo en vez de un
            análisis real, y el audio no se puede procesar. Configura la clave en el panel Secrets de AI Studio o en{' '}
            <code className="font-mono">.env.local</code>.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Entrada */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 shadow-xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
              <FileAudio className="w-4 h-4 text-purple-400" /> 1. Audio o transcripción
            </h3>

            <div className="grid grid-cols-2 gap-2 mb-4">
              <button
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                disabled={!canUseAudio || isAnalyzing}
                className={`flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold border transition-colors min-h-[48px] disabled:opacity-40 ${
                  isRecording
                    ? 'bg-rose-600 border-rose-500 text-white glow-voice-active'
                    : 'bg-slate-900 border-purple-900/50 text-slate-200 hover:border-purple-600/60'
                }`}
              >
                {isRecording ? <Square className="w-4 h-4 fill-white" /> : <Mic className="w-4 h-4 text-purple-400" />}
                {isRecording ? `Detener · ${formatSeconds(recordingSeconds)}` : 'Grabar nota'}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!canUseAudio || isRecording || isAnalyzing}
                className="flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold border bg-slate-900 border-purple-900/50 text-slate-200 hover:border-purple-600/60 min-h-[48px] disabled:opacity-40"
              >
                <Upload className="w-4 h-4 text-purple-400" /> Subir audio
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
              <div className="mb-4 p-3 rounded-xl bg-slate-950/70 border border-purple-800/40">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs text-white font-medium truncate">{audio.name}</span>
                  <button onClick={() => setAudio(null)} aria-label="Quitar audio" className="text-slate-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <audio controls src={audio.url} className="w-full h-9" />
                <p className="text-[11px] text-slate-500 mt-2">Se analizará este audio. Quítalo para usar el texto de abajo.</p>
              </div>
            )}

            <span className="text-[11px] text-slate-400 block mb-2">O usa una transcripción de ejemplo:</span>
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
                      ? 'bg-purple-950/50 border-purple-600/60 text-white'
                      : 'bg-slate-950/50 border-purple-900/30 text-slate-300 hover:border-purple-700/50'
                  }`}
                >
                  {sample.title}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="transcript" className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Transcripción
              </label>
              <button
                type="button"
                onClick={() => {
                  setTranscript('');
                  setSelectedSampleId(null);
                  resetResult();
                }}
                className="text-[11px] text-slate-500 hover:text-white inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Limpiar
              </button>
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
              className="w-full px-3.5 py-3 bg-slate-900/90 border border-purple-900/40 rounded-xl text-xs text-slate-200 placeholder-slate-500 leading-relaxed focus:outline-none focus:ring-1 focus:ring-purple-500"
            />

            {error && (
              <p className="mt-3 text-xs text-amber-300 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing || isRecording || (!audio && !transcript.trim())}
              className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 min-h-[48px]"
            >
              {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {isAnalyzing ? (audio ? 'Transcribiendo y analizando...' : 'Analizando...') : 'Extraer requerimientos'}
            </button>
          </div>
        </div>

        {/* Resultado */}
        <div className="lg:col-span-7">
          <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 sm:p-6 shadow-xl min-h-[400px]">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
              <Layers className="w-4 h-4 text-purple-400" /> 2. Revisa y envía al tablero
            </h3>

            {!result && !isAnalyzing && (
              <div className="h-72 border border-dashed border-purple-900/40 rounded-xl flex flex-col items-center justify-center text-center p-6">
                <Cpu className="w-8 h-8 text-purple-500/60 mb-3" />
                <p className="text-xs text-slate-400 max-w-xs">
                  Aquí aparecerán las historias de usuario. Podrás desmarcar las que no quieras y cambiar puntos, prioridad o responsable.
                </p>
              </div>
            )}

            {isAnalyzing && (
              <div className="space-y-3 animate-pulse">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-slate-900/70 border border-purple-900/30" />
                ))}
              </div>
            )}

            {result && (
              <>
                <div className="mb-4 p-4 rounded-xl bg-purple-950/30 border border-purple-800/40">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-sm font-bold text-white">{result.projectTitle}</h4>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                        result.source === 'ia'
                          ? 'text-emerald-300 border-emerald-800/50 bg-emerald-950/40'
                          : 'text-amber-300 border-amber-800/50 bg-amber-950/40'
                      }`}
                    >
                      {result.source === 'ia' ? 'Gemini' : 'Plantilla de ejemplo'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{result.summary}</p>
                  {result.techStack.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {result.techStack.map((t) => (
                        <span key={t} className="text-[10px] text-purple-200 bg-purple-900/40 border border-purple-700/40 px-2 py-0.5 rounded">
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
                        req.selected ? 'bg-slate-950/70 border-purple-700/50' : 'bg-slate-950/30 border-purple-900/30 opacity-60'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={req.selected}
                          onChange={(e) => updateReq(req.id, { selected: e.target.checked })}
                          className="mt-1 accent-purple-500 w-4 h-4"
                        />
                        <div className="flex-1 min-w-0">
                          <h5 className="text-xs sm:text-sm font-semibold text-white">{req.title}</h5>
                          <p className="text-xs text-slate-400 mt-1 italic">{req.userStory}</p>
                        </div>
                      </label>
                      <ul className="mt-2 ml-7 space-y-1">
                        {req.acceptanceCriteria.map((c, i) => (
                          <li key={i} className="text-[11px] text-slate-300 flex gap-1.5">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500 mt-0.5 shrink-0" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 ml-7 grid grid-cols-3 gap-2">
                        <select
                          value={req.suggestedPoints}
                          onChange={(e) => updateReq(req.id, { suggestedPoints: Number(e.target.value) })}
                          aria-label="Story points"
                          className="px-2 py-1.5 bg-slate-900 border border-purple-900/40 rounded-lg text-[11px] text-white"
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
                          className="px-2 py-1.5 bg-slate-900 border border-purple-900/40 rounded-lg text-[11px] text-white"
                        >
                          {(['baja', 'media', 'alta', 'urgente'] as TaskPriority[]).map((p) => (
                            <option key={p} value={p}>
                              {p.charAt(0).toUpperCase() + p.slice(1)}
                            </option>
                          ))}
                        </select>
                        <select
                          value={req.assigneeId}
                          onChange={(e) => updateReq(req.id, { assigneeId: e.target.value })}
                          aria-label="Responsable"
                          className="px-2 py-1.5 bg-slate-900 border border-purple-900/40 rounded-lg text-[11px] text-white"
                        >
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name.split(' ')[0]} ({Math.max(0, m.weeklyHours - m.assignedHours)}h libres)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-4 border-t border-purple-900/30">
                  <select
                    value={targetSprint}
                    onChange={(e) => setTargetSprint(e.target.value)}
                    aria-label="Sprint de destino"
                    className="px-3 py-2.5 bg-slate-900 border border-purple-900/40 rounded-xl text-xs text-white sm:flex-1"
                  >
                    {sprints
                      .filter((s) => s.status !== 'completed')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleImport}
                    disabled={selected.length === 0}
                    className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 min-h-[44px]"
                  >
                    <Kanban className="w-4 h-4" />
                    Importar {selected.length} ({selectedPoints} pts)
                  </button>
                </div>

                {importedCount > 0 && (
                  <div className="mt-4 p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 text-xs flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" /> {importedCount} tareas añadidas al backlog.
                    </span>
                    <button onClick={onNavigateToKanban} className="font-semibold underline underline-offset-2 hover:text-white">
                      Ver tablero
                    </button>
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
