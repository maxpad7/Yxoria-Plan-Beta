import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus, Trash2, LayoutGrid, Loader2, X, BookOpen, Calendar,
  Pencil, Copy, Dumbbell, School, Check,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import PlanEditor, { toApiItems, fromApiItems } from '@/components/PlanEditor';
import { PlanItemData, PlanMode } from '@/lib/plan-types';
import {
  classesApi, plansApi, studentsApi,
  ClassItem, ClassPlanItem, StudentItem, PlanMode as ApiPlanMode,
  type SharedClass,
} from '@/lib/api';
import { useSchoolYear } from '@/lib/school-year-context';

type EditorItem = PlanItemData;

export default function PlansPage() {
  const { activeYearId } = useSchoolYear();
  const [searchParams, setSearchParams] = useSearchParams();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [plans, setPlans] = useState<ClassPlanItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [editorItems, setEditorItems] = useState<EditorItem[]>([]);
  const [planName, setPlanName] = useState('');
  const [planMode, setPlanMode] = useState<PlanMode>('classroom');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanMode, setNewPlanMode] = useState<PlanMode>('classroom');
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [renamePlanId, setRenamePlanId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [duplicatePlanId, setDuplicatePlanId] = useState<number | null>(null);
  const [duplicateName, setDuplicateName] = useState('');

  const activeClasses = classes.filter((c) => !c.archived);

  const loadClasses = useCallback(async (): Promise<(ClassItem | SharedClass)[] | undefined> => {
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
      return undefined;
    }
  }, [activeYearId]);

  const loadPlans = useCallback(async (classId: number) => {
    try {
      const data = await plansApi.list(classId);
      setPlans(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    }
  }, []);

  const loadStudents = useCallback(async (classId: number) => {
    try {
      const data = await studentsApi.list(classId);
      setStudents(data);
    } catch {
      setStudents([]);
    }
  }, []);

  useEffect(() => {
    async function init() {
      setLoading(true);
      const data = await loadClasses();
      // Préselection : classe principale si elle existe, uniquement sans paramètre URL.
      if (data && data.length > 0 && !searchParams.get('class')) {
        const primary = data.find((c) => !('shared' in c && c.shared) && c.is_primary === true);
        if (primary) setSelectedClassId(primary.id);
      }
      setLoading(false);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadClasses]);

  // Auto-open plan from URL params (?class=ID&plan=PLAN_ID)
  const classParam = searchParams.get('class');
  const planParam = searchParams.get('plan');

  useEffect(() => {
    if (classParam && activeClasses.length > 0) {
      const cid = Number(classParam);
      if (activeClasses.some((c) => c.id === cid) && selectedClassId !== cid) {
        setSelectedClassId(cid);
      }
    }
  }, [classParam, activeClasses, selectedClassId]);

  useEffect(() => {
    if (planParam && plans.length > 0 && editingPlanId === null) {
      const pid = Number(planParam);
      const plan = plans.find((p) => p.id === pid);
      if (plan) {
        openEditor(plan);
        setSearchParams({}, { replace: true });
      }
    }
  }, [planParam, plans, editingPlanId]);

  useEffect(() => {
    setSelectedClassId(null);
  }, [activeYearId]);

  useEffect(() => {
    if (selectedClassId !== null) {
      loadPlans(selectedClassId);
      loadStudents(selectedClassId);
      setEditingPlanId(null);
    } else {
      setPlans([]);
      setStudents([]);
    }
  }, [selectedClassId, loadPlans, loadStudents]);

  const selectedClass = activeClasses.find((c) => c.id === selectedClassId);

  function openEditor(plan: ClassPlanItem) {
    setEditingPlanId(plan.id);
    setEditorItems(fromApiItems(plan.items ?? []));
    setPlanName(plan.name);
    setPlanMode((plan.plan_type === 'sport' ? 'sport' : 'classroom') as PlanMode);
  }

  function openCreateModal() {
    setNewPlanName('');
    setNewPlanMode('classroom');
    setCreateModalOpen(true);
  }

  async function createPlan() {
    if (!selectedClassId || !newPlanName.trim()) return;
    try {
      const plan = await plansApi.create({
        class_id: selectedClassId,
        name: newPlanName.trim(),
        plan_type: newPlanMode as ApiPlanMode,
        items: [],
      });
      setPlans((prev) => [plan, ...prev]);
      setCreateModalOpen(false);
      openEditor(plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création');
    }
  }

  async function savePlan() {
    if (!editingPlanId) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await plansApi.update(editingPlanId, {
        name: planName,
        items: toApiItems(editorItems),
      });
      setPlans((prev) => prev.map((p) => (p.id === editingPlanId ? updated : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  }

  async function deletePlan(id: number) {
    try {
      await plansApi.delete(id);
      setPlans((prev) => prev.filter((p) => p.id !== id));
      if (editingPlanId === id) setEditingPlanId(null);
      setDeleteConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    }
  }

  async function renamePlan(id: number) {
    try {
      const plan = plans.find((p) => p.id === id);
      if (!plan) return;
      const updated = await plansApi.update(id, { name: renameValue.trim() });
      setPlans((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setRenamePlanId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du renommage');
    }
  }

  async function duplicatePlan(id: number) {
    try {
      const dup = await plansApi.duplicate(id, duplicateName.trim());
      setPlans((prev) => [dup, ...prev]);
      setDuplicatePlanId(null);
      setDuplicateName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la duplication');
    }
  }

  if (loading) {
    return (
      <AppLayout title="Plans de classe" subtitle="Chargement...">
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Plans de classe"
      subtitle="Créez et éditez des plans de classe et de sport visuels pour chaque classe"
      actions={
        selectedClassId !== null && (
          <button
            onClick={openCreateModal}
            className="btn btn-md btn-primary"
          >
            <Plus className="h-4 w-4" />
            Nouveau plan
          </button>
        )
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-rose-400 hover:text-danger-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {activeClasses.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <LayoutGrid className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucune classe active</p>
          <p className="mt-1 text-sm text-slate-400">Créez d'abord une classe pour pouvoir créer des plans</p>
        </div>
      ) : selectedClassId === null ? (
        <>
          <p className="text-sm text-slate-500 mb-4">Sélectionnez une classe pour voir et créer ses plans :</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeClasses.map((cls) => (
              <button
                key={cls.id}
                onClick={() => setSelectedClassId(cls.id)}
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
                </div>
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                  <Calendar className="h-3.5 w-3.5" />
                  {cls.school_year}
                </div>
              </button>
            ))}
          </div>
        </>
      ) : editingPlanId !== null ? (
        <div>
          <div className="mb-4 flex items-center gap-3 flex-wrap">
            <button
              onClick={() => setEditingPlanId(null)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
              Retour aux plans
            </button>
            <span className="text-sm text-slate-400">
              {selectedClass?.name} — {selectedClass?.level}
            </span>
            <div className="flex items-center gap-1 ml-auto">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                planMode === 'sport' ? 'bg-orange-50 text-orange-700 border border-orange-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
              }`}>
                {planMode === 'sport' ? <Dumbbell className="h-3 w-3" /> : <School className="h-3 w-3" />}
                {planMode === 'sport' ? 'Sport' : 'Salle de classe'}
              </span>
            </div>
          </div>

          <PlanEditor
            items={editorItems}
            onChange={setEditorItems}
            onSave={savePlan}
            saving={saving}
            planName={planName}
            onPlanNameChange={setPlanName}
            planMode={planMode}
            students={students}
            classId={selectedClassId}
          />
        </div>
      ) : (
        <div>
          <div className="mb-4 flex items-center gap-3">
            <button
              onClick={() => setSelectedClassId(null)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
              Retour aux classes
            </button>
            <span className="text-sm text-slate-400">
              {selectedClass?.name} — {selectedClass?.level} — {selectedClass?.school_year}
            </span>
          </div>

          {plans.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <LayoutGrid className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucun plan pour cette classe</p>
              <p className="mt-1 text-sm text-slate-400">Créez votre premier plan de classe</p>
              <button
                onClick={openCreateModal}
                className="mt-4 btn btn-md btn-primary"
              >
                <Plus className="h-4 w-4" />
                Créer un plan
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                        plan.plan_type === 'sport' ? 'bg-orange-50' : 'bg-primary-50'
                      }`}>
                        {plan.plan_type === 'sport'
                          ? <Dumbbell className="h-5 w-5 text-orange-600" />
                          : <LayoutGrid className="h-5 w-5 text-primary-600" />
                        }
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900">{plan.name}</h3>
                        <p className="text-xs text-slate-400">
                          {Array.isArray(plan.items) ? plan.items.length : 0} objet(s)
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      plan.plan_type === 'sport' ? 'bg-orange-50 text-orange-700' : 'bg-blue-50 text-blue-700'
                    }`}>
                      {plan.plan_type === 'sport' ? 'Sport' : 'Classe'}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-1 border-t border-slate-100 pt-3 flex-wrap">
                    <button
                      onClick={() => openEditor(plan)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-primary-700 transition hover:bg-primary-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Éditer
                    </button>
                    <button
                      onClick={() => {
                        setRenamePlanId(plan.id);
                        setRenameValue(plan.name);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Renommer
                    </button>
                    <button
                      onClick={() => {
                        setDuplicatePlanId(plan.id);
                        setDuplicateName(`${plan.name} (copie)`);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Dupliquer
                    </button>
                    <button
                      onClick={() => setDeleteConfirm(plan.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-danger-500 transition hover:bg-danger-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setCreateModalOpen(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Nouveau plan</h2>
              <button onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Nom du plan</label>
                <input
                  type="text"
                  value={newPlanName}
                  onChange={(e) => setNewPlanName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') createPlan(); }}
                  placeholder="Ex: Salle normale, Examen, EPS..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Type de plan</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setNewPlanMode('classroom')}
                    className={`flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 transition ${
                      newPlanMode === 'classroom' ? 'border-primary-500 bg-primary-50' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <School className={`h-6 w-6 ${newPlanMode === 'classroom' ? 'text-primary-600' : 'text-slate-400'}`} />
                    <span className={`text-sm font-medium ${newPlanMode === 'classroom' ? 'text-primary-700' : 'text-slate-600'}`}>Salle de classe</span>
                  </button>
                  <button
                    onClick={() => setNewPlanMode('sport')}
                    className={`flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 transition ${
                      newPlanMode === 'sport' ? 'border-orange-500 bg-orange-50' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Dumbbell className={`h-6 w-6 ${newPlanMode === 'sport' ? 'text-orange-600' : 'text-slate-400'}`} />
                    <span className={`text-sm font-medium ${newPlanMode === 'sport' ? 'text-orange-700' : 'text-slate-600'}`}>Salle de sport</span>
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => setCreateModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                  Annuler
                </button>
                <button
                  onClick={createPlan}
                  disabled={!newPlanName.trim()}
                  className="btn btn-md btn-primary"
                >
                  <Plus className="h-4 w-4" />
                  Créer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteConfirm !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-xl p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
              <Trash2 className="h-6 w-6 text-danger-600" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Supprimer ce plan ?</h3>
            <p className="mt-1 text-sm text-slate-500">Cette action est irréversible.</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                Annuler
              </button>
              <button onClick={() => deletePlan(deleteConfirm)} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">
                <Trash2 className="h-4 w-4" />
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename modal */}
      {renamePlanId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setRenamePlanId(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Renommer le plan</h2>
              <button onClick={() => setRenamePlanId(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-5">
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && renameValue.trim()) renamePlan(renamePlanId); }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                autoFocus
              />
              <div className="mt-4 flex items-center justify-end gap-3">
                <button onClick={() => setRenamePlanId(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                  Annuler
                </button>
                <button
                  onClick={() => renameValue.trim() && renamePlan(renamePlanId)}
                  className="btn btn-md btn-primary"
                >
                  <Check className="h-4 w-4" />
                  Enregistrer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate modal */}
      {duplicatePlanId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setDuplicatePlanId(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Dupliquer le plan</h2>
              <button onClick={() => setDuplicatePlanId(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-5">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Nom du plan dupliqué</label>
              <input
                type="text"
                value={duplicateName}
                onChange={(e) => setDuplicateName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && duplicateName.trim()) duplicatePlan(duplicatePlanId); }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                autoFocus
              />
              <div className="mt-4 flex items-center justify-end gap-3">
                <button onClick={() => setDuplicatePlanId(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                  Annuler
                </button>
                <button
                  onClick={() => duplicateName.trim() && duplicatePlan(duplicatePlanId)}
                  className="btn btn-md btn-primary"
                >
                  <Copy className="h-4 w-4" />
                  Dupliquer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
