export interface StatCardData {
  label: string;
  value: number;
  icon: 'classes' | 'students' | 'absences';
  accent: 'teal' | 'blue' | 'amber';
}

export interface JournalEntry {
  id: number;
  time: string;
  class_name: string;
  text: string;
  type: 'info' | 'warning' | 'success';
}

export interface Observation {
  id: number;
  student_name: string;
  class_name: string;
  text: string;
  date: string;
  positive: boolean;
}

export interface Homework {
  id: number;
  subject: string;
  class_name: string;
  due_date: string;
  done: boolean;
}

export interface DashboardData {
  stats: StatCardData[];
  journal: JournalEntry[];
  observations: Observation[];
  homework: Homework[];
}
