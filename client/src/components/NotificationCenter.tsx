import { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, GraduationCap, Info, RefreshCw, AlertTriangle, CheckCheck, ExternalLink, Pin, Loader2 } from 'lucide-react';
import { notificationsApi, type NotificationItem, type NotificationType } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

const TYPE_META: Record<NotificationType, { label: string; icon: typeof Info; classes: string }> = {
  info: { label: 'Information', icon: Info, classes: 'bg-blue-50 text-blue-700 border-blue-200' },
  update: { label: 'Mise à jour', icon: RefreshCw, classes: 'bg-success-50 text-success-700 border-success-200' },
  important: { label: 'Important', icon: AlertTriangle, classes: 'bg-error-50 text-error-700 border-error-200' },
};

function TypeBadge({ type }: { type: NotificationType }) {
  const meta = TYPE_META[type] ?? TYPE_META.info;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.classes}`}>
      <Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}

function formatDateFr(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export default function NotificationCenter() {
  const { alias } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [academyUrl, setAcademyUrl] = useState('https://academy.yxoria.ch');
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async () => {
    // Garde anti-concurrence : jamais deux requêtes simultanées
    // (montage + interval + visibilitychange peuvent se chevaucher).
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const [items, settings] = await Promise.all([
        notificationsApi.list(),
        notificationsApi.getSettings(),
      ]);
      setNotifications(items);
      if (settings?.academy_url) setAcademyUrl(settings.academy_url);
    } catch {
      // En cas d'erreur, l'état courant est conservé (cloche et panneau restent cohérents).
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  // Chargement initial.
  useEffect(() => {
    setLoading(true);
    refresh();
  }, [refresh]);

  // Rafraîchissement périodique : la cloche réagit sans ouvrir le panneau.
  // Appel sauté quand l'onglet est masqué (pas d'appel inutile en arrière-plan) :
  // le retour sur l'onglet est couvert par l'écouteur visibilitychange ci-dessous.
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      refresh();
    }, 60_000);
    return () => clearInterval(interval);
  }, [refresh]);

  // Retour sur l'onglet : actualisation immédiate.
  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState === 'visible') refresh();
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refresh]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      refresh();
    }
  }, [open, refresh]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Ordre d'affichage : obligatoires, épinglées, puis par date décroissante.
  const sorted = [...notifications].sort((a, b) => {
    if (a.is_mandatory !== b.is_mandatory) return a.is_mandatory ? -1 : 1;
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  async function handleOpen() {
    setOpen((prev) => !prev);
  }

  async function handleMarkRead(n: NotificationItem) {
    // Mise à jour optimiste puis persistance (les alias n'ont pas de suivi).
    if (n.read) return;
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    try {
      await notificationsApi.markRead(n.id);
    } catch {
      // silencieux : l'état local suffit pour la session
    }
  }

  async function handleMarkAllRead() {
    setNotifications((prev) => prev.map((x) => ({ ...x, read: true })));
    try {
      await notificationsApi.markAllRead();
    } catch {
      // silencieux
    }
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={handleOpen}
        className={`relative flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium transition ${
          unreadCount > 0
            ? 'border-primary-300 bg-primary-50 text-primary-700 hover:bg-primary-100 hover:border-primary-400'
            : open
            ? 'border-primary-300 bg-primary-50 text-primary-700'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700'
        }`}
        title="Notifications"
      >
        <Bell className={`h-4 w-4 ${unreadCount > 0 ? 'text-primary-600' : ''}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] sm:w-[24rem] max-h-[75vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl z-50 animate-slide-up">
          {/* Bloc permanent Yxoria Academy — toujours en haut, jamais masqué */}
          <a
            href={academyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-primary-50 to-secondary-50 px-4 py-3 transition hover:from-primary-100 hover:to-secondary-100"
          >
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary-100">
              <GraduationCap className="h-5 w-5 text-primary-700" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-slate-900">Yxoria Academy</span>
              <span className="block text-xs text-slate-600">Voir les capsules vidéo</span>
            </span>
            <ExternalLink className="h-4 w-4 flex-shrink-0 text-primary-500" />
          </a>

          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <span className="text-sm font-semibold text-slate-900">
              Notifications
              {unreadCount > 0 && <span className="ml-2 text-xs font-normal text-slate-500">{unreadCount} non lue{unreadCount > 1 ? 's' : ''}</span>}
            </span>
            {!alias && unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tout marquer comme lu
              </button>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Chargement...
            </div>
          ) : sorted.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500">Aucune notification</div>
          ) : (
            <ul className="pb-2">
              {sorted.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => handleMarkRead(n)}
                    className={`w-full text-left px-4 py-3 border-b border-slate-50 transition hover:bg-slate-50 ${
                      !n.read ? 'bg-primary-50/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <TypeBadge type={n.type} />
                      {(n.is_pinned || n.is_mandatory) && (
                        <Pin className={`h-3 w-3 ${n.is_mandatory ? 'text-error-500' : 'text-secondary-500'}`} />
                      )}
                      {!n.read && <span className="h-2 w-2 flex-shrink-0 rounded-full bg-primary-500" />}
                    </div>
                    <p className={`mt-1 text-sm ${n.read ? 'text-slate-600' : 'font-medium text-slate-900'}`}>
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">{n.message}</p>
                    {n.link && (
                      <a
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ouvrir le lien
                      </a>
                    )}
                    <p className="mt-1.5 text-[11px] text-slate-400">{formatDateFr(n.created_at)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
