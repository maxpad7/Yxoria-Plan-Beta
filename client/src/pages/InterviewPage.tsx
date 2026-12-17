import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Briefcase, ChevronRight, FileDown, Folder, Handshake, Heart, History, Pencil, Plus, RotateCcw, Search, Trash2, Users, X, CheckSquare } from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import ConfirmDialog from '@/components/ConfirmDialog';
import InterviewCommentsSection from '@/components/InterviewCommentsSection';
import AutoTextarea from '@/components/AutoTextarea';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import { parseRecordId, DeepLinkBanner, highlightRecordCard, type DeepLinkStatus } from '@/lib/deep-link';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';
import {
  interviewsApi, classesApi, studentsApi, interviewCommentsApi,
  type InterviewItem, type InterviewCommentItem, type ClassItem, type StudentItem,
} from '@/lib/api';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';
import { openInterviewsPdf, type InterviewsPdfData } from '@/lib/interview-pdf';
import StudentAvatar from '@/components/StudentAvatar';

function formatDateFr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  const formatted = d.toLocaleDateString('fr-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

// Recherche insensible à la casse ET aux accents (YP-94D).
function normalizeText(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

interface InterviewForm {
  student_id: number;
  class_id: number | null;
  interview_date: string;
  interview_time: string;
  main_subject: string;
  present_people: string[];
  purposes: string;
  report: string;
  important_for_replacement: boolean;
}

// YP-36 correctif : participants fixes + « Autre » (précision stockée en ligne « Autre — … »)
const FIXED_PARTICIPANTS = ['Élève', 'Maman', 'Papa', 'Représentant légal'];
const OTHER_LABEL = 'Autre';
const OTHER_PREFIX = 'Autre — ';

function emptyForm(): InterviewForm {
  return {
    student_id: 0,
    class_id: null,
    interview_date: new Date().toISOString().slice(0, 10),
    interview_time: '',
    main_subject: '',
    present_people: [],
    purposes: '',
    report: '',
    important_for_replacement: false,
  };
}

// YP-94D : vues de navigation — dossiers Classes → Élèves → Entretiens (défaut)
// ou vue « Tous les entretiens ». Regroupements purement visuels en mémoire :
// aucune donnée n'est déplacée ni réattribuée.
type View = 'classes' | 'class' | 'student' | 'all';

export default function InterviewPage() {
  const { user } = useAuth();
  const { activeYearId } = useSchoolYear();
  const location = useLocation();
  const navigate = useNavigate();

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [view, setView] = useState<View>('classes');
  const [openClassId, setOpenClassId] = useState<number | null>(null);
  const [openStudentId, setOpenStudentId] = useState<number | null>(null);

  // Filtres cumulables (vue Tous les entretiens)
  const [filterClassId, setFilterClassId] = useState('');
  const [filterStudentId, setFilterStudentId] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  // YP-95 : erreur de sauvegarde rendue visible — un refus serveur (droits)
  // ne peut plus rester silencieux (impossibilité perçue de « modifier »).
  const [saveError, setSaveError] = useState<string | null>(null);

  // YP-93F3 : notification volontaire des collègues après sauvegarde confirmée.
  // L'entretien passe par les règles de partage existantes ; les commentaires
  // (flux distinct) ne déclenchent jamais le bouton.
  const [notifyTarget, setNotifyTarget] = useState<{ record_id: number; class_id: number | null } | null>(null);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');
  const [form, setForm] = useState<InterviewForm>(emptyForm());

  const [deleteTarget, setDeleteTarget] = useState<InterviewItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [otherDetail, setOtherDetail] = useState('');
  const [participantNotice, setParticipantNotice] = useState<string | null>(null);

  // YP-94C : mode sélection et export PDF (individuel, multiple, filtré).
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [commentsCache, setCommentsCache] = useState<Map<number, InterviewCommentItem[]>>(new Map());

  // YP-93E3 : deep-link notification → entretien exact (?interview=<id>).
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkConsumedRef = useRef(false);
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');

  const loadClasses = useCallback(async () => {
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data);
    } catch { setClasses([]); }
  }, [activeYearId]);

  const loadStudents = useCallback(async () => {
    const all: StudentItem[] = [];
    for (const cls of classes) {
      try {
        const data = await studentsApi.list(cls.id);
        all.push(...data);
      } catch { /* ignore */ }
    }
    setStudents(all);
  }, [classes]);

  const loadInterviews = useCallback(async () => {
    setLoading(true);
    try {
      const data = await interviewsApi.list();
      setInterviews(data);
    } catch { setInterviews([]); } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { if (classes.length > 0) loadStudents(); else setStudents([]); }, [classes, loadStudents]);
  useEffect(() => { loadInterviews(); }, [loadInterviews]);

  useRefreshOnFocus(loadInterviews);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  // YP-94D : regroupement en mémoire des entretiens autorisés, par class_id réel.
  // Un entretien sans classe actuelle (class_id null ou classe non visible,
  // ex. historique) reste accessible dans le dossier « Sans classe actuelle ».
  const classFolders = useMemo(() => {
    const byClass = new Map<number, InterviewItem[]>();
    const historical: InterviewItem[] = [];
    for (const it of interviews) {
      if (it.class_id !== null && classMap.has(it.class_id)) {
        const list = byClass.get(it.class_id) ?? [];
        list.push(it);
        byClass.set(it.class_id, list);
      } else {
        historical.push(it);
      }
    }
    return { byClass, historical };
  }, [interviews, classMap]);

  const studentName = useCallback(
    (id: number) => {
      const stu = studentMap.get(id);
      return stu ? `${stu.firstname} ${stu.lastname}` : 'Élève inconnu';
    },
    [studentMap],
  );

  // Tri commun : plus récent d'abord, second critère stable (heure puis id).
  const sortDesc = useCallback(
    (items: InterviewItem[]) =>
      [...items].sort(
        (a, b) =>
          b.interview_date.localeCompare(a.interview_date) ||
          b.interview_time.localeCompare(a.interview_time) ||
          b.id - a.id,
      ),
    [],
  );

  // YP-94D : filtres cumulables (ET) sur les données déjà autorisées par le serveur.
  const dateRangeInvalid = filterFrom !== '' && filterTo !== '' && filterFrom > filterTo;

  const filteredAll = useMemo(() => {
    let results = interviews;
    if (filterClassId !== '') {
      const cid = parseInt(filterClassId, 10);
      results = results.filter((it) => it.class_id === cid);
    }
    if (filterStudentId !== '') {
      const sid = parseInt(filterStudentId, 10);
      results = results.filter((it) => it.student_id === sid);
    }
    if (filterFrom !== '') results = results.filter((it) => it.interview_date >= filterFrom);
    if (filterTo !== '') results = results.filter((it) => it.interview_date <= filterTo);
    const q = normalizeText(search.trim());
    if (q) {
      results = results.filter((it) => {
        const haystack = normalizeText(
          [it.main_subject, it.purposes, it.report, it.present_people.replace(/\n/g, ' '), studentName(it.student_id)].join(' '),
        );
        return haystack.includes(q);
      });
    }
    return sortDesc(results);
  }, [interviews, filterClassId, filterStudentId, filterFrom, filterTo, search, sortDesc, studentName]);

  const hasActiveFilters = filterClassId !== '' || filterStudentId !== '' || filterFrom !== '' || filterTo !== '' || search.trim() !== '';

  function resetFilters() {
    setFilterClassId('');
    setFilterStudentId('');
    setFilterFrom('');
    setFilterTo('');
    setSearch('');
  }

  // Élèves concernés par les entretiens d'une classe (au moins un entretien).
  const studentsOfClass = useCallback(
    (classId: number | 'historical') => {
      const list = classId === 'historical' ? classFolders.historical : classFolders.byClass.get(classId) ?? [];
      const byStudent = new Map<number, InterviewItem[]>();
      for (const it of list) {
        const arr = byStudent.get(it.student_id) ?? [];
        arr.push(it);
        byStudent.set(it.student_id, arr);
      }
      return Array.from(byStudent.entries())
        .map(([sid, items]) => ({
          studentId: sid,
          name: studentName(sid),
          student: studentMap.get(sid) ?? null,
          interviews: sortDesc(items),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    },
    [classFolders, studentMap, studentName, sortDesc],
  );

  function goTo(view: View, classId: number | null = null, studentId: number | null = null) {
    setView(view);
    setOpenClassId(classId);
    setOpenStudentId(studentId);
    // YP-94D : la sélection ne survit pas à un changement de dossier.
    setSelectMode(false);
    setSelectedIds(new Set());
    setPdfError(null);
  }

  // YP-93E3 : deep-link notification → ouverture automatique du bon dossier
  // (classe puis élève de l'entretien visé), surlignage de la carte.
  useEffect(() => {
    if (deepLinkConsumedRef.current) return;
    const raw = searchParams.get('interview');
    if (raw === null) return;
    const parsed = parseRecordId(raw);
    if (parsed.id === null) {
      deepLinkConsumedRef.current = true;
      setDeepLinkStatus('invalid');
      setSearchParams({}, { replace: true });
      return;
    }
    // Attendre la fin réelle du chargement (pas de délai fixe).
    if (loading) return;
    deepLinkConsumedRef.current = true;
    const target = interviews.find((it) => it.id === parsed.id);
    if (target) {
      setDeepLinkStatus('ok');
      // Navigation dans le dossier de l'élève, jamais la liste générale.
      const cls = target.class_id !== null ? classMap.get(target.class_id) : undefined;
      if (cls) {
        setView('student');
        setOpenClassId(cls.id);
        setOpenStudentId(target.student_id);
      } else {
        setView('all');
      }
      highlightRecordCard(parsed.id);
    } else {
      // Introuvable ou non visible pour le lecteur (filtre serveur) —
      // même message, jamais d'indice supplémentaire.
      setDeepLinkStatus('missing');
    }
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, loading, interviews, setSearchParams]);

  // Ouverture directe de la fiche depuis l'horaire (YP-36 P2)
  useEffect(() => {
    const state = (location.state ?? {}) as { openInterviewId?: number };
    if (state.openInterviewId && interviews.length > 0) {
      const target = interviews.find((it) => it.id === state.openInterviewId);
      if (target) openEditInterview(target);
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, interviews]);

  const formClassTeam = useMemo(() => {
    if (!form.class_id) return [];
    const cls = classes.find((c) => c.id === form.class_id);
    return (cls?.team ?? []).map((m, i) => {
      const name = m.name.trim();
      // Valeur enregistrée inchangée (« Fonction — Nom ») pour la conservation
      // historique ; l'affichage sépare nom (principal) et fonction (secondaire).
      return { id: i, label: name ? `${m.role} — ${name}` : m.role, name: name || m.role, role: name ? m.role : '' };
    });
  }, [form.class_id, classes]);

  // YP-94E : participants enregistrés dans l'entretien mais absents de l'équipe
  // actuelle (professionnel parti, fonction renommée) — affichés et précochés,
  // jamais effacés silencieusement.
  const historicalParticipants = useMemo(
    () =>
      form.present_people.filter(
        (p) =>
          p !== OTHER_LABEL &&
          !p.startsWith(OTHER_PREFIX) &&
          !FIXED_PARTICIPANTS.includes(p) &&
          !formClassTeam.some((m) => m.label === p),
      ),
    [form.present_people, formClassTeam],
  );

  // Classe de l'entretien introuvable dans les classes accessibles (échec de
  // chargement ou perte d'accès) : message discret, sélection jamais vidée.
  const teamLoadError = form.class_id !== null && form.class_id !== undefined && !classes.some((c) => c.id === form.class_id);

  function updateForm<K extends keyof InterviewForm>(key: K, value: InterviewForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function togglePresentPerson(label: string) {
    setForm((prev) => ({
      ...prev,
      present_people: prev.present_people.includes(label)
        ? prev.present_people.filter((p) => p !== label)
        : [...prev.present_people, label],
    }));
  }

  const otherChecked = form.present_people.some((p) => p === OTHER_LABEL || p.startsWith(OTHER_PREFIX));

  function toggleOther() {
    if (otherChecked) {
      setOtherDetail('');
      setForm((prev) => ({
        ...prev,
        present_people: prev.present_people.filter((p) => p !== OTHER_LABEL && !p.startsWith(OTHER_PREFIX)),
      }));
    } else {
      setForm((prev) => ({ ...prev, present_people: [...prev.present_people, OTHER_LABEL] }));
    }
  }

  function openNewInterview(prefill?: { studentId?: number; classId?: number | null }) {
    setEditingId(null);
    setSaveError(null);
    const f = emptyForm();
    if (prefill?.studentId) {
      const stu = studentMap.get(prefill.studentId);
      f.student_id = prefill.studentId;
      f.class_id = stu ? stu.class_id : prefill.classId ?? null;
    } else if (prefill?.classId !== undefined) {
      f.class_id = prefill.classId ?? null;
    }
    setForm(f);
    setOtherDetail('');
    setParticipantNotice(null);
    setModalOpen(true);
  }

  function openEditInterview(it: InterviewItem) {
    if (it.can_edit === false) return;
    setSaveError(null);
    setEditingId(it.id);
    setForm({
      student_id: it.student_id,
      class_id: it.class_id,
      interview_date: it.interview_date,
      interview_time: it.interview_time,
      main_subject: it.main_subject,
      present_people: (it.present_people ?? '').split('\n').filter(Boolean),
      purposes: it.purposes,
      report: it.report,
      important_for_replacement: it.important_for_replacement ?? false,
    });
    const otherLine = (it.present_people ?? '').split('\n').find((l) => l.startsWith(OTHER_PREFIX));
    setOtherDetail(otherLine ? otherLine.slice(OTHER_PREFIX.length) : '');
    setParticipantNotice(null);
    setModalOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const withoutOther = form.present_people.filter((p) => p !== OTHER_LABEL && !p.startsWith(OTHER_PREFIX));
      const otherLines = otherChecked
        ? [otherDetail.trim() ? OTHER_PREFIX + otherDetail.trim() : OTHER_LABEL]
        : [];
      const body = {
        student_id: form.student_id,
        class_id: form.class_id,
        interview_date: form.interview_date,
        interview_time: form.interview_time,
        main_subject: form.main_subject.trim(),
        present_people: [...withoutOther, ...otherLines].join('\n'),
        purposes: form.purposes,
        report: form.report,
        important_for_replacement: form.important_for_replacement,
      };
      let saved: InterviewItem | undefined;
      if (editingId) {
        saved = await interviewsApi.update(editingId, body);
      } else {
        saved = await interviewsApi.create(body);
      }
      setModalOpen(false);
      // YP-93F3 : notification UNIQUEMENT après confirmation serveur.
      if (saved?.id) {
        setNotifyTarget({ record_id: saved.id, class_id: saved.class_id ?? null });
        setNotifyAction(editingId ? 'updated' : 'created');
        setNotifyIntention(newNotifyIntention());
      }
      await loadInterviews();
    } catch (err) {
      // YP-95 : le refus serveur (droits, classe non autorisée, etc.) devient
      // visible dans la modale au lieu d'un échec silencieux.
      setSaveError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde. Vos droits ont peut-être changé — rechargez la page.');
    } finally { setSaving(false); }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await interviewsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadInterviews();
    } catch { /* ignore */ } finally { setDeleting(false); }
  }

  const canSave = form.student_id > 0 && !!form.interview_date;

  // YP-94C : les commentaires sont rechargés via la même API sécurisée que
  // l'affichage (droits serveur inchangés) — un commentaire non autorisé
  // pour le lecteur n'arrive jamais dans le PDF.
  const loadCommentsFor = useCallback(async (items: InterviewItem[]) => {
    const missing = items.filter((it) => !commentsCache.has(it.id));
    if (missing.length === 0) return;
    const results = await Promise.all(
      missing.map(async (it) => {
        try { return [it.id, await interviewCommentsApi.list(it.id)] as const; }
        catch { return [it.id, [] as InterviewCommentItem[]] as const; }
      }),
    );
    setCommentsCache((prev) => {
      const next = new Map(prev);
      for (const [id, list] of results) next.set(id, list);
      return next;
    });
  }, [commentsCache]);

  function exportPdf(items: InterviewItem[], kind: InterviewsPdfData['kind']) {
    setPdfError(null);
    if (items.length === 0) {
      setPdfError(kind === 'selection' ? 'Sélectionnez au moins un entretien à exporter.' : 'Aucun entretien à exporter.');
      return;
    }
    const ok = openInterviewsPdf({
      interviews: items,
      studentMap,
      classMap,
      commentsByInterview: commentsCache,
      kind,
    });
    if (!ok) setPdfError("Impossible d'ouvrir la fenêtre d'impression. Autorisez les pop-ups pour ce site.");
  }

  async function exportFiltered(items: InterviewItem[]) {
    setPdfError(null);
    try { await loadCommentsFor(items); } catch { /* le PDF reste généré sans commentaires manquants */ }
    exportPdf(items, 'filtered');
  }

  async function exportSelection(items: InterviewItem[]) {
    setPdfError(null);
    const selected = items.filter((it) => selectedIds.has(it.id));
    if (selected.length === 0) {
      setPdfError('Sélectionnez au moins un entretien à exporter.');
      return;
    }
    try { await loadCommentsFor(selected); } catch { /* idem */ }
    exportPdf(selected, 'selection');
  }

  async function exportSingle(it: InterviewItem) {
    setPdfError(null);
    try { await loadCommentsFor([it]); } catch { /* idem */ }
    exportPdf([it], 'single');
  }

  function toggleSelectMode() {
    setSelectMode((prev) => !prev);
    setSelectedIds(new Set());
    setPdfError(null);
  }

  function toggleSelected(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  // Carte d'entretien partagée par les vues « Tous » et « Élève ».
  function renderInterviewCard(it: InterviewItem) {
    const stu = studentMap.get(it.student_id);
    const cls = it.class_id ? classMap.get(it.class_id) : null;
    const cardTeamLabels = (cls?.team ?? []).map((m) => (m.name.trim() ? `${m.role} — ${m.name.trim()}` : m.role));
    const isSelected = selectMode && selectedIds.has(it.id);
    return (
      <div
        key={it.id}
        data-record-id={it.id}
        onClick={selectMode ? () => toggleSelected(it.id) : undefined}
        className={`group rounded-xl border bg-white p-4 shadow-sm transition hover:shadow-md ${selectMode ? 'cursor-pointer' : ''} ${isSelected ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'}`}
      >
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-3">
            {selectMode && (
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => toggleSelected(it.id)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Sélectionner l'entretien du ${it.interview_date}`}
                className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
            )}
            <StudentAvatar student={stu ?? null} size="md" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{it.main_subject || 'Sans sujet'}</h3>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                {view !== 'student' && <span>{stu ? `${stu.firstname} ${stu.lastname}` : 'Élève inconnu'}</span>}
                {cls && <span>· {cls.name}</span>}
                <span>· {formatDateFr(it.interview_date)}{it.interview_time ? ` · ${it.interview_time}` : ''}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            {!selectMode && it.can_edit !== false && (
              <>
                <button onClick={() => openEditInterview(it)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier" aria-label="Modifier">
                  <Pencil className="h-4 w-4" />
                </button>
                <button onClick={() => setDeleteTarget(it)} className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition" title="Supprimer" aria-label="Supprimer">
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
            {!selectMode && (
              <button onClick={() => exportSingle(it)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Exporter en PDF" aria-label="Exporter en PDF">
                <FileDown className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        {it.purposes && (
          <p className="text-sm text-slate-700 whitespace-pre-wrap mt-2"><span className="font-medium text-slate-500">Finalités : </span>{it.purposes}</p>
        )}
        {it.report && (
          <p className="text-sm text-slate-700 whitespace-pre-wrap mt-2">{it.report}</p>
        )}
        {it.present_people && (
          <div className="mt-2 flex items-center gap-1.5 border-t border-slate-100 pt-2 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5" />
            <span>Présents : {it.present_people.split('\n').join(', ')}</span>
          </div>
        )}

        <InterviewCommentsSection interviewId={it.id} teamLabels={cardTeamLabels} canComment={it.can_comment !== false} canDeleteOthers={it.can_edit === true} />
      </div>
    );
  }

  const openClass = openClassId !== null ? classMap.get(openClassId) ?? null : null;
  const openStudent = openStudentId !== null ? studentMap.get(openStudentId) ?? null : null;

  // Liste affichée selon la vue courante.
  const visibleInterviews: InterviewItem[] =
    view === 'all'
      ? filteredAll
      : view === 'student' && openClassId !== null && openStudentId !== null
        ? (studentsOfClass(openClassId).find((s) => s.studentId === openStudentId)?.interviews ?? [])
        : [];

  const subtitleByView =
    view === 'classes'
      ? 'Planifiez et documentez les entretiens avec les parents et intervenants, classe par classe'
      : view === 'all'
        ? 'Tous les entretiens accessibles, avec recherche multicritère'
        : 'Planifiez et documentez les entretiens avec les parents et intervenants';

  return (
    <AppLayout
      title="Entretien"
      subtitle={subtitleByView}
      actions={
        <button onClick={() => openNewInterview()} className="btn btn-md btn-primary">
          <Plus className="h-4 w-4" />
          Nouvel entretien
        </button>
      }
    >
      <DeepLinkBanner status={deepLinkStatus} />
      {/* YP-93F3 : notification volontaire des collègues après sauvegarde */}
      {notifyTarget && notifyIntention && (
        <NotifyColleaguesButton
          module="interview"
          targets={[notifyTarget]}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTarget(null)}
        />
      )}

      {/* YP-94D : bascule de vue + fil d'Ariane */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => goTo('classes')}
          className={`btn btn-md ${view === 'classes' || view === 'class' || view === 'student' ? 'btn-primary' : 'btn-secondary'}`}
          aria-current={view !== 'all' ? 'page' : undefined}
        >
          <Folder className="h-4 w-4" />
          Par classes
        </button>
        <button
          onClick={() => goTo('all')}
          className={`btn btn-md ${view === 'all' ? 'btn-primary' : 'btn-secondary'}`}
          aria-current={view === 'all' ? 'page' : undefined}
        >
          Tous les entretiens
        </button>
        {(view === 'class' || view === 'student') && openClass && (
          <nav aria-label="Fil d'Ariane" className="flex items-center gap-1 text-sm text-slate-500 ml-1 flex-wrap">
            <ChevronRight className="h-4 w-4 text-slate-300" />
            <button onClick={() => goTo('class', openClass.id)} className="rounded px-1 py-0.5 font-medium text-slate-700 hover:text-primary-600 hover:bg-primary-50 transition">
              {openClass.name}
            </button>
            {view === 'student' && openStudent && (
              <>
                <ChevronRight className="h-4 w-4 text-slate-300" />
                <span className="rounded px-1 py-0.5 font-medium text-slate-900">{openStudent.firstname} {openStudent.lastname}</span>
              </>
            )}
          </nav>
        )}
      </div>

      {/* VUE : dossiers de classes */}
      {view === 'classes' && !loading && (
        <div className="space-y-3">
          {classes
            .map((c) => ({ cls: c, items: classFolders.byClass.get(c.id) ?? [] }))
            .filter(({ items }) => items.length > 0)
            .sort((a, b) => a.cls.name.localeCompare(b.cls.name, 'fr'))
            .map(({ cls, items }) => {
              const studentCount = new Set(items.map((it) => it.student_id)).size;
              const isShared = cls.user_id !== user?.id;
              return (
                <button
                  key={cls.id}
                  onClick={() => goTo('class', cls.id)}
                  className="w-full flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:shadow-md hover:border-primary-300"
                >
                  <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary-50">
                    <Folder className="h-5 w-5 text-primary-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-slate-900">{cls.name}</h3>
                      {isShared && (
                        <span className="flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700">
                          <Users className="h-3 w-3" />
                          Partagée
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {items.length} entretien{items.length > 1 ? 's' : ''} · {studentCount} élève{studentCount > 1 ? 's' : ''} concerné{studentCount > 1 ? 's' : ''}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 flex-shrink-0 text-slate-300" />
                </button>
              );
            })}
          {classFolders.historical.length > 0 && (
            <button
              onClick={() => { setView('all'); setFilterClassId(''); setFilterStudentId(''); setSelectMode(false); setSelectedIds(new Set()); }}
              className="w-full flex items-center gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-left transition hover:border-slate-400"
            >
              <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100">
                <Folder className="h-5 w-5 text-slate-500" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-slate-700">Sans classe actuelle</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {classFolders.historical.length} entretien{classFolders.historical.length > 1 ? 's' : ''} historique{classFolders.historical.length > 1 ? 's' : ''} · consultables dans « Tous les entretiens »
                </p>
              </div>
              <ChevronRight className="h-5 w-5 flex-shrink-0 text-slate-300" />
            </button>
          )}
          {interviews.length === 0 && (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Handshake className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucun entretien</p>
              <p className="mt-1 text-sm text-slate-400">Créez le premier entretien avec « Nouvel entretien »</p>
            </div>
          )}
        </div>
      )}

      {/* VUE : élèves d'une classe */}
      {view === 'class' && openClass && !loading && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-sm text-slate-500">
              {studentsOfClass(openClass.id).length > 0
                ? `${studentsOfClass(openClass.id).length} élève${studentsOfClass(openClass.id).length > 1 ? 's' : ''} concerné${studentsOfClass(openClass.id).length > 1 ? 's' : ''} par les entretiens`
                : 'Aucun entretien pour cette classe'}
            </p>
            <button onClick={() => openNewInterview({ classId: openClass.id })} className="btn btn-md btn-secondary">
              <Plus className="h-4 w-4" />
              Nouvel entretien dans {openClass.name}
            </button>
          </div>
          {studentsOfClass(openClass.id).map((entry) => (
            <button
              key={entry.studentId}
              onClick={() => goTo('student', openClass.id, entry.studentId)}
              className="w-full flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:shadow-md hover:border-primary-300"
            >
              <StudentAvatar student={entry.student} size="md" />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-slate-900">{entry.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {entry.interviews.length} entretien{entry.interviews.length > 1 ? 's' : ''}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 flex-shrink-0 text-slate-300" />
            </button>
          ))}
        </div>
      )}

      {/* VUE : Tous les entretiens — recherche multicritère */}
      {view === 'all' && (
        <>
          <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="flt-classe" className="block text-xs font-medium text-slate-600 mb-1">Classe</label>
                <select
                  id="flt-classe"
                  value={filterClassId}
                  onChange={(e) => { setFilterClassId(e.target.value); setFilterStudentId(''); }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                >
                  <option value="">Toutes les classes</option>
                  {[...classes].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((c) => (
                    <option key={c.id} value={c.id}>{c.user_id !== user?.id ? '👥 ' : ''}{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="flt-eleve" className="block text-xs font-medium text-slate-600 mb-1">Élève</label>
                <select
                  id="flt-eleve"
                  value={filterStudentId}
                  onChange={(e) => setFilterStudentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                >
                  <option value="">Tous les élèves</option>
                  {Array.from(new Set(
                    interviews
                      .filter((it) => filterClassId === '' || it.class_id === parseInt(filterClassId, 10))
                      .map((it) => it.student_id),
                  ))
                    .sort((a, b) => studentName(a).localeCompare(studentName(b), 'fr'))
                    .map((sid) => (
                      <option key={sid} value={sid}>{studentName(sid)}</option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="flt-from" className="block text-xs font-medium text-slate-600 mb-1">Date de début</label>
                <input
                  id="flt-from"
                  type="date"
                  value={filterFrom}
                  onChange={(e) => setFilterFrom(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>
              <div>
                <label htmlFor="flt-to" className="block text-xs font-medium text-slate-600 mb-1">Date de fin</label>
                <input
                  id="flt-to"
                  type="date"
                  value={filterTo}
                  onChange={(e) => setFilterTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex-1 min-w-[200px] flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
                <Search className="h-4 w-4 text-slate-400 flex-shrink-0" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Recherche textuelle"
                  placeholder="Rechercher un élève, un sujet, un compte rendu, un participant..."
                  className="flex-1 rounded-lg border-0 py-1 text-sm focus:outline-none focus:ring-0"
                />
              </div>
              {hasActiveFilters && (
                <button onClick={resetFilters} className="btn btn-md btn-secondary">
                  <RotateCcw className="h-4 w-4" />
                  Réinitialiser les filtres
                </button>
              )}
            </div>
            {dateRangeInvalid && (
              <p className="text-xs text-danger-600">La date de début est postérieure à la date de fin. Aucun résultat ne peut correspondre.</p>
            )}
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-2">
            {!selectMode ? (
              <>
                <p className="text-sm text-slate-500 mr-auto">
                  {dateRangeInvalid ? 0 : filteredAll.length} entretien{filteredAll.length > 1 ? 's' : ''} trouvé{filteredAll.length > 1 ? 's' : ''}
                </p>
                <button onClick={toggleSelectMode} disabled={filteredAll.length === 0} className="btn btn-md btn-secondary">
                  <CheckSquare className="h-4 w-4" />
                  Sélectionner
                </button>
                <button
                  onClick={() => exportFiltered(filteredAll)}
                  disabled={filteredAll.length === 0}
                  className="btn btn-md btn-secondary"
                >
                  <FileDown className="h-4 w-4" />
                  Exporter les résultats en PDF
                </button>
              </>
            ) : (
              <>
                <button onClick={toggleSelectMode} className="btn btn-md btn-secondary">
                  Terminer
                </button>
                <button onClick={() => exportSelection(filteredAll)} className="btn btn-md btn-primary">
                  <FileDown className="h-4 w-4" />
                  Exporter la sélection en PDF{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
                </button>
              </>
            )}
            {pdfError && <p className="text-xs text-danger-600 w-full">{pdfError}</p>}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
            </div>
          ) : filteredAll.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Handshake className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">
                {dateRangeInvalid
                  ? 'Dates de la période invalides'
                  : hasActiveFilters
                    ? 'Aucun entretien ne correspond aux filtres'
                    : 'Aucun entretien'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">{filteredAll.map(renderInterviewCard)}</div>
          )}
        </>
      )}

      {/* VUE : entretiens de l'élève */}
      {view === 'student' && openClass && openStudentId !== null && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <p className="text-sm text-slate-500 mr-auto">
              {visibleInterviews.length} entretien{visibleInterviews.length > 1 ? 's' : ''} pour cet élève
            </p>
            {!selectMode ? (
              <button onClick={toggleSelectMode} disabled={visibleInterviews.length === 0} className="btn btn-md btn-secondary">
                <CheckSquare className="h-4 w-4" />
                Sélectionner
              </button>
            ) : (
              <>
                <button onClick={toggleSelectMode} className="btn btn-md btn-secondary">
                  Terminer
                </button>
                <button onClick={() => exportSelection(visibleInterviews)} className="btn btn-md btn-primary">
                  <FileDown className="h-4 w-4" />
                  Exporter la sélection en PDF{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
                </button>
              </>
            )}
            <button onClick={() => openNewInterview({ studentId: openStudentId })} className="btn btn-md btn-secondary">
              <Plus className="h-4 w-4" />
              Nouvel entretien
            </button>
            {pdfError && <p className="text-xs text-danger-600 w-full">{pdfError}</p>}
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
            </div>
          ) : visibleInterviews.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Handshake className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucun entretien pour cet élève</p>
            </div>
          ) : (
            <div className="space-y-3">{visibleInterviews.map(renderInterviewCard)}</div>
          )}
        </>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl max-h-[92vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <Handshake className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingId ? "Modifier l'entretien" : 'Nouvel entretien'}
                </h2>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Élève</label>
                <select
                  value={form.student_id || ''}
                  onChange={(e) => {
                    const sid = parseInt(e.target.value, 10);
                    const stu = students.find((s) => s.id === sid) ?? null;
                    const newClassId = stu ? stu.class_id : null;
                    // YP-94E : si des professionnels d'une autre équipe étaient cochés,
                    // avertir explicitement au lieu de perdre la sélection en silence.
                    const keptTeam = form.present_people.filter((p) => formClassTeam.some((m) => m.label === p));
                    if (keptTeam.length > 0 && newClassId !== form.class_id) {
                      setParticipantNotice(`Participants de l'ancienne classe retirés : ${keptTeam.join(', ')}. Recochez les professionnels de la nouvelle classe si nécessaire.`);
                    } else {
                      setParticipantNotice(null);
                    }
                    setOtherDetail('');
                    setForm((prev) => ({
                      ...prev,
                      student_id: sid,
                      class_id: newClassId,
                      present_people: prev.present_people.filter((p) => !formClassTeam.some((m) => m.label === p)),
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                >
                  <option value="">— Sélectionner —</option>
                  {classes.map((c) => (
                    <optgroup key={c.id} label={c.name}>
                      {students.filter((s) => s.class_id === c.id).map((s) => (
                        <option key={s.id} value={s.id}>{s.firstname} {s.lastname}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.interview_date}
                    onChange={(e) => updateForm('interview_date', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Heure</label>
                  <input
                    type="time"
                    value={form.interview_time}
                    onChange={(e) => updateForm('interview_time', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Sujet principal</label>
                <AutoTextarea
                  value={form.main_subject}
                  onChange={(e) => updateForm('main_subject', e.target.value)}
                  placeholder="Ex: Suivi de la progression, comportement..."
                  rows={1}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Participants présents</label>
                {participantNotice && (
                  <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{participantNotice}</p>
                )}
                <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {/* YP-94E : groupe Famille et élève */}
                  <div className="p-2">
                    <p className="flex items-center gap-1.5 px-1.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Heart className="h-3.5 w-3.5" />
                      Famille et élève
                    </p>
                    <div className="grid grid-cols-2 gap-x-3">
                      {FIXED_PARTICIPANTS.map((label) => (
                        <label key={label} className={`flex items-center gap-2 px-1.5 py-1.5 text-sm cursor-pointer rounded transition hover:bg-slate-50 ${form.present_people.includes(label) ? 'bg-primary-50' : ''}`}>
                          <input
                            type="checkbox"
                            checked={form.present_people.includes(label)}
                            onChange={() => togglePresentPerson(label)}
                            className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                          />
                          <span className="text-slate-700">{label}</span>
                        </label>
                      ))}
                    </div>
                    <label className={`flex items-center gap-2 px-1.5 py-1.5 mt-1 text-sm cursor-pointer rounded transition hover:bg-slate-50 ${otherChecked ? 'bg-primary-50' : ''}`}>
                      <input
                        type="checkbox"
                        checked={otherChecked}
                        onChange={toggleOther}
                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                      />
                      <span className="text-slate-700">{OTHER_LABEL}</span>
                    </label>
                    {otherChecked && (
                      <input
                        type="text"
                        value={otherDetail}
                        onChange={(e) => setOtherDetail(e.target.value)}
                        placeholder="Préciser"
                        aria-label="Préciser l'autre participant"
                        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                      />
                    )}
                  </div>
                  {/* YP-94E : groupe Professionnels de la classe */}
                  <div className="p-2">
                    <p className="flex items-center gap-1.5 px-1.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Briefcase className="h-3.5 w-3.5" />
                      Professionnels de la classe
                    </p>
                    {teamLoadError ? (
                      <p className="px-1.5 py-1 text-xs text-slate-400">Impossible de charger l'équipe de cette classe.</p>
                    ) : formClassTeam.length > 0 ? (
                      <div className="max-h-48 overflow-y-auto">
                        {formClassTeam.map((m) => (
                          <label key={m.id} className={`flex items-center gap-2.5 px-1.5 py-1.5 text-sm cursor-pointer rounded transition hover:bg-slate-50 ${form.present_people.includes(m.label) ? 'bg-primary-50' : ''}`}>
                            <input
                              type="checkbox"
                              checked={form.present_people.includes(m.label)}
                              onChange={() => togglePresentPerson(m.label)}
                              className="h-4 w-4 flex-shrink-0 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                            />
                            <span className="min-w-0">
                              <span className="block text-slate-700 leading-tight">{m.name}</span>
                              {m.role && <span className="block text-[11px] text-slate-400 leading-tight mt-0.5">{m.role}</span>}
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="px-1.5 py-1 text-xs text-slate-400">Aucun professionnel enregistré pour cette classe.</p>
                    )}
                    {/* Participants historiques hors équipe actuelle : conservés et précochés */}
                    {historicalParticipants.length > 0 && (
                      <div className="mt-2 border-t border-slate-100 pt-2">
                        <p className="flex items-center gap-1.5 px-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          <History className="h-3.5 w-3.5" />
                          Autres participants enregistrés
                        </p>
                        {historicalParticipants.map((label) => (
                          <label key={label} className="flex items-center gap-2.5 px-1.5 py-1.5 text-sm cursor-pointer rounded bg-primary-50 transition hover:bg-slate-50">
                            <input
                              type="checkbox"
                              checked
                              onChange={() => togglePresentPerson(label)}
                              className="h-4 w-4 flex-shrink-0 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                            />
                            <span className="min-w-0">
                              <span className="block text-slate-700 leading-tight">{label}</span>
                              <span className="block text-[11px] text-slate-400 leading-tight mt-0.5">Participant historique</span>
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {!form.student_id ? (
                  <p className="text-xs text-slate-400 mt-1.5">Sélectionnez un élève pour voir aussi les membres de son équipe de classe.</p>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Finalités</label>
                <AutoTextarea
                  value={form.purposes}
                  onChange={(e) => updateForm('purposes', e.target.value)}
                  placeholder="Finalités de l'entretien..."
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Compte rendu</label>
                <AutoTextarea
                  value={form.report}
                  onChange={(e) => updateForm('report', e.target.value)}
                  placeholder="Compte rendu de l'entretien..."
                  rows={5}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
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
                    <span className="block text-xs text-danger-600">Coché, cet entretien sera affiché en tête de l'assistant de remplacement et du dossier PDF.</span>
                  </span>
                </label>
              </div>
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              {saveError && <p className="mr-auto text-xs text-danger-600 max-w-[60%] text-left">{saveError}</p>}
              <button onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                Annuler
              </button>
              <button onClick={handleSave} disabled={!canSave || saving} className="btn btn-md btn-primary">
                {editingId ? 'Mettre à jour' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer cet entretien ?"
        message="Voulez-vous vraiment supprimer cet entretien ?"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
