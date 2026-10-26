export type UserRole = 'admin' | 'user';

export const ADMIN_EMAILS = [
  'maxpad7.officiel@gmail.com',
  'maxime.ding@edufr.ch',
];

export const ADMIN_EMAIL = 'maxpad7.officiel@gmail.com';

export function isAdminEmail(email: string): boolean {
  const lower = email.toLowerCase();
  return ADMIN_EMAILS.some((e) => e.toLowerCase() === lower);
}

export function resolveRole(email: string, dbRole: string): UserRole {
  if (isAdminEmail(email)) return 'admin';
  return dbRole as UserRole;
}

export function isUserActive(email: string, dbActive: boolean): boolean {
  if (isAdminEmail(email)) return true;
  return dbActive;
}

export function requiresSubscription(email: string, role: UserRole): boolean {
  if (role === 'admin' || isAdminEmail(email)) return false;
  return true;
}
