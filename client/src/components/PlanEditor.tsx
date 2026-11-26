import { useRef, useState, useCallback, useEffect } from 'react';
import { PDF_PRINT_FOOTER_CSS, pdfPrintFooterHtml, PDF_PAGE_MARGIN_BOTTOM } from '@/lib/pdf-footer';
import {
  RotateCw, Copy, Trash2, Save, Grid3x3, Layers, MousePointer2,
  Lock, Unlock, Eye, Pencil, FileDown,
} from 'lucide-react';
import {
  COLOR_PALETTE, PlanItemData, ObjectType, PlanMode,
  getObjectsForMode, PlanObjectDef,
} from '@/lib/plan-types';
import { PlanObjectIcon } from '@/components/PlanObjectIcon';
import { PlanItemData as ApiPlanItemData, StudentItem } from '@/lib/api';

type EditorItem = PlanItemData;

type DragState =
  | { mode: 'move'; startX: number; startY: number; itemIds: string[]; origins: Map<string, { x: number; y: number }> }
  | { mode: 'resize'; startX: number; startY: number; itemId: string; origin: { w: number; h: number; x: number; y: number } }
  | { mode: 'rotate'; centerX: number; centerY: number; itemId: string; startAngle: number; originRotation: number }
  | null;

interface Props {
  items: EditorItem[];
  onChange: (items: EditorItem[]) => void;
  onSave: () => void;
  saving: boolean;
  planName: string;
  onPlanNameChange: (name: string) => void;
  planMode: PlanMode;
  students: StudentItem[];
  classId: number;
}

const CANVAS_W = 900;
const CANVAS_H = 600;
const GRID = 10;

function generateId(): string {
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function toApiItems(items: EditorItem[]): ApiPlanItemData[] {
  return items.map(({ id, type, label, x, y, width, height, rotation, color, locked, zIndex, studentId }) => ({
    id, type, label, x, y, width, height, rotation, color, locked, zIndex, studentId,
  }));
}

function fromApiItems(items: ApiPlanItemData[]): EditorItem[] {
  // Ramener dans le canevas les éléments enregistrés hors zone (sinon rognés à l'affichage)
  return items.map((item) => {
    const maxX = Math.max(0, CANVAS_W - item.width);
    const maxY = Math.max(0, CANVAS_H - item.height);
    return {
      ...item,
      x: Math.min(Math.max(0, item.x), maxX),
      y: Math.min(Math.max(0, item.y), maxY),
      type: item.type as ObjectType,
      locked: item.locked ?? false,
      zIndex: item.zIndex ?? 0,
    };
  });
}

export { toApiItems, fromApiItems };

function getInitials(firstname: string, lastname: string): string {
  const f = firstname.trim()[0] ?? '';
  const l = lastname.trim()[0] ?? '';
  return (f + l).toUpperCase();
}

export default function PlanEditor({ items, onChange, onSave, saving, planName, onPlanNameChange, planMode, students, classId }: Props) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dragState, setDragState] = useState<DragState>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [boxSelectStart, setBoxSelectStart] = useState<{ x: number; y: number } | null>(null);
  const [boxSelectEnd, setBoxSelectEnd] = useState<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; itemId: string } | null>(null);

  const { furniture: furnitureObjs, overlay: overlayObjs } = getObjectsForMode(planMode);

  const getCanvasPos = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    // Les positions CSS (%) sont relatives à la padding-box : exclure la bordure du calcul
    const scaleX = CANVAS_W / canvas.clientWidth;
    const scaleY = CANVAS_H / canvas.clientHeight;
    return {
      x: (clientX - rect.left - canvas.clientLeft) * scaleX,
      y: (clientY - rect.top - canvas.clientTop) * scaleY,
    };
  }, []);

  function addObject(def: PlanObjectDef) {
    const maxZ = items.reduce((mx, i) => Math.max(mx, i.zIndex ?? 0), 0);
    const minZ = items.reduce((mn, i) => Math.min(mn, i.zIndex ?? 0), 0);
    const isLine = def.type === 'line';
    const isOverlay = def.category === 'overlay';
    // Lines sit above the grid (z-index 0) but below equipment/overlays
    const nonLineMinZ = items.filter((i) => i.type !== 'line').reduce((mn, i) => Math.min(mn, i.zIndex ?? 0), 1);
    const newItem: EditorItem = {
      id: generateId(),
      type: def.type,
      label: def.label,
      x: CANVAS_W / 2 - def.defaultWidth / 2,
      y: CANVAS_H / 2 - def.defaultHeight / 2,
      width: def.defaultWidth,
      height: def.defaultHeight,
      rotation: 0,
      color: def.color,
      locked: false,
      zIndex: isLine ? Math.max(1, nonLineMinZ - 1) : isOverlay ? maxZ + 10 : Math.max(minZ + 1, maxZ + 1),
    };
    onChange([...items, newItem]);
    setSelectedIds([newItem.id]);
  }

  function addStudentToPlan(student: StudentItem) {
    const maxZ = items.reduce((mx, i) => Math.max(mx, i.zIndex ?? 0), 0);
    const newItem: EditorItem = {
      id: generateId(),
      type: 'student',
      label: getInitials(student.firstname, student.lastname),
      x: CANVAS_W / 2 - 25,
      y: CANVAS_H / 2 - 25,
      width: 50,
      height: 50,
      rotation: 0,
      color: '#3b82f6',
      locked: false,
      zIndex: maxZ + 100,
      studentId: student.id,
    };
    onChange([...items, newItem]);
    setSelectedIds([newItem.id]);
  }

  function startMove(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    const item = items.find((i) => i.id === id);
    if (item?.locked) {
      setSelectedIds([id]);
      return;
    }
    const pos = getCanvasPos(e.clientX, e.clientY);

    let ids = selectedIds;
    if (!selectedIds.includes(id)) {
      ids = e.shiftKey ? [...selectedIds, id] : [id];
      setSelectedIds(ids);
    }

    const origins = new Map<string, { x: number; y: number }>();
    for (const iid of ids) {
      const it = items.find((i) => i.id === iid);
      if (it && !it.locked) origins.set(iid, { x: it.x, y: it.y });
    }

    setDragState({ mode: 'move', startX: pos.x, startY: pos.y, itemIds: ids, origins });
  }

  function startResize(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    const item = items.find((i) => i.id === id);
    if (!item || item.locked) return;
    const pos = getCanvasPos(e.clientX, e.clientY);
    setDragState({ mode: 'resize', startX: pos.x, startY: pos.y, itemId: id, origin: { w: item.width, h: item.height, x: item.x, y: item.y } });
  }

  function startRotate(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    const item = items.find((i) => i.id === id);
    if (!item || item.locked) return;
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / canvas.clientWidth;
    const scaleY = CANVAS_H / canvas.clientHeight;
    const centerX = rect.left + canvas.clientLeft + (item.x + item.width / 2) / scaleX;
    const centerY = rect.top + canvas.clientTop + (item.y + item.height / 2) / scaleY;
    const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180 / Math.PI;
    setDragState({ mode: 'rotate', centerX: item.x + item.width / 2, centerY: item.y + item.height / 2, itemId: id, startAngle, originRotation: item.rotation });
  }

  useEffect(() => {
    if (!dragState && !boxSelectStart) return;

    function handleMove(e: MouseEvent) {
      if (!canvasRef.current) return;
      const pos = getCanvasPos(e.clientX, e.clientY);

      if (boxSelectStart) {
        setBoxSelectEnd(pos);
        return;
      }

      if (!dragState) return;

      if (dragState.mode === 'move') {
        const dx = pos.x - dragState.startX;
        const dy = pos.y - dragState.startY;
        const snap = (v: number) => Math.round(v / GRID) * GRID;
        onChange(
          items.map((item) => {
            const origin = dragState.origins.get(item.id);
            if (!origin) return item;
            const maxX = Math.max(0, CANVAS_W - item.width);
            const maxY = Math.max(0, CANVAS_H - item.height);
            return {
              ...item,
              x: snap(Math.min(Math.max(0, origin.x + dx), maxX)),
              y: snap(Math.min(Math.max(0, origin.y + dy), maxY)),
            };
          }),
        );
      } else if (dragState.mode === 'resize') {
        const dx = pos.x - dragState.startX;
        const dy = pos.y - dragState.startY;
        const snap = (v: number) => Math.max(15, Math.round(v / GRID) * GRID);
        const maxWidth = Math.max(15, CANVAS_W - dragState.origin.x);
        const maxHeight = Math.max(15, CANVAS_H - dragState.origin.y);
        onChange(
          items.map((item) =>
            item.id === dragState.itemId
              ? { ...item, width: snap(Math.min(dragState.origin.w + dx, maxWidth)), height: snap(Math.min(dragState.origin.h + dy, maxHeight)) }
              : item,
          ),
        );
      } else if (dragState.mode === 'rotate') {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = CANVAS_W / canvas.clientWidth;
        const scaleY = CANVAS_H / canvas.clientHeight;
        const centerX = rect.left + canvas.clientLeft + dragState.centerX / scaleX;
        const centerY = rect.top + canvas.clientTop + dragState.centerY / scaleY;
        const angle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180 / Math.PI;
        const delta = angle - dragState.startAngle;
        const newRotation = Math.round((dragState.originRotation + delta) / 5) * 5;
        onChange(
          items.map((item) =>
            item.id === dragState.itemId ? { ...item, rotation: newRotation } : item,
          ),
        );
      }
    }

    function handleUp() {
      if (boxSelectStart && boxSelectEnd) {
        const minX = Math.min(boxSelectStart.x, boxSelectEnd.x);
        const maxX = Math.max(boxSelectStart.x, boxSelectEnd.x);
        const minY = Math.min(boxSelectStart.y, boxSelectEnd.y);
        const maxY = Math.max(boxSelectStart.y, boxSelectEnd.y);
        const hitIds = items
          .filter((item) =>
            item.x < maxX && item.x + item.width > minX &&
            item.y < maxY && item.y + item.height > minY,
          )
          .map((item) => item.id);
        setSelectedIds(hitIds);
      }
      setDragState(null);
      setBoxSelectStart(null);
      setBoxSelectEnd(null);
    }

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [dragState, boxSelectStart, boxSelectEnd, items, onChange, getCanvasPos]);

  function duplicateSelected() {
    const newItems: EditorItem[] = [];
    const maxZ = items.reduce((mx, i) => Math.max(mx, i.zIndex ?? 0), 0);
    let zIdx = maxZ + 1;
    for (const id of selectedIds) {
      const item = items.find((i) => i.id === id);
      if (item) {
        newItems.push({
          ...item,
          id: generateId(),
          x: Math.min(item.x + 20, CANVAS_W - item.width),
          y: Math.min(item.y + 20, CANVAS_H - item.height),
          zIndex: zIdx++,
        });
      }
    }
    onChange([...items, ...newItems]);
    setSelectedIds(newItems.map((i) => i.id));
  }

  function deleteSelected() {
    onChange(items.filter((i) => !selectedIds.includes(i.id)));
    setSelectedIds([]);
  }

  function rotateSelected(delta: number) {
    onChange(
      items.map((item) =>
        selectedIds.includes(item.id) && !item.locked
          ? { ...item, rotation: (item.rotation + delta + 360) % 360 }
          : item,
      ),
    );
  }

  function toggleLock() {
    onChange(
      items.map((item) =>
        selectedIds.includes(item.id) ? { ...item, locked: !item.locked } : item,
      ),
    );
  }

  function bringToFront() {
    const maxZ = items.reduce((mx, i) => Math.max(mx, i.zIndex ?? 0), 0);
    onChange(
      items.map((item) =>
        selectedIds.includes(item.id) ? { ...item, zIndex: maxZ + 1 } : item,
      ),
    );
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  function startBoxSelect(e: React.MouseEvent) {
    if (e.target !== canvasRef.current) return;
    const pos = getCanvasPos(e.clientX, e.clientY);
    if (!e.shiftKey) clearSelection();
    setBoxSelectStart(pos);
    setBoxSelectEnd(pos);
  }

  function updateSelectedColor(color: string) {
    onChange(
      items.map((item) =>
        selectedIds.includes(item.id) ? { ...item, color } : item,
      ),
    );
  }

  function updateSelectedLabel(label: string) {
    onChange(
      items.map((item) =>
        selectedIds.includes(item.id) ? { ...item, label } : item,
      ),
    );
  }

  function handleItemContextMenu(e: React.MouseEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    setSelectedIds([id]);
    setContextMenu({ x: e.clientX, y: e.clientY, itemId: id });
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) { e.preventDefault(); deleteSelected(); }
      } else if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
        if (selectedIds.length > 0) { e.preventDefault(); duplicateSelected(); }
      } else if (e.key === 'Escape') {
        clearSelection();
        setContextMenu(null);
      } else if (e.key === 'r' && selectedIds.length > 0) {
        rotateSelected(90);
      } else if (e.key === 'l' && selectedIds.length > 0) {
        toggleLock();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  useEffect(() => {
    function closeMenu() { setContextMenu(null); }
    if (contextMenu) {
      window.addEventListener('click', closeMenu);
      return () => window.removeEventListener('click', closeMenu);
    }
  }, [contextMenu]);

  const selectedItems = items.filter((i) => selectedIds.includes(i.id));
  const singleSelected = selectedItems.length === 1 ? selectedItems[0] : null;
  const allLocked = selectedItems.length > 0 && selectedItems.every((i) => i.locked);

  const sortedItems = [...items].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  const boxRect = boxSelectStart && boxSelectEnd
    ? {
        left: Math.min(boxSelectStart.x, boxSelectEnd.x),
        top: Math.min(boxSelectStart.y, boxSelectEnd.y),
        width: Math.abs(boxSelectEnd.x - boxSelectStart.x),
        height: Math.abs(boxSelectEnd.y - boxSelectStart.y),
      }
    : null;

  const contextMenuItem = contextMenu ? items.find((i) => i.id === contextMenu.itemId) : null;

  function exportPlanPdf() {
    const w = window.open('', '_blank');
    if (!w) return;
    const itemsHtml = [...items].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)).map((item) => {
      const isStudent = item.type === 'student';
      const isLine = item.type === 'line';
      const bgColor = isStudent ? item.color : isLine ? item.color : item.color + '25';
      const borderColor = item.color;
      const borderRadius = isStudent ? '50%' : '8px';
      return `<div style="position:absolute;left:${(item.x / CANVAS_W) * 100}%;top:${(item.y / CANVAS_H) * 100}%;width:${(item.width / CANVAS_W) * 100}%;height:${(item.height / CANVAS_H) * 100}%;transform:rotate(${item.rotation}deg);transform-origin:center center;background:${bgColor};border:2px solid ${borderColor};border-radius:${borderRadius};display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;z-index:${item.zIndex ?? 0}">${isStudent ? `<span style="color:#fff;font-weight:700;font-size:10px">${item.label}</span>` : isLine ? '' : `<span style="color:${item.color};font-size:8px;font-weight:500;text-align:center;padding:2px">${item.label}</span>`}</div>`;
    }).join('');
    const modeLabel = planMode === 'sport' ? 'Salle de sport' : 'Salle de classe';
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>${planName} — ${modeLabel}</title><style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;padding:24px;max-width:900px;margin:0 auto}.header{border-bottom:2px solid #2563eb;padding-bottom:12px;margin-bottom:16px}.header h1{font-size:18px;color:#2563eb}.header .meta{font-size:12px;color:#64748b;margin-top:4px}.canvas-container{position:relative;width:100%;aspect-ratio:${CANVAS_W}/${CANVAS_H};border:2px solid #cbd5e1;border-radius:12px;background:#fff;overflow:hidden;page-break-inside:avoid}${PDF_PRINT_FOOTER_CSS}@media print{body{padding:0}${PDF_PAGE_MARGIN_BOTTOM}}</style></head><body><img src="${window.location.origin}/Yxoria_Plan.png" alt="Yxoria Plan" style="width:72px;height:72px;object-fit:contain;display:block;margin-bottom:10px"><div class="header"><h1>${planName}</h1><div class="meta">${modeLabel} · ${items.filter(i => i.type === 'student').length} eleve(s) · ${items.length} objet(s)</div></div><div class="canvas-container">${itemsHtml}</div>${pdfPrintFooterHtml()}</body></html>`;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  return (
    <div className="flex flex-col lg:flex-row gap-4">
      <div className="lg:w-56 flex-shrink-0 space-y-3">
        {students.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-2 mb-2">
              <MousePointer2 className="h-4 w-4 text-slate-400" />
              <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Élèves</span>
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {students.map((s) => {
                const placed = items.some((i) => i.studentId === s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() => addStudentToPlan(s)}
                    disabled={placed}
                    className={`flex items-center gap-2 w-full rounded-lg px-2 py-1.5 text-xs text-left transition ${
                      placed ? 'opacity-40 cursor-default' : 'hover:bg-primary-50 text-slate-600'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold flex-shrink-0">
                      {getInitials(s.firstname, s.lastname)}
                    </div>
                    <span className="truncate">{s.firstname} {s.lastname}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-2 mb-2">
            <Layers className="h-4 w-4 text-slate-400" />
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              {planMode === 'sport' ? 'Équipements' : 'Mobilier'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {furnitureObjs.map((obj, idx) => (
              <button
                key={`${obj.type}-${idx}`}
                onClick={() => addObject(obj)}
                className="flex flex-col items-center gap-1 rounded-lg border border-slate-100 px-2 py-2.5 text-xs text-slate-600 transition hover:border-primary-300 hover:bg-primary-50/30"
              >
                <PlanObjectIcon type={obj.type} size={22} color={obj.color} />
                <span className="text-center leading-tight">{obj.label}</span>
              </button>
            ))}
          </div>
        </div>

        {overlayObjs.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-2 mb-2">
              <Layers className="h-4 w-4 text-slate-400" />
              <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Superposables</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {overlayObjs.map((obj, idx) => (
                <button
                  key={`${obj.type}-${idx}`}
                  onClick={() => addObject(obj)}
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-100 px-2 py-2.5 text-xs text-slate-600 transition hover:border-primary-300 hover:bg-primary-50/30"
                >
                  <PlanObjectIcon type={obj.type} size={22} color={obj.color} />
                  <span className="text-center leading-tight">{obj.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <input
            type="text"
            value={planName}
            onChange={(e) => onPlanNameChange(e.target.value)}
            placeholder="Nom du plan"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-800 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          />
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowGrid(!showGrid)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm transition ${
                showGrid ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Grid3x3 className="h-4 w-4" />
            </button>
            <button
              onClick={() => rotateSelected(-90)}
              disabled={selectedIds.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
              title="Rotation -90°"
            >
              <RotateCw className="h-4 w-4 -scale-x-100" />
            </button>
            <button
              onClick={() => rotateSelected(90)}
              disabled={selectedIds.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
              title="Rotation +90°"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              onClick={toggleLock}
              disabled={selectedIds.length === 0}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm transition disabled:opacity-40 ${
                allLocked
                  ? 'border-amber-300 bg-amber-50 text-amber-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              title="Verrouiller (L)"
            >
              {allLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            </button>
            <button
              onClick={bringToFront}
              disabled={selectedIds.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
              title="Mettre au premier plan"
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              onClick={duplicateSelected}
              disabled={selectedIds.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
              title="Dupliquer (Ctrl+D)"
            >
              <Copy className="h-4 w-4" />
            </button>
            <button
              onClick={deleteSelected}
              disabled={selectedIds.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-sm text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"
              title="Supprimer (Suppr)"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <button
            onClick={exportPlanPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
            title="Exporter en PDF"
          >
            <FileDown className="h-4 w-4" />
            PDF
          </button>
          <button
            onClick={onSave}
            disabled={saving}
            className="ml-auto btn btn-md btn-primary"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Sauvegarde...' : 'Sauvegarder'}
          </button>
        </div>

        {selectedIds.length > 0 && (
          <div className="mb-3 flex items-center gap-3 rounded-lg bg-primary-50 border border-primary-200 px-3 py-2 flex-wrap">
            <MousePointer2 className="h-4 w-4 text-primary-600 flex-shrink-0" />
            <span className="text-sm text-primary-700">
              {selectedIds.length} sélectionné{selectedIds.length > 1 ? 's' : ''}
            </span>
            {singleSelected && (
              <input
                type="text"
                value={singleSelected.label}
                onChange={(e) => updateSelectedLabel(e.target.value)}
                className="rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 w-32"
                placeholder="Étiquette"
              />
            )}
            <div className="ml-auto flex items-center gap-1">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c.value}
                  onClick={() => updateSelectedColor(c.value)}
                  className="h-5 w-5 rounded-full border border-slate-200 transition hover:scale-125"
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                />
              ))}
            </div>
          </div>
        )}

        <div
          ref={canvasRef}
          onMouseDown={startBoxSelect}
          className="relative isolate overflow-hidden rounded-xl border-2 border-slate-300 bg-white shadow-inner cursor-crosshair"
          style={{ width: '100%', aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
        >
          {showGrid && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: `linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)`,
                backgroundSize: `${(GRID / CANVAS_W) * 100}% ${(GRID / CANVAS_H) * 100}%`,
                opacity: 0.5,
                zIndex: 0,
              }}
            />
          )}

          {boxRect && (
            <div
              className="absolute pointer-events-none border-2 border-primary-400 bg-primary-400/10"
              style={{
                left: `${(boxRect.left / CANVAS_W) * 100}%`,
                top: `${(boxRect.top / CANVAS_H) * 100}%`,
                width: `${(boxRect.width / CANVAS_W) * 100}%`,
                height: `${(boxRect.height / CANVAS_H) * 100}%`,
              }}
            />
          )}

          {sortedItems.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const isStudent = item.type === 'student';
            const opacity = item.locked ? 0.7 : 1;

            return (
              <div
                key={item.id}
                onMouseDown={(e) => startMove(e, item.id)}
                onContextMenu={(e) => handleItemContextMenu(e, item.id)}
                className={`absolute select-none ${isStudent ? 'rounded-full' : 'rounded-lg'} ${item.locked ? 'cursor-default' : 'cursor-move'}`}
                style={{
                  left: `${(item.x / CANVAS_W) * 100}%`,
                  top: `${(item.y / CANVAS_H) * 100}%`,
                  width: `${(item.width / CANVAS_W) * 100}%`,
                  height: `${(item.height / CANVAS_H) * 100}%`,
                  transform: `rotate(${item.rotation}deg)`,
                  transformOrigin: 'center center',
                  zIndex: item.zIndex ?? 0,
                  opacity,
                  backgroundColor: isStudent ? item.color : item.type === 'line' ? item.color : item.color + '25',
                  border: `${isSelected ? 2.5 : 1.5}px ${isSelected ? 'solid #06b6d4' : 'solid ' + item.color}`,
                  borderStyle: item.type === 'custom' ? 'dashed' : 'solid',
                  boxShadow: isSelected ? '0 0 0 2px rgba(20,184,166,0.3)' : 'none',
                  transition: dragState ? 'none' : 'box-shadow 0.15s',
                }}
              >
                {isStudent ? (
                  <div className="flex items-center justify-center h-full text-white font-bold text-sm" style={{ fontSize: Math.min(item.width * 0.35, item.height * 0.35) }}>
                    {item.label}
                  </div>
                ) : item.type === 'line' ? (
                  <div className="h-full w-full" />
                ) : (
                  <div className="flex flex-col items-center justify-center h-full gap-1 overflow-hidden">
                    <PlanObjectIcon type={item.type} size={Math.min(item.width * 0.25, item.height * 0.3, 30)} color={item.color} />
                    <span className="text-[10px] font-medium text-center px-1" style={{ color: item.color }}>
                      {item.label}
                    </span>
                  </div>
                )}

                {item.locked && (
                  <div className="absolute top-1 right-1 bg-amber-100 rounded-full p-0.5">
                    <Lock className="h-3 w-3 text-amber-600" />
                  </div>
                )}

                {isSelected && !item.locked && (
                  <>
                    <div
                      onMouseDown={(e) => startResize(e, item.id)}
                      className="absolute bottom-0 right-0 w-3 h-3 bg-primary-500 rounded-sm border-2 border-white cursor-nwse-resize shadow"
                    />
                    <div
                      onMouseDown={(e) => startRotate(e, item.id)}
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-3 h-3 bg-primary-500 rounded-full border-2 border-white cursor-grab shadow"
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-4 text-xs text-slate-400 flex-wrap">
          <span>Clic pour sélectionner · Maj+clic multi · Glisser rectangle</span>
          <span>R = rotation · Ctrl+D = dupliquer · L = verrouiller · Suppr = supprimer</span>
        </div>
      </div>

      {contextMenu && contextMenuItem && (
        <div
          className="fixed z-50 rounded-lg bg-white shadow-xl border border-slate-200 py-1 min-w-[200px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              setSelectedIds([contextMenuItem.id]);
              setContextMenu(null);
            }}
            className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition"
          >
            <Pencil className="h-4 w-4 text-slate-600" />
            {contextMenuItem.type === 'student' ? 'Modifier l\'élève' : 'Renommer'}
          </button>
          <button
            onClick={() => {
              onChange(items.map((i) => i.id === contextMenuItem.id ? { ...i, locked: !i.locked } : i));
              setContextMenu(null);
            }}
            className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition"
          >
            {contextMenuItem.locked ? <Unlock className="h-4 w-4 text-slate-600" /> : <Lock className="h-4 w-4 text-slate-600" />}
            {contextMenuItem.locked ? 'Déverrouiller' : 'Verrouiller'}
          </button>
          <button
            onClick={() => {
              onChange(items.filter((i) => i.id !== contextMenuItem.id));
              setContextMenu(null);
            }}
            className="flex items-center gap-2 w-full px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 transition"
          >
            <Trash2 className="h-4 w-4" />
            Supprimer du plan
          </button>
        </div>
      )}
    </div>
  );
}
