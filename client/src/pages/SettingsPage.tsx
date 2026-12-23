import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Shield, Download, Upload, HardDriveDownload, Clock, Trash2,
  AlertTriangle, CheckCircle, Loader2, Settings2, Calendar, FileArchive,
  Palette, SlidersHorizontal, Bell, GraduationCap, UserCog, Plus, KeyRound, Archive, Camera,
} from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { useMenuPref } from '@/lib/menu-preferences';
import { useNotesPref } from '@/lib/notes-preferences';
import { useStudentPhotoPref } from '@/lib/student-photo-preferences';
import { useUserPreferencesSync } from '@/lib/use-user-preferences-sync';
import { useReminders } from '@/lib/reminders-context';
import ConfirmDialog from '@/components/ConfirmDialog';
import NotificationsAdminTab from '@/components/NotificationsAdminTab';
import {
  backupApi,
  userBackupApi,
  userPreferencesApi,
  userAliasesApi,
  type BackupFileItem,
  type AutoBackupConfig,
  type BackupCreateResult,
  type UserAliasItem,
  type BackupSummary,
  classesApi,
} from '@/lib/api';

type Tab = 'sauvegardes' | 'auto' | 'preferences' | 'alias' | 'backup' | 'notifications';

export default function SettingsPage() {
  const { isAdmin, alias } = useAuth();
  const [tab, setTab] = useState<Tab>('sauvegardes');

  const tabs: { key: Tab; label: string; icon: React.ReactNode; adminOnly?: boolean; aliasHidden?: boolean }[] = [
    { key: 'sauvegardes', label: 'Sauvegardes', icon: <HardDriveDownload className="h-4 w-4" />, adminOnly: true },
    { key: 'auto', label: 'Sauvegarde automatique', icon: <Clock className="h-4 w-4" />, adminOnly: true },
    { key: 'preferences', label: 'Préférences', icon: <Settings2 className="h-4 w-4" /> },
    { key: 'backup', label: 'Sauvegarde', icon: <Archive className="h-4 w-4" />, aliasHidden: true },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" />, adminOnly: true },
    { key: 'alias', label: 'Comptes Alias', icon: <UserCog className="h-4 w-4" />, aliasHidden: true },
  ];

  // YP-37 Phase 2 : un compte Alias ne gère pas les Alias lui-même.
  const visibleTabs = tabs.filter((t) => (!t.adminOnly || isAdmin) && (!t.aliasHidden || !alias));

  // Non-admins land on preferences tab
  useEffect(() => {
    if (!isAdmin && tab !== 'preferences') setTab('preferences');
  }, [isAdmin, tab]);

  return (
    <AppLayout
      title="Paramètres"
      subtitle="Préférences et sauvegardes"
      actions={isAdmin ? (
        <span className="badge badge-accent">
          <Shield className="w-3.5 h-3.5" />
          Administrateur
        </span>
      ) : undefined}
    >
      <div className="flex gap-2 mb-6 border-b border-slate-200">
        {visibleTabs.map((t) => (
          <TabButton key={t.key} active={tab === t.key} onClick={() => setTab(t.key)} icon={t.icon} label={t.label} />
        ))}
      </div>

      {tab === 'sauvegardes' && isAdmin && <SauvegardesTab />}
      {tab === 'auto' && isAdmin && <AutoBackupTab />}
      {tab === 'preferences' && <PreferencesInfoTab />}
      {tab === 'backup' && <BackupTab />}
      {tab === 'notifications' && isAdmin && <NotificationsAdminTab />}
      {tab === 'alias' && <AliasTab />}
    </AppLayout>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
        active
          ? 'border-primary-600 text-primary-700'
          : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

// ─── Backup Tab (YX-BACKUP-01, phase 1 : interface seule) ────────────
function BackupTab() {
  const { user } = useAuth();
  const { serverPref, loaded, saveToServer } = useUserPreferencesSync();

  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoTime, setAutoTime] = useState('22:00');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydratation depuis le serveur une fois les préférences chargées.
  useEffect(() => {
    if (loaded && serverPref) {
      setAutoEnabled(serverPref.backup_pref?.autoEnabled ?? false);
      setAutoTime(serverPref.backup_pref?.autoTime || '22:00');
    }
  }, [loaded, serverPref]);

  async function handleSaveAuto() {
    setSaving(true);
    setSaved(false);
    try {
      // YX-BACKUP-04 : on préserve l'historique de la dernière sauvegarde automatique
      const prev = serverPref?.backup_pref;
      await saveToServer({
        backup_pref: {
          autoEnabled,
          autoTime,
          lastBackupAt: prev?.lastBackupAt ?? null,
          lastAutoBackup: prev?.lastAutoBackup ?? null,
        },
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  async function handleManualBackup() {
    setBusy(true);
    setError(null);
    try {
      const filename = await userBackupApi.export();
      setNotice(`Sauvegarde téléchargée : ${filename}`);
      setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création de la sauvegarde');
    } finally {
      setBusy(false);
    }
  }

  const lastBackupAt = serverPref?.backup_pref?.lastBackupAt ?? null;
  const lastAuto = serverPref?.backup_pref?.lastAutoBackup ?? null;

  return (
    <div className="space-y-6">
      {/* Section 1 : sauvegarde manuelle */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50">
            <Download className="h-6 w-6 text-primary-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-slate-900">Sauvegarde manuelle</h3>
            <p className="text-sm text-slate-500 mt-1">Créez une sauvegarde complète de vos données.</p>
            <button onClick={handleManualBackup} disabled={busy} className="btn btn-primary mt-4 disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
              💾 Créer une sauvegarde
            </button>
            {notice && (
              <div className="mt-3 rounded-xl bg-success-50 border border-success-200 px-4 py-2.5 text-sm text-success-700">
                {notice}
              </div>
            )}
            {error && (
              <div className="mt-3 rounded-xl bg-error-50 border border-error-200 px-4 py-2.5 text-sm text-error-700">
                {error}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section 2 : sauvegarde automatique */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary-50">
            <Clock className="h-6 w-6 text-secondary-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-slate-900">Sauvegarde automatique</h3>
            <p className="text-sm text-slate-500 mt-1">
              Planifiez une sauvegarde quotidienne à heure fixe. {user?.email ? `Compte : ${user.email}` : ''}
            </p>
            <div className="mt-4 flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEnabled}
                  onChange={(e) => setAutoEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
                />
                <span className="text-sm font-medium text-slate-700">Activer la sauvegarde automatique</span>
              </label>
              <label className="flex items-center gap-2">
                <span className="text-sm text-slate-500">Heure :</span>
                <input
                  type="time"
                  value={autoTime}
                  onChange={(e) => setAutoTime(e.target.value)}
                  disabled={!autoEnabled}
                  className="input-base w-28 disabled:opacity-50"
                />
              </label>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <button onClick={handleSaveAuto} disabled={saving} className="btn btn-md btn-primary disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {saving ? 'Enregistrement...' : 'Enregistrer'}
              </button>
              {saved && <span className="text-sm text-success-600 font-medium">Préférences enregistrées</span>}
            </div>
            {autoEnabled && lastAuto && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <span className="font-medium text-slate-700">Dernière sauvegarde automatique : </span>
                <span className="text-slate-500">Le {new Date(lastAuto.at).toLocaleString('fr-CH')}</span>
                {lastAuto.status === 'success' ? (
                  <span className="ml-2 text-success-600 font-medium">✅ Réussie</span>
                ) : (
                  <span className="ml-2 text-error-600 font-medium">❌ Échec</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section 3 : dernière sauvegarde */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100">
            <FileArchive className="h-6 w-6 text-slate-500" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-slate-900">Dernière sauvegarde</h3>
            {lastBackupAt ? (
              <p className="text-sm text-slate-500 mt-1">
                Le {new Date(lastBackupAt).toLocaleString('fr-CH')} · {lastBackupAt && <span className="badge badge-accent text-[10px] py-0.5">Automatique</span>}
              </p>
            ) : (
              <p className="text-sm text-slate-500 mt-1">Aucune sauvegarde pour le moment.</p>
            )}
          </div>
        </div>
      </div>

      <RestoreSection />
    </div>
  );
}

// ─── Restauration (YX-BACKUP-03) ─────────────────────────────────────
type RestoreStep = 'idle' | 'analyzed' | 'done';

function RestoreSection() {
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<RestoreStep>('idle');
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setSummary(null);
    setResultMsg('');
    setError(null);
    setStep('idle');
    if (selected && !selected.name.endsWith('.yxoria')) {
      setError('Veuillez sélectionner un fichier .yxoria');
    }
  }

  async function handleAnalyze() {
    if (!file) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await userBackupApi.analyze(file);
      setSummary(res.summary);
      setStep('analyzed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l\'analyse du fichier');
      setSummary(null);
      setStep('idle');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleRestore() {
    if (!file) return;
    setRestoring(true);
    setError(null);
    try {
      const res = await userBackupApi.restore(file);
      setResultMsg(res.message);
      setStep('done');
      setFile(null);
      setSummary(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la restauration');
    } finally {
      setRestoring(false);
      setConfirmOpen(false);
    }
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleString('fr-CH');
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50">
          <Upload className="h-6 w-6 text-amber-600" />
        </div>
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-slate-900">Restaurer une sauvegarde</h3>
          <p className="text-sm text-slate-500 mt-1">
            Importez un fichier .yxoria pour restaurer vos données. Une sauvegarde de sécurité est créée automatiquement avant chaque restauration.
          </p>

          <input
            type="file"
            accept=".yxoria,.json,application/json,text/plain"
            onChange={handleFileSelect}
            className="input-base mt-4 text-sm"
          />

          {file && !error && step === 'idle' && (
            <button onClick={handleAnalyze} disabled={analyzing} className="btn btn-md btn-primary mt-4 disabled:opacity-50">
              {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />}
              {analyzing ? 'Analyse...' : 'Analyser le fichier'}
            </button>
          )}

          {summary && step === 'analyzed' && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-medium text-slate-700">
                Version {summary.version} · Créée le {formatDate(summary.created_at)}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 text-sm text-slate-600">
                <span>{summary.counts.classes} classes</span>
                <span>{summary.counts.students} élèves</span>
                <span>{summary.counts.observations} observations</span>
                <span>{summary.counts.evaluations} évaluations</span>
                <span>{summary.counts.trackings} suivis</span>
                <span>{summary.counts.interviews} entretiens</span>
                {summary.counts.capability_reports > 0 && (
                  <span>{summary.counts.capability_reports} bilans de capacités</span>
                )}
              </div>
              <button onClick={() => setConfirmOpen(true)} disabled={restoring} className="btn btn-md btn-primary mt-4 disabled:opacity-50">
                {restoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {restoring ? 'Restauration...' : 'Restaurer ces données'}
              </button>
            </div>
          )}

          {resultMsg && (
            <div className="mt-3 rounded-xl bg-success-50 border border-success-200 px-4 py-2.5 text-sm text-success-700">
              {resultMsg}
            </div>
          )}
          {error && (
            <div className="mt-3 rounded-xl bg-error-50 border border-error-200 px-4 py-2.5 text-sm text-error-700">
              {error}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Restaurer la sauvegarde ?"
        message="Cette restauration remplacera les données actuelles. Voulez-vous continuer ?"
        confirmLabel="Restaurer"
        cancelLabel="Annuler"
        busy={restoring}
        onConfirm={handleRestore}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

// ─── Sauvegardes Tab ──────────────────────────────────────────────────
function SauvegardesTab() {
  const [backups, setBackups] = useState<BackupFileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [lastCreated, setLastCreated] = useState<BackupCreateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreConfirm, setRestoreConfirm] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await backupApi.list();
      setBackups(data);
    } catch {
      setError('Impossible de charger la liste des sauvegardes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  async function handleCreate() {
    setCreating(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await backupApi.create();
      setLastCreated(result);
      setSuccess(`Sauvegarde créée : ${result.filename}`);
      await reload();
    } catch {
      setError('Erreur lors de la création de la sauvegarde');
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(filename: string) {
    if (!confirm(`Supprimer la sauvegarde ${filename} ?`)) return;
    try {
      await backupApi.delete(filename);
      setBackups((prev) => prev.filter((b) => b.filename !== filename));
    } catch {
      setError('Erreur lors de la suppression');
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.zip')) {
      setError('Veuillez sélectionner un fichier ZIP');
      return;
    }
    setRestoreFile(file);
    setRestoreConfirm(true);
    setError(null);
  }

  async function handleRestore() {
    if (!restoreFile) return;
    setRestoring(true);
    setError(null);
    try {
      const base64 = await fileToBase64(restoreFile);
      const result = await backupApi.restore(base64);
      setSuccess(`Restauration réussie. ${result.message}`);
      setRestoreConfirm(false);
      setRestoreFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la restauration');
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Actions card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50">
              <Download className="h-6 w-6 text-primary-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-slate-900">Créer une sauvegarde</h3>
              <p className="text-sm text-slate-500 mt-1">
                Génère un fichier ZIP contenant l'intégralité des données.
              </p>
              <button
                onClick={handleCreate}
                disabled={creating}
                className="btn btn-primary mt-4"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {creating ? 'Création...' : 'Créer une sauvegarde'}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50">
              <Upload className="h-6 w-6 text-amber-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-slate-900">Restaurer une sauvegarde</h3>
              <p className="text-sm text-slate-500 mt-1">
                Sélectionnez un fichier ZIP pour restaurer les données.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip"
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="btn btn-secondary mt-4"
              >
                <Upload className="h-4 w-4" />
                Restaurer une sauvegarde
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="rounded-xl bg-danger-50 border border-danger-200 px-4 py-3 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-danger-600 flex-shrink-0" />
          <p className="text-sm text-danger-700">{error}</p>
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-success-50 border border-success-200 px-4 py-3 flex items-center gap-3">
          <CheckCircle className="h-5 w-5 text-success-600 flex-shrink-0" />
          <p className="text-sm text-success-700">{success}</p>
        </div>
      )}

      {/* Last created backup info */}
      {lastCreated && (
        <div className="rounded-2xl border border-primary-200 bg-primary-50/50 p-5">
          <h4 className="font-semibold text-primary-900 mb-3 flex items-center gap-2">
            <FileArchive className="h-5 w-5" />
            Dernière sauvegarde créée
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
            <Stat label="Fichier" value={lastCreated.filename} />
            <Stat label="Version" value={lastCreated.meta.version} />
            <Stat label="Utilisateurs" value={String(lastCreated.meta.counts.users)} />
            <Stat label="Classes" value={String(lastCreated.meta.counts.classes)} />
            <Stat label="Élèves" value={String(lastCreated.meta.counts.students)} />
          </div>
          <button
            onClick={() => backupApi.download(lastCreated.filename)}
            className="btn btn-sm btn-primary mt-4"
          >
            <Download className="h-3.5 w-3.5" />
            Télécharger
          </button>
        </div>
      )}

      {/* Backups list */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-900">Sauvegardes stockées sur le serveur</h3>
          <p className="text-sm text-slate-500 mt-0.5">
            Emplacement : <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">/backups/</code>
          </p>
        </div>
        {loading ? (
          <div className="px-6 py-12 text-center text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto" />
          </div>
        ) : backups.length === 0 ? (
          <div className="px-6 py-12 text-center text-slate-400">
            Aucune sauvegarde pour le moment
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {backups.map((b) => (
              <div key={b.filename} className="flex items-center justify-between px-6 py-3 hover:bg-slate-50 transition">
                <div className="flex items-center gap-3 min-w-0">
                  <FileArchive className="h-5 w-5 text-slate-400 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{b.filename}</p>
                    <p className="text-xs text-slate-400">
                      {formatBytes(b.size)} · {new Date(b.createdDate).toLocaleString('fr-CH')}
                      {b.auto && <span className="ml-2 badge badge-accent text-[10px] py-0.5">Auto</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => backupApi.download(b.filename)}
                    className="p-2 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition"
                    title="Télécharger"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(b.filename)}
                    className="p-2 rounded-lg text-slate-400 hover:text-danger-600 hover:bg-danger-50 transition"
                    title="Supprimer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restore confirmation modal */}
      {restoreConfirm && restoreFile && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => !restoring && setRestoreConfirm(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden ring-1 ring-black/5 animate-slide-up">
            <div className="px-6 py-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-danger-50">
                  <AlertTriangle className="h-5 w-5 text-danger-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Confirmer la restauration</h2>
              </div>
              <p className="text-sm text-slate-600 mb-3">
                Cette opération <strong className="text-danger-600">remplacera les données actuelles</strong> par le contenu du fichier :
              </p>
              <div className="rounded-xl bg-slate-50 px-3 py-2 mb-4">
                <p className="text-sm font-medium text-slate-700">{restoreFile.name}</p>
                <p className="text-xs text-slate-400">{formatBytes(restoreFile.size)}</p>
              </div>
              <p className="text-sm text-slate-600 mb-4">
                La structure du fichier sera vérifiée avant la restauration. Un fichier corrompu, incomplet ou incompatible sera refusé.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-slate-50/50">
              <button
                onClick={() => { setRestoreConfirm(false); setRestoreFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                disabled={restoring}
                className="btn btn-md btn-secondary"
              >
                Annuler
              </button>
              <button
                onClick={handleRestore}
                disabled={restoring}
                className="btn btn-md btn-danger"
              >
                {restoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {restoring ? 'Restauration...' : 'Restaurer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Auto Backup Tab ──────────────────────────────────────────────────
function AutoBackupTab() {
  const [config, setConfig] = useState<AutoBackupConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const c = await backupApi.getAutoConfig();
        setConfig(c);
      } catch {
        setError('Impossible de charger la configuration');
      }
    })();
  }, []);

  async function handleSave() {
    if (!config) return;
    setSaving(true);
    setError(null);
    try {
      await backupApi.setAutoConfig(config);
      setSuccess('Configuration enregistrée');
    } catch {
      setError("Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow() {
    setRunning(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await backupApi.autoRun();
      setSuccess(`Sauvegarde automatique créée : ${result.filename}`);
    } catch {
      setError('Erreur lors de la sauvegarde automatique');
    } finally {
      setRunning(false);
    }
  }

  if (!config) {
    return <div className="text-center py-12 text-slate-400"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-danger-50 border border-danger-200 px-4 py-3 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-danger-600 flex-shrink-0" />
          <p className="text-sm text-danger-700">{error}</p>
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-success-50 border border-success-200 px-4 py-3 flex items-center gap-3">
          <CheckCircle className="h-5 w-5 text-success-600 flex-shrink-0" />
          <p className="text-sm text-success-700">{success}</p>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-slate-900 mb-1">Configuration de la sauvegarde automatique</h3>
        <p className="text-sm text-slate-500 mb-6">
          Les sauvegardes automatiques sont stockées sur le serveur dans <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">/backups/</code>. Les plus anciennes sont supprimées automatiquement.
        </p>

        <div className="space-y-5">
          {/* Frequency */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Fréquence</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { value: 'disabled', label: 'Désactivée' },
                { value: 'daily', label: 'Quotidienne' },
                { value: 'weekly', label: 'Hebdomadaire' },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setConfig({
                    ...config,
                    frequency: opt.value,
                    enabled: opt.value !== 'disabled',
                  })}
                  className={`rounded-xl border px-4 py-3 text-sm font-medium transition ${
                    config.frequency === opt.value
                      ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-200'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Time */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Heure</label>
            <input
              type="time"
              value={config.time}
              onChange={(e) => setConfig({ ...config, time: e.target.value })}
              disabled={config.frequency === 'disabled'}
              className="input-base w-32"
            />
            <p className="text-xs text-slate-400 mt-1">Par défaut : 22h00</p>
          </div>

          {/* Max keep */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Conservation maximum</label>
            <input
              type="number"
              min={1}
              max={100}
              value={config.maxKeep}
              onChange={(e) => setConfig({ ...config, maxKeep: parseInt(e.target.value) || 30 })}
              className="input-base w-32"
            />
            <p className="text-xs text-slate-400 mt-1">30 sauvegardes maximum par défaut</p>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button onClick={handleSave} disabled={saving} className="btn btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
            <button onClick={handleRunNow} disabled={running} className="btn btn-secondary">
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calendar className="h-4 w-4" />}
              {running ? 'Création...' : 'Lancer maintenant'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Preferences Info Tab ─────────────────────────────────────────────
function PreferencesInfoTab() {
  const { themeId, themes, setThemeId } = useTheme();
  const { pref, reset: resetMenu } = useMenuPref();
  const { pref: notesPref, setShowDetailedAverages, setShowOverallAverage } = useNotesPref();
  const { pref: photoPref, setShowPhotos } = useStudentPhotoPref();
  const { soundEnabled, repeatCount, toggleSound, setRepeatCount } = useReminders();
  const [isSpecialist, setIsSpecialist] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await userPreferencesApi.get();
        setIsSpecialist(data.is_specialist === true);
      } catch {
        setIsSpecialist(false);
      }
    })();
  }, []);

  async function handleSpecialistToggle(value: boolean) {
    const previous = isSpecialist;
    setIsSpecialist(value);
    try {
      await userPreferencesApi.update({ is_specialist: value });
    } catch {
      setIsSpecialist(previous);
    }
  }

  return (
    <div className="space-y-6">
      {/* Theme */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <Palette className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Thème de couleur</h3>
            <p className="text-sm text-slate-500">La couleur de l'interface, synchronisée avec votre compte</p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {themes.map((t) => (
            <button
              key={t.id}
              onClick={() => setThemeId(t.id as never)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                themeId === t.id
                  ? 'bg-primary-50 text-primary-700 ring-1 ring-primary-200'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span
                className="h-5 w-5 rounded-full flex-shrink-0 ring-2 ring-white shadow-sm"
                style={{ background: `linear-gradient(135deg, ${t.primary[600]}, ${t.secondary[500]})` }}
              />
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Menu */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <SlidersHorizontal className="h-5 w-5 text-primary-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-slate-900">Personnalisation du menu</h3>
            <p className="text-sm text-slate-500">Ordre des onglets et onglets masqués</p>
          </div>
        </div>
        <div className="space-y-1 text-sm">
          <div className="flex items-center justify-between py-1.5">
            <span className="text-slate-600">Onglets visibles</span>
            <span className="font-medium text-slate-900">{pref.order.length - pref.hidden.length} / {pref.order.length}</span>
          </div>
          <div className="flex items-center justify-between py-1.5">
            <span className="text-slate-600">Onglets masqués</span>
            <span className="font-medium text-slate-900">{pref.hidden.length}</span>
          </div>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          Utilisez le bouton « Menu » dans la barre supérieure pour réorganiser les onglets.
        </p>
      </div>

      {/* Notes preferences */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <Shield className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Préférences Évaluations</h3>
            <p className="text-sm text-slate-500">Affichage des moyennes</p>
          </div>
        </div>
        <div className="space-y-3">
          <ToggleRow
            label="Moyennes détaillées"
            desc="Afficher les moyennes par discipline au centième"
            checked={notesPref.showDetailedAverages}
            onChange={setShowDetailedAverages}
          />
          <ToggleRow
            label="Moyenne générale"
            desc="Afficher la moyenne générale de l'élève"
            checked={notesPref.showOverallAverage}
            onChange={setShowOverallAverage}
          />
        </div>
      </div>

      {/* Photos des élèves (YP-56) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <Camera className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Affichage des photos des élèves</h3>
            <p className="text-sm text-slate-500">Initiales ou photo dans les modules</p>
          </div>
        </div>
        <div className="space-y-3">
          <ToggleRow
            label="Afficher les photos des élèves"
            desc="Afficher la photo de l'élève (si disponible) dans les absences, observations, suivis, évaluations, entretiens et plans de classe. Sinon, seules les initiales sont affichées."
            checked={photoPref.showPhotos}
            onChange={setShowPhotos}
          />
        </div>
      </div>

      {/* Reminders preferences */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <Bell className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Rappels</h3>
            <p className="text-sm text-slate-500">Paramètres audio</p>
          </div>
        </div>
        <div className="space-y-3">
          <ToggleRow
            label="Son activé"
            desc="Jouer un son à l'heure du rappel"
            checked={soundEnabled}
            onChange={toggleSound}
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Nombre de répétitions</label>
            <div className="flex gap-2">
              {[1, 2, 3, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setRepeatCount(n as never)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    repeatCount === n
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {n}×
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Mode spécialisé */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <GraduationCap className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Mode Enseignant spécialisé / Intervenant</h3>
            <p className="text-sm text-slate-500">Fonctionnalités supplémentaires pour les spécialistes et intervenants</p>
          </div>
        </div>
        {isSpecialist === null ? (
          <div className="py-2 text-slate-400 text-sm">Chargement...</div>
        ) : (
          <ToggleRow
            label="Enseignant spécialisé / intervenant"
            desc="Activer ce mode si vous êtes enseignant spécialisé ou intervenant. De nouvelles fonctionnalités seront disponibles prochainement."
            checked={isSpecialist}
            onChange={handleSpecialistToggle}
          />
        )}
      </div>

      {/* Sync info */}
      <div className="rounded-xl bg-primary-50 border border-primary-200 px-4 py-3">
        <p className="text-sm text-primary-800">
          Toutes vos préférences sont enregistrées sur votre compte. Vous les retrouvez en vous connectant depuis n'importe quel ordinateur.
        </p>
      </div>
    </div>
  );
}

// ─── Comptes Alias Tab (YP-37 Phase 1 + Phase 2) ─────────────────────

// Modules partageables à un Alias (clé interne ↔ libellé affiché).
const ALIAS_MODULE_OPTIONS: { key: string; label: string }[] = [
  { key: 'schedules', label: 'Horaire' },
  { key: 'journal', label: 'Journal de classe' },
  { key: 'students', label: 'Élèves' },
  { key: 'student-contacts', label: 'Numéros des parents' },
  { key: 'devoirs', label: 'Devoirs' },
  { key: 'absences', label: 'Absences' },
  { key: 'notes', label: 'Évaluations' },
  { key: 'observations', label: 'Observations' },
  { key: 'suivi', label: 'Suivis' },
  { key: 'entretien', label: 'Entretiens' },
  { key: 'carnet', label: 'Carnet' },
  { key: 'plans', label: 'Plans de classe' },
];

function ModuleChecklist({ selected, onToggle }: { selected: string[]; onToggle: (key: string) => void }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {ALIAS_MODULE_OPTIONS.map((m) => {
        const checked = selected.includes(m.key);
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => onToggle(m.key)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
              checked
                ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-200'
                : 'border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            <span className={`flex h-4 w-4 items-center justify-center rounded border flex-shrink-0 ${checked ? 'bg-primary-600 border-primary-600' : 'bg-white border-slate-300'}`}>
              {checked && <CheckCircle className="h-3 w-3 text-white" />}
            </span>
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

// YP-37 Phase 3 : cases à cocher des classes accessibles (identifiants numériques).
function ClassChecklist({ classes, selected, onToggle }: { classes: { id: number; name: string }[]; selected: number[]; onToggle: (id: number) => void }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {classes.map((c) => {
        const checked = selected.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onToggle(c.id)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition ${
              checked
                ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-200'
                : 'border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            <span className={`flex h-4 w-4 items-center justify-center rounded border flex-shrink-0 ${checked ? 'bg-primary-600 border-primary-600' : 'bg-white border-slate-300'}`}>
              {checked && <CheckCircle className="h-3 w-3 text-white" />}
            </span>
            {c.name}
          </button>
        );
      })}
    </div>
  );
}

function AliasTab() {
  const { aliasSecurity, refreshAliasSecurity } = useAuth();
  // Règles finales : le propriétaire connecté n'est jamais un Alias (l'onglet n'est visible que du compte principal).
  function effectiveKind(a: { alias_kind?: 'permanent' | 'temporary' | null }): 'permanent' | 'temporary' {
    return a.alias_kind === 'temporary' ? 'temporary' : 'permanent';
  }
  const [aliases, setAliases] = useState<(UserAliasItem & { allowed_modules?: string[] | null; allowed_classes?: number[] | null })[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newModules, setNewModules] = useState<string[]>([]);
  const [newClasses, setNewClasses] = useState<number[]>([]);
  const [editingModules, setEditingModules] = useState<number | null>(null);
  const [editModules, setEditModules] = useState<string[]>([]);
  const [editingClasses, setEditingClasses] = useState<number | null>(null);
  const [editClasses, setEditClasses] = useState<number[]>([]);
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [aliasToDelete, setAliasToDelete] = useState<UserAliasItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [history, setHistory] = useState<{ id: number; alias_id: number; alias_email: string; success: boolean; created_at: string }[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // YP-37 Phase 6 : renouvellement du mot de passe d'un Alias.
  const [pwEditing, setPwEditing] = useState<number | null>(null);
  const [pwValue, setPwValue] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  // Règles finales : type d'Alias, lecture seule (temporaire), date de fin (temporaire).
  const [newKind, setNewKind] = useState<'permanent' | 'temporary'>('permanent');
  const [newReadOnly, setNewReadOnly] = useState(true);
  const [newExpiresAt, setNewExpiresAt] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await userAliasesApi.list();
      setAliases(data);
    } catch {
      setError('Impossible de charger la liste des Alias');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // YP-96 : les classes du propriétaire doivent être chargées pour que la
  // section « Classes accessibles » du formulaire s'affiche. Sans ce
  // chargement, la section restait masquée et l'Alias était créé sans
  // aucune classe autorisée (modules vides).
  useEffect(() => {
    let cancelled = false;
    classesApi.list()
      .then((data) => { if (!cancelled) setClasses(data.filter((c) => !('shared' in c && c.shared)).map((c) => ({ id: c.id, name: c.name }))); })
      .catch(() => { /* la section reste masquée, comportement antérieur */ });
    return () => { cancelled = true; };
  }, []);

  // Date de fin max (30 jours) pour le sélecteur du formulaire.
  function maxExpiry(): string {
    const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }

  async function handleCreate() {
    setCreating(true);
    setError(null);
    setSuccess(null);
    try {
      await userAliasesApi.create({
        email: email.trim(), password, allowed_modules: newModules, allowed_classes: newClasses,
        alias_kind: newKind, read_only: newKind === 'permanent' ? true : newReadOnly,
        ...(newKind === 'temporary' ? { expires_at: newExpiresAt } : {}),
      });
      setEmail('');
      setPassword('');
      setNewModules([]);
      setNewClasses([]);
      setNewKind('permanent');
      setNewReadOnly(true);
      setNewExpiresAt('');
      setSuccess('Alias créé. Il peut maintenant se connecter.');
      await reload();
      refreshAliasSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création de l’Alias');
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveModules(a: UserAliasItem & { allowed_modules?: string[] | null; allowed_classes?: number[] | null }) {
    setError(null);
    setSuccess(null);
    try {
      await userAliasesApi.update(a.id, { allowed_modules: editModules, allowed_classes: editClasses });
      setEditingModules(null);
      setSuccess('Accès de l’Alias mis à jour. Ils s’appliquent à sa prochaine connexion.');
      await reload();
    } catch {
      setError('Erreur lors de la mise à jour des accès');
    }
  }

  function toggleHistory() {
    if (!historyOpen) {
      setHistoryLoading(true);
      userAliasesApi.loginHistory()
        .then(setHistory)
        .catch(() => setError('Impossible de charger l’historique des connexions'))
        .finally(() => setHistoryLoading(false));
    }
    setHistoryOpen(!historyOpen);
  }

  async function handleToggle(alias: UserAliasItem) {
    setError(null);
    setSuccess(null);
    // Règles finales : réactiver un temporaire expiré exige une nouvelle période.
    if (!alias.is_active && effectiveKind(alias) === 'temporary') {
      const input = window.prompt('Nouvelle date de fin pour cet Alias temporaire (30 jours maximum) :', maxExpiry());
      if (!input) return;
      try {
        await userAliasesApi.update(alias.id, { is_active: true, expires_at: input });
        setSuccess(`Alias ${alias.email} réactivé jusqu’au ${input}.`);
        await reload();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur lors de la réactivation');
      }
      return;
    }
    try {
      await userAliasesApi.update(alias.id, { is_active: !alias.is_active });
      setSuccess(alias.is_active
        ? `Alias ${alias.email} suspendu. Ses sessions ouvertes sont déconnectées immédiatement.`
        : `Alias ${alias.email} réactivé. Il peut se connecter à nouveau.`);
      await reload();
    } catch {
      setError('Erreur lors de la modification de l’Alias');
    }
  }

  // YP-37 Phase 6 : génération d'un mot de passe lisible mais aléatoire (sans caractères ambigus).
  function randomPassword(): string {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const arr = new Uint32Array(10);
    crypto.getRandomValues(arr);
    let out = '';
    for (let i = 0; i < arr.length; i++) out += chars[arr[i] % chars.length];
    return out;
  }

  async function handlePassword(a: UserAliasItem) {
    setPwBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await userAliasesApi.update(a.id, { password: pwValue });
      setPwEditing(null);
      setPwValue('');
      setSuccess(`Mot de passe de l’Alias ${a.email} renouvelé. Ses sessions ouvertes ont été déconnectées ; l’ancien accès ne fonctionne plus.`);
      await reload();
      refreshAliasSecurity();
    } catch {
      setError('Erreur lors du renouvellement du mot de passe');
    } finally {
      setPwBusy(false);
    }
  }

  async function handleDelete(alias: UserAliasItem) {
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      await userAliasesApi.delete(alias.id);
      setAliasToDelete(null);
      setSuccess('Alias supprimé.');
      await reload();
    } catch {
      setError('Erreur lors de la suppression de l’Alias');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-danger-50 border border-danger-200 px-4 py-3 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-danger-600 flex-shrink-0" />
          <p className="text-sm text-danger-700">{error}</p>
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-success-50 border border-success-200 px-4 py-3 flex items-center gap-3">
          <CheckCircle className="h-5 w-5 text-success-600 flex-shrink-0" />
          <p className="text-sm text-success-700">{success}</p>
        </div>
      )}

      {/* Create */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <Plus className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Créer un compte Alias</h3>
            <p className="text-sm text-slate-500">
              Maximum 2 Alias : 1 permanent (lecture seule, pour la direction ou un collègue de duo) et 1 temporaire (jusqu’à 30 jours, pour un remplaçant ou un stagiaire).
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Identifiant (email)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alias@exemple.ch"
              className="input-base w-full"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mot de passe</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="6 caractères minimum"
              className="input-base w-full"
            />
          </div>
        </div>
        <div className="mt-4">
          <label className="block text-sm font-medium text-slate-700 mb-2">Type d’Alias</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => setNewKind('permanent')}
              className={`flex-1 rounded-xl border px-4 py-3 text-left transition ${newKind === 'permanent' ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-200' : 'border-slate-200 hover:border-slate-300'}`}
            >
              <span className="block text-sm font-medium text-slate-900">Permanent</span>
              <span className="block text-xs text-slate-500">Lecture seule, sans date de fin. Pour la direction, un collègue de duo, un responsable.</span>
            </button>
            <button
              type="button"
              onClick={() => setNewKind('temporary')}
              className={`flex-1 rounded-xl border px-4 py-3 text-left transition ${newKind === 'temporary' ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-200' : 'border-slate-200 hover:border-slate-300'}`}
            >
              <span className="block text-sm font-medium text-slate-900">Temporaire</span>
              <span className="block text-xs text-slate-500">30 jours maximum, désactivé automatiquement à l’échéance. Pour un remplaçant ou un stagiaire.</span>
            </button>
          </div>
        </div>
        {newKind === 'temporary' && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date de fin (30 jours maximum)</label>
              <input
                type="date"
                value={newExpiresAt}
                min={new Date().toISOString().slice(0, 10)}
                max={maxExpiry()}
                onChange={(e) => setNewExpiresAt(e.target.value)}
                className="input-base w-full"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={newReadOnly} onChange={(e) => setNewReadOnly(e.target.checked)} className="h-4 w-4" />
                Lecture seule (aucune modification possible)
              </label>
            </div>
          </div>
        )}
        <div className="mt-4">
          <label className="block text-sm font-medium text-slate-700 mb-2">Modules accessibles</label>
          <p className="text-xs text-slate-400 mb-2">Sans aucune case cochée, l’Alias ne voit que le tableau de bord.</p>
          <ModuleChecklist selected={newModules} onToggle={(k) => setNewModules((prev) => prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k])} />
        </div>
        {classes.length > 0 && (
          <div className="mt-4">
            <label className="block text-sm font-medium text-slate-700 mb-2">Classes accessibles</label>
            <p className="text-xs text-slate-400 mb-2">Sans aucune case cochée, l’Alias ne voit aucune classe. Les données des autres modules sont filtrées en conséquence.</p>
            <ClassChecklist classes={classes} selected={newClasses} onToggle={(id) => setNewClasses((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])} />
          </div>
        )}
        <button
          onClick={handleCreate}
          disabled={creating || !email.trim() || password.length < 6 || (newKind === 'temporary' && !newExpiresAt)}
          className="btn btn-primary mt-4"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCog className="h-4 w-4" />}
          {creating ? 'Création...' : 'Créer l’Alias'}
        </button>
      </div>

      {/* List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-900">Vos comptes Alias</h3>
          <p className="text-sm text-slate-500 mt-0.5">Un Alias inactif ne peut plus se connecter.</p>
        </div>
        {loading ? (
          <div className="px-6 py-12 text-center text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto" />
          </div>
        ) : aliases.length === 0 ? (
          <div className="px-6 py-12 text-center text-slate-400">
            Aucun Alias pour le moment
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {aliases.map((a) => {
              const isEditing = editingModules === a.id;
              const modules = a.allowed_modules ?? null;
              const aliasClasses = a.allowed_classes ?? null;
              const sec = aliasSecurity[a.id];
              const kind = effectiveKind(a);
              const expired = kind === 'temporary' && a.expires_at ? new Date(a.expires_at).getTime() <= Date.now() : false;
              return (
                <div key={a.id} className="px-6 py-4 hover:bg-slate-50 transition">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-xl flex-shrink-0 ${a.is_active ? 'bg-success-50' : 'bg-danger-50'}`}>
                        <span className={`h-2.5 w-2.5 rounded-full ${a.is_active ? 'bg-success-500' : 'bg-danger-500'}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{a.email}</p>
                        <p className="text-xs text-slate-400">
                          <span className={sec?.status === 'locked' ? 'text-warning-600 font-medium' : a.is_active ? 'text-success-600 font-medium' : 'text-danger-600 font-medium'}>
                            {sec?.status === 'locked' ? '● Bloqué' : a.is_active ? '● Actif' : '● Suspendu'}
                          </span>
                          {' · '}
                          {modules === null ? 'Tous les modules (Phase 1)' : modules.length === 0 ? 'Aucun module' : `${modules.length} module(s)`}
                          {' · '}
                          {aliasClasses === null ? 'Toutes les classes' : aliasClasses.length === 0 ? 'Aucune classe' : `${aliasClasses.length} classe(s)`}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {kind === 'permanent' ? 'Permanent · lecture seule' : `Temporaire · ${a.read_only ? 'lecture seule' : 'modifiable'}${a.expires_at ? ` · jusqu’au ${new Date(a.expires_at).toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' })}` : ''}`}
                          {expired ? ' · expiré' : ''}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {sec?.last_login_at
                            ? `Dernière connexion : ${new Date(sec.last_login_at).toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit' })} à ${new Date(sec.last_login_at).toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit' })}`
                            : 'Aucune connexion enregistrée'}
                          {sec && sec.recent_failures > 0 ? ` · ${sec.recent_failures} échec(s) récent(s)` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => { setPwEditing(pwEditing === a.id ? null : a.id); setPwValue(''); }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition"
                      >
                        {pwEditing === a.id ? 'Annuler' : 'Mot de passe'}
                      </button>
                      <button
                        onClick={() => { setEditingModules(isEditing ? null : a.id); setEditModules(modules ?? []); setEditClasses(aliasClasses ?? []); }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition"
                      >
                        {isEditing ? 'Annuler' : 'Accès'}
                      </button>
                      <button
                        onClick={() => handleToggle(a)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${a.is_active ? 'bg-danger-50 text-danger-700 hover:bg-danger-100' : 'bg-success-50 text-success-700 hover:bg-success-100'}`}
                      >
                        {a.is_active ? 'Suspendre' : expired ? 'Réactiver…' : 'Réactiver'}
                      </button>
                      <button
                        onClick={() => setAliasToDelete(a)}
                        className="p-2 rounded-lg text-slate-400 hover:text-danger-600 hover:bg-danger-50 transition"
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {pwEditing === a.id && (
                    <div className="mt-4 rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500 mb-2">
                        Nouveau mot de passe (6 caractères minimum). Toutes les sessions ouvertes de cet Alias seront déconnectées immédiatement.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={pwValue}
                          onChange={(e) => setPwValue(e.target.value)}
                          placeholder="Nouveau mot de passe"
                          className="input-base flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => setPwValue(randomPassword())}
                          className="px-3 py-2 rounded-lg text-sm font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                        >
                          Générer
                        </button>
                        <button
                          onClick={() => handlePassword(a)}
                          disabled={pwBusy || pwValue.length < 6}
                          className="btn btn-sm btn-primary"
                        >
                          {pwBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                          Renouveler
                        </button>
                      </div>
                    </div>
                  )}
                  {isEditing && (
                    <div className="mt-4 rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-400 mb-2">Cochez les modules accessibles à cet Alias :</p>
                      <ModuleChecklist selected={editModules} onToggle={(k) => setEditModules((prev) => prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k])} />
                      {classes.length > 0 && (
                        <>
                          <p className="text-xs text-slate-400 mb-2 mt-4">Cochez les classes accessibles à cet Alias :</p>
                          <ClassChecklist classes={classes} selected={editClasses} onToggle={(id) => setEditClasses((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])} />
                        </>
                      )}
                      <button onClick={() => handleSaveModules(a)} className="btn btn-sm btn-primary mt-3">
                        <CheckCircle className="h-3.5 w-3.5" />
                        Enregistrer les accès
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl bg-primary-50 border border-primary-200 px-4 py-3">
        <p className="text-sm text-primary-800 flex items-start gap-2">
          <KeyRound className="h-4 w-4 mt-0.5 flex-shrink-0" />
          L’Alias utilise le même compte que vous : il voit vos classes, votre journal et vos documents, et agit en votre nom.
        </p>
      </div>

      {/* Historique des connexions (YP-37 Phase 5) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <button
          onClick={toggleHistory}
          className="w-full flex items-center justify-between px-6 py-4 hover:bg-slate-50 transition text-left"
        >
          <div>
            <h3 className="font-semibold text-slate-900">Historique</h3>
            <p className="text-sm text-slate-500 mt-0.5">Connexions de vos Alias, de la plus récente à la plus ancienne.</p>
          </div>
          {historyLoading
            ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
            : <span className="text-xs font-medium text-primary-600">{historyOpen ? 'Masquer' : 'Afficher'}</span>}
        </button>
        {historyOpen && (
          <div className="border-t border-slate-100">
            {history.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm text-slate-400">Aucune connexion enregistrée pour le moment</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {history.map((h) => (
                  <li key={h.id} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium sm:w-28 flex-shrink-0 ${h.success ? 'text-success-600' : 'text-danger-600'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${h.success ? 'bg-success-500' : 'bg-danger-500'}`} />
                      {h.success ? 'Succès' : 'Échec'}
                    </span>
                    <span className="text-sm text-slate-900 font-medium truncate sm:w-64">{h.alias_email}</span>
                    <span className="text-sm text-slate-500 sm:ml-auto whitespace-nowrap">
                      {new Date(h.created_at).toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      {' à '}
                      {new Date(h.created_at).toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={aliasToDelete !== null}
        title="Supprimer l’Alias"
        message={`Supprimer définitivement l’Alias ${aliasToDelete?.email ?? ''} ? Il ne pourra plus se connecter et cette action est irréversible. Vos données ne sont pas affectées.`}
        confirmLabel="Supprimer définitivement"
        busy={deleting}
        onConfirm={() => { if (aliasToDelete) handleDelete(aliasToDelete); }}
        onCancel={() => setAliasToDelete(null)}
      />
    </div>
  );
}

function ToggleRow({ label, desc, checked, onChange }: { label: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <div>
        <p className="text-sm font-medium text-slate-900">{label}</p>
        <p className="text-xs text-slate-500">{desc}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
          checked ? 'bg-primary-600' : 'bg-slate-300'
        }`}
      >
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-400 uppercase tracking-wide">{label}</p>
      <p className="text-sm font-medium text-slate-900 truncate">{value}</p>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
