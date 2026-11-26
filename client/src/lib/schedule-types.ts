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
  { name: 'Rose', value: '#fce7f3' },
  { name: 'Rouge', value: '#fecaca' },
  { name: 'Jaune', value: '#fde047' },
  { name: 'Orange', value: '#fed7aa' },
  { name: 'Bleu', value: '#bfdbfe' },
  { name: 'Turquoise', value: '#cffafe' },
  { name: 'Blanc', value: '#ffffff' },
  { name: 'Gris', value: '#f1f5f9' },
  { name: 'Noir', value: '#1e293b' },
  { name: 'Brun', value: '#d2b48c' },
  { name: 'Vert', value: '#a7f3d0' },
  { name: 'Violet', value: '#ede9fe' },
  { name: 'Jaune clair', value: '#fef9c3' },
  { name: 'Vert clair', value: '#dcfce7' },
  { name: 'Bleu clair', value: '#dbeafe' },
];

export const BORDER_COLOR_PALETTE = [
  { name: 'Rose', value: '#ec4899' },
  { name: 'Rouge', value: '#ef4444' },
  { name: 'Jaune', value: '#eab308' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Bleu', value: '#3b82f6' },
  { name: 'Turquoise', value: '#06b6d4' },
  { name: 'Blanc', value: '#cbd5e1' },
  { name: 'Gris', value: '#64748b' },
  { name: 'Noir', value: '#1e293b' },
  { name: 'Brun', value: '#92400e' },
  { name: 'Vert', value: '#22c55e' },
  { name: 'Violet', value: '#8b5cf6' },
  { name: 'Jaune clair', value: '#facc15' },
  { name: 'Vert clair', value: '#4ade80' },
  { name: 'Bleu clair', value: '#60a5fa' },
];

// Texte lisible sur n'importe quel fond : clair si le fond est sombre, foncé sinon.
export function readableTextColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  if (hex.length !== 6) return '#1e293b';
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.35 ? '#1e293b' : '#f8fafc';
}

export const DEFAULT_SLOT_BG = '#dbeafe';
export const DEFAULT_SLOT_BORDER = '#3b82f6';

// YP-58 : couleur par défaut du bandeau d'un widget du tableau de bord (bleu clair de la palette).
export const DEFAULT_WIDGET_HEADER_COLOR = '#dbeafe';

export const START_HOUR = 6;
export const END_HOUR = 22;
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
