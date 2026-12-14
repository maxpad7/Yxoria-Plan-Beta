import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, Pencil, Trash2, X, Loader2, FileText, FileDown, ArrowLeft } from 'lucide-react';
import { studentCapabilitiesApi, type StudentCapabilityReportItem } from '@/lib/api';
import { TRANSVERSAL_CAPABILITIES, CAPABILITY_PREDEFINED_TEXTS } from '@/lib/transversal-capabilities';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';
import { highlightRecordCard } from '@/lib/deep-link';

// YP-68 v2 : liste compacte des bilans, détail à la demande, filtre par semestre,
// titre facultatif, exports PDF (bilan / semestre / historique complet).
export default function CapacitesTab({
  studentId, schoolYearId, studentName, onError, highlightRecordId, studentClassId,
}: {
  studentId: number;
  schoolYearId: number | null;
  studentName: string;
  onError: (msg: string) => void;
  // YP-93E1 : enregistrement ciblé par une notification collaborative.
  highlightRecordId?: number | null;
  // YP-93F2 : classe réelle de l'élève (le bilan n'a pas de class_id propre —
  // le serveur dérive et revérifie la classe à partir de l'élève).
  studentClassId?: number | null;
}) {
  const [reports, setReports] = useState<StudentCapabilityReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [semesterFilter, setSemesterFilter] = useState<1 | 2 | 'all'>('all');
  const [formOpen, setFormOpen] = useState<{ id: number | null } | null>(null);
  const [semester, setSemester] = useState<1 | 2 | null>(null);
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [textPicker, setTextPicker] = useState<string | null>(null);
  const [awaitingChoice, setAwaitingChoice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [openReportId, setOpenReportId] = useState<number | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  // YP-93F2 : notification volontaire des collègues après sauvegarde confirmée.
  // Le bilan n'a pas de class_id direct : c'est la classe de l'élève qui compte
  // (le serveur la dérive et la revérifie — ne jamais en inventer une).
  const [notifyTarget, setNotifyTarget] = useState<{ record_id: number; class_id: number | null } | null>(null);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const list = await studentCapabilitiesApi.list({ student_id: studentId });
      setReports(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors du chargement des bilans');
    } finally {
      setLoading(false);
    }
  }, [studentId, onError]);

  useEffect(() => { loadReports(); }, [loadReports]);

  // YP-93E1 : ouverture directe du bilan visé en vue détail (une seule fois,
  // après chargement — la surbrillance signale la carte ouverte).
  const highlightDoneRef = useRef(false);
  useEffect(() => {
    if (highlightRecordId == null || highlightDoneRef.current || loading) return;
    const target = reports.find((r) => r.id === highlightRecordId);
    if (!target) return;
    highlightDoneRef.current = true;
    setOpenReportId(target.id);
  }, [highlightRecordId, reports, loading]);

  const fmtDate = (d: string) => {
    if (!d) return '—';
    try {
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return d;
      return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    } catch { return d; }
  };
  const fmtDateShort = (d: string) => {
    if (!d) return '—';
    try {
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return d;
      return dt.toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch { return d; }
  };

  const sorted = [...reports].sort((a, b) =>
    (b.report_date ?? '').localeCompare(a.report_date ?? '') || b.id - a.id);
  const filtered = semesterFilter === 'all' ? sorted : sorted.filter((r) => (r.semester === 2 ? 2 : 1) === semesterFilter);
  const openReport = openReportId !== null ? reports.find((r) => r.id === openReportId) ?? null : null;

  function openNewForm() {
    setSemester(semesterFilter === 'all' ? null : semesterFilter);
    setReportDate(new Date().toISOString().slice(0, 10));
    setTitle('');
    setAuthor('');
    setTexts({});
    setFormOpen({ id: null });
  }

  function openEditForm(r: StudentCapabilityReportItem) {
    setSemester(r.semester === 2 ? 2 : 1);
    setReportDate(r.report_date ?? '');
    setTitle(r.title ?? '');
    setAuthor(r.author ?? '');
    setTexts({
      communication: r.communication ?? '',
      collaboration: r.collaboration ?? '',
      creative_thinking: r.creative_thinking ?? '',
      reflective_approach: r.reflective_approach ?? '',
      learning_strategies: r.learning_strategies ?? '',
    });
    setFormOpen({ id: r.id });
  }

  async function handleSave() {
    if (semester === null) { onError('Veuillez choisir le semestre (Semestre 1 ou Semestre 2).'); return; }
    if (!reportDate) { onError('Veuillez indiquer la date du bilan.'); return; }
    setSaving(true);
    try {
      const body = {
        school_year_id: schoolYearId,
        student_id: studentId,
        semester,
        report_date: reportDate,
        title,
        author,
        communication: texts.communication ?? '',
        collaboration: texts.collaboration ?? '',
        creative_thinking: texts.creative_thinking ?? '',
        reflective_approach: texts.reflective_approach ?? '',
        learning_strategies: texts.learning_strategies ?? '',
      };
      if (formOpen?.id) {
        const saved = await studentCapabilitiesApi.update(formOpen.id, body);
        if (saved?.id) {
          setNotifyTarget({ record_id: saved.id, class_id: studentClassId ?? null });
          setNotifyAction('updated');
          setNotifyIntention(newNotifyIntention());
        }
      } else {
        const saved = await studentCapabilitiesApi.create(body);
        if (saved?.id) {
          setNotifyTarget({ record_id: saved.id, class_id: studentClassId ?? null });
          setNotifyAction('created');
          setNotifyIntention(newNotifyIntention());
        }
      }
      setFormOpen(null);
      await loadReports();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors de l\'enregistrement du bilan');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setSaving(true);
    try {
      await studentCapabilitiesApi.delete(id);
      setDeletingId(null);
      if (openReportId === id) setOpenReportId(null);
      await loadReports();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    } finally {
      setSaving(false);
    }
  }

  // Insertion d'un texte prédéfini : jamais d'effacement accidentel.
  function insertPredefined(capKey: string, text: string, mode: 'replace' | 'append') {
    setTexts((prev) => ({
      ...prev,
      [capKey]: mode === 'replace' ? text : [prev[capKey]?.trim(), text].filter(Boolean).join('\n'),
    }));
    setAwaitingChoice(null);
    setTextPicker(null);
  }

  function pickPredefined(capKey: string, text: string) {
    if ((texts[capKey] ?? '').trim() !== '') {
      setAwaitingChoice(text);
    } else {
      insertPredefined(capKey, text, 'replace');
    }
  }

  // ─── Export PDF (même moteur que le dossier élève) ─────────
  const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));

  function reportCardHtml(rep: StudentCapabilityReportItem) {
    const capRows = TRANSVERSAL_CAPABILITIES.map((cap) => `
      <div style="margin-top:10px;">
        <p style="font-weight:700;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.4px;">${esc(cap.label)}</p>
        <div class="block">${esc((rep as unknown as Record<string, string>)[cap.key] || '—')}</div>
      </div>`).join('');
    return `
      <div class="report-card">
        <p class="rep-meta"><span class="badge-sem">Semestre ${rep.semester === 2 ? 2 : 1}</span></p>
        <p class="rep-title">${esc(rep.title || 'Sans titre')}</p>
        <p class="rep-sub">${esc(fmtDate(rep.report_date))}${rep.author ? ` · ${esc(rep.author)}` : ''}</p>
        ${capRows}
      </div>`;
  }

  function exportReportsPdf(list: StudentCapabilityReportItem[]) {
    if (list.length === 0) {
      onError('Aucun bilan à exporter.');
      return;
    }
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>Capacités transversales - ${esc(studentName)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 32px; max-width: 800px; margin: 0 auto; line-height: 1.5; }
  .header { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 3px solid #2563eb; }
  .header h1 { font-size: 22px; color: #2563eb; margin-bottom: 4px; }
  .header .meta { font-size: 13px; color: #64748b; }
  .report-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px 20px; margin-bottom: 18px; page-break-inside: avoid; }
  .rep-meta { margin-bottom: 4px; }
  .badge-sem { display: inline-block; background: #eff6ff; border: 1px solid #bfdbfe; color: #1d4ed8; border-radius: 999px; padding: 1px 10px; font-size: 11px; font-weight: 700; }
  .rep-title { font-size: 16px; font-weight: 700; color: #1e293b; }
  .rep-sub { font-size: 12px; color: #64748b; margin-top: 2px; }
  .block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; margin-top: 4px; font-size: 12px; color: #334155; white-space: pre-wrap; text-align: justify; }
  @media print { body { padding: 16px; } .header { page-break-after: avoid; } ${PDF_PAGE_MARGIN_BOTTOM} }
  ${PDF_PRINT_FOOTER_CSS}
</style>
</head><body>
  <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:72px;height:72px;object-fit:contain;display:block;margin-bottom:12px">
  <div class="header">
    <h1>Capacités transversales — ${esc(studentName)}</h1>
    <div class="meta">${list.length === 1 ? '1 bilan' : `${list.length} bilans`} · Document généré le ${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
  </div>
  ${list.map(reportCardHtml).join('')}
  ${pdfPrintFooterHtml()}
</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
  }

  function handleExportChoice(choice: 'current' | 'sem1' | 'sem2' | 'all') {
    setExportModalOpen(false);
    if (choice === 'current') {
      if (openReport) exportReportsPdf([openReport]);
      else onError('Ouvrez d\'abord un bilan pour l\'exporter seul.');
    } else if (choice === 'all') {
      exportReportsPdf(sorted);
    } else {
      exportReportsPdf(sorted.filter((r) => (r.semester === 2 ? 2 : 1) === (choice === 'sem1' ? 1 : 2)));
    }
  }

  const pickerCap = TRANSVERSAL_CAPABILITIES.find((c) => c.key === textPicker) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">Capacités transversales</h3>
          <p className="text-sm text-slate-500">Bilans de rédaction libre — Communication, Collaboration, Pensée créatrice, Démarche réflexive, Stratégies d'apprentissage.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportModalOpen(true)} disabled={sorted.length === 0} className="btn btn-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <FileDown className="h-4 w-4" /> Exporter en PDF
          </button>
          <button onClick={openNewForm} className="btn btn-md btn-primary flex-shrink-0">
            <Plus className="h-4 w-4" /> Nouveau bilan
          </button>
        </div>
      </div>

      {/* YP-93F2 : notification volontaire des collègues après sauvegarde */}
      {notifyTarget && notifyIntention && (
        <NotifyColleaguesButton
          module="capability"
          targets={[notifyTarget]}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTarget(null)}
        />
      )}

      {/* Filtre par semestre (affichage uniquement) */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-slate-500">Filtrer :</span>
        {([['all', 'Tous les semestres'], [1, 'Semestre 1'], [2, 'Semestre 2']] as const).map(([value, label]) => (
          <button
            key={String(value)}
            type="button"
            onClick={() => { setSemesterFilter(value as 1 | 2 | 'all'); setOpenReportId(null); }}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              semesterFilter === value
                ? 'border-primary-500 bg-primary-50 text-primary-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-slate-300" /></div>
      ) : openReport ? (
        /* ─── Détail d'un bilan ─── */
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
            <div className="flex items-center gap-2">
              <button onClick={() => setOpenReportId(null)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-50">
                <ArrowLeft className="h-4 w-4" /> Retour à la liste
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => exportReportsPdf([openReport])} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50" title="Exporter ce bilan en PDF">
                <FileDown className="h-3.5 w-3.5" /> Exporter ce bilan en PDF
              </button>
              <button onClick={() => openEditForm(openReport)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-primary-600" title="Modifier">
                <Pencil className="h-4 w-4" />
              </button>
              <button onClick={() => setDeletingId(openReport.id)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-danger-50 hover:text-danger-500" title="Supprimer">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="px-5 py-4">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-700">Semestre {openReport.semester === 2 ? 2 : 1}</span>
              <span className="text-lg font-bold text-slate-900">{openReport.title || 'Sans titre'}</span>
            </div>
            <p className="mb-4 text-sm text-slate-500">{fmtDate(openReport.report_date)}{openReport.author ? ` · ${openReport.author}` : ''}</p>
            <div className="space-y-4">
              {TRANSVERSAL_CAPABILITIES.map((cap) => (
                <div key={cap.key}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{cap.label}</p>
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{(openReport as unknown as Record<string, string>)[cap.key] || '—'}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            {sorted.length === 0 ? 'Aucun bilan pour le moment' : 'Aucun bilan pour ce semestre'}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {sorted.length === 0 ? 'Créez un bilan pour rédiger les cinq capacités transversales.' : 'Choisissez un autre semestre ou créez un nouveau bilan.'}
          </p>
        </div>
      ) : (
        /* ─── Liste compacte ─── */
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {filtered.map((r) => (
            <button
              key={r.id}
              onClick={() => setOpenReportId(r.id)}
              className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700">Semestre {r.semester === 2 ? 2 : 1}</span>
                  <span className="text-sm font-medium text-slate-900">{fmtDateShort(r.report_date)}</span>
                </div>
                <p className="mt-0.5 truncate text-sm text-slate-500">{r.title || 'Sans titre'}</p>
              </div>
              <span className="flex-shrink-0 text-slate-300"><Pencil className="h-4 w-4" /></span>
            </button>
          ))}
        </div>
      )}

      {deletingId !== null && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setDeletingId(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-black/5">
            <h3 className="text-lg font-semibold text-slate-900">Supprimer ce bilan ?</h3>
            <p className="mt-2 text-sm text-slate-500">Cette action est définitive.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setDeletingId(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 transition hover:bg-slate-50">Annuler</button>
              <button onClick={() => handleDelete(deletingId)} disabled={saving} className="btn btn-md bg-danger-600 text-white hover:bg-danger-700 disabled:opacity-60">Supprimer</button>
            </div>
          </div>
        </div>
      )}

      {exportModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setExportModalOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Exporter en PDF</h3>
              <button onClick={() => setExportModalOpen(false)} className="text-slate-400 transition hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-2">
              {([
                ['current', 'Ce bilan uniquement', openReport === null],
                ['sem1', 'Semestre 1', false],
                ['sem2', 'Semestre 2', false],
                ['all', 'Tous les bilans', false],
              ] as const).map(([value, label, disabled]) => (
                <button
                  key={value}
                  onClick={() => handleExportChoice(value)}
                  disabled={disabled}
                  className={`flex w-full items-center gap-2 rounded-lg border px-4 py-2.5 text-sm transition ${
                    disabled
                      ? 'cursor-not-allowed border-slate-100 text-slate-300'
                      : 'border-slate-200 text-slate-700 hover:border-primary-300 hover:bg-primary-50/50'
                  }`}
                >
                  <FileDown className="h-4 w-4" /> {label}
                </button>
              ))}
              {openReport === null && <p className="text-xs text-slate-400">« Ce bilan uniquement » nécessite d'ouvrir un bilan dans la liste.</p>}
            </div>
          </div>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-[190] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={saving ? undefined : () => setFormOpen(null)} />
          <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">{formOpen.id ? 'Modifier le bilan' : 'Nouveau bilan'}</h2>
              <button onClick={() => setFormOpen(null)} className="text-slate-400 transition hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-5 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-600">Semestre *</label>
                  <div className="flex gap-2">
                    {[1, 2].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSemester(s as 1 | 2)}
                        className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                          semester === s ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Semestre {s}
                      </button>
                    ))}
                  </div>
                  {semester === null && <p className="text-xs text-danger-600">Choix obligatoire</p>}
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-600">Date du bilan *</label>
                  <input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} className="input-base w-full" />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-600">Titre du bilan</label>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Bilan intermédiaire, Point de situation…" className="input-base w-full" />
                  <p className="text-xs text-slate-400">Facultatif</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-600">Auteur</label>
                <input type="text" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Nom de l'enseignant·e" className="input-base w-full" />
              </div>

              {TRANSVERSAL_CAPABILITIES.map((cap) => (
                <div key={cap.key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-sm font-medium text-slate-600">{cap.label}</label>
                    <button
                      type="button"
                      onClick={() => { setAwaitingChoice(null); setTextPicker(cap.key); }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                    >
                      <FileText className="h-3.5 w-3.5" /> Textes prédéfinis
                    </button>
                  </div>
                  <textarea
                    value={texts[cap.key] ?? ''}
                    onChange={(e) => setTexts((prev) => ({ ...prev, [cap.key]: e.target.value }))}
                    rows={4}
                    placeholder="Rédaction libre..."
                    className="input-base w-full resize-y"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
              <button onClick={() => setFormOpen(null)} disabled={saving} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-60">Annuler</button>
              <button onClick={handleSave} disabled={saving} className="btn btn-md btn-primary disabled:opacity-60">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {formOpen.id ? 'Enregistrer' : 'Créer le bilan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {textPicker && pickerCap && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => { setTextPicker(null); setAwaitingChoice(null); }} />
          <div className="relative flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Textes prédéfinis — {pickerCap.label}</h2>
              <button onClick={() => { setTextPicker(null); setAwaitingChoice(null); }} className="text-slate-400 transition hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="overflow-y-auto px-6 py-5">
              {awaitingChoice ? (
                <div className="space-y-4">
                  <p className="text-sm text-slate-600">La zone «&nbsp;{pickerCap.label}&nbsp;» contient déjà du texte. Que souhaitez-vous faire ?</p>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                    <p className="whitespace-pre-wrap">{awaitingChoice}</p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button onClick={() => insertPredefined(pickerCap.key, awaitingChoice, 'replace')} className="btn btn-md btn-primary">
                      Remplacer le texte existant
                    </button>
                    <button onClick={() => insertPredefined(pickerCap.key, awaitingChoice, 'append')} className="btn btn-md border border-slate-200 text-slate-700 hover:bg-slate-50">
                      Ajouter à la suite du texte existant
                    </button>
                  </div>
                  <button onClick={() => setAwaitingChoice(null)} className="text-sm text-slate-500 underline transition hover:text-slate-700">
                    Choisir un autre texte
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {(CAPABILITY_PREDEFINED_TEXTS[pickerCap.key] ?? []).map((t) => (
                    <button
                      key={t.level}
                      onClick={() => pickPredefined(pickerCap.key, t.text)}
                      className="block w-full rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-primary-300 hover:bg-primary-50/40"
                    >
                      <span className="text-xs font-semibold text-primary-700">Niveau {t.level}</span>
                      <p className="mt-1 text-sm text-slate-600">{t.text}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
