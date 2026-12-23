import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, GraduationCap, Info, RefreshCw, AlertTriangle, CheckCheck, ExternalLink, Pin, Loader2, Users, AlertCircle } from 'lucide-react';
import { notificationsApi, type NotificationItem, type NotificationType, type CollaborationNotificationItem } from '@/lib/api';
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

// YP-93D : badge des notifications collaboratives (badge « Collègue »).
function CollabBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700">
      <Users className="h-3 w-3" />
      Collègue
    </span>
  );
}

function formatDateFr(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' })} à ${d.toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit' })}`;
}

type Category = 'admin' | 'collaborative';

// YP-93D : modèle d'affichage commun — les deux API n'ont ni les mêmes champs
// ni des identifiants forcément distincts (admin:12 ≠ collaboration:12),
// d'où la clé React composée source:id et un unique format homogène.
interface DisplayNotification {
  key: string;
  category: Category;
  id: number;
  title: string;
  message: string;
  link: string | null;
  createdAt: string;
  read: boolean;
  type?: NotificationType;
  isPinned: boolean;
  isMandatory: boolean;
}

function toDisplayAdmin(n: NotificationItem): DisplayNotification {
  return {
    key: `admin:${n.id}`,
    category: 'admin',
    id: n.id,
    title: n.title,
    message: n.message,
    link: n.link,
    createdAt: n.created_at,
    read: Boolean(n.read),
    type: n.type,
    isPinned: n.is_pinned,
    isMandatory: n.is_mandatory,
  };
}

function toDisplayCollab(n: CollaborationNotificationItem): DisplayNotification {
  return {
    key: `collaboration:${n.id}`,
    category: 'collaborative',
    id: n.id,
    title: n.title,
    message: n.body,
    link: n.link,
    createdAt: n.created_at,
    read: n.read_at !== null || Boolean(n.read),
    type: undefined,
    isPinned: false,
    isMandatory: false,
  };
}

type FilterId = 'all' | 'collaborative' | 'admin';

const FILTERS: { id: FilterId; label: string; empty: string }[] = [
  { id: 'all', label: 'Toutes', empty: 'Aucune notification pour le moment.' },
  { id: 'collaborative', label: 'Mes collègues', empty: 'Aucune notification de vos collègues.' },
  { id: 'admin', label: 'Annonces Yxoria', empty: 'Aucune annonce Yxoria.' },
];

export default function NotificationCenter() {
  const { alias } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [adminItems, setAdminItems] = useState<NotificationItem[]>([]);
  const [collabItems, setCollabItems] = useState<CollaborationNotificationItem[]>([]);
  // YP-93D : erreur partielle — chaque source est suivie séparément pour que
  // l'échec de l'une n'efface jamais l'autre.
  const [adminError, setAdminError] = useState(false);
  const [collabError, setCollabError] = useState(false);
  const [filter, setFilter] = useState<FilterId>('all');
  const [academyUrl, setAcademyUrl] = useState('https://academy.yxoria.ch');
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async () => {
    // Garde anti-concurrence : jamais deux rafraîchissements simultanés
    // (montage + interval + visibilitychange peuvent se chevaucher).
    // Un seul mécanisme centralisé : intervalle 60 s + visibilitychange + ouverture.
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      // Appels en parallèle ; chaque source est indépendante : l'échec de l'une
      // n'empêche pas l'affichage de l'autre.
      const [adminRes, collabRes, settingsRes] = await Promise.allSettled([
        notificationsApi.list(),
        notificationsApi.listCollaborative(),
        notificationsApi.getSettings(),
      ]);
      if (adminRes.status === 'fulfilled') {
        setAdminItems(adminRes.value);
        setAdminError(false);
      } else {
        setAdminError(true);
      }
      if (collabRes.status === 'fulfilled') {
        setCollabItems(collabRes.value);
        setCollabError(false);
      } else {
        setCollabError(true);
      }
      if (settingsRes.status === 'fulfilled' && settingsRes.value?.academy_url) {
        setAcademyUrl(settingsRes.value.academy_url);
      }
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

  // Retour sur l'onglet : actualisation immédiate des deux sources.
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

  // Modèle d'affichage commun + fusion. Le filtrage serveur (partages actifs,
  // classes autorisées pour l'alias) reste responsable des autorisations.
  const all = useMemo(
    () => [...adminItems.map(toDisplayAdmin), ...collabItems.map(toDisplayCollab)],
    [adminItems, collabItems],
  );

  // Compteur commun : annonces + collaboratives non lues réellement accessibles
  // (les notifications devenues inaccessibles ne sont plus renvoyées par le serveur).
  const unreadCount = all.filter((n) => !n.read).length;
  const hasUnreadAdmin = adminItems.some((n) => !n.read);

  // YP-95 : la cloche prend la couleur du type non lu le plus prioritaire.
  // Règle de priorité déterministe (documentée) :
  //   1. Important  → rouge (danger)
  //   2. Mise à jour → vert (success)
  //   3. Information / notification de collègue → couleur principale du thème
  // Une seule notification suffit à colorer ; plusieurs non lues = couleur du
  // premier type de la liste ci-dessus présent parmi elles.
  const unreadItems = all.filter((n) => !n.read);
  const bellPriority =
    unreadItems.some((n) => n.type === 'important') ? 'important'
    : unreadItems.some((n) => n.type === 'update') ? 'update'
    : unreadItems.length > 0 ? 'info'
    : null;
  const BELL_TONES = {
    important: 'border-danger-300 bg-danger-50 text-danger-700 hover:bg-danger-100 hover:border-danger-400',
    update: 'border-success-300 bg-success-50 text-success-700 hover:bg-success-100 hover:border-success-400',
    info: 'border-primary-300 bg-primary-50 text-primary-700 hover:bg-primary-100 hover:border-primary-400',
  } as const;
  const BELL_ICON_TONES = {
    important: 'text-danger-600',
    update: 'text-success-600',
    info: 'text-primary-600',
  } as const;
  const bellTone = bellPriority ? BELL_TONES[bellPriority] : null;
  const bellIconTone = bellPriority ? BELL_ICON_TONES[bellPriority] : '';

  // Ordre « Toutes » : obligatoires, épinglées, puis chronologie décroissante
  // (les collaboratives sont mélangées aux annonces normales).
  // Les filtres dédiés gardent aussi la chronologie décroissante.
  const sorted = useMemo(() => {
    const list = filter === 'all'
      ? all
      : all.filter((n) => n.category === filter);
    return [...list].sort((a, b) => {
      if (a.isMandatory !== b.isMandatory) return a.isMandatory ? -1 : 1;
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [all, filter]);

  async function handleOpen() {
    setOpen((prev) => !prev);
  }

  async function handleMarkRead(n: DisplayNotification) {
    // Mise à jour optimiste puis persistance via le bon endpoint de catégorie
    // (les alias n'ont pas de suivi persistant).
    if (n.read) return;
    const updateState = () => {
      if (n.category === 'admin') {
        setAdminItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      } else {
        setCollabItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      }
    };
    updateState();
    if (alias) return;
    try {
      if (n.category === 'admin') {
        await notificationsApi.markRead(n.id);
      } else {
        await notificationsApi.markCollaborativeRead(n.id);
      }
    } catch {
      // silencieux : l'état local suffit pour la session
    }
  }

  async function handleMarkAllRead() {
    // Les deux catégories sont traitées ; si l'une échoue, ses items restent
    // non marqués visuellement et une erreur discrète est affichée.
    setAdminItems((prev) => prev.map((x) => ({ ...x, read: true })));
    setCollabItems((prev) => prev.map((x) => ({ ...x, read: true })));
    const results = await Promise.allSettled([
      notificationsApi.markAllRead(),
      notificationsApi.markAllCollaborativeRead(),
    ]);
    const failures = results.filter((r) => r.status === 'rejected');
    if (failures.length > 0) {
      // Annulation optimiste de la catégorie en échec pour ne pas masquer l'erreur.
      if (results[0].status === 'rejected') {
        try {
          const fresh = await notificationsApi.list();
          setAdminItems(fresh);
        } catch { /* état local conservé */ }
        setAdminError(true);
      }
      if (results[1].status === 'rejected') {
        try {
          const fresh = await notificationsApi.listCollaborative();
          setCollabItems(fresh);
        } catch { /* état local conservé */ }
        setCollabError(true);
      }
    }
  }

  const activeFilter = FILTERS.find((f) => f.id === filter)!;

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={handleOpen}
        className={`relative flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium transition ${
          bellTone
            ? bellTone
            : open
            ? 'border-primary-300 bg-primary-50 text-primary-700'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700'
        }`}
        title="Notifications"
        aria-label={unreadCount > 0 ? `Notifications : ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : 'Notifications'}
      >
        <Bell className={`h-4 w-4 ${bellIconTone}`} fill={bellPriority ? 'currentColor' : 'none'} />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error-500 px-1 text-[10px] font-bold text-white"
            aria-hidden="true"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] sm:w-[24rem] max-h-[75vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl z-50 animate-slide-up">
          {/* Bloc permanent Yxoria Academy — toujours en haut, jamais masqué,
              indépendant des filtres et des notifications */}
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

          {/* Filtres : changement de filtre = simple vue locale, aucune requête,
              aucun marquage comme lu. */}
          <div className="flex gap-1 px-4 pb-2" role="tablist" aria-label="Filtrer les notifications">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`flex-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                  filter === f.id
                    ? 'border-primary-300 bg-primary-50 text-primary-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {(adminError || collabError) && (
            <div className="mx-4 mb-2 flex items-center gap-1.5 rounded-lg border border-warning-200 bg-warning-50 px-3 py-1.5 text-[11px] text-warning-700">
              <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
              {adminError && collabError
                ? 'Impossible de charger les notifications pour le moment.'
                : adminError
                ? 'Les annonces Yxoria sont momentanément indisponibles.'
                : 'Les notifications de vos collègues sont momentanément indisponibles.'}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Chargement...
            </div>
          ) : sorted.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500">{activeFilter.empty}</div>
          ) : (
            <ul className="pb-2">
              {sorted.map((n) => (
                <li key={n.key}>
                  <button
                    onClick={() => handleMarkRead(n)}
                    className={`w-full text-left px-4 py-3 border-b border-slate-50 transition hover:bg-slate-50 ${
                      !n.read ? 'bg-primary-50/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      {n.category === 'collaborative' ? <CollabBadge /> : <TypeBadge type={n.type ?? 'info'} />}
                      {n.category === 'admin' && (n.isPinned || n.isMandatory) && (
                        <Pin className={`h-3 w-3 ${n.isMandatory ? 'text-error-500' : 'text-secondary-500'}`} />
                      )}
                      {!n.read && <span className="h-2 w-2 flex-shrink-0 rounded-full bg-primary-500" aria-hidden="true" />}
                    </div>
                    <p className={`mt-1 text-sm ${n.read ? 'text-slate-600' : 'font-medium text-slate-900'}`}>
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">{n.message}</p>
                    {n.link && (
                      <a
                        href={n.link}
                        // YP-93E1 : lien interne (chemin d'application) → navigation
                        // React Router dans la même page ; lien externe (annonces)
                        // → nouvel onglet, inchangé.
                        target={n.link.startsWith('/') ? undefined : '_blank'}
                        rel={n.link.startsWith('/') ? undefined : 'noopener noreferrer'}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (n.link!.startsWith('/')) {
                            e.preventDefault();
                            handleMarkRead(n);
                            setOpen(false);
                            navigate(n.link!);
                          }
                        }}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ouvrir le lien
                      </a>
                    )}
                    <p className="mt-1.5 text-[11px] text-slate-400">{formatDateFr(n.createdAt)}</p>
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
