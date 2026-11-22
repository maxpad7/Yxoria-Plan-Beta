import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { signToken } from '../utils/jwt.js';
import { resolveRole, isUserActive } from '../utils/roles.js';
import { authMiddleware } from '../middleware/auth.js';
import { isAliasExpired } from '../lib/alias-access.js';

// YP-37 Phase 1 : comptes Alias.
// Un Alias est un identifiant/mot de passe secondaire rattaché au compte principal.
// Il n'a aucune donnée propre : le serveur émet un jeton au nom du propriétaire,
// l'Alias a donc exactement les mêmes droits que le compte propriétaire.
const router = Router();

// Toutes les routes de gestion des Alias exigent un compte connecté. La connexion
// Alias elle-même (tryAliasLogin) est appelée par auth.ts et ne passe pas par ce routeur.
router.use(authMiddleware);

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10);

// YP-37 Phase 6 : verrouillage après tentatives. 5 échecs en 15 minutes →
// compte bloqué pendant 15 minutes (vérifié côté serveur avant toute vérification du mot de passe).
const LOCK_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const LOCK_DURATION_MS = 15 * 60 * 1000;

// YP-37 Phase 2 : modules partageables à un Alias (clés internes ↔ libellés).
export const ALIAS_MODULES = [
  'schedules', 'journal', 'students', 'student-contacts', 'devoirs', 'absences',
  'notes', 'observations', 'suivi', 'entretien', 'carnet', 'plans',
] as const;

function sanitizeModules(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((m): m is string => typeof m === 'string' && (ALIAS_MODULES as readonly string[]).includes(m)))];
}

// YP-37 Phase 3 : classes partageables (identifiants numériques, dédoublonnés).
function sanitizeClasses(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((c): c is number => typeof c === 'number' && Number.isFinite(c) && c > 0))];
}

function aliasToJson(a: { id: number; email: string; owner_user_id: number; is_active: boolean; allowed_modules: unknown; allowed_classes?: unknown; sessions_valid_from?: unknown; alias_kind?: unknown; read_only?: unknown; expires_at?: unknown }) {
  return {
    id: a.id, email: a.email, owner_user_id: a.owner_user_id, is_active: a.is_active,
    allowed_modules: Array.isArray(a.allowed_modules) ? (a.allowed_modules as string[]) : null,
    allowed_classes: Array.isArray(a.allowed_classes) ? (a.allowed_classes as number[]) : null,
    sessions_valid_from: a.sessions_valid_from ? new Date(a.sessions_valid_from as string | Date).toISOString() : null,
    alias_kind: a.alias_kind ?? null,
    read_only: a.read_only === true,
    expires_at: a.expires_at ? new Date(a.expires_at as string | Date).toISOString() : null,
  };
}

// YP-37 Phase 6 : état de sécurité d'un Alias (échecs récents, verrouillage, dernière connexion).
async function aliasSecurityInfo(aliasId: number, is_active: boolean) {
  try {
    const since = new Date(Date.now() - LOCK_WINDOW_MS);
    const recentLogs = await (prisma as any).aliasLoginLog.findMany({ where: { alias_id: aliasId } });
  const recentFailures = (recentLogs as { success: boolean; created_at: string | Date }[])
    .filter((l) => !l.success && new Date(l.created_at).getTime() >= since.getTime()).length;
  const lockedUntil = recentFailures >= LOCK_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_DURATION_MS) : null;
  const allLogs = recentLogs as { success: boolean; created_at: string | Date }[];
  const lastSuccess = allLogs
    .filter((l) => l.success)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0] ?? null;
  return {
    recent_failures: recentFailures,
    locked_until: lockedUntil ? lockedUntil.toISOString() : null,
    status: !is_active ? 'suspended' : lockedUntil ? 'locked' : 'active',
    last_login_at: lastSuccess ? new Date(lastSuccess.created_at).toISOString() : null,
  };
} catch (err) {
    console.error('Alias security info error:', err);
    // En cas d'échec de lecture de l'historique, on n'empêche pas l'usage de l'app :
    // état « actif » sans statistiques (même philosophie que la journalisation P5).
    return { recent_failures: 0, locked_until: null, status: is_active ? 'active' : 'suspended', last_login_at: null };
  }
}

// Règles finales : 1 Alias permanent + 1 Alias temporaire (max 2). Les Alias antérieurs
// (sans type) sont comptés comme permanents et gardent leurs droits inchangés.
const MAX_TEMPORARY_DAYS = 30;

function effectiveKind(a: { alias_kind?: unknown }): 'permanent' | 'temporary' {
  return a.alias_kind === 'temporary' ? 'temporary' : 'permanent';
}

function isValidExpiry(raw: unknown, createdFrom: Date): Date | null {
  if (typeof raw !== 'string' || !raw) return null;
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return null;
  const max = new Date(createdFrom.getTime() + MAX_TEMPORARY_DAYS * 24 * 60 * 60 * 1000);
  return d <= max ? d : null;
}

// Complément YP-37 : toute session Alias est refusée sur les routes de gestion
// (création/modification d'Alias = réservées au compte principal).
function refuseAlias(req: Request, res: Response): boolean {
  if ((req as any).aliasAccess) {
    res.status(403).json({ error: 'Action réservée au compte principal' });
    return true;
  }
  return false;
}

// Liste des alias du compte connecté, avec état de sécurité (YP-37 Phase 6).
router.get('/', async (req: Request, res: Response) => {
  try {
    if (refuseAlias(req, res)) return;
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });
    const aliases = await prisma.userAlias.findMany({ where: { owner_user_id: userId } });
    // Désactivation automatique des temporaires expirés (reste enregistrés, réactivables).
    for (const a of aliases as any[]) {
      if (a.is_active && isAliasExpired(a)) {
        await prisma.userAlias.update({ where: { id: a.id }, data: { is_active: false } as any });
        a.is_active = false;
      }
    }
    const enriched = await Promise.all((aliases as any[]).map(async (a: any) => ({
      ...aliasToJson(a),
      ...(await aliasSecurityInfo(a.id, a.is_active)),
    })));
    return res.json(enriched);
  } catch (err) {
    console.error('Alias list error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

interface AliasCreateBody {
  email: string;
  password: string;
  allowed_modules?: unknown;
  allowed_classes?: unknown;
  alias_kind?: unknown;
  read_only?: unknown;
  expires_at?: unknown;
}

router.post('/', async (req: Request, res: Response) => {
  try {
    if (refuseAlias(req, res)) return;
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

    // Règles finales : maximum 2 Alias — 1 permanent + 1 temporaire.
    const kind = (req.body as AliasCreateBody).alias_kind === 'temporary' ? 'temporary' as const : 'permanent' as const;
    const existing = await prisma.userAlias.findMany({ where: { owner_user_id: userId } });
    if (existing.length >= 2) {
      return res.status(409).json({ error: 'Vous avez déjà 2 Alias (1 permanent + 1 temporaire). Supprimez-en un pour en créer un nouveau.' });
    }
    if (existing.some((a: any) => effectiveKind(a as any) === kind)) {
      return res.status(409).json({ error: kind === 'permanent'
        ? 'Vous avez déjà un Alias permanent. Un seul est autorisé.'
        : 'Vous avez déjà un Alias temporaire. Un seul est autorisé.' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const allowedModules = 'allowed_modules' in req.body ? sanitizeModules((req.body as AliasCreateBody).allowed_modules) : null;
    const allowedClasses = 'allowed_classes' in req.body ? sanitizeClasses((req.body as AliasCreateBody).allowed_classes) : null;
    // Permanent : lecture seule obligatoire, jamais de date de fin.
    // Temporaire : lecture seule au choix, date de fin obligatoire (max 30 jours).
    const readOnly = kind === 'permanent' ? true : (req.body as AliasCreateBody).read_only === true;
    const expiresAt = kind === 'temporary' ? isValidExpiry((req.body as AliasCreateBody).expires_at, new Date()) : null;
    if (kind === 'temporary' && !expiresAt) {
      return res.status(400).json({ error: 'Un Alias temporaire exige une date de fin de moins de 30 jours' });
    }
    const alias = await prisma.userAlias.create({
      data: { email: normalized, password_hash: passwordHash, owner_user_id: userId, is_active: true, allowed_modules: (allowedModules ?? null) as any, allowed_classes: (allowedClasses ?? null) as any, sessions_valid_from: null, alias_kind: kind, read_only: readOnly, expires_at: expiresAt as any },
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
  allowed_modules?: unknown;
  allowed_classes?: unknown;
  read_only?: unknown;
  expires_at?: unknown;
}

router.put('/:id', async (req: Request, res: Response) => {
  try {
    if (refuseAlias(req, res)) return;
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Identifiant invalide' });

    const alias = await prisma.userAlias.findUnique({ where: { id } });
    if (!alias || alias.owner_user_id !== userId) {
      return res.status(404).json({ error: 'Alias introuvable' });
    }

    const { is_active, password, read_only, expires_at } = req.body as AliasUpdateBody;
    const data: { is_active?: boolean; password_hash?: string; allowed_modules?: string[]; allowed_classes?: number[]; sessions_valid_from?: Date; read_only?: boolean; expires_at?: Date | null } = {};
    if (is_active !== undefined) data.is_active = is_active;
    if ('allowed_modules' in req.body) data.allowed_modules = sanitizeModules((req.body as AliasUpdateBody).allowed_modules);
    if ('allowed_classes' in req.body) data.allowed_classes = sanitizeClasses((req.body as AliasUpdateBody).allowed_classes);
    const kind = effectiveKind(alias as any);
    // Règles finales : réactiver un temporaire expiré exige une nouvelle période (max 30 jours).
    if (is_active === true && kind === 'temporary') {
      const newExpiry = isValidExpiry(expires_at, new Date());
      if (!newExpiry) {
        return res.status(400).json({ error: 'Réactiver un Alias temporaire exige une nouvelle date de fin de moins de 30 jours' });
      }
      data.expires_at = newExpiry;
    } else if ('expires_at' in req.body && kind === 'temporary') {
      const newExpiry = isValidExpiry(expires_at, new Date());
      if (!newExpiry) {
        return res.status(400).json({ error: 'La date de fin d\u2019un Alias temporaire doit être de moins de 30 jours' });
      }
      data.expires_at = newExpiry;
    }
    // Lecture seule : modifiable uniquement pour un temporaire (permanent : toujours lecture seule).
    if ('read_only' in req.body && kind === 'temporary') data.read_only = read_only === true;
    if (password !== undefined) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères' });
      }
      data.password_hash = await bcrypt.hash(password, SALT_ROUNDS);
      // YP-37 Phase 6 : renouvellement du mot de passe → déconnexion forcée de toutes
      // les sessions Alias ouvertes (elles ne présentent plus le bon jeton de session).
      data.sessions_valid_from = new Date();
    }

    const updated = await prisma.userAlias.update({ where: { id }, data: data as any });
    return res.json(aliasToJson(updated));
  } catch (err) {
    console.error('Alias update error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    if (refuseAlias(req, res)) return;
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

// Historique des connexions des Alias du compte connecté (YP-37 Phase 5).
// Plus récent → plus ancien, limité aux 200 dernières entrées.
router.get('/login-logs/history', async (req: Request, res: Response) => {
  try {
    if (refuseAlias(req, res)) return;
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const aliases = await prisma.userAlias.findMany({ where: { owner_user_id: userId } });
    const aliasById = new Map(aliases.map((a: any) => [a.id, a]));

    const logs = await (prisma as any).aliasLoginLog.findMany({ take: 200 });
    const visible = (logs as { id: number; alias_id: number; success: boolean; created_at: string }[])
      .filter((l) => aliasById.has(l.alias_id))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return res.json(visible.map((l) => ({
      id: l.id,
      alias_id: l.alias_id,
      alias_email: (aliasById.get(l.alias_id) as any)?.email ?? '',
      success: l.success,
      created_at: l.created_at,
    })));
  } catch (err) {
    console.error('Alias login logs error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Connexion avec un identifiant Alias : émet un jeton au nom du propriétaire.
// Montée après les routes protégées ; appelée par auth.ts quand l'email ne correspond
// à aucun compte principal.
// YP-37 Phase 5 : chaque tentative (succès ou échec) est enregistrée dans l'historique.
export async function tryAliasLogin(email: string, password: string): Promise<{
  token: string;
  user: { id: number; firstname: string; lastname: string; email: string; role: string };
  alias: { id: number; email: string; allowed_modules: string[] | null; allowed_classes: number[] | null; session_token: string };
} | null> {
  const normalized = email.trim().toLowerCase();
  const alias = await prisma.userAlias.findUnique({ where: { email: normalized } });

  // Alias inexistant : tentative refusée sans traçage (aucun Alias concerné).
  if (!alias) return null;

  // YP-37 Phase 6 : verrouillage temporaire après échecs répétés (5 en 15 min → 15 min de blocage).
  const security = await aliasSecurityInfo(alias.id, alias.is_active);
  if (security?.status === 'locked') {
    await logAliasLogin(alias.id, false);
    return null;
  }

  // Alias suspendu : tentative refusée, enregistrée comme échec.
  if (!alias.is_active) {
    await logAliasLogin(alias.id, false);
    return null;
  }

  const valid = await bcrypt.compare(password, alias.password_hash);
  if (!valid) {
    await logAliasLogin(alias.id, false);
    return null;
  }

  const owner = await prisma.user.findUnique({ where: { id: alias.owner_user_id } });
  if (!owner || !isUserActive(owner.email, owner.is_active)) {
    await logAliasLogin(alias.id, false);
    return null;
  }

  await logAliasLogin(alias.id, true);

  const effectiveRole = resolveRole(owner.email, owner.role);
  const token = signToken({ userId: owner.id, email: owner.email, role: effectiveRole });

  // YP-37 Phase 6 : le jeton de session date de la connexion ; les invalidations antérieures
  // (renouvellement de mot de passe) rendent les anciennes sessions refusables.
  const sessionToken = (alias.sessions_valid_from ?? new Date(0)).toISOString();

  return {
    token,
    user: {
      id: owner.id,
      firstname: owner.firstname,
      lastname: owner.lastname,
      email: owner.email,
      role: effectiveRole,
    },
    alias: {
      id: alias.id,
      email: alias.email,
      allowed_modules: Array.isArray(alias.allowed_modules) ? (alias.allowed_modules as string[]) : null,
      allowed_classes: Array.isArray(alias.allowed_classes) ? (alias.allowed_classes as number[]) : null,
      session_token: sessionToken,
    },
  };
}

// Historique des connexions (YP-37 Phase 5) : journalisation minimale, jamais bloquante.
async function logAliasLogin(aliasId: number, success: boolean): Promise<void> {
  try {
    await (prisma as any).aliasLoginLog.create({ data: { alias_id: aliasId, success } });
  } catch (err) {
    console.error('Alias login log error:', err);
  }
}

export default router;
