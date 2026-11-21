import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search, BookOpen, ChevronRight, ChevronDown, Loader2, X,
  Library, Filter, Plus, Pencil, Trash2, AlertCircle,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import {
  perObjectivesApi,
  PER_CYCLES, PER_DISCIPLINES,
  type PerObjectiveItem, type PerObjectiveBody,
} from '@/lib/api';

export default function PerLibraryPage() {
  const [objectives, setObjectives] = useState<PerObjectiveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterCycle, setFilterCycle] = useState('');
  const [filterDiscipline, setFilterDiscipline] = useState('');
  const [filterDomain, setFilterDomain] = useState('');
  const [expandedCycles, setExpandedCycles] = useState<Set<string>>(new Set());
  const [expandedDisciplines, setExpandedDisciplines] = useState<Set<string>>(new Set());
  const [editModal, setEditModal] = useState<PerObjectiveItem | null>(null);
  const [createModal, setCreateModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<PerObjectiveItem | null>(null);

  const loadObjectives = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await perObjectivesApi.list({
        search: search || undefined,
        cycle: filterCycle || undefined,
        discipline: filterDiscipline || undefined,
        domain: filterDomain || undefined,
      });
      setObjectives(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally { setLoading(false); }
  }, [search, filterCycle, filterDiscipline, filterDomain]);

  useEffect(() => {
    const timer = setTimeout(loadObjectives, 200);
    return () => clearTimeout(timer);
  }, [loadObjectives]);

  const domains = useMemo(() => {
    const set = new Set<string>();
    for (const obj of objectives) {
      if (obj.domain) set.add(obj.domain);
    }
    return Array.from(set).sort();
  }, [objectives]);

  // Group by cycle > discipline > objectives
  const grouped = useMemo(() => {
    const map: Record<string, Record<string, PerObjectiveItem[]>> = {};
    for (const obj of objectives) {
      if (!map[obj.cycle]) map[obj.cycle] = {};
      if (!map[obj.cycle][obj.discipline]) map[obj.cycle][obj.discipline] = [];
      map[obj.cycle][obj.discipline].push(obj);
    }
    return map;
  }, [objectives]);

  function toggleCycle(cycle: string) {
    setExpandedCycles((prev) => {
      const next = new Set(prev);
      if (next.has(cycle)) next.delete(cycle);
      else next.add(cycle);
      return next;
    });
  }

  function toggleDiscipline(key: string) {
    setExpandedDisciplines((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function clearFilters() {
    setSearch('');
    setFilterCycle('');
    setFilterDiscipline('');
    setFilterDomain('');
  }

  const hasFilters = search || filterCycle || filterDiscipline || filterDomain;

  async function handleDelete() {
    if (!deleteConfirm) return;
    try {
      await perObjectivesApi.delete(deleteConfirm.id);
      setObjectives((prev) => prev.filter((o) => o.id !== deleteConfirm.id));
      setDeleteConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    }
  }

  const cycleOrder = PER_CYCLES;

  return (
    <AppLayout
      title="Bibliothèque PER"
      subtitle="Objectifs du Plan d'Études Romand — référence unique pour le Journal, les Observations, le Suivi et les Évaluations"
      actions={
        <button
          onClick={() => setCreateModal(true)}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" />
          Nouvel objectif
        </button>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-rose-400 hover:text-danger-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search + Filters */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par code (MSN 21, L1 31) ou par titre (numérique, lecture)..."
              className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Filter className="h-3.5 w-3.5" /> Filtres:
            </div>
            <select
              value={filterCycle}
              onChange={(e) => setFilterCycle(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="">Tous les cycles</option>
              {PER_CYCLES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={filterDiscipline}
              onChange={(e) => setFilterDiscipline(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="">Toutes les disciplines</option>
              {PER_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            {domains.length > 0 && (
              <select
                value={filterDomain}
                onChange={(e) => setFilterDomain(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              >
                <option value="">Tous les domaines</option>
                {domains.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            )}
            {hasFilters && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-500 transition hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" /> Effacer
              </button>
            )}
            <span className="ml-auto text-sm text-slate-400">
              {objectives.length} objectif{objectives.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      ) : objectives.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Library className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">
            {hasFilters ? 'Aucun objectif ne correspond à votre recherche' : 'Aucun objectif PER'}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {hasFilters
              ? 'Modifiez vos filtres ou votre recherche'
              : 'Les objectifs PER seront importés dans un prochain sprint. Vous pouvez déjà en ajouter manuellement.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {cycleOrder.map((cycle) => {
            const cycleData = grouped[cycle];
            if (!cycleData) return null;
            const cycleCount = Object.values(cycleData).reduce((sum, objs) => sum + objs.length, 0);
            const isExpanded = expandedCycles.has(cycle);

            return (
              <div key={cycle} className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <button
                  onClick={() => toggleCycle(cycle)}
                  className="flex w-full items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50"
                >
                  {isExpanded
                    ? <ChevronDown className="h-5 w-5 text-slate-400 flex-shrink-0" />
                    : <ChevronRight className="h-5 w-5 text-slate-400 flex-shrink-0" />}
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 flex-shrink-0">
                    <BookOpen className="h-4 w-4 text-primary-600" />
                  </span>
                  <span className="font-semibold text-slate-900">{cycle}</span>
                  <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                    {cycleCount}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-100">
                    {Object.entries(cycleData).sort(([a], [b]) => a.localeCompare(b)).map(([discipline, objs]) => {
                      const discKey = `${cycle}::${discipline}`;
                      const isDiscExpanded = expandedDisciplines.has(discKey);
                      return (
                        <div key={discKey} className="border-b border-slate-50 last:border-0">
                          <button
                            onClick={() => toggleDiscipline(discKey)}
                            className="flex w-full items-center gap-2.5 px-5 py-2.5 transition hover:bg-slate-50/60"
                          >
                            {isDiscExpanded
                              ? <ChevronDown className="h-4 w-4 text-slate-400 flex-shrink-0" />
                              : <ChevronRight className="h-4 w-4 text-slate-400 flex-shrink-0" />}
                            <span className="text-sm font-medium text-slate-700">{discipline}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-400">
                              {objs.length}
                            </span>
                          </button>

                          {isDiscExpanded && (
                            <div className="bg-slate-50/40">
                              {objs.map((obj) => (
                                <div
                                  key={obj.id}
                                  className="group flex items-start gap-3 px-5 py-3 border-t border-slate-100/60"
                                >
                                  <span className="inline-flex items-center rounded-md bg-primary-50 border border-primary-200 px-2 py-0.5 text-xs font-bold text-primary-700 flex-shrink-0">
                                    {obj.code}
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm text-slate-700">{obj.title}</p>
                                    {obj.domain && obj.domain !== obj.discipline && (
                                      <p className="text-xs text-slate-400 mt-0.5">{obj.domain}</p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition flex-shrink-0">
                                    <button
                                      onClick={() => setEditModal(obj)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition"
                                      title="Modifier"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      onClick={() => setDeleteConfirm(obj)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition"
                                      title="Supprimer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal */}
      {(createModal || editModal) && (
        <PerObjectiveModal
          editing={editModal}
          onSave={async (body) => {
            try {
              if (editModal) {
                const updated = await perObjectivesApi.update(editModal.id, body);
                setObjectives((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
              } else {
                const created = await perObjectivesApi.create(body);
                setObjectives((prev) => [...prev, created]);
              }
              setCreateModal(false);
              setEditModal(null);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
            }
          }}
          onCancel={() => { setCreateModal(false); setEditModal(null); }}
        />
      )}

      {/* Delete Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
              <Trash2 className="h-6 w-6 text-danger-600" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Supprimer cet objectif ?</h3>
            <p className="mt-2 text-sm text-slate-500">
              <span className="font-bold text-slate-700">{deleteConfirm.code}</span> — {deleteConfirm.title}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Cette action est irréversible.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                onClick={handleDelete}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" /> Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

function PerObjectiveModal({
  editing, onSave, onCancel,
}: {
  editing: PerObjectiveItem | null;
  onSave: (body: PerObjectiveBody) => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState(editing?.code ?? '');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [cycle, setCycle] = useState(editing?.cycle ?? '');
  const [discipline, setDiscipline] = useState(editing?.discipline ?? '');
  const [domain, setDomain] = useState(editing?.domain ?? '');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit() {
    if (!code.trim() || !title.trim() || !cycle || !discipline) {
      setError('Code, titre, cycle et discipline sont obligatoires');
      return;
    }
    onSave({ code: code.trim(), title: title.trim(), cycle, discipline, domain: domain.trim() });
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
          <h2 className="text-lg font-semibold text-slate-900">
            {editing ? 'Modifier l\'objectif' : 'Nouvel objectif PER'}
          </h2>
          <button onClick={onCancel} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Code <span className="text-danger-500">*</span></label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Ex: MSN 21, L1 31..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Titre <span className="text-danger-500">*</span></label>
            <textarea
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              rows={2}
              placeholder="Ex: Poser et résoudre des problèmes..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Cycle <span className="text-danger-500">*</span></label>
              <select
                value={cycle}
                onChange={(e) => setCycle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              >
                <option value="">— Sélectionner —</option>
                {PER_CYCLES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Discipline <span className="text-danger-500">*</span></label>
              <select
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              >
                <option value="">— Sélectionner —</option>
                {PER_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Domaine</label>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="Ex: Mathématiques et Sciences de la nature"
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">{error}</div>
          )}
        </div>

        <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
          <button onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
            Annuler
          </button>
          <button
            onClick={handleSubmit}
            className="btn btn-md btn-primary"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}
