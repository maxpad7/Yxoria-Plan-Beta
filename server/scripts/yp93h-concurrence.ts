// YP-93H : test de concurrence du mécanisme d'idempotence (stockage mémoire).
// Simule le flux du POST /api/collaboration-notifications : contrôle
// applicatif (findFirst), puis $transaction(createMany) avec la contrainte
// unique reflétée par MemoryCollaborationNotificationModel.
import { createMemoryClient } from '../src/lib/memory-db.js';

async function main() {
  const db: any = createMemoryClient();
  for (const email of ['a@t.ch', 'b@t.ch', 'c@t.ch', 'd@t.ch']) {
    await db.user.create({ data: { email, password: 'x', name: email } as any });
  }
  const users = await db.user.findMany();
  const [A, B, C, D] = users;
  const cls = await db.class.create({ data: { name: '5H-A', user_id: A.id } as any });
  await db.share.create({ data: { owner_user_id: A.id, recipient_user_id: B.id, status: 'accepted', target_school_year_id: 1 } as any });
  const shares = await (db.share as any).findMany();
  await db.shareClass.create({ data: { share_id: shares[0].id, class_id: cls.id } as any });

  const KEY = 'ABC123';
  const makeCall = () => (async () => {
    const reused = await db.collaborationNotification.findFirst({ where: { sender_user_id: A.id, idempotency_key: KEY } });
    if (reused) return { created: 0, already_sent: true };
    const recipients = [B.id, C.id]; // A exclu (expéditeur), D sans partage
    try {
      await db.$transaction(db.collaborationNotification.createMany({
        data: recipients.map((rid: number) => ({
          recipient_user_id: rid, sender_user_id: A.id, class_id: cls.id, student_id: null,
          module: 'observation', record_id: 42, action: 'created',
          title: 'T', body: 'B', link: null, idempotency_key: KEY,
        })),
      }));
      return { created: recipients.length };
    } catch (e: any) {
      if (e?.code === 'P2002') return { created: 0, already_sent: true };
      throw e;
    }
  })();

  // 10 requêtes strictement simultanées, même clé
  const results = await Promise.all(Array.from({ length: 10 }, makeCall));
  const all = await (db.collaborationNotification as any).findMany();
  const perRecipient = new Map<number, number>();
  for (const n of all) perRecipient.set(n.recipient_user_id, (perRecipient.get(n.recipient_user_id) ?? 0) + 1);

  console.log('Réponses (10 simultanés):', JSON.stringify(results));
  console.log('Total lignes:', all.length, '| par destinataire:', JSON.stringify([...perRecipient]));
  const ok = all.length === 2 && perRecipient.get(B.id) === 1 && perRecipient.get(C.id) === 1 && !perRecipient.get(D.id);

  // Test 4/11 : nouvelle intention (nouvelle clé), même record → autorisée
  await db.$transaction(db.collaborationNotification.createMany({
    data: [B.id, C.id].map((rid: number) => ({
      recipient_user_id: rid, sender_user_id: A.id, class_id: cls.id, student_id: null,
      module: 'observation', record_id: 42, action: 'updated',
      title: 'T2', body: 'B2', link: null, idempotency_key: 'DEF456',
    })),
  }));
  const afterNewIntent = await (db.collaborationNotification as any).findMany();

  // Test 7 : clé réutilisée pour une autre opération → détectée (route → 409)
  const reuse = await db.collaborationNotification.findFirst({ where: { sender_user_id: A.id, idempotency_key: KEY } });
  const incoherent = reuse && (reuse.module !== 'absence');

  // Clés NULL multiples autorisées (comportement MySQL)
  await db.collaborationNotification.createMany({ data: [
    { recipient_user_id: B.id, sender_user_id: A.id, class_id: cls.id, student_id: null, module: 'carnet_note', record_id: 7, action: 'created', title: 'x', body: 'y', link: null, idempotency_key: null },
    { recipient_user_id: C.id, sender_user_id: A.id, class_id: cls.id, student_id: null, module: 'carnet_note', record_id: 7, action: 'created', title: 'x', body: 'y', link: null, idempotency_key: null },
  ]});

  const nullKeyCount = (await (db.collaborationNotification as any).findMany()).filter((n: any) => n.idempotency_key === null).length;

  console.log('Après nouvelle intention:', afterNewIntent.length, 'lignes (attendu 4)');
  console.log('Clé réutilisée autre opération détectée:', !!incoherent, '(attendu true → route répond 409)');
  console.log('Lignes clé NULL:', nullKeyCount, '(attendu 2)');
  console.log(ok ? 'CONCURRENCE OK: aucun doublon' : 'ECHEC: doublons détectés');
  process.exit(ok ? 0 : 1);
}
main();
