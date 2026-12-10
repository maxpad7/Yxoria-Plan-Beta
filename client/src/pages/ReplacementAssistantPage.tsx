import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar, Clock, BookCheck, Handshake, BellRing, BookHeart,
  ChevronLeft, ChevronRight, NotebookPen, Loader2, CalendarX2, ClipboardCheck, Users, FileDown, AlertTriangle,
  ClipboardPaste, X, Trash2,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import {
  schedulesApi, homeworkApi, interviewsApi, remindersApi,
  carnetApi, daySummariesApi, journalApi,
  observationsApi, trackingApi, absencesApi, behaviorReportsApi,
  type ScheduleItem, type ClassScheduleItem, type HomeworkItem,
  type InterviewItem, type ReminderItem, type CarnetNoteItem,
  type DaySummaryItem, type JournalEntry, type ClassItem,
  type ObservationItem, type TrackingItem, type AbsenceItem,
  type BehaviorReportItem,
} from '@/lib/api';
import { classesApi, studentsApi, replacementReportsApi, type StudentItem, type ReplacementReportItem } from '@/lib/api';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import type { LessonContent } from '@/lib/journal-types';

// YP — Assistant de remplacement, Phase 1 : vue LECTURE SEULE d'une journée.
// Aucune écriture, aucune modification des modules existants, aucune migration.

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayISO(): string {
  return toISODate(new Date());
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

function mondayOf(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  const dow = d.getDay(); // 0 = dimanche
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return toISODate(d);
}

function dayNameOf(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  const dow = d.getDay();
  return DAY_NAMES[dow === 0 ? -1 : dow - 1] ?? '';
}

function formatDateFr(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
}

function timeOfDatetime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

interface AssistantData {
  schedules: ScheduleItem[];
  classSchedules: ClassScheduleItem[];
  journal: JournalEntry[];
  homeworks: HomeworkItem[];
  interviews: InterviewItem[];
  reminders: ReminderItem[];
  notes: CarnetNoteItem[];
  summaries: DaySummaryItem[];
  observations: ObservationItem[];
  trackings: TrackingItem[];
  absences: AbsenceItem[];
  behaviors: BehaviorReportItem[];
}

interface Row {
  time: string;
  title: string;
  detail: string;
  kind: 'lesson' | 'journal' | 'homework' | 'interview' | 'reminder' | 'note';
}

const KIND_STYLES: Record<Row['kind'], { bg: string; label: string }> = {
  lesson: { bg: 'bg-primary-50 border-primary-200', label: 'Horaire' },
  journal: { bg: 'bg-secondary-50 border-secondary-200', label: 'Journal' },
  homework: { bg: 'bg-amber-50 border-amber-200', label: 'Devoir' },
  interview: { bg: 'bg-rose-50 border-rose-200', label: 'Entretien' },
  reminder: { bg: 'bg-orange-50 border-orange-200', label: 'Rappel' },
  note: { bg: 'bg-slate-50 border-slate-200', label: 'Carnet' },
};

export default function ReplacementAssistantPage() {
  const { canAccessClass, alias } = useAuth();
  const { activeYear } = useSchoolYear();
  const [date, setDate] = useState<string>(todayISO());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<AssistantData | null>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  // Phase 8 : comptes-rendus de remplacement (Alias = rédaction, titulaire = lecture).
  const [reports, setReports] = useState<ReplacementReportItem[]>([]);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportSummary, setReportSummary] = useState('');
  const [reportImportant, setReportImportant] = useState('');
  const [editingReport, setEditingReport] = useState<ReplacementReportItem | null>(null);
  const [savingReport, setSavingReport] = useState(false);
  const [reportError, setReportError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [schedules, classSchedules, homeworks, interviews, reminders, notes, summaries, observations, trackings, absences, behaviors] = await Promise.all([
        schedulesApi.list(),
        schedulesApi.listClassSchedules(),
        homeworkApi.list(),
        interviewsApi.list(),
        remindersApi.list(),
        carnetApi.list(),
        daySummariesApi.list(),
        observationsApi.list().catch(() => [] as ObservationItem[]),
        trackingApi.list().catch(() => [] as TrackingItem[]),
        absencesApi.list().catch(() => [] as AbsenceItem[]),
        behaviorReportsApi.list().catch(() => [] as BehaviorReportItem[]),
      ]);
      // Journal : liste complète (une seule requête) puis filtrage par date côté client.
      const journalEntries = await journalApi.listAll().catch(() => [] as JournalEntry[]);
      setClasses(await classesApi.list().catch(() => []));
      setStudents(await studentsApi.list().catch(() => []));
      setData({ schedules, classSchedules, journal: journalEntries, homeworks, interviews, reminders, notes, summaries, observations, trackings, absences, behaviors });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur lors du chargement');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Phase 8 : chargement des comptes-rendus (les siens pour l'Alias, tous pour le titulaire).
  const loadReports = useCallback(async () => {
    setReports(await replacementReportsApi.list().catch(() => []));
  }, []);
  useEffect(() => { loadReports(); }, [loadReports]);

  const dayReport = useMemo(
    () => reports.find((r) => r.report_date === date) ?? null,
    [reports, date],
  );

  async function saveReport() {
    if (!reportSummary.trim() && !reportImportant.trim()) {
      setReportError('Renseignez au moins l\'un des deux champs.');
      return;
    }
    setSavingReport(true);
    setReportError('');
    try {
      if (editingReport) {
        await replacementReportsApi.update(editingReport.id, { summary: reportSummary, important_info: reportImportant });
      } else {
        await replacementReportsApi.create({ report_date: date, summary: reportSummary, important_info: reportImportant });
      }
      setShowReportModal(false);
      setEditingReport(null);
      await loadReports();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Erreur lors de l\'enregistrement');
    } finally {
      setSavingReport(false);
    }
  }

  async function deleteReport(id: number) {
    try {
      await replacementReportsApi.delete(id);
      await loadReports();
    } catch { /* ignore */ }
  }

  function openReportModal(existing: ReplacementReportItem | null) {
    setEditingReport(existing);
    setReportSummary(existing?.summary ?? '');
    setReportImportant(existing?.important_info ?? '');
    setReportError('');
    setShowReportModal(true);
  }

  // week_start de la semaine contenant la date affichée.
  const weekStart = useMemo(() => mondayOf(date), [date]);

  const dayName = useMemo(() => dayNameOf(date), [date]);

  // ─── Horaire du jour (créneaux de classe pour ce jour de semaine) ───
  const daySchedule = useMemo(() => {
    if (!data || !dayName) return [];
    const rows: Row[] = [];
    for (const cs of data.classSchedules) {
      if (!canAccessClass(cs.class_id)) continue;
      const cls = classes.find((c) => c.id === cs.class_id);
      for (const slot of cs.slots) {
        if (slot.day !== dayName) continue;
        const disc = slot.discipline === 'Autres' && slot.custom_discipline ? slot.custom_discipline : slot.discipline;
        rows.push({
          time: `${slot.start_time} – ${slot.end_time}`,
          title: cls?.name ?? 'Classe',
          detail: [disc || 'Créneau', slot.room ? `Salle : ${slot.room}` : ''].filter(Boolean).join(' · '),
          kind: 'lesson',
        });
      }
    }
    return rows.sort((x, y) => x.time.localeCompare(y.time));
  }, [data, dayName, classes, canAccessClass]);

  // ─── Journal du jour (entrées existantes pour cette date) ───
  const dayJournal = useMemo(() => {
    if (!data) return [];
    const rows: Row[] = [];
    for (const entry of data.journal) {
      if (entry.lesson_date !== date) continue;
      const cs = data.classSchedules.find((c) => c.id === entry.class_schedule_id);
      if (cs && !canAccessClass(cs.class_id)) continue;
      const slot = cs?.slots.find((s) => s.id === entry.slot_id);
      const cls = classes.find((c) => c.id === cs?.class_id);
      const content = entry.content as Partial<LessonContent> | null;
      const disc = slot?.discipline === 'Autres' && (content?.custom_discipline || slot?.custom_discipline)
        ? (content?.custom_discipline || slot?.custom_discipline)
        : (slot?.discipline || '');
      rows.push({
        time: slot ? `${slot.start_time} – ${slot.end_time}` : '—',
        title: `${cls?.name ?? 'Classe'} · ${disc || 'Leçon'}`,
        detail: [
          entry.status === 'completed' ? 'Leçon terminée' : 'Brouillon',
          content?.specifics?.trim() || '',
          content?.operational_objectives?.trim() || '',
          content?.main_activity?.trim() || '',
        ].filter(Boolean).join(' · '),
        kind: 'journal',
      });
    }
    return rows.sort((x, y) => x.time.localeCompare(y.time));
  }, [data, date, classes, canAccessClass]);

  // ─── Devoirs du jour (semaine correspondante + jour de semaine) ───
  const dayHomeworks = useMemo(() => {
    if (!data || !dayName) return [];
    const rows: Row[] = [];
    for (const hw of data.homeworks) {
      if (hw.week_start !== weekStart || hw.day_of_week !== dayName) continue;
      if (!canAccessClass(hw.class_id)) continue;
      const cls = classes.find((c) => c.id === hw.class_id);
      const disc = hw.discipline === 'Autres' && hw.custom_discipline ? hw.custom_discipline : hw.discipline;
      rows.push({
        time: '',
        title: `${cls?.name ?? 'Classe'} · ${disc}`,
        detail: [hw.homework_type, hw.content].filter(Boolean).join(' — '),
        kind: 'homework',
      });
    }
    return rows.sort((x, y) => x.title.localeCompare(y.title));
  }, [data, date, weekStart, dayName, classes, canAccessClass]);

  // ─── Entretiens du jour ───
  const dayInterviews = useMemo(() => {
    if (!data) return [];
    const rows: Row[] = [];
    for (const it of data.interviews) {
      if (it.interview_date !== date) continue;
      if (it.class_id !== null && !canAccessClass(it.class_id)) continue;
      const student = students.find((s) => s.id === it.student_id);
      const name = student ? `${student.firstname} ${student.lastname}` : `Élève #${it.student_id}`;
      rows.push({
        time: it.interview_time || '',
        title: name,
        detail: [it.main_subject, it.present_people].filter(Boolean).join(' · '),
        kind: 'interview',
      });
    }
    return rows.sort((x, y) => x.time.localeCompare(y.time) || x.title.localeCompare(y.title));
  }, [data, date, students, canAccessClass]);

  // ─── Rappels du jour ───
  const dayReminders = useMemo(() => {
    if (!data) return [];
    const rows: Row[] = [];
    for (const r of data.reminders) {
      if (r.reminder_date !== date) continue;
      if (r.class_id !== null && r.class_id !== undefined && !canAccessClass(r.class_id)) continue;
      rows.push({
        time: r.reminder_time || '',
        title: r.title,
        detail: [r.description, r.class_id ? (classes.find((c) => c.id === r.class_id)?.name ?? '') : ''].filter(Boolean).join(' · '),
        kind: 'reminder',
      });
    }
    return rows.sort((x, y) => x.time.localeCompare(y.time) || x.title.localeCompare(y.title));
  }, [data, date, classes, canAccessClass]);

  // ─── Carnet : notes créées ce jour-là + résumé de journée ───
  const dayNotes = useMemo(() => {
    if (!data) return [];
    const rows: Row[] = [];
    for (const n of data.notes) {
      if (n.created_at.slice(0, 10) !== date) continue;
      rows.push({ time: timeOfDatetime(n.created_at), title: 'Note du carnet', detail: n.content, kind: 'note' });
    }
    return rows.sort((x, y) => x.time.localeCompare(y.time));
  }, [data, date]);

  const daySummary = useMemo(() => {
    if (!data) return null;
    return data.summaries.find((s) => s.summary_date === date) ?? null;
  }, [data, date]);

  const isEmptyDay = daySchedule.length === 0 && dayJournal.length === 0 && dayHomeworks.length === 0
    && dayInterviews.length === 0 && dayReminders.length === 0 && dayNotes.length === 0 && !daySummary;

  // ─── À retenir aujourd'hui (Phase 2) : données existantes uniquement, aucune interprétation. ───
  // Priorité : 1. entretiens du jour · 2. rappels du jour · 3. notes du carnet du jour ·
  // 4. observations des 7 derniers jours · 5. suivis récents.
  const highlights = useMemo(() => {
    if (!data) return [];
    const items: { icon: string; text: string }[] = [];
    for (const it of data.interviews) {
      if (it.interview_date !== date) continue;
      if (it.class_id !== null && !canAccessClass(it.class_id)) continue;
      const student = students.find((s) => s.id === it.student_id);
      const name = student ? student.firstname : `élève #${it.student_id}`;
      items.push({
        icon: 'interview',
        text: `Entretien${it.main_subject ? ` (${it.main_subject})` : ''} avec ${name}${it.interview_time ? ` à ${it.interview_time}` : ''}`,
      });
    }
    for (const r of data.reminders) {
      if (r.reminder_date !== date) continue;
      if (r.class_id !== null && r.class_id !== undefined && !canAccessClass(r.class_id)) continue;
      items.push({ icon: 'reminder', text: r.title });
    }
    for (const n of data.notes) {
      if (n.created_at.slice(0, 10) !== date) continue;
      items.push({ icon: 'note', text: n.content.length > 140 ? `${n.content.slice(0, 140)}…` : n.content });
    }
    const minDate = shiftDate(date, -7);
    const obsByStudent = new Map<number, ObservationItem[]>();
    for (const o of data.observations) {
      if (o.observation_date > date || o.observation_date <= minDate) continue;
      if (o.class_id !== null && !canAccessClass(o.class_id)) continue;
      const list = obsByStudent.get(o.student_id) ?? [];
      list.push(o);
      obsByStudent.set(o.student_id, list);
    }
    for (const [studentId, obs] of obsByStudent) {
      const student = students.find((s) => s.id === studentId);
      const name = student ? student.firstname : `élève #${studentId}`;
      const latest = obs.sort((x, y) => y.observation_date.localeCompare(x.observation_date))[0];
      const text = latest.observation_text.trim();
      items.push({
        icon: 'observation',
        text: `Observation (${latest.observation_date}) — ${name} : ${text.length > 120 ? `${text.slice(0, 120)}…` : text}`,
      });
    }
    const trackingByStudent = new Map<number, TrackingItem[]>();
    for (const t of data.trackings) {
      if (t.tracking_date > date || t.tracking_date <= minDate) continue;
      if (t.class_id !== null && !canAccessClass(t.class_id)) continue;
      const list = trackingByStudent.get(t.student_id) ?? [];
      list.push(t);
      trackingByStudent.set(t.student_id, list);
    }
    for (const [studentId, trs] of trackingByStudent) {
      const student = students.find((s) => s.id === studentId);
      const name = student ? student.firstname : `élève #${studentId}`;
      const latest = trs.sort((x, y) => y.tracking_date.localeCompare(x.tracking_date))[0];
      const text = (latest.description || latest.title).trim();
      items.push({
        icon: 'tracking',
        text: `Suivi (${latest.tracking_date}) — ${name} : ${text.length > 120 ? `${text.slice(0, 120)}…` : text}`,
      });
    }
    return items;
  }, [data, date, students, canAccessClass]);

  const HIGHLIGHT_ICONS: Record<string, typeof Handshake> = {
    interview: Handshake,
    reminder: BellRing,
    note: BookHeart,
    observation: NotebookPen,
    tracking: ClipboardCheck,
  };

  // ─── Élèves à surveiller (Phase 3) : regroupement par élève, aucune interprétation. ───
  // Fenêtre de 7 jours avant la date affichée. Un élève apparaît s'il a au moins
  // un suivi, une observation, un entretien antérieur au jour affiché,
  // ou des absences répétées (2 ou plus en 7 jours).
  const watchStudents = useMemo(() => {
    if (!data) return [];
    const minDate = shiftDate(date, -7);
    interface WatchRow { label: string; date: string }
    const byStudent = new Map<number, WatchRow[]>();
    const push = (studentId: number, row: WatchRow) => {
      const list = byStudent.get(studentId) ?? [];
      list.push(row);
      byStudent.set(studentId, list);
    };
    for (const t of data.trackings) {
      if (t.tracking_date > date || t.tracking_date <= minDate) continue;
      if (t.class_id !== null && !canAccessClass(t.class_id)) continue;
      push(t.student_id, { label: `Suivi (${t.tracking_date}) : ${(t.description || t.title).trim() || '—'}`, date: t.tracking_date });
    }
    for (const o of data.observations) {
      if (o.observation_date > date || o.observation_date <= minDate) continue;
      if (o.class_id !== null && !canAccessClass(o.class_id)) continue;
      push(o.student_id, { label: `Observation (${o.observation_date}) : ${o.observation_text.trim() || '—'}`, date: o.observation_date });
    }
    for (const it of data.interviews) {
      if (it.interview_date >= date || it.interview_date <= minDate) continue;
      if (it.class_id !== null && !canAccessClass(it.class_id)) continue;
      push(it.student_id, { label: `Entretien le ${it.interview_date}${it.main_subject ? ` (${it.main_subject})` : ''}`, date: it.interview_date });
    }
    const absByStudent = new Map<number, AbsenceItem[]>();
    for (const a of data.absences) {
      if (a.absence_date > date || a.absence_date <= minDate) continue;
      if (a.class_id !== null && !canAccessClass(a.class_id)) continue;
      const list = absByStudent.get(a.student_id) ?? [];
      list.push(a);
      absByStudent.set(a.student_id, list);
    }
    for (const [studentId, abs] of absByStudent) {
      if (abs.length < 2) continue; // absences "importantes" = répétées dans la fenêtre
      push(studentId, { label: `${abs.length} absences en 7 jours (dernière : ${abs.sort((x, y) => y.absence_date.localeCompare(x.absence_date))[0].absence_date})`, date: date });
    }
    const rows: { name: string; lines: WatchRow[] }[] = [];
    for (const [studentId, lines] of byStudent) {
      const student = students.find((s) => s.id === studentId);
      if (!student) continue; // jamais d'interprétation : élève supprimé = ignoré
      rows.push({
        name: `${student.firstname} ${student.lastname}`,
        lines: lines.sort((x, y) => y.date.localeCompare(x.date)),
      });
    }
    return rows.sort((x, y) => x.name.localeCompare(y.name));
  }, [data, date, students, canAccessClass]);

  // ─── Informations critiques (Phase 5) : uniquement les éléments explicitement cochés
  // « Important pour le remplaçant » + les rappels du jour. Aucune interprétation.
  // Tri : 1. entretiens · 2. éléments marqués importants (carnet, observations, suivis) · 3. rappels du jour.
  const criticalItems = useMemo(() => {
    if (!data) return [];
    const minDate = shiftDate(date, -7);
    const items: { icon: string; text: string }[] = [];
    for (const it of data.interviews) {
      if (!it.important_for_replacement) continue;
      if (it.interview_date > date || it.interview_date < minDate) continue;
      if (it.class_id !== null && !canAccessClass(it.class_id)) continue;
      const student = students.find((s) => s.id === it.student_id);
      const name = student ? `${student.firstname} ${student.lastname}` : `élève #${it.student_id}`;
      items.push({
        icon: 'interview',
        text: `Entretien le ${it.interview_date}${it.interview_time ? ` à ${it.interview_time}` : ''} — ${name}${it.main_subject ? ` : ${it.main_subject}` : ''}${it.report ? ` — ${it.report.length > 120 ? `${it.report.slice(0, 120)}…` : it.report}` : ''}`,
      });
    }
    for (const n of data.notes) {
      if (!n.important_for_replacement) continue;
      const d = n.created_at.slice(0, 10);
      if (d > date || d < minDate) continue;
      items.push({ icon: 'note', text: `Carnet (${d}) — ${n.content.length > 140 ? `${n.content.slice(0, 140)}…` : n.content}` });
    }
    for (const o of data.observations) {
      if (!o.important_for_replacement) continue;
      if (o.observation_date > date || o.observation_date < minDate) continue;
      if (o.class_id !== null && !canAccessClass(o.class_id)) continue;
      const student = students.find((s) => s.id === o.student_id);
      const name = student ? student.firstname : `élève #${o.student_id}`;
      const text = o.observation_text.trim();
      items.push({
        icon: 'observation',
        text: `Observation (${o.observation_date}) — ${name} : ${text.length > 120 ? `${text.slice(0, 120)}…` : text}`,
      });
    }
    for (const t of data.trackings) {
      if (!t.important_for_replacement) continue;
      if (t.tracking_date > date || t.tracking_date < minDate) continue;
      if (t.class_id !== null && !canAccessClass(t.class_id)) continue;
      const student = students.find((s) => s.id === t.student_id);
      const name = student ? student.firstname : `élève #${t.student_id}`;
      const text = (t.description || t.title).trim();
      items.push({
        icon: 'tracking',
        text: `Suivi (${t.tracking_date}) — ${name} : ${text.length > 120 ? `${text.slice(0, 120)}…` : text}`,
      });
    }
    // YP-92B : bilans comportementaux marqués importants (même fenêtre ±7 jours).
    for (const b of data.behaviors ?? []) {
      if (!b.important_for_replacement) continue;
      if (b.report_date > date || b.report_date < minDate) continue;
      const student = students.find((s) => s.id === b.student_id);
      if (student && student.class_id !== null && !canAccessClass(student.class_id)) continue;
      const name = student ? student.firstname : `élève #${b.student_id}`;
      const text = b.content.trim();
      items.push({
        icon: 'observation',
        text: `Comportement (${b.report_date}) — ${name} : ${text.length > 120 ? `${text.slice(0, 120)}…` : text}`,
      });
    }
    for (const r of data.reminders) {
      if (r.reminder_date !== date) continue;
      if (r.class_id !== null && r.class_id !== undefined && !canAccessClass(r.class_id)) continue;
      items.push({ icon: 'reminder', text: r.title });
    }
    return items;
  }, [data, date, students, canAccessClass]);

  // ─── Dossier remplaçant (Phase 4) : impression PDF de la vue, mêmes données que l'écran. ───
  function generateDossierPdf() {
    if (!data) return;
    const dateLabel = formatDateFr(date);
    const section = (title: string, rows: Row[]) => {
      if (rows.length === 0) return '';
      const items = rows.map((r) => `
        <div class="item">
          <div class="item-head">
            <span class="item-title">${esc(r.title)}</span>
            ${r.time ? `<span class="item-time">${esc(r.time)}</span>` : ''}
          </div>
          ${r.detail ? `<div class="item-detail">${esc(r.detail)}</div>` : ''}
        </div>`).join('');
      return `<h2>${esc(title)} (${rows.length})</h2>${items}`;
    };

    const criticalHtml = criticalItems.length > 0
      ? `<h2 class="critical-title">Informations critiques (${criticalItems.length})</h2><ul class="critical-list">${criticalItems.map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul>`
      : '';
    const highlightsHtml = highlights.length > 0
      ? `<h2>À retenir aujourd'hui (${highlights.length})</h2><ul>${highlights.map((h) => `<li>${esc(h.text)}</li>`).join('')}</ul>`
      : '';
    const watchHtml = watchStudents.length > 0
      ? `<h2>Élèves à surveiller (${watchStudents.length})</h2>${watchStudents.map((w) => `
          <div class="watch">
            <div class="watch-name">${esc(w.name)}</div>
            <ul>${w.lines.map((l) => `<li>→ ${esc(l.label)}</li>`).join('')}</ul>
          </div>`).join('')}`
      : '';
    const summaryHtml = daySummary
      ? `<div class="item"><div class="item-head"><span class="item-title">Résumé de la journée</span></div><div class="item-detail">${esc(daySummary.content)}</div></div>`
      : '';
    const carnetRows = dayNotes.length === 0 && !daySummary ? [] : dayNotes;
    const emptyHtml = criticalHtml === '' && highlightsHtml === '' && watchHtml === '' && daySchedule.length === 0 && dayJournal.length === 0
      && dayHomeworks.length === 0 && dayInterviews.length === 0 && dayReminders.length === 0
      && carnetRows.length === 0
      ? '<p class="empty">Aucune donnée pour cette journée.</p>'
      : '';

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Dossier remplaçant - ${dateLabel}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; max-width: 800px; margin: 0 auto; }
  .pdf-header { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 12px; }
  .pdf-header img { width: 36px; height: 36px; object-fit: contain; }
  .pdf-header h1 { font-size: 18px; color: #2563eb; margin: 0; }
  .pdf-header .date { margin-left: auto; font-size: 13px; color: #475569; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #334155; margin: 14px 0 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
  .item { border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px; margin-bottom: 4px; break-inside: avoid; }
  .item-head { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .item-title { font-size: 12px; font-weight: 600; color: #1e293b; }
  .item-time { font-size: 11px; color: #64748b; white-space: nowrap; }
  .item-detail { font-size: 11px; color: #475569; margin-top: 2px; white-space: pre-wrap; }
  ul { margin: 0 0 4px 18px; }
  li { font-size: 12px; line-height: 1.5; color: #1e293b; }
  .watch { border: 1px solid #fecdd3; border-radius: 6px; padding: 6px 8px; margin-bottom: 4px; break-inside: avoid; }
  .watch-name { font-size: 12px; font-weight: 600; color: #1e293b; }
  .watch ul { margin: 2px 0 0 18px; }
  .watch li { font-size: 11px; color: #475569; }
  .empty { font-size: 13px; color: #64748b; margin-top: 16px; }
  .critical-title { color: #b91c1c; border-bottom-color: #fecaca; }
  .critical-list { margin: 0 0 4px 18px; }
  .critical-list li { color: #b91c1c; font-weight: 500; }
  @media print {
    body { padding: 0; }
    @page { size: A4 portrait; }
    ${PDF_PAGE_MARGIN_BOTTOM}
  }
</style>
</head>
<body>
  <div class="pdf-header">
    <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan">
    <h1>Dossier remplaçant</h1>
    <div class="date">${esc(dateLabel)}</div>
  </div>
  ${emptyHtml}
  ${criticalHtml}
  ${section('Horaire du jour', daySchedule)}
  ${section('Journal du jour', dayJournal)}
  ${section('Devoirs du jour', dayHomeworks)}
  ${section('Entretiens', dayInterviews)}
  ${watchHtml}
  ${highlightsHtml}
  ${section('Rappels du jour', dayReminders)}
  ${section('Carnet (notes du jour)', carnetRows)}
  ${summaryHtml}
  ${pdfPrintFooterHtml()}
  <style>${PDF_PRINT_FOOTER_CSS}</style>
</body>
</html>`;

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
  }

  function renderRows(rows: Row[]) {
    return (
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className={`rounded-xl border p-3 ${KIND_STYLES[row.kind].bg}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800 truncate">{row.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">{row.detail}</p>
              </div>
              {row.time && (
                <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                  <Clock className="h-3 w-3" />
                  {row.time}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <AppLayout
      title="Assistant de remplacement"
      subtitle="Synthèse de lecture seule d'une journée : horaire, journal, devoirs, entretiens, rappels et carnet."
    >
      {/* Navigation de date */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDate((d) => shiftDate(d, -1))}
            className="btn btn-md btn-secondary !px-3"
            title="Jour précédent"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-primary-500" />
            <input
              type="date"
              value={date}
              onChange={(e) => { if (e.target.value) setDate(e.target.value); }}
              className="input-base !pl-9 font-medium"
            />
          </div>
          <button
            onClick={() => setDate((d) => shiftDate(d, 1))}
            className="btn btn-md btn-secondary !px-3"
            title="Jour suivant"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="hidden md:inline text-sm text-slate-500 capitalize">{formatDateFr(date)}</span>
        </div>
        {date !== todayISO() && (
          <button onClick={() => setDate(todayISO())} className="btn btn-sm btn-secondary self-start sm:self-auto">
            Aujourd'hui
          </button>
        )}
        <button
          onClick={generateDossierPdf}
          className="btn btn-sm btn-primary self-start sm:self-auto"
          title="Imprimer / enregistrer en PDF"
        >
          <FileDown className="h-4 w-4" />
          Générer le dossier remplaçant
        </button>
      </div>

      {/* Phase 8 : compte-rendu — bouton d'entrée (remplaçant uniquement). */}
      {alias && (
        <div className="mb-6">
          <button
            onClick={() => openReportModal(dayReport)}
            className="btn btn-md btn-secondary"
          >
            <ClipboardPaste className="h-4 w-4" />
            {dayReport ? '📝 Modifier le compte-rendu' : '📝 Rédiger le compte-rendu'}
          </button>
          {dayReport && (
            <span className="ml-3 text-xs text-success-600">Compte-rendu transmis pour le {formatDateFr(dayReport.report_date)}.</span>
          )}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Chargement de la journée...
        </div>
      )}

      {error && !loading && (
        <div className="rounded-2xl border border-danger-200 bg-danger-50 p-6 text-sm text-danger-700">
          {error}
        </div>
      )}

      {!loading && !error && data && criticalItems.length > 0 && (
        <section className="mb-6 rounded-2xl border-2 border-danger-300 bg-gradient-to-r from-danger-50 via-white to-white p-5 animate-fade-in shadow-sm">
          <header className="flex items-center gap-2 mb-3">
            <AlertTriangle className="h-5 w-5 text-danger-600" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-danger-800">Informations critiques</h2>
            <span className="ml-auto text-xs text-danger-600">{criticalItems.length}</span>
          </header>
          <ul className="space-y-2">
            {criticalItems.map((c, i) => {
              const Icon = HIGHLIGHT_ICONS[c.icon] ?? AlertTriangle;
              return (
                <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-900">
                  <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-danger-600" />
                  <span>{c.text}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!loading && !error && data && highlights.length > 0 && (
        <section className="mb-6 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-white p-5 animate-fade-in">
          <header className="flex items-center gap-2 mb-3">
            <ClipboardCheck className="h-5 w-5 text-amber-600" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-amber-800">À retenir aujourd'hui</h2>
            <span className="ml-auto text-xs text-amber-600">{highlights.length}</span>
          </header>
          <ul className="space-y-2">
            {highlights.map((h, i) => {
              const Icon = HIGHLIGHT_ICONS[h.icon] ?? ClipboardCheck;
              return (
                <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-800">
                  <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600" />
                  <span>{h.text}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!loading && !error && data && watchStudents.length > 0 && (
        <section className="mb-6 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 via-white to-white p-5 animate-fade-in">
          <header className="flex items-center gap-2 mb-3">
            <Users className="h-5 w-5 text-rose-500" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-rose-800">Élèves à surveiller</h2>
            <span className="ml-auto text-xs text-rose-500">{watchStudents.length}</span>
          </header>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {watchStudents.map((w, i) => (
              <div key={i} className="rounded-xl border border-rose-100 bg-white/80 p-3">
                <p className="text-sm font-semibold text-slate-800">{w.name}</p>
                <ul className="mt-1 space-y-1">
                  {w.lines.map((line, j) => (
                    <li key={j} className="text-xs leading-relaxed text-slate-600">→ {line.label}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {!loading && !error && data && (
        <>
          {/* Phase 8 : section compte-rendu du jour. */}
          {alias && dayReport && (
            <section className="mb-6 rounded-2xl border border-success-200 bg-gradient-to-r from-success-50 via-white to-white p-5 animate-fade-in">
              <header className="flex items-center gap-2 mb-3">
                <ClipboardPaste className="h-5 w-5 text-success-600" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-success-800">Votre compte-rendu pour cette journée</h2>
                <span className="ml-auto flex gap-2">
                  <button onClick={() => openReportModal(dayReport)} className="btn btn-sm btn-secondary">Modifier</button>
                </span>
              </header>
              {dayReport.summary.trim() && (
                <div className="mb-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Résumé général de la journée</p>
                  <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">{dayReport.summary}</p>
                </div>
              )}
              {dayReport.important_info.trim() && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Informations importantes</p>
                  <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">{dayReport.important_info}</p>
                </div>
              )}
            </section>
          )}

          {/* Phase 8 : comptes-rendus reçus (vue titulaire). */}
          {!alias && reports.length > 0 && (
            <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 animate-fade-in">
              <header className="flex items-center gap-2 mb-3">
                <ClipboardPaste className="h-5 w-5 text-primary-600" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Comptes-rendus reçus</h2>
                <span className="ml-auto text-xs text-slate-400">{reports.length}</span>
              </header>
              <div className="space-y-3">
                {reports.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <p className="text-sm font-semibold text-slate-800">{formatDateFr(r.report_date)}</p>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">{r.alias_email}</span>
                        <button
                          onClick={() => deleteReport(r.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-danger-600 hover:bg-danger-50 transition"
                          title="Supprimer le compte-rendu"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {r.summary.trim() && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Résumé général de la journée</p>
                        <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">{r.summary}</p>
                      </div>
                    )}
                    {r.important_info.trim() && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold text-danger-600 uppercase tracking-wide">Informations importantes</p>
                        <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">{r.important_info}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {isEmptyDay && (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center animate-fade-in">
              <CalendarX2 className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-600">Aucune donnée pour cette journée</p>
              <p className="mt-1 text-xs text-slate-400">
                {activeYear ? `Année active : ${activeYear.name}` : 'Aucune année scolaire active.'}
              </p>
            </div>
          )}

          {!isEmptyDay && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-fade-in">
              {/* Horaire du jour */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <header className="flex items-center gap-2 mb-4">
                  <Calendar className="h-5 w-5 text-primary-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Horaire du jour</h2>
                  <span className="ml-auto text-xs text-slate-400">{daySchedule.length}</span>
                </header>
                {daySchedule.length === 0 ? (
                  <p className="text-sm text-slate-400">Pas de créneau d'horaire pour ce jour de semaine.</p>
                ) : renderRows(daySchedule)}
              </section>

              {/* Journal du jour */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <header className="flex items-center gap-2 mb-4">
                  <NotebookPen className="h-5 w-5 text-secondary-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Journal du jour</h2>
                  <span className="ml-auto text-xs text-slate-400">{dayJournal.length}</span>
                </header>
                {dayJournal.length === 0 ? (
                  <p className="text-sm text-slate-400">Aucune entrée de journal pour cette date.</p>
                ) : renderRows(dayJournal)}
              </section>

              {/* Devoirs */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <header className="flex items-center gap-2 mb-4">
                  <BookCheck className="h-5 w-5 text-amber-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Devoirs du jour</h2>
                  <span className="ml-auto text-xs text-slate-400">{dayHomeworks.length}</span>
                </header>
                {dayHomeworks.length === 0 ? (
                  <p className="text-sm text-slate-400">Aucun devoir prévu pour ce jour.</p>
                ) : renderRows(dayHomeworks)}
              </section>

              {/* Entretiens */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <header className="flex items-center gap-2 mb-4">
                  <Handshake className="h-5 w-5 text-rose-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Entretiens</h2>
                  <span className="ml-auto text-xs text-slate-400">{dayInterviews.length}</span>
                </header>
                {dayInterviews.length === 0 ? (
                  <p className="text-sm text-slate-400">Aucun entretien prévu ce jour-là.</p>
                ) : renderRows(dayInterviews)}
              </section>

              {/* Rappels */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <header className="flex items-center gap-2 mb-4">
                  <BellRing className="h-5 w-5 text-orange-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Rappels du jour</h2>
                  <span className="ml-auto text-xs text-slate-400">{dayReminders.length}</span>
                </header>
                {dayReminders.length === 0 ? (
                  <p className="text-sm text-slate-400">Aucun rappel pour cette date.</p>
                ) : renderRows(dayReminders)}
              </section>

              {/* Carnet */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <header className="flex items-center gap-2 mb-4">
                  <BookHeart className="h-5 w-5 text-slate-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Carnet</h2>
                  <span className="ml-auto text-xs text-slate-400">{dayNotes.length + (daySummary ? 1 : 0)}</span>
                </header>
                {daySummary && (
                  <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-sm font-semibold text-slate-800">Résumé de la journée</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">{daySummary.content}</p>
                  </div>
                )}
                {dayNotes.length === 0 && !daySummary ? (
                  <p className="text-sm text-slate-400">Aucune note créée ce jour-là.</p>
                ) : renderRows(dayNotes)}
              </section>
            </div>
          )}
        </>
      )}

      {/* Phase 8 : modale de rédaction du compte-rendu (remplaçant uniquement). */}
      {showReportModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setShowReportModal(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 animate-slide-up">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingReport ? 'Modifier le compte-rendu' : 'Rédiger le compte-rendu'}
              </h2>
              <button onClick={() => setShowReportModal(false)} className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-xs text-slate-500">Journée du {formatDateFr(date)} — transmis au titulaire après enregistrement.</p>
              <div>
                <label className="label-base">1. Résumé général de la journée</label>
                <textarea
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  rows={4}
                  placeholder="Ex : Journée bien déroulée, les élèves ont suivi le planning prévu."
                  className="input-base w-full resize-y"
                />
              </div>
              <div>
                <label className="label-base">2. Informations importantes</label>
                <textarea
                  value={reportImportant}
                  onChange={(e) => setReportImportant(e.target.value)}
                  rows={4}
                  placeholder="Ex : Un conflit entre deux élèves à réglé en fin de matinée, à surveiller."
                  className="input-base w-full resize-y"
                />
              </div>
              {reportError && (
                <div className="rounded-xl bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{reportError}</div>
              )}
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
              <button onClick={() => setShowReportModal(false)} className="btn btn-md btn-secondary">Annuler</button>
              <button onClick={saveReport} disabled={savingReport} className="btn btn-md btn-primary disabled:opacity-50">
                {savingReport ? 'Enregistrement...' : editingReport ? 'Enregistrer' : 'Transmettre au titulaire'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
