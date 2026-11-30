import { OTHER_DISCIPLINE } from '@/lib/schedule-types';
import { countsTowardsAverage, gradeHasScore, type EvaluationItem } from '@/lib/api';
import { roundOfficial, semesterIsNumeric } from '@/lib/grading-system';

export function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

export function roundHundredth(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatHundredth(n: number): string {
  return n.toFixed(2);
}

export function displayDiscipline(d: string, custom: string): string {
  return d === OTHER_DISCIPLINE && custom ? custom : d;
}

export function semesterLabel(s: number): string {
  return s === 1 ? 'Semestre 1' : s === 2 ? 'Semestre 2' : `Semestre ${s}`;
}

export function scoreColor(score: number): string {
  if (score >= 5) return 'bg-green-100 text-green-700';
  if (score >= 4) return 'bg-primary-100 text-primary-700';
  if (score >= 3) return 'bg-amber-100 text-amber-700';
  return 'bg-orange-100 text-orange-700';
}

export interface DisciplineAveragePair {
  official: number;
  real: number;
}

export interface SemesterAverage {
  disciplines: Record<string, DisciplineAveragePair>;
  overall: DisciplineAveragePair | null;
  summativeCount: number;
  certificativeCount: number;
}

export type StudentAverages = Record<number, Record<number, SemesterAverage>>;

export const SEMESTERS = [1, 2] as const;

// YP-70 : le grading_system de la classe pilote l'arrondi officiel (roundOfficial)
// et l'exclusion des semestres en mode appréciations (semesterIsNumeric).
// gradingSystem omis → défaut notes_1_6 (comportement historique inchangé).
export function computeStudentAverages(
  evaluations: EvaluationItem[],
  studentId: number,
  gradingSystem?: string | null,
): Record<number, SemesterAverage> {
  const map: Record<number, {
    byDiscipline: Record<string, { sum: number; weightSum: number }>;
    overall: { sum: number; weightSum: number; summativeCount: number; certificativeCount: number };
  }> = {};

  for (const ev of evaluations) {
    const sem = ev.semester ?? 1;
    const disc = displayDiscipline(ev.discipline, ev.custom_discipline);
    const evType = ev.evaluation_type ?? 'summative';
    const counts = countsTowardsAverage(evType);
    for (const g of (ev.grades ?? [])) {
      if (g.student_id !== studentId) continue;
      if (!gradeHasScore(g.status)) continue; // YP-52 : non évalué / pas d'exigences → hors moyennes
      if (!semesterIsNumeric(gradingSystem, sem)) continue; // YP-70 : semestre en appréciations → pas de moyenne
      if (!map[sem]) map[sem] = { byDiscipline: {}, overall: { sum: 0, weightSum: 0, summativeCount: 0, certificativeCount: 0 } };
      const semData = map[sem];
      if (!semData.byDiscipline[disc]) semData.byDiscipline[disc] = { sum: 0, weightSum: 0 };
      const d = semData.byDiscipline[disc];
      if (counts) {
        d.sum += g.score * ev.coefficient;
        d.weightSum += ev.coefficient;
        semData.overall.sum += g.score * ev.coefficient;
        semData.overall.weightSum += ev.coefficient;
        if (evType === 'summative') semData.overall.summativeCount++;
        if (evType === 'certificative') semData.overall.certificativeCount++;
      }
    }
  }

  const result: Record<number, SemesterAverage> = {};
  for (const [sem, data] of Object.entries(map)) {
    const disciplines: Record<string, DisciplineAveragePair> = {};
    for (const [disc, d] of Object.entries(data.byDiscipline)) {
      if (d.weightSum > 0) {
        const raw = d.sum / d.weightSum;
        disciplines[disc] = { official: roundOfficial(raw, gradingSystem), real: roundHundredth(raw) };
      }
    }
    const overall = data.overall.weightSum > 0
      ? (() => { const raw = data.overall.sum / data.overall.weightSum; return { official: roundOfficial(raw, gradingSystem), real: roundHundredth(raw) }; })()
      : null;
    result[Number(sem)] = {
      disciplines,
      overall,
      summativeCount: data.overall.summativeCount,
      certificativeCount: data.overall.certificativeCount,
    };
  }
  return result;
}

export interface ArchivedSemesterAverage {
  disciplines: Record<string, { official: number; real: number }>;
  overall: { official: number; real: number } | null;
}

export interface NotesArchivePayload {
  format: 'notes-averages-v1';
  semester_averages: ArchivedSemesterAverage[];
}
