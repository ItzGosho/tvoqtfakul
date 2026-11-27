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
  preferences: Preferences;
  grades: Grades;
  gender: Gender | null;
  targets: string[];
  graduationYear: number | null;
  fit: Fit | null;
}
export interface Overview {
  steps: { id: StepId; title: string; done: boolean }[];
  next: StepId;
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

export type StepId = 'direction' | 'grades' | 'targets' | 'secondDzi' | 'prepare';
export interface Preferences {
  cities: string[];
  needsDorm: boolean | null;
  workWhileStudying: boolean | null;
  abroad: boolean | null;
}
export interface DiscoverQuestion {
  id: string;
  title: string;
  hint?: string;
  type: 'single' | 'multi';
  max?: number;
  optional: boolean;
  options: { id: string; label: string }[];
}
export type DiscoverAnswers = Record<string, string | string[]>;
export interface UniversitySummary {
  code: string;
  name: string;
  country: string;
  city: { id: string; name: string };
  website: string | null;
  dorms: { available: boolean | null; priceEur: { min: number; max: number } | null };
  workStudyForms: string[];
}
export interface RecommendedProgramme {
  id: string;
  name: string;
  form: string;
  directionCode: string | null;
  bal: number | null;
  column: Column | null;
  gapToIn: number | null;
  missing: { anyOf: string[] }[];
}
export interface UniversityMatch extends UniversitySummary {
  programmes: RecommendedProgramme[];
  columns: Record<Column | 'missingGrades', number>;
  reasons: string[];
  warnings: string[];
  score: number;
}
export interface Recommendations {
  directions: { code: string; name: string; why?: string }[];
  preferences: Preferences;
  gradesUsed: boolean;
  universities: UniversityMatch[];
  abroad: (UniversitySummary & { programmes: { id: string; name: string }[] })[];
  note: string;
  saved?: boolean;
}
export interface AdmissionStep {
  title: string;
  start: string | null;
  end: string | null;
  url?: string | null;
  reference?: boolean;
}
export interface Admission {
  summary: string;
  requirements: { kind: string; title: string; detail?: string; keys?: string[] }[];
  formula: { text: string; expr: string | null; maxBal: number | null } | null;
  steps: AdmissionStep[];
  sourceUrl: string | null;
}
export interface ProgrammeOverview {
  programme: ProgrammeDetail;
  direction: { code: string; name: string } | null;
  university: UniversitySummary;
  city: { id: string; name: string } | null;
  curriculum: {
    years: number | null;
    subjectsYear1: { name: string; semester: number | null; ects: number | null; type: string }[];
    sourceUrl: string | null;
    notes: string | null;
  } | null;
  history: { year: number; firstRoundMin: number | null; paidMin: number | null; sourceUrl: string | null }[];
  admission: Admission;
  you: {
    bal: number | null;
    column: Column | null;
    gapToIn: number | null;
    paidIn: boolean | null;
    thresholds: Assessment['thresholds'];
    breakdown: { key: string; name: string; grade: number; coef: number; points: number }[];
    missing: { anyOf: string[]; names: string[] }[];
    need: { key: string; name: string; current: number | null; grade: number }[];
  } | null;
}
export interface SourcedNumber {
  value?: number | null;
  min?: number | null;
  max?: number | null;
  median?: number | null;
  note?: string;
  year?: number;
  period?: string;
  sourceUrl: string;
  medianSourceUrl?: string;
}
export interface CityDetail {
  id: string;
  name: string;
  population?: SourcedNumber;
  costs?: Record<string, SourcedNumber>;
  jobs?: {
    studentJobs: string;
    studentJobsSourceUrls: string[];
    unemploymentRate?: SourcedNumber;
    averageMonthlyWageEur?: SourcedNumber;
  };
  life?: { category: string; text: string; sourceUrl: string }[];
  transport?: string;
  transportSourceUrl?: string;
  universities: UniversitySummary[];
}
export interface UniversityDetail {
  code: string;
  name: string;
  website: string | null;
  city: CityDetail;
  dorms: {
    available: boolean | null;
    summary: string | null;
    eligibility?: string | null;
    howToApply?: string | null;
    sourceUrls: string[];
  } | null;
  workStudy: { forms: string[]; summary: string | null; careerCenterUrl?: string | null; sourceUrls: string[] } | null;
  directions: { code: string | null; name: string; programmes: Programme[] }[];
  calendar: AdmissionStep[];
}
