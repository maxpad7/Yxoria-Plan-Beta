import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { schoolYearsApi, type SchoolYearItem } from './api';

interface SchoolYearContextValue {
  schoolYears: SchoolYearItem[];
  activeYear: SchoolYearItem | null;
  activeYearId: number | null;
  loading: boolean;
  setActiveYearId: (id: number) => void;
  refresh: () => Promise<void>;
}

const SchoolYearContext = createContext<SchoolYearContextValue | undefined>(undefined);

const STORAGE_KEY = 'yxoria_active_school_year_id';

export function SchoolYearProvider({ children }: { children: ReactNode }) {
  const [schoolYears, setSchoolYears] = useState<SchoolYearItem[]>([]);
  const [activeYearId, setActiveYearIdState] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await schoolYearsApi.list();
      setSchoolYears(data);

      const stored = localStorage.getItem(STORAGE_KEY);
      const storedId = stored ? parseInt(stored, 10) : null;

      const primary = data.find((y) => y.is_primary) ?? null;
      const active = data.find((y) => y.is_active) ?? null;

      const toUse = storedId && data.find((y) => y.id === storedId)
        ? storedId
        : primary?.id ?? active?.id ?? null;

      setActiveYearIdState(toUse);
    } catch {
      // silently fail on first load
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function setActiveYearId(id: number) {
    localStorage.setItem(STORAGE_KEY, String(id));
    setActiveYearIdState(id);
  }

  const activeYear = schoolYears.find((y) => y.id === activeYearId) ?? null;

  return (
    <SchoolYearContext.Provider value={{ schoolYears, activeYear, activeYearId, loading, setActiveYearId, refresh }}>
      {children}
    </SchoolYearContext.Provider>
  );
}

export function useSchoolYear() {
  const ctx = useContext(SchoolYearContext);
  if (!ctx) throw new Error('useSchoolYear must be used within SchoolYearProvider');
  return ctx;
}
