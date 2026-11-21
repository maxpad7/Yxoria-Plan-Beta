import { Clock, Handshake } from 'lucide-react';
import type { InterviewBlock } from '@/lib/schedule-interviews';

export default function InterviewBlockCard({
  block,
  top,
  height,
  onClick,
}: {
  block: InterviewBlock;
  top: number;
  height: number;
  onClick: () => void;
}) {
  const isVeryShort = height < 30;
  return (
    <button
      type="button"
      className="absolute left-1 right-1 z-10 overflow-hidden rounded-lg text-left shadow-sm transition hover:shadow-md"
      style={{ top, height, backgroundColor: '#f0fdf4', border: '2px dashed #22c55e' }}
      title={`Entretien — ${block.interview.main_subject || 'Sans sujet'}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <div className="flex items-center gap-1 px-1.5 pt-1 text-[9px] font-semibold text-emerald-700">
        <Handshake className="h-2.5 w-2.5 flex-shrink-0" />
        <span>Entretien</span>
        {!isVeryShort && (
          <span className="ml-auto flex items-center gap-0.5 font-medium text-emerald-600">
            <Clock className="h-2.5 w-2.5" />
            {block.start_time}–{block.end_time}
          </span>
        )}
      </div>
      {!isVeryShort && (
        <div className="px-1.5 mt-0.5 text-[11px] font-bold leading-tight text-slate-800 truncate">
          {block.studentName || block.interview.main_subject || 'Sans sujet'}
        </div>
      )}
      {!isVeryShort && block.studentName && (
        <div className="px-1.5 mt-0.5 text-[9px] font-medium text-slate-600 truncate">
          {block.interview.main_subject || 'Sans sujet'}
        </div>
      )}
      {!isVeryShort && height >= 44 && block.className && (
        <div className="px-1.5 mt-0.5 text-[9px] text-slate-500 truncate">{block.className}</div>
      )}
    </button>
  );
}
