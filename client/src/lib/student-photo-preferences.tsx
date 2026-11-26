import {
  createContext, useContext, useState, useEffect, useCallback, type ReactNode,
} from 'react';
import { useAuth } from '@/lib/auth-context';
import { userPreferencesApi } from '@/lib/api';

// YP-56 : préférence « Afficher les photos des élèves ».
// Défaut : initiales uniquement (false). Stockée dans notes_pref côté serveur
// (JSON extensible, même canal que les préférences Évaluations) + cache local.

export interface StudentPhotoPref {
  showPhotos: boolean;
}

const DEFAULT_PREF: StudentPhotoPref = { showPhotos: false };

const STORAGE_PREFIX = 'yxoria.studentPhotoPref.';

function storageKey(userId: number | undefined): string | null {
  if (!userId) return null;
  return `${STORAGE_PREFIX}${userId}`;
}

function loadPref(userId: number | undefined): StudentPhotoPref {
  const key = storageKey(userId);
  if (!key) return { ...DEFAULT_PREF };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_PREF };
    const parsed = JSON.parse(raw) as Partial<StudentPhotoPref>;
    return { showPhotos: parsed.showPhotos ?? false };
  } catch {
    return { ...DEFAULT_PREF };
  }
}

function savePref(userId: number | undefined, pref: StudentPhotoPref) {
  const key = storageKey(userId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(pref));
  } catch { /* ignore */ }
}

interface StudentPhotoPrefContextValue {
  pref: StudentPhotoPref;
  setShowPhotos: (v: boolean) => void;
}

const StudentPhotoPrefContext = createContext<StudentPhotoPrefContextValue | null>(null);

export function StudentPhotoPrefProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [pref, setPref] = useState<StudentPhotoPref>(() => loadPref(user?.id));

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
        const np = sp.notes_pref;
        if (np && typeof np === 'object' && 'showStudentPhotos' in np) {
          const merged: StudentPhotoPref = {
            showPhotos: (np as { showStudentPhotos?: boolean }).showStudentPhotos ?? false,
          };
          setPref(merged);
          savePref(user?.id, merged);
        }
      } catch { /* ignore — use localStorage */ }
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const persist = useCallback((next: StudentPhotoPref) => {
    setPref(next);
    savePref(user?.id, next);
    // Sync to server — notes_pref est un JSON partagé : on fusionne côté client
    // avec les valeurs déjà connues du cache local pour ne rien écraser.
    if (user) {
      let notes: Record<string, unknown> = { showStudentPhotos: next.showPhotos };
      try {
        const raw = localStorage.getItem(`yxoria.notesPref.${user.id}`);
        if (raw) {
          notes = { ...(JSON.parse(raw) as Record<string, unknown>), showStudentPhotos: next.showPhotos };
        }
      } catch { /* ignore */ }
      userPreferencesApi.update({ notes_pref: notes as never }).catch(() => {});
    }
  }, [user?.id, user]);

  const setShowPhotos = useCallback((v: boolean) => {
    persist({ showPhotos: v });
  }, [persist]);

  return (
    <StudentPhotoPrefContext.Provider value={{ pref, setShowPhotos }}>
      {children}
    </StudentPhotoPrefContext.Provider>
  );
}

export function useStudentPhotoPref(): StudentPhotoPrefContextValue {
  const ctx = useContext(StudentPhotoPrefContext);
  if (!ctx) {
    throw new Error('useStudentPhotoPref must be used within StudentPhotoPrefProvider');
  }
  return ctx;
}
