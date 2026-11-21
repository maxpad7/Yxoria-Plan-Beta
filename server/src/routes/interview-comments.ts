import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getInterviewClassAccesses, accessForInterview } from '../lib/interview-access.js';

const router = Router();

router.use(authMiddleware);

const INTERVIEW_COMMENT_ROLES = [
  'Titulaire',
  'Enseignant spécialisé',
  'Logopédiste',
  'Psychologue',
  'Psychomotricien',
  'AVS',
  'Intervenant',
  'Autre',
];

interface InterviewCommentBody {
  author?: string;
  role?: string;
  comment_date?: string;
  comment_time?: string;
  content?: string;
}

async function resolveAccess(userId: number, interviewId: number) {
  const interview = await prisma.interview.findUnique({ where: { id: interviewId } });
  if (!interview) return { error: { status: 404, message: 'Entretien introuvable' } } as const;
  const classAccesses = await getInterviewClassAccesses(userId);
  const access = accessForInterview(userId, interview, classAccesses);
  if (access === 'none') return { error: { status: 403, message: 'Accès non autorisé' } } as const;
  return { interview, access } as const;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const interviewId = parseInt(req.query.interview_id as string, 10);
    if (isNaN(interviewId)) return res.status(400).json({ error: 'interview_id obligatoire' });

    const { error } = await resolveAccess(req.user!.userId, interviewId);
    if (error) return res.status(error.status).json({ error: error.message });

    const comments = await prisma.interviewComment.findMany({
      where: { interview_id: interviewId },
      orderBy: [{ comment_date: 'desc' }, { comment_time: 'desc' }, { id: 'desc' }] as never,
    });

    return res.json(comments);
  } catch (err) {
    console.error('Get interview comments error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as InterviewCommentBody;
    const interviewId = parseInt(req.query.interview_id as string, 10) || (req.body as { interview_id?: number }).interview_id;
    if (!interviewId) return res.status(400).json({ error: 'interview_id obligatoire' });
    if (!body.content || !body.content.trim()) {
      return res.status(400).json({ error: 'Le contenu du commentaire est obligatoire' });
    }

    const { error, access } = await resolveAccess(req.user!.userId, interviewId);
    if (error) return res.status(error.status).json({ error: error.message });
    if (access !== 'comment' && access !== 'full') {
      return res.status(403).json({ error: "Votre rôle ne permet pas d'ajouter un commentaire" });
    }

    const role = INTERVIEW_COMMENT_ROLES.includes(body.role ?? '') ? body.role! : '';
    if (body.role && !role) return res.status(400).json({ error: "Type d'intervenant invalide" });

    const comment = await prisma.interviewComment.create({
      data: {
        interview_id: interviewId,
        user_id: req.user!.userId,
        author: body.author?.trim() ?? '',
        role,
        comment_date: body.comment_date ?? new Date().toISOString().slice(0, 10),
        comment_time: body.comment_time ?? new Date().toTimeString().slice(0, 5),
        content: body.content.trim(),
      },
    });

    return res.status(201).json(comment);
  } catch (err) {
    console.error('Create interview comment error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.interviewComment.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Commentaire introuvable' });

    const { error } = await resolveAccess(req.user!.userId, existing.interview_id);
    if (error) return res.status(error.status).json({ error: error.message });
    // Un intervenant ne modifie que son propre commentaire ; les titulaires
    // gèrent l'entretien mais ne réécrivent pas les commentaires des autres.
    if (existing.user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Vous ne pouvez modifier que vos propres commentaires' });
    }

    const body = req.body as InterviewCommentBody;

    let role: string | undefined;
    if (body.role !== undefined) {
      if (!INTERVIEW_COMMENT_ROLES.includes(body.role)) return res.status(400).json({ error: "Type d'intervenant invalide" });
      role = body.role;
    }

    const updated = await prisma.interviewComment.update({
      where: { id },
      data: {
        ...(body.author !== undefined && { author: body.author.trim() }),
        ...(role !== undefined && { role }),
        ...(body.comment_date !== undefined && { comment_date: body.comment_date }),
        ...(body.comment_time !== undefined && { comment_time: body.comment_time }),
        ...(body.content !== undefined && { content: body.content.trim() }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update interview comment error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.interviewComment.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Commentaire introuvable' });

    const { error, access } = await resolveAccess(req.user!.userId, existing.interview_id);
    if (error) return res.status(error.status).json({ error: error.message });
    // L'auteur peut supprimer son commentaire ; un titulaire (accès complet) aussi.
    if (existing.user_id !== req.user!.userId && access !== 'full') {
      return res.status(403).json({ error: 'Suppression non autorisée' });
    }

    await prisma.interviewComment.delete({ where: { id } });
    return res.json({ message: 'Commentaire supprimé avec succès' });
  } catch (err) {
    console.error('Delete interview comment error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export { INTERVIEW_COMMENT_ROLES };
export default router;
