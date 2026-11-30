// ============================================================
// YP-54 / YP-55 : onglet « Synthèse » du dossier élève.
// Résumé automatique + historique synthétique, générés à la demande
// depuis les données existantes (aucune IA, aucun écrit nouveau).
// ============================================================

import { useState, useEffect, useMemo } from 'react';
import {
  Loader2, Sparkles, History, FileDown, Flag, Stethoscope,
  GraduationCap, MessageSquare, ClipboardList, AlertTriangle,
} from 'lucide-react';
import {
  observationsApi, absencesApi, trackingApi, evaluationsApi,
  SUPPORT_TYPES, gradeHasScore, computeAbsenceHalfDays, formatAbsenceHalfDays,
  type StudentItem, type StudentSupportItem, type InterviewItem, type ClassItem,
} from '@/lib/api';
import {
  buildStudentSummary, buildStudentTimeline, keyEvaluations, keyObservations, significantAbsences,
  type StudentSynthesisInput, type TimelineEvent,
} from '@/lib/student-synthesis';
import { pdfPrintFooterHtml } from '@/lib/pdf-footer';
// YP-70 : affichage du résultat adapté au système d'évaluation de la classe
import { normalizeGradingSystem, semesterIsNumeric, appreciationLabel } from '@/lib/grading-system';

const KIND_STYLES: Record<TimelineEvent['kind'], { icon: typeof Flag; classes: string; label: string }> = {
  milestone: { icon: Flag, classes: 'bg-blue-100 text-blue-700', label: 'Étape clé' },
  support: { icon: Stethoscope, classes: 'bg-teal-100 text-teal-700', label: 'Soutien' },
  adjustment: { icon: ClipboardList, classes: 'bg-amber-100 text-amber-700', label: 'Aménagement / suivi' },
  interview: { icon: MessageSquare, classes: 'bg-slate-200 text-slate-700', label: 'Entretien' },
};

interface Props {
  student: StudentItem;
  classItem: ClassItem | null;
  yearName: string;
  schoolYearId: number | null;
  supports: StudentSupportItem[];
  interviews: InterviewItem[];
  contacts: { firstname: string; lastname: string }[];
  onError: (msg: string) => void;
}

export default function StudentSynthesisTab({ student, classItem, yearName, schoolYearId, supports, interviews, contacts, onError }: Props) {
  const [loading, setLoading] = useState(true);
  const [observations, setObservations] = useState<import('@/lib/api').ObservationItem[]>([]);
  const [absences, setAbsences] = useState<import('@/lib/api').AbsenceItem[]>([]);
  const [trackings, setTrackings] = useState<import('@/lib/api').TrackingItem[]>([]);
  const [evaluations, setEvaluations] = useState<import('@/lib/api').EvaluationItem[]>([]);

  // Chargement à la demande, une seule fois par ouverture du dossier (cache local).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [obs, abs, trk, evs] = await Promise.all([
          observationsApi.list({ student_id: student.id }),
          absencesApi.list({ student_id: student.id }),
          trackingApi.list({ student_id: student.id }),
          evaluationsApi.list(schoolYearId ? { school_year_id: schoolYearId } : undefined),
        ]);
        if (cancelled) return;
        setObservations(obs);
        setAbsences(abs);
        setTrackings(trk);
        // evaluationsApi liste par classe : on ne garde que les évaluations
        // qui portent une note de cet élève.
        setEvaluations(evs.filter((e) => e.class_id === student.class_id || e.grades.some((g) => g.student_id === student.id)));
      } catch (err) {
        if (!cancelled) onError(err instanceof Error ? err.message : 'Erreur lors du chargement de la synthèse');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [student.id, student.class_id, schoolYearId, onError]);

  const input: StudentSynthesisInput = useMemo(() => ({
    student, supports, observations, absences, evaluations, interviews, trackings,
    className: classItem?.name ?? '',
  }), [student, supports, observations, absences, evaluations, interviews, trackings, classItem]);

  const summary = useMemo(() => buildStudentSummary(input), [input]);
  const timeline = useMemo(() => buildStudentTimeline(input), [input]);

  // YP-70 : système d'évaluation de la classe de l'élève (défaut notes_1_6)
  const gradingSystem = normalizeGradingSystem(classItem?.grading_system);

  // YP-70 : résultat lisible selon le système — score nu si numérique,
  // libellé d'appréciation sinon.
  const gradeDisplay = (grade: { score: number; appreciation?: string; status?: string } | undefined | null): string => {
    if (!grade || !gradeHasScore(grade.status)) return '—';
    const sem = 1; // la synthèse ne filtre pas par semestre : score nu si numérique
    if (!semesterIsNumeric(gradingSystem, sem)) return appreciationLabel(grade.appreciation ?? '');
    return String(grade.score);
  };

  const timelineByYear = useMemo(() => {
    const map = new Map<string, TimelineEvent[]>();
    for (const ev of timeline) {
      map.set(ev.year, [...(map.get(ev.year) ?? []), ev]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [timeline]);

  // ─── Export PDF enrichi (YP-57) ───────────────────────────
  function exportPdf() {
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) {
      onError('Autorisez les fenêtres surgissantes pour générer le PDF');
      return;
    }
    const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));
    const studentName = `${student.firstname} ${student.lastname}`;

    const timelineHtml = timelineByYear.map(([year, events]) => `
      <div class="year">${esc(year)}</div>
      ${events.map((ev) => `
        <div class="ev">
          <span class="ev-date">${esc(ev.date)}</span>
          <span class="ev-label">${esc(ev.label)}</span>
          ${ev.detail ? `<span class="ev-detail">${esc(ev.detail)}</span>` : ''}
        </div>`).join('')}`).join('');

    const keyEvals = keyEvaluations(evaluations, student.id);
    const evalsHtml = keyEvals.length === 0 ? '<p class="empty">Aucune évaluation notée pour le moment.</p>' : keyEvals.map((ev) => {
      const grade = ev.grades.find((g) => g.student_id === student.id);
      const adapted = grade?.adapted ? ' <span class="badge">Adapté</span>' : '';
      const score = gradeDisplay(grade);
      return `<div class="row"><span class="row-main">${esc(ev.title)}</span><span class="row-meta">${esc(ev.evaluation_date)} · ${esc(ev.custom_discipline || ev.discipline)} · Note : ${esc(score)}${adapted}</span></div>`;
    }).join('');

    const activeSupports = supports.filter((s) => s.enabled);
    const diffHtml = activeSupports.length === 0 ? '<p class="empty">Aucun suivi spécialisé actif.</p>' : activeSupports.map((s) => {
      const label = SUPPORT_TYPES.find((t) => t.key === s.support_type)?.label ?? s.support_type;
      const measures: string[] = [];
      if (s.extra_time) measures.push('temps supplémentaire');
      if (s.computer) measures.push('ordinateur');
      if (s.instructions_reread) measures.push('relecture des consignes');
      if (s.instructions_reformulated) measures.push('reformulation des consignes');
      if (s.extra_material) measures.push('matériel supplémentaire');
      if (s.differentiated_format) measures.push('format différencié');
      if (s.adult_dictation) measures.push('dictée à l\u2019adulte');
      if (s.other && s.other_desc) measures.push(s.other_desc);
      return `<div class="row"><span class="row-main">${esc(label)}</span><span class="row-meta">${measures.length > 0 ? esc(measures.join(', ')) : ''}</span></div>`;
    }).join('');

    const sigAbs = significantAbsences(absences);
    const absHtml = sigAbs.length === 0 ? '<p class="empty">Aucune absence significative (journées complètes).</p>' : sigAbs.map((a) => {
      const reason = a.custom_reason || a.reason;
      return `<div class="row"><span class="row-main">${esc(a.absence_date)}</span><span class="row-meta">${esc(reason || 'Journée complète')}</span></div>`;
    }).join('');

    const keyObs = keyObservations(observations);
    const obsHtml = keyObs.length === 0 ? '<p class="empty">Aucune observation importante.</p>' : keyObs.map((o) => `
      <div class="obs"><span class="row-meta">${esc(o.observation_date)}${o.discipline || o.custom_discipline ? ` · ${esc(o.custom_discipline || o.discipline)}` : ''}</span><p>${esc(o.observation_text)}</p></div>`).join('');

    const PRINT_FOOTER_CSS = `
      @page { margin: 14mm; margin-bottom: 20mm; }
      .pdf-print-footer { position: fixed; bottom: 0; left: 0; right: 0; display: flex; justify-content: space-between; align-items: center; font-size: 9px; color: #94a3b8; padding: 6px 0; border-top: 1px solid #e2e8f0; background: #fff; }
      .pdf-print-footer .pf-left { font-weight: 600; color: #475569; }
      .pdf-print-footer .pf-center { color: #64748b; }
    `;

    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Dossier — ${esc(studentName)}</title><style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1e293b; padding: 32px; padding-bottom: 52px; font-size: 12px; line-height: 1.5; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      .sub { color: #64748b; font-size: 11px; margin-bottom: 24px; }
      .section { margin-bottom: 20px; page-break-inside: avoid; }
      .section-title { font-size: 14px; font-weight: 700; color: #2563eb; border-bottom: 1px solid #dbeafe; padding-bottom: 4px; margin-bottom: 10px; }
      .summary { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; text-align: justify; }
      .year { font-weight: 700; color: #2563eb; margin: 8px 0 4px; font-size: 13px; }
      .ev { display: flex; gap: 8px; padding: 3px 0 3px 12px; border-left: 2px solid #dbeafe; margin-left: 4px; }
      .ev-date { min-width: 84px; color: #64748b; font-size: 11px; padding-top: 1px; }
      .ev-label { font-weight: 600; }
      .ev-detail { color: #475569; }
      .row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; border-bottom: 1px dotted #e2e8f0; }
      .row-main { font-weight: 600; }
      .row-meta { color: #64748b; text-align: right; }
      .badge { background: #ede9fe; color: #6d28d9; border-radius: 4px; padding: 0 4px; font-size: 10px; font-weight: 700; }
      .obs { border-bottom: 1px dotted #e2e8f0; padding: 4px 0; }
      .obs p { margin-top: 2px; }
      .empty { color: #94a3b8; font-style: italic; }
      @media print { .section { page-break-inside: avoid; } }
      ${PRINT_FOOTER_CSS}
    </style></head><body>
      <h1>${esc(studentName)}</h1>
      <div class="sub">Dossier élève enrichi — ${esc(classItem?.name ?? '')} · Année ${esc(yearName)} · Généré le ${new Date().toLocaleDateString('fr-FR')}</div>
      <div class="section"><div class="section-title">1. Résumé automatique</div><div class="summary">${esc(summary)}</div></div>
      <div class="section"><div class="section-title">2. Historique synthétique</div>${timelineHtml || '<p class="empty">Aucun événement à afficher.</p>'}</div>
      <div class="section"><div class="section-title">3. Évaluations importantes</div>${evalsHtml}</div>
      <div class="section"><div class="section-title">4. Informations de différenciation</div>${diffHtml}</div>
      <div class="section"><div class="section-title">5. Absences significatives</div>${absHtml}</div>
      <div class="section"><div class="section-title">6. Observations importantes</div>${obsHtml}</div>
      ${pdfPrintFooterHtml()}
    </body></html>`);
    w.document.close();
    setTimeout(() => { w.print(); }, 300);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-7 w-7 animate-spin text-slate-300" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Résumé automatique (YP-54) */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <Sparkles className="h-4 w-4" />
            Résumé de l'élève
          </h3>
          <button
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 shadow-sm transition hover:bg-amber-100"
          >
            <FileDown className="h-3.5 w-3.5" />
            Exporter dossier PDF
          </button>
        </div>
        <p className="text-sm leading-relaxed text-slate-700">{summary}</p>
      </section>

      {/* Historique synthétique (YP-55) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <History className="h-4 w-4 text-primary-600" />
          Historique synthétique
        </h3>
        {timeline.length === 0 ? (
          <p className="text-sm text-slate-400">Aucun événement à afficher pour le moment.</p>
        ) : (
          <div className="space-y-4">
            {timelineByYear.map(([year, events]) => (
              <div key={year}>
                <div className="mb-2 inline-flex items-center rounded-full bg-primary-50 px-3 py-0.5 text-xs font-bold text-primary-700">
                  {year}
                </div>
                <div className="space-y-2 border-l-2 border-slate-100 pl-4">
                  {events.map((ev, i) => {
                    const style = KIND_STYLES[ev.kind];
                    const Icon = style.icon;
                    return (
                      <div key={`${ev.date}-${i}`} className="relative flex items-start gap-3">
                        <span className={`absolute -left-[26px] mt-1 flex h-5 w-5 items-center justify-center rounded-full ${style.classes}`}>
                          <Icon className="h-3 w-3" />
                        </span>
                        <div className="min-w-0 flex-1 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900">{ev.label}</span>
                            <span className="text-[11px] text-slate-400">{ev.date}</span>
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${style.classes}`}>{style.label}</span>
                          </div>
                          {ev.detail && <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{ev.detail}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Détails complémentaires (YP-57 : évaluations, différenciation, absences, observations) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <GraduationCap className="h-4 w-4 text-primary-600" />
            Évaluations importantes
          </h3>
          {(() => {
            const keyEvals = keyEvaluations(evaluations, student.id);
            if (keyEvals.length === 0) return <p className="text-xs text-slate-400">Aucune évaluation notée.</p>;
            return (
              <div className="space-y-1.5">
                {keyEvals.slice(0, 5).map((ev) => {
                  const grade = ev.grades.find((g) => g.student_id === student.id);
                  return (
                    <div key={ev.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-700">{ev.title}</span>
                      <span className="flex-shrink-0 text-slate-400">
                        {ev.evaluation_date} · {gradeDisplay(grade)}{grade?.adapted ? ' · Adapté' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Absences significatives
          </h3>
          {(() => {
            const sigAbs = significantAbsences(absences);
            const absHalfDays = computeAbsenceHalfDays(absences);
            if (sigAbs.length === 0) return <p className="text-xs text-slate-400">Aucune journée complète d'absence.</p>;
            return (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-600">
                  Total : {formatAbsenceHalfDays(absHalfDays)}
                </p>
                {sigAbs.slice(0, 5).map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700">{a.absence_date}</span>
                    <span className="truncate text-slate-400">{a.custom_reason || a.reason}</span>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>
      </div>

      {contacts.length === 0 && (
        <p className="text-xs text-slate-400">
          Astuce : ajoutez les contacts familiaux dans l'onglet « Famille » pour enrichir le dossier PDF.
        </p>
      )}
    </div>
  );
}
