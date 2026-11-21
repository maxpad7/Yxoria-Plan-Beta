import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar, Clock, Loader2, X, Users, Printer, FileDown, Plus, Handshake,
  LayoutGrid, CalendarDays, Filter, CalendarClock,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import ClassScheduleEditor from '@/components/ClassScheduleEditor';
import ConfirmDialog from '@/components/ConfirmDialog';
import { useNavigate } from 'react-router-dom';
import {
  classesApi, schedulesApi, interviewsApi, type ClassItem, type ClassScheduleItem, type ClassScheduleSlot, type InterviewItem,
} from '@/lib/api';
import { buildInterviewBlocks, getCurrentWeekDates, groupInterviewBlocksByDay } from '@/lib/schedule-interviews';
import InterviewBlockCard from '@/components/InterviewBlockCard';
import { useSchoolYear } from '@/lib/school-year-context';
import { useAuth } from '@/lib/auth-context';
import {
  DAYS, GRID_DAYS, OTHER_DISCIPLINE,
  readableTextColor,
  START_HOUR, END_HOUR, SCHEDULE_HOUR_HEIGHT as HOUR_HEIGHT, timeToGridMinutes,
} from '@/lib/schedule-types';
import type { InterviewBlock } from '@/lib/schedule-interviews';
import { openSchedulePdf, type PdfSlotRow } from '@/lib/schedule-pdf';

type ViewMode = 'week' | 'day';

interface MergedSlot {
  key: string;
  classId: number;
  className: string;
  isShared: boolean;
  canEdit: boolean;
  slot: ClassScheduleSlot;
}

function displayDiscipline(d: string, custom: string): string {
  if (d === OTHER_DISCIPLINE && custom.trim()) return custom.trim();
  return d;
}

export default function SchedulePage() {
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [classSchedules, setClassSchedules] = useState<ClassScheduleItem[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [selectedDay, setSelectedDay] = useState<string>('Lundi');
  const [filterClassId, setFilterClassId] = useState<number | null>(null);
  const [editorClass, setEditorClass] = useState<{ id: number; name: string; canEdit: boolean } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [prefill, setPrefill] = useState<{ day: string; startTime: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ classId: number; slotId: string } | null>(null);

  const { activeYearId } = useSchoolYear();
  const { user } = useAuth();

  const loadClasses = useCallback(async () => {
    try {
      const data = await classesApi.list(activeYearId ?? undefined);
      setClasses(data.filter((c) => !c.archived));
    } catch {
      setClasses([]);
    }
  }, [activeYearId]);

  const loadSchedules = useCallback(async () => {
    try {
      const data = await schedulesApi.listClassSchedules();
      setClassSchedules(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    }
  }, []);

  const loadInterviews = useCallback(async () => {
    try {
      setInterviews(await interviewsApi.list());
    } catch {
      setInterviews([]);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([loadClasses(), loadSchedules(), loadInterviews()]);
      setLoading(false);
    })();
  }, [loadClasses, loadSchedules, loadInterviews]);

  const reloadSchedules = useCallback(async () => {
    await loadSchedules();
  }, [loadSchedules]);

  const classMap = useMemo(() => {
    const m = new Map<number, ClassItem & { shared?: boolean; owner_name?: string; share_permission?: string }>();
    for (const c of classes) m.set(c.id, c);
    return m;
  }, [classes]);

  const mergedSlots: MergedSlot[] = useMemo(() => {
    const out: MergedSlot[] = [];
    for (const cs of classSchedules) {
      const cls = classMap.get(cs.class_id);
      if (!cls) continue;
      if (filterClassId !== null && cs.class_id !== filterClassId) continue;
      const shared = (cls as any).shared === true;
      const canEdit = !shared || (cls as any).share_permission === 'write';
      for (const slot of cs.slots) {
        out.push({
          key: `${cs.class_id}-${slot.id}`,
          classId: cs.class_id,
          className: cls.name,
          isShared: shared,
          canEdit,
          slot,
        });
      }
    }
    return out;
  }, [classSchedules, classMap, filterClassId]);

  const slotsByDay: Record<string, MergedSlot[]> = useMemo(() => {
    const m: Record<string, MergedSlot[]> = {};
    for (const day of DAYS) m[day] = [];
    for (const ms of mergedSlots) {
      (m[ms.slot.day] ?? []).push(ms);
    }
    for (const day of DAYS) {
      m[day].sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time));
    }
    return m;
  }, [mergedSlots]);

  const interviewBlocksByDay = useMemo(() => {
    const weekDates = getCurrentWeekDates();
    const blocks = buildInterviewBlocks(
      interviews.filter((it) => !filterClassId || it.class_id === filterClassId),
      weekDates,
      (classId) => (classId !== null ? classMap.get(classId)?.name ?? '' : ''),
    );
    return groupInterviewBlocksByDay(blocks);
  }, [interviews, filterClassId, classMap]);

  const allDisciplineNames = useMemo(() => {
    const s = new Set<string>();
    for (const ms of mergedSlots) {
      s.add(displayDiscipline(ms.slot.discipline, ms.slot.custom_discipline));
    }
    return Array.from(s).sort();
  }, [mergedSlots]);

  const totalSlots = mergedSlots.length;

  const teacherName = user ? `${user.firstname} ${user.lastname}` : undefined;

  function buildPdfSlots(): PdfSlotRow[] {
    return mergedSlots.map((ms) => ({
      day: ms.slot.day,
      start_time: ms.slot.start_time,
      end_time: ms.slot.end_time,
      discipline: ms.slot.discipline,
      custom_discipline: ms.slot.custom_discipline,
      room: ms.slot.room,
      bg_color: ms.slot.bg_color,
      border_color: ms.slot.border_color,
      className: ms.className,
      isShared: ms.isShared,
    }));
  }

  function handlePrint() {
    window.print();
  }

  function handleExportPDF() {
    openSchedulePdf({
      title: 'Mon emploi du temps',
      subtitle: filterClassId !== null
        ? classMap.get(filterClassId)?.name
        : 'Toutes les classes',
      mode: viewMode,
      day: viewMode === 'day' ? selectedDay : undefined,
      slots: buildPdfSlots(),
      teacherName,
    });
  }

  function openEditorForClass(cls: ClassItem, canEdit: boolean) {
    setEditorClass({ id: cls.id, name: cls.name, canEdit });
    setPickerOpen(false);
  }

  async function confirmDeleteSlot() {
    if (!deleteTarget) return;
    const cs = classSchedules.find((s) => s.class_id === deleteTarget.classId);
    if (!cs) {
      setDeleteTarget(null);
      return;
    }
    try {
      const updated = await schedulesApi.updateClassSchedule(
        deleteTarget.classId,
        cs.slots.filter((s) => s.id !== deleteTarget.slotId),
      );
      setClassSchedules((prev) => prev.map((s) => (s.class_id === updated.class_id ? updated : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
    } finally {
      setDeleteTarget(null);
    }
  }

  function handleInterviewClick(block: Parameters<typeof InterviewBlockCard>[0]['block']) {
    navigate('/entretien', { state: { openInterviewId: block.interview.id } });
  }

  function handleEmptyClick(day: string, startTime: string) {
    setPrefill({ day, startTime });
    if (filterClassId !== null) {
      const cls = classes.find((c) => c.id === filterClassId);
      if (cls) {
        const shared = (cls as any).shared === true;
        const canEdit = !shared || (cls as any).share_permission === 'write';
        setEditorClass({ id: cls.id, name: cls.name, canEdit });
        return;
      }
    }
    setPickerOpen(true);
  }

  const todayIdx = new Date().getDay();
  const todayName = DAYS[(todayIdx + 6) % 7] ?? 'Lundi';

  const activeDays = viewMode === 'week' ? GRID_DAYS : [selectedDay as typeof GRID_DAYS[number]] as unknown as typeof GRID_DAYS;

  return (
    <AppLayout
      title="Mon emploi du temps"
      subtitle="Vue consolidée de tous vos horaires de classe"
      actions={
        <div className="flex items-center gap-2 print:hidden">
          <button
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Nouvel horaire
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Imprimer
          </button>
          <button
            onClick={handleExportPDF}
            className="btn btn-md btn-primary"
          >
            <FileDown className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-6 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700 print:hidden">
          {error}
          <button onClick={() => setError(null)} className="ml-2 text-rose-400 hover:text-danger-600">
            <X className="inline h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      ) : totalSlots === 0 && Object.values(interviewBlocksByDay).every((b) => b.length === 0) ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center print:hidden">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Calendar className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Aucun horaire de classe défini</p>
          <p className="mt-1 text-sm text-slate-400">
            Créez un horaire pour l'une de vos classes.
          </p>
          <button
            onClick={() => setPickerOpen(true)}
            className="mt-4 btn btn-md btn-primary"
          >
            <Plus className="h-4 w-4" />
            Créer un horaire
          </button>
        </div>
      ) : (
        <>
          {/* Print header — only visible in print */}
          <div className="hidden print:block mb-6">
            <h1 className="text-2xl font-bold text-slate-900">Mon emploi du temps</h1>
            {teacherName && (
              <p className="text-sm text-slate-600 mt-1">
                {teacherName}
                {classes[0]?.school_year ? ` · ${classes[0].school_year}` : ''}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
            <div className="flex rounded-lg border border-slate-200 overflow-hidden">
              <button
                onClick={() => setViewMode('week')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm transition ${
                  viewMode === 'week' ? 'bg-slate-100 text-slate-700' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
                Semaine
              </button>
              <button
                onClick={() => setViewMode('day')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm transition ${
                  viewMode === 'day' ? 'bg-slate-100 text-slate-700' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <CalendarDays className="h-4 w-4" />
                Jour
              </button>
            </div>

            {viewMode === 'day' && (
              <select
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              >
                {GRID_DAYS.map((d) => (
                  <option key={d} value={d}>{d}{d === todayName ? ' (aujourd\'hui)' : ''}</option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-2">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={filterClassId ?? ''}
                onChange={(e) => setFilterClassId(e.target.value === '' ? null : Number(e.target.value))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              >
                <option value="">Toutes les classes</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {(cls as any).shared ? '👥 ' : ''}{cls.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="ml-auto text-xs text-slate-400">
              {totalSlots} créneau{totalSlots > 1 ? 'x' : ''} · {classSchedules.length} horaire{classSchedules.length > 1 ? 's' : ''} de classe
            </div>
          </div>

          <div className="schedule-grid-wrapper">
            {viewMode === 'week' ? (
              <WeekView
                days={activeDays}
                slotsByDay={slotsByDay}
                interviewBlocks={interviewBlocksByDay}
                emptyDays={GRID_DAYS.filter((d) => (slotsByDay[d]?.length ?? 0) === 0 && (interviewBlocksByDay[d]?.length ?? 0) === 0)}
                onEmptyClick={handleEmptyClick}
                onInterviewClick={handleInterviewClick}
                onDeleteSlot={(ms) => setDeleteTarget({ classId: ms.classId, slotId: ms.slot.id })}
              />
            ) : (
              <DayView
                day={selectedDay}
                slots={slotsByDay[selectedDay] ?? []}
                interviewBlocks={interviewBlocksByDay[selectedDay] ?? []}
                onEmptyClick={handleEmptyClick}
                onInterviewClick={handleInterviewClick}
                onDeleteSlot={(ms) => setDeleteTarget({ classId: ms.classId, slotId: ms.slot.id })}
              />
            )}
          </div>
        </>
      )}

      {/* Class picker modal — choose a class to create/edit its schedule */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setPickerOpen(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 sticky top-0 bg-white">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Nouvel horaire</h2>
                <p className="text-xs text-slate-500 mt-0.5">Choisissez la classe à éditer.</p>
              </div>
              <button onClick={() => setPickerOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-3">
              {classes.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-slate-400">
                  Aucune classe disponible. Créez d'abord une classe dans l'onglet Classes.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {classes.map((cls) => {
                    const shared = (cls as any).shared === true;
                    const canEdit = !shared || (cls as any).share_permission === 'write';
                    return (
                      <li key={cls.id}>
                        <button
                          onClick={() => openEditorForClass(cls, canEdit)}
                          className="w-full flex items-center gap-3 px-3 py-3 text-left rounded-lg transition hover:bg-slate-50"
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-50">
                            <CalendarClock className="h-4 w-4 text-primary-600" />
                          </span>
                          <span className="flex-1">
                            <span className="block text-sm font-medium text-slate-800">
                              {shared && '👥 '}{cls.name}
                            </span>
                            <span className="block text-xs text-slate-500">{cls.level} · {cls.school_year}</span>
                          </span>
                          <span className="text-xs text-slate-400">
                            {shared && !canEdit ? 'Lecture seule' : 'Éditer'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {editorClass && (
        <ClassScheduleEditor
          classId={editorClass.id}
          className={editorClass.name}
          canEdit={editorClass.canEdit}
          prefillDay={prefill?.day}
          prefillStartTime={prefill?.startTime}
          onClose={() => { setEditorClass(null); setPrefill(null); }}
          onSaved={reloadSchedules}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer cette plage horaire ?"
        message="Voulez-vous vraiment supprimer cette plage horaire ?"
        onConfirm={confirmDeleteSlot}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}

function WeekView({
  days,
  slotsByDay,
  interviewBlocks,
  emptyDays,
  onEmptyClick,
  onInterviewClick,
  onDeleteSlot,
}: {
  days: readonly string[];
  slotsByDay: Record<string, MergedSlot[]>;
  interviewBlocks: Record<string, InterviewBlock[]>;
  emptyDays: readonly string[];
  onEmptyClick?: (day: string, startTime: string) => void;
  onInterviewClick?: (block: InterviewBlock) => void;
  onDeleteSlot?: (ms: MergedSlot) => void;
}) {
  const hours: number[] = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hours.push(h);
  const gridHeight = (END_HOUR - START_HOUR) * HOUR_HEIGHT;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm print:shadow-none print:border-slate-300">
      <div className="min-w-[760px]">
        <div className="grid border-b border-slate-200 bg-slate-50 print:bg-white" style={{ gridTemplateColumns: `64px repeat(${days.length}, 1fr)` }}>
          <div className="px-1 py-2 text-[10px] font-semibold text-slate-400 text-center border-r border-slate-200">
            Heure
          </div>
          {days.map((day) => (
            <div
              key={day}
              className="py-2 text-center text-xs font-semibold text-slate-700 border-r border-slate-200 last:border-r-0"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="relative grid" style={{ gridTemplateColumns: `64px repeat(${days.length}, 1fr)` }}>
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

          {days.map((day) => {
            const daySlots = (slotsByDay[day] ?? []).slice().sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time));
            return (
              <div
                key={day}
                className="relative border-r border-slate-200 last:border-r-0 cursor-pointer hover:bg-slate-50/50 transition overflow-hidden"
                style={{ height: gridHeight }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickY = e.clientY - rect.top;
                  const hour = START_HOUR + Math.floor(clickY / HOUR_HEIGHT);
                  onEmptyClick?.(day, `${String(hour).padStart(2, '0')}:00`);
                }}
              >
                {hours.slice(0, -1).map((h) => (
                  <div
                    key={h}
                    className="absolute left-0 right-0 border-b border-slate-100 pointer-events-none"
                    style={{ top: (h - START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                  />
                ))}

                {daySlots.map((ms) => {
                  const slot = ms.slot;
                  const startMin = timeToGridMinutes(slot.start_time);
                  const endMin = timeToGridMinutes(slot.end_time);
                  const top = (startMin / 60) * HOUR_HEIGHT;
                  const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 24);
                  return (
                    <SlotCard
                      key={ms.key}
                      slot={slot}
                      className={ms.className}
                      isShared={ms.isShared}
                      top={top}
                      height={height}
                      canEdit={ms.canEdit}
                      onDelete={onDeleteSlot ? () => onDeleteSlot(ms) : undefined}
                    />
                  );
                })}

                {(interviewBlocks[day] ?? []).map((block) => {
                  const startMin = timeToGridMinutes(block.start_time);
                  const endMin = timeToGridMinutes(block.end_time);
                  const top = (startMin / 60) * HOUR_HEIGHT;
                  const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 24);
                  return (
                    <InterviewBlockCard
                      key={`interview-${block.interview.id}`}
                      block={block}
                      top={top}
                      height={height}
                      onClick={() => onInterviewClick?.(block)}
                    />
                  );
                })}

                {daySlots.length === 0 && (interviewBlocks[day]?.length ?? 0) === 0 && (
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
  );
}

function DayView({
  day,
  slots,
  interviewBlocks,
  onEmptyClick,
  onInterviewClick,
  onDeleteSlot,
}: {
  day: string;
  slots: MergedSlot[];
  interviewBlocks: InterviewBlock[];
  onEmptyClick?: (day: string, startTime: string) => void;
  onInterviewClick?: (block: InterviewBlock) => void;
  onDeleteSlot?: (ms: MergedSlot) => void;
}) {
  const hours: number[] = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hours.push(h);
  const gridHeight = (END_HOUR - START_HOUR) * HOUR_HEIGHT;
  const sorted = slots.slice().sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm print:shadow-none print:border-slate-300">
        <div className="min-w-[400px]">
          <div className="grid border-b border-slate-200 bg-slate-50 print:bg-white" style={{ gridTemplateColumns: `64px 1fr` }}>
            <div className="px-1 py-2 text-[10px] font-semibold text-slate-400 text-center border-r border-slate-200">
              Heure
            </div>
            <div className="py-2 text-center text-sm font-semibold text-slate-700">
              {day}
            </div>
          </div>

          <div className="relative grid" style={{ gridTemplateColumns: `64px 1fr` }}>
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

            <div
              className="relative cursor-pointer hover:bg-slate-50/50 transition overflow-hidden"
              style={{ height: gridHeight }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const clickY = e.clientY - rect.top;
                const hour = START_HOUR + Math.floor(clickY / HOUR_HEIGHT);
                onEmptyClick?.(day, `${String(hour).padStart(2, '0')}:00`);
              }}
            >
              {hours.slice(0, -1).map((h) => (
                <div
                  key={h}
                  className="absolute left-0 right-0 border-b border-slate-100 pointer-events-none"
                  style={{ top: (h - START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                />
              ))}

              {sorted.map((ms) => {
                const slot = ms.slot;
                const startMin = timeToGridMinutes(slot.start_time);
                const endMin = timeToGridMinutes(slot.end_time);
                const top = (startMin / 60) * HOUR_HEIGHT;
                const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 32);
                return (
                  <SlotCard
                    key={ms.key}
                    slot={slot}
                    className={ms.className}
                    isShared={ms.isShared}
                    top={top}
                    height={height}
                    detailed
                    canEdit={ms.canEdit}
                    onDelete={onDeleteSlot ? () => onDeleteSlot(ms) : undefined}
                  />
                );
              })}

              {interviewBlocks.map((block) => {
                const startMin = timeToGridMinutes(block.start_time);
                const endMin = timeToGridMinutes(block.end_time);
                const top = (startMin / 60) * HOUR_HEIGHT;
                const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 32);
                return (
                  <InterviewBlockCard
                    key={`interview-${block.interview.id}`}
                    block={block}
                    top={top}
                    height={height}
                    onClick={() => onInterviewClick?.(block)}
                  />
                );
              })}

              {sorted.length === 0 && (
                <div className="absolute inset-2 rounded-lg border-2 border-dashed border-slate-100 flex items-center justify-center text-sm text-slate-300 pointer-events-none">
                  Aucun cours ce jour
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Day summary list */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
        <h3 className="text-sm font-semibold text-slate-700 mb-3">
          {day} — {sorted.length} cours{interviewBlocks.length > 0 ? ` · ${interviewBlocks.length} entretien${interviewBlocks.length > 1 ? 's' : ''}` : ''}
        </h3>
        <div className="space-y-2">
          {interviewBlocks.map((block) => (
            <button
              key={`interview-${block.interview.id}`}
              type="button"
              onClick={() => onInterviewClick?.(block)}
              className="w-full rounded-lg border-l-4 p-2.5 text-sm text-left transition hover:shadow-sm"
              style={{ borderColor: '#22c55e', backgroundColor: '#f0fdf4' }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <Clock className="h-3 w-3" />
                {block.start_time} – {block.end_time}
              </div>
              <div className="mt-1 font-semibold text-slate-800 flex items-center gap-1.5">
                <Handshake className="h-3.5 w-3.5 text-emerald-600" />
                Entretien : {block.interview.main_subject || 'Sans sujet'}
              </div>
              {block.className && <div className="mt-0.5 text-xs text-slate-600">{block.className}</div>}
            </button>
          ))}
          {sorted.map((ms) => (
            <div
              key={ms.key}
              className="rounded-lg border-l-4 p-2.5 text-sm"
              style={{ borderColor: ms.slot.border_color, backgroundColor: ms.slot.bg_color + '40' }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Clock className="h-3 w-3" />
                {ms.slot.start_time} – {ms.slot.end_time}
              </div>
              <div className="mt-1 font-semibold text-slate-800">
                {displayDiscipline(ms.slot.discipline, ms.slot.custom_discipline)}
              </div>
              <div className="mt-0.5 text-xs text-slate-600 flex items-center gap-1.5">
                {ms.isShared && <Users className="h-3 w-3" />}
                {ms.className}
                {ms.slot.room && <span>· {ms.slot.room}</span>}
              </div>
            </div>
          ))}
          {sorted.length === 0 && (
            <p className="text-sm text-slate-400">Aucun cours programmé.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function SlotCard({
  slot,
  className,
  isShared,
  top,
  height,
  detailed,
  canEdit,
  onDelete,
}: {
  slot: ClassScheduleSlot;
  className: string;
  isShared: boolean;
  top: number;
  height: number;
  detailed?: boolean;
  canEdit?: boolean;
  onDelete?: () => void;
}) {
  const isShort = height < 44;
  const isVeryShort = height < 30;
  const textColor = readableTextColor(slot.bg_color);

  return (
    <div
      className="absolute left-1 right-1 rounded-lg overflow-hidden z-10"
      style={{
        top,
        height,
        backgroundColor: slot.bg_color,
        border: `2px solid ${slot.border_color}`,
      }}
      onClick={(e) => e.stopPropagation()}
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
      <div className="flex items-center gap-0.5 px-1.5 pt-1 text-[9px] font-semibold" style={{ color: textColor, opacity: 0.8 }}>
        <Clock className="h-2.5 w-2.5" />
        {slot.start_time}–{slot.end_time}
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
    </div>
  );
}
