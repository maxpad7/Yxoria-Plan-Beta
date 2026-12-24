// YP-98D : présentation du Journal de classe partagée entre le PDF
// individuel d'une leçon (référence visuelle : blocs, phases, encadrés
// colorés) et la rubrique « Journal de classe » du dossier remplaçant.
import { OTHER_DISCIPLINE } from '@/lib/schedule-types';

export interface JournalPdfSlotInfo {
  discipline: string;
  custom_discipline: string;
  start_time: string;
  end_time: string;
  room: string;
  bg_color: string;
  border_color: string;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escMulti(s: string): string {
  return esc(s).replace(/\n/g, '<br>');
}

export function displayJournalDiscipline(discipline: string, custom: string, fallback = 'Leçon'): string {
  const d = (discipline || '').trim();
  if (d === OTHER_DISCIPLINE && custom.trim()) return custom.trim();
  return d || fallback;
}

function jlSection(title: string, inner: string): string {
  return `<div class="jl-sec"><div class="jl-sec-title">${esc(title)}</div>${inner}</div>`;
}

// Bloc d'une leçon, dans le langage visuel du PDF individuel
// (en-tête coloré discipline + horaire, sections à liseré, contenu multiligne).
export function lessonBlockHtml(
  content: unknown,
  slot: JournalPdfSlotInfo | null | undefined,
  className?: string,
): string {
  const c = (content ?? {}) as Partial<{
    custom_discipline: string;
    specifics: string;
    materiel: string;
    operational_objectives: string;
    differentiation: string;
    phase_type: string;
    custom_phase: string;
    opening: string;
    main_activity: string;
    transition: string;
    closing: string;
    has_operational_intervention: boolean;
    intervention_operational: string;
    has_opening_intervention: boolean;
    intervention_opening: string;
    has_main_intervention: boolean;
    intervention_main: string;
    has_closing_intervention: boolean;
    intervention_closing: string;
    observations: { student_name: string; text: string }[];
    bg_color: string;
    border_color: string;
  }>;
  const discipline = displayJournalDiscipline(slot?.discipline ?? '', slot?.custom_discipline || c.custom_discipline || '');
  const bg = c.bg_color || slot?.bg_color || '#eff6ff';
  const border = c.border_color || slot?.border_color || '#2563eb';
  const time = slot?.start_time && slot?.end_time
    ? `${slot.start_time} – ${slot.end_time}`
    : 'Horaire à confirmer';
  const meta: string[] = [];
  if (className) meta.push(esc(className));
  if (slot?.room) meta.push(`Salle ${esc(slot.room)}`);

  const secs: string[] = [];
  if (c.specifics?.trim()) secs.push(jlSection('Consignes / Spécificités', `<div class="jl-text">${escMulti(c.specifics)}</div>`));
  if (c.materiel?.trim()) secs.push(jlSection('Matériel', `<div class="jl-text">${escMulti(c.materiel)}</div>`));
  if (c.operational_objectives?.trim()) secs.push(jlSection('Objectifs opérationnels', `<div class="jl-text">${escMulti(c.operational_objectives)}</div>`));
  if (c.differentiation?.trim()) secs.push(jlSection('Différenciation', `<div class="jl-text">${escMulti(c.differentiation)}</div>`));

  const deroul: string[] = [];
  const phaseLabel = c.phase_type === 'Autre' ? (c.custom_phase || 'Autre') : c.phase_type;
  if (phaseLabel) deroul.push(jlSection('Phase', `<div class="jl-text">${esc(phaseLabel)}</div>`));
  if (c.opening?.trim()) deroul.push(jlSection('Ouverture / Introduction', `<div class="jl-text">${escMulti(c.opening)}</div>`));
  if (c.main_activity?.trim()) deroul.push(jlSection('Partie principale / Déroulement', `<div class="jl-text">${escMulti(c.main_activity)}</div>`));
  if (c.transition?.trim()) deroul.push(jlSection('Transition', `<div class="jl-text">${escMulti(c.transition)}</div>`));
  if (c.closing?.trim()) deroul.push(jlSection('Fermeture / Conclusion', `<div class="jl-text">${escMulti(c.closing)}</div>`));
  if (deroul.length) secs.push(jlSection('Déroulement de la leçon', deroul.join('')));

  const inter: string[] = [];
  if (c.has_operational_intervention && c.intervention_operational?.trim()) inter.push(jlSection('Objectif opérationnel', `<div class="jl-text">${escMulti(c.intervention_operational)}</div>`));
  if (c.has_opening_intervention && c.intervention_opening?.trim()) inter.push(jlSection('Introduction / Ouverture', `<div class="jl-text">${escMulti(c.intervention_opening)}</div>`));
  if (c.has_main_intervention && c.intervention_main?.trim()) inter.push(jlSection('Déroulement / Partie principale', `<div class="jl-text">${escMulti(c.intervention_main)}</div>`));
  if (c.has_closing_intervention && c.intervention_closing?.trim()) inter.push(jlSection('Conclusion / Fermeture', `<div class="jl-text">${escMulti(c.intervention_closing)}</div>`));
  if (inter.length) secs.push(jlSection('Intervenants', inter.join('')));

  if (Array.isArray(c.observations) && c.observations.length > 0) {
    const obs = c.observations
      .map((o) => `<div class="jl-text"><strong>${esc(o.student_name || 'Élève')}</strong> : ${escMulti(o.text || '')}</div>`)
      .join('');
    secs.push(jlSection('Observations', obs));
  }

  return `<div class="jl-lesson" style="border-left:4px solid ${esc(border)}">
    <div class="jl-head" style="background:${esc(bg)}">
      <span class="jl-discipline" style="color:${esc(border)}">${esc(discipline)}</span>
      <span class="jl-time">${esc(time)}</span>
      ${meta.length ? `<span class="jl-meta">${meta.join(' · ')}</span>` : ''}
    </div>
    <div class="jl-body">${secs.length ? secs.join('') : '<div class="jl-text jl-empty">Aucun contenu enregistré pour cette leçon.</div>'}</div>
  </div>`;
}

export const JOURNAL_LESSON_PDF_CSS = `
  .jl-lesson { border: 1px solid #e2e8f0; border-radius: 6px; margin: 0 0 10px; overflow: hidden; page-break-inside: avoid; break-inside: avoid; }
  .jl-head { display: flex; align-items: baseline; gap: 10px; padding: 5px 10px; }
  .jl-discipline { font-weight: 800; font-size: 12.5px; }
  .jl-time { font-size: 11.5px; color: #334155; font-weight: 600; }
  .jl-meta { margin-left: auto; font-size: 11px; color: #64748b; }
  .jl-body { padding: 8px 10px; }
  .jl-sec { margin-bottom: 8px; }
  .jl-sec-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #0f172a; background: #f1f5f9; border-left: 3px solid #1e293b; padding: 3px 8px; margin-bottom: 4px; page-break-after: avoid; break-after: avoid; }
  .jl-text { font-size: 12px; color: #334155; line-height: 1.6; }
  .jl-empty { color: #94a3b8; font-style: italic; }
`;
