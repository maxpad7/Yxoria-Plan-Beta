import { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, X, Loader2, FileText } from 'lucide-react';
import { studentCapabilitiesApi, type StudentCapabilityReportItem } from '@/lib/api';
import { TRANSVERSAL_CAPABILITIES, CAPABILITY_PREDEFINED_TEXTS } from '@/lib/transversal-capabilities';

// YP-68 : bilans des capacités transversales — rédaction libre par semestre,
// textes prédéfinis facultatifs, historique du plus récent au plus ancien.
export default function CapacitesTab({
  studentId, schoolYearId, onError,
}: {
  studentId: number;
  schoolYearId: number | null;
  onError: (msg: string) => void;
}) {
  const [reports, setReports] = useState<StudentCapabilityReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState<{ id: number | null } | null>(null);
  const [semester, setSemester] = useState<1 | 2 | null>(null);
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [author, setAuthor] = useState('');
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [textPicker, setTextPicker] = useState<string | null>(null);
  const [awaitingChoice, setAwaitingChoice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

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

  function openNewForm() {
    setSemester(null);
    setReportDate(new Date().toISOString().slice(0, 10));
    setAuthor('');
    setTexts({});
    setFormOpen({ id: null });
  }

  function openEditForm(r: StudentCapabilityReportItem) {
    setSemester(r.semester === 2 ? 2 : 1);
    setReportDate(r.report_date ?? '');
    setAuthor(r.author ?? '');
    setTexts({
      communication: r.communication ?? '',
      collaboration: r.collaboration ?? '',
      critical_thinking: r.critical_thinking ?? '',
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
        author,
        communication: texts.communication ?? '',
        collaboration: texts.collaboration ?? '',
        critical_thinking: texts.critical_thinking ?? '',
        reflective_approach: texts.reflective_approach ?? '',
        learning_strategies: texts.learning_strategies ?? '',
      };
      if (formOpen?.id) {
        await studentCapabilitiesApi.update(formOpen.id, body);
      } else {
        await studentCapabilitiesApi.create(body);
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

  const fmtDate = (d: string) => {
    if (!d) return '—';
    try {
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return d;
      return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    } catch { return d; }
  };

  const sorted = [...reports].sort((a, b) =>
    (b.report_date ?? '').localeCompare(a.report_date ?? '') || b.id - a.id);

  const pickerCap = TRANSVERSAL_CAPABILITIES.find((c) => c.key === textPicker) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">Capacités transversales</h3>
          <p className="text-sm text-slate-500">Bilans de rédaction libre — Communication, Collaboration, Pensée critique, Démarche réflexive, Stratégies d'apprentissage.</p>
        </div>
        <button onClick={openNewForm} className="btn btn-md btn-primary flex-shrink-0">
          <Plus className="h-4 w-4" /> Nouveau bilan
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-slate-300" /></div>
      ) : sorted.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-600">Aucun bilan pour le moment</p>
          <p className="mt-1 text-sm text-slate-400">Créez un bilan pour rédiger les cinq capacités transversales.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {sorted.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-700">Semestre {r.semester === 2 ? 2 : 1}</span>
                  <span className="font-medium text-slate-900">{fmtDate(r.report_date)}</span>
                  {r.author && <span className="text-slate-500">· {r.author}</span>}
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => openEditForm(r)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-primary-600" title="Modifier">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => setDeletingId(r.id)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-danger-50 hover:text-danger-500" title="Supprimer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="space-y-3 px-5 py-4">
                {TRANSVERSAL_CAPABILITIES.map((cap) => (
                  <div key={cap.key}>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{cap.label}</p>
                    <p className="whitespace-pre-wrap text-sm text-slate-700">{(r as unknown as Record<string, string>)[cap.key] || '—'}</p>
                  </div>
                ))}
              </div>
            </div>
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
                  <label className="block text-sm font-medium text-slate-600">Auteur</label>
                  <input type="text" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Nom de l'enseignant·e" className="input-base w-full" />
                </div>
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
                    <p className="whitespace-pre-wrap line-clamp-4">{awaitingChoice}</p>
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
