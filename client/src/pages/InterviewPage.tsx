import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Handshake, FileDown, Pencil, Plus, Search, Trash2, Users, X, CheckSquare } from 'lucide-react';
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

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

  // YP-93E3 : deep-link notification → carte de l'entretien visé. La carte affiche
  // déjà tout le contenu en consultation (le bouton d'édition, lui, reste régi par
  // can_edit) : on cible et on surligne, jamais le formulaire. L'API ne filtre pas
  // par année du lecteur (YP-86J) — la visibilité reste décidée par le serveur.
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
      highlightRecordCard(parsed.id);
    } else {
      // Introuvable ou non visible pour le lecteur (filtre serveur) —
      // même message, jamais d'indice supplémentaire.
      setDeepLinkStatus('missing');
    }
    setSearchParams({}, { replace: true });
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

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const formClassTeam = useMemo(() => {
    if (!form.class_id) return [];
    const cls = classes.find((c) => c.id === form.class_id);
    return (cls?.team ?? []).map((m, i) => ({ id: i, label: m.name.trim() ? `${m.role} — ${m.name.trim()}` : m.role }));
  }, [form.class_id, classes]);

  const sortedInterviews = useMemo(() => {
    let results = [...interviews];
    const q = search.trim().toLowerCase();
    if (q) {
      results = results.filter((it) => {
        const stu = studentMap.get(it.student_id);
        return (
          it.main_subject.toLowerCase().includes(q) ||
          it.purposes.toLowerCase().includes(q) ||
          it.report.toLowerCase().includes(q) ||
          (stu && `${stu.firstname} ${stu.lastname}`.toLowerCase().includes(q))
        );
      });
    }
    return results.sort((a, b) => {
      const dateCmp = b.interview_date.localeCompare(a.interview_date);
      if (dateCmp !== 0) return dateCmp;
      return b.interview_time.localeCompare(a.interview_time) || (b.id - a.id);
    });
  }, [interviews, search, studentMap]);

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

  function openNewInterview() {
    setEditingId(null);
    setForm(emptyForm());
    setOtherDetail('');
    setModalOpen(true);
  }

  function openEditInterview(it: InterviewItem) {
    if (it.can_edit === false) return;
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
      // YP-93F3 : offre de notification UNIQUEMENT après confirmation serveur,
      // avec l'ID réellement retourné et la classe réellement enregistrée.
      if (saved?.id) {
        setNotifyTarget({ record_id: saved.id, class_id: saved.class_id ?? null });
        setNotifyAction(editingId ? 'updated' : 'created');
        setNotifyIntention(newNotifyIntention());
      }
      await loadInterviews();
    } catch { /* ignore */ } finally { setSaving(false); }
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

  async function exportFiltered() {
    setPdfError(null);
    try { await loadCommentsFor(sortedInterviews); } catch { /* le PDF reste généré sans commentaires manquants */ }
    exportPdf(sortedInterviews, 'filtered');
  }

  async function exportSelection() {
    setPdfError(null);
    const items = sortedInterviews.filter((it) => selectedIds.has(it.id));
    if (items.length === 0) {
      setPdfError('Sélectionnez au moins un entretien à exporter.');
      return;
    }
    try { await loadCommentsFor(items); } catch { /* idem */ }
    exportPdf(items, 'selection');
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

  return (
    <AppLayout
      title="Entretien"
      subtitle="Planifiez et documentez les entretiens avec les parents et intervenants, élève par élève"
      actions={
        <button onClick={openNewInterview} className="btn btn-md btn-primary">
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
      {/* Search */}
      <div className="mb-6 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <Search className="h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un élève, un sujet, un compte rendu..."
          className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
        />
      </div>

      {/* YP-94C : barre d'export PDF */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {!selectMode ? (
          <>
            <button onClick={toggleSelectMode} className="btn btn-md btn-secondary">
              <CheckSquare className="h-4 w-4" />
              Sélectionner
            </button>
            <button
              onClick={exportFiltered}
              disabled={!loading && sortedInterviews.length === 0}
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
            <button onClick={exportSelection} className="btn btn-md btn-primary">
              <FileDown className="h-4 w-4" />
              Exporter la sélection en PDF{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
            </button>
          </>
        )}
        {pdfError && <p className="text-xs text-danger-600">{pdfError}</p>}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
        </div>
      ) : sortedInterviews.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Handshake className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">
            {search ? 'Aucun entretien ne correspond à la recherche' : 'Aucun entretien'}
          </p>
          {!search && <p className="mt-1 text-sm text-slate-400">Créez le premier entretien avec « Nouvel entretien »</p>}
        </div>
      ) : (
        <div className="space-y-3">
          {sortedInterviews.map((it) => {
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
                        className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                      />
                    )}
                    <StudentAvatar student={stu ?? null} size="md" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{it.main_subject || 'Sans sujet'}</h3>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                        <span>{stu ? `${stu.firstname} ${stu.lastname}` : 'Élève inconnu'}</span>
                        {cls && <span>· {cls.name}</span>}
                        <span>· {formatDateFr(it.interview_date)}{it.interview_time ? ` · ${it.interview_time}` : ''}</span>
                      </div>
                    </div>
                  </div>
                  {!selectMode && it.can_edit !== false && (
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                      <button onClick={() => openEditInterview(it)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => setDeleteTarget(it)} className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition" title="Supprimer">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  {!selectMode && (
                    <button onClick={() => exportSingle(it)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition flex-shrink-0" title="Exporter en PDF">
                      <FileDown className="h-4 w-4" />
                    </button>
                  )}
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
          })}
        </div>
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
                    setOtherDetail('');
                    setForm((prev) => ({ ...prev, student_id: sid, class_id: stu ? stu.class_id : null, present_people: [] }));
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
                <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                  <div className="grid grid-cols-2 gap-x-3 p-2">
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
                  <div className="p-2">
                    <label className={`flex items-center gap-2 px-1.5 py-1.5 text-sm cursor-pointer rounded transition hover:bg-slate-50 ${otherChecked ? 'bg-primary-50' : ''}`}>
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
                        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                      />
                    )}
                  </div>
                  {formClassTeam.length > 0 && (
                    <div className="max-h-48 overflow-y-auto">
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
                {!form.student_id ? (
                  <p className="text-xs text-slate-400 mt-1.5">Sélectionnez un élève pour voir aussi les membres de son équipe de classe.</p>
                ) : formClassTeam.length === 0 ? (
                  <p className="text-xs text-slate-400 mt-1.5">Aucun membre d'équipe défini pour la classe de cet élève (à configurer dans le module Classes).</p>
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
