import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Plus, Pencil, Trash2, X, Search, Users, Loader2, Calendar,
  GripVertical, ArrowRight, ArrowLeft, Camera, User, Phone, Mail,
  MapPin, Heart, Shield, Stethoscope, Accessibility, BookOpen,
  Save, ChevronRight, UserCircle, Home, FileDown, Upload, Archive,
  FileText, Download, AlertTriangle, History, GraduationCap, HeartPulse,
  Handshake, Sparkles, MessageSquareText,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/lib/auth-context';
import {
  classesApi, studentsApi, studentContactsApi, studentSupportsApi,
  passationApi, interviewsApi, evaluationsApi, observationsApi, absencesApi,
  compensationsApi, hasActiveMeasures, compensationSummary, gradeHasScore, gradeStatusLabel,
  absenceDayPeriodLabel,
  studentCapabilitiesApi, type StudentCapabilityReportItem, schoolYearsApi, type SchoolYearItem,
  type ClassItem, type StudentItem, type StudentContactItem, type StudentContactBody,
  type StudentSupportItem, type StudentSupportBody, type InterviewItem,
  type PassationFile, type StudentArchiveSummary, type StudentArchiveDetail,
  type PassationDocument,
  type EvaluationItem, type ObservationItem, type AbsenceItem, type CompensationItem,
  SUPPORT_TYPES, COMPENSATION_MEASURES_LIST, MTA_STATUS_OPTIONS,
} from '@/lib/api';
import { useSchoolYear } from '@/lib/school-year-context';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import { computeStudentAverages, semesterLabel, SEMESTERS } from '@/lib/notes-averages';
import {
  buildStudentSummary, buildStudentTimeline, keyEvaluations, significantAbsences, keyObservations,
  type TimelineEvent,
} from '@/lib/student-synthesis';
import { ArchivesTab, ImportPassationModal } from '@/components/PassationComponents';
import StudentNotesTab from '@/components/StudentNotesTab';
import StudentBehaviorTab from '@/components/StudentBehaviorTab';
import CapacitesTab from '@/components/CapacitesTab';
import StudentSynthesisTab from '@/components/StudentSynthesisTab';
import ClassListModal from '@/components/ClassListModal';
import TrombinoscopeModal from '@/components/TrombinoscopeModal';
import InterviewCommentsSection from '@/components/InterviewCommentsSection';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';
import { useSearchParams } from 'react-router-dom';
import { DeepLinkBanner, parseRecordId, type DeepLinkStatus } from '@/lib/deep-link';

const GENDER_OPTIONS = [
  { value: '', label: '—' },
  { value: 'M', label: 'Masculin' },
  { value: 'F', label: 'Féminin' },
  { value: 'X', label: 'Autre' },
];

const RELATIONSHIP_OPTIONS = [
  'Père', 'Mère', 'Tuteur', 'Tutrice', 'Représentant légal',
  'Représentante légale', 'Famille d\'accueil', 'Personne de référence',
  'Autre',
];

type DossierTab = 'info' | 'sport' | 'family' | 'supports' | 'archives' | 'notes' | 'entretiens' | 'synthese' | 'capacites' | 'comportement';

const SWIMMING_LEVELS = ['Non-nageur', 'Faible', 'Moyen', 'Avancé'];
const SKI_LEVELS = ['Non-skieur', 'Faible', 'Moyen', 'Avancé', 'Snowboard'];
const LATERALITY_OPTIONS = ['Gaucher', 'Droitier'];

export default function StudentsPage() {
  const { activeYearId, activeYear } = useSchoolYear();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [draggedStudent, setDraggedStudent] = useState<StudentItem | null>(null);
  const [dragOverClassId, setDragOverClassId] = useState<number | null>(null);
  const [moveToast, setMoveToast] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);

  const [editingStudent, setEditingStudent] = useState<StudentItem | null>(null);

  // YP-93E1 : deep-link depuis une notification → dossier élève, onglet
  // Capacités ou Comportement, enregistrement ciblé.
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkStudent = searchParams.get('student');
  const deepLinkTabParam = searchParams.get('tab');
  const deepLinkRecord = searchParams.get('record_id');
  const deepLinkConsumedRef = useRef(false);
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');
  const [deepLinkTab, setDeepLinkTab] = useState<DossierTab | null>(null);
  const [highlightRecordId, setHighlightRecordId] = useState<number | null>(null);
  const [creatingStudent, setCreatingStudent] = useState<{ classId: number } | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [listClass, setListClass] = useState<{ id: number; name: string } | null>(null);
  const [trombiClass, setTrombiClass] = useState<{ id: number; name: string } | null>(null);

  const activeClasses = classes.filter((c) => !c.archived);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cls, studs] = await Promise.all([
        classesApi.list(activeYearId ?? undefined),
        studentsApi.list(),
      ]);
      const activeClassIds = new Set(cls.map((c) => c.id));
      setClasses(cls);
      setStudents(studs.filter((s) => activeClassIds.has(s.class_id)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  }, [activeYearId]);

  useEffect(() => { loadData(); }, [loadData]);

  useRefreshOnFocus(loadData);

  // YP-93E1 : attend la fin du chargement (pas de délai fixe) ; les ids de la
  // notification ne sont pas une autorisation — la visibilité reste décidée
  // par le serveur via les classes partagées.
  useEffect(() => {
    if (!deepLinkStudent || deepLinkConsumedRef.current) return;
    const consume = (status: DeepLinkStatus) => {
      deepLinkConsumedRef.current = true;
      setDeepLinkStatus(status);
      setSearchParams({}, { replace: true });
    };
    if (deepLinkTabParam !== 'capacites' && deepLinkTabParam !== 'comportement') {
      consume('invalid');
      return;
    }
    const studentIdNum = Number(deepLinkStudent);
    const recordParsed = parseRecordId(deepLinkRecord);
    if (!Number.isInteger(studentIdNum) || recordParsed.invalid) {
      consume('invalid');
      return;
    }
    if (loading) return;
    const found = students.find((s) => s.id === studentIdNum);
    if (found) {
      deepLinkConsumedRef.current = true;
      setEditingStudent(found);
      setDeepLinkTab(deepLinkTabParam);
      setHighlightRecordId(recordParsed.id);
      setSearchParams({}, { replace: true });
      return;
    }
    // Le dossier n'affiche que les classes actives du lecteur : on interroge
    // l'API directement avant de conclure à une perte d'accès (multi-années,
    // leçon YP-86J).
    studentsApi.list().then((all) => {
      const full = all.find((s) => s.id === studentIdNum);
      if (full) {
        deepLinkConsumedRef.current = true;
        setEditingStudent(full);
        setDeepLinkTab(deepLinkTabParam);
        setHighlightRecordId(recordParsed.id);
        setSearchParams({}, { replace: true });
      } else {
        consume('revoked');
      }
    }).catch(() => consume('revoked'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkStudent, deepLinkTabParam, deepLinkRecord, loading, students]);

  const filteredStudents = students.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.lastname.toLowerCase().includes(q) ||
      s.firstname.toLowerCase().includes(q) ||
      s.notes.toLowerCase().includes(q)
    );
  });

  const studentsByClass = (classId: number) =>
    filteredStudents.filter((s) => s.class_id === classId);

  async function handleDragDrop(targetClassId: number) {
    if (!draggedStudent || draggedStudent.class_id === targetClassId) {
      setDraggedStudent(null); setDragOverClassId(null); return;
    }
    const studentName = `${draggedStudent.firstname} ${draggedStudent.lastname}`;
    const targetClass = activeClasses.find((c) => c.id === targetClassId);
    const targetName = targetClass?.name ?? 'la classe';
    try {
      await studentsApi.update(draggedStudent.id, { class_id: targetClassId });
      setMoveToast(`${studentName} déplacé vers "${targetName}"`);
      setTimeout(() => setMoveToast(null), 3000);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du déplacement');
    }
    setDraggedStudent(null); setDragOverClassId(null);
  }

  async function handleDelete(id: number) {
    try {
      await studentsApi.delete(id);
      setDeleteConfirm(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    }
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    } catch { return dateStr; }
  };

  // ===== Student Dossier View =====
  if (editingStudent) {
    return (
      <StudentDossier
        student={editingStudent}
        classItem={activeClasses.find((c) => c.id === editingStudent.class_id) ?? null}
        yearName={activeYear?.name ?? '—'}
        schoolYearId={activeYearId ?? null}
        initialTab={deepLinkTab}
        highlightRecordId={highlightRecordId}
        onBack={async () => { setEditingStudent(null); setDeepLinkTab(null); setHighlightRecordId(null); await loadData(); }}
        onError={(msg) => setError(msg)}
      />
    );
  }

  // ===== Student Create/Edit Modal =====
  if (creatingStudent) {
    return (
      <StudentFormModal
        classId={creatingStudent.classId}
        classes={activeClasses}
        editingStudent={null}
        onCancel={() => setCreatingStudent(null)}
        onSaved={async () => { setCreatingStudent(null); await loadData(); }}
        onError={(msg) => setError(msg)}
      />
    );
  }

  const totalStudents = students.length;

  return (
    <AppLayout
      title="Élèves"
      subtitle={`${totalStudents} élève${totalStudents > 1 ? 's' : ''} réparti${totalStudents > 1 ? 's' : ''} dans ${activeClasses.length} classe${activeClasses.length > 1 ? 's' : ''}`}
      actions={
        activeClasses.length > 0 ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-primary-200 bg-primary-50 px-4 py-2.5 text-sm font-medium text-primary-700 shadow-sm transition hover:bg-primary-100"
            >
              <Upload className="h-4 w-4" />
              Importer une passation
            </button>
            <button
              onClick={() => {
                const primary = activeClasses.find((c) => !('shared' in c && c.shared) && c.is_primary === true);
                setCreatingStudent({ classId: (primary ?? activeClasses[0])?.id ?? 0 });
              }}
              className="btn btn-md btn-primary focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2"
            >
              <Plus className="h-4 w-4" />
              Nouvel élève
            </button>
          </div>
        ) : undefined
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          {error}
          <button onClick={() => setError(null)} className="ml-2 text-rose-400 hover:text-danger-600">
            <X className="inline h-4 w-4" />
          </button>
        </div>
      )}

      {trombiClass && (
        <TrombinoscopeModal
          className={trombiClass.name}
          students={students.filter((s) => s.class_id === trombiClass.id)}
          onClose={() => setTrombiClass(null)}
          onError={(msg) => setError(msg)}
        />
      )}

      {listClass && (
        <ClassListModal
          className={listClass.name}
          students={students.filter((s) => s.class_id === listClass.id)}
          schoolYearId={activeYearId ?? null}
          onClose={() => setListClass(null)}
          onError={(msg) => setError(msg)}
        />
      )}

      {showImport && (
        <ImportPassationModal
          classes={activeClasses.map((c) => ({ id: c.id, name: c.name }))}
          onImported={async () => { setShowImport(false); await loadData(); }}
          onCancel={() => setShowImport(false)}
          onError={(msg) => setError(msg)}
        />
      )}

      {deepLinkStatus !== 'ok' && <DeepLinkBanner status={deepLinkStatus} />}

      <div className="mb-6 relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un élève..."
          className="input-base pl-10 pr-4"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      ) : activeClasses.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Users className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucune classe active</p>
          <p className="mt-1 text-sm text-slate-400">Créez d'abord une classe pour pouvoir ajouter des élèves</p>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-200 px-4 py-2.5 text-sm text-blue-700">
            <GripVertical className="h-4 w-4 flex-shrink-0" />
            <span>Glissez un élève d'une classe à une autre pour le changer de classe</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {activeClasses.map((cls) => {
              const classStudents = studentsByClass(cls.id);
              return (
                <div
                  key={cls.id}
                  onDragOver={(e) => { e.preventDefault(); if (dragOverClassId !== cls.id) setDragOverClassId(cls.id); }}
                  onDragLeave={() => { if (dragOverClassId === cls.id) setDragOverClassId(null); }}
                  onDrop={() => handleDragDrop(cls.id)}
                  className={`flex flex-col rounded-2xl border bg-white shadow-sm transition ${
                    dragOverClassId === cls.id ? 'border-primary-400 ring-2 ring-primary-200 bg-primary-50/30' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                    <div>
                      <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">{(cls as any).shared && <span>👥</span>}{cls.name}</h3>
                      <p className="text-xs text-slate-500">{cls.level} · {cls.school_year}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        <Users className="h-3 w-3" />{classStudents.length}
                      </span>
                      <button
                        onClick={() => setListClass({ id: cls.id, name: cls.name })}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-primary-50 hover:text-primary-600"
                        title="Générer une liste de classe (PDF)"
                      >
                        <FileText className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setTrombiClass({ id: cls.id, name: cls.name })}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-primary-50 hover:text-primary-600"
                        title="Générer le trombinoscope (PDF)"
                      >
                        <Users className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setCreatingStudent({ classId: cls.id })}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-primary-600"
                        title="Ajouter un élève"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-[120px] px-3 py-3">
                    {classStudents.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 text-center">
                        <p className="text-sm text-slate-400">Aucun élève</p>
                        {dragOverClassId === cls.id && (
                          <p className="mt-1 text-xs font-medium text-primary-600">Déposer ici</p>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {[...classStudents]
                          .sort((a, b) => a.lastname.localeCompare(b.lastname, 'fr'))
                          .map((student) => (
                          <div
                            key={student.id}
                            draggable
                            onDragStart={() => setDraggedStudent(student)}
                            onDragEnd={() => { setDraggedStudent(null); setDragOverClassId(null); }}
                            className={`group relative flex flex-col items-center rounded-xl border border-slate-100 bg-white p-3 cursor-grab transition hover:border-primary-200 hover:shadow-md active:cursor-grabbing ${
                              draggedStudent?.id === student.id ? 'opacity-40' : ''
                            }`}
                          >
                            <button
                              onClick={() => setEditingStudent(student)}
                              className="flex flex-col items-center w-full"
                            >
                              {student.photo_url ? (
                                <img
                                  src={student.photo_url}
                                  alt=""
                                  decoding="sync"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden'); }}
                                  className="h-14 w-14 rounded-full object-cover ring-2 ring-slate-100 mb-2 bg-slate-100"
                                />
                              ) : null}
                              <div
                                className={`${student.photo_url ? 'hidden ' : ''}flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 to-primary-100 text-blue-700 text-base font-bold mb-2 ring-2 ring-slate-100`}
                              >
                                {(student.firstname[0] ?? '') + (student.lastname[0] ?? '')}
                              </div>
                              <p className="text-xs font-semibold text-slate-900 text-center leading-tight">{student.lastname}</p>
                              <p className="text-xs text-slate-500 text-center leading-tight">{student.firstname}</p>
                            </button>
                            <div className="absolute top-1 right-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                              <button
                                onClick={() => setEditingStudent(student)}
                                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-primary-600"
                                title="Ouvrir le dossier"
                              >
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirm(student.id)}
                                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-danger-50 hover:text-danger-500"
                                title="Supprimer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {search.trim() && filteredStudents.length === 0 && (
            <div className="mt-6 text-center text-sm text-slate-400">
              Aucun élève ne correspond à "{search}"
            </div>
          )}
        </>
      )}

      {moveToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
          <ArrowRight className="h-4 w-4 text-primary-400" />{moveToast}
        </div>
      )}

      {deleteConfirm !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-xl p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
              <Trash2 className="h-6 w-6 text-danger-600" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Supprimer cet élève ?</h3>
            <p className="mt-1 text-sm text-slate-500">Cette action est irréversible.</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
              <button onClick={() => handleDelete(deleteConfirm)} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700">
                <Trash2 className="h-4 w-4" /> Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

// ============================================================
// STUDENT DOSSIER — Full student record with tabs
// ============================================================

function StudentDossier({
  student, classItem, yearName, schoolYearId, initialTab, highlightRecordId, onBack, onError,
}: {
  student: StudentItem;
  classItem: ClassItem | null;
  yearName: string;
  schoolYearId: number | null;
  initialTab?: DossierTab | null;
  highlightRecordId?: number | null;
  onBack: () => void;
  onError: (msg: string) => void;
}) {
  const { alias, canAccess } = useAuth();
  const [tab, setTab] = useState<DossierTab>(initialTab ?? 'info');
  const [contacts, setContacts] = useState<StudentContactItem[]>([]);
  const [supports, setSupports] = useState<StudentSupportItem[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [photoModal, setPhotoModal] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const exportSections = DOSSIER_EXPORT_SECTIONS.filter((s) => s.key !== 'parents' || (!alias || canAccess('student-contacts')));
  const [editContactId, setEditContactId] = useState<number | null>(null);
  const [showContactForm, setShowContactForm] = useState(false);

  const [infoForm, setInfoForm] = useState<Partial<StudentItem>>(student);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    try {
      const [c, s, itv] = await Promise.all([
        studentContactsApi.list({ student_id: student.id, school_year_id: schoolYearId ?? undefined }),
        studentSupportsApi.list({ student_id: student.id, school_year_id: schoolYearId ?? undefined }),
        interviewsApi.list({ student_id: student.id }),
      ]);
      setContacts(c);
      setSupports(s);
      setInterviews(itv);
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [student.id, schoolYearId]);

  useEffect(() => { loadDossier(); }, [loadDossier]);

  async function handleSaveInfo() {
    setSaving(true);
    try {
      const updated = await studentsApi.update(student.id, infoForm);
      setInfoForm(updated);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally { setSaving(false); }
  }

  async function handleDeletePhoto() {
    setSaving(true);
    try {
      const updated = await studentsApi.update(student.id, { photo_url: '' });
      setInfoForm(updated);
      setPhotoModal(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur');
    } finally { setSaving(false); }
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    } catch { return dateStr; }
  };

  async function handleExportDossier(keys: DossierSectionKey[]) {
    setExportingPdf(true);
    try {
      const needEvaluations = keys.includes('evaluations') || keys.includes('bulletin') || keys.includes('synthese');
      const needObservations = keys.includes('observations') || keys.includes('synthese');
      const needAbsences = keys.includes('synthese') || keys.includes('absences');
      const needCapacites = keys.includes('capacites');
      const [evs, obs, abs, comps, caps, years] = await Promise.all([
        needEvaluations
          ? evaluationsApi.list(schoolYearId ? { school_year_id: schoolYearId } : undefined).catch(() => [])
          : Promise.resolve([]),
        needObservations
          ? observationsApi.list({ student_id: student.id }).catch(() => [])
          : Promise.resolve([]),
        needAbsences
          ? absencesApi.list({ student_id: student.id }).catch(() => [])
          : Promise.resolve([]),
        keys.includes('evaluations')
          ? compensationsApi.list({ student_id: student.id }).catch(() => [])
          : Promise.resolve([]),
        needCapacites
          ? studentCapabilitiesApi.list({ student_id: student.id }).catch(() => [])
          : Promise.resolve([]),
        needCapacites
          ? schoolYearsApi.list().catch(() => [])
          : Promise.resolve([]),
      ]);
      exportDossierPdf(
        infoForm, contacts, supports, interviews, classItem, yearName, keys,
        {
          evaluations: (evs as EvaluationItem[]).map((e) => ({ ...e, grades: e.grades ?? [] })),
          observations: obs as ObservationItem[],
          absences: abs as AbsenceItem[],
          compensations: (comps as CompensationItem[]).filter(hasActiveMeasures),
          capabilityReports: caps as StudentCapabilityReportItem[],
          schoolYears: years as SchoolYearItem[],
        },
      );
      setExportModalOpen(false);
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <AppLayout
      title={`${student.lastname} ${student.firstname}`}
      subtitle={`${classItem?.name ?? '—'} · ${yearName}`}
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              try {
                const data = await passationApi.export(student.id);
                const slug = `${student.lastname}_${student.firstname}`.toLowerCase()
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_');
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${slug}.yxoria`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Erreur lors de l\'export');
              }
            }}
            className="btn btn-md btn-primary"
          >
            <Upload className="h-4 w-4" /> Exporter la passation
          </button>
          <button
            onClick={() => setExportModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <FileDown className="h-4 w-4" /> Exporter PDF
          </button>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> Retour à la liste
          </button>
        </div>
      }
    >
      {/* Header card with photo + basic info */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-5">
          <button onClick={() => setPhotoModal(true)} className="group relative flex-shrink-0">
            {infoForm.photo_url ? (
              <img
                src={infoForm.photo_url}
                alt=""
                onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden'); }}
                className="h-20 w-20 rounded-2xl object-cover ring-2 ring-slate-200"
              />
            ) : null}
            <div className={`flex h-20 w-20 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 text-2xl font-bold ring-2 ring-slate-200 ${infoForm.photo_url ? 'hidden' : ''}`}>
              {(student.firstname[0] ?? '') + (student.lastname[0] ?? '')}
            </div>
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-900/0 group-hover:bg-slate-900/40 transition">
              <Camera className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition" />
            </div>
          </button>
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-slate-900">{student.lastname} {student.firstname}</h2>
            <div className="mt-1 flex items-center gap-3 text-sm text-slate-500 flex-wrap">
              <span>{classItem?.name ?? '—'}</span>
              <span>·</span>
              <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {formatDate(student.birthdate)}</span>
              {student.gender && <><span>·</span><span>{GENDER_OPTIONS.find((g) => g.value === student.gender)?.label ?? student.gender}</span></>}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        <TabButton active={tab === 'info'} onClick={() => setTab('info')} icon={<UserCircle className="h-4 w-4" />} label="Informations" />
        <TabButton active={tab === 'synthese'} onClick={() => setTab('synthese')} icon={<Sparkles className="h-4 w-4" />} label="Synthèse" />
        <TabButton active={tab === 'sport'} onClick={() => setTab('sport')} icon={<HeartPulse className="h-4 w-4" />} label="Sport et santé" />
        {(!alias || canAccess('student-contacts')) && (
          <TabButton active={tab === 'family'} onClick={() => setTab('family')} icon={<Heart className="h-4 w-4" />} label="Famille" badge={contacts.length} />
        )}
        <TabButton active={tab === 'supports'} onClick={() => setTab('supports')} icon={<Shield className="h-4 w-4" />} label="Suivis" badge={supports.filter((s) => s.enabled).length} />
        <TabButton active={tab === 'notes'} onClick={() => setTab('notes')} icon={<GraduationCap className="h-4 w-4" />} label="Évaluations" />
        <TabButton active={tab === 'entretiens'} onClick={() => setTab('entretiens')} icon={<Handshake className="h-4 w-4" />} label="Entretiens" badge={interviews.length} />
        <TabButton active={tab === 'capacites'} onClick={() => setTab('capacites')} icon={<Sparkles className="h-4 w-4" />} label="Capacités transversales" />
        <TabButton active={tab === 'comportement'} onClick={() => setTab('comportement')} icon={<MessageSquareText className="h-4 w-4" />} label="Comportement" />
        <TabButton active={tab === 'archives'} onClick={() => setTab('archives')} icon={<Archive className="h-4 w-4" />} label="Archives" />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-slate-300" /></div>
      ) : (
        <>
          {tab === 'info' && (
            <InfoTab form={infoForm} setForm={setInfoForm} onSave={handleSaveInfo} saving={saving} formatDate={formatDate} />
          )}
          {tab === 'sport' && (
            <SportHealthTab form={infoForm} setForm={setInfoForm} onSave={handleSaveInfo} saving={saving} />
          )}
          {tab === 'family' && (
            <FamilyTab
              studentId={student.id}
              schoolYearId={schoolYearId}
              contacts={contacts}
              onReload={loadDossier}
              onError={onError}
              showForm={showContactForm}
              setShowForm={setShowContactForm}
              editId={editContactId}
              setEditId={setEditContactId}
            />
          )}
          {tab === 'supports' && (
            <SupportsTab
              studentId={student.id}
              schoolYearId={schoolYearId}
              supports={supports}
              onReload={loadDossier}
              onError={onError}
            />
          )}
          {tab === 'archives' && (
            <ArchivesTab studentId={student.id} onError={onError} />
          )}
          {tab === 'entretiens' && (
            <InterviewsHistoryTab interviews={interviews} classItem={classItem} />
          )}
          {tab === 'notes' && (
            <StudentNotesTab studentId={student.id} classId={student.class_id} yearName={yearName} onError={onError} gradingSystem={classItem?.grading_system} />
          )}
          {tab === 'synthese' && (
            <StudentSynthesisTab
              student={student}
              classItem={classItem}
              yearName={yearName}
              schoolYearId={schoolYearId}
              supports={supports}
              interviews={interviews}
              contacts={contacts}
              onError={onError}
            />
          )}
          {tab === 'capacites' && (
            <CapacitesTab studentId={student.id} schoolYearId={schoolYearId} studentName={`${student.lastname} ${student.firstname}`} onError={onError} highlightRecordId={highlightRecordId} studentClassId={student.class_id ?? null} />
          )}
          {tab === 'comportement' && (
            <StudentBehaviorTab
              studentId={student.id}
              studentName={`${student.firstname} ${student.lastname}`}
              className={classItem?.name ?? ''}
              onError={onError}
              highlightRecordId={highlightRecordId}
            />
          )}
        </>
      )}

      {photoModal && (
        <PhotoModal
          currentPhoto={infoForm.photo_url ?? ''}
          onSave={async (url) => {
            setSaving(true);
            try {
              const updated = await studentsApi.update(student.id, { photo_url: url });
              setInfoForm(updated);
              setPhotoModal(false);
            } catch (err) { onError(err instanceof Error ? err.message : 'Erreur'); }
            finally { setSaving(false); }
          }}
          onDelete={handleDeletePhoto}
          onCancel={() => setPhotoModal(false)}
          saving={saving}
        />
      )}

      {exportModalOpen && (
        <DossierExportModal
          available={exportSections}
          generating={exportingPdf}
          onGenerate={handleExportDossier}
          onCancel={() => setExportModalOpen(false)}
        />
      )}
    </AppLayout>
  );
}

function TabButton({ active, onClick, icon, label, badge }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; badge?: number }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
        active ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
      }`}
    >
      {icon}
      {label}
      {badge !== undefined && badge > 0 && (
        <span className="inline-flex items-center justify-center rounded-full bg-primary-100 px-1.5 py-0.5 text-[10px] font-bold text-primary-700">{badge}</span>
      )}
    </button>
  );
}

// ============================================================
// INTERVIEWS HISTORY TAB — YP-36 Phase 5
// ============================================================

function InterviewsHistoryTab({ interviews, classItem }: { interviews: InterviewItem[]; classItem: ClassItem | null }) {
  const sorted = useMemo(() => {
    return [...interviews].sort((a, b) => {
      const keyA = `${a.interview_date} ${a.interview_time}`;
      const keyB = `${b.interview_date} ${b.interview_time}`;
      if (keyA === keyB) return b.id - a.id;
      return keyA < keyB ? 1 : -1;
    });
  }, [interviews]);

  const cardTeamLabels = (classItem?.team ?? [])
    .map((m) => (m.name.trim() ? `${m.role} — ${m.name.trim()}` : m.role));

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    } catch { return dateStr; }
  };

  return (
    <div className="space-y-6">
      <div className="card p-6 sm:p-8">
        <h3 className="mb-6 text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-gradient-to-b from-primary-500 to-secondary-500" />
          Historique des entretiens
        </h3>
        {sorted.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-slate-200 py-10 text-center">
            <Handshake className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-600">Aucun entretien pour cet élève</p>
            <p className="mt-1 text-sm text-slate-400">Les entretiens enregistrés depuis l'onglet Entretien apparaîtront ici et suivront l'élève en cas de changement de classe ou d'année scolaire</p>
          </div>
        ) : (
          <div className="space-y-4">
            {sorted.map((itv) => (
              <div key={itv.id} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <Handshake className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{itv.main_subject || 'Entretien'}</p>
                      <p className="text-xs text-slate-500">{formatDate(itv.interview_date)}{itv.interview_time ? ` · ${itv.interview_time}` : ''}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    Entretien
                  </span>
                </div>
                <div className="space-y-3 px-5 py-4">
                  {itv.present_people && (
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Personnes présentes</p>
                      <p className="mt-0.5 text-sm text-slate-700">{itv.present_people}</p>
                    </div>
                  )}
                  {itv.purposes && (
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Motifs</p>
                      <p className="mt-0.5 text-sm text-slate-700">{itv.purposes}</p>
                    </div>
                  )}
                  {itv.report && (
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Résumé</p>
                      <p className="mt-0.5 whitespace-pre-line text-sm text-slate-700">{itv.report}</p>
                    </div>
                  )}
                  <InterviewCommentsSection interviewId={itv.id} teamLabels={cardTeamLabels} canComment={itv.can_comment !== false} canDeleteOthers={itv.can_edit === true} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// INFO TAB — Personal information
// ============================================================

function InfoTab({ form, setForm, onSave, saving, formatDate }: {
  form: Partial<StudentItem>;
  setForm: (f: Partial<StudentItem>) => void;
  onSave: () => void;
  saving: boolean;
  formatDate: (d: string) => string;
}) {
  function update(field: keyof StudentItem, value: string) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="space-y-6">
      <div className="card p-6 sm:p-8">
        <h3 className="mb-6 text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-gradient-to-b from-primary-500 to-secondary-500" />
          Informations de l'élève
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <Field label="Sexe">
            <select value={form.gender ?? ''} onChange={(e) => update('gender', e.target.value)} className={inputClass}>
              {GENDER_OPTIONS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </Field>
          <Field label="Nom">
            <input type="text" value={form.lastname ?? ''} onChange={(e) => update('lastname', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Prénom">
            <input type="text" value={form.firstname ?? ''} onChange={(e) => update('firstname', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Date de naissance">
            <input type="date" value={form.birthdate ?? ''} onChange={(e) => update('birthdate', e.target.value)} className={inputClass} />
          </Field>
          <Field label="N° AVS">
            <input type="text" value={form.avs_number ?? ''} onChange={(e) => update('avs_number', e.target.value)} className={inputClass} placeholder="756.xxxx.xxxx.xx" />
          </Field>
          <Field label="Langue maternelle">
            <input type="text" value={form.native_language ?? ''} onChange={(e) => update('native_language', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Langue parlée">
            <input type="text" value={form.spoken_language ?? ''} onChange={(e) => update('spoken_language', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Religion">
            <input type="text" value={form.religion ?? ''} onChange={(e) => update('religion', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Nationalité">
            <input type="text" value={form.nationality ?? ''} onChange={(e) => update('nationality', e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>

      <div className="card p-6 sm:p-8">
        <h3 className="mb-6 text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-gradient-to-b from-primary-500 to-secondary-500" />
          Adresse
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <Field label="Pays de domicile">
            <input type="text" value={form.residence_country ?? ''} onChange={(e) => update('residence_country', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Commune">
            <input type="text" value={form.commune ?? ''} onChange={(e) => update('commune', e.target.value)} className={inputClass} />
          </Field>
          <Field label="NPA / Localité">
            <input type="text" value={form.npa ?? ''} onChange={(e) => update('npa', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Rue">
            <input type="text" value={form.street ?? ''} onChange={(e) => update('street', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Numéro de rue">
            <input type="text" value={form.street_number ?? ''} onChange={(e) => update('street_number', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Complément d'adresse">
            <input type="text" value={form.address_complement ?? ''} onChange={(e) => update('address_complement', e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>

      <div className="card p-6 sm:p-8">
        <h3 className="mb-6 text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-gradient-to-b from-primary-500 to-secondary-500" />
          Contact & Notes
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Email">
            <input type="email" value={form.email ?? ''} onChange={(e) => update('email', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Notes">
            <textarea value={form.notes ?? ''} onChange={(e) => update('notes', e.target.value)} rows={3} className={inputClass} />
          </Field>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Enregistrer les informations
        </button>
      </div>
    </div>
  );
}

// ============================================================
// SPORT & HEALTH TAB — Camps, piscine, ski, sorties (YP-29)
// ============================================================

function SportHealthTab({ form, setForm, onSave, saving }: {
  form: Partial<StudentItem>;
  setForm: (f: Partial<StudentItem>) => void;
  onSave: () => void;
  saving: boolean;
}) {
  function update(field: keyof StudentItem, value: string) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="space-y-6">
      <div className="card p-6 sm:p-8">
        <h3 className="mb-6 text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-gradient-to-b from-primary-500 to-secondary-500" />
          Santé
        </h3>
        <div className="space-y-5">
          <Field label="Allergies">
            <textarea value={form.allergies ?? ''} onChange={(e) => update('allergies', e.target.value)} rows={2} className={inputClass} placeholder="Allergies alimentaires, médicamenteuses, saisonnières..." />
          </Field>
          <Field label="Antécédents médicaux">
            <textarea value={form.medical_history ?? ''} onChange={(e) => update('medical_history', e.target.value)} rows={2} className={inputClass} placeholder="Maladies, opérations, traitements en cours, restrictions physiques..." />
          </Field>
          <Field label="Régime spécial">
            <textarea value={form.special_diet ?? ''} onChange={(e) => update('special_diet', e.target.value)} rows={2} className={inputClass} placeholder="Végétarien, sans lactose, sans gluten, halal, cachout, autres..." />
          </Field>
        </div>
      </div>

      <div className="card p-6 sm:p-8">
        <h3 className="mb-6 text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-gradient-to-b from-primary-500 to-secondary-500" />
          Activités sportives
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <Field label="Pointure de chaussures">
            <input type="number" min="0" value={form.shoe_size ?? ''} onChange={(e) => update('shoe_size', e.target.value)} className={inputClass} placeholder="Ex : 34" />
          </Field>
          <Field label="Natation">
            <select value={form.swimming_level ?? ''} onChange={(e) => update('swimming_level', e.target.value)} className={inputClass}>
              <option value="">—</option>
              {SWIMMING_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </Field>
          <Field label="Ski">
            <select value={form.ski_level ?? ''} onChange={(e) => update('ski_level', e.target.value)} className={inputClass}>
              <option value="">—</option>
              {SKI_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </Field>
          <Field label="Latéralité">
            <select value={form.laterality ?? ''} onChange={(e) => update('laterality', e.target.value)} className={inputClass}>
              <option value="">—</option>
              {LATERALITY_OPTIONS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </Field>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Enregistrer les informations
        </button>
      </div>
    </div>
  );
}

// ============================================================
// FAMILY TAB — Contacts / Parents
// ============================================================

function FamilyTab({
  studentId, schoolYearId, contacts, onReload, onError, showForm, setShowForm, editId, setEditId,
}: {
  studentId: number;
  schoolYearId: number | null;
  contacts: StudentContactItem[];
  onReload: () => void;
  onError: (msg: string) => void;
  showForm: boolean;
  setShowForm: (v: boolean) => void;
  editId: number | null;
  setEditId: (v: number | null) => void;
}) {
  const editing = editId !== null ? contacts.find((c) => c.id === editId) ?? null : null;

  async function handleDelete(id: number) {
    try {
      await studentContactsApi.delete(id);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur');
    }
  }

  if (showForm || editing) {
    return (
      <ContactForm
        studentId={studentId}
        schoolYearId={schoolYearId}
        editing={editing}
        onSaved={async () => { setShowForm(false); setEditId(null); await onReload(); }}
        onCancel={() => { setShowForm(false); setEditId(null); }}
        onError={onError}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-slate-900">Parents et famille</h3>
        <button
          onClick={() => setShowForm(true)}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" /> Ajouter une personne
        </button>
      </div>

      {contacts.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Heart className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucune personne de référence</p>
          <p className="mt-1 text-sm text-slate-400">Ajoutez un parent, tuteur ou autre personne de référence</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {contacts.map((c) => (
            <div key={c.id} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50">
                    <User className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900">{c.firstname} {c.lastname}</h4>
                    <p className="text-xs text-slate-400">{c.relationship || '—'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                  <button onClick={() => setEditId(c.id)} className="p-2 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => handleDelete(c.id)} className="p-2 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition" title="Supprimer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 text-sm text-slate-600">
                {c.parental_authority && (
                  <p className="flex items-center gap-2 text-xs text-primary-600 font-medium">
                    <Shield className="h-3.5 w-3.5" /> Autorité parentale
                  </p>
                )}
                {c.phone_private && <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-slate-400" /> {c.phone_private}</p>}
                {c.phone_work && <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-slate-400" /> {c.phone_work} (prof.)</p>}
                {c.email_private && <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-slate-400" /> {c.email_private}</p>}
                {c.email_work && <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-slate-400" /> {c.email_work} (prof.)</p>}
                {(c.street || c.commune) && <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-slate-400" /> {c.street} {c.street_number}, {c.npa} {c.commune}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ContactForm({
  studentId, schoolYearId, editing, onSaved, onCancel, onError,
}: {
  studentId: number;
  schoolYearId: number | null;
  editing: StudentContactItem | null;
  onSaved: () => void;
  onCancel: () => void;
  onError: (msg: string) => void;
}) {
  const [form, setForm] = useState<StudentContactBody>(() => ({
    student_id: studentId,
    school_year_id: schoolYearId,
    gender: editing?.gender ?? '',
    lastname: editing?.lastname ?? '',
    firstname: editing?.firstname ?? '',
    relationship: editing?.relationship ?? '',
    birthdate: editing?.birthdate ?? '',
    parental_authority: editing?.parental_authority ?? false,
    avs_number: editing?.avs_number ?? '',
    nationality: editing?.nationality ?? '',
    residence_country: editing?.residence_country ?? '',
    commune: editing?.commune ?? '',
    npa: editing?.npa ?? '',
    street: editing?.street ?? '',
    street_number: editing?.street_number ?? '',
    address_complement: editing?.address_complement ?? '',
    phone_private: editing?.phone_private ?? '',
    phone_work: editing?.phone_work ?? '',
    email_private: editing?.email_private ?? '',
    email_work: editing?.email_work ?? '',
  }));
  const [saving, setSaving] = useState(false);

  function update(field: keyof StudentContactBody, value: string | boolean) {
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await studentContactsApi.update(editing.id, form);
      } else {
        await studentContactsApi.create(form);
      }
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur');
    } finally { setSaving(false); }
  }

  return (
    <div className="card p-6 sm:p-8">
      <div className="mb-6 flex items-center justify-between">
        <h3 className="text-lg font-bold text-slate-900">{editing ? 'Modifier la personne' : 'Ajouter une personne'}</h3>
        <button onClick={onCancel} className="text-slate-400 hover:text-slate-600 transition"><X className="h-5 w-5" /></button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="Sexe">
            <select value={form.gender} onChange={(e) => update('gender', e.target.value)} className={inputClass}>
              {GENDER_OPTIONS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </Field>
          <Field label="Nom">
            <input type="text" value={form.lastname} onChange={(e) => update('lastname', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Prénom">
            <input type="text" value={form.firstname} onChange={(e) => update('firstname', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Type de lien">
            <select value={form.relationship} onChange={(e) => update('relationship', e.target.value)} className={inputClass}>
              <option value="">—</option>
              {RELATIONSHIP_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Date de naissance">
            <input type="date" value={form.birthdate} onChange={(e) => update('birthdate', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Autorité parentale">
            <label className="flex items-center gap-2 mt-2">
              <input type="checkbox" checked={form.parental_authority} onChange={(e) => update('parental_authority', e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400" />
              <span className="text-sm text-slate-700">Oui</span>
            </label>
          </Field>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="N° AVS">
            <input type="text" value={form.avs_number} onChange={(e) => update('avs_number', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Nationalité">
            <input type="text" value={form.nationality} onChange={(e) => update('nationality', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Pays de domicile">
            <input type="text" value={form.residence_country} onChange={(e) => update('residence_country', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Commune">
            <input type="text" value={form.commune} onChange={(e) => update('commune', e.target.value)} className={inputClass} />
          </Field>
          <Field label="NPA / Localité">
            <input type="text" value={form.npa} onChange={(e) => update('npa', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Rue">
            <input type="text" value={form.street} onChange={(e) => update('street', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Numéro de rue">
            <input type="text" value={form.street_number} onChange={(e) => update('street_number', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Complément d'adresse">
            <input type="text" value={form.address_complement} onChange={(e) => update('address_complement', e.target.value)} className={inputClass} />
          </Field>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Téléphone privé">
            <input type="tel" value={form.phone_private} onChange={(e) => update('phone_private', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Téléphone professionnel">
            <input type="tel" value={form.phone_work} onChange={(e) => update('phone_work', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Email privé">
            <input type="email" value={form.email_private} onChange={(e) => update('email_private', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Email professionnel">
            <input type="email" value={form.email_work} onChange={(e) => update('email_work', e.target.value)} className={inputClass} />
          </Field>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
          <button type="submit" disabled={saving} className="btn btn-md btn-primary">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {editing ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ============================================================
// SUPPORTS TAB — Specialized follow-ups
// ============================================================

function SupportsTab({
  studentId, schoolYearId, supports, onReload, onError,
}: {
  studentId: number;
  schoolYearId: number | null;
  supports: StudentSupportItem[];
  onReload: () => void;
  onError: (msg: string) => void;
}) {
  const supportsMap = useMemo(() => {
    const m: Record<string, StudentSupportItem> = {};
    for (const s of supports) m[s.support_type] = s;
    return m;
  }, [supports]);

  return (
    <div className="space-y-4">
      <div className="card p-6 sm:p-8">
        <h3 className="mb-3 text-lg font-bold text-slate-900">Suivis spécialisés</h3>
        <p className="mb-6 text-sm text-slate-400">Activez les suivis concernés et renseignez les informations pour chaque mesure.</p>
        <div className="space-y-3">
          {SUPPORT_TYPES.map((st) => (
            <SupportCard
              key={st.key}
              studentId={studentId}
              schoolYearId={schoolYearId}
              supportType={st.key}
              label={st.label}
              existing={supportsMap[st.key] ?? null}
              onReload={onReload}
              onError={onError}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function SupportCard({
  studentId, schoolYearId, supportType, label, existing, onReload, onError,
}: {
  studentId: number;
  schoolYearId: number | null;
  supportType: string;
  label: string;
  existing: StudentSupportItem | null;
  onReload: () => void;
  onError: (msg: string) => void;
}) {
  const [enabled, setEnabled] = useState(existing?.enabled ?? false);
  const [form, setForm] = useState<StudentSupportBody>(() => ({
    student_id: studentId,
    school_year_id: schoolYearId,
    support_type: supportType,
    enabled: existing?.enabled ?? false,
    start_date: existing?.start_date ?? '',
    status: existing?.status ?? '',
    reference_person: existing?.reference_person ?? '',
    remarks: existing?.remarks ?? '',
    extra_time: existing?.extra_time ?? false,
    extra_time_minutes: existing?.extra_time_minutes ?? 0,
    computer: existing?.computer ?? false,
    instructions_reread: existing?.instructions_reread ?? false,
    instructions_reformulated: existing?.instructions_reformulated ?? false,
    extra_material: existing?.extra_material ?? false,
    extra_material_desc: existing?.extra_material_desc ?? '',
    differentiated_format: existing?.differentiated_format ?? false,
    differentiated_format_desc: existing?.differentiated_format_desc ?? '',
    adult_dictation: existing?.adult_dictation ?? false,
    other: existing?.other ?? false,
    other_desc: existing?.other_desc ?? '',
  }));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(existing?.enabled ?? false);
    setForm({
      student_id: studentId,
      school_year_id: schoolYearId,
      support_type: supportType,
      enabled: existing?.enabled ?? false,
      start_date: existing?.start_date ?? '',
      status: existing?.status ?? '',
      reference_person: existing?.reference_person ?? '',
      remarks: existing?.remarks ?? '',
      extra_time: existing?.extra_time ?? false,
      extra_time_minutes: existing?.extra_time_minutes ?? 0,
      computer: existing?.computer ?? false,
      instructions_reread: existing?.instructions_reread ?? false,
      instructions_reformulated: existing?.instructions_reformulated ?? false,
      extra_material: existing?.extra_material ?? false,
      extra_material_desc: existing?.extra_material_desc ?? '',
      differentiated_format: existing?.differentiated_format ?? false,
      differentiated_format_desc: existing?.differentiated_format_desc ?? '',
      adult_dictation: existing?.adult_dictation ?? false,
      other: existing?.other ?? false,
      other_desc: existing?.other_desc ?? '',
    });
  }, [existing, studentId, schoolYearId, supportType]);

  function update(field: keyof StudentSupportBody, value: string | boolean | number) {
    setForm({ ...form, [field]: value });
  }

  async function handleToggle() {
    const newEnabled = !enabled;
    setEnabled(newEnabled);
    setSaving(true);
    try {
      await studentSupportsApi.save({ ...form, enabled: newEnabled });
      await onReload();
    } catch (err) {
      setEnabled(!newEnabled);
      onError(err instanceof Error ? err.message : 'Erreur');
    } finally { setSaving(false); }
  }

  async function handleSave() {
    setSaving(true);
    try {
      await studentSupportsApi.save({ ...form, enabled });
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur');
    } finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!existing) return;
    setSaving(true);
    try {
      await studentSupportsApi.delete(existing.id);
      setEnabled(false);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur');
    } finally { setSaving(false); }
  }

  const isCompensation = supportType === 'compensation';
  const isOther = supportType === 'other';
  const isMta = supportType === 'mta';

  return (
    <div className={`rounded-xl border transition ${enabled ? 'border-primary-200 bg-primary-50/30' : 'border-slate-200 bg-white'}`}>
      <div className="flex items-center justify-between px-4 py-3">
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" checked={enabled} onChange={handleToggle} disabled={saving} className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-400" />
          <span className="text-sm font-semibold text-slate-800">{label}</span>
        </label>
        {saving && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
      </div>

      {enabled && (
        <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3">
          {!isCompensation && !isOther && (
            <>
              {isMta && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Field label="Date de début">
                    <input type="date" value={form.start_date} onChange={(e) => update('start_date', e.target.value)} className={inputClass} />
                  </Field>
                  <Field label="Statut">
                    <select value={form.status} onChange={(e) => update('status', e.target.value)} className={inputClass}>
                      {MTA_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </Field>
                </div>
              )}
              <Field label="Personne de référence">
                <input type="text" value={form.reference_person} onChange={(e) => update('reference_person', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Remarques">
                <textarea value={form.remarks} onChange={(e) => update('remarks', e.target.value)} rows={2} className={inputClass} />
              </Field>
            </>
          )}

          {isCompensation && (
            <div className="space-y-2">
              {COMPENSATION_MEASURES_LIST.map((m) => {
                const checked = form[m.key as keyof StudentSupportBody] as boolean;
                return (
                  <div key={m.key}>
                    <label className="flex items-center gap-2 cursor-pointer py-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => update(m.key as keyof StudentSupportBody, e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                      />
                      <span className="text-sm text-slate-700">{m.label}</span>
                    </label>
                    {m.key === 'extra_time' && checked && (
                      <div className="ml-6 mt-1 mb-2 flex items-center gap-2">
                        <label className="text-xs text-slate-500">Minutes:</label>
                        <input
                          type="number"
                          min={0}
                          step={5}
                          value={form.extra_time_minutes}
                          onChange={(e) => update('extra_time_minutes', parseInt(e.target.value, 10) || 0)}
                          className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                        />
                      </div>
                    )}
                    {m.key === 'extra_material' && checked && (
                      <input type="text" value={form.extra_material_desc} onChange={(e) => update('extra_material_desc', e.target.value)} placeholder="Description du matériel" className={`mt-1 mb-2 ml-6 ${inputClass}`} />
                    )}
                    {m.key === 'differentiated_format' && checked && (
                      <input type="text" value={form.differentiated_format_desc} onChange={(e) => update('differentiated_format_desc', e.target.value)} placeholder="Description du format" className={`mt-1 mb-2 ml-6 ${inputClass}`} />
                    )}
                    {m.key === 'other' && checked && (
                      <input type="text" value={form.other_desc} onChange={(e) => update('other_desc', e.target.value)} placeholder="Description" className={`mt-1 mb-2 ml-6 ${inputClass}`} />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {isOther && (
            <Field label="Description">
              <textarea value={form.remarks} onChange={(e) => update('remarks', e.target.value)} rows={3} className={inputClass} />
            </Field>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {existing && (
              <button onClick={handleDelete} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-danger-600 transition hover:bg-danger-50 disabled:opacity-50">
                <Trash2 className="h-3.5 w-3.5" /> Supprimer
              </button>
            )}
            <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-50">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Enregistrer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// PHOTO MODAL
// ============================================================

// YP-97 : la colonne MySQL photo_url est un TEXT (65 535 octets max).
// Une data-URL trop longue est tronquée ou refusée par MySQL — d'où des
// photos cassées en production. On compresse par passes décroissantes
// jusqu'à garantir une data-URL sous la limite (marge de sécurité incluse).
const PHOTO_MAX_DATAURL_CHARS = 58000;

function compressOnce(src: string, maxSize: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > height) {
        if (width > maxSize) { height = Math.round(height * maxSize / width); width = maxSize; }
      } else {
        if (height > maxSize) { width = Math.round(width * maxSize / height); height = maxSize; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('Canvas not supported')); return; }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

async function compressImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
  const passes: Array<[number, number]> = [
    [1000, 0.85], [800, 0.8], [640, 0.75], [480, 0.7], [360, 0.65], [256, 0.6],
  ];
  let current = dataUrl;
  for (const [maxSize, quality] of passes) {
    current = await compressOnce(current, maxSize, quality);
    if (current.length <= PHOTO_MAX_DATAURL_CHARS) return current;
  }
  throw new Error('Photo trop volumineuse');
}

function PhotoModal({
  currentPhoto, onSave, onDelete, onCancel, saving,
}: {
  currentPhoto: string;
  onSave: (url: string) => void;
  onDelete: () => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [url, setUrl] = useState(currentPhoto);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    setError(null);
    try {
      const compressed = await compressImage(file);
      setUrl(compressed);
    } catch {
      setError('Cette image n\'a pas pu être traitée. Essayez une photo JPG ou PNG plus petite.');
    } finally { setProcessing(false); }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !saving && onCancel()} />
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">Photo de l'élève</h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>

        <div className="mb-4 flex justify-center">
          {url ? (
            <img src={url} alt="" className="h-32 w-32 rounded-2xl object-cover ring-2 ring-slate-200" />
          ) : (
            <div className="flex h-32 w-32 items-center justify-center rounded-2xl bg-slate-100">
              <Camera className="h-10 w-10 text-slate-300" />
            </div>
          )}
        </div>

        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png"
            onChange={handleFile}
            className="hidden"
          />
          <button
            onClick={() => { setError(null); fileInputRef.current?.click(); }}
            disabled={processing}
            className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            {processing ? 'Compression en cours...' : 'Choisir une image (JPG, JPEG, PNG)'}
          </button>
          {error && <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">{error}</div>}

          <div className="flex items-center gap-2">
            <button
              onClick={() => onSave(url)}
              disabled={saving || processing || !url}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Enregistrer
            </button>
            {currentPhoto && (
              <button
                onClick={onDelete}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-danger-600 transition hover:bg-danger-50 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" /> Supprimer
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STUDENT CREATE/EDIT FORM MODAL (for the list view)
// ============================================================

function StudentFormModal({
  classId, classes, editingStudent, onCancel, onSaved, onError,
}: {
  classId: number;
  classes: ClassItem[];
  editingStudent: StudentItem | null;
  onCancel: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    class_id: editingStudent?.class_id ?? classId,
    lastname: editingStudent?.lastname ?? '',
    firstname: editingStudent?.firstname ?? '',
    birthdate: editingStudent?.birthdate ?? '',
    notes: editingStudent?.notes ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.class_id || !form.lastname.trim() || !form.firstname.trim()) {
      setError('Classe, nom et prénom sont obligatoires');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingStudent) {
        await studentsApi.update(editingStudent.id, form);
      } else {
        await studentsApi.create(form);
      }
      onSaved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la sauvegarde';
      setError(msg);
      onError(msg);
    } finally { setSaving(false); }
  }

  return (
    <AppLayout title={editingStudent ? "Modifier l'élève" : 'Nouvel élève'} subtitle="">
      <div className="mx-auto max-w-lg">
        <div className="mb-4 flex items-center justify-between">
          <button onClick={onCancel} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50">
            <ArrowLeft className="h-4 w-4" /> Retour
          </button>
        </div>
        <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-lg font-semibold text-slate-900">{editingStudent ? 'Modifier' : 'Nouvel'} élève</h2>
          </div>
          <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
            <Field label="Classe *">
              <select value={form.class_id} onChange={(e) => setForm({ ...form, class_id: parseInt(e.target.value, 10) })} className={inputClass}>
                {classes.map((cls) => <option key={cls.id} value={cls.id}>{(cls as any).shared ? '👥 ' : ''}{cls.name} — {cls.level}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Nom *"><input type="text" value={form.lastname} onChange={(e) => setForm({ ...form, lastname: e.target.value })} className={inputClass} autoFocus /></Field>
              <Field label="Prénom *"><input type="text" value={form.firstname} onChange={(e) => setForm({ ...form, firstname: e.target.value })} className={inputClass} /></Field>
            </div>
            <Field label="Date de naissance"><input type="date" value={form.birthdate} onChange={(e) => setForm({ ...form, birthdate: e.target.value })} className={inputClass} /></Field>
            <Field label="Notes"><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} className={inputClass} /></Field>
            {error && <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">{error}</div>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
              <button type="submit" disabled={saving} className="btn btn-md btn-primary">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingStudent ? 'Enregistrer' : "Créer l'élève"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppLayout>
  );
}

// ============================================================
// PDF DOSSIER EXPORT (YP-57 v2 : export personnalisable par rubrique)
// ============================================================

// YP-57 : rubriques exportables, dans l’ordre imposé du PDF.
type DossierSectionKey = 'identite' | 'parents' | 'sante' | 'suivis' | 'absences' | 'observations' | 'evaluations' | 'bulletin' | 'synthese' | 'entretiens' | 'capacites';

const DOSSIER_EXPORT_SECTIONS: { key: DossierSectionKey; label: string }[] = [
  { key: 'identite', label: 'Fiche d’identité de l’élève' },
  { key: 'parents', label: 'Coordonnées parents' },
  { key: 'sante', label: 'Santé et sport' },
  { key: 'suivis', label: 'Suivis de l’élève' },
  { key: 'absences', label: 'Absences' },
  { key: 'observations', label: 'Observations' },
  { key: 'evaluations', label: 'Évaluations détaillées' },
  { key: 'bulletin', label: 'Bulletin de notes' },
  { key: 'synthese', label: 'Synthèse de l’élève' },
  { key: 'entretiens', label: 'Entretiens' },
  { key: 'capacites', label: 'Capacités transversales' },
];

// Libellés de validation des observations (même référence que la page Observations).
const OBSERVATION_VALIDATION_LABELS: Record<string, string> = {
  atteint: 'Atteint',
  en_voie: 'En voie d’acquisition',
  difficultes: 'Avec difficultés',
  non_atteint: 'Non atteint',
};

function DossierExportModal({ available, generating, onGenerate, onCancel }: {
  available: { key: DossierSectionKey; label: string }[];
  generating: boolean;
  onGenerate: (keys: DossierSectionKey[]) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<Set<DossierSectionKey>>(() => new Set(available.map((s) => s.key)));

  function toggle(key: DossierSectionKey) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={generating ? undefined : onCancel} />
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">Choisir les informations à inclure dans le PDF</h2>
          <button onClick={onCancel} className="text-slate-400 transition hover:text-slate-600" disabled={generating}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-5">
          <div className="mb-3 flex items-center gap-3">
            <button
              onClick={() => setSelected(new Set(available.map((s) => s.key)))}
              className="text-xs font-medium text-primary-600 transition hover:text-primary-700 hover:underline"
            >
              Tout sélectionner
            </button>
            <button
              onClick={() => setSelected(new Set())}
              className="text-xs font-medium text-slate-500 transition hover:text-slate-700 hover:underline"
            >
              Tout désélectionner
            </button>
          </div>
          <div className="space-y-1">
            {available.map((s) => (
              <label key={s.key} className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition hover:bg-slate-50 ${selected.has(s.key) ? 'bg-primary-50/60' : ''}`}>
                <input
                  type="checkbox"
                  checked={selected.has(s.key)}
                  onChange={() => toggle(s.key)}
                  className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                />
                <span className="text-slate-700">{s.label}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-6 py-4">
          <button onClick={onCancel} disabled={generating} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-60">
            Annuler
          </button>
          <button
            onClick={() => onGenerate(Array.from(selected))}
            disabled={selected.size === 0 || generating}
            className="btn btn-md btn-primary disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            Générer le PDF
          </button>
        </div>
      </div>
    </div>
  );
}

interface DossierExportData {
  evaluations: EvaluationItem[];
  observations: ObservationItem[];
  absences: AbsenceItem[];
  compensations: CompensationItem[];
  capabilityReports: StudentCapabilityReportItem[];
  schoolYears: SchoolYearItem[];
}

function exportDossierPdf(
  student: Partial<StudentItem>,
  contacts: StudentContactItem[],
  supports: StudentSupportItem[],
  interviews: InterviewItem[],
  classItem: ClassItem | null,
  yearName: string,
  sections: DossierSectionKey[],
  data: DossierExportData,
) {
  const has = (k: DossierSectionKey) => sections.includes(k);
  const genderLabel = GENDER_OPTIONS.find((g) => g.value === student.gender)?.label ?? '—';
  const fmtDate = (d: string | undefined) => {
    if (!d) return '—';
    try { return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }); }
    catch { return d; }
  };

  const photoHtml = student.photo_url
    ? `<img src="${student.photo_url}" style="width:120px;height:120px;border-radius:12px;object-fit:cover;border:3px solid #e2e8f0;" />`
    : `<div style="width:120px;height:120px;border-radius:12px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:40px;font-weight:700;color:#3b82f6;border:3px solid #e2e8f0;">${(student.firstname?.[0] ?? '') + (student.lastname?.[0] ?? '')}</div>`;

  const infoRow = (label: string, value: string | undefined) => `<div class="info-row"><span class="info-label">${label}</span><span class="info-value">${value || '—'}</span></div>`;

  const contactsHtml = contacts.length === 0
    ? '<p class="empty">Aucune personne de référence enregistrée.</p>'
    : contacts.map((c) => {
        const contactRows: string[] = [];
        contactRows.push(`<strong>${c.firstname} ${c.lastname}</strong>`);
        if (c.relationship) contactRows.push(`<span class="sub">Lien: ${c.relationship}</span>`);
        if (c.parental_authority) contactRows.push(`<span class="badge">Autorité parentale</span>`);
        if (c.phone_private) contactRows.push(`Tel privé: ${c.phone_private}`);
        if (c.phone_work) contactRows.push(`Tel prof.: ${c.phone_work}`);
        if (c.email_private) contactRows.push(`Email privé: ${c.email_private}`);
        if (c.email_work) contactRows.push(`Email prof.: ${c.email_work}`);
        if (c.street) contactRows.push(`Adresse: ${c.street} ${c.street_number}, ${c.npa} ${c.commune}`);
        if (c.nationality) contactRows.push(`Nationalité: ${c.nationality}`);
        return `<div class="contact-card">${contactRows.map((r) => `<p>${r}</p>`).join('')}</div>`;
      }).join('');

  const supportsHtml = supports.length === 0 || supports.every((s) => !s.enabled)
    ? '<p class="empty">Aucun suivi spécialisé actif.</p>'
    : supports.filter((s) => s.enabled).map((s) => {
        const label = SUPPORT_TYPES.find((st) => st.key === s.support_type)?.label ?? s.support_type;
        const details: string[] = [];
        if (s.reference_person) details.push(`Personne de référence: ${s.reference_person}`);
        if (s.start_date) details.push(`Début: ${fmtDate(s.start_date)}`);
        if (s.status) details.push(`Statut: ${MTA_STATUS_OPTIONS.find((o) => o.value === s.status)?.label ?? s.status}`);
        if (s.remarks) details.push(`Remarques: ${s.remarks}`);
        if (s.support_type === 'compensation') {
          const measures: string[] = [];
          if (s.extra_time) measures.push(`Temps supplémentaire${s.extra_time_minutes > 0 ? ` (${s.extra_time_minutes} min)` : ''}`);
          if (s.computer) measures.push('Ordinateur');
          if (s.instructions_reread) measures.push('Relecture des consignes');
          if (s.instructions_reformulated) measures.push('Reformulation des consignes');
          if (s.extra_material) measures.push(`Matériel supplémentaire${s.extra_material_desc ? `: ${s.extra_material_desc}` : ''}`);
          if (s.differentiated_format) measures.push(`Format différencié${s.differentiated_format_desc ? `: ${s.differentiated_format_desc}` : ''}`);
          if (s.adult_dictation) measures.push("Dictée à l'adulte");
          if (s.other) measures.push(`Autres${s.other_desc ? `: ${s.other_desc}` : ''}`);
          if (measures.length > 0) details.push(`Mesures: ${measures.join(', ')}`);
        }
        return `<div class="support-card"><div class="support-title">${label}</div>${details.map((d) => `<p class="sub">${d}</p>`).join('')}</div>`;
      }).join('');

  // ─── Sections conditionnelles (YP-57 v2) ──────────────────
  const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));

  const healthRow = (label: string, value: string | undefined | number) =>
    value && String(value).trim() !== '' ? `<div class="info-row"><span class="info-label">${label}</span><span class="info-value">${esc(String(value))}</span></div>` : '';
  const sportHealthHtml = has('sante') ? `
    <div class="section">
      <div class="section-title">Santé</div>
      <div class="grid-2">
        ${healthRow('Allergies', student.allergies)}
        ${healthRow('Antécédents médicaux', student.medical_history)}
        ${healthRow('Régime spécial', student.special_diet)}
      </div>
      ${(student.allergies || student.medical_history || student.special_diet) ? '' : '<p class="empty">Aucune information de santé enregistrée.</p>'}
    </div>
    <div class="section">
      <div class="section-title">Activités sportives</div>
      <div class="grid-2">
        ${healthRow('Pointure de chaussures', student.shoe_size)}
        ${healthRow('Natation', student.swimming_level)}
        ${healthRow('Ski', student.ski_level)}
        ${healthRow('Latéralité', student.laterality)}
      </div>
      ${(student.shoe_size || student.swimming_level || student.ski_level || student.laterality) ? '' : '<p class="empty">Aucune information sportive enregistrée.</p>'}
    </div>` : '';

  const synthesisInput = {
    student, supports,
    observations: data.observations,
    absences: data.absences,
    evaluations: data.evaluations,
    interviews,
    className: classItem?.name ?? '',
  };
  const synthesisHtml = has('synthese') ? (() => {
    const summary = buildStudentSummary(synthesisInput);
    const timeline = buildStudentTimeline(synthesisInput);
    const keyEvals = keyEvaluations(data.evaluations, student.id ?? 0);
    const evalsHtml = keyEvals.length === 0 ? '<p class="empty">Aucune évaluation notée pour le moment.</p>' : keyEvals.map((ev) => {
      const grade = ev.grades.find((g) => g.student_id === student.id);
      const adapted = grade?.adapted ? ' <span class="badge">Adapté</span>' : '';
      const score = grade && gradeHasScore(grade.status) ? grade.score.toFixed(1) : '—';
      return `<div class="row"><span class="row-main">${esc(ev.title)}</span><span class="row-meta">${esc(ev.evaluation_date)} · ${esc(ev.custom_discipline || ev.discipline)} · Note : ${score}${adapted}</span></div>`;
    }).join('');
    const sigAbs = significantAbsences(data.absences);
    const absHtml = sigAbs.length === 0 ? '<p class="empty">Aucune absence significative (journées complètes).</p>' : sigAbs.map((a) => {
      const reason = a.custom_reason || a.reason;
      return `<div class="row"><span class="row-main">${esc(a.absence_date)}</span><span class="row-meta">${esc(reason || 'Journée complète')}</span></div>`;
    }).join('');
    const keyObs = keyObservations(data.observations);
    const obsHtml = keyObs.length === 0 ? '<p class="empty">Aucune observation importante.</p>' : keyObs.map((o) => `
      <div class="obs"><span class="row-meta">${esc(o.observation_date)}${o.discipline || o.custom_discipline ? ` · ${esc(o.custom_discipline || o.discipline)}` : ''}</span><p>${esc(o.observation_text)}</p></div>`).join('');
    const timelineHtml = timeline.length === 0 ? '<p class="empty">Aucun événement à afficher.</p>' : (() => {
      const byYear = new Map<string, TimelineEvent[]>();
      for (const ev of timeline) {
        if (!byYear.has(ev.year)) byYear.set(ev.year, []);
        byYear.get(ev.year)!.push(ev);
      }
      return Array.from(byYear.entries()).map(([year, evs]) => `
        <div class="year">${esc(year)}</div>
        ${evs.map((ev) => `
          <div class="ev">
            <span class="ev-date">${esc(ev.date)}</span>
            <span class="ev-label">${esc(ev.label)}</span>
            ${ev.detail ? `<span class="ev-detail">${esc(ev.detail)}</span>` : ''}
          </div>`).join('')}`).join('');
    })();
    return `
      <div class="section"><div class="section-title">Synthèse — Résumé automatique</div><div class="summary">${esc(summary)}</div></div>
      <div class="section"><div class="section-title">Synthèse — Historique synthétique</div>${timelineHtml}</div>
      <div class="section"><div class="section-title">Synthèse — Évaluations importantes</div>${evalsHtml}</div>
      <div class="section"><div class="section-title">Synthèse — Absences significatives</div>${absHtml}</div>
      <div class="section"><div class="section-title">Synthèse — Observations importantes</div>${obsHtml}</div>`;
  })() : '';

  // Absences (YP-77) : rubrique exportable — du plus récent au plus ancien
  // (même tri que la page Absences), total en tête ; date, type (période),
  // motif et commentaire affichés uniquement s'ils existent.
  const absencesHtml = has('absences') ? (() => {
    const sorted = [...data.absences].sort((a, b) => b.absence_date.localeCompare(a.absence_date));
    const cards = sorted.map((a) => {
      const motif = a.reason === 'Autre' && a.custom_reason ? a.custom_reason : a.reason;
      const lines: string[] = [];
      if (a.day_period) lines.push(`<p class="sub">Type : ${esc(absenceDayPeriodLabel(a.day_period))}${a.start_time ? ` (${esc(a.start_time)}${a.end_time ? `–${esc(a.end_time)}` : ''})` : ''}</p>`);
      if (motif) lines.push(`<p class="sub">Motif : ${esc(motif)}</p>`);
      if (a.remarks) lines.push(`<p class="sub">Commentaire : ${esc(a.remarks)}</p>`);
      return `<div class="contact-card"><p><strong>${esc(fmtDate(a.absence_date))}</strong></p>${lines.join('')}</div>`;
    }).join('');
    return `
      <div class="section">
        <div class="section-title">Absences</div>
        <p class="sub">Nombre total d'absences : ${sorted.length}</p>
        ${cards || '<p class="empty">Aucune absence enregistrée.</p>'}
      </div>`;
  })() : '';

  // Observations : toutes, ordre chronologique croissant (date, auteur, catégorie, contenu).
  const observationsHtml = has('observations') ? (() => {
    const sorted = [...data.observations].sort((a, b) => a.observation_date.localeCompare(b.observation_date));
    const rows = sorted.map((o) => {
      const categorie = o.validation ? (OBSERVATION_VALIDATION_LABELS[o.validation] ?? o.validation) : '';
      const discipline = o.custom_discipline || o.discipline;
      const meta = [fmtDate(o.observation_date), o.written_by ? `Auteur : ${esc(o.written_by)}` : '', discipline ? esc(discipline) : '', categorie]
        .filter(Boolean).join(' · ');
      return `<div class="obs"><span class="row-meta">${meta}</span><p>${esc(o.observation_text)}</p></div>`;
    }).join('');
    return `<div class="section"><div class="section-title">Observations</div>${rows || '<p class="empty">Aucune observation enregistrée.</p>'}</div>`;
  })() : '';

  // Évaluations détaillées (YP-64) : présentation bulletin — un tableau par semestre
  // Date | Discipline | Évaluation | Résultat, note réelle (jamais « /10 »),
  // pastilles Adapté / Compensation et libellés YP-52.
  const adaptedPill = ' <span style="background:#f5f3ff;border:1px solid #ddd6fe;color:#6d28d9;font-size:11px;font-weight:600;border-radius:999px;padding:1px 8px;">Adapté</span>';
  const compensationPill = (n: number) => ` <span style="background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;font-size:11px;font-weight:600;border-radius:999px;padding:1px 8px;">Compensation (${n})</span>`;
  const evaluationsHtml = has('evaluations') ? (() => {
    const graded = data.evaluations
      .map((ev) => ({ ev, grade: ev.grades.find((g) => g.student_id === student.id) }))
      .filter((x) => x.grade)
      .sort((a, b) => (a.ev.evaluation_date ?? '').localeCompare(b.ev.evaluation_date ?? ''));
    if (graded.length === 0) {
      return '<div class="section"><div class="section-title">Évaluations détaillées</div><p class="empty">Aucune évaluation pour cet élève.</p></div>';
    }
    const semTables = SEMESTERS.map((sem) => {
      const rows = graded.filter(({ ev }) => ev.semester === sem).map(({ ev, grade }) => {
        const g = grade!;
        const compList = data.compensations.filter((c) => c.evaluation_id === ev.id);
        const compMeasures = compList.flatMap((c) => compensationSummary(c));
        const pills = (g.adapted ? adaptedPill : '') + (compMeasures.length > 0 ? compensationPill(compMeasures.length) : '');
        const result = gradeHasScore(g.status) ? g.score.toFixed(1) : gradeStatusLabel(g.status);
        const detail = compMeasures.length > 0
          ? `<tr class="comp-detail"><td colspan="4">Compensation accordée :<br />${compMeasures.map((m) => `– ${esc(m)}`).join('<br />')}</td></tr>`
          : '';
        return `<tr><td>${esc(ev.evaluation_date)}</td><td>${esc(ev.custom_discipline || ev.discipline)}</td><td>${esc(ev.title)}${pills}</td><td><b>${esc(result)}</b></td></tr>${detail}`;
      }).join('');
      if (!rows) return '';
      return `
        <div class="sem-block">
          <div class="sem-title">${esc(semesterLabel(sem))}</div>
          <table class="dossier-table">
            <thead><tr><th>Date</th><th>Discipline</th><th>Évaluation</th><th>Résultat</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }).join('');
    return `<div class="section"><div class="section-title">Évaluations détaillées</div>${semTables || '<p class="empty">Aucune évaluation pour cet élève.</p>'}</div>`;
  })() : '';

  // Bulletin : mêmes calculs que l’application (computeStudentAverages, exclusions YP-52).
  const bulletinHtml = has('bulletin') ? (() => {
    const avgs = computeStudentAverages(data.evaluations, student.id ?? 0);
    const discSet = new Set<string>();
    for (const sem of SEMESTERS) {
      for (const disc of Object.keys(avgs[sem]?.disciplines ?? {})) discSet.add(disc);
    }
    const discs = Array.from(discSet).sort((x, y) => x.localeCompare(y, 'fr'));
    if (discs.length === 0) {
      return '<div class="section"><div class="section-title">Bulletin de notes</div><p class="empty">Aucun résultat enregistré.</p></div>';
    }
    const bodyRows = discs.map((disc) => `
      <tr>${SEMESTERS.map((sem, i) => i === 0
        ? `<td><b>${esc(disc)}</b></td><td>${avgs[sem]?.disciplines[disc]?.official ?? '—'}</td>`
        : `<td>${avgs[sem]?.disciplines[disc]?.official ?? '—'}</td>`).join('')}</tr>`).join('');
    const overall = avgs[SEMESTERS[0]]?.overall || avgs[SEMESTERS[1]]?.overall
      ? `<tr class="overall"><td><b>Moyenne générale</b></td>${SEMESTERS.map((sem) => `<td>${avgs[sem]?.overall?.official ?? '—'}</td>`).join('')}</tr>`
      : '';
    return `
      <div class="section">
        <div class="section-title">Bulletin de notes</div>
        <table class="dossier-table">
          <thead><tr><th>Discipline</th>${SEMESTERS.map((sem) => `<th>${esc(semesterLabel(sem))}</th>`).join('')}</tr></thead>
          <tbody>${bodyRows}${overall}</tbody>
        </table>
      </div>`;
  })() : '';

  // Entretiens (YP-63) : rubrique exportable — date, titre, participants, contenu, décisions.
  // YP-95 : participants en deux groupes lisibles (Famille et élève / Professionnels),
  // mêmes conventions que le formulaire Entretiens (FIXED_PARTICIPANTS + « Autre — »).
  const interviewsHtml = has('entretiens') ? `
    <div class="section">
      <div class="section-title">Entretiens</div>
      ${interviews.length === 0
        ? '<p class="empty">Aucun entretien enregistré.</p>'
        : [...interviews].sort((a, b) => (b.interview_date ?? '').localeCompare(a.interview_date ?? '')).map((itv) => {
            const lines = (itv.present_people ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
            const familyFixed = ['Élève', 'Maman', 'Papa', 'Représentant légal'];
            const OTHER_PREFIX = 'Autre — ';
            const family: string[] = [];
            const professionals: string[] = [];
            const others: string[] = [];
            for (const raw of lines) {
              const isFamily = familyFixed.includes(raw) || raw === 'Autre' || raw.startsWith(OTHER_PREFIX);
              // Ligne « Fonction — Nom » ou fonction connue de l'équipe = professionnel ;
              // la distinction fine se fait par la présence d'un tiret cadratin.
              if (isFamily) {
                if (raw.startsWith(OTHER_PREFIX)) others.push(raw.slice(OTHER_PREFIX.length));
                else if (raw !== 'Autre') family.push(raw);
              } else if (raw.includes(' — ')) {
                professionals.push(raw);
              } else {
                others.push(raw);
              }
            }
            const participantsHtml = [
              family.length > 0 ? `<p class="sub"><strong>Famille et élève :</strong> ${esc(family.join(', '))}</p>` : '',
              professionals.length > 0 ? `<p class="sub"><strong>Professionnels :</strong> ${esc(professionals.join(', '))}</p>` : '',
              others.length > 0 ? `<p class="sub"><strong>Autres participants :</strong> ${esc(others.join(', '))}</p>` : '',
            ].filter(Boolean).join('');
            return `
            <div class="contact-card">
              <p><strong>${esc(itv.main_subject || 'Entretien')}</strong></p>
              <p class="sub">${esc(fmtDate(itv.interview_date))}${itv.interview_time ? ` · ${esc(itv.interview_time)}` : ''}</p>
              ${participantsHtml ? `<div style="margin-top:4px;">${participantsHtml}</div>` : ''}
              ${itv.purposes ? `<p class="sub">Décisions / objectifs : ${esc(itv.purposes)}</p>` : ''}
              ${itv.report ? `<div class="block">${esc(itv.report)}</div>` : ''}
            </div>`;
          }).join('')}
    </div>` : '';

  // YP-68 : bilans des capacités transversales (un bloc par bilan, du plus récent au plus ancien).
  const capacitesHtml = has('capacites') ? (() => {
    const yearNameOf = (id: number | null) => {
      if (!id) return yearName;
      return data.schoolYears.find((y) => y.id === id)?.name ?? yearName;
    };
    const capLabels: [string, string][] = [
      ['communication', 'Communication'],
      ['collaboration', 'Collaboration'],
      ['creative_thinking', 'Pensée créatrice'],
      ['reflective_approach', 'Démarche réflexive'],
      ['learning_strategies', 'Stratégies d’apprentissage'],
    ];
    const sortedCaps = [...data.capabilityReports].sort((a, b) =>
      (b.report_date ?? '').localeCompare(a.report_date ?? '') || b.id - a.id);
    return `
      <div class="section">
        <div class="section-title">Capacités transversales</div>
        ${sortedCaps.length === 0
          ? '<p class="empty">Aucun bilan enregistré.</p>'
          : sortedCaps.map((rep) => `
              <div class="contact-card" style="page-break-inside: avoid;">
                <p><strong>Année scolaire ${esc(yearNameOf(rep.school_year_id))} — Semestre ${rep.semester === 2 ? 2 : 1}</strong></p>
                ${rep.title ? `<p><strong>${esc(rep.title)}</strong></p>` : ''}
                <p class="sub">${esc(fmtDate(rep.report_date))}${rep.author ? ` · ${esc(rep.author)}` : ''}</p>
                ${capLabels.map(([key, label]) => `
                  <div style="margin-top:8px;">
                    <p style="font-weight:700;font-size:12px;color:#475569;text-transform:uppercase;">${esc(label)}</p>
                    <div class="block">${esc((rep as unknown as Record<string, string>)[key] || '—')}</div>
                  </div>`).join('')}
              </div>`).join('')}
      </div>`;
  })() : '';

  const sectionsHtml = [
    has('identite') ? `
  <div class="section">
    <div class="section-title">Fiche d’identité de l’élève</div>
    <div class="grid-2">
      ${infoRow('Sexe', genderLabel)}
      ${infoRow('Nom', student.lastname)}
      ${infoRow('Prénom', student.firstname)}
      ${infoRow('Date de naissance', fmtDate(student.birthdate))}
      ${infoRow('N° AVS', student.avs_number)}
      ${infoRow('Langue maternelle', student.native_language)}
      ${infoRow('Langue parlée', student.spoken_language)}
      ${infoRow('Religion', student.religion)}
      ${infoRow('Nationalité', student.nationality)}
      ${infoRow('Pays de domicile', student.residence_country)}
      ${infoRow('Commune', student.commune)}
      ${infoRow('NPA', student.npa)}
      ${infoRow('Adresse', `${student.street} ${student.street_number}`.trim())}
      ${infoRow('Complément', student.address_complement)}
      ${infoRow('Email', student.email)}
    </div>
  </div>` : '',
    has('parents') ? `
  <div class="section">
    <div class="section-title">Coordonnées parents</div>
    ${contactsHtml}
  </div>` : '',
    sportHealthHtml,
    has('suivis') ? `
  <div class="section">
    <div class="section-title">Suivis de l’élève</div>
    ${supportsHtml}
  </div>` : '',
    absencesHtml,
    observationsHtml,
    evaluationsHtml,
    bulletinHtml,
    synthesisHtml,
    interviewsHtml,
    capacitesHtml,
  ].join('');

  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>Dossier élève - ${student.firstname} ${student.lastname}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 32px; max-width: 800px; margin: 0 auto; line-height: 1.5; }
  .header { display: flex; gap: 24px; align-items: center; margin-bottom: 24px; padding-bottom: 24px; border-bottom: 3px solid #2563eb; }
  .header-info h1 { font-size: 24px; color: #2563eb; margin-bottom: 4px; }
  .header-info .meta { font-size: 13px; color: #64748b; }
  .section { margin-bottom: 24px; }
  .section-title { font-size: 16px; font-weight: 700; color: #2563eb; margin-bottom: 12px; padding-bottom: 6px; border-bottom: 2px solid #e2e8f0; }
  .info-row { display: flex; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
  .info-label { font-weight: 600; color: #475569; width: 200px; flex-shrink: 0; }
  .info-value { color: #1e293b; }
  .contact-card, .support-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 10px; font-size: 13px; }
  .contact-card p, .support-card p { margin-bottom: 3px; }
  .sub { color: #64748b; font-size: 12px; }
  .badge { display: inline-block; background: #f0fdfa; color: #2563eb; border: 1px solid #99f6e4; border-radius: 4px; padding: 1px 8px; font-size: 11px; font-weight: 600; }
  .support-title { font-weight: 700; color: #1e293b; margin-bottom: 4px; }
  .block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; margin-top: 6px; font-size: 12px; color: #334155; white-space: pre-wrap; }
  .empty { color: #94a3b8; font-size: 13px; font-style: italic; padding: 12px; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 24px; }
  .summary { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; text-align: justify; font-size: 13px; }
  .year { font-weight: 700; color: #2563eb; margin: 8px 0 4px; font-size: 13px; }
  .ev { display: flex; gap: 8px; padding: 3px 0 3px 12px; border-left: 2px solid #dbeafe; margin-left: 4px; font-size: 13px; }
  .ev-date { min-width: 84px; color: #64748b; font-size: 11px; padding-top: 1px; }
  .ev-label { font-weight: 600; }
  .ev-detail { color: #475569; }
  .row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; border-bottom: 1px dotted #e2e8f0; font-size: 13px; }
  .row-main { font-weight: 600; }
  .row-meta { color: #64748b; text-align: right; }
  .obs { border-bottom: 1px dotted #e2e8f0; padding: 4px 0; font-size: 13px; }
  .obs p { margin-top: 2px; }
  .dossier-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .dossier-table th, .dossier-table td { border: 1px solid #e2e8f0; padding: 6px 10px; text-align: left; }
  .dossier-table th { background: #eff6ff; color: #1e293b; font-weight: 600; }
  .dossier-table tr.overall td { background: #f8fafc; font-weight: 600; }
  .dossier-table tr.comp-detail td { background: #f8fafc; font-size: 12px; color: #475569; }
  .sem-block { margin-bottom: 10px; }
  .sem-title { font-weight: 700; color: #1e293b; margin: 12px 0 6px; font-size: 14px; }
  @media print { body { padding: 16px; max-width: 700px; } .header { page-break-after: avoid; } .section-title { page-break-after: avoid; } .contact-card, .support-card, .sem-block, .obs { page-break-inside: avoid; } .dossier-table tr { page-break-inside: avoid; } .dossier-table thead { display: table-header-group; } ${PDF_PAGE_MARGIN_BOTTOM} }
  ${PDF_PRINT_FOOTER_CSS}
</style>
</head><body>
  <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px">
  <div class="header">
    ${photoHtml}
    <div class="header-info">
      <h1>${student.lastname} ${student.firstname}</h1>
      <div class="meta">Classe: ${classItem?.name ?? '—'} · ${yearName}</div>
      <div class="meta">Dossier généré le ${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
    </div>
  </div>
  ${sectionsHtml}
  ${pdfPrintFooterHtml()}
</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 300);
}

// ============================================================
// SHARED UI HELPERS
// ============================================================

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 transition-all duration-150 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-slate-600">{label}</label>
      {children}
    </div>
  );
}
