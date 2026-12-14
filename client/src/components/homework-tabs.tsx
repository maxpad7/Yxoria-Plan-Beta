import { useState, useEffect, useMemo } from 'react';
import {
  BookCheck, Plus, Trash2, FileDown, X, ChevronLeft, ChevronRight,
  Pencil as PencilIcon, MessageCircle, Laptop, Users,
  AlertTriangle, Eye, EyeOff, AlertCircle, Mail, Dumbbell, XCircle, Check,
} from 'lucide-react';
import {
  homeworkApi,
  homeworkOverrideApi, homeworkStudentWeekApi, homeworkOptionsApi,
  type HomeworkItem, type HomeworkCreateBody, type HomeworkType,
  type HomeworkOverrideItem, type MissingHomework, type ClassItem, type StudentItem,
} from '@/lib/api';
import { DEFAULT_DISCIPLINES, OTHER_DISCIPLINE } from '@/lib/schedule-types';
import ConfirmDialog from '@/components/ConfirmDialog';
import NotifyColleaguesButton, { newNotifyIntention } from '@/components/NotifyColleaguesButton';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';

const HOMEWORK_DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'] as const;

const HW_BG_COLORS = [
  { name: 'Bleu', value: '#dbeafe' }, { name: 'Rouge', value: '#fee2e2' },
  { name: 'Vert', value: '#dcfce7' }, { name: 'Jaune', value: '#fef9c3' },
  { name: 'Orange', value: '#fed7aa' }, { name: 'Rose', value: '#fce7f3' },
  { name: 'Violet', value: '#ede9fe' }, { name: 'Brun', value: '#fef3c7' },
  { name: 'Noir', value: '#e2e8f0' }, { name: 'Blanc', value: '#ffffff' },
  { name: 'Gris', value: '#f1f5f9' },
];

const HW_BORDER_COLORS = [
  { name: 'Bleu', value: '#3b82f6' }, { name: 'Rouge', value: '#ef4444' },
  { name: 'Vert', value: '#22c55e' }, { name: 'Jaune', value: '#eab308' },
  { name: 'Orange', value: '#f97316' }, { name: 'Rose', value: '#ec4899' },
  { name: 'Violet', value: '#8b5cf6' }, { name: 'Brun', value: '#92400e' },
  { name: 'Noir', value: '#1e293b' }, { name: 'Blanc', value: '#cbd5e1' },
  { name: 'Gris', value: '#64748b' },
];

const HOMEWORK_TYPES: { value: HomeworkType; label: string; icon: typeof PencilIcon }[] = [
  { value: 'written', label: 'Devoir écrit', icon: PencilIcon },
  { value: 'oral', label: 'Devoir oral', icon: MessageCircle },
  { value: 'digital', label: 'Devoir numérique', icon: Laptop },
  { value: 'event', label: 'Événement', icon: AlertCircle },
  { value: 'admin', label: 'Tâche administrative', icon: Mail },
  { value: 'sport', label: 'Sport', icon: Dumbbell },
];

export function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getNextWeekMonday(): Date {
  const monday = getMonday(new Date());
  monday.setDate(monday.getDate() + 7);
  return monday;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatWeekRange(monday: Date): string {
  const friday = addDays(monday, 4);
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
  return `${monday.toLocaleDateString('fr-FR', opts)} – ${friday.toLocaleDateString('fr-FR', opts)}`;
}

export function dateForDay(monday: Date, dayIndex: number): Date {
  return addDays(monday, dayIndex);
}

export { HOMEWORK_DAYS, HW_BG_COLORS, HW_BORDER_COLORS, HOMEWORK_TYPES };

export function getWeekStartFromDate(dateStr: string): Date {
  const d = new Date(dateStr + 'T00:00:00');
  return getMonday(d);
}

export function formatWeekRangeFromStr(weekStartStr: string): string {
  return formatWeekRange(getMonday(new Date(weekStartStr + 'T00:00:00')));
}

export function displayDiscipline(hw: { discipline: string; custom_discipline?: string }): string {
  if (hw.discipline === OTHER_DISCIPLINE && hw.custom_discipline) return hw.custom_discipline;
  return hw.discipline;
}


// Fiche options state
export interface FicheOptionsState {
  parent_remarks: boolean;
  student_remarks: boolean;
  teacher_signature: boolean;
  student_signature: boolean;
  parent_signature: boolean;
}

export const defaultFicheOptions: FicheOptionsState = {
  parent_remarks: false,
  student_remarks: false,
  teacher_signature: false,
  student_signature: false,
  parent_signature: false,
};

// Generate the writing lines HTML for PDF (5 lines, interligne 2.0)
export function writingLinesHtml(label: string): string {
  return `<div class="writing-section"><div class="writing-label">${label}</div>
    <div class="writing-lines">
      <div class="wline"></div><div class="wline"></div><div class="wline"></div>
      <div class="wline"></div><div class="wline"></div>
    </div></div>`;
}

// Generate signature line HTML for PDF
export function signatureLineHtml(label: string): string {
  return `<div class="sig-section"><div class="sig-label">${label}</div><div class="sig-line"></div></div>`;
}

// Shared PDF CSS
export const PDF_CSS = `*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Poppins',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;padding:32px;max-width:800px;margin:0 auto}.header{border-bottom:2px solid #2563eb;padding-bottom:16px;margin-bottom:24px}.header h1{font-size:22px;color:#2563eb;margin-bottom:4px}.header .meta{font-size:13px;color:#64748b}.day-section{margin-bottom:20px;page-break-inside:avoid}.day-header{font-size:15px;font-weight:700;color:#2563eb;margin-bottom:8px;padding-bottom:4px;border-bottom:1px solid #e2e8f0}.hw-item{border-radius:8px;padding:12px;margin-bottom:8px}.hw-type{font-size:10px;font-weight:600;color:#64748b;text-transform:uppercase}.hw-discipline{font-size:14px;font-weight:700;margin-top:2px}.hw-content{font-size:13px;color:#334155;margin-top:4px;white-space:pre-wrap}.hw-notes{font-size:12px;color:#64748b;margin-top:6px}.carry{font-size:9px;background:#f97316;color:#fff;padding:1px 6px;border-radius:8px}.personalized{font-size:9px;background:#6366f1;color:#fff;padding:1px 6px;border-radius:8px}.writing-section{margin-top:16px;page-break-inside:avoid}.writing-label{font-size:12px;font-weight:600;color:#475569;margin-bottom:8px}.writing-lines{border:1px solid #cbd5e1;border-radius:8px;padding:12px}.wline{border-bottom:1px solid #cbd5e1;height:32px}.wline:last-child{border-bottom:none}.sig-section{margin-top:16px;display:flex;align-items:flex-end;gap:12px;page-break-inside:avoid}.sig-label{font-size:12px;font-weight:600;color:#475569;white-space:nowrap}.sig-line{flex:1;border-bottom:1px solid #334155;height:24px}.student-remarks{margin-top:16px;padding:12px;border:1px solid #c7d2fe;border-radius:8px;background:#f0f0ff}.student-remarks-label{font-size:12px;font-weight:600;color:#4338ca;margin-bottom:6px}.student-remarks-text{font-size:13px;color:#334155;white-space:pre-wrap}@media print{body{padding:16px}${PDF_PAGE_MARGIN_BOTTOM}}${PDF_PRINT_FOOTER_CSS}`;

// Build homework item HTML for PDF
export function hwItemHtml(
  hw: HomeworkItem,
  typeLabel: string,
  contentOverride?: string,
  remarksOverride?: string,
  showPersonalizedBadge = false,
): string {
  const content = contentOverride || hw.content;
  const remarks = remarksOverride || hw.teacher_notes;
  const disc = displayDiscipline(hw);
  return `<div class="hw-item" style="background:${hw.bg_color};border:2px solid ${hw.border_color};">
    <div class="hw-type">${typeLabel}${hw.carried_over ? ' <span class="carry">Reporté</span>' : ''}${showPersonalizedBadge ? ' <span class="personalized">Personnalisé</span>' : ''}</div>
    <div class="hw-discipline">${disc}</div>
    <div class="hw-content">${(content || '').replace(/</g, '&lt;')}</div>
    ${remarks ? `<div class="hw-notes"><em>Remarques: ${(remarks).replace(/</g, '&lt;')}</em></div>` : ''}
  </div>`;
}

export function openPrintWindow(html: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}

// ===== FICHE TAB COMPONENT =====

interface HomeworkForm {
  day_of_week: string;
  discipline: string;
  custom_discipline: string;
  content: string;
  homework_type: HomeworkType;
  bg_color: string;
  border_color: string;
  teacher_notes: string;
}

function emptyForm(day: string): HomeworkForm {
  return { day_of_week: day, discipline: '', custom_discipline: '', content: '', homework_type: 'written', bg_color: '#dbeafe', border_color: '#3b82f6', teacher_notes: '' };
}

interface FicheTabProps {
  classes: ClassItem[];
  students: StudentItem[];
  homeworks: HomeworkItem[];
  selectedClassId: number | null;
  setSelectedClassId: (id: number | null) => void;
  weekStart: Date;
  setWeekStart: (d: Date) => void;
  loading: boolean;
  activeYearId: number | null;
  activeYearName: string;
  selectedClassName: string;
  loadHomeworks: () => Promise<void>;
  loadStudents: () => Promise<void>;
}

export function FicheTab(props: FicheTabProps) {
  const { classes, homeworks, selectedClassId, setSelectedClassId, weekStart, setWeekStart, loading, activeYearId, activeYearName, selectedClassName, loadHomeworks } = props;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHw, setEditingHw] = useState<HomeworkItem | null>(null);
  const [form, setForm] = useState<HomeworkForm>(emptyForm('Lundi'));
  const [saving, setSaving] = useState(false);
  const [notesEnabled, setNotesEnabled] = useState(false);

  const [ficheOptions, setFicheOptions] = useState<FicheOptionsState>(defaultFicheOptions);
  const [optionsLoaded, setOptionsLoaded] = useState(false);

  // YP-93F2 : notification volontaire des collègues après sauvegarde confirmée.
  // Liée au devoir précis créé/modifié (ID confirmé), jamais à la classe/semaine
  // seuls ; les différenciations ne déclenchent rien (flux saveOverride etc.).
  const [notifyTarget, setNotifyTarget] = useState<{ record_id: number; class_id: number | null } | null>(null);
  const [notifyAction, setNotifyAction] = useState<'created' | 'updated'>('created');
  const [notifyIntention, setNotifyIntention] = useState('');

  const weekStartStr = formatDate(weekStart);

  // Group homeworks by day
  const homeworksByDay = useMemo(() => {
    const map: Record<string, HomeworkItem[]> = {};
    for (const day of HOMEWORK_DAYS) map[day] = [];
    for (const hw of homeworks) if (map[hw.day_of_week]) map[hw.day_of_week].push(hw);
    return map;
  }, [homeworks]);

  // Load fiche options
  useEffect(() => {
    if (!selectedClassId) { setFicheOptions(defaultFicheOptions); setOptionsLoaded(false); return; }
    setOptionsLoaded(false);
    (async () => {
      try {
        const opts = await homeworkOptionsApi.get(selectedClassId, weekStartStr);
        if (opts) {
          setFicheOptions({
            parent_remarks: opts.parent_remarks,
            student_remarks: opts.student_remarks,
            teacher_signature: opts.teacher_signature,
            student_signature: opts.student_signature,
            parent_signature: opts.parent_signature,
          });
        } else {
          setFicheOptions(defaultFicheOptions);
        }
      } catch {
        setFicheOptions(defaultFicheOptions);
      } finally {
        setOptionsLoaded(true);
      }
    })();
  }, [selectedClassId, weekStartStr]);

  // Save fiche options
  async function saveFicheOptions(newOpts: FicheOptionsState) {
    setFicheOptions(newOpts);
    if (!selectedClassId) return;
    try {
      await homeworkOptionsApi.save({
        class_id: selectedClassId,
        week_start: weekStartStr,
        ...newOpts,
      });
    } catch { /* ignore */ }
  }

  function updateForm<K extends keyof HomeworkForm>(key: K, value: HomeworkForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function openNewHomework(day: string) {
    setEditingHw(null);
    setForm(emptyForm(day));
    setNotesEnabled(false);
    setModalOpen(true);
  }

  function openEditHomework(hw: HomeworkItem) {
    setEditingHw(hw);
    setForm({
      day_of_week: hw.day_of_week, discipline: hw.discipline, custom_discipline: hw.custom_discipline ?? '', content: hw.content,
      homework_type: hw.homework_type, bg_color: hw.bg_color, border_color: hw.border_color,
      teacher_notes: hw.teacher_notes,
    });
    setNotesEnabled(!!hw.teacher_notes);
    setModalOpen(true);
  }

  async function handleSave() {
    if (!selectedClassId || !form.discipline || !form.content) return;
    setSaving(true);
    try {
      const body: HomeworkCreateBody = {
        school_year_id: activeYearId ?? null,
        class_id: selectedClassId,
        week_start: weekStartStr,
        day_of_week: form.day_of_week, discipline: form.discipline, custom_discipline: form.custom_discipline, content: form.content,
        homework_type: form.homework_type, bg_color: form.bg_color, border_color: form.border_color,
        teacher_notes: notesEnabled ? form.teacher_notes : '',
        differentiations: [],
        tracking: editingHw?.tracking ?? [],
        carried_over: editingHw?.carried_over ?? false,
      };
      let saved: HomeworkItem | undefined;
      if (editingHw) {
        saved = await homeworkApi.update(editingHw.id, body);
      } else {
        saved = await homeworkApi.create(body);
      }
      setModalOpen(false);
      // YP-93F2 : offre de notification UNIQUEMENT après confirmation serveur,
      // liée au devoir réellement enregistré (ID retourné par l'API).
      if (saved?.id) {
        setNotifyTarget({ record_id: saved.id, class_id: saved.class_id ?? selectedClassId });
        setNotifyAction(editingHw ? 'updated' : 'created');
        setNotifyIntention(newNotifyIntention());
      }
      await loadHomeworks();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  async function handleDelete(id: number) {
    try { await homeworkApi.delete(id); await loadHomeworks(); } catch { /* ignore */ } finally { setDeleteConfirmId(null); }
  }

  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);

  function exportClassPdf() {
    if (!selectedClassId) return;
    const daysHtml = HOMEWORK_DAYS.map((day) => {
      const dayHws = homeworksByDay[day] ?? [];
      if (dayHws.length === 0) return '';
      const hwsHtml = dayHws.map((hw) => {
        const typeInfo = HOMEWORK_TYPES.find((t) => t.value === hw.homework_type);
        return hwItemHtml(hw, typeInfo?.label ?? hw.homework_type);
      }).join('');
      const dayDate = dateForDay(weekStart, HOMEWORK_DAYS.indexOf(day));
      return `<div class="day-section"><div class="day-header">${day} ${dayDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</div>${hwsHtml}</div>`;
    }).join('');

    let optionsHtml = '';
    if (ficheOptions.parent_remarks) optionsHtml += writingLinesHtml('Remarques des parents');
    if (ficheOptions.student_remarks) optionsHtml += writingLinesHtml('Remarques de l\'élève');
    if (ficheOptions.teacher_signature) optionsHtml += signatureLineHtml('Signature de l\'enseignant :');
    if (ficheOptions.student_signature) optionsHtml += signatureLineHtml('Signature de l\'élève :');
    if (ficheOptions.parent_signature) optionsHtml += signatureLineHtml('Signature des parents :');

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet"><title>Devoirs - ${selectedClassName} - ${formatWeekRange(weekStart)}</title>
<style>${PDF_CSS}</style></head><body><img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px"><div class="header"><h1>Devoirs de la semaine</h1><div class="meta">${selectedClassName} | ${activeYearName} | ${formatWeekRange(weekStart)}</div></div>${daysHtml}${optionsHtml}${pdfPrintFooterHtml()}</body></html>`;
    openPrintWindow(html);
  }

  return (
    <div>
      {/* Week nav + class selector */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setWeekStart(addDays(weekStart, -7))} className="p-2 rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-medium text-slate-700 min-w-[200px] text-center">
            {formatWeekRange(weekStart)}
          </div>
          <button onClick={() => setWeekStart(addDays(weekStart, 7))} className="p-2 rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50">
            <ChevronRight className="h-4 w-4" />
          </button>
          <button onClick={() => setWeekStart(getNextWeekMonday())} className="ml-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 transition hover:bg-slate-50">
            Semaine suivante
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <label className="text-sm text-slate-500">Classe :</label>
          <select value={selectedClassId ?? ''} onChange={(e) => setSelectedClassId(parseInt(e.target.value, 10) || null)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
            <option value="">— Sélectionner —</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      {!selectedClassId ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <BookCheck className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Sélectionnez une classe pour commencer</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Fiche grid */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {HOMEWORK_DAYS.map((day, dayIdx) => {
                const dayDate = dateForDay(weekStart, dayIdx);
                const dayHws = homeworksByDay[day] ?? [];
                return (
                  <div key={day} className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col min-h-[200px]">
                    <div className="mb-3 pb-2 border-b border-slate-100">
                      <div className="text-sm font-bold text-slate-800">{day}</div>
                      <div className="text-xs text-slate-400">{dayDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</div>
                    </div>
                    <div className="flex-1 space-y-2">
                      {dayHws.map((hw) => {
                        const typeInfo = HOMEWORK_TYPES.find((t) => t.value === hw.homework_type);
                        const TypeIcon = typeInfo?.icon ?? PencilIcon;
                        return (
                          <div key={hw.id} data-record-id={hw.id} className="group rounded-lg p-3 cursor-pointer transition hover:shadow-md"
                            style={{ backgroundColor: hw.bg_color, border: `2px solid ${hw.border_color}` }}
                            onClick={() => openEditHomework(hw)}>
                            <div className="flex items-center justify-between mb-1">
                              <div className="flex items-center gap-1.5">
                                <TypeIcon className="h-3.5 w-3.5 text-slate-600" />
                                <span className="text-[10px] font-medium text-slate-500 uppercase">{typeInfo?.label}</span>
                                {hw.carried_over && <span className="text-[9px] bg-orange-500 text-white px-1.5 py-0.5 rounded-full">Reporté</span>}
                              </div>
                              <button onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(hw.id); }}
                                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-danger-500 transition">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="text-xs font-bold text-slate-800">{displayDiscipline(hw)}</div>
                            <div className="mt-1 text-xs text-slate-700 whitespace-pre-wrap line-clamp-3">{hw.content}</div>
                            {hw.teacher_notes && <div className="mt-1.5 text-[10px] text-slate-500 italic">Remarques: {hw.teacher_notes}</div>}
                            {hw.differentiations && hw.differentiations.length > 0 && (
                              <div className="mt-1.5 flex items-center gap-1">
                                <Users className="h-3 w-3 text-indigo-500" />
                                <span className="text-[10px] text-indigo-600">{hw.differentiations.length} personnalisé(s)</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <button onClick={() => openNewHomework(day)}
                      className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-200 py-2 text-xs text-slate-400 transition hover:border-primary-300 hover:text-primary-600">
                      <Plus className="h-3.5 w-3.5" /> Devoir
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Fiche options */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-700">Options de la fiche de devoirs</h3>
              <button onClick={exportClassPdf} disabled={homeworks.length === 0}
                className="btn btn-md btn-secondary disabled:opacity-40">
                <FileDown className="h-4 w-4" /> Export PDF classe
              </button>
            </div>
            {!optionsLoaded ? (
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-primary-500" />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {([
                  { key: 'parent_remarks', label: 'Remarques des parents' },
                  { key: 'student_remarks', label: "Remarques de l'élève" },
                  { key: 'teacher_signature', label: "Signature de l'enseignant" },
                  { key: 'student_signature', label: "Signature de l'élève" },
                  { key: 'parent_signature', label: 'Signature des parents' },
                ] as const).map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2.5 cursor-pointer rounded-lg border border-slate-100 px-3 py-2.5 transition hover:bg-slate-50">
                    <input type="checkbox" checked={ficheOptions[opt.key]}
                      onChange={(e) => saveFicheOptions({ ...ficheOptions, [opt.key]: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400" />
                    <span className="text-sm text-slate-700">{opt.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* YP-93F2 : notification volontaire des collègues après sauvegarde */}
      {notifyTarget && notifyIntention && (
        <NotifyColleaguesButton
          module="homework"
          targets={[notifyTarget]}
          action={notifyAction}
          intentionId={notifyIntention}
          onDismiss={() => setNotifyTarget(null)}
        />
      )}

      {/* Delete confirmation (YP-05) */}
      <ConfirmDialog
        open={deleteConfirmId !== null}
        title="Supprimer ce devoir ?"
        message="Voulez-vous vraiment supprimer ce devoir ? Cette action est irréversible."
        onConfirm={() => { if (deleteConfirmId !== null) handleDelete(deleteConfirmId); }}
        onCancel={() => setDeleteConfirmId(null)}
      />

      {/* Homework modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl max-h-[92vh] overflow-y-auto ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                  <BookCheck className="h-4 w-4 text-primary-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">{editingHw ? 'Modifier le devoir' : 'Nouveau devoir'}</h2>
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 transition hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="px-6 py-5 space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Jour</label>
                  <select value={form.day_of_week} onChange={(e) => updateForm('day_of_week', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                    {HOMEWORK_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Discipline</label>
                  <select value={form.discipline} onChange={(e) => updateForm('discipline', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
                    <option value="">— Sélectionner —</option>
                    {DEFAULT_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  {form.discipline === OTHER_DISCIPLINE && (
                    <input
                      type="text"
                      value={form.custom_discipline}
                      onChange={(e) => updateForm('custom_discipline', e.target.value)}
                      placeholder="Nom de la discipline (ex: Conseil de classe, Soutien...)"
                      className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Contenu du devoir</label>
                <textarea value={form.content} onChange={(e) => updateForm('content', e.target.value)}
                  placeholder="Ex: Exercices 18 à 22 page 45..." rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Type de devoir</label>
                <div className="flex gap-2">
                  {HOMEWORK_TYPES.map(({ value, label, icon: Icon }) => (
                    <button key={value} type="button" onClick={() => updateForm('homework_type', value)}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${form.homework_type === value ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                      <Icon className="h-4 w-4" /> {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur du fond</label>
                  <div className="flex flex-wrap gap-1.5">
                    {HW_BG_COLORS.map((c) => (
                      <button key={c.value} type="button" onClick={() => updateForm('bg_color', c.value)}
                        className={`h-7 w-7 rounded-lg border-2 transition hover:scale-110 ${form.bg_color === c.value ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'}`}
                        style={{ backgroundColor: c.value }} title={c.name} />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur du contour</label>
                  <div className="flex flex-wrap gap-1.5">
                    {HW_BORDER_COLORS.map((c) => (
                      <button key={c.value} type="button" onClick={() => updateForm('border_color', c.value)}
                        className={`h-7 w-7 rounded-lg border-2 transition hover:scale-110 ${form.border_color === c.value ? 'border-primary-500 ring-2 ring-primary-200' : 'border-slate-200'}`}
                        style={{ backgroundColor: c.value }} title={c.name} />
                    ))}
                  </div>
                </div>
              </div>
              <div className="rounded-lg p-3" style={{ backgroundColor: form.bg_color, border: `2px solid ${form.border_color}` }}>
                <div className="text-xs font-bold text-slate-800">{displayDiscipline(form) || 'Discipline'}</div>
                <div className="text-sm text-slate-700 mt-1">{form.content || 'Aperçu du contenu...'}</div>
              </div>
              <div>
                <label className="flex items-center gap-2 cursor-pointer mb-2">
                  <input type="checkbox" checked={notesEnabled} onChange={(e) => setNotesEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400" />
                  <span className="text-sm font-medium text-slate-700">Remarques de l'enseignant</span>
                </label>
                {notesEnabled && (
                  <textarea value={form.teacher_notes} onChange={(e) => updateForm('teacher_notes', e.target.value)}
                    placeholder="Remarques pour la classe..." rows={2}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y" />
                )}
              </div>
            </div>
            <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
              <button onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
              <button onClick={handleSave} disabled={!form.discipline || !form.content || saving}
                className="btn btn-md btn-primary">
                {editingHw ? 'Mettre à jour' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ===== DIFFERENTIATION TAB COMPONENT =====

interface DiffTabProps {
  classes: ClassItem[];
  students: StudentItem[];
  homeworks: HomeworkItem[];
  selectedClassId: number | null;
  setSelectedClassId: (id: number | null) => void;
  weekStart: Date;
  setWeekStart: (d: Date) => void;
  activeYearId: number | null;
  activeYearName: string;
  selectedClassName: string;
  loadStudents: () => Promise<void>;
  loadHomeworks: () => Promise<void>;
}

export function DiffTab(props: DiffTabProps) {
  const { classes, students, homeworks, selectedClassId, setSelectedClassId, weekStart, setWeekStart, activeYearId, activeYearName, selectedClassName, loadStudents, loadHomeworks } = props;

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<HomeworkOverrideItem[]>([]);
  const [studentRemarks, setStudentRemarks] = useState('');
  const [remarksEnabled, setRemarksEnabled] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  const [missingHomeworks, setMissingHomeworks] = useState<MissingHomework[]>([]);
  const [editingOverride, setEditingOverride] = useState<{ homeworkId: number; content: string; remarks: string; isHidden: boolean } | null>(null);
  const [savingOverride, setSavingOverride] = useState(false);
  const [studentOptions, setStudentOptions] = useState({
    parent_remarks: false,
    student_remarks: false,
    teacher_signature: false,
    student_signature: false,
    parent_signature: false,
  });

  const weekStartStr = formatDate(weekStart);
  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;

  // Load students when class changes
  useEffect(() => { loadStudents(); }, [selectedClassId, loadStudents]);

  // Load overrides for this student + week's homeworks
  useEffect(() => {
    if (!selectedStudentId || homeworks.length === 0) { setOverrides([]); return; }
    (async () => {
      try {
        const hwIds = homeworks.map((h) => h.id);
        const data = await homeworkOverrideApi.list({ homework_ids: hwIds, student_id: selectedStudentId });
        setOverrides(data);
      } catch { setOverrides([]); }
    })();
  }, [selectedStudentId, homeworks]);

  // Load student week remarks + per-student options
  useEffect(() => {
    if (!selectedClassId || !selectedStudentId) { setStudentRemarks(''); setRemarksEnabled(false); setStudentOptions({ parent_remarks: false, student_remarks: false, teacher_signature: false, student_signature: false, parent_signature: false }); return; }
    (async () => {
      try {
        const data = await homeworkStudentWeekApi.get(selectedClassId, selectedStudentId, weekStartStr);
        if (data) {
          setStudentRemarks(data.remarks);
          setRemarksEnabled(!!data.remarks);
          setStudentOptions({
            parent_remarks: data.parent_remarks ?? false,
            student_remarks: data.student_remarks ?? false,
            teacher_signature: data.teacher_signature ?? false,
            student_signature: data.student_signature ?? false,
            parent_signature: data.parent_signature ?? false,
          });
        } else {
          setStudentRemarks(''); setRemarksEnabled(false);
          setStudentOptions({ parent_remarks: false, student_remarks: false, teacher_signature: false, student_signature: false, parent_signature: false });
        }
      } catch { setStudentRemarks(''); setRemarksEnabled(false); setStudentOptions({ parent_remarks: false, student_remarks: false, teacher_signature: false, student_signature: false, parent_signature: false }); }
    })();
  }, [selectedClassId, selectedStudentId, weekStartStr]);

  // Load missing homeworks for this student (auto-loaded, toggle controls visibility)
  // Excludes the current week — only shows homeworks from previous weeks
  useEffect(() => {
    if (!selectedClassId || !activeYearId || !selectedStudentId) { setMissingHomeworks([]); return; }
    (async () => {
      try {
        const data = await homeworkApi.missing(selectedClassId, activeYearId, selectedStudentId, weekStartStr);
        setMissingHomeworks(data);
      } catch { setMissingHomeworks([]); }
    })();
  }, [selectedClassId, activeYearId, selectedStudentId, weekStartStr]);

  // Group homeworks by day
  const homeworksByDay = useMemo(() => {
    const map: Record<string, HomeworkItem[]> = {};
    for (const day of HOMEWORK_DAYS) map[day] = [];
    for (const hw of homeworks) if (map[hw.day_of_week]) map[hw.day_of_week].push(hw);
    return map;
  }, [homeworks]);

  function getOverride(hwId: number): HomeworkOverrideItem | undefined {
    return overrides.find((o) => o.homework_id === hwId && o.student_id === selectedStudentId);
  }

  function startEditOverride(hw: HomeworkItem) {
    const existing = getOverride(hw.id);
    setEditingOverride({
      homeworkId: hw.id,
      content: existing?.content ?? hw.content,
      remarks: existing?.remarks ?? '',
      isHidden: existing?.is_hidden ?? false,
    });
  }

  async function saveOverride() {
    if (!editingOverride || !selectedStudentId) return;
    setSavingOverride(true);
    try {
      await homeworkOverrideApi.upsert({
        homework_id: editingOverride.homeworkId,
        student_id: selectedStudentId,
        content: editingOverride.content,
        remarks: editingOverride.remarks,
        is_hidden: editingOverride.isHidden,
      });
      setEditingOverride(null);
      // Reload overrides
      const hwIds = homeworks.map((h) => h.id);
      const data = await homeworkOverrideApi.list({ homework_ids: hwIds, student_id: selectedStudentId });
      setOverrides(data);
    } catch { /* ignore */ } finally { setSavingOverride(false); }
  }

  async function deleteOverride(hwId: number) {
    if (!selectedStudentId) return;
    const existing = getOverride(hwId);
    if (!existing) return;
    try {
      await homeworkOverrideApi.delete(existing.id);
      setOverrides(overrides.filter((o) => o.id !== existing.id));
    } catch { /* ignore */ }
  }

  async function saveStudentRemarks() {
    if (!selectedClassId || !selectedStudentId) return;
    try {
      await homeworkStudentWeekApi.save({
        class_id: selectedClassId,
        student_id: selectedStudentId,
        week_start: weekStartStr,
        remarks: remarksEnabled ? studentRemarks : '',
      });
    } catch { /* ignore */ }
  }

  async function saveStudentOption(key: keyof typeof studentOptions, value: boolean) {
    if (!selectedClassId || !selectedStudentId) return;
    const newOptions = { ...studentOptions, [key]: value };
    setStudentOptions(newOptions);
    try {
      await homeworkStudentWeekApi.save({
        class_id: selectedClassId,
        student_id: selectedStudentId,
        week_start: weekStartStr,
        remarks: remarksEnabled ? studentRemarks : '',
        ...newOptions,
      });
    } catch { /* ignore */ }
  }

  async function toggleTracking(hwId: number) {
    if (!selectedStudentId) return;
    const hw = homeworks.find((h) => h.id === hwId);
    if (!hw) return;
    const existing = hw.tracking.find((t) => t.student_id === selectedStudentId);
    const newStatus = existing?.status === 'done' ? 'not_done' : 'done';
    const newTracking = existing
      ? hw.tracking.map((t) => t.student_id === selectedStudentId ? { ...t, status: newStatus as 'done' | 'not_done' } : t)
      : [...hw.tracking, { student_id: selectedStudentId, status: newStatus as 'done' | 'not_done' }];
    try { await homeworkApi.update(hwId, { tracking: newTracking }); await loadHomeworks(); }
    catch { /* ignore */ }
  }

  function exportStudentPdf() {
    if (!selectedStudent) return;
    const daysHtml = HOMEWORK_DAYS.map((day) => {
      const dayHws = homeworksByDay[day] ?? [];
      if (dayHws.length === 0) return '';
      const hwsHtml = dayHws.map((hw) => {
        const typeInfo = HOMEWORK_TYPES.find((t) => t.value === hw.homework_type);
        const override = getOverride(hw.id);
        if (override?.is_hidden) return '';
        const content = override?.content || hw.content;
        const remarks = override?.remarks || hw.teacher_notes;
        return hwItemHtml(hw, typeInfo?.label ?? hw.homework_type, content, remarks, !!override);
      }).filter(Boolean).join('');
      const dayDate = dateForDay(weekStart, HOMEWORK_DAYS.indexOf(day));
      return `<div class="day-section"><div class="day-header">${day} ${dayDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</div>${hwsHtml}</div>`;
    }).join('');

    const missingHtml = showMissing && missingHomeworks.length > 0
      ? `<div class="missing-section"><div class="missing-title">Devoirs manquants</div>${missingHomeworks.map((hw) => {
          const typeInfo = HOMEWORK_TYPES.find((t) => t.value === hw.homework_type);
          const disc = hw.discipline === OTHER_DISCIPLINE && hw.custom_discipline ? hw.custom_discipline : hw.discipline;
          return `<div class="missing-item"><div class="missing-main"><div class="missing-disc">${typeInfo?.label ?? ''} — ${disc}</div>${hw.content && hw.content.trim() ? `<div class="missing-content">${hw.content.trim().replace(/</g, '&lt;')}</div>` : ''}</div><div class="missing-week">Semaine du ${formatWeekRangeFromStr(hw.week_start)}</div><div class="missing-status">❌ Non rendu</div></div>`;
        }).join('')}</div>`
      : '';

    const remarksHtml = remarksEnabled && studentRemarks
      ? `<div class="student-remarks"><div class="student-remarks-label">Remarques individuelles</div><div class="student-remarks-text">${studentRemarks.replace(/</g, '&lt;')}</div></div>`
      : '';

    let studentOptionsHtml = '';
    if (studentOptions.parent_remarks) studentOptionsHtml += writingLinesHtml('Remarques des parents');
    if (studentOptions.student_remarks) studentOptionsHtml += writingLinesHtml('Remarques de l\'élève');
    if (studentOptions.teacher_signature) studentOptionsHtml += signatureLineHtml('Signature de l\'enseignant :');
    if (studentOptions.student_signature) studentOptionsHtml += signatureLineHtml('Signature de l\'élève :');
    if (studentOptions.parent_signature) studentOptionsHtml += signatureLineHtml('Signature des parents :');

    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Devoirs - ${selectedStudent.firstname} ${selectedStudent.lastname}</title>
<style>${PDF_CSS}.missing-section{margin-top:16px;padding:12px;border:1px solid #fbbf24;border-radius:8px;background:#fffbeb}.missing-title{font-size:14px;font-weight:700;color:#92400e;margin-bottom:8px}.missing-item{display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #fef3c7}.missing-item:last-child{border-bottom:none}.missing-main{min-width:0}.missing-disc{font-size:13px;font-weight:600;color:#334155}.missing-content{font-size:12.5px;font-weight:700;color:#0f172a;margin-top:1px}.missing-week{font-size:11px;color:#64748b}.missing-status{font-size:11px;font-weight:600;color:#dc2626}</style></head><body><img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px"><div class="header"><h1>Devoirs de ${selectedStudent.firstname} ${selectedStudent.lastname}</h1><div class="meta">${selectedClassName} | ${activeYearName} | ${formatWeekRange(weekStart)}</div></div>${daysHtml}${missingHtml}${remarksHtml}${studentOptionsHtml}${pdfPrintFooterHtml()}</body></html>`;
    openPrintWindow(html);
  }

  return (
    <div>
      {/* Class + Student + Week selectors */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <select value={selectedClassId ?? ''} onChange={(e) => { setSelectedClassId(parseInt(e.target.value, 10) || null); setSelectedStudentId(null); }}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
            <option value="">Classe —</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={selectedStudentId ?? ''} onChange={(e) => setSelectedStudentId(parseInt(e.target.value, 10) || null)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400">
            <option value="">Élève —</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.firstname} {s.lastname}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <button onClick={() => setWeekStart(addDays(weekStart, -7))} className="p-2 rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-medium text-slate-700 min-w-[200px] text-center">
            {formatWeekRange(weekStart)}
          </div>
          <button onClick={() => setWeekStart(addDays(weekStart, 7))} className="p-2 rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Missing homeworks toggle */}
      <div className="mb-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={showMissing} onChange={(e) => setShowMissing(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400" />
          <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Afficher les devoirs manquants
          </span>
        </label>
      </div>

      {/* Missing homeworks list — shown between grid and remarks */}
      {showMissing && selectedStudentId && missingHomeworks.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h3 className="text-sm font-semibold text-amber-800 mb-3 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            Devoirs manquants
          </h3>
          <div className="space-y-2">
            {missingHomeworks.map((hw) => {
              const typeInfo = HOMEWORK_TYPES.find((t) => t.value === hw.homework_type);
              const TypeIcon = typeInfo?.icon ?? PencilIcon;
              const disc = hw.discipline === OTHER_DISCIPLINE && hw.custom_discipline ? hw.custom_discipline : hw.discipline;
              return (
                <div key={hw.id} className="flex items-center justify-between rounded-lg bg-white border border-amber-100 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <TypeIcon className="h-4 w-4 text-slate-500" />
                    <div>
                      <div className="text-sm font-medium text-slate-800">{[typeInfo?.label, disc].filter(Boolean).join(' — ')}</div>
                      {hw.content && hw.content.trim() && (
                        <div className="text-sm font-semibold text-slate-900">{hw.content.trim()}</div>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Semaine du {formatWeekRangeFromStr(hw.week_start)}</div>
                    <div className="text-xs font-medium text-danger-500 flex items-center gap-1 justify-end">
                      <XCircle className="h-3 w-3" /> Non rendu
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showMissing && selectedStudentId && missingHomeworks.length === 0 && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
          <p className="text-sm text-emerald-700">Tous les devoirs ont été rendus.</p>
        </div>
      )}

      {/* Student differentiation view */}
      {!selectedClassId ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Users className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Sélectionnez une classe et un élève</p>
        </div>
      ) : !selectedStudentId ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
            <Users className="h-7 w-7 text-slate-400" />
          </div>
          <p className="mt-4 text-sm font-medium text-slate-600">Sélectionnez un élève pour différencier ses devoirs</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Student homeworks grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {HOMEWORK_DAYS.map((day, dayIdx) => {
              const dayDate = dateForDay(weekStart, dayIdx);
              const dayHws = homeworksByDay[day] ?? [];
              return (
                <div key={day} className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col min-h-[200px]">
                  <div className="mb-3 pb-2 border-b border-slate-100">
                    <div className="text-sm font-bold text-slate-800">{day}</div>
                    <div className="text-xs text-slate-400">{dayDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</div>
                  </div>
                  <div className="flex-1 space-y-2">
                    {dayHws.length === 0 && <p className="text-xs text-slate-300 text-center py-4">Aucun devoir</p>}
                    {dayHws.map((hw) => {
                      const typeInfo = HOMEWORK_TYPES.find((t) => t.value === hw.homework_type);
                      const TypeIcon = typeInfo?.icon ?? PencilIcon;
                      const override = getOverride(hw.id);
                      const isHidden = override?.is_hidden;
                      return (
                        <div key={hw.id} data-record-id={hw.id} className="group rounded-lg p-3 transition hover:shadow-md relative"
                          style={{ backgroundColor: hw.bg_color, border: `2px solid ${hw.border_color}`, opacity: isHidden ? 0.4 : 1 }}>
                          {isHidden && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className="text-[10px] bg-slate-600 text-white px-2 py-0.5 rounded-full">Masqué pour cet élève</span>
                            </div>
                          )}
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-1.5">
                              <TypeIcon className="h-3.5 w-3.5 text-slate-600" />
                              <span className="text-[10px] font-medium text-slate-500 uppercase">{typeInfo?.label}</span>
                              {override && !isHidden && <span className="text-[9px] bg-indigo-500 text-white px-1.5 py-0.5 rounded-full">Personnalisé</span>}
                            </div>
                          </div>
                          <div className="text-xs font-bold text-slate-800">{displayDiscipline(hw)}</div>
                          <div className="mt-1 text-xs text-slate-700 whitespace-pre-wrap line-clamp-3">
                            {override?.content || hw.content}
                          </div>
                          {(override?.remarks || hw.teacher_notes) && !isHidden && (
                            <div className="mt-1.5 text-[10px] text-slate-500 italic">Remarques: {override?.remarks || hw.teacher_notes}</div>
                          )}
                          <div className="mt-2 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition">
                            <button onClick={() => startEditOverride(hw)}
                              className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-1 text-[10px] text-indigo-600 hover:bg-indigo-100 transition">
                              <PencilIcon className="h-3 w-3" /> Personnaliser
                            </button>
                            {override && (
                              <button onClick={() => deleteOverride(hw.id)}
                                className="inline-flex items-center gap-1 rounded bg-danger-50 px-2 py-1 text-[10px] text-danger-500 hover:bg-danger-100 transition">
                                <Trash2 className="h-3 w-3" /> Reset
                              </button>
                            )}
                            <button onClick={() => toggleTracking(hw.id)}
                              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] transition ${(() => {
                                const tr = hw.tracking.find((t) => t.student_id === selectedStudentId);
                                if (tr?.status === 'done') return 'bg-green-100 text-green-700 hover:bg-green-200';
                                return 'bg-danger-100 text-danger-600 hover:bg-danger-200';
                              })()}`}
                              title="Marquer comme rendu / non rendu">
                              {(() => {
                                const tr = hw.tracking.find((t) => t.student_id === selectedStudentId);
                                if (tr?.status === 'done') return <><Check className="h-3 w-3" /> Rendu</>;
                                return <><XCircle className="h-3 w-3" /> Non rendu</>;
                              })()}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Per-student remarks */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={remarksEnabled} onChange={(e) => {
                  const v = e.target.checked; setRemarksEnabled(v);
                  if (!v) { setStudentRemarks(''); }
                }}
                  className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400" />
                <span className="text-sm font-semibold text-slate-700">Activer les remarques individuelles</span>
              </label>
              <button onClick={exportStudentPdf}
                className="btn btn-md btn-secondary">
                <FileDown className="h-4 w-4" /> Export PDF {selectedStudent?.firstname}
              </button>
            </div>
            {remarksEnabled && (
              <div>
                <textarea value={studentRemarks} onChange={(e) => setStudentRemarks(e.target.value)} onBlur={saveStudentRemarks}
                  placeholder="Remarques spécifiques à cet élève pour cette semaine..." rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y" />
                <p className="mt-1.5 text-xs text-slate-400">Ces remarques ne sont visibles que pour {selectedStudent?.firstname} {selectedStudent?.lastname} et apparaissent uniquement sur son PDF individuel.</p>
              </div>
            )}
          </div>

          {/* Per-student individual options */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-700 mb-1">Options individuelles de la fiche</h3>
            <p className="text-xs text-slate-400 mb-4">Ces options sont spécifiques à {selectedStudent?.firstname} {selectedStudent?.lastname} et n'apparaissent que sur son PDF individuel. Elles sont indépendantes de la fiche générale de la classe.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {([
                { key: 'parent_remarks' as const, label: 'Remarques des parents' },
                { key: 'student_remarks' as const, label: "Remarques de l'élève" },
                { key: 'teacher_signature' as const, label: "Signature de l'enseignant" },
                { key: 'student_signature' as const, label: "Signature de l'élève" },
                { key: 'parent_signature' as const, label: 'Signature des parents' },
              ]).map((opt) => (
                <label key={opt.key} className="flex items-center gap-2.5 cursor-pointer rounded-lg border border-slate-100 px-3 py-2.5 transition hover:bg-slate-50">
                  <input type="checkbox" checked={studentOptions[opt.key]}
                    onChange={(e) => saveStudentOption(opt.key, e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-400" />
                  <span className="text-sm text-slate-700">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Override edit modal */}
      {editingOverride && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setEditingOverride(null)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Personnaliser pour {selectedStudent?.firstname} {selectedStudent?.lastname}</h2>
              <button onClick={() => setEditingOverride(null)} className="text-slate-400 transition hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Contenu personnalisé</label>
                <textarea value={editingOverride.content} onChange={(e) => setEditingOverride({ ...editingOverride, content: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 resize-y" />
                <p className="mt-1 text-xs text-slate-400">Le contenu original reste inchangé pour les autres élèves.</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Remarques spécifiques</label>
                <input type="text" value={editingOverride.remarks} onChange={(e) => setEditingOverride({ ...editingOverride, remarks: e.target.value })}
                  placeholder="Remarques pour cet élève..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400" />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editingOverride.isHidden} onChange={(e) => setEditingOverride({ ...editingOverride, isHidden: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-400" />
                <span className="text-sm text-slate-700 flex items-center gap-1.5">
                  {editingOverride.isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  Masquer ce devoir pour cet élève
                </span>
              </label>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
              <button onClick={() => setEditingOverride(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Annuler</button>
              <button onClick={saveOverride} disabled={savingOverride}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60">
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
