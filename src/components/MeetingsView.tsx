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
} from 'lucide-react';
import type { MeetingInput, MeetingType, MemberAvailability, ScheduledMeeting, TeamMember, User } from '../types';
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
  onConnectCalendar: () => void;
  onDisconnectCalendar: () => Promise<void>;
}

const DURATIONS = [15, 30, 45, 60, 90, 120];
const HOURS = Array.from({ length: WORKDAY.endHour - WORKDAY.startHour + 1 }, (_, i) => WORKDAY.startHour + i);
const inputClass =
  'w-full px-3 py-2 bg-slate-900 border border-purple-900/40 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:border-purple-500 [color-scheme:dark]';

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
    <div className="bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 shadow-xl">
      <div className="flex flex-wrap items-start gap-4 justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              user.calendarConnected ? 'bg-emerald-950/60 text-emerald-300' : 'bg-slate-900 text-slate-400'
            }`}
          >
            {user.calendarConnected ? <CalendarCheck className="w-5 h-5" /> : <Calendar className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white">
              {user.calendarConnected ? 'Tu Google Calendar está conectado' : 'Conecta tu Google Calendar'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 max-w-xl leading-relaxed">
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unplug className="w-3.5 h-3.5" />} Desconectar
          </button>
        ) : (
          calendarAvailable && (
            <button
              onClick={onConnect}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100"
            >
              <CalendarPlus className="w-4 h-4" /> Conectar Google Calendar
            </button>
          )
        )}
      </div>
      <div className="mt-4 pt-3 border-t border-purple-900/30 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
        <Users className="w-3.5 h-3.5 text-purple-400" />
        <span>
          {connectedCount} de {members.length} personas del equipo con el calendario conectado
        </span>
        {pending.length > 0 && (
          <span className="text-slate-500">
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
}> = ({ meeting, members, canDelete, past, onDelete }) => {
  const [confirming, setConfirming] = useState(false);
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
      className={`bg-slate-950/70 border border-purple-900/30 rounded-xl p-4 hover:border-purple-600/40 transition-colors ${
        past ? 'opacity-50' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span
              className={`text-[10px] uppercase tracking-wider font-semibold ${
                meeting.type === 'requirements' ? 'text-sky-300' : 'text-purple-400'
              }`}
            >
              {MEETING_LABEL[meeting.type]}
            </span>
            {meeting.onCalendar && (
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300" title="Creada en Google Calendar">
                <CalendarCheck className="w-3 h-3" /> En Calendar
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold text-white">{meeting.title}</h3>
          <p className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            <Clock className="w-3.5 h-3.5 text-purple-400" />
            {formatMeetingRange(meeting.startISO, meeting.durationMinutes)}
          </p>
        </div>
        {canDelete &&
          (confirming ? (
            <div className="flex items-center gap-1 shrink-0">
              <button onClick={() => setConfirming(false)} className="px-2 py-1 text-[11px] text-slate-400 hover:text-white">
                No
              </button>
              <button
                onClick={onDelete}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-200 bg-rose-950/70 border border-rose-800/50 hover:bg-rose-900/70"
              >
                Sí, cancelar
              </button>
            </div>
          ) : (
            <button
              onClick={() => (meeting.onCalendar ? setConfirming(true) : onDelete())}
              title="Cancelar reunión"
              aria-label={`Cancelar ${meeting.title}`}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-rose-950/50 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          ))}
      </div>
      {confirming && (
        <p className="text-[11px] text-amber-300 mt-2">Se cancelará en Google Calendar y se avisará a los invitados.</p>
      )}

      {meeting.agenda && <p className="text-xs text-slate-300 mt-2 leading-relaxed line-clamp-3">{meeting.agenda}</p>}

      <div className="flex flex-wrap items-center gap-1.5 mt-3">
        {attendees.map((a) => (
          <span key={a.id} className="text-[11px] px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700/50 text-slate-300">
            {firstName(a.name)}
          </span>
        ))}
        {meeting.guestEmails.map((e) => (
          <span key={e} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-sky-950/50 border border-sky-800/40 text-sky-200">
            <Mail className="w-3 h-3" /> {e}
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-purple-900/20">
        <span className="text-[11px] text-slate-500 mr-auto">{meeting.organizerName ? `Organiza ${meeting.organizerName}` : ''}</span>
        {meeting.meetLink && (
          <a
            href={meeting.meetLink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-purple-600 rounded-lg hover:bg-purple-500"
          >
            <Video className="w-3 h-3" /> Entrar a Meet
          </a>
        )}
        {meeting.onCalendar && meeting.calendarUrl ? (
          <a
            href={meeting.calendarUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-300 bg-slate-900 border border-slate-700/60 rounded-lg hover:bg-slate-800"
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
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-purple-300 bg-purple-950/60 border border-purple-700/40 rounded-lg hover:bg-purple-900/80"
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
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-300 bg-slate-900 border border-slate-700/60 rounded-lg hover:bg-slate-800"
              >
                <Download className="w-3 h-3" /> .ics
              </button>
            </>
          )
        )}
      </div>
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
            <span className={`w-20 shrink-0 truncate text-[11px] ${clash ? 'text-rose-300 font-semibold' : 'text-slate-300'}`} title={m.name}>
              {firstName(m.name)}
            </span>
            {a?.connected && !a.error ? (
              <div className="relative flex-1 h-4 rounded bg-emerald-950/40 border border-emerald-900/40 overflow-hidden">
                {busy.map((b, i) => (
                  <div key={i} className="absolute inset-y-0 bg-rose-500/60" style={block(b)} title="Ocupado" />
                ))}
                {selected && <div className="absolute inset-y-0 border-2 border-white/80 rounded-sm" style={block(selected)} />}
              </div>
            ) : (
              <span className="flex-1 text-[11px] text-slate-500 italic">
                {a?.error ?? (availability ? 'sin calendario conectado' : '...')}
              </span>
            )}
          </div>
        );
      })}
      <div className="flex items-center gap-2">
        <span className="w-20 shrink-0" />
        <div className="relative flex-1 h-3 text-[9px] text-slate-500 font-mono">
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
        <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">Google Calendar y Meet</span>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Reuniones · {projectName}</h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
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
        <section className="lg:col-span-7 bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 sm:p-6 shadow-xl">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-purple-900/30">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-purple-400" /> Próximas reuniones
            </h2>
            <span className="text-xs text-purple-400 font-mono tabular-nums">{sorted.length - pastCount}</span>
          </div>
          {visible.length === 0 && <p className="text-xs text-slate-500">No hay reuniones próximas. Agenda la primera con el formulario.</p>}
          <div className="space-y-3">
            {visible.map((m) => (
              <MeetingCard
                key={m.id}
                meeting={m}
                members={members}
                past={isPast(m)}
                canDelete={!m.organizerId || m.organizerId === user.id || isLeader}
                onDelete={() => onDelete(m)}
              />
            ))}
          </div>
          {pastCount > 0 && (
            <button onClick={() => setShowPast((v) => !v)} className="mt-4 text-[11px] text-slate-400 hover:text-white">
              {showPast ? 'Ocultar reuniones pasadas' : `Mostrar ${pastCount} reuniones pasadas`}
            </button>
          )}
        </section>

        {/* Agendar */}
        <section className="lg:col-span-5 bg-[#121422]/90 border border-purple-900/40 rounded-2xl p-5 sm:p-6 shadow-xl">
          <h2 className="text-sm font-bold text-white flex items-center gap-2 pb-3 mb-4 border-b border-purple-900/30">
            <CalendarPlus className="w-4 h-4 text-purple-400" /> Agendar reunión
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Tipo</span>
                <select value={type} onChange={(e) => handleTypeChange(e.target.value as MeetingType)} className={inputClass}>
                  {MEETING_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t === 'requirements' ? 'Levantamiento (cliente)' : MEETING_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Título</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={MEETING_TITLE[type]} maxLength={150} className={inputClass} />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Agenda (opcional)</span>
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
              <legend className="text-[11px] text-slate-400 mb-1.5">Equipo</legend>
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
                        on ? 'bg-purple-900/50 border-purple-600/60 text-white' : 'bg-slate-900 border-slate-700/60 text-slate-400'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${m.calendarConnected ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                      {firstName(m.name)}
                      {m.id === user.id && ' (tú)'}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Invitados externos (cliente, usuarios…)</span>
              <input
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                placeholder="correo@cliente.com, otro@cliente.com"
                className={inputClass}
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Fecha</span>
                <input type="date" required value={date} min={toDateInput(new Date())} onChange={(e) => setDate(e.target.value)} className={inputClass} />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Hora</span>
                <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Duración</span>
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
            <div className="rounded-xl border border-purple-900/30 bg-slate-950/50 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">Disponibilidad ({WORKDAY.startHour}:00 – {WORKDAY.endHour}:00)</span>
                <span className="text-[10px] text-slate-500 font-mono">{userTimeZone()}</span>
              </div>
              {!anyConnected ? (
                <p className="text-[11px] text-slate-500">
                  Nadie del equipo ha conectado su calendario todavía: no se puede consultar la disponibilidad.
                </p>
              ) : (
                <>
                  {loadingAvailability && (
                    <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Loader2 className="w-3 h-3 animate-spin" /> Consultando calendarios...
                    </p>
                  )}
                  {availabilityError && <p className="text-[11px] text-rose-300">{availabilityError}</p>}
                  {day && people.length > 0 && (
                    <DayTimeline day={day} people={people} availability={availability} selected={selected} />
                  )}
                  {availability && (
                    <div>
                      <p className="text-[11px] text-slate-400 mb-1.5">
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
                              className={`px-2 py-1 rounded-lg border text-[11px] font-mono ${
                                value === time
                                  ? 'bg-emerald-600 border-emerald-500 text-white'
                                  : 'bg-emerald-950/40 border-emerald-800/50 text-emerald-200 hover:bg-emerald-900/50'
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
                <p className="flex items-start gap-1.5 text-[11px] text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  A esa hora está ocupado: {clashes.map((m) => firstName(m.name)).join(', ')}.
                </p>
              )}
              {anyConnected && unknown.length > 0 && (
                <p className="text-[11px] text-slate-500">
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
                className="mt-0.5 accent-purple-500"
              />
              <span className="text-[11px] text-slate-300 leading-relaxed">
                Crear en mi Google Calendar con enlace de Meet y enviar las invitaciones por correo
                {!user.calendarConnected && <span className="block text-slate-500">Conecta tu calendario para activarlo.</span>}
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

            {formError && <p className="text-[11px] text-rose-300">{formError}</p>}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-2 min-h-[44px]"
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
