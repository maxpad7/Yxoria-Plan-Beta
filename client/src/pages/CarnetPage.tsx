import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookHeart, Pencil, Plus, Search, StickyNote, Trash2, X } from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import ConfirmDialog from '@/components/ConfirmDialog';
import { carnetApi, type CarnetNoteItem } from '@/lib/api';

function formatDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('fr-CH', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function CarnetPage() {
  const [notes, setNotes] = useState<CarnetNoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [newContent, setNewContent] = useState('');
  const [creating, setCreating] = useState(false);

  const [editId, setEditId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CarnetNoteItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotes = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await carnetApi.list();
      setNotes(Array.isArray(data) ? data : []);
    } catch {
      setError('Impossible de charger les notes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  async function handleCreate() {
    const content = newContent.trim();
    if (!content || creating) return;
    try {
      setCreating(true);
      await carnetApi.create({ content });
      setNewContent('');
      await loadNotes();
    } catch {
      setError("Impossible d'enregistrer la note.");
    } finally {
      setCreating(false);
    }
  }

  function startEdit(note: CarnetNoteItem) {
    setEditId(note.id);
    setEditContent(note.content);
  }

  function cancelEdit() {
    setEditId(null);
    setEditContent('');
  }

  async function handleSaveEdit() {
    if (editId === null || saving) return;
    const content = editContent.trim();
    if (!content) return;
    try {
      setSaving(true);
      await carnetApi.update(editId, { content });
      cancelEdit();
      await loadNotes();
    } catch {
      setError("Impossible d'enregistrer la note.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    try {
      setDeleting(true);
      await carnetApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      if (editId === deleteTarget.id) cancelEdit();
      await loadNotes();
    } catch {
      setError('Impossible de supprimer la note.');
    } finally {
      setDeleting(false);
    }
  }

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => n.content.toLowerCase().includes(q));
  }, [notes, search]);

  return (
    <AppLayout
      title="Carnet"
      subtitle="Vos notes rapides, de la plus récente à la plus ancienne"
      actions={
        <button
          onClick={() => {
            const el = document.getElementById('carnet-new-input');
            el?.focus();
          }}
          className="btn btn-md btn-primary"
        >
          <Plus className="h-4 w-4" />
          Nouvelle note
        </button>
      }
    >
      <div className="space-y-6">
        {/* Search */}
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher dans les notes..."
            className="input-base pl-9"
          />
        </div>

        {/* New note */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <textarea
            id="carnet-new-input"
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Écrire une nouvelle note..."
            rows={3}
            className="input-base resize-y"
          />
          <div className="mt-3 flex items-center justify-end gap-3">
            {newContent.trim() && (
              <button
                onClick={() => setNewContent('')}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Annuler
              </button>
            )}
            <button
              onClick={handleCreate}
              disabled={!newContent.trim() || creating}
              className="btn btn-md btn-primary disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {creating ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">{error}</div>
        )}

        {/* Notes list */}
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-400">
            <StickyNote className="h-8 w-8 animate-pulse" />
            <p className="text-sm">Chargement...</p>
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-slate-400">
            <BookHeart className="h-10 w-10" />
            <p className="text-sm font-medium">
              {search.trim() ? 'Aucune note ne correspond à la recherche' : 'Aucune note pour le moment'}
            </p>
            {!search.trim() && <p className="text-xs">Écrivez votre première note ci-dessus.</p>}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotes.map((note) => {
              const isEditing = editId === note.id;
              return (
                <div
                  key={note.id}
                  className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        rows={4}
                        autoFocus
                        className="input-base resize-y"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={cancelEdit}
                          disabled={saving}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                        >
                          <X className="h-4 w-4" />
                          Annuler
                        </button>
                        <button
                          onClick={handleSaveEdit}
                          disabled={!editContent.trim() || saving}
                          className="btn btn-md btn-primary disabled:opacity-50"
                        >
                          {saving ? 'Enregistrement...' : 'Enregistrer'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
                        {note.content}
                      </p>
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div className="text-xs text-slate-400">
                          <span>Créée le {formatDateTimeFr(note.created_at)}</span>
                          {note.updated_at !== note.created_at && (
                            <span> · Modifiée le {formatDateTimeFr(note.updated_at)}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 opacity-60 transition group-hover:opacity-100">
                          <button
                            onClick={() => startEdit(note)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-primary-50 hover:text-primary-600"
                            title="Modifier"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(note)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-danger-50 hover:text-danger-600"
                            title="Supprimer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer cette note ?"
        message="Voulez-vous vraiment supprimer cette note ?"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
