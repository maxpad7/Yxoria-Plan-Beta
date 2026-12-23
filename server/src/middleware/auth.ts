import { Request, Response, NextFunction } from 'express';
import { verifyToken, JwtPayload } from '../utils/jwt.js';
import { resolveAliasAccess, AliasClassAccess } from '../lib/alias-access.js';

export interface AuthedRequest extends Request {
  user?: JwtPayload;
  aliasAccess?: AliasClassAccess | null;
}

export async function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token manquant' });
  }

  const token = authHeader.split(' ')[1];

  try {
    req.user = verifyToken(token);
  } catch {
    return res.status(401).json({ error: 'Token invalide ou expiré' });
  }

  // YP-37 Phase 3 : résolution de l'Alias (identité + classes autorisées).
  // Un Alias désactivé ou supprimé perd l'accès immédiatement, même avec un jeton valide.
  try {
    req.aliasAccess = await resolveAliasAccess(req);
    if (req.headers['x-alias-id'] !== undefined && !req.aliasAccess) {
      return res.status(403).json({ error: 'Alias invalide ou désactivé' });
    }
  } catch {
    req.aliasAccess = null;
  }

  // Règles finales : un Alias lecture seule ne peut rien modifier.
  // YP-96C : exception — la personnalisation de son propre affichage
  // (préférences du tableau de bord et de l'interface) n'est pas une
  // modification pédagogique et reste autorisée pour un Alias READ.
  if (req.aliasAccess?.readOnly && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    // YP-96C : exception — la personnalisation de son propre affichage
    // (préférences du tableau de bord et de l'interface) n'est pas une
    // modification pédagogique et reste autorisée pour un Alias READ.
    const origUrl = req.originalUrl ?? '';
    const isPrefRoute = origUrl.includes('/dashboard-preferences') || origUrl.includes('/user-preferences');
    if (!(isPrefRoute && req.method === 'PUT')) {
      return res.status(403).json({ error: 'Alias en lecture seule : modification refusée' });
    }
  }

  next();
}

export function adminMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  // YP-96 : le jeton d'un Alias est émis au nom du propriétaire avec SON rôle.
  // Un Alias d'administrateur hériterait donc de 'admin' dans le jeton —
  // jamais assimiler un Alias à un administrateur, même si le principal l'est.
  if (req.aliasAccess) {
    return res.status(403).json({ error: 'Action réservée au compte principal' });
  }
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
  }

  next();
}
