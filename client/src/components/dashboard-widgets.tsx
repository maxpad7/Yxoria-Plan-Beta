import { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { useReminders } from '@/lib/reminders-context';
import {
  BookOpen, Users, CalendarX, ClipboardList, Eye, NotebookPen, Plus, Trash2,
  Clock, CheckCircle2, AlertTriangle, Circle, Calendar, GraduationCap, Layers,
  Shuffle, RefreshCw, Cake, X, ArrowRight, MapPin, FileText, AlertCircle,
  TrendingUp, LayoutGrid, Mail, Phone, Bell, Volume2, VolumeX, CalendarClock, Settings, Pencil, Handshake,
  ExternalLink, Package,
} from 'lucide-react';
import {
  classesApi, studentsApi, observationsApi, absencesApi, homeworkApi,
  trackingApi, scheduleExceptionsApi, schedulesApi, plansApi, journalApi,
  evaluationsApi, todosApi, interviewsApi, gradeHasScore,
  absenceDayPeriodLabel, computeAbsenceHalfDays,
  type ClassItem, type StudentItem, type ObservationItem, type AbsenceItem,
  type HomeworkItem, type TrackingItem, type ScheduleExceptionItem,
  type ClassPlanItem, type EvaluationItem, type ReminderItem, type TodoTaskItem,
  type InterviewItem,
} from '@/lib/api';
import ConfirmDialog from '@/components/ConfirmDialog';
import { readableTextColor } from '@/lib/schedule-types';
// YP-70 : systèmes d'évaluation — source unique
import { normalizeGradingSystem, semesterIsNumeric, roundOfficial, formatOfficial, appreciationLabel } from '@/lib/grading-system';

// ============================================================
// Shared widget shell
// ============================================================
function QuickAddPlusButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 rounded-lg bg-primary-50 px-2 py-1 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
      title={label}
    >
      <Plus className="h-3 w-3" />
    </button>
  );
}

function QuickAddForm({ children, onCancel, onSave, saveLabel = 'Créer', canSave = true }: {
  children: React.ReactNode;
  onCancel: () => void;
  onSave: () => void;
  saveLabel?: string;
  canSave?: boolean;
}) {
  return (
    <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
      {children}
      <div className="flex items-center justify-end gap-2">
        <button onClick={onCancel} className="text-xs text-slate-500 hover:text-slate-700">Annuler</button>
        <button
          onClick={onSave}
          disabled={!canSave}
          className="flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-primary-700 disabled:opacity-50"
        >
          <Plus className="h-3 w-3" />
          {saveLabel}
        </button>
      </div>
    </div>
  );
}

const QUICK_INPUT_CLASS = "rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400";

// YP-58 : couleur du bandeau transmise par contexte — un seul point de rendu (WidgetShell)
// colore ainsi tous les widgets, sans modifier leur architecture.
export const WidgetHeaderColorContext = createContext<string | undefined>(undefined);

function WidgetShell({ title, icon, onDelete, children, action }: {
  title: string;
  icon: React.ReactNode;
  onDelete?: () => void;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const headerColor = useContext(WidgetHeaderColorContext);
  const hasColor = !!headerColor;
  const textColor = hasColor ? readableTextColor(headerColor) : undefined;
  const chipBg = textColor === '#f8fafc' ? 'rgba(255,255,255,0.18)' : 'rgba(30,41,59,0.08)';
  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200/60 bg-white shadow-card backdrop-blur-sm overflow-hidden transition-all duration-300 hover:shadow-card-hover hover:border-primary-200/60 hover:-translate-y-0.5">
      <div
        className="flex items-center justify-between border-b border-slate-100 px-4 py-3 flex-shrink-0 relative overflow-hidden"
        style={hasColor ? { backgroundColor: headerColor } : undefined}
      >
        {!hasColor && <div className="absolute inset-0 bg-gradient-to-r from-primary-50/60 via-secondary-50/30 to-transparent" />}
        <div className="flex items-center gap-2 min-w-0 relative">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-xl flex-shrink-0 shadow-sm ${hasColor ? '' : 'bg-gradient-to-br from-primary-500 to-secondary-500 text-white'}`}
            style={hasColor ? { backgroundColor: chipBg, color: textColor ?? undefined } : undefined}
          >{icon}</span>
          <h3 className="font-semibold text-sm truncate" style={hasColor ? { color: textColor } : undefined}>{title}</h3>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0 relative">
          {action}
          {onDelete && (
            <button
              onClick={onDelete}
              className={hasColor ? 'transition hover:opacity-70' : 'text-slate-300 hover:text-danger-500 transition'}
              style={hasColor ? { color: textColor ?? undefined } : undefined}
              title="Supprimer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
    </div>
  );
}

// ============================================================
// 1. BLOC-NOTES
// ============================================================
interface Note { id: string; text: string; date: string; }

export function NotepadWidget({ onDelete, config, onConfigChange }: WidgetProps) {
  const [notes, setNotes] = useState<Note[]>(Array.isArray((config as Record<string, unknown>)?.notes) ? (config as Record<string, unknown>).notes as Note[] : []);
  const [input, setInput] = useState('');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function persist(newNotes: Note[]) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => onConfigChange?.({ notes: newNotes }), 800);
  }

  function addNote() {
    const trimmed = input.trim();
    if (!trimmed) return;
    const dateStr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const newNotes = [{ id: String(Date.now()), text: trimmed, date: dateStr }, ...notes];
    setNotes(newNotes);
    setInput('');
    persist(newNotes);
  }

  function deleteNote(id: string) {
    const newNotes = notes.filter((n) => n.id !== id);
    setNotes(newNotes);
    persist(newNotes);
  }

  return (
    <WidgetShell title="Bloc-notes" icon={<NotebookPen className="h-4 w-4" />} onDelete={onDelete}>
      <div className="flex gap-2 mb-3">
        <input
          type="text" value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }}
          placeholder="Ajouter une note..."
          className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
        />
        <button onClick={addNote} className="flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-primary-700">
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-2">
        {notes.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Vos notes s'afficheront ici</p>
        ) : notes.map((note) => (
          <div key={note.id} className="group flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
            <div className="flex-1">
              <p className="text-sm text-slate-700">{note.text}</p>
              <p className="mt-0.5 text-xs text-slate-400">{note.date}</p>
            </div>
            <button onClick={() => deleteNote(note.id)} className="text-slate-300 transition hover:text-rose-500">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </WidgetShell>
  );
}

// ============================================================
// 2. RACCOURCIS
// ============================================================
const SHORTCUT_LIST = [
  { to: '/classes', label: 'Classes', icon: BookOpen, grad: 'from-primary-500 to-primary-600' },
  { to: '/students', label: 'Élèves', icon: Users, grad: 'from-secondary-500 to-secondary-600' },
  { to: '/schedules', label: 'Horaires', icon: Clock, grad: 'from-accent-500 to-accent-600' },
  { to: '/journal', label: 'Journal', icon: ClipboardList, grad: 'from-warning-400 to-warning-500' },
  { to: '/observations', label: 'Observations', icon: Eye, grad: 'from-success-400 to-success-500' },
  { to: '/absences', label: 'Absences', icon: CalendarX, grad: 'from-danger-400 to-danger-500' },
  { to: '/devoirs', label: 'Devoirs', icon: FileText, grad: 'from-accent-400 to-accent-500' },
  { to: '/suivi', label: 'Suivis', icon: TrendingUp, grad: 'from-secondary-400 to-secondary-500' },
  { to: '/notes', label: 'Évaluations', icon: GraduationCap, grad: 'from-pinkaccent-400 to-pinkaccent-500' },
  { to: '/exceptions', label: 'Exceptions', icon: AlertCircle, grad: 'from-pinkaccent-500 to-accent-500' },
];

export function ShortcutsWidget({ onDelete, config, onConfigChange }: WidgetProps) {
  const selected: string[] = Array.isArray((config as Record<string, unknown>)?.selected)
    ? (config as Record<string, unknown>).selected as string[]
    : SHORTCUT_LIST.map((s) => s.to);
  const [editMode, setEditMode] = useState(false);

  function toggle(path: string) {
    const newSel = selected.includes(path) ? selected.filter((s) => s !== path) : [...selected, path];
    onConfigChange?.({ selected: newSel });
  }

  const visible = SHORTCUT_LIST.filter((s) => selected.includes(s.to));

  return (
    <WidgetShell
      title="Raccourcis" icon={<LayoutGrid className="h-4 w-4" />} onDelete={onDelete}
      action={<button onClick={() => setEditMode(!editMode)} className="text-xs text-primary-600 hover:text-primary-700 font-medium">{editMode ? 'OK' : 'Modifier'}</button>}
    >
      {editMode ? (
        <div className="space-y-1.5">
          {SHORTCUT_LIST.map((s) => (
            <label key={s.to} className="flex items-center gap-2 cursor-pointer py-1">
              <input type="checkbox" checked={selected.includes(s.to)} onChange={() => toggle(s.to)} className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400" />
              <span className="text-sm text-slate-700">{s.label}</span>
            </label>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {visible.map((s) => {
            const Icon = s.icon;
            return (
              <Link key={s.to} to={s.to} className="group flex items-center gap-2.5 rounded-xl border border-slate-100 bg-white px-3 py-2.5 transition-all duration-200 hover:shadow-md hover:border-primary-200 hover:-translate-y-0.5">
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${s.grad} text-white flex-shrink-0 shadow-sm`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-xs font-semibold text-slate-700 group-hover:text-primary-700 truncate">{s.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 3. JOURNAL DU JOUR
// ============================================================
const DAY_MAP: Record<string, string> = { 1: 'Lundi', 2: 'Mardi', 3: 'Mercredi', 4: 'Jeudi', 5: 'Vendredi', 6: 'Samedi', 0: 'Dimanche' };

function exceptionDisplayName(exc: ScheduleExceptionItem): string {
  if (exc.title.trim()) return exc.title.trim();
  if (exc.custom_type.trim()) return exc.custom_type.trim();
  return exc.type;
}
function dateInRange(dateStr: string, start: string, end: string): boolean {
  return dateStr >= start && dateStr <= end;
}
function timeOverlaps(s1Start: string, s1End: string, s2Start: string, s2End: string): boolean {
  return s1Start < s2End && s2Start < s1End;
}

interface JournalWidgetItem {
  time: string;
  endTime: string;
  className: string;
  classId: number;
  text: string;
  slotId: string;
  classScheduleId: number;
  bgColor: string;
  borderColor: string;
  isReplaced: boolean;
  hasJournal: boolean;
  status?: 'draft' | 'completed';
}

export function JournalWidget({ onDelete, activeYearId, classes }: WidgetProps) {
  const [entries, setEntries] = useState<JournalWidgetItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [allSchedules, allJournals, excData] = await Promise.all([
          schedulesApi.listClassSchedules(),
          journalApi.listAll(),
          scheduleExceptionsApi.list(activeYearId ? { school_year_id: activeYearId } : undefined),
        ]);

        const today = new Date();
        const todayName = DAY_MAP[String(today.getDay())] ?? '';
        const todayStr = today.toISOString().slice(0, 10);
        const allEntries: JournalWidgetItem[] = [];

        for (const sched of allSchedules) {
          const cls = classes?.find((c) => c.id === sched.class_id);
          const className = cls?.name ?? '';
          for (const slot of sched.slots) {
            if (slot.day !== todayName) continue;

            const journalEntry = allJournals.find(
              (j) => j.class_schedule_id === sched.id && j.slot_id === slot.id && j.lesson_date === todayStr,
            );

            const replacement = excData.find((exc) => {
              if (!exc.affects_slots) return false;
              if (!dateInRange(todayStr, exc.start_date, exc.end_date)) return false;
              if (exc.class_id !== null && exc.class_id !== sched.class_id) return false;
              if (exc.all_day) return true;
              if (!exc.start_time || !exc.end_time) return true;
              return timeOverlaps(slot.start_time, slot.end_time, exc.start_time, exc.end_time);
            });

            let text = slot.custom_discipline || slot.discipline || '—';
            let bgColor = slot.bg_color || '#f1f5f9';
            let borderColor = slot.border_color || '#cbd5e1';
            let isException = false;
            if (replacement) {
              text = exceptionDisplayName(replacement);
              bgColor = replacement.color || '#f59e0b';
              borderColor = replacement.color || '#f59e0b';
              isException = true;
            }

            allEntries.push({
              time: slot.start_time,
              endTime: slot.end_time,
              className,
              classId: sched.class_id,
              text,
              slotId: slot.id,
              classScheduleId: sched.id,
              bgColor,
              borderColor,
              isReplaced: isException,
              hasJournal: !!journalEntry,
              status: journalEntry?.status,
            });
          }
        }
        allEntries.sort((a, b) => a.time.localeCompare(b.time));
        setEntries(allEntries);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, [activeYearId, classes]);

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <WidgetShell
      title="Journal du jour" icon={<ClipboardList className="h-4 w-4" />} onDelete={onDelete}
      action={<Link to="/journal" className="text-xs text-primary-600 hover:text-primary-700 font-medium">Ouvrir</Link>}
    >
      {loading ? (
        <p className="py-6 text-center text-sm text-slate-400">Chargement...</p>
      ) : entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Aucune leçon aujourd'hui</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((e, i) => (
            <li key={i}>
              <Link
                to={`/journal?date=${todayStr}&slot=${encodeURIComponent(e.slotId)}&cs=${e.classScheduleId}`}
                className="flex items-center gap-3 rounded-lg border-l-4 px-3 py-2 transition hover:shadow-sm"
                style={{ borderColor: e.borderColor, backgroundColor: (e.bgColor.length === 7 ? e.bgColor + '30' : e.bgColor) }}
              >
                <span className="text-xs font-medium text-slate-600 flex items-center gap-1 w-24 flex-shrink-0">
                  <Clock className="h-3 w-3" />{e.time}–{e.endTime}
                </span>
                <span className="rounded-md bg-white/60 px-2 py-0.5 text-xs text-slate-600 flex-shrink-0">{e.className}</span>
                <span className="text-sm text-slate-700 truncate flex-1">{e.text}</span>
                {e.isReplaced && (
                  <span className="text-[10px] font-medium text-amber-600 flex items-center gap-0.5 flex-shrink-0">
                    <AlertCircle className="h-3 w-3" />
                  </span>
                )}
                {e.status === 'completed' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 flex-shrink-0" />}
                {e.status === 'draft' && <Clock className="h-3.5 w-3.5 text-orange-500 flex-shrink-0" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 4. DERNIÈRES OBSERVATIONS
// ============================================================
export function ObservationsWidget({ onDelete, activeYearId, classes, students }: WidgetProps) {
  const [observations, setObservations] = useState<ObservationItem[]>([]);
  const [filter, setFilter] = useState<{ type: 'all' | 'class'; classId?: number }>({ type: 'all' });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formStudentId, setFormStudentId] = useState<number | ''>('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formText, setFormText] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadObservations() {
    try {
      const params: Record<string, unknown> = {};
      if (activeYearId) params.school_year_id = activeYearId;
      if (filter.type === 'class' && filter.classId) params.class_id = filter.classId;
      const obs = await observationsApi.list(params as Parameters<typeof observationsApi.list>[0]);
      obs.sort((a, b) => b.observation_date.localeCompare(a.observation_date));
      setObservations(obs.slice(0, 6));
    } catch { /* ignore */ }
  }

  useEffect(() => {
    (async () => {
      try { await loadObservations(); } catch { /* ignore */ } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeYearId, filter]);

  async function createObservation() {
    if (!formStudentId || !formText.trim() || saving) return;
    setSaving(true);
    try {
      const st = students?.find((s) => s.id === formStudentId);
      await observationsApi.create({
        student_id: formStudentId,
        class_id: st?.class_id ?? null,
        observation_date: formDate,
        observation_text: formText.trim(),
        school_year_id: activeYearId ?? undefined,
      });
      setFormStudentId('');
      setFormText('');
      setFormDate(new Date().toISOString().slice(0, 10));
      setShowForm(false);
      await loadObservations();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  function studentName(id: number) {
    const s = students?.find((st) => st.id === id);
    return s ? `${s.firstname} ${s.lastname}` : `Élève #${id}`;
  }
  function className(id: number | null) {
    if (id === null) return '—';
    return classes?.find((c) => c.id === id)?.name ?? '—';
  }

  return (
    <WidgetShell
      title="Dernières observations" icon={<Eye className="h-4 w-4" />} onDelete={onDelete}
      action={
        <div className="flex items-center gap-1.5">
          <select
            value={filter.type === 'class' ? filter.classId ?? '' : 'all'}
            onChange={(e) => setFilter(e.target.value === 'all' ? { type: 'all' } : { type: 'class', classId: parseInt(e.target.value, 10) })}
            className="text-xs border border-slate-200 rounded px-1.5 py-0.5 text-slate-600"
          >
            <option value="all">Toutes</option>
            {classes?.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <QuickAddPlusButton onClick={() => setShowForm(!showForm)} label="Ajouter une observation" />
        </div>
      }
    >
      {showForm && (
        <QuickAddForm
          onCancel={() => setShowForm(false)}
          onSave={createObservation}
          canSave={!!formStudentId && !!formText.trim() && !saving}
        >
          <select
            value={formStudentId}
            onChange={(e) => setFormStudentId(e.target.value ? parseInt(e.target.value, 10) : '')}
            className={`w-full ${QUICK_INPUT_CLASS}`}
          >
            <option value="">Choisir un élève...</option>
            {students?.map((s) => {
              const cls = classes?.find((c) => c.id === s.class_id);
              return <option key={s.id} value={s.id}>{s.lastname} {s.firstname} ({cls?.name ?? '—'})</option>;
            })}
          </select>
          <input
            type="date"
            value={formDate}
            onChange={(e) => setFormDate(e.target.value)}
            className={`w-full ${QUICK_INPUT_CLASS}`}
          />
          <textarea
            value={formText}
            onChange={(e) => setFormText(e.target.value)}
            placeholder="Texte de l'observation..."
            rows={2}
            className={`w-full ${QUICK_INPUT_CLASS} resize-y`}
          />
        </QuickAddForm>
      )}
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        observations.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucune observation</p> : (
        <ul className="space-y-2">
          {observations.map((obs) => (
            <li key={obs.id} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-900">{studentName(obs.student_id)}</span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{className(obs.class_id)}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600 line-clamp-2">{obs.observation_text || obs.operational_objectives || '—'}</p>
              <p className="mt-1 text-xs text-slate-400">{obs.observation_date}</p>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 5. OBSERVATIONS D'UN ÉLÈVE
// ============================================================
export function StudentObservationsWidget({ onDelete, activeYearId, students, classes }: WidgetProps) {
  const [studentId, setStudentId] = useState<number | ''>('');
  const [observations, setObservations] = useState<ObservationItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!studentId) { setObservations([]); return; }
    setLoading(true);
    (async () => {
      try {
        const obs = await observationsApi.list({ student_id: studentId, school_year_id: activeYearId ?? undefined });
        obs.sort((a, b) => b.observation_date.localeCompare(a.observation_date));
        setObservations(obs.slice(0, 5));
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, [studentId, activeYearId]);

  function className(id: number | null) {
    if (id === null) return '—';
    return classes?.find((c) => c.id === id)?.name ?? '—';
  }

  return (
    <WidgetShell title="Observations d'un élève" icon={<Eye className="h-4 w-4" />} onDelete={onDelete}>
      <select value={studentId} onChange={(e) => setStudentId(e.target.value ? parseInt(e.target.value, 10) : '')} className="w-full mb-3 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none">
        <option value="">Choisir un élève...</option>
        {students?.map((s) => {
          const cls = classes?.find((c) => c.id === s.class_id);
          return <option key={s.id} value={s.id}>{s.lastname} {s.firstname} ({cls?.name ?? '—'})</option>;
        })}
      </select>
      {!studentId ? <p className="py-6 text-center text-sm text-slate-400">Sélectionnez un élève</p> :
        loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        observations.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucune observation</p> : (
        <ul className="space-y-2">
          {observations.map((obs) => (
            <li key={obs.id} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{className(obs.class_id)}</span>
                <span className="text-xs text-slate-400">{obs.observation_date}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600 line-clamp-2">{obs.observation_text || obs.operational_objectives || '—'}</p>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 6. SUIVIS DES ÉLÈVES
// ============================================================
export function TrackingWidget({ onDelete, activeYearId }: WidgetProps) {
  const [trackings, setTrackings] = useState<TrackingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formStatus, setFormStatus] = useState('in_progress');
  const [saving, setSaving] = useState(false);

  async function loadTrackings() {
    try {
      const data = await trackingApi.list({ school_year_id: activeYearId ?? undefined });
      data.sort((a, b) => b.tracking_date.localeCompare(a.tracking_date));
      setTrackings(data.slice(0, 8));
    } catch { /* ignore */ }
  }

  useEffect(() => {
    (async () => {
      try { await loadTrackings(); } catch { /* ignore */ } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeYearId]);

  async function createTracking() {
    if (!formTitle.trim() || saving) return;
    setSaving(true);
    try {
      await trackingApi.create({
        title: formTitle.trim(),
        tracking_date: formDate,
        status: formStatus,
        school_year_id: activeYearId ?? undefined,
        source: 'manual',
      });
      setFormTitle('');
      setFormDate(new Date().toISOString().slice(0, 10));
      setFormStatus('in_progress');
      setShowForm(false);
      await loadTrackings();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  const statusColors: Record<string, string> = {
    not_started: 'bg-slate-100 text-slate-600',
    in_progress: 'bg-amber-100 text-amber-700',
    to_correct: 'bg-orange-100 text-orange-700',
    done: 'bg-primary-100 text-primary-700',
    not_submitted: 'bg-rose-100 text-rose-700',
  };
  const statusLabels: Record<string, string> = {
    not_started: 'Non commencé', in_progress: 'En cours', to_correct: 'À corriger',
    done: 'Terminé', not_submitted: 'Non remis',
  };

  return (
    <WidgetShell
      title="Suivis des élèves" icon={<TrendingUp className="h-4 w-4" />} onDelete={onDelete}
      action={<QuickAddPlusButton onClick={() => setShowForm(!showForm)} label="Ajouter un suivi" />}
    >
      {showForm && (
        <QuickAddForm
          onCancel={() => setShowForm(false)}
          onSave={createTracking}
          canSave={!!formTitle.trim() && !saving}
        >
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Titre du suivi..."
            className={`w-full ${QUICK_INPUT_CLASS}`}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className={QUICK_INPUT_CLASS}
            />
            <select
              value={formStatus}
              onChange={(e) => setFormStatus(e.target.value)}
              className={QUICK_INPUT_CLASS}
            >
              {Object.entries(statusLabels).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </QuickAddForm>
      )}
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        trackings.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucun suivi</p> : (
        <ul className="space-y-2">
          {trackings.map((t) => (
            <li key={t.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{t.title || 'Suivi'}</p>
                <p className="text-xs text-slate-400">{t.tracking_date}</p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium flex-shrink-0 ${statusColors[t.status] ?? statusColors.not_started}`}>
                {statusLabels[t.status] ?? t.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 7. NOTES
// ============================================================
export function NotesWidget({ onDelete, activeYearId, classes }: WidgetProps) {
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formClassId, setFormClassId] = useState<number | ''>('');
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  async function loadEvaluations() {
    try {
      const data = await evaluationsApi.list({ school_year_id: activeYearId ?? undefined });
      data.sort((a, b) => b.evaluation_date.localeCompare(a.evaluation_date));
      setEvaluations(data.slice(0, 6));
    } catch { /* ignore */ }
  }

  useEffect(() => {
    (async () => {
      try { await loadEvaluations(); } catch { /* ignore */ } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeYearId]);

  async function createEvaluation() {
    if (!formClassId || !formTitle.trim() || saving) return;
    setSaving(true);
    try {
      await evaluationsApi.create({
        class_id: formClassId,
        title: formTitle.trim(),
        evaluation_date: formDate,
        school_year_id: activeYearId ?? undefined,
      });
      setFormClassId('');
      setFormTitle('');
      setFormDate(new Date().toISOString().slice(0, 10));
      setShowForm(false);
      await loadEvaluations();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  function className(id: number) { return classes?.find((c) => c.id === id)?.name ?? '—'; }

  return (
    <WidgetShell
      title="Évaluations" icon={<GraduationCap className="h-4 w-4" />} onDelete={onDelete}
      action={<QuickAddPlusButton onClick={() => setShowForm(!showForm)} label="Ajouter une évaluation" />}
    >
      {showForm && (
        <QuickAddForm
          onCancel={() => setShowForm(false)}
          onSave={createEvaluation}
          canSave={!!formClassId && !!formTitle.trim() && !saving}
        >
          <select
            value={formClassId}
            onChange={(e) => setFormClassId(e.target.value ? parseInt(e.target.value, 10) : '')}
            className={`w-full ${QUICK_INPUT_CLASS}`}
          >
            <option value="">Choisir une classe...</option>
            {classes?.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Titre de l'évaluation..."
            className={`w-full ${QUICK_INPUT_CLASS}`}
          />
          <input
            type="date"
            value={formDate}
            onChange={(e) => setFormDate(e.target.value)}
            className={`w-full ${QUICK_INPUT_CLASS}`}
          />
        </QuickAddForm>
      )}
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        evaluations.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucune évaluation</p> : (
        <ul className="space-y-2">
          {evaluations.map((ev) => {
            const scored = ev.grades.filter((g) => gradeHasScore(g.status));
            const missing = ev.grades.length === 0;
            // YP-70 : le système de la classe pilote l'affichage — moyenne arrondie roundOfficial
            // si numérique ; « Appréciations » sinon. Défaut notes_1_6 si classe non résoluble.
            const system = normalizeGradingSystem(classes?.find((c) => c.id === ev.class_id)?.grading_system);
            const numeric = semesterIsNumeric(system, ev.semester ?? 1);
            const avg = numeric && scored.length > 0
              ? formatOfficial(scored.reduce((s, g) => s + g.score, 0) / scored.length, system)
              : numeric ? '—' : 'Appréciations';
            return (
              <li key={ev.id} className="rounded-lg border border-slate-100 px-3 py-2">
                <Link to={`/notes?eval=${ev.id}`} className="block group/ev">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-900 truncate group-hover/ev:text-primary-700 transition-colors">{ev.title}</span>
                    <span className="text-sm font-bold text-primary-600 flex-shrink-0">{avg}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{className(ev.class_id)}</span>
                    {missing && <span className="rounded-md bg-rose-100 px-2 py-0.5 text-xs text-rose-600">Résultats manquants</span>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 8. PLANS DE CLASSE
// ============================================================
export function PlansWidget({ onDelete, classes }: WidgetProps) {
  const [plans, setPlans] = useState<ClassPlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const allPlans: ClassPlanItem[] = [];
        for (const c of classes ?? []) {
          if (c.archived) continue;
          const p = await plansApi.list(c.id);
          allPlans.push(...p);
        }
        setPlans(allPlans);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, [classes]);

  function className(classId: number) { return classes?.find((c) => c.id === classId)?.name ?? '—'; }

  return (
    <WidgetShell title="Plans de classe" icon={<Layers className="h-4 w-4" />} onDelete={onDelete}>
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        plans.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucun plan</p> : (
        <div className="grid grid-cols-2 gap-2">
          {plans.slice(0, 6).map((p) => (
            <Link key={p.id} to={`/plans?class=${p.class_id}&plan=${p.id}`} className="rounded-xl border border-slate-100 px-3 py-2.5 transition hover:border-slate-200 hover:shadow-sm">
              <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
              <p className="text-xs text-slate-400">{className(p.class_id)}</p>
            </Link>
          ))}
        </div>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 9. GÉNÉRATEUR DE GROUPES
// ============================================================
export function GroupGeneratorWidget({ onDelete, classes, students }: WidgetProps) {
  const [classId, setClassId] = useState<number | ''>('');
  const [groupSize, setGroupSize] = useState(4);
  const [groups, setGroups] = useState<StudentItem[][]>([]);

  function generate() {
    if (!classId) return;
    const classStudents = (students ?? []).filter((s) => s.class_id === classId);
    const shuffled = [...classStudents].sort(() => Math.random() - 0.5);
    const result: StudentItem[][] = [];
    for (let i = 0; i < shuffled.length; i += groupSize) {
      result.push(shuffled.slice(i, i + groupSize));
    }
    setGroups(result);
  }

  return (
    <WidgetShell title="Générateur de groupes" icon={<Shuffle className="h-4 w-4" />} onDelete={onDelete}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <select value={classId} onChange={(e) => setClassId(e.target.value ? parseInt(e.target.value, 10) : '')} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none">
            <option value="">Classe...</option>
            {classes?.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input type="number" min={2} max={10} value={groupSize} onChange={(e) => setGroupSize(parseInt(e.target.value, 10) || 2)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none" />
        </div>
        <button onClick={generate} disabled={!classId} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-700 disabled:opacity-50">
          <Shuffle className="h-4 w-4" /> Générer les groupes
        </button>
        {groups.length > 0 && (
          <>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {groups.map((group, i) => (
                <div key={i} className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs font-bold text-primary-600 uppercase mb-1.5">Groupe {i + 1}</p>
                  <ul className="space-y-0.5">
                    {group.map((s) => <li key={s.id} className="text-sm text-slate-700">{s.firstname} {s.lastname}</li>)}
                  </ul>
                </div>
              ))}
            </div>
            <button onClick={generate} className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
              <RefreshCw className="h-4 w-4" /> Regénérer
            </button>
          </>
        )}
      </div>
    </WidgetShell>
  );
}

// ============================================================
// 10. HORLOGE
// ============================================================
export function ClockWidget({ onDelete }: WidgetProps) {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);

  const time = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const date = now.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const day = now.toLocaleDateString('fr-FR', { weekday: 'long' });

  return (
    <WidgetShell title="Horloge" icon={<Clock className="h-4 w-4" />} onDelete={onDelete}>
      <div className="flex flex-col items-center justify-center py-8 h-full">
        <p className="text-4xl font-bold text-slate-900 tabular-nums">{time}</p>
        <p className="mt-3 text-base font-medium text-slate-600 capitalize">{day}</p>
        <p className="mt-1 text-sm text-slate-400">{date}</p>
      </div>
    </WidgetShell>
  );
}

// ============================================================
// 11. ANNIVERSAIRES
// ============================================================
export function BirthdaysWidget({ onDelete, students }: WidgetProps) {
  const today = new Date();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();
  const weekEnd = new Date(today);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const birthdays = (students ?? []).map((s) => {
    if (!s.birthdate) return null;
    const parts = s.birthdate.split('-');
    if (parts.length < 2) return null;
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if (isNaN(month) || isNaN(day)) return null;
    const bdayThisYear = new Date(today.getFullYear(), month - 1, day);
    const diffDays = Math.round((bdayThisYear.getTime() - today.getTime()) / 86400000);
    const isToday = month === todayMonth && day === todayDay;
    const isThisWeek = diffDays >= 0 && diffDays <= 7;
    return { student: s, isToday, isThisWeek, diffDays, bdayThisYear };
  }).filter((x): x is NonNullable<typeof x> => x !== null && (x.isToday || x.isThisWeek))
    .sort((a, b) => a.diffDays - b.diffDays);

  return (
    <WidgetShell title="Anniversaires" icon={<Cake className="h-4 w-4" />} onDelete={onDelete}>
      {birthdays.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Aucun anniversaire cette semaine</p>
      ) : (
        <ul className="space-y-2">
          {birthdays.map((b) => (
            <li key={b.student.id} className="flex items-center gap-3 rounded-lg border border-slate-100 px-3 py-2">
              <div className={`flex h-9 w-9 items-center justify-center rounded-full ${b.isToday ? 'bg-amber-100' : 'bg-slate-100'}`}>
                <Cake className={`h-4 w-4 ${b.isToday ? 'text-amber-600' : 'text-slate-400'}`} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-900">{b.student.firstname} {b.student.lastname}</p>
                <p className="text-xs text-slate-400">
                  {b.isToday ? 'Anniversaire aujourd\'hui!' :
                    b.diffDays === 1 ? 'Anniversaire demain' :
                    `Anniversaire dans ${b.diffDays} jours`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 12. ABSENCES DU JOUR
// ============================================================
export function AbsencesWidget({ onDelete, activeYearId, students, classes }: WidgetProps) {
  const [absences, setAbsences] = useState<AbsenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formStudentId, setFormStudentId] = useState<number | ''>('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formReason, setFormReason] = useState('malade');
  const [saving, setSaving] = useState(false);

  const reasonLabels: Record<string, string> = { malade: 'Malade', vacances: 'Vacances', familial: 'Familial', autre: 'Autre' };

  async function loadAbsences() {
    try {
      const today = new Date().toISOString().split('T')[0];
      const data = await absencesApi.list({ school_year_id: activeYearId ?? undefined, absence_date: today });
      setAbsences(data);
    } catch { /* ignore */ }
  }

  useEffect(() => {
    (async () => {
      try { await loadAbsences(); } catch { /* ignore */ } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeYearId]);

  async function createAbsence() {
    if (!formStudentId || saving) return;
    setSaving(true);
    try {
      const st = students?.find((s) => s.id === formStudentId);
      await absencesApi.create({
        student_id: formStudentId,
        class_id: st?.class_id ?? null,
        absence_date: formDate,
        reason: formReason,
        school_year_id: activeYearId ?? undefined,
      });
      setFormStudentId('');
      setFormDate(new Date().toISOString().slice(0, 10));
      setFormReason('malade');
      setShowForm(false);
      await loadAbsences();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  function studentName(id: number) { const s = students?.find((st) => st.id === id); return s ? `${s.firstname} ${s.lastname}` : `#${id}`; }
  function className(id: number | null) { if (id === null) return '—'; return classes?.find((c) => c.id === id)?.name ?? '—'; }

  return (
    <WidgetShell
      title="Absences du jour" icon={<CalendarX className="h-4 w-4" />} onDelete={onDelete}
      action={<QuickAddPlusButton onClick={() => setShowForm(!showForm)} label="Ajouter une absence" />}
    >
      {showForm && (
        <QuickAddForm
          onCancel={() => setShowForm(false)}
          onSave={createAbsence}
          canSave={!!formStudentId && !saving}
        >
          <select
            value={formStudentId}
            onChange={(e) => setFormStudentId(e.target.value ? parseInt(e.target.value, 10) : '')}
            className={`w-full ${QUICK_INPUT_CLASS}`}
          >
            <option value="">Choisir un élève...</option>
            {students?.map((s) => {
              const cls = classes?.find((c) => c.id === s.class_id);
              return <option key={s.id} value={s.id}>{s.lastname} {s.firstname} ({cls?.name ?? '—'})</option>;
            })}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className={QUICK_INPUT_CLASS}
            />
            <select
              value={formReason}
              onChange={(e) => setFormReason(e.target.value)}
              className={QUICK_INPUT_CLASS}
            >
              {Object.entries(reasonLabels).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </QuickAddForm>
      )}
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        absences.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucune absence aujourd'hui</p> : (
        <ul className="space-y-2">
          {absences.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{studentName(a.student_id)}</p>
                <p className="text-xs text-slate-400">{className(a.class_id)} · {absenceDayPeriodLabel(a.day_period)}</p>
              </div>
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-600 flex-shrink-0">{reasonLabels[a.reason] ?? a.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 13. DEVOIRS EN ATTENTE
// ============================================================
export function HomeworkWidget({ onDelete, activeYearId, classes }: WidgetProps) {
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const data = await homeworkApi.list({ school_year_id: activeYearId ?? undefined });
        const today = new Date().toISOString().split('T')[0];
        const pending = data.filter((h) => h.week_start >= today || h.carried_over).slice(0, 8);
        setHomework(pending);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, [activeYearId]);

  function className(id: number | null) { if (id === null) return '—'; return classes?.find((c) => c.id === id)?.name ?? '—'; }

  return (
    <WidgetShell title="Devoirs en attente" icon={<FileText className="h-4 w-4" />} onDelete={onDelete}>
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        homework.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucun devoir en attente</p> : (
        <ul className="space-y-2">
          {homework.map((h) => (
            <li key={h.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
              <Circle className="h-4 w-4 text-slate-300 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{h.content || h.discipline}</p>
                <p className="text-xs text-slate-400">{className(h.class_id)} · {h.day_of_week}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 14. EXCEPTIONS D'HORAIRES
// ============================================================
export function ScheduleExceptionsWidget({ onDelete, activeYearId, classes }: WidgetProps) {
  const [exceptions, setExceptions] = useState<ScheduleExceptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState('other');
  const [formStartDate, setFormStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [formEndDate, setFormEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [formClassId, setFormClassId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);

  const typeLabels: Record<string, string> = { pool: 'Piscine', outing: 'Sortie', camp: 'Camp', event: 'Événement', holiday: 'Congé', other: 'Autre' };

  async function loadExceptions() {
    try {
      const data = await scheduleExceptionsApi.list({ school_year_id: activeYearId ?? undefined });
      const today = new Date().toISOString().split('T')[0];
      const upcoming = data.filter((e) => e.start_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date)).slice(0, 8);
      setExceptions(upcoming);
    } catch { /* ignore */ }
  }

  useEffect(() => {
    (async () => {
      try { await loadExceptions(); } catch { /* ignore */ } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeYearId]);

  async function createException() {
    if (!formTitle.trim() || saving) return;
    setSaving(true);
    try {
      await scheduleExceptionsApi.create({
        title: formTitle.trim(),
        type: formType,
        start_date: formStartDate,
        end_date: formEndDate || formStartDate,
        scope: formClassId ? 'class' : 'personal',
        class_id: formClassId || null,
        school_year_id: activeYearId ?? undefined,
      });
      setFormTitle('');
      setFormType('other');
      const today = new Date().toISOString().slice(0, 10);
      setFormStartDate(today);
      setFormEndDate(today);
      setFormClassId('');
      setShowForm(false);
      await loadExceptions();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  function className(id: number | null) { if (id === null) return '—'; return classes?.find((c) => c.id === id)?.name ?? '—'; }

  return (
    <WidgetShell
      title="Exceptions d'horaires" icon={<AlertCircle className="h-4 w-4" />} onDelete={onDelete}
      action={<QuickAddPlusButton onClick={() => setShowForm(!showForm)} label="Ajouter une exception" />}
    >
      {showForm && (
        <QuickAddForm
          onCancel={() => setShowForm(false)}
          onSave={createException}
          canSave={!!formTitle.trim() && !saving}
        >
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Titre de l'exception..."
            className={`w-full ${QUICK_INPUT_CLASS}`}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={formType}
              onChange={(e) => setFormType(e.target.value)}
              className={QUICK_INPUT_CLASS}
            >
              {Object.entries(typeLabels).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <select
              value={formClassId}
              onChange={(e) => setFormClassId(e.target.value ? parseInt(e.target.value, 10) : '')}
              className={QUICK_INPUT_CLASS}
            >
              <option value="">Personnelle</option>
              {classes?.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={formStartDate}
              onChange={(e) => setFormStartDate(e.target.value)}
              className={QUICK_INPUT_CLASS}
            />
            <input
              type="date"
              value={formEndDate}
              onChange={(e) => setFormEndDate(e.target.value)}
              className={QUICK_INPUT_CLASS}
            />
          </div>
        </QuickAddForm>
      )}
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        exceptions.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucune exception à venir</p> : (
        <ul className="space-y-2">
          {exceptions.map((e) => (
            <li key={e.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg flex-shrink-0" style={{ backgroundColor: e.color + '22' }}>
                <AlertCircle className="h-4 w-4" style={{ color: e.color }} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{e.title}</p>
                <p className="text-xs text-slate-400">{typeLabels[e.type] ?? e.type} · {e.start_date}{e.location && ` · ${e.location}`}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 15. STATISTIQUES RAPIDES
// ============================================================
export function StatsWidget({ onDelete, classes, students, activeYearId }: WidgetProps) {
  const [obsCount, setObsCount] = useState(0);
  const [absCount, setAbsCount] = useState(0);
  const [hwPending, setHwPending] = useState(0);
  const [trackActive, setTrackActive] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
        const [obs, abs, hw, tr] = await Promise.all([
          observationsApi.list({ school_year_id: activeYearId ?? undefined }),
          absencesApi.list({ school_year_id: activeYearId ?? undefined }),
          homeworkApi.list({ school_year_id: activeYearId ?? undefined }),
          trackingApi.list({ school_year_id: activeYearId ?? undefined }),
        ]);
        setObsCount(obs.filter((o) => o.observation_date >= monthStart).length);
        setAbsCount(computeAbsenceHalfDays(abs));
        const todayStr = now.toISOString().split('T')[0];
        setHwPending(hw.filter((h) => h.week_start >= todayStr || h.carried_over).length);
        setTrackActive(tr.filter((t) => t.status === 'in_progress' || t.status === 'to_correct').length);
      } catch { /* ignore */ }
    })();
  }, [activeYearId, classes, students]);

  const activeClasses = (classes ?? []).filter((c) => !c.archived).length;
  const stats = [
    { label: 'Classes', value: activeClasses, icon: BookOpen, color: 'text-primary-600 bg-primary-50' },
    { label: 'Élèves', value: students?.length ?? 0, icon: Users, color: 'text-blue-600 bg-blue-50' },
    { label: 'Obs. du mois', value: obsCount, icon: Eye, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Abs. du mois (demi-j.)', value: absCount, icon: CalendarX, color: 'text-rose-600 bg-rose-50' },
    { label: 'Devoirs en attente', value: hwPending, icon: FileText, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Suivis actifs', value: trackActive, icon: TrendingUp, color: 'text-amber-600 bg-amber-50' },
  ];

  return (
    <WidgetShell title="Statistiques rapides" icon={<TrendingUp className="h-4 w-4" />} onDelete={onDelete}>
      <div className="grid grid-cols-2 gap-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-center gap-2">
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${s.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className="text-2xl font-bold text-slate-900">{s.value}</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{s.label}</p>
            </div>
          );
        })}
      </div>
    </WidgetShell>
  );
}

// ============================================================
// 15. RAPPELS
// ============================================================
export function RemindersWidget({ onDelete, classes }: WidgetProps) {
  const { reminders, loading, soundEnabled, repeatCount, setRepeatCount, toggleSound, createReminder: ctxCreate, deleteReminder, markDone, reload } = useReminders();
  const [showForm, setShowForm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formTime, setFormTime] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formClassId, setFormClassId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [interviewStudentNames, setInterviewStudentNames] = useState<Record<number, string>>({});

  // Rappels créés hors du widget (leçon du journal) : rafraîchir à l'affichage du widget.
  useEffect(() => { reload(); }, [reload]);

  // Entretiens à venir : lecture seule, aucun rappel créé en base.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await interviewsApi.list();
        if (!cancelled) setInterviews(data);
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, []);

  async function createReminder() {
    if (!formTitle.trim() || saving) return;
    setSaving(true);
    try {
      await ctxCreate({
        title: formTitle.trim(),
        description: formDescription,
        reminder_date: formDate,
        reminder_time: formTime,
        class_id: formClassId,
        source: 'manual',
      });
      setFormTitle('');
      setFormDescription('');
      setFormTime('');
      setFormClassId(null);
      setShowForm(false);
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  const upcomingInterviews = useMemo(() => {
    return interviews
      .filter((it) => it.interview_date >= todayStr)
      .sort((a, b) => (a.interview_date + (a.interview_time || '')).localeCompare(b.interview_date + (b.interview_time || '')))
      .slice(0, 20);
  }, [interviews, todayStr]);

  const interviewClassIds = useMemo(
    () => [...new Set(upcomingInterviews.map((it) => it.class_id).filter((id): id is number => id !== null))],
    [upcomingInterviews],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const map: Record<number, string> = {};
      for (const cid of interviewClassIds) {
        try {
          const studs = await studentsApi.list(cid);
          for (const s of studs) map[s.id] = `${s.firstname} ${s.lastname}`;
        } catch { /* ignore */ }
      }
      if (!cancelled) setInterviewStudentNames(map);
    })();
    return () => { cancelled = true; };
  }, [interviewClassIds]);

  function isDue(r: ReminderItem): boolean {
    return r.reminder_date <= todayStr && (!r.reminder_time || r.reminder_time <= new Date().toTimeString().slice(0, 5));
  }

  function formatDate(d: string): string {
    return new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  }

  return (
    <WidgetShell
      title="Rappels" icon={<Bell className="h-4 w-4" />} onDelete={onDelete}
      action={
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`transition ${showSettings ? 'text-primary-600' : 'text-slate-400 hover:text-primary-600'}`}
            title="Paramètres du rappel"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            onClick={toggleSound}
            className="text-slate-400 hover:text-primary-600 transition"
            title={soundEnabled ? 'Désactiver le son' : 'Activer le son'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-1 rounded-lg bg-primary-50 px-2 py-1 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
          >
            <Plus className="h-3 w-3" />
            Rappel
          </button>
        </div>
      }
    >
      {showSettings && (
        <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Durée de l'alerte</span>
            <span className="text-[11px] text-slate-400">Nombre de bips</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {([1, 2, 3, 5] as const).map((n) => (
              <button
                key={n}
                onClick={() => setRepeatCount(n)}
                className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  repeatCount === n
                    ? 'border-primary-500 bg-primary-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-primary-300 hover:text-primary-700'
                }`}
              >
                {n}×
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">
            Le son se répète {repeatCount} fois avec une courte pause entre chaque bip.
          </p>
        </div>
      )}

      {showForm && (
        <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Titre du rappel..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none"
            />
            <input
              type="time"
              value={formTime}
              onChange={(e) => setFormTime(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none"
            />
          </div>
          <textarea
            value={formDescription}
            onChange={(e) => setFormDescription(e.target.value)}
            placeholder="Description (optionnel)..."
            rows={2}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
          />
          <select
            value={formClassId ?? ''}
            onChange={(e) => setFormClassId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none"
          >
            <option value="">Rappel privé</option>
            {classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="flex items-center justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="text-xs text-slate-500 hover:text-slate-700">Annuler</button>
            <button
              onClick={createReminder}
              disabled={!formTitle.trim() || saving}
              className="flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-primary-700 disabled:opacity-50"
            >
              <Plus className="h-3 w-3" />
              Créer
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-slate-400">Chargement...</p>
      ) : reminders.length === 0 && upcomingInterviews.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Aucun rappel. Cliquez sur « Rappel » pour en créer un.</p>
      ) : (
        <>
          {upcomingInterviews.length > 0 && (
            <ul className="space-y-2 mb-3">
              {upcomingInterviews.map((it) => {
                const studentName = interviewStudentNames[it.student_id] ?? 'Élève';
                return (
                  <li
                    key={`interview-${it.id}`}
                    className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 transition"
                  >
                    <Handshake className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">Entretien</span>
                        <span className="text-sm font-medium text-slate-800 truncate">{it.main_subject || 'Sans sujet'}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                        <span>{formatDate(it.interview_date)}</span>
                        {it.interview_time && <span>· {it.interview_time}</span>}
                        <span>· {studentName}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {reminders.length > 0 && (
            <ul className="space-y-2">
          {reminders.slice(0, 20).map((r) => {
            const due = isDue(r) && !r.triggered;
            const overdue = r.reminder_date < todayStr && !r.triggered;
            return (
              <li
                key={r.id}
                className={`group flex items-start gap-2 rounded-lg border px-3 py-2 transition ${
                  r.triggered ? 'border-slate-100 bg-slate-50/50 opacity-60'
                  : due ? 'border-amber-300 bg-amber-50'
                  : overdue ? 'border-rose-200 bg-rose-50'
                  : 'border-slate-100 bg-white hover:bg-slate-50'
                }`}
              >
                <CalendarClock className={`mt-0.5 h-4 w-4 flex-shrink-0 ${due ? 'text-amber-600' : overdue ? 'text-rose-500' : 'text-slate-400'}`} />
                <div className="flex-1 min-w-0">
                  <div className={`text-sm font-medium ${r.triggered ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                    {r.title}
                  </div>
                  {r.description && <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{r.description}</p>}
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                    <span>{formatDate(r.reminder_date)}</span>
                    {r.reminder_time && <span>· {r.reminder_time}</span>}
                    {r.class_id && <span>· {classes?.find((c) => c.id === r.class_id)?.name ?? 'Classe'}</span>}
                    {r.source === 'specifics' && <span className="text-primary-500">· depuis leçon</span>}
                  </div>
                </div>
                {!r.triggered && (
                  <button
                    onClick={() => markDone(r)}
                    className="text-slate-300 hover:text-green-600 transition flex-shrink-0"
                    title="Marquer comme fait"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => deleteReminder(r.id)}
                  className="text-slate-300 hover:text-rose-500 transition flex-shrink-0"
                  title="Supprimer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
          )}
        </>
      )}
    </WidgetShell>
  );
}

// ============================================================
// 16. TO-DO LIST
// ============================================================
export function TodoWidget({ onDelete }: WidgetProps) {
  const [tasks, setTasks] = useState<TodoTaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadTasks() {
    try {
      const data = await todosApi.list();
      setTasks(data);
    } catch { /* ignore */ }
  }

  useEffect(() => {
    (async () => {
      try { await loadTasks(); } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, []);

  async function createTask() {
    if (!formTitle.trim() || saving) return;
    setSaving(true);
    try {
      await todosApi.create({ title: formTitle.trim() });
      setFormTitle('');
      setShowForm(false);
      await loadTasks();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  async function toggleTask(t: TodoTaskItem) {
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)));
    try {
      await todosApi.update(t.id, { done: !t.done });
      await loadTasks();
    } catch { /* ignore */ await loadTasks(); }
  }

  function startEdit(t: TodoTaskItem) {
    setEditingId(t.id);
    setEditTitle(t.title);
  }

  async function saveEdit() {
    if (editingId === null || !editTitle.trim()) return;
    try {
      await todosApi.update(editingId, { title: editTitle.trim() });
      setEditingId(null);
      setEditTitle('');
      await loadTasks();
    } catch { /* ignore */ }
  }

  async function confirmDelete() {
    if (deleteId === null || deleting) return;
    setDeleting(true);
    try {
      await todosApi.delete(deleteId);
      setDeleteId(null);
      await loadTasks();
    } catch { /* ignore */ } finally { setDeleting(false); }
  }

  const active = tasks.filter((t) => !t.done);
  const completed = tasks.filter((t) => t.done);
  const ordered = [...active, ...completed];

  return (
    <WidgetShell
      title="To-do list" icon={<Circle className="h-4 w-4" />} onDelete={onDelete}
      action={<QuickAddPlusButton onClick={() => setShowForm(!showForm)} label="Ajouter une tâche" />}
    >
      {showForm && (
        <QuickAddForm
          onCancel={() => setShowForm(false)}
          onSave={createTask}
          canSave={!!formTitle.trim() && !saving}
          saveLabel="Ajouter"
        >
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') createTask(); }}
            placeholder="Nouvelle tâche..."
            className={`w-full ${QUICK_INPUT_CLASS}`}
            autoFocus
          />
        </QuickAddForm>
      )}
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        ordered.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucune tâche. Cliquez sur « + » pour en ajouter une.</p> : (
        <ul className="space-y-2">
          {ordered.map((t) => (
            <li
              key={t.id}
              className={`group flex items-start gap-2 rounded-lg border px-3 py-2 transition ${
                t.done ? 'border-slate-100 bg-slate-50/60 opacity-60' : 'border-slate-100 bg-white hover:bg-slate-50'
              }`}
            >
              <button
                onClick={() => toggleTask(t)}
                className="mt-0.5 flex-shrink-0"
                title={t.done ? 'Marquer comme à faire' : 'Marquer comme terminée'}
              >
                {t.done
                  ? <CheckCircle2 className="h-4 w-4 text-green-600" />
                  : <Circle className="h-4 w-4 text-slate-300 transition hover:text-primary-500" />}
              </button>
              {editingId === t.id ? (
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveEdit();
                    if (e.key === 'Escape') { setEditingId(null); setEditTitle(''); }
                  }}
                  autoFocus
                  className={`flex-1 min-w-0 ${QUICK_INPUT_CLASS}`}
                />
              ) : (
                <span
                  onDoubleClick={() => !t.done && startEdit(t)}
                  className={`flex-1 min-w-0 text-sm ${t.done ? 'text-slate-400 line-through' : 'text-slate-800'}`}
                  title="Double-cliquez pour modifier"
                >
                  {t.title}
                </span>
              )}
              {editingId === t.id ? (
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={saveEdit}
                    disabled={!editTitle.trim()}
                    className="text-xs font-medium text-primary-600 hover:text-primary-700 disabled:opacity-50"
                  >
                    OK
                  </button>
                  <button
                    onClick={() => { setEditingId(null); setEditTitle(''); }}
                    className="text-xs text-slate-400 hover:text-slate-600"
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1 flex-shrink-0">
                  {!t.done && (
                    <button
                      onClick={() => startEdit(t)}
                      className="text-slate-300 hover:text-primary-600 transition"
                      title="Modifier"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => setDeleteId(t.id)}
                    className="text-slate-300 hover:text-rose-500 transition"
                    title="Supprimer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={deleteId !== null}
        title="Supprimer la tâche"
        message="Cette tâche sera définitivement supprimée."
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </WidgetShell>
  );
}

// ============================================================
// 17. PLAN DE SEMAINE
// ============================================================
// Format local YYYY-MM-DD (jamais UTC : évite le décalage de jour en Europe/Zurich)
function toLocalDateStr(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const WEEK_DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

interface WeekPlanEntry {
  dayName: string;
  dateStr: string;
  isToday: boolean;
  time: string;
  endTime: string;
  text: string;
  className: string;
  bgColor: string;
  borderColor: string;
  isException: boolean;
  isInterview: boolean;
  slotId: string;
  classScheduleId: number;
}

export function WeekPlanWidget({ onDelete, activeYearId, classes }: WidgetProps) {
  const [entries, setEntries] = useState<WeekPlanEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const [allSchedules, excData, interviewData] = await Promise.all([
          schedulesApi.listClassSchedules(),
          scheduleExceptionsApi.list(activeYearId ? { school_year_id: activeYearId } : undefined),
          interviewsApi.list(),
        ]);

        const monday = new Date();
        monday.setHours(0, 0, 0, 0);
        monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekOffset * 7);

        const todayStr = toLocalDateStr(new Date());

        const allEntries: WeekPlanEntry[] = [];
        for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
          const day = new Date(monday);
          day.setDate(monday.getDate() + dayIndex);
          const dateStr = toLocalDateStr(day);
          const dayName = DAY_MAP[String(day.getDay())] ?? '';

          for (const sched of allSchedules) {
            const cls = classes?.find((c) => c.id === sched.class_id);
            const clsName = cls?.name ?? '';
            for (const slot of sched.slots) {
              if (slot.day !== dayName) continue;

              const replacement = excData.find((exc) => {
                if (!exc.affects_slots) return false;
                if (!dateInRange(dateStr, exc.start_date, exc.end_date)) return false;
                if (exc.class_id !== null && exc.class_id !== sched.class_id) return false;
                if (exc.all_day) return true;
                if (!exc.start_time || !exc.end_time) return true;
                return timeOverlaps(slot.start_time, slot.end_time, exc.start_time, exc.end_time);
              });

              let text = slot.custom_discipline || slot.discipline || '—';
              let bgColor = slot.bg_color || '#f1f5f9';
              let borderColor = slot.border_color || '#cbd5e1';
              let isException = false;
              if (replacement) {
                text = exceptionDisplayName(replacement);
                bgColor = replacement.color || '#f59e0b';
                borderColor = replacement.color || '#f59e0b';
                isException = true;
              }

              allEntries.push({
                dayName,
                dateStr,
                isToday: dateStr === todayStr,
                time: slot.start_time,
                endTime: slot.end_time,
                text,
                className: clsName,
                bgColor,
                borderColor,
                isException,
                isInterview: false,
                slotId: slot.id,
                classScheduleId: sched.id,
              });
            }
          }

          // Entretiens du jour (YP-82C) : heure + sujet, intégrés au tri chronologique
          for (const it of interviewData) {
            if (it.interview_date !== dateStr) continue;
            allEntries.push({
              dayName,
              dateStr,
              isToday: dateStr === todayStr,
              time: it.interview_time || '',
              endTime: '',
              text: it.main_subject ? `Entretien - ${it.main_subject}` : 'Entretien',
              className: '',
              bgColor: '#ecfdf5',
              borderColor: '#10b981',
              isException: false,
              isInterview: true,
              slotId: '',
              classScheduleId: 0,
            });
          }

          // Exceptions all-day without touching specific slots (e.g. holidays) get their own row
          const allDayFree = excData.filter((exc) => {
            if (!dateInRange(dateStr, exc.start_date, exc.end_date)) return false;
            if (!exc.all_day) return false;
            if (exc.class_id !== null) return false;
            return !allEntries.some((e) => e.dateStr === dateStr && e.isException);
          });
          for (const exc of allDayFree) {
            allEntries.push({
              dayName,
              dateStr,
              isToday: dateStr === todayStr,
              time: '',
              endTime: '',
              text: exceptionDisplayName(exc),
              className: 'Journée',
              bgColor: exc.color || '#f59e0b',
              borderColor: exc.color || '#f59e0b',
              isException: true,
              isInterview: false,
              slotId: '',
              classScheduleId: 0,
            });
          }
        }
        setEntries(allEntries);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, [activeYearId, classes, weekOffset]);

  const weekLabel = (() => {
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekOffset * 7);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const fmt = (d: Date) => d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
    return `${fmt(monday)} – ${fmt(sunday)}`;
  })();

  const daysWithData = WEEK_DAYS.filter((d) => entries.some((e) => e.dayName === d));

  return (
    <WidgetShell
      title="Plan de semaine" icon={<Calendar className="h-4 w-4" />} onDelete={onDelete}
      action={
        <div className="flex items-center gap-1">
          <button onClick={() => setWeekOffset(weekOffset - 1)} className="rounded px-1.5 py-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-primary-600" title="Semaine précédente">‹</button>
          <span className="text-xs font-medium text-slate-600">{weekLabel}</span>
          <button onClick={() => setWeekOffset(weekOffset + 1)} className="rounded px-1.5 py-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-primary-600" title="Semaine suivante">›</button>
        </div>
      }
    >
      {loading ? (
        <p className="py-6 text-center text-sm text-slate-400">Chargement...</p>
      ) : daysWithData.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Aucune leçon cette semaine</p>
      ) : (
        <div className="overflow-x-auto -mx-4 px-4">
          <div className="grid grid-cols-5 gap-2 min-w-[640px]">
            {WEEK_DAYS.slice(0, 5).map((dayName) => {
              const dayEntries = entries.filter((e) => e.dayName === dayName).sort((a, b) => a.time.localeCompare(b.time));
              const isToday = dayEntries.some((e) => e.isToday);
              const dateLabel = dayEntries[0]
                ? new Date(dayEntries[0].dateStr + 'T00:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
                : '';
              return (
                <div key={dayName} className={`rounded-xl border p-2 ${isToday ? 'border-primary-300 bg-primary-50/40' : 'border-slate-100 bg-slate-50/40'}`}>
                  <div className={`mb-1.5 text-center text-xs font-semibold ${isToday ? 'text-primary-700' : 'text-slate-500'}`}>
                    {dayName}
                  </div>
                  {dateLabel && <div className="mb-1.5 text-center text-[10px] text-slate-400">{dateLabel}</div>}
                  {dayEntries.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-slate-300">—</p>
                  ) : (
                    <ul className="space-y-1">
                      {dayEntries.map((e, i) => {
                        const isExceptionOnly = (e.isException || e.isInterview) && !e.slotId;
                        const body = (
                          <>
                            {e.time && <span className="block w-full truncate text-[10px] font-semibold tabular-nums text-slate-500">{e.time}</span>}
                            <span className="block w-full truncate text-[11px] font-medium text-slate-800">{e.text}</span>
                            {e.className && <span className="block w-full truncate text-[10px] text-slate-500">{e.isException ? 'Exception' : e.className}</span>}
                          </>
                        );
                        const style = {
                          borderLeftColor: e.borderColor,
                          backgroundColor: e.bgColor.length === 7 ? e.bgColor + '40' : e.bgColor,
                        };
                        return isExceptionOnly ? (
                          <li key={i} className="rounded-md border-l-4 px-1.5 py-1" style={style} title={e.isInterview ? 'Entretien' : undefined}>{body}</li>
                        ) : (
                          <li key={i}>
                            <Link
                              to={`/journal?date=${e.dateStr}&slot=${encodeURIComponent(e.slotId)}&cs=${e.classScheduleId}`}
                              className="block rounded-md border-l-4 px-1.5 py-1 transition hover:brightness-95 hover:shadow-sm"
                              style={style}
                              title={`Ouvrir dans le journal — ${e.className}`}
                            >
                              {body}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </WidgetShell>
  );
}

// ============================================================
// ============================================================
// YP-91 : LIENS (raccourcis personnalisés, multi-instances)
// ============================================================
interface LinkItem { id: string; name: string; color: string; url: string; }

const LINK_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function LinksWidget({ onDelete, config, onConfigChange }: WidgetProps) {
  const cfg = (config ?? {}) as Record<string, unknown>;
  const links: LinkItem[] = Array.isArray(cfg?.links)
    ? (cfg.links as LinkItem[]).filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string' && typeof l.url === 'string')
    : [];
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(LINK_COLORS[0]);
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState('');

  function persist(newLinks: LinkItem[]) {
    onConfigChange?.({ links: newLinks });
  }

  function openCreate() {
    setEditingId(null);
    setName('');
    setColor(LINK_COLORS[0]);
    setUrl('');
    setUrlError('');
    setShowForm(true);
  }

  function openEdit(link: LinkItem) {
    setEditingId(link.id);
    setName(link.name);
    setColor(LINK_COLORS.includes(link.color) ? link.color : LINK_COLORS[0]);
    setUrl(link.url);
    setUrlError('');
    setShowForm(true);
  }

  function save() {
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName || !trimmedUrl) return;
    if (!isValidHttpUrl(trimmedUrl)) {
      setUrlError('L\'URL doit commencer par http:// ou https://');
      return;
    }
    if (editingId === null) {
      persist([...links, { id: String(Date.now()), name: trimmedName, color, url: trimmedUrl }]);
    } else {
      persist(links.map((l) => (l.id === editingId ? { ...l, name: trimmedName, color, url: trimmedUrl } : l)));
    }
    setShowForm(false);
  }

  function remove(id: string) {
    persist(links.filter((l) => l.id !== id));
  }

  return (
    <WidgetShell
      title="Liens" icon={<ExternalLink className="h-4 w-4" />} onDelete={onDelete}
      action={!showForm ? <QuickAddPlusButton onClick={openCreate} label="Ajouter un lien" /> : undefined}
    >
      {showForm && (
        <QuickAddForm onCancel={() => setShowForm(false)} onSave={save} canSave={!!name.trim() && !!url.trim()} saveLabel={editingId === null ? 'Créer' : 'Enregistrer'}>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom du lien"
            className={`w-full ${QUICK_INPUT_CLASS}`}
          />
          <input
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); setUrlError(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
            placeholder="https://..."
            className={`w-full ${QUICK_INPUT_CLASS} ${urlError ? 'border-danger-400' : ''}`}
          />
          {urlError && <p className="text-xs text-danger-600">{urlError}</p>}
          <div className="flex flex-wrap gap-2">
            {LINK_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`h-6 w-6 rounded-full border-2 transition hover:scale-110 ${color === c ? 'border-slate-900' : 'border-transparent ring-1 ring-slate-200'}`}
                style={{ backgroundColor: c }}
                title="Couleur du lien"
              />
            ))}
          </div>
        </QuickAddForm>
      )}
      {links.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Aucun lien enregistré</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {links.map((link) => (
            <div key={link.id} className="group relative flex items-center gap-2.5 rounded-xl border border-slate-100 bg-white px-3 py-2.5 transition-all duration-200 hover:shadow-md hover:border-primary-200 hover:-translate-y-0.5">
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-1 items-center gap-2.5 min-w-0"
                title={link.url}
              >
                <span
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
                  style={{ backgroundColor: link.color }}
                >
                  <ExternalLink className="h-4 w-4" />
                </span>
                <span className="truncate text-xs font-semibold text-slate-700 group-hover:text-primary-700">{link.name}</span>
              </a>
              <div className="flex flex-shrink-0 items-center opacity-0 transition group-hover:opacity-100">
                <button onClick={() => openEdit(link)} className="p-1 text-slate-300 transition hover:text-primary-600" title="Modifier">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => remove(link.id)} className="p-1 text-slate-300 transition hover:text-danger-500" title="Supprimer">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </WidgetShell>
  );
}

// ============================================================
// YP-91 : MATÉRIEL (liste de matériel à commander)
// ============================================================
interface MaterialItem { id: string; text: string; ordered: boolean; }

export function MaterialWidget({ onDelete, config, onConfigChange }: WidgetProps) {
  const cfg = (config ?? {}) as Record<string, unknown>;
  const items: MaterialItem[] = Array.isArray(cfg?.items)
    ? (cfg.items as MaterialItem[]).filter((i) => i && typeof i.id === 'string' && typeof i.text === 'string' && typeof i.ordered === 'boolean')
    : [];
  const [input, setInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  function persist(newItems: MaterialItem[]) {
    onConfigChange?.({ items: newItems });
  }

  function addItem() {
    const trimmed = input.trim();
    if (!trimmed) return;
    persist([...items, { id: String(Date.now()), text: trimmed, ordered: false }]);
    setInput('');
  }

  function toggle(id: string) {
    persist(items.map((i) => (i.id === id ? { ...i, ordered: !i.ordered } : i)));
  }

  function saveEdit() {
    const trimmed = editText.trim();
    if (editingId === null || !trimmed) return;
    persist(items.map((i) => (i.id === editingId ? { ...i, text: trimmed } : i)));
    setEditingId(null);
    setEditText('');
  }

  function remove(id: string) {
    if (editingId === id) {
      setEditingId(null);
      setEditText('');
    }
    persist(items.filter((i) => i.id !== id));
  }

  // Tri : non commandés en premier, commandés ensuite (ordre d'ajout conservé dans chaque groupe).
  const ordered = [...items.filter((i) => !i.ordered), ...items.filter((i) => i.ordered)];

  return (
    <WidgetShell
      title="Matériel" icon={<Package className="h-4 w-4" />} onDelete={onDelete}
    >
      <div className="flex gap-2 mb-3">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') addItem(); }}
          placeholder="Ajouter du matériel..."
          className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
        />
        <button onClick={addItem} className="flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-primary-700">
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Aucun matériel enregistré</p>
      ) : (
        <div className="space-y-2">
          {ordered.map((item) => (
            <div key={item.id} className="group flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              <input
                type="checkbox"
                checked={item.ordered}
                onChange={() => toggle(item.id)}
                className="h-4 w-4 flex-shrink-0 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                title={item.ordered ? 'Marquer comme non commandé' : 'Marquer comme commandé'}
              />
              {editingId === item.id ? (
                <input
                  type="text"
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(); }}
                  autoFocus
                  className={`flex-1 ${QUICK_INPUT_CLASS} py-1`}
                />
              ) : (
                <span
                  className={`flex-1 text-sm ${item.ordered ? 'text-slate-400 line-through' : 'text-slate-700'}`}
                  onDoubleClick={() => { setEditingId(item.id); setEditText(item.text); }}
                  title="Double-cliquez pour modifier"
                >
                  {item.text}
                </span>
              )}
              {editingId === item.id ? (
                <button onClick={saveEdit} className="p-1 text-slate-300 transition hover:text-success-600" title="Enregistrer">
                  <CheckCircle2 className="h-4 w-4" />
                </button>
              ) : (
                <button onClick={() => { setEditingId(item.id); setEditText(item.text); }} className="p-1 text-slate-300 opacity-0 transition hover:text-primary-600 group-hover:opacity-100" title="Modifier">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              <button onClick={() => remove(item.id)} className="p-1 text-slate-300 opacity-0 transition hover:text-danger-500 group-hover:opacity-100" title="Supprimer">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </WidgetShell>
  );
}

// ============================================================
// WIDGET PROPS + REGISTRY
// ============================================================
export interface WidgetProps {
  onDelete?: () => void;
  config?: Record<string, unknown>;
  onConfigChange?: (config: Record<string, unknown>) => void;
  activeYearId?: number | null;
  classes?: ClassItem[];
  students?: StudentItem[];
}

// ============================================================
// YP-58 : DERNIÈRES ÉVALUATIONS
// ============================================================
export function RecentEvaluationsWidget({ onDelete, activeYearId, classes }: WidgetProps) {
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await evaluationsApi.list({ school_year_id: activeYearId ?? undefined });
        if (!cancelled) {
          setEvaluations([...data].sort((a, b) => b.evaluation_date.localeCompare(a.evaluation_date)).slice(0, 8));
        }
      } catch { if (!cancelled) setEvaluations([]); } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [activeYearId]);

  return (
    <WidgetShell title="Dernières évaluations" icon={<GraduationCap className="h-4 w-4" />} onDelete={onDelete}>
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Chargement...</p> :
        evaluations.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Aucune évaluation</p> : (
        <ul className="space-y-2">
          {evaluations.map((e) => {
            // YP-70 : affichage selon le système — score arrondi si numérique, appréciation sinon
            const system = normalizeGradingSystem(classes?.find((c) => c.id === e.class_id)?.grading_system);
            const numeric = semesterIsNumeric(system, e.semester ?? 1);
            const lastGrade = e.grades.find((g) => gradeHasScore(g.status));
            const resultLabel = numeric
              ? lastGrade ? formatOfficial(lastGrade.score, system) : '—'
              : lastGrade ? appreciationLabel(lastGrade.appreciation ?? '') : '—';
            return (
              <li key={e.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{e.title || '—'}</p>
                  <p className="text-xs text-slate-400 truncate">{e.evaluation_date} · {classes?.find((c) => c.id === e.class_id)?.name ?? '—'}</p>
                </div>
                <span className="text-xs font-medium text-slate-500 flex-shrink-0">{resultLabel}</span>
                <Link to="/notes" className="text-xs font-medium text-primary-600 hover:text-primary-700 flex-shrink-0">Ouvrir</Link>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetShell>
  );
}

// ============================================================
// YP-58 : CRÉATION RAPIDE
// ============================================================
const QUICK_ACTIONS = [
  { to: '/observations', label: 'Nouvelle observation', icon: Eye, grad: 'from-success-400 to-success-500' },
  { to: '/notes', label: 'Nouvelle évaluation', icon: GraduationCap, grad: 'from-pinkaccent-400 to-pinkaccent-500' },
  { to: '/journal', label: 'Nouveau journal', icon: ClipboardList, grad: 'from-warning-400 to-warning-500' },
  { to: '/absences', label: 'Nouvelle absence', icon: CalendarX, grad: 'from-danger-400 to-danger-500' },
];

export function QuickActionsWidget({ onDelete }: WidgetProps) {
  return (
    <WidgetShell title="Création rapide" icon={<Plus className="h-4 w-4" />} onDelete={onDelete}>
      <div className="grid grid-cols-2 gap-2">
        {QUICK_ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <Link key={a.to + a.label} to={a.to} className="group flex items-center gap-2.5 rounded-xl border border-slate-100 bg-white px-3 py-2.5 transition-all duration-200 hover:shadow-md hover:border-primary-200 hover:-translate-y-0.5">
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${a.grad} text-white flex-shrink-0 shadow-sm`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-slate-700 group-hover:text-primary-700 truncate">{a.label}</span>
            </Link>
          );
        })}
      </div>
    </WidgetShell>
  );
}

export const WIDGET_REGISTRY: Record<string, (props: WidgetProps) => React.ReactNode> = {
  notepad: (p) => <NotepadWidget {...p} />,
  shortcuts: (p) => <ShortcutsWidget {...p} />,
  journal: (p) => <JournalWidget {...p} />,
  observations: (p) => <ObservationsWidget {...p} />,
  'student-observations': (p) => <StudentObservationsWidget {...p} />,
  tracking: (p) => <TrackingWidget {...p} />,
  notes: (p) => <NotesWidget {...p} />,
  plans: (p) => <PlansWidget {...p} />,
  'group-generator': (p) => <GroupGeneratorWidget {...p} />,
  clock: (p) => <ClockWidget {...p} />,
  birthdays: (p) => <BirthdaysWidget {...p} />,
  absences: (p) => <AbsencesWidget {...p} />,
  homework: (p) => <HomeworkWidget {...p} />,
  'schedule-exceptions': (p) => <ScheduleExceptionsWidget {...p} />,
  stats: (p) => <StatsWidget {...p} />,
  'reminders': (p) => <RemindersWidget {...p} />,
  'todo': (p) => <TodoWidget {...p} />,
  'week-plan': (p) => <WeekPlanWidget {...p} />,
  'recent-evaluations': (p) => <RecentEvaluationsWidget {...p} />,
  'quick-actions': (p) => <QuickActionsWidget {...p} />,
  links: (p) => <LinksWidget {...p} />,
  material: (p) => <MaterialWidget {...p} />,
};
