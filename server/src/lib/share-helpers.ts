import prisma from './prisma.js';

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
