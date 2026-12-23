import { useStudentPhotoPref } from '@/lib/student-photo-preferences';
import { useState, useEffect } from 'react';

// YP-56 : composant unique de référence pour l'affichage des élèves
// (photo si disponible et préférence active, initiales sinon).
// Les photos sont des data-URL base64 déjà compressées à l'upload —
// aucune requête réseau supplémentaire, cache navigateur naturel.

export type StudentAvatarSize = 'xs' | 'sm' | 'md' | 'lg';

interface StudentAvatarProps {
  student: {
    firstname: string;
    lastname: string;
    photo_url?: string | null;
  } | null | undefined;
  size?: StudentAvatarSize;
  compact?: boolean;
  className?: string;
  /** Remplit la case parente (plans de classe) au lieu d'imposer son propre diamètre. */
  fill?: boolean;
}

const SIZES: Record<StudentAvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
};

const COMPACT_SIZES: Record<StudentAvatarSize, string> = {
  xs: 'h-5 w-5 text-[9px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-12 w-12 text-sm',
};

// Palette déterministe par élève (hash du prénom+nom) : couleurs cohérentes
// d'un module à l'autre pour le même élève.
const PALETTE = [
  'bg-blue-100 text-blue-700',
  'bg-green-100 text-green-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-teal-100 text-teal-700',
  'bg-sky-100 text-sky-700',
  'bg-orange-100 text-orange-700',
  'bg-lime-100 text-lime-700',
];

export function initialsFor(firstname: string, lastname: string): string {
  return (firstname[0] ?? '') + (lastname[0] ?? '') || '?';
}

export function avatarColorFor(firstname: string, lastname: string): string {
  const key = `${firstname} ${lastname}`.toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export default function StudentAvatar({ student, size = 'md', compact = false, className = '', fill = false }: StudentAvatarProps) {
  const { pref: { showPhotos } } = useStudentPhotoPref();
  const sizeCls = fill ? 'w-full h-full' : compact ? COMPACT_SIZES[size] : SIZES[size];
  const baseCls = `${sizeCls} flex-shrink-0 rounded-full flex items-center justify-center overflow-hidden select-none ${className}`;

  const [photoBroken, setPhotoBroken] = useState(false);
  // YP-97 : une photo stockée peut être cassée (data-URL tronquée en base) ;
  // on retombe sur les initiales au lieu d'une image cassée. Le reset tient
  // compte du remontage propre de React entre élèves (clé par élève en amont).
  useEffect(() => { setPhotoBroken(false); }, [student?.photo_url]);

  if (!student) {
    return (
      <div className={`${baseCls} bg-slate-100 text-slate-400 font-bold`} aria-hidden="true">
        ?
      </div>
    );
  }

  const initials = initialsFor(student.firstname ?? '', student.lastname ?? '');
  const colorCls = avatarColorFor(student.firstname ?? '', student.lastname ?? '');

  if (showPhotos && student.photo_url && !photoBroken) {
    return (
      <img
        src={student.photo_url}
        alt={`${student.firstname} ${student.lastname}`}
        decoding="sync"
        onError={() => setPhotoBroken(true)}
        className={`${baseCls} object-cover ring-2 ring-white/70 bg-slate-100`}
      />
    );
  }

  return (
    <div className={`${baseCls} ${fill ? 'bg-black/10' : colorCls} text-white font-bold`} title={`${student.firstname} ${student.lastname}`}>
      {initials}
    </div>
  );
}
