import { useState, useEffect, useCallback, useMemo, Fragment } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus, Trash2, X, Loader2, ClipboardList, Save, FileDown,
  ArrowLeft, BookOpen, GraduationCap, BarChart3,
  TrendingUp, Award, AlertCircle, Users, Layers, ChevronRight, Filter,
  ChevronDown, ChevronUp, Accessibility, Settings,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import DisciplineSelect from '@/components/DisciplineSelect';
import PerObjectiveSelect from '@/components/PerObjectiveSelect';
import {
  evaluationsApi, classesApi, studentsApi, compensationsApi,
  type EvaluationItem, type ClassItem, type StudentItem,
  type EvaluationType, type CompensationItem, type CompensationBody,
  type GradeSaveBody, type GradeStatus,
  EVALUATION_TYPES, evaluationTypeLabel, countsTowardsAverage,
  GRADE_STATUSES, gradeStatusLabel, gradeHasScore,
  gradeAdaptedBadgeClass, gradeStatusBadgeClass,
  COMPENSATION_MEASURES, hasActiveMeasures, compensationSummary,
} from '@/lib/api';
import { useSchoolYear } from '@/lib/school-year-context';
import { parseRecordId, DeepLinkBanner, highlightRecordCard, type DeepLinkStatus } from '@/lib/deep-link';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';
import { useNotesPref } from '@/lib/notes-preferences';
import StudentAvatar from '@/components/StudentAvatar';
import { OTHER_DISCIPLINE, DEFAULT_DISCIPLINES } from '@/lib/schedule-types';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';
import {
  APPRECIATION_OPTIONS, DEFAULT_GRADING_SYSTEM, GRADING_SYSTEMS,
  gradingMode, gradingSystemBadgeClass, gradingSystemDef,
  gradeValueColor, normalizeGradingSystem, roundOfficial, semesterIsNumeric, appreciationLabel,
} from '@/lib/grading-system';

const COEFFICIENT_PRESETS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
const SEMESTERS = [1, 2] as const;

function semesterLabel(s: number): string {
  return s === 1 ? 'Semestre 1' : s === 2 ? 'Semestre 2' : `Semestre ${s}`;
}

function roundHundredth(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatHundredth(n: number): string {
  return n.toFixed(2);
}

function displayDiscipline(d: string, custom: string): string {
  return d === OTHER_DISCIPLINE && custom ? custom : d;
}

function typeBadgeClass(type: string): string {
  switch (type) {
    case 'formative': return 'bg-blue-50 border-blue-200 text-blue-700';
    case 'summative': return 'bg-primary-50 border-primary-200 text-primary-700';
    case 'certificative': return 'bg-purple-50 border-purple-200 text-purple-700';
    case 'self': return 'bg-amber-50 border-amber-200 text-amber-700';
    default: return 'bg-slate-50 border-slate-200 text-slate-600';
  }
}

type Mode = 'discipline' | 'student';
type DisciplineView = 'disciplines' | 'evaluations' | 'grade-entry';
type StudentView = 'students' | 'detail';

interface GradeDraftEntry {
  score: number | undefined;
  appreciation: string;
  remark: string;
  status: GradeStatus;
  adapted: boolean;
}
interface GradeDraft {
  [studentId: number]: GradeDraftEntry;
}

// Réexport pour les composants enfants (YP-45 badge unique).
export type { GradeDraftEntry };

function emptyDraftEntry(): GradeDraftEntry {
  return { score: undefined, appreciation: '', remark: '', status: 'graded', adapted: false };
}

interface DisciplineAveragePair {
  official: number; // arrondie au demi-point
  real: number;     // au centième, informative
}
interface SemesterAverage {
  disciplines: Record<string, DisciplineAveragePair>;
  overall: DisciplineAveragePair | null;
  summativeCount: number;
  certificativeCount: number;
}
type StudentAverages = Record<number, Record<number, SemesterAverage>>;

export interface EvaluationModalPrefill {
  class_id?: number;
  discipline?: string;
  custom_discipline?: string;
  evaluation_date?: string;
  evaluation_type?: string;
  semester?: number;
}

export default function NotesPage() {
  const { activeYearId, activeYear } = useSchoolYear();
  const { pref: notesPref, setShowDetailedAverages, setShowOverallAverage } = useNotesPref();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [allStudents, setAllStudents] = useState<StudentItem[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<Mode>('discipline');
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);

  // Discipline mode navigation
  const [disciplineView, setDisciplineView] = useState<DisciplineView>('disciplines');
  const [selectedDiscipline, setSelectedDiscipline] = useState<string | null>(null);
  const [selectedEvaluationId, setSelectedEvaluationId] = useState<number | null>(null);
  const [gradeDraft, setGradeDraft] = useState<GradeDraft>({});
  const [filterType, setFilterType] = useState<string>('');
  const [filterSemester, setFilterSemester] = useState<number | ''>('');

  // Compensation state
  const [compensations, setCompensations] = useState<Record<number, CompensationItem>>({});
  const [expandedComp, setExpandedComp] = useState<number | null>(null);
  const [compDraft, setCompDraft] = useState<Record<number, Partial<CompensationBody>>>({});
  const [savingComp, setSavingComp] = useState(false);

  // Student mode navigation
  const [studentView, setStudentView] = useState<StudentView>('students');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEval, setEditingEval] = useState<EvaluationItem | null>(null);

  // YP-93F2 : notification volontaire des collègues après sauvegarde confirmée.
  // Uniquement création de l'évaluation / modification de ses informations
  // générales — jamais la saisie des notes (handleSaveGrades) ni les compensations.
  const [notifyTarget, setNotifyTarget] = useState<{ record_id: number; class_id: number | null } | null>(null);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');
  const [modalPrefill, setModalPrefill] = useState<EvaluationModalPrefill | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // YP-70 : configuration du système d'évaluation de la classe sélectionnée
  const [gradingModalOpen, setGradingModalOpen] = useState(false);
  const [gradingValue, setGradingValue] = useState<string>(DEFAULT_GRADING_SYSTEM);
  const [savingGrading, setSavingGrading] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();

  // YP-93E2 : état du deep-link notification → évaluation exacte (?eval=<id>).
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');

  const loadClasses = useCallback(async () => {
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data.filter((c) => !c.archived));
    } catch { setClasses([]); }
  }, [activeYearId]);

  const loadAllStudents = useCallback(async () => {
    const all: StudentItem[] = [];
    for (const cls of classes) {
      try {
        const data = await studentsApi.list(cls.id);
        all.push(...data);
      } catch { /* ignore */ }
    }
    setAllStudents(all);
  }, [classes]);

  const loadEvaluations = useCallback(async () => {
    setLoading(true);
    try {
      const data = await evaluationsApi.list(activeYearId ? { school_year_id: activeYearId } : undefined);
      setEvaluations(data.map((e) => ({ ...e, grades: e.grades ?? [] })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally { setLoading(false); }
  }, [activeYearId]);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { if (classes.length > 0) loadAllStudents(); }, [classes, loadAllStudents]);
  useEffect(() => { loadEvaluations(); }, [loadEvaluations]);

  useRefreshOnFocus(loadEvaluations);

  // Deep link from the dashboard widget or a collaborative notification:
  // /notes?eval=<id> opens grade entry directly. YP-93E2 : messages explicites
  // (invalide / supprimé) via les helpers partagés deep-link.
  useEffect(() => {
    const evalParam = searchParams.get('eval');
    if (!evalParam || loading || evaluations.length === 0) return;
    const parsed = parseRecordId(evalParam);
    if (parsed.id === null) {
      setDeepLinkStatus('invalid');
      setSearchParams({}, { replace: true });
      return;
    }
    const ev = evaluations.find((e) => e.id === parsed.id);
    if (ev) {
      setSelectedClassId(ev.class_id);
      handleSelectDiscipline(displayDiscipline(ev.discipline, ev.custom_discipline));
      openGradeEntry(ev);
      highlightRecordCard(parsed.id);
    } else {
      // L'évaluation n'existe plus ou n'est pas visible pour le lecteur
      // (filtre serveur) — même message, jamais d'indice de plus.
      setDeepLinkStatus('missing');
    }
    setSearchParams({}, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, loading, evaluations]);

  const classStudents = useMemo(() => {
    if (!selectedClassId) return [];
    return allStudents.filter((s) => s.class_id === selectedClassId);
  }, [allStudents, selectedClassId]);

  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;

  // YP-70 : le système d'évaluation de la classe pilote saisie, moyennes et PDF.
  const classGradingSystem = normalizeGradingSystem(selectedClass?.grading_system);

  const classEvaluations = useMemo(() => {
    if (!selectedClassId) return [];
    return evaluations
      .filter((e) => e.class_id === selectedClassId)
      .sort((a, b) => b.evaluation_date.localeCompare(a.evaluation_date));
  }, [evaluations, selectedClassId]);

  const disciplinesInClass = useMemo(() => {
    const set = new Set<string>();
    for (const ev of classEvaluations) {
      set.add(displayDiscipline(ev.discipline, ev.custom_discipline));
    }
    return Array.from(set).sort();
  }, [classEvaluations]);

  const evaluationsByDiscipline = useMemo(() => {
    if (!selectedDiscipline) return [];
    let result = classEvaluations.filter(
      (e) => displayDiscipline(e.discipline, e.custom_discipline) === selectedDiscipline
    );
    if (filterType) {
      result = result.filter((e) => (e.evaluation_type ?? 'summative') === filterType);
    }
    if (filterSemester !== '') {
      result = result.filter((e) => (e.semester ?? 1) === filterSemester);
    }
    return result;
  }, [classEvaluations, selectedDiscipline, filterType, filterSemester]);

  const selectedEvaluation = evaluations.find((e) => e.id === selectedEvaluationId) ?? null;

  // Student averages — grouped by semester, then by discipline.
  // Only summative + certificative count towards the average.
  // Semesters are never mixed.
  const studentAverages = useMemo<StudentAverages>(() => {
    const map: Record<number, Record<number, {
      byDiscipline: Record<string, { sum: number; weightSum: number; formativeCount: number; summativeCount: number; certificativeCount: number; selfCount: number }>;
      overall: { sum: number; weightSum: number; summativeCount: number; certificativeCount: number };
    }>> = {};
    for (const ev of classEvaluations) {
      const sem = ev.semester ?? 1;
      const disc = displayDiscipline(ev.discipline, ev.custom_discipline);
      const evType = ev.evaluation_type ?? 'summative';
      const counts = countsTowardsAverage(evType);
      for (const g of (ev.grades ?? [])) {
        if (!map[g.student_id]) map[g.student_id] = {};
        if (!map[g.student_id][sem]) map[g.student_id][sem] = { byDiscipline: {}, overall: { sum: 0, weightSum: 0, summativeCount: 0, certificativeCount: 0 } };
        const semData = map[g.student_id][sem];
        if (!semData.byDiscipline[disc]) semData.byDiscipline[disc] = { sum: 0, weightSum: 0, formativeCount: 0, summativeCount: 0, certificativeCount: 0, selfCount: 0 };
        const d = semData.byDiscipline[disc];
        if (evType === 'formative') d.formativeCount++;
        else if (evType === 'summative') d.summativeCount++;
        else if (evType === 'certificative') d.certificativeCount++;
        else if (evType === 'self') d.selfCount++;

        // YP-52 : non évalué / pas d'exigences → hors moyennes ; YP-70 : semestre en appréciations → pas de moyenne
        if (counts && gradeHasScore(g.status) && semesterIsNumeric(classGradingSystem, sem)) {
          d.sum += g.score * ev.coefficient;
          d.weightSum += ev.coefficient;
          semData.overall.sum += g.score * ev.coefficient;
          semData.overall.weightSum += ev.coefficient;
          if (evType === 'summative') semData.overall.summativeCount++;
          if (evType === 'certificative') semData.overall.certificativeCount++;
        }
      }
    }
    const result: StudentAverages = {};
    for (const [sid, semMap] of Object.entries(map)) {
      result[Number(sid)] = {};
      for (const [sem, data] of Object.entries(semMap)) {
        const disciplines: Record<string, DisciplineAveragePair> = {};
        for (const [disc, d] of Object.entries(data.byDiscipline)) {
          if (d.weightSum > 0) {
            const raw = d.sum / d.weightSum;
            disciplines[disc] = { official: roundOfficial(raw, classGradingSystem), real: roundHundredth(raw) };
          }
        }
        const overall = data.overall.weightSum > 0
          ? (() => { const raw = data.overall.sum / data.overall.weightSum; return { official: roundOfficial(raw, classGradingSystem), real: roundHundredth(raw) }; })()
          : null;
        result[Number(sid)][Number(sem)] = {
          disciplines,
          overall,
          summativeCount: data.overall.summativeCount,
          certificativeCount: data.overall.certificativeCount,
        };
      }
    }
    return result;
  }, [classEvaluations, classGradingSystem]);

  const selectedStudent = classStudents.find((s) => s.id === selectedStudentId) ?? null;

  const studentEvaluations = useMemo(() => {
    if (!selectedStudentId) return [];
    return classEvaluations
      .filter((e) => (e.grades ?? []).some((g) => g.student_id === selectedStudentId))
      .sort((a, b) => a.evaluation_date.localeCompare(b.evaluation_date));
  }, [classEvaluations, selectedStudentId]);

  function handleSelectClass(id: number) {
    setSelectedClassId(id);
    setSelectedDiscipline(null);
    setSelectedEvaluationId(null);
    setSelectedStudentId(null);
    setGradeDraft({});
    setFilterType('');
    setFilterSemester('');
    setDisciplineView('disciplines');
    setStudentView('students');
  }

  function handleBackToClasses() {
    setSelectedClassId(null);
    setSelectedDiscipline(null);
    setSelectedEvaluationId(null);
    setSelectedStudentId(null);
    setGradeDraft({});
    setFilterType('');
    setFilterSemester('');
    setDisciplineView('disciplines');
    setStudentView('students');
  }

  function handleSelectDiscipline(disc: string) {
    setSelectedDiscipline(disc);
    setFilterType('');
    setFilterSemester('');
    setDisciplineView('evaluations');
  }

  // Clicking an evaluation opens grade entry directly (no pencil button needed).
  function openGradeEntry(ev: EvaluationItem) {
    setSelectedEvaluationId(ev.id);
    const draft: GradeDraft = {};
    for (const g of (ev.grades ?? [])) {
      draft[g.student_id] = { score: g.score, appreciation: g.appreciation ?? '', remark: g.remark ?? '', status: (g.status as GradeStatus) ?? 'graded', adapted: g.adapted ?? false };
    }
    setGradeDraft(draft);
    setExpandedComp(null);
    setCompDraft({});
    setDisciplineView('grade-entry');
    compensationsApi.list({ evaluation_id: ev.id }).then((data) => {
      const map: Record<number, CompensationItem> = {};
      for (const c of data) map[c.student_id] = c;
      setCompensations(map);
    }).catch(() => setCompensations({}));
  }

  async function handleSaveGrades() {
    if (!selectedEvaluationId) return;
    setSaving(true);
    setError(null);
    try {
      const grades: GradeSaveBody[] = Object.entries(gradeDraft)
        .filter(([, entry]) => entry.status !== 'graded' || entry.score !== undefined || entry.appreciation)
        .map(([sid, entry]) => ({
          student_id: Number(sid),
          score: entry.score ?? 0,
          appreciation: entry.appreciation ?? '',
          remark: entry.remark ?? '',
          status: entry.status,
          adapted: entry.adapted,
        }));
      const updated = await evaluationsApi.saveGrades(selectedEvaluationId, grades);
      const norm = { ...updated, grades: updated.grades ?? [] } as EvaluationItem;
      setEvaluations((prev) => prev.map((e) => (e.id === norm.id ? norm : e)));
      setDisciplineView('evaluations');
      setSelectedEvaluationId(null);
      setGradeDraft({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally { setSaving(false); }
  }

  // YP-70 : changement du système d'évaluation (uniquement si la classe n'a pas d'évaluations —
  // le serveur refuse de toute façon avec 409 si des évaluations existent).
  async function handleSaveGradingSystem() {
    if (!selectedClassId) return;
    setSavingGrading(true);
    setError(null);
    try {
      await classesApi.update(selectedClassId, { grading_system: gradingValue });
      await loadClasses();
      setGradingModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du changement de système');
    } finally { setSavingGrading(false); }
  }

  function toggleCompMeasure(studentId: number, measure: string, value: boolean) {
    setCompDraft((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [measure]: value,
        ...(measure !== 'extra_time' && measure !== 'extra_material' && measure !== 'differentiated_format' && measure !== 'other' && !value && { [measure]: false }),
      },
    }));
  }

  function updateCompField(studentId: number, field: string, value: string | number) {
    setCompDraft((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], [field]: value },
    }));
  }

  async function handleSaveCompensation(studentId: number) {
    if (!selectedEvaluationId) return;
    setSavingComp(true);
    try {
      const existing = compensations[studentId];
      const draft = compDraft[studentId] ?? {};
      const body: CompensationBody = {
        evaluation_id: selectedEvaluationId,
        student_id: studentId,
        school_year_id: activeYearId ?? null,
        extra_time: draft.extra_time ?? existing?.extra_time ?? false,
        extra_time_minutes: draft.extra_time_minutes ?? existing?.extra_time_minutes ?? 0,
        computer: draft.computer ?? existing?.computer ?? false,
        instructions_reread: draft.instructions_reread ?? existing?.instructions_reread ?? false,
        instructions_reformulated: draft.instructions_reformulated ?? existing?.instructions_reformulated ?? false,
        extra_material: draft.extra_material ?? existing?.extra_material ?? false,
        extra_material_desc: draft.extra_material_desc ?? existing?.extra_material_desc ?? '',
        differentiated_format: draft.differentiated_format ?? existing?.differentiated_format ?? false,
        differentiated_format_desc: draft.differentiated_format_desc ?? existing?.differentiated_format_desc ?? '',
        adult_dictation: draft.adult_dictation ?? existing?.adult_dictation ?? false,
        other: draft.other ?? existing?.other ?? false,
        other_desc: draft.other_desc ?? existing?.other_desc ?? '',
        general_remarks: draft.general_remarks ?? existing?.general_remarks ?? '',
      };
      const saved = await compensationsApi.save(body);
      setCompensations((prev) => ({ ...prev, [studentId]: saved }));
      setCompDraft((prev) => { const d = { ...prev }; delete d[studentId]; return d; });
    } catch { /* ignore */ } finally { setSavingComp(false); }
  }

  async function handleDeleteCompensation(studentId: number) {
    const existing = compensations[studentId];
    if (!existing) return;
    try {
      await compensationsApi.delete(existing.id);
      setCompensations((prev) => { const d = { ...prev }; delete d[studentId]; return d; });
      setCompDraft((prev) => { const d = { ...prev }; delete d[studentId]; return d; });
    } catch { /* ignore */ }
  }

  function getEffectiveComp(studentId: number): CompensationItem | null {
    const existing = compensations[studentId];
    const draft = compDraft[studentId];
    if (!existing && !draft) return null;
    if (!draft) return existing;
    return { ...(existing as CompensationItem), ...draft } as unknown as CompensationItem;
  }

  function handleSelectStudent(id: number) {
    setSelectedStudentId(id);
    setStudentView('detail');
  }

  function openCreateEval() {
    setEditingEval(null);
    setModalPrefill(null);
    setModalOpen(true);
  }

  function openEditEval(ev: EvaluationItem) {
    setEditingEval(ev);
    setModalPrefill(null);
    setModalOpen(true);
  }

  async function handleSaveEval(body: {
    title: string;
    class_id: number;
    discipline: string;
    custom_discipline: string;
    evaluation_type: string;
    evaluation_date: string;
    coefficient: number;
    semester: number;
    remarks: string;
  }) {
    setSaving(true);
    setError(null);
    try {
      if (editingEval) {
        const updated = await evaluationsApi.update(editingEval.id, body);
        const existingGrades = editingEval.grades ?? [];
        const norm = { ...updated, grades: updated.grades ?? existingGrades } as EvaluationItem;
        setEvaluations((prev) => prev.map((e) => (e.id === norm.id ? norm : e)));
        // YP-93F2 : modification des informations générales → action 'updated'.
        if (updated?.id) {
          setNotifyTarget({ record_id: updated.id, class_id: updated.class_id ?? body.class_id });
          setNotifyAction('updated');
          setNotifyIntention(newNotifyIntention());
        }
      } else {
        const created = await evaluationsApi.create({ ...body, school_year_id: activeYearId ?? null });
        const norm = { ...created, grades: created.grades ?? [] } as EvaluationItem;
        setEvaluations((prev) => [norm, ...prev]);
        // YP-93F2 : création confirmée → action 'created'.
        if (created?.id) {
          setNotifyTarget({ record_id: created.id, class_id: created.class_id ?? body.class_id });
          setNotifyAction('created');
          setNotifyIntention(newNotifyIntention());
        }
      }
      setModalOpen(false);
      setEditingEval(null);
      setModalPrefill(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally { setSaving(false); }
  }

  async function handleDeleteEval(id: number) {
    try {
      await evaluationsApi.delete(id);
      setEvaluations((prev) => prev.filter((e) => e.id !== id));
      setDeleteConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    }
  }

  // PDF exports — averages grouped by semester
  async function exportStudentPdf(studentId: number) {
    const stu = classStudents.find((s) => s.id === studentId);
    if (!stu || !selectedClass) return;
    const cls = selectedClass;
    const yearName = activeYear?.name ?? '—';
    const stuEvs = studentEvaluations;
    const stuAvgs = studentAverages[studentId] ?? {};

    const allComps: Record<number, CompensationItem[]> = {};
    for (const ev of stuEvs) {
      try {
        const comps = await compensationsApi.list({ evaluation_id: ev.id, student_id: studentId });
        if (comps.length > 0) allComps[ev.id] = comps;
      } catch { /* ignore */ }
    }

    const byDiscipline: Record<string, { evals: { title: string; date: string; score: number; coef: number; type: string; comp: CompensationItem | null; remarks: string; semester: number; status?: string; adapted?: boolean; appreciation: string }[] }> = {};
    for (const ev of stuEvs) {
      const disc = displayDiscipline(ev.discipline, ev.custom_discipline);
      const grade = (ev.grades ?? []).find((g) => g.student_id === studentId);
      if (!grade) continue;
      if (!byDiscipline[disc]) byDiscipline[disc] = { evals: [] };
      const comp = allComps[ev.id]?.find((c) => c.student_id === studentId) ?? null;
      byDiscipline[disc].evals.push({ title: ev.title, date: ev.evaluation_date, score: grade.score, coef: ev.coefficient, type: ev.evaluation_type ?? 'summative', comp, remarks: ev.remarks ?? '', semester: ev.semester ?? 1, status: grade.status, adapted: grade.adapted, appreciation: grade.appreciation ?? '' });
    }

    const discHtml = Object.entries(byDiscipline).sort(([a], [b]) => a.localeCompare(b)).map(([disc, data]) => {
      const counted = data.evals.filter((e) => countsTowardsAverage(e.type) && gradeHasScore(e.status));
      const rows = data.evals.map((e) => {
        const compText = e.comp ? compensationSummary(e.comp).join(', ') : '';
        const perMatch = (e.remarks ?? '').match(/\[PER:([^\]]*)\]/);
        const perCodes = perMatch ? perMatch[1].split(',').filter(Boolean).join(', ') : '';
        return `
        <tr>
          <td>${e.title}</td>
          <td class="center">${evaluationTypeLabel(e.type)}</td>
          <td>${e.date}</td>
          <td class="center">${semesterLabel(e.semester)}</td>
          <td class="center">${e.coef}</td>
          <td class="center score">${e.status && e.status !== 'graded' ? gradeStatusLabel(e.status) : semesterIsNumeric(classGradingSystem, e.semester) ? e.score : appreciationLabel(e.appreciation)}${e.adapted && (e.status ?? 'graded') === 'graded' ? ' · Adapté' : ''}</td>
          <td class="center">${countsTowardsAverage(e.type) && gradeHasScore(e.status) ? '✓' : '—'}</td>
          <td class="comp">${perCodes || '—'}</td>
          <td class="comp">${compText || '—'}</td>
        </tr>`;}).join('');
      const semAvgLines = SEMESTERS.map((sem) => {
        if (!semesterIsNumeric(classGradingSystem, sem)) {
          return `<div><strong>${semesterLabel(sem)} :</strong> Appréciations</div>`;
        }
        const semCounted = counted.filter((e) => (e.semester) === sem);
        const sum = semCounted.reduce((a, e) => a + e.score * e.coef, 0);
        const wSum = semCounted.reduce((a, e) => a + e.coef, 0);
        if (wSum > 0) {
          const official = roundOfficial(sum / wSum, classGradingSystem);
          const real = roundHundredth(sum / wSum);
          return `<div><strong>${semesterLabel(sem)} :</strong> Officielle ${official}${notesPref.showDetailedAverages ? ` · Réelle ${formatHundredth(real)}` : ''}</div>`;
        }
        return `<div><strong>${semesterLabel(sem)} :</strong> —</div>`;
      }).join('');
      return `
        <div class="discipline">
          <div class="disc-title">${disc}</div>
          <table>
            <thead><tr><th>Évaluation</th><th>Type</th><th>Date</th><th class="center">Sem.</th><th class="center">Coef.</th><th class="center">Note</th><th class="center">Compt.</th><th>Objectifs PER</th><th>Compensation / Différenciation</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="disc-avg">${semAvgLines}</div>
        </div>
      `;
    }).join('');

    const overallLines = SEMESTERS.map((sem) => {
      if (!semesterIsNumeric(classGradingSystem, sem)) {
        return `<div class="sem-overall"><span class="sem-label">${semesterLabel(sem)}</span><span class="sem-value">Appréciations</span></div>`;
      }
      const a = stuAvgs[sem];
      const v = a?.overall;
      if (!v) return `<div class="sem-overall"><span class="sem-label">${semesterLabel(sem)}</span><span class="sem-value">—</span></div>`;
      const realPart = notesPref.showDetailedAverages ? `<span class="sem-real">Réelle ${formatHundredth(v.real)}</span>` : '';
      return `<div class="sem-overall"><span class="sem-label">${semesterLabel(sem)}</span><span class="sem-value">${v.official}</span>${realPart}</div>`;
    }).join('');

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>Récapitulatif - ${stu.firstname} ${stu.lastname}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; max-width: 800px; margin: 0 auto; }
  h1 { font-size: 22px; color: #2563eb; margin-bottom: 4px; }
  .meta { font-size: 13px; color: #64748b; margin-bottom: 20px; }
  .overall { background: #f0fdfa; border: 2px solid #2563eb; border-radius: 12px; padding: 16px; margin-bottom: 12px; }
  .overall .label { font-size: 12px; text-transform: uppercase; color: #64748b; letter-spacing: 1px; margin-bottom: 8px; }
  .sem-overall { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
  .sem-label { font-weight: 600; color: #475569; }
  .sem-value { font-size: 20px; font-weight: 800; color: #2563eb; }
  .sem-real { font-size: 13px; color: #64748b; font-weight: 500; }
  .discipline { margin-bottom: 16px; }
  .disc-title { font-size: 15px; font-weight: 700; color: #2563eb; margin-bottom: 6px; }
  .disc-avg { margin-top: 6px; font-size: 13px; color: #475569; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: left; padding: 6px 8px; background: #f1f5f9; border-bottom: 2px solid #e2e8f0; }
  td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; }
  .center { text-align: center; }
  .score { font-weight: 600; }
  .comp { font-size: 11px; color: #475569; }
  ${PDF_PRINT_FOOTER_CSS}
  @media print { body { padding: 12px; } ${PDF_PAGE_MARGIN_BOTTOM} }
</style>
</head><body>
  <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px">
  <h1>Récapitulatif scolaire</h1>
  <div class="meta">${stu.firstname} ${stu.lastname} — Classe: ${cls.name} — Année: ${yearName}</div>
  <div class="overall">
    <div class="label">Moyennes par semestre</div>
    ${overallLines}
  </div>
  ${discHtml || '<p style="color:#94a3b8">Aucun résultat enregistré.</p>'}
  ${pdfPrintFooterHtml()}
</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
  }

  async function exportDisciplinePdf(discipline: string) {
    if (!selectedClass) return;
    const cls = selectedClass;
    const yearName = activeYear?.name ?? '—';
    const stus = classStudents;
    let discEvs = evaluationsByDiscipline;
    if (filterType) {
      discEvs = discEvs.filter((e) => (e.evaluation_type ?? 'summative') === filterType);
    }

    const allComps: Record<number, CompensationItem[]> = {};
    for (const ev of discEvs) {
      try {
        const comps = await compensationsApi.list({ evaluation_id: ev.id });
        if (comps.length > 0) allComps[ev.id] = comps;
      } catch { /* ignore */ }
    }

    const evalColumns = discEvs;
    const rows = stus.map((s) => {
      const cells = evalColumns.map((ev) => {
        const grade = (ev.grades ?? []).find((g) => g.student_id === s.id);
        if (!grade) return `<td class="center score">—</td>`;
        if (grade.status && grade.status !== 'graded') return `<td class="center score">${gradeStatusLabel(grade.status)}</td>`;
        if (!semesterIsNumeric(classGradingSystem, ev.semester ?? 1)) return `<td class="center score">${appreciationLabel(grade.appreciation ?? '')}</td>`;
        return `<td class="center score">${grade.score}${grade.adapted ? ' · Adapté' : ''}</td>`;
      }).join('');
      const compParts: string[] = [];
      for (const ev of evalColumns) {
        const comp = allComps[ev.id]?.find((c) => c.student_id === s.id);
        if (comp && hasActiveMeasures(comp)) {
          compParts.push(`<div class="comp-eval"><strong>${ev.title}</strong>: ${compensationSummary(comp).join(', ')}</div>`);
        }
      }
      const compCell = compParts.length > 0 ? compParts.join('') : '—';
      const semAvgCells = SEMESTERS.map((sem) => {
        if (!semesterIsNumeric(classGradingSystem, sem)) return `<td class="center score">—</td>`;
        const counted = discEvs.filter((e) => countsTowardsAverage(e.evaluation_type ?? 'summative') && (e.semester ?? 1) === sem);
        const stuGrades = counted.flatMap((ev) =>
          (ev.grades ?? []).filter((g) => g.student_id === s.id && gradeHasScore(g.status)).map((g) => ({ score: g.score, coef: ev.coefficient }))
        );
        const sum = stuGrades.reduce((a, g) => a + g.score * g.coef, 0);
        const wSum = stuGrades.reduce((a, g) => a + g.coef, 0);
        if (wSum > 0) {
          const official = roundOfficial(sum / wSum, classGradingSystem);
          const real = roundHundredth(sum / wSum);
          return `<td class="center score"><strong>${official}</strong>${notesPref.showDetailedAverages ? `<div class="sub-score">${formatHundredth(real)}</div>` : ''}</td>`;
        }
        return `<td class="center score">—</td>`;
      }).join('');
      return `<tr><td class="font-medium">${s.firstname} ${s.lastname}</td>${cells}${semAvgCells}<td class="comp">${compCell}</td></tr>`;
    }).join('');

    const evalHeaders = evalColumns.map((ev) =>
      `<th class="center"><div>${ev.title}</div><div class="sub">${evaluationTypeLabel(ev.evaluation_type ?? 'summative')}</div><div class="sub">${semesterLabel(ev.semester ?? 1)}</div><div class="sub">${ev.evaluation_date} · Coef. ${ev.coefficient}</div></th>`
    ).join('');
    const semAvgHeaders = SEMESTERS.map((sem) => `<th class="center">Moy. ${semesterLabel(sem)}</th>`).join('');

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>${discipline} - ${cls.name}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; }
  h1 { font-size: 22px; color: #2563eb; margin-bottom: 4px; }
  .meta { font-size: 13px; color: #64748b; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: left; padding: 6px 8px; background: #f1f5f9; border-bottom: 2px solid #e2e8f0; }
  th .sub { font-weight: 400; font-size: 10px; color: #94a3b8; }
  td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; }
  .center { text-align: center; }
  .score { font-weight: 600; }
  .sub-score { font-size: 10px; color: #94a3b8; font-weight: 400; }
  .font-medium { font-weight: 600; }
  .comp { font-size: 11px; color: #475569; }
  .comp-eval { margin-bottom: 2px; }
  ${PDF_PRINT_FOOTER_CSS}
  @media print { body { padding: 12px; } ${PDF_PAGE_MARGIN_BOTTOM} }
</style>
</head><body>
  <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px">
  <h1>${discipline}</h1>
  <div class="meta">${cls.name} — ${cls.level} — Année: ${yearName}</div>
  <table>
    <thead><tr><th>Élève</th>${evalHeaders}${semAvgHeaders}<th>Compensation / Différenciation</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${pdfPrintFooterHtml()}
</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
  }

  const showCreateButton = selectedClassId &&
    (mode === 'discipline' ? disciplineView !== 'grade-entry' : true);

  return (
    <AppLayout
      title="Évaluations"
      subtitle="Évaluations, saisie des résultats et calcul des moyennes par semestre"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
            title="Paramètres des évaluations"
          >
            <Settings className="h-4 w-4" />
          </button>
          {showCreateButton && (
            <button
              onClick={openCreateEval}
              className="btn btn-md btn-primary"
            >
              <Plus className="h-4 w-4" />
              Nouvelle évaluation
            </button>
          )}
        </div>
      }
    >
      <DeepLinkBanner status={deepLinkStatus} />
      {/* YP-93F2 : notification volontaire des collègues après sauvegarde */}
      {notifyTarget && notifyIntention && (
        <NotifyColleaguesButton
          module="evaluation"
          targets={[notifyTarget]}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTarget(null)}
        />
      )}
      {error && (
        <div className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          {error}
          <button onClick={() => setError(null)} className="ml-2 text-rose-400 hover:text-danger-600">
            <X className="inline h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      ) : !selectedClassId ? (
        <ClassCardGrid
          classes={classes}
          evaluations={evaluations}
          onClassClick={handleSelectClass}
        />
      ) : (
        <div className="flex-1 min-w-0">
          {/* Class header with back button */}
          <div className="mb-5 flex items-center gap-3 flex-wrap">
            <button
              onClick={handleBackToClasses}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" /> Classes
            </button>
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50">
                <BookOpen className="h-5 w-5 text-primary-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedClass?.name}</h2>
                <p className="text-xs text-slate-400">{selectedClass?.level}</p>
              </div>
              <button
                onClick={() => { setGradingValue(classGradingSystem); setGradingModalOpen(true); }}
                className={gradingSystemBadgeClass() + ' cursor-pointer transition hover:bg-slate-200'}
                title="Configurer le système d'évaluation"
              >
                <ClipboardList className="h-3 w-3" />
                {gradingSystemDef(classGradingSystem).label}
              </button>
            </div>
          </div>

          {/* Mode toggle — only at top levels */}
          {((mode === 'discipline' && disciplineView === 'disciplines') || (mode === 'student' && studentView === 'students')) && (
            <div className="mb-4 flex items-center gap-2">
              <ModeButton active={mode === 'discipline'} onClick={() => setMode('discipline')} icon={<Layers className="h-4 w-4" />} label="Par discipline" />
              <ModeButton active={mode === 'student'} onClick={() => setMode('student')} icon={<Users className="h-4 w-4" />} label="Par élève" />
            </div>
          )}

          {/* DISCIPLINE MODE */}
          {mode === 'discipline' && disciplineView === 'disciplines' && (
            <DisciplineListView
              classItem={selectedClass}
              disciplines={disciplinesInClass}
              evaluations={classEvaluations}
              onDisciplineClick={handleSelectDiscipline}
              onExportPdf={exportDisciplinePdf}
            />
          )}

          {mode === 'discipline' && disciplineView === 'evaluations' && selectedDiscipline && (
            <EvaluationListView
              gradingSystem={classGradingSystem}
              discipline={selectedDiscipline}
              evaluations={evaluationsByDiscipline}
              students={classStudents}
              filterType={filterType}
              onFilterTypeChange={setFilterType}
              filterSemester={filterSemester}
              onFilterSemesterChange={setFilterSemester}
              onBack={() => { setDisciplineView('disciplines'); setSelectedDiscipline(null); }}
              onOpenEvaluation={openGradeEntry}
              onEditEval={openEditEval}
              onDeleteEval={(id) => setDeleteConfirm(id)}
              onExportPdf={() => exportDisciplinePdf(selectedDiscipline)}
            />
          )}

          {mode === 'discipline' && disciplineView === 'grade-entry' && selectedEvaluation && (
            <GradeEntryView
              evaluation={selectedEvaluation}
              students={classStudents}
              gradeDraft={gradeDraft}
              gradingSystem={classGradingSystem}
              scoreOptions={gradingSystemDef(classGradingSystem).values}
              appreciationMode={gradingMode(classGradingSystem, selectedEvaluation.semester ?? 1) === 'appreciations'}
              onAppreciationChange={(sid, value) => setGradeDraft((prev) => {
                const entry = prev[sid] ?? emptyDraftEntry();
                return { ...prev, [sid]: { ...entry, appreciation: value, status: 'graded' as GradeStatus } };
              })}
              onGradeChange={(sid, score) => setGradeDraft((prev) => {
                const entry = prev[sid] ?? emptyDraftEntry();
                if (score < 0) return { ...prev, [sid]: { ...entry, score: undefined } };
                return { ...prev, [sid]: { ...entry, score, status: 'graded' as GradeStatus } };
              })}
              onStatusChange={(sid, status) => setGradeDraft((prev) => {
                const entry = prev[sid] ?? emptyDraftEntry();
                if (status === 'graded') return { ...prev, [sid]: { ...entry, status } };
                return { ...prev, [sid]: { ...entry, status, score: undefined } };
              })}
              onAdaptedChange={(sid, adapted) => setGradeDraft((prev) => {
                const entry = prev[sid] ?? emptyDraftEntry();
                return { ...prev, [sid]: { ...entry, adapted } };
              })}
              onRemarkChange={(sid, remark) => setGradeDraft((prev) => {
                const entry = prev[sid] ?? emptyDraftEntry();
                return { ...prev, [sid]: { ...entry, remark } };
              })}
              onSave={handleSaveGrades}
              onCancel={() => { setDisciplineView('evaluations'); setSelectedEvaluationId(null); setGradeDraft({}); }}
              saving={saving}
              compensations={compensations}
              compDraft={compDraft}
              expandedComp={expandedComp}
              onToggleExpand={(sid) => setExpandedComp(expandedComp === sid ? null : sid)}
              onToggleMeasure={toggleCompMeasure}
              onUpdateCompField={updateCompField}
              onSaveCompensation={handleSaveCompensation}
              onDeleteCompensation={handleDeleteCompensation}
              getEffectiveComp={getEffectiveComp}
              savingComp={savingComp}
            />
          )}

          {/* STUDENT MODE */}
          {mode === 'student' && studentView === 'students' && (
            <StudentListView
              classItem={selectedClass}
              gradingSystem={classGradingSystem}
              students={classStudents}
              studentAverages={studentAverages}
              onStudentClick={handleSelectStudent}
              showDetailed={notesPref.showDetailedAverages}
            />
          )}

          {mode === 'student' && studentView === 'detail' && selectedStudent && (
            <StudentDetailView
              student={selectedStudent}
              classItem={selectedClass}
              gradingSystem={classGradingSystem}
              yearName={activeYear?.name ?? '—'}
              evaluations={studentEvaluations}
              avgData={studentAverages[selectedStudent.id] ?? {}}
              onBack={() => { setStudentView('students'); setSelectedStudentId(null); }}
              onExportPdf={() => exportStudentPdf(selectedStudent.id)}
              showDetailed={notesPref.showDetailedAverages}
            />
          )}
        </div>
      )}

      {modalOpen && (
        <EvaluationModal
          editingEval={editingEval}
          classes={classes}
          defaultClassId={selectedClassId}
          prefill={modalPrefill}
          onSave={handleSaveEval}
          onCancel={() => { setModalOpen(false); setEditingEval(null); setModalPrefill(null); }}
          saving={saving}
        />
      )}

      {deleteConfirm !== null && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
              <Trash2 className="h-6 w-6 text-danger-600" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Supprimer cette évaluation ?</h3>
            <p className="mt-2 text-sm text-slate-500">
              Voulez-vous réellement supprimer cette évaluation ?
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Tous les résultats associés seront supprimés définitivement.
            </p>
            <p className="mt-1 text-sm font-medium text-danger-600">Cette action est irréversible.</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
              <button onClick={() => handleDeleteEval(deleteConfirm)} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700">
                <Trash2 className="h-4 w-4" /> Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}

      {gradingModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setGradingModalOpen(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">Système d'évaluation</h2>
              </div>
              <button onClick={() => setGradingModalOpen(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            {classEvaluations.length > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                Cette classe possède déjà des évaluations : le système d'évaluation ne peut plus être modifié, afin de conserver des historiques cohérents.
              </div>
            ) : (
              <>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Système de la classe {selectedClass ? `« ${selectedClass.name} »` : ''}
                </label>
                <select
                  value={gradingValue}
                  onChange={(e) => setGradingValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                >
                  {GRADING_SYSTEMS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                </select>
                <p className="mt-2 text-xs text-slate-500">{GRADING_SYSTEMS.find((g) => g.value === gradingValue)?.description}</p>
                <div className="mt-5 flex justify-end gap-2">
                  <button onClick={() => setGradingModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
                  <button
                    onClick={handleSaveGradingSystem}
                    disabled={savingGrading || gradingValue === classGradingSystem}
                    className="btn btn-md btn-primary"
                  >
                    {savingGrading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Enregistrer
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setSettingsOpen(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">Paramètres des évaluations</h2>
              </div>
              <button onClick={() => setSettingsOpen(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-slate-200 p-4 transition hover:bg-slate-50">
              <input
                type="checkbox"
                checked={notesPref.showDetailedAverages}
                onChange={(e) => setShowDetailedAverages(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
              <div>
                <div className="text-sm font-semibold text-slate-800">Afficher les moyennes détaillées</div>
                <p className="mt-1 text-xs text-slate-500">
                  Affiche la moyenne officielle (arrondie au demi-point) et la moyenne réelle (au centième) côte à côte. La moyenne officielle reste la valeur principale mise en avant.
                </p>
              </div>
            </label>
            <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-slate-200 p-4 transition hover:bg-slate-50 mt-3">
              <input
                type="checkbox"
                checked={notesPref.showOverallAverage}
                onChange={(e) => setShowOverallAverage(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
              <div>
                <div className="text-sm font-semibold text-slate-800">Afficher la moyenne générale</div>
                <p className="mt-1 text-xs text-slate-500">
                  Affiche la moyenne générale du semestre (toutes disciplines confondues) dans le dossier élève, les archives et les PDF. Si désactivé, seule les moyennes par discipline sont visibles.
                </p>
              </div>
            </label>
            <div className="mt-5 flex justify-end">
              <button onClick={() => setSettingsOpen(false)} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-700">
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

function ModeButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
        active ? 'bg-primary-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function TypeBadge({ type }: { type: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${typeBadgeClass(type)}`}>
      {evaluationTypeLabel(type)}
    </span>
  );
}

function SemesterBadge({ semester }: { semester: number }) {
  return (
    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
      {semesterLabel(semester)}
    </span>
  );
}

// ============= CLASS CARD GRID (Notes home) =============

function ClassCardGrid({
  classes, evaluations, onClassClick,
}: {
  classes: ClassItem[];
  evaluations: EvaluationItem[];
  onClassClick: (id: number) => void;
}) {
  if (classes.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
          <ClipboardList className="h-7 w-7 text-slate-400" />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-600">Aucune classe</p>
        <p className="mt-1 text-sm text-slate-400">Créez une classe pour commencer à gérer les évaluations</p>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-5">
        <h2 className="text-lg font-bold text-slate-900">Vos classes</h2>
        <p className="text-sm text-slate-400">Sélectionnez une classe pour accéder aux évaluations</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {classes.map((cls) => {
          const clsEvs = evaluations.filter((e) => e.class_id === cls.id);
          const discSet = new Set(clsEvs.map((e) => displayDiscipline(e.discipline, e.custom_discipline)));
          return (
            <button
              key={cls.id}
              onClick={() => onClassClick(cls.id)}
              className="group relative flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md hover:border-primary-300 text-left overflow-hidden"
            >
              <div className="absolute top-0 right-0 h-20 w-20 -mr-8 -mt-8 rounded-full bg-primary-50 opacity-0 group-hover:opacity-100 transition" />
              <div className="relative flex items-center gap-3 mb-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100 text-primary-700 font-bold text-lg flex-shrink-0">
                  {cls.name.slice(0, 2)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-lg truncate">{cls.name}</h3>
                  <p className="text-xs text-slate-400">{cls.level}</p>
                </div>
              </div>
              <div className="relative flex items-center justify-between text-xs text-slate-500 mt-auto">
                <span>{clsEvs.length} évaluation(s)</span>
                <span>{discSet.size} discipline(s)</span>
              </div>
              <div className="relative mt-3 flex items-center text-primary-600 text-sm font-medium opacity-0 group-hover:opacity-100 transition">
                Ouvrir
                <ChevronRight className="h-4 w-4 ml-1" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============= DISCIPLINE MODE VIEWS =============

function DisciplineListView({
  classItem, disciplines, evaluations, onDisciplineClick, onExportPdf,
}: {
  classItem: ClassItem | null;
  disciplines: string[];
  evaluations: EvaluationItem[];
  onDisciplineClick: (disc: string) => void;
  onExportPdf: (disc: string) => void;
}) {
  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-slate-900">Disciplines</h2>
        <p className="text-sm text-slate-400">Sélectionnez une discipline pour consulter les évaluations</p>
      </div>

      {disciplines.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Layers className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucune discipline</p>
          <p className="mt-1 text-sm text-slate-400">Créez une évaluation pour commencer</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {disciplines.map((disc) => {
            const discEvs = evaluations.filter((e) => displayDiscipline(e.discipline, e.custom_discipline) === disc);
            const totalGrades = discEvs.reduce((sum, ev) => sum + (ev.grades ?? []).length, 0);
            return (
              <div
                key={disc}
                className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <button
                    onClick={() => onDisciplineClick(disc)}
                    className="flex items-center gap-3 flex-1 text-left"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 flex-shrink-0">
                      <BookOpen className="h-5 w-5 text-primary-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{disc}</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {discEvs.length} évaluation(s) · {totalGrades} résultat(s)
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onExportPdf(disc)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition"
                      title="Exporter PDF"
                    >
                      <FileDown className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => onDisciplineClick(disc)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition group-hover:opacity-100"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EvaluationListView({
  gradingSystem, discipline, evaluations, students, filterType, onFilterTypeChange,
  filterSemester, onFilterSemesterChange,
  onBack, onOpenEvaluation, onEditEval, onDeleteEval, onExportPdf,
}: {
  gradingSystem: string;
  discipline: string;
  evaluations: EvaluationItem[];
  students: StudentItem[];
  filterType: string;
  onFilterTypeChange: (t: string) => void;
  filterSemester: number | '';
  onFilterSemesterChange: (s: number | '') => void;
  onBack: () => void;
  onOpenEvaluation: (ev: EvaluationItem) => void;
  onEditEval: (ev: EvaluationItem) => void;
  onDeleteEval: (id: number) => void;
  onExportPdf: () => void;
}) {
  return (
    <div>
      <div className="mb-4 flex items-center gap-3 flex-wrap">
        <button onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
        <div>
          <h2 className="text-lg font-bold text-slate-900">{discipline}</h2>
          <p className="text-xs text-slate-400">{evaluations.length} évaluation(s) · cliquez sur une évaluation pour saisir les résultats</p>
        </div>
        <div className="ml-auto flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-400" />
            <select
              value={filterSemester}
              onChange={(e) => onFilterSemesterChange(e.target.value === '' ? '' : Number(e.target.value))}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="">Tous les semestres</option>
              {SEMESTERS.map((s) => <option key={s} value={s}>{semesterLabel(s)}</option>)}
            </select>
            <select
              value={filterType}
              onChange={(e) => onFilterTypeChange(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="">Tous les types</option>
              {EVALUATION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <button onClick={onExportPdf} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
            <FileDown className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>

      {evaluations.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <GraduationCap className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucune évaluation</p>
          <p className="mt-1 text-sm text-slate-400">Créez la première évaluation pour cette discipline</p>
        </div>
      ) : (
        <div className="space-y-3">
          {evaluations.map((ev) => {
            const grades = ev.grades ?? [];
            const evType = ev.evaluation_type ?? 'summative';
            const sem = ev.semester ?? 1;
            const numeric = semesterIsNumeric(gradingSystem, sem);
            const scoredGrades = numeric ? grades.filter((g) => gradeHasScore(g.status)) : [];
            const scores = scoredGrades.map((g) => g.score);
            const avg = scores.length > 0 ? roundOfficial(scores.reduce((a, b) => a + b, 0) / scores.length, gradingSystem) : null;
            const best = scores.length > 0 ? Math.max(...scores) : null;
            const worst = scores.length > 0 ? Math.min(...scores) : null;
            return (
              <div
                key={ev.id}
                onClick={() => onOpenEvaluation(ev)}
                className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md hover:border-primary-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 flex-shrink-0">
                      <GraduationCap className="h-5 w-5 text-primary-600" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 truncate group-hover:text-primary-700 transition">{ev.title}</h3>
                      <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 flex-wrap">
                        <TypeBadge type={evType} />
                        <SemesterBadge semester={sem} />
                        <span>{ev.evaluation_date}</span>
                        <span>·</span>
                        <span>Coef. {ev.coefficient}</span>
                        <span>·</span>
                        <span>{grades.length} résultat(s) / {students.length} élève(s)</span>
                        {!countsTowardsAverage(evType) && (
                          <span className="text-amber-600 font-medium">· n'entre pas dans la moyenne</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {avg !== null && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 border border-primary-200 px-2 py-0.5 font-medium text-primary-700">
                          <TrendingUp className="h-3 w-3" /> {avg}
                        </span>
                        {best !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-50 border border-green-200 px-2 py-0.5 font-medium text-green-700">
                            <Award className="h-3 w-3" /> {best}
                          </span>
                        )}
                        {worst !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 font-medium text-orange-700">
                            <AlertCircle className="h-3 w-3" /> {worst}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onEditEval(ev)}
                        className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition opacity-0 group-hover:opacity-100"
                        title="Modifier l'évaluation"
                      >
                        <BarChart3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onDeleteEval(ev.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition opacity-0 group-hover:opacity-100"
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <ChevronRight className="h-5 w-5 text-slate-300 group-hover:text-primary-500 transition flex-shrink-0" />
                  </div>
                </div>
                {ev.remarks && !ev.remarks.match(/\[PER:[^\]]*\]/) && (
                  <p className="text-sm text-slate-500 mt-2">{ev.remarks}</p>
                )}
                {(() => { const m = (ev.remarks ?? '').match(/\[PER:([^\]]*)\]/); return m && m[1] ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    <span className="text-xs text-slate-400">Objectifs PER :</span>
                    {m[1].split(',').filter(Boolean).map((code) => (
                      <span key={code} className="inline-block rounded bg-primary-50 px-1.5 py-0.5 text-[10px] text-primary-700">{code}</span>
                    ))}
                  </div>
                ) : null; })()}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function GradeEntryView({
  evaluation, students, gradeDraft, gradingSystem, scoreOptions, appreciationMode, onAppreciationChange,
  onGradeChange, onStatusChange, onAdaptedChange, onRemarkChange, onSave, onCancel, saving,
  compensations, compDraft, expandedComp, onToggleExpand, onToggleMeasure,
  onUpdateCompField, onSaveCompensation, onDeleteCompensation, getEffectiveComp, savingComp,
}: {
  evaluation: EvaluationItem;
  students: StudentItem[];
  gradeDraft: GradeDraft;
  gradingSystem: string;
  scoreOptions: number[];
  appreciationMode: boolean;
  onAppreciationChange: (studentId: number, value: string) => void;
  onGradeChange: (studentId: number, score: number) => void;
  onStatusChange: (studentId: number, status: GradeStatus) => void;
  onAdaptedChange: (studentId: number, adapted: boolean) => void;
  onRemarkChange: (studentId: number, remark: string) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  compensations: Record<number, CompensationItem>;
  compDraft: Record<number, Partial<CompensationBody>>;
  expandedComp: number | null;
  onToggleExpand: (studentId: number) => void;
  onToggleMeasure: (studentId: number, measure: string, value: boolean) => void;
  onUpdateCompField: (studentId: number, field: string, value: string | number) => void;
  onSaveCompensation: (studentId: number) => void;
  onDeleteCompensation: (studentId: number) => void;
  getEffectiveComp: (studentId: number) => CompensationItem | null;
  savingComp: boolean;
}) {
  const validScores = Object.values(gradeDraft)
    .filter((e) => e.status === 'graded' && e.score !== undefined)
    .map((e) => e.score as number);
  const rawAvg = validScores.length > 0 ? validScores.reduce((a, b) => a + b, 0) / validScores.length : null;
  const avgOfficial = !appreciationMode && rawAvg !== null ? roundOfficial(rawAvg, gradingSystem) : null;
  const avgReal = rawAvg !== null ? roundHundredth(rawAvg) : null;
  const evType = evaluation.evaluation_type ?? 'summative';
  const sem = evaluation.semester ?? 1;

  return (
    <div>
      <div className="mb-4 flex items-center gap-3 flex-wrap">
        <button onClick={onCancel} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
        <div>
          <h2 className="text-lg font-bold text-slate-900">{evaluation.title}</h2>
          <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 flex-wrap">
            <TypeBadge type={evType} />
            <SemesterBadge semester={sem} />
            <span>{displayDiscipline(evaluation.discipline, evaluation.custom_discipline)} · {evaluation.evaluation_date} · Coef. {evaluation.coefficient}</span>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {avgOfficial !== null && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 border border-primary-200 px-3 py-1.5 text-sm font-bold text-primary-700">
                <TrendingUp className="h-4 w-4" /> Moy. officielle: {avgOfficial}
              </span>
              {avgReal !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs text-slate-500">
                  Moy. réelle: {formatHundredth(avgReal)}
                </span>
              )}
            </div>
          )}
          <button
            onClick={onSave}
            disabled={saving}
            className="btn btn-md btn-primary"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Enregistrer
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {students.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-slate-200 bg-white py-12 text-center text-slate-400">
            Aucun élève dans cette classe
          </div>
        ) : (
          students.map((stu) => {
            const entry = gradeDraft[stu.id] ?? emptyDraftEntry();
            const currentScore = entry.score;
            const currentAppreciation = entry.appreciation ?? '';
            const noScore = entry.status !== 'graded';
            const effComp = getEffectiveComp(stu.id);
            const hasComp = hasActiveMeasures(effComp);
            const isExpanded = expandedComp === stu.id;
            const isDirty = !!compDraft[stu.id];
            return (
              <div key={stu.id} className={`rounded-xl border bg-white shadow-sm overflow-hidden ${hasComp ? 'border-blue-200' : 'border-slate-200'}`}>
                <div className="flex flex-col md:flex-row md:items-stretch">
                  {/* Student identity */}
                  <div className="md:w-48 flex-shrink-0 flex items-center gap-3 p-4 md:border-r border-slate-100 bg-slate-50/50">
                    <StudentAvatar student={stu} size="md" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{stu.firstname} {stu.lastname}</div>
                      {hasComp && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 border border-blue-200 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 mt-0.5">
                          <Accessibility className="h-3 w-3" /> Compensation
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Note + statut + Remarque */}
                  <div className="flex-1 p-4 space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        {appreciationMode ? 'Appréciation' : 'Note'}
                      </label>
                      <div className="flex items-center gap-1 flex-wrap">
                        {appreciationMode ? (
                          APPRECIATION_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => onAppreciationChange(stu.id, currentAppreciation === opt ? '' : opt)}
                              disabled={noScore}
                              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border-2 transition disabled:opacity-40 disabled:cursor-not-allowed ${
                                !noScore && currentAppreciation === opt
                                  ? 'bg-primary-500 text-white border-primary-500'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-primary-300 hover:bg-primary-50'
                              }`}
                            >
                              {opt}
                            </button>
                          ))
                        ) : (
                          scoreOptions.map((score) => (
                            <button
                              key={score}
                              onClick={() => onGradeChange(stu.id, score)}
                              disabled={noScore}
                              className={`h-8 min-w-10 rounded-lg px-1 text-xs font-bold border-2 transition disabled:opacity-40 disabled:cursor-not-allowed ${
                                !noScore && currentScore === score
                                  ? 'bg-primary-500 text-white border-primary-500'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-primary-300 hover:bg-primary-50'
                              }`}
                            >
                              {score}
                            </button>
                          ))
                        )}
                        <button
                          onClick={() => (appreciationMode ? onAppreciationChange(stu.id, '') : onGradeChange(stu.id, -1))}
                          disabled={noScore}
                          className="h-8 w-8 rounded-lg text-xs border-2 border-slate-200 text-slate-400 hover:border-rose-300 hover:text-danger-500 transition disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Effacer le résultat"
                        >
                          <X className="h-3.5 w-3.5 mx-auto" />
                        </button>
                        {!appreciationMode && !noScore && currentScore !== undefined && (
                          <span className={`ml-2 inline-block rounded px-2 py-0.5 text-sm font-bold ${gradeValueColor(currentScore, gradingSystem)}`}>
                            {currentScore}
                          </span>
                        )}
                        {appreciationMode && currentAppreciation && (
                          <span className="ml-2 inline-block rounded bg-primary-50 border border-primary-200 px-2 py-0.5 text-sm font-bold text-primary-700">
                            {currentAppreciation}
                          </span>
                        )}
                        {entry.adapted && (
                          <span className={`ml-1 ${gradeAdaptedBadgeClass()}`}>Adapté</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {GRADE_STATUSES.filter((s) => s.value !== 'graded').map((s) => (
                        <button
                          key={s.value}
                          type="button"
                          onClick={() => onStatusChange(stu.id, entry.status === s.value ? 'graded' : s.value)}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-medium border-2 transition ${
                            entry.status === s.value
                              ? gradeStatusBadgeClass(s.value).replace('text-[10px] font-medium', 'text-[10px] font-bold') + ' ring-2 ring-offset-1 ' + (s.value === 'not_evaluated' ? 'ring-slate-300' : 'ring-sky-300')
                              : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                      <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-full px-2.5 py-1 border-2 border-violet-200 bg-violet-50/50 hover:bg-violet-50 transition">
                        <input
                          type="checkbox"
                          checked={entry.adapted}
                          onChange={(e) => onAdaptedChange(stu.id, e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-400"
                        />
                        <span className="text-[10px] font-medium text-violet-700">Adapté (info complémentaire, n'altère pas la note)</span>
                      </label>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">Remarque</label>
                      <input
                        type="text"
                        value={entry.remark}
                        onChange={(e) => onRemarkChange(stu.id, e.target.value)}
                        placeholder="Remarque sur le résultat (facultatif)..."
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                      />
                    </div>
                  </div>

                  {/* Compensation toggle */}
                  <div className="md:w-64 flex-shrink-0 p-4 md:border-l border-slate-100 bg-slate-50/30 flex items-start">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isExpanded || !!compensations[stu.id] || hasComp}
                        onChange={() => onToggleExpand(stu.id)}
                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                      />
                      <span className="text-xs text-slate-600">Différenciation / Compensation</span>
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5 text-slate-400" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
                    </label>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/50 p-4">
                    <CompensationPanel
                      studentId={stu.id}
                      studentName={`${stu.firstname} ${stu.lastname}`}
                      existing={compensations[stu.id]}
                      draft={compDraft[stu.id] ?? {}}
                      onToggleMeasure={onToggleMeasure}
                      onUpdateField={onUpdateCompField}
                      onSave={onSaveCompensation}
                      onDelete={onDeleteCompensation}
                      isDirty={isDirty}
                      saving={savingComp}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function CompensationPanel({
  studentId, studentName, existing, draft, onToggleMeasure, onUpdateField, onSave, onDelete, isDirty, saving,
}: {
  studentId: number;
  studentName: string;
  existing: CompensationItem | null;
  draft: Partial<CompensationBody>;
  onToggleMeasure: (studentId: number, measure: string, value: boolean) => void;
  onUpdateField: (studentId: number, field: string, value: string | number) => void;
  onSave: (studentId: number) => void;
  onDelete: (studentId: number) => void;
  isDirty: boolean;
  saving: boolean;
}) {
  function eff(field: string): boolean {
    return (draft as Record<string, unknown>)[field] as boolean ?? existing?.[field as keyof CompensationItem] as boolean ?? false;
  }
  function effStr(field: string): string {
    return (draft as Record<string, unknown>)[field] as string ?? existing?.[field as keyof CompensationItem] as string ?? '';
  }
  function effNum(field: string): number {
    return (draft as Record<string, unknown>)[field] as number ?? existing?.[field as keyof CompensationItem] as number ?? 0;
  }

  const extraTime = eff('extra_time');
  const extraMaterial = eff('extra_material');
  const diffFormat = eff('differentiated_format');
  const otherChecked = eff('other');
  const generalRemarks = effStr('general_remarks');

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center gap-2 mb-1">
        <Accessibility className="h-4 w-4 text-blue-600" />
        <h4 className="text-sm font-semibold text-slate-700">Différenciation / Compensation des désavantages — {studentName}</h4>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Remarques générales</label>
        <textarea
          value={generalRemarks}
          onChange={(e) => onUpdateField(studentId, 'general_remarks', e.target.value)}
          rows={2}
          placeholder="Remarques générales sur les mesures de compensation..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Mesures de compensation</p>
        {COMPENSATION_MEASURES.map((m) => {
          const checked = eff(m.key);
          return (
            <div key={m.key}>
              <label className="flex items-center gap-2 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => onToggleMeasure(studentId, m.key, e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                />
                <span className="text-sm text-slate-700">{m.label}</span>
              </label>
              {m.key === 'extra_time' && checked && (
                <div className="ml-6 mt-1 mb-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Nombre de minutes supplémentaires</label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[15, 20, 30].map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => onUpdateField(studentId, 'extra_time_minutes', min)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold border-2 transition ${
                          effNum('extra_time_minutes') === min ? 'bg-primary-500 text-white border-primary-500' : 'bg-white text-slate-600 border-slate-200 hover:border-primary-300'
                        }`}
                      >{min} min</button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={effNum('extra_time_minutes')}
                      onChange={(e) => onUpdateField(studentId, 'extra_time_minutes', parseInt(e.target.value, 10) || 0)}
                      className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                      placeholder="Autre"
                    />
                    <span className="text-xs text-slate-400">minutes</span>
                  </div>
                </div>
              )}
              {m.key === 'extra_material' && checked && (
                <div className="ml-6 mt-1 mb-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Matériel utilisé</label>
                  <input
                    type="text"
                    value={effStr('extra_material_desc')}
                    onChange={(e) => onUpdateField(studentId, 'extra_material_desc', e.target.value)}
                    placeholder="Ex: Tableau de conjugaison, Règle graduée, Calculatrice, Fiche aide-mémoire..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              )}
              {m.key === 'differentiated_format' && checked && (
                <div className="ml-6 mt-1 mb-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Description du format</label>
                  <input
                    type="text"
                    value={effStr('differentiated_format_desc')}
                    onChange={(e) => onUpdateField(studentId, 'differentiated_format_desc', e.target.value)}
                    placeholder="Ex: Police agrandie, Texte simplifié, Version audio, Mise en page adaptée..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              )}
              {m.key === 'other' && checked && (
                <div className="ml-6 mt-1 mb-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Description</label>
                  <input
                    type="text"
                    value={effStr('other_desc')}
                    onChange={(e) => onUpdateField(studentId, 'other_desc', e.target.value)}
                    placeholder="Décrivez la mesure..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
        {existing && !isDirty && (
          <button
            onClick={() => onDelete(studentId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-danger-600 transition hover:bg-danger-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Supprimer
          </button>
        )}
        <button
          onClick={() => onSave(studentId)}
          disabled={saving || !isDirty}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Enregistrer
        </button>
      </div>
    </div>
  );
}

// ============= STUDENT MODE VIEWS =============

function StudentListView({
  classItem, gradingSystem, students, studentAverages, onStudentClick, showDetailed,
}: {
  classItem: ClassItem | null;
  gradingSystem: string;
  students: StudentItem[];
  studentAverages: StudentAverages;
  onStudentClick: (id: number) => void;
  showDetailed: boolean;
}) {
  function overallDisplay(sid: number): string {
    if (!semesterIsNumeric(gradingSystem, 1) && !semesterIsNumeric(gradingSystem, 2)) return 'Dossier d\'évaluations';
    const semMap = studentAverages[sid];
    if (!semMap) return 'Aucun résultat';
    const vals = SEMESTERS.map((s) => semMap[s]?.overall).filter((v): v is DisciplineAveragePair => v !== null && v !== undefined);
    if (vals.length === 0) return 'Aucun résultat';
    return `Moyennes : ${SEMESTERS.map((s) => {
      if (!semesterIsNumeric(gradingSystem, s)) return `${semesterLabel(s)} Appréciations`;
      const o = semMap[s]?.overall;
      if (!o) return `${semesterLabel(s)} —`;
      return `${semesterLabel(s)} ${o.official}${showDetailed ? ` (${formatHundredth(o.real)})` : ''}`;
    }).join(' · ')}`;
  }
  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-slate-900">Élèves — {classItem?.name}</h2>
        <p className="text-sm text-slate-400">Sélectionnez un élève pour consulter son dossier d'évaluations</p>
      </div>

      {students.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Users className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucun élève</p>
          <p className="mt-1 text-sm text-slate-400">Ajoutez des élèves à cette classe depuis le module Élèves</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {students.map((s) => {
            const semMap = studentAverages[s.id] ?? {};
            return (
              <button
                key={s.id}
                onClick={() => onStudentClick(s.id)}
                className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md hover:border-primary-200 text-left"
              >
                <StudentAvatar student={s} size="md" />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-slate-900 truncate">{s.firstname} {s.lastname}</h3>
                  <p className="text-xs text-slate-400 truncate">{overallDisplay(s.id)}</p>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-300 group-hover:text-primary-500 transition flex-shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StudentDetailView({
  student, classItem, gradingSystem, yearName, evaluations, avgData, onBack, onExportPdf, showDetailed,
}: {
  student: StudentItem;
  classItem: ClassItem | null;
  gradingSystem: string;
  yearName: string;
  evaluations: EvaluationItem[];
  avgData: Record<number, SemesterAverage>;
  onBack: () => void;
  onExportPdf: () => void;
  showDetailed: boolean;
}) {
  const byDisciplineSem = useMemo(() => {
    const map: Record<number, Record<string, { title: string; date: string; score: number; coef: number; type: string; remarks: string; status?: string; adapted?: boolean; appreciation: string }[]>> = {};
    for (const ev of evaluations) {
      const sem = ev.semester ?? 1;
      const disc = displayDiscipline(ev.discipline, ev.custom_discipline);
      const grade = (ev.grades ?? []).find((g) => g.student_id === student.id);
      if (!grade) continue;
      if (!map[sem]) map[sem] = {};
      if (!map[sem][disc]) map[sem][disc] = [];
      map[sem][disc].push({ title: ev.title, date: ev.evaluation_date, score: grade.score, coef: ev.coefficient, type: ev.evaluation_type ?? 'summative', remarks: ev.remarks ?? '', status: grade.status, adapted: grade.adapted, appreciation: grade.appreciation ?? '' });
    }
    return map;
  }, [evaluations, student.id]);

  const hasAnyNotes = Object.keys(byDisciplineSem).length > 0;

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
        <button onClick={onExportPdf} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
          <FileDown className="h-4 w-4" /> PDF élève
        </button>
      </div>

      {/* Student header card */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <StudentAvatar student={student} size="lg" />
          <div className="flex-1">
            <h2 className="text-xl font-bold text-slate-900">{student.firstname} {student.lastname}</h2>
            <div className="mt-1 flex items-center gap-3 text-sm text-slate-500">
              <span>{classItem?.name ?? '—'}</span>
              <span>·</span>
              <span>{yearName}</span>
            </div>
          </div>
        </div>
        {/* Per-semester overall averages */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SEMESTERS.map((sem) => {
            const a = avgData[sem];
            const overall = a?.overall ?? null;
            const summCount = a?.summativeCount ?? 0;
            const certCount = a?.certificativeCount ?? 0;
            return (
              <div key={sem} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-700">{semesterLabel(sem)}</span>
                  {overall !== null && (
                    <div className="flex items-baseline gap-2">
                      <span className={`text-2xl font-bold rounded-lg px-2.5 py-0.5 ${gradeValueColor(overall.official, gradingSystem)}`}>
                        {overall.official}
                      </span>
                      {showDetailed && (
                        <span className="text-xs text-slate-400">réelle: {formatHundredth(overall.real)}</span>
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {!semesterIsNumeric(gradingSystem, sem)
                    ? 'Appréciations (pas de moyenne)'
                    : overall !== null
                    ? `${summCount} sommative(s) · ${certCount} certificative(s)`
                    : 'Aucun résultat comptabilisé'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {!hasAnyNotes ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <GraduationCap className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucun résultat</p>
          <p className="mt-1 text-sm text-slate-400">Cet élève n'a pas encore de résultats d'évaluations</p>
        </div>
      ) : (
        <div className="space-y-6">
          {SEMESTERS.map((sem) => {
            const semMap = byDisciplineSem[sem];
            if (!semMap || Object.keys(semMap).length === 0) return null;
            const semAvg = avgData[sem] ?? null;
            return (
              <div key={sem}>
                <div className="mb-3 flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100">
                    <span className="text-xs font-bold text-emerald-700">{sem}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{semesterLabel(sem)}</h3>
                </div>
                <div className="space-y-3">
                  {Object.entries(semMap).sort(([a], [b]) => a.localeCompare(b)).map(([disc, evals]) => {
                    const counted = evals.filter((e) => countsTowardsAverage(e.type) && gradeHasScore(e.status));
                    const sum = counted.reduce((a, e) => a + e.score * e.coef, 0);
                    const wSum = counted.reduce((a, e) => a + e.coef, 0);
                    const numericSem = semesterIsNumeric(gradingSystem, sem);
                    const avgOfficial = numericSem && wSum > 0 ? roundOfficial(sum / wSum, gradingSystem) : null;
                    const avgReal = numericSem && wSum > 0 ? roundHundredth(sum / wSum) : null;
                    const discAvg = semAvg?.disciplines[disc];
                    const displayOfficial = discAvg?.official ?? avgOfficial;
                    return (
                      <div key={disc} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <BookOpen className="h-4 w-4 text-primary-600" />
                            <h4 className="font-semibold text-slate-900">{disc}</h4>
                          </div>
                          {displayOfficial !== null && (
                            <div className="flex items-baseline gap-2">
                              <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold ${gradeValueColor(displayOfficial, gradingSystem)}`}>
                                <TrendingUp className="h-3.5 w-3.5" /> Moy. officielle: {displayOfficial}
                              </span>
                              {showDetailed && avgReal !== null && (
                                <span className="text-xs text-slate-400">Moy. réelle: {formatHundredth(avgReal)}</span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {evals.map((e, i) => (
                            <div key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                              <div className="flex items-center gap-3 flex-wrap">
                                <span className="font-medium text-slate-800">{e.title}</span>
                                <TypeBadge type={e.type} />
                                <span className="text-xs text-slate-400">{e.date}</span>
                                <span className="text-xs text-slate-400">Coef. {e.coef}</span>
                                {!countsTowardsAverage(e.type) && (
                                  <span className="text-[10px] text-amber-600 font-medium">non comptabilisée</span>
                                )}
                                {e.status && e.status !== 'graded' && (
                                  <span className={gradeStatusBadgeClass(e.status)}>{gradeStatusLabel(e.status)}</span>
                                )}
                                {e.adapted && (
                                  <span className={gradeAdaptedBadgeClass()}>Adapté</span>
                                )}
                                {(() => { const m = (e.remarks ?? '').match(/\[PER:([^\]]*)\]/); return m && m[1] ? (
                                  <span className="text-[10px] text-primary-600">{m[1].split(',').filter(Boolean).join(', ')}</span>
                                ) : null; })()}
                              </div>
                              {e.status && e.status !== 'graded' ? (
                                <span className={gradeStatusBadgeClass(e.status)}>{gradeStatusLabel(e.status)}</span>
                              ) : !numericSem ? (
                                <span className="text-sm font-medium text-slate-700">{appreciationLabel(e.appreciation)}</span>
                              ) : (
                                <span className={`text-sm font-bold rounded px-2 py-0.5 ${gradeValueColor(e.score, gradingSystem)}`}>
                                  {e.score}
                                  {e.adapted ? ' · Adapté' : ''}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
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
}

// ============= EVALUATION MODAL =============

function EvaluationModal({
  editingEval, classes, defaultClassId, prefill, onSave, onCancel, saving,
}: {
  editingEval: EvaluationItem | null;
  classes: ClassItem[];
  defaultClassId: number | null;
  prefill: EvaluationModalPrefill | null;
  onSave: (body: { title: string; class_id: number; discipline: string; custom_discipline: string; evaluation_type: string; evaluation_date: string; coefficient: number; semester: number; remarks: string }) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [title, setTitle] = useState(editingEval?.title ?? '');
  const [classId, setClassId] = useState(editingEval?.class_id ?? prefill?.class_id ?? defaultClassId ?? 0);
  const [discipline, setDiscipline] = useState<string[]>(editingEval?.discipline ? [editingEval.discipline] : prefill?.discipline ? [prefill.discipline] : []);
  const [customDiscipline, setCustomDiscipline] = useState(editingEval?.custom_discipline ?? prefill?.custom_discipline ?? '');
  const [evalType, setEvalType] = useState<string>(editingEval?.evaluation_type ?? prefill?.evaluation_type ?? 'summative');
  const [date, setDate] = useState(editingEval?.evaluation_date ?? prefill?.evaluation_date ?? new Date().toISOString().slice(0, 10));
  const [coefficient, setCoefficient] = useState(editingEval?.coefficient ?? 1);
  const [semester, setSemester] = useState<number>(editingEval?.semester ?? prefill?.semester ?? 1);
  const [remarks, setRemarks] = useState(() => (editingEval?.remarks ?? '').replace(/\[PER:[^\]]*\]/g, '').trim());
  const [perObjectives, setPerObjectives] = useState<string[]>(() => {
    const match = (editingEval?.remarks ?? '').match(/\[PER:([^\]]*)\]/);
    return match ? match[1].split(',').filter(Boolean) : [];
  });

  // YP-33 P4 : cycle de la classe choisie (réutilisation de la logique Journal / Observations)
  const classCycle = classes.find((c) => c.id === classId)?.cycle ?? '';

  function handleSave() {
    const perPart = perObjectives.length > 0 ? `[PER:${perObjectives.join(',')}]` : '';
    const finalRemarks = [remarks, perPart].filter(Boolean).join(' ');
    onSave({
      title: title.trim(),
      class_id: classId,
      discipline: discipline[0] ?? '',
      custom_discipline: customDiscipline,
      evaluation_type: evalType,
      evaluation_date: date,
      coefficient,
      semester,
      remarks: finalRemarks,
    });
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => !saving && onCancel()} />
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingEval ? 'Modifier l\'évaluation' : 'Nouvelle évaluation'}
          </h2>
          <button onClick={() => !saving && onCancel()} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Titre <span className="text-danger-500">*</span></label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Fractions 1, Géométrie, Lecture..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Classe <span className="text-danger-500">*</span></label>
            <select
              value={classId}
              onChange={(e) => setClassId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value={0}>— Sélectionner —</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{('shared' in c && c.shared) ? '👥 ' : ''}{c.name}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Discipline <span className="text-danger-500">*</span></label>
            <DisciplineSelect
              selected={discipline}
              onChange={(d) => setDiscipline(d)}
              availableDisciplines={[...DEFAULT_DISCIPLINES]}
              customDiscipline={customDiscipline}
              onCustomChange={setCustomDiscipline}
            />
            {discipline.length === 0 && (
              <p className="mt-1.5 text-xs text-danger-500">La discipline est obligatoire.</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Type d'évaluation <span className="text-danger-500">*</span></label>
            <div className="grid grid-cols-2 gap-2">
              {EVALUATION_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setEvalType(t.value)}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium border-2 transition ${
                    evalType === t.value
                      ? `${typeBadgeClass(t.value)} border-current`
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {!countsTowardsAverage(evalType) && (
              <p className="mt-2 text-xs text-amber-600">
                Ce type d'évaluation n'entre pas dans le calcul de la moyenne.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Semestre <span className="text-danger-500">*</span></label>
            <div className="grid grid-cols-2 gap-2">
              {SEMESTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSemester(s)}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium border-2 transition ${
                    semester === s
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {semesterLabel(s)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Date <span className="text-danger-500">*</span></label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Coefficient</label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {COEFFICIENT_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCoefficient(c)}
                    className={`h-7 w-9 rounded-lg text-xs font-bold border-2 transition ${
                      coefficient === c ? 'bg-primary-500 text-white border-primary-500' : 'bg-white text-slate-600 border-slate-200 hover:border-primary-300'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={coefficient}
                onChange={(e) => setCoefficient(parseFloat(e.target.value) || 1)}
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Objectifs PER évalués</label>
            <PerObjectiveSelect
              selected={perObjectives}
              onChange={setPerObjectives}
              defaultCycle={classCycle || undefined}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Remarques (facultatif)</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
            />
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
          <button onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
          <button
            onClick={handleSave}
            disabled={saving || !title.trim() || !classId || discipline.length === 0}
            className="btn btn-md btn-primary"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}
