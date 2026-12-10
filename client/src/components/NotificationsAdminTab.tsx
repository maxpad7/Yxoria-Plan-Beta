import { useState, useEffect, useCallback } from 'react';
import { Bell, GraduationCap, Plus, Pencil, Trash2, Loader2, CheckCircle, Megaphone, Pin, AlertTriangle, RefreshCw, Info } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { notificationsApi, type NotificationItem, type NotificationInput, type NotificationType } from '@/lib/api';

const TYPE_OPTIONS: { value: NotificationType; label: string; icon: typeof Info }[] = [
  { value: 'info', label: 'Information', icon: Info },
  { value: 'update', label: 'Mise à jour', icon: RefreshCw },
  { value: 'important', label: 'Important', icon: AlertTriangle },
];

function TypeBadge({ type }: { type: NotificationType }) {
  const map: Record<NotificationType, string> = {
    info: 'bg-blue-50 text-blue-700 border-blue-200',
    update: 'bg-success-50 text-success-700 border-success-200',
    important: 'bg-error-50 text-error-700 border-error-200',
  };
  const meta = TYPE_OPTIONS.find((t) => t.value === type) ?? TYPE_OPTIONS[0];
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${map[type] ?? map.info}`}>
      <Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}

const EMPTY_FORM: NotificationInput = { title: '', message: '', type: 'info', link: '', is_pinned: false, is_mandatory: false, is_published: false };

export default function NotificationsAdminTab() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<NotificationInput>({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NotificationItem | null>(null);

  // Lien Academy
  const [academyUrl, setAcademyUrl] = useState('https://academy.yxoria.ch');
  const [savingAcademy, setSavingAcademy] = useState(false);
  const [academySaved, setAcademySaved] = useState(false);
  const [academyError, setAcademyError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, settings] = await Promise.all([
        notificationsApi.adminList(),
        notificationsApi.getSettings(),
      ]);
      setItems(list);
      if (settings?.academy_url) setAcademyUrl(settings.academy_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setError(null);
    setFormOpen(true);
  }

  function openEdit(n: NotificationItem) {
    setEditingId(n.id);
    setForm({
      title: n.title,
      message: n.message,
      type: n.type,
      link: n.link ?? '',
      is_pinned: n.is_pinned,
      is_mandatory: n.is_mandatory,
      is_published: n.is_published,
    });
    setError(null);
    setFormOpen(true);
  }

  async function handleSave() {
    if (!form.title?.trim() || !form.message?.trim()) {
      setError('Titre et message sont obligatoires');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload: NotificationInput = { ...form, link: form.link?.trim() ? form.link.trim() : null };
      if (editingId === null) {
        await notificationsApi.create(payload);
      } else {
        await notificationsApi.update(editingId, payload);
      }
      setFormOpen(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l\'enregistrement');
    } finally {
      setSaving(false);
    }
  }

  async function toggleFlag(n: NotificationItem, field: 'is_published' | 'is_pinned' | 'is_mandatory') {
    try {
      await notificationsApi.update(n.id, { [field]: !n[field] });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await notificationsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    }
  }

  async function handleSaveAcademy() {
    setSavingAcademy(true);
    setAcademyError(null);
    setAcademySaved(false);
    try {
      await notificationsApi.updateSettings({ academy_url: academyUrl.trim() });
      setAcademySaved(true);
      setTimeout(() => setAcademySaved(false), 3000);
    } catch (err) {
      setAcademyError(err instanceof Error ? err.message : 'Erreur lors de l\'enregistrement');
    } finally {
      setSavingAcademy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Carte Lien Yxoria Academy */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-primary-50">
            <GraduationCap className="h-6 w-6 text-primary-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-slate-900">Lien Yxoria Academy</h3>
            <p className="text-sm text-slate-500 mt-1">
              URL ouverte par le bloc permanent du centre de notifications. Elle doit commencer par http:// ou https://.
            </p>
            <div className="mt-4 flex items-center gap-3 flex-wrap">
              <input
                type="url"
                value={academyUrl}
                onChange={(e) => setAcademyUrl(e.target.value)}
                className="input-base flex-1 min-w-[16rem]"
                placeholder="https://academy.yxoria.ch"
              />
              <button onClick={handleSaveAcademy} disabled={savingAcademy} className="btn btn-md btn-primary disabled:opacity-50">
                {savingAcademy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {savingAcademy ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
            {academySaved && <p className="mt-2 text-sm text-success-600 font-medium">Lien enregistré</p>}
            {academyError && <p className="mt-2 text-sm text-error-600 font-medium">{academyError}</p>}
          </div>
        </div>
      </div>

      {/* Liste des notifications */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-secondary-50">
            <Bell className="h-6 w-6 text-secondary-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-slate-900">Notifications</h3>
            <p className="text-sm text-slate-500 mt-1">Messages globaux visibles par tous les utilisateurs.</p>
          </div>
          <button onClick={openCreate} className="btn btn-md btn-primary">
            <Plus className="h-4 w-4" />
            Créer
          </button>
        </div>

        {saved && <p className="mt-3 text-sm text-success-600 font-medium">Notification enregistrée</p>}
        {error && !formOpen && <p className="mt-3 text-sm text-error-600 font-medium">{error}</p>}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Chargement...
          </div>
        ) : items.length === 0 ? (
          <p className="mt-4 text-sm italic text-slate-400">Aucune notification enregistrée.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {items.map((n) => (
              <li key={n.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <TypeBadge type={n.type} />
                      {n.is_pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-secondary-200 bg-secondary-50 px-2 py-0.5 text-[11px] font-medium text-secondary-700">
                          <Pin className="h-3 w-3" /> Épinglée
                        </span>
                      )}
                      {n.is_mandatory && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-error-200 bg-error-50 px-2 py-0.5 text-[11px] font-medium text-error-700">
                          <AlertTriangle className="h-3 w-3" /> Obligatoire
                        </span>
                      )}
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${n.is_published ? 'border-success-200 bg-success-50 text-success-700' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                        {n.is_published ? 'Publiée' : 'Brouillon'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-slate-900">{n.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600 whitespace-pre-wrap line-clamp-2">{n.message}</p>
                    {n.link && <p className="mt-1 text-[11px] text-primary-600 truncate">{n.link}</p>}
                    <p className="mt-1 text-[11px] text-slate-400">
                      {new Date(n.created_at).toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 items-stretch">
                    <button onClick={() => openEdit(n)} className="btn btn-sm btn-secondary">
                      <Pencil className="h-3.5 w-3.5" />
                      Modifier
                    </button>
                    <button onClick={() => toggleFlag(n, 'is_published')} className={`btn btn-sm ${n.is_published ? 'btn-secondary' : 'btn-primary'}`}>
                      <Megaphone className="h-3.5 w-3.5" />
                      {n.is_published ? 'Dépublier' : 'Publier'}
                    </button>
                    <button onClick={() => toggleFlag(n, 'is_pinned')} className="btn btn-sm btn-secondary">
                      <Pin className="h-3.5 w-3.5" />
                      {n.is_pinned ? 'Désépingler' : 'Épingler'}
                    </button>
                    <button onClick={() => toggleFlag(n, 'is_mandatory')} className="btn btn-sm btn-secondary">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {n.is_mandatory ? 'Non obligatoire' : 'Obligatoire'}
                    </button>
                    <button onClick={() => setDeleteTarget(n)} className="btn btn-sm btn-danger">
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Formulaire créer / modifier */}
      {formOpen && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setFormOpen(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 max-h-[90vh] overflow-y-auto animate-slide-up">
            <div className="px-6 py-5">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId === null ? 'Nouvelle notification' : 'Modifier la notification'}
              </h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Titre *</label>
                  <input
                    type="text"
                    value={form.title ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className="input-base w-full"
                    maxLength={200}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Message *</label>
                  <textarea
                    value={form.message ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                    className="input-base w-full min-h-24"
                    rows={4}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as NotificationType }))}
                    className="input-base w-full"
                  >
                    {TYPE_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Lien (optionnel)</label>
                  <input
                    type="url"
                    value={form.link ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, link: e.target.value }))}
                    className="input-base w-full"
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_published ?? false}
                      onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                    />
                    <span className="text-sm font-medium text-slate-700">Publiée (visible par tous)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_pinned ?? false}
                      onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                    />
                    <span className="text-sm font-medium text-slate-700">Épinglée (en tête de liste)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_mandatory ?? false}
                      onChange={(e) => setForm((f) => ({ ...f, is_mandatory: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                    />
                    <span className="text-sm font-medium text-slate-700">Obligatoire (reste mise en avant après lecture)</span>
                  </label>
                </div>
                {error && <p className="text-sm text-error-600 font-medium">{error}</p>}
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-slate-50/50">
              <button onClick={() => setFormOpen(false)} className="btn btn-md btn-secondary">Annuler</button>
              <button onClick={handleSave} disabled={saving} className="btn btn-md btn-primary disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {saving ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer la notification"
        message={deleteTarget ? `Voulez-vous vraiment supprimer « ${deleteTarget.title} » ? Elle disparaîtra pour tous les utilisateurs.` : ''}
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
