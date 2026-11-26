// YP-45 : badge unique standardisé « Compensation », miroir de gradeAdaptedBadgeClass.
// Affiche le nombre de mesures actives (info-bulle : détail via compensationSummary).
export function compensationBadgeClass(): string {
  return 'inline-flex items-center rounded-full bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-medium text-blue-700';
}

export function CompensationBadge({ measures, title }: { measures: number; title?: string }) {
  if (measures <= 0) return null;
  return (
    <span className={compensationBadgeClass()} title={title}>
      {measures > 1 ? `Compensation (${measures})` : 'Compensation'}
    </span>
  );
}
