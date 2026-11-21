import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { signToken } from '../utils/jwt.js';
import { resolveRole, isUserActive } from '../utils/roles.js';

// YP-37 Phase 1 : comptes Alias.
// Un Alias est un identifiant/mot de passe secondaire rattaché au compte principal.
// Il n'a aucune donnée propre : le serveur émet un jeton au nom du propriétaire,
// l'Alias a donc exactement les mêmes droits que le compte propriétaire.
const router = Router();

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10);

function aliasToJson(a: { id: number; email: string; owner_user_id: number; is_active: boolean }) {
  return { id: a.id, email: a.email, owner_user_id: a.owner_user_id, is_active: a.is_active };
}

// Liste des alias du compte connecté.
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });
    const aliases = await prisma.userAlias.findMany({ where: { owner_user_id: userId } });
    return res.json(aliases.map(aliasToJson));
  } catch (err) {
    console.error('Alias list error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

interface AliasCreateBody {
  email: string;
  password: string;
}

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const { email, password } = req.body as AliasCreateBody;
    if (!email || !password) {
      return res.status(400).json({ error: 'Identifiant et mot de passe obligatoires' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères' });
    }
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return res.status(400).json({ error: 'Identifiant invalide (format email attendu)' });
    }

    // Un alias ne peut pas prendre l'identifiant d'un compte principal.
    const existingUser = await prisma.user.findUnique({ where: { email: normalized } });
    if (existingUser) {
      return res.status(409).json({ error: 'Un compte existe déjà avec cet identifiant' });
    }
    const existingAlias = await prisma.userAlias.findUnique({ where: { email: normalized } });
    if (existingAlias) {
      return res.status(409).json({ error: 'Un compte existe déjà avec cet identifiant' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const alias = await prisma.userAlias.create({
      data: { email: normalized, password_hash: passwordHash, owner_user_id: userId, is_active: true },
    });
    return res.status(201).json(aliasToJson(alias));
  } catch (err) {
    console.error('Alias create error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

interface AliasUpdateBody {
  is_active?: boolean;
  password?: string;
}

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });

    const alias = await prisma.userAlias.findUnique({ where: { id } });
    if (!alias || alias.owner_user_id !== userId) {
      return res.status(404).json({ error: 'Alias introuvable' });
    }

    const { is_active, password } = req.body as AliasUpdateBody;
    const data: { is_active?: boolean; password_hash?: string } = {};
    if (is_active !== undefined) data.is_active = is_active;
    if (password !== undefined) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères' });
      }
      data.password_hash = await bcrypt.hash(password, SALT_ROUNDS);
    }

    const updated = await prisma.userAlias.update({ where: { id }, data });
    return res.json(aliasToJson(updated));
  } catch (err) {
    console.error('Alias update error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });

    const alias = await prisma.userAlias.findUnique({ where: { id } });
    if (!alias || alias.owner_user_id !== userId) {
      return res.status(404).json({ error: 'Alias introuvable' });
    }

    await prisma.userAlias.delete({ where: { id } });
    return res.json({ message: 'Alias supprimé' });
  } catch (err) {
    console.error('Alias delete error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Connexion avec un identifiant Alias : émet un jeton au nom du propriétaire.
// Montée après les routes protégées ; appelée par auth.ts quand l'email ne correspond
// à aucun compte principal.
export async function tryAliasLogin(email: string, password: string): Promise<{
  token: string;
  user: { id: number; firstname: string; lastname: string; email: string; role: string };
} | null> {
  const normalized = email.trim().toLowerCase();
  const alias = await prisma.userAlias.findUnique({ where: { email: normalized } });
  if (!alias || !alias.is_active) return null;

  const valid = await bcrypt.compare(password, alias.password_hash);
  if (!valid) return null;

  const owner = await prisma.user.findUnique({ where: { id: alias.owner_user_id } });
  if (!owner || !isUserActive(owner.email, owner.is_active)) return null;

  const effectiveRole = resolveRole(owner.email, owner.role);
  const token = signToken({ userId: owner.id, email: owner.email, role: effectiveRole });

  return {
    token,
    user: {
      id: owner.id,
      firstname: owner.firstname,
      lastname: owner.lastname,
      email: owner.email,
      role: effectiveRole,
    },
  };
}

export default router;
