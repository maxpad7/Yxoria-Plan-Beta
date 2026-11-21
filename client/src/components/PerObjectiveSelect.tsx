import { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, Check, Filter, Loader2 } from 'lucide-react';
import { perObjectivesApi, PER_CYCLES, PER_DISCIPLINES, type PerObjectiveItem } from '@/lib/api';

interface Props {
  selected: string[];
  onChange: (codes: string[]) => void;
  disciplines?: string[];
  defaultCycle?: string;
}

export default function PerObjectiveSelect({ selected, onChange, disciplines, defaultCycle }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  // YP-33 P2 : cycle imposé par la classe du journal (aucun filtre si la classe n'a pas de cycle)
  const [cycleFilter, setCycleFilter] = useState<string>(defaultCycle ?? '');
  const [disciplineFilter, setDisciplineFilter] = useState<string>('');
  const [objectives, setObjectives] = useState<PerObjectiveItem[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || objectives.length > 0) return;
    setLoading(true);
    perObjectivesApi.list()
      .then((data) => setObjectives(data))
      .catch(() => setObjectives([]))
      .finally(() => setLoading(false));
  }, [open, objectives.length]);

  const filtered = useMemo(() => {
    let pool = objectives;
    if (cycleFilter) pool = pool.filter((o) => o.cycle === cycleFilter);
    if (disciplineFilter) pool = pool.filter((o) => o.discipline === disciplineFilter);
    else if (disciplines && disciplines.length > 0) pool = pool.filter((o) => disciplines.includes(o.discipline));
    const q = search.toLowerCase().trim();
    if (q) {
      pool = pool.filter(
        (o) => o.code.toLowerCase().includes(q) || o.title.toLowerCase().includes(q),
      );
    }
    return pool;
  }, [objectives, cycleFilter, disciplineFilter, disciplines, search]);

  const selectedMap = useMemo(() => {
    const map = new Map<string, PerObjectiveItem>();
    for (const o of objectives) {
      if (selected.includes(o.code)) map.set(o.code, o);
    }
    return map;
  }, [objectives, selected]);

  function toggle(code: string) {
    if (selected.includes(code)) {
      onChange(selected.filter((c) => c !== code));
    } else {
      onChange([...selected, code]);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div
        onClick={() => setOpen(true)}
        className="min-h-[42px] w-full rounded-lg border border-slate-200 px-2 py-1.5 cursor-text flex flex-wrap gap-1 items-center focus-within:border-primary-400 focus-within:ring-1 focus-within:ring-primary-400"
      >
        {selected.length === 0 && (
          <span className="text-sm text-slate-400 px-1">Rechercher et sélectionner des objectifs PER...</span>
        )}
        {selected.map((code) => {
          const obj = selectedMap.get(code);
          return (
            <span
              key={code}
              className="inline-flex items-center gap-1 rounded-md bg-primary-50 border border-primary-200 px-2 py-0.5 text-xs font-medium text-primary-700"
            >
              <span className="text-primary-500 font-mono text-[10px]">{code}</span>
              {obj && obj.title.length > 30 ? obj.title.slice(0, 30) + '…' : obj?.title ?? ''}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); toggle(code); }}
                className="text-primary-400 hover:text-primary-700"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        })}
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg max-h-80 overflow-hidden flex flex-col">
          <div className="relative p-2 border-b border-slate-100">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par code ou mot-clé..."
              autoFocus
              className="w-full rounded-md border border-slate-200 pl-8 pr-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 border-b border-slate-50 bg-slate-50/50">
            <Filter className="h-3 w-3 text-slate-400 flex-shrink-0" />
            {defaultCycle ? (
              <span className="text-xs font-medium text-slate-600 px-1">{defaultCycle}</span>
            ) : (
              <select
                value={cycleFilter}
                onChange={(e) => setCycleFilter(e.target.value)}
                className="text-xs rounded-md border border-slate-200 px-2 py-1 text-slate-600 focus:border-primary-400 focus:outline-none"
              >
                <option value="">Tous cycles</option>
                {PER_CYCLES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            <select
              value={disciplineFilter}
              onChange={(e) => setDisciplineFilter(e.target.value)}
              className="text-xs rounded-md border border-slate-200 px-2 py-1 text-slate-600 focus:border-primary-400 focus:outline-none"
            >
              <option value="">Toutes disciplines</option>
              {PER_DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            {(cycleFilter || disciplineFilter) && (
              <button
                type="button"
                onClick={() => { setCycleFilter(defaultCycle ?? ''); setDisciplineFilter(''); }}
                className="text-xs text-slate-400 hover:text-slate-600"
              >
                Effacer
              </button>
            )}
          </div>

          <div className="overflow-y-auto flex-1">
            {loading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-slate-300" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-sm text-slate-400">
                Aucun objectif trouvé
              </div>
            ) : (
              filtered.map((obj) => {
                const isSelected = selected.includes(obj.code);
                return (
                  <button
                    key={`${obj.code}-${obj.id}`}
                    type="button"
                    onClick={() => toggle(obj.code)}
                    className={`flex items-start justify-between w-full px-3 py-2 text-sm text-left transition hover:bg-slate-50 ${
                      isSelected ? 'bg-primary-50/50' : ''
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-semibold text-primary-600 bg-primary-50 rounded px-1 py-0.5">{obj.code}</span>
                        <span className="text-[10px] text-slate-400">{obj.discipline}</span>
                        <span className="text-[10px] text-slate-300">{obj.cycle}</span>
                      </div>
                      <span className={`mt-0.5 block text-sm ${isSelected ? 'text-primary-700' : 'text-slate-700'}`}>{obj.title}</span>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-primary-600 flex-shrink-0 mt-1" />}
                  </button>
                );
              })
            )}
          </div>

          {selected.length > 0 && (
            <div className="border-t border-slate-100 p-2">
              <button
                type="button"
                onClick={() => onChange([])}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-700 py-1"
              >
                Tout désélectionner
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
