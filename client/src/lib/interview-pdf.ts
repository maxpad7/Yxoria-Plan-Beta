import { PDF_PAGE_MARGIN_BOTTOM, PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml } from '@/lib/pdf-footer';
import type { InterviewItem, InterviewCommentItem, StudentItem, ClassItem } from '@/lib/api';

// YP-94C : export PDF des entretiens (individuel, sélection multiple, résultats filtrés).
// Réutilise les conventions Yxoria : fenêtre d'impression, logo, marges A4 et pied de
// page partagés (pdf-footer.ts), pagination corrigée à la YP-94B (protection par carte,
// jamais par liste entière ; les entretiens plus longs qu'une page peuvent continuer).

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));

function fmtDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  const f = d.toLocaleDateString('fr-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return f.charAt(0).toUpperCase() + f.slice(1);
}

function sanitizeFilename(s: string): string {
  return s.replace(/[^a-zA-Z0-9À-ÿ _-]/g, '').trim().replace(/\s+/g, '_');
}

export interface InterviewsPdfData {
  interviews: InterviewItem[];
  studentMap: Map<number, StudentItem>;
  classMap: Map<number, ClassItem>;
  commentsByInterview: Map<number, InterviewCommentItem[]>;
  kind: 'single' | 'selection' | 'filtered';
}

export function interviewsPdfFilename(data: InterviewsPdfData): string {
  const today = new Date().toISOString().slice(0, 10);
  if (data.kind === 'single' && data.interviews.length === 1) {
    const it = data.interviews[0];
    const stu = data.studentMap.get(it.student_id);
    const name = stu ? `${stu.lastname}${stu.firstname}` : '';
    return sanitizeFilename(`Entretien_${name}_${it.interview_date}`);
  }
  const label = data.kind === 'selection' ? 'Selection' : 'Filtres';
  return sanitizeFilename(`Entretiens_${label}_${today}`);
}

function interviewCard(
  it: InterviewItem,
  studentMap: Map<number, StudentItem>,
  classMap: Map<number, ClassItem>,
  comments: InterviewCommentItem[],
): string {
  const stu = studentMap.get(it.student_id);
  const cls = it.class_id ? classMap.get(it.class_id) : null;
  const parts: string[] = [];
  parts.push(
    `<p class="iv-title"><strong>${esc(it.main_subject || 'Entretien')}</strong>${it.important_for_replacement ? ' <span class="badge-imp">Important pour le remplaçant</span>' : ''}</p>`,
  );
  parts.push(`<p class="sub">Élève : <strong>${esc(stu ? `${stu.firstname} ${stu.lastname}` : 'Élève inconnu')}</strong> · Classe : ${esc(cls?.name ?? '—')}</p>`);
  parts.push(`<p class="sub">Date : ${esc(fmtDate(it.interview_date))}${it.interview_time ? ` · ${esc(it.interview_time)}` : ''}</p>`);
  if (it.present_people) {
    parts.push(`<p class="sub">Participants : ${esc(it.present_people.split('\n').join(', '))}</p>`);
  }
  if (it.purposes) parts.push(`<p class="lbl">Finalités</p><div class="block">${esc(it.purposes)}</div>`);
  if (it.report) parts.push(`<p class="lbl">Compte rendu</p><div class="block">${esc(it.report)}</div>`);
  if (comments.length > 0) {
    parts.push('<p class="lbl">Commentaires complémentaires</p>');
    parts.push(
      comments
        .map((c) =>
          `<div class="comment"><p class="c-head">${esc(c.author || 'Auteur inconnu')}${c.role ? ` · ${esc(c.role)}` : ''} · ${esc(c.comment_date)}${c.comment_time ? ` · ${esc(c.comment_time)}` : ''}</p><p>${esc(c.content)}</p></div>`,
        )
        .join(''),
    );
  }
  return `<div class="iv-card">${parts.join('')}</div>`;
}

export function openInterviewsPdf(data: InterviewsPdfData): boolean {
  if (data.interviews.length === 0) return false;

  // Tri : plus récent au plus ancien, second critère stable (identifiant).
  const sorted = [...data.interviews].sort(
    (a, b) =>
      b.interview_date.localeCompare(a.interview_date) ||
      b.interview_time.localeCompare(a.interview_time) ||
      b.id - a.id,
  );

  const filename = interviewsPdfFilename(data);
  const title = sorted.length === 1 ? 'Entretien' : 'Entretiens';
  const studentNames = Array.from(
    new Set(sorted.map((it) => {
      const stu = data.studentMap.get(it.student_id);
      return stu ? `${stu.firstname} ${stu.lastname}` : 'Élève inconnu';
    })),
  );
  const classNames = Array.from(
    new Set(sorted.map((it) => {
      const cls = it.class_id ? data.classMap.get(it.class_id) : null;
      return cls?.name ?? '—';
    })),
  );
  const countLabel = `${sorted.length} entretien${sorted.length > 1 ? 's' : ''}`;
  const scopeLabel =
    sorted.length === 1
      ? `Élève : ${esc(studentNames[0])} · Classe : ${esc(classNames[0])}`
      : `${countLabel} · Élèves : ${esc(studentNames.join(', '))} · Classes : ${esc(classNames.join(', '))}`;
  const generatedLabel = `Généré le ${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}`;

  const cardsHtml = sorted
    .map((it) => interviewCard(it, data.studentMap, data.classMap, data.commentsByInterview.get(it.id) ?? []))
    .join('');

  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8">
<title>${esc(filename)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 32px; max-width: 800px; margin: 0 auto; line-height: 1.5; }
  .logo { width: 88px; height: 88px; object-fit: contain; display: block; margin-bottom: 14px; }
  .header { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 3px solid #2563eb; }
  .header h1 { font-size: 24px; color: #2563eb; margin-bottom: 4px; }
  .header .meta { font-size: 13px; color: #64748b; }
  .iv-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 14px; font-size: 13px; }
  .iv-title { margin-bottom: 6px; }
  .sub { color: #64748b; font-size: 12px; margin-bottom: 3px; }
  .lbl { font-weight: 700; font-size: 12px; color: #475569; text-transform: uppercase; margin-top: 10px; margin-bottom: 4px; }
  .block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; font-size: 12px; color: #334155; white-space: pre-wrap; }
  .comment { border-left: 2px solid #dbeafe; padding: 4px 0 4px 10px; margin-bottom: 6px; }
  .comment p { margin-bottom: 2px; }
  .c-head { font-size: 11px; color: #64748b; }
  .badge-imp { background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; font-size: 11px; font-weight: 600; border-radius: 999px; padding: 1px 8px; }
  @media print {
    body { padding: 16px; max-width: 700px; }
    .header { page-break-after: avoid; }
    .lbl { page-break-after: avoid; }
    .iv-card { page-break-inside: avoid; }
    ${PDF_PAGE_MARGIN_BOTTOM}
  }
  ${PDF_PRINT_FOOTER_CSS}
</style>
</head><body>
  <img class="logo" src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan">
  <div class="header">
    <h1>${esc(title)}</h1>
    <div class="meta">${scopeLabel}</div>
    <div class="meta">${esc(generatedLabel)}</div>
  </div>
  ${cardsHtml}
  ${pdfPrintFooterHtml()}
</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 300);
  return true;
}
