import { Clock, Users, X } from 'lucide-react';
import { OTHER_DISCIPLINE, readableTextColor } from '@/lib/schedule-types';
import type { ClassScheduleSlot } from '@/lib/api';

// YX-JOURNAL : carte de plage horaire partagée par l'Horaire et le Journal
// (même rendu visuel garanti dans les deux modules).
export function displayDiscipline(d: string, custom: string): string {
  if (d === OTHER_DISCIPLINE && custom.trim()) return custom.trim();
  return d;
}

export default function SlotCard({
  slot,
  className,
  isShared,
  top,
  height,
  detailed,
  canEdit,
  onDelete,
  onClick,
  badges,
  children,
}: {
  slot: ClassScheduleSlot;
  className: string;
  isShared: boolean;
  top: number;
  height: number;
  detailed?: boolean;
  canEdit?: boolean;
  onDelete?: () => void;
  onClick?: () => void;
  badges?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const isShort = height < 44;
  const isVeryShort = height < 30;
  const textColor = readableTextColor(slot.bg_color);

  return (
    <div
      className={`absolute left-1 right-1 rounded-lg overflow-hidden z-10 ${onClick ? 'cursor-pointer transition hover:shadow-md hover:z-20' : ''}`}
      style={{
        top,
        height,
        backgroundColor: slot.bg_color,
        border: `2px solid ${slot.border_color}`,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      {canEdit && onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="absolute right-0.5 top-0.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-white/80 text-slate-500 shadow-sm transition hover:bg-white hover:text-danger-600 print:hidden"
          title="Supprimer cette plage horaire"
        >
          <X className="h-2.5 w-2.5" />
        </button>
      )}
      <div className="flex items-center justify-between gap-1 px-1.5 pt-1">
        <div className="flex items-center gap-0.5 text-[9px] font-semibold" style={{ color: textColor, opacity: 0.8 }}>
          <Clock className="h-2.5 w-2.5" />
          {slot.start_time}–{slot.end_time}
        </div>
        {badges && <div className="flex items-center gap-0.5">{badges}</div>}
      </div>

      {!isVeryShort && (
        <div className="px-1.5 mt-0.5 text-[9px] font-medium truncate flex items-center gap-0.5" style={{ color: textColor, opacity: 0.7 }}>
          {isShared && <Users className="h-2.5 w-2.5" />}
          {className}
        </div>
      )}

      <div className="px-1.5 text-[11px] font-bold leading-tight" style={{ color: textColor }}>
        {displayDiscipline(slot.discipline, slot.custom_discipline)}
      </div>

      {!isVeryShort && slot.room && (
        <div className="px-1.5 mt-0.5 text-[9px] truncate" style={{ color: textColor, opacity: 0.7 }}>Salle: {slot.room}</div>
      )}

      {detailed && !isShort && (
        <div className="px-1.5 mt-1 text-[9px]" style={{ color: textColor, opacity: 0.5 }}>
          {slot.start_time} → {slot.end_time}
        </div>
      )}

      {children}
    </div>
  );
}
