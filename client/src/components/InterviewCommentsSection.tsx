import { useEffect, useMemo, useState } from 'react';
import { Loader2, MessageSquarePlus, Pencil, Trash2 } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import AutoTextarea from '@/components/AutoTextarea';
import { useAuth } from '@/lib/auth-context';
import {
  interviewCommentsApi, INTERVIEW_COMMENT_ROLES,
  type InterviewCommentItem,
} from '@/lib/api';

interface Props {
  interviewId: number;
  teamLabels: string[];
  canComment?: boolean;
  canDeleteOthers?: boolean;
}

function nowDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowTime(): string {
  return new Date().toTimeString().slice(0, 5);
}

export default function InterviewCommentsSection({ interviewId, teamLabels, canComment = true, canDeleteOthers = false }: Props) {
  const { user } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [comments, setComments] = useState<InterviewCommentItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InterviewCommentItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [author, setAuthor] = useState(user ? `${user.firstname} ${user.lastname}`.trim() : '');
  const [role, setRole] = useState<string>('Titulaire');
  const [date, setDate] = useState(nowDate());
  const [time, setTime] = useState(nowTime());
  const [content, setContent] = useState('');

  const sorted = useMemo(() => {
    return [...comments].sort((a, b) =>
      (b.comment_date + (b.comment_time || '')).localeCompare(a.comment_date + (a.comment_time || '')) || b.id - a.id,
    );
  }, [comments]);

  async function load() {
    setLoading(true);
    try {
      setComments(await interviewCommentsApi.list(interviewId));
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (expanded) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, interviewId]);

  function resetForm() {
    setEditingId(null);
    setAuthor(user ? `${user.firstname} ${user.lastname}`.trim() : '');
    setRole('Titulaire');
    setDate(nowDate());
    setTime(nowTime());
    setContent('');
  }

  function openEdit(c: InterviewCommentItem) {
    setEditingId(c.id);
    setAuthor(c.author);
    setRole(c.role || 'Titulaire');
    setDate(c.comment_date || nowDate());
    setTime(c.comment_time || '');
    setContent(c.content);
  }

  async function save() {
    if (!content.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const body = { author: author.trim(), role, comment_date: date, comment_time: time, content: content.trim() };
      if (editingId) {
        await interviewCommentsApi.update(editingId, body);
      } else {
        await interviewCommentsApi.create(interviewId, body);
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await interviewCommentsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      if (editingId === deleteTarget.id) resetForm();
      await load();
    } catch { /* ignore */ } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-xs font-medium text-primary-600 hover:text-primary-700 transition"
      >
        <MessageSquarePlus className="h-3.5 w-3.5" />
        Commentaires complémentaires{sorted.length > 0 ? ` (${sorted.length})` : ''}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-3">
              <Loader2 className="h-4 w-4 animate-spin text-slate-300" />
            </div>
          ) : (
            <>
              {sorted.length === 0 && (
                <p className="text-xs text-slate-400">Aucun commentaire complémentaire.</p>
              )}

              <ul className="space-y-2">
                {sorted.map((c) => (
                  <li key={c.id} className="group rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-700">
                          {c.author || 'Auteur inconnu'}
                          {c.role && <span className="ml-1.5 rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-medium text-primary-700">{c.role}</span>}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {c.comment_date}{c.comment_time ? ` · ${c.comment_time}` : ''}
                        </div>
                        <p className="text-sm text-slate-700 whitespace-pre-wrap mt-1">{c.content}</p>
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition flex-shrink-0">
                        {canComment && c.user_id === user?.id && (
                          <button onClick={() => openEdit(c)} className="p-1 rounded text-slate-400 hover:text-primary-600 transition" title="Modifier mon commentaire">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {(c.user_id === user?.id || canDeleteOthers) && (
                          <button onClick={() => setDeleteTarget(c)} className="p-1 rounded text-slate-400 hover:text-danger-500 transition" title="Supprimer">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Add / edit form */}
              {canComment && (
              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  {editingId ? 'Modifier le commentaire' : 'Ajouter un commentaire'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Auteur</label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      list={`interview-people-${interviewId}`}
                      placeholder="Nom de l'intervenant"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                    <datalist id={`interview-people-${interviewId}`}>
                      {teamLabels.map((l) => <option key={l} value={l} />)}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Type d'intervenant</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    >
                      {INTERVIEW_COMMENT_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Date</label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">Heure</label>
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                  </div>
                </div>
                <AutoTextarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Commentaire complémentaire..."
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                />
                {error && <p className="text-xs text-danger-600">{error}</p>}
                <div className="flex items-center justify-end gap-2">
                  {editingId !== null && (
                    <button onClick={resetForm} className="text-xs text-slate-500 hover:text-slate-700">Annuler</button>
                  )}
                  <button
                    onClick={save}
                    disabled={!content.trim() || saving}
                    className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-primary-700 disabled:opacity-50"
                  >
                    {editingId ? 'Mettre à jour' : 'Ajouter'}
                  </button>
                </div>
              </div>
              )}
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer ce commentaire ?"
        message="Voulez-vous vraiment supprimer ce commentaire ? Cette action est irréversible."
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
