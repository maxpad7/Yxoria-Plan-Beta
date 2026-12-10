import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarRange, UserCog, ShieldCheck, FileDown, CheckCircle2, Loader2,
  Users, KeyRound, Info, ClipboardPaste,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import {
  userAliasesApi, classesApi, studentsApi,
  schedulesApi, homeworkApi, interviewsApi, remindersApi,
  carnetApi, daySummariesApi, journalApi, observationsApi, trackingApi, absencesApi,
  type ClassItem, type StudentItem, type ScheduleItem, type ClassScheduleItem,
  type HomeworkItem, type InterviewItem, type ReminderItem, type CarnetNoteItem,
  type DaySummaryItem, type JournalEntry, type ObservationItem, type TrackingItem,
  type AbsenceItem, type UserAliasItem, behaviorReportsApi,
  type BehaviorReportItem,
} from '@/lib/api';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import type { LessonContent } from '@/lib/journal-types';

// YP — Assistant « Préparer un remplacement » (Phase 6) : orchestration exclusive
// de fonctionnalités existantes (API Alias + données de l'assistant de remplacement).
// Aucune nouvelle logique métier, aucune écriture serveur nouvelle, aucune migration.

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];

// Mêmes clés que l'onglet Comptes Alias des Paramètres.
const MODULE_OPTIONS: { key: string; label: string }[] = [
  { key: 'schedules', label: 'Horaire' },
  { key: 'journal', label: 'Journal de classe' },
  { key: 'student-contacts', label: 'Numéros des parents' },
  { key: 'students', label: 'Élèves' },
  { key: 'devoirs', label: 'Devoirs' },
  { key: 'absences', label: 'Absences' },
  { key: 'notes', label: 'Évaluations' },
  { key: 'observations', label: 'Observations' },
  { key: 'suivi', label: 'Suivis' },
  { key: 'entretien', label: 'Entretiens' },
  { key: 'carnet', label: 'Carnet' },
  { key: 'plans', label: 'Plans de classe' },
];

const RECOMMENDED_MODULES = ['schedules', 'journal', 'student-contacts'];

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
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return toISODate(d);
}

function dayNameOf(iso: string): string {
  const dow = new Date(iso + 'T00:00:00').getDay();
  return dow >= 1 && dow <= 5 ? DAY_NAMES[dow - 1] : '';
}

function daysBetween(a: string, b: string): number {
  const ms = new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime();
  return Math.round(ms / 86400000);
}

// Jours ouvrables (lundi-vendredi) de la période, bornée à 30 jours comme les Alias temporaires.
function schoolDays(startISO: string, endISO: string): string[] {
  const out: string[] = [];
  const total = daysBetween(startISO, endISO);
  for (let i = 0; i <= total && i < 31; i++) {
    const d = shiftDate(startISO, i);
    if (dayNameOf(d) !== '') out.push(d);
  }
  return out;
}

function formatShort(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Mot de passe lisible mais aléatoire — même alphabet que l'onglet Comptes Alias.
function randomPassword(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < arr.length; i++) out += chars[arr[i] % chars.length];
  return out;
}

interface PeriodPdfData {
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
  classes: ClassItem[];
  students: StudentItem[];
}

async function loadPeriodPdfData(): Promise<PeriodPdfData> {
  const [classSchedules, homeworks, interviews, reminders, notes, summaries, observations, trackings, absences, classes, students, behaviors] = await Promise.all([
    schedulesApi.listClassSchedules(),
    homeworkApi.list(),
    interviewsApi.list(),
    remindersApi.list(),
    carnetApi.list(),
    daySummariesApi.list(),
    observationsApi.list().catch(() => [] as ObservationItem[]),
    trackingApi.list().catch(() => [] as TrackingItem[]),
    absencesApi.list().catch(() => [] as AbsenceItem[]),
    classesApi.list().catch(() => [] as ClassItem[]),
    studentsApi.list().catch(() => [] as StudentItem[]),
    behaviorReportsApi.list().catch(() => [] as BehaviorReportItem[]),
  ]);
  const journal = await journalApi.listAll().catch(() => [] as JournalEntry[]);
  return { classSchedules, journal, homeworks, interviews, reminders, notes, summaries, observations, trackings, absences, behaviors, classes, students };
}

function buildPeriodPdf(startISO: string, endISO: string, data: PeriodPdfData): void {
  const periodLabel = startISO === endISO
    ? formatShort(startISO)
    : `${formatShort(startISO)} — ${formatShort(endISO)}`;
  const days = schoolDays(startISO, endISO);

  const criticalHtml = (() => {
    const minDate = shiftDate(startISO, -7);
    const items: string[] = [];
    for (const it of data.interviews) {
      if (!it.important_for_replacement) continue;
      if (it.interview_date < minDate || it.interview_date > endISO) continue;
      const stu = data.students.find((s) => s.id === it.student_id);
      items.push(`Entretien le ${formatShort(it.interview_date)} — ${stu ? `${stu.firstname} ${stu.lastname}` : 'élève'}${it.main_subject ? ` : ${it.main_subject}` : ''}`);
    }
    for (const n of data.notes) {
      if (!n.important_for_replacement) continue;
      const d = n.created_at.slice(0, 10);
      if (d < minDate || d > endISO) continue;
      items.push(`Carnet (${formatShort(d)}) — ${n.content.slice(0, 140)}${n.content.length > 140 ? '…' : ''}`);
    }
    for (const o of data.observations) {
      if (!o.important_for_replacement) continue;
      if (o.observation_date < minDate || o.observation_date > endISO) continue;
      const stu = data.students.find((s) => s.id === o.student_id);
      items.push(`Observation (${formatShort(o.observation_date)}) — ${stu ? stu.firstname : 'élève'} : ${o.observation_text.slice(0, 120)}`);
    }
    for (const t of data.trackings) {
      if (!t.important_for_replacement) continue;
      if (t.tracking_date < minDate || t.tracking_date > endISO) continue;
      const stu = data.students.find((s) => s.id === t.student_id);
      items.push(`Suivi (${formatShort(t.tracking_date)}) — ${stu ? stu.firstname : 'élève'} : ${(t.description || t.title).slice(0, 120)}`);
    }
    // YP-92B : bilans comportementaux marqués importants.
    for (const b of data.behaviors ?? []) {
      if (!b.important_for_replacement) continue;
      if (b.report_date < minDate || b.report_date > endISO) continue;
      const stu = data.students.find((s) => s.id === b.student_id);
      items.push(`Comportement (${formatShort(b.report_date)}) — ${stu ? stu.firstname : 'élève'} : ${b.content.slice(0, 120)}`);
    }
    for (const r of data.reminders) {
      if (r.reminder_date < startISO || r.reminder_date > endISO) continue;
      items.push(`Rappel le ${formatShort(r.reminder_date)} — ${r.title}`);
    }
    if (items.length === 0) return '';
    return `<h2 class="critical-title">Informations critiques (${items.length})</h2><ul class="critical-list">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  })();

  const daySections = days.map((d) => {
    const dayName = dayNameOf(d);
    const rows: string[] = [];

    for (const cs of data.classSchedules) {
      for (const slot of cs.slots) {
        if (slot.day !== dayName) continue;
        const cls = data.classes.find((c) => c.id === cs.class_id);
        const disc = slot.discipline === 'Autres' && slot.custom_discipline ? slot.custom_discipline : slot.discipline;
        rows.push(`${slot.start_time} – ${slot.end_time} — ${cls?.name ?? 'Classe'} · ${disc || 'Créneau'}${slot.room ? ` (salle ${slot.room})` : ''}`);
      }
    }
    for (const entry of data.journal) {
      if (entry.lesson_date !== d) continue;
      const cs = data.classSchedules.find((c) => c.id === entry.class_schedule_id);
      const slot = cs?.slots.find((s) => s.id === entry.slot_id);
      const cls = data.classes.find((c) => c.id === cs?.class_id);
      const content = entry.content as Partial<LessonContent> | null;
      rows.push(`Journal — ${cls?.name ?? 'Classe'} · ${slot?.discipline || 'Leçon'}${content?.main_activity ? ` : ${content.main_activity.slice(0, 100)}` : ''}`);
    }
    for (const hw of data.homeworks) {
      if (hw.week_start !== mondayOf(d) || hw.day_of_week !== dayName) continue;
      const cls = data.classes.find((c) => c.id === hw.class_id);
      const disc = hw.discipline === 'Autres' && hw.custom_discipline ? hw.custom_discipline : hw.discipline;
      rows.push(`Devoirs — ${cls?.name ?? 'Classe'} · ${disc} : ${hw.content.slice(0, 120)}`);
    }
    for (const it of data.interviews) {
      if (it.interview_date !== d) continue;
      const stu = data.students.find((s) => s.id === it.student_id);
      rows.push(`Entretien${it.interview_time ? ` ${it.interview_time}` : ''} — ${stu ? `${stu.firstname} ${stu.lastname}` : 'élève'}${it.main_subject ? ` : ${it.main_subject}` : ''}`);
    }
    for (const r of data.reminders) {
      if (r.reminder_date !== d) continue;
      rows.push(`Rappel — ${r.title}`);
    }
    for (const n of data.notes) {
      if (n.created_at.slice(0, 10) !== d) continue;
      rows.push(`Carnet — ${n.content.slice(0, 140)}${n.content.length > 140 ? '…' : ''}`);
    }
    const summary = data.summaries.find((s) => s.summary_date === d);
    if (summary) rows.push(`Résumé de la journée — ${summary.content.slice(0, 200)}`);

    return `<h2>${dayName} ${formatShort(d)}</h2>${
      rows.length === 0
        ? '<p class="day-empty">Aucune donnée pour ce jour.</p>'
        : `<ul>${rows.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`
    }`;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Dossier remplaçant - ${periodLabel}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; max-width: 800px; margin: 0 auto; }
  .pdf-header { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 12px; }
  .pdf-header img { width: 36px; height: 36px; object-fit: contain; }
  .pdf-header h1 { font-size: 18px; color: #2563eb; margin: 0; }
  .pdf-header .date { margin-left: auto; font-size: 13px; color: #475569; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #334155; margin: 14px 0 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
  ul { margin: 0 0 4px 18px; }
  li { font-size: 12px; line-height: 1.6; color: #1e293b; }
  .day-empty { font-size: 12px; color: #94a3b8; }
  .critical-title { color: #b91c1c; border-bottom-color: #fecaca; }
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
    <div class="date">${esc(periodLabel)}</div>
  </div>
  ${criticalHtml}
  ${daySections}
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

export default function PrepareReplacementPage() {
  const { alias } = useAuth();
  const { activeYearId } = useSchoolYear();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [mode, setMode] = useState<'date' | 'period'>('date');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState('');

  const [aliases, setAliases] = useState<(UserAliasItem & { allowed_modules?: string[] | null })[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [aliasChoice, setAliasChoice] = useState<'new' | number | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState(randomPassword());
  const [selectedModules, setSelectedModules] = useState<string[]>([...RECOMMENDED_MODULES]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [result, setResult] = useState<{ email: string; created: boolean; password: string | null } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [a, c] = await Promise.all([
          userAliasesApi.list().catch(() => []),
          classesApi.list(activeYearId ?? undefined).catch(() => [] as ClassItem[]),
        ]);
        setAliases(a);
        setClasses(c);
      } finally {
        setLoading(false);
      }
    })();
  }, [activeYearId]);

  const temporaryAliases = useMemo(
    () => aliases.filter((a) => a.alias_kind === 'temporary'),
    [aliases],
  );

  const periodEnd = mode === 'date' ? startDate : endDate;
  const periodValid = !!startDate && (
    mode === 'date' || (!!endDate && endDate >= startDate && daysBetween(startDate, endDate) <= 30)
  );
  const span = mode === 'period' && startDate && endDate && endDate >= startDate
    ? daysBetween(startDate, endDate) + 1
    : (startDate ? 1 : 0);

  const selectedAlias = typeof aliasChoice === 'number'
    ? aliases.find((a) => a.id === aliasChoice) ?? null
    : null;

  // Quand un Alias existant est choisi : ses modules actifs restent cochés,
  // les modules recommandés s'ajoutent (rien n'est retiré sans action explicite).
  useEffect(() => {
    if (typeof aliasChoice === 'number') {
      const current = aliases.find((a) => a.id === aliasChoice)?.allowed_modules ?? [];
      setSelectedModules(Array.from(new Set([...current, ...RECOMMENDED_MODULES])));
    } else if (aliasChoice === 'new') {
      setSelectedModules([...RECOMMENDED_MODULES]);
    }
  }, [aliasChoice, aliases]);

  const aliasStepValid = aliasChoice === 'new'
    ? /.+@.+\..+/.test(newEmail.trim()) && newPassword.length >= 6
    : aliasChoice !== null;

  const days = periodValid ? schoolDays(startDate, periodEnd) : [];

  function toggleModule(key: string) {
    setSelectedModules((prev) => prev.includes(key)
      ? prev.filter((k) => k !== key)
      : [...prev, key]);
  }

  async function handleGenerate() {
    if (!periodValid || !aliasStepValid) return;
    setGenerating(true);
    setGenError('');
    try {
      let email: string;
      let created = false;
      if (aliasChoice === 'new') {
        email = newEmail.trim();
        await userAliasesApi.create({
          email,
          password: newPassword,
          allowed_modules: selectedModules,
          allowed_classes: classes.map((c) => c.id),
          alias_kind: 'temporary',
          read_only: true,
          expires_at: periodEnd,
        });
        created = true;
      } else if (typeof aliasChoice === 'number') {
        const a = aliases.find((x) => x.id === aliasChoice);
        email = a?.email ?? '';
        await userAliasesApi.update(aliasChoice, { allowed_modules: selectedModules });
      } else {
        return;
      }
      try {
        const pdfData = await loadPeriodPdfData();
        buildPeriodPdf(startDate, periodEnd, pdfData);
      } catch {
        // Le PDF est régénérable depuis le résumé ; l'Alias est déjà en place.
      }
      setResult({ email, created, password: created ? newPassword : null });
      setStep(4);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Erreur lors de la préparation du remplacement');
    } finally {
      setGenerating(false);
    }
  }

  async function regeneratePdf() {
    if (!periodValid) return;
    try {
      const pdfData = await loadPeriodPdfData();
      buildPeriodPdf(startDate, periodEnd, pdfData);
    } catch { /* ignore */ }
  }

  if (alias) {
    return (
      <AppLayout title="Préparer un remplacement" subtitle="Réservé au compte principal.">
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            Cette page est réservée au compte principal. Connectez-vous avec votre compte enseignant.
          </p>
        </div>
      </AppLayout>
    );
  }

  const stepLabels = ['Période', 'Alias', 'Accès', 'Résumé'];

  return (
    <AppLayout
      title="Préparer un remplacement"
      subtitle="Orchestre un accès Alias et le dossier remplaçant pour une date ou une période."
    >
      {/* Fil d'étapes */}
      <div className="mb-6 flex items-center gap-2 flex-wrap">
        {stepLabels.map((label, i) => {
          const n = (i + 1) as 1 | 2 | 3 | 4;
          return (
            <div key={label} className="flex items-center gap-2">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                step === n ? 'bg-primary-600 text-white' : step > n ? 'bg-success-100 text-success-700' : 'bg-slate-100 text-slate-400'
              }`}>{step > n ? '✓' : n}</span>
              <span className={`text-sm ${step === n ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{label}</span>
              {i < stepLabels.length - 1 && <span className="mx-1 h-px w-6 bg-slate-200" />}
            </div>
          );
        })}
      </div>

      {/* Étape 1 : période */}
      {step === 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <CalendarRange className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">1. Date ou période</h2>
              <p className="text-sm text-slate-500">Jours ouvrables (lundi à vendredi), 30 jours maximum.</p>
            </div>
          </header>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('date')}
              className={`btn btn-sm ${mode === 'date' ? 'btn-primary' : 'btn-secondary'}`}
            >
              Date seule
            </button>
            <button
              type="button"
              onClick={() => setMode('period')}
              className={`btn btn-sm ${mode === 'period' ? 'btn-primary' : 'btn-secondary'}`}
            >
              Période
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {mode === 'date' ? 'Date du remplacement' : 'Début'}
              </label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-base w-full" />
            </div>
            {mode === 'period' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Fin</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} min={startDate} className="input-base w-full" />
              </div>
            )}
          </div>
          {mode === 'period' && endDate && daysBetween(startDate, endDate) > 30 && (
            <p className="text-sm text-danger-600">Maximum 30 jours (limite d'un Alias temporaire).</p>
          )}

          <div className="flex justify-end">
            <button onClick={() => setStep(2)} disabled={!periodValid} className="btn btn-md btn-primary disabled:opacity-50">
              Continuer
            </button>
          </div>
        </section>
      )}

      {/* Étape 2 : alias */}
      {step === 2 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <UserCog className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">2. Compte Alias du remplaçant</h2>
              <p className="text-sm text-slate-500">
                Utilisez un Alias temporaire existant ou créez-en un, valable jusqu'au {periodEnd ? formatShort(periodEnd) : '—'}.
              </p>
            </div>
          </header>

          {loading ? (
            <div className="flex items-center gap-2 py-6 text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Chargement...</div>
          ) : (
            <div className="space-y-2">
              <label className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${aliasChoice === 'new' ? 'border-primary-300 bg-primary-50/50 ring-1 ring-primary-200' : 'border-slate-200 hover:border-slate-300'}`}>
                <input type="radio" checked={aliasChoice === 'new'} onChange={() => setAliasChoice('new')} className="mt-1 h-4 w-4 text-primary-600" />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">Créer un nouvel Alias temporaire</span>
                  <span className="block text-xs text-slate-500">Lecture seule, expire automatiquement à la fin de la période.</span>
                </span>
              </label>

              {aliasChoice === 'new' && (
                <div className="ml-6 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Identifiant (email)</label>
                    <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="remplacant@exemple.ch" className="input-base w-full" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Mot de passe</label>
                    <div className="flex gap-2">
                      <input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input-base w-full font-mono" />
                      <button type="button" onClick={() => setNewPassword(randomPassword())} className="btn btn-md btn-secondary !px-3 flex-shrink-0" title="Générer un mot de passe">
                        <KeyRound className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {temporaryAliases.length > 0 && (
                    <p className="sm:col-span-2 text-xs text-amber-600">
                      Un Alias temporaire existe déjà ({temporaryAliases.map((a) => a.email).join(', ')}). La limite est de 2 Alias ; si la création est refusée, choisissez l'Alias existant ci-dessous.
                    </p>
                  )}
                </div>
              )}

              {temporaryAliases.map((a) => (
                <label key={a.id} className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${aliasChoice === a.id ? 'border-primary-300 bg-primary-50/50 ring-1 ring-primary-200' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="radio" checked={aliasChoice === a.id} onChange={() => setAliasChoice(a.id)} className="mt-1 h-4 w-4 text-primary-600" />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{a.email}</span>
                    <span className="block text-xs text-slate-500">
                      Alias temporaire existant · {a.is_active ? 'actif' : 'suspendu'}{a.expires_at ? ` · jusqu'au ${formatShort(a.expires_at.slice(0, 10))}` : ''}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}

          <div className="flex justify-between">
            <button onClick={() => setStep(1)} className="btn btn-md btn-secondary">Retour</button>
            <button onClick={() => setStep(3)} disabled={!aliasStepValid} className="btn btn-md btn-primary disabled:opacity-50">Continuer</button>
          </div>
        </section>
      )}

      {/* Étape 3 : accès */}
      {step === 3 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <ShieldCheck className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">3. Accès du remplaçant</h2>
              <p className="text-sm text-slate-500">
                Modules recommandés pré-cochés. L'Assistant de remplacement est toujours accessible, sans réglage.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {MODULE_OPTIONS.map((m) => {
              const checked = selectedModules.includes(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => toggleModule(m.key)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                    checked ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-200' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span className={`flex h-4 w-4 items-center justify-center rounded border flex-shrink-0 ${checked ? 'bg-primary-600 border-primary-600' : 'bg-white border-slate-300'}`}>
                    {checked && <CheckCircle2 className="h-3 w-3 text-white" />}
                  </span>
                  {m.label}
                  {RECOMMENDED_MODULES.includes(m.key) && <span className="ml-auto text-[10px] uppercase tracking-wide text-primary-500">recommandé</span>}
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            <span>
              {aliasChoice === 'new'
                ? `Nouvel Alias temporaire, lecture seule, valable jusqu'au ${periodEnd ? formatShort(periodEnd) : '—'}, avec accès aux ${classes.length} classe(s).`
                : `Les modules cochés remplaceront les accès actuels de l'Alias ${selectedAlias?.email ?? ''} (règles de sécurité inchangées). Ses classes restent celles déjà définies.`}
            </span>
          </div>

          {genError && (
            <div className="rounded-xl bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{genError}</div>
          )}

          <div className="flex justify-between">
            <button onClick={() => setStep(2)} disabled={generating} className="btn btn-md btn-secondary">Retour</button>
            <button onClick={handleGenerate} disabled={generating || selectedModules.length === 0} className="btn btn-md btn-primary disabled:opacity-50">
              {generating ? <><Loader2 className="h-4 w-4 animate-spin" /> Préparation...</> : <><ClipboardPaste className="h-4 w-4" /> Préparer le remplacement</>}
            </button>
          </div>
        </section>
      )}

      {/* Étape 4 : résumé */}
      {step === 4 && result && (
        <section className="rounded-2xl border border-success-200 bg-gradient-to-r from-success-50 via-white to-white p-6 shadow-sm space-y-4 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success-100">
              <CheckCircle2 className="h-5 w-5 text-success-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Remplacement prêt</h2>
              <p className="text-sm text-slate-500">Récapitulatif de l'accès et du dossier générés.</p>
            </div>
          </header>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Alias</dt>
              <dd className="mt-1 font-medium text-slate-900">{result.email}{result.created ? ' (créé)' : ' (mis à jour)'}</dd>
              {result.password && (
                <dd className="mt-1 text-xs text-slate-500">
                  Mot de passe (à conserver, affiché une seule fois) : <span className="font-mono font-semibold text-slate-800">{result.password}</span>
                </dd>
              )}
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Période</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {startDate === periodEnd ? formatShort(startDate) : `${formatShort(startDate)} — ${formatShort(periodEnd)}`}
                <span className="ml-2 text-xs font-normal text-slate-500">({days.length} jour(s) ouvrable(s))</span>
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3 sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Accès</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {selectedModules.map((key) => (
                  <span key={key} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-700">
                    <Users className="h-3 w-3" />
                    {MODULE_OPTIONS.find((m) => m.key === key)?.label ?? key}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  Assistant de remplacement (toujours accessible)
                </span>
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3 sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">PDF remplaçant</dt>
              <dd className="mt-1 flex items-center gap-3">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-success-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Généré (informations critiques + chaque jour de la période)
                </span>
                <button onClick={regeneratePdf} className="btn btn-sm btn-secondary">
                  <FileDown className="h-3.5 w-3.5" />
                  Réouvrir / réimprimer
                </button>
              </dd>
            </div>
          </dl>

          <div className="flex justify-between">
            <button
              onClick={() => { setStep(1); setResult(null); setGenError(''); setAliasChoice(null); setNewEmail(''); setNewPassword(randomPassword()); }}
              className="btn btn-md btn-secondary"
            >
              Préparer un autre remplacement
            </button>
          </div>
        </section>
      )}
    </AppLayout>
  );
}
