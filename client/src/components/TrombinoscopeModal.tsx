import { useState, useMemo } from 'react';
import { X, Loader2, FileDown, RotateCcw } from 'lucide-react';
import { type StudentItem } from '@/lib/api';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';

// YP-31 — Trombinoscope imprimable. Export dédié, indépendant des autres PDF.

const PREFS_KEY = 'yxoria_trombi_prefs';

interface FieldDef {
  key: string;
  label: string;
  get: (s: StudentItem) => string;
}

const FIELDS: FieldDef[] = [
  { key: 'firstname', label: 'Prénom', get: (s) => s.firstname },
  { key: 'lastname', label: 'Nom', get: (s) => s.lastname },
  { key: 'class', label: 'Classe', get: () => '' }, // rempli par la prop className
  { key: 'birthdate', label: 'Date de naissance', get: (s) => s.birthdate || '' },
  { key: 'age', label: 'Âge', get: (s) => computeAge(s.birthdate) },
  { key: 'allergies', label: 'Allergies', get: (s) => s.allergies || '' },
  { key: 'special_diet', label: 'Régime spécial', get: (s) => s.special_diet || '' },
  { key: 'shoe_size', label: 'Pointure', get: (s) => s.shoe_size || '' },
];

const WITH_PHOTO_KEY = 'photo';
const DEFAULT_SELECTED = ['photo', 'firstname', 'lastname'];
const DEFAULT_COLUMNS = 3;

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

interface SavedPrefs {
  selected: string[];
  columns: number;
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

export default function TrombinoscopeModal({
  className, students, onClose, onError,
}: {
  className: string;
  students: StudentItem[];
  onClose: () => void;
  onError: (msg: string) => void;
}) {
  const saved = useMemo(() => loadPrefs(), []);
  const validSaved = saved
    ? saved.selected.filter((k) => k === WITH_PHOTO_KEY || FIELDS.some((f) => f.key === k))
    : null;

  const [selected, setSelected] = useState<string[]>(
    validSaved && validSaved.length > 0 ? validSaved : DEFAULT_SELECTED,
  );
  const [columns, setColumns] = useState<number>(
    saved?.columns && saved.columns >= 2 && saved.columns <= 5 ? saved.columns : DEFAULT_COLUMNS,
  );
  const [orientation, setOrientation] = useState<'portrait' | 'paysage'>(
    saved?.orientation ?? 'portrait',
  );
  const [generating, setGenerating] = useState(false);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) =>
      a.lastname.localeCompare(b.lastname, 'fr') || a.firstname.localeCompare(b.firstname, 'fr')),
    [students],
  );

  function toggle(key: string) {
    setSelected((prev) => prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]);
  }

  function resetToDefault() {
    setSelected(DEFAULT_SELECTED);
    setColumns(DEFAULT_COLUMNS);
  }

  async function generate() {
    if (selected.length === 0) return;
    setGenerating(true);
    savePrefs({ selected, columns, orientation });
    try {
      const withPhoto = selected.includes(WITH_PHOTO_KEY);
      const fields = FIELDS.filter((f) => selected.includes(f.key));
      const landscape = orientation === 'paysage';
      // Lisibilité adaptée à la densité de la grille
      const cellFontSize = columns >= 5 ? 9 : columns === 4 ? 9.5 : 10.5;
      const photoSize = withPhoto ? (columns >= 5 ? 58 : columns === 4 ? 66 : 76) : 0;

      const cells = sortedStudents.map((s) => {
        const initials = (s.firstname?.[0] ?? '') + (s.lastname?.[0] ?? '');
        const photoHtml = withPhoto
          ? (s.photo_url
              ? `<img class="photo" src="${esc(s.photo_url)}" style="width:${photoSize}px;height:${photoSize}px;" />`
              : `<div class="photo placeholder" style="width:${photoSize}px;height:${photoSize}px;">${esc(initials)}</div>`)
          : '';
        const lines = fields.map((f) => {
          const value = f.key === 'class' ? className : f.get(s);
          const display = f.key === 'birthdate' ? fmtDateFr(value) : value;
          if (!display) return '';
          return `<p class="line ${f.key === 'firstname' || f.key === 'lastname' ? 'strong' : ''}">${esc(display)}</p>`;
        }).join('');
        return `<div class="cell">${photoHtml}<div class="infos">${lines || '<p class="line">—</p>'}</div></div>`;
      }).join('');

      const today = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
      const w = window.open('', '_blank');
      if (!w) {
        onError('Autorisez les fenêtres popup pour générer le PDF');
        return;
      }
      w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>Trombinoscope - ${esc(className)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; line-height: 1.35; }
  .header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding-bottom: 10px; margin-bottom: 14px; border-bottom: 3px solid #2563eb; }
  .header h1 { font-size: 20px; color: #2563eb; }
  .header .meta { font-size: 12px; color: #64748b; }
  .grid { display: grid; grid-template-columns: repeat(${columns}, 1fr); gap: 10px; }
  .cell { display: flex; align-items: center; gap: 10px; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px; background: #ffffff; page-break-inside: avoid; }
  .photo { border-radius: 10px; object-fit: cover; flex-shrink: 0; border: 2px solid #e2e8f0; }
  .photo.placeholder { display: flex; align-items: center; justify-content: center; background: #f1f5f9; color: #94a3b8; font-size: ${columns >= 5 ? 18 : 22}px; font-weight: 700; }
  .infos { min-width: 0; }
  .line { font-size: ${cellFontSize}px; color: #334155; overflow-wrap: break-word; }
  .line.strong { font-weight: 700; color: #1e293b; font-size: ${cellFontSize + 0.5}px; }
  .empty-note { margin-top: 10px; font-size: 11px; color: #94a3b8; font-style: italic; }
  @media print { body { padding: 0; } .header { page-break-after: avoid; } .cell { border: 1px solid #cbd5e1; } ${PDF_PAGE_MARGIN_BOTTOM} }
  ${PDF_PRINT_FOOTER_CSS}
</style>
</head><body>
  <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:64px;height:64px;object-fit:contain;">
  <div class="header">
    <div>
      <h1>Trombinoscope — ${esc(className)}</h1>
      <div class="meta">${sortedStudents.length} élève${sortedStudents.length > 1 ? 's' : ''} · ${today}</div>
    </div>
  </div>
  ${sortedStudents.length === 0
    ? '<p class="empty-note">Aucun élève dans cette classe.</p>'
    : `<div class="grid">${cells}</div>`}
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
      <div className="relative flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Trombinoscope</h2>
            <p className="text-xs text-slate-400">{className} · {sortedStudents.length} élève{sortedStudents.length > 1 ? 's' : ''}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">Choisissez les informations à afficher :</p>
            <button
              onClick={resetToDefault}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-500 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-3 w-3" /> Réinitialiser
            </button>
          </div>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 transition hover:bg-slate-50">
              <input
                type="checkbox"
                checked={selected.includes(WITH_PHOTO_KEY)}
                onChange={() => toggle(WITH_PHOTO_KEY)}
                className="h-4 w-4 rounded border-slate-300 accent-primary-600"
              />
              <span className="text-sm font-medium text-slate-700">Photo</span>
              <span className="text-[11px] text-slate-400">(initiales affichées si absente)</span>
            </label>
            {FIELDS.map((f) => (
              <label key={f.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 transition hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={selected.includes(f.key)}
                  onChange={() => toggle(f.key)}
                  className="h-4 w-4 rounded border-slate-300 accent-primary-600"
                />
                <span className="text-sm text-slate-600">{f.label}</span>
              </label>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <label className="text-sm text-slate-600">Colonnes :</label>
            <select
              value={columns}
              onChange={(e) => setColumns(parseInt(e.target.value, 10))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="text-sm text-slate-600">Orientation du PDF :</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value === 'paysage' ? 'paysage' : 'portrait')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              <option value="portrait">Portrait</option>
              <option value="paysage">Paysage</option>
            </select>
            {columns >= 4 && orientation === 'portrait' && (
              <span className="text-xs text-amber-600">4-5 colonnes : le paysage est recommandé</span>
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
            disabled={generating || selected.length === 0}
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
