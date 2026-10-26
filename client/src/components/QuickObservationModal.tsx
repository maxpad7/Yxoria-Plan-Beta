import { useState, useEffect } from 'react';
import {
  X, User, BookOpen, Clock, Calendar,
  CheckCircle2, AlertCircle, TrendingUp, TrendingDown,
} from 'lucide-react';
import { perObjectivesApi, type PerObjectiveItem } from '@/lib/api';
import type { StudentItem } from '@/lib/api';
import type { LessonContent } from '@/lib/journal-types';

const VALIDATION_OPTIONS = [
  { value: 'atteint', label: 'Atteint', textColor: 'text-green-700', bgColor: 'bg-green-50', borderColor: 'border-green-300' },
  { value: 'en_voie', label: 'En voie d\'acquisition', textColor: 'text-yellow-700', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-300' },
  { value: 'difficultes', label: 'Avec difficultés', textColor: 'text-orange-700', bgColor: 'bg-orange-50', borderColor: 'border-orange-300' },
  { value: 'non_atteint', label: 'Non atteint', textColor: 'text-danger-700', bgColor: 'bg-danger-50', borderColor: 'border-danger-300' },
] as const;

const TRANSVERSAL_CAPABILITIES = [
  'Communication',
  'Collaboration',
  'Stratégies d\'apprentissage',
  'Pensée créatrice',
  'Démarche réflexive',
  'Autre',
] as const;

export interface QuickObservationResult {
  text: string;
  validation: string;
  transversal_capability: string;
  custom_capability: string;
}

interface Props {
  student: StudentItem;
  className: string;
  lessonDate: string;
  startTime: string;
  endTime: string;
  day: string;
  discipline: string;
  content: LessonContent;
  onSave: (result: QuickObservationResult) => void;
  onClose: () => void;
}

export default function QuickObservationModal({
  student,
  className,
  lessonDate,
  startTime,
  endTime,
  day,
  discipline,
  content,
  onSave,
  onClose,
}: Props) {
  const [text, setText] = useState('');
  const [validation, setValidation] = useState('');
  const [transversalCapability, setTransversalCapability] = useState('');
  const [customCapability, setCustomCapability] = useState('');
  const [perObjectives, setPerObjectives] = useState<PerObjectiveItem[]>([]);

  useEffect(() => {
    perObjectivesApi.list().then((res) => setPerObjectives(res)).catch(() => {});
  }, []);

  const dateLabel = new Date(lessonDate + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  function handleSubmit() {
    onSave({ text, validation, transversal_capability: transversalCapability, custom_capability: customCapability });
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[90vh] overflow-y-auto ring-1 ring-black/5">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-white">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
              <User className="h-4 w-4 text-primary-600" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Nouvelle observation</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 transition hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2 text-sm">
            <div className="flex items-center gap-2 text-slate-700">
              <User className="h-4 w-4 text-slate-400 flex-shrink-0" />
              <span className="font-medium">{student.firstname} {student.lastname}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <BookOpen className="h-4 w-4 text-slate-400 flex-shrink-0" />
              <span>Classe : {className || '—'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Calendar className="h-4 w-4 text-slate-400 flex-shrink-0" />
              <span>{day} {dateLabel}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Clock className="h-4 w-4 text-slate-400 flex-shrink-0" />
              <span>{startTime} – {endTime}</span>
            </div>
            <div className="text-slate-600">
              <span className="font-medium">Discipline : </span>
              <span>{discipline || '—'}</span>
            </div>
          </div>

          {(content.per_objectives.length > 0 || content.operational_objectives) && (
            <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
              {content.per_objectives.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Objectifs PER</div>
                  <ul className="text-xs text-slate-600 space-y-0.5 list-disc list-inside">
                    {content.per_objectives.map((code) => {
                      const obj = perObjectives.find((o) => o.code === code);
                      return <li key={code}>{obj ? `${obj.code} — ${obj.title}` : code}</li>;
                    })}
                  </ul>
                </div>
              )}
              {content.operational_objectives && (
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">Objectifs opérationnels</div>
                  <div className="text-xs text-slate-600 whitespace-pre-wrap">{content.operational_objectives}</div>
                </div>
              )}
            </div>
          )}

          {/* Validation de l'objectif */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Validation de l'objectif</label>
            <div className="grid grid-cols-2 gap-2">
              {VALIDATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setValidation(validation === opt.value ? '' : opt.value)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium border-2 transition ${
                    validation === opt.value
                      ? `${opt.bgColor} ${opt.textColor} ${opt.borderColor}`
                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {opt.value === 'atteint' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {opt.value === 'en_voie' && <TrendingUp className="h-3.5 w-3.5" />}
                  {opt.value === 'difficultes' && <TrendingDown className="h-3.5 w-3.5" />}
                  {opt.value === 'non_atteint' && <AlertCircle className="h-3.5 w-3.5" />}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Capacités transversales */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Capacités transversales</label>
            <div className="flex flex-wrap gap-2">
              {TRANSVERSAL_CAPABILITIES.map((cap) => (
                <button
                  key={cap}
                  onClick={() => setTransversalCapability(transversalCapability === cap ? '' : cap)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
                    transversalCapability === cap
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cap}
                </button>
              ))}
            </div>
            {transversalCapability === 'Autre' && (
              <input
                type="text"
                value={customCapability}
                onChange={(e) => setCustomCapability(e.target.value)}
                placeholder="Capacité personnalisée..."
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
              />
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Observation</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Saisissez votre observation..."
              rows={4}
              autoFocus
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-400 resize-y"
            />
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 bg-white">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            onClick={handleSubmit}
            disabled={!text.trim()}
            className="btn btn-md btn-primary"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}
