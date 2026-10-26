import { useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MailCheck, ArrowLeft } from 'lucide-react';
import { authApi } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await authApi.forgotPassword({ email });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la demande');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-primary-50/30 to-secondary-50/30 flex items-center justify-center px-4">
      <div className="w-full max-w-md animate-slide-up">
        <div className="flex flex-col items-center mb-8">
          <img src="/Yxoria_Plan.png" alt="Yxoria Plan" className="mb-5 h-24 w-auto object-contain sm:h-28" />
          <p className="text-slate-500 mt-1 font-medium">Réinitialiser votre mot de passe</p>
        </div>

        <div className="card p-8">
          {error && (
            <div className="mb-4 px-4 py-3 rounded-lg bg-danger-50 border border-danger-200 text-danger-700 text-sm font-medium">
              {error}
            </div>
          )}

          {success ? (
            <div className="text-center py-4">
              <MailCheck className="w-12 h-12 text-primary-600 mx-auto mb-4" />
              <p className="text-slate-700">
                Si un compte existe avec cet email, un lien de réinitialisation a été envoyé.
              </p>
              <Link to="/login" className="inline-flex items-center gap-2 mt-6 text-primary-600 hover:text-primary-700 font-medium">
                <ArrowLeft className="w-4 h-4" />
                Retour à la connexion
              </Link>
            </div>
          ) : (
            <>
              <p className="text-slate-600 text-sm mb-6">
                Saisissez votre adresse email. Vous recevrez un lien pour réinitialiser votre mot de passe.
              </p>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="label-base">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@exemple.fr" className="input-base input-lg pl-10" />
                  </div>
                </div>

                <button type="submit" disabled={loading} className="btn btn-md btn-primary w-full py-2.5">
                  {loading ? 'Envoi...' : 'Envoyer le lien'}
                </button>
              </form>

              <div className="mt-6 pt-4 border-t border-slate-200 text-center text-sm text-slate-600">
                <Link to="/login" className="inline-flex items-center gap-2 text-primary-600 hover:text-primary-700 font-medium">
                  <ArrowLeft className="w-4 h-4" />
                  Retour à la connexion
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
