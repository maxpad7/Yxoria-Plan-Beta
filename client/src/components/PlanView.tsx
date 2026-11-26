import { StudentItem, ClassPlanItem } from '@/lib/api';
import { PlanItemData } from '@/lib/plan-types';
import { PlanObjectIcon } from '@/components/PlanObjectIcon';
import StudentAvatar from '@/components/StudentAvatar';

interface Props {
  plan: ClassPlanItem;
  students: StudentItem[];
  onStudentClick?: (student: StudentItem) => void;
  multiSelectMode?: boolean;
  selectedStudentIds?: number[];
  onToggleStudent?: (studentId: number) => void;
}

function getInitials(firstname: string, lastname: string): string {
  const f = firstname.trim()[0] ?? '';
  const l = lastname.trim()[0] ?? '';
  return (f + l).toUpperCase();
}

export default function PlanView({ plan, students, onStudentClick, multiSelectMode, selectedStudentIds, onToggleStudent }: Props) {
  const items = plan.items as PlanItemData[];
  if (!items || items.length === 0) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-slate-400">
        Plan vide
      </div>
    );
  }

  const selectedSet = new Set(selectedStudentIds ?? []);

  return (
    <div
      className="relative isolate bg-slate-50 border border-slate-200 rounded-lg overflow-hidden"
      style={{ width: '100%', aspectRatio: '3 / 2' }}
    >
      {items.map((item) => {
        const student = item.studentId !== undefined
          ? students.find((s) => s.id === item.studentId)
          : undefined;

        const isStudent = item.type === 'student';
        const isSelected = isStudent && student ? selectedSet.has(student.id) : false;

        return (
          <div
            key={item.id}
            onClick={() => {
              if (!isStudent || !student) return;
              if (multiSelectMode) {
                onToggleStudent?.(student.id);
              } else if (onStudentClick) {
                onStudentClick(student);
              }
            }}
            className="absolute flex items-center justify-center rounded shadow-sm transition"
            style={{
              left: `${(item.x / 900) * 100}%`,
              top: `${(item.y / 600) * 100}%`,
              width: `${(item.width / 900) * 100}%`,
              height: `${(item.height / 600) * 100}%`,
              transform: `rotate(${item.rotation}deg)`,
              backgroundColor: item.color,
              border: isStudent
                ? isSelected
                  ? '3px solid #0ea5e9'
                  : '2px solid #3b82f6'
                : '1px solid rgba(0,0,0,0.1)',
              outline: isSelected ? '2px solid rgba(14,165,233,0.35)' : 'none',
              cursor: isStudent && student && (onStudentClick || onToggleStudent) ? 'pointer' : 'default',
              zIndex: item.zIndex ?? 0,
            }}
            title={isStudent && student ? `${student.firstname} ${student.lastname}` : item.label}
          >
            {isStudent && student ? (
              // YP-56 : photo (si activée et disponible) sinon initiales sur le fond de la case.
              student.photo_url ? (
                <StudentAvatar student={student} fill />
              ) : (
                <span className="text-[10px] font-bold text-white">
                  {getInitials(student.firstname, student.lastname)}
                </span>
              )
            ) : (
              <PlanObjectIcon type={item.type} size={16} color="rgba(255,255,255,0.8)" />
            )}
          </div>
        );
      })}
    </div>
  );
}
