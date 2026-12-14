import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DeepLinkBanner, highlightRecordCard, parseRecordId, type DeepLinkStatus } from '@/lib/deep-link';
import {
  ClipboardCheck, Plus, Search, Trash2, Pencil, FileDown, X,
  BookOpen, Users, ArrowLeft, ChevronRight, CheckCircle2, AlertCircle,
  Circle, XCircle, Wand2, Table as TableIcon, List as ListIcon,
  User, UsersRound, CheckSquare, Layers, Folder, ClipboardList,
  Check, Loader2,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import PerObjectiveSelect from '@/components/PerObjectiveSelect';
import { useSchoolYear } from '@/lib/school-year-context';
import { useAuth } from '@/lib/auth-context';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import {
  trackingApi, classesApi, studentsApi, homeworkApi, evaluationsApi,
  teamFilterOptions, matchesTeamFilter,
  gradeHasScore, gradeStatusLabel, gradeStatusBadgeClass, gradeAdaptedBadgeClass,
  compensationsApi, hasActiveMeasures, compensationSummary,
  type TrackingItem, type ClassItem, type StudentItem,
  type TrackingCreateBody, type MissingHomework, type EvaluationItem, type CompensationItem,
} from '@/lib/api';
import { OTHER_DISCIPLINE, DEFAULT_DISCIPLINES } from '@/lib/schedule-types';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';
import StudentAvatar from '@/components/StudentAvatar';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';
import { CompensationBadge } from '@/components/CompensationBadge';

const STATUS_OPTIONS = [
  { value: 'done', label: 'Terminé / Rendu', icon: CheckCircle2, color: 'text-green-700', bgColor: 'bg-green-50', borderColor: 'border-green-300' },
  { value: 'to_correct', label: 'À corriger', icon: AlertCircle, color: 'text-yellow-700', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-300' },
  { value: 'not_started', label: 'Pas commencé', icon: Circle, color: 'text-slate-600', bgColor: 'bg-slate-100', borderColor: 'border-slate-300' },
  { value: 'not_submitted', label: 'Non remis', icon: XCircle, color: 'text-danger-700', bgColor: 'bg-danger-50', borderColor: 'border-danger-300' },
] as const;

const CUSTOM_STATUS_KEY = 'custom';

type TrackingMode = 'single' | 'multi' | 'class';

function statusInfo(value: string, customLabel: string) {
  const fixed = STATUS_OPTIONS.find((s) => s.value === value);
  if (fixed) return { ...fixed, label: fixed.label };
  if (value === CUSTOM_STATUS_KEY) {
    return { value: CUSTOM_STATUS_KEY, label: customLabel || 'Statut personnalisé', icon: Wand2, color: 'text-indigo-700', bgColor: 'bg-indigo-50', borderColor: 'border-indigo-300' };
  }
  return { value, label: value, icon: Circle, color: 'text-slate-600', bgColor: 'bg-slate-100', borderColor: 'border-slate-300' };
}

function displayDiscipline(discipline: string, custom: string): string {
  return discipline === OTHER_DISCIPLINE && custom ? custom : discipline;
}

interface TrackingForm {
  mode: TrackingMode;
  student_id: number;
  student_ids: number[];
  class_id: number | null;
  title: string;
  description: string;
  tracking_date: string;
  status: string;
  custom_status_label: string;
  source: string;
  source_homework_id: number | null;
  discipline: string;
  custom_discipline: string;
  per_objectives: string[];
  operational_objectives: string;
  written_by: string;
  present_people: string[];
  important_for_replacement: boolean;
}

function emptyForm(): TrackingForm {
  return {
    mode: 'single',
    student_id: 0,
    student_ids: [],
    class_id: null,
    title: '',
    description: '',
    tracking_date: new Date().toISOString().slice(0, 10),
    status: 'not_started',
    custom_status_label: '',
    source: 'manual',
    source_homework_id: null,
    discipline: '',
    custom_discipline: '',
    per_objectives: [],
    operational_objectives: '',
    written_by: '',
    present_people: [],
    important_for_replacement: false,
  };
}

type View = 'classes' | 'students' | 'student-detail' | 'tasks' | 'task-detail'
  | 'disciplines' | 'discipline-tasks' | 'discipline-task-detail';
type DisplayMode = 'list' | 'table';

interface TaskGroup {
  title: string;
  trackings: TrackingItem[];
}

export default function TrackingPage() {
  const { activeYearId, schoolYears } = useSchoolYear();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // YP-93E1 : deep-link depuis une notification collaborative (record_id présent).
  const initialRecordId = searchParams.get('record_id');
  const deepLinkActive = initialRecordId !== null;
  const parsedRecordId = parseRecordId(initialRecordId);
  const initialLinkClassId = searchParams.get('class_id');
  const initialLinkStudentId = searchParams.get('student_id');

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [allStudents, setAllStudents] = useState<StudentItem[]>([]);
  const [classStudents, setClassStudents] = useState<StudentItem[]>([]);
  const [trackings, setTrackings] = useState<TrackingItem[]>([]);
  const [missingHomeworks, setMissingHomeworks] = useState<Record<number, MissingHomework[]>>({});
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [studentCompensations, setStudentCompensations] = useState<Record<number, CompensationItem[]>>({});

  const [view, setView] = useState<View>('classes');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('list');
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [selectedTaskTitle, setSelectedTaskTitle] = useState<string | null>(null);
  const [selectedDiscipline, setSelectedDiscipline] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrk, setEditingTrk] = useState<TrackingItem | null>(null);
  const [form, setForm] = useState<TrackingForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [customLabelEditing, setCustomLabelEditing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [titleSearch, setTitleSearch] = useState('');
  const [filterYearId, setFilterYearId] = useState<number | ''>('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterDiscipline, setFilterDiscipline] = useState('');
  const [filterTeamMember, setFilterTeamMember] = useState('');

  const [includeMissingInPdf, setIncludeMissingInPdf] = useState(true);
  const [savingHwId, setSavingHwId] = useState<number | null>(null);

  // YP-93F1 : notification volontaire des collègues après sauvegarde confirmée.
  // Batch (multi/classe) : une notification PAR enregistrement créé (§10),
  // jamais un record_id arbitraire.
  const [notifyTargets, setNotifyTargets] = useState<{ record_id: number; class_id: number | null }[]>([]);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');

  const loadClasses = useCallback(async () => {
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data);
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

  const loadClassStudents = useCallback(async () => {
    if (!selectedClassId) { setClassStudents([]); return; }
    try {
      const data = await studentsApi.list(selectedClassId);
      setClassStudents(data);
    } catch { setClassStudents([]); }
  }, [selectedClassId]);

  const loadTrackings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await trackingApi.list({
        // YP-93E1 deep-link : pas de filtre d'année du lecteur (leçon YP-86J).
        ...(deepLinkActive ? {} : { school_year_id: activeYearId ?? undefined }),
      });
      setTrackings(data);
    } catch { setTrackings([]); } finally { setLoading(false); }
  }, [activeYearId, deepLinkActive]);

  const loadEvaluations = useCallback(async () => {
    try {
      const data = await evaluationsApi.list({ school_year_id: activeYearId ?? undefined });
      setEvaluations(data.map((e) => ({ ...e, grades: e.grades ?? [] })));
    } catch { setEvaluations([]); }
  }, [activeYearId]);

  const loadMissingHomeworks = useCallback(async () => {
    if (!selectedClassId || !activeYearId) { setMissingHomeworks({}); return; }
    const result: Record<number, MissingHomework[]> = {};
    for (const stu of classStudents) {
      try {
        const data = await homeworkApi.missing(selectedClassId, activeYearId, stu.id);
        if (data.length > 0) result[stu.id] = data;
      } catch { /* ignore */ }
    }
    setMissingHomeworks(result);
  }, [selectedClassId, activeYearId, classStudents]);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { if (classes.length > 0) loadAllStudents(); }, [classes, loadAllStudents]);
  useEffect(() => { loadClassStudents(); }, [loadClassStudents]);
  useEffect(() => { loadTrackings(); }, [loadTrackings]);
  useEffect(() => { loadEvaluations(); }, [loadEvaluations]);
  useEffect(() => { loadMissingHomeworks(); }, [loadMissingHomeworks]);

  useRefreshOnFocus(() => {
    loadTrackings();
    loadEvaluations();
    loadMissingHomeworks();
  });

  useEffect(() => {
    const discParam = searchParams.get('discipline');
    const taskParam = searchParams.get('task');
    if (discParam && taskParam) {
      setSelectedDiscipline(discParam);
      setSelectedClassId(null);
      setSelectedStudentId(null);
      setSelectedTaskTitle(taskParam);
      setView('discipline-task-detail');
      setSearchParams({}, { replace: true });
    } else if (discParam) {
      setSelectedDiscipline(discParam);
      setSelectedClassId(null);
      setSelectedStudentId(null);
      setSelectedTaskTitle(null);
      setView('discipline-tasks');
      setSearchParams({}, { replace: true });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // YP-93E1 : deep-link depuis une notification. Attend classes + élèves + suivis
  // (pas de délai fixe), vérifie la visibilité puis surligne la carte ciblée.
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');
  const deepLinkConsumedRef = useRef(false);

  useEffect(() => {
    if (!deepLinkActive || deepLinkConsumedRef.current) return;
    if (parsedRecordId.invalid) {
      setDeepLinkStatus('invalid');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    const classIdNum = initialLinkClassId ? Number(initialLinkClassId) : null;
    const studentIdNum = initialLinkStudentId ? Number(initialLinkStudentId) : null;
    if (classIdNum === null || !Number.isInteger(classIdNum)
      || (initialLinkStudentId !== null && (studentIdNum === null || !Number.isInteger(studentIdNum)))) {
      setDeepLinkStatus('invalid');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    if (classes.length === 0) return; // classes pas encore chargées
    const targetClass = classes.find((c) => c.id === classIdNum);
    if (!targetClass) {
      setDeepLinkStatus('revoked');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    if (selectedClassId !== classIdNum) {
      setSelectedClassId(classIdNum);
      setSelectedStudentId(null);
      setView('students');
      return;
    }
    if (allStudents.length === 0) return; // élèves pas encore chargés
    const targetStudent = allStudents.find((s) => s.id === studentIdNum)
      ?? (studentIdNum === null
        ? allStudents.find((s) => trackings.some((t) => t.id === parsedRecordId.id && t.student_id === s.id))
        : undefined);
    if (!targetStudent) {
      setDeepLinkStatus(initialLinkStudentId !== null ? 'revoked' : 'missing');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    if (selectedStudentId !== targetStudent.id) {
      setSelectedStudentId(targetStudent.id);
      setView('student-detail');
      return;
    }
    if (loading) return; // suivis pas terminés de charger
    deepLinkConsumedRef.current = true;
    if (trackings.some((t) => t.id === parsedRecordId.id)) {
      highlightRecordCard(parsedRecordId.id!);
    } else {
      setDeepLinkStatus('missing');
    }
    setSearchParams({}, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkActive, classes, allStudents, trackings, loading, selectedClassId, selectedStudentId]);

  // YP-69 : validation d'un devoir depuis les Suivis — met à jour le tracking du devoir
  // (même source de vérité que Devoirs → Suivi des devoirs), sans copie ni cache.
  async function markMissingDone(hw: MissingHomework) {
    if (!selectedClassId || !selectedStudentId || savingHwId !== null) return;
    setSavingHwId(hw.id);
    try {
      const weekHws = await homeworkApi.list({ class_id: selectedClassId, week_start: hw.week_start });
      const target = weekHws.find((h) => h.id === hw.id);
      if (target) {
        const newTracking = target.tracking.some((t) => t.student_id === selectedStudentId)
          ? target.tracking.map((t) => t.student_id === selectedStudentId ? { ...t, status: 'done' as const } : t)
          : [...target.tracking, { student_id: selectedStudentId, status: 'done' as const }];
        await homeworkApi.update(hw.id, { tracking: newTracking });
      }
      await loadMissingHomeworks();
    } catch { /* ignore */ }
    finally { setSavingHwId(null); }
  }

  function handleSelectClass(id: number) {
    setSelectedClassId(id);
    setSelectedStudentId(null);
    setSelectedTaskTitle(null);
    setSelectedDiscipline(null);
    setView('students');
  }

  function handleSelectStudent(id: number) {
    setSelectedStudentId(id);
    setView('student-detail');
  }

  function handleSelectTask(title: string) {
    setSelectedTaskTitle(title);
    setView(isDisciplineView ? 'discipline-task-detail' : 'task-detail');
  }

  function handleSelectDiscipline(disc: string) {
    setSelectedDiscipline(disc);
    setSelectedClassId(null);
    setSelectedStudentId(null);
    setSelectedTaskTitle(null);
    setView('discipline-tasks');
  }

  function openNewTracking(presets?: Partial<TrackingForm>) {
    setEditingTrk(null);
    setForm({ ...emptyForm(), class_id: selectedClassId, written_by: user ? `${user.firstname} ${user.lastname}`.trim() : '', ...presets });
    setCustomLabelEditing(false);
    setModalOpen(true);
  }

  function openEditTracking(trk: TrackingItem) {
    setEditingTrk(trk);
    setForm({
      mode: 'single',
      student_id: trk.student_id,
      student_ids: [],
      class_id: trk.class_id,
      title: trk.title,
      description: trk.description,
      tracking_date: trk.tracking_date,
      status: trk.status,
      custom_status_label: trk.custom_status_label,
      source: trk.source,
      source_homework_id: trk.source_homework_id,
      discipline: trk.discipline,
      custom_discipline: trk.custom_discipline,
      per_objectives: trk.per_objectives ?? [],
      operational_objectives: trk.operational_objectives ?? '',
      written_by: trk.written_by ?? '',
      present_people: (trk.present_people ?? '').split('\n').filter(Boolean),
      important_for_replacement: trk.important_for_replacement ?? false,
    });
    setCustomLabelEditing(trk.status === CUSTOM_STATUS_KEY);
    setModalOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const commonBody: TrackingCreateBody = {
        school_year_id: activeYearId ?? null,
        class_id: form.class_id,
        title: form.title,
        description: form.description,
        tracking_date: form.tracking_date,
        status: form.status,
        custom_status_label: form.status === CUSTOM_STATUS_KEY ? form.custom_status_label : '',
        source: form.source,
        source_homework_id: form.source_homework_id,
        discipline: form.discipline,
        custom_discipline: form.custom_discipline,
        per_objectives: form.per_objectives,
        operational_objectives: form.operational_objectives,
        written_by: form.written_by.trim(),
        present_people: form.present_people.join('\n'),
        important_for_replacement: form.important_for_replacement,
      };

      let savedIds: number[] = [];
      let action: 'created' | 'updated' = 'created';
      if (editingTrk) {
        const saved = await trackingApi.update(editingTrk.id, { ...commonBody, student_id: form.student_id });
        if (saved?.id) savedIds = [saved.id];
        action = 'updated';
      } else if (form.mode === 'multi' && form.student_ids.length > 0) {
        const saved = await trackingApi.create({ ...commonBody, student_ids: form.student_ids });
        savedIds = (Array.isArray(saved) ? saved : [saved]).map((t) => t?.id).filter((v): v is number => typeof v === 'number');
      } else if (form.mode === 'class' && form.class_id) {
        const saved = await trackingApi.create({ ...commonBody, student_ids: classStudents.map((s) => s.id) });
        savedIds = (Array.isArray(saved) ? saved : [saved]).map((t) => t?.id).filter((v): v is number => typeof v === 'number');
      } else if (form.mode === 'single' && form.student_id) {
        const saved = await trackingApi.create({ ...commonBody, student_id: form.student_id });
        if (saved && !Array.isArray(saved) && saved.id) savedIds = [saved.id];
      }
      setModalOpen(false);
      // YP-93F1 : offre de notification UNIQUEMENT après confirmation de la
      // sauvegarde, une entrée par enregistrement réellement créé/modifié.
      if (savedIds.length > 0) {
        setNotifyTargets(savedIds.map((id) => ({ record_id: id, class_id: form.class_id })));
        setNotifyAction(action);
        setNotifyIntention(newNotifyIntention());
      }
      await loadTrackings();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  async function handleDelete(id: number) {
    try {
      await trackingApi.delete(id);
      await loadTrackings();
    } catch { /* ignore */ }
  }

  async function handleStatusChange(trk: TrackingItem, newStatus: string) {
    try {
      await trackingApi.update(trk.id, {
        status: newStatus,
        custom_status_label: newStatus === CUSTOM_STATUS_KEY ? trk.custom_status_label : '',
      });
      await loadTrackings();
    } catch { /* ignore */ }
  }

  const selectedStudent = classStudents.find((s) => s.id === selectedStudentId) ?? allStudents.find((s) => s.id === selectedStudentId) ?? null;
  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const activeYear = schoolYears.find((y) => y.id === activeYearId) ?? null;

  const studentMap = useMemo(() => new Map(allStudents.map((s) => [s.id, s])), [allStudents]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const teamFilterOptionsList = useMemo(() => teamFilterOptions(classes), [classes]);

  const formClassTeam = useMemo(() => {
    if (!form.class_id) return [];
    const cls = classes.find((c) => c.id === form.class_id);
    return (cls?.team ?? []).map((m, i) => ({ id: i, label: m.name ? `${m.role} — ${m.name}` : m.role }));
  }, [form.class_id, classes]);

  // YP-33 P5 : cycle de la classe choisie (réutilisation de la logique Journal / Observations / Évaluations)
  const formClassCycle = form.class_id ? classes.find((c) => c.id === form.class_id)?.cycle ?? '' : '';

  function togglePresentPerson(label: string) {
    setForm((prev) => ({
      ...prev,
      present_people: prev.present_people.includes(label)
        ? prev.present_people.filter((p) => p !== label)
        : [...prev.present_people, label],
    }));
  }

  const filteredTrackings = useMemo(() => {
    let results = [...trackings];
    if (filterYearId !== '') results = results.filter((t) => t.school_year_id === filterYearId);
    if (filterStatus) results = results.filter((t) => t.status === filterStatus);
    if (filterDate) results = results.filter((t) => t.tracking_date === filterDate);
    if (filterSource) results = results.filter((t) => t.source === filterSource);
    if (filterDiscipline) {
      results = results.filter((t) => displayDiscipline(t.discipline, t.custom_discipline) === filterDiscipline);
    }
    if (filterTeamMember) results = results.filter((t) => matchesTeamFilter(filterTeamMember, t.written_by, t.present_people));
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      results = results.filter((t) => {
        const stu = studentMap.get(t.student_id);
        const cls = t.class_id ? classMap.get(t.class_id) : null;
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (stu && `${stu.firstname} ${stu.lastname}`.toLowerCase().includes(q)) ||
          (cls && cls.name.toLowerCase().includes(q))
        );
      });
    }
    const tq = titleSearch.trim().toLowerCase();
    if (tq) {
      results = results.filter((t) => t.title.toLowerCase().includes(tq));
    }
    return results.sort((a, b) => {
      const dateCmp = b.tracking_date.localeCompare(a.tracking_date);
      if (dateCmp !== 0) return dateCmp;
      return (b.id - a.id);
    });
  }, [trackings, filterYearId, filterStatus, filterDate, filterSource, filterDiscipline, filterTeamMember, searchQuery, titleSearch, studentMap, classMap]);

  const studentTrackings = useMemo(() => {
    if (!selectedStudentId) return [];
    return filteredTrackings.filter((t) => t.student_id === selectedStudentId);
  }, [filteredTrackings, selectedStudentId]);

  const classTrackings = useMemo(() => {
    if (!selectedClassId) return [];
    const classStudentIds = new Set(classStudents.map((s) => s.id));
    return filteredTrackings.filter((t) => classStudentIds.has(t.student_id));
  }, [filteredTrackings, selectedClassId, classStudents]);

  const autoMissingForStudent = useMemo(() => {
    if (!selectedStudentId) return [];
    return missingHomeworks[selectedStudentId] ?? [];
  }, [missingHomeworks, selectedStudentId]);

  const studentEvaluations = useMemo(() => {
    if (!selectedStudentId || !selectedClassId) return [];
    return evaluations.filter((e) => e.class_id === selectedClassId && (e.grades ?? []).some((g) => g.student_id === selectedStudentId));
  }, [evaluations, selectedStudentId, selectedClassId]);

  // YP-45 : compensations actives de l'élève, indexées par évaluation (lecture seule)
  useEffect(() => {
    if (!selectedStudentId) { setStudentCompensations({}); return; }
    let cancelled = false;
    compensationsApi.list({ student_id: selectedStudentId }).then((data) => {
      if (cancelled) return;
      const map: Record<number, CompensationItem[]> = {};
      for (const c of data) {
        if (!hasActiveMeasures(c)) continue;
        if (!map[c.evaluation_id]) map[c.evaluation_id] = [];
        map[c.evaluation_id].push(c);
      }
      setStudentCompensations(map);
    }).catch(() => { if (!cancelled) setStudentCompensations({}); });
    return () => { cancelled = true; };
  }, [selectedStudentId]);

  const studentGradeSummary = useMemo(() => {
    if (!selectedStudentId) return { byDiscipline: {} as Record<string, { title: string; date: string; score: number; coef: number; status?: string; adapted?: boolean; evaluationId: number }[]>, overall: null as number | null };
    const byDiscipline: Record<string, { title: string; date: string; score: number; coef: number; status?: string; adapted?: boolean; evaluationId: number }[]> = {};
    let totalSum = 0;
    let totalWeight = 0;
    for (const ev of studentEvaluations) {
      const disc = displayDiscipline(ev.discipline, ev.custom_discipline);
      const grade = ev.grades.find((g) => g.student_id === selectedStudentId);
      if (!grade) continue;
      if (!byDiscipline[disc]) byDiscipline[disc] = [];
      byDiscipline[disc].push({ title: ev.title, date: ev.evaluation_date, score: grade.score, coef: ev.coefficient, status: grade.status, adapted: grade.adapted, evaluationId: ev.id });
      if (!gradeHasScore(grade.status)) continue; // YP-52 : hors moyennes
      totalSum += grade.score * ev.coefficient;
      totalWeight += ev.coefficient;
    }
    const overall = totalWeight > 0 ? Math.round((totalSum / totalWeight) * 2) / 2 : null;
    return { byDiscipline, overall };
  }, [studentEvaluations, selectedStudentId]);

  const tableData = useMemo(() => {
    if (!selectedClassId) return { titles: [] as string[], rows: [] as { student: StudentItem; statuses: (string | null)[] }[] };
    const classStudentIds = new Set(classStudents.map((s) => s.id));
    const classTrks = filteredTrackings.filter((t) => classStudentIds.has(t.student_id));
    const titles = Array.from(new Set(classTrks.map((t) => t.title).filter(Boolean)));
    const rows = classStudents.map((stu) => {
      const statuses = titles.map((title) => {
        const trk = classTrks.find((t) => t.student_id === stu.id && t.title === title);
        return trk ? trk.status : null;
      });
      return { student: stu, statuses };
    });
    return { titles, rows };
  }, [filteredTrackings, selectedClassId, classStudents]);

  const taskGroups = useMemo(() => {
    const classStudentIds = new Set(classStudents.map((s) => s.id));
    const classTrks = filteredTrackings.filter((t) => classStudentIds.has(t.student_id) || (selectedClassId && t.class_id === selectedClassId));
    const groups: Record<string, TrackingItem[]> = {};
    for (const t of classTrks) {
      const key = t.title || 'Sans titre';
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    }
    return Object.entries(groups).map(([title, trks]) => ({ title, trackings: trks })) as TaskGroup[];
  }, [filteredTrackings, selectedClassId, classStudents]);

  const selectedTaskTrackings = useMemo(() => {
    if (!selectedTaskTitle) return [];
    return taskGroups.find((g) => g.title === selectedTaskTitle)?.trackings ?? [];
  }, [taskGroups, selectedTaskTitle]);

  const selectedTaskStats = useMemo(() => {
    const trks = selectedTaskTrackings;
    return {
      total: trks.length,
      done: trks.filter((t) => t.status === 'done').length,
      toCorrect: trks.filter((t) => t.status === 'to_correct').length,
      notSubmitted: trks.filter((t) => t.status === 'not_submitted').length,
      notStarted: trks.filter((t) => t.status === 'not_started').length,
    };
  }, [selectedTaskTrackings]);

  const disciplineTaskGroups = useMemo(() => {
    if (!selectedDiscipline) return [] as TaskGroup[];
    const discTrks = filteredTrackings.filter(
      (t) => displayDiscipline(t.discipline, t.custom_discipline) === selectedDiscipline
    );
    const groups: Record<string, TrackingItem[]> = {};
    for (const t of discTrks) {
      const key = t.title || 'Sans titre';
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    }
    return Object.entries(groups).map(([title, trks]) => ({ title, trackings: trks })) as TaskGroup[];
  }, [filteredTrackings, selectedDiscipline]);

  const selectedDisciplineTaskTrackings = useMemo(() => {
    if (!selectedTaskTitle) return [];
    return disciplineTaskGroups.find((g) => g.title === selectedTaskTitle)?.trackings ?? [];
  }, [disciplineTaskGroups, selectedTaskTitle]);

  const selectedDisciplineTaskStats = useMemo(() => {
    const trks = selectedDisciplineTaskTrackings;
    return {
      total: trks.length,
      done: trks.filter((t) => t.status === 'done').length,
      toCorrect: trks.filter((t) => t.status === 'to_correct').length,
      notSubmitted: trks.filter((t) => t.status === 'not_submitted').length,
      notStarted: trks.filter((t) => t.status === 'not_started').length,
    };
  }, [selectedDisciplineTaskTrackings]);

  const disciplinesWithCount = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of filteredTrackings) {
      const disc = displayDiscipline(t.discipline, t.custom_discipline);
      if (disc) {
        counts[disc] = (counts[disc] ?? 0) + 1;
      }
    }
    return DEFAULT_DISCIPLINES.filter((d) => counts[d] > 0).map((d) => ({ name: d, count: counts[d] }));
  }, [filteredTrackings]);

  function updateForm<K extends keyof TrackingForm>(key: K, value: TrackingForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleStudentSelection(id: number) {
    setForm((prev) => ({
      ...prev,
      student_ids: prev.student_ids.includes(id)
        ? prev.student_ids.filter((sid) => sid !== id)
        : [...prev.student_ids, id],
    }));
  }

  async function fetchMissingForStudent(studentId: number, classId: number | null): Promise<MissingHomework[]> {
    if (!classId || !activeYearId) return [];
    try {
      return await homeworkApi.missing(classId, activeYearId, studentId);
    } catch { return []; }
  }

  async function fetchMissingForClass(classId: number): Promise<Record<number, MissingHomework[]>> {
    const result: Record<number, MissingHomework[]> = {};
    try {
      const students = await studentsApi.list(classId);
      for (const stu of students) {
        const missing = await fetchMissingForStudent(stu.id, classId);
        if (missing.length > 0) result[stu.id] = missing;
      }
    } catch { /* ignore */ }
    return result;
  }

  function buildMissingHtml(studentName: string, missing: MissingHomework[]): string {
    if (missing.length === 0) return '';
    const rows = missing.map((hw) => {
      const disc = displayDiscipline(hw.discipline, hw.custom_discipline);
      return `<div class="missing-item">
        <div class="missing-disc">${disc}</div>
        <div class="missing-content">${(hw.content || '').replace(/</g, '&lt;')}</div>
        <div class="missing-week">Semaine du ${hw.week_start}</div>
        <div class="missing-status"><span class="badge not_submitted">Non rendu</span></div>
      </div>`;
    }).join('');
    return `<div class="missing-student"><div class="missing-student-name">${studentName.replace(/</g, '&lt;')}</div>${rows}</div>`;
  }

  async function exportPdf(trkList: TrackingItem[], title: string, includeMissing: boolean, studentId?: number) {
    const w = window.open('', '_blank');
    if (!w) return;

    const rows = trkList.map((t) => {
      const stu = studentMap.get(t.student_id);
      const cls = t.class_id ? classMap.get(t.class_id) : null;
      const si = statusInfo(t.status, t.custom_status_label);
      const disc = displayDiscipline(t.discipline, t.custom_discipline);
      const perCodes = (t.per_objectives ?? []).join(', ');
      return `<tr>
        <td>${stu ? `${stu.firstname} ${stu.lastname}` : '—'}</td>
        <td>${cls?.name ?? '—'}</td>
        <td>${t.title || '—'}</td>
        <td>${disc || '—'}</td>
        <td>${t.tracking_date}</td>
        <td><span class="badge ${t.status}">${si.label}</span></td>
        <td>${perCodes || '—'}</td>
        <td>${(t.description || '').replace(/</g, '&lt;')}</td>
      </tr>`;
    }).join('');

    let missingSection = '';
    if (includeMissing) {
      if (studentId) {
        const stu = studentMap.get(studentId);
        const stuName = stu ? `${stu.firstname} ${stu.lastname}` : 'Élève';
        const stuClassId = stu?.class_id ?? null;
        const missing = await fetchMissingForStudent(studentId, stuClassId);
        if (missing.length > 0) {
          missingSection = `<div class="missing-section"><h2>DEVOIRS NON RENDUS</h2>${buildMissingHtml(stuName, missing)}</div>`;
        }
      } else if (selectedClassId) {
        const allMissing = await fetchMissingForClass(selectedClassId);
        let allMissingHtml = '';
        let totalCount = 0;
        for (const [sid, missing] of Object.entries(allMissing)) {
          if (missing.length > 0) {
            const stu = studentMap.get(Number(sid));
            const stuName = stu ? `${stu.firstname} ${stu.lastname}` : 'Élève';
            allMissingHtml += buildMissingHtml(stuName, missing);
            totalCount += missing.length;
          }
        }
        if (totalCount > 0) {
          missingSection = `<div class="missing-section"><h2>DEVOIRS NON RENDUS</h2>${allMissingHtml}</div>`;
        }
      }
    }

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><title>${title}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Poppins',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;padding:32px}
.header{border-bottom:2px solid #2563eb;padding-bottom:16px;margin-bottom:24px}
.header h1{font-size:22px;color:#2563eb;margin-bottom:4px}
.header .meta{font-size:13px;color:#64748b}
table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:24px}
th{background:#f1f5f9;padding:8px 10px;text-align:left;font-weight:600;color:#475569;border-bottom:2px solid #e2e8f0}
td{padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;line-height:1.5}
.badge{display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600}
.badge.done{background:#dcfce7;color:#15803d}
.badge.to_correct{background:#fef9c3;color:#a16207}
.badge.not_started{background:#f1f5f9;color:#475569}
.badge.not_submitted{background:#fee2e2;color:#b91c1c}
.badge.custom{background:#e0e7ff;color:#4338ca}
.missing-section{margin-top:32px;page-break-inside:avoid}
.missing-section h2{font-size:16px;font-weight:700;color:#b91c1c;border-bottom:2px solid #b91c1c;padding-bottom:8px;margin-bottom:16px}
.missing-student{margin-bottom:16px}
.missing-student-name{font-size:13px;font-weight:600;color:#1e293b;margin-bottom:8px;padding-bottom:4px;border-bottom:1px solid #e2e8f0}
.missing-item{display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:8px;padding:8px 12px;background:#fef2f2;border-radius:6px;margin-bottom:6px;align-items:center}
.missing-disc{font-size:13px;font-weight:600;color:#1e293b}
.missing-content{font-size:12px;color:#475569}
.missing-week{font-size:12px;color:#64748b}
.missing-status{font-size:11px}
@media print{body{padding:16px}${PDF_PAGE_MARGIN_BOTTOM}}
${PDF_PRINT_FOOTER_CSS}
</style>
</head><body>
<img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px">
<div class="header"><h1>Suivi / Tâche — ${title}</h1><div class="meta">${activeYear?.name ?? ''} · ${new Date().toLocaleDateString('fr-FR')} · ${trkList.length} suivi(s)</div></div>
<table><thead><tr><th>Élève</th><th>Classe</th><th>Tâche</th><th>Discipline</th><th>Date</th><th>Statut</th><th>Objectifs PER</th><th>Description</th></tr></thead><tbody>${rows}</tbody></table>
${missingSection}
${pdfPrintFooterHtml()}
</body></html>`;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  function exportStudent() {
    if (!selectedStudentId) return;
    exportPdf(studentTrackings, selectedStudent ? `${selectedStudent.firstname} ${selectedStudent.lastname}` : 'Élève', includeMissingInPdf, selectedStudentId);
  }

  function exportClass() {
    if (!selectedClassId) return;
    exportPdf(classTrackings, selectedClass?.name ?? 'Classe', includeMissingInPdf);
  }

  function exportTask() {
    if (!selectedTaskTitle) return;
    const trks = view.startsWith('discipline') ? selectedDisciplineTaskTrackings : selectedTaskTrackings;
    exportPdf(trks, selectedTaskTitle, false);
  }

  const filtersActive = filterYearId !== '' || filterStatus || filterDate || filterSource || filterDiscipline || filterTeamMember || searchQuery || titleSearch;

  function resetFilters() {
    setFilterYearId(''); setFilterStatus(''); setFilterDate(''); setFilterSource(''); setFilterDiscipline(''); setFilterTeamMember(''); setSearchQuery(''); setTitleSearch('');
  }

  const allStatusOptions = [...STATUS_OPTIONS, { value: CUSTOM_STATUS_KEY, label: 'Statut personnalisé', icon: Wand2, color: 'text-indigo-700', bgColor: 'bg-indigo-50', borderColor: 'border-indigo-300' }];

  function renderStatusBadge(status: string, customLabel: string, size: 'sm' | 'md' = 'sm') {
    const si = statusInfo(status, customLabel);
    const Icon = si.icon;
    const padding = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs';
    return (
      <span className={`inline-flex items-center gap-1 rounded ${padding} font-medium ${si.bgColor} ${si.color} ${si.borderColor} border`}>
        <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        {si.label}
      </span>
    );
  }

  const canSave = (() => {
    if (editingTrk) return form.student_id > 0 && !!form.tracking_date;
    if (form.mode === 'single') return form.student_id > 0 && !!form.tracking_date;
    if (form.mode === 'multi') return form.student_ids.length > 0 && !!form.tracking_date;
    if (form.mode === 'class') return !!form.class_id && classStudents.length > 0 && !!form.tracking_date;
    return false;
  })();

  function showTaskView() {
    setSelectedStudentId(null);
    setSelectedTaskTitle(null);
    setView('tasks');
  }

  function showDisciplines() {
    setSelectedClassId(null);
    setSelectedStudentId(null);
    setSelectedTaskTitle(null);
    setSelectedDiscipline(null);
    setView('disciplines');
  }

  function showClasses() {
    setSelectedClassId(null);
    setSelectedStudentId(null);
    setSelectedTaskTitle(null);
    setSelectedDiscipline(null);
    setView('classes');
  }

  function renderTaskCard(group: TaskGroup, onClick: () => void) {
    const done = group.trackings.filter((t) => t.status === 'done').length;
    const toCorrect = group.trackings.filter((t) => t.status === 'to_correct').length;
    const notSubmitted = group.trackings.filter((t) => t.status === 'not_submitted').length;
    const notStarted = group.trackings.filter((t) => t.status === 'not_started').length;
    const disc = group.trackings[0] ? displayDiscipline(group.trackings[0].discipline, group.trackings[0].custom_discipline) : '';
    const date = group.trackings[0]?.tracking_date ?? '';
    return (
      <button
        key={group.title}
        onClick={onClick}
        className="group w-full rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-primary-300 hover:shadow-md"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 flex-shrink-0">
              <Layers className="h-5 w-5 text-primary-600" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 truncate">{group.title}</h3>
              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                {disc && <span>{disc}</span>}
                {date && <span>· {date}</span>}
                <span>· {group.trackings.length} élève(s)</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="flex items-center gap-1.5">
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
            </div>
            <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-primary-500" />
          </div>
        </div>
      </button>
    );
  }

  function renderTaskDetailHeader(taskTitle: string, stats: { total: number; done: number; toCorrect: number; notSubmitted: number; notStarted: number }) {
    return (
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary-50">
            <Layers className="h-7 w-7 text-primary-600" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-slate-900">{taskTitle}</h2>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded px-2 py-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> {stats.done} terminé(s)
              </span>
              {stats.toCorrect > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-yellow-700 bg-yellow-50 border border-yellow-200 rounded px-2 py-1">
                  <AlertCircle className="h-3.5 w-3.5" /> {stats.toCorrect} à corriger
                </span>
              )}
              {stats.notSubmitted > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-danger-700 bg-danger-50 border border-danger-200 rounded px-2 py-1">
                  <XCircle className="h-3.5 w-3.5" /> {stats.notSubmitted} non remis
                </span>
              )}
              {stats.notStarted > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded px-2 py-1">
                  <Circle className="h-3.5 w-3.5" /> {stats.notStarted} pas commencé
                </span>
              )}
              <span className="text-xs text-slate-400 ml-auto">{stats.total} élève(s)</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderStudentTrackingCard(trk: TrackingItem) {
    const stu = studentMap.get(trk.student_id);
    return (
      <div key={trk.id} data-record-id={trk.id} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <StudentAvatar student={stu ?? null} size="md" />
            <div>
              <div className="text-sm font-semibold text-slate-800">{stu ? `${stu.firstname} ${stu.lastname}` : 'Élève inconnu'}</div>
              <div className="text-xs text-slate-400">{trk.tracking_date}</div>
            </div>
          </div>
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
            <button onClick={() => openEditTracking(trk)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier">
              <Pencil className="h-4 w-4" />
            </button>
            <button onClick={() => handleDelete(trk.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition" title="Supprimer">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {allStatusOptions.map((opt) => {
            const Icon = opt.icon;
            const isActive = trk.status === opt.value;
            return (
              <button
                key={opt.value}
                onClick={() => handleStatusChange(trk, opt.value)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition ${
                  isActive ? `${opt.bgColor} ${opt.color} ${opt.borderColor}` : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.value === CUSTOM_STATUS_KEY ? (trk.custom_status_label || 'Personnalisé') : opt.label}
              </button>
            );
          })}
        </div>
        {trk.description && (
          <p className="text-sm text-slate-700 whitespace-pre-wrap mt-2">{trk.description}</p>
        )}
        {(trk.written_by || trk.present_people) && (
          <div className="mt-2 space-y-0.5 text-xs text-slate-500">
            {trk.written_by && <p>Rédigé par {trk.written_by}</p>}
            {trk.present_people && <p>Présents : {trk.present_people.split('\n').join(', ')}</p>}
          </div>
        )}
        {trk.per_objectives && trk.per_objectives.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="text-xs text-slate-400">Objectifs PER :</span>
            {trk.per_objectives.map((code) => (
              <span key={code} className="inline-block rounded bg-primary-50 px-1.5 py-0.5 text-[10px] text-primary-700">{code}</span>
            ))}
          </div>
        )}
      </div>
    );
  }

  const isDisciplineView = view === 'disciplines' || view === 'discipline-tasks' || view === 'discipline-task-detail';
  const isClassView = view === 'classes' || view === 'students' || view === 'student-detail' || view === 'tasks' || view === 'task-detail';

  return (
    <AppLayout
      title="Suivis"
      subtitle="Suivez les tâches, projets et devoirs des élèves par classe et par année scolaire"
      actions={
        <button
          onClick={() => openNewTracking()}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" />
          Nouveau suivi
        </button>
      }
    >
      <div className="flex gap-6">
        {/* Sidebar navigation */}
        <div className="w-56 flex-shrink-0 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <button
                onClick={showClasses}
                className={`flex items-center gap-2 text-sm font-semibold transition ${isClassView ? 'text-primary-700' : 'text-slate-700 hover:text-primary-600'}`}
              >
                <BookOpen className="h-4 w-4" />
                Classes
              </button>
            </div>
            <div className="space-y-1">
              {classes.length === 0 ? (
                <p className="text-xs text-slate-400 px-2 py-1">Aucune classe</p>
              ) : (
                classes.map((cls) => {
                  const clsStuIds = new Set(allStudents.filter((s) => s.class_id === cls.id).map((s) => s.id));
                  const clsTrkCount = filteredTrackings.filter((t) => clsStuIds.has(t.student_id)).length;
                  return (
                    <button
                      key={cls.id}
                      onClick={() => handleSelectClass(cls.id)}
                      className={`flex items-center justify-between w-full rounded-lg px-2.5 py-2 text-sm transition ${
                        selectedClassId === cls.id ? 'bg-primary-50 text-primary-700 font-medium' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span>{cls.name}</span>
                      <span className={`text-xs ${selectedClassId === cls.id ? 'text-primary-400' : 'text-slate-300'}`}>{clsTrkCount}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <button
                onClick={showDisciplines}
                className={`flex items-center gap-2 text-sm font-semibold transition ${isDisciplineView ? 'text-primary-700' : 'text-slate-700 hover:text-primary-600'}`}
              >
                <Folder className="h-4 w-4" />
                Disciplines
              </button>
            </div>
            <div className="space-y-1">
              {disciplinesWithCount.length === 0 ? (
                <p className="text-xs text-slate-400 px-2 py-1">Aucune discipline</p>
              ) : (
                disciplinesWithCount.map((d) => (
                  <button
                    key={d.name}
                    onClick={() => handleSelectDiscipline(d.name)}
                    className={`flex items-center justify-between w-full rounded-lg px-2.5 py-2 text-sm transition ${
                      selectedDiscipline === d.name ? 'bg-primary-50 text-primary-700 font-medium' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{d.name}</span>
                    <span className={`text-xs flex-shrink-0 ml-2 ${selectedDiscipline === d.name ? 'text-primary-400' : 'text-slate-300'}`}>{d.count}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          {/* YP-93F1 : notification volontaire des collègues après sauvegarde */}
      {notifyTargets.length > 0 && notifyIntention && (
        <NotifyColleaguesButton
          module="tracking"
          targets={notifyTargets}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTargets([])}
        />
      )}

      {/* Breadcrumb */}
          <DeepLinkBanner status={deepLinkStatus} />
          <div className="mb-4 flex items-center gap-1.5 text-sm">
            <button
              onClick={showClasses}
              className={`font-medium transition ${isClassView && view === 'classes' ? 'text-primary-700' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Classes
            </button>
            {isClassView && view !== 'classes' && (
              <>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <button
                  onClick={() => { setView('students'); setSelectedStudentId(null); setSelectedTaskTitle(null); }}
                  className={`font-medium transition ${view === 'students' ? 'text-primary-700' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  {selectedClass?.name ?? 'Classe'}
                </button>
              </>
            )}
            {view === 'student-detail' && selectedStudent && (
              <>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <span className="font-medium text-primary-700">{selectedStudent.firstname} {selectedStudent.lastname}</span>
              </>
            )}
            {view === 'tasks' && (
              <>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <span className="font-medium text-primary-700">Vue par tâche</span>
              </>
            )}
            {view === 'task-detail' && selectedTaskTitle && (
              <>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <button onClick={() => setView('tasks')} className="font-medium text-slate-500 hover:text-slate-700">Vue par tâche</button>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <span className="font-medium text-primary-700">{selectedTaskTitle}</span>
              </>
            )}
            {isDisciplineView && (
              <>
                <button
                  onClick={showDisciplines}
                  className={`font-medium transition ${view === 'disciplines' ? 'text-primary-700' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Disciplines
                </button>
                {view === 'discipline-tasks' && selectedDiscipline && (
                  <>
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                    <span className="font-medium text-primary-700">{selectedDiscipline}</span>
                  </>
                )}
                {view === 'discipline-task-detail' && selectedDiscipline && (
                  <>
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                    <button onClick={() => setView('discipline-tasks')} className="font-medium text-slate-500 hover:text-slate-700">{selectedDiscipline}</button>
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                    <span className="font-medium text-primary-700">{selectedTaskTitle}</span>
                  </>
                )}
              </>
            )}
          </div>

          {/* Filters bar */}
          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Search className="h-4 w-4 text-slate-400" />
              <span className="text-sm font-semibold text-slate-700">Filtres</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un élève, une classe, une description..."
                className="ml-2 flex-1 max-w-xs rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
              <input
                type="text"
                value={titleSearch}
                onChange={(e) => setTitleSearch(e.target.value)}
                placeholder="Rechercher par titre..."
                className="flex-1 max-w-xs rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
              {filtersActive && (
                <button onClick={resetFilters} className="ml-auto rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50 transition">
                  Réinitialiser
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              <div>
                <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Année</label>
                <select value={filterYearId} onChange={(e) => setFilterYearId(e.target.value === '' ? '' : parseInt(e.target.value, 10))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                  <option value="">Toutes</option>
                  {schoolYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Statut</label>
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                  <option value="">Tous</option>
                  {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  <option value={CUSTOM_STATUS_KEY}>Statut personnalisé</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Source</label>
                <select value={filterSource} onChange={(e) => setFilterSource(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                  <option value="">Tous</option>
                  <option value="manual">Suivis</option>
                  <option value="homework">Devoirs</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Discipline</label>
                <select value={filterDiscipline} onChange={(e) => setFilterDiscipline(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                  <option value="">Toutes</option>
                  {DEFAULT_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Date</label>
                <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Afficher uniquement</label>
                <select value={filterTeamMember} onChange={(e) => setFilterTeamMember(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                  <option value="">Tous</option>
                  {teamFilterOptionsList.map((opt) => <option key={opt.value} value={opt.value}>{opt.value}</option>)}
                </select>
              </div>
              <div className="flex items-end gap-2">
                {(view === 'student-detail') && (
                  <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-0.5">
                    <button
                      onClick={() => setDisplayMode('list')}
                      className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition ${displayMode === 'list' ? 'bg-primary-100 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                      <ListIcon className="h-3.5 w-3.5" /> Liste
                    </button>
                    <button
                      onClick={() => setDisplayMode('table')}
                      className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition ${displayMode === 'table' ? 'bg-primary-100 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                      <TableIcon className="h-3.5 w-3.5" /> Tableau
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* View toggle: Students vs Tasks (class view) */}
            {selectedClassId && (view === 'students' || view === 'tasks' || view === 'student-detail' || view === 'task-detail') && (
              <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs font-medium text-slate-500">Vue :</span>
                <button
                  onClick={() => { setView('students'); setSelectedStudentId(null); setSelectedTaskTitle(null); }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
                    view === 'students' || view === 'student-detail' ? 'bg-primary-50 text-primary-700 border-primary-300' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" /> Par élève
                </button>
                <button
                  onClick={showTaskView}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
                    view === 'tasks' || view === 'task-detail' ? 'bg-primary-50 text-primary-700 border-primary-300' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" /> Par tâche
                </button>
              </div>
            )}

            {/* Export buttons */}
            <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 flex-wrap">
              <span className="text-xs font-medium text-slate-500 mr-1">Export PDF :</span>
              <button onClick={exportStudent} disabled={!selectedStudentId} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40">
                <FileDown className="h-3.5 w-3.5" /> Élève
              </button>
              <button onClick={exportClass} disabled={!selectedClassId} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40">
                <FileDown className="h-3.5 w-3.5" /> Classe
              </button>
              <button onClick={exportTask} disabled={!selectedTaskTitle} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40">
                <FileDown className="h-3.5 w-3.5" /> Tâche
              </button>

              {(selectedStudentId || selectedClassId) && (
                <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeMissingInPdf}
                    onChange={(e) => setIncludeMissingInPdf(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                  />
                  Inclure les devoirs non rendus
                </label>
              )}
            </div>
          </div>

          {/* Content: Classes selection */}
          {view === 'classes' && (
            <div>
              <p className="text-sm text-slate-500 mb-4">Sélectionnez une classe dans la barre latérale, ou cliquez sur une classe ci-dessous :</p>
              {classes.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                    <BookOpen className="h-7 w-7 text-slate-400" />
                  </div>
                  <p className="mt-4 text-sm font-medium text-slate-600">Aucune classe</p>
                  <p className="mt-1 text-sm text-slate-400">Créez d'abord une classe dans le module Classes</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {classes.map((cls) => {
                    const clsStuIds = new Set(allStudents.filter((s) => s.class_id === cls.id).map((s) => s.id));
                    const clsTrkCount = filteredTrackings.filter((t) => clsStuIds.has(t.student_id)).length;
                    return (
                      <button
                        key={cls.id}
                        onClick={() => handleSelectClass(cls.id)}
                        className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-primary-300 hover:shadow-md"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50">
                            <BookOpen className="h-5 w-5 text-primary-600" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">{(cls as any).shared && <span>👥</span>}{cls.name}</h3>
                            <p className="text-sm text-slate-500">{cls.level}</p>
                          </div>
                          <div className="ml-auto flex items-center gap-2">
                            <span className="text-xs text-slate-400">{clsTrkCount} suivi(s)</span>
                            <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-primary-500" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Content: Disciplines overview */}
          {view === 'disciplines' && (
            <div>
              <p className="text-sm text-slate-500 mb-4">Sélectionnez une discipline dans la barre latérale, ou cliquez sur une discipline ci-dessous :</p>
              {disciplinesWithCount.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                    <Folder className="h-7 w-7 text-slate-400" />
                  </div>
                  <p className="mt-4 text-sm font-medium text-slate-600">Aucune discipline avec des suivis</p>
                  <p className="mt-1 text-sm text-slate-400">Créez un suivi avec une discipline pour le voir apparaître ici</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {disciplinesWithCount.map((d) => (
                    <button
                      key={d.name}
                      onClick={() => handleSelectDiscipline(d.name)}
                      className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-primary-300 hover:shadow-md"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50">
                          <Folder className="h-5 w-5 text-primary-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-slate-900">{d.name}</h3>
                          <p className="text-sm text-slate-500">{d.count} suivi(s)</p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-300 ml-auto transition group-hover:text-primary-500" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Content: Discipline tasks */}
          {view === 'discipline-tasks' && selectedDiscipline && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={showDisciplines} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
                  <ArrowLeft className="h-4 w-4" /> Toutes les disciplines
                </button>
                <span className="text-sm text-slate-400">{selectedDiscipline}</span>
                <span className="ml-auto text-sm font-medium text-slate-600">{disciplineTaskGroups.length} tâche(s)</span>
              </div>

              {disciplineTaskGroups.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                    <Layers className="h-7 w-7 text-slate-400" />
                  </div>
                  <p className="mt-4 text-sm font-medium text-slate-600">Aucune tâche pour {selectedDiscipline}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {disciplineTaskGroups.map((group) => renderTaskCard(group, () => {
                    setSelectedTaskTitle(group.title);
                    setView('discipline-task-detail');
                  }))}
                </div>
              )}
            </div>
          )}

          {/* Content: Discipline task detail */}
          {view === 'discipline-task-detail' && selectedTaskTitle && selectedDiscipline && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={() => { setView('discipline-tasks'); setSelectedTaskTitle(null); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
                  <ArrowLeft className="h-4 w-4" /> {selectedDiscipline}
                </button>
              </div>
              {renderTaskDetailHeader(selectedTaskTitle, selectedDisciplineTaskStats)}
              <div className="space-y-3">
                {selectedDisciplineTaskTrackings.map((trk) => renderStudentTrackingCard(trk))}
              </div>
            </div>
          )}

          {/* Content: Students list */}
          {view === 'students' && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={() => { setView('classes'); setSelectedClassId(null); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
                  <ArrowLeft className="h-4 w-4" /> Retour aux classes
                </button>
                <span className="text-sm text-slate-400">{selectedClass?.name} — {selectedClass?.level}</span>
                <span className="ml-auto text-sm font-medium text-slate-600">{classTrackings.length} suivi(s)</span>
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-0.5">
                  <button
                    onClick={() => setDisplayMode('list')}
                    className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition ${displayMode === 'list' ? 'bg-primary-100 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
                  >
                    <ListIcon className="h-3.5 w-3.5" /> Liste
                  </button>
                  <button
                    onClick={() => setDisplayMode('table')}
                    className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition ${displayMode === 'table' ? 'bg-primary-100 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
                  >
                    <TableIcon className="h-3.5 w-3.5" /> Tableau
                  </button>
                </div>
              </div>

              {displayMode === 'list' ? (
                <>
                  {classStudents.length === 0 ? (
                    <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                        <Users className="h-7 w-7 text-slate-400" />
                      </div>
                      <p className="mt-4 text-sm font-medium text-slate-600">Aucun élève dans cette classe</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {classStudents.map((s) => {
                        const sTrk = classTrackings.filter((t) => t.student_id === s.id);
                        const sMissing = missingHomeworks[s.id]?.length ?? 0;
                        return (
                          <button
                            key={s.id}
                            onClick={() => handleSelectStudent(s.id)}
                            className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-primary-300 hover:shadow-md"
                          >
                            <div className="flex items-center gap-3">
                              <StudentAvatar student={s} size="md" />
                              <div>
                                <h3 className="font-semibold text-slate-900">{s.firstname} {s.lastname}</h3>
                                <p className="text-xs text-slate-400">{sTrk.length} suivi(s){sMissing > 0 && ` · ${sMissing} non rendu(s)`}</p>
                              </div>
                              <ChevronRight className="h-4 w-4 text-slate-300 ml-auto transition group-hover:text-primary-500" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                  {tableData.titles.length === 0 ? (
                    <div className="py-16 text-center">
                      <TableIcon className="h-10 w-10 text-slate-300 mx-auto" />
                      <p className="mt-3 text-sm text-slate-500">Aucune tâche à afficher dans le tableau</p>
                    </div>
                  ) : (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b-2 border-slate-200 bg-slate-50">
                          <th className="px-4 py-3 text-left font-semibold text-slate-700 sticky left-0 bg-slate-50">Élève</th>
                          {tableData.titles.map((title) => (
                            <th key={title} className="px-4 py-3 text-left font-semibold text-slate-700 min-w-[120px]">{title}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tableData.rows.map(({ student, statuses }) => (
                          <tr key={student.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                            <td className="px-4 py-3 font-medium text-slate-800 sticky left-0 bg-white">{student.firstname} {student.lastname}</td>
                            {statuses.map((status, idx) => (
                              <td key={idx} className="px-4 py-3">
                                {status ? (
                                  renderStatusBadge(status, trackings.find((t) => t.student_id === student.id && t.title === tableData.titles[idx])?.custom_status_label ?? '')
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Content: Tasks view (class) */}
          {view === 'tasks' && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={() => { setView('classes'); setSelectedClassId(null); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
                  <ArrowLeft className="h-4 w-4" /> Retour aux classes
                </button>
                <span className="text-sm text-slate-400">{selectedClass?.name} — Vue par tâche</span>
                <span className="ml-auto text-sm font-medium text-slate-600">{taskGroups.length} tâche(s) · {classTrackings.length} suivi(s)</span>
              </div>
              {taskGroups.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                    <Layers className="h-7 w-7 text-slate-400" />
                  </div>
                  <p className="mt-4 text-sm font-medium text-slate-600">Aucune tâche</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {taskGroups.map((group) => renderTaskCard(group, () => handleSelectTask(group.title)))}
                </div>
              )}
            </div>
          )}

          {/* Content: Task detail (class) */}
          {view === 'task-detail' && selectedTaskTitle && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={() => setView('tasks')} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
                  <ArrowLeft className="h-4 w-4" /> Retour aux tâches
                </button>
                <span className="text-sm text-slate-400">{selectedClass?.name}</span>
              </div>
              {renderTaskDetailHeader(selectedTaskTitle, selectedTaskStats)}
              <div className="space-y-3">
                {selectedTaskTrackings.map((trk) => renderStudentTrackingCard(trk))}
              </div>
            </div>
          )}

          {/* Content: Student detail */}
          {view === 'student-detail' && selectedStudent && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={() => { setView('students'); setSelectedStudentId(null); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
                  <ArrowLeft className="h-4 w-4" /> Retour aux élèves
                </button>
              </div>

              <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-4">
                  <StudentAvatar student={selectedStudent} size="lg" />
                  <div className="flex-1">
                    <h2 className="text-xl font-bold text-slate-900">{selectedStudent.firstname} {selectedStudent.lastname}</h2>
                    <div className="mt-1 flex items-center gap-3 text-sm text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5" />
                        {selectedClass?.name ?? '—'}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        {activeYear?.name ?? '—'}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" />
                        {studentTrackings.length} suivi(s)
                      </span>
                      {autoMissingForStudent.length > 0 && (
                        <span className="flex items-center gap-1.5 text-danger-600">
                          <XCircle className="h-3.5 w-3.5" />
                          {autoMissingForStudent.length} devoir(s) non rendu(s)
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => openNewTracking({ student_id: selectedStudent.id, class_id: selectedClassId })}
                    className="btn btn-md btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Nouveau suivi
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
                </div>
              ) : displayMode === 'table' ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                  {tableData.titles.length === 0 ? (
                    <div className="py-16 text-center">
                      <TableIcon className="h-10 w-10 text-slate-300 mx-auto" />
                      <p className="mt-3 text-sm text-slate-500">Aucune tâche à afficher</p>
                    </div>
                  ) : (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b-2 border-slate-200 bg-slate-50">
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">Élève</th>
                          {tableData.titles.map((title) => (
                            <th key={title} className="px-4 py-3 text-left font-semibold text-slate-700 min-w-[120px]">{title}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tableData.rows.filter((r) => r.student.id === selectedStudentId).map(({ student, statuses }) => (
                          <tr key={student.id} className="border-b border-slate-100">
                            <td className="px-4 py-3 font-medium text-slate-800">{student.firstname} {student.lastname}</td>
                            {statuses.map((status, idx) => (
                              <td key={idx} className="px-4 py-3">
                                {status ? renderStatusBadge(status, trackings.find((t) => t.student_id === student.id && t.title === tableData.titles[idx])?.custom_status_label ?? '') : <span className="text-slate-300">—</span>}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {studentEvaluations.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                          <ClipboardList className="h-4 w-4 text-blue-600" />
                          Résultats scolaires
                        </h3>
                        {studentGradeSummary.overall !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-sm font-bold text-blue-700">
                            Moy. gén. {studentGradeSummary.overall}
                          </span>
                        )}
                      </div>
                      <div className="space-y-3">
                        {Object.entries(studentGradeSummary.byDiscipline).sort(([a], [b]) => a.localeCompare(b)).map(([disc, evals]) => {
                          const counted = evals.filter((e) => gradeHasScore(e.status));
                          const sum = counted.reduce((a, e) => a + e.score * e.coef, 0);
                          const wSum = counted.reduce((a, e) => a + e.coef, 0);
                          const avg = wSum > 0 ? Math.round((sum / wSum) * 2) / 2 : null;
                          return (
                            <div key={disc} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-sm font-medium text-slate-800">{disc}</span>
                                {avg !== null && (
                                  <span className={`text-xs font-bold rounded px-2 py-0.5 ${
                                    avg >= 4 ? 'bg-green-100 text-green-700' :
                                    avg >= 3 ? 'bg-primary-100 text-primary-700' :
                                    'bg-orange-100 text-orange-700'
                                  }`}>
                                    {avg}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {evals.map((e, i) => {
                                  const comps = studentCompensations[e.evaluationId] ?? [];
                                  const compMeasures = comps.reduce((acc, c) => acc + compensationSummary(c).length, 0);
                                  const compTitle = comps.map((c) => compensationSummary(c).join(', ')).filter(Boolean).join(' · ');
                                  return (
                                    <span key={i} className="inline-flex items-center gap-1 rounded bg-white border border-slate-200 px-2 py-0.5 text-xs text-slate-600">
                                      {e.status && e.status !== 'graded' ? (
                                        <span className={gradeStatusBadgeClass(e.status)}>{gradeStatusLabel(e.status)}</span>
                                      ) : (
                                        <span className="font-medium">{e.score}</span>
                                      )}
                                      {e.adapted && <span className={gradeAdaptedBadgeClass()}>Adapté</span>}
                                      <CompensationBadge measures={compMeasures} title={compTitle} />
                                      <span className="text-slate-400">·</span>
                                      <span className="text-slate-400">{e.title}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {autoMissingForStudent.length > 0 && (
                    <div className="rounded-xl border border-danger-200 bg-danger-50 p-4">
                      <h3 className="text-sm font-semibold text-red-800 mb-3 flex items-center gap-1.5">
                        <XCircle className="h-4 w-4" />
                        Devoirs non rendus
                      </h3>
                      <div className="space-y-2">
                        {autoMissingForStudent.map((hw) => {
                          const disc = displayDiscipline(hw.discipline, hw.custom_discipline);
                          return (
                            <div key={hw.id} className="flex items-center justify-between rounded-lg bg-white border border-danger-100 px-4 py-2.5">
                              <div>
                                <div className="text-sm font-medium text-slate-800">{disc}</div>
                                <div className="text-xs text-slate-500">{hw.content} · Semaine du {hw.week_start}</div>
                              </div>
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                {renderStatusBadge('not_submitted', '')}
                                <button
                                  onClick={() => markMissingDone(hw)}
                                  disabled={savingHwId === hw.id}
                                  className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 transition hover:bg-green-200 disabled:cursor-not-allowed disabled:opacity-60"
                                  title="Marquer comme rendu — la mise à jour est visible dans Devoirs → Suivi des devoirs"
                                >
                                  {savingHwId === hw.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                                  Marquer comme rendu
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {studentTrackings.length === 0 && autoMissingForStudent.length === 0 ? (
                    <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                        <ClipboardCheck className="h-7 w-7 text-slate-400" />
                      </div>
                      <p className="mt-4 text-sm font-medium text-slate-600">Aucun suivi</p>
                      <p className="mt-1 text-sm text-slate-400">Créez le premier suivi pour cet élève</p>
                    </div>
                  ) : studentTrackings.length === 0 ? null : (
                    <div>
                      <h3 className="text-sm font-semibold text-slate-700 mb-3">Suivi / Tâche</h3>
                      <div className="space-y-3">
                        {studentTrackings.map((trk) => {
                          return (
                            <div key={trk.id} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md">
                              <div className="flex items-start justify-between gap-3 mb-3">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-semibold text-slate-800">{trk.title || 'Sans titre'}</span>
                                  <span className="text-xs text-slate-400">·</span>
                                  <span className="text-xs text-slate-500">{trk.tracking_date}</span>
                                  {trk.source === 'homework' && (
                                    <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full">Importé devoirs</span>
                                  )}
                                  {trk.source === 'journal' && (
                                    <span className="text-[9px] bg-primary-100 text-primary-700 px-1.5 py-0.5 rounded-full">Importé journal</span>
                                  )}
                                  {trk.discipline && (
                                    <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{displayDiscipline(trk.discipline, trk.custom_discipline)}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                                  <button onClick={() => openEditTracking(trk)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier">
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button onClick={() => handleDelete(trk.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition" title="Supprimer">
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                {allStatusOptions.map((opt) => {
                                  const Icon = opt.icon;
                                  const isActive = trk.status === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      onClick={() => handleStatusChange(trk, opt.value)}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border transition ${
                                        isActive ? `${opt.bgColor} ${opt.color} ${opt.borderColor}` : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'
                                      }`}
                                    >
                                      <Icon className="h-3 w-3" />
                                      {opt.value === CUSTOM_STATUS_KEY ? (trk.custom_status_label || 'Personnalisé') : opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                              {trk.description && (
                                <p className="text-sm text-slate-700 whitespace-pre-wrap">{trk.description}</p>
                              )}
                              {(trk.written_by || trk.present_people) && (
                                <div className="mt-2 space-y-0.5 text-xs text-slate-500">
                                  {trk.written_by && <p>Rédigé par {trk.written_by}</p>}
                                  {trk.present_people && <p>Présents : {trk.present_people.split('\n').join(', ')}</p>}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tracking modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl max-h-[92vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <ClipboardCheck className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingTrk ? 'Modifier le suivi' : 'Nouveau suivi'}
                </h2>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-5">
              {!editingTrk && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">Mode du suivi</label>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { value: 'single' as const, label: 'Élève unique', icon: User },
                      { value: 'multi' as const, label: 'Plusieurs élèves', icon: CheckSquare },
                      { value: 'class' as const, label: 'Classe entière', icon: UsersRound },
                    ]).map((opt) => {
                      const Icon = opt.icon;
                      const isActive = form.mode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          onClick={() => updateForm('mode', opt.value)}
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
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Classe</label>
                <select
                  value={form.class_id ?? ''}
                  onChange={(e) => {
                    const val = e.target.value ? parseInt(e.target.value, 10) : null;
                    updateForm('class_id', val);
                    if (val) {
                      studentsApi.list(val).then((data) => {
                        setClassStudents(data);
                        if (form.mode === 'single' && data.length > 0 && !data.find((s) => s.id === form.student_id)) {
                          updateForm('student_id', data[0].id);
                        }
                      });
                    }
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                >
                  <option value="">—</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{('shared' in c && c.shared) ? '👥 ' : ''}{c.name}</option>)}
                </select>
              </div>

              {form.mode === 'single' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Élève</label>
                  <select
                    value={form.student_id || ''}
                    onChange={(e) => updateForm('student_id', parseInt(e.target.value, 10))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    <option value="">— Sélectionner —</option>
                    {classStudents.map((s) => <option key={s.id} value={s.id}>{s.firstname} {s.lastname}</option>)}
                  </select>
                </div>
              )}

              {form.mode === 'multi' && !editingTrk && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Élèves ({form.student_ids.length} sélectionné{form.student_ids.length > 1 ? 's' : ''})
                  </label>
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {classStudents.length === 0 ? (
                      <div className="px-3 py-3 text-sm text-slate-400">Sélectionnez d'abord une classe</div>
                    ) : classStudents.map((s) => (
                      <label key={s.id} className={`flex items-center gap-2 px-3 py-2 text-sm cursor-pointer transition hover:bg-slate-50 ${form.student_ids.includes(s.id) ? 'bg-primary-50' : ''}`}>
                        <input
                          type="checkbox"
                          checked={form.student_ids.includes(s.id)}
                          onChange={() => toggleStudentSelection(s.id)}
                          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                        />
                        <span className="text-slate-700">{s.firstname} {s.lastname}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {form.mode === 'class' && !editingTrk && (
                <div className="rounded-lg bg-primary-50 border border-primary-200 px-4 py-3 text-sm text-primary-700">
                  Le suivi sera créé pour les {classStudents.length} élève{classStudents.length > 1 ? 's' : ''} de la classe{form.class_id ? ` sélectionnée` : ''}.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Titre</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => updateForm('title', e.target.value)}
                  placeholder="Ex: Projet 1, Exposé, Lecture..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => updateForm('description', e.target.value)}
                  placeholder="Description du suivi..."
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Rédigé par</label>
                <input
                  type="text"
                  value={form.written_by}
                  onChange={(e) => updateForm('written_by', e.target.value)}
                  placeholder="Nom de l'auteur..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Présents</label>
                {formClassTeam.length === 0 ? (
                  <p className="text-sm text-slate-400">Aucun membre d'équipe défini pour cette classe (à configurer dans le module Classes).</p>
                ) : (
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                    {formClassTeam.map((m) => (
                      <label key={m.id} className={`flex items-center gap-2 px-3 py-2 text-sm cursor-pointer transition hover:bg-slate-50 ${form.present_people.includes(m.label) ? 'bg-primary-50' : ''}`}>
                        <input
                          type="checkbox"
                          checked={form.present_people.includes(m.label)}
                          onChange={() => togglePresentPerson(m.label)}
                          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                        />
                        <span className="text-slate-700">{m.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Objectifs PER</label>
                <PerObjectiveSelect
                  selected={form.per_objectives}
                  onChange={(codes) => updateForm('per_objectives', codes)}
                  defaultCycle={formClassCycle || undefined}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Objectif(s) opérationnel(s)</label>
                <textarea
                  value={form.operational_objectives}
                  onChange={(e) => updateForm('operational_objectives', e.target.value)}
                  placeholder="Objectifs opérationnels..."
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.tracking_date}
                    onChange={(e) => updateForm('tracking_date', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Discipline</label>
                  <select
                    value={form.discipline}
                    onChange={(e) => updateForm('discipline', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    <option value="">— Sélectionner —</option>
                    {DEFAULT_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Statut</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {allStatusOptions.map((opt) => {
                    const Icon = opt.icon;
                    const isActive = form.status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        onClick={() => {
                          updateForm('status', opt.value);
                          setCustomLabelEditing(opt.value === CUSTOM_STATUS_KEY);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium border-2 transition ${
                          isActive ? `${opt.bgColor} ${opt.color} ${opt.borderColor}` : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {customLabelEditing && (
                  <input
                    type="text"
                    value={form.custom_status_label}
                    onChange={(e) => updateForm('custom_status_label', e.target.value)}
                    placeholder="Nom du statut personnalisé (ex: À revoir, Validé oralement...)"
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                )}
              </div>
            </div>

            <div className="rounded-xl border border-danger-200 bg-danger-50 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.important_for_replacement}
                  onChange={(e) => updateForm('important_for_replacement', e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-danger-600 focus:ring-danger-400"
                />
                <span>
                  <span className="block text-sm font-semibold text-danger-800">Important pour le remplaçant</span>
                  <span className="block text-xs text-danger-600">Coché, cette information sera affichée en tête de l'assistant de remplacement et du dossier PDF.</span>
                </span>
              </label>
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                Annuler
              </button>
              <button onClick={handleSave} disabled={!canSave || saving} className="btn btn-md btn-primary">
                {editingTrk ? 'Mettre à jour' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
