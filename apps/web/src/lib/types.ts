export type Grades = Record<string, number>;
export type Gender = 'm' | 'f';
export type Column = 'in' | 'close' | 'out' | 'unknown';
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'admin' | 'consultant';
  teacherStatus: 'none' | 'pending' | 'approved' | 'rejected';
  school: string | null;
  consultantUni?: string | null;
  consultantTitle?: string | null;
}
export interface Flags {
  registration: boolean;
  teacher_registration: boolean;
  ai_interview: boolean;
  demo_mode: boolean;
  teacher_dashboard: boolean;
  consultants?: boolean;
  assistant?: boolean;
}
export interface Programme {
  id: string;
  uni: string;
  name: string;
  faculty: string;
  form: string;
  year: number;
  directionCode?: string | null;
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
  /** null, докато ученикът не е попълнил предпочитания (нов профил). */
  preferences: Preferences | null;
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
  hasProgrammes?: boolean;
  summary?: string | null;
  schoolSubjects?: string[];
  note?: string | null;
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
  essayCriteria: EssayCriteria;
}

/** Критерии за оценяване на задача 41 (есе или интерпретативно съчинение), общо 30 точки. */
export interface EssayCriteria {
  task: string;
  maxPoints: number;
  sourceUrl: string;
  parametersUrl: string;
  note: string;
  types: { name: string; groups: { name: string; points: number; items: { text: string; max: number }[] }[] }[];
}

export type StepId = 'direction' | 'grades' | 'targets' | 'secondDzi' | 'prepare';
export interface Preferences {
  cities: string[];
  needsDorm: boolean | null;
  workWhileStudying: boolean | null;
  abroad: boolean | null;
}
export const NO_PREFERENCES: Preferences = { cities: [], needsDorm: null, workWhileStudying: null, abroad: null };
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
export interface DirectionPick {
  id: string;
  name: string;
  form: string;
  uni: string;
  uniName: string;
  city: { id: string; name: string };
  bal: number | null;
  column: 'in' | 'close' | 'out' | 'unknown' | null;
  /** null = не е избран град. */
  inChosenCity?: boolean | null;
  /** Точно за избора в теста (напр. английска филология при „Английски език“); липсва, ако изборът не уточнява. */
  forYou?: boolean;
}
export interface Recommendations {
  directions: {
    code: string;
    name: string;
    why?: string;
    warning?: string | null;
    summary?: string | null;
    programmes?: DirectionPick[];
    more?: number;
    /** Имената на избраните градове; null = не е избран град. */
    chosenCities?: string[] | null;
    /** Колко специалности от направлението има в избраните градове. */
    inChosenCities?: number | null;
    /** За какво са първите специалности и колко такива има общо (0 = не се учи в нашите университети). */
    focus?: { label: string; found: number } | null;
  }[];
  abroadNote?: string;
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
  amenities: UniversityAmenities | null;
  contact: Contact | null;
}
type Src<T> = (T & { sourceUrl?: string | null }) | null;
export interface UniversityAmenities {
  checkedAt: string | null;
  dormPrices: Src<{
    min: number | null;
    max: number | null;
    currency: string | null;
    per: string | null;
    year: string | null;
    note?: string | null;
  }>;
  workAndStudy: {
    forms?: string[];
    individualPlan?: Src<{ available: boolean | null; summary: string | null }>;
    note?: string | null;
  } | null;
  fees: { summary?: string | null; sourceUrl?: string | null } | null;
  scholarships: Src<{ summary: string | null }>;
  erasmus: Src<{ available: boolean | null; summary: string | null }>;
  careerCenter: Src<{ available: boolean | null; summary: string | null; url?: string | null }>;
  studentLife: Src<{ sport?: string | null; clubs?: string | null; canteen?: string | null }>;
  accessibility: Src<{ summary: string | null }>;
  gaps: string[];
}

export interface Sourced {
  title: string;
  url: string;
}
export interface DirectionProfile {
  code: string;
  name: string;
  summary: string;
  whatYouStudy: string[];
  years: { bachelor: number | null; master: number | null; integratedMaster: number | null; note: string | null };
  careers: { title: string; nkpd: string | null }[];
  employment: { indicator: string; value: string; unit: string; year: number | null; sourceUrl: string | null }[];
  goodFit: { text: string; basis: string }[];
  mayNotLike: { text: string; basis: string }[];
  schoolSubjects: string[];
  sources: Sourced[];
  gaps: string[];
  checkedAt: string | null;
  fitLabel: string;
}
export interface AmenitySummary {
  dorms: boolean | null;
  dormPrice: {
    min: number | null;
    max: number | null;
    currency: string | null;
    per: string | null;
    year: string | null;
    sourceUrl?: string | null;
  } | null;
  forms: string[];
  individualPlan: boolean | null;
  fee: {
    directionCode: string;
    stateFundedPerYear: number | null;
    paidPerYear: number | null;
    currency: string | null;
    year: string | null;
    note?: string | null;
    sourceUrl: string | null;
  } | null;
  scholarships: boolean | null;
  erasmus: boolean | null;
  careerCenter: boolean | null;
  accessibility: boolean | null;
  checkedAt: string | null;
}
export interface Contact {
  uni: string;
  name: string;
  email: string | null;
  phone: string | null;
  url: string | null;
  sourceUrl?: string | null;
}
export interface WhereToStudy {
  uni: string;
  uniName: string;
  city: string | null;
  programmes: { id: string; name: string; form: string }[];
  amenities: AmenitySummary;
  contact: Contact;
}
export interface Escalation {
  uni: string | null;
  uniName: string | null;
  target: 'uni' | 'general' | 'none';
  consultants: number;
  online: boolean;
  needsLogin: boolean;
  contact: Contact | null;
}
export interface AssistantAnswer {
  answered: boolean;
  answer: string;
  sources: Sourced[];
  web?: boolean;
  escalate: Escalation | null;
  engine: 'claude' | 'demo';
  remaining: number | null;
  expiresInHours: number;
}
export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  sources?: Sourced[];
  /** Намерено с търсене в официалните сайтове, не в проверените данни на сайта. */
  web?: boolean;
  escalate?: Escalation | null;
  at: string;
}
export type AskContext =
  | { kind: 'direction' | 'programme' | 'university'; id: string }
  | { kind: 'compare'; ids: string[] }
  | { kind: 'general' };
export interface ConsultantCard {
  id: string;
  name: string;
  title: string | null;
  uni: string | null;
  uniName: string | null;
  hours: { day: number; from: string; to: string }[];
  hoursText: string;
  online: boolean;
}
export interface MyQuestion {
  id: string;
  uni: string | null;
  uniName: string | null;
  text: string;
  context: string | null;
  status: 'open' | 'answered' | 'closed' | 'reported';
  answer: string | null;
  answeredAt: string | null;
  seenAt: string | null;
  createdAt: string;
  answeredByName: string | null;
  answeredByTitle: string | null;
}
export interface InboxQuestion {
  id: string;
  uni: string | null;
  text: string;
  context: string | null;
  sharedDirections: { code: string; name: string }[] | null;
  status: MyQuestion['status'];
  answer: string | null;
  answeredAt: string | null;
  createdAt: string;
  askerFirstName: string;
}
