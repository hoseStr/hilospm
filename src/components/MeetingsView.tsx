import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  Trash2,
  Unplug,
  Users,
  Video,
  NotebookPen,
  Sparkles,
  FileText,
} from 'lucide-react';
import type { MeetingInput, MeetingType, MemberAvailability, Minutes, ScheduledMeeting, TeamMember, User } from '../types';
import { MinutesPanel } from './MinutesPanel';
import { downloadIcs, formatMeetingRange, googleCalendarUrl, nextWorkday, toDateInput, toTimeInput, userTimeZone } from '../lib/dates';
import {
  DEFAULT_DURATION,
  MEETING_LABEL,
  MEETING_TITLE,
  MEETING_TYPES,
  WORKDAY,
  freeSlots,
  overlaps,
  parseEmails,
  type Interval,
} from '../lib/meetings';

interface MeetingsViewProps {
  meetings: ScheduledMeeting[];
  members: TeamMember[];
  user: User;
  isLeader: boolean;
  projectName: string;
  /** El servidor tiene Google configurado y la cuenta no es demo. */
  calendarAvailable: boolean;
  loadAvailability: (from: string, to: string) => Promise<MemberAvailability[]>;
  onCreate: (input: MeetingInput) => Promise<boolean>;
  onDelete: (meeting: ScheduledMeeting) => void;
  onSaveNotes: (meetingId: string, notes: string) => Promise<boolean>;
  /** Abre Inicializar con esta reunión como fuente del backlog. */
  onGenerateBacklog: (meetingId: string) => void;
  onGenerateMinutes: (meetingId: string) => Promise<boolean>;
  onSaveMinutes: (meetingId: string, minutes: Omit<Minutes, 'source' | 'generatedAt'>) => Promise<boolean>;
  onSendMinutes: (meetingId: string) => Promise<boolean>;
  onConnectCalendar: () => void;
  onDisconnectCalendar: () => Promise<void>;
}

const DURATIONS = [15, 30, 45, 60, 90, 120];
const HOURS = Array.from({ length: WORKDAY.endHour - WORKDAY.startHour + 1 }, (_, i) => WORKDAY.startHour + i);
const inputClass =
  'w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-ink text-xs placeholder:text-ink-4 focus:outline-none focus:border-brand';

const firstName = (name: string) => name.split(' ')[0];

/* ------------------------------------------------------------------------ */
/* Estado de la conexión con Google Calendar                                */
/* ------------------------------------------------------------------------ */

const CalendarConnection: React.FC<{
  user: User;
  members: TeamMember[];
  calendarAvailable: boolean;
  onConnect: () => void;
  onDisconnect: () => Promise<void>;
}> = ({ user, members, calendarAvailable, onConnect, onDisconnect }) => {
  const [busy, setBusy] = useState(false);
  const pending = members.filter((m) => !m.calendarConnected && m.id !== user.id);
  const connectedCount = members.filter((m) => m.calendarConnected).length;

  return (
    <div className="bg-surface border border-line rounded-xl p-5 shadow-card">
      <div className="flex flex-wrap items-start gap-4 justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              user.calendarConnected ? 'bg-success-soft text-success' : 'bg-surface-2 text-ink-3'
            }`}
          >
            {user.calendarConnected ? <CalendarCheck className="w-5 h-5" /> : <Calendar className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-ink">
              {user.calendarConnected ? 'Tu Google Calendar está conectado' : 'Conecta tu Google Calendar'}
            </h2>
            <p className="text-xs text-ink-3 mt-0.5 max-w-xl leading-relaxed">
              {user.calendarConnected
                ? 'Las reuniones que agendes se crean en tu calendario con enlace de Meet y Google envía las invitaciones. Tu equipo ve tus horas ocupadas, nunca el detalle de tus eventos.'
                : user.isDemo
                  ? 'En la demo las reuniones se guardan solo en HiloSPM. Entra con tu cuenta de Google para crearlas en Calendar con enlace de Meet.'
                  : calendarAvailable
                    ? 'Así podrás crear reuniones con Meet desde aquí y tu equipo sabrá cuándo estás ocupado (solo las horas, nunca el detalle de tus eventos).'
                    : 'El servidor no tiene configurado el acceso a Google, así que las reuniones se guardan solo en HiloSPM.'}
            </p>
          </div>
        </div>
        {user.calendarConnected ? (
          <button
            onClick={async () => {
              setBusy(true);
              await onDisconnect();
              setBusy(false);
            }}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-ink-3 hover:text-danger hover:bg-danger-soft disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unplug className="w-3.5 h-3.5" />} Desconectar
          </button>
        ) : (
          calendarAvailable && (
            <button
              onClick={onConnect}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 border border-[#dadce0] text-xs font-semibold hover:bg-slate-100"
            >
              <CalendarPlus className="w-4 h-4" /> Conectar Google Calendar
            </button>
          )
        )}
      </div>
      <div className="mt-4 pt-3 border-t border-line flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-3">
        <Users className="w-3.5 h-3.5 text-brand-ink" />
        <span>
          {connectedCount} de {members.length} personas del equipo con el calendario conectado
        </span>
        {pending.length > 0 && (
          <span className="text-ink-4">
            · Falta: {pending.map((m) => firstName(m.name)).join(', ')}
          </span>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------------ */
/* Tarjeta de reunión                                                       */
/* ------------------------------------------------------------------------ */

const MeetingCard: React.FC<{
  meeting: ScheduledMeeting;
  members: TeamMember[];
  canDelete: boolean;
  past: boolean;
  onDelete: () => void;
  onSaveNotes: (notes: string) => Promise<boolean>;
  onGenerateBacklog: () => void;
  canSendMinutes: boolean;
  onGenerateMinutes: () => Promise<boolean>;
  onSaveMinutes: (minutes: Omit<Minutes, 'source' | 'generatedAt'>) => Promise<boolean>;
  onSendMinutes: () => Promise<boolean>;
}> = ({ meeting, members, canDelete, past, onDelete, onSaveNotes, onGenerateBacklog, canSendMinutes, onGenerateMinutes, onSaveMinutes, onSendMinutes }) => {
  const [confirming, setConfirming] = useState(false);
  const [showMinutes, setShowMinutes] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notes, setNotes] = useState(meeting.notes);
  const [savingNotes, setSavingNotes] = useState(false);
  const attendees = meeting.attendeeIds.map((id) => members.find((m) => m.id === id)).filter((m): m is TeamMember => Boolean(m));
  const allEmails = [...attendees.map((a) => a.email), ...meeting.guestEmails];
  const details = [
    meeting.agenda,
    `Asistentes: ${[...attendees.map((a) => a.name), ...meeting.guestEmails].join(', ')}`,
    meeting.meetLink ? `Videollamada: ${meeting.meetLink}` : '',
    'Organizada con HiloSPM.',
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <article
      className={`bg-surface-2 border border-line rounded-xl p-4 hover:border-brand transition-colors ${
        past ? 'opacity-60 hover:opacity-100 focus-within:opacity-100' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span
              className={`text-[10px] uppercase tracking-wider font-semibold ${
                meeting.type === 'requirements' ? 'text-info' : 'text-brand-ink'
              }`}
            >
              {MEETING_LABEL[meeting.type]}
            </span>
            {meeting.onCalendar && (
              <span className="inline-flex items-center gap-1 text-[10px] text-success" title="Creada en Google Calendar">
                <CalendarCheck className="w-3 h-3" /> En Calendar
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold text-ink">{meeting.title}</h3>
          <p className="flex items-center gap-1.5 text-[11px] text-ink-3 mt-1 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-brand-ink" />
            {formatMeetingRange(meeting.startISO, meeting.durationMinutes)}
          </p>
        </div>
        {canDelete &&
          (confirming ? (
            <div className="flex items-center gap-1 shrink-0">
              <button onClick={() => setConfirming(false)} className="px-2 py-1 text-[11px] text-ink-3 hover:text-ink">
                No
              </button>
              <button
                onClick={onDelete}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-danger bg-danger-soft border border-danger-line hover:bg-danger-soft"
              >
                Sí, cancelar
              </button>
            </div>
          ) : (
            <button
              onClick={() => (meeting.onCalendar ? setConfirming(true) : onDelete())}
              title="Cancelar reunión"
              aria-label={`Cancelar ${meeting.title}`}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-4 hover:text-danger hover:bg-danger-soft shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          ))}
      </div>
      {confirming && (
        <p className="text-[11px] text-warning mt-2">Se cancelará en Google Calendar y se avisará a los invitados.</p>
      )}

      {meeting.agenda && <p className="text-xs text-ink-2 mt-2 leading-relaxed line-clamp-3">{meeting.agenda}</p>}

      <div className="flex flex-wrap items-center gap-1.5 mt-3">
        {attendees.map((a) => (
          <span key={a.id} className="text-[11px] px-2 py-0.5 rounded-md bg-surface-2 border border-line text-ink-2">
            {firstName(a.name)}
          </span>
        ))}
        {meeting.guestEmails.map((e) => (
          <span key={e} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-info-soft border border-info-line text-info">
            <Mail className="w-3 h-3" /> {e}
          </span>
        ))}
      </div>

      {editingNotes ? (
        <div className="mt-3 space-y-2">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={6}
            maxLength={50000}
            aria-label={`Notas de ${meeting.title}`}
            placeholder="Pega la transcripción de Meet (Documentos de Google → Transcripción) o escribe las notas de la reunión."
            className="w-full px-3 py-2 bg-surface-2 border border-line rounded-xl text-xs text-ink placeholder:text-ink-4 focus:outline-none focus:border-brand"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                setNotes(meeting.notes);
                setEditingNotes(false);
              }}
              className="px-3 py-1.5 text-[11px] text-ink-3 hover:text-ink"
            >
              Cancelar
            </button>
            <button
              disabled={savingNotes}
              onClick={async () => {
                setSavingNotes(true);
                const ok = await onSaveNotes(notes);
                setSavingNotes(false);
                if (ok) setEditingNotes(false);
              }}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-on-brand bg-brand hover:bg-brand-hover disabled:opacity-50"
            >
              Guardar notas
            </button>
          </div>
        </div>
      ) : (
        meeting.notes && (
          <p className="mt-3 text-[11px] text-ink-3 line-clamp-2 border-l-2 border-brand-line pl-2">
            <span className="text-ink-4">Notas: </span>
            {meeting.notes}
          </p>
        )
      )}

      <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-line">
        <span className="text-[11px] text-ink-4 mr-auto">{meeting.organizerName ? `Organiza ${meeting.organizerName}` : ''}</span>
        {!editingNotes && (
          <button
            onClick={() => {
              setNotes(meeting.notes);
              setEditingNotes(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-ink-2 bg-surface-2 border border-line rounded-lg hover:bg-surface-3"
          >
            <NotebookPen className="w-3 h-3" /> {meeting.notes ? 'Editar notas' : 'Añadir notas'}
          </button>
        )}
        {meeting.notes && (
          <button
            onClick={() => setShowMinutes((v) => !v)}
            aria-expanded={showMinutes}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border ${
              showMinutes ? 'text-ink bg-brand-soft border-brand' : 'text-brand-ink bg-brand-soft border-brand-line hover:bg-brand-soft'
            }`}
          >
            <FileText className="w-3 h-3" /> {meeting.minutes ? (meeting.minutesSentAt ? 'Acta enviada' : 'Ver acta') : 'Acta'}
          </button>
        )}
        {meeting.notes && (
          <button
            onClick={onGenerateBacklog}
            title="Convertir las notas en historias de usuario con IA"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-success bg-success-soft border border-success-line rounded-lg hover:bg-success-soft"
          >
            <Sparkles className="w-3 h-3" /> Generar backlog
          </button>
        )}
        {meeting.meetLink && (
          <a
            href={meeting.meetLink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-on-brand bg-brand rounded-lg hover:bg-brand-hover"
          >
            <Video className="w-3 h-3" /> Entrar a Meet
          </a>
        )}
        {meeting.onCalendar && meeting.calendarUrl ? (
          <a
            href={meeting.calendarUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-ink-2 bg-surface-2 border border-line rounded-lg hover:bg-surface-3"
          >
            <ExternalLink className="w-3 h-3" /> Ver en Calendar
          </a>
        ) : (
          !meeting.onCalendar && (
            <>
              <a
                href={googleCalendarUrl({
                  title: meeting.title,
                  startISO: meeting.startISO,
                  durationMinutes: meeting.durationMinutes,
                  details,
                  attendeesEmails: allEmails,
                })}
                target="_blank"
                rel="noreferrer"
                title="Abre Google Calendar con el evento precargado"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-brand-ink bg-brand-soft border border-brand-line rounded-lg hover:bg-brand-soft"
              >
                <CalendarPlus className="w-3 h-3" /> Añadir a Calendar
              </a>
              <button
                onClick={() =>
                  downloadIcs({
                    id: meeting.id,
                    title: meeting.title,
                    startISO: meeting.startISO,
                    durationMinutes: meeting.durationMinutes,
                    description: details,
                    attendees: [
                      ...attendees.map((a) => ({ name: a.name, email: a.email })),
                      ...meeting.guestEmails.map((e) => ({ name: e, email: e })),
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-ink-2 bg-surface-2 border border-line rounded-lg hover:bg-surface-3"
              >
                <Download className="w-3 h-3" /> .ics
              </button>
            </>
          )
        )}
      </div>

      {showMinutes && meeting.notes && (
        <MinutesPanel
          title={meeting.title}
          minutes={meeting.minutes}
          sentAt={meeting.minutesSentAt}
          recipients={new Set([...allEmails, ...members.filter((m) => m.id === meeting.organizerId).map((m) => m.email)]).size}
          canSend={canSendMinutes}
          onGenerate={onGenerateMinutes}
          onSave={onSaveMinutes}
          onSend={onSendMinutes}
        />
      )}
    </article>
  );
};

/* ------------------------------------------------------------------------ */
/* Disponibilidad del día                                                    */
/* ------------------------------------------------------------------------ */

const DayTimeline: React.FC<{
  day: Date;
  people: TeamMember[];
  availability: Record<string, MemberAvailability> | null;
  selected: Interval | null;
}> = ({ day, people, availability, selected }) => {
  const from = new Date(day);
  from.setHours(WORKDAY.startHour, 0, 0, 0);
  const span = (WORKDAY.endHour - WORKDAY.startHour) * 3_600_000;
  const pos = (t: number) => Math.min(100, Math.max(0, ((t - from.getTime()) / span) * 100));
  const block = (i: Interval) => ({ left: `${pos(i.start)}%`, width: `${Math.max(0.8, pos(i.end) - pos(i.start))}%` });

  return (
    <div className="space-y-1.5" aria-label="Disponibilidad del equipo">
      {people.map((m) => {
        const a = availability?.[m.id];
        const busy = (a?.busy ?? []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
        const clash = selected && busy.some((b) => overlaps(b, selected));
        return (
          <div key={m.id} className="flex items-center gap-2">
            <span className={`w-20 shrink-0 truncate text-[11px] ${clash ? 'text-danger font-semibold' : 'text-ink-2'}`} title={m.name}>
              {firstName(m.name)}
            </span>
            {a?.connected && !a.error ? (
              <div className="relative flex-1 h-4 rounded bg-success-soft border border-success-line overflow-hidden">
                {busy.map((b, i) => (
                  <div key={i} className="absolute inset-y-0 bg-danger-solid" style={block(b)} title="Ocupado" />
                ))}
                {selected && <div className="absolute inset-y-0 border-2 border-surface rounded-sm" style={block(selected)} />}
              </div>
            ) : (
              <span className="flex-1 text-[11px] text-ink-4 italic">
                {a?.error ?? (availability ? 'sin calendario conectado' : '...')}
              </span>
            )}
          </div>
        );
      })}
      <div className="flex items-center gap-2">
        <span className="w-20 shrink-0" />
        <div className="relative flex-1 h-3 text-[9px] text-ink-4 tabular-nums">
          {HOURS.filter((h) => h % 2 === 0).map((h) => (
            <span key={h} className="absolute -translate-x-1/2" style={{ left: `${((h - WORKDAY.startHour) / (WORKDAY.endHour - WORKDAY.startHour)) * 100}%` }}>
              {h}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------------ */
/* Vista                                                                     */
/* ------------------------------------------------------------------------ */

export const MeetingsView: React.FC<MeetingsViewProps> = ({
  meetings,
  members,
  user,
  isLeader,
  projectName,
  calendarAvailable,
  loadAvailability,
  onCreate,
  onDelete,
  onSaveNotes,
  onGenerateBacklog,
  onGenerateMinutes,
  onSaveMinutes,
  onSendMinutes,
  onConnectCalendar,
  onDisconnectCalendar,
}) => {
  const [showPast, setShowPast] = useState(false);
  const now = Date.now();
  const isPast = (m: ScheduledMeeting) => Date.parse(m.startISO) + m.durationMinutes * 60_000 < now;
  const sorted = [...meetings].sort((a, b) => a.startISO.localeCompare(b.startISO));
  const pastCount = sorted.filter(isPast).length;
  const visible = showPast ? sorted : sorted.filter((m) => !isPast(m));

  /* ------------------------------ Formulario ------------------------------ */
  const [type, setType] = useState<MeetingType>('requirements');
  const [title, setTitle] = useState('');
  const [agenda, setAgenda] = useState('');
  const [attendeeIds, setAttendeeIds] = useState<string[]>(() => members.map((m) => m.id));
  const [guests, setGuests] = useState('');
  const [date, setDate] = useState(() => toDateInput(nextWorkday()));
  const [time, setTime] = useState('10:00');
  const [duration, setDuration] = useState(DEFAULT_DURATION.requirements);
  const [useCalendar, setUseCalendar] = useState(user.calendarConnected);
  const [meetLink, setMeetLink] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => setUseCalendar(user.calendarConnected), [user.calendarConnected]);
  // Si alguien deja el equipo, se quita de la selección.
  useEffect(() => setAttendeeIds((ids) => ids.filter((id) => members.some((m) => m.id === id))), [members]);

  const day = useMemo(() => {
    const [y, m, d] = date.split('-').map(Number);
    return y ? new Date(y, m - 1, d) : null;
  }, [date]);
  const start = useMemo(() => (day && /^\d{2}:\d{2}$/.test(time) ? new Date(`${date}T${time}`) : null), [date, time, day]);
  const selected: Interval | null = start ? { start: start.getTime(), end: start.getTime() + duration * 60_000 } : null;

  /* ---------------------------- Disponibilidad ---------------------------- */
  const anyConnected = members.some((m) => m.calendarConnected);
  const connectedKey = members
    .filter((m) => m.calendarConnected)
    .map((m) => m.id)
    .join(',');
  const [availability, setAvailability] = useState<Record<string, MemberAvailability> | null>(null);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);

  useEffect(() => {
    if (!day || !anyConnected) {
      setAvailability(null);
      return;
    }
    let cancelled = false;
    const from = new Date(day);
    const to = new Date(day);
    to.setDate(to.getDate() + 1);
    setLoadingAvailability(true);
    setAvailabilityError(null);
    loadAvailability(from.toISOString(), to.toISOString())
      .then((list) => {
        if (!cancelled) setAvailability(Object.fromEntries(list.map((a) => [a.id, a])));
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setAvailability(null);
          setAvailabilityError(err.message);
        }
      })
      .finally(() => !cancelled && setLoadingAvailability(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, connectedKey, anyConnected]);

  const people = members.filter((m) => attendeeIds.includes(m.id));
  const busyOfSelected = people.flatMap((m) =>
    (availability?.[m.id]?.busy ?? []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }))
  );
  const suggestions = day && availability ? freeSlots(day, duration, busyOfSelected).slice(0, 8) : [];
  const clashes = selected ? people.filter((m) => (availability?.[m.id]?.busy ?? []).some((b) => overlaps({ start: Date.parse(b.start), end: Date.parse(b.end) }, selected))) : [];
  const unknown = people.filter((m) => !m.calendarConnected);

  const handleTypeChange = (t: MeetingType) => {
    setType(t);
    setDuration(DEFAULT_DURATION[t]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const { valid, invalid } = parseEmails(guests);
    if (invalid.length) return setFormError(`Revisa estos correos: ${invalid.join(', ')}`);
    if (!start || Number.isNaN(start.getTime())) return setFormError('Elige una fecha y una hora.');
    if (start.getTime() < Date.now()) return setFormError('La reunión no puede empezar en el pasado.');
    if (attendeeIds.length + valid.length === 0) return setFormError('Elige al menos un asistente.');
    const link = meetLink.trim();
    if (!useCalendar && link && !/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(link)) {
      return setFormError('El enlace debe ser de Google Meet (https://meet.google.com/...).');
    }
    setSaving(true);
    const ok = await onCreate({
      title: title.trim() || MEETING_TITLE[type],
      type,
      startISO: start.toISOString(),
      durationMinutes: duration,
      attendeeIds,
      guestEmails: valid,
      agenda: agenda.trim(),
      meetLink: useCalendar ? undefined : link || undefined,
      useCalendar,
    });
    setSaving(false);
    if (ok) {
      setTitle('');
      setAgenda('');
      setGuests('');
      setMeetLink('');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      <div className="mb-6">
        <span className="text-xs font-semibold text-brand-ink uppercase tracking-wider">Google Calendar y Meet</span>
        <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">Reuniones · {projectName}</h1>
        <p className="text-xs sm:text-sm text-ink-3 mt-1 max-w-2xl">
          Agenda levantamientos de requerimientos con el cliente y las ceremonias del sprint. HiloSPM busca un hueco libre para todos y
          crea la reunión con enlace de Meet en tu calendario.
        </p>
      </div>

      <div className="mb-6">
        <CalendarConnection
          user={user}
          members={members}
          calendarAvailable={calendarAvailable}
          onConnect={onConnectCalendar}
          onDisconnect={onDisconnectCalendar}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Lista */}
        <section className="lg:col-span-7 bg-surface border border-line rounded-xl p-5 sm:p-6 shadow-card">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-line">
            <h2 className="text-sm font-bold text-ink flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-ink" /> Próximas reuniones
            </h2>
            <span className="text-xs text-brand-ink tabular-nums">{sorted.length - pastCount}</span>
          </div>
          {visible.length === 0 && <p className="text-xs text-ink-4">No hay reuniones próximas. Agenda la primera con el formulario.</p>}
          <div className="space-y-3">
            {visible.map((m) => (
              <MeetingCard
                key={m.id}
                meeting={m}
                members={members}
                past={isPast(m)}
                canDelete={!m.organizerId || m.organizerId === user.id || isLeader}
                onDelete={() => onDelete(m)}
                onSaveNotes={(notes) => onSaveNotes(m.id, notes)}
                onGenerateBacklog={() => onGenerateBacklog(m.id)}
                canSendMinutes={!m.organizerId || m.organizerId === user.id || isLeader}
                onGenerateMinutes={() => onGenerateMinutes(m.id)}
                onSaveMinutes={(minutes) => onSaveMinutes(m.id, minutes)}
                onSendMinutes={() => onSendMinutes(m.id)}
              />
            ))}
          </div>
          {pastCount > 0 && (
            <button onClick={() => setShowPast((v) => !v)} className="mt-4 text-[11px] text-ink-3 hover:text-ink">
              {showPast ? 'Ocultar reuniones pasadas' : `Mostrar ${pastCount} reuniones pasadas`}
            </button>
          )}
        </section>

        {/* Agendar */}
        <section className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 sm:p-6 shadow-card">
          <h2 className="text-sm font-bold text-ink flex items-center gap-2 pb-3 mb-4 border-b border-line">
            <CalendarPlus className="w-4 h-4 text-brand-ink" /> Agendar reunión
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-ink-3">Tipo</span>
                <select value={type} onChange={(e) => handleTypeChange(e.target.value as MeetingType)} className={inputClass}>
                  {MEETING_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t === 'requirements' ? 'Levantamiento (cliente)' : MEETING_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-3">Título</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={MEETING_TITLE[type]} maxLength={150} className={inputClass} />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-ink-3">Agenda (opcional)</span>
              <textarea
                value={agenda}
                onChange={(e) => setAgenda(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder={type === 'requirements' ? '¿Qué necesitamos entender del cliente?' : 'Temas a tratar'}
                className={`${inputClass} resize-y`}
              />
            </label>

            <fieldset>
              <legend className="text-[11px] text-ink-3 mb-1.5">Equipo</legend>
              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => {
                  const on = attendeeIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setAttendeeIds((ids) => (on ? ids.filter((id) => id !== m.id) : [...ids, m.id]))}
                      title={m.calendarConnected ? 'Calendario conectado' : 'Sin calendario conectado'}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                        on ? 'bg-brand-soft border-brand text-ink' : 'bg-surface-2 border-line text-ink-3'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${m.calendarConnected ? 'bg-success-solid' : 'bg-ink-4'}`} />
                      {firstName(m.name)}
                      {m.id === user.id && ' (tú)'}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="block space-y-1">
              <span className="text-[11px] text-ink-3">Invitados externos (cliente, usuarios…)</span>
              <input
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                placeholder="correo@cliente.com, otro@cliente.com"
                className={inputClass}
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-ink-3">Fecha</span>
                <input type="date" required value={date} min={toDateInput(new Date())} onChange={(e) => setDate(e.target.value)} className={inputClass} />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-3">Hora</span>
                <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-3">Duración</span>
                <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={inputClass}>
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d} min
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Disponibilidad */}
            <div className="rounded-xl border border-line bg-surface-2 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-ink-2">Disponibilidad ({WORKDAY.startHour}:00 – {WORKDAY.endHour}:00)</span>
                <span className="text-[10px] text-ink-4 tabular-nums">{userTimeZone()}</span>
              </div>
              {!anyConnected ? (
                <p className="text-[11px] text-ink-4">
                  Nadie del equipo ha conectado su calendario todavía: no se puede consultar la disponibilidad.
                </p>
              ) : (
                <>
                  {loadingAvailability && (
                    <p className="flex items-center gap-1.5 text-[11px] text-ink-3">
                      <Loader2 className="w-3 h-3 animate-spin" /> Consultando calendarios...
                    </p>
                  )}
                  {availabilityError && <p className="text-[11px] text-danger">{availabilityError}</p>}
                  {day && people.length > 0 && (
                    <DayTimeline day={day} people={people} availability={availability} selected={selected} />
                  )}
                  {availability && (
                    <div>
                      <p className="text-[11px] text-ink-3 mb-1.5">
                        {suggestions.length ? 'Horas libres para todos:' : 'No hay un hueco libre para todos ese día.'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.map((s) => {
                          const value = toTimeInput(s);
                          return (
                            <button
                              key={value}
                              type="button"
                              onClick={() => setTime(value)}
                              className={`px-2 py-1 rounded-lg border text-[11px] tabular-nums ${
                                value === time
                                  ? 'bg-success-solid border-success-solid text-ink'
                                  : 'bg-success-soft border-success-line text-success hover:bg-success-soft'
                              }`}
                            >
                              {value}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
              {clashes.length > 0 && (
                <p className="flex items-start gap-1.5 text-[11px] text-warning">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  A esa hora está ocupado: {clashes.map((m) => firstName(m.name)).join(', ')}.
                </p>
              )}
              {anyConnected && unknown.length > 0 && (
                <p className="text-[11px] text-ink-4">
                  Sin calendario conectado (no se sabe si pueden): {unknown.map((m) => firstName(m.name)).join(', ')}.
                </p>
              )}
            </div>

            <label className={`flex items-start gap-2 ${user.calendarConnected ? '' : 'opacity-60'}`}>
              <input
                type="checkbox"
                checked={useCalendar}
                disabled={!user.calendarConnected}
                onChange={(e) => setUseCalendar(e.target.checked)}
                className="mt-0.5 accent-brand"
              />
              <span className="text-[11px] text-ink-2 leading-relaxed">
                Crear en mi Google Calendar con enlace de Meet y enviar las invitaciones por correo
                {!user.calendarConnected && <span className="block text-ink-4">Conecta tu calendario para activarlo.</span>}
              </span>
            </label>

            {!useCalendar && (
              <input
                value={meetLink}
                onChange={(e) => setMeetLink(e.target.value)}
                placeholder="Enlace de Meet existente (opcional)"
                aria-label="Enlace de Google Meet"
                className={inputClass}
              />
            )}

            {formError && <p className="text-[11px] text-danger">{formError}</p>}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 text-on-brand font-semibold inline-flex items-center justify-center gap-2 min-h-[44px]"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : useCalendar ? <Video className="w-4 h-4" /> : <CalendarPlus className="w-4 h-4" />}
              {useCalendar ? 'Crear reunión con Meet' : 'Agendar reunión'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
