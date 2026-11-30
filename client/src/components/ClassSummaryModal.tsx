import { useEffect, useState } from 'react';
import { X, Loader2, GraduationCap, Users } from 'lucide-react';
import { studentsApi, type ClassTeamMemberData, type StudentItem } from '@/lib/api';

// YP-75 — Fiche récapitulative d'une classe : élèves à gauche, enseignants à droite.
export default function ClassSummaryModal({
  classId,
  className,
  level,
  cycle,
  team,
  onClose,
}: {
  classId: number;
  className: string;
  level: string;
  cycle?: string;
  team: ClassTeamMemberData[];
  onClose: () => void;
}) {
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    studentsApi.list(classId)
      .then((data) => { if (!cancelled) setStudents(data); })
      .catch(() => { if (!cancelled) setStudents([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [classId]);

  const sortedStudents = [...students].sort(
    (a, b) => a.lastname.localeCompare(b.lastname, 'fr') || a.firstname.localeCompare(b.firstname, 'fr')
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <GraduationCap className="h-5 w-5 text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Classe : {className}</h2>
              <p className="text-xs text-slate-400">{level}{cycle ? ` · ${cycle}` : ''}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-slate-300" />
          </div>
        ) : (
          <div className="grid flex-1 gap-0 overflow-y-auto sm:grid-cols-2">
            {/* Élèves */}
            <div className="border-b border-slate-100 px-6 py-5 sm:border-b-0 sm:border-r">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <Users className="h-4 w-4" />
                Élèves
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium normal-case text-slate-500">
                  {sortedStudents.length}
                </span>
              </h3>
              {sortedStudents.length === 0 ? (
                <p className="text-sm text-slate-400">Aucun élève dans cette classe.</p>
              ) : (
                <ul className="space-y-1.5">
                  {sortedStudents.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 transition hover:bg-slate-50">
                      <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary-400" />
                      {s.firstname} {s.lastname}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Enseignants / professionnels */}
            <div className="px-6 py-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <GraduationCap className="h-4 w-4" />
                Enseignants
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium normal-case text-slate-500">
                  {team.length}
                </span>
              </h3>
              {team.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Aucun professionnel rattaché. Ajoutez-les via « Modifier » puis « Équipe de classe ».
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {team.map((m, idx) => (
                    <li key={idx} className="rounded-lg px-2 py-1.5 transition hover:bg-slate-50">
                      <p className="text-sm text-slate-700">{m.name || '—'}</p>
                      {m.role && <p className="text-xs text-slate-400">{m.role}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
