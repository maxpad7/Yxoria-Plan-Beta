import type { LessonContent } from '@/lib/journal-types';

const CLIPBOARD_KEY = 'yxoria.lessonClipboard';

export interface LessonClipboardEntry {
  content: LessonContent;
  sourceClassName: string;
  sourceDiscipline: string;
  copiedAt: number;
}

const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) {
    try { fn(); } catch { /* ignore */ }
  }
}

export function subscribeClipboard(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function readClipboard(): LessonClipboardEntry | null {
  try {
    const raw = localStorage.getItem(CLIPBOARD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LessonClipboardEntry;
    if (!parsed || typeof parsed.copiedAt !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeClipboard(entry: LessonClipboardEntry): void {
  try {
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(entry));
    notify();
  } catch { /* ignore */ }
}

export function clearClipboard(): void {
  try {
    localStorage.removeItem(CLIPBOARD_KEY);
    notify();
  } catch { /* ignore */ }
}

// Fields that travel with the lesson when copied/pasted.
// Excluded: observations, selected_plan_id (class-specific), bg/border colors
// are copied but the consumer may choose to keep target colors.
export function extractCopyableContent(content: LessonContent): LessonContent {
  return {
    is_interdisciplinary: content.is_interdisciplinary,
    additional_disciplines: [...content.additional_disciplines],
    custom_discipline: content.custom_discipline,
    specifics: content.specifics,
    per_objectives: [...content.per_objectives],
    operational_objectives: content.operational_objectives,
    differentiation: content.differentiation,
    materiel: content.materiel,
    phase_type: content.phase_type,
    custom_phase: content.custom_phase,
    opening: content.opening,
    main_activity: content.main_activity,
    transition: content.transition,
    closing: content.closing,
    observations: [],
    has_operational_intervention: content.has_operational_intervention,
    intervention_operational: content.intervention_operational,
    has_opening_intervention: content.has_opening_intervention,
    intervention_opening: content.intervention_opening,
    has_main_intervention: content.has_main_intervention,
    intervention_main: content.intervention_main,
    has_closing_intervention: content.has_closing_intervention,
    intervention_closing: content.intervention_closing,
    selected_plan_id: null,
    bg_color: content.bg_color,
    border_color: content.border_color,
  };
}

// Paste copied pedagogical content into the current lesson, preserving
// observations and the class-specific plan id of the target.
export function pasteContentInto(current: LessonContent, copied: LessonContent, opts: { keepTargetColors: boolean }): LessonContent {
  return {
    ...current,
    is_interdisciplinary: copied.is_interdisciplinary,
    additional_disciplines: [...copied.additional_disciplines],
    custom_discipline: copied.custom_discipline,
    specifics: copied.specifics,
    per_objectives: [...copied.per_objectives],
    operational_objectives: copied.operational_objectives,
    differentiation: copied.differentiation,
    materiel: copied.materiel,
    phase_type: copied.phase_type,
    custom_phase: copied.custom_phase,
    opening: copied.opening,
    main_activity: copied.main_activity,
    transition: copied.transition,
    closing: copied.closing,
    has_operational_intervention: copied.has_operational_intervention,
    intervention_operational: copied.intervention_operational,
    has_opening_intervention: copied.has_opening_intervention,
    intervention_opening: copied.intervention_opening,
    has_main_intervention: copied.has_main_intervention,
    intervention_main: copied.intervention_main,
    has_closing_intervention: copied.has_closing_intervention,
    intervention_closing: copied.intervention_closing,
    bg_color: opts.keepTargetColors ? current.bg_color : copied.bg_color,
    border_color: opts.keepTargetColors ? current.border_color : copied.border_color,
    // observations + selected_plan_id kept from current
  };
}
