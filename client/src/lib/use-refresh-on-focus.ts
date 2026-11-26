import { useEffect } from 'react';

// Mécanisme du Journal de classe (YP) : recharge les données au retour
// sur l'onglet navigateur. Réutilisé par tous les modules.
export function useRefreshOnFocus(refresh: () => void) {
  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);
}
