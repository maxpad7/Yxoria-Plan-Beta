// ============================================================
// YP-54 / YP-55 : synthèse élève — résumé factuel + chronologie.
// Génération par règles à partir des données existantes (aucune IA, aucun appel réseau).
// Réutilisable : dossier élève, PDF, futurs dossiers d'accompagnement / passation.
// ============================================================

import {
  SUPPORT_TYPES, computeAbsenceHalfDays, formatAbsenceHalfDays, gradeHasScore, absenceDayPeriodWeight,
  supportStatusLabel,
  type StudentItem, type StudentSupportItem, type ObservationItem,
  type AbsenceItem, type EvaluationItem, type InterviewItem, type TrackingItem,
} from '@/lib/api';

export interface StudentSynthesisInput {
  student: Partial<StudentItem>;
  supports: StudentSupportItem[];
  observations: ObservationItem[];
  absences: AbsenceItem[];
  evaluations: EvaluationItem[];
  interviews: InterviewItem[];
  trackings?: TrackingItem[];
  className: string;
}

export interface TimelineEvent {
  date: string;       // YYYY-MM-DD (ou année seule)
  year: string;       // clé de groupement (ex. "2025")
  label: string;
  detail: string;
  kind: 'support' | 'adjustment' | 'interview' | 'milestone';
}

// ─── Chronologie (YP-55) ───────────────────────────────────

export function buildStudentTimeline(input: StudentSynthesisInput): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const { student, supports, interviews } = input;

  // Entrée dans l'établissement : création de la fiche élève.
  const created = student.created_at?.slice(0, 10);
  if (created) {
    events.push({
      date: created,
      year: created.slice(0, 4),
      label: 'Entrée dans l\u2019établissement',
      detail: `Fiche élève créée (classe actuelle : ${input.className})`,
      kind: 'milestone',
    });
  }

  // Débuts de suivis spécialisés + aménagements (YP-55 : mesure de soutien, aménagements).
  for (const s of supports) {
    if (!s.enabled) continue;
    const label = SUPPORT_TYPES.find((t) => t.key === s.support_type)?.label ?? s.support_type;
    const hasMeasures = s.extra_time || s.computer || s.instructions_reread || s.instructions_reformulated ||
      s.extra_material || s.differentiated_format || s.adult_dictation || s.other;
    const start = s.start_date?.slice(0, 10);
    if (start) {
      events.push({
        date: start,
        year: start.slice(0, 4),
        label: `Début du suivi : ${label}`,
        detail: s.status ? `Statut : ${supportStatusLabel(s.status)}` : '',
        kind: 'support',
      });
    }
    if (hasMeasures) {
      const dateRef = start ?? s.created_at?.slice(0, 10) ?? '';
      if (dateRef) {
        events.push({
          date: dateRef,
          year: dateRef.slice(0, 4),
          label: 'Mise en place d\u2019aménagements',
          detail: label,
          kind: 'adjustment',
        });
      }
    }
  }

  // Entretiens marquants (tous les entretiens sont retenus : acte formel de suivi).
  // Détail factuel uniquement : participants et décisions enregistrées.
  for (const itv of interviews) {
    const date = itv.interview_date?.slice(0, 10);
    if (!date) continue;
    const details: string[] = [];
    if (itv.present_people) details.push(`Participants : ${itv.present_people}`);
    if (itv.purposes) details.push(`Décisions / objectifs : ${itv.purposes.slice(0, 140)}`);
    events.push({
      date,
      year: date.slice(0, 4),
      label: itv.main_subject || 'Entretien',
      detail: details.join(' — ').slice(0, 200),
      kind: 'interview',
    });
  }

  // Suivis importants (flag « important » ou tous si peu nombreux).
  const trackings = input.trackings ?? [];
  const keyTrackings = trackings.filter(
    (t) => t.important_for_replacement || (t.title && t.title.length > 3),
  );
  for (const t of keyTrackings) {
    const date = t.tracking_date?.slice(0, 10);
    if (!date) continue;
    events.push({
      date,
      year: date.slice(0, 4),
      label: t.title || 'Suivi',
      detail: t.description ? t.description.slice(0, 140) : '',
      kind: 'adjustment',
    });
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

// ─── Résumé automatique (YP-54) ────────────────────────────

function fmtYear(d: string): string {
  return d?.slice(0, 4) ?? '';
}

// Progression par discipline : compare la moyenne du semestre 2 (ou la plus récente)
// à celle du semestre 1 — simple, factuel, sans sur-interprétation.
function disciplineTrends(evaluations: EvaluationItem[]): string[] {
  const byDisc = new Map<string, number[]>();
  for (const ev of evaluations) {
    const disc = ev.custom_discipline || ev.discipline;
    if (!disc) continue;
    const scores = ev.grades
      .filter((g) => gradeHasScore(g.status) && typeof g.score === 'number' && !Number.isNaN(g.score))
      .map((g) => g.score);
    if (scores.length === 0) continue;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    byDisc.set(disc, [...(byDisc.get(disc) ?? []), avg]);
  }
  const trends: string[] = [];
  for (const [disc, avgs] of byDisc) {
    if (avgs.length < 2) continue;
    const first = avgs[0];
    const last = avgs[avgs.length - 1];
    const delta = last - first;
    if (delta >= 0.5) trends.push(`Progression en ${disc}`);
    else if (delta <= -0.5) trends.push(`Difficultés persistantes en ${disc}`);
  }
  return trends;
}

// Évaluations importantes pour le PDF : celles avec note réelle,
// triées par date décroissante, limitées aux plus récentes.
export function keyEvaluations(evaluations: EvaluationItem[], studentId: number, limit = 6): EvaluationItem[] {
  return evaluations
    .filter((ev) => ev.grades.some((g) => g.student_id === studentId && gradeHasScore(g.status)))
    .sort((a, b) => (b.evaluation_date ?? '').localeCompare(a.evaluation_date ?? ''))
    .slice(0, limit);
}

// Absences significatives pour le PDF : journées complètes uniquement
// (les demi-journées isolées relèvent du détail, pas de la synthèse).
export function significantAbsences(absences: AbsenceItem[], limit = 10): AbsenceItem[] {
  return absences
    .filter((a) => absenceDayPeriodWeight(a.day_period) >= 2)
    .sort((a, b) => (b.absence_date ?? '').localeCompare(a.absence_date ?? ''))
    .slice(0, limit);
}

// Observations importantes pour le PDF : marquées « important » ou textes substantiels.
export function keyObservations(observations: ObservationItem[], limit = 8): ObservationItem[] {
  return observations
    .filter((o) => o.important_for_replacement || o.observation_text.length > 80)
    .sort((a, b) => (b.observation_date ?? '').localeCompare(a.observation_date ?? ''))
    .slice(0, limit);
}

export function buildStudentSummary(input: StudentSynthesisInput): string {
  const { student, supports, observations, absences, evaluations, interviews } = input;
  const sentences: string[] = [];

  // Ancienneté.
  const created = student.created_at?.slice(0, 10);
  if (created) {
    sentences.push(`Élève suivi depuis ${fmtYear(created)}`);
  }

  // Suivis spécialisés actifs.
  const active = supports.filter((s) => s.enabled);
  if (active.length > 0) {
    const labels = active.map((s) => SUPPORT_TYPES.find((t) => t.key === s.support_type)?.label ?? s.support_type);
    const starts = active.map((s) => s.start_date?.slice(0, 10)).filter(Boolean).sort();
    const since = starts.length > 0 ? ` depuis ${fmtYear(starts[0])}` : '';
    sentences.push(`Bénéficie de ${labels.join(', ')}${since}`);
  }

  // Aménagements (mesures concrètes).
  const measures: string[] = [];
  for (const s of active) {
    if (s.extra_time) measures.push('temps supplémentaire');
    if (s.computer) measures.push('ordinateur');
    if (s.instructions_reread) measures.push('relecture des consignes');
    if (s.instructions_reformulated) measures.push('reformulation des consignes');
    if (s.extra_material) measures.push('matériel supplémentaire');
    if (s.differentiated_format) measures.push('format différencié');
    if (s.adult_dictation) measures.push('dictée à l\u2019adulte');
  }
  if (measures.length > 0) {
    sentences.push(`Aménagements en place : ${measures.slice(0, 4).join(', ')}`);
  }

  // Tendances scolaires (YP-52 : seules les notes réelles sont prises en compte).
  sentences.push(...disciplineTrends(evaluations).slice(0, 3));

  // Absentéisme (demi-journées, règle YP-66).
  const absHalfDays = computeAbsenceHalfDays(absences);
  if (absHalfDays >= 10) {
    sentences.push(`Absentéisme noté : ${formatAbsenceHalfDays(absHalfDays)} sur l'année`);
  }

  // Observations marquantes (importantes pour remplacement ou texte long).
  const keyObs = observations.filter((o) => o.important_for_replacement || o.observation_text.length > 80);
  if (keyObs.length > 0) {
    const latest = keyObs[keyObs.length - 1];
    const text = latest.observation_text.slice(0, 100);
    sentences.push(`Dernière observation notable (${latest.observation_date}) : ${text}${latest.observation_text.length > 100 ? '…' : ''}`);
  }

  // Entretiens : nombre, date du dernier, éléments marquants (décisions), uniquement
  // à partir des données réellement enregistrées.
  if (interviews.length > 0) {
    const withDates = interviews.filter((i) => i.interview_date).sort((a, b) => a.interview_date.localeCompare(b.interview_date));
    const last = withDates[withDates.length - 1];
    const since = last ? fmtYear(last.interview_date) : '';
    sentences.push(`${interviews.length} entretien${interviews.length > 1 ? 's' : ''} réalisé${interviews.length > 1 ? 's' : ''} avec la famille${since ? ` depuis ${since}` : ''}`);
    const lastWithDecision = [...withDates].reverse().find((i) => i.purposes?.trim());
    if (lastWithDecision) {
      sentences.push(`Dernier entretien (${lastWithDecision.interview_date}) — décisions : ${lastWithDecision.purposes.slice(0, 120)}${lastWithDecision.purposes.length > 120 ? '…' : ''}`);
    }
  }

  if (sentences.length === 0) {
    return 'Aucune information de synthèse disponible pour cet élève pour le moment.';
  }
  return sentences.join('. ') + '.';
}
