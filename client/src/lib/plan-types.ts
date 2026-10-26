export type PlanMode = 'classroom' | 'sport';

export type ObjectType =
  | 'board'
  | 'teacher-desk'
  | 'desk'
  | 'table'
  | 'chair'
  | 'wardrobe'
  | 'shelf'
  | 'fan'
  | 'ball'
  | 'wall'
  | 'sink'
  | 'reading'
  | 'door'
  | 'window'
  | 'computer'
  | 'custom'
  | 'student'
  | 'plate'
  | 'cone'
  | 'goal'
  | 'wall-bars'
  | 'vault'
  | 'basket'
  | 'net'
  | 'high-bar'
  | 'parallel-bar'
  | 'rope'
  | 'bench'
  | 'box'
  | 'hoop'
  | 'field-line-basket'
  | 'field-line-foot'
  | 'field-line-volley'
  | 'line';

export interface PlanItemData {
  id: string;
  type: ObjectType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  locked: boolean;
  zIndex: number;
  studentId?: number;
}

export interface PlanObjectDef {
  type: ObjectType;
  label: string;
  defaultWidth: number;
  defaultHeight: number;
  color: string;
  category: 'furniture' | 'overlay' | 'sport' | 'student';
}

export const COLOR_PALETTE: { name: string; value: string }[] = [
  { name: 'Rouge', value: '#ef4444' },
  { name: 'Bleu', value: '#3b82f6' },
  { name: 'Vert', value: '#22c55e' },
  { name: 'Violet', value: '#a855f7' },
  { name: 'Blanc', value: '#f8fafc' },
  { name: 'Gris', value: '#94a3b8' },
  { name: 'Jaune', value: '#facc15' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Rose', value: '#ec4899' },
  { name: 'Brun', value: '#92400e' },
  { name: 'Noir', value: '#1e293b' },
];

export const CLASSROOM_OBJECTS: PlanObjectDef[] = [
  { type: 'board', label: 'Tableau', defaultWidth: 200, defaultHeight: 30, color: '#1e293b', category: 'furniture' },
  { type: 'teacher-desk', label: 'Bureau enseignant', defaultWidth: 140, defaultHeight: 70, color: '#92400e', category: 'furniture' },
  { type: 'desk', label: 'Bureau', defaultWidth: 120, defaultHeight: 60, color: '#92400e', category: 'furniture' },
  { type: 'table', label: 'Table', defaultWidth: 140, defaultHeight: 80, color: '#92400e', category: 'furniture' },
  { type: 'chair', label: 'Chaise', defaultWidth: 45, defaultHeight: 45, color: '#94a3b8', category: 'furniture' },
  { type: 'wardrobe', label: 'Armoire', defaultWidth: 100, defaultHeight: 50, color: '#92400e', category: 'furniture' },
  { type: 'shelf', label: 'Étagère', defaultWidth: 120, defaultHeight: 30, color: '#92400e', category: 'furniture' },
  { type: 'fan', label: 'Ventilateur', defaultWidth: 50, defaultHeight: 50, color: '#94a3b8', category: 'furniture' },
  { type: 'ball', label: 'Ballon', defaultWidth: 40, defaultHeight: 40, color: '#f97316', category: 'furniture' },
  { type: 'wall', label: 'Mur', defaultWidth: 200, defaultHeight: 20, color: '#94a3b8', category: 'furniture' },
  { type: 'sink', label: 'Lavabo', defaultWidth: 60, defaultHeight: 50, color: '#94a3b8', category: 'furniture' },
  { type: 'reading', label: 'Coin lecture', defaultWidth: 150, defaultHeight: 120, color: '#22c55e', category: 'furniture' },
  { type: 'custom', label: 'AUTRE', defaultWidth: 80, defaultHeight: 60, color: '#f97316', category: 'furniture' },
];

export const OVERLAY_OBJECTS: PlanObjectDef[] = [
  { type: 'door', label: 'Porte', defaultWidth: 60, defaultHeight: 15, color: '#92400e', category: 'overlay' },
  { type: 'window', label: 'Fenêtre', defaultWidth: 120, defaultHeight: 15, color: '#3b82f6', category: 'overlay' },
  { type: 'computer', label: 'Ordinateur', defaultWidth: 50, defaultHeight: 40, color: '#94a3b8', category: 'overlay' },
  { type: 'custom', label: 'AUTRE', defaultWidth: 80, defaultHeight: 60, color: '#f97316', category: 'overlay' },
];

export const SPORT_OBJECTS: PlanObjectDef[] = [
  { type: 'plate', label: 'Assiette', defaultWidth: 40, defaultHeight: 40, color: '#f97316', category: 'sport' },
  { type: 'cone', label: 'Cône', defaultWidth: 35, defaultHeight: 50, color: '#ef4444', category: 'sport' },
  { type: 'goal', label: 'But', defaultWidth: 120, defaultHeight: 50, color: '#1e293b', category: 'sport' },
  { type: 'wall-bars', label: 'Espalier', defaultWidth: 150, defaultHeight: 30, color: '#92400e', category: 'sport' },
  { type: 'vault', label: 'Saute-mouton', defaultWidth: 80, defaultHeight: 50, color: '#a855f7', category: 'sport' },
  { type: 'basket', label: 'Panier de basket', defaultWidth: 60, defaultHeight: 80, color: '#f97316', category: 'sport' },
  { type: 'net', label: 'Filet', defaultWidth: 200, defaultHeight: 30, color: '#94a3b8', category: 'sport' },
  { type: 'high-bar', label: 'Barre fixe', defaultWidth: 120, defaultHeight: 15, color: '#94a3b8', category: 'sport' },
  { type: 'parallel-bar', label: 'Barre parallèle', defaultWidth: 120, defaultHeight: 40, color: '#94a3b8', category: 'sport' },
  { type: 'rope', label: 'Corde', defaultWidth: 15, defaultHeight: 100, color: '#92400e', category: 'sport' },
  { type: 'bench', label: 'Banc', defaultWidth: 150, defaultHeight: 30, color: '#92400e', category: 'sport' },
  { type: 'box', label: 'Caisson', defaultWidth: 60, defaultHeight: 50, color: '#92400e', category: 'sport' },
  { type: 'hoop', label: 'Cerceau', defaultWidth: 50, defaultHeight: 50, color: '#ec4899', category: 'sport' },
  { type: 'custom', label: 'AUTRE', defaultWidth: 80, defaultHeight: 60, color: '#f97316', category: 'sport' },
];

export const FIELD_LINE_OBJECTS: PlanObjectDef[] = [
  { type: 'line', label: 'Ligne', defaultWidth: 200, defaultHeight: 8, color: '#ef4444', category: 'overlay' },
];

export function getObjectsForMode(mode: PlanMode): { furniture: PlanObjectDef[]; overlay: PlanObjectDef[] } {
  if (mode === 'sport') {
    return { furniture: SPORT_OBJECTS, overlay: FIELD_LINE_OBJECTS };
  }
  return { furniture: CLASSROOM_OBJECTS, overlay: OVERLAY_OBJECTS };
}

export function getDefaultColor(type: ObjectType): string {
  const all = [...CLASSROOM_OBJECTS, ...OVERLAY_OBJECTS, ...SPORT_OBJECTS, ...FIELD_LINE_OBJECTS];
  const def = all.find((o) => o.type === type);
  return def?.color ?? '#f97316';
}
