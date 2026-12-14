import prisma from './prisma.js';
import { aliasFilterClassIds } from './alias-access.js';

export type SharePermission = 'read' | 'write';

export interface ResolvedShare {
  share_id: number;
  owner_user_id: number;
  class_ids: number[];
  permission: SharePermission;
  target_school_year_id: number | null;
  accepted: boolean;
}

interface RawShareRow {
  id: number;
  owner_user_id: number;
  school_year_id: number | null;
  target_school_year_id: number | null;
  permission: string;
}

interface RawShareClassRow {
  share_id: number;
  class_id: number;
}

export async function getAccessibleShares(
  recipientUserId: number,
  targetSchoolYearId?: number | null,
): Promise<ResolvedShare[]> {
  const shares = await (prisma as any).share.findMany({
    where: { recipient_user_id: recipientUserId },
  });

  let filtered = shares.filter((s: RawShareRow) => s.target_school_year_id !== null);
  if (targetSchoolYearId !== undefined && targetSchoolYearId !== null) {
    filtered = filtered.filter((s: RawShareRow) => s.target_school_year_id === targetSchoolYearId);
  }

  if (filtered.length === 0) return [];

  const shareIds = filtered.map((s: RawShareRow) => s.id);
  const shareClasses = await (prisma as any).shareClass.findMany({
    where: { share_id: { in: shareIds } },
  });

  const classMap = new Map<number, number[]>();
  for (const sc of shareClasses as RawShareClassRow[]) {
    const arr = classMap.get(sc.share_id) ?? [];
    arr.push(sc.class_id);
    classMap.set(sc.share_id, arr);
  }

  const result: ResolvedShare[] = [];
  for (const s of filtered as RawShareRow[]) {
    const classIds = classMap.get(s.id) ?? [];
    if (classIds.length === 0) continue;
    result.push({
      share_id: s.id,
      owner_user_id: s.owner_user_id,
      class_ids: classIds,
      permission: (s.permission || 'read') as SharePermission,
      target_school_year_id: s.target_school_year_id ?? null,
      accepted: s.target_school_year_id !== null,
    });
  }

  return result;
}

export async function getAllSharesForRecipient(
  recipientUserId: number,
): Promise<ResolvedShare[]> {
  const shares = await (prisma as any).share.findMany({
    where: { recipient_user_id: recipientUserId },
  });
  if (shares.length === 0) return [];

  const shareIds = shares.map((s: RawShareRow) => s.id);
  const shareClasses = await (prisma as any).shareClass.findMany({
    where: { share_id: { in: shareIds } },
  });

  const classMap = new Map<number, number[]>();
  for (const sc of shareClasses as RawShareClassRow[]) {
    const arr = classMap.get(sc.share_id) ?? [];
    arr.push(sc.class_id);
    classMap.set(sc.share_id, arr);
  }

  const result: ResolvedShare[] = [];
  for (const s of shares as RawShareRow[]) {
    const classIds = classMap.get(s.id) ?? [];
    if (classIds.length === 0) continue;
    result.push({
      share_id: s.id,
      owner_user_id: s.owner_user_id,
      class_ids: classIds,
      permission: (s.permission || 'read') as SharePermission,
      target_school_year_id: s.target_school_year_id ?? null,
      accepted: s.target_school_year_id !== null,
    });
  }

  return result;
}

/**
 * YP-78A : classes visibles par l'utilisateur = ses propres classes + classes reçues
 * en partage, masquées par le filtre Alias (YP-37). Modèle « Si je vois la classe,
 * je vois les données de la classe » (référence : journal.ts / students.ts).
 * Filtre année scolaire facultatif appliqué aux classes propres comme aux partages.
 */
export async function getVisibleClassIds(
  userId: number,
  schoolYearId?: number | null,
  aliasAccess?: unknown,
): Promise<number[]> {
  const ownClasses = await (prisma as any).class.findMany({
    where: {
      user_id: userId,
      ...(schoolYearId ? { school_year_id: schoolYearId } : {}),
    },
    select: { id: true },
  });

  const { classIds: sharedClassIds } = await getSharedClassIds(userId, schoolYearId ?? null);

  const all = [...new Set([...ownClasses.map((c: { id: number }) => c.id), ...sharedClassIds])];
  return aliasFilterClassIds((aliasAccess ?? null) as any, all);
}

export async function getSharedClassIds(
  recipientUserId: number,
  targetSchoolYearId?: number | null,
): Promise<{ classIds: number[]; ownerIds: number[] }> {
  const shares = await getAccessibleShares(recipientUserId, targetSchoolYearId);
  const classIds = new Set<number>();
  const ownerIds = new Set<number>();
  for (const s of shares) {
    ownerIds.add(s.owner_user_id);
    for (const cid of s.class_ids) classIds.add(cid);
  }
  return { classIds: Array.from(classIds), ownerIds: Array.from(ownerIds) };
}

export async function getSharesForClass(
  recipientUserId: number,
  classId: number,
): Promise<ResolvedShare[]> {
  const shares = await getAccessibleShares(recipientUserId);
  return shares.filter((s) => s.class_ids.includes(classId));
}

export async function hasSharedAccess(
  recipientUserId: number,
  classId: number,
  requiredPermission: SharePermission,
): Promise<boolean> {
  const shares = await getSharesForClass(recipientUserId, classId);
  for (const s of shares) {
    if (requiredPermission === 'read') return true;
    if (s.permission === 'write') return true;
  }
  return false;
}

/**
 * YP-86C : contrôle d'écriture aligné sur passation.ts — pour une ligne rattachée
 * à une classe, le propriétaire de la classe a toujours le droit, quel que soit le
 * créateur de la ligne ; sinon il faut un partage avec la permission demandée.
 * Les lignes sans classe (class_id = null) restent individuelles (créateur only).
 */
export async function canManageClassRecord(
  userId: number,
  classId: number | null | undefined,
  recordUserId: number,
  permission: SharePermission = 'write',
): Promise<boolean> {
  if (classId === null || classId === undefined) {
    return recordUserId === userId;
  }
  const cls = await (prisma as any).class.findUnique({ where: { id: classId } });
  if (!cls) return false;
  if (cls.user_id === userId) return true;
  return hasSharedAccess(userId, classId, permission);
}

export async function getPermissionForClass(
  recipientUserId: number,
  classId: number,
): Promise<SharePermission | null> {
  const shares = await getSharesForClass(recipientUserId, classId);
  let best: SharePermission | null = null;
  for (const s of shares) {
    if (s.permission === 'write') return 'write';
    best = 'read';
  }
  return best;
}

/**
 * YP-93C : destinataires d'une notification collaborative pour une classe —
 * le propriétaire de la classe + les destinataires de partages acceptés
 * couvrant cette classe. L'expéditeur est exclu, doublons éliminés.
 * Les comptes Alias ne sont pas des comptes (ils opèrent sous le jeton du
 * propriétaire) : ils ne figurent jamais dans cette liste.
 * class_team_members volontairement ignoré : seuls les partages Yxoria
 * actifs (target_school_year_id non null, cf. getAccessibleShares) comptent.
 */
export async function getCollaborationRecipients(
  classId: number,
  senderUserId: number,
): Promise<number[]> {
  const cls = await (prisma as any).class.findUnique({
    where: { id: classId },
    select: { id: true, user_id: true },
  });
  if (!cls) return [];

  const recipients = new Set<number>([cls.user_id]);

  const acceptedShares = await (prisma as any).share.findMany({
    where: { target_school_year_id: { not: null } },
    select: { id: true, recipient_user_id: true },
  });
  if (acceptedShares.length > 0) {
    const shareIds = acceptedShares.map((s: { id: number }) => s.id);
    const shareClasses = await (prisma as any).shareClass.findMany({
      where: { share_id: { in: shareIds }, class_id: classId },
      select: { share_id: true },
    });
    const coveredShareIds = new Set(shareClasses.map((sc: { share_id: number }) => sc.share_id));
    for (const s of acceptedShares) {
      if (coveredShareIds.has(s.id)) recipients.add(s.recipient_user_id);
    }
  }

  recipients.delete(senderUserId);
  return Array.from(recipients);
}
