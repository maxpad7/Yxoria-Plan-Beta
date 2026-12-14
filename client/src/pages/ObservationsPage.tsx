import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DeepLinkBanner, highlightRecordCard, parseRecordId, type DeepLinkStatus } from '@/lib/deep-link';
import {
  ClipboardList, Plus, Search, Trash2, Pencil, FileDown, X,
  BookOpen, CheckCircle2, AlertCircle, TrendingUp, TrendingDown,
  Users, ArrowLeft, ChevronRight, ChevronDown, Check,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import PerObjectiveSelect from '@/components/PerObjectiveSelect';
import { useSchoolYear } from '@/lib/school-year-context';
import {
  observationsApi, classesApi, studentsApi, schedulesApi,
  teamFilterOptions, matchesTeamFilter,
  type ObservationItem, type ClassItem, type StudentItem,
  type ObservationCreateBody,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { DEFAULT_DISCIPLINES, OTHER_DISCIPLINE } from '@/lib/schedule-types';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';
import StudentAvatar from '@/components/StudentAvatar';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';


const VALIDATION_OPTIONS = [
  { value: 'atteint', label: 'Atteint', color: 'bg-green-500', textColor: 'text-green-700', bgColor: 'bg-green-50', borderColor: 'border-green-300' },
  { value: 'en_voie', label: 'En voie d\'acquisition', color: 'bg-yellow-500', textColor: 'text-yellow-700', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-300' },
  { value: 'difficultes', label: 'Avec difficultés', color: 'bg-orange-500', textColor: 'text-orange-700', bgColor: 'bg-orange-50', borderColor: 'border-orange-300' },
  { value: 'non_atteint', label: 'Non atteint', color: 'bg-danger-500', textColor: 'text-danger-700', bgColor: 'bg-danger-50', borderColor: 'border-danger-300' },
] as const;

const TRANSVERSAL_CAPABILITIES = [
  'Communication',
  'Collaboration',
  'Stratégies d\'apprentissage',
  'Pensée créatrice',
  'Démarche réflexive',
  'Autre',
] as const;

interface ObservationForm {
  student_id: number;
  student_ids: number[];
  class_id: number | null;
  discipline: string;
  custom_discipline: string;
  observation_date: string;
  start_time: string;
  end_time: string;
  per_objectives: string[];
  operational_objectives: string;
  transversal_capability: string;
  custom_capability: string;
  validation: string;
  observation_text: string;
  written_by: string;
  present_people: string[];
  important_for_replacement: boolean;
}

function emptyForm(): ObservationForm {
  return {
    student_id: 0,
    student_ids: [],
    class_id: null,
    discipline: '',
    custom_discipline: '',
    observation_date: new Date().toISOString().slice(0, 10),
    start_time: '',
    end_time: '',
    per_objectives: [],
    operational_objectives: '',
    transversal_capability: '',
    custom_capability: '',
    validation: '',
    observation_text: '',
    written_by: '',
    present_people: [],
    important_for_replacement: false,
  };
}

function validationLabel(v: string): string {
  return VALIDATION_OPTIONS.find((o) => o.value === v)?.label ?? v;
}

function validationStyle(v: string) {
  return VALIDATION_OPTIONS.find((o) => o.value === v);
}

type View = 'classes' | 'students' | 'student-detail';

export default function ObservationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeYearId, schoolYears } = useSchoolYear();
  const { user } = useAuth();

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [observations, setObservations] = useState<ObservationItem[]>([]);

  const [view, setView] = useState<View>('classes');
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingObs, setEditingObs] = useState<ObservationItem | null>(null);
  const [form, setForm] = useState<ObservationForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [filterDiscipline, setFilterDiscipline] = useState('');
  const [filterValidation, setFilterValidation] = useState('');
  const [filterPerObjective, setFilterPerObjective] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterOperational, setFilterOperational] = useState('');
  const [filterYearId, setFilterYearId] = useState<number | ''>('');
  const [filterTeamMember, setFilterTeamMember] = useState('');
  const [multiSelect, setMultiSelect] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);

  // YP-93F1 : notification volontaire des collègues après sauvegarde confirmée.
  const [notifyTargets, setNotifyTargets] = useState<{ record_id: number; class_id: number | null }[]>([]);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');

  // YP-93E1 : deep-link depuis une notification (record_id présent) — chargement
  // sans filtre d'année du lecteur pour ne pas exclure les données partagées d'une
  // autre année (leçon YP-86J) et inhibition des presets de création.
  const initialRecordId = searchParams.get('record_id');
  const deepLinkActive = initialRecordId !== null;
  const parsedRecordId = parseRecordId(initialRecordId);

  const initialStudentIds = searchParams.get('student_ids');
  const initialStudentId = searchParams.get('student_id');
  const initialClassId = searchParams.get('class_id');
  const initialDate = searchParams.get('date');
  const initialDiscipline = searchParams.get('discipline');
  const initialStartTime = searchParams.get('start_time');
  const initialEndTime = searchParams.get('end_time');
  const initialPerObjectives = searchParams.get('per_objectives');
  const initialOperational = searchParams.get('operational_objectives');

  const loadClasses = useCallback(async () => {
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data);
    } catch {
      setClasses([]);
    }
  }, [activeYearId]);

  const loadStudents = useCallback(async () => {
    if (!selectedClassId) {
      setStudents([]);
      return;
    }
    try {
      const data = await studentsApi.list(selectedClassId);
      setStudents(data);
    } catch {
      setStudents([]);
    }
  }, [selectedClassId]);

  const loadObservations = useCallback(async () => {
    setLoading(true);
    try {
      const data = await observationsApi.list({
        // Deep-link : pas de filtre d'année du lecteur (leçon YP-86J) —
        // la visibilité reste décidée par le serveur via les classes partagées.
        ...(deepLinkActive ? {} : { school_year_id: activeYearId ?? undefined }),
        ...(selectedStudentId ? { student_id: selectedStudentId } : {}),
      });
      setObservations(data);
    } catch {
      setObservations([]);
    } finally {
      setLoading(false);
    }
  }, [activeYearId, selectedStudentId, deepLinkActive]);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { loadStudents(); }, [loadStudents]);
  useEffect(() => { loadObservations(); }, [loadObservations]);

  useRefreshOnFocus(loadObservations);

  useEffect(() => {
    if (initialClassId) {
      setSelectedClassId(parseInt(initialClassId, 10));
      setView('students');
    }
  }, [initialClassId]);

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(parseInt(initialStudentId, 10));
      setView('student-detail');
    }
  }, [initialStudentId]);

  // YP-93E1 : deep-link depuis une notification collaborative. Attend que les
  // classes, les élèves et les observations soient chargés (pas de délai fixe),
  // vérifie la visibilité, sélectionne la classe/l'élève puis surligne la carte.
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');
  const deepLinkConsumedRef = useRef(false);
  const [initialClassApplied, setInitialClassApplied] = useState(false);
  const [initialStudentApplied, setInitialStudentApplied] = useState(false);

  useEffect(() => {
    if (!deepLinkActive || deepLinkConsumedRef.current) return;
    if (parsedRecordId.invalid) {
      setDeepLinkStatus('invalid');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    const classIdNum = initialClassId ? Number(initialClassId) : null;
    const studentIdNum = initialStudentId ? Number(initialStudentId) : null;
    if (classIdNum !== null && !Number.isInteger(classIdNum)) {
      setDeepLinkStatus('invalid');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    if (studentIdNum !== null && !Number.isInteger(studentIdNum)) {
      setDeepLinkStatus('invalid');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    // Classes pas encore chargées : on attend (re-render suivant).
    if (classes.length === 0) return;
    const targetClass = classIdNum !== null
      ? classes.find((c) => c.id === classIdNum)
      : observations.find((o) => o.id === parsedRecordId.id)?.class_id ?? null;
    // Classe absente des données visibles → partage révoqué.
    if (targetClass === null && classIdNum !== null) {
      setDeepLinkStatus('revoked');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    if (targetClass === null) return; // observations pas encore chargées
    if (classIdNum !== null && !initialClassApplied) {
      setSelectedClassId(classIdNum);
      setView('students');
      setInitialClassApplied(true);
    }
    // Élèves pas encore chargés pour cette classe : on attend.
    if (students.length === 0) return;
    const targetStudentId = studentIdNum
      ?? observations.find((o) => o.id === parsedRecordId.id)?.student_id
      ?? null;
    const targetStudent = targetStudentId ? students.find((s) => s.id === targetStudentId) : null;
    if (!targetStudent && studentIdNum !== null) {
      setDeepLinkStatus('revoked');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    if (!targetStudent) return; // observations pas encore chargées
    if (!initialStudentApplied) {
      setSelectedStudentId(targetStudent.id);
      setView('student-detail');
      setInitialStudentApplied(true);
    }
    if (loading) return; // observations pas terminées de charger
    deepLinkConsumedRef.current = true;
    if (observations.some((o) => o.id === parsedRecordId.id)) {
      highlightRecordCard(parsedRecordId.id!);
    } else {
      setDeepLinkStatus('missing');
    }
    setSearchParams({}, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkActive, classes, students, observations, loading]);

  function handleSelectClass(id: number) {
    setSelectedClassId(id);
    setSelectedStudentId(null);
    setView('students');
  }

  function handleSelectStudent(id: number) {
    setSelectedStudentId(id);
    setView('student-detail');
  }

  function openNewObservation(presets?: Partial<ObservationForm>) {
    setEditingObs(null);
    const f = {
      ...emptyForm(),
      class_id: selectedClassId,
      written_by: user ? `${user.firstname} ${user.lastname}`.trim() : '',
      ...presets,
    };
    if (f.student_id && !f.student_ids.includes(f.student_id)) {
      f.student_ids = [f.student_id];
    }
    setForm(f);
    setModalOpen(true);
  }

  function openEditObservation(obs: ObservationItem) {
    setEditingObs(obs);
    setForm({
      student_id: obs.student_id,
      student_ids: [obs.student_id],
      class_id: obs.class_id,
      discipline: obs.discipline,
      custom_discipline: obs.custom_discipline,
      observation_date: obs.observation_date,
      start_time: obs.start_time,
      end_time: obs.end_time,
      per_objectives: obs.per_objectives ?? [],
      operational_objectives: obs.operational_objectives,
      transversal_capability: obs.transversal_capability,
      custom_capability: obs.custom_capability,
      validation: obs.validation,
      observation_text: obs.observation_text,
      written_by: obs.written_by ?? '',
      present_people: obs.present_people ? obs.present_people.split('\n').filter(Boolean) : [],
      important_for_replacement: obs.important_for_replacement ?? false,
    });
    setModalOpen(true);
  }

  async function handleSave() {
    const ids = form.student_ids.length > 0 ? form.student_ids : (form.student_id ? [form.student_id] : []);
    if (ids.length === 0 || !form.observation_date) return;
    setSaving(true);
    try {
      const savedIds: number[] = [];
      let action: 'created' | 'updated' = 'created';
      for (const sid of ids) {
        const body: ObservationCreateBody = {
          school_year_id: activeYearId ?? null,
          class_id: form.class_id,
          student_id: sid,
          discipline: form.discipline,
          custom_discipline: form.custom_discipline,
          observation_date: form.observation_date,
          start_time: form.start_time,
          end_time: form.end_time,
          per_objectives: form.per_objectives,
          operational_objectives: form.operational_objectives,
          transversal_capability: form.transversal_capability,
          custom_capability: form.custom_capability,
          validation: form.validation,
          observation_text: form.observation_text,
          written_by: form.written_by.trim(),
          present_people: form.present_people.join('\n'),
          important_for_replacement: form.important_for_replacement,
        };
        if (editingObs && ids.length === 1) {
          const saved = await observationsApi.update(editingObs.id, body);
          if (saved?.id) savedIds.push(saved.id);
          action = 'updated';
        } else {
          const saved = await observationsApi.create(body);
          if (saved?.id) savedIds.push(saved.id);
        }
      }
      setModalOpen(false);
      // YP-93F1 : offre de notification UNIQUEMENT après confirmation de la
      // sauvegarde, liée aux enregistrements réellement créés/modifiés.
      if (savedIds.length > 0) {
        setNotifyTargets(savedIds.map((id) => ({ record_id: id, class_id: form.class_id })));
        setNotifyAction(action);
        setNotifyIntention(newNotifyIntention());
      }
      await loadObservations();
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await observationsApi.delete(id);
      await loadObservations();
    } catch {
      // ignore
    }
  }

  const filteredObservations = useMemo(() => {
    let results = [...observations];
    if (filterDiscipline) {
      results = results.filter((o) => {
        const disp = o.discipline === OTHER_DISCIPLINE && o.custom_discipline
          ? o.custom_discipline : o.discipline;
        return disp === filterDiscipline;
      });
    }
    if (filterValidation) results = results.filter((o) => o.validation === filterValidation);
    if (filterPerObjective) results = results.filter((o) => o.per_objectives?.includes(filterPerObjective));
    if (filterDate) results = results.filter((o) => o.observation_date === filterDate);
    if (filterOperational.trim()) {
      const q = filterOperational.toLowerCase();
      results = results.filter((o) => o.operational_objectives.toLowerCase().includes(q));
    }
    if (filterYearId !== '') results = results.filter((o) => o.school_year_id === filterYearId);
    if (filterTeamMember) results = results.filter((o) => matchesTeamFilter(filterTeamMember, o.written_by, o.present_people));
    return results.sort((a, b) => b.observation_date.localeCompare(a.observation_date));
  }, [observations, filterDiscipline, filterValidation, filterPerObjective, filterDate, filterOperational, filterYearId, filterTeamMember]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;
  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const activeYear = schoolYears.find((y) => y.id === activeYearId) ?? null;

  // Équipe de la classe actuellement choisie dans le formulaire (YP-34 Phase 2)
  const formClassTeam = useMemo(() => {
    if (!form.class_id) return [];
    const cls = classes.find((c) => c.id === form.class_id);
    return (cls?.team ?? []).map((m) => ({ ...m, label: m.name.trim() ? `${m.role} — ${m.name.trim()}` : m.role }));
  }, [classes, form.class_id]);

  // YP-33 P3 : cycle de la classe choisie (réutilisation de la logique du Journal)
  const formClassCycle = form.class_id ? classes.find((c) => c.id === form.class_id)?.cycle ?? '' : '';

  const teamFilterOptionsList = useMemo(() => teamFilterOptions(classes), [classes]);

  const studentObservations = useMemo(() => {
    if (!selectedStudentId) return [];
    return filteredObservations.filter((o) => o.student_id === selectedStudentId);
  }, [filteredObservations, selectedStudentId]);

  function exportPdf(obsList: ObservationItem[], title: string) {
    const w = window.open('', '_blank');
    if (!w) return;
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const rows = obsList.map((o) => {
      const stu = studentMap.get(o.student_id);
      const cls = o.class_id ? classMap.get(o.class_id) : null;
      const dispDisc = o.discipline === OTHER_DISCIPLINE && o.custom_discipline ? o.custom_discipline : o.discipline;
      const perLabels = (o.per_objectives ?? [])
        .map((code) => {
          return code;
        })
        .join('<br>');
      return `<tr>
        <td>${stu ? `${stu.firstname} ${stu.lastname}` : '—'}</td>
        <td>${cls?.name ?? '—'}</td>
        <td>${dispDisc || '—'}</td>
        <td>${o.observation_date}</td>
        <td>${perLabels || '—'}</td>
        <td>${o.operational_objectives || '—'}</td>
        <td><span class="badge ${o.validation}">${validationLabel(o.validation)}</span></td>
        <td>${(o.observation_text || '').replace(/</g, '&lt;')}</td>
      </tr>`;
    }).join('');
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><title>${title}</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Poppins',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;padding:32px}.header{border-bottom:2px solid #2563eb;padding-bottom:16px;margin-bottom:24px}.header h1{font-size:22px;color:#2563eb;margin-bottom:4px}.header .meta{font-size:13px;color:#64748b}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#f1f5f9;padding:8px 10px;text-align:left;font-weight:600;color:#475569;border-bottom:2px solid #e2e8f0}td{padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;line-height:1.5}.badge{display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600}.badge.atteint{background:#dcfce7;color:#15803d}.badge.en_voie{background:#fef9c3;color:#a16207}.badge.difficultes{background:#fed7aa;color:#c2410c}.badge.non_atteint{background:#fee2e2;color:#b91c1c}${PDF_PRINT_FOOTER_CSS}@media print{body{padding:16px}${PDF_PAGE_MARGIN_BOTTOM}}</style>
</head><body><img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px"><div class="header"><h1>Observations — ${title}</h1><div class="meta">${new Date().toLocaleDateString('fr-FR')} · ${obsList.length} observation(s)</div></div>
<table><thead><tr><th>Élève</th><th>Classe</th><th>Discipline</th><th>Date</th><th>Objectifs PER</th><th>Objectifs opér.</th><th>Validation</th><th>Observation</th></tr></thead><tbody>${rows}</tbody></table>
${pdfPrintFooterHtml()}
</body></html>`;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  function exportStudent() {
    if (!selectedStudentId) return;
    exportPdf(studentObservations, selectedStudent ? `${selectedStudent.firstname} ${selectedStudent.lastname}` : 'Élève');
  }

  function exportClass() {
    if (!selectedClassId) return;
    const classStudentIds = new Set(students.map((s) => s.id));
    const classObs = filteredObservations.filter((o) => classStudentIds.has(o.student_id));
    exportPdf(classObs, selectedClass?.name ?? 'Classe');
  }

  function exportFiltered() {
    exportPdf(filteredObservations, 'Résultats filtrés');
  }

  function updateForm<K extends keyof ObservationForm>(key: K, value: ObservationForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // Deep-link : les presets de création n'ont jamais de record_id —
  // on n'ouvre jamais le formulaire quand on vise un enregistrement existant.
  const hasPresets = !deepLinkActive && (initialStudentIds || initialStudentId || initialDiscipline || initialDate);

  useEffect(() => {
    if (hasPresets && students.length > 0 && !modalOpen) {
      const presets: Partial<ObservationForm> = {};
      if (initialStudentId) {
        presets.student_id = parseInt(initialStudentId, 10);
        presets.student_ids = [parseInt(initialStudentId, 10)];
      }
      if (initialStudentIds) {
        const ids = initialStudentIds.split(',').filter(Boolean).map((id) => parseInt(id, 10));
        if (ids.length > 0) {
          presets.student_ids = ids;
          presets.student_id = ids[0];
          if (ids.length > 1) setMultiSelect(true);
        }
      }
      if (initialClassId) presets.class_id = parseInt(initialClassId, 10);
      if (initialDiscipline) presets.discipline = initialDiscipline;
      if (initialDate) presets.observation_date = initialDate;
      if (initialStartTime) presets.start_time = initialStartTime;
      if (initialEndTime) presets.end_time = initialEndTime;
      if (initialPerObjectives) presets.per_objectives = initialPerObjectives.split(',').filter(Boolean);
      if (initialOperational) presets.operational_objectives = initialOperational;

      if (initialClassId && !initialDiscipline && !initialStartTime) {
        const cid = parseInt(initialClassId, 10);
        const dayMap: Record<string, string> = { 1: 'Lundi', 2: 'Mardi', 3: 'Mercredi', 4: 'Jeudi', 5: 'Vendredi', 6: 'Samedi', 0: 'Dimanche' };
        const todayName = dayMap[String(new Date().getDay())] ?? '';
        const nowStr = new Date().toTimeString().slice(0, 5);
        schedulesApi.getClassSchedule(cid).then((sched) => {
          if (!sched) { openNewObservation(presets); return; }
          const todaySlots = sched.slots.filter((sl) => sl.day === todayName);
          const current = todaySlots.find((sl) => sl.start_time <= nowStr && nowStr <= sl.end_time)
            ?? todaySlots.find((sl) => sl.start_time >= nowStr)
            ?? todaySlots[0];
          if (current) {
            presets.discipline = current.discipline;
            presets.custom_discipline = current.custom_discipline;
            presets.start_time = current.start_time;
            presets.end_time = current.end_time;
          }
          presets.observation_date = new Date().toISOString().slice(0, 10);
          openNewObservation(presets);
        }).catch(() => openNewObservation(presets));
      } else {
        openNewObservation(presets);
      }
    }
  }, [hasPresets, students.length]);

  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return students;
    const q = studentSearch.toLowerCase();
    return students.filter((s) =>
      `${s.firstname} ${s.lastname}`.toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  const allStudentsSelected = students.length > 0 && students.every((s) => form.student_ids.includes(s.id));

  const filtersActive = filterDiscipline || filterValidation || filterPerObjective || filterDate || filterOperational || filterYearId !== '' || filterTeamMember;

  useEffect(() => {
    if (!studentDropdownOpen) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-student-dropdown]')) setStudentDropdownOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [studentDropdownOpen]);

  function resetFilters() {
    setFilterDiscipline(''); setFilterValidation(''); setFilterPerObjective('');
    setFilterDate(''); setFilterOperational(''); setFilterYearId(''); setFilterTeamMember('');
  }

  return (
    <AppLayout
      title="Observations"
      subtitle="Gérez les observations des élèves par classe et par année scolaire"
      actions={
        <button
          onClick={() => openNewObservation()}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" />
          Nouvelle observation
        </button>
      }
    >
      {/* Breadcrumb */}
      <DeepLinkBanner status={deepLinkStatus} />
      <div className="mb-4 flex items-center gap-1.5 text-sm">
        <button
          onClick={() => { setView('classes'); setSelectedClassId(null); setSelectedStudentId(null); }}
          className={`font-medium transition ${view === 'classes' ? 'text-primary-700' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Classes
        </button>
        {view !== 'classes' && (
          <>
            <ChevronRight className="h-4 w-4 text-slate-300" />
            <button
              onClick={() => { setView('students'); setSelectedStudentId(null); }}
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
      </div>

      {/* YP-93F1 : notification volontaire des collègues après sauvegarde */}
      {notifyTargets.length > 0 && notifyIntention && (
        <NotifyColleaguesButton
          module="observation"
          targets={notifyTargets}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTargets([])}
        />
      )}

      {/* Permanent filters bar */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Search className="h-4 w-4 text-slate-400" />
          <span className="text-sm font-semibold text-slate-700">Filtres</span>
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
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Classe</label>
            <select value={selectedClassId ?? ''} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v) handleSelectClass(v); }} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
              <option value="">Toutes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{('shared' in c && c.shared) ? '👥 ' : ''}{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Élève</label>
            <select value={selectedStudentId ?? ''} onChange={(e) => { const v = parseInt(e.target.value, 10); if (v) handleSelectStudent(v); }} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" disabled={students.length === 0}>
              <option value="">Tous</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.firstname} {s.lastname}</option>)}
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
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Objectif PER</label>
            <input type="text" value={filterPerObjective} onChange={(e) => setFilterPerObjective(e.target.value)} placeholder="Code PER..." className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Objectif opér.</label>
            <input type="text" value={filterOperational} onChange={(e) => setFilterOperational(e.target.value)} placeholder="Rechercher..." className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Date</label>
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Validation</label>
            <select value={filterValidation} onChange={(e) => setFilterValidation(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
              <option value="">Toutes</option>
              {VALIDATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Afficher uniquement</label>
            <select value={filterTeamMember} onChange={(e) => setFilterTeamMember(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
              <option value="">Tous</option>
              {teamFilterOptionsList.map((opt) => <option key={opt.value} value={opt.value}>{opt.value}</option>)}
            </select>
          </div>
        </div>

        {/* Export buttons */}
        <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-xs font-medium text-slate-500 mr-1">Export PDF :</span>
          <button onClick={exportStudent} disabled={!selectedStudentId} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40">
            <FileDown className="h-3.5 w-3.5" /> Élève
          </button>
          <button onClick={exportClass} disabled={!selectedClassId} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40">
            <FileDown className="h-3.5 w-3.5" /> Classe
          </button>
          <button onClick={exportFiltered} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50">
            <FileDown className="h-3.5 w-3.5" /> Résultats filtrés
          </button>
        </div>
      </div>

      {/* Content area - full width */}
      {view === 'classes' && (
        <div>
          <p className="text-sm text-slate-500 mb-4">Sélectionnez une classe :</p>
          {classes.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <BookOpen className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucune classe</p>
              <p className="mt-1 text-sm text-slate-400">Créez d'abord une classe dans le module Classes</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {classes.map((cls) => (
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
                    <ChevronRight className="h-4 w-4 text-slate-300 ml-auto transition group-hover:text-primary-500" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'students' && (
        <div>
          <div className="mb-4 flex items-center gap-3">
            <button onClick={() => { setView('classes'); setSelectedClassId(null); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
              <ArrowLeft className="h-4 w-4" /> Retour aux classes
            </button>
            <span className="text-sm text-slate-400">{selectedClass?.name} — {selectedClass?.level}</span>
          </div>
          <p className="text-sm text-slate-500 mb-4">Sélectionnez un élève :</p>
          {students.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Users className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucun élève dans cette classe</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {students.map((s) => (
                <button
                  key={s.id}
                  onClick={() => handleSelectStudent(s.id)}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-primary-300 hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <StudentAvatar student={s} size="md" />
                    <div>
                      <h3 className="font-semibold text-slate-900">{s.firstname} {s.lastname}</h3>
                      <p className="text-xs text-slate-400">Élève</p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-300 ml-auto transition group-hover:text-primary-500" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'student-detail' && selectedStudent && (
        <div>
          <div className="mb-4 flex items-center gap-3">
            <button onClick={() => { setView('students'); setSelectedStudentId(null); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
              <ArrowLeft className="h-4 w-4" /> Retour aux élèves
            </button>
          </div>

          {/* Student header - full width */}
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
                    <ClipboardList className="h-3.5 w-3.5" />
                    {activeYear?.name ?? '—'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    {studentObservations.length} observation(s)
                  </span>
                </div>
              </div>
              <button
                onClick={() => openNewObservation({ student_id: selectedStudent.id, class_id: selectedClassId })}
                className="btn btn-md btn-primary"
              >
                <Plus className="h-4 w-4" />
                Nouvelle observation
              </button>
            </div>
          </div>

          {/* Observations list - full width */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
            </div>
          ) : studentObservations.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <ClipboardList className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucune observation</p>
              <p className="mt-1 text-sm text-slate-400">Créez la première observation pour cet élève</p>
            </div>
          ) : (
            <div className="space-y-3">
              {studentObservations.map((obs) => {
                const vStyle = validationStyle(obs.validation);
                const dispDisc = obs.discipline === OTHER_DISCIPLINE && obs.custom_discipline
                  ? obs.custom_discipline : obs.discipline;
                return (
                  <div key={obs.id} data-record-id={obs.id} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-800">{dispDisc || '—'}</span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500">{obs.observation_date}</span>
                        {obs.start_time && (
                          <>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs text-slate-500">{obs.start_time}{obs.end_time ? `–${obs.end_time}` : ''}</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                        <button onClick={() => openEditObservation(obs)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleDelete(obs.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition" title="Supprimer">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      {vStyle && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${vStyle.bgColor} ${vStyle.textColor} ${vStyle.borderColor} border`}>
                          {vStyle.value === 'atteint' && <CheckCircle2 className="h-3 w-3" />}
                          {vStyle.value === 'non_atteint' && <AlertCircle className="h-3 w-3" />}
                          {vStyle.value === 'en_voie' && <TrendingUp className="h-3 w-3" />}
                          {vStyle.value === 'difficultes' && <TrendingDown className="h-3 w-3" />}
                          {vStyle.label}
                        </span>
                      )}
                      {obs.transversal_capability && (
                        <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {obs.transversal_capability === 'Autre' && obs.custom_capability ? obs.custom_capability : obs.transversal_capability}
                        </span>
                      )}
                    </div>

                    {obs.per_objectives && obs.per_objectives.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1">
                        {obs.per_objectives.map((code) => (
                          <span key={code} className="inline-block rounded bg-primary-50 px-1.5 py-0.5 text-[10px] text-primary-700">
                            {code}
                          </span>
                        ))}
                      </div>
                    )}
                    {obs.operational_objectives && (
                      <p className="text-xs text-slate-500 mb-2 whitespace-pre-wrap">{obs.operational_objectives}</p>
                    )}
                    {obs.observation_text && (
                      <p className="text-sm text-slate-700 whitespace-pre-wrap">{obs.observation_text}</p>
                    )}
                    {(obs.written_by || obs.present_people) && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-500">
                        {obs.written_by && <span>Rédigé par {obs.written_by}</span>}
                        {obs.present_people && <span>Présents : {obs.present_people.split('\n').join(', ')}</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Observation modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl max-h-[92vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <ClipboardList className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingObs ? 'Modifier l\'observation' : 'Nouvelle observation'}
                </h2>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Classe</label>
                  <select
                    value={form.class_id ?? ''}
                    onChange={(e) => {
                      const val = e.target.value ? parseInt(e.target.value, 10) : null;
                      updateForm('class_id', val);
                      if (val) {
                        studentsApi.list(val).then((data) => {
                          setStudents(data);
                          if (data.length > 0 && !data.find((s) => s.id === form.student_id)) {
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
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-600">Élève(s)</label>
                    <label className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={multiSelect}
                        onChange={(e) => {
                          setMultiSelect(e.target.checked);
                          if (!e.target.checked) {
                            setStudentSearch('');
                            if (form.student_ids.length === 1) {
                              updateForm('student_id', form.student_ids[0]);
                            }
                          } else {
                            if (form.student_id && !form.student_ids.includes(form.student_id)) {
                              updateForm('student_ids', [form.student_id]);
                            }
                          }
                        }}
                        className="h-3 w-3 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                      />
                      Sélection multiple
                    </label>
                  </div>

                  {students.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3 text-center rounded-lg border border-slate-200">Sélectionnez d'abord une classe</p>
                  ) : multiSelect ? (
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allStudentsSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              updateForm('student_ids', students.map((s) => s.id));
                            } else {
                              updateForm('student_ids', []);
                            }
                          }}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                        />
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-medium">Tous les élèves</span>
                      </label>
                      <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                          placeholder="Rechercher un élève..."
                          className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                        />
                      </div>
                      <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 p-1.5 space-y-0.5">
                        {filteredStudents.map((s) => (
                          <label key={s.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.student_ids.includes(s.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  updateForm('student_ids', [...form.student_ids, s.id]);
                                } else {
                                  updateForm('student_ids', form.student_ids.filter((id) => id !== s.id));
                                }
                              }}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                            />
                            {s.firstname} {s.lastname}
                          </label>
                        ))}
                        {filteredStudents.length === 0 && (
                          <p className="text-xs text-slate-400 py-2 text-center">Aucun élève trouvé</p>
                        )}
                      </div>
                      {form.student_ids.length > 1 && (
                        <p className="text-[10px] text-primary-600 font-medium">{form.student_ids.length} élèves sélectionnés — une observation sera créée pour chacun</p>
                      )}
                    </div>
                  ) : (
                    <div className="relative" data-student-dropdown>
                      <button
                        type="button"
                        onClick={() => setStudentDropdownOpen(!studentDropdownOpen)}
                        className="w-full flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                      >
                        <span className={form.student_id ? 'text-slate-700' : 'text-slate-400'}>
                          {form.student_id
                            ? (() => { const s = students.find((st) => st.id === form.student_id); return s ? `${s.firstname} ${s.lastname}` : '—'; })()
                            : '— Sélectionner —'}
                        </span>
                        <ChevronDown className={`h-4 w-4 text-slate-400 transition ${studentDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {studentDropdownOpen && (
                        <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg max-h-56 overflow-hidden flex flex-col">
                          <div className="p-2 border-b border-slate-100">
                            <div className="relative">
                              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                              <input
                                type="text"
                                value={studentSearch}
                                onChange={(e) => setStudentSearch(e.target.value)}
                                placeholder="Rechercher..."
                                autoFocus
                                className="w-full rounded-md border border-slate-200 pl-8 pr-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                              />
                            </div>
                          </div>
                          <div className="overflow-y-auto max-h-40">
                            {filteredStudents.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  updateForm('student_id', s.id);
                                  updateForm('student_ids', [s.id]);
                                  setStudentDropdownOpen(false);
                                  setStudentSearch('');
                                }}
                                className="w-full flex items-center justify-between px-3 py-2 text-sm text-slate-700 hover:bg-primary-50 transition text-left"
                              >
                                {s.firstname} {s.lastname}
                                {form.student_id === s.id && <Check className="h-3.5 w-3.5 text-primary-600" />}
                              </button>
                            ))}
                            {filteredStudents.length === 0 && (
                              <p className="text-xs text-slate-400 py-3 text-center">Aucun élève trouvé</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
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
                {form.discipline === OTHER_DISCIPLINE && (
                  <input type="text" value={form.custom_discipline} onChange={(e) => updateForm('custom_discipline', e.target.value)} placeholder="Discipline personnalisée..." className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                  <input type="date" value={form.observation_date} onChange={(e) => updateForm('observation_date', e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Heure début</label>
                  <input type="time" value={form.start_time} onChange={(e) => updateForm('start_time', e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Heure fin</label>
                  <input type="time" value={form.end_time} onChange={(e) => updateForm('end_time', e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                </div>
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
                <textarea value={form.operational_objectives} onChange={(e) => updateForm('operational_objectives', e.target.value)} placeholder="Objectifs opérationnels..." rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y" />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Capacités transversales</label>
                <div className="flex flex-wrap gap-2">
                  {TRANSVERSAL_CAPABILITIES.map((cap) => (
                    <button
                      key={cap}
                      onClick={() => updateForm('transversal_capability', form.transversal_capability === cap ? '' : cap)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
                        form.transversal_capability === cap ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
                {form.transversal_capability === 'Autre' && (
                  <input type="text" value={form.custom_capability} onChange={(e) => updateForm('custom_capability', e.target.value)} placeholder="Capacité personnalisée..." className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Validation de l'objectif</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {VALIDATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => updateForm('validation', form.validation === opt.value ? '' : opt.value)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium border-2 transition ${
                        form.validation === opt.value ? `${opt.bgColor} ${opt.textColor} ${opt.borderColor}` : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.value === 'atteint' && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {opt.value === 'en_voie' && <TrendingUp className="h-3.5 w-3.5" />}
                      {opt.value === 'difficultes' && <TrendingDown className="h-3.5 w-3.5" />}
                      {opt.value === 'non_atteint' && <AlertCircle className="h-3.5 w-3.5" />}
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Observation</label>
                <textarea value={form.observation_text} onChange={(e) => updateForm('observation_text', e.target.value)} placeholder="Saisissez votre observation..." rows={5} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y" />
              </div>

              {/* Rédigé par / Présents (YP-34 Phase 2) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Rédigé par</label>
                  <input
                    type="text"
                    value={form.written_by}
                    onChange={(e) => updateForm('written_by', e.target.value)}
                    placeholder="Auteur de l'observation..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Présents</label>
                  {formClassTeam.length === 0 ? (
                    <p className="text-xs text-slate-400">Aucun membre d'équipe défini pour cette classe (à configurer dans le module Classes).</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {formClassTeam.map((m, idx) => (
                        <label key={`${m.role}-${m.name}-${idx}`} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.present_people.includes(m.label)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                updateForm('present_people', [...form.present_people, m.label]);
                              } else {
                                updateForm('present_people', form.present_people.filter((p) => p !== m.label));
                              }
                            }}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                          />
                          <span className="truncate">{m.label}</span>
                        </label>
                      ))}
                    </div>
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
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                Annuler
              </button>
              <button onClick={handleSave} disabled={(form.student_ids.length === 0 && !form.student_id) || !form.observation_date || saving} className="btn btn-md btn-primary">
                {editingObs ? 'Mettre à jour' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
