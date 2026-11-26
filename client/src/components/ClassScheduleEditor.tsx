import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Pencil, Trash2, X, Clock, Loader2, Save, Calendar, Printer, FileDown, BookOpen,
} from 'lucide-react';
import {
  schedulesApi,
  userPreferencesApi,
  type ClassScheduleItem,
  type ClassScheduleSlot,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { openSchedulePdf, type PdfSlotRow } from '@/lib/schedule-pdf';
import InterviewBlockCard from '@/components/InterviewBlockCard';
import { buildInterviewBlocks, getCurrentWeekDates, groupInterviewBlocksByDay, type InterviewBlock } from '@/lib/schedule-interviews';
import { interviewsApi } from '@/lib/api';
import {
  DAYS,
  GRID_DAYS,
  DEFAULT_DISCIPLINES,
  OTHER_DISCIPLINE,
  BG_COLOR_PALETTE,
  BORDER_COLOR_PALETTE,
  DEFAULT_SLOT_BG,
  DEFAULT_SLOT_BORDER,
  START_HOUR,
  END_HOUR,
  SCHEDULE_HOUR_HEIGHT as HOUR_HEIGHT,
  timeToGridMinutes,
  generateSlotId,
  snapToHalfHour,
  minutesToTime,
} from '@/lib/schedule-types';

function displayDiscipline(d: string, custom: string): string {
  if (d === OTHER_DISCIPLINE && custom.trim()) return custom.trim();
  return d;
}

const EMPTY_SLOT: Omit<ClassScheduleSlot, 'id'> = {
  day: 'Lundi',
  start_time: '08:00',
  end_time: '09:00',
  discipline: 'Français',
  custom_discipline: '',
  teacher_id: null,
  room: '',
  bg_color: DEFAULT_SLOT_BG,
  border_color: DEFAULT_SLOT_BORDER,
  recurring_specifics: '',
};

interface Props {
  classId: number;
  className: string;
  canEdit: boolean;
  onClose: () => void;
  onSaved?: () => void;
  prefillDay?: string;
  prefillStartTime?: string;
  // YP-53 : ouvrir directement le formulaire d'édition de cette plage (clic dans l'horaire global).
  editSlotId?: string;
  // YP-53 : refermer l'éditeur et revenir à l'horaire global après une sauvegarde réussie.
  closeOnSave?: boolean;
}

export default function ClassScheduleEditor({ classId, className, canEdit, onClose, onSaved, prefillDay, prefillStartTime, editSlotId, closeOnSave }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isSpecialist, setIsSpecialist] = useState(false);
  const [schedule, setSchedule] = useState<ClassScheduleItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingSlot, setEditingSlot] = useState<ClassScheduleSlot | null>(null);
  const [editIndex, setEditIndex] = useState<number | -1>(-1);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [interviewBlocks, setInterviewBlocks] = useState<Record<string, InterviewBlock[]>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await schedulesApi.getClassSchedule(classId);
      setSchedule(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    load();
  }, [load]);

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await interviewsApi.list();
        if (cancelled) return;
        const blocks = buildInterviewBlocks(list, getCurrentWeekDates(), () => className);
        setInterviewBlocks(groupInterviewBlocksByDay(blocks));
      } catch {
        if (!cancelled) setInterviewBlocks({});
      }
    })();
    return () => { cancelled = true; };
  }, [className]);

  useEffect(() => {
    if (prefillDay && prefillStartTime && canEdit && !loading && !editingSlot) {
      openCreate(prefillDay, prefillStartTime);
    }
  }, [prefillDay, prefillStartTime, canEdit, loading]);

  // YP-53 : clic direct sur une plage de l'horaire global → formulaire d'édition immédiat.
  useEffect(() => {
    if (editSlotId && canEdit && !loading && !editingSlot) {
      const list = schedule?.slots ?? [];
      const idx = list.findIndex((s) => s.id === editSlotId);
      if (idx >= 0) openEdit(list[idx], idx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editSlotId, canEdit, loading, schedule]);

  const slots: ClassScheduleSlot[] = schedule?.slots ?? [];

  async function persist(newSlots: ClassScheduleSlot[]) {
    setSaving(true);
    setError(null);
    try {
      const updated = await schedulesApi.updateClassSchedule(classId, newSlots);
      setSchedule(updated);
      onSaved?.();
      // YP-53 : flux « clic direct sur une plage » → retour automatique à l'horaire global.
      if (closeOnSave) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  }

  function handleExportPDF() {
    const rows: PdfSlotRow[] = slots.map((s) => ({
      day: s.day,
      start_time: s.start_time,
      end_time: s.end_time,
      discipline: s.discipline,
      custom_discipline: s.custom_discipline,
      room: s.room,
      bg_color: s.bg_color,
      border_color: s.border_color,
    }));
    openSchedulePdf({
      title: `Horaire — ${className}`,
      subtitle: canEdit ? undefined : 'Lecture seule (classe partagée)',
      mode: 'week',
      slots: rows,
      teacherName: user ? `${user.firstname} ${user.lastname}` : undefined,
    });
  }

  function openCreate(day?: string, startTime?: string) {
    const startMin = startTime ? snapToHalfHour(timeToGridMinutes(startTime)) : 0;
    const startStr = startTime ?? '08:00';
    const endStr = startTime
      ? minutesToTime(startMin + START_HOUR * 60 + 60)
      : '09:00';
    const slot: ClassScheduleSlot = {
      ...EMPTY_SLOT,
      id: generateSlotId(),
      day: day ?? 'Lundi',
      start_time: startStr,
      end_time: endStr,
      ...(isSpecialist && { include_in_journal: true }),
    };
    setEditingSlot(slot);
    setEditIndex(-1);
  }

  function openEdit(slot: ClassScheduleSlot, index: number) {
    setEditingSlot({ ...slot });
    setEditIndex(index);
  }

  function saveSlot() {
    if (!editingSlot) return;
    if (!editingSlot.discipline) {
      setError('La discipline est obligatoire');
      return;
    }
    if (editingSlot.discipline === OTHER_DISCIPLINE && !editingSlot.custom_discipline.trim()) {
      setError('Veuillez saisir le nom de la discipline personnalisée');
      return;
    }
    if (editingSlot.start_time >= editingSlot.end_time) {
      setError("L'heure de fin doit être après l'heure de début");
      return;
    }

    let newSlots: ClassScheduleSlot[];
    if (editIndex >= 0) {
      newSlots = slots.map((s, i) => (i === editIndex ? editingSlot : s));
    } else {
      newSlots = [...slots, editingSlot];
    }
    newSlots.sort((a, b) => {
      const d = DAYS.indexOf(a.day as typeof DAYS[number]) - DAYS.indexOf(b.day as typeof DAYS[number]);
      if (d !== 0) return d;
      return a.start_time.localeCompare(b.start_time);
    });

    persist(newSlots);
    setEditingSlot(null);
    setEditIndex(-1);
    setError(null);
  }

  function deleteSlot(index: number) {
    setPendingDelete(index);
  }

  function confirmDelete() {
    if (pendingDelete === null) return;
    persist(slots.filter((_, i) => i !== pendingDelete));
    setPendingDelete(null);
  }

  function updateEditing(field: keyof ClassScheduleSlot, value: unknown) {
    if (!editingSlot) return;
    setEditingSlot({ ...editingSlot, [field]: value });
  }

  const hours: number[] = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hours.push(h);
  const gridHeight = (END_HOUR - START_HOUR) * HOUR_HEIGHT;

  const slotsByDay: Record<string, ClassScheduleSlot[]> = {};
  for (const day of DAYS) slotsByDay[day] = slots.filter((s) => s.day === day);

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-6xl rounded-2xl bg-white shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 sticky top-0 bg-white z-30">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Horaire de classe — {className}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {canEdit ? 'Vous pouvez modifier cet horaire.' : 'Lecture seule (classe partagée).'}
              {schedule && <span className="ml-2">· ClassSchedule #{schedule.id}</span>}
              {!schedule && !loading && <span className="ml-2">· Aucun horaire enregistré</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 print:hidden"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimer
            </button>
            <button
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-primary-700 print:hidden"
            >
              <FileDown className="h-3.5 w-3.5" />
              PDF
            </button>
            <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600 print:hidden">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="px-6 py-5">
          {error && (
            <div className="mb-4 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
            </div>
          ) : slots.length === 0 && !editingSlot ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Calendar className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucun horaire pour cette classe</p>
              <p className="mt-1 text-sm text-slate-400">
                {canEdit ? 'Ajoutez des créneaux pour alimenter le journal de classe.' : 'Le propriétaire n\'a pas encore défini d\'horaire.'}
              </p>
              {canEdit && (
                <button
                  onClick={() => openCreate()}
                  className="mt-4 btn btn-md btn-primary"
                >
                  <Plus className="h-4 w-4" />
                  Ajouter un créneau
                </button>
              )}
            </div>
          ) : (
            <>
              {saving && (
                <div className="mb-3 flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sauvegarde...
                </div>
              )}

              <div className="relative isolate overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="min-w-[760px]">
                  <div className="grid border-b border-slate-200 bg-slate-50" style={{ gridTemplateColumns: `64px repeat(${GRID_DAYS.length}, 1fr)` }}>
                    <div className="px-1 py-2 text-[10px] font-semibold text-slate-400 text-center border-r border-slate-200">
                      Heure
                    </div>
                    {GRID_DAYS.map((day) => (
                      <div
                        key={day}
                        className="py-2 text-center text-xs font-semibold text-slate-700 border-r border-slate-200 last:border-r-0 flex items-center justify-center gap-1.5"
                      >
                        {day}
                        {canEdit && (
                          <button
                            onClick={() => openCreate(day, '08:00')}
                            className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-primary-50 border border-primary-200 text-primary-600 transition hover:bg-primary-100 hover:border-primary-300"
                            title={`Ajouter une plage le ${day}`}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="relative grid" style={{ gridTemplateColumns: `64px repeat(${GRID_DAYS.length}, 1fr)` }}>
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

                    {GRID_DAYS.map((day) => {
                      const daySlots = (slotsByDay[day] ?? []).slice().sort((a, b) => a.start_time.localeCompare(b.start_time));
                      return (
                        <div
                          key={day}
                          className="relative border-r border-slate-200 last:border-r-0 cursor-pointer hover:bg-slate-50/40 transition overflow-hidden"
                          style={{ height: gridHeight }}
                          onClick={(e) => {
                            if (!canEdit) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const clickY = e.clientY - rect.top;
                            const hour = START_HOUR + Math.floor(clickY / HOUR_HEIGHT);
                            openCreate(day, `${String(hour).padStart(2, '0')}:00`);
                          }}
                        >
                          {hours.slice(0, -1).map((h) => (
                            <div
                              key={h}
                              className="absolute left-0 right-0 border-b border-slate-100 pointer-events-none"
                              style={{ top: (h - START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                            />
                          ))}

                          {daySlots.map((slot) => {
                            const startMin = timeToGridMinutes(slot.start_time);
                            const endMin = timeToGridMinutes(slot.end_time);
                            const top = (startMin / 60) * HOUR_HEIGHT;
                            const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 20);
                            const idx = slots.indexOf(slot);
                            return (
                              <div
                                key={slot.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (canEdit) openEdit(slot, idx);
                                }}
                                className="group absolute left-1 right-1 rounded-lg overflow-hidden cursor-pointer transition hover:shadow-md z-10"
                                style={{
                                  top,
                                  height,
                                  backgroundColor: slot.bg_color,
                                  border: `2px solid ${slot.border_color}`,
                                }}
                              >
                                <div className="flex items-start justify-between gap-1 px-1.5 pt-1">
                                  <div className="flex items-center gap-0.5 text-[9px] font-semibold" style={{ color: slot.border_color }}>
                                    <Clock className="h-2.5 w-2.5" />
                                    {slot.start_time}
                                  </div>
                                  {canEdit && (
                                    <button
                                      onClick={(e) => { e.stopPropagation(); deleteSlot(idx); }}
                                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-danger-500 transition flex-shrink-0"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                                <div className="px-1.5 text-[11px] font-bold text-slate-800 leading-tight">
                                  {displayDiscipline(slot.discipline, slot.custom_discipline)}
                                </div>
                                {slot.room && (
                                  <div className="px-1.5 mt-0.5 text-[9px] text-slate-500 truncate">Salle: {slot.room}</div>
                                )}
                              </div>
                            );
                          })}

                          {(interviewBlocks[day] ?? []).map((block) => {
                            const startMin = timeToGridMinutes(block.start_time);
                            const endMin = timeToGridMinutes(block.end_time);
                            const top = (startMin / 60) * HOUR_HEIGHT;
                            const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT, 20);
                            return (
                              <InterviewBlockCard
                                key={`interview-${block.interview.id}`}
                                block={block}
                                top={top}
                                height={height}
                                onClick={() => {
                                  if (!canEdit) return;
                                  navigate('/entretien', { state: { openInterviewId: block.interview.id } });
                                }}
                              />
                            );
                          })}

                          {daySlots.length === 0 && (interviewBlocks[day]?.length ?? 0) === 0 && (
                            <div className="absolute inset-2 rounded-lg border-2 border-dashed border-slate-100 flex items-center justify-center text-xs text-slate-300 pointer-events-none">
                              <Plus className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {editingSlot && (
          <SlotEditModal
            slot={editingSlot}
            isNew={editIndex < 0}
            isSpecialist={isSpecialist}
            onChange={updateEditing}
            onSave={saveSlot}
            onClose={() => { setEditingSlot(null); setEditIndex(-1); setError(null); }}
          />
        )}
      </div>
    </div>

    {pendingDelete !== null && (
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setPendingDelete(null)} />
            <div className="relative w-full max-w-md rounded-2xl bg-white shadow-xl p-6">
              <h3 className="text-lg font-semibold text-slate-900">Supprimer la plage horaire ?</h3>
              <p className="mt-2 text-sm text-slate-600">
                Voulez-vous vraiment supprimer cette plage horaire ? Cette action est irréversible.
              </p>
              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  onClick={() => setPendingDelete(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  onClick={confirmDelete}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        )}
    </>
  );
}

function SlotEditModal({
  slot,
  isNew,
  isSpecialist,
  onChange,
  onSave,
  onClose,
}: {
  slot: ClassScheduleSlot;
  isNew: boolean;
  isSpecialist: boolean;
  onChange: (field: keyof ClassScheduleSlot, value: unknown) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 sticky top-0 bg-white z-10">
          <h2 className="text-lg font-semibold text-slate-900">
            {isNew ? 'Nouveau créneau' : 'Modifier le créneau'}
          </h2>
          <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Jour</label>
              <select
                value={slot.day}
                onChange={(e) => onChange('day', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              >
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Début</label>
              <input
                type="time"
                value={slot.start_time}
                onChange={(e) => onChange('start_time', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Fin</label>
              <input
                type="time"
                value={slot.end_time}
                onChange={(e) => onChange('end_time', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Discipline</label>
            <select
              value={slot.discipline}
              onChange={(e) => onChange('discipline', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            >
              {DEFAULT_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            {slot.discipline === OTHER_DISCIPLINE && (
              <input
                type="text"
                value={slot.custom_discipline}
                onChange={(e) => onChange('custom_discipline', e.target.value)}
                placeholder="Nom de la discipline"
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Salle</label>
            <input
              type="text"
              value={slot.room}
              onChange={(e) => onChange('room', e.target.value)}
              placeholder="Ex: B12"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Spécificités récurrentes</label>
            <p className="text-[11px] text-slate-400 mb-1.5">Apparaissent automatiquement dans le journal de classe pour chaque leçon de cette plage. Ex: « Prévoir les maillots et linges ».</p>
            <textarea
              value={slot.recurring_specifics ?? ''}
              onChange={(e) => onChange('recurring_specifics', e.target.value)}
              placeholder="Spécificités récurrentes pour cette plage..."
              rows={2}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
            />
          </div>

          {isSpecialist && (
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 cursor-pointer select-none hover:border-slate-300 transition">
              <input
                type="checkbox"
                checked={slot.include_in_journal === true}
                onChange={(e) => onChange('include_in_journal', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
              <BookOpen className="h-4 w-4 text-slate-500" />
              <span className="text-sm font-medium text-slate-700">Inclure dans mon journal</span>
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur de fond</label>
              <div className="flex flex-wrap gap-1.5">
                {BG_COLOR_PALETTE.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => onChange('bg_color', c.value)}
                    className={`h-7 w-7 rounded-lg border-2 transition hover:scale-110 ${
                      slot.bg_color === c.value ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'
                    }`}
                    style={{ backgroundColor: c.value }}
                    title={c.name}
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur de bordure</label>
              <div className="flex flex-wrap gap-1.5">
                {BORDER_COLOR_PALETTE.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => onChange('border_color', c.value)}
                    className={`h-7 w-7 rounded-lg border-2 transition hover:scale-110 ${
                      slot.border_color === c.value ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'
                    }`}
                    style={{ backgroundColor: c.value }}
                    title={c.name}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 sticky bottom-0 bg-white">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            onClick={onSave}
            className="btn btn-md btn-primary"
          >
            <Save className="h-4 w-4" />
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}
