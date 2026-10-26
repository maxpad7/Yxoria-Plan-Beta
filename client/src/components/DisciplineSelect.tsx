import { useState, useRef, useEffect } from 'react';
import { Search, X, Check, Plus } from 'lucide-react';
import { OTHER_DISCIPLINE } from '@/lib/schedule-types';

interface Props {
  selected: string[];
  onChange: (disciplines: string[]) => void;
  availableDisciplines: string[];
  customDiscipline?: string;
  onCustomChange?: (value: string) => void;
}

export default function DisciplineSelect({ selected, onChange, availableDisciplines, customDiscipline, onCustomChange }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const hasOther = selected.includes(OTHER_DISCIPLINE);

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

  const filtered = availableDisciplines.filter((d) =>
    d.toLowerCase().includes(search.toLowerCase()),
  );

  const searchTrim = search.trim();
  const customMatches = searchTrim &&
    !availableDisciplines.some((d) => d.toLowerCase() === searchTrim.toLowerCase());

  function toggle(discipline: string) {
    if (selected.includes(discipline)) {
      onChange(selected.filter((d) => d !== discipline));
      if (discipline === OTHER_DISCIPLINE && onCustomChange) {
        onCustomChange('');
      }
    } else {
      onChange([...selected, discipline]);
    }
  }

  function addCustom() {
    const val = search.trim();
    if (val && !selected.includes(val)) {
      onChange([...selected, val]);
    }
    setSearch('');
  }

  return (
    <div ref={containerRef} className="relative">
      <div
        onClick={() => setOpen(true)}
        className="min-h-[42px] w-full rounded-lg border border-slate-200 px-2 py-1.5 cursor-text flex flex-wrap gap-1 items-center focus-within:border-primary-400 focus-within:ring-1 focus-within:ring-primary-400"
      >
        {selected.length === 0 && (
          <span className="text-sm text-slate-400 px-1">Sélectionner des disciplines...</span>
        )}
        {selected.map((d) => (
          <span
            key={d}
            className="inline-flex items-center gap-1 rounded-md bg-primary-50 border border-primary-200 px-2 py-0.5 text-xs font-medium text-primary-700"
          >
            {d === OTHER_DISCIPLINE && customDiscipline ? customDiscipline : d}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); toggle(d); }}
              className="text-primary-400 hover:text-primary-700"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>

      {hasOther && onCustomChange && (
        <div className="mt-2">
          <input
            type="text"
            value={customDiscipline ?? ''}
            onChange={(e) => onCustomChange(e.target.value)}
            placeholder="Nom de la discipline (ex: Médiation, Soutien, Projet d'école...)"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
          />
        </div>
      )}

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg max-h-64 overflow-hidden flex flex-col">
          <div className="relative p-2 border-b border-slate-100">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher une discipline..."
              autoFocus
              className="w-full rounded-md border border-slate-200 pl-8 pr-3 py-1.5 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
          </div>

          <div className="overflow-y-auto flex-1">
            {filtered.length === 0 && !customMatches && (
              <div className="px-3 py-4 text-center text-sm text-slate-400">
                Aucune discipline trouvée
              </div>
            )}

            {filtered.map((d) => {
              const isSelected = selected.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggle(d)}
                  className={`flex items-center justify-between w-full px-3 py-2 text-sm text-left transition hover:bg-slate-50 ${
                    isSelected ? 'bg-primary-50/50 text-primary-700' : 'text-slate-700'
                  }`}
                >
                  <span>{d}</span>
                  {isSelected && <Check className="h-4 w-4 text-primary-600" />}
                </button>
              );
            })}

            {(customMatches || (searchTrim && filtered.length === 0)) && (
              <button
                type="button"
                onClick={addCustom}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-left text-primary-700 border-t border-slate-100 transition hover:bg-primary-50"
              >
                <Plus className="h-4 w-4" />
                Ajouter « {searchTrim} »
              </button>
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
