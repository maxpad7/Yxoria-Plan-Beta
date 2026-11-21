import { useState, useEffect, useMemo } from 'react';
import { X, Loader2, FileDown, RotateCcw } from 'lucide-react';
import {
  type StudentItem, type StudentContactItem, studentContactsApi,
} from '@/lib/api';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';

// YP-30 — Liste de classe avec choix des colonnes. Export dédié, indépendant des autres PDF.

const PREFS_KEY = 'yxoria_classlist_prefs';

interface ColumnDef {
  key: string;
  label: string;
  weight: number;
  group: 'identite' | 'coordonnees' | 'sante' | 'divers';
  get: (s: StudentItem, contact: StudentContactItem | undefined) => string;
}

const GROUP_LABELS: Record<ColumnDef['group'], string> = {
  identite: 'Identité',
  coordonnees: 'Coordonnées',
  sante: 'Santé et sport',
  divers: 'Divers',
};

function computeAge(birthdate: string): string {
  if (!birthdate) return '';
  const d = new Date(birthdate + 'T00:00:00');
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age >= 0 && age < 30 ? String(age) : '';
}

const COLUMNS: ColumnDef[] = [
  { key: 'firstname', label: 'Prénom', weight: 1, group: 'identite', get: (s) => s.firstname },
  { key: 'lastname', label: 'Nom', weight: 1, group: 'identite', get: (s) => s.lastname },
  { key: 'gender', label: 'Sexe', weight: 0.6, group: 'identite', get: (s) => (s.gender === 'M' ? 'M' : s.gender === 'F' ? 'F' : s.gender && s.gender !== 'X' ? s.gender : s.gender === 'X' ? 'Autre' : '') },
  { key: 'birthdate', label: 'Date de naissance', weight: 1.2, group: 'identite', get: (s) => s.birthdate || '' },
  { key: 'age', label: 'Âge', weight: 0.5, group: 'identite', get: (s) => computeAge(s.birthdate) },
  { key: 'phone', label: 'Téléphone (parent)', weight: 1.3, group: 'coordonnees', get: (_s, c) => c?.phone_private || c?.phone_work || '' },
  { key: 'email_student', label: 'Email (élève)', weight: 1.6, group: 'coordonnees', get: (s) => s.email || '' },
  { key: 'email_parent', label: 'Email (parent)', weight: 1.6, group: 'coordonnees', get: (_s, c) => c?.email_private || c?.email_work || '' },
  { key: 'address', label: 'Adresse', weight: 2, group: 'coordonnees', get: (s) => [s.street, s.street_number].filter(Boolean).join(' ') },
  { key: 'npa', label: 'NPA', weight: 0.7, group: 'coordonnees', get: (s) => s.npa },
  { key: 'commune', label: 'Commune', weight: 1.1, group: 'coordonnees', get: (s) => s.commune },
  { key: 'residence_country', label: 'Pays', weight: 0.9, group: 'coordonnees', get: (s) => s.residence_country },
  { key: 'allergies', label: 'Allergies', weight: 1.8, group: 'sante', get: (s) => s.allergies || '' },
  { key: 'medical_history', label: 'Antécédents médicaux', weight: 1.8, group: 'sante', get: (s) => s.medical_history || '' },
  { key: 'special_diet', label: 'Régime spécial', weight: 1.5, group: 'sante', get: (s) => s.special_diet || '' },
  { key: 'shoe_size', label: 'Pointure', weight: 0.7, group: 'sante', get: (s) => s.shoe_size || '' },
  { key: 'swimming_level', label: 'Niveau natation', weight: 1.1, group: 'sante', get: (s) => s.swimming_level || '' },
  { key: 'ski_level', label: 'Niveau ski', weight: 1.1, group: 'sante', get: (s) => s.ski_level || '' },
  { key: 'laterality', label: 'Latéralité', weight: 0.9, group: 'sante', get: (s) => s.laterality || '' },
  { key: 'avs_number', label: 'N° AVS', weight: 1.3, group: 'divers', get: (s) => s.avs_number },
  { key: 'native_language', label: 'Langue maternelle', weight: 1.2, group: 'divers', get: (s) => s.native_language },
  { key: 'spoken_language', label: 'Langue parlée', weight: 1.2, group: 'divers', get: (s) => s.spoken_language },
  { key: 'religion', label: 'Religion', weight: 1, group: 'divers', get: (s) => s.religion },
  { key: 'nationality', label: 'Nationalité', weight: 1.1, group: 'divers', get: (s) => s.nationality },
];

const DEFAULT_SELECTED = ['firstname', 'lastname'];
const GROUP_ORDER: ColumnDef['group'][] = ['identite', 'coordonnees', 'sante', 'divers'];

interface SavedPrefs {
  selected: string[];
  orientation: 'portrait' | 'paysage';
}

function loadPrefs(): SavedPrefs | null {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedPrefs;
    if (!Array.isArray(parsed.selected)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function savePrefs(prefs: SavedPrefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}

function esc(v: string): string {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function fmtDateFr(v: string): string {
  if (!v) return '';
  const d = new Date(v + 'T00:00:00');
  if (isNaN(d.getTime())) return v;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export default function ClassListModal({
  className, students, schoolYearId, onClose, onError,
}: {
  className: string;
  students: StudentItem[];
  schoolYearId: number | null;
  onClose: () => void;
  onError: (msg: string) => void;
}) {
  const saved = useMemo(() => loadPrefs(), []);
  const validSaved = saved
    ? saved.selected.filter((k) => COLUMNS.some((c) => c.key === k))
    : null;

  const [selected, setSelected] = useState<string[]>(
    validSaved && validSaved.length > 0 ? validSaved : DEFAULT_SELECTED,
  );
  const [orientation, setOrientation] = useState<'portrait' | 'paysage'>(
    saved?.orientation ?? 'portrait',
  );
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [contacts, setContacts] = useState<StudentContactItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    studentContactsApi.list(schoolYearId ? { school_year_id: schoolYearId } : undefined)
      .then((data) => { if (!cancelled) setContacts(data); })
      .catch(() => { if (!cancelled) setContacts([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [schoolYearId]);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) =>
      a.lastname.localeCompare(b.lastname, 'fr') || a.firstname.localeCompare(b.firstname, 'fr')),
    [students],
  );

  const contactByStudent = useMemo(() => {
    const map = new Map<number, StudentContactItem>();
    for (const c of contacts) {
      if (!c.student_id) continue;
      if (!map.has(c.student_id)) map.set(c.student_id, c);
    }
    return map;
  }, [contacts]);

  function toggle(key: string) {
    setSelected((prev) => prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]);
  }

  function toggleGroup(group: ColumnDef['group']) {
    const keys = COLUMNS.filter((c) => c.group === group).map((c) => c.key);
    const allOn = keys.every((k) => selected.includes(k));
    setSelected((prev) => allOn ? prev.filter((k) => !keys.includes(k)) : [...new Set([...prev, ...keys])]);
  }

  function resetToDefault() {
    setSelected(DEFAULT_SELECTED);
  }

  async function generate() {
    if (selected.length === 0) return;
    setGenerating(true);
    savePrefs({ selected, orientation });
    try {
      const cols = COLUMNS.filter((c) => selected.includes(c.key));
      const landscape = orientation === 'paysage';
      // Adaptation de la lisibilité au nombre de colonnes
      const fontSize = cols.length > 12 ? 8 : cols.length > 8 ? 9 : 10;
      const headSize = cols.length > 12 ? 8 : cols.length > 8 ? 9 : 10.5;

      const totalWeight = cols.reduce((sum, c) => sum + c.weight, 0);
      const colWidths = cols.map((c) => ((c.weight / totalWeight) * 100).toFixed(2));

      const headerCells = cols.map((c, i) => `<th style="width:${colWidths[i]}%">${esc(c.label)}</th>`).join('');
      const rows = sortedStudents.map((s, idx) => {
        const contact = contactByStudent.get(s.id);
        const cells = cols.map((c) => {
          let v = c.get(s, contact);
          if (c.key === 'birthdate') v = fmtDateFr(v);
          return `<td>${esc(v || '')}</td>`;
        }).join('');
        return `<tr class="${idx % 2 === 0 ? 'even' : 'odd'}">${cells}</tr>`;
      }).join('');

      const today = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
      const w = window.open('', '_blank');
      if (!w) {
        onError('Autorisez les fenêtres popup pour générer le PDF');
        return;
      }
      w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>Liste de classe - ${esc(className)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; line-height: 1.4; }
  .header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 12px; margin-bottom: 14px; border-bottom: 3px solid #2563eb; }
  .header h1 { font-size: 20px; color: #2563eb; }
  .header .meta { font-size: 12px; color: #64748b; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 1px solid #e2e8f0; padding: 5px 6px; text-align: left; vertical-align: top; overflow-wrap: break-word; }
  th { background: #f1f5f9; color: #475569; font-weight: 600; font-size: ${headSize}px; }
  td { font-size: ${fontSize}px; }
  tr.even td { background: #ffffff; }
  tr.odd td { background: #f8fafc; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  .empty-note { margin-top: 10px; font-size: 11px; color: #94a3b8; font-style: italic; }
  @media print { body { padding: 0; } .header { page-break-after: avoid; } ${PDF_PAGE_MARGIN_BOTTOM} }
  ${PDF_PRINT_FOOTER_CSS}
</style>
</head><body>
  <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:64px;height:64px;object-fit:contain;">
  <div class="header">
    <div>
      <h1>Liste de classe — ${esc(className)}</h1>
      <div class="meta">${sortedStudents.length} élève${sortedStudents.length > 1 ? 's' : ''} · ${today}</div>
    </div>
  </div>
  ${sortedStudents.length === 0
    ? '<p class="empty-note">Aucun élève dans cette classe.</p>'
    : `<table><thead><tr>${headerCells}</tr></thead><tbody>${rows}</tbody></table>`}
  ${pdfPrintFooterHtml()}
</body></html>`);
      w.document.close();
      w.focus();
      setTimeout(() => { w.print(); }, 300);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Liste de classe</h2>
            <p className="text-xs text-slate-400">{className} · {sortedStudents.length} élève{sortedStudents.length > 1 ? 's' : ''}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">Choisissez les colonnes à afficher :</p>
            <button
              onClick={resetToDefault}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-500 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-3 w-3" /> Réinitialiser
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
            </div>
          ) : (
            <div className="space-y-4">
              {GROUP_ORDER.map((group) => {
                const cols = COLUMNS.filter((c) => c.group === group);
                const allOn = cols.every((c) => selected.includes(c.key));
                return (
                  <div key={group} className="rounded-xl border border-slate-200 p-4">
                    <button
                      onClick={() => toggleGroup(group)}
                      className="mb-3 flex items-center gap-2 text-left"
                    >
                      <input type="checkbox" checked={allOn} onChange={() => {}} className="h-4 w-4 rounded border-slate-300 accent-primary-600" />
                      <span className="text-sm font-semibold text-slate-700">{GROUP_LABELS[group]}</span>
                      <span className="text-[11px] text-slate-400">(tout cocher / décocher)</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {cols.map((c) => (
                        <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={selected.includes(c.key)}
                            onChange={() => toggle(c.key)}
                            className="h-4 w-4 rounded border-slate-300 accent-primary-600"
                          />
                          <span className="text-sm text-slate-600">{c.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 flex items-center gap-3">
            <label className="text-sm text-slate-600">Orientation du PDF :</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value === 'paysage' ? 'paysage' : 'portrait')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="portrait">Portrait</option>
              <option value="paysage">Paysage</option>
            </select>
            {selected.length > 6 && orientation === 'portrait' && (
              <span className="text-xs text-amber-600">Beaucoup de colonnes : le paysage est recommandé</span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            onClick={generate}
            disabled={generating || loading || selected.length === 0}
            className="btn btn-md btn-primary disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            Générer le PDF
          </button>
        </div>
      </div>
    </div>
  );
}
