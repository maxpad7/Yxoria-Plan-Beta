import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { userPreferencesApi, type UserPreferenceData } from '@/lib/api';

const EMPTY_PREF: UserPreferenceData = {
  theme: '',
  menu_order: [],
  menu_hidden: [],
  notes_pref: { showDetailedAverages: false, showOverallAverage: false },
  reminders_pref: { soundEnabled: true, repeatCount: 3 },
  backup_pref: null,
};

export function useUserPreferencesSync() {
  const { user } = useAuth();
  const [serverPref, setServerPref] = useState<UserPreferenceData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const userId = user?.id;

  // Load from server when user changes
  useEffect(() => {
    if (!userId) {
      setServerPref(null);
      setLoaded(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await userPreferencesApi.get();
        if (!cancelled) {
          setServerPref(data);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setServerPref({ ...EMPTY_PREF });
          setLoaded(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const saveToServer = useCallback(async (partial: Partial<UserPreferenceData>) => {
    if (!userId) return;
    try {
      const updated = await userPreferencesApi.update(partial);
      setServerPref(updated);
    } catch {
      // silent — localStorage still works as fallback
    }
  }, [userId]);

  return { serverPref, loaded, saveToServer };
}
