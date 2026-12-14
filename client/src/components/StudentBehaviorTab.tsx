import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Plus, Loader2, FileDown, Search, X, CheckSquare, Pencil, Trash2,
  Megaphone, CalendarDays,
} from 'lucide-react';
import {
  behaviorReportsApi,
  BEHAVIOR_TYPE_LABELS,
  BEHAVIOR_TYPE_STYLES,
  BEHAVIOR_TYPES,
  type BehaviorReportItem,
  type BehaviorType,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import ConfirmDialog from '@/components/ConfirmDialog';
import { highlightRecordCard } from '@/lib/deep-link';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';

interface StudentBehaviorTabProps {
  studentId: number;
  studentName: string;
  className: string;
  onError: (msg: string) => void;
  // YP-93E1 : enregistrement ciblé par une notification collaborative.
  highlightRecordId?: number | null;
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateFr(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function escapeHtml(s: string): string {
  return (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const BEHAVIOR_PDF_CSS = `
  body { font-family: 'Poppins', system-ui, sans-serif; color: #1e293b; margin: 0; }
  .header { margin-bottom: 18px; }
  .header h1 { font-size: 20px; color: #0f172a; margin: 0 0 4px; }
  .meta { color: #64748b; font-size: 12px; }
  .pdf-item { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; margin: 10px 0; page-break-inside: avoid; }
  .pdf-item-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
  .pdf-item-date { font-weight: 600; color: #0f172a; font-size: 13px; }
  .pdf-type { display: inline-block; border-radius: 999px; padding: 1px 8px; font-size: 10.5px; font-weight: 600; border: 1px solid; }
  .pdf-type-positive { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
  .pdf-type-watch { background: #fffbeb; color: #b45309; border-color: #fde68a; }
  .pdf-type-incident { background: #fff1f2; color: #be123c; border-color: #fecdd3; }
  .pdf-type-information { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
  .pdf-badge { display: inline-block; background: #fef3c7; color: #92400e; border-radius: 999px; padding: 1px 8px; font-size: 10.5px; font-weight: 600; }
  .pdf-author { color: #64748b; font-size: 12px; }
  .pdf-item-content { font-size: 13px; color: #334155; white-space: pre-wrap; margin-top: 4px; }
  .pdf-empty { color: #94a3b8; font-style: italic; font-size: 13px; }
  ${PDF_PRINT_FOOTER_CSS}
  @media print { body { margin: 0; } ${PDF_PAGE_MARGIN_BOTTOM} }
`;

export default function StudentBehaviorTab({ studentId, studentName, className, onError, highlightRecordId }: StudentBehaviorTabProps) {
  const { user } = useAuth();
  const { activeYearId } = useSchoolYear();
  const [reports, setReports] = useState<BehaviorReportItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Formulaire (création + édition inline)
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formDate, setFormDate] = useState(todayISO());
  const [formType, setFormType] = useState<BehaviorType>('information');
  const [formContent, setFormContent] = useState('');
  const [formImportant, setFormImportant] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filtres cumulables : texte + dates + type
  const [search, setSearch] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterType, setFilterType] = useState<'all' | BehaviorType>('all');

  // Mode sélection (même logique que le Carnet)
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const [deleteTarget, setDeleteTarget] = useState<BehaviorReportItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // YP-93F2 : notification volontaire des collègues après sauvegarde confirmée.
  // Le class_id transmis est celui du bilan réellement enregistré ;
  // le serveur le revérifie (élément → classe → visibilité → droits).
  const [notifyTarget, setNotifyTarget] = useState<{ record_id: number; class_id: number | null } | null>(null);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await behaviorReportsApi.list({ student_id: studentId });
      setReports(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors du chargement des bilans');
    } finally {
      setLoading(false);
    }
  }, [studentId, onError]);

  useEffect(() => { load(); }, [load]);

  // YP-93E1 : surbrillance de l'enregistrement visé (une seule fois, après chargement).
  const highlightDoneRef = useRef(false);
  useEffect(() => {
    if (highlightRecordId == null || highlightDoneRef.current || loading) return;
    if (!reports.some((r) => r.id === highlightRecordId)) return;
    highlightDoneRef.current = true;
    highlightRecordCard(highlightRecordId);
  }, [highlightRecordId, reports, loading]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports
      .filter((r) => {
        if (q && !`${r.content} ${r.author}`.toLowerCase().includes(q)) return false;
        if (filterFrom && r.report_date < filterFrom) return false;
        if (filterTo && r.report_date > filterTo) return false;
        if (filterType !== 'all' && r.type !== filterType) return false;
        return true;
      })
      .sort((a, b) => {
        const byDate = (b.report_date ?? '').localeCompare(a.report_date ?? '');
        if (byDate !== 0) return byDate;
        return (b.created_at ?? '').localeCompare(a.created_at ?? '');
      });
  }, [reports, search, filterFrom, filterTo, filterType]);

  const filtersActive = search.trim() || filterFrom || filterTo || filterType !== 'all';

  function resetFilters() {
    setSearch('');
    setFilterFrom('');
    setFilterTo('');
    setFilterType('all');
  }

  function openCreate() {
    setEditingId(null);
    setFormDate(todayISO());
    setFormType('information');
    setFormContent('');
    setFormImportant(false);
    setFormOpen(true);
  }

  function openEdit(r: BehaviorReportItem) {
    setEditingId(r.id);
    setFormDate(r.report_date);
    setFormType(r.type);
    setFormContent(r.content);
    setFormImportant(!!r.important_for_replacement);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
  }

  async function handleSave() {
    if (!formDate || !formContent.trim()) return;
    setSaving(true);
    try {
      const author = user ? `${user.firstname} ${user.lastname}` : '';
      let savedReport: BehaviorReportItem | undefined;
      if (editingId !== null) {
        savedReport = await behaviorReportsApi.update(editingId, {
          report_date: formDate,
          type: formType,
          content: formContent,
          important_for_replacement: formImportant,
        });
      } else {
        savedReport = await behaviorReportsApi.create({
          student_id: studentId,
          report_date: formDate,
          type: formType,
          content: formContent,
          author,
          important_for_replacement: formImportant,
          school_year_id: activeYearId ?? null,
        });
      }
      closeForm();
      // YP-93F2 : offre de notification UNIQUEMENT après confirmation serveur.
      // Aucun contenu du bilan n'est transmis — module + id + classe seulement.
      if (savedReport?.id) {
        setNotifyTarget({ record_id: savedReport.id, class_id: savedReport.class_id ?? null });
        setNotifyAction(editingId !== null ? 'updated' : 'created');
        setNotifyIntention(newNotifyIntention());
      }
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors de l\'enregistrement');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await behaviorReportsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    } finally {
      setDeleting(false);
    }
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // PDF : en-tête Yxoria (élève, classe, date d'impression) + cartes par bilan
  function printReports(items: BehaviorReportItem[]) {
    if (items.length === 0) return;
    const exportDate = new Date().toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const html = items.map((r) => {
      const typeCls = `pdf-type-${r.type in BEHAVIOR_TYPE_LABELS ? r.type : 'information'}`;
      const important = r.important_for_replacement ? '<span class="pdf-badge">Important pour le remplaçant</span>' : '';
      const mod = r.updated_at !== r.created_at ? ` · Modifié le ${escapeHtml(formatDateTimeFr(r.updated_at))}` : '';
      return `<div class="pdf-item"><div class="pdf-item-head"><span class="pdf-item-date">${escapeHtml(formatDateFr(r.report_date))}</span><span class="pdf-type ${typeCls}">${escapeHtml(BEHAVIOR_TYPE_LABELS[r.type] ?? r.type)}</span>${important}<span class="pdf-author">${escapeHtml(r.author || '—')}</span></div><div class="pdf-item-content">${escapeHtml(r.content)}</div><div class="pdf-author">Créé le ${escapeHtml(formatDateTimeFr(r.created_at))}${mod}</div></div>`;
    }).join('');

    const doc = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><title>Comportement — ${escapeHtml(studentName)} — ${exportDate}</title><style>${BEHAVIOR_PDF_CSS}</style></head><body><img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px"><div class="header"><h1>Comportement — ${escapeHtml(studentName)}</h1><div class="meta">Classe : ${escapeHtml(className || '—')} · Imprimé le ${exportDate} · ${items.length} bilan${items.length > 1 ? 's' : ''}</div></div>${html}${pdfPrintFooterHtml()}</body></html>`;

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(doc);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  const typeBadge = (t: BehaviorType) => (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${BEHAVIOR_TYPE_STYLES[t] ?? BEHAVIOR_TYPE_STYLES.information}`}>
      {BEHAVIOR_TYPE_LABELS[t] ?? t}
    </span>
  );

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-slate-300" /></div>;
  }

  return (
    <div className="space-y-5">
      {/* Barre d'actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={openCreate} className="btn btn-md btn-primary">
          <Plus className="h-4 w-4" />
          Nouveau bilan
        </button>
        {selectMode ? (
          <button onClick={exitSelectMode} className="btn btn-md btn-secondary">
            <X className="h-4 w-4" />
            Terminer
          </button>
        ) : (
          <button onClick={() => setSelectMode(true)} className="btn btn-md btn-secondary">
            <CheckSquare className="h-4 w-4" />
            Sélectionner
          </button>
        )}
        {selectMode && (
          <>
            <span className="text-sm font-medium text-slate-600">
              {selectedIds.size} bilan{selectedIds.size > 1 ? 's' : ''} sélectionné{selectedIds.size > 1 ? 's' : ''}
            </span>
            <button
              onClick={() => printReports(filtered.filter((r) => selectedIds.has(r.id)))}
              disabled={selectedIds.size === 0}
              className="btn btn-md btn-primary disabled:opacity-50"
            >
              <FileDown className="h-4 w-4" />
              Imprimer la sélection
            </button>
          </>
        )}
        {!selectMode && filtered.length > 0 && (
          <button onClick={() => printReports(filtered)} className="btn btn-md btn-secondary">
            <FileDown className="h-4 w-4" />
            Imprimer tous les bilans filtrés
          </button>
        )}
      </div>

      {/* YP-93F2 : notification volontaire des collègues après sauvegarde */}
      {notifyTarget && notifyIntention && (
        <NotifyColleaguesButton
          module="behavior"
          targets={[notifyTarget]}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTarget(null)}
        />
      )}

      {/* Filtres cumulables : texte, dates, type */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Recherche</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Contenu ou auteur..."
              className="input-base w-56 pl-9"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Du</label>
          <input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} className="input-base w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Au</label>
          <input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} className="input-base w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Type</label>
          <select value={filterType} onChange={(e) => setFilterType(e.target.value as 'all' | BehaviorType)} className="input-base w-40">
            <option value="all">Tous les types</option>
            {BEHAVIOR_TYPES.map((t) => (
              <option key={t} value={t}>{BEHAVIOR_TYPE_LABELS[t]}</option>
            ))}
          </select>
        </div>
        {filtersActive ? (
          <button onClick={resetFilters} className="mb-0.5 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
            <X className="h-4 w-4" /> Réinitialiser
          </button>
        ) : null}
      </div>

      {/* Formulaire création / édition */}
      {formOpen && (
        <div className="rounded-2xl border border-primary-200 bg-white p-5 shadow-sm">
          <h4 className="mb-4 font-semibold text-slate-900">
            {editingId !== null ? 'Modifier le bilan' : 'Nouveau bilan comportemental'}
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Date du bilan *</label>
              <input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} className="input-base" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Type *</label>
              <select value={formType} onChange={(e) => setFormType(e.target.value as BehaviorType)} className="input-base">
                {BEHAVIOR_TYPES.map((t) => (
                  <option key={t} value={t}>{BEHAVIOR_TYPE_LABELS[t]}</option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={formImportant} onChange={(e) => setFormImportant(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-primary-600" />
                Important pour le remplaçant
              </label>
            </div>
          </div>
          <div className="mt-4">
            <label className="mb-1 block text-xs font-medium text-slate-500">Contenu *</label>
            <textarea
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              rows={4}
              placeholder="Ex. : Très bonne participation. Aide spontanément ses camarades."
              className="input-base resize-y"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={closeForm} className="btn btn-md btn-secondary">Annuler</button>
            <button onClick={handleSave} disabled={saving || !formDate || !formContent.trim()} className="btn btn-md btn-primary disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editingId !== null ? 'Enregistrer' : 'Créer le bilan'}
            </button>
          </div>
        </div>
      )}

      {/* Liste des bilans (cartes, plus récent en premier) */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-12 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <CalendarDays className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm text-slate-400">
            {reports.length === 0
              ? 'Aucun bilan comportemental enregistré pour cet élève.'
              : 'Aucun bilan pour ces critères.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const selected = selectedIds.has(r.id);
            return (
              <div
                key={r.id}
                data-record-id={r.id}
                className={`rounded-2xl border bg-white p-4 shadow-sm transition ${selectMode && selected ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectMode && (
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelect(r.id)}
                        className="h-4 w-4 rounded border-slate-300 text-primary-600"
                      />
                    )}
                    <span className="font-semibold text-slate-900">{formatDateFr(r.report_date)}</span>
                    {typeBadge(r.type)}
                    {r.important_for_replacement ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                        <Megaphone className="h-3 w-3" />
                        Important pour le remplaçant
                      </span>
                    ) : null}
                  </div>
                  {!selectMode && (
                    <div className="flex items-center gap-1">
                      <button onClick={() => printReports([r])} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-50 hover:text-primary-600" title="Imprimer ce bilan">
                        <FileDown className="h-4 w-4" />
                      </button>
                      <button onClick={() => openEdit(r)} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-50 hover:text-primary-600" title="Modifier">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => setDeleteTarget(r)} className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" title="Supprimer">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{r.content}</p>
                <p className="mt-2 text-xs text-slate-400">
                  {r.author ? `Par ${r.author}` : ''}{r.updated_at !== r.created_at ? ` · Modifié le ${formatDateTimeFr(r.updated_at)}` : ''}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer ce bilan ?"
        message="Voulez-vous vraiment supprimer ce bilan comportemental ? Cette action est irréversible."
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
