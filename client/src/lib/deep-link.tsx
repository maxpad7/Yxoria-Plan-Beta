// YP-93E1 : helpers partagés pour la navigation directe depuis les notifications
// collaboratives (module → classe → élève → enregistrement exact).
// Les identifiants de la notification ne sont pas une autorisation : chaque page
// vérifie la visibilité via sa charge de données (filtrée côté serveur).

export type DeepLinkStatus = 'ok' | 'missing' | 'revoked' | 'invalid';

export interface ParsedRecordId {
  id: number | null;
  invalid: boolean;
}

// Identifiant d'enregistrement depuis l'URL : entier positif valide, sinon invalide.
export function parseRecordId(raw: string | null): ParsedRecordId {
  if (raw === null) return { id: null, invalid: false };
  const n = Number(raw);
  if (Number.isInteger(n) && n > 0) return { id: n, invalid: false };
  return { id: null, invalid: true };
}

const BANNER_TEXT: Record<Exclude<DeepLinkStatus, 'ok'>, string> = {
  missing: "Cette information n'est plus disponible.",
  revoked: "Vous n'avez plus accès à cette information.",
  invalid: 'Le lien de cette notification est invalide.',
};

const BANNER_CLASSES: Record<Exclude<DeepLinkStatus, 'ok'>, string> = {
  missing: 'border-slate-300 bg-slate-50 text-slate-600',
  revoked: 'border-warning-300 bg-warning-50 text-warning-700',
  invalid: 'border-danger-300 bg-danger-50 text-danger-700',
};

export function DeepLinkBanner({ status }: { status: DeepLinkStatus }) {
  if (status === 'ok') return null;
  return (
    <div role="alert" className={`mb-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${BANNER_CLASSES[status]}`}>
      {BANNER_TEXT[status]}
    </div>
  );
}

// Surbrillance temporaire (~4 s) de la carte de l'enregistrement ciblé.
// Retente brièvement : la carte peut être rendue juste après l'appel.
// scopeSelector optionnel : désambiguïse deux espaces d'identifiants distincts
// (ex. notes vs résumés du Carnet, même identifiant = deux objets).
export function highlightRecordCard(recordId: number, scopeSelector?: string): void {
  const selector = `${scopeSelector ?? ''}[data-record-id="${recordId}"]`;
  const tryApply = (attempt: number) => {
    const el = document.querySelector(selector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('deep-link-highlight');
      window.setTimeout(() => el.classList.remove('deep-link-highlight'), 4000);
      return;
    }
    if (attempt < 20) window.setTimeout(() => tryApply(attempt + 1), 100);
  };
  tryApply(0);
}
