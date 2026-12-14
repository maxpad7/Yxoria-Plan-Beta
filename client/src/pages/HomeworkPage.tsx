import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookCheck, Check, CheckCheck, XCircle, FileDown, Pencil as PencilIcon,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { useSchoolYear } from '@/lib/school-year-context';
import { parseRecordId, DeepLinkBanner, highlightRecordCard, type DeepLinkStatus } from '@/lib/deep-link';
import {
  homeworkApi, classesApi, studentsApi,
  type HomeworkItem, type ClassItem, type StudentItem,
} from '@/lib/api';
import {
  FicheTab, DiffTab,
  getNextWeekMonday, addDays, formatDate, getWeekStartFromDate, HOMEWORK_DAYS, HOMEWORK_TYPES,
} from '@/components/homework-tabs';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';

type Tab = 'fiche' | 'differenciation' | 'suivi';

export default function HomeworkPage() {
  const { activeYearId, schoolYears } = useSchoolYear();
  const [searchParams, setSearchParams] = useSearchParams();

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [homeworks, setHomeworks] = useState<HomeworkItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [weekStart, setWeekStart] = useState<Date>(getNextWeekMonday());
  const [tab, setTab] = useState<Tab>('fiche');
  const [loading, setLoading] = useState(true);

  // YP-93E2 : deep-link notification → devoir exact (classe + semaine réelle + record_id).
  const deepLink = useMemo(() => ({
    cls: parseRecordId(searchParams.get('class')),
    week: searchParams.get('week'),
    record: parseRecordId(searchParams.get('record_id')),
  }), [searchParams]);
  const deepLinkActive = deepLink.cls.id !== null && deepLink.record.id !== null;
  const deepLinkConsumedRef = useRef(false);
  const initialClassAppliedRef = useRef(false);
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');

  const weekStartStr = formatDate(weekStart);
  const activeYear = schoolYears.find((y) => y.id === activeYearId) ?? null;
  const selectedClassName = classes.find((c) => c.id === selectedClassId)?.name ?? '';

  // Load classes
  const loadClasses = useCallback(async () => {
    // En deep-link : ne pas préselectionner une classe de l'année du lecteur (YP-86J),
    // la classe du devoir est imposée par l'effet deep-link.
    if (deepLinkActive) { setLoading(false); return; }
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data);
      const urlClass = searchParams.get('class');
      if (urlClass) {
        const cid = parseInt(urlClass, 10);
        if (data.some((c) => c.id === cid)) setSelectedClassId(cid);
        else if (data.length > 0) setSelectedClassId(data[0].id);
      } else if (data.length > 0 && !selectedClassId) {
        const primary = data.find((c) => !('shared' in c && c.shared) && c.is_primary === true);
        setSelectedClassId(primary ? primary.id : data[0].id);
      }
    } catch { setClasses([]); }
  }, [activeYearId, searchParams, selectedClassId, deepLinkActive]);

  const loadStudents = useCallback(async () => {
    if (!selectedClassId) { setStudents([]); return; }
    try { const data = await studentsApi.list(selectedClassId); setStudents(data); }
    catch { setStudents([]); }
  }, [selectedClassId]);

  const loadHomeworks = useCallback(async () => {
    // Ne plus exiger activeYearId : un devoir créé sans année active (school_year_id null)
    // doit rester visible ; on filtre sur l'année seulement si elle est définie.
    if (!selectedClassId) { setHomeworks([]); setLoading(false); return; }
    // En deep-link : ne pas filtrer par l'année du lecteur (YP-86J).
    if (deepLinkActive) {
      setLoading(true);
      try {
        const data = await homeworkApi.list({ class_id: selectedClassId, week_start: weekStartStr });
        setHomeworks(data);
      } catch { setHomeworks([]); }
      finally { setLoading(false); }
      return;
    }
    setLoading(true);
    try {
      const data = await homeworkApi.list({
        ...(activeYearId ? { school_year_id: activeYearId } : {}),
        class_id: selectedClassId,
        week_start: weekStartStr,
      });
      setHomeworks(data);
    } catch { setHomeworks([]); }
    finally { setLoading(false); }
  }, [selectedClassId, activeYearId, weekStartStr, deepLinkActive]);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { loadStudents(); }, [loadStudents]);
  useEffect(() => { loadHomeworks(); }, [loadHomeworks]);

  // YP-93E2 : effet deep-link unique — classe, semaine réelle du devoir, puis
  // vérification de l'enregistrement dans la charge filtrée côté serveur.
  useEffect(() => {
    if (deepLinkConsumedRef.current) return;
    // Paramètres invalides (ids non numériques, semaine absente) → message explicite.
    if (searchParams.get('class') !== null && deepLink.cls.id === null) {
      deepLinkConsumedRef.current = true;
      setDeepLinkStatus('invalid');
      setSearchParams({}, { replace: true });
      return;
    }
    if (searchParams.get('record_id') !== null && deepLink.record.id === null) {
      deepLinkConsumedRef.current = true;
      setDeepLinkStatus('invalid');
      setSearchParams({}, { replace: true });
      return;
    }
    if (!deepLinkActive) return;
    const weekParam = deepLink.week;
    if (!weekParam || Number.isNaN(getWeekStartFromDate(weekParam).getTime())) {
      deepLinkConsumedRef.current = true;
      setDeepLinkStatus('invalid');
      setSearchParams({}, { replace: true });
      return;
    }
    // Attendre la fin réelle du chargement (pas de délai fixe, §15).
    if (loading) return;
    deepLinkConsumedRef.current = true;
    setSelectedClassId(deepLink.cls.id);
    setWeekStart(getWeekStartFromDate(weekParam));
    const targetId = deepLink.record.id as number;
    // Vérification différée : la liste de devoirs de la classe/semaine ciblées
    // est rechargée par les effets ci-dessus ; on vérifie dedans (serveur = autorité).
    const check = async () => {
      try {
        const data = await homeworkApi.list({ class_id: deepLink.cls.id as number, week_start: formatDate(getWeekStartFromDate(weekParam)) });
        const found = data.some((h) => h.id === targetId);
        if (found) {
          setDeepLinkStatus('ok');
          highlightRecordCard(targetId);
        } else {
          setDeepLinkStatus('missing');
        }
      } catch {
        setDeepLinkStatus('revoked');
      }
    };
    check();
    setSearchParams({}, { replace: true });
  }, [deepLink, deepLinkActive, loading, searchParams, setSearchParams]);

  useRefreshOnFocus(() => {
    loadClasses();
    loadHomeworks();
  });

  // Group homeworks by day for suivi tab
  const homeworksByDay = useMemo(() => {
    const map: Record<string, HomeworkItem[]> = {};
    for (const day of HOMEWORK_DAYS) map[day] = [];
    for (const hw of homeworks) if (map[hw.day_of_week]) map[hw.day_of_week].push(hw);
    return map;
  }, [homeworks]);

  const allWeekHomeworks = useMemo(() => {
    return HOMEWORK_DAYS.flatMap((day) => homeworksByDay[day] ?? []);
  }, [homeworksByDay]);

  async function toggleTracking(hwId: number, studentId: number) {
    const hw = homeworks.find((h) => h.id === hwId);
    if (!hw) return;
    const existing = hw.tracking.find((t) => t.student_id === studentId);
    const newStatus = existing?.status === 'done' ? 'not_done' : 'done';
    const newTracking = existing
      ? hw.tracking.map((t) => t.student_id === studentId ? { ...t, status: newStatus as 'done' | 'not_done' } : t)
      : [...hw.tracking, { student_id: studentId, status: newStatus as 'done' | 'not_done' }];
    try { await homeworkApi.update(hwId, { tracking: newTracking }); await loadHomeworks(); }
    catch { /* ignore */ }
  }

  async function toggleAllTracking(hwId: number) {
    const hw = homeworks.find((h) => h.id === hwId);
    if (!hw || students.length === 0) return;
    const allDone = students.every((s) => hw.tracking.find((t) => t.student_id === s.id)?.status === 'done');
    const newStatus: 'done' | 'not_done' = allDone ? 'not_done' : 'done';
    const tracked = new Map(hw.tracking.map((t) => [t.student_id, t]));
    const newTracking = students.map((s) => {
      const existing = tracked.get(s.id);
      return existing
        ? { ...existing, status: newStatus as 'done' | 'not_done' }
        : { student_id: s.id, status: newStatus as 'done' | 'not_done' };
    });
    try { await homeworkApi.update(hwId, { tracking: newTracking }); await loadHomeworks(); }
    catch { /* ignore */ }
  }

  return (
    <AppLayout
      title="Devoirs"
      subtitle="Préparez la fiche de devoirs de la semaine"
    >
      <DeepLinkBanner status={deepLinkStatus} />
      {/* Tabs */}
      <div className="mb-6 flex gap-1 border-b border-slate-200">
        <button onClick={() => setTab('fiche')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition ${tab === 'fiche' ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
          Fiche de devoirs
        </button>
        <button onClick={() => setTab('differenciation')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition ${tab === 'differenciation' ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
          Différenciation et remarques
        </button>
        <button onClick={() => setTab('suivi')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition ${tab === 'suivi' ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
          Suivi des devoirs
        </button>
      </div>

      {tab === 'fiche' && (
        <FicheTab
          classes={classes}
          students={students}
          homeworks={homeworks}
          selectedClassId={selectedClassId}
          setSelectedClassId={setSelectedClassId}
          weekStart={weekStart}
          setWeekStart={setWeekStart}
          loading={loading}
          activeYearId={activeYearId}
          activeYearName={activeYear?.name ?? '—'}
          selectedClassName={selectedClassName}
          loadHomeworks={loadHomeworks}
          loadStudents={loadStudents}
        />
      )}

      {tab === 'differenciation' && (
        <DiffTab
          classes={classes}
          students={students}
          homeworks={homeworks}
          selectedClassId={selectedClassId}
          setSelectedClassId={setSelectedClassId}
          weekStart={weekStart}
          setWeekStart={setWeekStart}
          activeYearId={activeYearId}
          activeYearName={activeYear?.name ?? '—'}
          selectedClassName={selectedClassName}
          loadStudents={loadStudents}
          loadHomeworks={loadHomeworks}
        />
      )}

      {tab === 'suivi' && (
        <div>
          {/* Week nav + class selector for suivi */}
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <button onClick={() => setWeekStart(addDays(weekStart, -7))} className="p-2 rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50">
                ←
              </button>
              <div className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-medium text-slate-700 min-w-[200px] text-center">
                {weekStart.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} – {addDays(weekStart, 4).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
              </div>
              <button onClick={() => setWeekStart(addDays(weekStart, 7))} className="p-2 rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50">
                →
              </button>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <label className="text-sm text-slate-500">Classe :</label>
              <select value={selectedClassId ?? ''} onChange={(e) => setSelectedClassId(parseInt(e.target.value, 10) || null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                <option value="">— Sélectionner —</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{('shared' in c && c.shared) ? '👥 ' : ''}{c.name}</option>)}
              </select>
            </div>
          </div>

          {!selectedClassId ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <BookCheck className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Sélectionnez une classe pour commencer</p>
            </div>
          ) : allWeekHomeworks.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <BookCheck className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucun devoir cette semaine</p>
            </div>
          ) : students.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <p className="text-sm font-medium text-slate-600">Aucun élève dans cette classe</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="sticky left-0 z-10 bg-slate-50 px-3 py-3 text-left font-semibold text-slate-600 min-w-[160px]">Élève</th>
                    {allWeekHomeworks.map((hw) => {
                      const typeInfo = HOMEWORK_TYPES.find((t) => t.value === hw.homework_type);
                      const TypeIcon = typeInfo?.icon ?? PencilIcon;
                      const allDone = students.every((s) => hw.tracking.find((t) => t.student_id === s.id)?.status === 'done');
                      return (
                        <th key={hw.id} className="px-2 py-3 text-center min-w-[100px]" title={hw.content}>
                          <div className="flex flex-col items-center gap-1">
                            <span className="text-[10px] text-slate-400">{hw.day_of_week}</span>
                            <TypeIcon className="h-3.5 w-3.5 text-slate-500" />
                            <span className="text-xs font-semibold text-slate-700 truncate max-w-[90px]">{hw.discipline === 'Autres' && hw.custom_discipline ? hw.custom_discipline : hw.discipline}</span>
                            {hw.content && hw.content.trim() && (
                              <span className="text-[11px] font-bold text-slate-900 max-w-[90px] leading-snug whitespace-normal line-clamp-2">{hw.content.trim()}</span>
                            )}
                            <button onClick={() => toggleAllTracking(hw.id)}
                              className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition ${allDone ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                              title={allDone ? 'Tout décocher' : 'Valider tout le monde'}>
                              <CheckCheck className="h-3 w-3" />
                              {allDone ? 'Tout décocher' : 'Tout validé'}
                            </button>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, sIdx) => (
                    <tr key={s.id} className={sIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                      <td className={`sticky left-0 z-10 px-3 py-2.5 font-medium text-slate-700 ${sIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
                        {s.firstname} {s.lastname}
                      </td>
                      {allWeekHomeworks.map((hw) => {
                        const tracking = hw.tracking.find((t) => t.student_id === s.id);
                        const isDone = tracking?.status === 'done';
                        return (
                          <td key={hw.id} className="px-2 py-2.5 text-center">
                            <button onClick={() => toggleTracking(hw.id, s.id)}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition ${isDone ? 'bg-green-100 text-green-600 hover:bg-green-200' : 'bg-danger-100 text-danger-500 hover:bg-danger-200'}`}
                              title={isDone ? 'Rendu' : 'Non rendu'}>
                              {isDone ? <Check className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {students.length > 0 && allWeekHomeworks.length > 0 && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">Export individuel PDF</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {students.map((s) => (
                  <button key={s.id}
                    onClick={() => {
                      // Delegate to DiffTab's export — but we need a standalone export here
                      // For now, switch to differenciation tab where per-student PDF is available
                      setTab('differenciation');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50">
                    <FileDown className="h-3.5 w-3.5" />
                    {s.firstname} {s.lastname}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-400">Sélectionnez un élève dans l'onglet « Différenciation et remarques » pour exporter son PDF personnalisé.</p>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
