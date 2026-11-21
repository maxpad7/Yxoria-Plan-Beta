export type LessonStatus = 'draft' | 'completed';

export type PhaseType =
  | 'Introduction'
  | 'Motivation'
  | 'Application'
  | 'Consolidation'
  | 'Remédiation'
  | 'Approfondissement'
  | 'Évaluation formative'
  | 'Évaluation sommative'
  | 'Évaluation certificative'
  | 'Autre';

export const PHASE_TYPES: PhaseType[] = [
  'Introduction',
  'Motivation',
  'Application',
  'Consolidation',
  'Remédiation',
  'Approfondissement',
  'Évaluation formative',
  'Évaluation sommative',
  'Évaluation certificative',
  'Autre',
];

export interface PerObjective {
  code: string;
  label: string;
  discipline: string;
}

export interface LessonContent {
  is_interdisciplinary: boolean;
  additional_disciplines: string[];
  custom_discipline: string;
  specifics: string;
  per_objectives: string[];
  operational_objectives: string;
  differentiation: string;
  materiel: string;
  phase_type: PhaseType | '';
  custom_phase: string;
  opening: string;
  main_activity: string;
  transition: string;
  closing: string;
  observations: { student_id: number; student_name: string; text: string }[];
  has_operational_intervention: boolean;
  intervention_operational: string;
  has_opening_intervention: boolean;
  intervention_opening: string;
  has_main_intervention: boolean;
  intervention_main: string;
  has_closing_intervention: boolean;
  intervention_closing: string;
  selected_plan_id: number | null;
  bg_color: string;
  border_color: string;
}

export interface JournalEntry {
  id: number;
  user_id: number;
  schedule_id: number;
  slot_id: string;
  lesson_date: string;
  status: LessonStatus;
  content: unknown;
  created_at: string;
  updated_at: string;
}

export const LESSON_BG_COLORS = [
  { name: 'Bleu', value: '#dbeafe' },
  { name: 'Rouge', value: '#fee2e2' },
  { name: 'Vert', value: '#dcfce7' },
  { name: 'Jaune', value: '#fef9c3' },
  { name: 'Orange', value: '#fed7aa' },
  { name: 'Rose', value: '#fce7f3' },
  { name: 'Violet', value: '#ede9fe' },
  { name: 'Brun', value: '#fef3c7' },
  { name: 'Noir', value: '#e2e8f0' },
  { name: 'Blanc', value: '#ffffff' },
  { name: 'Gris', value: '#f1f5f9' },
];

export const LESSON_BORDER_COLORS = [
  { name: 'Bleu', value: '#3b82f6' },
  { name: 'Rouge', value: '#ef4444' },
  { name: 'Vert', value: '#22c55e' },
  { name: 'Jaune', value: '#eab308' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Rose', value: '#ec4899' },
  { name: 'Violet', value: '#8b5cf6' },
  { name: 'Brun', value: '#92400e' },
  { name: 'Noir', value: '#1e293b' },
  { name: 'Blanc', value: '#cbd5e1' },
  { name: 'Gris', value: '#64748b' },
];

export const DEFAULT_LESSON_BG = '#dbeafe';
export const DEFAULT_LESSON_BORDER = '#3b82f6';

export const EMPTY_LESSON_CONTENT: LessonContent = {
  is_interdisciplinary: false,
  additional_disciplines: [],
  custom_discipline: '',
  specifics: '',
  per_objectives: [],
  operational_objectives: '',
  differentiation: '',
  materiel: '',
  phase_type: '',
  custom_phase: '',
  opening: '',
  main_activity: '',
  transition: '',
  closing: '',
  observations: [],
  has_operational_intervention: false,
  intervention_operational: '',
  has_opening_intervention: false,
  intervention_opening: '',
  has_main_intervention: false,
  intervention_main: '',
  has_closing_intervention: false,
  intervention_closing: '',
  selected_plan_id: null,
  bg_color: DEFAULT_LESSON_BG,
  border_color: DEFAULT_LESSON_BORDER,
};

export const PER_OBJECTIVES: PerObjective[] = [
  { code: 'L1', label: 'Lire et comprendre des textes variés', discipline: 'Français' },
  { code: 'L2', label: 'Analyser des textes littéraires', discipline: 'Français' },
  { code: 'E1', label: 'Écrire des textes de genres différents', discipline: 'Français' },
  { code: 'E2', label: 'Réviser et corriger ses écrits', discipline: 'Français' },
  { code: 'O1', label: 'S\'exprimer oralement de manière claire', discipline: 'Français' },
  { code: 'O2', label: 'Écouter et comprendre des messages oraux', discipline: 'Français' },
  { code: 'L3', label: 'Découvrir la langue et construire des outils', discipline: 'Français' },
  { code: 'L4', label: 'Utiliser ses connaissances sur la langue', discipline: 'Français' },
  { code: 'N1', label: 'Nomber, calculer et résoudre des problèmes', discipline: 'Mathématiques' },
  { code: 'N2', label: 'Utiliser des opérations et des propriétés', discipline: 'Mathématiques' },
  { code: 'N3', label: 'Estimer et calculer mentalement', discipline: 'Mathématiques' },
  { code: 'E1', label: 'Reconnaître et décrire des figures géométriques', discipline: 'Mathématiques' },
  { code: 'E2', label: 'Utiliser des transformations géométriques', discipline: 'Mathématiques' },
  { code: 'M1', label: 'Comparer, mesurer et calculer des grandeurs', discipline: 'Mathématiques' },
  { code: 'D1', label: 'Collecter, organiser et représenter des données', discipline: 'Mathématiques' },
  { code: 'D2', label: 'Interpréter des données statistiques', discipline: 'Mathématiques' },
  { code: 'A1', label: 'Comprendre et utiliser l\'anglais à l\'oral', discipline: 'Anglais' },
  { code: 'A2', label: 'Lire et comprendre des textes en anglais', discipline: 'Anglais' },
  { code: 'A3', label: 'S\'exprimer à l\'écrit en anglais', discipline: 'Anglais' },
  { code: 'A4', label: 'Découvrir des éléments culturels anglophones', discipline: 'Anglais' },
  { code: 'D1', label: 'Comprendre et utiliser l\'allemand à l\'oral', discipline: 'Allemand' },
  { code: 'D2', label: 'Lire et comprendre des textes en allemand', discipline: 'Allemand' },
  { code: 'D3', label: 'S\'exprimer à l\'écrit en allemand', discipline: 'Allemand' },
  { code: 'D4', label: 'Découvrir des éléments culturels germanophones', discipline: 'Allemand' },
  { code: 'S1', label: 'Explorer des phénomènes naturels', discipline: 'Sciences' },
  { code: 'S2', label: 'Concevoir et réaliser des expériences', discipline: 'Sciences' },
  { code: 'S3', label: 'Modéliser et interpréter des observations', discipline: 'Sciences' },
  { code: 'S4', label: 'Comprendre l\'impact des sciences sur l\'environnement', discipline: 'Sciences' },
  { code: 'G1', label: 'Se situer dans l\'espace et le temps', discipline: 'Géographie' },
  { code: 'G2', label: 'Analyser des paysages et des territoires', discipline: 'Géographie' },
  { code: 'G3', label: 'Comprendre les enjeux du développement durable', discipline: 'Géographie' },
  { code: 'H1', label: 'Se situer dans le temps historique', discipline: 'Histoire' },
  { code: 'H2', label: 'Analyser des sources et des traces du passé', discipline: 'Histoire' },
  { code: 'H3', label: 'Comprendre des événements et des époques', discipline: 'Histoire' },
  { code: 'M1', label: 'Chanter et interpréter des œuvres musicales', discipline: 'Musique' },
  { code: 'M2', label: 'Créer et réaliser des productions musicales', discipline: 'Musique' },
  { code: 'M3', label: 'Écouter et analyser des œuvres musicales', discipline: 'Musique' },
  { code: 'AC1', label: 'Explorer et expérimenter des techniques créatives', discipline: 'Activités créatrices' },
  { code: 'AC2', label: 'Concevoir et réaliser un projet créatif', discipline: 'Activités créatrices' },
  { code: 'AC3', label: 'Évaluer son processus de création', discipline: 'Activités créatrices' },
  { code: 'P1', label: 'Développer ses capacités physiques et motrices', discipline: 'EPS (Éducation physique et sportive)' },
  { code: 'P2', label: 'Pratiquer des activités sportives individuelles et collectives', discipline: 'EPS (Éducation physique et sportive)' },
  { code: 'P3', label: 'Coopérer et respecter les règles en jeu collectif', discipline: 'EPS (Éducation physique et sportive)' },
  { code: 'NUM1', label: 'Utiliser des outils numériques de base', discipline: 'Éducation numérique' },
  { code: 'NUM2', label: 'Créer des contenus numériques', discipline: 'Éducation numérique' },
  { code: 'NUM3', label: 'Comprendre les enjeux du numérique', discipline: 'Éducation numérique' },
  { code: 'ETH1', label: 'Réfléchir sur des questions éthiques', discipline: 'Éthique' },
  { code: 'ETH2', label: 'Développer son jugement moral', discipline: 'Éthique' },
  { code: 'C1', label: 'Comprendre les fondements du christianisme', discipline: 'Catéchisme catholique' },
  { code: 'C2', label: 'Réfléchir sur des textes bibliques', discipline: 'Catéchisme catholique' },
  { code: 'P1', label: 'Comprendre les fondements de la Réforme', discipline: 'Catéchisme protestant' },
  { code: 'P2', label: 'Réfléchir sur des textes bibliques', discipline: 'Catéchisme protestant' },
  { code: 'CT1', label: 'Découvrir des traditions religieuses', discipline: 'Catéchisme' },
  { code: 'CT2', label: 'Réfléchir sur des questions de foi', discipline: 'Catéchisme' },
  { code: 'CR1', label: 'Comprendre le fait religieux dans la culture', discipline: 'Culture religieuse' },
  { code: 'CR2', label: 'Analyser des traditions religieuses comparées', discipline: 'Culture religieuse' },
  { code: 'CH1', label: 'Comprendre la matière et ses transformations', discipline: 'Chimie' },
  { code: 'CH2', label: 'Réaliser des expériences chimiques', discipline: 'Chimie' },
  { code: 'CH3', label: 'Modéliser des réactions chimiques', discipline: 'Chimie' },
  { code: 'PH1', label: 'Comprendre les forces et le mouvement', discipline: 'Physique' },
  { code: 'PH2', label: 'Réaliser des expériences en physique', discipline: 'Physique' },
  { code: 'PH3', label: 'Modéliser des phénomènes physiques', discipline: 'Physique' },
  { code: 'CIT1', label: 'Comprendre les droits et devoirs citoyens', discipline: 'Citoyenneté' },
  { code: 'CIT2', label: 'Participer à des débats démocratiques', discipline: 'Citoyenneté' },
  { code: 'SO1', label: 'Analyser des phénomènes sociaux', discipline: 'Sociologie' },
  { code: 'SO2', label: 'Comprendre les institutions sociales', discipline: 'Sociologie' },
  { code: 'PS1', label: 'Comprendre le développement psychologique', discipline: 'Psychologie' },
  { code: 'PS2', label: 'Analyser des comportements et des émotions', discipline: 'Psychologie' },
  { code: 'E1', label: 'Comprendre et utiliser l\'espagnol à l\'oral', discipline: 'Espagnol' },
  { code: 'E2', label: 'Lire et s\'exprimer à l\'écrit en espagnol', discipline: 'Espagnol' },
  { code: 'I1', label: 'Comprendre et utiliser l\'italien à l\'oral', discipline: 'Italien' },
  { code: 'I2', label: 'Lire et s\'exprimer à l\'écrit en italien', discipline: 'Italien' },
  { code: 'LA1', label: 'Traduire et comprendre des textes latins', discipline: 'Latin' },
  { code: 'LA2', label: 'Découvrir la civilisation romaine', discipline: 'Latin' },
  { code: 'GR1', label: 'Traduire et comprendre des textes grecs', discipline: 'Grec' },
  { code: 'GR2', label: 'Découvrir la civilisation grecque', discipline: 'Grec' },
  { code: 'SES1', label: 'Comprendre les mécanismes économiques', discipline: 'Sciences économiques et sociales' },
  { code: 'SES2', label: 'Analyser des enjeux sociaux et économiques', discipline: 'Sciences économiques et sociales' },
  { code: 'INFO1', label: 'Concevoir et programmer des algorithmes', discipline: 'Informatique' },
  { code: 'INFO2', label: 'Développer des applications simples', discipline: 'Informatique' },
  { code: 'INFO3', label: 'Comprendre les architectures informatiques', discipline: 'Informatique' },
  { code: 'GEN1', label: 'Développer des compétences transversales', discipline: 'Autres' },
];

export function perObjectivesForDiscipline(discipline: string): PerObjective[] {
  if (discipline === 'Autres') return PER_OBJECTIVES.filter((o) => o.discipline === 'Autres');
  return PER_OBJECTIVES.filter((o) => o.discipline === discipline);
}

export function searchPerObjectives(query: string, disciplines: string[]): PerObjective[] {
  const q = query.toLowerCase().trim();
  let pool = PER_OBJECTIVES;
  if (disciplines.length > 0) {
    pool = pool.filter((o) => disciplines.includes(o.discipline));
  }
  if (!q) return pool;
  return pool.filter(
    (o) => o.code.toLowerCase().includes(q) || o.label.toLowerCase().includes(q),
  );
}
