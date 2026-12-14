import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookHeart, CalendarDays, CheckSquare, FileDown, Pencil, Plus, Search, StickyNote, Trash2, X } from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import ConfirmDialog from '@/components/ConfirmDialog';
import { carnetApi, daySummariesApi, classesApi, type CarnetNoteItem, type DaySummaryItem, type ClassItem, type SharedClass } from '@/lib/api';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import { parseRecordId, DeepLinkBanner, highlightRecordCard, type DeepLinkStatus } from '@/lib/deep-link';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';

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

function formatDateFr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('fr-CH', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
}

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// YP-85B : PDF Carnet — mêmes styles de blocs que les autres exports Yxoria
const CARNET_PDF_CSS = `*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Poppins',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;padding:32px;max-width:800px;margin:0 auto}.header{border-bottom:2px solid #2563eb;padding-bottom:16px;margin-bottom:24px}.header h1{font-size:22px;color:#2563eb;margin-bottom:4px}.header .meta{font-size:13px;color:#64748b}.pdf-section{margin-bottom:28px}.pdf-section-title{font-size:15px;font-weight:700;color:#2563eb;margin-bottom:12px;padding-bottom:4px;border-bottom:1px solid #e2e8f0}.pdf-item{border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:10px;page-break-inside:avoid}.pdf-item-date{font-size:12px;font-weight:600;color:#475569;margin-bottom:6px}.pdf-item-content{font-size:13px;color:#334155;white-space:pre-wrap;line-height:1.6}.pdf-item-meta{font-size:10px;color:#94a3b8;margin-top:6px}.pdf-badge{display:inline-block;font-size:9px;font-weight:600;background:#dc2626;color:#fff;padding:1px 6px;border-radius:8px;margin-left:8px;vertical-align:middle}.pdf-class{display:inline-block;font-size:9px;font-weight:600;background:#2563eb;color:#fff;padding:1px 6px;border-radius:8px;margin-left:8px;vertical-align:middle}.pdf-empty{font-size:12px;color:#94a3b8;font-style:italic}${PDF_PAGE_MARGIN_BOTTOM}${PDF_PRINT_FOOTER_CSS}`;

// Filtres cumulables (YP-88C) : classe, type, période, auteur. La recherche
// texte existante reste un critère à part, au-dessus de la barre.
type ClassFilter = 'all' | 'personal' | number;
type TypeFilter = 'all' | 'notes' | 'summaries';
type AuthorFilter = 'all' | 'me';

const EMPTY_PDF_CSS_NOTE = 'Aucune note sélectionnée.';
const EMPTY_PDF_CSS_SUMMARY = 'Aucun résumé sélectionné.';

export default function CarnetPage() {
  const { user } = useAuth();
  const { activeYearId } = useSchoolYear();

  // YP-93E3 : deep-link notification → note rapide ou résumé de journée exacts.
  // Deux paramètres distincts (?note_id= / ?summary_id=) : identifiants indépendants.
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkConsumedRef = useRef(false);
  const [deepLinkStatus, setDeepLinkStatus] = useState<DeepLinkStatus>('ok');
  const deepLink = useMemo(() => ({
    note: parseRecordId(searchParams.get('note_id')),
    summary: parseRecordId(searchParams.get('summary_id')),
    classId: parseRecordId(searchParams.get('class_id')),
  }), [searchParams]);
  const deepLinkType = deepLink.note.id !== null ? 'note' : deepLink.summary.id !== null ? 'summary' : null;
  const deepLinkId = deepLinkType === 'note' ? deepLink.note.id : deepLinkType === 'summary' ? deepLink.summary.id : null;
  const deepLinkInvalid =
    (searchParams.get('note_id') !== null && deepLink.note.id === null) ||
    (searchParams.get('summary_id') !== null && deepLink.summary.id === null);

  // ─── Notes rapides ───
  const [notes, setNotes] = useState<CarnetNoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [newContent, setNewContent] = useState('');
  const [newImportant, setNewImportant] = useState(false);
  const [creating, setCreating] = useState(false);

  // YP-88C : formulaire « Note de classe »
  const [classFormOpen, setClassFormOpen] = useState(false);

  // YP-93F3 : notification volontaire des collègues après sauvegarde confirmée.
  // Modules serveur distincts carnet_note / carnet_summary (IDs indépendants).
  // Une note ou un résumé personnel (class_id null) n'est jamais notifiable :
  // le class_id vient TOUJOURS de la réponse de sauvegarde (changement de classe
  // géré, §17), jamais d'un état React périmé.
  const [notifyTarget, setNotifyTarget] = useState<{ module: 'carnet_note' | 'carnet_summary'; record_id: number; class_id: number | null } | null>(null);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');
  const [classFormContent, setClassFormContent] = useState('');
  const [classFormImportant, setClassFormImportant] = useState(false);
  const [classFormClassId, setClassFormClassId] = useState<number | ''>('');
  const [creatingClassNote, setCreatingClassNote] = useState(false);

  const [editId, setEditId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editImportant, setEditImportant] = useState(false);
  const [saving, setSaving] = useState(false);

  // ─── Résumés de journée ───
  const [summaries, setSummaries] = useState<DaySummaryItem[]>([]);
  const [summLoading, setSummLoading] = useState(true);
  const [summError, setSummError] = useState('');

  const [newDate, setNewDate] = useState(todayStr());
  const [newSummary, setNewSummary] = useState('');
  const [newSummaryClassId, setNewSummaryClassId] = useState<number | ''>('');
  const [creatingSummary, setCreatingSummary] = useState(false);

  const [editSummId, setEditSummId] = useState<number | null>(null);
  const [editSummContent, setEditSummContent] = useState('');
  const [savingSummary, setSavingSummary] = useState(false);

  // ─── ConfirmDialog (une suppression à la fois) ───
  const [deleteNoteTarget, setDeleteNoteTarget] = useState<CarnetNoteItem | null>(null);
  const [deleteSummTarget, setDeleteSummTarget] = useState<DaySummaryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ─── Classes visibles (propres + partagées 👥) pour sélecteurs et badges ───
  const [classes, setClasses] = useState<(ClassItem | SharedClass)[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await classesApi.list(activeYearId ?? undefined);
        if (!cancelled) setClasses(Array.isArray(data) ? data : []);
      } catch {
        if (!cancelled) setClasses([]);
      }
    })();
    return () => { cancelled = true; };
  }, [activeYearId]);

  const classNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of classes) map.set(c.id, c.name);
    return map;
  }, [classes]);

  // Permission d'écriture par classe : classes propres toujours ; classes
  // partagées selon le partage reçu (YP-88C, règle des autres modules).
  const canWriteClass = useCallback(
    (classId: number | null | undefined): boolean => {
      if (classId == null) return true; // personnel
      const cls = classes.find((c) => c.id === classId);
      if (!cls) return false;
      if ('shared' in cls && cls.shared) return cls.share_permission === 'write';
      return cls.user_id === user?.id;
    },
    [classes, user?.id],
  );

  const writableClassIds = useMemo(
    () => new Set(classes.filter((c) => canWriteClass(c.id)).map((c) => c.id)),
    [classes, canWriteClass],
  );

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

  const loadSummaries = useCallback(async () => {
    try {
      setSummLoading(true);
      setSummError('');
      const data = await daySummariesApi.list();
      setSummaries(Array.isArray(data) ? data : []);
    } catch {
      setSummError('Impossible de charger les résumés de journée.');
    } finally {
      setSummLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
    loadSummaries();
  }, [loadNotes, loadSummaries]);

  // YP-93E3 : effet deep-link unique — attends la fin réelle des deux chargements
  // (pas de délai fixe), neutralise temporairement les filtres locaux qui
  // masqueraient la cible (états non persistés : aucune préférence effacée),
  // puis vérifie la présence de l'enregistrement dans la charge servie par le
  // serveur (les données personnelles class_id=null n'y figurent jamais pour
  // un autre enseignant — aucune autorisation par l'URL).
  useEffect(() => {
    if (deepLinkConsumedRef.current) return;
    if (deepLinkInvalid) {
      deepLinkConsumedRef.current = true;
      setDeepLinkStatus('invalid');
      setSearchParams({}, { replace: true });
      return;
    }
    if (deepLinkType === null) return;
    if (loading || summLoading) return;
    deepLinkConsumedRef.current = true;
    // Neutralisation temporaire des filtres : la cible doit être visible.
    if (deepLink.classId.id !== null) setFilterClass(deepLink.classId.id);
    setFilterType(deepLinkType === 'note' ? 'notes' : 'summaries');
    setFilterDateFrom('');
    setFilterDateTo('');
    setFilterAuthor('all');
    setSearch('');
    const targetId = deepLinkId as number;
    const present = deepLinkType === 'note'
      ? notes.some((n) => n.id === targetId && n.class_id !== null)
      : summaries.some((s) => s.id === targetId && s.class_id !== null);
    if (present) {
      setDeepLinkStatus('ok');
      highlightRecordCard(targetId, deepLinkType === 'note' ? '[data-record-type="note"] ' : '[data-record-type="summary"] ');
    } else {
      setDeepLinkStatus('missing');
    }
    setSearchParams({}, { replace: true });
  }, [deepLink, deepLinkInvalid, deepLinkType, deepLinkId, loading, summLoading, notes, summaries, setSearchParams]);

  useRefreshOnFocus(() => {
    loadNotes();
    loadSummaries();
  });

  async function handleCreate() {
    const content = newContent.trim();
    if (!content || creating) return;
    try {
      setCreating(true);
      // Saisie rapide = note personnelle (class_id omis)
      await carnetApi.create({ content, important_for_replacement: newImportant });
      setNewContent('');
      setNewImportant(false);
      await loadNotes();
    } catch {
      setError("Impossible d'enregistrer la note.");
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateClassNote() {
    const content = classFormContent.trim();
    if (!content || creatingClassNote) return;
    try {
      setCreatingClassNote(true);
      const saved = await carnetApi.create({
        content,
        important_for_replacement: classFormImportant,
        class_id: classFormClassId === '' ? null : classFormClassId,
      });
      setClassFormContent('');
      setClassFormImportant(false);
      setClassFormClassId('');
      setClassFormOpen(false);
      if (saved?.id) {
        setNotifyTarget({ module: 'carnet_note', record_id: saved.id, class_id: saved.class_id ?? null });
        setNotifyAction('created');
        setNotifyIntention(newNotifyIntention());
      }
      await loadNotes();
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(message || "Impossible d'enregistrer la note.");
    } finally {
      setCreatingClassNote(false);
    }
  }

  function startEdit(note: CarnetNoteItem) {
    setEditId(note.id);
    setEditContent(note.content);
    setEditImportant(note.important_for_replacement ?? false);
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
      const saved = await carnetApi.update(editId, { content, important_for_replacement: editImportant });
      // YP-93F3 : la classe notifiée est celle réellement enregistrée ;
      // une note devenue personnelle (class_id null) n'affiche pas le bouton.
      if (saved?.id) {
        setNotifyTarget({ module: 'carnet_note', record_id: saved.id, class_id: saved.class_id ?? null });
        setNotifyAction('updated');
        setNotifyIntention(newNotifyIntention());
      }
      cancelEdit();
      await loadNotes();
    } catch {
      setError("Impossible d'enregistrer la note.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteNote() {
    if (!deleteNoteTarget || deleting) return;
    try {
      setDeleting(true);
      await carnetApi.delete(deleteNoteTarget.id);
      setDeleteNoteTarget(null);
      if (editId === deleteNoteTarget.id) cancelEdit();
      await loadNotes();
    } catch {
      setError('Impossible de supprimer la note.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleCreateSummary() {
    const content = newSummary.trim();
    if (!content || !newDate || creatingSummary) return;
    try {
      setCreatingSummary(true);
      setSummError('');
      const saved = await daySummariesApi.create({
        summary_date: newDate,
        content,
        class_id: newSummaryClassId === '' ? null : newSummaryClassId,
      });
      setNewSummary('');
      if (saved?.id) {
        setNotifyTarget({ module: 'carnet_summary', record_id: saved.id, class_id: saved.class_id ?? null });
        setNotifyAction('created');
        setNotifyIntention(newNotifyIntention());
      }
      await loadSummaries();
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setSummError(
        message.includes('existe déjà')
          ? 'Un résumé existe déjà pour cette date et cette classe. Modifiez-le depuis la liste.'
          : (message || "Impossible d'enregistrer le résumé."),
      );
    } finally {
      setCreatingSummary(false);
    }
  }

  function startEditSummary(summary: DaySummaryItem) {
    setEditSummId(summary.id);
    setEditSummContent(summary.content);
  }

  function cancelEditSummary() {
    setEditSummId(null);
    setEditSummContent('');
  }

  async function handleSaveEditSummary() {
    if (editSummId === null || savingSummary) return;
    const content = editSummContent.trim();
    if (!content) return;
    try {
      setSavingSummary(true);
      setSummError('');
      const saved = await daySummariesApi.update(editSummId, { content });
      if (saved?.id) {
        setNotifyTarget({ module: 'carnet_summary', record_id: saved.id, class_id: saved.class_id ?? null });
        setNotifyAction('updated');
        setNotifyIntention(newNotifyIntention());
      }
      cancelEditSummary();
      await loadSummaries();
    } catch {
      setSummError("Impossible d'enregistrer le résumé.");
    } finally {
      setSavingSummary(false);
    }
  }

  async function handleConfirmDeleteSummary() {
    if (!deleteSummTarget || deleting) return;
    try {
      setDeleting(true);
      await daySummariesApi.delete(deleteSummTarget.id);
      setDeleteSummTarget(null);
      if (editSummId === deleteSummTarget.id) cancelEditSummary();
      await loadSummaries();
    } catch {
      setSummError('Impossible de supprimer le résumé.');
    } finally {
      setDeleting(false);
    }
  }

  const normalized = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

  // ─── Filtres YP-88C : classe, type, dates, auteur ───
  const [filterClass, setFilterClass] = useState<ClassFilter>('all');
  const [filterType, setFilterType] = useState<TypeFilter>('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterAuthor, setFilterAuthor] = useState<AuthorFilter>('all');

  const filtersActive =
    filterClass !== 'all' || filterType !== 'all' || filterDateFrom !== '' || filterDateTo !== '' || filterAuthor !== 'all';

  function resetFilters() {
    setFilterClass('all');
    setFilterType('all');
    setFilterDateFrom('');
    setFilterDateTo('');
    setFilterAuthor('all');
  }

  const filterClassOk = (classId: number | null) => {
    if (filterClass === 'all') return true;
    if (filterClass === 'personal') return classId === null;
    return classId === filterClass;
  };
  const filterAuthorOk = (userId: number) => (filterAuthor === 'me' ? userId === user?.id : true);
  const filterDateOk = (dateStr: string) => {
    // Notes : date de création (AAAA-MM-JJ) ; résumés : date du résumé
    const d = dateStr.slice(0, 10);
    if (filterDateFrom && d < filterDateFrom) return false;
    if (filterDateTo && d > filterDateTo) return false;
    return true;
  };

  // ─── Mode sélection + export PDF (YP-85B) ───
  const [selectMode, setSelectMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<number>>(new Set());
  const [selectedSummaryIds, setSelectedSummaryIds] = useState<Set<number>>(new Set());

  const selectedCount = selectedNoteIds.size + selectedSummaryIds.size;

  function toggleNoteSelection(id: number) {
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSummarySelection(id: number) {
    setSelectedSummaryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedNoteIds(new Set());
    setSelectedSummaryIds(new Set());
  }

  const filteredNotes = useMemo(() => {
    const q = normalized(search.trim());
    return notes.filter((n) => {
      if (q && !normalized(n.content).includes(q)) return false;
      if (!filterClassOk(n.class_id)) return false;
      if (filterType === 'summaries') return false;
      if (!filterAuthorOk(n.user_id)) return false;
      return filterDateOk(n.created_at);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, search, filterClass, filterType, filterDateFrom, filterDateTo, filterAuthor, user?.id, filterClassOk, filterAuthorOk, filterDateOk]);

  const filteredSummaries = useMemo(() => {
    const q = normalized(search.trim());
    return summaries.filter((s) => {
      if (q && !normalized(s.content).includes(q)) return false;
      if (!filterClassOk(s.class_id)) return false;
      if (filterType === 'notes') return false;
      if (!filterAuthorOk(s.user_id)) return false;
      return filterDateOk(s.summary_date);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaries, search, filterClass, filterType, filterDateFrom, filterDateTo, filterAuthor, user?.id, filterClassOk, filterAuthorOk, filterDateOk]);

  const searchActive = search.trim().length > 0;

  function exportCarnetPdf() {
    if (selectedCount === 0) return;
    // Ordre affiché à l'écran conservé (listes filtrées, tris existants inchangés)
    const pickedSummaries = filteredSummaries.filter((s) => selectedSummaryIds.has(s.id));
    const pickedNotes = filteredNotes.filter((n) => selectedNoteIds.has(n.id));

    const classBadge = (classId: number | null) => {
      if (classId === null) return '';
      const name = classNameById.get(classId);
      if (!name) return '';
      const shared = classes.find((c) => c.id === classId && 'shared' in c);
      return `<span class="pdf-class">${shared ? '👥 ' : ''}${escapeHtml(name)}</span>`;
    };

    const summariesHtml = pickedSummaries.length === 0
      ? `<p class="pdf-empty">${EMPTY_PDF_CSS_SUMMARY}</p>`
      : pickedSummaries.map((s) => {
          const mod = s.updated_at !== s.created_at ? ` · Modifié le ${escapeHtml(formatDateTimeFr(s.updated_at))}` : '';
          return `<div class="pdf-item"><div class="pdf-item-date">${escapeHtml(formatDateFr(s.summary_date))}${classBadge(s.class_id)}</div><div class="pdf-item-content">${escapeHtml(s.content)}</div><div class="pdf-item-meta">Créé le ${escapeHtml(formatDateTimeFr(s.created_at))}${mod}</div></div>`;
        }).join('');

    const notesHtml = pickedNotes.length === 0
      ? `<p class="pdf-empty">${EMPTY_PDF_CSS_NOTE}</p>`
      : pickedNotes.map((n) => {
          const badge = n.important_for_replacement ? '<span class="pdf-badge">Important pour le remplaçant</span>' : '';
          const mod = n.updated_at !== n.created_at ? ` · Modifiée le ${escapeHtml(formatDateTimeFr(n.updated_at))}` : '';
          return `<div class="pdf-item"><div class="pdf-item-content">${escapeHtml(n.content)}${classBadge(n.class_id)}${badge}</div><div class="pdf-item-meta">Créée le ${escapeHtml(formatDateTimeFr(n.created_at))}${mod}</div></div>`;
        }).join('');

    const exportDate = new Date().toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><title>Carnet - ${exportDate}</title><style>${CARNET_PDF_CSS}</style></head><body><img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px"><div class="header"><h1>Carnet</h1><div class="meta">Exporté le ${exportDate}</div></div><div class="pdf-section"><div class="pdf-section-title">Résumés de journée</div>${summariesHtml}</div><div class="pdf-section"><div class="pdf-section-title">Notes rapides</div>${notesHtml}</div>${pdfPrintFooterHtml()}</body></html>`;

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  const deleteTarget = deleteNoteTarget ?? deleteSummTarget;
  const confirmTitle = deleteSummTarget ? 'Supprimer ce résumé ?' : 'Supprimer cette note ?';
  const confirmMessage = deleteSummTarget
    ? 'Voulez-vous vraiment supprimer ce résumé de journée ?'
    : 'Voulez-vous vraiment supprimer cette note ?';

  const classBadgeOnCard = (classId: number | null) => {
    if (classId === null) return null;
    const name = classNameById.get(classId);
    if (!name) return null;
    const shared = classes.find((c) => c.id === classId && 'shared' in c);
    return (
      <span className="inline-flex items-center rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700">
        {shared ? '👥 ' : ''}{name}
      </span>
    );
  };

  return (
    <AppLayout
      title="Carnet"
      subtitle="Notes rapides et traces de vos journées"
      actions={
        <>
          <button
            onClick={() => document.getElementById('carnet-new-input')?.focus()}
            className="btn btn-md btn-primary"
          >
            <Plus className="h-4 w-4" />
            Nouvelle note
          </button>
          <button
            onClick={() => setClassFormOpen((v) => !v)}
            className="btn btn-md btn-secondary"
          >
            <Plus className="h-4 w-4" />
            Note de classe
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
                {selectedCount} élément{selectedCount > 1 ? 's' : ''} sélectionné{selectedCount > 1 ? 's' : ''}
              </span>
              <button
                onClick={exportCarnetPdf}
                disabled={selectedCount === 0}
                className="btn btn-md btn-primary disabled:opacity-50"
              >
                <FileDown className="h-4 w-4" />
                Exporter PDF
              </button>
            </>
          )}
        </>
      }
    >
      <DeepLinkBanner status={deepLinkStatus} />
      <div className="relative mb-2 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher dans les notes et les résumés..."
          className="input-base pl-9"
        />
      </div>

      {/* Barre de filtres YP-88C — classe, type, période, auteur */}
      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Classe</label>
          <select
            value={filterClass === 'all' ? 'all' : filterClass === 'personal' ? 'personal' : String(filterClass)}
            onChange={(e) => {
              const v = e.target.value;
              setFilterClass(v === 'all' ? 'all' : v === 'personal' ? 'personal' : parseInt(v, 10));
            }}
            className="input-base w-44"
          >
            <option value="all">Toutes les classes</option>
            <option value="personal">Personnel</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{'shared' in c && c.shared ? '👥 ' : ''}{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Type</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as TypeFilter)}
            className="input-base w-48"
          >
            <option value="all">Tous</option>
            <option value="notes">Notes rapides</option>
            <option value="summaries">Résumés de journée</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Date de début</label>
          <input type="date" value={filterDateFrom} onChange={(e) => setFilterDateFrom(e.target.value)} className="input-base w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Date de fin</label>
          <input type="date" value={filterDateTo} onChange={(e) => setFilterDateTo(e.target.value)} className="input-base w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Auteur</label>
          <select
            value={filterAuthor}
            onChange={(e) => setFilterAuthor(e.target.value as AuthorFilter)}
            className="input-base w-32"
          >
            <option value="all">Tous</option>
            <option value="me">Moi</option>
          </select>
        </div>
        {filtersActive && (
          <button
            onClick={resetFilters}
            className="mb-0.5 flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
            Réinitialiser
          </button>
        )}
      </div>

      {/* YP-93F3 : notification volontaire des collègues après sauvegarde */}
      {notifyTarget && notifyIntention && (
        <NotifyColleaguesButton
          module={notifyTarget.module}
          targets={[{ record_id: notifyTarget.record_id, class_id: notifyTarget.class_id }]}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTarget(null)}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
        {/* ═══ Section 1 : Notes rapides (colonne droite sur grand écran) ═══ */}
        <section className="space-y-4 lg:order-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <StickyNote className="h-5 w-5 text-primary-500" />
            Notes rapides
          </h2>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <textarea
              id="carnet-new-input"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Écrire une nouvelle note..."
              rows={3}
              className="input-base resize-y"
            />
            <label className="mt-2 flex items-center gap-2 text-sm text-danger-700">
              <input
                type="checkbox"
                checked={newImportant}
                onChange={(e) => setNewImportant(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-danger-600 focus:ring-danger-400"
              />
              Important pour le remplaçant
            </label>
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

          {/* YP-88C : formulaire « Note de classe » */}
          {classFormOpen && (
            <div className="rounded-2xl border border-primary-200 bg-primary-50/40 p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Nouvelle note de classe</h3>
                <button
                  onClick={() => setClassFormOpen(false)}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-white hover:text-slate-600"
                  title="Fermer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Classe</label>
                  <select
                    value={classFormClassId === '' ? '' : String(classFormClassId)}
                    onChange={(e) => setClassFormClassId(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    className="input-base w-full"
                  >
                    <option value="">— Choisir une classe —</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id} disabled={!writableClassIds.has(c.id)}>
                        {'shared' in c && c.shared ? '👥 ' : ''}{c.name}{!writableClassIds.has(c.id) ? ' (lecture seule)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Note</label>
                  <textarea
                    value={classFormContent}
                    onChange={(e) => setClassFormContent(e.target.value)}
                    placeholder="Écrire une note pour la classe..."
                    rows={3}
                    className="input-base w-full resize-y"
                  />
                </div>
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm text-danger-700">
                <input
                  type="checkbox"
                  checked={classFormImportant}
                  onChange={(e) => setClassFormImportant(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-danger-600 focus:ring-danger-400"
                />
                Important pour le remplaçant
              </label>
              <div className="mt-3 flex items-center justify-end gap-3">
                {classFormContent.trim() && (
                  <button
                    onClick={() => { setClassFormContent(''); setClassFormImportant(false); }}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    Annuler
                  </button>
                )}
                <button
                  onClick={handleCreateClassNote}
                  disabled={!classFormContent.trim() || classFormClassId === '' || creatingClassNote}
                  className="btn btn-md btn-primary disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {creatingClassNote ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">{error}</div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-400">
              <StickyNote className="h-8 w-8 animate-pulse" />
              <p className="text-sm">Chargement...</p>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-slate-400">
              <BookHeart className="h-10 w-10" />
              <p className="text-sm font-medium">
                {searchActive || filtersActive ? 'Aucune note trouvée.' : 'Aucune note pour le moment'}
              </p>
              {!searchActive && !filtersActive && <p className="text-xs">Écrivez votre première note ci-dessus.</p>}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotes.map((note) => {
                const isEditing = editId === note.id;
                const isSelected = selectedNoteIds.has(note.id);
                const canEdit = canWriteClass(note.class_id) || note.user_id === user?.id;
                return (
                  <div
                    key={note.id}
                    data-record-id={note.id}
                    data-record-type="note"
                    className={`group rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md ${selectMode && isSelected ? 'border-primary-300 ring-1 ring-primary-200' : 'border-slate-200'}`}
                  >
                    {selectMode && (
                      <label className="mb-2 flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleNoteSelection(note.id)}
                          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                        />
                        <span className="text-xs font-medium text-slate-500">Sélectionner pour l'export</span>
                      </label>
                    )}
                    {isEditing ? (
                      <div className="space-y-3">
                        <textarea
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          rows={4}
                          autoFocus
                          className="input-base resize-y"
                        />
                        <label className="flex items-center gap-2 text-sm text-danger-700">
                          <input
                            type="checkbox"
                            checked={editImportant}
                            onChange={(e) => setEditImportant(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-danger-600 focus:ring-danger-400"
                          />
                          Important pour le remplaçant
                        </label>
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
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            {classBadgeOnCard(note.class_id)}
                            <span>Créée le {formatDateTimeFr(note.created_at)}</span>
                            {note.updated_at !== note.created_at && (
                              <span> · Modifiée le {formatDateTimeFr(note.updated_at)}</span>
                            )}
                          </div>
                          {canEdit && (
                            <div className="flex items-center gap-1 opacity-60 transition group-hover:opacity-100">
                              <button
                                onClick={() => startEdit(note)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-primary-50 hover:text-primary-600"
                                title="Modifier"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setDeleteNoteTarget(note)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-danger-50 hover:text-danger-600"
                                title="Supprimer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ═══ Section 2 : Résumés de journée (colonne gauche sur grand écran) ═══ */}
        <section className="space-y-4 lg:order-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <CalendarDays className="h-5 w-5 text-primary-500" />
            Résumés de journée
          </h2>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,12rem)_1fr]">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Date</label>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="input-base w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Classe</label>
                <select
                  value={newSummaryClassId === '' ? '' : String(newSummaryClassId)}
                  onChange={(e) => setNewSummaryClassId(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                  className="input-base w-full"
                >
                  <option value="">Personnel</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id} disabled={!writableClassIds.has(c.id)}>
                      {'shared' in c && c.shared ? '👥 ' : ''}{c.name}{!writableClassIds.has(c.id) ? ' (lecture seule)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Résumé</label>
                <textarea
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  placeholder="Décrire la journée..."
                  rows={3}
                  className="input-base w-full resize-y"
                />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-end">
              <button
                onClick={handleCreateSummary}
                disabled={!newDate || !newSummary.trim() || creatingSummary}
                className="btn btn-md btn-primary disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {creatingSummary ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </div>

          {summError && (
            <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">{summError}</div>
          )}

          {summLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-400">
              <CalendarDays className="h-8 w-8 animate-pulse" />
              <p className="text-sm">Chargement...</p>
            </div>
          ) : filteredSummaries.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-slate-400">
              <CalendarDays className="h-10 w-10" />
              <p className="text-sm font-medium">{searchActive || filtersActive ? 'Aucun résumé trouvé.' : 'Aucun résumé de journée pour le moment'}</p>
              {!searchActive && !filtersActive && <p className="text-xs">Choisissez une date et racontez votre journée ci-dessus.</p>}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSummaries.map((summary) => {
                const isEditing = editSummId === summary.id;
                const isSelected = selectedSummaryIds.has(summary.id);
                const canEdit = canWriteClass(summary.class_id) || summary.user_id === user?.id;
                return (
                  <div
                    key={summary.id}
                    data-record-id={summary.id}
                    data-record-type="summary"
                    className={`group rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md ${selectMode && isSelected ? 'border-primary-300 ring-1 ring-primary-200' : 'border-slate-200'}`}
                  >
                    {selectMode && (
                      <label className="mb-2 flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSummarySelection(summary.id)}
                          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                        />
                        <span className="text-xs font-medium text-slate-500">Sélectionner pour l'export</span>
                      </label>
                    )}
                    {isEditing ? (
                      <div className="space-y-3">
                        <textarea
                          value={editSummContent}
                          onChange={(e) => setEditSummContent(e.target.value)}
                          rows={4}
                          autoFocus
                          className="input-base resize-y"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={cancelEditSummary}
                            disabled={savingSummary}
                            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            <X className="h-4 w-4" />
                            Annuler
                          </button>
                          <button
                            onClick={handleSaveEditSummary}
                            disabled={!editSummContent.trim() || savingSummary}
                            className="btn btn-md btn-primary disabled:opacity-50"
                          >
                            {savingSummary ? 'Enregistrement...' : 'Enregistrer'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold capitalize text-primary-700">{formatDateFr(summary.summary_date)}</p>
                          {classBadgeOnCard(summary.class_id)}
                        </div>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
                          {summary.content}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="text-xs text-slate-400">
                            <span>Créé le {formatDateTimeFr(summary.created_at)}</span>
                            {summary.updated_at !== summary.created_at && (
                              <span> · Modifié le {formatDateTimeFr(summary.updated_at)}</span>
                            )}
                          </div>
                          {canEdit && (
                            <div className="flex items-center gap-1 opacity-60 transition group-hover:opacity-100">
                              <button
                                onClick={() => startEditSummary(summary)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-primary-50 hover:text-primary-600"
                                title="Modifier"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setDeleteSummTarget(summary)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-danger-50 hover:text-danger-600"
                                title="Supprimer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={confirmTitle}
        message={confirmMessage}
        busy={deleting}
        onConfirm={deleteSummTarget ? handleConfirmDeleteSummary : handleConfirmDeleteNote}
        onCancel={() => {
          setDeleteNoteTarget(null);
          setDeleteSummTarget(null);
        }}
      />
    </AppLayout>
  );
}
