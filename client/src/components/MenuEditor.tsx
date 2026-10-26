import { useState, useRef, type DragEvent } from 'react';
import { GripVertical, Eye, EyeOff, RotateCcw, Check, Eye as EyeIcon } from 'lucide-react';
import { useMenuPref, type MenuKey, DEFAULT_ORDER } from '@/lib/menu-preferences';

interface NavEntryLike {
  to: string;
  label: string;
  icon: typeof EyeIcon;
}

interface Props {
  navItems: NavEntryLike[];
  onClose: () => void;
}

function keyOf(entry: NavEntryLike): MenuKey | null {
  const found = (DEFAULT_ORDER as readonly string[]).find((k) => entry.to === `/${k}`);
  return found ? (found as MenuKey) : null;
}

export default function MenuEditor({ navItems, onClose }: Props) {
  const { pref, setOrder, toggleHidden, reset } = useMenuPref();
  const [dragKey, setDragKey] = useState<MenuKey | null>(null);
  const [overKey, setOverKey] = useState<MenuKey | null>(null);
  const dragSrcRef = useRef<MenuKey | null>(null);

  // Map key -> entry for label/icon lookup.
  const entryByKey = new Map<MenuKey, NavEntryLike>();
  for (const e of navItems) {
    const k = keyOf(e);
    if (k) entryByKey.set(k, e);
  }

  function handleDragStart(e: DragEvent<HTMLDivElement>, key: MenuKey) {
    dragSrcRef.current = key;
    setDragKey(key);
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', key); } catch { /* ignore */ }
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>, key: MenuKey) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragSrcRef.current && dragSrcRef.current !== key) {
      setOverKey(key);
    }
  }

  function handleDragLeave(_e: DragEvent<HTMLDivElement>, key: MenuKey) {
    if (overKey === key) setOverKey(null);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>, target: MenuKey) {
    e.preventDefault();
    const src = dragSrcRef.current;
    setDragKey(null);
    setOverKey(null);
    if (!src || src === target) return;
    const order = [...pref.order];
    const from = order.indexOf(src);
    const to = order.indexOf(target);
    if (from === -1 || to === -1) return;
    order.splice(from, 1);
    order.splice(to, 0, src);
    setOrder(order);
    dragSrcRef.current = null;
  }

  function handleDragEnd() {
    setDragKey(null);
    setOverKey(null);
    dragSrcRef.current = null;
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5 animate-slide-up">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
              <EyeIcon className="h-4 w-4 text-primary-600" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Personnaliser le menu</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
            <Check className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="rounded-lg border border-primary-200 bg-primary-50/50 px-3 py-2 text-xs text-primary-700">
            Glissez-déposez les onglets pour réorganiser. Cochez l'œil pour afficher, décochez pour masquer.
            Le tableau de bord, l'apparence et la déconnexion restent toujours visibles.
          </div>

          <div className="space-y-1.5">
            {pref.order.map((key) => {
              const entry = entryByKey.get(key);
              if (!entry) return null;
              const Icon = entry.icon;
              const isHidden = pref.hidden.includes(key);
              const isDragging = dragKey === key;
              const isOver = overKey === key;
              return (
                <div
                  key={key}
                  draggable
                  onDragStart={(e) => handleDragStart(e, key)}
                  onDragOver={(e) => handleDragOver(e, key)}
                  onDragLeave={(e) => handleDragLeave(e, key)}
                  onDrop={(e) => handleDrop(e, key)}
                  onDragEnd={handleDragEnd}
                  className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all duration-150 ${
                    isDragging ? 'opacity-50 border-primary-400 bg-primary-50' :
                    isOver ? 'border-primary-500 bg-primary-50 ring-2 ring-primary-200' :
                    isHidden ? 'border-slate-100 bg-slate-50/60' :
                    'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  <GripVertical className="h-4 w-4 text-slate-300 cursor-grab group-hover:text-slate-500 flex-shrink-0" />
                  <Icon className={`h-4 w-4 flex-shrink-0 ${isHidden ? 'text-slate-300' : 'text-primary-600'}`} />
                  <span className={`flex-1 text-sm font-medium ${isHidden ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                    {entry.label}
                  </span>
                  <button
                    onClick={() => toggleHidden(key)}
                    className={`inline-flex items-center justify-center h-7 w-7 rounded-lg transition flex-shrink-0 ${
                      isHidden
                        ? 'text-slate-400 hover:text-primary-600 hover:bg-primary-50'
                        : 'text-primary-600 bg-primary-50 hover:bg-primary-100'
                    }`}
                    title={isHidden ? 'Afficher dans le menu' : 'Masquer du menu'}
                  >
                    {isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="text-xs text-slate-400 pt-1">
            {pref.order.length - pref.hidden.length} onglet(s) affiché(s) · {pref.hidden.length} masqué(s)
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 bg-white">
          <button
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" />
            Réinitialiser
          </button>
          <button
            onClick={onClose}
            className="btn btn-md btn-primary"
          >
            <Check className="h-4 w-4" />
            Terminer
          </button>
        </div>
      </div>
    </div>
  );
}
