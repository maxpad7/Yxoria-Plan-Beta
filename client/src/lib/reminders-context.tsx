import {
  createContext, useContext, useState, useEffect, useRef, useCallback, type ReactNode,
} from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import {
  remindersApi,
  userPreferencesApi,
  type ReminderItem,
  type ReminderCreateBody,
} from '@/lib/api';

type RepeatCount = 1 | 2 | 3 | 5;
const VALID_REPEATS: readonly RepeatCount[] = [1, 2, 3, 5];

interface RemindersContextValue {
  reminders: ReminderItem[];
  loading: boolean;
  soundEnabled: boolean;
  repeatCount: RepeatCount;
  toggleSound: () => void;
  setRepeatCount: (n: RepeatCount) => void;
  reload: () => void;
  createReminder: (body: ReminderCreateBody) => Promise<void>;
  deleteReminder: (id: number) => Promise<void>;
  markDone: (r: ReminderItem) => Promise<void>;
}

const RemindersContext = createContext<RemindersContextValue | null>(null);

const SOUND_PREF_KEY = 'yxoria.reminders.soundEnabled';
const REPEAT_PREF_KEY = 'yxoria.reminders.repeatCount';
const DEFAULT_REPEAT: RepeatCount = 3;

function readSoundPref(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

function writeSoundPref(enabled: boolean) {
  try { localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0'); } catch { /* ignore */ }
}

function readRepeatPref(): RepeatCount {
  try {
    const raw = localStorage.getItem(REPEAT_PREF_KEY);
    const n = raw === null ? DEFAULT_REPEAT : Number(raw);
    return (VALID_REPEATS as readonly number[]).includes(n) ? (n as RepeatCount) : DEFAULT_REPEAT;
  } catch {
    return DEFAULT_REPEAT;
  }
}

function writeRepeatPref(n: RepeatCount) {
  try { localStorage.setItem(REPEAT_PREF_KEY, String(n)); } catch { /* ignore */ }
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 5);
}

export function RemindersProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(readSoundPref);
  const [repeatCount, setRepeatCountState] = useState<RepeatCount>(readRepeatPref);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastAlertedRef = useRef<Set<number>>(new Set());
  const remindersRef = useRef<ReminderItem[]>([]);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const repeatCountRef = useRef<RepeatCount>(repeatCount);

  useEffect(() => { remindersRef.current = reminders; }, [reminders]);
  useEffect(() => { soundEnabledRef.current = soundEnabled; }, [soundEnabled]);
  useEffect(() => { repeatCountRef.current = repeatCount; }, [repeatCount]);

  // Sync sound/repeat prefs from server when user logs in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const sp = await userPreferencesApi.get();
        if (cancelled) return;
        const rp = sp.reminders_pref;
        if (rp && typeof rp === 'object') {
          if (typeof rp.soundEnabled === 'boolean') {
            setSoundEnabled(rp.soundEnabled);
            writeSoundPref(rp.soundEnabled);
          }
          if (typeof rp.repeatCount === 'number' && (VALID_REPEATS as readonly number[]).includes(rp.repeatCount)) {
            setRepeatCountState(rp.repeatCount as RepeatCount);
            writeRepeatPref(rp.repeatCount as RepeatCount);
          }
        }
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const reload = useCallback(async () => {
    try {
      const data = await remindersApi.list();
      data.sort((a, b) => {
        const da = a.reminder_date + (a.reminder_time || '');
        const db = b.reminder_date + (b.reminder_time || '');
        return da.localeCompare(db);
      });
      setReminders(data);
      // Keep lastAlerted in sync: forget ids that no longer exist or are now triggered.
      const validIds = new Set(data.filter((r) => !r.triggered).map((r) => r.id));
      const next = new Set<number>();
      for (const id of lastAlertedRef.current) {
        if (validIds.has(id)) next.add(id);
      }
      lastAlertedRef.current = next;
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setReminders([]);
      setLoading(false);
      lastAlertedRef.current.clear();
      return;
    }
    setLoading(true);
    reload();
    const refresh = setInterval(reload, 60000);
    return () => clearInterval(refresh);
  }, [user, reload]);

  function playAlertSound() {
    if (!soundEnabledRef.current) return;
    try {
      if (!audioCtxRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      // Each "bip" = two short ascending tones (clearly audible, non-aggressive).
      // Repeated N times with a short gap between bips to attract attention.
      const BIP_DUR = 0.32;     // length of one bip (seconds)
      const GAP = 0.45;         // pause between bips (seconds)
      const times = ctx.currentTime;
      const playTone = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = freq;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0, times + start);
        gain.gain.linearRampToValueAtTime(0.3, times + start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.01, times + start + dur);
        osc.start(times + start);
        osc.stop(times + start + dur);
      };
      const repeats = repeatCountRef.current;
      for (let i = 0; i < repeats; i++) {
        const base = i * (BIP_DUR + GAP);
        playTone(880, base, 0.25);
        playTone(1175, base + 0.28, 0.3);
      }
    } catch { /* ignore */ }
  }

  function showReminderNotification(r: ReminderItem) {
    try {
      if (!('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      const timePart = r.reminder_time ? r.reminder_time : '';
      const bodyParts: string[] = [];
      if (timePart) bodyParts.push(timePart);
      if (r.description) bodyParts.push(r.description);
      const n = new Notification(r.title, {
        body: bodyParts.join(' · '),
        tag: `reminder-${r.id}`,
        icon: '/Yxoria_Plan.png',
      });
      setTimeout(() => n.close(), 8000);
    } catch { /* ignore */ }
  }

  const tick = useCallback(() => {
    const today = todayStr();
    const now = nowTimeStr();
    for (const r of remindersRef.current) {
      if (r.triggered) continue;
      if (r.reminder_date !== today) continue;
      if (r.reminder_time && r.reminder_time > now) continue;
      if (lastAlertedRef.current.has(r.id)) continue;
      lastAlertedRef.current.add(r.id);
      playAlertSound();
      showReminderNotification(r);
      // Mark as triggered server-side so it doesn't keep firing.
      remindersApi.update(r.id, { triggered: true }).then(() => {
        setReminders((prev) => prev.map((x) => x.id === r.id ? { ...x, triggered: true } : x));
      }).catch(() => { /* ignore */ });
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    // Request notification permission once (non-blocking).
    if ('Notification' in window && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch { /* ignore */ }
    }
    const interval = setInterval(tick, 10000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
      // Resume audio context on any visibility change (helps background tabs).
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [user, tick]);

  function toggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      writeSoundPref(next);
      if (user) {
        userPreferencesApi.update({
          reminders_pref: { soundEnabled: next, repeatCount },
        }).catch(() => {});
      }
      return next;
    });
  }

  function setRepeatCount(n: RepeatCount) {
    if (!(VALID_REPEATS as readonly number[]).includes(n)) return;
    setRepeatCountState(n);
    writeRepeatPref(n);
    if (user) {
      userPreferencesApi.update({
        reminders_pref: { soundEnabled, repeatCount: n },
      }).catch(() => {});
    }
  }

  async function createReminder(body: ReminderCreateBody) {
    const created = await remindersApi.create(body);
    setReminders((prev) => {
      const next = [...prev, created];
      next.sort((a, b) => {
        const da = a.reminder_date + (a.reminder_time || '');
        const db = b.reminder_date + (b.reminder_time || '');
        return da.localeCompare(db);
      });
      return next;
    });
  }

  async function deleteReminder(id: number) {
    await remindersApi.delete(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
    lastAlertedRef.current.delete(id);
  }

  async function markDone(r: ReminderItem) {
    await remindersApi.update(r.id, { triggered: true });
    setReminders((prev) => prev.map((x) => x.id === r.id ? { ...x, triggered: true } : x));
  }

  const value: RemindersContextValue = {
    reminders,
    loading,
    soundEnabled,
    repeatCount,
    toggleSound,
    setRepeatCount,
    reload,
    createReminder,
    deleteReminder,
    markDone,
  };

  return <RemindersContext.Provider value={value}>{children}</RemindersContext.Provider>;
}

export function useReminders(): RemindersContextValue {
  const ctx = useContext(RemindersContext);
  if (!ctx) {
    throw new Error('useReminders must be used within RemindersProvider');
  }
  return ctx;
}

export { Bell };
