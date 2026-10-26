import {
  DAYS, GRID_DAYS, START_HOUR, END_HOUR, OTHER_DISCIPLINE,
} from '@/lib/schedule-types';
import type { ClassScheduleSlot } from '@/lib/api';

export interface PdfSlotRow {
  day: string;
  start_time: string;
  end_time: string;
  discipline: string;
  custom_discipline: string;
  room: string;
  bg_color: string;
  border_color: string;
  className?: string;
  isShared?: boolean;
}

function displayDiscipline(d: string, custom: string): string {
  if (d === OTHER_DISCIPLINE && custom.trim()) return custom.trim();
  return d;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface SchedulePdfOptions {
  title: string;
  subtitle?: string;
  mode: 'week' | 'day';
  day?: string;
  slots: PdfSlotRow[];
  teacherName?: string;
}

import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from './pdf-footer';

function getBrandColors() {
  const styles = getComputedStyle(document.documentElement);
  const primary = styles.getPropertyValue('--color-primary-600').trim() || '#2563eb';
  const secondary = styles.getPropertyValue('--color-secondary-500').trim() || '#06b6d4';
  return {
    primary,
    secondary,
    accent: '#8b5cf6',
    slate900: '#0f172a',
    slate700: '#334155',
    slate500: '#64748b',
    slate300: '#cbd5e1',
    slate100: '#f1f5f9',
    slate50: '#f8fafc',
  };
}

function pdfHead(title: string): string {
  const c = getBrandColors();
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(title)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: ${c.slate900}; padding: 28px; }
  .pdf-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid ${c.primary}; padding-bottom: 14px; margin-bottom: 20px; }
  .pdf-brand { display: flex; align-items: center; gap: 12px; }
  .pdf-logo { width: 72px; height: auto; object-fit: contain; display: block; }
  .pdf-header-meta { text-align: right; font-size: 11px; color: ${c.slate500}; line-height: 1.6; }
  .pdf-header-meta .export-date { font-weight: 600; color: ${c.slate700}; }
  h1 { font-size: 22px; font-weight: 700; color: ${c.slate900}; margin-bottom: 2px; }
  .pdf-subtitle { font-size: 14px; color: ${c.slate700}; margin-bottom: 4px; }
  .pdf-meta-line { font-size: 12px; color: ${c.slate500}; margin-bottom: 20px; }
  .pdf-footer { margin-top: 28px; font-size: 10px; color: ${c.slate500}; text-align: right; border-top: 1px solid ${c.slate100}; padding-top: 10px; }
  .pdf-footer-brand { font-weight: 600; color: ${c.primary}; }
  ${PDF_PRINT_FOOTER_CSS}
  @media print {
    body { padding: 0; }
    ${PDF_PAGE_MARGIN_BOTTOM}
    .pdf-footer { display: none; }
  }
</style>
</head>
<body>
  <div class="pdf-header">
    <div class="pdf-brand">
      <img class="pdf-logo" src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan">
    </div>
    <div class="pdf-header-meta">
      <div class="export-date">Exporté le ${escapeHtml(new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }))}</div>
      <div>Yxoria Plan</div>
    </div>
  </div>`;
}

function pdfFooter(extra: string): string {
  return `${pdfPrintFooterHtml()}<div class="pdf-footer"><span class="pdf-footer-brand">Yxoria Plan</span> — ${extra}</div>
</body>
</html>`;
}

export function generateSchedulePdfHtml(opts: SchedulePdfOptions): string {
  const { title, subtitle, mode, day, slots, teacherName } = opts;

  const days = mode === 'day' && day ? [day] : GRID_DAYS as readonly string[];
  const dayCells = days.map((d) => `<th>${escapeHtml(d)}</th>`).join('');

  const hours: number[] = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hours.push(h);

  const rows = hours.slice(0, -1).map((h) => {
    const cells = days.map((d) => {
      const daySlots = slots
        .filter((s) => s.day === d)
        .filter((s) => {
          const [sh] = s.start_time.split(':').map(Number);
          const [eh] = s.end_time.split(':').map(Number);
          return sh <= h && eh >= h + 1;
        })
        .sort((a, b) => a.start_time.localeCompare(b.start_time));
      if (daySlots.length === 0) return '<td class="empty"></td>';
      return `<td>${daySlots.map((s) => `
        <div class="slot" style="background:${s.bg_color};border-color:${s.border_color}">
          <div class="slot-time">${escapeHtml(s.start_time)} – ${escapeHtml(s.end_time)}</div>
          ${s.className ? `<div class="slot-class">${s.isShared ? '👥 ' : ''}${escapeHtml(s.className)}</div>` : ''}
          <div class="slot-disc">${escapeHtml(displayDiscipline(s.discipline, s.custom_discipline))}</div>
          ${s.room ? `<div class="slot-room">Salle: ${escapeHtml(s.room)}</div>` : ''}
        </div>`).join('')}
      </td>`;
    }).join('');
    return `<tr><td class="hour">${String(h).padStart(2, '0')}h00</td>${cells}</tr>`;
  }).join('');

  const colCount = days.length;
  const gridWidth = mode === 'day' ? '70%' : '100%';

  const c = getBrandColors();
  const tableStyles = `<style>
    table { width: ${gridWidth}; border-collapse: collapse; table-layout: fixed; margin-left: auto; margin-right: ${mode === 'day' ? 'auto' : '0'}; }
    th, td { border: 1px solid ${c.slate100}; padding: 4px; vertical-align: top; }
    th { background: ${c.slate50}; font-size: 12px; font-weight: 600; color: ${c.slate700}; text-align: center; padding: 8px 4px; }
    td.hour { width: 56px; font-size: 11px; color: #94a3b8; text-align: right; padding-right: 8px; background: ${c.slate50}; }
    td.empty { background: #fafafa; }
    .slot { background: #dbeafe; border-left: 3px solid ${c.primary}; border-radius: 4px; padding: 4px 6px; margin-bottom: 4px; page-break-inside: avoid; }
    .slot-time { font-size: 10px; font-weight: 600; color: ${c.slate700}; }
    .slot-class { font-size: 10px; color: ${c.slate500}; }
    .slot-disc { font-size: 11px; font-weight: 700; color: ${c.slate900}; }
    .slot-room { font-size: 10px; color: ${c.slate500}; }
  </style>`;

  return `${pdfHead(title)}
  ${tableStyles}
  <h1>${escapeHtml(title)}</h1>
  ${subtitle ? `<div class="pdf-subtitle">${escapeHtml(subtitle)}</div>` : ''}
  ${teacherName ? `<div class="pdf-meta-line">Enseignant : ${escapeHtml(teacherName)}</div>` : '<div class="pdf-meta-line"></div>'}
  <table>
    <thead>
      <tr><th>Heure</th>${dayCells}</tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
  ${pdfFooter(`${colCount} colonne${colCount > 1 ? 's' : ''} · ${slots.length} créneau${slots.length > 1 ? 'x' : ''}`)}`;
}

export function openSchedulePdf(opts: SchedulePdfOptions) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(generateSchedulePdfHtml(opts));
  w.document.close();
  w.focus();
  setTimeout(() => {
    try { w.print(); } catch { /* ignore */ }
  }, 350);
}

// Shared PDF helpers for page-level exports (absences, observations, notes, etc.)
export function generatePdfWrapper(title: string, tableHtml: string, metaInfo: string): string {
  return `${pdfHead(title)}
  <h1>${escapeHtml(title)}</h1>
  <div class="pdf-meta-line">${metaInfo}</div>
  ${tableHtml}
  ${pdfFooter(metaInfo)}`;
}
