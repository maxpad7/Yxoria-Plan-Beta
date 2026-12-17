import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Archive,
  ArchiveRestore,
  BookOpen,
  X,
  Search,
  GraduationCap,
  Calendar,
  CalendarClock,
  Loader2,
  Users,
  Eye,
  EyeOff,
  Star,
  Check,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import ClassScheduleEditor from '@/components/ClassScheduleEditor';
import ClassCardActions from '@/components/ClassCardActions';
import ClassSummaryModal from '@/components/ClassSummaryModal';
import { classesApi, evaluationsApi, CLASS_TEAM_ROLES, WORK_DAY_OPTIONS, type ClassItem, type ClassTeamMemberData, type SharedClass } from '@/lib/api';
import { GRADING_SYSTEMS, gradingSystemDef, normalizeGradingSystem } from '@/lib/grading-system';
import { useSchoolYear } from '@/lib/school-year-context';
import { useNavigate } from 'react-router-dom';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';

interface ClassFormData {
  name: string;
  level: string;
  cycle: string;
  school_year: string;
  description: string;
  grading_system: string;
  team: ClassTeamMemberData[];
}

// YP-75 — membres ajoutés en cours d'édition, distincts des membres actuels
const EMPTY_FORM: ClassFormData = {
  name: '',
  level: '',
  cycle: '',
  school_year: '',
  description: '',
  grading_system: 'notes_1_6',
  team: [],
};

// YP-33 Phase 1 : cycles de classe (PER)
export const CLASS_CYCLES = ['Cycle 1', 'Cycle 2', 'Cycle 3'] as const;

const CURRENT_YEAR = '2025-2026';

function isShared(c: ClassItem | SharedClass): c is SharedClass {
  return 'shared' in c && c.shared === true;
}

export default function ClassesPage() {
  const [allClasses, setAllClasses] = useState<(ClassItem | SharedClass)[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ClassFormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [scheduleClass, setScheduleClass] = useState<{ id: number; name: string; canEdit: boolean } | null>(null);
  // YP-75 — fiche récapitulative de classe
  const [summaryClass, setSummaryClass] = useState<ClassItem | SharedClass | null>(null);
  // YP-70 : classes ayant déjà des évaluations → système d'évaluation verrouillé
  const [classIdsWithEvaluations, setClassIdsWithEvaluations] = useState<Set<number>>(new Set());

  const navigate = useNavigate();
  const { activeYearId, activeYear } = useSchoolYear();

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setAllClasses(data);
      try {
        const evs = await evaluationsApi.list(activeYearId ? { school_year_id: activeYearId } : undefined);
        setClassIdsWithEvaluations(new Set(evs.map((e) => e.class_id)));
      } catch { /* le verrouillage côté serveur reste garanti */ }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  }, [activeYearId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useRefreshOnFocus(loadClasses);

  const visibleClasses = allClasses
    .filter((c) => {
      if (isShared(c)) return true;
      return showArchived ? c.archived : !c.archived;
    })
    .filter((c) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      if (isShared(c)) {
        return (
          c.name.toLowerCase().includes(q) ||
          c.level.toLowerCase().includes(q) ||
          c.owner_name.toLowerCase().includes(q)
        );
      }
      return (
        c.name.toLowerCase().includes(q) ||
        c.level.toLowerCase().includes(q) ||
        c.school_year.toLowerCase().includes(q)
      );
    });

  const ownClasses = allClasses.filter((c) => !isShared(c)) as ClassItem[];
  const sharedClasses = allClasses.filter(isShared) as SharedClass[];
  const activeCount = ownClasses.filter((c) => !c.archived).length;
  const archivedCount = ownClasses.filter((c) => c.archived).length;

  function openCreate() {
    setForm({ ...EMPTY_FORM, school_year: activeYear?.name ?? CURRENT_YEAR });
    setEditingId(null);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(cls: ClassItem) {
    setForm({
      name: cls.name,
      level: cls.level,
      cycle: cls.cycle ?? '',
      school_year: cls.school_year,
      description: cls.description,
      grading_system: normalizeGradingSystem(cls.grading_system),
      team: (cls.team ?? []).map((m) => ({ role: m.role, name: m.name, email: m.email ?? '', phone: m.phone ?? '', work_days: m.work_days ?? '' })),
    });
    setEditingId(cls.id);
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.level.trim() || !form.school_year.trim()) {
      setError('Nom, niveau et année scolaire sont obligatoires');
      return;
    }
    if (!form.cycle) {
      setError('Le cycle est obligatoire');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingId !== null) {
        await classesApi.update(editingId, form);
      } else {
        await classesApi.create({ ...form, school_year_id: activeYearId });
      }      setModalOpen(false);
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(cls: ClassItem) {
    try {
      await classesApi.update(cls.id, { archived: !cls.archived });
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du changement');
    }
  }

  async function handleDelete(id: number) {
    try {
      await classesApi.delete(id);
      setDeleteConfirm(null);
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    }
  }

  async function handleTogglePrimary(cls: ClassItem) {
    try {
      await classesApi.update(cls.id, { is_primary: !cls.is_primary });
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du changement');
    }
  }

  return (
    <AppLayout
      title="Classes"
      subtitle={`${activeCount} classe${activeCount > 1 ? 's' : ''} active${activeCount > 1 ? 's' : ''}${archivedCount > 0 ? ` · ${archivedCount} archivée${archivedCount > 1 ? 's' : ''}` : ''}${sharedClasses.length > 0 ? ` · ${sharedClasses.length} partagée${sharedClasses.length > 1 ? 's' : ''}` : ''}`}
      actions={
        <button
          onClick={openCreate}
          className="btn btn-md btn-primary py-2.5"
        >
          <Plus className="h-4 w-4" />
          Nouvelle classe
        </button>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700 font-medium">
          {error}
        </div>
      )}

      <div className="mb-6 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une classe..."
            className="input-base pl-10"
          />
        </div>

        <button
          onClick={() => setShowArchived(!showArchived)}
          className={`btn btn-md ${showArchived ? 'btn-secondary border-slate-300 bg-slate-100' : 'btn-secondary'}`}
        >
          <Archive className="h-4 w-4" />
          {showArchived ? 'Voir les classes actives' : 'Voir les archives'}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      ) : visibleClasses.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <BookOpen className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">
            {showArchived ? 'Aucune classe archivée' : 'Aucune classe pour le moment'}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {showArchived ? 'Les classes archivées apparaîtront ici' : 'Créez votre première classe pour commencer'}
          </p>
          {!showArchived && (
            <button
              onClick={openCreate}
              className="btn btn-md btn-primary mt-4"
            >
              <Plus className="h-4 w-4" />
              Créer une classe
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleClasses.map((cls) => {
            const shared = isShared(cls);
            return (
              <div
                key={cls.id}
                onClick={() => setSummaryClass(cls)}
                className={`card card-hover p-5 cursor-pointer ${
                  shared
                    ? 'border-primary-200 bg-primary-50/30'
                    : cls.archived
                    ? 'opacity-75'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-3">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      shared ? 'bg-primary-100' : cls.archived ? 'bg-slate-100' : 'bg-primary-50'
                    }`}>
                      {shared ? (
                        <Users className="h-5 w-5 text-primary-600" />
                      ) : (
                        <GraduationCap className={`h-5 w-5 ${cls.archived ? 'text-slate-400' : 'text-primary-600'}`} />
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {shared && <span title="Classe partagée">👥</span>}
                        {cls.name}
                      </h3>
                      <p className="text-sm text-slate-500">{cls.level}{!shared && cls.cycle ? ` · ${cls.cycle}` : ''}</p>
                    </div>
                  </div>
                  {shared ? (
                    <span
                      className={`badge ${cls.share_permission === 'write' ? 'badge-primary' : 'badge-slate'}`}
                    >
                      {cls.share_permission === 'write' ? (
                        <>
                          <Eye className="h-3 w-3" />
                          Lecture + modif.
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          Lecture seule
                        </>
                      )}
                    </span>
                  ) : cls.archived ? (
                    <span className="badge badge-slate">
                      <Archive className="h-3 w-3" />
                      Archivée
                    </span>
                  ) : (
                    <button
                      onClick={() => handleTogglePrimary(cls as ClassItem)}
                      title={cls.is_primary ? 'Retirer le statut de classe principale' : 'Définir comme classe principale'}
                      className="rounded-lg p-1.5 transition hover:bg-amber-50"
                    >
                      <Star className={`h-5 w-5 transition ${cls.is_primary ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-amber-400'}`} />
                    </button>
                  )}
                </div>

                {!shared && cls.description && (
                  <p className="mt-3 text-sm text-slate-600 line-clamp-2">{cls.description}</p>
                )}

                <div className="mt-3 flex flex-col gap-1.5 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    {cls.school_year}
                  </div>
                  {shared && (
                    <div className="flex items-center gap-1.5" title={`Partagée par ${cls.owner_name}`}>
                      <Users className="h-3.5 w-3.5" />
                      Partagée par {cls.owner_name}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3" onClick={(e) => e.stopPropagation()}>
                  {shared ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-700">
                      <Users className="h-3.5 w-3.5" />
                      Classe partagée
                    </span>
                  ) : (
                    <button
                      onClick={() => setSummaryClass(cls)}
                      className="text-xs font-medium text-primary-600 transition hover:text-primary-700"
                    >
                      Voir la fiche
                    </button>
                  )}
                  <ClassCardActions
                    archived={!shared && cls.archived}
                    isShared={shared}
                    canEdit={!shared || cls.share_permission === 'write'}
                    onEdit={() => openEdit(cls as ClassItem)}
                    onSchedule={() => setScheduleClass({ id: cls.id, name: cls.name, canEdit: shared ? cls.share_permission === 'write' : true })}
                    onShare={() => navigate('/partages')}
                    onArchive={() => handleArchive(cls as ClassItem)}
                    onDelete={() => setDeleteConfirm(cls.id)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => !saving && setModalOpen(false)}
          />
          <div className="relative flex w-full max-w-lg max-h-[90vh] flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId !== null ? 'Modifier la classe' : 'Nouvelle classe'}
              </h2>
              <button
                onClick={() => !saving && setModalOpen(false)}
                className="text-slate-400 transition hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Nom de la classe <span className="text-danger-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: 6e A"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Niveau <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.level}
                    onChange={(e) => setForm({ ...form, level: e.target.value })}
                    placeholder="Ex: 6e"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Année scolaire <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.school_year}
                    onChange={(e) => setForm({ ...form, school_year: e.target.value })}
                    placeholder="Ex: 2025-2026"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Cycle <span className="text-danger-500">*</span>
                </label>
                <select
                  value={form.cycle}
                  onChange={(e) => setForm({ ...form, cycle: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                >
                  <option value="">Sélectionner...</option>
                  {CLASS_CYCLES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* YP-70 : système d'évaluation de la classe */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Système d'évaluation
                </label>
                {editingId !== null && classIdsWithEvaluations.has(editingId) ? (
                  <div className="space-y-1">
                    <div className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-600">
                      {gradingSystemDef(form.grading_system).label}
                    </div>
                    <p className="text-xs text-slate-400">Verrouillé : cette classe possède déjà des évaluations. Le système ne peut plus être modifié pour garder des historiques cohérents.</p>
                  </div>
                ) : (
                  <select
                    value={form.grading_system}
                    onChange={(e) => setForm({ ...form, grading_system: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    {GRADING_SYSTEMS.map((g) => (
                      <option key={g.value} value={g.value}>{g.label}</option>
                    ))}
                  </select>
                )}
                <p className="mt-1 text-xs text-slate-400">{gradingSystemDef(form.grading_system).description}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Description
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Description optionnelle..."
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-none"
                />
              </div>

              {/* Équipe de classe (YP-34 Phase 1, YP-75/YP-75b ergonomie) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <label className="block text-sm font-semibold text-slate-700">
                    {editingId !== null ? 'Équipe de classe — enseignants actuels et à ajouter' : 'Équipe de classe'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, team: [...form.team, { role: 'Titulaire', name: '', email: '' }] })}
                    className="btn btn-sm btn-secondary"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ajouter un membre
                  </button>
                </div>
                {form.team.length === 0 ? (
                  <p className="text-xs text-slate-400">Aucun membre pour le moment. Ajoutez le titulaire, l'AVS, le logopédiste... Saisissez l'email de son compte pour lui donner accès aux entretiens de la classe.</p>
                ) : (
                  <div className="space-y-2">
                    {form.team.map((member, idx) => (
                      <div key={idx} className="space-y-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                        <div className="flex items-center gap-2">
                        <Check className="h-4 w-4 flex-shrink-0 text-emerald-600" />
                        <select
                          value={member.role}
                          onChange={(e) => {
                            const team = [...form.team];
                            team[idx] = { ...team[idx], role: e.target.value };
                            setForm({ ...form, team });
                          }}
                          className="w-44 flex-shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                        >
                          {CLASS_TEAM_ROLES.map((role) => (
                            <option key={role} value={role}>{role}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={member.name}
                          onChange={(e) => {
                            const team = [...form.team];
                            team[idx] = { ...team[idx], name: e.target.value };
                            setForm({ ...form, team });
                          }}
                          placeholder="Nom de la personne"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                        />
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, team: form.team.filter((_, i) => i !== idx) })}
                          className="flex-shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-danger-50 hover:text-danger-600"
                          title="Retirer ce membre"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        </div>
                        {/* YP-95 : coordonnées de la fiche professionnel */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="tel"
                            value={member.phone ?? ''}
                            onChange={(e) => {
                              const team = [...form.team];
                              team[idx] = { ...team[idx], phone: e.target.value };
                              setForm({ ...form, team });
                            }}
                            placeholder="Téléphone (facultatif, indicatif accepté)"
                            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                          />
                          <input
                            type="email"
                            value={member.email ?? ''}
                            onChange={(e) => {
                              const team = [...form.team];
                              team[idx] = { ...team[idx], email: e.target.value };
                              setForm({ ...form, team });
                            }}
                            placeholder="Email du compte (accès aux entretiens) — optionnel"
                            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                          />
                        </div>
                        {/* YP-95 : jours de travail (sélection multiple lun→ven) */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-[11px] font-medium text-slate-500">Jours de travail :</span>
                          {WORK_DAY_OPTIONS.map((d) => {
                            const days = (member.work_days ?? '').split(',').filter(Boolean);
                            const checked = days.includes(d.value);
                            return (
                              <label key={d.value} className="flex items-center gap-1 text-xs text-slate-600 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const set = new Set(days);
                                    if (e.target.checked) set.add(d.value); else set.delete(d.value);
                                    const team = [...form.team];
                                    team[idx] = { ...team[idx], work_days: WORK_DAY_OPTIONS.filter((o) => set.has(o.value)).map((o) => o.value).join(',') };
                                    setForm({ ...form, team });
                                  }}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                                />
                                {d.label}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
                  {error}
                </div>
              )}

              <div className="sticky bottom-0 -mx-6 -mb-5 flex items-center justify-end gap-3 border-t border-slate-100 bg-white px-6 py-4">
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-md btn-primary"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingId !== null ? 'Enregistrer' : 'Créer la classe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteConfirm !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setDeleteConfirm(null)}
          />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-xl p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
              <Trash2 className="h-6 w-6 text-danger-600" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Supprimer cette classe ?</h3>
            <p className="mt-1 text-sm text-slate-500">
              Cette action est irréversible. La classe sera définitivement supprimée.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" />
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
      {summaryClass && (
        <ClassSummaryModal
          classId={summaryClass.id}
          className={summaryClass.name}
          level={summaryClass.level}
          cycle={summaryClass.cycle ?? undefined}
          team={summaryClass.team ?? []}
          onClose={() => setSummaryClass(null)}
        />
      )}
      {scheduleClass && (
        <ClassScheduleEditor
          classId={scheduleClass.id}
          className={scheduleClass.name}
          canEdit={scheduleClass.canEdit}
          onClose={() => setScheduleClass(null)}
        />
      )}
    </AppLayout>
  );
}
