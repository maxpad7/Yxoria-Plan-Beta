import { useState, useEffect, useCallback, useRef, Component, type ReactNode } from 'react';
import { Plus, X, GripVertical, Maximize2, Minimize2, Image as ImageIcon, Trash2, Loader2, Settings2, ArrowRight, Palette } from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/lib/auth-context';
import { useSchoolYear } from '@/lib/school-year-context';
import {
  classesApi, studentsApi, dashboardPreferencesApi,
  WIDGET_CATALOG, WIDGET_REQUIRED_MODULE, type WidgetConfig, type WidgetType,
  type ClassItem, type StudentItem,
} from '@/lib/api';
import { WIDGET_REGISTRY, WidgetHeaderColorContext, type WidgetProps } from '@/components/dashboard-widgets';
import { BG_COLOR_PALETTE, readableTextColor, DEFAULT_WIDGET_HEADER_COLOR } from '@/lib/schedule-types';
import ConfirmDialog from '@/components/ConfirmDialog';
import { useRefreshOnFocus } from '@/lib/use-refresh-on-focus';

function isValidWidget(w: unknown): w is WidgetConfig {
  return w !== null && typeof w === 'object' &&
    typeof (w as WidgetConfig).id === 'string' &&
    typeof (w as WidgetConfig).type === 'string' &&
    typeof (w as WidgetConfig).x === 'number' &&
    typeof (w as WidgetConfig).y === 'number' &&
    typeof (w as WidgetConfig).w === 'number' &&
    typeof (w as WidgetConfig).h === 'number';
}

// YP-58 : couleurs de bandeau limitées à la palette officielle de l'horaire.
function sanitizeHeaderColor(c: unknown): string | undefined {
  return typeof c === 'string' && BG_COLOR_PALETTE.some((p) => p.value === c) ? c : undefined;
}

function sanitizeWidgets(raw: unknown): WidgetConfig[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidWidget);
}

class DashboardErrorBoundary extends Component<
  { children: ReactNode; onReset: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(err: unknown) { console.error('Dashboard crash:', err); }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-sm font-medium text-slate-600">Une erreur est survenue dans le Dashboard.</p>
          <button
            onClick={() => { this.setState({ hasError: false }); this.props.onReset(); }}
            className="btn btn-md btn-primary mt-4"
          >
            Réinitialiser le Dashboard
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const GRID_COLS = 12;
const ROW_HEIGHT = 60;
const COL_GAP = 16;
const ROW_GAP = 16;

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'w-clock', type: 'clock', x: 0, y: 0, w: 4, h: 3 },
  { id: 'w-birthdays', type: 'birthdays', x: 4, y: 0, w: 4, h: 3 },
  { id: 'w-notepad', type: 'notepad', x: 8, y: 0, w: 4, h: 3 },
];

// YP-58 : choix de la couleur du bandeau (palette officielle de l'horaire), réutilisé
// à l'ajout d'un widget et via « Modifier la couleur ».
function HeaderColorPicker({ value, onChange }: { value?: string; onChange: (color: string | undefined) => void }) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-700">Couleur du bandeau</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {BG_COLOR_PALETTE.map((c) => {
          const selected = value === c.value;
          return (
            <button
              key={c.value}
              type="button"
              onClick={() => onChange(c.value)}
              title={c.name}
              className={`h-8 w-8 rounded-full border-2 transition hover:scale-110 ${selected ? 'border-slate-900 shadow-md' : 'border-transparent ring-1 ring-slate-200'}`}
              style={{ backgroundColor: c.value }}
            >
              {selected && <span className="text-xs font-bold" style={{ color: readableTextColor(c.value) }}>✓</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, alias, canAccess } = useAuth();
  const { activeYearId, activeYear } = useSchoolYear();

  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS);
  const [background, setBackground] = useState('');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [bgModalOpen, setBgModalOpen] = useState(false);
  const [deleteWidgetId, setDeleteWidgetId] = useState<string | null>(null);
  const [pendingHeaderColor, setPendingHeaderColor] = useState<string | undefined>(undefined);
  const [colorWidgetId, setColorWidgetId] = useState<string | null>(null);

  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const resizeRef = useRef<{ id: string; startW: number; startH: number; startMouseX: number; startMouseY: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load preferences + data
  const loadData = useCallback(async () => {
    try {
      const [pref, cls, studs] = await Promise.all([
        dashboardPreferencesApi.get(),
        classesApi.list(activeYearId ?? undefined),
        studentsApi.list(),
      ]);
      const prefData = pref as { widgets?: WidgetConfig[]; background?: string };
      const cleanWidgets = sanitizeWidgets(prefData.widgets);
      if (cleanWidgets.length > 0) {
        setWidgets(cleanWidgets);
      } else if (prefData.widgets !== undefined) {
        // Corrupted layout detected — restore defaults
        setWidgets(DEFAULT_WIDGETS);
      }
      if (prefData.background) setBackground(prefData.background);
      const activeClassIds = new Set(cls.map((c) => c.id));
      setClasses(cls);
      setStudents(studs.filter((s) => activeClassIds.has(s.class_id)));
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [activeYearId]);

  useEffect(() => { loadData(); }, [loadData]);

  useRefreshOnFocus(loadData);

  // Apply background to document body + inject a global style tag that makes AppLayout's
  // bg-slate-50 transparent so the body background shows through on ALL pages (not just Dashboard).
  // No cleanup on unmount — the background persists across tab switches and page navigation.
  // It is only cleared when background is set to '' (explicit removal).
  // We skip the initial empty state to avoid wiping a previously-set background while preferences load.
  const bgInitialized = useRef(false);
  useEffect(() => {
    if (!bgInitialized.current) {
      // First render: don't clear body styles — preferences haven't loaded yet
      if (background) {
        bgInitialized.current = true;
        applyBackground(background);
      }
      return;
    }
    applyBackground(background);
  }, [background]);

  function applyBackground(bg: string) {
    let styleEl = document.getElementById('dashboard-bg-style');
    if (bg) {
      document.body.style.setProperty('background-image', `url("${bg}")`);
      document.body.style.setProperty('background-size', 'cover');
      document.body.style.setProperty('background-position', 'center');
      document.body.style.setProperty('background-attachment', 'fixed');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'dashboard-bg-style';
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = '.min-h-screen.bg-slate-50 { background: transparent !important; }';
    } else {
      document.body.style.removeProperty('background-image');
      document.body.style.removeProperty('background-size');
      document.body.style.removeProperty('background-position');
      document.body.style.removeProperty('background-attachment');
      if (styleEl) {
        styleEl.remove();
      }
    }
  }

  // Persist preferences
  const persist = useCallback((newWidgets: WidgetConfig[], newBg?: string) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaving(true);
    const bgToSave = newBg !== undefined ? newBg : background;
    saveTimer.current = setTimeout(async () => {
      try {
        await dashboardPreferencesApi.save({ widgets: newWidgets, background: bgToSave });
      } catch { /* ignore */ } finally { setSaving(false); }
    }, 1000);
  }, [background]);

  function updateWidgets(newWidgets: WidgetConfig[]) {
    const clean = newWidgets.filter(isValidWidget);
    setWidgets(clean);
    persist(clean);
  }

  function handleAddWidget(type: WidgetType) {
    const catalog = WIDGET_CATALOG.find((w) => w.type === type);
    if (!catalog) return;
    const clean = widgets.filter(isValidWidget);
    const maxY = clean.reduce((max, w) => Math.max(max, w.y + w.h), 0);
    const newWidget: WidgetConfig = {
      id: `w-${Date.now()}`,
      type,
      x: 0,
      y: maxY,
      w: catalog.defaultW,
      h: catalog.defaultH,
      headerColor: pendingHeaderColor,
    };
    updateWidgets([...clean, newWidget]);
    setAddModalOpen(false);
    setPendingHeaderColor(undefined);
  }

  function handleWidgetHeaderColor(id: string, color: string | undefined) {
    updateWidgets(widgets.map((w) => (w.id === id ? { ...w, headerColor: color } : w)));
    setColorWidgetId(null);
  }

  function handleDeleteWidget(id: string) {
    setDeleteWidgetId(id);
  }

  function confirmDeleteWidget() {
    if (deleteWidgetId === null) return;
    updateWidgets(widgets.filter((w) => w.id !== deleteWidgetId));
    setDeleteWidgetId(null);
  }

  function handleConfigChange(id: string, config: Record<string, unknown>) {
    updateWidgets(widgets.map((w) => (w.id === id ? { ...w, config: { ...w.config, ...config } } : w)));
  }

  // Dragging
  function onDragStart(e: React.MouseEvent, widget: WidgetConfig) {
    if (!editMode) return;
    e.preventDefault();
    dragRef.current = { id: widget.id, offsetX: e.clientX, offsetY: e.clientY };
  }

  function onDragMove(e: React.MouseEvent) {
    const drag = dragRef.current;
    if (!drag || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = e.clientX - drag.offsetX;
    const dy = e.clientY - drag.offsetY;
    const colWidth = (rect.width - COL_GAP * (GRID_COLS - 1)) / GRID_COLS;
    const colDelta = Math.round(dx / (colWidth + COL_GAP));
    const rowDelta = Math.round(dy / (ROW_HEIGHT + ROW_GAP));
    if (colDelta === 0 && rowDelta === 0) return;
    const dragId = drag.id;
    setWidgets((prev) => prev.filter(isValidWidget).map((w) => {
      if (w.id !== dragId) return w;
      const newX = Math.max(0, Math.min(GRID_COLS - w.w, w.x + colDelta));
      const newY = Math.max(0, w.y + rowDelta);
      return { ...w, x: newX, y: newY };
    }));
    if (dragRef.current) {
      dragRef.current.offsetX += colDelta * (colWidth + COL_GAP);
      dragRef.current.offsetY += rowDelta * (ROW_HEIGHT + ROW_GAP);
    }
  }

  function onDragEnd() {
    if (dragRef.current) {
      dragRef.current = null;
      setWidgets((prev) => { persist(prev.filter(isValidWidget)); return prev; });
    }
  }

  // Resizing
  function onResizeStart(e: React.MouseEvent, widget: WidgetConfig) {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    resizeRef.current = { id: widget.id, startW: widget.w, startH: widget.h, startMouseX: e.clientX, startMouseY: e.clientY };
  }

  function onResizeMove(e: React.MouseEvent) {
    const resize = resizeRef.current;
    if (!resize || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const colWidth = (rect.width - COL_GAP * (GRID_COLS - 1)) / GRID_COLS;
    const dx = e.clientX - resize.startMouseX;
    const dy = e.clientY - resize.startMouseY;
    const colDelta = Math.round(dx / (colWidth + COL_GAP));
    const rowDelta = Math.round(dy / (ROW_HEIGHT + ROW_GAP));
    const resizeId = resize.id;
    const startW = resize.startW;
    const startH = resize.startH;
    setWidgets((prev) => prev.filter(isValidWidget).map((w) => {
      if (w.id !== resizeId) return w;
      const newW = Math.max(2, Math.min(GRID_COLS - w.x, startW + colDelta));
      const newH = Math.max(2, startH + rowDelta);
      return { ...w, w: newW, h: newH };
    }));
  }

  function onResizeEnd() {
    if (resizeRef.current) {
      resizeRef.current = null;
      setWidgets((prev) => { persist(prev.filter(isValidWidget)); return prev; });
    }
  }

  useEffect(() => {
    if (!editMode) return;
    function handleMouseMove(e: MouseEvent) {
      onDragMove(e as unknown as React.MouseEvent);
      onResizeMove(e as unknown as React.MouseEvent);
    }
    function handleMouseUp() { onDragEnd(); onResizeEnd(); }
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [editMode]);

  // YP-96C : les modules interdits à l'Alias masquent les widgets correspondants.
  // Les permissions actuelles priment toujours sur les préférences enregistrées :
  // un widget retiré puis réautorisé retrouve sa place. Le filtrage des données
  // reste effectué côté serveur — ceci ne protège pas, il n'affiche pas.
  const moduleAllowed = (type: WidgetType) => {
    const mod = WIDGET_REQUIRED_MODULE[type];
    return !alias || mod === undefined || canAccess(mod);
  };

  // Compute grid height
  const validWidgets = widgets.filter(isValidWidget).filter((w) => moduleAllowed(w.type));
  const maxBottom = validWidgets.reduce((max, w) => Math.max(max, w.y + w.h), 0);
  const gridHeight = (maxBottom + 1) * (ROW_HEIGHT + ROW_GAP);

  const widgetProps = (w: WidgetConfig): WidgetProps => ({
    onDelete: editMode ? () => handleDeleteWidget(w.id) : undefined,
    config: (w.config ?? {}) as Record<string, unknown>,
    onConfigChange: (cfg) => handleConfigChange(w.id, cfg),
    activeYearId,
    classes,
    students,
  });

  const colorWidget = colorWidgetId ? validWidgets.find((w) => w.id === colorWidgetId) ?? null : null;

  return (
    <AppLayout
      title={`Bonjour, ${user?.firstname}`}
      subtitle="Votre centre de contrôle personnalisable"
      actions={
        <div className="flex items-center gap-2">
          {saving && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
          <button
            onClick={() => setBgModalOpen(true)}
            className="btn btn-md btn-secondary"
            title="Personnaliser le fond"
          >
            <ImageIcon className="h-4 w-4" /> Fond
          </button>
          {background && (
            <button
              onClick={async () => {
                setBackground('');
                persist(widgets, '');
              }}
              className="btn btn-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              title="Réinitialiser le fond"
            >
              <Trash2 className="h-4 w-4" /> Réinitialiser
            </button>
          )}
          <button
            onClick={() => setEditMode(!editMode)}
            className={editMode ? 'btn btn-md btn-primary' : 'btn btn-md btn-secondary'}
          >
            <Settings2 className="h-4 w-4" /> {editMode ? 'Terminer' : 'Personnaliser'}
          </button>
          {editMode && (
            <button onClick={() => setAddModalOpen(true)} className="btn btn-md btn-primary">
              <Plus className="h-4 w-4" /> Ajouter un widget
            </button>
          )}
        </div>
      }
    >
      <DashboardErrorBoundary onReset={() => { setWidgets(DEFAULT_WIDGETS); setEditMode(false); }}>
      {/* Dark overlay for readability when a background is set */}
      {background && (
        <div className="fixed inset-0 pointer-events-none bg-slate-900/40" style={{ zIndex: 0 }} />
      )}

      {/* Branded hero greeting — premium gradient banner */}
      {!loading && (
        <div className="mb-6 rounded-3xl overflow-hidden shadow-card-hover animate-slide-up relative">
          <div className="absolute inset-0 bg-gradient-to-r from-primary-700 via-primary-600 to-secondary-500" />
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -translate-y-24 translate-x-24" />
          <div className="absolute bottom-0 right-32 w-40 h-40 bg-accent-400/20 rounded-full translate-y-16" />
          <div className="absolute top-4 right-8 w-24 h-24 bg-pinkaccent-400/15 rounded-full" />
          <div className="relative p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <p className="text-sm font-medium text-white/90 capitalize">
                  {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
                <h2 className="mt-1 text-3xl font-bold tracking-tight text-white drop-shadow-sm">Bonjour, {user?.firstname}</h2>
                <p className="mt-1.5 text-sm text-white/90 font-medium">Votre centre de contrôle personnalisable — voici votre journée</p>
              </div>
              <div className="hidden sm:flex items-center gap-3">
                <div className="rounded-2xl bg-white/15 backdrop-blur-sm px-5 py-3 border border-white/20">
                  <p className="text-2xl font-bold text-white">{widgets.length}</p>
                  <p className="text-xs text-white/90 font-medium">Widgets actifs</p>
                </div>
                <div className="rounded-2xl bg-white/15 backdrop-blur-sm px-5 py-3 border border-white/20">
                  <p className="text-2xl font-bold text-white">{activeYear?.name ?? '—'}</p>
                  <p className="text-xs text-white/90 font-medium">Année scolaire</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
        </div>
      ) : (
        <>
          {editMode && (
            <div className="mb-4 rounded-lg bg-primary-50 border border-primary-200 px-4 py-2.5 text-sm text-primary-700 flex items-center gap-2 animate-fade-in">
              <Settings2 className="h-4 w-4" />
              <span>Mode personnalisation : déplacez les widgets par la poignée, redimensionnez par le coin inférieur droit.</span>
            </div>
          )}

          {widgets.length === 0 && !editMode ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white/80 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Plus className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-600">Aucun widget</p>
              <p className="mt-1 text-sm text-slate-400">Cliquez sur « Personnaliser » pour ajouter des widgets</p>
            </div>
          ) : (
            <div
              ref={containerRef}
              className="relative"
              style={{ height: gridHeight, minHeight: 400 }}
            >
              {validWidgets.map((w) => {
                const colWidth = `calc((100% - ${COL_GAP * (GRID_COLS - 1)}px) / ${GRID_COLS})`;
                const left = `calc(${w.x} * (${colWidth} + ${COL_GAP}px))`;
                const top = `${w.y * (ROW_HEIGHT + ROW_GAP)}px`;
                const width = `calc(${w.w} * (${colWidth} + ${COL_GAP}px) - ${COL_GAP}px)`;
                const height = `${w.h * ROW_HEIGHT + (w.h - 1) * ROW_GAP}px`;

                const renderFn = WIDGET_REGISTRY[w.type];
                if (!renderFn) return null;

                return (
                  <div
                    key={w.id}
                    className={`absolute transition-shadow ${editMode ? 'ring-2 ring-primary-400/50 ring-offset-2 ring-offset-transparent' : ''}`}
                    style={{ left, top, width, height }}
                  >
                    <div className="relative h-full">
                      {editMode && (
                        <div
                          onMouseDown={(e) => onDragStart(e, w)}
                          className="absolute top-1 left-1 z-10 flex h-7 w-7 cursor-move items-center justify-center rounded-md bg-white/90 text-slate-500 shadow-sm hover:text-primary-600"
                          title="Déplacer"
                        >
                          <GripVertical className="h-4 w-4" />
                        </div>
                      )}
                      <div className="h-full">
                        <WidgetHeaderColorContext.Provider value={sanitizeHeaderColor(w.headerColor) ?? DEFAULT_WIDGET_HEADER_COLOR}>
                          {renderFn(widgetProps(w))}
                        </WidgetHeaderColorContext.Provider>
                      </div>
                      {editMode && (
                        <div
                          onMouseDown={(e) => onResizeStart(e, w)}
                          className="absolute bottom-0 right-0 z-10 flex h-6 w-6 cursor-se-resize items-center justify-center rounded-tl-md bg-white/90 text-slate-500 shadow-sm hover:text-primary-600"
                          title="Redimensionner"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                        </div>
                      )}
                      {editMode && (
                        <div
                          onClick={() => setColorWidgetId(w.id)}
                          className="absolute bottom-0 left-0 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-tr-md bg-white/90 text-slate-500 shadow-sm hover:text-primary-600"
                          title="Modifier la couleur"
                        >
                          <Palette className="h-3.5 w-3.5" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Add Widget Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setAddModalOpen(false)} />
          <div className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl animate-slide-up overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-gradient-to-r from-primary-50/50 to-secondary-50/30">
              <h2 className="text-lg font-semibold text-slate-900">Ajouter un widget</h2>
              <button onClick={() => setAddModalOpen(false)} className="text-slate-400 hover:text-danger-500 transition"><X className="h-5 w-5" /></button>
            </div>
            <div className="px-6 py-5 max-h-[60vh] overflow-y-auto">
              <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <HeaderColorPicker value={pendingHeaderColor} onChange={setPendingHeaderColor} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WIDGET_CATALOG.filter((w) => moduleAllowed(w.type)).map((w) => {
                  // YP-91 : le widget Liens est multi-instances — pas de limite à un exemplaire.
                  const exists = w.type !== 'links' && widgets.some((wgt) => wgt.type === w.type);
                  return (
                    <button
                      key={w.type}
                      onClick={() => handleAddWidget(w.type)}
                      disabled={exists}
                      className="group flex items-start gap-3 rounded-2xl border border-slate-200/70 p-4 text-left transition-all duration-200 hover:border-primary-300 hover:shadow-md hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-secondary-500 text-white flex-shrink-0 shadow-sm group-hover:scale-110 transition-transform">
                        <Plus className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{w.label}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{w.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* YP-58 : changement de couleur d'un widget existant */}
      {colorWidget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setColorWidgetId(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl animate-slide-up">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Modifier la couleur</h3>
              <button onClick={() => setColorWidgetId(null)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <HeaderColorPicker value={colorWidget.headerColor} onChange={(c) => handleWidgetHeaderColor(colorWidget.id, c)} />
          </div>
        </div>
      )}

      {/* Widget delete confirmation (YP-06) */}
      <ConfirmDialog
        open={deleteWidgetId !== null}
        title="Supprimer ce widget ?"
        message="Voulez-vous vraiment supprimer ce widget ?"
        onConfirm={confirmDeleteWidget}
        onCancel={() => setDeleteWidgetId(null)}
      />

      {/* Background Modal */}
      {bgModalOpen && (
        <BackgroundModal
          currentBg={background}
          onSave={async (url) => {
            setBackground(url);
            setBgModalOpen(false);
            persist(widgets, url);
          }}
          onDelete={async () => {
            setBackground('');
            setBgModalOpen(false);
            persist(widgets, '');
          }}
          onReset={async () => {
            setBackground('');
            setBgModalOpen(false);
            persist(widgets, '');
          }}
          onCancel={() => setBgModalOpen(false)}
        />
      )}
      </DashboardErrorBoundary>
    </AppLayout>
  );
}

function BackgroundModal({
  currentBg, onSave, onDelete, onReset, onCancel,
}: {
  currentBg: string;
  onSave: (url: string) => void;
  onDelete: () => void;
  onReset: () => void;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState(currentBg);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => setUrl(reader.result as string);
    reader.readAsDataURL(file);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 animate-slide-up">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">Fond d'écran</h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <div className="mb-4 flex justify-center">
          {url ? (
            <img src={url} alt="" className="h-32 w-full rounded-xl object-cover ring-2 ring-slate-200" />
          ) : (
            <div className="flex h-32 w-full items-center justify-center rounded-xl bg-slate-100">
              <ImageIcon className="h-10 w-10 text-slate-300" />
            </div>
          )}
        </div>
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={handleFile} className="hidden" />
        <div className="space-y-3">
          <button onClick={() => fileInputRef.current?.click()} className="btn btn-md btn-secondary w-full">
            Choisir une image (JPG, JPEG, PNG, WEBP — max 5 Mo)
          </button>
          <div className="flex items-center gap-2">
            <button onClick={() => onSave(url)} disabled={!url} className="btn btn-md btn-primary flex-1 disabled:opacity-60">
              Enregistrer
            </button>
            {currentBg && (
              <>
                <button onClick={onReset} className="btn btn-md btn-secondary" title="Revenir au fond par défaut">
                  Réinitialiser
                </button>
                <button onClick={onDelete} className="btn btn-md border border-pinkaccent-200 text-pinkaccent-600 hover:bg-pinkaccent-50">
                  <Trash2 className="h-4 w-4" /> Supprimer
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
