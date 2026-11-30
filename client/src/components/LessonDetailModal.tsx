import { useState, useEffect, useCallback, useMemo, type ReactNode, type ComponentType, type FormEvent } from 'react';
import {
  X, Save, Download, Clock, Users, LayoutGrid, BookOpen,
  Trash2, FileText, CalendarX, ClipboardCheck, Plus, User, CheckSquare, UsersRound,
  Layers, CheckCircle2, AlertCircle, Circle, XCircle, ChevronDown, ExternalLink,
  GraduationCap, Loader2, Bell, RotateCw, Copy, ClipboardPaste,
} from 'lucide-react';
import DisciplineSelect from '@/components/DisciplineSelect';
import AutoTextarea from '@/components/AutoTextarea';
import PerObjectiveSelect from '@/components/PerObjectiveSelect';
import PlanView from '@/components/PlanView';
import QuickObservationModal, { type QuickObservationResult } from '@/components/QuickObservationModal';
import { DEFAULT_DISCIPLINES, OTHER_DISCIPLINE } from '@/lib/schedule-types';
import { EMPTY_LESSON_CONTENT, PHASE_TYPES, LessonContent, LessonStatus, PhaseType, LESSON_BG_COLORS, LESSON_BORDER_COLORS } from '@/lib/journal-types';
import { perObjectivesApi, type PerObjectiveItem } from '@/lib/api';
import { plansApi, studentsApi, observationsApi, absencesApi, trackingApi, evaluationsApi, EVALUATION_TYPES, evaluationTypeLabel, countsTowardsAverage, gradeHasScore, absenceDayPeriodLabel, type ClassItem, type ClassPlanItem, type StudentItem, type ClassScheduleSlot, type AbsenceItem, type TrackingCreateBody, type TrackingItem, type EvaluationItem, type JournalEntry as ApiJournalEntry, remindersApi } from '@/lib/api';
// YP-70 : source unique des systèmes d'évaluation
import { gradingSystemDef, normalizeGradingSystem, semesterIsNumeric, roundOfficial, APPRECIATION_OPTIONS } from '@/lib/grading-system';
import { useSchoolYear } from '@/lib/school-year-context';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import {
  readClipboard, writeClipboard, subscribeClipboard, clearClipboard,
  extractCopyableContent, pasteContentInto, type LessonClipboardEntry,
} from '@/lib/lesson-clipboard';

interface LessonWithSchedule extends ClassScheduleSlot {
  classScheduleId: number;
  classId: number;
  className: string;
  journalEntry?: ApiJournalEntry;
  lessonDate: string;
}

interface Props {
  lesson: LessonWithSchedule;
  classes: ClassItem[];
  onClose: () => void;
  onSave: (content: LessonContent, status: LessonStatus) => void;
}

function displayDiscipline(d: string, custom: string): string {
  if (d === OTHER_DISCIPLINE && custom.trim()) return custom.trim();
  return d;
}

export default function LessonDetailModal({ lesson, classes, onClose, onSave }: Props) {
  const existingContent = lesson.journalEntry?.content as LessonContent | undefined;
  const existingStatus = lesson.journalEntry?.status as LessonStatus | undefined;

  const [content, setContent] = useState<LessonContent>({
    ...EMPTY_LESSON_CONTENT,
    ...(existingContent ?? {}),
    bg_color: lesson.bg_color || EMPTY_LESSON_CONTENT.bg_color,
    border_color: lesson.border_color || EMPTY_LESSON_CONTENT.border_color,
    specifics: existingContent
      ? (existingContent.specifics ?? '')
      : (lesson.recurring_specifics?.trim() || ''),
  });
  const [, setStatus] = useState<LessonStatus>(existingStatus ?? 'draft');
  const [plans, setPlans] = useState<ClassPlanItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<ClassPlanItem | null>(null);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [observationStudent, setObservationStudent] = useState<StudentItem | null>(null);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [showBulkObservation, setShowBulkObservation] = useState(false);
  const [bulkObservationText, setBulkObservationText] = useState('');
  const [bulkValidation, setBulkValidation] = useState('');
  const [bulkCapability, setBulkCapability] = useState('');
  const [bulkCustomCapability, setBulkCustomCapability] = useState('');
  const [savingBulkObs, setSavingBulkObs] = useState(false);
  const [reminderCreated, setReminderCreated] = useState(false);
  const [lessonAbsences, setLessonAbsences] = useState<AbsenceItem[]>([]);
  const [perObjectives, setPerObjectives] = useState<PerObjectiveItem[]>([]);
  const { activeYearId } = useSchoolYear();

  useEffect(() => {
    perObjectivesApi.list().then(setPerObjectives).catch(() => {});
  }, []);

  const [showTrackingModal, setShowTrackingModal] = useState(false);
  const [trackingMode, setTrackingMode] = useState<'single' | 'multi' | 'class'>('single');
  const [trackingTitle, setTrackingTitle] = useState('');
  const [trackingDescription, setTrackingDescription] = useState('');
  const [trackingStatus, setTrackingStatus] = useState('not_started');
  const [trackingStudentId, setTrackingStudentId] = useState(0);
  const [trackingStudentIds, setTrackingStudentIds] = useState<number[]>([]);
  const [savingTracking, setSavingTracking] = useState(false);
  const [lessonTrackings, setLessonTrackings] = useState<TrackingItem[]>([]);
  const [expandedTaskTitle, setExpandedTaskTitle] = useState<string | null>(null);
  const [lessonEvaluations, setLessonEvaluations] = useState<EvaluationItem[]>([]);
  const [showEvalModal, setShowEvalModal] = useState(false);
  const [gradeEntryEval, setGradeEntryEval] = useState<EvaluationItem | null>(null);
  // YP-70 : brouillon adapté au système — score numérique OU appréciation
  const [gradeDraft, setGradeDraft] = useState<Record<number, { score?: number; appreciation?: string }>>({});
  const [savingGrades, setSavingGrades] = useState(false);

  // Lesson clipboard (copy/paste)
  const [clipboard, setClipboard] = useState<LessonClipboardEntry | null>(readClipboard);
  const [pasteFlash, setPasteFlash] = useState(false);

  useEffect(() => subscribeClipboard(() => setClipboard(readClipboard())), []);

  const primaryDiscipline = lesson.discipline;
  const dispDiscipline = displayDiscipline(primaryDiscipline, lesson.custom_discipline);
  const cls = classes.find((c) => c.id === lesson.classId);
  const classCycle = cls?.cycle ?? '';
  // YP-70 : système d'évaluation de la classe (défaut notes_1_6, historique préservé)
  const gradingSystem = normalizeGradingSystem(cls?.grading_system);

  function toggleStudentSelection(id: number) {
    setSelectedStudentIds((prev) => prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]);
  }

  function exitMultiSelect() {
    setMultiSelectMode(false);
    setSelectedStudentIds([]);
  }

  async function saveBulkObservations() {
    if (!bulkObservationText.trim() || selectedStudentIds.length === 0) return;
    setSavingBulkObs(true);
    try {
      await Promise.all(selectedStudentIds.map((sid) =>
        observationsApi.create({
          school_year_id: activeYearId ?? null,
          class_id: lesson.classId ?? null,
          student_id: sid,
          discipline: primaryDiscipline,
          custom_discipline: content.custom_discipline,
          observation_date: lesson.lessonDate,
          start_time: lesson.start_time,
          end_time: lesson.end_time,
          per_objectives: content.per_objectives,
          operational_objectives: content.operational_objectives,
          transversal_capability: bulkCapability,
          custom_capability: bulkCustomCapability,
          validation: bulkValidation,
          observation_text: bulkObservationText,
        }),
      ));
      const newObs = selectedStudentIds.map((sid) => {
        const stu = students.find((s) => s.id === sid);
        return { student_id: sid, student_name: stu ? `${stu.firstname} ${stu.lastname}` : '', text: bulkObservationText };
      });
      update('observations', [...content.observations, ...newObs]);
      setBulkObservationText('');
      setBulkValidation('');
      setBulkCapability('');
      setBulkCustomCapability('');
      setShowBulkObservation(false);
      exitMultiSelect();
    } catch { /* ignore */ } finally { setSavingBulkObs(false); }
  }

  async function createReminderFromSpecifics() {
    try {
      await remindersApi.create({
        title: `${dispDiscipline} — ${cls?.name ?? ''} — ${lesson.lessonDate}`,
        description: content.specifics || '',
        reminder_date: lesson.lessonDate,
        reminder_time: lesson.start_time || '',
        class_id: lesson.classId ?? null,
        schedule_id: lesson.classScheduleId ?? null,
        slot_id: null,
        source: 'specifics',
      });
      setReminderCreated(true);
      setTimeout(() => setReminderCreated(false), 3000);
    } catch { /* ignore */ }
  }

  const loadPlansAndStudents = useCallback(async () => {
    if (!lesson.classId) {
      setLoadingPlans(false);
      return;
    }
    setLoadingPlans(true);
    try {
      const [plansData, studentsData] = await Promise.all([
        plansApi.list(lesson.classId),
        studentsApi.list(lesson.classId),
      ]);
      setPlans(plansData);
      setStudents(studentsData);
      const savedPlanId = existingContent?.selected_plan_id;
      const planToSelect = savedPlanId
        ? plansData.find((p) => p.id === savedPlanId) ?? plansData[0] ?? null
        : plansData[0] ?? null;
      setSelectedPlan(planToSelect);
    } catch {
      // silently fail — plans are optional
    } finally {
      setLoadingPlans(false);
    }
  }, [lesson.classId]);

  useEffect(() => {
    loadPlansAndStudents();
  }, [loadPlansAndStudents]);

  useEffect(() => {
    if (!lesson.classId) { setLessonAbsences([]); return; }
    absencesApi.list({ class_id: lesson.classId, absence_date: lesson.lessonDate })
      .then((data) => setLessonAbsences(data))
      .catch(() => setLessonAbsences([]));
  }, [lesson.classId, lesson.lessonDate]);

  function update<K extends keyof LessonContent>(key: K, value: LessonContent[K]) {
    setContent((prev) => ({ ...prev, [key]: value }));
  }

  function handleSave(saveStatus: LessonStatus) {
    setStatus(saveStatus);
    onSave(content, saveStatus);
  }

  function exportLessonPdf() {
    const w = window.open('', '_blank');
    if (!w) return;
    const html = generateLessonPdfHtml(lesson, content, cls?.name ?? '', lessonAbsences, students, perObjectives);
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
  }

  function updateObservation(index: number, field: 'student_id' | 'student_name' | 'text', value: string | number) {
    const updated = [...content.observations];
    if (field === 'student_id') {
      const student = students.find((s) => s.id === Number(value));
      updated[index] = { ...updated[index], student_id: Number(value), student_name: student ? `${student.firstname} ${student.lastname}` : '' };
    } else {
      updated[index] = { ...updated[index], [field]: String(value) };
    }
    update('observations', updated);
  }

  function removeObservation(index: number) {
    update('observations', content.observations.filter((_, i) => i !== index));
  }

  function openTrackingModal() {
    setTrackingMode('single');
    setTrackingTitle('');
    setTrackingDescription('');
    setTrackingStatus('not_started');
    setTrackingStudentId(students[0]?.id ?? 0);
    setTrackingStudentIds([]);
    setShowTrackingModal(true);
  }

  async function saveTracking() {
    setSavingTracking(true);
    try {
      const body: TrackingCreateBody = {
        school_year_id: activeYearId ?? null,
        class_id: lesson.classId ?? null,
        title: trackingTitle,
        description: trackingDescription,
        tracking_date: lesson.lessonDate,
        status: trackingStatus,
        source: 'journal',
        discipline: primaryDiscipline,
        custom_discipline: content.custom_discipline,
        per_objectives: content.per_objectives,
        operational_objectives: content.operational_objectives,
      };
      if (trackingMode === 'single' && trackingStudentId) {
        await trackingApi.create({ ...body, student_id: trackingStudentId });
      } else if (trackingMode === 'multi' && trackingStudentIds.length > 0) {
        await trackingApi.create({ ...body, student_ids: trackingStudentIds });
      } else if (trackingMode === 'class' && students.length > 0) {
        await trackingApi.create({ ...body, student_ids: students.map((s) => s.id) });
      }
      setShowTrackingModal(false);
    } catch { /* ignore */ } finally { setSavingTracking(false); }
  }

  function toggleTrackingStudent(id: number) {
    setTrackingStudentIds((prev) =>
      prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]
    );
  }

  const loadLessonTrackings = useCallback(async () => {
    if (!lesson.classId) { setLessonTrackings([]); return; }
    try {
      const data = await trackingApi.list({ class_id: lesson.classId });
      const filtered = data.filter(
        (t) => t.source === 'journal' && t.tracking_date === lesson.lessonDate
      );
      setLessonTrackings(filtered);
    } catch { setLessonTrackings([]); }
  }, [lesson.classId, lesson.lessonDate]);

  useEffect(() => { loadLessonTrackings(); }, [loadLessonTrackings]);

  async function handleLessonChangeStatus(trk: TrackingItem, newStatus: string) {
    try {
      await trackingApi.update(trk.id, { status: newStatus });
      await loadLessonTrackings();
    } catch { /* ignore */ }
  }

  const lessonTaskGroups = useMemo(() => {
    const groups: Record<string, TrackingItem[]> = {};
    for (const t of lessonTrackings) {
      const key = t.title || 'Sans titre';
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    }
    return Object.entries(groups).map(([title, trks]) => ({ title, trackings: trks }));
  }, [lessonTrackings]);

  const isHomework = dispDiscipline.toLowerCase() === 'devoirs';

  const EVALUATION_PHASES = ['Évaluation formative', 'Évaluation sommative', 'Évaluation certificative'];
  const canCreateEvaluation = EVALUATION_PHASES.includes(content.phase_type);

  const phaseToEvalType: Record<string, string> = {
    'Évaluation formative': 'formative',
    'Évaluation sommative': 'summative',
    'Évaluation certificative': 'certificative',
  };

  const loadLessonEvaluations = useCallback(async () => {
    if (!lesson.classId) { setLessonEvaluations([]); return; }
    try {
      const data = await evaluationsApi.list({ class_id: lesson.classId });
      const filtered = data.filter(
        (e) => e.evaluation_date === lesson.lessonDate &&
        displayDiscipline(e.discipline, e.custom_discipline) === dispDiscipline
      );
      setLessonEvaluations(filtered);
    } catch { setLessonEvaluations([]); }
  }, [lesson.classId, lesson.lessonDate, dispDiscipline]);

  useEffect(() => { loadLessonEvaluations(); }, [loadLessonEvaluations]);

  async function handleCreateEvaluation(body: {
    title: string;
    class_id: number;
    discipline: string;
    custom_discipline: string;
    evaluation_type: string;
    evaluation_date: string;
    coefficient: number;
    remarks: string;
  }) {
    try {
      await evaluationsApi.create({ ...body, school_year_id: activeYearId ?? null });
      setShowEvalModal(false);
      await loadLessonEvaluations();
    } catch { /* ignore */ }
  }

  async function handleSaveGradesFromModal() {
    if (!gradeEntryEval) return;
    setSavingGrades(true);
    try {
      const grades = Object.entries(gradeDraft)
        .filter(([, entry]) => entry.score !== undefined || entry.appreciation)
        .map(([sid, entry]) => ({
          student_id: Number(sid),
          score: entry.score ?? 0,
          appreciation: entry.appreciation ?? '',
        }));
      await evaluationsApi.saveGrades(gradeEntryEval.id, grades);
      setGradeEntryEval(null);
      setGradeDraft({});
      await loadLessonEvaluations();
    } catch { /* ignore */ } finally { setSavingGrades(false); }
  }

  function handleCopyLesson() {
    const entry: LessonClipboardEntry = {
      content: extractCopyableContent(content),
      sourceClassName: cls?.name ?? '',
      sourceDiscipline: dispDiscipline,
      copiedAt: Date.now(),
    };
    writeClipboard(entry);
  }

  function handlePasteLesson() {
    if (!clipboard) return;
    setContent((prev) => pasteContentInto(prev, clipboard.content, { keepTargetColors: true }));
    setPasteFlash(true);
    setTimeout(() => setPasteFlash(false), 1500);
  }

  function handleClearClipboard() {
    clearClipboard();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-4xl rounded-2xl bg-white shadow-xl max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ backgroundColor: content.bg_color || lesson.bg_color, border: `2px solid ${content.border_color || lesson.border_color}` }}>
              <BookOpen className="h-5 w-5" style={{ color: content.border_color || lesson.border_color }} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{dispDiscipline}</h2>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Clock className="h-3 w-3" />
                {lesson.day} {lesson.start_time}–{lesson.end_time}
                {cls && <span>· {cls.name}</span>}
                {lesson.room && <span>· Salle {lesson.room}</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyLesson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
              title="Copier le contenu pédagogique de cette leçon"
            >
              <Copy className="h-4 w-4" />
              <span className="hidden sm:inline">Copier</span>
            </button>
            <button
              onClick={handlePasteLesson}
              disabled={!clipboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
              title={clipboard ? `Coller depuis ${clipboard.sourceClassName} (${clipboard.sourceDiscipline})` : 'Aucune leçon copiée'}
            >
              <ClipboardPaste className="h-4 w-4" />
              <span className="hidden sm:inline">Coller</span>
            </button>
            <button
              onClick={openTrackingModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-sm text-primary-700 transition hover:bg-primary-100"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Ajouter un suivi</span>
            </button>
            {canCreateEvaluation && (
              <button
                onClick={() => setShowEvalModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-sm text-primary-700 transition hover:bg-primary-100"
              >
                <GraduationCap className="h-4 w-4" />
                <span className="hidden sm:inline">Ajouter une évaluation</span>
              </button>
            )}
            <button
              onClick={exportLessonPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">PDF</span>
            </button>
            <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {clipboard && (
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-primary-50/40 px-6 py-2 text-xs text-slate-600">
            <div className="flex items-center gap-2 min-w-0">
              <ClipboardPaste className="h-3.5 w-3.5 text-primary-600 flex-shrink-0" />
              <span className="truncate">
                Leçon copiée : <strong className="text-slate-800">{clipboard.sourceDiscipline}</strong> · {clipboard.sourceClassName}
              </span>
            </div>
            <button onClick={handleClearClipboard} className="text-slate-400 hover:text-rose-500 transition flex-shrink-0" title="Vider le presse-papiers">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="px-6 py-5 space-y-6">
          {/* Section 1: Informations générales */}
          <Section title="Informations générales" icon={BookOpen}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <InfoField label="Discipline" value={dispDiscipline} />
              <InfoField label="Classe" value={cls?.name ?? '—'} />
              <InfoField label="Heure début" value={lesson.start_time} />
              <InfoField label="Heure fin" value={lesson.end_time} />
            </div>
            <div className="mt-3 text-sm text-slate-500">
              Date : {new Date(lesson.lessonDate).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>

            <label className="mt-4 flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={content.is_interdisciplinary}
                onChange={(e) => update('is_interdisciplinary', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
              <span className="text-sm font-medium text-slate-700">Interdisciplinarité</span>
            </label>

            {content.is_interdisciplinary && (
              <div className="mt-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Disciplines supplémentaires</label>
                <DisciplineSelect
                  selected={content.additional_disciplines}
                  onChange={(d) => update('additional_disciplines', d)}
                  availableDisciplines={[...DEFAULT_DISCIPLINES]}
                  customDiscipline={content.custom_discipline}
                  onCustomChange={(val) => update('custom_discipline', val)}
                />
              </div>
            )}
          </Section>

          {/* Section 2: Spécificités */}
          <Section title="Spécificités" icon={FileText}>
            {lesson.recurring_specifics?.trim() && !existingContent && (
              <div className="mb-2 flex items-center gap-1.5 rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1.5 text-[11px] text-blue-700">
                <RotateCw className="h-3 w-3" />
                Pré-rempli depuis l'horaire — modifiable
              </div>
            )}
            <AutoTextarea
              value={content.specifics}
              onChange={(e) => update('specifics', e.target.value)}
              placeholder="Notes spécifiques à cette leçon..."
              rows={3}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={createReminderFromSpecifics}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 transition hover:bg-amber-100"
              >
                <Bell className="h-3.5 w-3.5" />
                Créer un rappel
              </button>
              {reminderCreated && (
                <span className="text-xs text-green-600">Rappel créé !</span>
              )}
            </div>
          </Section>

          {/* Section 3: Objectifs PER */}
          <Section title="Objectifs PER" icon={BookOpen}>
            <PerObjectiveSelect
              selected={content.per_objectives}
              onChange={(codes) => update('per_objectives', codes)}
              defaultCycle={classCycle || undefined}
            />
            {content.per_objectives.length > 0 && (
              <div className="mt-2 text-xs text-slate-400">
                {content.per_objectives.length} objectif(s) sélectionné(s)
              </div>
            )}
          </Section>

          {/* Section 4: Objectifs opérationnels */}
          <Section title="Objectif(s) opérationnel(s)" icon={FileText}>
            <AutoTextarea
              value={content.operational_objectives}
              onChange={(e) => update('operational_objectives', e.target.value)}
              placeholder="Objectifs opérationnels de la leçon..."
              rows={3}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </Section>

          {/* Section 5: Différenciation */}
          <Section title="Différenciation" icon={FileText}>
            <AutoTextarea
              value={content.differentiation}
              onChange={(e) => update('differentiation', e.target.value)}
              placeholder="Mesures de différenciation pédagogique..."
              rows={3}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </Section>

          {/* Section 6: Déroulement de la leçon */}
          <Section title="Déroulement de la leçon" icon={FileText}>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Phase de travail</label>
                <div className="flex gap-2">
                  <select
                    value={content.phase_type}
                    onChange={(e) => update('phase_type', e.target.value as PhaseType | '')}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    <option value="">— Sélectionner —</option>
                    {PHASE_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  {content.phase_type === 'Autre' && (
                    <input
                      type="text"
                      value={content.custom_phase}
                      onChange={(e) => update('custom_phase', e.target.value)}
                      placeholder="Nom de la phase"
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                  )}
                </div>
              </div>

              <PhaseField label="Ouverture / Introduction" value={content.opening} onChange={(v) => update('opening', v)} />
              <PhaseField label="Partie principale / Déroulement" value={content.main_activity} onChange={(v) => update('main_activity', v)} />
              <PhaseField label="Fermeture / Conclusion" value={content.closing} onChange={(v) => update('closing', v)} />
              <PhaseField label="Transition" value={content.transition} onChange={(v) => update('transition', v)} />
            </div>
          </Section>

          {/* Section: Matériel */}
          <Section title="Matériel" icon={BookOpen}>
            <AutoTextarea
              value={content.materiel || ''}
              onChange={(e) => update('materiel', e.target.value)}
              placeholder="Matériel nécessaire, photocopies, crayons, matériel sportif ou scientifique, livres, ressources..."
              rows={2}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </Section>

          {/* Intervenants */}
          <Section title="Intervenants" icon={Users}>
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Cochez les sections où un intervenant extérieur intervient, puis décrivez son rôle.
              </p>
              {([
                { hasKey: 'has_operational_intervention', textKey: 'intervention_operational', label: 'Objectif opérationnel' },
                { hasKey: 'has_opening_intervention', textKey: 'intervention_opening', label: 'Introduction / Ouverture' },
                { hasKey: 'has_main_intervention', textKey: 'intervention_main', label: 'Déroulement / Partie principale' },
                { hasKey: 'has_closing_intervention', textKey: 'intervention_closing', label: 'Conclusion / Fermeture' },
              ] as const).map((item) => (
                <div key={item.hasKey}>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={content[item.hasKey]}
                      onChange={(e) => update(item.hasKey, e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                    />
                    <span className="text-sm font-medium text-slate-700">{item.label}</span>
                  </label>
                  {content[item.hasKey] && (
                    <AutoTextarea
                      value={content[item.textKey]}
                      onChange={(e) => update(item.textKey, e.target.value)}
                      placeholder={`Intervention pour : ${item.label}...`}
                      rows={2}
                      className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                  )}
                </div>
              ))}
            </div>
          </Section>

          {/* Section 7: Plan de classe */}
          <Section title="Plan de classe" icon={LayoutGrid}>
            {loadingPlans ? (
              <div className="flex items-center justify-center py-8">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
              </div>
            ) : !lesson.classId ? (
              <div className="py-6 text-center text-sm text-slate-400">
                Aucune classe liée à cette plage. Aucun plan de classe disponible.
              </div>
            ) : plans.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-400">
                Aucun plan de classe enregistré pour {cls?.name}. Créez-en un dans le module Plans de classe.
              </div>
            ) : (
              <div>
                <div className="mb-3">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Plan de classe</label>
                  <select
                    value={selectedPlan?.id ?? ''}
                    onChange={(e) => {
                      const plan = plans.find((p) => p.id === Number(e.target.value));
                      setSelectedPlan(plan ?? null);
                      update('selected_plan_id', plan?.id ?? null);
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                {selectedPlan && (
                  <div>
                    <div className="mb-3 flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (multiSelectMode) exitMultiSelect();
                          else setMultiSelectMode(true);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border-2 transition ${
                          multiSelectMode
                            ? 'bg-primary-50 text-primary-700 border-primary-400'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <UsersRound className="h-3.5 w-3.5" />
                        {multiSelectMode ? 'Termer la sélection' : 'Sélection multiple'}
                      </button>
                      {multiSelectMode && (
                        <span className="text-xs text-slate-500">
                          {selectedStudentIds.length} élève(s) sélectionné(s)
                        </span>
                      )}
                      {multiSelectMode && selectedStudentIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowBulkObservation(true)}
                          className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-primary-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Ajouter une observation
                        </button>
                      )}
                      {multiSelectMode && (
                        <button
                          type="button"
                          onClick={exitMultiSelect}
                          className="text-xs text-slate-500 hover:text-slate-700 transition"
                        >
                          Annuler
                        </button>
                      )}
                    </div>
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <PlanView
                        plan={selectedPlan}
                        students={students}
                        multiSelectMode={multiSelectMode}
                        selectedStudentIds={selectedStudentIds}
                        onToggleStudent={toggleStudentSelection}
                        onStudentClick={(student) => {
                          if (!multiSelectMode) setObservationStudent(student);
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </Section>

          {/* Absences (auto-synced) */}
          {lessonAbsences.length > 0 && (
            <Section title="Absences" icon={CalendarX}>
              <div className="space-y-2">
                {lessonAbsences.map((abs) => {
                  const stu = students.find((s) => s.id === abs.student_id);
                  const dispReason = abs.reason === 'Autre' && abs.custom_reason ? abs.custom_reason : abs.reason;
                  return (
                    <div key={abs.id} className="rounded-lg border border-orange-200 bg-orange-50/50 p-3">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-medium text-slate-800">{stu ? `${stu.firstname} ${stu.lastname}` : 'Élève'}</span>
                        {abs.start_time && (
                          <span className="text-xs text-slate-500">{abs.start_time}{abs.end_time ? `–${abs.end_time}` : ''}</span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        Motif : {dispReason || '—'}
                        {abs.remarks && <span className="ml-2">· {abs.remarks}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* Observations rapides */}
          {content.observations.length > 0 && (
            <Section title="Observations" icon={Users}>
              <div className="space-y-2">
                {content.observations.map((obs, i) => (
                  <div key={i} className="rounded-lg border border-slate-200 p-3 flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-slate-600 mb-1">{obs.student_name || 'Élève'}</div>
                      <input
                        type="text"
                        value={obs.text}
                        onChange={(e) => updateObservation(i, 'text', e.target.value)}
                        placeholder="Observation..."
                        className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                      />
                    </div>
                    <button
                      onClick={() => removeObservation(i)}
                      className="text-slate-400 hover:text-rose-500 transition"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Couleurs de la leçon */}
          <Section title="Couleurs de la leçon" icon={FileText}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur de fond</label>
                <div className="flex flex-wrap gap-1.5">
                  {LESSON_BG_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => update('bg_color', c.value)}
                      className={`h-7 w-7 rounded-lg border-2 transition hover:scale-110 ${
                        content.bg_color === c.value ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: c.value }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur du contour</label>
                <div className="flex flex-wrap gap-1.5">
                  {LESSON_BORDER_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => update('border_color', c.value)}
                      className={`h-7 w-7 rounded-lg border-2 transition hover:scale-110 ${
                        content.border_color === c.value ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: c.value }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3 rounded-lg p-3" style={{ backgroundColor: content.bg_color, border: `2px solid ${content.border_color}` }}>
              <div className="text-sm font-semibold" style={{ color: content.border_color }}>Aperçu</div>
              <div className="text-xs text-slate-600">{dispDiscipline} · {cls?.name ?? '—'}</div>
            </div>
          </Section>

          {/* Suivis liés à la leçon */}
          {lessonTaskGroups.length > 0 && (
            <Section title="Suivis liés à la leçon" icon={ClipboardCheck}>
              <div className="space-y-3">
                {lessonTaskGroups.map((group) => {
                  const done = group.trackings.filter((t) => t.status === 'done').length;
                  const toCorrect = group.trackings.filter((t) => t.status === 'to_correct').length;
                  const notSubmitted = group.trackings.filter((t) => t.status === 'not_submitted').length;
                  const notStarted = group.trackings.filter((t) => t.status === 'not_started').length;
                  const isExpanded = expandedTaskTitle === group.title;
                  return (
                    <div key={group.title} className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <button
                          onClick={() => setExpandedTaskTitle(isExpanded ? null : group.title)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left transition hover:bg-slate-50 -mx-4 -my-3 px-4 py-3 rounded-l-lg"
                        >
                          <Layers className="h-4 w-4 text-primary-600 flex-shrink-0" />
                          <span className="text-sm font-semibold text-slate-800 truncate">{group.title}</span>
                          <span className="text-xs text-slate-400">· {group.trackings.length} élève(s)</span>
                        </button>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 bg-green-50 border border-green-200 rounded px-1.5 py-0.5">
                            <CheckCircle2 className="h-3 w-3" />{done}
                          </span>
                          {toCorrect > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-yellow-700 bg-yellow-50 border border-yellow-200 rounded px-1.5 py-0.5">
                              <AlertCircle className="h-3 w-3" />{toCorrect}
                            </span>
                          )}
                          {notSubmitted > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-danger-700 bg-danger-50 border border-danger-200 rounded px-1.5 py-0.5">
                              <XCircle className="h-3 w-3" />{notSubmitted}
                            </span>
                          )}
                          {notStarted > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5">
                              <Circle className="h-3 w-3" />{notStarted}
                            </span>
                          )}
                          <button
                            onClick={() => {
                              const params = new URLSearchParams();
                              if (primaryDiscipline) {
                                params.set('discipline', dispDiscipline);
                              }
                              params.set('task', group.title);
                              window.location.href = `/suivi?${params.toString()}`;
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-primary-200 bg-primary-50 px-2 py-1 text-[10px] font-medium text-primary-700 transition hover:bg-primary-100"
                            title="Ouvrir le suivi"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Ouvrir
                          </button>
                          <ChevronDown className={`h-4 w-4 text-slate-400 transition cursor-pointer ${isExpanded ? 'rotate-180' : ''}`} onClick={() => setExpandedTaskTitle(isExpanded ? null : group.title)} />
                        </div>
                      </div>
                      {isExpanded && (
                        <div className="border-t border-slate-100 divide-y divide-slate-50">
                          {group.trackings.map((trk) => {
                            const stu = students.find((s) => s.id === trk.student_id);
                            const statusOpts = [
                              { value: 'done', label: 'Terminé', icon: CheckCircle2, color: 'text-green-700', bgColor: 'bg-green-50', borderColor: 'border-green-300' },
                              { value: 'to_correct', label: 'À corriger', icon: AlertCircle, color: 'text-yellow-700', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-300' },
                              { value: 'not_started', label: 'Pas commencé', icon: Circle, color: 'text-slate-600', bgColor: 'bg-slate-100', borderColor: 'border-slate-300' },
                              { value: 'not_submitted', label: 'Non remis', icon: XCircle, color: 'text-danger-700', bgColor: 'bg-danger-50', borderColor: 'border-danger-300' },
                            ];
                            return (
                              <div key={trk.id} className="px-4 py-2.5">
                                <div className="text-sm font-medium text-slate-700 mb-1.5">
                                  {stu ? `${stu.firstname} ${stu.lastname}` : 'Élève inconnu'}
                                </div>
                                <div className="flex flex-wrap items-center gap-1">
                                  {statusOpts.map((opt) => {
                                    const Icon = opt.icon;
                                    const isActive = trk.status === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        onClick={() => handleLessonChangeStatus(trk, opt.value)}
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border transition ${
                                          isActive ? `${opt.bgColor} ${opt.color} ${opt.borderColor}` : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'
                                        }`}
                                      >
                                        <Icon className="h-3 w-3" />
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* Évaluations liées à la leçon */}
          {lessonEvaluations.length > 0 && (
            <Section title="Évaluations liées à la leçon" icon={GraduationCap}>
              <div className="space-y-3">
                {lessonEvaluations.map((ev) => {
                  const grades = ev.grades ?? [];
      const scored = grades.filter((g) => gradeHasScore(g.status));
      const scores = scored.map((g) => g.score);
      // YP-70 : moyenne uniquement si le semestre est numérique, arrondie roundOfficial
      const evAvg = semesterIsNumeric(gradingSystem, ev.semester ?? 1) && scores.length > 0
        ? roundOfficial(scores.reduce((a, b) => a + b, 0) / scores.length, gradingSystem)
        : null;
      const missing = students.length - grades.length;
      const evTypeLabel = ev.evaluation_type === 'formative' ? 'Formative'
        : ev.evaluation_type === 'certificative' ? 'Certificative'
        : ev.evaluation_type === 'self' ? 'Autoévaluation'
        : 'Sommative';
                  return (
                    <div key={ev.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-800 truncate">{ev.title}</div>
                          <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                            <span>{evTypeLabel}</span>
                            <span>· Coef. {ev.coefficient}</span>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setGradeEntryEval(ev);
                            const draft: Record<number, { score?: number; appreciation?: string }> = {};
                            for (const g of (ev.grades ?? [])) { draft[g.student_id] = { score: g.score, appreciation: g.appreciation ?? '' }; }
                            setGradeDraft(draft);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-primary-200 bg-primary-50 px-2.5 py-1.5 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
                          title="Ouvrir l'évaluation"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Ouvrir l'évaluation
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-xs">
                        <span className="text-green-700 bg-green-50 border border-green-200 rounded px-1.5 py-0.5">{grades.length} résultat(s) saisi(s)</span>
                        {missing > 0 && (
                          <span className="text-orange-700 bg-orange-50 border border-orange-200 rounded px-1.5 py-0.5">{missing} résultat(s) manquant(s)</span>
                        )}
                        {evAvg !== null && (
                          <span className="text-primary-700 bg-primary-50 border border-primary-200 rounded px-1.5 py-0.5 font-medium">Moyenne: {evAvg}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* Section Devoirs */}
          {isHomework && (
            <Section title="Devoirs" icon={BookOpen}>
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-slate-600">
                  Cette leçon est consacrée aux devoirs. Accédez au module Devoirs pour gérer les travaux de la semaine.
                </p>
                <button
                  onClick={() => {
                    const params = new URLSearchParams({ date: lesson.lessonDate });
                    if (activeYearId) params.set('year', String(activeYearId));
                    if (lesson.classId) params.set('class', String(lesson.classId));
                    window.location.href = `/devoirs?${params.toString()}`;
                  }}
                  className="btn btn-md btn-primary whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4" />
                  Ouvrir les devoirs
                </button>
              </div>
            </Section>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 z-20 flex items-center justify-between border-t border-slate-100 px-6 py-4 bg-white">
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleSave('draft')}
              className="inline-flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-4 py-2 text-sm font-medium text-orange-700 transition hover:bg-orange-100"
            >
              <Save className="h-4 w-4" />
              Brouillon
            </button>
            <button
              onClick={() => handleSave('completed')}
              className="btn btn-md btn-primary"
            >
              <Save className="h-4 w-4" />
              Terminé
            </button>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Fermer
          </button>
        </div>
      </div>

      {observationStudent && (
        <QuickObservationModal
          student={observationStudent}
          className={cls?.name ?? ''}
          lessonDate={lesson.lessonDate}
          startTime={lesson.start_time}
          endTime={lesson.end_time}
          day={lesson.day}
          discipline={dispDiscipline}
          content={content}
          onSave={(result: QuickObservationResult) => {
            const newObs = {
              student_id: observationStudent.id,
              student_name: `${observationStudent.firstname} ${observationStudent.lastname}`,
              text: result.text,
            };
            update('observations', [...content.observations, newObs]);
            observationsApi.create({
              school_year_id: activeYearId ?? null,
              class_id: lesson.classId ?? null,
              student_id: observationStudent.id,
              discipline: primaryDiscipline,
              custom_discipline: content.custom_discipline,
              observation_date: lesson.lessonDate,
              start_time: lesson.start_time,
              end_time: lesson.end_time,
              per_objectives: content.per_objectives,
              operational_objectives: content.operational_objectives,
              transversal_capability: result.transversal_capability,
              custom_capability: result.custom_capability,
              validation: result.validation,
              observation_text: result.text,
            }).catch(() => {});
            setObservationStudent(null);
          }}
          onClose={() => setObservationStudent(null)}
        />
      )}

      {showTrackingModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setShowTrackingModal(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[88vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <ClipboardCheck className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Ajouter un suivi</h2>
              </div>
              <button onClick={() => setShowTrackingModal(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="rounded-lg bg-primary-50 border border-primary-100 px-3 py-2 text-xs text-primary-700">
                Pré-rempli : {dispDiscipline} · {cls?.name ?? '—'} · {lesson.lessonDate}
                {content.per_objectives.length > 0 && ` · ${content.per_objectives.length} objectif(s) PER`}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Mode du suivi</label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { value: 'single' as const, label: 'Élève unique', icon: User },
                    { value: 'multi' as const, label: 'Plusieurs élèves', icon: CheckSquare },
                    { value: 'class' as const, label: 'Classe entière', icon: UsersRound },
                  ]).map((opt) => {
                    const Icon = opt.icon;
                    const isActive = trackingMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        onClick={() => setTrackingMode(opt.value)}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-medium border-2 transition ${
                          isActive ? 'bg-primary-50 text-primary-700 border-primary-400' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {trackingMode === 'single' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Élève</label>
                  <select
                    value={trackingStudentId || ''}
                    onChange={(e) => setTrackingStudentId(parseInt(e.target.value, 10))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    <option value="">— Sélectionner —</option>
                    {students.map((s) => <option key={s.id} value={s.id}>{s.firstname} {s.lastname}</option>)}
                  </select>
                </div>
              )}

              {trackingMode === 'multi' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Élèves ({trackingStudentIds.length} sélectionné{trackingStudentIds.length > 1 ? 's' : ''})
                  </label>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {students.map((s) => (
                      <label key={s.id} className={`flex items-center gap-2 px-3 py-2 text-sm cursor-pointer transition hover:bg-slate-50 ${trackingStudentIds.includes(s.id) ? 'bg-primary-50' : ''}`}>
                        <input
                          type="checkbox"
                          checked={trackingStudentIds.includes(s.id)}
                          onChange={() => toggleTrackingStudent(s.id)}
                          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                        />
                        <span className="text-slate-700">{s.firstname} {s.lastname}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {trackingMode === 'class' && (
                <div className="rounded-lg bg-primary-50 border border-primary-200 px-4 py-3 text-sm text-primary-700">
                  Le suivi sera créé pour les {students.length} élève{students.length > 1 ? 's' : ''} de la classe.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Titre</label>
                <input
                  type="text"
                  value={trackingTitle}
                  onChange={(e) => setTrackingTitle(e.target.value)}
                  placeholder="Ex: Projet 1, Exposé, Lecture..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
                <AutoTextarea
                  value={trackingDescription}
                  onChange={(e) => setTrackingDescription(e.target.value)}
                  placeholder="Description du suivi..."
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Statut</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([
                    { value: 'done', label: 'Terminé' },
                    { value: 'to_correct', label: 'À corriger' },
                    { value: 'not_started', label: 'Pas commencé' },
                    { value: 'not_submitted', label: 'Non remis' },
                  ]).map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setTrackingStatus(opt.value)}
                      className={`rounded-lg px-3 py-2 text-xs font-medium border-2 transition ${
                        trackingStatus === opt.value
                          ? 'bg-primary-50 text-primary-700 border-primary-400'
                          : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button onClick={() => setShowTrackingModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                Annuler
              </button>
              <button
                onClick={saveTracking}
                disabled={savingTracking || (trackingMode === 'single' && !trackingStudentId) || (trackingMode === 'multi' && trackingStudentIds.length === 0)}
                className="btn btn-md btn-primary"
              >
                <Plus className="h-4 w-4" />
                Créer le suivi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Evaluation creation modal */}
      {showEvalModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setShowEvalModal(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <GraduationCap className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Ajouter une évaluation</h2>
              </div>
              <button onClick={() => setShowEvalModal(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <QuickEvalForm
              defaultClassId={lesson.classId ?? 0}
              defaultDiscipline={primaryDiscipline}
              defaultCustomDiscipline={content.custom_discipline}
              defaultDate={lesson.lessonDate}
              defaultType={phaseToEvalType[content.phase_type] ?? 'summative'}
              onSave={handleCreateEvaluation}
              onCancel={() => setShowEvalModal(false)}
            />
          </div>
        </div>
      )}

      {/* Grade entry modal from lesson */}
      {gradeEntryEval && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => { setGradeEntryEval(null); setGradeDraft({}); }} />
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{gradeEntryEval.title}</h2>
                <p className="text-xs text-slate-400">Coef. {gradeEntryEval.coefficient} · {gradeEntryEval.evaluation_date}</p>
              </div>
              <button onClick={() => { setGradeEntryEval(null); setGradeDraft({}); }} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-4">
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-4 py-2.5 text-left font-semibold text-slate-700">Élève</th>
                      <th className="px-4 py-2.5 text-center font-semibold text-slate-700">Résultat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((stu) => {
                      const current = gradeDraft[stu.id];
                      // YP-70 : boutons adaptés au système — valeurs numériques ou appréciations
                      const numeric = semesterIsNumeric(gradingSystem, gradeEntryEval.semester ?? 1);
                      const scoreOptions = gradingSystemDef(gradingSystem).values;
                      const setDraft = (v: { score?: number; appreciation?: string }) =>
                        setGradeDraft((prev) => ({ ...prev, [stu.id]: v }));
                      return (
                        <tr key={stu.id} className="border-b border-slate-100">
                          <td className="px-4 py-2.5 font-medium text-slate-800">{stu.firstname} {stu.lastname}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center justify-center gap-1 flex-wrap">
                              {numeric ? scoreOptions.map((score) => (
                                <button
                                  key={score}
                                  onClick={() => setDraft({ score, appreciation: '' })}
                                  className={`h-7 w-9 rounded-lg text-xs font-bold border-2 transition ${
                                    current?.score === score ? 'bg-primary-500 text-white border-primary-500' : 'bg-white text-slate-600 border-slate-200 hover:border-primary-300 hover:bg-primary-50'
                                  }`}
                                >
                                  {score}
                                </button>
                              )) : APPRECIATION_OPTIONS.map((label) => (
                                <button
                                  key={label}
                                  onClick={() => setDraft({ appreciation: label })}
                                  className={`rounded-lg px-2.5 py-1 text-xs font-medium border-2 transition ${
                                    current?.appreciation === label ? 'bg-primary-500 text-white border-primary-500' : 'bg-white text-slate-600 border-slate-200 hover:border-primary-300 hover:bg-primary-50'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                              <button
                                onClick={() => setGradeDraft((prev) => { const d = { ...prev }; delete d[stu.id]; return d; })}
                                className="h-7 w-7 rounded-lg text-xs border-2 border-slate-200 text-slate-400 hover:border-rose-300 hover:text-rose-500 transition"
                              >
                                <X className="h-3 w-3 mx-auto" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button onClick={() => { setGradeEntryEval(null); setGradeDraft({}); }} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Fermer</button>
              <button
                onClick={handleSaveGradesFromModal}
                disabled={savingGrades}
                className="btn btn-md btn-primary"
              >
                {savingGrades ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Enregistrer les résultats
              </button>
            </div>
          </div>
        </div>
      )}

      {showBulkObservation && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setShowBulkObservation(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <UsersRound className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Observation multi-élèves</h2>
              </div>
              <button onClick={() => setShowBulkObservation(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="rounded-xl border border-primary-200 bg-primary-50/50 p-3 text-sm text-slate-700">
                <div className="font-medium text-primary-700">{selectedStudentIds.length} élève(s) sélectionné(s)</div>
                <div className="mt-1 text-xs text-slate-600 flex flex-wrap gap-1">
                  {selectedStudentIds.map((sid) => {
                    const stu = students.find((s) => s.id === sid);
                    return stu ? <span key={sid} className="rounded bg-white px-1.5 py-0.5 border border-slate-200">{stu.firstname} {stu.lastname}</span> : null;
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-1 text-xs text-slate-600">
                <div><span className="font-medium">Discipline :</span> {dispDiscipline}</div>
                <div><span className="font-medium">Classe :</span> {cls?.name ?? '—'}</div>
                <div><span className="font-medium">Date :</span> {lesson.day} {new Date(lesson.lessonDate + 'T00:00:00').toLocaleDateString('fr-FR')}</div>
                <div><span className="font-medium">Horaire :</span> {lesson.start_time} – {lesson.end_time}</div>
                {content.per_objectives.length > 0 && <div><span className="font-medium">Objectifs PER :</span> {content.per_objectives.join(', ')}</div>}
                {content.operational_objectives && <div><span className="font-medium">Objectifs opérationnels :</span> {content.operational_objectives}</div>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Validation de l'objectif</label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { value: 'atteint', label: 'Atteint' },
                    { value: 'en_voie', label: 'En voie d\'acquisition' },
                    { value: 'difficultes', label: 'Avec difficultés' },
                    { value: 'non_atteint', label: 'Non atteint' },
                  ]).map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setBulkValidation(bulkValidation === opt.value ? '' : opt.value)}
                      className={`rounded-lg px-3 py-2 text-xs font-medium border-2 transition ${bulkValidation === opt.value ? 'bg-primary-50 text-primary-700 border-primary-400' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Capacités transversales</label>
                <div className="flex flex-wrap gap-2">
                  {(['Communication', 'Collaboration', 'Stratégies d\'apprentissage', 'Pensée créatrice', 'Démarche réflexive', 'Autre']).map((cap) => (
                    <button
                      key={cap}
                      onClick={() => setBulkCapability(bulkCapability === cap ? '' : cap)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition ${bulkCapability === cap ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
                {bulkCapability === 'Autre' && (
                  <input
                    type="text"
                    value={bulkCustomCapability}
                    onChange={(e) => setBulkCustomCapability(e.target.value)}
                    placeholder="Capacité personnalisée..."
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Observation</label>
                <AutoTextarea
                  value={bulkObservationText}
                  onChange={(e) => setBulkObservationText(e.target.value)}
                  placeholder="Saisissez votre observation (appliquée à tous les élèves sélectionnés)..."
                  rows={4}
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button onClick={() => setShowBulkObservation(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                Annuler
              </button>
              <button
                onClick={saveBulkObservations}
                disabled={!bulkObservationText.trim() || selectedStudentIds.length === 0 || savingBulkObs}
                className="btn btn-md btn-primary"
              >
                {savingBulkObs ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Enregistrer ({selectedStudentIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {pasteFlash && (
        <div className="fixed bottom-6 left-1/2 z-[100] -translate-x-1/2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-lg">
          Leçon collée — pensez à enregistrer.
        </div>
      )}
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: ComponentType<{ className?: string }>; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Icon className="h-4 w-4 text-primary-600" />
        <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wide">{label}</div>
      <div className="mt-0.5 text-sm font-medium text-slate-700">{value}</div>
    </div>
  );
}

function PhaseField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <AutoTextarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`Description de cette phase...`}
        rows={2}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
      />
    </div>
  );
}

interface QuickEvalFormProps {
  defaultClassId: number;
  defaultDiscipline: string;
  defaultCustomDiscipline: string;
  defaultDate: string;
  defaultType: string;
  onSave: (body: {
    title: string;
    class_id: number;
    discipline: string;
    custom_discipline: string;
    evaluation_type: string;
    evaluation_date: string;
    coefficient: number;
    remarks: string;
  }) => void;
  onCancel: () => void;
}

function QuickEvalForm({ defaultClassId, defaultDiscipline, defaultCustomDiscipline, defaultDate, defaultType, onSave, onCancel }: QuickEvalFormProps) {
  const [title, setTitle] = useState('');
  const [discipline, setDiscipline] = useState(defaultDiscipline || DEFAULT_DISCIPLINES[0]);
  const [customDiscipline, setCustomDiscipline] = useState(defaultCustomDiscipline || '');
  const [evalType, setEvalType] = useState(defaultType || 'summative');
  const [date, setDate] = useState(defaultDate);
  const [coefficient, setCoefficient] = useState('1');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    onSave({
      title: title.trim(),
      class_id: defaultClassId,
      discipline,
      custom_discipline: discipline === OTHER_DISCIPLINE ? customDiscipline : '',
      evaluation_type: evalType,
      evaluation_date: date,
      coefficient: Number(coefficient) || 1,
      remarks: remarks.trim(),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Titre de l'évaluation</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: Contrôle chapitre 3"
          autoFocus
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Discipline</label>
          <select
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          >
            {DEFAULT_DISCIPLINES.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        {discipline === OTHER_DISCIPLINE && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Discipline personnalisée</label>
            <input
              type="text"
              value={customDiscipline}
              onChange={(e) => setCustomDiscipline(e.target.value)}
              placeholder="Nom de la discipline"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1.5">Type d'évaluation</label>
        <div className="grid grid-cols-2 gap-2">
          {EVALUATION_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setEvalType(t.value)}
              className={`rounded-lg border-2 px-3 py-2 text-xs font-medium transition text-left ${
                evalType === t.value
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-primary-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {!countsTowardsAverage(evalType) && (
          <p className="mt-1.5 text-[11px] text-amber-600">Ce type d'évaluation n'entre pas dans la moyenne.</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Coefficient</label>
          <input
            type="number"
            min="0.5"
            step="0.5"
            value={coefficient}
            onChange={(e) => setCoefficient(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Remarques (optionnel)</label>
        <textarea
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          rows={2}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
          Annuler
        </button>
        <button
          type="submit"
          disabled={!title.trim() || saving}
          className="btn btn-md btn-primary"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <GraduationCap className="h-4 w-4" />}
          Créer l'évaluation
        </button>
      </div>
    </form>
  );
}

function generateLessonPdfHtml(lesson: LessonWithSchedule, content: LessonContent, className: string, absences: AbsenceItem[], students: StudentItem[], perObjectives: PerObjectiveItem[]): string {
  const primaryDiscipline = lesson.discipline;
  const dispName = displayDiscipline(primaryDiscipline, lesson.custom_discipline);
  const perObjs = content.per_objectives
    .map((code) => perObjectives.find((o) => o.code === code))
    .filter(Boolean)
    .map((o) => `<li><strong>${o!.code}</strong> — ${o!.title} <em>(${o!.discipline})</em></li>`)
    .join('');

  const additionalDis = content.is_interdisciplinary && content.additional_disciplines.length > 0
    ? content.additional_disciplines.map((d) => displayDiscipline(d, content.custom_discipline)).join(', ')
    : '';

  const phaseLabel = content.phase_type === 'Autre' ? content.custom_phase || 'Autre' : content.phase_type;

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Leçon ${dispName} - ${lesson.lessonDate}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 32px; max-width: 800px; margin: 0 auto; }
  .header { border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 24px; }
  .header h1 { font-size: 22px; color: #2563eb; margin-bottom: 4px; }
  .header .meta { font-size: 13px; color: #64748b; }
  .section { margin-bottom: 20px; page-break-inside: avoid; break-inside: avoid; }
  .section-title { font-size: 15px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.8px; margin-top: 18px; margin-bottom: 10px; padding: 6px 10px; background: #f1f5f9; border-left: 4px solid #1e293b; border-radius: 0 4px 4px 0; page-break-after: avoid; break-after: avoid; }
  .section-content { font-size: 14px; color: #334155; white-space: pre-wrap; line-height: 1.6; }
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
  .info-item { font-size: 13px; }
  .info-label { color: #64748b; font-size: 11px; text-transform: uppercase; }
  .info-value { color: #1e293b; font-weight: 500; }
  ul { padding-left: 20px; }
  li { font-size: 13px; color: #334155; margin-bottom: 4px; }
  .phase-label { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 12px; margin-bottom: 4px; page-break-after: avoid; break-after: avoid; }
  .phase-block { page-break-inside: avoid; break-inside: avoid; }
  ${PDF_PRINT_FOOTER_CSS}
  @media print { ${PDF_PAGE_MARGIN_BOTTOM} }
</style>
</head>
<body>
  <div class="header" style="display:flex;align-items:center;gap:10px;">
    <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:36px;height:36px;object-fit:contain">
    <div>
      <h1>${dispName}</h1>
      <div class="meta">${lesson.day} ${lesson.lessonDate} | ${lesson.start_time}–${lesson.end_time} | Classe : ${className || '—'} | Salle : ${lesson.room || '—'}</div>
    </div>
  </div>

  ${content.is_interdisciplinary && additionalDis ? `<div class="section"><div class="section-title">Interdisciplinarité</div><div class="section-content">Disciplines : ${additionalDis}</div></div>` : ''}

  ${content.specifics ? `<div class="section"><div class="section-title">Spécificités</div><div class="section-content">${content.specifics}</div></div>` : ''}

  ${perObjs ? `<div class="section"><div class="section-title">Objectifs PER</div><ul>${perObjs}</ul></div>` : ''}

  ${content.operational_objectives ? `<div class="section"><div class="section-title">Objectifs opérationnels</div><div class="section-content">${content.operational_objectives}</div></div>` : ''}

  ${content.differentiation ? `<div class="section"><div class="section-title">Différenciation</div><div class="section-content">${content.differentiation}</div></div>` : ''}

  ${phaseLabel || content.opening || content.main_activity || content.transition || content.closing ? `
  <div class="section">
    <div class="section-title">Déroulement de la leçon</div>
    ${phaseLabel ? `<div class="phase-block"><div class="phase-label">Phase : ${phaseLabel}</div></div>` : ''}
    ${content.opening ? `<div class="phase-block"><div class="phase-label">Ouverture / Introduction</div><div class="section-content">${content.opening}</div></div>` : ''}
    ${content.main_activity ? `<div class="phase-block"><div class="phase-label">Partie principale / Déroulement</div><div class="section-content">${content.main_activity}</div></div>` : ''}
    ${content.closing ? `<div class="phase-block"><div class="phase-label">Fermeture / Conclusion</div><div class="section-content">${content.closing}</div></div>` : ''}
    ${content.transition ? `<div class="phase-block"><div class="phase-label">Transition</div><div class="section-content">${content.transition}</div></div>` : ''}
  </div>` : ''}

  ${content.has_operational_intervention || content.has_opening_intervention || content.has_main_intervention || content.has_closing_intervention ? `
  <div class="section">
    <div class="section-title">Intervenants</div>
    ${content.has_operational_intervention && content.intervention_operational ? `<div class="phase-block"><div class="phase-label">Objectif opérationnel</div><div class="section-content">${content.intervention_operational}</div></div>` : ''}
    ${content.has_opening_intervention && content.intervention_opening ? `<div class="phase-block"><div class="phase-label">Introduction / Ouverture</div><div class="section-content">${content.intervention_opening}</div></div>` : ''}
    ${content.has_main_intervention && content.intervention_main ? `<div class="phase-block"><div class="phase-label">Déroulement / Partie principale</div><div class="section-content">${content.intervention_main}</div></div>` : ''}
    ${content.has_closing_intervention && content.intervention_closing ? `<div class="phase-block"><div class="phase-label">Conclusion / Fermeture</div><div class="section-content">${content.intervention_closing}</div></div>` : ''}
  </div>` : ''}

  ${absences.length > 0 ? `
  <div class="section">
    <div class="section-title">Absences</div>
    ${absences.map((a) => {
      const stu = students.find((s) => s.id === a.student_id);
      const dispReason = a.reason === 'Autre' && a.custom_reason ? a.custom_reason : a.reason;
      return `<div class="section-content"><strong>${stu ? `${stu.firstname} ${stu.lastname}` : 'Élève'}</strong> — Motif : ${dispReason || '—'} | Période : ${absenceDayPeriodLabel(a.day_period)}${a.start_time ? ` | Horaire : ${a.start_time}${a.end_time ? `–${a.end_time}` : ''}` : ''}${a.remarks ? ` | ${a.remarks}` : ''}</div>`;
    }).join('<br>')}
  </div>` : ''}

  ${content.observations.length > 0 ? `
  <div class="section">
    <div class="section-title">Observations</div>
    ${content.observations.map((o) => `<div class="section-content"><strong>${o.student_name}</strong>: ${o.text}</div>`).join('<br>')}
  </div>` : ''}
  ${pdfPrintFooterHtml()}
</body>
</html>`;
}
