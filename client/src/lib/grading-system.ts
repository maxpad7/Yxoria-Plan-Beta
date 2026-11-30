// YP-70 : source unique des systèmes d'évaluation par classe.
// Chaque classe porte son système (classes.grading_system) ; tous les écrans,
// calculs et PDF lisent ce module — aucune logique locale dupliquée.

export type GradingSystem =
  | 'notes_3_6'          // notes de 3 à 6 avec demi-notes
  | 'appreciations'      // appréciations uniquement (toute l'année)
  | 'mixte'              // appréciations S1, notes 3-6 S2
  | 'notes_0_20'         // mode français, entiers 0-20
  | 'notes_1_6'          // notes de 1 à 6 avec demi-notes (défaut, système historique)
  | 'notes_1_6_dixiemes' // notes de 1 à 6 avec dixièmes (Cycle d'Orientation)
  | 'legacy';            // classes créées avant YP-70 : traitées comme notes_1_6

export const DEFAULT_GRADING_SYSTEM: GradingSystem = 'notes_1_6';

export interface GradingSystemDef {
  value: GradingSystem;
  label: string;
  description: string;
  numeric: boolean;
  values: number[]; // valeurs autorisées (vide si appréciations)
  min: number;
  max: number;
  decimals: 0 | 1 | 2; // décimales d'affichage des moyennes réelles
}

export const APPRECIATION_OPTIONS = [
  'Maîtrisé avec aisance',
  'Maîtrisé',
  'Atteint',
  'Non atteint',
] as const;

function halfNotes(min: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= 6; v += 0.5) out.push(Math.round(v * 10) / 10);
  return out;
}

function tenthNotes(): number[] {
  const out: number[] = [];
  for (let i = 10; i <= 60; i++) out.push(Math.round(i) / 10);
  return out;
}

export const GRADING_SYSTEMS: GradingSystemDef[] = [
  {
    value: 'notes_3_6',
    label: 'Notes de 3 à 6 (demi-notes)',
    description: 'Valeurs : 3, 3.5, 4, 4.5, 5, 5.5, 6',
    numeric: true,
    values: halfNotes(3),
    min: 3,
    max: 6,
    decimals: 2,
  },
  {
    value: 'appreciations',
    label: 'Appréciations uniquement',
    description: APPRECIATION_OPTIONS.join(' · '),
    numeric: false,
    values: [],
    min: 0,
    max: 0,
    decimals: 0,
  },
  {
    value: 'mixte',
    label: 'Appréciations S1 + notes 3 à 6 S2',
    description: 'Semestre 1 : appréciations · Semestre 2 : notes 3 à 6',
    numeric: true, // numérique en S2 ; voir gradingMode()
    values: halfNotes(3),
    min: 3,
    max: 6,
    decimals: 2,
  },
  {
    value: 'notes_0_20',
    label: 'Notes de 0 à 20 (France)',
    description: 'Toute valeur entière de 0 à 20',
    numeric: true,
    values: Array.from({ length: 21 }, (_, i) => i),
    min: 0,
    max: 20,
    decimals: 2,
  },
  {
    value: 'notes_1_6',
    label: 'Notes de 1 à 6 (demi-notes)',
    description: 'Valeurs : 1, 1.5, 2, ... 6 (système actuel)',
    numeric: true,
    values: halfNotes(1),
    min: 1,
    max: 6,
    decimals: 2,
  },
  {
    value: 'notes_1_6_dixiemes',
    label: 'Notes de 1 à 6 (dixièmes)',
    description: 'Valeurs : 1.0, 1.1, ... 6.0 (Cycle d\'Orientation)',
    numeric: true,
    values: tenthNotes(),
    min: 1,
    max: 6,
    decimals: 1,
  },
];

export function normalizeGradingSystem(raw: string | null | undefined): GradingSystem {
  if (raw && GRADING_SYSTEMS.some((g) => g.value === raw)) return raw as GradingSystem;
  return 'notes_1_6'; // 'legacy' + valeur inconnue → système historique
}

export function gradingSystemDef(raw: string | null | undefined): GradingSystemDef {
  const v = normalizeGradingSystem(raw);
  return GRADING_SYSTEMS.find((g) => g.value === v) ?? GRADING_SYSTEMS[4];
}

// Mode effectif pour un semestre donné : le système « mixte » bascule
// appréciations (S1) ↔ notes 3-6 (S2). Autres systèmes : identique toute l'année.
export type SemesterGradingMode = 'numeric' | 'appreciations';

export function gradingMode(system: string | null | undefined, semester: number): SemesterGradingMode {
  const def = gradingSystemDef(system);
  if (def.value === 'appreciations') return 'appreciations';
  if (def.value === 'mixte') return semester >= 2 ? 'numeric' : 'appreciations';
  return 'numeric';
}

export function systemUsesAppreciations(system: string | null | undefined): boolean {
  return gradingSystemDef(system).value === 'appreciations';
}

export function systemIsMixed(system: string | null | undefined): boolean {
  return gradingSystemDef(system).value === 'mixte';
}

// Le semestre du système mixte utilise-t-il les notes numériques ?
export function semesterIsNumeric(system: string | null | undefined, semester: number): boolean {
  return gradingMode(system, semester) === 'numeric';
}

export function appreciationLabel(value: string): string {
  return value || '—';
}

// Arrondi de la moyenne officielle selon le système :
// demi-notes (1-6, 3-6), dixièmes (CO), entier (0-20).
export function roundOfficial(raw: number, system: string | null | undefined): number {
  const def = gradingSystemDef(system);
  if (def.value === 'notes_0_20') return Math.round(raw);
  if (def.value === 'notes_1_6_dixiemes') return Math.round(raw * 10) / 10;
  return Math.round(raw * 2) / 2;
}

export function formatOfficial(raw: number, system: string | null | undefined): string {
  const def = gradingSystemDef(system);
  return roundOfficial(raw, system).toFixed(def.value === 'notes_1_6_dixiemes' ? 1 : def.decimals === 0 ? 0 : 2);
}

// Couleur d'affichage d'un résultat numérique (seuils adaptés au système).
export function gradeValueColor(
  value: number,
  system: string | null | undefined,
): string {
  const def = gradingSystemDef(system);
  if (def.value === 'notes_0_20') {
    if (value >= 16) return 'bg-green-100 text-green-700';
    if (value >= 12) return 'bg-primary-100 text-primary-700';
    if (value >= 10) return 'bg-amber-100 text-amber-700';
    return 'bg-orange-100 text-orange-700';
  }
  // échelles 1-6 / 3-6
  if (value >= 5) return 'bg-green-100 text-green-700';
  if (value >= 4) return 'bg-primary-100 text-primary-700';
  if (value >= 3) return 'bg-amber-100 text-amber-700';
  return 'bg-orange-100 text-orange-700';
}

// Badge standardisé du système d'évaluation (écran Évaluations, PDF).
export function gradingSystemBadgeClass(): string {
  return 'inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600';
}
