import { useState, useEffect, useCallback } from 'react';
import {
  Share2, Plus, Search, X, Trash2, Pencil, Users, Eye, EyeOff,
  Check, Loader2, AlertCircle, ArrowLeft, GraduationCap, Clock,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import {
  sharesApi, classesApi, schoolYearsApi,
  type ShareItem, type ShareUserResult,
  type ClassItem, type SchoolYearItem,
} from '@/lib/api';
import { useSchoolYear } from '@/lib/school-year-context';

type Permission = 'read' | 'write';

export default function SharesPage() {
  const { activeYearId } = useSchoolYear();
  const [tab, setTab] = useState<'sent' | 'received'>('sent');
  const [shares, setShares] = useState<ShareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editingShare, setEditingShare] = useState<ShareItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await sharesApi.list(tab);
      setShares(data);
    } catch {
      setShares([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  async function handleDelete(id: number) {
    if (!confirm('Voulez-vous vraiment retirer ce partage ?')) return;
    try {
      await sharesApi.delete(id);
      await load();
    } catch {
      // ignore
    }
  }

  async function handleAccept(id: number, targetYearId: number) {
    try {
      await sharesApi.accept(id, targetYearId);
      await load();
    } catch {
      // ignore
    }
  }

  async function handleDecline(id: number) {
    try {
      await sharesApi.decline(id);
      await load();
    } catch {
      // ignore
    }
  }

  return (
    <AppLayout
      title="Partages"
      subtitle="Partagez une classe complète avec un autre enseignant"
      actions={
        <button
          onClick={() => setShowCreate(true)}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" />
          Nouveau partage
        </button>
      }
    >
      <div className="mb-6 flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('sent')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
            tab === 'sent'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Partages envoyés
        </button>
        <button
          onClick={() => setTab('received')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
            tab === 'received'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Partages reçus
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
        </div>
      ) : shares.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Share2 className="h-12 w-12 text-slate-300 mb-3" />
          <p className="text-sm text-slate-400">
            {tab === 'sent'
              ? 'Aucun partage actif. Cliquez sur "Nouveau partage" pour commencer.'
              : 'Aucun partage reçu pour le moment.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {shares.map((share) => (
            <ShareCard
              key={share.id}
              share={share}
              schoolYears={[]}
              onEdit={tab === 'sent' ? () => setEditingShare(share) : undefined}
              onDelete={tab === 'sent' ? () => handleDelete(share.id) : () => handleDelete(share.id)}
              onAccept={tab === 'received' && !share.accepted ? (yearId) => handleAccept(share.id, yearId) : undefined}
              onDecline={tab === 'received' && share.accepted ? () => handleDecline(share.id) : undefined}
            />
          ))}
        </div>
      )}

      {showCreate && (
        <ShareModal
          activeYearId={activeYearId}
          onClose={() => setShowCreate(false)}
          onSaved={() => { setShowCreate(false); load(); }}
        />
      )}

      {editingShare && (
        <ShareModal
          activeYearId={activeYearId}
          existing={editingShare}
          onClose={() => setEditingShare(null)}
          onSaved={() => { setEditingShare(null); load(); }}
        />
      )}
    </AppLayout>
  );
}

function ShareCard({
  share, onEdit, onDelete, onAccept, onDecline,
}: {
  share: ShareItem;
  schoolYears: SchoolYearItem[];
  onEdit?: () => void;
  onDelete?: () => void;
  onAccept?: (targetYearId: number) => void;
  onDecline?: () => void;
}) {
  const { activeYearId } = useSchoolYear();
  const [years, setYears] = useState<SchoolYearItem[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(activeYearId);

  useEffect(() => {
    if (onAccept) {
      schoolYearsApi.list().then(setYears).catch(() => {});
    }
  }, [onAccept]);

  const name = share.direction === 'sent' ? share.recipient_name : share.owner_name;
  const email = share.direction === 'sent' ? share.recipient_email : share.owner_email;
  const isWrite = share.permission === 'write';
  const isPending = !share.accepted;

  return (
    <div className={`rounded-xl border p-5 shadow-sm transition ${
      isPending && share.direction === 'received'
        ? 'border-amber-200 bg-amber-50/40'
        : 'border-slate-200 bg-white'
    }`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50">
            <Users className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {share.direction === 'sent' ? 'Partagé avec ' : 'Reçu de '}
              <span className="text-primary-700">{name}</span>
            </div>
            <div className="text-xs text-slate-400">{email}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isPending && share.direction === 'received' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">
              <Clock className="h-3 w-3" />
              En attente
            </span>
          )}
          {share.accepted && share.direction === 'received' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700">
              <Check className="h-3 w-3" />
              Accepté
            </span>
          )}
          {onEdit && (
            <button
              onClick={onEdit}
              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-primary-600"
              title="Modifier"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={onDelete}
              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-danger-50 hover:text-danger-600"
              title={share.direction === 'received' ? 'Supprimer' : 'Retirer l\'accès'}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          <GraduationCap className="h-3 w-3" />
          {share.class_names.length} classe{share.class_names.length > 1 ? 's' : ''}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
            isWrite
              ? 'bg-primary-50 text-primary-700'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          {isWrite ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
          {isWrite ? 'Lecture et modification' : 'Lecture seule'}
        </span>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-3">
        <div className="text-xs text-slate-500">
          Classes : {share.class_names.map((c) => c.name).join(', ') || '—'}
        </div>
      </div>

      {/* Accept panel for received pending shares */}
      {onAccept && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
          <div className="text-xs font-medium text-amber-800 mb-2">
            Choisissez l'année scolaire dans laquelle cette classe apparaîtra :
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedYear ?? ''}
              onChange={(e) => setSelectedYear(e.target.value ? Number(e.target.value) : null)}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="">— Choisir une année —</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </select>
            <button
              onClick={() => selectedYear && onAccept(selectedYear)}
              disabled={!selectedYear}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Check className="h-4 w-4" />
              Accepter
            </button>
          </div>
        </div>
      )}

      {/* Decline / un-accept button for accepted received shares */}
      {onDecline && (
        <div className="mt-4">
          <button
            onClick={onDecline}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            Retirer de mon année scolaire
          </button>
        </div>
      )}
    </div>
  );
}

function ShareModal({
  activeYearId, existing, onClose, onSaved,
}: {
  activeYearId: number | null;
  existing?: ShareItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [step, setStep] = useState(1);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<ShareUserResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<ShareUserResult | null>(null);
  const [ownClasses, setOwnClasses] = useState<ClassItem[]>([]);
  const [selectedClassIds, setSelectedClassIds] = useState<number[]>([]);
  const [permission, setPermission] = useState<Permission>('read');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (existing) {
      setSelectedUser({
        id: existing.recipient_user_id,
        firstname: existing.recipient_name ?? '',
        lastname: '',
        email: existing.recipient_email ?? '',
      });
      setSelectedClassIds(existing.class_ids);
      setPermission(existing.permission);
    }
  }, [existing]);

  useEffect(() => {
    classesApi.list(activeYearId ?? undefined).then((all) => {
      setOwnClasses(all.filter((c) => !('shared' in c)));
    }).catch(() => {});
  }, [activeYearId]);

  useEffect(() => {
    if (search.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await sharesApi.searchUsers(search.trim());
        setSearchResults(results);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  function toggleClass(id: number) {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  }

  async function handleSave() {
    if (!selectedUser) { setError('Sélectionnez un destinataire'); return; }
    if (selectedClassIds.length === 0) { setError('Sélectionnez au moins une classe'); return; }

    setSaving(true);
    setError('');
    try {
      const body = {
        recipient_email: selectedUser.email,
        class_ids: selectedClassIds,
        permission,
      };
      if (existing) {
        await sharesApi.update(existing.id, body);
      } else {
        await sharesApi.create(body);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
          <h2 className="text-lg font-semibold text-slate-900">
            {existing ? 'Modifier le partage' : 'Nouveau partage de classe'}
          </h2>
          <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5">
          {/* Step indicator */}
          <div className="mb-6 flex items-center gap-2">
            {[1, 2].map((s) => (
              <div key={s} className="flex items-center gap-2">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium transition ${
                    step >= s
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {step > s ? <Check className="h-3.5 w-3.5" /> : s}
                </div>
                {s < 2 && <div className={`h-0.5 w-12 ${step > s ? 'bg-primary-600' : 'bg-slate-200'}`} />}
              </div>
            ))}
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-600">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {/* Step 1: Select recipient */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Rechercher un enseignant
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Email ou nom de l'enseignant..."
                    className="w-full rounded-lg border border-slate-200 pl-10 pr-3 py-2.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    disabled={!!existing}
                  />
                  {searching && (
                    <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-slate-300" />
                  )}
                </div>
              </div>

              {searchResults.length > 0 && !existing && (
                <div className="space-y-2">
                  {searchResults.map((user) => (
                    <button
                      key={user.id}
                      onClick={() => { setSelectedUser(user); setSearch(''); setSearchResults([]); }}
                      className={`w-full text-left rounded-lg border p-3 transition hover:border-primary-300 hover:bg-primary-50/50 ${
                        selectedUser?.id === user.id ? 'border-primary-500 bg-primary-50' : 'border-slate-200'
                      }`}
                    >
                      <div className="text-sm font-medium text-slate-800">
                        {user.firstname} {user.lastname}
                      </div>
                      <div className="text-xs text-slate-400">{user.email}</div>
                    </button>
                  ))}
                </div>
              )}

              {search.trim().length >= 2 && !searching && searchResults.length === 0 && !existing && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">
                  Aucun enseignant trouvé
                </div>
              )}

              {selectedUser && (
                <div className="rounded-lg border border-primary-200 bg-primary-50 p-3">
                  <div className="text-xs font-medium text-primary-600 mb-1">Destinataire sélectionné</div>
                  <div className="text-sm font-medium text-slate-800">
                    {selectedUser.firstname} {selectedUser.lastname}
                  </div>
                  <div className="text-xs text-slate-500">{selectedUser.email}</div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  onClick={() => setStep(2)}
                  disabled={!selectedUser}
                  className="btn btn-md btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Continuer
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Select classes + permission */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Classes à partager
                </label>
                {ownClasses.length === 0 ? (
                  <div className="py-6 text-center text-sm text-slate-400">
                    Aucune classe disponible pour cette année scolaire.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {ownClasses.map((cls) => (
                      <label
                        key={cls.id}
                        className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition ${
                          selectedClassIds.includes(cls.id)
                            ? 'border-primary-500 bg-primary-50'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedClassIds.includes(cls.id)}
                          onChange={() => toggleClass(cls.id)}
                          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                        />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-slate-800">{cls.name}</div>
                          <div className="text-xs text-slate-400">{cls.level} · {cls.school_year}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Niveau d'accès
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPermission('read')}
                    className={`rounded-xl border p-4 text-left transition ${
                      permission === 'read'
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <EyeOff className="h-4 w-4 text-slate-500" />
                      <span className="text-sm font-semibold text-slate-800">Lecture seule</span>
                    </div>
                    <p className="text-xs text-slate-500">Consulter uniquement. Aucune modification.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermission('write')}
                    className={`rounded-xl border p-4 text-left transition ${
                      permission === 'write'
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Eye className="h-4 w-4 text-primary-600" />
                      <span className="text-sm font-semibold text-slate-800">Lecture et modification</span>
                    </div>
                    <p className="text-xs text-slate-500">Consulter, créer, modifier et supprimer.</p>
                  </button>
                </div>
              </div>


              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-500">
                Le destinataire choisira lui-même dans quelle année scolaire la classe apparaîtra lorsqu'il acceptera le partage.
              </div>

              <div className="flex justify-between">
                <button
                  onClick={() => setStep(1)}
                  className="btn btn-md btn-secondary"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Retour
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || selectedClassIds.length === 0}
                  className="btn btn-md btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                  {existing ? 'Enregistrer' : 'Créer le partage'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
