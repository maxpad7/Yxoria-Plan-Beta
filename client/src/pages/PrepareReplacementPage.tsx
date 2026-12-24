import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange, UserCog, ShieldCheck, FileDown, CheckCircle2, Loader2,
  Users, KeyRound, Info, ClipboardPaste, School, Car, Wifi, Printer,
  KeyRound as KeysIcon, Contact, Eye, Utensils, FileText, Trash2, Plus, MapPin, History,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import {
  userAliasesApi, classesApi, studentsApi, studentContactsApi, studentSupportsApi,
  schedulesApi,
  interviewsApi, remindersApi,
  carnetApi, journalApi, observationsApi, trackingApi,
  schoolInfoApi,
  type ClassItem, type StudentItem,
  type InterviewItem, type ReminderItem, type CarnetNoteItem,
  type JournalEntry, type ObservationItem, type TrackingItem,
  type UserAliasItem, behaviorReportsApi,
  type BehaviorReportItem, type StudentContactItem, type StudentSupportItem,
  type SchoolContactEntry, type SchoolDutyEntry, type SchoolInfoPayload,
  type ClassScheduleItem,
  replacementSnapshotsApi, type ReplacementSnapshotSummary,
} from '@/lib/api';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import type { LessonContent } from '@/lib/journal-types';
import { lessonBlockHtml, JOURNAL_LESSON_PDF_CSS } from '@/lib/journal-pdf-render';

// YP-98 : dossier de transmission remplaçant en cinq étapes
// (École, Période, Alias, Accès, Résumé). Réutilise intégralement les
// mécanismes existants Période/Alias/Accès ; l'étape École persiste dans
// school_infos/school_contacts/school_duties (YP-98). Wi-Fi : non stocké
// (secret d'accès, en attente d'un chiffrement — cf. livrable).

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];

// Mêmes clés que l'onglet Comptes Alias des Paramètres.
const MODULE_OPTIONS: { key: string; label: string }[] = [
  { key: 'schedules', label: 'Horaire' },
  { key: 'journal', label: 'Journal de classe' },
  { key: 'student-contacts', label: 'Numéros des parents' },
  { key: 'students', label: 'Élèves' },
  { key: 'devoirs', label: 'Devoirs' },
  { key: 'absences', label: 'Absences' },
  { key: 'notes', label: 'Évaluations' },
  { key: 'observations', label: 'Observations' },
  { key: 'suivi', label: 'Suivis' },
  { key: 'entretien', label: 'Entretiens' },
  { key: 'carnet', label: 'Carnet' },
  { key: 'plans', label: 'Plans de classe' },
];

const RECOMMENDED_MODULES = ['schedules', 'journal', 'student-contacts'];

const DAY_KEYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];

const EMERGENCY_KINDS = [
  { key: 'concierge', label: 'Concierge' },
  { key: 'direction', label: 'Direction' },
  { key: 'students_service', label: 'Service des élèves / Urgences' },
  { key: 'colleague', label: 'Collègue de référence' },
] as const;

interface EmergencyContact {
  kind: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayISO(): string {
  return toISODate(new Date());
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

function dayNameOf(iso: string): string {
  const dow = new Date(iso + 'T00:00:00').getDay();
  return dow >= 1 && dow <= 5 ? DAY_NAMES[dow - 1] : '';
}

function daysBetween(a: string, b: string): number {
  const ms = new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime();
  return Math.round(ms / 86400000);
}

function schoolDays(startISO: string, endISO: string): string[] {
  const out: string[] = [];
  const total = daysBetween(startISO, endISO);
  for (let i = 0; i <= total && i < 31; i++) {
    const d = shiftDate(startISO, i);
    if (dayNameOf(d) !== '') out.push(d);
  }
  return out;
}

function formatShort(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Multiligne : échappe ET préserve les sauts de ligne (YP-98 §14).
function escMulti(s: string): string {
  return esc(s).replace(/\n/g, '<br>');
}

// Mot de passe lisible mais aléatoire — même alphabet que l'onglet Comptes Alias.
function randomPassword(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < arr.length; i++) out += chars[arr[i] % chars.length];
  return out;
}

function initialsFor(firstname: string, lastname: string): string {
  return (firstname[0] ?? '') + (lastname[0] ?? '') || '?';
}

// Compression image (parking) — même approche que YP-97 : passes décroissantes
// sous une limite stricte, conversion JPEG systématique.
const PARKING_MAX_DATAURL_CHARS = 58000;

function compressOnce(src: string, maxSize: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > height) {
        if (width > maxSize) { height = Math.round(height * maxSize / width); width = maxSize; }
      } else {
        if (height > maxSize) { width = Math.round(width * maxSize / height); height = maxSize; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('Canvas not supported')); return; }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

async function compressImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
  const passes: Array<[number, number]> = [
    [1200, 0.8], [900, 0.75], [640, 0.7], [480, 0.65], [360, 0.6],
  ];
  let current = dataUrl;
  for (const [maxSize, quality] of passes) {
    current = await compressOnce(current, maxSize, quality);
    if (current.length <= PARKING_MAX_DATAURL_CHARS) return current;
  }
  throw new Error('Image trop volumineuse');
}

// ============================================================
// DONNÉES DU DOSSIER (source commune résumé + PDF — YP-98 §25)
// ============================================================

interface ReplacementSummary {
  periodLabel: string;
  classes: ClassItem[];
  classSchedules: ClassScheduleItem[];
  students: StudentItem[];
  contacts: StudentContactItem[];
  supports: StudentSupportItem[];
  journal: JournalEntry[];
  importantItems: { module: string; who: string; title: string; content: string; date: string }[];
}

interface SchoolData {
  info: (SchoolInfoPayload & { id: number }) | null;
  contacts: SchoolContactEntry[];
  duties: SchoolDutyEntry[];
}

async function loadReplacementSummary(
  classIds: number[],
  startISO: string,
  endISO: string,
  classes: ClassItem[],
  students: StudentItem[],
): Promise<ReplacementSummary> {
  const periodLabel = startISO === endISO
    ? formatShort(startISO)
    : `${formatShort(startISO)} — ${formatShort(endISO)}`;

  const scopedStudents = students.filter((s) => classIds.includes(s.class_id));
  const studentIds = new Set(scopedStudents.map((s) => s.id));

  const [allContacts, allSupports, journal, classSchedules, interviews, notes, observations, trackings, behaviors, reminders] = await Promise.all([
    studentContactsApi.list().catch(() => [] as StudentContactItem[]),
    studentSupportsApi.list().catch(() => [] as StudentSupportItem[]),
    journalApi.listAll().catch(() => [] as JournalEntry[]),
    schedulesApi.listClassSchedules().catch(() => [] as ClassScheduleItem[]),
    interviewsApi.list().catch(() => [] as InterviewItem[]),
    carnetApi.list().catch(() => [] as CarnetNoteItem[]),
    observationsApi.list().catch(() => [] as ObservationItem[]),
    trackingApi.list().catch(() => [] as TrackingItem[]),
    behaviorReportsApi.list().catch(() => [] as BehaviorReportItem[]),
    remindersApi.list().catch(() => [] as ReminderItem[]),
  ]);

  const contacts = allContacts.filter((c) => studentIds.has(c.student_id));
  const supports = allSupports.filter((s) => studentIds.has(s.student_id) && s.enabled);

  const who = (studentId: number | null | undefined): string => {
    if (!studentId) return 'Classe';
    const stu = students.find((s) => s.id === studentId);
    return stu ? `${stu.firstname} ${stu.lastname}` : 'Élève';
  };

  const minDate = shiftDate(startISO, -7);
  const importantItems: ReplacementSummary['importantItems'] = [];
  for (const it of interviews) {
    if (!it.important_for_replacement) continue;
    if (it.interview_date < minDate || it.interview_date > endISO) continue;
    importantItems.push({ module: 'Entretiens', who: who(it.student_id), title: it.main_subject || 'Entretien', content: it.purposes || it.report || '', date: it.interview_date });
  }
  for (const o of observations) {
    if (!o.important_for_replacement) continue;
    if (o.observation_date < minDate || o.observation_date > endISO) continue;
    importantItems.push({ module: 'Observations', who: who(o.student_id), title: 'Observation', content: o.observation_text, date: o.observation_date });
  }
  for (const t of trackings) {
    if (!t.important_for_replacement) continue;
    if (t.tracking_date < minDate || t.tracking_date > endISO) continue;
    importantItems.push({ module: 'Suivis', who: who(t.student_id), title: t.title || 'Suivi', content: t.description || t.title, date: t.tracking_date });
  }
  for (const b of behaviors) {
    if (!b.important_for_replacement) continue;
    if (b.report_date < minDate || b.report_date > endISO) continue;
    importantItems.push({ module: 'Comportement', who: who(b.student_id), title: 'Bilan comportemental', content: b.content, date: b.report_date });
  }
  for (const n of notes) {
    if (!n.important_for_replacement) continue;
    const d = n.created_at.slice(0, 10);
    if (d < minDate || d > endISO) continue;
    importantItems.push({ module: 'Carnet', who: 'Classe', title: 'Note carnet', content: n.content, date: d });
  }
  for (const r of reminders) {
    if (r.reminder_date < startISO || r.reminder_date > endISO) continue;
    importantItems.push({ module: 'Rappels', who: 'Classe', title: r.title, content: r.title, date: r.reminder_date });
  }

  importantItems.sort((a, b) => a.date.localeCompare(b.date));

  return { periodLabel, classes: classes.filter((c) => classIds.includes(c.id)), classSchedules: classSchedules.filter((cs) => classIds.includes(cs.class_id)), students: scopedStudents, contacts, supports, journal, importantItems };
}

// ============================================================
// PDF — même source que le résumé (YP-98 §25/§26)
// ============================================================

function buildReplacementPdf(schoolData: SchoolData, summary: ReplacementSummary, startISO: string, endISO: string): void {
  const days = schoolDays(startISO, endISO);
  const genDate = new Date().toLocaleDateString('fr-CH', { day: '2-digit', month: 'long', year: 'numeric' });
  const classLabel = summary.classes.map((c) => c.name).join(', ');

  // --- Rubrique 1 : informations école (uniquement les champs renseignés) ---
  const info = schoolData.info;
  const sections: string[] = [];

  if (info) {
    const loc: string[] = [];
    if (info.school_name) loc.push(esc(info.school_name));
    const addr = [info.address, [info.postal_code, info.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    if (addr) loc.push(esc(addr));
    const roomParts = [info.building && `Bâtiment : ${info.building}`, info.floor && `Étage : ${info.floor}`, info.room && `Salle : ${info.room}`].filter(Boolean).join(' · ');
    if (roomParts) loc.push(esc(roomParts));
    if (loc.length > 0) {
      sections.push(`<h2>Localisation</h2><p class="plain">${loc.join('<br>')}</p>`);
    }

    if (info.parking_available) {
      const p: string[] = [];
      if (info.parking_location) p.push(`Emplacement : ${esc(info.parking_location)}`);
      if (info.parking_access) p.push(`Accès : ${escMulti(info.parking_access)}`);
      const img = info.parking_image
        ? `<img src="${info.parking_image}" class="parking-img" alt="Plan de parking">`
        : '';
      sections.push(`<h2>Parking</h2>${p.length ? `<p class="plain">${p.join('<br>')}</p>` : ''}${img}`);
    }

    if (schoolData.contacts.length > 0) {
      const rows = schoolData.contacts.map((c) => {
        const linked = (c.student_ids ?? [])
          .map((id) => summary.students.find((s) => s.id === id))
          .filter(Boolean)
          .map((s) => `${s!.firstname} ${s!.lastname}`)
          .join(', ');
        const who = linked ? `<span class="muted">Élèves : ${esc(linked)}</span>` : '';
        return `<li><strong>${esc(`${c.firstname} ${c.lastname}`.trim())}</strong>${c.role ? ` — ${esc(c.role)}` : ''}${c.phone ? ` · ${esc(c.phone)}` : ''}${c.email ? ` · ${esc(c.email)}` : ''}${who ? `<br>${who}` : ''}</li>`;
      }).join('');
      sections.push(`<h2>Personnes avec qui je travaille</h2><ul>${rows}</ul>`);
    }

    const ec = (info.emergency_contacts as EmergencyContact[] | null) ?? [];
    if (ec.length > 0) {
      const rows = ec.map((c) => {
        const label = EMERGENCY_KINDS.find((k) => k.key === c.kind)?.label ?? c.kind;
        return `<li><strong>${esc(label)}</strong>${c.name ? ` — ${esc(c.name)}` : ''}${c.phone ? ` · ${esc(c.phone)}` : ''}${c.email ? ` · ${esc(c.email)}` : ''}${c.notes ? `<br>${escMulti(c.notes)}` : ''}</li>`;
      }).join('');
      sections.push(`<h2>Contacts utiles</h2><ul>${rows}</ul>`);
    }

    if (schoolData.duties.length > 0) {
      const rows = schoolData.duties
        .slice()
        .sort((a, b) => (DAY_KEYS.indexOf(a.day) - DAY_KEYS.indexOf(b.day)) || a.start_time.localeCompare(b.start_time))
        .map((d) => `<li><strong>${esc(d.day)}</strong> ${esc(d.start_time)} – ${esc(d.end_time)}${d.location ? ` — ${esc(d.location)}` : ''}${d.notes ? `<br>${escMulti(d.notes)}` : ''}</li>`)
        .join('');
      sections.push(`<h2>Surveillances</h2><ul>${rows}</ul>`);
    }

    const eat: string[] = [];
    if (info.lunch_school) eat.push(`<strong>Dans l'école :</strong><br>${escMulti(info.lunch_school)}`);
    if (info.lunch_around) eat.push(`<strong>Autour de l'école :</strong><br>${escMulti(info.lunch_around)}`);
    if (eat.length > 0) sections.push(`<h2>Où manger ?</h2><p class="plain">${eat.join('<br><br>')}</p>`);

    const it: string[] = [];
    if (info.printer_mac) it.push(`<strong>Imprimante — Mac :</strong><br>${escMulti(info.printer_mac)}`);
    if (info.printer_pc) it.push(`<strong>Imprimante — PC / Windows :</strong><br>${escMulti(info.printer_pc)}`);
    if (info.it_equipment) it.push(`<strong>iPad / ordinateurs :</strong><br>${escMulti(info.it_equipment)}`);
    if (it.length > 0) sections.push(`<h2>Imprimantes &amp; informatique</h2><p class="plain">${it.join('<br><br>')}</p>`);

    const keys: string[] = [];
    if (info.keys_pickup) keys.push(`Récupération : ${escMulti(info.keys_pickup)}`);
    if (info.keys_return) keys.push(`Retour : ${escMulti(info.keys_return)}`);
    if (info.keys_notes) keys.push(escMulti(info.keys_notes));
    if (keys.length > 0) sections.push(`<h2>Clés et accès</h2><p class="plain">${keys.join('<br>')}</p>`);

    if (info.other_info) {
      sections.push(`<h2>Autres informations</h2><p class="plain">${escMulti(info.other_info)}</p>`);
    }
  }

  const schoolSection = sections.length > 0
    ? `<h1 class="section-title">Informations école</h1>${sections.join('')}`
    : '';

  // --- Rubrique 2 : liste de classe avec photos, contacts parents ---
  const classListSection = (() => {
    if (summary.students.length === 0) return '';
    const byStudent = new Map<number, StudentContactItem[]>();
    for (const c of summary.contacts) {
      const arr = byStudent.get(c.student_id) ?? [];
      arr.push(c);
      byStudent.set(c.student_id, arr);
    }
    const blocks = summary.students.map((s) => {
      const photo = s.photo_url
        ? `<img class="student-photo" src="${s.photo_url}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">`
        : '';
      const initials = `<div class="student-initials" style="display:${s.photo_url ? 'none' : 'flex'}">${esc(initialsFor(s.firstname, s.lastname))}</div>`;
      const contactsHtml = (byStudent.get(s.id) ?? []).map((c) => {
        const phones = [c.phone_private && `Tél. : ${esc(c.phone_private)}`, c.phone_work && `Mobile/travail : ${esc(c.phone_work)}`].filter(Boolean).join('<br>');
        return `<div class="parent"><strong>${esc(c.firstname)} ${esc(c.lastname)}</strong>${c.relationship ? ` <span class="muted">(${esc(c.relationship)})</span>` : ''} · Autorité parentale : ${c.parental_authority ? 'Oui' : 'Non'}<br>${phones}${c.email_private ? `<br>Email : ${esc(c.email_private)}` : ''}</div>`;
      }).join('');
      return `<div class="student-card"><div class="student-photo-wrap">${photo}${initials}</div><div class="student-body"><strong>${esc(s.firstname)} ${esc(s.lastname)}</strong>${contactsHtml ? `<div class="parents">${contactsHtml}</div>` : '<div class="muted">Aucun contact enregistré</div>'}</div></div>`;
    }).join('');
    return `<h1 class="section-title">Liste de classe</h1>${blocks}`;
  })();

  // --- Rubrique 3 : journaux de classe (présentation du PDF individuel — YP-98D) ---
  const journalSection = (() => {
    if (!summary.journal.length) {
      return `<h1 class="section-title">Journal de classe</h1><p class="empty">Aucun journal de classe enregistré pour la période.</p>`;
    }
    // Anciens instantanés (YP-98B) sans horaires figés : les blocs restent
    // imprimables, avec discipline/contenu du journal et horaire inconnu.
    const classSchedules = Array.isArray(summary.classSchedules) ? summary.classSchedules : [];
    const dayBlocks = days.map((d) => {
      const entries = summary.journal.filter((e) => e.lesson_date === d);
      if (entries.length === 0) return '';
      // Tri chronologique par horaire du créneau (source : horaires de classe figés).
      const timeOf = (e: JournalEntry): string => {
        const cs = classSchedules.find((c) => c.id === e.class_schedule_id);
        return cs?.slots.find((s) => s.id === e.slot_id)?.start_time ?? '99:99';
      };
      entries.sort((a, b) => timeOf(a).localeCompare(timeOf(b)));
      const lessons = entries.map((entry) => {
        const cs = classSchedules.find((c) => c.id === entry.class_schedule_id);
        const slot = cs?.slots.find((s) => s.id === entry.slot_id) ?? null;
        const cls = summary.classes.find((c) => c.id === entry.class_id)
          ?? summary.classes.find((c) => c.id === cs?.class_id)
          ?? summary.classes.find((c) => scopedClassStudentIds(summary.students, c.id).has((entry as unknown as { student_id?: number }).student_id ?? -1));
        const content = entry.content as Partial<LessonContent> | null;
        const statusBadge = entry.status === 'completed'
          ? `<span class="jl-status jl-done">Terminée</span>`
          : `<span class="jl-status jl-draft">Brouillon</span>`;
        return `<div class="jl-wrap">${statusBadge}${lessonBlockHtml(content, slot, cls?.name)}</div>`;
      }).join('');
      return `<div class="journal-day"><h3>${dayNameOf(d)} ${formatShort(d)}</h3>${lessons}</div>`;
    }).filter(Boolean);
    if (dayBlocks.length === 0) {
      return `<h1 class="section-title">Journal de classe</h1><p class="empty">Aucun journal pour les jours sélectionnés.</p>`;
    }
    return `<h1 class="section-title">Journal de classe</h1>${dayBlocks.join('')}`;
  })();

  // --- Rubrique 4 : suivis des élèves (actifs, périmètre autorisé) ---
  const supportsSection = (() => {
    const withSupport = summary.students
      .map((s) => ({ s, sup: summary.supports.filter((x) => x.student_id === s.id) }))
      .filter((x) => x.sup.length > 0);
    if (withSupport.length === 0) {
      return `<h1 class="section-title">Suivis des élèves</h1><p class="empty">Aucun suivi actif dans le périmètre du remplacement.</p>`;
    }
    const blocks = withSupport.map(({ s, sup }) => {
      const items = sup.map((x) => `<li>${esc(x.support_type)}${x.status ? ` — statut : ${esc(x.status)}` : ''}${x.remarks ? ` : ${esc(x.remarks)}` : ''}</li>`).join('');
      return `<h3>${esc(s.firstname)} ${esc(s.lastname)}</h3><ul>${items}</ul>`;
    }).join('');
    return `<h1 class="section-title">Suivis des élèves</h1>${blocks}`;
  })();

  // --- Rubrique 5 : important pour le remplaçant ---
  const importantSection = (() => {
    if (summary.importantItems.length === 0) return '';
    const rows = summary.importantItems
      .map((i) => `<li><strong>${esc(i.module)}</strong> · ${esc(i.who)} · ${formatShort(i.date)} — ${esc(i.title)}${i.content && i.content !== i.title ? `<br>${esc(i.content.slice(0, 200))}` : ''}</li>`)
      .join('');
    return `<h1 class="section-title">Important pour le remplaçant</h1><ul>${rows}</ul>`;
  })();

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Dossier remplaçant - ${esc(summary.periodLabel)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; max-width: 800px; margin: 0 auto; font-size: 12px; }
  .pdf-header { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 14px; }
  .pdf-header img { width: 36px; height: 36px; object-fit: contain; }
  .pdf-header h1 { font-size: 18px; color: #2563eb; margin: 0; }
  .pdf-header .meta { margin-left: auto; font-size: 12px; color: #475569; text-align: right; }
  h1.section-title { font-size: 16px; color: #1e40af; margin: 20px 0 8px; padding: 6px 10px; background: #eff6ff; border-radius: 6px; page-break-after: avoid; }
  h2 { font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.5px; color: #334155; margin: 12px 0 5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; page-break-after: avoid; }
  h3 { font-size: 12px; color: #1e293b; margin: 8px 0 3px; page-break-after: avoid; }
  ul { margin: 0 0 6px 18px; }
  li { font-size: 12px; line-height: 1.6; }
  .plain { line-height: 1.6; margin-bottom: 6px; }
  .muted { color: #64748b; font-size: 11px; }
  .empty { color: #94a3b8; font-style: italic; }
  .student-card { display: flex; gap: 10px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; margin-bottom: 6px; page-break-inside: avoid; }
  .student-photo-wrap { flex-shrink: 0; }
  .student-photo { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; border: 2px solid #e2e8f0; }
  .student-initials { width: 48px; height: 48px; border-radius: 50%; background: #eff6ff; color: #2563eb; font-weight: 700; display: flex; align-items: center; justify-content: center; }
  .parents { margin-top: 4px; }
  .parent { margin-bottom: 3px; line-height: 1.5; }
  .parking-img { max-width: 320px; max-height: 240px; border-radius: 6px; border: 1px solid #e2e8f0; margin-top: 6px; page-break-inside: avoid; }
  .confidential { margin-top: 14px; padding: 8px 10px; border: 1px solid #fecaca; background: #fef2f2; color: #b91c1c; border-radius: 6px; font-size: 10.5px; }
  .journal-day { margin: 10px 0 14px; }
  .journal-day h3 { font-size: 13px; color: #1e40af; background: #eff6ff; border-radius: 6px; padding: 5px 10px; margin: 0 0 8px; page-break-after: avoid; break-after: avoid; }
  .jl-wrap { position: relative; }
  .jl-status { position: absolute; top: 6px; right: 10px; font-size: 9.5px; font-weight: 700; padding: 1px 7px; border-radius: 999px; }
  .jl-done { background: #dcfce7; color: #166534; }
  .jl-draft { background: #fef9c3; color: #854d0e; }
  ${JOURNAL_LESSON_PDF_CSS}
  @media print {
    body { padding: 0; }
    @page { size: A4 portrait; ${PDF_PAGE_MARGIN_BOTTOM} }
  }
</style>
</head>
<body>
  <div class="pdf-header">
    <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan">
    <h1>Dossier remplaçant</h1>
    <div class="meta">${esc(classLabel || '—')}<br>${esc(summary.periodLabel)}<br>Généré le ${esc(genDate)}</div>
  </div>
  ${schoolSection}
  ${classListSection}
  ${journalSection}
  ${supportsSection}
  ${importantSection}
  <div class="confidential">Document confidentiel — contient des données personnelles d'élèves mineurs.
  À utiliser uniquement dans le cadre du remplacement ${esc(summary.periodLabel)}${classLabel ? ` (${esc(classLabel)})` : ''}. À détruire ou restituer à la fin de celui-ci.</div>
  ${pdfPrintFooterHtml()}
  <style>${PDF_PRINT_FOOTER_CSS}</style>
</body>
</html>`;

  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 300);
}

// ============================================================
// PAGE
// ============================================================

export default function PrepareReplacementPage() {
  const { alias } = useAuth();
  const { activeYearId } = useSchoolYear();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [mode, setMode] = useState<'date' | 'period'>('date');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState('');

  // --- Étape École ---
  const [schoolData, setSchoolData] = useState<SchoolData>({ info: null, contacts: [], duties: [] });
  const [allStudents, setAllStudents] = useState<StudentItem[]>([]);
  const [infoForm, setInfoForm] = useState<SchoolInfoPayload>({});
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [savingSchool, setSavingSchool] = useState(false);
  const [schoolSaved, setSchoolSaved] = useState(false);
  const [parkingImage, setParkingImage] = useState('');
  const [parkingProcessing, setParkingProcessing] = useState(false);
  const [parkingError, setParkingError] = useState('');
  const parkingInputRef = useRef<HTMLInputElement>(null);

  // --- Étapes Alias / Accès ---
  const [aliases, setAliases] = useState<(UserAliasItem & { allowed_modules?: string[] | null; allowed_classes?: number[] | null })[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [aliasChoice, setAliasChoice] = useState<'new' | number | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState(randomPassword());
  const [selectedModules, setSelectedModules] = useState<string[]>([...RECOMMENDED_MODULES]);
  const [selectedClasses, setSelectedClasses] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [result, setResult] = useState<{ email: string; created: boolean; password: string | null } | null>(null);

  // YP-98B : historique des dossiers précédents (instantanés figés).
  const [history, setHistory] = useState<ReplacementSnapshotSummary[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reprintingId, setReprintingId] = useState<number | null>(null);
  const [historyError, setHistoryError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [a, c, sc, st] = await Promise.all([
          userAliasesApi.list().catch(() => []),
          classesApi.list(activeYearId ?? undefined).catch(() => [] as ClassItem[]),
          schoolInfoApi.get().catch(() => ({ info: null, contacts: [], duties: [] })),
          studentsApi.list().catch(() => [] as StudentItem[]),
        ]);
        setAliases(a);
        setClasses(c);
        setAllStudents(st);
        setSchoolData(sc);
        setInfoForm(sc.info ?? {});
        setEmergencyContacts(((sc.info?.emergency_contacts as EmergencyContact[] | null) ?? []));
        setParkingImage(sc.info?.parking_image ?? '');
        replacementSnapshotsApi.list().then(setHistory).catch(() => {});
      } finally {
        setLoading(false);
      }
    })();
  }, [activeYearId]);

  const temporaryAliases = useMemo(
    () => aliases.filter((a) => a.alias_kind === 'temporary'),
    [aliases],
  );

  const periodEnd = mode === 'date' ? startDate : endDate;
  const periodValid = !!startDate && (
    mode === 'date' || (!!endDate && endDate >= startDate && daysBetween(startDate, endDate) <= 30)
  );
  const span = mode === 'period' && startDate && endDate && endDate >= startDate
    ? daysBetween(startDate, endDate) + 1
    : (startDate ? 1 : 0);

  const selectedAlias = typeof aliasChoice === 'number'
    ? aliases.find((a) => a.id === aliasChoice) ?? null
    : null;

  useEffect(() => {
    if (typeof aliasChoice === 'number') {
      const a = aliases.find((x) => x.id === aliasChoice);
      const current = a?.allowed_modules ?? [];
      setSelectedModules(Array.from(new Set([...current, ...RECOMMENDED_MODULES])));
      // Les classes existantes de l'Alias restent présélectionnées.
      setSelectedClasses(a?.allowed_classes ?? []);
    } else if (aliasChoice === 'new') {
      setSelectedModules([...RECOMMENDED_MODULES]);
      setSelectedClasses([]);
    }
  }, [aliasChoice, aliases]);

  const aliasStepValid = aliasChoice === 'new'
    ? /.+@.+\..+/.test(newEmail.trim()) && newPassword.length >= 6
    : aliasChoice !== null;

  const accessStepValid = selectedModules.length > 0 && selectedClasses.length > 0;

  const days = periodValid ? schoolDays(startDate, periodEnd) : [];

  function toggleModule(key: string) {
    setSelectedModules((prev) => prev.includes(key)
      ? prev.filter((k) => k !== key)
      : [...prev, key]);
  }

  function toggleClass(id: number) {
    setSelectedClasses((prev) => prev.includes(id)
      ? prev.filter((c) => c !== id)
      : [...prev, id]);
  }

  // --- Étape École : sauvegarde persistante (infos + contacts + duties + image) ---
  async function handleSaveSchool() {
    setSavingSchool(true);
    setSchoolSaved(false);
    try {
      const payload: SchoolInfoPayload = { ...infoForm, parking_image: parkingImage, emergency_contacts: emergencyContacts.filter((c) => c.name || c.phone || c.email) };
      const saved = await schoolInfoApi.updateInfo(payload);
      setInfoForm(saved as unknown as SchoolInfoPayload);
      setSchoolData((prev) => ({ ...prev, info: saved as unknown as SchoolInfoPayload & { id: number } }));
      setSchoolSaved(true);
      setTimeout(() => setSchoolSaved(false), 2500);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde');
    } finally {
      setSavingSchool(false);
    }
  }

  async function handleParkingImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParkingProcessing(true);
    setParkingError('');
    try {
      const compressed = await compressImage(file);
      setParkingImage(compressed);
    } catch {
      setParkingError('Image non prise en charge. Utilisez un JPG ou un PNG de taille raisonnable.');
    } finally {
      setParkingProcessing(false);
    }
  }

  function updateEmergency(idx: number, patch: Partial<EmergencyContact>) {
    setEmergencyContacts((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  }

  async function generatePdfNow() {
    if (!periodValid || selectedClasses.length === 0) return;
    setGenerating(true);
    try {
      const summary = await loadReplacementSummary(selectedClasses, startDate, periodEnd, classes, allStudents);
      buildReplacementPdf(schoolData, summary, startDate, periodEnd);
    } finally {
      setGenerating(false);
    }
  }

  async function handleGenerate() {
    if (!periodValid || !aliasStepValid || !accessStepValid) return;
    setGenerating(true);
    setGenError('');
    try {
      let email: string;
      let created = false;
      let aliasId: number | null = null;
      if (aliasChoice === 'new') {
        email = newEmail.trim();
        const createdAlias = await userAliasesApi.create({
          email,
          password: newPassword,
          allowed_modules: selectedModules,
          allowed_classes: selectedClasses,
          alias_kind: 'temporary',
          read_only: true,
          expires_at: periodEnd,
        });
        aliasId = createdAlias.id;
        created = true;
      } else if (typeof aliasChoice === 'number') {
        const a = aliases.find((x) => x.id === aliasChoice);
        email = a?.email ?? '';
        aliasId = aliasChoice;
        await userAliasesApi.update(aliasChoice, {
          allowed_modules: selectedModules,
          allowed_classes: selectedClasses,
        });
      } else {
        return;
      }
      // YP-98B : instantané figé à la finalisation (une seule fois par
      // finalisation ; anti-doublon serveur sur double-clic/rafraîchissement).
      const summary = await loadReplacementSummary(selectedClasses, startDate, periodEnd, classes, allStudents);
      await replacementSnapshotsApi.create({
        period_start: startDate,
        period_end: periodEnd,
        class_ids: selectedClasses,
        class_names: summary.classes.map((c) => c.name),
        alias_id: aliasId,
        dossier: { schoolData, summary },
      }).catch(() => {});
      replacementSnapshotsApi.list().then(setHistory).catch(() => {});
      setResult({ email, created, password: created ? newPassword : null });
      setStep(5);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Erreur lors de la préparation du remplacement');
    } finally {
      setGenerating(false);
    }
  }

  // YP-98B : réimpression depuis l'instantané figé (jamais depuis les données
  // actuelles — un dossier ancien reste identique à sa préparation).
  async function reprintFromSnapshot(id: number) {
    setReprintingId(id);
    setHistoryError('');
    try {
      const snap = await replacementSnapshotsApi.get(id);
      const d = snap.dossier as { schoolData?: SchoolData; summary?: ReplacementSummary } | null;
      if (!d?.schoolData || !d?.summary) {
        setHistoryError('Dossier illisible (format inattendu).');
        return;
      }
      buildReplacementPdf(d.schoolData, d.summary, snap.period_start, snap.period_end);
    } catch {
      setHistoryError('Impossible de charger le dossier.');
    } finally {
      setReprintingId(null);
    }
  }

  if (alias) {
    return (
      <AppLayout title="Préparer un remplacement" subtitle="Réservé au compte principal.">
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            Cette page est réservée au compte principal. Connectez-vous avec votre compte enseignant.
          </p>
        </div>
      </AppLayout>
    );
  }

  const stepLabels = ['École', 'Période', 'Alias', 'Accès', 'Résumé'];

  return (
    <AppLayout
      title="Préparer un remplacement"
      subtitle="Constitue le dossier complet du remplaçant : école, période, accès et résumé imprimable."
    >
      {/* Historique des dossiers précédents (YP-98B) */}
      <div className="mb-6">
        <button
          type="button"
          onClick={() => setHistoryOpen((v) => !v)}
          className="btn btn-sm btn-secondary"
        >
          <History className="h-3.5 w-3.5" />
          {historyOpen ? 'Masquer les dossiers précédents' : `Dossiers précédents${history.length > 0 ? ` (${history.length})` : ''}`}
        </button>
        {historyOpen && (
          <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            {historyError && <p className="text-sm text-danger-600">{historyError}</p>}
            {history.length === 0 && (
              <p className="text-sm italic text-slate-400">Aucun dossier précédent enregistré.</p>
            )}
            {history.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2">
                <div className="text-sm">
                  <span className="font-medium text-slate-900">
                    {formatShort(h.period_start)}{h.period_start !== h.period_end ? ` — ${formatShort(h.period_end)}` : ''}
                  </span>
                  <span className="ml-2 text-slate-500">{h.class_names.join(', ')}</span>
                  <span className="block text-xs text-slate-400">
                    Préparé le {formatShort(h.created_at.slice(0, 10))}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => reprintFromSnapshot(h.id)}
                  disabled={reprintingId === h.id}
                  className="btn btn-sm btn-secondary flex-shrink-0"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  {reprintingId === h.id ? 'Préparation...' : 'Réimprimer le PDF'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Fil d'étapes */}
      <div className="mb-6 flex items-center gap-2 flex-wrap">
        {stepLabels.map((label, i) => {
          const n = (i + 1) as 1 | 2 | 3 | 4 | 5;
          return (
            <div key={label} className="flex items-center gap-2">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                step === n ? 'bg-primary-600 text-white' : step > n ? 'bg-success-100 text-success-700' : 'bg-slate-100 text-slate-400'
              }`}>{step > n ? '✓' : n}</span>
              <span className={`text-sm ${step === n ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{label}</span>
              {i < stepLabels.length - 1 && <span className="mx-1 h-px w-6 bg-slate-200" />}
            </div>
          );
        })}
      </div>

      {/* ÉTAPE 1 : ÉCOLE */}
      {step === 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <School className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">1. Informations école</h2>
              <p className="text-sm text-slate-500">
                Conservées d'un remplacement à l'autre. À actualiser si nécessaire.
              </p>
            </div>
          </header>

          {/* Localisation */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><MapPin className="h-4 w-4 text-primary-600" /> Localisation</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nom de l'école</label>
                <input type="text" value={infoForm.school_name ?? ''} onChange={(e) => setInfoForm({ ...infoForm, school_name: e.target.value })} className="input-base w-full" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Adresse</label>
                <input type="text" value={infoForm.address ?? ''} onChange={(e) => setInfoForm({ ...infoForm, address: e.target.value })} className="input-base w-full" placeholder="Rue, numéro" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Code postal</label>
                <input type="text" value={infoForm.postal_code ?? ''} onChange={(e) => setInfoForm({ ...infoForm, postal_code: e.target.value })} className="input-base w-full" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Localité</label>
                <input type="text" value={infoForm.city ?? ''} onChange={(e) => setInfoForm({ ...infoForm, city: e.target.value })} className="input-base w-full" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Bâtiment</label>
                <input type="text" value={infoForm.building ?? ''} onChange={(e) => setInfoForm({ ...infoForm, building: e.target.value })} className="input-base w-full" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Étage</label>
                  <input type="text" value={infoForm.floor ?? ''} onChange={(e) => setInfoForm({ ...infoForm, floor: e.target.value })} className="input-base w-full" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Salle</label>
                  <input type="text" value={infoForm.room ?? ''} onChange={(e) => setInfoForm({ ...infoForm, room: e.target.value })} className="input-base w-full" />
                </div>
              </div>
            </div>
          </div>

          {/* Parking */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Car className="h-4 w-4 text-primary-600" /> Parking</h3>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={infoForm.parking_available ?? false}
                onChange={(e) => setInfoForm({ ...infoForm, parking_available: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-primary-600"
              />
              Un parking est disponible
            </label>
            {(infoForm.parking_available) && (
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Emplacement</label>
                  <input type="text" value={infoForm.parking_location ?? ''} onChange={(e) => setInfoForm({ ...infoForm, parking_location: e.target.value })} className="input-base w-full" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Consignes d'accès</label>
                  <textarea value={infoForm.parking_access ?? ''} onChange={(e) => setInfoForm({ ...infoForm, parking_access: e.target.value })} rows={2} className="input-base w-full" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Image (plan, photo, schéma)</label>
                  {parkingImage && <img src={parkingImage} alt="Parking" className="mb-2 h-24 rounded-lg border border-slate-200 object-cover" />}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => parkingInputRef.current?.click()} disabled={parkingProcessing} className="btn btn-sm btn-secondary">
                      {parkingProcessing ? 'Traitement...' : parkingImage ? 'Remplacer l\'image' : 'Joindre une image'}
                    </button>
                    {parkingImage && (
                      <button type="button" onClick={() => setParkingImage('')} className="btn btn-sm btn-secondary text-danger-600">
                        <Trash2 className="h-3.5 w-3.5" /> Supprimer
                      </button>
                    )}
                  </div>
                  <input ref={parkingInputRef} type="file" accept="image/jpeg,image/png" onChange={handleParkingImage} className="hidden" />
                  {parkingError && <p className="mt-1 text-xs text-danger-600">{parkingError}</p>}
                </div>
              </div>
            )}
          </div>

          {/* Personnes avec qui je travaille */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Users className="h-4 w-4 text-primary-600" /> Personnes avec qui je travaille</h3>
            {schoolData.contacts.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <div>
                  <strong>{c.firstname} {c.lastname}</strong>
                  {c.role && <span className="text-slate-500"> — {c.role}</span>}
                  {(c.phone || c.email) && <span className="block text-xs text-slate-500">{[c.phone, c.email].filter(Boolean).join(' · ')}</span>}
                  {c.student_ids.length > 0 && (
                    <span className="block text-xs text-primary-600">
                      Élèves : {c.student_ids.map((id) => studentsName(classes, allStudents, id)).filter(Boolean).join(', ') || '—'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await schoolInfoApi.deleteContact(c.id).catch(() => {});
                    setSchoolData((prev) => ({ ...prev, contacts: prev.contacts.filter((x) => x.id !== c.id) }));
                  }}
                  className="text-slate-400 hover:text-danger-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <ContactForm
              students={allStudents}
              onSave={async (payload) => {
                const created = await schoolInfoApi.createContact(payload);
                setSchoolData((prev) => ({ ...prev, contacts: [...prev.contacts, created].sort((a, b) => a.lastname.localeCompare(b.lastname)) }));
              }}
            />
          </div>

          {/* Contacts utiles */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Contact className="h-4 w-4 text-primary-600" /> Contacts utiles</h3>
            {emergencyContacts.map((c, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
                <select
                  value={c.kind}
                  onChange={(e) => updateEmergency(idx, { kind: e.target.value })}
                  className="input-base text-sm"
                >
                  {EMERGENCY_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                </select>
                <input type="text" value={c.name} onChange={(e) => updateEmergency(idx, { name: e.target.value })} placeholder="Nom" className="input-base" />
                <input type="tel" value={c.phone} onChange={(e) => updateEmergency(idx, { phone: e.target.value })} placeholder="Téléphone" className="input-base" />
                <input type="email" value={c.email} onChange={(e) => updateEmergency(idx, { email: e.target.value })} placeholder="Email" className="input-base" />
                <input type="text" value={c.notes} onChange={(e) => updateEmergency(idx, { notes: e.target.value })} placeholder="Consignes particulières" className="input-base sm:col-span-2" />
                <button type="button" onClick={() => setEmergencyContacts((prev) => prev.filter((_, i) => i !== idx))} className="text-xs text-danger-600 hover:underline sm:col-span-2 text-left">
                  Supprimer ce contact
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setEmergencyContacts((prev) => [...prev, { kind: 'direction', name: '', phone: '', email: '', notes: '' }])}
              className="btn btn-sm btn-secondary"
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter un contact
            </button>
          </div>

          {/* Surveillances */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Eye className="h-4 w-4 text-primary-600" /> Surveillances</h3>
            {schoolData.duties
              .slice()
              .sort((a, b) => (DAY_KEYS.indexOf(a.day) - DAY_KEYS.indexOf(b.day)) || a.start_time.localeCompare(b.start_time))
              .map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <div>
                    <strong>{d.day}</strong> · {d.start_time} – {d.end_time}
                    {d.location && <span className="text-slate-500"> — {d.location}</span>}
                    {d.notes && <span className="block text-xs text-slate-500">{d.notes}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await schoolInfoApi.deleteDuty(d.id).catch(() => {});
                      setSchoolData((prev) => ({ ...prev, duties: prev.duties.filter((x) => x.id !== d.id) }));
                    }}
                    className="text-slate-400 hover:text-danger-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            <DutyForm
              onSave={async (payload) => {
                const created = await schoolInfoApi.createDuty(payload);
                setSchoolData((prev) => ({ ...prev, duties: [...prev.duties, created] }));
              }}
            />
          </div>

          {/* Où manger */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Utensils className="h-4 w-4 text-primary-600" /> Où manger ?</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Dans l'école (mensa, salle des maîtres, micro-ondes, réfrigérateur...)</label>
              <textarea value={infoForm.lunch_school ?? ''} onChange={(e) => setInfoForm({ ...infoForm, lunch_school: e.target.value })} rows={3} className="input-base w-full" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Autour de l'école (restaurants, magasins, boulangeries...)</label>
              <textarea value={infoForm.lunch_around ?? ''} onChange={(e) => setInfoForm({ ...infoForm, lunch_around: e.target.value })} rows={3} className="input-base w-full" />
            </div>
          </div>

          {/* Imprimantes & informatique */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Printer className="h-4 w-4 text-primary-600" /> Imprimantes &amp; informatique</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Imprimante — Mac (marche à suivre, connexion, emplacement)</label>
              <textarea value={infoForm.printer_mac ?? ''} onChange={(e) => setInfoForm({ ...infoForm, printer_mac: e.target.value })} rows={3} className="input-base w-full" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Imprimante — PC / Windows</label>
              <textarea value={infoForm.printer_pc ?? ''} onChange={(e) => setInfoForm({ ...infoForm, printer_pc: e.target.value })} rows={3} className="input-base w-full" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">iPad / ordinateurs (où les trouver, emprunt, réservation, contact, retour)</label>
              <textarea value={infoForm.it_equipment ?? ''} onChange={(e) => setInfoForm({ ...infoForm, it_equipment: e.target.value })} rows={3} className="input-base w-full" />
            </div>
            <p className="text-xs text-slate-400">N'enregistrez pas d'identifiants personnels ni de mots de passe ici.</p>
          </div>

          {/* Clés */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><KeysIcon className="h-4 w-4 text-primary-600" /> Clés et accès</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Où récupérer les clés / à qui les demander</label>
              <textarea value={infoForm.keys_pickup ?? ''} onChange={(e) => setInfoForm({ ...infoForm, keys_pickup: e.target.value })} rows={2} className="input-base w-full" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Où les rendre</label>
              <textarea value={infoForm.keys_return ?? ''} onChange={(e) => setInfoForm({ ...infoForm, keys_return: e.target.value })} rows={2} className="input-base w-full" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Consignes particulières</label>
              <textarea value={infoForm.keys_notes ?? ''} onChange={(e) => setInfoForm({ ...infoForm, keys_notes: e.target.value })} rows={2} className="input-base w-full" />
            </div>
          </div>

          {/* Wi-Fi — non stocké (YP-98 §7) */}
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            <Wifi className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              <strong>Connexion Wi-Fi :</strong> pour protéger ce secret d'accès, il n'est pas enregistré dans l'application en l'absence de chiffrement. Communiquez le réseau et le mot de passe au remplaçant par un canal sécurisé, ou notez-les temporairement dans « Autres informations » à effacer après le remplacement.
            </span>
          </div>

          {/* Autres */}
          <div className="rounded-xl border border-slate-100 p-4 space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><FileText className="h-4 w-4 text-primary-600" /> Autres informations</h3>
            <textarea
              value={infoForm.other_info ?? ''}
              onChange={(e) => setInfoForm({ ...infoForm, other_info: e.target.value })}
              rows={5}
              className="input-base w-full"
              placeholder="Informations libres (les sauts de ligne sont conservés dans le PDF)"
            />
          </div>

          {genError && (
            <div className="rounded-xl bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{genError}</div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-xs text-success-600 flex items-center gap-1">
              {schoolSaved && <><CheckCircle2 className="h-3.5 w-3.5" /> Enregistré</>}
            </span>
            <div className="flex gap-2">
              <button onClick={handleSaveSchool} disabled={savingSchool} className="btn btn-md btn-secondary">
                {savingSchool ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Enregistrer les informations
              </button>
              <button onClick={() => setStep(2)} className="btn btn-md btn-primary">Continuer</button>
            </div>
          </div>
        </section>
      )}

      {/* ÉTAPE 2 : PÉRIODE */}
      {step === 2 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <CalendarRange className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">2. Date ou période</h2>
              <p className="text-sm text-slate-500">Jours ouvrables (lundi à vendredi), 30 jours maximum.</p>
            </div>
          </header>

          <div className="flex gap-2">
            <button type="button" onClick={() => setMode('date')} className={`btn btn-sm ${mode === 'date' ? 'btn-primary' : 'btn-secondary'}`}>Date seule</button>
            <button type="button" onClick={() => setMode('period')} className={`btn btn-sm ${mode === 'period' ? 'btn-primary' : 'btn-secondary'}`}>Période</button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{mode === 'date' ? 'Date du remplacement' : 'Début'}</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-base w-full" />
            </div>
            {mode === 'period' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Fin</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} min={startDate} className="input-base w-full" />
              </div>
            )}
          </div>
          {mode === 'period' && endDate && daysBetween(startDate, endDate) > 30 && (
            <p className="text-sm text-danger-600">Maximum 30 jours (limite d'un Alias temporaire).</p>
          )}

          <div className="flex justify-between">
            <button onClick={() => setStep(1)} className="btn btn-md btn-secondary">Retour</button>
            <button onClick={() => setStep(3)} disabled={!periodValid} className="btn btn-md btn-primary disabled:opacity-50">Continuer</button>
          </div>
        </section>
      )}

      {/* ÉTAPE 3 : ALIAS */}
      {step === 3 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <UserCog className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">3. Compte Alias du remplaçant</h2>
              <p className="text-sm text-slate-500">
                Utilisez un Alias temporaire existant ou créez-en un, valable jusqu'au {periodEnd ? formatShort(periodEnd) : '—'}.
              </p>
            </div>
          </header>

          {loading ? (
            <div className="flex items-center gap-2 py-6 text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Chargement...</div>
          ) : (
            <div className="space-y-2">
              <label className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${aliasChoice === 'new' ? 'border-primary-300 bg-primary-50/50 ring-1 ring-primary-200' : 'border-slate-200 hover:border-slate-300'}`}>
                <input type="radio" checked={aliasChoice === 'new'} onChange={() => setAliasChoice('new')} className="mt-1 h-4 w-4 text-primary-600" />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">Créer un nouvel Alias temporaire</span>
                  <span className="block text-xs text-slate-500">Lecture seule, expire automatiquement à la fin de la période.</span>
                </span>
              </label>

              {aliasChoice === 'new' && (
                <div className="ml-6 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Identifiant (email)</label>
                    <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="remplacant@exemple.ch" className="input-base w-full" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Mot de passe</label>
                    <div className="flex gap-2">
                      <input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input-base w-full font-mono" />
                      <button type="button" onClick={() => setNewPassword(randomPassword())} className="btn btn-md btn-secondary !px-3 flex-shrink-0" title="Générer un mot de passe">
                        <KeyRound className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {temporaryAliases.length > 0 && (
                    <p className="sm:col-span-2 text-xs text-amber-600">
                      Un Alias temporaire existe déjà ({temporaryAliases.map((a) => a.email).join(', ')}). La limite est de 2 Alias ; si la création est refusée, choisissez l'Alias existant ci-dessous.
                    </p>
                  )}
                </div>
              )}

              {temporaryAliases.map((a) => (
                <label key={a.id} className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${aliasChoice === a.id ? 'border-primary-300 bg-primary-50/50 ring-1 ring-primary-200' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="radio" checked={aliasChoice === a.id} onChange={() => setAliasChoice(a.id)} className="mt-1 h-4 w-4 text-primary-600" />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{a.email}</span>
                    <span className="block text-xs text-slate-500">
                      Alias temporaire existant · {a.is_active ? 'actif' : 'suspendu'}{a.expires_at ? ` · jusqu'au ${formatShort(a.expires_at.slice(0, 10))}` : ''}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}

          <div className="flex justify-between">
            <button onClick={() => setStep(2)} className="btn btn-md btn-secondary">Retour</button>
            <button onClick={() => setStep(4)} disabled={!aliasStepValid} className="btn btn-md btn-primary disabled:opacity-50">Continuer</button>
          </div>
        </section>
      )}

      {/* ÉTAPE 4 : ACCÈS */}
      {step === 4 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <ShieldCheck className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">4. Accès du remplaçant</h2>
              <p className="text-sm text-slate-500">
                Choisissez les modules et les classes autorisées. Lecture seule ; ce qui n'est pas coché reste inaccessible.
              </p>
            </div>
          </header>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-800">Modules autorisés</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {MODULE_OPTIONS.map((m) => {
                const checked = selectedModules.includes(m.key);
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => toggleModule(m.key)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                      checked ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-200' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span className={`flex h-4 w-4 items-center justify-center rounded border flex-shrink-0 ${checked ? 'bg-primary-600 border-primary-600' : 'bg-white border-slate-300'}`}>
                      {checked && <CheckCircle2 className="h-3 w-3 text-white" />}
                    </span>
                    {m.label}
                    {RECOMMENDED_MODULES.includes(m.key) && <span className="ml-auto text-[10px] uppercase tracking-wide text-primary-500">recommandé</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-800">Classes autorisées</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {classes.map((c) => {
                const checked = selectedClasses.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleClass(c.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
                      checked ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-200' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span className={`flex h-4 w-4 items-center justify-center rounded border flex-shrink-0 ${checked ? 'bg-primary-600 border-primary-600' : 'bg-white border-slate-300'}`}>
                      {checked && <CheckCircle2 className="h-3 w-3 text-white" />}
                    </span>
                    {c.name} — {c.level}
                  </button>
                );
              })}
            </div>
            {classes.length === 0 && <p className="text-sm text-slate-400">Aucune classe pour l'année active.</p>}
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            <span>
              {aliasChoice === 'new'
                ? `Nouvel Alias temporaire, lecture seule, valable jusqu'au ${periodEnd ? formatShort(periodEnd) : '—'}, avec accès aux classes cochées uniquement.`
                : `Les modules et classes cochés remplaceront les accès actuels de l'Alias ${selectedAlias?.email ?? ''} (règles de sécurité inchangées).`}
            </span>
          </div>

          {genError && (
            <div className="rounded-xl bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{genError}</div>
          )}

          <div className="flex justify-between">
            <button onClick={() => setStep(3)} disabled={generating} className="btn btn-md btn-secondary">Retour</button>
            <button onClick={handleGenerate} disabled={generating || !accessStepValid} className="btn btn-md btn-primary disabled:opacity-50">
              {generating ? <><Loader2 className="h-4 w-4 animate-spin" /> Préparation...</> : <><ClipboardPaste className="h-4 w-4" /> Préparer le remplacement</>}
            </button>
          </div>
        </section>
      )}

      {/* ÉTAPE 5 : RÉSUMÉ */}
      {step === 5 && result && (
        <section className="rounded-2xl border border-success-200 bg-gradient-to-r from-success-50 via-white to-white p-6 shadow-sm space-y-4 animate-fade-in">
          <header className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success-100">
              <CheckCircle2 className="h-5 w-5 text-success-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Remplacement prêt</h2>
              <p className="text-sm text-slate-500">Récapitulatif de l'accès et du dossier générés.</p>
            </div>
          </header>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Alias</dt>
              <dd className="mt-1 font-medium text-slate-900">{result.email}{result.created ? ' (créé)' : ' (mis à jour)'}</dd>
              {result.password && (
                <dd className="mt-1 text-xs text-slate-500">
                  Mot de passe (à conserver, affiché une seule fois) : <span className="font-mono font-semibold text-slate-800">{result.password}</span>
                </dd>
              )}
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Période</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {startDate === periodEnd ? formatShort(startDate) : `${formatShort(startDate)} — ${formatShort(periodEnd)}`}
                <span className="ml-2 text-xs font-normal text-slate-500">({days.length} jour(s) ouvrable(s))</span>
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Classes autorisées</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {selectedClasses.map((id) => {
                  const c = classes.find((x) => x.id === id);
                  return (
                    <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-700">
                      <Users className="h-3 w-3" /> {c?.name ?? id}
                    </span>
                  );
                })}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Modules autorisés</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {selectedModules.map((key) => (
                  <span key={key} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-700">
                    {MODULE_OPTIONS.find((m) => m.key === key)?.label ?? key}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  Assistant de remplacement (toujours accessible)
                </span>
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3 sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">PDF remplaçant</dt>
              <dd className="mt-1 flex items-center gap-3">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-success-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Dossier complet (école, classe, journaux, suivis, important)
                </span>
                <button onClick={generatePdfNow} disabled={generating} className="btn btn-sm btn-secondary">
                  <FileDown className="h-3.5 w-3.5" />
                  {generating ? 'Génération...' : 'Générer / réimprimer le PDF'}
                </button>
              </dd>
            </div>
          </dl>

          <div className="flex justify-between">
            <button
              onClick={() => { setStep(1); setResult(null); setGenError(''); setAliasChoice(null); setNewEmail(''); setNewPassword(randomPassword()); }}
              className="btn btn-md btn-secondary"
            >
              Préparer un autre remplacement
            </button>
          </div>
        </section>
      )}
    </AppLayout>
  );
}

// ============================================================
// Sous-formulaires (contacts et surveillances de l'étape École)
// ============================================================

function ContactForm({ students, onSave }: {
  students: StudentItem[];
  onSave: (payload: Partial<SchoolContactEntry>) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ firstname: '', lastname: '', role: '', phone: '', email: '' });
  const [selected, setSelected] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-sm btn-secondary self-start">
        <Plus className="h-3.5 w-3.5" /> Ajouter un professionnel
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <input type="text" value={form.firstname} onChange={(e) => setForm({ ...form, firstname: e.target.value })} placeholder="Prénom" className="input-base" />
        <input type="text" value={form.lastname} onChange={(e) => setForm({ ...form, lastname: e.target.value })} placeholder="Nom *" className="input-base" />
        <input type="text" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Fonction" className="input-base" />
        <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Téléphone" className="input-base" />
        <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className="input-base col-span-2" />
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-slate-600">Élèves concernés (facultatif)</p>
        <div className="flex flex-wrap gap-1">
          {students.map((s) => {
            const checked = selected.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected((prev) => (checked ? prev.filter((x) => x !== s.id) : [...prev, s.id]))}
                className={`rounded-full border px-2 py-0.5 text-xs transition ${checked ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-slate-200 text-slate-600'}`}
              >
                {s.firstname} {s.lastname}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={saving || !form.lastname.trim()}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave({ ...form, student_ids: selected });
              setForm({ firstname: '', lastname: '', role: '', phone: '', email: '' });
              setSelected([]);
              setOpen(false);
            } finally {
              setSaving(false);
            }
          }}
          className="btn btn-sm btn-primary disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Enregistrer
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-sm btn-secondary">Annuler</button>
      </div>
    </div>
  );
}

function DutyForm({ onSave }: {
  onSave: (payload: Partial<SchoolDutyEntry>) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ day: 'Lundi', start_time: '', end_time: '', location: '', notes: '' });
  const [saving, setSaving] = useState(false);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-sm btn-secondary self-start">
        <Plus className="h-3.5 w-3.5" /> Ajouter une surveillance
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <select value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} className="input-base">
          {DAY_KEYS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} className="input-base" />
        <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} className="input-base" />
        <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Lieu" className="input-base" />
      </div>
      <input type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Consignes" className="input-base w-full" />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={saving || !form.start_time || !form.end_time}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave(form);
              setForm({ day: 'Lundi', start_time: '', end_time: '', location: '', notes: '' });
              setOpen(false);
            } finally {
              setSaving(false);
            }
          }}
          className="btn btn-sm btn-primary disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Enregistrer
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-sm btn-secondary">Annuler</button>
      </div>
    </div>
  );
}

// Utilitaires locaux : nom d'élève par identifiant, et ensemble des identifiants
// élèves d'une classe du périmètre.
function studentsName(classes: ClassItem[], students: StudentItem[], id: number): string {
  const s = students.find((x) => x.id === id);
  return s ? `${s.firstname} ${s.lastname}` : '';
}

function scopedClassStudentIds(students: StudentItem[], classId: number): Set<number> {
  return new Set(students.filter((s) => s.class_id === classId).map((s) => s.id));
}
