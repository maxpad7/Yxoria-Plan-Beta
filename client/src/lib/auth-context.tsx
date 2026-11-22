import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { AuthUser, AuthResponse, authApi, isAdmin, userAliasesApi, AliasSecurityInfo } from './api';

// YP-37 Phase 2/3 : modules et classes autorisés pour la session courante (non-null uniquement en session Alias).
export interface AliasSession {
  id: number;
  email: string;
  allowed_modules: string[] | null;
  allowed_classes?: number[] | null;
  // YP-37 Phase 6 : jeton de session (horodatage d'émission) présenté à chaque requête.
  session_token?: string;
}

export type { AliasSecurityInfo };

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  isAdmin: boolean;
  alias: AliasSession | null;
  aliasSecurity: Record<number, AliasSecurityInfo>;
  refreshAliasSecurity: () => void;
  allowedModules: string[] | null;
  canAccess: (module: string) => boolean;
  allowedClasses: number[] | null;
  canAccessClass: (classId: number | null | undefined) => boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (firstname: string, lastname: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const TOKEN_KEY = 'yxoria_token';
const USER_KEY = 'yxoria_user';
const ALIAS_KEY = 'yxoria_alias';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [alias, setAlias] = useState<AliasSession | null>(null);
  const [aliasSecurity, setAliasSecurity] = useState<Record<number, AliasSecurityInfo>>({});
  const [securityTick, setSecurityTick] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    const savedUser = localStorage.getItem(USER_KEY);
    const savedAlias = localStorage.getItem(ALIAS_KEY);

    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
      // YP-37 Phase 6 : compatibilité sessions Alias ouvertes avant cette mise à jour
      // (pas de jeton de session stocké) → on les déconnecte, le serveur les refuserait.
      if (savedAlias) {
        try {
          const parsedAlias = JSON.parse(savedAlias) as AliasSession;
          if (typeof parsedAlias.session_token !== 'string') {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
            localStorage.removeItem(ALIAS_KEY);
          } else {
            setAlias(parsedAlias);
          }
        } catch {
          localStorage.removeItem(ALIAS_KEY);
        }
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    userAliasesApi.list().then((list) => {
      if (cancelled) return;
      const next: Record<number, AliasSecurityInfo> = {};
      for (const item of list) next[item.id] = item as typeof item & AliasSecurityInfo;
      setAliasSecurity(next);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [securityTick]);

  function refreshAliasSecurity() {
    setSecurityTick((t) => t + 1);
  }

  function handleAuthSuccess(token: string, user: AuthUser, res?: AuthResponse) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    if (res?.alias) localStorage.setItem(ALIAS_KEY, JSON.stringify(res.alias));
    else localStorage.removeItem(ALIAS_KEY);
    setToken(token);
    setUser(user);
    setAlias(res?.alias ?? null);
  }

  async function login(email: string, password: string) {
    const res = await authApi.login({ email, password });
    handleAuthSuccess(res.token, res.user, res);
    // Phase 7 : retour de la réponse brute pour que l'écran de connexion
    // puisse rediriger un Alias directement vers l'Assistant de remplacement.
    return res;
  }

  async function register(firstname: string, lastname: string, email: string, password: string) {
    const res = await authApi.register({ firstname, lastname, email, password });
    handleAuthSuccess(res.token, res.user, res);
  }

  function logout() {
    authApi.logout().catch(() => {});
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(ALIAS_KEY);
    setToken(null);
    setUser(null);
    setAlias(null);
  }

  // null = session principale : accès à tout. Sinon, liste des modules autorisés.
  const allowedModules = alias ? alias.allowed_modules : null;
  const canAccess = (module: string) => allowedModules === null || allowedModules.includes(module);
  // YP-37 Phase 3 : classes autorisées (null = toutes, [] = aucune).
  const allowedClasses = alias ? (alias.allowed_classes ?? null) : null;
  const canAccessClass = (classId: number | null | undefined) => allowedClasses === null || (classId !== null && classId !== undefined && allowedClasses.includes(classId));

  return (
    <AuthContext.Provider value={{ user, token, loading, isAdmin: isAdmin(user), alias, aliasSecurity, refreshAliasSecurity, allowedModules, canAccess, allowedClasses, canAccessClass, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
