import {
  createContext, useContext, useState, useEffect, useCallback, type ReactNode,
} from 'react';
import { useAuth } from '@/lib/auth-context';
import { userPreferencesApi } from '@/lib/api';

export type MenuKey =
  | 'classes'
  | 'plans'
  | 'students'
  | 'schedules'
  | 'exceptions'
  | 'journal'
  | 'observations'
  | 'absences'
  | 'devoirs'
  | 'suivi'
  | 'notes'
  | 'carnet'
  | 'entretien'
  | 'partages';

export interface MenuPref {
  order: MenuKey[];
  hidden: MenuKey[];
}

const DEFAULT_ORDER: MenuKey[] = [
  'classes', 'plans', 'students', 'schedules', 'exceptions',
  'journal', 'observations', 'absences', 'devoirs', 'suivi', 'notes', 'carnet', 'entretien', 'partages',
];

const ALL_KEYS: MenuKey[] = [...DEFAULT_ORDER];

const STORAGE_PREFIX = 'yxoria.menuPref.';

function emptyPref(): MenuPref {
  return { order: [...DEFAULT_ORDER], hidden: [] };
}

// Normalize a loaded pref: ensure all known keys are present (in order),
// drop unknown keys, dedupe.
function normalizePref(raw: unknown): MenuPref {
  if (!raw || typeof raw !== 'object') return emptyPref();
  const r = raw as { order?: unknown; hidden?: unknown };
  const order = Array.isArray(r.order) ? (r.order as MenuKey[]).filter((k) => ALL_KEYS.includes(k)) : [];
  const hidden = Array.isArray(r.hidden) ? (r.hidden as MenuKey[]).filter((k) => ALL_KEYS.includes(k)) : [];
  // Add any missing keys at the end, preserving saved order.
  for (const k of DEFAULT_ORDER) {
    if (!order.includes(k)) order.push(k);
  }
  // Dedupe order.
  const seen = new Set<MenuKey>();
  const dedupedOrder = order.filter((k) => (seen.has(k) ? false : (seen.add(k), true)));
  // Dedupe hidden.
  const hiddenSeen = new Set<MenuKey>();
  const dedupedHidden = hidden.filter((k) => (hiddenSeen.has(k) ? false : (hiddenSeen.add(k), true)));
  return { order: dedupedOrder, hidden: dedupedHidden };
}

function storageKey(userId: number | undefined): string | null {
  if (!userId) return null;
  return `${STORAGE_PREFIX}${userId}`;
}

function loadPref(userId: number | undefined): MenuPref {
  const key = storageKey(userId);
  if (!key) return emptyPref();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return emptyPref();
    return normalizePref(JSON.parse(raw));
  } catch {
    return emptyPref();
  }
}

function savePref(userId: number | undefined, pref: MenuPref) {
  const key = storageKey(userId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(pref));
  } catch { /* ignore */ }
}

interface MenuPrefContextValue {
  pref: MenuPref;
  visibleOrder: MenuKey[];
  setOrder: (order: MenuKey[]) => void;
  toggleHidden: (key: MenuKey) => void;
  show: (key: MenuKey) => void;
  hide: (key: MenuKey) => void;
  reset: () => void;
}

const MenuPrefContext = createContext<MenuPrefContextValue | null>(null);

export function MenuPrefProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [pref, setPref] = useState<MenuPref>(() => loadPref(user?.id));

  // Reload when the logged-in user changes (login/logout/user switch).
  useEffect(() => {
    setPref(loadPref(user?.id));
  }, [user?.id]);

  // Sync from server when user logs in (server overrides localStorage)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const sp = await userPreferencesApi.get();
        if (cancelled) return;
        const serverPref = normalizePref({
          order: Array.isArray(sp.menu_order) ? sp.menu_order : [],
          hidden: Array.isArray(sp.menu_hidden) ? sp.menu_hidden : [],
        });
        setPref(serverPref);
        savePref(user?.id, serverPref);
      } catch { /* ignore — use localStorage */ }
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const persist = useCallback((next: MenuPref) => {
    setPref(next);
    savePref(user?.id, next);
    // Sync to server
    if (user) {
      userPreferencesApi.update({
        menu_order: next.order,
        menu_hidden: next.hidden,
      }).catch(() => {});
    }
  }, [user?.id, user]);

  const setOrder = useCallback((order: MenuKey[]) => {
    persist({ ...pref, order });
  }, [pref, persist]);

  const toggleHidden = useCallback((key: MenuKey) => {
    const hidden = pref.hidden.includes(key)
      ? pref.hidden.filter((k) => k !== key)
      : [...pref.hidden, key];
    persist({ ...pref, hidden });
  }, [pref, persist]);

  const show = useCallback((key: MenuKey) => {
    if (!pref.hidden.includes(key)) return;
    persist({ ...pref, hidden: pref.hidden.filter((k) => k !== key) });
  }, [pref, persist]);

  const hide = useCallback((key: MenuKey) => {
    if (pref.hidden.includes(key)) return;
    persist({ ...pref, hidden: [...pref.hidden, key] });
  }, [pref, persist]);

  const reset = useCallback(() => {
    persist(emptyPref());
  }, [persist]);

  const visibleOrder = pref.order.filter((k) => !pref.hidden.includes(k));

  const value: MenuPrefContextValue = {
    pref,
    visibleOrder,
    setOrder,
    toggleHidden,
    show,
    hide,
    reset,
  };

  return <MenuPrefContext.Provider value={value}>{children}</MenuPrefContext.Provider>;
}

export function useMenuPref(): MenuPrefContextValue {
  const ctx = useContext(MenuPrefContext);
  if (!ctx) {
    throw new Error('useMenuPref must be used within MenuPrefProvider');
  }
  return ctx;
}

export { DEFAULT_ORDER, ALL_KEYS };
