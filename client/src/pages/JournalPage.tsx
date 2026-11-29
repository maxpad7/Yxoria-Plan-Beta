import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Loader2, Calendar, Clock, ChevronLeft, ChevronRight,
  Download, CircleDot, CalendarX, Check,
} from 'lucide-react';

import AppLayout from '@/components/AppLayout';
import { schedulesApi, journalApi, classesApi, scheduleExceptionsApi, perObjectivesApi, interviewsApi, studentsApi, userPreferencesApi, type ClassScheduleItem, type ClassScheduleSlot, type ClassItem, type ScheduleExceptionItem, type JournalEntry as ApiJournalEntry, type PerObjectiveItem, type InterviewItem, type StudentItem } from '@/lib/api';
import { GRID_DAYS, START_HOUR, END_HOUR, SCHEDULE_HOUR_HEIGHT as HOUR_HEIGHT, timeToGridMinutes } from '@/lib/schedule-types';
import SlotCard, { displayDiscipline } from '@/components/SlotCard';
import { LessonContent, LessonStatus } from '@/lib/journal-types';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import { useSchoolYear } from '@/lib/school-year-context';
import LessonDetailModal from '@/components/LessonDetailModal';
import { buildInterviewBlocks, groupInterviewBlocksByDay, type InterviewBlock } from '@/lib/schedule-interviews';
import InterviewBlockCard from '@/components/InterviewBlockCard';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';

function getWeekDates(weekOffset: number): { monday: Date; friday: Date; dates: Date[] } {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - dayOfWeek + 1 + weekOffset * 7);
  monday.setHours(0, 0, 0, 0);

  const dates: Date[] = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    dates.push(d);
  }

  const friday = dates[4];
  return { monday, friday, dates };
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateLabel(d: Date): string {
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

interface LessonWithSchedule extends ClassScheduleSlot {
  classScheduleId: number;
  classId: number;
  className: string;
  isSharedClass?: boolean;
  journalEntry?: ApiJournalEntry;
  lessonDate: string;
  exceptions?: ScheduleExceptionItem[];
  replacedByException?: ScheduleExceptionItem;
}

function dateInRange(dateStr: string, start: string, end: string): boolean {
  return dateStr >= start && dateStr <= end;
}

function timeOverlaps(s1Start: string, s1End: string, s2Start: string, s2End: string): boolean {
  return s1Start < s2End && s2Start < s1End;
}

function exceptionDisplayName(exc: ScheduleExceptionItem): string {
  if (exc.title.trim()) return exc.title.trim();
  if (exc.custom_type.trim()) return exc.custom_type.trim();
  return exc.type;
}

export default function JournalPage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [schedules, setSchedules] = useState<ClassScheduleItem[]>([]);
  const [journals, setJournals] = useState<ApiJournalEntry[]>([]);
  const [exceptions, setExceptions] = useState<ScheduleExceptionItem[]>([]);
  const [weekOffset, setWeekOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState<LessonWithSchedule | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [perObjectives, setPerObjectives] = useState<PerObjectiveItem[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [journalClassFilter, setJournalClassFilter] = useState<number | null>(null);
  const [isSpecialist, setIsSpecialist] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const { monday, friday, dates } = useMemo(() => getWeekDates(weekOffset), [weekOffset]);
  const weekLabel = `${monday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${friday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;

  const { activeYearId } = useSchoolYear();

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data.filter((c) => !c.archived));
      // YP-44 : le journal ignore la classe favorite — toutes les classes affichées par défaut.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  }, [activeYearId]);

  const loadSchedulesAndJournals = useCallback(async () => {
    setLoadingSchedules(true);
    setError(null);
    try {
      const allSchedules = await schedulesApi.listClassSchedules(activeYearId ?? undefined);
      setSchedules(allSchedules);

      const allJournals = await journalApi.listAll(activeYearId ?? undefined);
      setJournals(allJournals);

      const excData = await scheduleExceptionsApi.list(activeYearId ? { school_year_id: activeYearId } : undefined);
      setExceptions(excData);

      perObjectivesApi.list().then(setPerObjectives).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally {
      setLoadingSchedules(false);
    }
  }, [activeYearId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    loadSchedulesAndJournals();
  }, [loadSchedulesAndJournals]);

  // YP-35 Phase 3 : en mode spécialisé, seules les plages « Inclure dans mon journal » alimentent le journal
  useEffect(() => {
    (async () => {
      try {
        const data = await userPreferencesApi.get();
        setIsSpecialist(data.is_specialist === true);
      } catch {
        setIsSpecialist(false);
      }
    })();
  }, []);

  useRefreshOnFocus(loadSchedulesAndJournals);

  // Entretiens de la semaine (affichage dérivé, YP-36 — jamais d'entrée de journal)
  useEffect(() => {
    interviewsApi.list().then(setInterviews).catch(() => setInterviews([]));
  }, [loadSchedulesAndJournals]);

  useEffect(() => {
    const all: StudentItem[] = [];
    (async () => {
      for (const cls of classes) {
        try {
          all.push(...await studentsApi.list(cls.id));
        } catch { /* ignore */ }
      }
      setStudents(all);
    })();
  }, [classes]);

  const lessonsByDay = useMemo(() => {
    const map: Record<string, LessonWithSchedule[]> = {};
    for (const day of GRID_DAYS) map[day] = [];

    const dateStrs = dates.map(formatDate);

    for (const sch of schedules) {
      if (journalClassFilter !== null && sch.class_id !== journalClassFilter) continue;
      for (const slot of sch.slots) {
        if (!GRID_DAYS.includes(slot.day as typeof GRID_DAYS[number])) continue;
        if (isSpecialist && slot.include_in_journal !== true) continue;

        const dayIndex = GRID_DAYS.indexOf(slot.day as typeof GRID_DAYS[number]);
        const lessonDate = dateStrs[dayIndex];

        const cls = classes.find((c) => c.id === sch.class_id);
        const className = cls?.name ?? '';
        const isSharedClass = cls ? (cls as any).shared === true : false;

        const journalEntry = journals.find(
  (j) => j.schedule_id === sch.id &&
         j.slot_id === slot.id &&
         j.lesson_date === lessonDate,
);

        const dayExceptions = exceptions.filter(
          (exc) => dateInRange(lessonDate, exc.start_date, exc.end_date),
        );

        const replacement = dayExceptions.find((exc) => {
          if (!exc.affects_slots) return false;
          if (exc.class_id !== null && exc.class_id !== sch.class_id) return false;
          if (exc.all_day) return true;
          if (!exc.start_time || !exc.end_time) return true;
          return timeOverlaps(slot.start_time, slot.end_time, exc.start_time, exc.end_time);
        });

        const entry: LessonWithSchedule = {
          ...slot,
          classScheduleId: sch.id,
          classId: sch.class_id,
          className,
          isSharedClass,
          journalEntry,
          lessonDate,
          exceptions: dayExceptions,
        };

        if (replacement) {
          entry.replacedByException = replacement;
          entry.discipline = exceptionDisplayName(replacement);
          entry.custom_discipline = '';
          entry.bg_color = (replacement.color || '#f59e0b') + '15';
          entry.border_color = replacement.color || '#f59e0b';
          if (replacement.location) entry.room = replacement.location;
        }

        map[slot.day].push(entry);
      }
    }

    for (const day of GRID_DAYS) {
      map[day].sort((a, b) => a.start_time.localeCompare(b.start_time));
    }

    return map;
  }, [schedules, journals, classes, dates, exceptions, journalClassFilter, isSpecialist]);

  // Blocs entretiens de la semaine affichée (YP-36 — source : entretiens existants)
  const interviewBlocksByDay = useMemo(() => {
    const weekDates: Record<string, string> = {};
    GRID_DAYS.forEach((day, i) => { weekDates[day] = formatDate(dates[i]); });
    const filtered = journalClassFilter !== null
      ? interviews.filter((it) => it.class_id === journalClassFilter)
      : interviews;
    return groupInterviewBlocksByDay(
      buildInterviewBlocks(
        filtered,
        weekDates,
        (classId) => classes.find((c) => c.id === classId)?.name ?? '',
        (studentId) => {
          const stu = students.find((s) => s.id === studentId);
          return stu ? `${stu.firstname} ${stu.lastname}` : '';
        },
      ),
    );
  }, [interviews, classes, students, dates, journalClassFilter]);

  const navigate = useNavigate();

  function handleInterviewClick(block: InterviewBlock) {
    navigate('/entretien', { state: { openInterviewId: block.interview.id } });
  }

  // Deep-link: open a specific lesson from URL params (date + slot + cs).
  const deepLinkDate = searchParams.get('date');
  const deepLinkSlot = searchParams.get('slot');
  const deepLinkCs = searchParams.get('cs');

  // If a date param is present, snap weekOffset so the requested date is visible.
  useEffect(() => {
    if (!deepLinkDate) return;
    const requested = new Date(deepLinkDate + 'T00:00:00');
    if (isNaN(requested.getTime())) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.round((requested.getTime() - today.getTime()) / 86400000);
    const targetWeek = Math.floor(diffDays / 7);
    setWeekOffset((cur) => (cur === targetWeek ? cur : targetWeek));
  }, [deepLinkDate]);

  // Once schedules + journals are loaded, find the matching lesson and open it.
  const attemptedDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!deepLinkDate || !deepLinkSlot || !deepLinkCs) return;
    if (loadingSchedules) return;
    const key = `${deepLinkDate}|${deepLinkSlot}|${deepLinkCs}`;
    if (attemptedDeepLinkRef.current === key) return;
    attemptedDeepLinkRef.current = key;

    const csId = parseInt(deepLinkCs, 10);
    for (const day of GRID_DAYS) {
      const found = (lessonsByDay[day] ?? []).find(
        (l) => l.classScheduleId === csId && l.id === deepLinkSlot && l.lessonDate === deepLinkDate,
      );
      if (found) {
        setSelectedLesson(found);
        return;
      }
    }
  }, [deepLinkDate, deepLinkSlot, deepLinkCs, loadingSchedules, lessonsByDay]);

  // Clear deep-link params once consumed so navigation history stays clean.
  useEffect(() => {
    if (deepLinkDate || deepLinkSlot || deepLinkCs) {
      const next = new URLSearchParams(searchParams);
      next.delete('date'); next.delete('slot'); next.delete('cs');
      setSearchParams(next, { replace: true });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptedDeepLinkRef.current]);

  async function handleSaveLesson(lesson: LessonWithSchedule, content: LessonContent, status: LessonStatus) {
    try {
      if (lesson.journalEntry) {
        const updated = await journalApi.update(lesson.journalEntry.id, { status, content });
        setJournals((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      } else {
        const created = await journalApi.upsert({
          class_schedule_id: lesson.classScheduleId,
          slot_id: lesson.id,
          lesson_date: lesson.lessonDate,
          status,
          content,
        });
        setJournals((prev) => [created, ...prev]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    }
  }

  const [orientationModal, setOrientationModal] = useState<{ day: string; lessons: LessonWithSchedule[] } | null>(null);
  const [orientation, setOrientation] = useState<JournalOrientation>('landscape');

  function exportDayPdf(day: string, lessons: LessonWithSchedule[]) {
    setOrientationModal({ day, lessons });
  }

  function generateDayPdf() {
    if (!orientationModal) return;
    const { day, lessons } = orientationModal;
    const dayIndex = GRID_DAYS.indexOf(day as typeof GRID_DAYS[number]);
    const dateStr = formatDateLabel(dates[dayIndex]);

    const w = window.open('', '_blank');
    if (!w) return;

    const html = generateDayPdfHtml(day, dateStr, lessons, perObjectives, orientation);
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
    setOrientationModal(null);
  }

  const hours: number[] = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hours.push(h);
  const gridHeight = (END_HOUR - START_HOUR) * HOUR_HEIGHT;

  if (loading) {
    return (
      <AppLayout title="Journal de classe" subtitle="Journal de classe hebdomadaire">
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Journal de classe" subtitle="Journal de classe hebdomadaire">
      {error && (
        <div className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          {error}
          <button onClick={() => setError(null)} className="ml-2 text-rose-400 hover:text-danger-600">
            ×
          </button>
        </div>
      )}

      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setWeekOffset((w) => w - 1)}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-sm font-medium text-slate-700 min-w-[140px] text-center">{weekLabel}</div>
          <button
            onClick={() => setWeekOffset((w) => w + 1)}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {weekOffset !== 0 && (
            <button
              onClick={() => setWeekOffset(0)}
              className="ml-2 text-xs text-primary-600 hover:text-primary-700 transition"
            >
              Aujourd'hui
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm text-slate-500">Classe :</label>
          <select
            value={journalClassFilter ?? ''}
            onChange={(e) => {
              const v = e.target.value === '' ? null : parseInt(e.target.value, 10);
              setJournalClassFilter(v);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          >
            <option value="">Toutes les classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{('shared' in c && c.shared) ? '👥 ' : ''}{c.name}</option>)}
          </select>
        </div>
        {loadingSchedules && <Loader2 className="h-5 w-5 animate-spin text-slate-300" />}
      </div>

      {schedules.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Calendar className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucun horaire trouvé</p>
          <p className="mt-1 text-sm text-slate-400">Créez un horaire dans le module Horaires pour alimenter le journal</p>
        </div>
      ) : (lessonsByDay[GRID_DAYS[0]] ?? []).length === 0 &&
        GRID_DAYS.slice(1).every((d) => (lessonsByDay[d] ?? []).length === 0) ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Calendar className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucune leçon cette semaine</p>
          <p className="mt-1 text-sm text-slate-400">Changez de classe dans le filtre ci-dessus pour voir d'autres horaires</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="min-w-[900px]">
            {/* Day headers */}
            <div className="grid border-b border-slate-200 bg-slate-50/50" style={{ gridTemplateColumns: `56px repeat(${GRID_DAYS.length}, 1fr)` }}>
              <div className="px-1 py-2 text-[10px] font-semibold text-slate-400 text-center border-r border-slate-200">
                Heure
              </div>
              {GRID_DAYS.map((day, dayIdx) => {
                const dayLessons = lessonsByDay[day] ?? [];
                const dayInterviewBlocks = interviewBlocksByDay[day] ?? [];
                return (
                  <div
                    key={day}
                    className="py-2 text-center border-r border-slate-200 last:border-r-0 flex items-center justify-center gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-700">{day}</div>
                      <div className="text-[10px] text-slate-400">{formatDateLabel(dates[dayIdx])}</div>
                    </div>
                    {(dayLessons.length > 0 || dayInterviewBlocks.length > 0) && (
                      <button
                        onClick={() => exportDayPdf(day, dayLessons)}
                        className="inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition"
                        title="Télécharger la journée PDF"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Time grid */}
            <div className="relative grid" style={{ gridTemplateColumns: `56px repeat(${GRID_DAYS.length}, 1fr)` }}>
              {/* Hour column */}
              <div className="relative border-r border-slate-200" style={{ height: gridHeight }}>
                {hours.slice(0, -1).map((h) => (
                  <div
                    key={h}
                    className="absolute left-0 right-0 border-b border-slate-100 px-1 text-[10px] text-slate-400 text-right pr-2"
                    style={{ top: (h - START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                  >
                    {String(h).padStart(2, '0')}h00
                  </div>
                ))}
              </div>

              {/* Day columns */}
              {GRID_DAYS.map((day, dayIdx) => {
                const dayLessons = lessonsByDay[day] ?? [];
                const lessonDateStr = formatDate(dates[dayIdx]);
                const dayExceptions = exceptions.filter(
                  (exc) => dateInRange(lessonDateStr, exc.start_date, exc.end_date),
                );
                const nonAffecting = dayExceptions.filter((e) => !e.affects_slots);

                return (
                  <div
                    key={day}
                    className="relative border-r border-slate-200 last:border-r-0"
                    style={{ height: gridHeight }}
                  >
                    {/* Hour lines */}
                    {hours.slice(0, -1).map((h) => (
                      <div
                        key={h}
                        className="absolute left-0 right-0 border-b border-slate-100"
                        style={{ top: (h - START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                      />
                    ))}

                    {/* Non-affecting exceptions at top */}
                    {nonAffecting.length > 0 && (
                      <div className="absolute left-1 right-1 top-1 z-20 space-y-1">
                        {nonAffecting.map((exc) => (
                          <div
                            key={exc.id}
                            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-medium"
                            style={{ backgroundColor: (exc.color || '#f59e0b') + '15', color: exc.color || '#f59e0b' }}
                          >
                            <CalendarX className="h-2.5 w-2.5 flex-shrink-0" />
                            <span className="truncate">{exc.title || exc.custom_type || exc.type}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Lesson cards */}
                    {dayLessons.map((lesson) => {
                      const status = lesson.journalEntry?.status as LessonStatus | undefined;
                      const isCompleted = status === 'completed';
                      const isDraft = status === 'draft';
                      const lessonContent = lesson.journalEntry?.content as LessonContent | undefined;
                      const cardBg = lessonContent?.bg_color || lesson.bg_color;
                      const cardBorder = lessonContent?.border_color || lesson.border_color;

                      const startMin = timeToGridMinutes(lesson.start_time);
                      const endMin = timeToGridMinutes(lesson.end_time);
                      const top = (startMin / 60) * HOUR_HEIGHT;
                      const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 32);

                      return (
                        <SlotCard
                          key={lesson.id}
                          slot={{ ...lesson, bg_color: cardBg, border_color: cardBorder }}
                          className={lesson.className}
                          isShared={!!lesson.isSharedClass}
                          top={top}
                          height={height}
                          onClick={() => setSelectedLesson(lesson)}
                          badges={
                            <>
                              {lesson.replacedByException && (
                                <span className="inline-flex items-center gap-0.5 rounded-full px-1 py-0.5 text-[8px] font-medium border" style={{ backgroundColor: (lesson.replacedByException.color || '#f59e0b') + '20', borderColor: (lesson.replacedByException.color || '#f59e0b') + '60', color: lesson.replacedByException.color || '#f59e0b' }}>
                                  <CalendarX className="h-2 w-2" />
                                </span>
                              )}
                              {isCompleted && (
                                <span className="inline-flex items-center justify-center rounded-full bg-emerald-500 border border-emerald-600 w-4 h-4 text-white shadow-sm">
                                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                                </span>
                              )}
                              {isDraft && (
                                <span className="inline-flex items-center rounded-full bg-orange-50 border border-orange-200 px-1 py-0.5 text-[8px] font-medium text-orange-700">
                                  <CircleDot className="h-2 w-2" />
                                </span>
                              )}
                              {!status && !lesson.replacedByException && (
                                <span className="inline-flex items-center rounded-full bg-slate-50 border border-slate-200 px-1 py-0.5 text-[8px] font-medium text-slate-400">
                                  <CircleDot className="h-2 w-2" />
                                </span>
                              )}
                            </>
                          }
                        />
                      );
                    })}

                    {/* Interview blocks (YP-36 — affichage dérivé, clic = fiche entretien) */}
                    {(interviewBlocksByDay[day] ?? []).map((block) => {
                      const startMin = timeToGridMinutes(block.start_time);
                      const endMin = timeToGridMinutes(block.end_time);
                      const top = (startMin / 60) * HOUR_HEIGHT;
                      const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 28);
                      return (
                        <InterviewBlockCard
                          key={`interview-${block.interview.id}`}
                          block={block}
                          top={top}
                          height={height}
                          onClick={() => handleInterviewClick(block)}
                        />
                      );
                    })}

                    {dayLessons.length === 0 && (interviewBlocksByDay[day]?.length ?? 0) === 0 && nonAffecting.length === 0 && (
                      <div className="absolute inset-2 rounded-lg border-2 border-dashed border-slate-100 flex items-center justify-center text-xs text-slate-300 pointer-events-none">
                        Libre
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {selectedLesson && (
        <LessonDetailModal
          lesson={selectedLesson}
          classes={classes}
          onClose={() => setSelectedLesson(null)}
          onSave={(content, status) => {
            handleSaveLesson(selectedLesson, content, status);
            setSelectedLesson(null);
          }}
        />
      )}

      {orientationModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setOrientationModal(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Exporter la journée</h2>
              <button onClick={() => setOrientationModal(null)} className="text-slate-400 transition hover:text-slate-600">
                ×
              </button>
            </div>
            <div className="px-6 py-5">
              <label className="block text-xs font-medium text-slate-600 mb-2">Orientation</label>
              <div className="space-y-2">
                {(['portrait', 'landscape'] as const).map((o) => (
                  <label key={o} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                    <input
                      type="radio"
                      name="journal-orientation"
                      checked={orientation === o}
                      onChange={() => setOrientation(o)}
                      className="h-4 w-4 text-primary-600 focus:ring-primary-400"
                    />
                    {o === 'portrait' ? 'Portrait' : 'Paysage'}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
              <button onClick={() => setOrientationModal(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                Annuler
              </button>
              <button onClick={generateDayPdf} className="btn btn-md btn-primary">
                Générer le PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

type View = 'classes' | 'students' | 'student-detail';

type JournalOrientation = 'portrait' | 'landscape';

function generateDayPdfHtml(day: string, dateStr: string, lessons: LessonWithSchedule[], perObjectives: PerObjectiveItem[], orientation: JournalOrientation): string {
  const lessonsHtml = lessons.map((lesson) => {
    const content = lesson.journalEntry?.content as LessonContent | undefined;
    const dispName = displayDiscipline(lesson.discipline, lesson.custom_discipline);
    const isReplaced = !!lesson.replacedByException;
    const specificsText = content?.specifics?.trim()
      || (!isReplaced && !content && lesson.recurring_specifics?.trim())
      || '';

    const disciplines = content?.is_interdisciplinary && content.additional_disciplines.length > 0
      ? [dispName, ...content.additional_disciplines].join(', ')
      : dispName;

    const perObjLabels = content?.per_objectives?.length
      ? content.per_objectives.map((code) => {
          const obj = perObjectives.find((o) => o.code === code);
          return `<div class="per-obj"><strong>${code}</strong>${obj ? ` — ${obj.title}` : ''}</div>`;
        }).join('')
      : '';

    const observationsHtml = content?.observations?.length
      ? content.observations.map((o) => `<div class="obs-item"><span class="obs-student">${o.student_name}:</span> <span class="obs-text">${o.text}</span></div>`).join('')
      : '<div class="obs-empty">Aucune observation</div>';

    const interventionStyle = 'border-left: 3px solid #8b5cf6; background: #f5f3ff; padding: 6px 10px; margin-top: 4px; border-radius: 0 4px 4px 0;';

    const operationalIntervention = content?.has_operational_intervention && content?.intervention_operational?.trim()
      ? `<div style="${interventionStyle}"><div class="phase-label" style="color: #7c3aed;">Commentaires intervenant</div><div class="phase-content">${content.intervention_operational}</div></div>`
      : '';

    const phasesHtml = [
      { label: 'Ouverture/Introduction', value: content?.opening, intervention: content?.has_opening_intervention ? content?.intervention_opening : '' },
      { label: 'Déroulement/Partie principale', value: content?.main_activity, intervention: content?.has_main_intervention ? content?.intervention_main : '' },
      { label: 'Fermeture/Conclusion', value: content?.closing, intervention: content?.has_closing_intervention ? content?.intervention_closing : '' },
      { label: 'Transition', value: content?.transition, intervention: '' },
    ].filter((p) => p.value?.trim() || p.intervention?.trim()).map((p) =>
      `<div class="phase phase-block"><div class="phase-label">${p.label}</div>${p.value?.trim() ? `<div class="phase-content">${p.value}</div>` : ''}${p.intervention?.trim() ? `<div style="${interventionStyle}"><div class="phase-label" style="color: #7c3aed;">Commentaires intervenant</div><div class="phase-content">${p.intervention}</div></div>` : ''}</div>`
    ).join('');

    return `
      <div class="lesson">
        <div class="lesson-header">
          <div class="lesson-time">${lesson.start_time} – ${lesson.end_time}</div>
        </div>
        <div class="lesson-title">${disciplines}</div>
        <div class="lesson-meta">
          <span>Classe : ${lesson.className || '—'}</span>
          <span>Salle : ${lesson.room || '—'}</span>
        </div>
        ${specificsText ? `<div class="section"><div class="section-title">Spécificités</div><div class="section-content">${specificsText}</div></div>` : ''}
        ${perObjLabels ? `<div class="section"><div class="section-title">Objectifs PER</div><div class="section-content">${perObjLabels}</div></div>` : ''}
        ${content?.operational_objectives ? `<div class="section"><div class="section-title">Objectifs opérationnels</div><div class="section-content">${content.operational_objectives}</div></div>` : ''}
        ${operationalIntervention ? `<div class="section">${operationalIntervention}</div>` : ''}
        ${content?.differentiation ? `<div class="section"><div class="section-title">Différenciation</div><div class="section-content">${content.differentiation}</div></div>` : ''}
        ${phasesHtml ? `<div class="section"><div class="section-title">Déroulement de la leçon</div>${phasesHtml}</div>` : ''}
        <div class="section"><div class="section-title">Observations</div>${observationsHtml}</div>
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Journal de classe - ${day} ${dateStr}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; max-width: 800px; margin: 0 auto; }
  .pdf-header { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 12px; }
  .pdf-header img { width: 36px; height: 36px; object-fit: contain; }
  .pdf-header h1 { font-size: 18px; color: #2563eb; margin: 0; }
  .pdf-header .date { font-size: 12px; color: #64748b; margin: 0 0 0 auto; }
  .lesson { border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 20px; page-break-inside: avoid; }
  .lesson-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  .lesson-time { font-size: 13px; font-weight: 600; color: #475569; }
  .lesson-title { font-size: 17px; font-weight: 700; color: #1e293b; margin-bottom: 6px; }
  .lesson-meta { font-size: 12px; color: #64748b; margin-bottom: 14px; display: flex; gap: 16px; }
  .section { margin-top: 16px; page-break-inside: avoid; break-inside: avoid; }
  .section-title { font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 18px; margin-bottom: 10px; padding: 6px 10px; background: #f1f5f9; border-left: 4px solid #1e293b; border-radius: 0 4px 4px 0; page-break-after: avoid; break-after: avoid; }
  .section-content { font-size: 13px; color: #334155; white-space: pre-wrap; line-height: 1.55; }
  .per-obj { font-size: 13px; color: #334155; line-height: 1.55; margin-bottom: 4px; }
  .phase { margin-bottom: 12px; padding-left: 12px; border-left: 3px solid #e2e8f0; page-break-inside: avoid; break-inside: avoid; }
  .phase-label { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 12px; margin-bottom: 4px; page-break-after: avoid; break-after: avoid; }
  .phase-block { page-break-inside: avoid; break-inside: avoid; }
  .phase-content { font-size: 13px; color: #334155; white-space: pre-wrap; }
  .obs-item { font-size: 12px; color: #334155; margin-bottom: 6px; }
  .obs-student { font-weight: 600; color: #1e293b; }
  .obs-text { color: #475569; }
  .obs-empty { font-size: 12px; color: #94a3b8; font-style: italic; }
  ${PDF_PRINT_FOOTER_CSS}
  @media print {
    body { padding: 0; }
    @page { size: A4 ${orientation}; }
    ${PDF_PAGE_MARGIN_BOTTOM}
  }
</style>
</head>
<body>
  <div class="pdf-header">
    <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan">
    <h1>Journal de classe</h1>
    <div class="date">${day} ${dateStr}</div>
  </div>
  ${lessonsHtml}
  ${pdfPrintFooterHtml()}
</body>
</html>`;
}
