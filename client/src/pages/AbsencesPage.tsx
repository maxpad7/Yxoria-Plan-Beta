import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarX, Plus, Search, Trash2, Pencil, FileDown, X,
  BookOpen, Users, ArrowLeft, ChevronRight, Clock, Stethoscope,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import { useSchoolYear } from '@/lib/school-year-context';
import {
  absencesApi, classesApi, studentsApi,
  type AbsenceItem, type ClassItem, type StudentItem,
  type AbsenceCreateBody, type AbsenceDayPeriod,
  ABSENCE_DAY_PERIODS, absenceDayPeriodLabel,
  computeAbsenceHalfDays, formatAbsenceHalfDays,
} from '@/lib/api';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';
import { DeepLinkBanner, highlightRecordCard, parseRecordId, type DeepLinkStatus } from '@/lib/deep-link';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';
import StudentAvatar from '@/components/StudentAvatar';

const ABSENCE_REASONS = [
  'Médecin',
  'Maladie',
  'Dentiste',
  'Jour Joker',
  'Congé spécial',
  'Autre',
] as const;

const OTHER_REASON = 'Autre';

const REASON_STYLES: Record<string, { bgColor: string; textColor: string; borderColor: string }> = {
  'Médecin': { bgColor: 'bg-blue-50', textColor: 'text-blue-700', borderColor: 'border-blue-300' },
  'Maladie': { bgColor: 'bg-orange-50', textColor: 'text-orange-700', borderColor: 'border-orange-300' },
  'Dentiste': { bgColor: 'bg-cyan-50', textColor: 'text-cyan-700', borderColor: 'border-cyan-300' },
  'Jour Joker': { bgColor: 'bg-purple-50', textColor: 'text-purple-700', borderColor: 'border-purple-300' },
  'Congé spécial': { bgColor: 'bg-primary-50', textColor: 'text-primary-700', borderColor: 'border-primary-300' },
  'Autre': { bgColor: 'bg-slate-100', textColor: 'text-slate-600', borderColor: 'border-slate-300' },
};

interface AbsenceForm {
  student_id: number;
  class_id: number | null;
  absence_date: string;
  day_period: AbsenceDayPeriod;
  start_time: string;
  end_time: string;
  reason: string;
  custom_reason: string;
  remarks: string;
}

function emptyForm(): AbsenceForm {
  return {
    student_id: 0,
    class_id: null,
    absence_date: new Date().toISOString().slice(0, 10),
    day_period: 'full',
    start_time: '',
    end_time: '',
    reason: '',
    custom_reason: '',
    remarks: '',
  };
}

function displayReason(r: string, custom: string): string {
  return r === OTHER_REASON && custom ? custom : r;
}

type View = 'classes' | 'students' | 'student-detail';

export default function AbsencesPage() {
  const { activeYearId, schoolYears } = useSchoolYear();
  const [searchParams, setSearchParams] = useSearchParams();

  // YP-93E1 : deep-link depuis une notification collaborative (record_id présent).
  const initialRecordId = searchParams.get('record_id');
  const deepLinkActive = initialRecordId !== null;
  const parsedRecordId = parseRecordId(initialRecordId);
  const initialLinkClassId = searchParams.get('class_id');
  const initialLinkStudentId = searchParams.get('student_id');
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');
  const deepLinkConsumedRef = useRef(false);

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [absences, setAbsences] = useState<AbsenceItem[]>([]);

  const [view, setView] = useState<View>('classes');
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  // YP-96 : spinner au premier chargement uniquement (anti-scintillement).
  const initialAbsLoadRef = useRef(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAbs, setEditingAbs] = useState<AbsenceItem | null>(null);
  const [form, setForm] = useState<AbsenceForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  const [filterReason, setFilterReason] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterYearId, setFilterYearId] = useState<number | ''>('');
  const [searchQuery, setSearchQuery] = useState('');

  // YP-93F1 : notification volontaire des collègues après sauvegarde confirmée.
  const [notifyTarget, setNotifyTarget] = useState<{ record_id: number; class_id: number | null } | null>(null);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');

  const loadClasses = useCallback(async () => {
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data);
      // Préselection : classe principale si elle existe, sinon aucune sélection
      // (comportement inchangé — sautée en deep-link, la classe vient de l'URL).
      if (deepLinkActive) return;
      if (data.length > 0) {
        const primary = data.find((c) => !('shared' in c && c.shared) && c.is_primary === true);
        if (primary) {
          setSelectedClassId(primary.id);
          setView('students');
        }
      }
    } catch {
      setClasses([]);
    }
  }, [activeYearId, deepLinkActive]);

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

  const loadAbsences = useCallback(async () => {
    // YP-96 : spinner au premier chargement uniquement. Les rafraîchissements
    // suivants (retour sur l'onglet, sélection d'un élève) mettent les données
    // à jour en place — le démontage/remontage complet remplaçait la liste par
    // un état vide à chaque passage, cause du scintillement des photos.
    if (initialAbsLoadRef.current) setLoading(true);
    try {
      const data = await absencesApi.list({
        // YP-93E1 deep-link : pas de filtre d'année du lecteur (leçon YP-86J).
        ...(deepLinkActive ? {} : { school_year_id: activeYearId ?? undefined }),
        ...(selectedStudentId ? { student_id: selectedStudentId } : {}),
      });
      setAbsences(data);
    } catch {
      setAbsences([]);
    } finally {
      initialAbsLoadRef.current = false;
      setLoading(false);
    }
  }, [activeYearId, selectedStudentId, deepLinkActive]);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { loadStudents(); }, [loadStudents]);
  useEffect(() => { loadAbsences(); }, [loadAbsences]);

  useRefreshOnFocus(loadAbsences);

  // YP-93E1 : deep-link depuis une notification. Attend classes + élèves + absences
  // (pas de délai fixe), vérifie la visibilité puis surligne la carte ciblée.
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
    if (students.length === 0) return; // élèves pas encore chargés
    const targetStudentId = studentIdNum
      ?? absences.find((a) => a.id === parsedRecordId.id)?.student_id
      ?? null;
    const targetStudent = targetStudentId ? students.find((s) => s.id === targetStudentId) : null;
    if (!targetStudent) {
      setDeepLinkStatus(studentIdNum !== null ? 'revoked' : 'missing');
      deepLinkConsumedRef.current = true;
      setSearchParams({}, { replace: true });
      return;
    }
    if (selectedStudentId !== targetStudent.id) {
      setSelectedStudentId(targetStudent.id);
      setView('student-detail');
      return;
    }
    if (loading) return; // absences pas terminées de charger
    deepLinkConsumedRef.current = true;
    if (absences.some((a) => a.id === parsedRecordId.id)) {
      highlightRecordCard(parsedRecordId.id!);
    } else {
      setDeepLinkStatus('missing');
    }
    setSearchParams({}, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkActive, classes, students, absences, loading, selectedClassId, selectedStudentId]);

  function handleSelectClass(id: number) {
    setSelectedClassId(id);
    setSelectedStudentId(null);
    setView('students');
  }

  function handleSelectStudent(id: number) {
    setSelectedStudentId(id);
    setView('student-detail');
  }

  function openNewAbsence(presets?: Partial<AbsenceForm>) {
    setEditingAbs(null);
    setForm({ ...emptyForm(), class_id: selectedClassId, ...presets });
    setModalOpen(true);
  }

  function openEditAbsence(abs: AbsenceItem) {
    setEditingAbs(abs);
    setForm({
      student_id: abs.student_id,
      class_id: abs.class_id,
      absence_date: abs.absence_date,
      day_period: ((abs.day_period as AbsenceDayPeriod) ?? 'full'),
      start_time: abs.start_time,
      end_time: abs.end_time,
      reason: abs.reason,
      custom_reason: abs.custom_reason,
      remarks: abs.remarks,
    });
    setModalOpen(true);
  }

  async function handleSave() {
    if (!form.student_id || !form.absence_date) return;
    setSaving(true);
    try {
      const body: AbsenceCreateBody = {
        school_year_id: activeYearId ?? null,
        class_id: form.class_id,
        student_id: form.student_id,
        absence_date: form.absence_date,
        day_period: form.day_period,
        start_time: form.start_time,
        end_time: form.end_time,
        reason: form.reason,
        custom_reason: form.custom_reason,
        remarks: form.remarks,
      };
      if (editingAbs) {
        const saved = await absencesApi.update(editingAbs.id, body);
        if (saved?.id) {
          setNotifyTarget({ record_id: saved.id, class_id: saved.class_id ?? form.class_id });
          setNotifyAction('updated');
          setNotifyIntention(newNotifyIntention());
        }
      } else {
        const saved = await absencesApi.create(body);
        if (saved?.id) {
          setNotifyTarget({ record_id: saved.id, class_id: saved.class_id ?? form.class_id });
          setNotifyAction('created');
          setNotifyIntention(newNotifyIntention());
        }
      }
      setModalOpen(false);
      await loadAbsences();
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await absencesApi.delete(id);
      await loadAbsences();
    } catch {
      // ignore
    }
  }

  const filteredAbsences = useMemo(() => {
    let results = [...absences];
    if (filterReason) results = results.filter((a) => a.reason === filterReason);
    if (filterDate) results = results.filter((a) => a.absence_date === filterDate);
    if (filterYearId !== '') results = results.filter((a) => a.school_year_id === filterYearId);
    return results.sort((a, b) => b.absence_date.localeCompare(a.absence_date));
  }, [absences, filterReason, filterDate, filterYearId]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;
  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const activeYear = schoolYears.find((y) => y.id === activeYearId) ?? null;

  const studentAbsences = useMemo(() => {
    if (!selectedStudentId) return [];
    return filteredAbsences.filter((a) => a.student_id === selectedStudentId);
  }, [filteredAbsences, selectedStudentId]);

  const stats = useMemo(() => {
    if (!selectedStudentId) return null;
    const sAbs = studentAbsences;
    return {
      total: computeAbsenceHalfDays(sAbs),
      joker: sAbs.filter((a) => a.reason === 'Jour Joker').length,
      maladie: sAbs.filter((a) => a.reason === 'Maladie').length,
      medecin: sAbs.filter((a) => a.reason === 'Médecin').length,
      dentiste: sAbs.filter((a) => a.reason === 'Dentiste').length,
    };
  }, [studentAbsences, selectedStudentId]);

  // Search: filter classes or students based on view
  const searchedClasses = useMemo(() => {
    if (!searchQuery.trim()) return classes;
    const q = searchQuery.toLowerCase();
    return classes.filter((c) => c.name.toLowerCase().includes(q) || c.level.toLowerCase().includes(q));
  }, [classes, searchQuery]);

  const searchedStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const q = searchQuery.toLowerCase();
    return students.filter((s) => `${s.firstname} ${s.lastname}`.toLowerCase().includes(q));
  }, [students, searchQuery]);

  function updateForm<K extends keyof AbsenceForm>(key: K, value: AbsenceForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function exportPdf(absList: AbsenceItem[], title: string) {
    const w = window.open('', '_blank');
    if (!w) return;
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const rows = absList.map((a) => {
      const stu = studentMap.get(a.student_id);
      const cls = a.class_id ? classMap.get(a.class_id) : null;
      const dispReason = displayReason(a.reason, a.custom_reason);
      return `<tr>
        <td>${stu ? `${stu.firstname} ${stu.lastname}` : '—'}</td>
        <td>${cls?.name ?? '—'}</td>
        <td>${a.absence_date}</td>
        <td>${absenceDayPeriodLabel(a.day_period)}${a.start_time ? ` (${a.start_time}${a.end_time ? `–${a.end_time}` : ''})` : ''}</td>
        <td>${dispReason || '—'}</td>
        <td>${(a.remarks || '').replace(/</g, '&lt;')}</td>
      </tr>`;
    }).join('');
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><title>${title}</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Poppins',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;padding:32px}.header{border-bottom:2px solid #2563eb;padding-bottom:16px;margin-bottom:24px}.header h1{font-size:22px;color:#2563eb;margin-bottom:4px}.header .meta{font-size:13px;color:#64748b}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#f1f5f9;padding:8px 10px;text-align:left;font-weight:600;color:#475569;border-bottom:2px solid #e2e8f0}td{padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;line-height:1.5}${PDF_PRINT_FOOTER_CSS}@media print{body{padding:16px}${PDF_PAGE_MARGIN_BOTTOM}}</style>
</head><body><img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px"><div class="header"><h1>Absences — ${title}</h1><div class="meta">${new Date().toLocaleDateString('fr-FR')} · ${absList.length} absence(s) · ${formatAbsenceHalfDays(computeAbsenceHalfDays(absList))}</div></div>
<table><thead><tr><th>Élève</th><th>Classe</th><th>Date</th><th>Période</th><th>Motif</th><th>Remarques</th></tr></thead><tbody>${rows}</tbody></table>
${pdfPrintFooterHtml()}
</body></html>`;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  function exportStudent() {
    if (!selectedStudentId) return;
    exportPdf(studentAbsences, selectedStudent ? `${selectedStudent.firstname} ${selectedStudent.lastname}` : 'Élève');
  }

  function exportClass() {
    if (!selectedClassId) return;
    const classStudentIds = new Set(students.map((s) => s.id));
    const classAbs = filteredAbsences.filter((a) => classStudentIds.has(a.student_id));
    exportPdf(classAbs, selectedClass?.name ?? 'Classe');
  }

  function exportFiltered() {
    exportPdf(filteredAbsences, 'Résultats filtrés');
  }

  const filtersActive = filterReason || filterDate || filterYearId !== '';

  function resetFilters() {
    setFilterReason(''); setFilterDate(''); setFilterYearId('');
  }

  return (
    <AppLayout
      title="Absences"
      subtitle="Gérez les absences des élèves par classe et par année scolaire"
      actions={
        <button
          onClick={() => openNewAbsence()}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" />
          Nouvelle absence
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
      {notifyTarget && notifyIntention && (
        <NotifyColleaguesButton
          module="absence"
          targets={[notifyTarget]}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTarget(null)}
        />
      )}

      {/* Permanent filters bar */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Search className="h-4 w-4 text-slate-400" />
          <span className="text-sm font-semibold text-slate-700">Filtres</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par nom ou classe..."
            className="ml-2 flex-1 max-w-xs rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          />
          {filtersActive && (
            <button onClick={resetFilters} className="ml-auto rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50 transition">
              Réinitialiser
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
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
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Date</label>
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-slate-400 uppercase mb-1">Motif</label>
            <select value={filterReason} onChange={(e) => setFilterReason(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
              <option value="">Tous</option>
              {ABSENCE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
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
          {searchedClasses.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <BookOpen className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">{classes.length === 0 ? 'Aucune classe' : 'Aucun résultat'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {searchedClasses.map((cls) => (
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
          {searchedStudents.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Users className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">{students.length === 0 ? 'Aucun élève dans cette classe' : 'Aucun résultat'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {searchedStudents.map((s) => {
                const sAbs = absences.filter((a) => a.student_id === s.id);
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
                        <p className="text-xs text-slate-400">{formatAbsenceHalfDays(computeAbsenceHalfDays(sAbs))}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-300 ml-auto transition group-hover:text-primary-500" />
                    </div>
                  </button>
                );
              })}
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
                    <CalendarX className="h-3.5 w-3.5" />
                    {activeYear?.name ?? '—'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    {formatAbsenceHalfDays(computeAbsenceHalfDays(studentAbsences))}
                  </span>
                </div>
              </div>
              <button
                onClick={() => openNewAbsence({ student_id: selectedStudent.id, class_id: selectedClassId })}
                className="btn btn-md btn-primary"
              >
                <Plus className="h-4 w-4" />
                Nouvelle absence
              </button>
            </div>

            {/* Statistics */}
            {stats && stats.total > 0 && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3 border-t border-slate-100 pt-4">
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-center">
                  <div className="text-lg font-bold text-slate-800">{Number.isInteger(stats.total) ? stats.total : stats.total.toFixed(1)}</div>
                  <div className="text-[10px] text-slate-500 uppercase">Total (demi-journées)</div>
                </div>
                <div className="rounded-lg bg-purple-50 px-3 py-2 text-center">
                  <div className="text-lg font-bold text-purple-700">{stats.joker}</div>
                  <div className="text-[10px] text-purple-500 uppercase">Joker</div>
                </div>
                <div className="rounded-lg bg-orange-50 px-3 py-2 text-center">
                  <div className="text-lg font-bold text-orange-700">{stats.maladie}</div>
                  <div className="text-[10px] text-orange-500 uppercase">Maladie</div>
                </div>
                <div className="rounded-lg bg-blue-50 px-3 py-2 text-center">
                  <div className="text-lg font-bold text-blue-700">{stats.medecin}</div>
                  <div className="text-[10px] text-blue-500 uppercase">Médecin</div>
                </div>
                <div className="rounded-lg bg-cyan-50 px-3 py-2 text-center">
                  <div className="text-lg font-bold text-cyan-700">{stats.dentiste}</div>
                  <div className="text-[10px] text-cyan-500 uppercase">Dentiste</div>
                </div>
              </div>
            )}
          </div>

          {/* Absences list - full width */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
            </div>
          ) : studentAbsences.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <CalendarX className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucune absence</p>
              <p className="mt-1 text-sm text-slate-400">Créez la première absence pour cet élève</p>
            </div>
          ) : (
            <div className="space-y-3">
              {studentAbsences.map((abs) => {
                const rStyle = REASON_STYLES[abs.reason] ?? REASON_STYLES['Autre'];
                const dispReason = displayReason(abs.reason, abs.custom_reason);
                return (
                  <div key={abs.id} data-record-id={abs.id} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-800">{abs.absence_date}</span>
                        <span className="text-xs text-slate-500">· {absenceDayPeriodLabel(abs.day_period)}</span>
                        {abs.start_time && (
                          <>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="flex items-center gap-1 text-xs text-slate-500">
                              <Clock className="h-3 w-3" />
                              {abs.start_time}{abs.end_time ? `–${abs.end_time}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                        <button onClick={() => openEditAbsence(abs)} className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleDelete(abs.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition" title="Supprimer">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${rStyle.bgColor} ${rStyle.textColor} ${rStyle.borderColor} border`}>
                        {abs.reason === 'Médecin' && <Stethoscope className="h-3 w-3" />}
                        {abs.reason === 'Maladie' && <CalendarX className="h-3 w-3" />}
                        {dispReason}
                      </span>
                    </div>

                    {abs.remarks && (
                      <p className="text-sm text-slate-700 whitespace-pre-wrap">{abs.remarks}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Absence modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[92vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <CalendarX className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingAbs ? 'Modifier l\'absence' : 'Nouvelle absence'}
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
                  <label className="block text-xs font-medium text-slate-600 mb-1">Élève</label>
                  <select
                    value={form.student_id || ''}
                    onChange={(e) => updateForm('student_id', parseInt(e.target.value, 10))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    <option value="">— Sélectionner —</option>
                    {students.map((s) => <option key={s.id} value={s.id}>{s.firstname} {s.lastname}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                  <input type="date" value={form.absence_date} onChange={(e) => updateForm('absence_date', e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Période</label>
                  <select value={form.day_period} onChange={(e) => updateForm('day_period', e.target.value as AbsenceDayPeriod)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                    {ABSENCE_DAY_PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
              </div>

              {form.day_period !== 'full' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Heure début <span className="text-slate-400 font-normal">(optionnel)</span></label>
                    <input type="time" value={form.start_time} onChange={(e) => updateForm('start_time', e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Heure fin <span className="text-slate-400 font-normal">(optionnel)</span></label>
                    <input type="time" value={form.end_time} onChange={(e) => updateForm('end_time', e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400" />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Motif</label>
                <select
                  value={form.reason}
                  onChange={(e) => updateForm('reason', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                >
                  <option value="">— Sélectionner —</option>
                  {ABSENCE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                {form.reason === OTHER_REASON && (
                  <input
                    type="text"
                    value={form.custom_reason}
                    onChange={(e) => updateForm('custom_reason', e.target.value)}
                    placeholder="Préciser le motif..."
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Remarques</label>
                <textarea
                  value={form.remarks}
                  onChange={(e) => updateForm('remarks', e.target.value)}
                  placeholder="Remarques..."
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
                />
              </div>
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                Annuler
              </button>
              <button onClick={handleSave} disabled={!form.student_id || !form.absence_date || saving} className="btn btn-md btn-primary">
                {editingAbs ? 'Mettre à jour' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
