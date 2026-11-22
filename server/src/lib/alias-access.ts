import prisma from './prisma.js';
import { AuthedRequest } from '../middleware/auth.js';
import { isUserActive } from '../utils/roles.js';

// YP-37 Phase 3 : classes accessibles par le compte Alias.
// Le jeton d'un Alias est émis au nom du propriétaire ; on identifie l'Alias
// par l'entête X-Alias-Id envoyé par le client. Un Alias actif, rattaché à un
// propriétaire actif, avec une liste de classes (NULL = toutes les classes,
// compatibilité Phase 1/2 ; tableau vide = aucune classe).
export interface AliasClassAccess {
  aliasId: number;
  allowedClasses: number[] | null;
  readOnly: boolean;
}

export function isAliasExpired(alias: { expires_at?: unknown } | null | undefined): boolean {
  if (!alias?.expires_at) return false;
  const exp = new Date(alias.expires_at as string | Date).getTime();
  return Number.isFinite(exp) && exp <= Date.now();
}

export async function resolveAliasAccess(req: AuthedRequest): Promise<AliasClassAccess | null> {
  const header = req.headers['x-alias-id'];
  const aliasId = typeof header === 'string' ? parseInt(header, 10) : NaN;
  if (!Number.isFinite(aliasId)) return null;

  const userId = req.user?.userId;
  if (!userId) return null;

  const alias = await (prisma as any).userAlias.findUnique({ where: { id: aliasId } });
  if (!alias || !alias.is_active || alias.owner_user_id !== userId) return null;

  // Règles finales : un Alias temporaire expiré est désactivé automatiquement.
  if (isAliasExpired(alias)) {
    try { await (prisma as any).userAlias.update({ where: { id: alias.id }, data: { is_active: false } }); } catch { /* non bloquant */ }
    return null;
  }

  // YP-37 Phase 6 : invalidation de session. Le client présente l'horodatage d'émission
  // de sa session (X-Alias-Since) ; toute session antérieure à la dernière invalidation
  // (renouvellement de mot de passe) est refusée. Si l'entête est absent (client ancien),
  // la session est considérée comme non identifiable : on la refuse pour rester sûr.
  if (alias.sessions_valid_from) {
    const sinceHeader = req.headers['x-alias-since'];
    const sinceValue = typeof sinceHeader === 'string' ? Date.parse(sinceHeader) : NaN;
    if (!Number.isFinite(sinceValue)) return null;
    if (sinceValue < new Date(alias.sessions_valid_from).getTime()) return null;
  }

  const owner = await (prisma as any).user.findUnique({ where: { id: alias.owner_user_id } });
  if (!owner || !isUserActive(owner.email, owner.is_active)) return null;

  return {
    aliasId: alias.id,
    allowedClasses: Array.isArray(alias.allowed_classes) ? (alias.allowed_classes as unknown[]).filter((c): c is number => typeof c === 'number') : null,
    readOnly: alias.read_only === true,
  };
}

// Règles finales : un Alias lecture seule ne peut effectuer aucune écriture.
export function aliasWriteGuard(access: AliasClassAccess | null): 'ok' | 'readonly' {
  return access?.readOnly ? 'readonly' : 'ok';
}

// Les classes non listées sont interdites en lecture comme en écriture.
export function aliasCanAccessClass(access: AliasClassAccess | null, classId: number | null | undefined): boolean {
  if (!access || access.allowedClasses === null) return true;
  if (classId === null || classId === undefined) return true;
  return access.allowedClasses.includes(classId);
}

// Filtre commun : restreint une liste de classes à celles autorisées pour l'Alias.
export function aliasFilterClassIds<T extends number>(access: AliasClassAccess | null, classIds: T[]): T[] {
  if (!access || access.allowedClasses === null) return classIds;
  const allowed = new Set(access.allowedClasses);
  return classIds.filter((id) => allowed.has(id));
}

// Garde d'écriture : refuse si la classe visée n'est pas autorisée pour l'Alias.
export function aliasGuardClass(access: AliasClassAccess | null, classId: number | null | undefined): boolean {
  return aliasCanAccessClass(access, classId);
}
