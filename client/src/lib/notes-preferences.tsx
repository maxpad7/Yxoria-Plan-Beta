import {
  createContext, useContext, useState, useEffect, useCallback, type ReactNode,
} from 'react';
import { useAuth } from '@/lib/auth-context';
import { userPreferencesApi } from '@/lib/api';

export interface NotesPref {
  showDetailedAverages: boolean;
  showOverallAverage: boolean;
}

const DEFAULT_PREF: NotesPref = { showDetailedAverages: false, showOverallAverage: false };

const STORAGE_PREFIX = 'yxoria.notesPref.';

function storageKey(userId: number | undefined): string | null {
  if (!userId) return null;
  return `${STORAGE_PREFIX}${userId}`;
}

function loadPref(userId: number | undefined): NotesPref {
  const key = storageKey(userId);
  if (!key) return { ...DEFAULT_PREF };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_PREF };
    const parsed = JSON.parse(raw) as Partial<NotesPref>;
    return {
      showDetailedAverages: parsed.showDetailedAverages ?? false,
      showOverallAverage: parsed.showOverallAverage ?? false,
    };
  } catch {
    return { ...DEFAULT_PREF };
  }
}

function savePref(userId: number | undefined, pref: NotesPref) {
  const key = storageKey(userId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(pref));
  } catch { /* ignore */ }
}

interface NotesPrefContextValue {
  pref: NotesPref;
  setShowDetailedAverages: (v: boolean) => void;
  setShowOverallAverage: (v: boolean) => void;
}

const NotesPrefContext = createContext<NotesPrefContextValue | null>(null);

export function NotesPrefProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [pref, setPref] = useState<NotesPref>(() => loadPref(user?.id));

  useEffect(() => {
    setPref(loadPref(user?.id));
  }, [user?.id]);

  // Sync from server when user logs in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const sp = await userPreferencesApi.get();
        if (cancelled) return;
        const np = sp.notes_pref;
        if (np && typeof np === 'object') {
          const merged: NotesPref = {
            showDetailedAverages: np.showDetailedAverages ?? false,
            showOverallAverage: np.showOverallAverage ?? false,
          };
          setPref(merged);
          savePref(user?.id, merged);
        }
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const persist = useCallback((next: NotesPref) => {
    setPref(next);
    savePref(user?.id, next);
    // Sync to server
    if (user) {
      userPreferencesApi.update({ notes_pref: next }).catch(() => {});
    }
  }, [user?.id, user]);

  const setShowDetailedAverages = useCallback((v: boolean) => {
    persist({ ...pref, showDetailedAverages: v });
  }, [pref, persist]);

  const setShowOverallAverage = useCallback((v: boolean) => {
    persist({ ...pref, showOverallAverage: v });
  }, [pref, persist]);

  return (
    <NotesPrefContext.Provider value={{ pref, setShowDetailedAverages, setShowOverallAverage }}>
      {children}
    </NotesPrefContext.Provider>
  );
}

export function useNotesPref(): NotesPrefContextValue {
  const ctx = useContext(NotesPrefContext);
  if (!ctx) {
    throw new Error('useNotesPref must be used within NotesPrefProvider');
  }
  return ctx;
}
