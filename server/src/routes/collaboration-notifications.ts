// YP-93C : notifications collaboratives ciblées.
//
// Une notification est créée VOLONTAIREMENT par l'expéditeur (bouton
// « Notifier mes collègues », YP-93F) après un enregistrement réussi.
// Aucune notification automatique à la sauvegarde.
//
// Règles de sécurité :
// - destinataires calculés côté serveur uniquement (partages acceptés
//   couvrant la classe + propriétaire), l'expéditeur est toujours exclu ;
// - module et action dans des listes fermées ;
// - l'enregistrement visé est réellement recherché et vérifié
//   (existence, classe, élève) ; les données personnelles (class_id null)
//   sont refusées ;
// - title/body génériques générés côté serveur, jamais de contenu
//   pédagogique ou médical dans la notification ;
// - anti-doublons par clé d'idempotence optionnelle (double-clic) sans
//   contrainte unique permanente : notifier la même donnée plus tard avec
//   une nouvelle clé reste possible.
// Alias : les partages suivent le compte propriétaire ; aucune notification
// n'est créée au nom d'un alias, et la lecture applique le filtre de classes
// de l'alias actif (x-alias-id) comme partout ailleurs.

import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord, getCollaborationRecipients } from '../lib/share-helpers.js';
import { resolveAliasAccess, aliasFilterClassIds } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

// ─── Listes fermées ──────────────────────────────────────────────────

const MODULES = [
  'homework',
  'evaluation',
  'observation',
  'tracking',
  'absence',
  'capability',
  'behavior',
  'interview',
  'carnet_note',
  'carnet_summary',
] as const;
type CollabModule = (typeof MODULES)[number];

const ACTIONS = ['created', 'updated'] as const;
type CollabAction = (typeof ACTIONS)[number];

// Distinction carnet : les notes rapides et les résumés de journée ont des
// identifiants indépendants (tables différentes) → deux valeurs de module
// explicites pour éviter toute collision de record_id.

const NOTIFICATION_TEMPLATES: Record<CollabModule, { title: string; body: string }> = {
  homework: { title: 'Nouveau devoir', body: 'Un collègue a ajouté un devoir dans une classe partagée.' },
  evaluation: { title: 'Nouvelle évaluation', body: 'Un collègue a ajouté une évaluation dans une classe partagée.' },
  observation: { title: 'Nouvelle observation', body: 'Un collègue a ajouté une observation dans une classe partagée.' },
  tracking: { title: 'Nouveau suivi', body: 'Un collègue a ajouté un suivi dans une classe partagée.' },
  absence: { title: 'Nouvelle absence enregistrée', body: 'Un collègue a enregistré une absence dans une classe partagée.' },
  capability: { title: 'Nouvelle capacité transversale', body: 'Un collègue a ajouté un bilan de capacités transversales dans une classe partagée.' },
  behavior: { title: 'Nouveau bilan de comportement', body: 'Un collègue a ajouté un bilan dans une classe partagée.' },
  interview: { title: 'Nouvel entretien', body: 'Un collègue a ajouté un entretien dans une classe partagée.' },
  carnet_note: { title: 'Nouvelle note de carnet', body: 'Un collègue a ajouté une note de carnet dans une classe partagée.' },
  carnet_summary: { title: 'Nouveau résumé de journée', body: 'Un collègue a ajouté un résumé de journée dans une classe partagée.' },
};

const UPDATED_TEMPLATES: Record<CollabModule, { title: string; body: string }> = {
  homework: { title: 'Devoir mis à jour', body: 'Un collègue a modifié un devoir dans une classe partagée.' },
  evaluation: { title: 'Évaluation mise à jour', body: 'Un collègue a modifié une évaluation dans une classe partagée.' },
  observation: { title: 'Observation mise à jour', body: 'Un collègue a modifié une observation dans une classe partagée.' },
  tracking: { title: 'Suivi mis à jour', body: 'Un collègue a modifié un suivi dans une classe partagée.' },
  absence: { title: 'Absence mise à jour', body: 'Un collègue a modifié une absence dans une classe partagée.' },
  capability: { title: 'Capacités transversales mises à jour', body: 'Un collègue a modifié un bilan de capacités transversales dans une classe partagée.' },
  behavior: { title: 'Bilan de comportement mis à jour', body: 'Un collègue a modifié un bilan dans une classe partagée.' },
  interview: { title: 'Entretien mis à jour', body: 'Un collègue a modifié un entretien dans une classe partagée.' },
  carnet_note: { title: 'Note de carnet mise à jour', body: 'Un collègue a modifié une note de carnet dans une classe partagée.' },
  carnet_summary: { title: 'Résumé de journée mis à jour', body: 'Un collègue a modifié un résumé de journée dans une classe partagée.' },
};

const LIST_LIMIT = 20;

interface NotifyBody {
  module?: string;
  record_id?: number;
  class_id?: number;
  student_id?: number | null;
  action?: string;
  idempotency_key?: string;
}

// ─── Vérification serveur de la donnée visée (jamais fiable côté client) ──

interface RecordCheck {
  studentId: number | null;
  // YP-93E2 : semaine réelle de l'enregistrement (devoirs) pour le deep-link.
  weekStart?: string | null;
}

/**
 * Vérifie que l'enregistrement existe réellement, appartient à la classe
 * indiquée et est bien rattaché à l'élève si applicable. Retourne null si
 * introuvable, supprimé, incohérent ou personnel (class_id null).
 */
async function verifyRecord(
  module: CollabModule,
  recordId: number,
  classId: number,
): Promise<RecordCheck | null> {
  const p = prisma as any;
  switch (module) {
    case 'homework': {
      const r = await p.homework.findUnique({ where: { id: recordId } });
      if (!r || r.class_id !== classId) return null;
      return { studentId: null, weekStart: r.week_start };
    }
    case 'evaluation': {
      const r = await p.evaluation.findUnique({ where: { id: recordId } });
      if (!r || r.class_id !== classId) return null;
      return { studentId: null };
    }
    case 'observation': {
      const r = await p.observation.findUnique({ where: { id: recordId } });
      if (!r || r.class_id !== classId) return null;
      return { studentId: r.student_id };
    }
    case 'tracking': {
      const r = await p.tracking.findUnique({ where: { id: recordId } });
      if (!r || r.class_id !== classId) return null;
      return { studentId: r.student_id };
    }
    case 'absence': {
      const r = await p.absence.findUnique({ where: { id: recordId } });
      if (!r || r.class_id !== classId) return null;
      return { studentId: r.student_id };
    }
    case 'capability': {
      const r = await p.studentCapabilityReport.findUnique({ where: { id: recordId } });
      if (!r) return null;
      const student = await p.student.findUnique({ where: { id: r.student_id }, select: { class_id: true } });
      if (!student || student.class_id !== classId) return null;
      return { studentId: r.student_id };
    }
    case 'behavior': {
      const r = await p.behaviorReport.findUnique({ where: { id: recordId } });
      if (!r || r.class_id !== classId) return null;
      return { studentId: r.student_id };
    }
    case 'interview': {
      const r = await p.interview.findUnique({ where: { id: recordId } });
      if (!r || r.class_id !== classId) return null;
      return { studentId: r.student_id };
    }
    case 'carnet_note': {
      const r = await p.carnetNote.findUnique({ where: { id: recordId } });
      // Note personnelle (class_id null) : jamais notifiable.
      if (!r || r.class_id === null || r.class_id !== classId) return null;
      return { studentId: null };
    }
    case 'carnet_summary': {
      const r = await p.daySummary.findUnique({ where: { id: recordId } });
      // Résumé personnel (class_id null) : jamais notifiable.
      if (!r || r.class_id === null || r.class_id !== classId) return null;
      return { studentId: null };
    }
    default:
      return null;
  }
}

// ─── GET : notifications de l'utilisateur connecté ───────────────────

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const aliasAccess = await resolveAliasAccess(req);
    const userId = req.user!.userId;

    const rows = await (prisma as any).collaborationNotification.findMany({
      where: { recipient_user_id: userId } as never,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }] as never,
      take: LIST_LIMIT,
    });

    // Partage révoqué / classe devenue invisible : la notification est exclue
    // de la réponse (elle n'expose plus aucune information sur la classe).
    // Comportement retenu : filtrage à la lecture, pas de suppression en base.
    const visibleClassIds = await getVisibleClassIds(userId, undefined, aliasAccess);
    const visibleSet = new Set(aliasFilterClassIds(aliasAccess, visibleClassIds));

    const items = (rows as any[])
      .filter((n) => visibleSet.has(n.class_id))
      .map((n) => ({ ...n, read: n.read_at !== null }));
    return res.json(items);
  } catch (err) {
    console.error('Get collaboration notifications error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ─── POST : création volontaire par l'expéditeur ─────────────────────

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as NotifyBody;
    const senderUserId = req.user!.userId;

    const moduleValue = body.module as CollabModule;
    if (!MODULES.includes(moduleValue)) {
      return res.status(400).json({ error: 'Module invalide' });
    }
    const action = (body.action ?? 'created') as CollabAction;
    if (!ACTIONS.includes(action)) {
      return res.status(400).json({ error: 'Action invalide' });
    }
    const recordId = Number(body.record_id);
    const classId = Number(body.class_id);
    if (!Number.isInteger(recordId) || recordId <= 0 || !Number.isInteger(classId) || classId <= 0) {
      return res.status(400).json({ error: 'Identifiants invalides' });
    }

    // YP-93H : cohérence d'intention. La clé identifie une intention d'envoi ;
    // elle ne doit jamais être réutilisée pour une AUTRE opération (module,
    // record ou action différents) — refus explicite plutôt qu'une réponse
    // idempotente trompeuse. Une même opération répétée → already_sent.
    const idempotencyKey = typeof body.idempotency_key === 'string' ? body.idempotency_key.slice(0, 100) : '';
    if (idempotencyKey) {
      const reused = await (prisma as any).collaborationNotification.findFirst({
        where: { sender_user_id: senderUserId, idempotency_key: idempotencyKey } as never,
      });
      if (reused && (reused.module !== moduleValue || reused.record_id !== recordId || reused.action !== action)) {
        return res.status(409).json({ error: "Clé d'idempotence déjà utilisée pour une autre notification" });
      }
      if (reused) {
        return res.json({ created: 0, already_sent: true });
      }
    }

    // L'expéditeur doit avoir un accès réel à la classe (lecture).
    const aliasAccess = await resolveAliasAccess(req);
    const visibleClassIds = await getVisibleClassIds(senderUserId, undefined, aliasAccess);
    if (!visibleClassIds.includes(classId)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }

    // La donnée doit exister, appartenir à la classe et ne pas être personnelle.
    const check = await verifyRecord(moduleValue, recordId, classId);
    if (!check) {
      return res.status(400).json({ error: 'Donnée introuvable ou non notifiable' });
    }

    // Les alias lecture seule ne notifient pas.
    if (aliasAccess?.readOnly) {
      return res.status(403).json({ error: 'Action non autorisée pour un compte lecture seule' });
    }

    // Droit d'écriture sur la donnée (l'expéditeur devait pouvoir la créer/modifier).
    const canManage = await canManageClassRecord(senderUserId, classId, senderUserId, 'write');
    if (!canManage) {
      return res.status(403).json({ error: 'Droits insuffisants' });
    }

    const recipients = await getCollaborationRecipients(classId, senderUserId);
    if (recipients.length === 0) {
      return res.json({ created: 0, recipients: [] });
    }

    const template = action === 'updated' ? UPDATED_TEMPLATES[moduleValue] : NOTIFICATION_TEMPLATES[moduleValue];
    const link = buildLink(moduleValue, recordId, classId, check.studentId, check.weekStart);

    // YP-93H : insertion atomique. La contrainte unique MySQL
    // (sender_user_id, recipient_user_id, idempotency_key) garantit qu'une
    // même intention ne crée qu'une ligne par destinataire, même si deux
    // requêtes portant la même clé passent simultanément le contrôle
    // applicatif ci-dessus (course). La transaction évite tout envoi partiel
    // entre destinataires.
    try {
      // Forme tableau de $transaction (Prisma 5) : la promesse createMany
      // doit être passée DANS un tableau, sinon Prisma appelle .map sur un
      // argument non itérable (HTTP 500 "n.map is not a function", YP-93I).
      await (prisma as any).$transaction([
        (prisma as any).collaborationNotification.createMany({
          data: recipients.map((recipientId: number) => ({
            recipient_user_id: recipientId,
            sender_user_id: senderUserId,
            class_id: classId,
            student_id: check.studentId,
            module: moduleValue,
            record_id: recordId,
            action,
            title: template.title,
            body: template.body,
            link,
            idempotency_key: idempotencyKey || null,
          })) as never,
        }),
      ]);
      return res.status(201).json({ created: recipients.length, recipients });
    } catch (txErr) {
      // Course perdue contre une requête simultanée portant la même clé :
      // les notifications de cette intention existent déjà (vérifié en base
      // avant d'annoncer already_sent — jamais sans preuve réelle).
      // Code lu par typage canard pour couvrir aussi le client mémoire.
      const errCode = (txErr as { code?: string } | null)?.code;
      if (errCode === 'P2002' && idempotencyKey) {
        const alreadyThere = await (prisma as any).collaborationNotification.findFirst({
          where: { sender_user_id: senderUserId, module: moduleValue, record_id: recordId, idempotency_key: idempotencyKey } as never,
        });
        if (alreadyThere) {
          return res.json({ created: 0, already_sent: true });
        }
      }
      throw txErr;
    }
  } catch (err) {
    console.error('Create collaboration notification error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

function buildLink(module: CollabModule, recordId: number, classId: number, studentId: number | null, weekStart?: string | null): string {
  // YP-93E1 : deep-links précis (record_id) pour les 5 modules centrés sur l'élève.
  // YP-93E2 : devoirs (classe + semaine réelle + enregistrement) et évaluations (id exact).
  switch (module) {
    case 'homework':
      return weekStart
        ? `/devoirs?class=${classId}&week=${weekStart}&record_id=${recordId}`
        : `/devoirs?class=${classId}&record_id=${recordId}`;
    case 'evaluation':
      return `/notes?eval=${recordId}`;
    case 'observation':
      return studentId ? `/observations?class_id=${classId}&student_id=${studentId}&record_id=${recordId}` : `/observations?class_id=${classId}&record_id=${recordId}`;
    case 'tracking':
      return studentId ? `/suivi?class_id=${classId}&student_id=${studentId}&record_id=${recordId}` : `/suivi?class_id=${classId}&record_id=${recordId}`;
    case 'absence':
      return studentId ? `/absences?class_id=${classId}&student_id=${studentId}&record_id=${recordId}` : `/absences?class_id=${classId}&record_id=${recordId}`;
    case 'capability':
      return studentId ? `/students?student=${studentId}&tab=capacites&record_id=${recordId}` : `/students`;
    case 'behavior':
      return studentId ? `/students?student=${studentId}&tab=comportement&record_id=${recordId}` : `/students`;
    case 'interview':
      return `/entretien?interview=${recordId}`;
    case 'carnet_note':
      // YP-93E3 : notes rapides et résumés ont des identifiants indépendants
      // → deux paramètres distincts pour une navigation non ambiguë.
      return `/carnet?note_id=${recordId}&class_id=${classId}`;
    case 'carnet_summary':
      return `/carnet?summary_id=${recordId}&class_id=${classId}`;
    default:
      return '/';
  }
}

// ─── PUT : marquer comme lue / toutes lues ───────────────────────────

router.put('/:id/read', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const notification = await (prisma as any).collaborationNotification.findUnique({
      where: { id } as never,
    });
    if (!notification || notification.recipient_user_id !== req.user!.userId) {
      return res.status(404).json({ error: 'Notification introuvable' });
    }
    if (notification.read_at !== null) {
      return res.json({ ok: true }); // déjà lue : pas d'erreur
    }
    await (prisma as any).collaborationNotification.update({
      where: { id } as never,
      data: { read_at: new Date() } as never,
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Mark collaboration notification read error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/read-all', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    await (prisma as any).collaborationNotification.updateMany({
      where: { recipient_user_id: userId, read_at: null } as never,
      data: { read_at: new Date() } as never,
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Mark all collaboration notifications read error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
