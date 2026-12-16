import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { hasSharedAccess } from '../lib/share-helpers.js';
import { accessForInterview } from '../lib/interview-access.js';

const router = Router();
router.use(authMiddleware);

const FORMAT_VERSION = 1;

async function canAccessClass(userId: number, classId: number): Promise<boolean> {
  const cls = await prisma.class.findUnique({ where: { id: classId } });
  if (!cls) return false;
  if (cls.user_id === userId) return true;
  return hasSharedAccess(userId, classId, 'read');
}

interface PassationStudent {
  lastname: string;
  firstname: string;
  birthdate: string;
  gender: string;
  notes: string;
  avs_number: string;
  native_language: string;
  spoken_language: string;
  religion: string;
  nationality: string;
  residence_country: string;
  commune: string;
  npa: string;
  street: string;
  street_number: string;
  address_complement: string;
  email: string;
  photo_url: string;
}

interface PassationFile {
  format_version: number;
  exported_at: string;
  source_school_year: {
    name: string;
    start_date: string;
    end_date: string;
  };
  student: PassationStudent;
  contacts: any[];
  supports: any[];
  compensations: any[];
  observations: any[];
  trackings: any[];
  evaluations: any[];
  absences: any[];
  documents: any[];
  capability_reports: any[];
  behavior_reports?: any[];
  notes?: any[];
  // YP-94G : entretiens (champ additif, absent des fichiers exportés avant YP-94G).
  // Les commentaires autorisés sont imbriqués dans leur entretien parent.
  interviews?: PassationInterview[];
  // YP-70 : système d'évaluation de la classe source (optionnel : compatibilité
  // avec les passations exportées avant YP-70, défaut = notes_1_6 historique)
  grading_system?: string;
  summary: {
    observations: number;
    trackings: number;
    absences: number;
    evaluations: number;
    documents: number;
    behavior_reports?: number;
    interviews?: number;
    attention_points: string[];
  };
}

// YP-94G : structure d'un entretien exporté dans le fichier .yxoria.
// passation_key = clé de provenance stable (anti-doublons à l'import).
interface PassationInterview {
  source_id: number;
  passation_key: string;
  source_author: string;
  interview_date: string;
  interview_time: string;
  main_subject: string;
  present_people: string;
  purposes: string;
  report: string;
  important_for_replacement: boolean | null;
  created_at: string;
  updated_at: string;
  source_class_name: string;
  source_school_year_name: string;
  comments: {
    source_id: number;
    author: string;
    role: string;
    comment_date: string;
    comment_time: string;
    content: string;
    created_at: string;
  }[];
}

function serializeDate(d: Date | string | undefined): string {
  if (!d) return '';
  if (d instanceof Date) return d.toISOString();
  return String(d);
}

function roundHalf(n: number): number { return Math.round(n * 2) / 2; }
function roundHundredth(n: number): number { return Math.round(n * 100) / 100; }

// YP-70 : arrondi officiel selon le système de la classe (mêmes règles que client/src/lib/grading-system.ts)
function roundOfficial(raw: number, system: string | null | undefined): number {
  if (system === 'notes_0_20') return Math.round(raw);
  if (system === 'notes_1_6_dixiemes') return Math.round(raw * 10) / 10;
  return Math.round(raw * 2) / 2;
}

// YP-70 : le semestre utilise-t-il les notes numériques ? ('appreciations' → jamais ;
// 'mixte' → S2 seulement ; autres → oui). Défaut = notes_1_6 (historique).
function semesterIsNumeric(system: string | null | undefined, semester: number): boolean {
  if (system === 'appreciations') return false;
  if (system === 'mixte') return semester >= 2;
  return true;
}

function countsTowardsAverage(type: string): boolean {
  return type === 'summative' || type === 'certificative';
}

// YP-70 : les appréciations (statuts 'not_evaluated' / 'no_requirements' / adapted) restent
// exclues comme avant ; un semestre en mode appréciations ne produit pas de moyenne.
function computeNotesAverages(evaluations: any[], studentId: number, gradingSystem?: string | null): any[] {
  const map: Record<number, {
    byDiscipline: Record<string, { sum: number; weightSum: number }>;
    overall: { sum: number; weightSum: number };
  }> = {};
  for (const ev of evaluations) {
    const sem = ev.semester ?? 1;
    if (!semesterIsNumeric(gradingSystem, sem)) continue; // YP-70 : appréciations → pas de moyenne
    const disc = ev.custom_discipline && ev.discipline === 'OTHER' ? ev.custom_discipline : (ev.discipline ?? '—');
    const evType = ev.evaluation_type ?? 'summative';
    if (!countsTowardsAverage(evType)) continue;
    const grades = (ev.grades ?? []).filter((g: any) => g.student_id === studentId);
    if (grades.length === 0) continue;
    if (!map[sem]) map[sem] = { byDiscipline: {}, overall: { sum: 0, weightSum: 0 } };
    if (!map[sem].byDiscipline[disc]) map[sem].byDiscipline[disc] = { sum: 0, weightSum: 0 };
    const coef = ev.coefficient ?? 1;
    for (const g of grades) {
      const score = typeof g.score === 'string' ? parseFloat(g.score) : g.score;
      if (isNaN(score)) continue;
      map[sem].byDiscipline[disc].sum += score * coef;
      map[sem].byDiscipline[disc].weightSum += coef;
      map[sem].overall.sum += score * coef;
      map[sem].overall.weightSum += coef;
    }
  }
  const result: any[] = [];
  for (const sem of [1, 2]) {
    const data = map[sem];
    if (!data) continue;
    const disciplines: Record<string, { official: number; real: number }> = {};
    for (const [disc, d] of Object.entries(data.byDiscipline)) {
      if (d.weightSum > 0) {
        const raw = d.sum / d.weightSum;
        disciplines[disc] = { official: roundOfficial(raw, gradingSystem), real: roundHundredth(raw) };
      }
    }
    const overall = data.overall.weightSum > 0
      ? { official: roundOfficial(data.overall.sum / data.overall.weightSum, gradingSystem), real: roundHundredth(data.overall.sum / data.overall.weightSum) }
      : null;
    result.push({ semester: sem, disciplines, overall });
  }
  return result;
}

function buildAttentionPoints(data: Partial<PassationFile>): string[] {
  const points: string[] = [];
  if ((data.observations ?? []).length > 10) {
    points.push(`${(data.observations ?? []).length} observations — volume important à analyser`);
  }
  const negativeObs = (data.observations ?? []).filter((o: any) =>
    typeof o.observation_text === 'string' &&
    /diffic|problème|attention|alerte|absent|retard/i.test(o.observation_text)
  );
  if (negativeObs.length > 0) {
    points.push(`${negativeObs.length} observation(s) contenant des points d'attention`);
  }
  const activeSupports = (data.supports ?? []).filter((s: any) => s.enabled);
  if (activeSupports.length > 0) {
    const types = activeSupports.map((s: any) => s.support_type).join(', ');
    points.push(`Mesures de soutien actives: ${types}`);
  }
  const totalAbsences = (data.absences ?? []).length;
  if (totalAbsences > 5) {
    points.push(`${totalAbsences} absences — fréquence élevée`);
  }
  return points;
}

// GET /passation/:studentId/export — build the passation JSON
router.get('/:studentId/export', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    if (isNaN(studentId)) return res.status(400).json({ error: 'ID invalide' });

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });

    // Verify access via class ownership or share
    const cls = await prisma.class.findUnique({ where: { id: student.class_id } });
    if (!cls) return res.status(404).json({ error: 'Classe introuvable' });
    if (!(await canAccessClass(req.user!.userId, student.class_id))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    // YP-94G : entretiens exportables de l'élève. La confidentialité suit les
    // règles du module Entretiens : ne sont inclus que les entretiens dont
    // l'exporteur a l'accès 'full' (créateur ou titulaire de la classe). Les
    // accès 'view' / 'comment' (équipe, partage READ) ne donnent PAS le droit
    // de transférer la donnée à un autre compte. Les commentaires sont servis
    // selon les mêmes droits que la route interview-comments (accès full = tout).
    const classAccesses = await (async () => {
      const { getInterviewClassAccesses } = await import('../lib/interview-access.js');
      return getInterviewClassAccesses(req.user!.userId);
    })();
    const interviewRows = await (prisma as any).interview.findMany({
      where: { student_id: studentId },
      orderBy: [{ interview_date: 'desc' }, { id: 'desc' }] as never,
      // YP-94I : chargement de la relation user pour résoudre le nom de
      // l'auteur historique (correctif audit YP-94H : source_author sortait
      // toujours vide sans ce include).
      include: { user: { select: { firstname: true, lastname: true } } },
    });
    const exportableInterviews = interviewRows.filter(
      (i: any) => accessForInterview(req.user!.userId, i, classAccesses) === 'full',
    );
    const interviewsWithComments = await Promise.all(
      exportableInterviews.map(async (i: any) => ({
        ...i,
        comments: await prisma.interviewComment.findMany({ where: { interview_id: i.id } }),
      })),
    );

    const [contacts, supports, observations, trackings, evaluations, absences, documents, compensations, capabilityReports, behaviorReports] = await Promise.all([
      prisma.studentContact.findMany({ where: { student_id: studentId } }),
      prisma.studentSupport.findMany({ where: { student_id: studentId } }),
      prisma.observation.findMany({ where: { student_id: studentId } }),
      prisma.tracking.findMany({ where: { student_id: studentId } }),
      prisma.evaluation.findMany({ where: { class_id: student.class_id } }),
      prisma.absence.findMany({ where: { student_id: studentId } }),
      (prisma as any).studentDocument.findMany({ where: { student_id: studentId, archive_id: null } }),
      prisma.compensation.findMany({ where: { student_id: studentId } }),
      prisma.studentCapabilityReport.findMany({ where: { student_id: studentId } }),
      (prisma as any).behaviorReport.findMany({ where: { student_id: studentId } }),
    ]);

    // Fetch grades for each evaluation
    const evalsWithGrades = await Promise.all(
      evaluations.map(async (ev: any) => {
        const grades = await prisma.grade.findMany({ where: { evaluation_id: ev.id } });
        return { ...ev, grades: grades.filter((g: any) => g.student_id === studentId) };
      })
    );

    // Source school year
    let sourceYear: { name: string; start_date: string; end_date: string };
    if (cls.school_year_id) {
      const sy = await prisma.schoolYear.findUnique({ where: { id: cls.school_year_id } });
      sourceYear = {
        name: sy?.name ?? '—',
        start_date: sy?.start_date ?? '',
        end_date: sy?.end_date ?? '',
      };
    } else {
      sourceYear = { name: cls.school_year || '—', start_date: '', end_date: '' };
    }

    const studentData: PassationStudent = {
      lastname: student.lastname,
      firstname: student.firstname,
      birthdate: student.birthdate,
      gender: student.gender,
      notes: student.notes,
      avs_number: student.avs_number,
      native_language: student.native_language,
      spoken_language: student.spoken_language,
      religion: student.religion,
      nationality: student.nationality,
      residence_country: student.residence_country,
      commune: student.commune,
      npa: student.npa,
      street: student.street,
      street_number: student.street_number,
      address_complement: student.address_complement,
      email: student.email,
      photo_url: student.photo_url,
    };

    const file: PassationFile = {
      format_version: FORMAT_VERSION,
      exported_at: new Date().toISOString(),
      source_school_year: sourceYear,
      student: studentData,
      // YP-70 : système d'évaluation de la classe source (les appréciations des notes
      // sont déjà incluses dans grades via le spread — champ additif, sans effet sur
      // les passations exportées avant YP-70)
      grading_system: (cls as any).grading_system ?? 'notes_1_6',
      contacts: contacts.map((c: any) => ({ ...c, created_at: serializeDate(c.created_at), updated_at: serializeDate(c.updated_at) })),
      supports: supports.map((s: any) => ({ ...s, created_at: serializeDate(s.created_at), updated_at: serializeDate(s.updated_at) })),
      compensations: compensations.map((c: any) => ({ ...c, created_at: serializeDate(c.created_at), updated_at: serializeDate(c.updated_at) })),
      observations: observations.map((o: any) => ({ ...o, created_at: serializeDate(o.created_at), updated_at: serializeDate(o.updated_at) })),
      trackings: trackings.map((t: any) => ({ ...t, created_at: serializeDate(t.created_at), updated_at: serializeDate(t.updated_at) })),
      evaluations: evalsWithGrades.map((e: any) => ({
        ...e,
        created_at: serializeDate(e.created_at),
        updated_at: serializeDate(e.updated_at),
        grades: e.grades.map((g: any) => ({ ...g, created_at: serializeDate(g.created_at), updated_at: serializeDate(g.updated_at) })),
      })),
      notes: computeNotesAverages(evalsWithGrades, studentId, (cls as any).grading_system),
      absences: absences.map((a: any) => ({ ...a, created_at: serializeDate(a.created_at), updated_at: serializeDate(a.updated_at) })),
      documents: documents.map((d: any) => ({ ...d, created_at: serializeDate(d.created_at), updated_at: serializeDate(d.updated_at) })),
      capability_reports: capabilityReports.map((r: any) => ({ ...r, created_at: serializeDate(r.created_at), updated_at: serializeDate(r.updated_at) })),
      // YP-92B : bilans comportementaux (champ additif, absent des fichiers exportés avant YP-92B)
      behavior_reports: behaviorReports.map((r: any) => ({ ...r, created_at: serializeDate(r.created_at), updated_at: serializeDate(r.updated_at) })),
      // YP-94G : entretiens + commentaires autorisés (champ additif, absent des
      // fichiers exportés avant YP-94G). Valeurs historiques préservées telles
      // quelles (participants enregistrés, jamais reconstruits depuis l'équipe).
      // Année source résolue depuis la classe source (jamais l'ID, qui diffère
      // entre comptes — leçon YP-86J).
      interviews: interviewsWithComments.map((i: any) => ({
        source_id: i.id,
        passation_key: `iv_${i.id}_${serializeDate(i.created_at)}`,
        // YP-94I : un entretien déjà issu d'une passation conserve son
        // auteur historique stocké (le propriétaire actuel n'est jamais
        // présenté comme auteur) ; sinon résolution depuis le compte,
        // sans erreur si le compte est indisponible, jamais d'auteur inventé.
        source_author: (typeof i.source_author === 'string' && i.source_author)
          ? i.source_author
          : (i.user ? `${i.user.firstname} ${i.user.lastname}`.trim() : ''),
        interview_date: i.interview_date,
        interview_time: i.interview_time ?? '',
        main_subject: i.main_subject ?? '',
        present_people: i.present_people ?? '',
        purposes: i.purposes ?? '',
        report: i.report ?? '',
        important_for_replacement: i.important_for_replacement ?? null,
        created_at: serializeDate(i.created_at),
        updated_at: serializeDate(i.updated_at),
        source_class_name: cls.name,
        source_school_year_name: sourceYear.name,
        comments: (i.comments ?? []).map((c: any) => ({
          source_id: c.id,
          author: c.author ?? '',
          role: c.role ?? '',
          comment_date: c.comment_date ?? '',
          comment_time: c.comment_time ?? '',
          content: c.content ?? '',
          created_at: serializeDate(c.created_at),
        })),
      })),
      summary: {
        observations: observations.length,
        trackings: trackings.length,
        absences: absences.length,
        evaluations: evalsWithGrades.length,
        documents: documents.length,
        behavior_reports: behaviorReports.length,
        interviews: interviewsWithComments.length,
        attention_points: [],
      },
    };
    file.summary.attention_points = buildAttentionPoints(file);

    const slug = `${student.lastname}_${student.firstname}`.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${slug}.yxoria"`);
    return res.json(file);
  } catch (err) {
    console.error('Export passation error:', err);
    return res.status(500).json({ error: 'Erreur serveur lors de l\'export' });
  }
});

// POST /passation/import — import a passation file, create student + archive
router.post('/import', async (req: AuthedRequest, res: Response) => {
  try {
    const { class_id, passation } = req.body as { class_id?: number; passation?: PassationFile };
    if (!class_id) return res.status(400).json({ error: 'Classe de destination obligatoire' });
    if (!passation) return res.status(400).json({ error: 'Fichier de passation manquant' });
    if (passation.format_version !== FORMAT_VERSION) {
      return res.status(400).json({ error: `Format non supporté (version ${passation.format_version}). Version attendue: ${FORMAT_VERSION}` });
    }
    if (!passation.student || !passation.student.lastname || !passation.student.firstname) {
      return res.status(400).json({ error: 'Fichier corrompu: identité élève manquante' });
    }

    // Verify destination class belongs to user or user has write share access
    const cls = await prisma.class.findUnique({ where: { id: class_id } });
    if (!cls) return res.status(404).json({ error: 'Classe de destination introuvable' });
    if (cls.user_id !== req.user!.userId && !(await hasSharedAccess(req.user!.userId, class_id, 'write'))) {
      return res.status(403).json({ error: 'Accès non autorisé à cette classe' });
    }

    const s = passation.student;

    // 1. Create the active student identity
    const newStudent = await prisma.student.create({
      data: {
        class_id,
        lastname: s.lastname,
        firstname: s.firstname,
        birthdate: s.birthdate ?? '',
        notes: s.notes ?? '',
        gender: s.gender ?? '',
        avs_number: s.avs_number ?? '',
        native_language: s.native_language ?? '',
        spoken_language: s.spoken_language ?? '',
        religion: s.religion ?? '',
        nationality: s.nationality ?? '',
        residence_country: s.residence_country ?? '',
        commune: s.commune ?? '',
        npa: s.npa ?? '',
        street: s.street ?? '',
        street_number: s.street_number ?? '',
        address_complement: s.address_complement ?? '',
        email: s.email ?? '',
        photo_url: s.photo_url ?? '',
      },
    });

    // 2. Import contacts (legal representatives) as active records
    for (const c of passation.contacts ?? []) {
      await prisma.studentContact.create({
        data: {
          user_id: req.user!.userId,
          school_year_id: cls.school_year_id ?? null,
          student_id: newStudent.id,
          gender: c.gender ?? '',
          lastname: c.lastname ?? '',
          firstname: c.firstname ?? '',
          relationship: c.relationship ?? '',
          birthdate: c.birthdate ?? '',
          parental_authority: c.parental_authority ?? false,
          avs_number: c.avs_number ?? '',
          nationality: c.nationality ?? '',
          residence_country: c.residence_country ?? '',
          commune: c.commune ?? '',
          npa: c.npa ?? '',
          street: c.street ?? '',
          street_number: c.street_number ?? '',
          address_complement: c.address_complement ?? '',
          phone_private: c.phone_private ?? '',
          phone_work: c.phone_work ?? '',
          email_private: c.email_private ?? '',
          email_work: c.email_work ?? '',
        },
      });
    }

    // 3. Import active supports (measures still valid) as active records
    for (const sup of passation.supports ?? []) {
      if (!sup.enabled) continue;
      await prisma.studentSupport.create({
        data: {
          user_id: req.user!.userId,
          school_year_id: cls.school_year_id ?? null,
          student_id: newStudent.id,
          support_type: sup.support_type,
          enabled: true,
          start_date: sup.start_date ?? '',
          status: sup.status ?? '',
          reference_person: sup.reference_person ?? '',
          remarks: sup.remarks ?? '',
          extra_time: sup.extra_time ?? false,
          extra_time_minutes: sup.extra_time_minutes ?? 0,
          computer: sup.computer ?? false,
          instructions_reread: sup.instructions_reread ?? false,
          instructions_reformulated: sup.instructions_reformulated ?? false,
          extra_material: sup.extra_material ?? false,
          extra_material_desc: sup.extra_material_desc ?? '',
          differentiated_format: sup.differentiated_format ?? false,
          differentiated_format_desc: sup.differentiated_format_desc ?? '',
          adult_dictation: sup.adult_dictation ?? false,
          other: sup.other ?? false,
          other_desc: sup.other_desc ?? '',
        },
      });
    }

    // 5. Import capability reports (historique complet des bilans)
    for (const rep of passation.capability_reports ?? []) {
      await prisma.studentCapabilityReport.create({
        data: {
          user_id: req.user!.userId,
          school_year_id: cls.school_year_id ?? null,
          student_id: newStudent.id,
          semester: rep.semester === 2 ? 2 : 1,
          report_date: rep.report_date ?? '',
          title: rep.title ?? '',
          author: rep.author ?? '',
          communication: rep.communication ?? '',
          collaboration: rep.collaboration ?? '',
          critical_thinking: rep.critical_thinking ?? '',
          creative_thinking: rep.creative_thinking ?? '',
          reflective_approach: rep.reflective_approach ?? '',
          learning_strategies: rep.learning_strategies ?? '',
        },
      });
    }

    // 5bis. YP-92B : réimport actif des bilans comportementaux (validé YP-92A) —
    // l'enseignant suivant les retrouve directement dans l'onglet Comportement.
    for (const rep of passation.behavior_reports ?? []) {
      await (prisma as any).behaviorReport.create({
        data: {
          user_id: req.user!.userId,
          school_year_id: cls.school_year_id ?? null,
          student_id: newStudent.id,
          class_id: cls.id,
          report_date: rep.report_date ?? '',
          type: ['positive', 'watch', 'incident', 'information'].includes(rep.type) ? rep.type : 'information',
          content: rep.content ?? '',
          author: rep.author ?? '',
          important_for_replacement: rep.important_for_replacement ?? false,
        },
      });
    }

    // 5ter. YP-94G : réimport actif des entretiens + commentaires autorisés.
    // IDs neufs (les IDs sources ne servent qu'à la provenance) ; user_id =
    // nouvel enseignant ; auteur historique préservé en texte (source_author).
    // Idempotence : passation_key unique par compte — un même fichier réimporté
    // ne duplique rien (les doublons sont ignorés, pas recalculés sur date/contenu).
    // Validation défensive : le fichier .yxoria est une entrée non fiable.
    const importedInterviewIds = new Map<number, number>();
    for (const iv of (passation.interviews ?? []) as any[]) {
      if (!iv || typeof iv !== 'object') continue;
      const ivDate = typeof iv.interview_date === 'string' && iv.interview_date.length <= 20 ? iv.interview_date : '';
      if (!ivDate) continue; // entretien sans date invalide → ignoré (entrée non fiable)
      const passationKey = typeof iv.passation_key === 'string' && iv.passation_key.length <= 150 ? iv.passation_key : '';
      if (passationKey) {
        const dup = await (prisma as any).interview.findFirst({
          where: { user_id: req.user!.userId, passation_key: passationKey },
        });
        if (dup) { importedInterviewIds.set(iv.source_id ?? 0, dup.id); continue; }
      }
      const createdInterview = await prisma.interview.create({
        data: {
          user_id: req.user!.userId,
          student_id: newStudent.id,
          class_id: cls.id,
          interview_date: ivDate,
          interview_time: typeof iv.interview_time === 'string' && iv.interview_time.length <= 10 ? iv.interview_time : '',
          main_subject: typeof iv.main_subject === 'string' ? iv.main_subject.slice(0, 200) : '',
          present_people: typeof iv.present_people === 'string' ? iv.present_people : '',
          purposes: typeof iv.purposes === 'string' ? iv.purposes : '',
          report: typeof iv.report === 'string' ? iv.report : '',
          important_for_replacement: typeof iv.important_for_replacement === 'boolean' ? iv.important_for_replacement : null,
          source_author: typeof iv.source_author === 'string' ? iv.source_author.slice(0, 255) : '',
          passation_key: passationKey || null,
        },
      });
      importedInterviewIds.set(iv.source_id ?? 0, createdInterview.id);
      for (const c of (iv.comments ?? []) as any[]) {
        if (!c || typeof c !== 'object' || typeof c.content !== 'string' || !c.content.trim()) continue;
        await prisma.interviewComment.create({
          data: {
            interview_id: createdInterview.id,
            user_id: req.user!.userId,
            author: typeof c.author === 'string' ? c.author.slice(0, 150) : '',
            role: typeof c.role === 'string' && c.role.length <= 60 ? c.role : '',
            comment_date: typeof c.comment_date === 'string' && c.comment_date.length <= 20 ? c.comment_date : '',
            comment_time: typeof c.comment_time === 'string' && c.comment_time.length <= 10 ? c.comment_time : '',
            content: c.content.trim(),
          },
        });
      }
    }

    // 6. Create the archive with all historical pedagogical data
    const archiveData = {
      observations: passation.observations ?? [],
      trackings: passation.trackings ?? [],
      evaluations: passation.evaluations ?? [],
      absences: passation.absences ?? [],
      compensations: passation.compensations ?? [],
      supports: (passation.supports ?? []).filter((x: any) => !x.enabled),
      capability_reports: passation.capability_reports ?? [],
      behavior_reports: passation.behavior_reports ?? [],
      // YP-94G : entretiens archivés (conservation historique, champ additif)
      interviews: passation.interviews ?? [],
      notes: passation.notes ?? [],
      // YP-70 : restauration additive du système d'évaluation source et des appréciations
      // (grands spread déjà inclus dans evaluations[].grades[]). Défauts = notes_1_6 /
      // '' pour les passations exportées avant YP-70 (aucune rupture de compatibilité).
      grading_system: passation.grading_system ?? 'notes_1_6',
    };

    const archive = await (prisma as any).studentArchive.create({
      data: {
        student_id: newStudent.id,
        user_id: req.user!.userId,
        school_year_name: passation.source_school_year?.name ?? '—',
        source_year_start_date: passation.source_school_year?.start_date ?? '',
        source_year_end_date: passation.source_school_year?.end_date ?? '',
        data: archiveData as never,
        summary: passation.summary as never,
      },
    });

    // 5. Import documents into the archive
    for (const doc of passation.documents ?? []) {
      await (prisma as any).studentDocument.create({
        data: {
          student_id: newStudent.id,
          user_id: req.user!.userId,
          name: doc.name ?? 'document',
          file_type: doc.file_type ?? '',
          mime_type: doc.mime_type ?? 'application/octet-stream',
          size_bytes: doc.size_bytes ?? 0,
          content_base64: doc.content_base64 ?? '',
          archive_id: archive.id,
        },
      });
    }

    return res.status(201).json({
      message: 'Passation importée avec succès',
      student: newStudent,
      archive_id: archive.id,
      archive_year: passation.source_school_year?.name ?? '—',
    });
  } catch (err) {
    console.error('Import passation error:', err);
    return res.status(500).json({ error: 'Erreur serveur lors de l\'import' });
  }
});

// GET /passation/:studentId/archives — list archives (timeline)
router.get('/:studentId/archives', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    if (isNaN(studentId)) return res.status(400).json({ error: 'ID invalide' });

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });

    const cls = await prisma.class.findUnique({ where: { id: student.class_id } });
    if (!cls) return res.status(404).json({ error: 'Classe introuvable' });
    if (!(await canAccessClass(req.user!.userId, student.class_id))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const archives = await (prisma as any).studentArchive.findMany({
      where: { student_id: studentId },
      orderBy: { school_year_name: 'asc' },
    });

    return res.json(archives.map((a: any) => ({
      id: a.id,
      student_id: a.student_id,
      school_year_name: a.school_year_name,
      imported_at: serializeDate(a.imported_at),
      summary: a.summary,
    })));
  } catch (err) {
    console.error('List archives error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /passation/:studentId/archives/:archiveId — full archive content
router.get('/:studentId/archives/:archiveId', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    const archiveId = parseInt(req.params.archiveId, 10);
    if (isNaN(studentId) || isNaN(archiveId)) return res.status(400).json({ error: 'ID invalide' });

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });

    if (!(await canAccessClass(req.user!.userId, student.class_id))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const archive = await (prisma as any).studentArchive.findUnique({ where: { id: archiveId } });
    if (!archive || archive.student_id !== studentId) {
      return res.status(404).json({ error: 'Archive introuvable' });
    }

    const documents = await (prisma as any).studentDocument.findMany({
      where: { archive_id: archiveId },
      orderBy: { name: 'asc' },
    });

    return res.json({
      id: archive.id,
      student_id: archive.student_id,
      school_year_name: archive.school_year_name,
      source_year_start_date: archive.source_year_start_date,
      source_year_end_date: archive.source_year_end_date,
      imported_at: serializeDate(archive.imported_at),
      data: archive.data,
      summary: archive.summary,
      documents: documents.map((d: any) => ({
        id: d.id,
        name: d.name,
        file_type: d.file_type,
        mime_type: d.mime_type,
        size_bytes: d.size_bytes,
        created_at: serializeDate(d.created_at),
      })),
    });
  } catch (err) {
    console.error('Get archive error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /passation/:studentId/documents/:docId/download — download a document
router.get('/:studentId/documents/:docId/download', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    const docId = parseInt(req.params.docId, 10);
    if (isNaN(studentId) || isNaN(docId)) return res.status(400).json({ error: 'ID invalide' });

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });
    if (!(await canAccessClass(req.user!.userId, student.class_id))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const doc = await (prisma as any).studentDocument.findUnique({ where: { id: docId } });
    if (!doc || doc.student_id !== studentId) {
      return res.status(404).json({ error: 'Document introuvable' });
    }

    const buf = Buffer.from(doc.content_base64 ?? '', 'base64');
    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${doc.name}"`);
    return res.send(buf);
  } catch (err) {
    console.error('Download document error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /passation/:studentId/documents — upload a document (active, non-archived)
router.post('/:studentId/documents', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    if (isNaN(studentId)) return res.status(400).json({ error: 'ID invalide' });

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });
    const cls = await prisma.class.findUnique({ where: { id: student.class_id } });
    if (!cls || (cls.user_id !== req.user!.userId && !(await hasSharedAccess(req.user!.userId, student.class_id, 'write')))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const { name, file_type, mime_type, content_base64 } = req.body as {
      name?: string; file_type?: string; mime_type?: string; content_base64?: string;
    };
    if (!name || !content_base64) {
      return res.status(400).json({ error: 'Nom et contenu du document obligatoires' });
    }

    const sizeBytes = Math.floor((content_base64.length * 3) / 4);
    const doc = await (prisma as any).studentDocument.create({
      data: {
        student_id: studentId,
        user_id: req.user!.userId,
        name,
        file_type: file_type ?? '',
        mime_type: mime_type ?? 'application/octet-stream',
        size_bytes: sizeBytes,
        content_base64,
        archive_id: null,
      },
    });

    return res.status(201).json({
      id: doc.id,
      student_id: doc.student_id,
      name: doc.name,
      file_type: doc.file_type,
      mime_type: doc.mime_type,
      size_bytes: doc.size_bytes,
      created_at: serializeDate(doc.created_at),
    });
  } catch (err) {
    console.error('Upload document error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /passation/:studentId/documents — list active documents
router.get('/:studentId/documents', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    if (isNaN(studentId)) return res.status(400).json({ error: 'ID invalide' });

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });
    if (!(await canAccessClass(req.user!.userId, student.class_id))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const docs = await (prisma as any).studentDocument.findMany({
      where: { student_id: studentId, archive_id: null },
      orderBy: { created_at: 'desc' },
    });

    return res.json(docs.map((d: any) => ({
      id: d.id,
      student_id: d.student_id,
      name: d.name,
      file_type: d.file_type,
      mime_type: d.mime_type,
      size_bytes: d.size_bytes,
      created_at: serializeDate(d.created_at),
    })));
  } catch (err) {
    console.error('List documents error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// DELETE /passation/:studentId/documents/:docId — delete an active document
router.delete('/:studentId/documents/:docId', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    const docId = parseInt(req.params.docId, 10);
    if (isNaN(studentId) || isNaN(docId)) return res.status(400).json({ error: 'ID invalide' });

    const doc = await (prisma as any).studentDocument.findUnique({ where: { id: docId } });
    if (!doc || doc.student_id !== studentId) {
      return res.status(404).json({ error: 'Document introuvable' });
    }
    if (doc.archive_id !== null) {
      return res.status(403).json({ error: 'Les documents archivés ne sont pas modifiables' });
    }
    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });
    const cls = await prisma.class.findUnique({ where: { id: student.class_id } });
    if (!cls || (cls.user_id !== req.user!.userId && !(await hasSharedAccess(req.user!.userId, student.class_id, 'write')))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await (prisma as any).studentDocument.delete({ where: { id: docId } });
    return res.json({ message: 'Document supprimé avec succès' });
  } catch (err) {
    console.error('Delete document error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
