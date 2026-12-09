import prisma from './prisma.js';

// YP-36 Phase 6 — droits sur les entretiens selon le rôle dans l'équipe de classe.
// L'intervenant est relié à son compte par l'email saisi dans l'équipe de classe.
// Aucun email correspondant → aucun accès (confidentiel par défaut).

export type InterviewAccess = 'none' | 'view' | 'comment' | 'full';

const FULL_ACCESS_ROLES = ['Titulaire', 'Titulaire 2', 'Titulaire 3'];
const COMMENT_ROLES = ['Enseignant spécialisé', 'Logopédiste', 'Psychologue', 'Psychomotricien'];

const ACCESS_RANK: Record<InterviewAccess, number> = { none: 0, view: 1, comment: 2, full: 3 };

function roleAccess(role: string): InterviewAccess {
  if (FULL_ACCESS_ROLES.includes(role)) return 'full';
  if (COMMENT_ROLES.includes(role)) return 'comment';
  return 'view';
}

function maxAccess(a: InterviewAccess, b: InterviewAccess): InterviewAccess {
  return ACCESS_RANK[a] >= ACCESS_RANK[b] ? a : b;
}

// YP-89B : combinaison équipe + partage (le meilleur droit gagne)
export { maxAccess };

interface TeamMemberRow {
  class_id: number;
  role: string;
  email: string;
}

export async function getInterviewClassAccesses(userId: number): Promise<Map<number, InterviewAccess>> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return new Map();
  const email = user.email.toLowerCase();

  const members = (await (prisma as any).classTeamMember.findMany({})) as unknown as TeamMemberRow[];
  const map = new Map<number, InterviewAccess>();
  for (const m of members) {
    if (!m.email || m.email.trim().toLowerCase() !== email) continue;
    const current = map.get(m.class_id) ?? 'none';
    map.set(m.class_id, maxAccess(current, roleAccess(m.role)));
  }
  return map;
}

export function accessForInterview(
  userId: number,
  interview: { user_id: number; class_id: number | null },
  classAccesses: Map<number, InterviewAccess>,
): InterviewAccess {
  if (interview.user_id === userId) return 'full';
  if (interview.class_id === null) return 'none';
  return classAccesses.get(interview.class_id) ?? 'none';
}
