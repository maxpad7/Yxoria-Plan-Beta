import type { InterviewItem } from '@/lib/api';
import { GRID_DAYS, END_HOUR, timeToMinutes, minutesToTime, type Day } from '@/lib/schedule-types';

export const INTERVIEW_SLOT_DURATION_MIN = 60;

export interface InterviewBlock {
  interview: InterviewItem;
  day: Day;
  start_time: string;
  end_time: string;
  className: string;
  studentName?: string;
}

// Dates (yyyy-mm-dd) du lundi au vendredi de la semaine courante.
export function getCurrentWeekDates(): Record<string, string> {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const out: Record<string, string> = {};
  GRID_DAYS.forEach((day, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    out[day] = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  return out;
}

export function buildInterviewBlocks(
  interviews: InterviewItem[],
  weekDates: Record<string, string>,
  classNameOf: (classId: number | null) => string,
  studentNameOf?: (studentId: number) => string,
): InterviewBlock[] {
  const blocks: InterviewBlock[] = [];
  for (const it of interviews) {
    if (!it.interview_time) continue;
    const day = GRID_DAYS.find((d) => weekDates[d] === it.interview_date);
    if (!day) continue;
    const startMin = timeToMinutes(it.interview_time);
    if (startMin >= END_HOUR * 60) continue;
    const endMin = Math.min(startMin + INTERVIEW_SLOT_DURATION_MIN, END_HOUR * 60);
    blocks.push({
      interview: it,
      day,
      start_time: it.interview_time,
      end_time: minutesToTime(endMin),
      className: classNameOf(it.class_id),
      ...(studentNameOf && { studentName: studentNameOf(it.student_id) }),
    });
  }
  return blocks;
}

export function groupInterviewBlocksByDay(blocks: InterviewBlock[]): Record<string, InterviewBlock[]> {
  const m: Record<string, InterviewBlock[]> = {};
  for (const day of GRID_DAYS) m[day] = [];
  for (const b of blocks) (m[b.day] ?? []).push(b);
  for (const day of Object.keys(m)) m[day].sort((a, b) => a.start_time.localeCompare(b.start_time));
  return m;
}
