import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import {
  Archive, Loader2, AlertTriangle, FileText, Download, History,
  Upload, X, ChevronRight, BookOpen, ClipboardList, CalendarDays,
  Search, ArrowLeft, Printer, Clock, CheckCircle2, AlertCircle,
  Circle, XCircle, TrendingUp, GraduationCap, MessageSquareText,
  Handshake,
} from 'lucide-react';
import {
  passationApi, gradeAdaptedBadgeClass,
  BEHAVIOR_TYPE_LABELS, BEHAVIOR_TYPE_STYLES, BEHAVIOR_TYPES,
  type BehaviorType,
  type StudentArchiveSummary, type StudentArchiveDetail,
  type PassationDocument, type PassationFile,
  type ArchivedSemesterAverage,
} from '@/lib/api';
import { useNotesPref } from '@/lib/notes-preferences';
import { semesterLabel, scoreColor, formatHundredth } from '@/lib/notes-averages';
// YP-70 : systèmes d'évaluation — source unique
import { normalizeGradingSystem, semesterIsNumeric, roundOfficial, formatOfficial, appreciationLabel } from '@/lib/grading-system';
import { absenceDayPeriodLabel } from '@/lib/api';

// YP-92B : nouvelle rubrique Comportement (bilans archivés)
// YP-94G : rubrique Entretiens (entretiens archivés avec commentaires)
type ArchiveRubric = 'observations' | 'trackings' | 'evaluations' | 'absences' | 'documents' | 'notes' | 'behavior' | 'interviews';

// ============================================================
// ARCHIVES TAB — hierarchical read-only history
// ============================================================

export function ArchivesTab({ studentId, onError }: {
  studentId: number;
  onError: (msg: string) => void;
}) {
  const [archives, setArchives] = useState<StudentArchiveSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<StudentArchiveDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeRubric, setActiveRubric] = useState<ArchiveRubric | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await passationApi.listArchives(studentId);
      setArchives(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors du chargement des archives');
    } finally {
      setLoading(false);
    }
  }, [studentId, onError]);

  useEffect(() => { load(); }, [load]);

  async function openArchive(archiveId: number) {
    setLoadingDetail(true);
    try {
      const detail = await passationApi.getArchive(studentId, archiveId);
      setSelected(detail);
      setActiveRubric(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors du chargement de l\'archive');
    } finally {
      setLoadingDetail(false);
    }
  }

  function backToYears() {
    setSelected(null);
    setActiveRubric(null);
  }

  function backToOverview() {
    setActiveRubric(null);
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-slate-300" /></div>;
  }

  // LEVEL 3: Rubric detail (full items list with search)
  if (selected && activeRubric) {
    if (activeRubric === 'notes') {
      return (
        <NotesArchiveDetail
          archive={selected}
          onBack={backToOverview}
          onPrint={() => printRubric(selected, 'notes')}
        />
      );
    }
    return (
      <RubricDetail
        archive={selected}
        rubric={activeRubric}
        studentId={studentId}
        onBack={backToOverview}
        onPrint={() => printRubric(selected, activeRubric)}
        onError={onError}
      />
    );
  }

  // LEVEL 2: Year overview (rubriques cards)
  if (selected) {
    const data = selected.data;
    const sum = selected.summary;
    const notesData = (data.notes ?? []) as ArchivedSemesterAverage[];
    const notesCount = notesData.reduce((acc, s) => acc + Object.keys(s.disciplines).length, 0);
    const rubrics: { key: ArchiveRubric; label: string; count: number; icon: React.ReactNode; color: string }[] = [
      { key: 'observations', label: 'Observations', count: data.observations.length, icon: <BookOpen className="h-5 w-5" />, color: 'bg-blue-50 text-blue-600' },
      { key: 'trackings', label: 'Suivis', count: data.trackings.length, icon: <ClipboardList className="h-5 w-5" />, color: 'bg-violet-50 text-violet-600' },
      { key: 'evaluations', label: 'Évaluations', count: data.evaluations.length, icon: <FileText className="h-5 w-5" />, color: 'bg-primary-50 text-primary-600' },
      { key: 'notes', label: 'Moyennes', count: notesCount, icon: <GraduationCap className="h-5 w-5" />, color: 'bg-emerald-50 text-emerald-600' },
      { key: 'absences', label: 'Absences', count: data.absences.length, icon: <CalendarDays className="h-5 w-5" />, color: 'bg-orange-50 text-orange-600' },
      { key: 'documents', label: 'Documents', count: selected.documents.length, icon: <FileText className="h-5 w-5" />, color: 'bg-slate-100 text-slate-600' },
      { key: 'behavior', label: 'Comportement', count: (data.behavior_reports ?? []).length, icon: <MessageSquareText className="h-5 w-5" />, color: 'bg-rose-50 text-rose-600' },
      { key: 'interviews', label: 'Entretiens', count: (data.interviews ?? []).length, icon: <Handshake className="h-5 w-5" />, color: 'bg-teal-50 text-teal-600' },
    ];

    return (
      <div className="space-y-6">
        {/* Breadcrumb + header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <button onClick={backToYears} className="text-slate-500 hover:text-primary-600">Archives</button>
            <ChevronRight className="h-4 w-4 text-slate-300" />
            <span className="font-semibold text-slate-900">{selected.school_year_name}</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => printFullArchive(selected)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
              <Printer className="h-4 w-4" /> Imprimer tout
            </button>
            <button onClick={backToYears} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
              <ArrowLeft className="h-4 w-4" /> Retour
            </button>
          </div>
        </div>

        {/* Year info card */}
        <div className="card p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <Archive className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{selected.school_year_name}</h3>
              <p className="text-xs text-slate-500">
                Importée le {new Date(selected.imported_at).toLocaleDateString('fr-FR')}
                {selected.source_year_start_date && ` · ${selected.source_year_start_date}`}
                {selected.source_year_end_date && ` → ${selected.source_year_end_date}`}
              </p>
            </div>
          </div>

          {sum.attention_points.length > 0 && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-800"><AlertTriangle className="h-4 w-4" /> Points d'attention</p>
              <ul className="mt-2 space-y-1">
                {sum.attention_points.map((p, i) => <li key={i} className="text-sm text-amber-700">{p}</li>)}
              </ul>
            </div>
          )}
        </div>

        {/* Rubriques grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {rubrics.map((r) => (
            <button
              key={r.key}
              onClick={() => setActiveRubric(r.key)}
              className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-primary-300 hover:shadow-md"
            >
              <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${r.color}`}>
                {r.icon}
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-900">{r.label}</p>
                <p className="text-2xl font-bold text-slate-700">{r.count}</p>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-300 group-hover:text-primary-500 transition" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  // LEVEL 1: Year list
  if (archives.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
          <Archive className="h-7 w-7 text-slate-400" />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-600">Aucune archive</p>
        <p className="mt-1 text-sm text-slate-400">Les passations importées apparaîtront ici, classées par année scolaire.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-6">
          <History className="h-5 w-5 text-primary-600" />
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Historique des années archivées</h3>
        </div>
        <div className="space-y-2">
          {archives.map((a) => (
            <button
              key={a.id}
              onClick={() => openArchive(a.id)}
              disabled={loadingDetail}
              className="flex w-full items-center justify-between rounded-xl border border-slate-100 bg-white px-4 py-4 text-left transition hover:border-primary-200 hover:shadow-sm disabled:opacity-60"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <Archive className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">{a.school_year_name}</p>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" /> {a.summary.observations}</span>
                    <span className="flex items-center gap-1"><ClipboardList className="h-3 w-3" /> {a.summary.trackings}</span>
                    <span className="flex items-center gap-1"><FileText className="h-3 w-3" /> {a.summary.evaluations}</span>
                    <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {a.summary.absences}</span>
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// RUBRIC DETAIL — full items list with search & filters
// ============================================================

function RubricDetail({ archive, rubric, studentId, onBack, onPrint, onError }: {
  archive: StudentArchiveDetail;
  rubric: ArchiveRubric;
  studentId: number;
  onBack: () => void;
  onPrint: () => void;
  onError: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterDiscipline, setFilterDiscipline] = useState('');

  const data = archive.data;

  const labels: Record<ArchiveRubric, string> = {
    observations: 'Observations',
    trackings: 'Suivis',
    evaluations: 'Évaluations',
    notes: 'Moyennes',
    absences: 'Absences',
    documents: 'Documents',
    behavior: 'Comportement',
    interviews: 'Entretiens',
  };

  const icons: Record<ArchiveRubric, React.ReactNode> = {
    observations: <BookOpen className="h-5 w-5" />,
    trackings: <ClipboardList className="h-5 w-5" />,
    evaluations: <FileText className="h-5 w-5" />,
    notes: <GraduationCap className="h-5 w-5" />,
    absences: <CalendarDays className="h-5 w-5" />,
    documents: <FileText className="h-5 w-5" />,
    behavior: <MessageSquareText className="h-5 w-5" />,
    interviews: <Handshake className="h-5 w-5" />,
  };

  // Build discipline options from data
  const disciplineOptions = useMemo(() => {
    const set = new Set<string>();
    const all = [...data.observations, ...data.trackings, ...data.evaluations];
    for (const item of all) {
      const d = displayDiscipline(item.discipline, item.custom_discipline);
      if (d && d !== '—') set.add(d);
    }
    return Array.from(set).sort();
  }, [data]);

  // Filter items based on search + filters
  const filteredItems = useMemo(() => {
    let items: any[] = [];
    if (rubric === 'observations') items = data.observations;
    if (rubric === 'trackings') items = data.trackings;
    if (rubric === 'evaluations') items = data.evaluations;
    if (rubric === 'absences') items = data.absences;
    if (rubric === 'documents') items = archive.documents;
    if (rubric === 'behavior') items = data.behavior_reports ?? [];
    if (rubric === 'interviews') items = data.interviews ?? [];

    let result = [...items];

    if (filterDate) {
      result = result.filter((item) => {
        const dateField = item.observation_date || item.tracking_date || item.evaluation_date || item.absence_date || item.created_at;
        return dateField && dateField.startsWith(filterDate);
      });
    }

    if (filterDiscipline) {
      result = result.filter((item) => {
        const d = displayDiscipline(item.discipline, item.custom_discipline);
        return d === filterDiscipline;
      });
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((item) => {
        const haystack = [
          item.title, item.description, item.observation_text, item.remarks,
          item.operational_objectives, item.discipline, item.custom_discipline,
          item.reason, item.custom_reason, item.name, item.transversal_capability,
          item.custom_capability, item.custom_status_label, item.status,
          ...(item.per_objectives ?? []),
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(q);
      });
    }

    return result;
  }, [rubric, data, archive.documents, search, filterDate, filterDiscipline]);

  const showDisciplineFilter = rubric === 'observations' || rubric === 'trackings' || rubric === 'evaluations';
  const showDateFilter = rubric !== 'documents' && rubric !== 'behavior' && rubric !== 'interviews';

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <button onClick={onBack} className="text-slate-500 hover:text-primary-600">Archives</button>
          <ChevronRight className="h-4 w-4 text-slate-300" />
          <button onClick={onBack} className="text-slate-500 hover:text-primary-600">{archive.school_year_name}</button>
          <ChevronRight className="h-4 w-4 text-slate-300" />
          <span className="font-semibold text-slate-900">{labels[rubric]}</span>
        </div>
        <div className="flex items-center gap-2">
          {rubric !== 'documents' && (
            <button onClick={onPrint} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
              <Printer className="h-4 w-4" /> Imprimer
            </button>
          )}
          <button onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
            <ArrowLeft className="h-4 w-4" /> Retour
          </button>
        </div>
      </div>

      {/* Search & filters bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher dans les archives..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-10 pr-3 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </div>
          {showDateFilter && (
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          )}
          {showDisciplineFilter && disciplineOptions.length > 0 && (
            <select
              value={filterDiscipline}
              onChange={(e) => setFilterDiscipline(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="">Toutes disciplines</option>
              {disciplineOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          )}
          {(search || filterDate || filterDiscipline) && (
            <button
              onClick={() => { setSearch(''); setFilterDate(''); setFilterDiscipline(''); }}
              className="text-sm text-slate-500 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {filteredItems.length} résultat{filteredItems.length > 1 ? 's' : ''} {filteredItems.length !== getRubricCount(archive, rubric) && `sur ${getRubricCount(archive, rubric)}`}
        </p>
      </div>

      {/* Items list */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center shadow-sm">
          <p className="text-sm text-slate-400">Aucun résultat{search || filterDate || filterDiscipline ? ' pour ces critères' : ''}</p>
        </div>
      ) : rubric === 'observations' ? (
        <div className="space-y-3"><ObservationsDetail items={filteredItems} /></div>
      ) : rubric === 'trackings' ? (
        <div className="space-y-3"><TrackingsDetail items={filteredItems} /></div>
      ) : rubric === 'evaluations' ? (
        <div className="space-y-3"><EvaluationsDetail items={filteredItems} gradingSystem={(data as any).grading_system} /></div>
      ) : rubric === 'absences' ? (
        <div className="space-y-3"><AbsencesDetail items={filteredItems} /></div>
      ) : rubric === 'behavior' ? (
        <div className="space-y-3"><BehaviorDetail items={filteredItems} /></div>
      ) : rubric === 'interviews' ? (
        <div className="space-y-3"><InterviewsDetail items={filteredItems} /></div>
      ) : (
        <div className="space-y-3"><DocumentsDetail items={filteredItems} studentId={studentId} onError={onError} /></div>
      )}
    </div>
  );
}

function getRubricCount(archive: StudentArchiveDetail, rubric: ArchiveRubric): number {
  if (rubric === 'observations') return archive.data.observations.length;
  if (rubric === 'trackings') return archive.data.trackings.length;
  if (rubric === 'evaluations') return archive.data.evaluations.length;
  if (rubric === 'notes') return (archive.data.notes ?? []).reduce((acc, s) => acc + Object.keys(s.disciplines).length, 0);
  if (rubric === 'absences') return archive.data.absences.length;
  if (rubric === 'documents') return archive.documents.length;
  if (rubric === 'behavior') return (archive.data.behavior_reports ?? []).length;
  if (rubric === 'interviews') return (archive.data.interviews ?? []).length;
  return 0;
}

// ============================================================
// NOTES ARCHIVE DETAIL — synthetic read-only averages
// ============================================================

function NotesArchiveDetail({ archive, onBack, onPrint }: {
  archive: StudentArchiveDetail;
  onBack: () => void;
  onPrint: () => void;
}) {
  const { pref } = useNotesPref();
  const notesData = (archive.data.notes ?? []) as ArchivedSemesterAverage[];
  const hasData = notesData.some((s) => Object.keys(s.disciplines).length > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <button onClick={onBack} className="text-slate-500 hover:text-primary-600">Archives</button>
          <ChevronRight className="h-4 w-4 text-slate-300" />
          <button onClick={onBack} className="text-slate-500 hover:text-primary-600">{archive.school_year_name}</button>
          <ChevronRight className="h-4 w-4 text-slate-300" />
          <span className="font-semibold text-slate-900">Moyennes</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onPrint} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
            <Printer className="h-4 w-4" /> Imprimer
          </button>
          <button onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
            <ArrowLeft className="h-4 w-4" /> Retour
          </button>
        </div>
      </div>

      {!hasData ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-12 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <GraduationCap className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm text-slate-400">Aucune moyenne archivée</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {notesData.map((s) => {
            if (Object.keys(s.disciplines).length === 0) return null;
            return (
              <div key={s.semester} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-xs font-bold text-emerald-700">{s.semester}</span>
                  {semesterLabel(s.semester)}
                </h4>
                <div className="space-y-2.5">
                  {Object.entries(s.disciplines).sort(([x], [y]) => x.localeCompare(y)).map(([disc, pair]) => (
                    <div key={disc} className="flex items-center justify-between py-1.5 border-b border-slate-50 last:border-0">
                      <span className="flex items-center gap-2 text-sm text-slate-600">
                        <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                        {disc}
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className={`text-base font-bold rounded px-2 py-0.5 ${scoreColor(pair.official)}`}>
                          {pair.official}
                        </span>
                        {pref.showDetailedAverages && (
                          <span className="text-xs text-slate-400">réelle: {formatHundredth(pair.real)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {pref.showOverallAverage && s.overall && (
                  <div className="mt-4 pt-3 border-t-2 border-primary-200 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wide">
                      <TrendingUp className="h-4 w-4 text-primary-600" /> Moyenne générale
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className={`text-xl font-bold rounded-lg px-2.5 py-0.5 ${scoreColor(s.overall.official)}`}>
                        {s.overall.official}
                      </span>
                      {pref.showDetailedAverages && (
                        <span className="text-xs text-slate-400">réelle: {formatHundredth(s.overall.real)}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================
// DETAIL VIEWS — full field display, read-only
// ============================================================

function FullItemCard({ children }: { children: React.ReactNode }) {
  return <div className="card p-6">{children}</div>;
}

// YP-94G : détail des entretiens archivés (lecture seule, participants et
// commentaires historiques préservés tels qu'exportés).
function InterviewsDetail({ items }: { items: any[] }) {
  const sorted = [...items].sort((a, b) => {
    const byDate = (b.interview_date ?? '').localeCompare(a.interview_date ?? '');
    if (byDate !== 0) return byDate;
    return (b.created_at ?? '').localeCompare(a.created_at ?? '');
  });
  if (sorted.length === 0) {
    return <p className="text-sm italic text-slate-400">Aucun entretien archivé.</p>;
  }
  return (
    <>
      {sorted.map((iv, i) => (
        <FullItemCard key={i}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
                <Handshake className="h-5 w-5" />
              </div>
              <div>
                <p className="text-base font-semibold text-slate-900">{iv.interview_date || '—'}{iv.interview_time ? ` · ${iv.interview_time}` : ''}</p>
                <p className="text-xs text-slate-500">
                  {iv.source_author ? `Entretien mené par ${iv.source_author}` : ''}
                  {iv.source_class_name ? `${iv.source_author ? ' · ' : ''}Classe source : ${iv.source_class_name}` : ''}
                </p>
              </div>
            </div>
            {iv.important_for_replacement ? (
              <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">Important pour le remplaçant</span>
            ) : null}
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-4">
            {iv.main_subject ? <DetailField label="Objet" value={iv.main_subject} /> : null}
            <DetailField label="Participants" value={iv.present_people || '—'} />
            {iv.purposes ? <DetailField label="Finalités" value={iv.purposes} /> : null}
            <DetailBlock label="Compte rendu">{iv.report}</DetailBlock>
            {(iv.comments ?? []).length > 0 && (
              <div className="mt-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Commentaires ({iv.comments.length})</p>
                <div className="space-y-2">
                  {iv.comments.map((c: any, j: number) => (
                    <div key={j} className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                      <p className="text-xs font-semibold text-slate-500">{c.author || '—'}{c.role ? ` · ${c.role}` : ''} · {c.comment_date || '—'}{c.comment_time ? ` ${c.comment_time}` : ''}</p>
                      <p className="mt-1 whitespace-pre-wrap">{c.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </FullItemCard>
      ))}
    </>
  );
}

// YP-92B : détail des bilans comportementaux archivés (lecture seule).
function BehaviorDetail({ items }: { items: any[] }) {
  const sorted = [...items].sort((a, b) => {
    const byDate = (b.report_date ?? '').localeCompare(a.report_date ?? '');
    if (byDate !== 0) return byDate;
    return (b.created_at ?? '').localeCompare(a.created_at ?? '');
  });
  if (sorted.length === 0) {
    return <p className="text-sm italic text-slate-400">Aucun bilan comportemental enregistré.</p>;
  }
  return (
    <>
      {sorted.map((r, i) => {
        const t = (BEHAVIOR_TYPES as readonly string[]).includes(r.type) ? (r.type as BehaviorType) : 'information';
        return (
          <FullItemCard key={i}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                  <MessageSquareText className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">{r.report_date || '—'}</p>
                  {r.author ? <p className="text-xs text-slate-500">{r.author}</p> : null}
                </div>
              </div>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${BEHAVIOR_TYPE_STYLES[t]}`}>
                {BEHAVIOR_TYPE_LABELS[t]}
              </span>
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <DetailBlock label="Contenu">{r.content}</DetailBlock>
              {r.important_for_replacement ? (
                <DetailField label="Remplaçant" value="Important pour le remplaçant" />
              ) : null}
            </div>
          </FullItemCard>
        );
      })}
    </>
  );
}

function DetailField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 sm:w-32 sm:flex-shrink-0">{label}</span>
      <span className="text-sm text-slate-800 flex-1">{value || '—'}</span>
    </div>
  );
}

function DetailBlock({ label, children }: { label: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">{label}</p>
      <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700 whitespace-pre-wrap">{children}</div>
    </div>
  );
}

function TagBadge({ text, color }: { text: string; color: string }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${color}`}>{text}</span>;
}

const VALIDATION_STYLES: Record<string, { label: string; color: string }> = {
  'atteint': { label: 'Atteint', color: 'bg-green-50 text-green-700 border border-green-300' },
  'en_voie': { label: 'En voie d\'acquisition', color: 'bg-yellow-50 text-yellow-700 border border-yellow-300' },
  'difficultes': { label: 'Avec difficultés', color: 'bg-orange-50 text-orange-700 border border-orange-300' },
  'non_atteint': { label: 'Non atteint', color: 'bg-danger-50 text-danger-700 border border-danger-300' },
};

const TRACKING_STATUS_STYLES: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  'done': { label: 'Terminé / Rendu', icon: <CheckCircle2 className="h-3.5 w-3.5" />, color: 'bg-green-50 text-green-700' },
  'to_correct': { label: 'À corriger', icon: <AlertCircle className="h-3.5 w-3.5" />, color: 'bg-yellow-50 text-yellow-700' },
  'not_started': { label: 'Pas commencé', icon: <Circle className="h-3.5 w-3.5" />, color: 'bg-slate-100 text-slate-600' },
  'not_submitted': { label: 'Non remis', icon: <XCircle className="h-3.5 w-3.5" />, color: 'bg-danger-50 text-danger-700' },
};

const ABSENCE_REASON_STYLES: Record<string, { color: string }> = {
  'Médecin': { color: 'bg-blue-50 text-blue-700 border border-blue-300' },
  'Maladie': { color: 'bg-orange-50 text-orange-700 border border-orange-300' },
  'Dentiste': { color: 'bg-cyan-50 text-cyan-700 border border-cyan-300' },
  'Jour Joker': { color: 'bg-purple-50 text-purple-700 border border-purple-300' },
  'Congé spécial': { color: 'bg-primary-50 text-primary-700 border border-primary-300' },
  'Autre': { color: 'bg-slate-100 text-slate-600 border border-slate-300' },
};

function displayDiscipline(discipline: string, custom: string): string {
  if (!discipline) return '—';
  if (discipline === 'AUTRE' && custom) return custom;
  return discipline;
}

function displayReason(r: string, custom: string): string {
  return r === 'Autre' && custom ? custom : (r || '—');
}

function ObservationsDetail({ items }: { items: any[] }) {
  return (
    <>
      {items.map((o, i) => {
        const vStyle = o.validation ? VALIDATION_STYLES[o.validation] : null;
        return (
          <FullItemCard key={i}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">{displayDiscipline(o.discipline, o.custom_discipline)}</p>
                  <p className="text-xs text-slate-500">{o.observation_date}{o.start_time ? ` · ${o.start_time}` : ''}{o.end_time ? ` → ${o.end_time}` : ''}</p>
                </div>
              </div>
              {vStyle && <TagBadge text={vStyle.label} color={vStyle.color} />}
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-4">
              {o.transversal_capability && (
                <DetailField label="Capacité transversale" value={o.transversal_capability === 'Autre' && o.custom_capability ? o.custom_capability : o.transversal_capability} />
              )}
              {o.per_objectives && o.per_objectives.length > 0 && (
                <DetailField label="Objectifs PER" value={<div className="flex flex-wrap gap-1.5">{(o.per_objectives as string[]).map((p, j) => <span key={j} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{p}</span>)}</div>} />
              )}
              {o.operational_objectives && (
                <DetailField label="Objectifs opérationnels" value={o.operational_objectives} />
              )}
              <DetailBlock label="Observation">{o.observation_text}</DetailBlock>
            </div>
          </FullItemCard>
        );
      })}
    </>
  );
}

function TrackingsDetail({ items }: { items: any[] }) {
  return (
    <>
      {items.map((t, i) => {
        const sStyle = t.status ? TRACKING_STATUS_STYLES[t.status] : null;
        const statusLabel = sStyle ? sStyle.label : t.status === 'custom' ? (t.custom_status_label || 'Statut personnalisé') : t.status;
        return (
          <FullItemCard key={i}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">{t.title || '—'}</p>
                  <p className="text-xs text-slate-500">{t.tracking_date}{t.discipline ? ` · ${displayDiscipline(t.discipline, t.custom_discipline)}` : ''}</p>
                </div>
              </div>
              {statusLabel && <TagBadge text={statusLabel} color={sStyle?.color ?? 'bg-slate-100 text-slate-600'} />}
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <DetailField label="Statut" value={statusLabel} />
              {t.source && t.source !== 'manual' && (
                <DetailField label="Source" value={t.source === 'homework' ? 'Devoir' : t.source} />
              )}
              {t.per_objectives && t.per_objectives.length > 0 && (
                <DetailField label="Objectifs PER" value={<div className="flex flex-wrap gap-1.5">{(t.per_objectives as string[]).map((p, j) => <span key={j} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{p}</span>)}</div>} />
              )}
              {t.operational_objectives && (
                <DetailField label="Objectifs opérationnels" value={t.operational_objectives} />
              )}
              <DetailBlock label="Description">{t.description}</DetailBlock>
            </div>
          </FullItemCard>
        );
      })}
    </>
  );
}

function EvaluationsDetail({ items, gradingSystem }: { items: any[]; gradingSystem?: string | null }) {
  // YP-70 : défaut notes_1_6 si le système n'est pas connu (passations antérieures)
  const system = normalizeGradingSystem(gradingSystem);
  return (
    <>
      {items.map((e, i) => {
        const grades = e.grades ?? [];
        const studentGrade = grades.find((g: any) => g.student_id !== undefined) ?? grades[0];
        const numeric = semesterIsNumeric(system, e.semester ?? 1);
        const allScores = numeric ? grades.filter((g: any) => (g.status ?? 'graded') === 'graded').map((g: any) => parseFloat(g.score)).filter((n: number) => !isNaN(n)) : [];
        const average = allScores.length > 0 ? formatOfficial(allScores.reduce((a: number, b: number) => a + b, 0) / allScores.length, system) : null;
        // YP-70 : rendu d'un résultat — statut > appréciation > score (selon le système)
        const gradeResult = (g: any) => {
          if (g.status && g.status !== 'graded') return g.status === 'not_evaluated' ? 'Non évalué' : "Pas d'exigences scolaires";
          if (!numeric) return appreciationLabel(g.appreciation ?? '');
          return <>{g.score}{g.adapted && <span className={gradeAdaptedBadgeClass()}>Adapté</span>}</>;
        };
        return (
          <FullItemCard key={i}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">{e.title || '—'}</p>
                  <p className="text-xs text-slate-500">{displayDiscipline(e.discipline, e.custom_discipline)} · {e.evaluation_date}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <TagBadge text={e.evaluation_type === 'summative' ? 'Sommatif' : e.evaluation_type === 'formative' ? 'Formatif' : e.evaluation_type} color="bg-slate-100 text-slate-600" />
                {studentGrade && (studentGrade.status && studentGrade.status !== 'graded')
                  ? <span className="text-sm font-medium text-slate-500">{studentGrade.status === 'not_evaluated' ? 'Non évalué' : "Pas d'exigences scolaires"}</span>
                  : studentGrade && !numeric
                    ? <span className="inline-flex items-center gap-1.5"><span className="text-base font-bold text-primary-700">{appreciationLabel(studentGrade.appreciation ?? '')}</span>{studentGrade.adapted && <span className={gradeAdaptedBadgeClass()}>Adapté</span>}</span>
                    : <span className="inline-flex items-center gap-1.5"><span className="text-xl font-bold text-primary-700">{studentGrade?.score}</span>{studentGrade?.adapted && <span className={gradeAdaptedBadgeClass()}>Adapté</span>}</span>}
              </div>
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <DetailField label="Coefficient" value={e.coefficient ?? 1} />
              <DetailField label="Type" value={e.evaluation_type === 'summative' ? 'Sommatif' : e.evaluation_type === 'formative' ? 'Formatif' : e.evaluation_type} />
              {e.per_objectives && e.per_objectives.length > 0 && (
                <DetailField label="Objectifs PER" value={<div className="flex flex-wrap gap-1.5">{(e.per_objectives as string[]).map((p, j) => <span key={j} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{p}</span>)}</div>} />
              )}
              {grades.length > 0 && (
                <DetailField label="Résultats" value={
                  <div className="flex flex-wrap gap-2">
                    {grades.map((g: any, j: number) => (
                      <span key={j} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-sm font-medium text-slate-700">{gradeResult(g)}</span>
                    ))}
                  </div>
                } />)
              }
              {!numeric && (
                <DetailField label="Mode" value="Appréciations" />
              )}
              {average && (
                <DetailField label="Moyenne" value={<span className="inline-flex items-center gap-1 font-semibold text-primary-700"><TrendingUp className="h-4 w-4" /> {average}</span>} />
              )}
              <DetailBlock label="Commentaires">{e.remarks}</DetailBlock>
            </div>
          </FullItemCard>
        );
      })}
    </>
  );
}

function AbsencesDetail({ items }: { items: any[] }) {
  return (
    <>
      {items.map((a, i) => {
        const rStyle = ABSENCE_REASON_STYLES[a.reason] ?? ABSENCE_REASON_STYLES['Autre'];
        return (
          <FullItemCard key={i}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">{a.absence_date}</p>
                  <p className="text-xs text-slate-500 flex items-center gap-1"><Clock className="h-3 w-3" /> {absenceDayPeriodLabel(a.day_period)}{a.start_time ? ` · ${a.start_time}${a.end_time ? `–${a.end_time}` : ''}` : ''}</p>
                </div>
              </div>
              <TagBadge text={displayReason(a.reason, a.custom_reason)} color={rStyle.color} />
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <DetailField label="Motif" value={displayReason(a.reason, a.custom_reason)} />
              <DetailField label="Période" value={absenceDayPeriodLabel(a.day_period)} />
              {a.start_time && <DetailField label="Heure début" value={a.start_time} />}
              {a.end_time && <DetailField label="Heure fin" value={a.end_time} />}
              <DetailBlock label="Commentaires">{a.remarks}</DetailBlock>
            </div>
          </FullItemCard>
        );
      })}
    </>
  );
}

function DocumentsDetail({ items, studentId, onError }: { items: PassationDocument[]; studentId: number; onError: (msg: string) => void }) {
  return (
    <>
      {items.map((d) => (
        <FullItemCard key={d.id}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{d.name}</p>
                <p className="text-xs text-slate-500">{d.mime_type} · {Math.round(d.size_bytes / 1024)} Ko · {new Date(d.created_at).toLocaleDateString('fr-FR')}</p>
              </div>
            </div>
            <a
              href={passationApi.downloadDocumentUrl(studentId, d.id)}
              onClick={async (e) => {
                e.preventDefault();
                try {
                  const token = localStorage.getItem('yxoria_token');
                  const res = await fetch(passationApi.downloadDocumentUrl(studentId, d.id), {
                    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                  });
                  if (!res.ok) throw new Error('Erreur');
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url; a.download = d.name;
                  document.body.appendChild(a); a.click(); document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Erreur lors du téléchargement');
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm font-medium text-primary-700 hover:bg-primary-100 transition"
            >
              <Download className="h-4 w-4" /> Télécharger
            </a>
          </div>
        </FullItemCard>
      ))}
    </>
  );
}

// ============================================================
// PRINT FUNCTIONS
// ============================================================

// YP-45 : pastille violette « Adapté » pour les PDFs imprimés (pas de Tailwind dans document.write)
const ADAPTED_PILL_HTML = ' <span style="display:inline-block;padding:1px 8px;border-radius:999px;background:#f5f3ff;border:1px solid #ddd6fe;color:#6d28d9;font-size:11px;font-weight:600;vertical-align:middle">Adapté</span>';

function printFullArchive(archive: StudentArchiveDetail) {
  const w = window.open('', '_blank');
  if (!w) return;
  const data = archive.data;
  const esc = (s: string) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtDate = (d: string) => d || '—';
  // YP-70 : rendu d'un résultat selon le système (appréciation si non numérique, score sinon)
  const gSystem = normalizeGradingSystem((data as any).grading_system);
  const gradeText = (g: any) => {
    if (g.status && g.status !== 'graded') return g.status === 'not_evaluated' ? 'Non évalué' : "Pas d'exigences scolaires";
    if (!semesterIsNumeric(gSystem, g.semester ?? 1) && !semesterIsNumeric(gSystem, 1)) return g.appreciation || esc(g.score);
    return `${g.score}${g.adapted ? ADAPTED_PILL_HTML : ''}`;
  };
  w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
    <title>Archive ${esc(archive.school_year_name)}</title>
    <style>
      body{font-family:system-ui,sans-serif;max-width:900px;margin:40px auto;padding:0 20px;color:#1e293b}
      h1{font-size:24px;border-bottom:2px solid #0891b2;padding-bottom:10px;margin-bottom:8px}
      h2{font-size:18px;color:#2563eb;margin-top:32px;border-bottom:1px solid #cffafe;padding-bottom:6px}
      .meta{color:#64748b;font-size:13px;margin-bottom:20px}
      .card{border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;margin:10px 0}
      .card .t{font-weight:600;color:#0f172a;font-size:14px}
      .card .d{color:#64748b;font-size:12px;margin-top:2px}
      .card .f{margin-top:8px;font-size:13px;color:#334155}
      .card .f b{color:#475569;font-weight:600}
      .block{background:#f8fafc;border-radius:6px;padding:8px 12px;margin-top:8px;font-size:13px;color:#334155;white-space:pre-wrap}
      ${PDF_PRINT_FOOTER_CSS}
      @media print{body{margin:0}${PDF_PAGE_MARGIN_BOTTOM}}
    </style></head><body>
    <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px">
    <h1>Archive — ${esc(archive.school_year_name)}</h1>
    <div class="meta">Importée le ${new Date(archive.imported_at).toLocaleDateString('fr-FR')}</div>
    <h2>Observations (${data.observations.length})</h2>
    ${data.observations.map((o: any) => `<div class="card"><div class="t">${esc(displayDiscipline(o.discipline, o.custom_discipline))} — ${fmtDate(o.observation_date)}</div><div class="d">${o.validation || ''}</div><div class="f">${o.transversal_capability ? `<b>Capacité:</b> ${esc(o.transversal_capability)}<br>` : ''}${o.operational_objectives ? `<b>Objectifs op.:</b> ${esc(o.operational_objectives)}<br>` : ''}${o.observation_text ? `<div class="block">${esc(o.observation_text)}</div>` : ''}</div></div>`).join('') || '<p class="d">Aucune</p>'}
    <h2>Suivis (${data.trackings.length})</h2>
    ${data.trackings.map((t: any) => `<div class="card"><div class="t">${esc(t.title || '—')} — ${fmtDate(t.tracking_date)}</div><div class="d">Statut: ${esc(t.status)}</div><div class="f">${t.operational_objectives ? `<b>Objectifs op.:</b> ${esc(t.operational_objectives)}<br>` : ''}${t.description ? `<div class="block">${esc(t.description)}</div>` : ''}</div></div>`).join('') || '<p class="d">Aucun</p>'}
    <h2>Évaluations (${data.evaluations.length})</h2>
    ${data.evaluations.map((e: any) => `<div class="card"><div class="t">${esc(e.title || '—')} — ${fmtDate(e.evaluation_date)}</div><div class="d">${esc(displayDiscipline(e.discipline, e.custom_discipline))} · Coeff. ${e.coefficient ?? 1}</div><div class="f">Résultats: ${(e.grades || []).map((g: any) => gradeText(g)).join(', ') || '—'}${e.remarks ? `<div class="block">${esc(e.remarks)}</div>` : ''}</div></div>`).join('') || '<p class="d">Aucune</p>'}
    <h2>Absences (${data.absences.length})</h2>
    ${data.absences.map((a: any) => `<div class="card"><div class="t">${fmtDate(a.absence_date)} · ${esc(absenceDayPeriodLabel(a.day_period))}</div><div class="d">Motif: ${esc(displayReason(a.reason, a.custom_reason))}</div>${a.remarks ? `<div class="block">${esc(a.remarks)}</div>` : ''}</div>`).join('') || '<p class="d">Aucune</p>'}
    <h2>Entretiens (${(data.interviews ?? []).length})</h2>
    ${(data.interviews ?? []).map((iv: any) => `<div class="card"><div class="t">${fmtDate(iv.interview_date)}${iv.interview_time ? ` · ${esc(iv.interview_time)}` : ''}${iv.important_for_replacement ? ' · <b>Important pour le remplaçant</b>' : ''}</div><div class="d">${esc(iv.source_author || '—')}${iv.source_class_name ? ` · Classe source : ${esc(iv.source_class_name)}` : ''}</div><div class="f">${iv.main_subject ? `<b>Objet:</b> ${esc(iv.main_subject)}<br>` : ''}<b>Participants:</b> ${esc(iv.present_people || '—')}${iv.purposes ? `<br><b>Finalités:</b> ${esc(iv.purposes)}` : ''}${iv.report ? `<div class="block">${esc(iv.report)}</div>` : ''}${(iv.comments ?? []).map((c: any) => `<div class="block"><b>${esc(c.author || '—')}${c.role ? ` · ${esc(c.role)}` : ''} — ${fmtDate(c.comment_date)}${c.comment_time ? ` ${esc(c.comment_time)}` : ''}</b><br>${esc(c.content)}</div>`).join('')}</div></div>`).join('') || '<p class="d">Aucun</p>'}
    <h2>Moyennes</h2>
    ${(() => { const np: string[] = []; for (const s of (data.notes ?? [])) { const sa = s as any; np.push(`<div class="card"><div class="t">${semesterLabel(sa.semester)}</div>`); for (const [disc, pair] of Object.entries(sa.disciplines || {})) { const p = pair as any; np.push(`<div class="f">${esc(disc)}: Officielle ${p.official} · Réelle ${p.real}</div>`); } if (sa.overall) { np.push(`<div class="f"><b>Moyenne générale:</b> Officielle ${sa.overall.official} · Réelle ${sa.overall.real}</div>`); } np.push(`</div>`); } return np.join('') || '<p class="d">Aucune</p>'; })()}
    ${pdfPrintFooterHtml()}
    </body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 300);
}

function printRubric(archive: StudentArchiveDetail, rubric: ArchiveRubric) {
  const w = window.open('', '_blank');
  if (!w) return;
  const data = archive.data;
  const esc = (s: string) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtDate = (d: string) => d || '—';
  let title = '';
  let html = '';
  if (rubric === 'observations') {
    title = 'Observations';
    html = data.observations.map((o: any) => `<div class="card"><div class="t">${esc(displayDiscipline(o.discipline, o.custom_discipline))} — ${fmtDate(o.observation_date)}</div><div class="d">Validation: ${esc(o.validation || '—')}</div><div class="f">${o.transversal_capability ? `<b>Capacité:</b> ${esc(o.transversal_capability)}<br>` : ''}${o.operational_objectives ? `<b>Objectifs op.:</b> ${esc(o.operational_objectives)}<br>` : ''}${o.observation_text ? `<div class="block">${esc(o.observation_text)}</div>` : ''}</div></div>`).join('');
  } else if (rubric === 'trackings') {
    title = 'Suivis';
    html = data.trackings.map((t: any) => `<div class="card"><div class="t">${esc(t.title || '—')} — ${fmtDate(t.tracking_date)}</div><div class="d">Statut: ${esc(t.status)}</div><div class="f">${t.description ? `<div class="block">${esc(t.description)}</div>` : ''}</div></div>`).join('');
  } else if (rubric === 'evaluations') {
    title = 'Évaluations';
    const gSystem = normalizeGradingSystem((data as any).grading_system);
    const gradeText = (g: any) => {
      if (g.status && g.status !== 'graded') return g.status === 'not_evaluated' ? 'Non évalué' : "Pas d'exigences scolaires";
      if (!semesterIsNumeric(gSystem, 1) && !semesterIsNumeric(gSystem, 2)) return esc(g.appreciation || g.score);
      return `${g.score}${g.adapted ? ADAPTED_PILL_HTML : ''}`;
    };
    html = data.evaluations.map((e: any) => `<div class="card"><div class="t">${esc(e.title || '—')} — ${fmtDate(e.evaluation_date)}</div><div class="d">Coeff. ${e.coefficient ?? 1}</div><div class="f">Résultats: ${(e.grades || []).map((g: any) => gradeText(g)).join(', ') || '—'}${e.remarks ? `<div class="block">${esc(e.remarks)}</div>` : ''}</div></div>`).join('');
  } else if (rubric === 'absences') {
    title = 'Absences';
    html = data.absences.map((a: any) => `<div class="card"><div class="t">${fmtDate(a.absence_date)} · ${esc(absenceDayPeriodLabel(a.day_period))}</div><div class="d">Motif: ${esc(displayReason(a.reason, a.custom_reason))}</div>${a.remarks ? `<div class="block">${esc(a.remarks)}</div>` : ''}</div>`).join('');
  } else if (rubric === 'behavior') {
    title = 'Comportement';
    const sorted = [...(data.behavior_reports ?? [])].sort((a: any, b: any) =>
      ((b.report_date ?? '').localeCompare(a.report_date ?? '')) || ((b.created_at ?? '').localeCompare(a.created_at ?? '')));
    const typeLabel: Record<string, string> = { positive: 'Positif', watch: 'À surveiller', incident: 'Incident', information: 'Information' };
    html = sorted.map((r: any) => `<div class="card"><div class="t">${fmtDate(r.report_date)} · ${esc(typeLabel[r.type] ?? r.type ?? 'Information')}${r.important_for_replacement ? ' · <b>Important pour le remplaçant</b>' : ''}</div><div class="d">${esc(r.author || '—')}</div>${r.content ? `<div class="block">${esc(r.content)}</div>` : ''}</div>`).join('');
  } else if (rubric === 'interviews') {
    title = 'Entretiens';
    const sorted = [...(data.interviews ?? [])].sort((a: any, b: any) =>
      ((b.interview_date ?? '').localeCompare(a.interview_date ?? '')) || ((b.created_at ?? '').localeCompare(a.created_at ?? '')));
    html = sorted.map((iv: any) => `<div class="card"><div class="t">${fmtDate(iv.interview_date)}${iv.interview_time ? ` · ${esc(iv.interview_time)}` : ''}${iv.important_for_replacement ? ' · <b>Important pour le remplaçant</b>' : ''}</div><div class="d">${esc(iv.source_author || '—')}${iv.source_class_name ? ` · Classe source : ${esc(iv.source_class_name)}` : ''}</div><div class="f">${iv.main_subject ? `<b>Objet:</b> ${esc(iv.main_subject)}<br>` : ''}<b>Participants:</b> ${esc(iv.present_people || '—')}${iv.purposes ? `<br><b>Finalités:</b> ${esc(iv.purposes)}` : ''}${iv.report ? `<div class="block">${esc(iv.report)}</div>` : ''}${(iv.comments ?? []).map((c: any) => `<div class="block"><b>${esc(c.author || '—')}${c.role ? ` · ${esc(c.role)}` : ''} — ${fmtDate(c.comment_date)}${c.comment_time ? ` ${esc(c.comment_time)}` : ''}</b><br>${esc(c.content)}</div>`).join('')}</div></div>`).join('');
  } else if (rubric === 'notes') {
    title = 'Moyennes';
    const notesData = (data.notes ?? []) as any[];
    const parts: string[] = [];
    for (const s of notesData) {
      parts.push(`<h2>${semesterLabel(s.semester)}</h2>`);
      for (const [disc, pair] of Object.entries(s.disciplines || {})) {
        const p = pair as any;
        parts.push(`<div class="card"><div class="t">${esc(disc)}</div><div class="f"><b>Officielle:</b> ${p.official} · <b>Réelle:</b> ${p.real}</div></div>`);
      }
      if (s.overall) {
        parts.push(`<div class="card"><div class="t">Moyenne générale — ${semesterLabel(s.semester)}</div><div class="f"><b>Officielle:</b> ${s.overall.official} · <b>Réelle:</b> ${s.overall.real}</div></div>`);
      }
    }
    html = parts.join('');
  }
  w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
    <title>${title} — ${esc(archive.school_year_name)}</title>
    <style>
      body{font-family:system-ui,sans-serif;max-width:900px;margin:40px auto;padding:0 20px;color:#1e293b}
      h1{font-size:22px;border-bottom:2px solid #0891b2;padding-bottom:8px}
      .meta{color:#64748b;font-size:13px;margin-bottom:20px}
      .card{border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;margin:10px 0}
      .card .t{font-weight:600;color:#0f172a;font-size:14px}
      .card .d{color:#64748b;font-size:12px;margin-top:2px}
      .card .f{margin-top:8px;font-size:13px;color:#334155}
      .card .f b{color:#475569;font-weight:600}
      .block{background:#f8fafc;border-radius:6px;padding:8px 12px;margin-top:8px;font-size:13px;color:#334155;white-space:pre-wrap}
      ${PDF_PRINT_FOOTER_CSS}
      @media print{body{margin:0}${PDF_PAGE_MARGIN_BOTTOM}}
    </style></head><body>
    <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px">
    <h1>${title} — ${esc(archive.school_year_name)}</h1>
    <div class="meta">Importée le ${new Date(archive.imported_at).toLocaleDateString('fr-FR')}</div>
    ${html || '<p class="d">Aucune donnée</p>'}
    ${pdfPrintFooterHtml()}
    </body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 300);
}

// ============================================================
// IMPORT PASSATION MODAL — file picker + class selection
// ============================================================

export function ImportPassationModal({ classes, onImported, onCancel, onError }: {
  classes: { id: number; name: string }[];
  onImported: () => void;
  onCancel: () => void;
  onError: (msg: string) => void;
}) {
  const [file, setFile] = useState<PassationFile | null>(null);
  const [fileName, setFileName] = useState('');
  const [classId, setClassId] = useState<number>(classes[0]?.id ?? 0);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string) as PassationFile;
        if (parsed.format_version !== 1) {
          setError('Format non supporté ou fichier corrompu');
          setFile(null);
          return;
        }
        if (!parsed.student?.lastname || !parsed.student?.firstname) {
          setError('Fichier corrompu: identité élève manquante');
          setFile(null);
          return;
        }
        setFile(parsed);
      } catch {
        setError('Fichier illisible ou corrompu');
        setFile(null);
      }
    };
    reader.readAsText(f);
  }

  async function handleImport() {
    if (!file) { setError('Sélectionnez un fichier .yxoria'); return; }
    if (!classId) { setError('Sélectionnez une classe de destination'); return; }
    setImporting(true);
    try {
      await passationApi.import(classId, file);
      onImported();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de l\'import';
      setError(msg);
      onError(msg);
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">Importer un dossier de passation</h2>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 px-5 py-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Classe de destination</label>
            <select value={classId} onChange={(e) => setClassId(parseInt(e.target.value, 10))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Fichier de passation (.yxoria)</label>
            <div
              onClick={() => fileRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center transition hover:border-primary-300 hover:bg-primary-50/30"
            >
              <Upload className="h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm text-slate-600">{fileName || 'Cliquez pour sélectionner un fichier'}</p>
              <p className="mt-1 text-xs text-slate-400">Format .yxoria généré par l'export</p>
            </div>
            <input ref={fileRef} type="file" accept=".yxoria,.json,application/json" onChange={handleFile} className="hidden" />
          </div>

          {file && (
            <div className="rounded-lg border border-primary-200 bg-primary-50 p-4">
              <p className="text-sm font-semibold text-primary-800">{file.student.lastname} {file.student.firstname}</p>
              <p className="text-xs text-primary-700">Année source: {file.source_school_year.name}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-white px-2 py-0.5 text-xs text-primary-700">{file.summary.observations} obs.</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs text-primary-700">{file.summary.trackings} suivis</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs text-primary-700">{file.summary.absences} abs.</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs text-primary-700">{file.summary.evaluations} éval.</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs text-primary-700">{file.summary.documents} doc.</span>
                {(file.interviews ?? []).length > 0 && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs text-primary-700">{(file.interviews ?? []).length} entretien{(file.interviews ?? []).length > 1 ? 's' : ''}</span>
                )}
              </div>
              {file.summary.attention_points.length > 0 && (
                <div className="mt-2">
                  <p className="flex items-center gap-1 text-xs font-semibold text-amber-700"><AlertTriangle className="h-3 w-3" /> Points d'attention</p>
                  <ul className="mt-1 space-y-0.5">
                    {file.summary.attention_points.map((p, i) => <li key={i} className="text-xs text-amber-700">{p}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}

          {error && <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50">Annuler</button>
          <button
            onClick={handleImport}
            disabled={!file || importing || !classId}
            className="btn btn-md btn-primary"
          >
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Importer la passation
          </button>
        </div>
      </div>
    </div>
  );
}
