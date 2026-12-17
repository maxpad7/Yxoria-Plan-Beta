import { useState, useEffect, useCallback } from 'react';
import {
  Plus, Pencil, Trash2, X, Loader2, CalendarX, MapPin, Clock,
  AlertTriangle, Save, Filter,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import {
  scheduleExceptionsApi, classesApi,
  type ScheduleExceptionItem, type ScheduleExceptionBody, type ClassItem,
} from '@/lib/api';
import { useSchoolYear } from '@/lib/school-year-context';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';

const EXCEPTION_TYPES = [
  { value: 'activity', label: 'Piscine / Natation', color: '#0ea5e9', icon: '🏊' },
  { value: 'sport_day', label: 'Journée sportive', color: '#16a34a', icon: '🏅' },
  { value: 'camp', label: 'Camp (vert, ski...)', color: '#0891b2', icon: '🏕️' },
  { value: 'school_trip', label: 'Sortie scolaire', color: '#f59e0b', icon: '🚌' },
  { value: 'school_project', label: 'Projet d\'école', color: '#8b5cf6', icon: '📋' },
  { value: 'holiday', label: 'Vacances', color: '#ec4899', icon: '🏖️' },
  { value: 'public_holiday', label: 'Jour férié', color: '#ef4444', icon: '🎉' },
  { value: 'training', label: 'Formation continue', color: '#6366f1', icon: '📚' },
  { value: 'pedagogical_leave', label: 'Congé pédagogique', color: '#06b6d4', icon: '📝' },
  { value: 'substitution', label: 'Remplacement', color: '#f97316', icon: '🔄' },
  { value: 'sports_afternoon', label: 'Après-midi sportif', color: '#22c55e', icon: '⚽' },
  { value: 'other', label: 'Autre (personnalisable)', color: '#64748b', icon: '✏️' },
] as const;

const COLOR_PALETTE = [
  '#0ea5e9', '#16a34a', '#0891b2', '#f59e0b', '#8b5cf6',
  '#ec4899', '#ef4444', '#6366f1', '#06b6d4', '#f97316', '#64748b',
];

function typeLabel(type: string, customType: string): string {
  if (type === 'other' && customType.trim()) return customType.trim();
  const found = EXCEPTION_TYPES.find((t) => t.value === type);
  return found ? found.label : type;
}

function typeColor(type: string): string {
  const found = EXCEPTION_TYPES.find((t) => t.value === type);
  return found ? found.color : '#64748b';
}

function dateRangeLabel(start: string, end: string): string {
  if (start === end) {
    const d = new Date(start + 'T00:00:00');
    return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  }
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  return `${s.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${e.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export default function ScheduleExceptionsPage() {
  const [exceptions, setExceptions] = useState<ScheduleExceptionItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [filterType, setFilterType] = useState<string>('');
  const [showForm, setShowForm] = useState(false);

  const { activeYearId } = useSchoolYear();

  const emptyForm: ScheduleExceptionBody = {
    title: '',
    type: 'activity',
    custom_type: '',
    scope: 'personal',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    all_day: true,
    start_time: '',
    end_time: '',
    class_id: null,
    location: '',
    description: '',
    affects_slots: true,
    color: '#f59e0b',
    school_year_id: activeYearId ?? null,
  };

  const [form, setForm] = useState<ScheduleExceptionBody>(emptyForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [excData, clsData] = await Promise.all([
        scheduleExceptionsApi.list(activeYearId ? { school_year_id: activeYearId } : undefined),
        classesApi.list(activeYearId ?? undefined),
      ]);
      setExceptions(excData);
      setClasses(clsData.filter((c) => !c.archived));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  }, [activeYearId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRefreshOnFocus(loadData);

  function openCreate() {
    setForm({ ...emptyForm, school_year_id: activeYearId ?? null });
    setEditingId(null);
    setShowForm(true);
  }

  function openEdit(exc: ScheduleExceptionItem) {
    setForm({
      school_year_id: exc.school_year_id,
      title: exc.title,
      type: exc.type,
      custom_type: exc.custom_type,
      scope: exc.scope,
      start_date: exc.start_date,
      end_date: exc.end_date,
      all_day: exc.all_day,
      start_time: exc.start_time,
      end_time: exc.end_time,
      class_id: exc.class_id,
      location: exc.location,
      description: exc.description,
      affects_slots: exc.affects_slots,
      color: exc.color,
    });
    setEditingId(exc.id);
    setShowForm(true);
  }

  function updateForm<K extends keyof ScheduleExceptionBody>(key: K, value: ScheduleExceptionBody[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    if (!form.type || !form.start_date || !form.end_date) {
      setError('La raison et les dates sont obligatoires');
      return;
    }
    if (form.start_date > form.end_date) {
      setError('La date de fin doit être après la date de début');
      return;
    }
    if (!form.all_day && form.start_time && form.end_time && form.start_time >= form.end_time) {
      setError('L\'heure de fin doit être après l\'heure de début');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingId !== null) {
        const updated = await scheduleExceptionsApi.update(editingId, form);
        setExceptions((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      } else {
        const created = await scheduleExceptionsApi.create(form);
        setExceptions((prev) => [created, ...prev]);
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await scheduleExceptionsApi.delete(id);
      setExceptions((prev) => prev.filter((e) => e.id !== id));
      setDeleteConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    }
  }

  const filteredExceptions = filterType
    ? exceptions.filter((e) => e.type === filterType)
    : exceptions;

  const sortedExceptions = [...filteredExceptions].sort((a, b) => b.start_date.localeCompare(a.start_date));

  return (
    <AppLayout
      title="Exceptions d'horaires"
      subtitle="Gérez les situations où l'horaire normal n'est pas appliqué"
      actions={
        <button
          onClick={openCreate}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" />
          Nouvelle exception
        </button>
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

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      ) : exceptions.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <CalendarX className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucune exception d'horaire</p>
          <p className="mt-1 text-sm text-slate-400">Créez une exception pour les piscines, sorties, camps, jours fériés, etc.</p>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-slate-400" />
            <button
              onClick={() => setFilterType('')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filterType === '' ? 'bg-primary-100 border border-primary-300 text-primary-800' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Tous
            </button>
            {EXCEPTION_TYPES.map((t) => {
              const count = exceptions.filter((e) => e.type === t.value).length;
              if (count === 0) return null;
              return (
                <button
                  key={t.value}
                  onClick={() => setFilterType(t.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    filterType === t.value ? 'border-2 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                  style={filterType === t.value ? { backgroundColor: t.color, borderColor: t.color } : undefined}
                >
                  {t.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedExceptions.map((exc) => {
              const color = exc.color || typeColor(exc.type);
              const cls = exc.class_id ? classes.find((c) => c.id === exc.class_id) : null;
              return (
                <div
                  key={exc.id}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                  style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl flex-shrink-0"
                        style={{ backgroundColor: color + '20' }}
                      >
                        <CalendarX className="h-5 w-5" style={{ color }} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-900 truncate">{exc.title || typeLabel(exc.type, exc.custom_type)}</h3>
                        <span
                          className="inline-block mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: color + '20', color }}
                        >
                          {typeLabel(exc.type, exc.custom_type)}
                        </span>
                        <span className={`inline-block mt-0.5 ml-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          exc.scope === 'class'
                            ? 'bg-primary-50 text-primary-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}>
                          {exc.scope === 'class' ? 'Classe' : 'Perso'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition flex-shrink-0">
                      <button
                        onClick={() => openEdit(exc)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition"
                        title="Modifier"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleteConfirm(exc.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-danger-500 hover:bg-danger-50 transition"
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 text-sm">
                    <div className="flex items-center gap-2 text-slate-600">
                      <CalendarX className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                      <span>{dateRangeLabel(exc.start_date, exc.end_date)}</span>
                    </div>
                    {!exc.all_day && exc.start_time && exc.end_time && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Clock className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                        <span>{exc.start_time} – {exc.end_time}</span>
                      </div>
                    )}
                    {cls && (
                      <div className="text-slate-600">
                        Classe : <span className="font-medium">{cls.name}</span>
                      </div>
                    )}
                    {exc.location && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{exc.location}</span>
                      </div>
                    )}
                    {exc.affects_slots && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-600 bg-amber-50 rounded px-2 py-1 mt-2">
                        <AlertTriangle className="h-3 w-3 flex-shrink-0" />
                        Impacte l'horaire et le journal
                      </div>
                    )}
                    {exc.description && (
                      <p className="text-slate-500 text-xs whitespace-pre-wrap pt-1">{exc.description}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {showForm && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => !saving && setShowForm(false)} />
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId !== null ? 'Modifier l\'exception' : 'Nouvelle exception'}
              </h2>
              <button onClick={() => !saving && setShowForm(false)} className="text-slate-400 transition hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Titre <span className="text-slate-400 font-normal">(optionnel)</span>
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => updateForm('title', e.target.value)}
                  placeholder="Ex: Piscine, Camp de ski, Sortie au musée..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Raison <span className="text-danger-500">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {EXCEPTION_TYPES.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => updateForm('type', t.value)}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium border-2 transition ${
                        form.type === t.value
                          ? 'text-white'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                      style={form.type === t.value ? { backgroundColor: t.color, borderColor: t.color } : undefined}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {form.type === 'other' && (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Votre raison personnalisée <span className="text-danger-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.custom_type}
                      onChange={(e) => updateForm('custom_type', e.target.value)}
                      placeholder="Saisissez votre raison personnalisée..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                    <p className="mt-1.5 text-xs text-slate-500">
                      Cette raison remplacera « Autre » dans l'affichage de l'exception.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Date de début <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => updateForm('start_date', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Date de fin <span className="text-danger-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => updateForm('end_date', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.all_day}
                    onChange={(e) => updateForm('all_day', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                  />
                  Toute la journée
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Portée de l'exception
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => updateForm('scope', 'personal')}
                    className={`rounded-xl border p-3 text-left transition ${
                      form.scope === 'personal'
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-800">Exception personnelle</div>
                    <p className="text-xs text-slate-500">Visible uniquement par vous.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateForm('scope', 'class')}
                    className={`rounded-xl border p-3 text-left transition ${
                      form.scope === 'class'
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-800">Exception de classe</div>
                    <p className="text-xs text-slate-500">Partagée avec tous les co-enseignants.</p>
                  </button>
                </div>
                {form.scope === 'class' && !form.class_id && (
                  <p className="mt-1.5 text-xs text-amber-600">
                    Sélectionnez une classe ci-dessous pour une exception de classe.
                  </p>
                )}
              </div>

              {!form.all_day && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Heure de début</label>
                    <input
                      type="time"
                      value={form.start_time}
                      onChange={(e) => updateForm('start_time', e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Heure de fin</label>
                    <input
                      type="time"
                      value={form.end_time}
                      onChange={(e) => updateForm('end_time', e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Classe concernée</label>
                  <select
                    value={form.class_id ?? ''}
                    onChange={(e) => updateForm('class_id', e.target.value === '' ? null : Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  >
                    <option value="">Toutes les classes</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>{cls.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Lieu</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => updateForm('location', e.target.value)}
                    placeholder="Ex: Piscine de la ville..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => updateForm('description', e.target.value)}
                  placeholder="Détails complémentaires..."
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
                />
              </div>

              <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                <label className="flex items-center gap-2 text-sm text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.affects_slots}
                    onChange={(e) => updateForm('affects_slots', e.target.checked)}
                    className="h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-400"
                  />
                  Impacter l'horaire et le journal de classe
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur</label>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateForm('color', c)}
                      className={`h-7 w-7 rounded-lg border-2 transition hover:scale-110 ${
                        form.color === c ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="btn btn-md btn-primary"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm !== null && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-2xl p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100">
              <Trash2 className="h-6 w-6 text-danger-600" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-slate-900">Supprimer cette exception ?</h3>
            <p className="mt-1 text-sm text-slate-500">Cette action est irréversible.</p>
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
    </AppLayout>
  );
}
