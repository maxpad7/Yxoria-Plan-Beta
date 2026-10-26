import { useEffect, useRef, useState } from 'react';
import {
  Pencil, CalendarClock, Share2, Archive, ArchiveRestore, Trash2, MoreVertical,
} from 'lucide-react';

export interface ClassCardActionsProps {
  archived: boolean;
  isShared: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onSchedule: () => void;
  onShare: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export default function ClassCardActions(props: ClassCardActionsProps) {
  const { archived, isShared, canEdit, onEdit, onSchedule, onShare, onArchive, onDelete } = props;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  function run(fn: () => void) {
    setOpen(false);
    fn();
  }

  const items: { label: string; icon: typeof Pencil; onClick: () => void; danger?: boolean; disabled?: boolean }[] = [];

  if (!isShared) {
    items.push({ label: 'Modifier', icon: Pencil, onClick: onEdit });
  }
  items.push({ label: 'Horaire', icon: CalendarClock, onClick: onSchedule });
  if (!isShared) {
    items.push({ label: 'Partager', icon: Share2, onClick: onShare });
    items.push({
      label: archived ? 'Restaurer' : 'Archiver',
      icon: archived ? ArchiveRestore : Archive,
      onClick: onArchive,
    });
    items.push({ label: 'Supprimer', icon: Trash2, onClick: onDelete, danger: true });
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
      >
        <MoreVertical className="h-3.5 w-3.5" />
        Actions
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 min-w-[180px] rounded-lg border border-slate-200 bg-white shadow-lg z-20 py-1 origin-top">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.label}
                onClick={() => run(it.onClick)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition ${
                  it.danger
                    ? 'text-rose-600 hover:bg-rose-50'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {it.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
