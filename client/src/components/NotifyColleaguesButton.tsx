import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bell, CheckCircle2, Loader2, X } from 'lucide-react';
import { notificationsApi } from '@/lib/api';

// YP-93F1/F2 : bouton « Notifier mes collègues » — action volontaire, jamais
// automatique, toujours liée à des enregistrements précis (IDs confirmés).
export type CollabNotifyModule =
  | 'observation'
  | 'tracking'
  | 'absence'
  | 'homework'
  | 'evaluation'
  | 'capability'
  | 'behavior'
  | 'interview'
  | 'carnet_note'
  | 'carnet_summary';

export interface NotifyTarget {
  record_id: number;
  class_id: number | null;
}

interface NotifyColleaguesButtonProps {
  module: CollabNotifyModule;
  targets: NotifyTarget[];
  action: 'created' | 'updated';
  // Identifiant d'intention : change à chaque sauvegarde → nouvelles clés
  // d'idempotence (une clé par intention, conservée en cas d'erreur réseau).
  intentionId: string;
  // Classes réellement autorisées en écriture par l'utilisateur (YP-93F2 :
  // n'apparaît pas sur les classes non gérées — lectures/alias restent refusés
  // côté serveur de toute façon).
  canManage?: boolean;
  onDismiss: () => void;
}

type Phase = 'idle' | 'sending' | 'done' | 'error';

function generateKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `key-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

// Identifiant d'une nouvelle intention de notification (généré à chaque
// sauvegarde réussie) : chaque intention reçoit ses propres clés d'idempotence.
export function newNotifyIntention(): string {
  return generateKey();
}

export default function NotifyColleaguesButton({ module, targets, action, intentionId, canManage = true, onDismiss }: NotifyColleaguesButtonProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const keysRef = useRef<Map<number, string>>(new Map());

  // Nouvelle intention de notification → nouvelles clés + remise à zéro.
  useEffect(() => {
    keysRef.current = new Map(targets.map((t) => [t.record_id, generateKey()]));
    setPhase('idle');
    setMessage('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intentionId]);

  // class_id NULL = donnée personnelle → jamais notifiable (le serveur refuse aussi).
  if (!canManage) return null;
  if (targets.length === 0 || targets.some((t) => !t.class_id || !Number.isInteger(t.record_id) || t.record_id <= 0)) return null;

  async function send() {
    if (phase !== 'idle' && phase !== 'error') return;
    setPhase('sending');
    setMessage('');
    let notified = 0;
    let previouslySent = false;
    let noneAvailable = false;
    try {
      for (const target of targets) {
        const classId = target.class_id;
        if (!classId) continue;
        const key = keysRef.current.get(target.record_id) ?? generateKey();
        keysRef.current.set(target.record_id, key);
        const res = await notificationsApi.notifyCollaborative({
          module,
          record_id: target.record_id,
          class_id: classId,
          action,
          idempotency_key: key,
        });
        if (res.created > 0) notified += res.created;
        else if (res.already_sent) previouslySent = true;
        else noneAvailable = true;
      }
      if (notified > 0) {
        setMessage(notified === 1 ? '1 collègue a été notifié.' : `${notified} collègues ont été notifiés.`);
      } else if (previouslySent) {
        setMessage('Vos collègues ont été notifiés.');
      } else if (noneAvailable) {
        setMessage('Aucun collègue à notifier pour cette classe.');
      } else {
        setMessage('Vos collègues ont été notifiés.');
      }
      setPhase('done');
    } catch {
      // Clés conservées : une nouvelle tentative réutilise les mêmes clés,
      // l'idempotence serveur empêche tout doublon.
      setPhase('error');
      setMessage("L'information a été enregistrée, mais la notification n'a pas pu être envoyée.");
    }
  }

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {phase === 'done' ? (
        <>
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
          <p className="text-sm font-medium text-slate-700">{message}</p>
        </>
      ) : (
        <>
          <button
            onClick={send}
            disabled={phase === 'sending'}
            className="btn btn-md btn-secondary"
          >
            {phase === 'sending' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
            Notifier mes collègues
          </button>
          {message ? (
            <>
              <AlertCircle className="h-5 w-5 shrink-0 text-orange-500" />
              <p className="text-sm text-slate-700">{message}</p>
            </>
          ) : null}
        </>
      )}
      <button
        onClick={onDismiss}
        className="ml-auto rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        aria-label="Fermer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
