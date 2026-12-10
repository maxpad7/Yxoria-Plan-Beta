import { ReactNode, useState, useEffect, useRef } from 'react';
import {
  GraduationCap, LogOut, Shield, LayoutDashboard, BookOpen, Users,
  LayoutGrid, Calendar, Notebook, ChevronDown, Plus, Pencil, Trash2, Star,
  ClipboardList, CalendarX, BookCheck, ClipboardCheck, CalendarOff, Share2, BookHeart, Handshake,
  ClipboardPaste, CalendarClock,
  Palette, Check, SlidersHorizontal, Settings,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import { schoolYearsApi, type SchoolYearItem } from '@/lib/api';
import { useTheme } from '@/lib/theme-context';
import type { ThemeId } from '@/lib/theme-definitions';
import { useMenuPref, type MenuKey, DEFAULT_ORDER } from '@/lib/menu-preferences';
import MenuEditor from '@/components/MenuEditor';
import NotificationCenter from '@/components/NotificationCenter';

interface AppLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

type NavEntry = { to: string; label: string; icon: typeof LayoutDashboard; key?: MenuKey };

const navItems: NavEntry[] = [
  { to: '/', label: 'Tableau de bord', icon: LayoutDashboard },
  { to: '/classes', label: 'Classes', icon: BookOpen, key: 'classes' },
  { to: '/plans', label: 'Plans de classe', icon: LayoutGrid, key: 'plans' },
  { to: '/students', label: 'Élèves', icon: Users, key: 'students' },
  { to: '/schedules', label: 'Horaires', icon: Calendar, key: 'schedules' },
  { to: '/exceptions', label: "Exceptions d'horaires", icon: CalendarOff, key: 'exceptions' },
  { to: '/journal', label: 'Journal de classe', icon: Notebook, key: 'journal' },
  { to: '/observations', label: 'Observations', icon: ClipboardList, key: 'observations' },
  { to: '/absences', label: 'Absences', icon: CalendarX, key: 'absences' },
  { to: '/devoirs', label: 'Devoirs', icon: BookCheck, key: 'devoirs' },
  { to: '/suivi', label: 'Suivis', icon: ClipboardCheck, key: 'suivi' },
  { to: '/notes', label: 'Évaluations', icon: GraduationCap, key: 'notes' },
  { to: '/carnet', label: 'Carnet', icon: BookHeart, key: 'carnet' },
  { to: '/entretien', label: 'Entretien', icon: Handshake, key: 'entretien' },
  { to: '/partages', label: 'Partages', icon: Share2, key: 'partages' },
  { to: '/assistant', label: 'Assistant', icon: ClipboardPaste, key: undefined },
  { to: '/preparer-remplacement', label: 'Préparer un remplacement', icon: CalendarClock, key: undefined },
  { to: '/parametres', label: 'Paramètres', icon: Settings, key: undefined },
];

function entryByKey(key: MenuKey): NavEntry | undefined {
  return navItems.find((n) => n.key === key);
}


export default function AppLayout({ children, title, subtitle, actions }: AppLayoutProps) {
  const { logout, isAdmin, alias, canAccess } = useAuth();
  const location = useLocation();
  const { schoolYears, activeYear, activeYearId, loading: yearsLoading, setActiveYearId, refresh } = useSchoolYear();
  const [yearDropdownOpen, setYearDropdownOpen] = useState(false);
  const [creatingYear, setCreatingYear] = useState(false);
  const [editingYear, setEditingYear] = useState<SchoolYearItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SchoolYearItem | null>(null);
  const [newYearName, setNewYearName] = useState('');
  const [newYearStart, setNewYearStart] = useState('');
  const [newYearEnd, setNewYearEnd] = useState('');
  const [editName, setEditName] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { themeId, themes, setThemeId } = useTheme();
  const [themeDropdownOpen, setThemeDropdownOpen] = useState(false);
  const themeDropdownRef = useRef<HTMLDivElement>(null);
  const { visibleOrder } = useMenuPref();
  const [showMenuEditor, setShowMenuEditor] = useState(false);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setYearDropdownOpen(false);
        setCreatingYear(false);
        setEditingYear(null);
      }
      if (themeDropdownRef.current && !themeDropdownRef.current.contains(e.target as Node)) {
        setThemeDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleCreateYear() {
    if (!newYearName.trim() || !newYearStart || !newYearEnd) return;
    try {
      const created = await schoolYearsApi.create({
        name: newYearName.trim(),
        start_date: newYearStart,
        end_date: newYearEnd,
        is_active: true,
        is_primary: schoolYears.length === 0,
      });
      await refresh();
      setActiveYearId(created.id);
      setCreatingYear(false);
      setNewYearName('');
      setNewYearStart('');
      setNewYearEnd('');
    } catch { /* ignore */ }
  }

  async function handleSelectYear(id: number) {
    setActiveYearId(id);
    setYearDropdownOpen(false);
  }

  function startEditYear(year: SchoolYearItem) {
    setEditingYear(year);
    setEditName(year.name);
    setEditStart(year.start_date);
    setEditEnd(year.end_date);
  }

  async function handleSaveEdit() {
    if (!editingYear || !editName.trim() || !editStart || !editEnd) return;
    try {
      await schoolYearsApi.update(editingYear.id, { name: editName.trim(), start_date: editStart, end_date: editEnd });
      await refresh();
      setEditingYear(null);
    } catch { /* ignore */ }
  }

  async function handleSetPrimary(year: SchoolYearItem) {
    try {
      await schoolYearsApi.update(year.id, { is_primary: true, is_active: true });
      await refresh();
      setActiveYearId(year.id);
    } catch { /* ignore */ }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    try {
      await schoolYearsApi.delete(deleteTarget.id);
      await refresh();
      setDeleteTarget(null);
    } catch { /* ignore */ }
  }

  return (
    <div className="min-h-screen">
      {/* Bold gradient top bar */}
      <div className="h-1.5 bg-gradient-to-r from-primary-600 via-secondary-500 to-accent-500 flex-shrink-0" />

      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-slate-200/60 shadow-sm">
        {/* Top row: logo + user controls */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center justify-center flex-shrink-0">
            <img src="/Yxoria_Plan.png" alt="Yxoria Plan" className="h-12 w-auto object-contain sm:h-16" />
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setYearDropdownOpen(!yearDropdownOpen)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700"
              >
                <Calendar className="h-4 w-4 text-primary-500" />
                {activeYear ? (
                  <span className="flex items-center gap-1">
                    {activeYear.name}
                    {activeYear.is_primary && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
                  </span>
                ) : 'Année scolaire'}
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              {yearDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200/80 bg-white shadow-xl z-20 overflow-hidden animate-fade-in">
                  {editingYear ? (
                    <div className="p-4 space-y-3">
                      <div className="text-xs font-semibold text-slate-500 px-1 uppercase tracking-wide">Modifier l'année scolaire</div>
                      <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Ex: 2026-2027" className="input-base" />
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs text-slate-500 font-medium mb-1 block">Début</label>
                          <input type="date" value={editStart} onChange={(e) => setEditStart(e.target.value)} className="input-base w-full" />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 font-medium mb-1 block">Fin</label>
                          <input type="date" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} className="input-base w-full" />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setEditingYear(null)} className="btn btn-sm btn-secondary">Annuler</button>
                        <button onClick={handleSaveEdit} className="btn btn-sm btn-primary">Enregistrer</button>
                      </div>
                    </div>
                  ) : creatingYear ? (
                    <div className="p-4 space-y-3">
                      <div className="text-xs font-semibold text-slate-500 px-1 uppercase tracking-wide">Nouvelle année scolaire</div>
                      <div>
                        <label className="text-xs text-slate-500 font-medium mb-1 block">Nom</label>
                        <input type="text" value={newYearName} onChange={(e) => setNewYearName(e.target.value)} placeholder="Ex: 2026-2027" className="input-base w-full" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs text-slate-500 font-medium mb-1 block">Début</label>
                          <input type="date" value={newYearStart} onChange={(e) => setNewYearStart(e.target.value)} className="input-base w-full" />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 font-medium mb-1 block">Fin</label>
                          <input type="date" value={newYearEnd} onChange={(e) => setNewYearEnd(e.target.value)} className="input-base w-full" />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setCreatingYear(false)} className="btn btn-sm btn-secondary">Annuler</button>
                        <button onClick={handleCreateYear} className="btn btn-sm btn-primary">Créer</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="max-h-72 overflow-y-auto py-1">
                        {schoolYears.length === 0 && (
                          <div className="px-4 py-3 text-sm text-slate-400">Aucune année scolaire</div>
                        )}
                        {schoolYears.map((year) => (
                          <div
                            key={year.id}
                            className={`group flex items-center justify-between px-2 py-1.5 transition hover:bg-slate-50 ${
                              activeYearId === year.id ? 'bg-primary-50' : ''
                            }`}
                          >
                            <button
                              onClick={() => handleSelectYear(year.id)}
                              className={`flex items-center gap-1.5 flex-1 text-sm text-left ${
                                activeYearId === year.id ? 'text-primary-700 font-medium' : 'text-slate-700'
                              }`}
                            >
                              {year.name}
                              {year.is_primary && <Star className="h-3 w-3 fill-amber-400 text-amber-400 flex-shrink-0" />}
                            </button>
                            <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition">
                              <button onClick={(e) => { e.stopPropagation(); startEditYear(year); }} className="p-1 rounded text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition" title="Modifier">
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleSetPrimary(year); }} className={`p-1 rounded transition ${year.is_primary ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500 hover:bg-amber-50'}`} title="Définir comme principale">
                                <Star className={`h-3.5 w-3.5 ${year.is_primary ? 'fill-amber-400' : ''}`} />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); setDeleteTarget(year); }} className="p-1 rounded text-slate-400 hover:text-danger-600 hover:bg-danger-50 transition" title="Supprimer">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <button onClick={() => setCreatingYear(true)} className="flex items-center gap-1.5 w-full border-t border-slate-100 px-4 py-2.5 text-sm font-medium text-primary-600 transition hover:bg-primary-50">
                        <Plus className="h-3.5 w-3.5" />
                        Nouvelle année scolaire
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Theme picker */}
            <div className="relative" ref={themeDropdownRef}>
              <button
                onClick={() => setThemeDropdownOpen(!themeDropdownOpen)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700"
              >
                <Palette className="h-4 w-4 text-primary-500" />
                <span className="hidden sm:inline">Apparence</span>
                <span
                  className="h-4 w-4 rounded-full border-2 border-white ring-1 ring-slate-200 flex-shrink-0"
                  style={{ backgroundColor: themes.find((t) => t.id === themeId)?.swatch ?? '#2563EB' }}
                />
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              {themeDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-64 rounded-2xl border border-slate-200/80 bg-white shadow-xl z-20 overflow-hidden animate-fade-in">
                  <div className="px-4 py-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
                    <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Couleur de l'interface</p>
                  </div>
                  <div className="p-2 grid grid-cols-2 gap-1.5 max-h-72 overflow-y-auto">
                    {themes.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => { setThemeId(t.id as ThemeId); setThemeDropdownOpen(false); }}
                        className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition-all duration-150 ${
                          themeId === t.id
                            ? 'bg-primary-50 text-primary-700 ring-1 ring-primary-200'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="h-5 w-5 rounded-full flex-shrink-0 ring-2 ring-white shadow-sm"
                          style={{
                            background: `linear-gradient(135deg, ${t.primary[600]}, ${t.secondary[500]})`,
                          }}
                        />
                        <span className="truncate">{t.label}</span>
                        {themeId === t.id && <Check className="h-3.5 w-3.5 ml-auto text-primary-600" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Menu personalization */}
            <button
              onClick={() => setShowMenuEditor(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700"
              title="Personnaliser le menu"
            >
              <SlidersHorizontal className="h-4 w-4 text-primary-500" />
              <span className="hidden sm:inline">Menu</span>
            </button>

            {/* YP-90B : centre de notifications — position Menu → Notifications → Déconnexion */}
            <NotificationCenter />

            {isAdmin && (
              <span className="badge badge-accent">
                <Shield className="w-3.5 h-3.5" />
                Administrateur
              </span>
            )}
            <button
              onClick={logout}
              className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-danger-600 px-3 py-2 rounded-xl hover:bg-danger-50 transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>

        {/* Navigation row — wraps naturally, no overflow-hidden, dropdowns can escape */}
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 pb-3 flex flex-wrap gap-1.5 relative">
          {/* Tableau de bord — always visible, not hideable */}
          {(() => {
            const item = navItems[0];
            const Icon = item.icon;
            const active = location.pathname === '/';
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`nav-pill flex-shrink-0 ${active ? 'nav-pill-active' : 'nav-pill-inactive'}`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })()}
          {visibleOrder.map((key) => {
            const item = entryByKey(key);
            if (!item) return null;
            // YP-37 Phase 2 : module non autorisé pour la session Alias → menu masqué.
            const moduleMap: Partial<Record<MenuKey, string>> = {
              classes: 'classes', plans: 'plans', students: 'students', schedules: 'schedules',
              exceptions: 'exceptions', journal: 'journal', observations: 'observations',
              absences: 'absences', devoirs: 'devoirs', suivi: 'suivi', notes: 'notes',
              carnet: 'carnet', entretien: 'entretien', partages: 'partages',
            };
            if (alias && !canAccess(moduleMap[key] ?? key)) return null;
            const Icon = item.icon;
            const active = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`nav-pill flex-shrink-0 ${active ? 'nav-pill-active' : 'nav-pill-inactive'}`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
          {/* Préparer un remplacement — réservé au compte principal, non masquable, jamais visible d'un Alias */}
          {!alias && (() => {
            const item = navItems.find((n) => n.to === '/preparer-remplacement');
            if (!item) return null;
            const Icon = item.icon;
            const active = location.pathname.startsWith('/preparer-remplacement');
            return (
              <Link
                to={item.to}
                className={`nav-pill flex-shrink-0 ${active ? 'nav-pill-active' : 'nav-pill-inactive'}`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })()}
          {/* Paramètres — always visible, not hideable */}
          {(() => {
            const settingsItem = navItems.find((n) => n.to === '/parametres');
            if (!settingsItem) return null;
            const Icon = settingsItem.icon;
            const active = location.pathname.startsWith('/parametres');
            return (
              <Link
                to={settingsItem.to}
                className={`nav-pill flex-shrink-0 ${active ? 'nav-pill-active' : 'nav-pill-inactive'}`}
              >
                <Icon className="w-4 h-4" />
                {settingsItem.label}
              </Link>
            );
          })()}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {!yearsLoading && schoolYears.length === 0 && (
          <div className="mb-8 rounded-2xl border border-primary-200 bg-gradient-to-r from-primary-50 via-secondary-50/60 to-white p-6 animate-fade-in">
            <h2 className="text-lg font-semibold text-slate-900">Bienvenue dans Yxoria Plan</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Avant de commencer, créez votre première année scolaire. Cela permettra ensuite de créer vos classes,
              élèves, horaires et préparations.
            </p>
            <button
              onClick={() => { setYearDropdownOpen(true); setCreatingYear(true); }}
              className="btn btn-md btn-primary mt-4"
            >
              <Plus className="h-4 w-4" />
              Créer mon année scolaire
            </button>
          </div>
        )}
        <div className="mb-8 flex items-start justify-between gap-4 flex-wrap animate-slide-up">
          <div className="page-title-accent pl-3">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-slate-500 font-normal">{subtitle}</p>}
          </div>
          {actions && <div>{actions}</div>}
        </div>
        {children}
      </main>

      {deleteTarget && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden ring-1 ring-black/5 animate-slide-up">
            <div className="px-6 py-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-danger-50">
                  <Trash2 className="h-5 w-5 text-danger-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Supprimer l'année scolaire</h2>
              </div>
              <p className="text-sm text-slate-600 mb-3">Voulez-vous réellement supprimer cette année scolaire ?</p>
              <p className="text-sm text-slate-600 mb-2">Cette opération supprimera également toutes les données associées :</p>
              <ul className="text-sm text-slate-500 mb-4 list-disc list-inside space-y-0.5">
                <li>classes</li>
                <li>horaires</li>
                <li>journaux</li>
                <li>observations futures</li>
                <li>absences futures</li>
                <li>devoirs futurs</li>
              </ul>
              <div className="rounded-xl bg-slate-50 px-3 py-2 mb-4">
                <span className="text-sm font-medium text-slate-700">{deleteTarget.name}</span>
                <span className="text-xs text-slate-400 ml-2">{deleteTarget.start_date} — {deleteTarget.end_date}</span>
              </div>
              <p className="text-sm font-medium text-danger-600">Cette action est irréversible.</p>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-slate-50/50">
              <button onClick={() => setDeleteTarget(null)} className="btn btn-md btn-secondary">Annuler</button>
              <button onClick={handleConfirmDelete} className="btn btn-md btn-danger">
                <Trash2 className="h-4 w-4" />
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}

      {showMenuEditor && (
        <MenuEditor navItems={navItems} onClose={() => setShowMenuEditor(false)} />
      )}
    </div>
  );
}
