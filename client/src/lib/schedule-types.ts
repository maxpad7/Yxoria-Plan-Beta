export const DAYS = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
] as const;

export type Day = (typeof DAYS)[number];

export const PERIODS = [
  'Matin',
  'Après-midi',
  'Soir',
  'Journée',
] as const;

export const PERIOD_COLORS: Record<string, string> = {
  'Matin': '#fef3c7',
  'Après-midi': '#dbeafe',
  'Soir': '#e0e7ff',
  'Journée': '#f0fdf4',
};

export const OTHER_DISCIPLINE = 'Autres';

export const DEFAULT_DISCIPLINES = [
  'Français',
  'Mathématiques',
  'Anglais',
  'Allemand',
  'Sciences',
  'Géographie',
  'Histoire',
  'Musique',
  'Activités créatrices',
  'EPS (Éducation physique et sportive)',
  'Natation',
  'Patinoire',
  'Éducation numérique',
  'Éthique',
  'Catéchisme catholique',
  'Catéchisme protestant',
  'Catéchisme',
  'Culture religieuse',
  'Chimie',
  'Physique',
  'Citoyenneté',
  'Sociologie',
  'Psychologie',
  'Espagnol',
  'Italien',
  'Latin',
  'Grec',
  'Sciences économiques et sociales',
  'Informatique',
  'Devoirs',
  OTHER_DISCIPLINE,
] as const;

export const BG_COLOR_PALETTE = [
  { name: 'Blanc', value: '#ffffff' },
  { name: 'Jaune pâle', value: '#fef9c3' },
  { name: 'Bleu pâle', value: '#dbeafe' },
  { name: 'Vert pâle', value: '#dcfce7' },
  { name: 'Rose pâle', value: '#fce7f3' },
  { name: 'Orange pâle', value: '#fed7aa' },
  { name: 'Violet pâle', value: '#ede9fe' },
  { name: 'Gris pâle', value: '#f1f5f9' },
  { name: 'Turquoise pâle', value: '#cffafe' },
];

export const BORDER_COLOR_PALETTE = [
  { name: 'Bleu', value: '#3b82f6' },
  { name: 'Vert', value: '#22c55e' },
  { name: 'Rouge', value: '#ef4444' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Violet', value: '#8b5cf6' },
  { name: 'Rose', value: '#ec4899' },
  { name: 'Turquoise', value: '#06b6d4' },
  { name: 'Gris', value: '#64748b' },
  { name: 'Brun', value: '#92400e' },
  { name: 'Noir', value: '#1e293b' },
];

export const DEFAULT_SLOT_BG = '#dbeafe';
export const DEFAULT_SLOT_BORDER = '#3b82f6';

export const START_HOUR = 7;
export const END_HOUR = 19;
export const HOUR_HEIGHT = 72;
export const SCHEDULE_HOUR_HEIGHT = 96;

export const GRID_DAYS = DAYS.slice(0, 5) as readonly Day[];

export function timeToGridMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m - START_HOUR * 60;
}

export function gridMinutesToTime(minutes: number): string {
  return minutesToTime(minutes + START_HOUR * 60);
}

export function snapToHalfHour(minutes: number): number {
  return Math.round(minutes / 30) * 30;
}

export function generateSlotId(): string {
  return `slot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
