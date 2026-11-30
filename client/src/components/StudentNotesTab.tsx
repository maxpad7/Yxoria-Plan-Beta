import { useState, useEffect, useMemo } from 'react';
import {
  BookOpen, Loader2, FileDown, TrendingUp, GraduationCap, X,
} from 'lucide-react';
import {
  evaluationsApi, studentsApi, compensationsApi, hasActiveMeasures, compensationSummary,
  type EvaluationItem, type StudentItem, type CompensationItem, type ClassItem,
} from '@/lib/api';
import { CompensationBadge } from '@/components/CompensationBadge';
import { useSchoolYear } from '@/lib/school-year-context';
import { useNotesPref } from '@/lib/notes-preferences';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import {
  computeStudentAverages, semesterLabel, scoreColor, formatHundredth,
  SEMESTERS,
} from '@/lib/notes-averages';
import { gradeHasScore, gradeStatusBadgeClass, gradeAdaptedBadgeClass } from '@/lib/api';
// YP-70 : source unique des systèmes d'évaluation
import {
  normalizeGradingSystem, semesterIsNumeric, appreciationLabel, roundOfficial,
} from '@/lib/grading-system';

interface StudentNotesTabProps {
  studentId: number;
  classId: number;
  yearName: string;
  onError: (msg: string) => void;
  gradingSystem?: string | null; // YP-70 : grading_system de la classe
}

export default function StudentNotesTab({ studentId, classId, yearName, onError, gradingSystem: gradingSystemProp }: StudentNotesTabProps) {
  const { activeYearId } = useSchoolYear();
  const { pref } = useNotesPref();
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [compensations, setCompensations] = useState<CompensationItem[]>([]);
  const [student, setStudent] = useState<StudentItem | null>(null);
  const [loading, setLoading] = useState(true);
  // YP-65 : choix du semestre pour l'export PDF ('all' = année complète).
  const [semModalOpen, setSemModalOpen] = useState(false);
  const [semChoice, setSemChoice] = useState<1 | 2 | 'all'>('all');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [evs, stu, comps] = await Promise.all([
          evaluationsApi.list(activeYearId ? { school_year_id: activeYearId } : undefined),
          studentsApi.list(classId),
          compensationsApi.list({ student_id: studentId }),
        ]);
        if (cancelled) return;
        setCompensations(comps.filter(hasActiveMeasures));
        const studentEvs = evs
          .filter((e) => e.class_id === classId)
          .map((e) => ({ ...e, grades: (e.grades ?? []).filter((g) => g.student_id === studentId) }));
        setEvaluations(studentEvs);
        setStudent(stu.find((s) => s.id === studentId) ?? null);
      } catch (err) {
        if (!cancelled) onError(err instanceof Error ? err.message : 'Erreur');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [studentId, classId, activeYearId, onError]);

  // YP-70 : système d'évaluation de la classe (défaut notes_1_6, historique préservé)
  const gradingSystem = normalizeGradingSystem(gradingSystemProp);
  const averages = useMemo(() => computeStudentAverages(evaluations, studentId, gradingSystem), [evaluations, studentId, gradingSystem]);

  // YP-70 : par semestre en mode appréciations, on affiche les appréciations (pas de moyenne)
  const appreciationRows = useMemo(() => {
    const map: Record<number, { title: string; date: string; appreciation: string }[]> = {};
    if (semesterIsNumeric(gradingSystem, 1) && semesterIsNumeric(gradingSystem, 2)) return map;
    for (const ev of evaluations) {
      const sem = ev.semester ?? 1;
      if (semesterIsNumeric(gradingSystem, sem)) continue;
      for (const g of (ev.grades ?? [])) {
        if (g.student_id !== studentId) continue;
        if (!map[sem]) map[sem] = [];
        map[sem].push({ title: ev.title, date: ev.evaluation_date, appreciation: appreciationLabel(g.appreciation ?? '') });
      }
    }
    return map;
  }, [evaluations, studentId, gradingSystem]);

  // YP-45 : compensations actives par évaluation (les évaluations chargées sont déjà filtrées élève)
  const compensationsByEval = useMemo(() => {
    const map: Record<number, CompensationItem[]> = {};
    for (const c of compensations) {
      if (!map[c.evaluation_id]) map[c.evaluation_id] = [];
      map[c.evaluation_id].push(c);
    }
    return map;
  }, [compensations]);

  const compensationEntries = useMemo(() => {
    const entries: { title: string; date: string; items: string[] }[] = [];
    for (const ev of evaluations) {
      const comps = compensationsByEval[ev.id] ?? [];
      if (comps.length === 0) continue;
      const items = comps.flatMap((c) => compensationSummary(c));
      if (items.length === 0) continue;
      entries.push({ title: ev.title, date: ev.evaluation_date, items });
    }
    return entries;
  }, [evaluations, compensationsByEval]);

  // YP-45/52 : comptage des résultats hors moyennes (non évalué / pas d'exigences / adapté)
  const notCounted = useMemo(() => {
    let nonEvaluated = 0; let noRequirements = 0; let adapted = 0;
    for (const ev of evaluations) {
      for (const g of (ev.grades ?? [])) {
        if (g.adapted) adapted++;
        if (g.status === 'not_evaluated') nonEvaluated++;
        else if (g.status === 'no_requirements') noRequirements++;
      }
    }
    return { nonEvaluated, noRequirements, adapted, any: nonEvaluated + noRequirements + adapted > 0 };
  }, [evaluations]);

  const hasAnyAverages = SEMESTERS.some((sem) => {
    // YP-70 : un semestre en mode appréciations est « affichable » dès qu'il a des appréciations
    if (!semesterIsNumeric(gradingSystem, sem)) return (appreciationRows[sem] ?? []).length > 0;
    const a = averages[sem];
    return a && Object.keys(a.disciplines).length > 0;
  });

  function exportPdf() {
    if (!student) return;
    const semesters = semChoice === 'all' ? SEMESTERS : [semChoice];
    const semHtml = semesters.map((sem) => {
      // YP-70 : semestre en appréciations → liste des appréciations, pas de moyennes
      if (!semesterIsNumeric(gradingSystem, sem)) {
        const rows = (appreciationRows[sem] ?? []).map((r) =>
          `<div class="disc-row"><span class="disc-name">${r.title} <span class="real">${r.date}</span></span><span class="disc-official" style="font-size:13px;font-weight:600">${r.appreciation}</span></div>`,
        ).join('');
        if (!rows) return '';
        return `
        <div class="semester">
          <div class="sem-title">${semesterLabel(sem)}</div>
          ${rows}
        </div>
      `;
      }
      const a = averages[sem];
      if (!a || Object.keys(a.disciplines).length === 0) return '';
      const discRows = Object.entries(a.disciplines).sort(([x], [y]) => x.localeCompare(y)).map(([disc, pair]) => {
        const realPart = pref.showDetailedAverages
          ? `<span class="real">Réelle ${formatHundredth(pair.real)}</span>`
          : '';
        return `<div class="disc-row"><span class="disc-name">${disc}</span><span class="disc-official">${pair.official}</span>${realPart}</div>`;
      }).join('');
      const overallBlock = pref.showOverallAverage && a.overall
        ? `<div class="overall-row"><span class="overall-label">Moyenne générale</span><span class="overall-value">${a.overall.official}</span>${pref.showDetailedAverages ? `<span class="real">Réelle ${formatHundredth(a.overall.real)}</span>` : ''}</div>`
        : '';
      return `
        <div class="semester">
          <div class="sem-title">${semesterLabel(sem)}</div>
          ${discRows}
          ${overallBlock}
        </div>
      `;
    }).filter(Boolean).join('');

    // YP-45 : visibilité pédagogique dans le PDF (adapté / compensations)
    const pedagoRows = [
      notCounted.adapted > 0 ? `<div class="pedago-row"><span class="badge-adapted">Adapté</span>${notCounted.adapted} évaluation(s) avec note adaptée</div>` : '',
      ...compensationEntries.map((c) => `<div class="pedago-row"><span class="badge-comp">Compensation</span>${c.title} (${c.date}) : ${c.items.map((i) => i.replace(/</g, '&lt;')).join(' · ')}</div>`),
    ].filter(Boolean).join('');
    const pedagoBlock = pedagoRows
      ? `<div class="pedago-section"><div class="pedago-title">Mesures pédagogiques</div>${pedagoRows}</div>`
      : '';

    const w = window.open('', '_blank');
    if (!w) return;
    const titleSuffix = semChoice === 'all' ? 'Année complète' : semesterLabel(semChoice);
    w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>Évaluations - ${titleSuffix}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 24px; max-width: 700px; margin: 0 auto; }
  h1 { font-size: 22px; color: #2563eb; margin-bottom: 4px; }
  .meta { font-size: 13px; color: #64748b; margin-bottom: 8px; }
  .export-date { font-size: 11px; color: #94a3b8; margin-bottom: 20px; }
  .semester { margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; }
  .sem-title { font-size: 16px; font-weight: 700; color: #2563eb; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0; }
  .disc-row { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid #f1f5f9; }
  .disc-name { font-weight: 500; color: #475569; flex: 1; }
  .disc-official { font-size: 18px; font-weight: 800; color: #2563eb; margin-left: auto; }
  .real { font-size: 12px; color: #94a3b8; margin-left: 12px; }
  .overall-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0 4px; margin-top: 8px; border-top: 2px solid #2563eb; }
  .overall-label { font-weight: 700; color: #1e293b; text-transform: uppercase; font-size: 12px; letter-spacing: 1px; flex: 1; }
  .overall-value { font-size: 22px; font-weight: 800; color: #2563eb; margin-left: auto; }
  .pedago-section { margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; }
  .pedago-title { font-size: 14px; font-weight: 700; color: #1e293b; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 1px; }
  .pedago-row { display: flex; align-items: center; gap: 8px; padding: 5px 0; font-size: 13px; color: #475569; }
  .badge-adapted, .badge-comp { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .badge-adapted { background: #f5f3ff; border: 1px solid #ddd6fe; color: #6d28d9; }
  .badge-comp { background: #eff6ff; border: 1px solid #bfdbfe; color: #1d4ed8; }
  ${PDF_PRINT_FOOTER_CSS}
  @media print { body { padding: 12px; } ${PDF_PAGE_MARGIN_BOTTOM} }
</style>
</head><body>
  <img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:88px;height:88px;object-fit:contain;display:block;margin-bottom:14px">
  <h1>Évaluations — ${titleSuffix}</h1>
  <div class="meta">${student.lastname} ${student.firstname} — Année: ${yearName}</div>
  <div class="export-date">Exporté le ${new Date().toLocaleDateString('fr-FR')} · maxpad.ch</div>
  ${semHtml || '<p style="color:#94a3b8">Aucun résultat enregistré.</p>'}
  ${pedagoBlock}
  ${pdfPrintFooterHtml()}
</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 300);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
      </div>
    );
  }

  if (!hasAnyAverages) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
          <GraduationCap className="h-7 w-7 text-slate-400" />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-600">Aucun résultat</p>
        <p className="mt-1 text-sm text-slate-400">Cet élève n'a pas encore de résultats d'évaluations pour cette année</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-slate-900">Moyennes par semestre</h3>
        <button
          onClick={() => setSemModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
        >
          <FileDown className="h-4 w-4" /> PDF Évaluations
        </button>
      </div>

      {semModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setSemModalOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Choisir le semestre</h3>
              <button onClick={() => setSemModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-2">
              {([1, 2, 'all'] as const).map((opt) => (
                <label key={String(opt)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition hover:bg-slate-50">
                  <input
                    type="radio"
                    name="sem-choice"
                    checked={semChoice === opt}
                    onChange={() => setSemChoice(opt)}
                    className="h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-400"
                  />
                  <span className="text-slate-700">{opt === 'all' ? 'Les deux semestres' : semesterLabel(opt)}</span>
                </label>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button onClick={() => setSemModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 transition hover:bg-slate-50">Annuler</button>
              <button onClick={() => { setSemModalOpen(false); exportPdf(); }} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-700">Générer le PDF</button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SEMESTERS.map((sem) => {
          // YP-70 : rendu adapté au mode du semestre (appréciations ≠ moyennes)
          if (!semesterIsNumeric(gradingSystem, sem)) {
            const rows = appreciationRows[sem] ?? [];
            return (
              <div key={sem} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-xs font-bold text-emerald-700">{sem}</span>
                  {semesterLabel(sem)} — Appréciations
                </h4>
                {rows.length === 0 ? (
                  <p className="text-sm text-slate-400">Aucune appréciation enregistrée</p>
                ) : (
                  <div className="space-y-2.5">
                    {rows.map((r, i) => (
                      <div key={i} className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-50 last:border-0">
                        <span className="flex items-center gap-2 text-sm text-slate-600">
                          <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                          {r.title}
                        </span>
                        <span className="text-sm font-semibold text-slate-700">{r.appreciation}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          }
          const a = averages[sem];
          if (!a || Object.keys(a.disciplines).length === 0) {
            return (
              <div key={sem} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h4 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-xs font-bold text-emerald-700">{sem}</span>
                  {semesterLabel(sem)}
                </h4>
                <p className="text-sm text-slate-400">Aucun résultat comptabilisé</p>
              </div>
            );
          }
          return (
            <div key={sem} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-xs font-bold text-emerald-700">{sem}</span>
                {semesterLabel(sem)}
              </h4>
              <div className="space-y-2.5">
                {Object.entries(a.disciplines).sort(([x], [y]) => x.localeCompare(y)).map(([disc, pair]) => (
                  <div key={disc} className="flex items-center justify-between py-1.5 border-b border-slate-50 last:border-0">
                    <span className="flex items-center gap-2 text-sm text-slate-600">
                      <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                      {disc}
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className={`text-base font-bold rounded px-2 py-0.5 ${scoreColor(pair.official)}`}>
                        {pair.official}
                      </span>
                      {pref.showDetailedAverages && (
                        <span className="text-xs text-slate-400">réelle: {formatHundredth(pair.real)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {pref.showOverallAverage && a.overall && (
                <div className="mt-4 pt-3 border-t-2 border-primary-200 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wide">
                    <TrendingUp className="h-4 w-4 text-primary-600" /> Moyenne générale
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className={`text-xl font-bold rounded-lg px-2.5 py-0.5 ${scoreColor(a.overall.official)}`}>
                      {a.overall.official}
                    </span>
                    {pref.showDetailedAverages && (
                      <span className="text-xs text-slate-400">réelle: {formatHundredth(a.overall.real)}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!pref.showOverallAverage && (
        <p className="text-xs text-slate-400">
          La moyenne générale n'est pas affichée. Activez-la dans les paramètres du module Évaluations.
        </p>
      )}

      {compensationEntries.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">Compensations actives</p>
          <div className="space-y-2">
            {compensationEntries.map((c, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <CompensationBadge measures={c.items.length} />
                <span className="font-medium text-slate-700">{c.title}</span>
                <span className="text-xs text-slate-400">{c.date}</span>
                <span className="text-xs text-slate-500">{c.items.join(' · ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {notCounted.any && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">Résultats hors moyennes</p>
          <div className="flex flex-wrap items-center gap-2">
            {notCounted.nonEvaluated > 0 && (
              <span className={gradeStatusBadgeClass('not_evaluated')}>{notCounted.nonEvaluated} · Non évalué</span>
            )}
            {notCounted.noRequirements > 0 && (
              <span className={gradeStatusBadgeClass('no_requirements')}>{notCounted.noRequirements} · Pas d'exigences scolaires</span>
            )}
            {notCounted.adapted > 0 && (
              <span className={gradeAdaptedBadgeClass()}>{notCounted.adapted} · Adapté</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
