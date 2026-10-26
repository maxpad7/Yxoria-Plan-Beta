import { LogOut, Mail, Shield, CheckCircle } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

export default function HomePage() {
  const { user, logout, isAdmin } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-primary-50/20 to-secondary-50/20">
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center justify-center">
            <img src="/Yxoria_Plan.png" alt="Yxoria Plan" className="h-12 w-auto object-contain sm:h-16" />
          </div>

          <button
            onClick={logout}
            className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-2 rounded-lg hover:bg-slate-100 transition"
          >
            <LogOut className="w-4 h-4" />
            Déconnexion
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-12 animate-slide-up">
        <div className="card p-8">
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Bienvenue, {user?.firstname} {user?.lastname}
            </h1>
            {isAdmin && (
              <span className="badge badge-accent">
                <Shield className="w-3.5 h-3.5" />
                Administrateur
              </span>
            )}
          </div>
          <p className="text-slate-500 mb-6">Vous êtes connecté à Yxoria Plan.</p>

          <div className="space-y-3">
            <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200">
              <Mail className="w-5 h-5 text-slate-400" />
              <span className="text-sm text-slate-700">{user?.email}</span>
            </div>

            <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200">
              <Shield className="w-5 h-5 text-slate-400" />
              <span className="text-sm text-slate-700">
                Rôle : <span className="font-medium">{user?.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</span>
              </span>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-success-50 border border-success-200">
                <CheckCircle className="w-5 h-5 text-success-600" />
                <span className="text-sm text-success-800">
                  Accès complet à tous les modules. Aucun abonnement requis.
                </span>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
