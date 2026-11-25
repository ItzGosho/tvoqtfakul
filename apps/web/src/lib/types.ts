export type Grades = Record<string, number>;
export type Gender = 'm' | 'f';
export type Column = 'in' | 'close' | 'out' | 'unknown';
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'admin';
  teacherStatus: 'none' | 'pending' | 'approved' | 'rejected';
  school: string | null;
}
export interface Flags {
  registration: boolean;
  teacher_registration: boolean;
  ai_interview: boolean;
  demo_mode: boolean;
  teacher_dashboard: boolean;
}
export interface Programme {
  id: string;
  uni: string;
  name: string;
  faculty: string;
  form: string;
  year: number;
  maxBal: number | null;
  hasMinimums: boolean;
  computable: boolean;
  edited: boolean;
}
export interface ProgrammeDetail extends Programme {
  direction: string;
  formulaText: string;
  expr: string | null;
  computedMax: number | null;
  notes: string;
  source: { url: string; note: string };
  minimums: { year: number; round: string; group: string; minBal: number; sourceUrl: string }[];
  variables: string[];
}
export interface Assessment {
  id?: string;
  error?: string;
  programme: Programme;
  bal: number | null;
  column: Column | null;
  thresholds?: { year: number; round1: number; floor: number } | null;
  paidIn?: boolean | null;
  gapToIn?: number | null;
  breakdown?: { key: string; grade: number; coef: number; points: number }[];
  missing?: { anyOf: string[] }[];
}
export interface Match {
  margin: number;
  in: Assessment[];
  close: Assessment[];
  out: Assessment[];
  unknown: Assessment[];
  notEligible: Assessment[];
}
export interface Fit {
  directions: { code: string; name: string; why: string }[];
  summary: string;
  engine: string;
  at: string;
}
export interface Profile {
  grades: Grades;
  gender: Gender | null;
  targets: string[];
  graduationYear: number | null;
  fit: Fit | null;
}
export interface Overview {
  profile: Profile;
  targets: { margin: number; results: Assessment[] };
  countdown: {
    belDzi: string;
    secondDzi: string;
    daysToBelDzi: number;
    daysToSecondDzi: number;
    dziApplication: string | null;
  };
}
export interface University {
  code: string;
  name: string;
  programmes: number;
  publishesMinimums: boolean;
}
export interface SchoolClass {
  id: string;
  name: string;
  joinCode: string;
  members: number;
  createdAt: string;
}
export interface ClassDashboard {
  class: SchoolClass;
  members: number;
  withGrades: number;
  withTargets: number;
  notStarted: number;
  secondDzi: Record<string, number>;
  targetColumns: Record<string, number>;
  atRisk: { studentId: string; name: string; reasons: string[] }[];
}
export interface Interview {
  id?: string;
  status?: string;
  engine: string;
  reason?: string;
  reply?: string;
  turn: number;
  maxTurns?: number;
  done?: boolean;
  transcript?: { role: 'user' | 'assistant'; text: string }[];
  result?: Fit;
}
export interface Direction {
  code: string;
  name: string;
  areaCode: string;
  areaName: string;
  curricula: number;
}
export interface Plan {
  exam: { date: string; durationMinutes: number; maxPoints: number; passPoints: number };
  weeksLeft: number;
  hoursPerWeek: number;
  taskTypes: Record<string, number>;
  sources: { programme: string; sampleTasks: string; dates: string };
  pastPapers: { year: number; session: string; url: string; keyUrl: string | null }[];
  weeks: { week: number; start: string; focus: string[]; tasks: string[]; hours: number; kind: string }[];
  note: string | null;
}
