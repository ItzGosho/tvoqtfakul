/**
 * Схема на базата (PostgreSQL, Drizzle ORM). Миграциите в `drizzle/` се генерират от този файл
 * с `npm run db:generate`.
 *
 * Принцип за лични данни: пазим само каквото е нужно за функцията. AI разговорът се изтрива след
 * края на интервюто; остава само структурираният резултат (`profiles.fit`).
 */
import {
  bigserial,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['student', 'teacher', 'admin', 'consultant']);
export const questionStatusEnum = pgEnum('question_status', ['open', 'answered', 'closed', 'reported']);
export const teacherStatusEnum = pgEnum('teacher_status', ['none', 'pending', 'approved', 'rejected']);
export const interviewStatusEnum = pgEnum('interview_status', ['active', 'done', 'aborted']);

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  role: roleEnum('role').notNull().default('student'),
  teacherStatus: teacherStatusEnum('teacher_status').notNull().default('none'),
  school: text('school'),
  /** Блокиран от администратор: не може да влиза и да пише. */
  blocked: boolean('blocked').notNull().default(false),
  /** Кариерен консултант: университет (код) или null = общ консултант. */
  consultantUni: text('consultant_uni'),
  consultantTitle: text('consultant_title'),
  /** Линк към официална страница, на която е посочен като служител (проверява се от администратора). */
  consultantProofUrl: text('consultant_proof_url'),
  consultantHours: jsonb('consultant_hours').$type<WorkingHours>(),
  /** Увеличава се при смяна на парола/роля → всички стари сесии стават невалидни. */
  tokenVersion: integer('token_version').notNull().default(0),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export type Grades = Record<string, number>;

/** Седмично работно време: ден 1 = понеделник … 7 = неделя, часове „ЧЧ:ММ“ (Европа/София). */
export type WorkingHours = { day: number; from: string; to: string }[];
export interface FitResult {
  directions: { code: string; name: string; why: string }[];
  summary: string;
  engine: 'claude' | 'demo' | 'quiz';
  at: string;
}

/** Какво е важно за ученика освен интересите: къде, общежитие, работа, чужбина. null = не е отговорил. */
export interface Preferences {
  /** Градове, в които би учил (id от data/places/cities.json); празно = без значение. */
  cities: string[];
  needsDorm: boolean | null;
  workWhileStudying: boolean | null;
  abroad: boolean | null;
}

export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  grades: jsonb('grades').$type<Grades>().notNull().default({}),
  gender: text('gender').$type<'m' | 'f'>(),
  /** Целеви специалности: id-та от услугата за бал (напр. "su-pravo-redovna"). */
  targets: jsonb('targets').$type<string[]>().notNull().default([]),
  graduationYear: integer('graduation_year'),
  fit: jsonb('fit').$type<FitResult>(),
  preferences: jsonb('preferences').$type<Preferences>(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const classes = pgTable(
  'classes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    teacherId: uuid('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinCode: text('join_code').notNull().unique(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('classes_teacher_idx').on(t.teacherId)],
);

export const classMembers = pgTable(
  'class_members',
  {
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Изрично съгласие учителят да вижда името при риск. Без него няма членство. */
    consentAt: ts('consent_at').notNull(),
    joinedAt: ts('joined_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.studentId] }), index('class_members_student_idx').on(t.studentId)],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    before: jsonb('before'),
    after: jsonb('after'),
    ip: text('ip'),
    at: ts('at').notNull().defaultNow(),
  },
  (t) => [index('audit_at_idx').on(t.at)],
);

export const featureFlags = pgTable('feature_flags', {
  key: text('key').primaryKey(),
  enabled: boolean('enabled').notNull(),
  description: text('description').notNull().default(''),
  /** Видим ли е за интерфейса без вход (GET /api/flags). */
  public: boolean('public').notNull().default(true),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export interface Turn {
  role: 'user' | 'assistant';
  text: string;
}

export const aiInterviews = pgTable(
  'ai_interviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: interviewStatusEnum('status').notNull().default('active'),
    /** Разговорът, само докато интервюто тече. Изчиства се при край. */
    transcript: jsonb('transcript').$type<Turn[]>().notNull().default([]),
    turns: integer('turns').notNull().default(0),
    engine: text('engine').$type<'claude' | 'demo'>().notNull(),
    result: jsonb('result').$type<FitResult>(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('ai_interviews_user_idx').on(t.userId, t.createdAt)],
);

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull(),
    outputTokens: integer('output_tokens').notNull(),
    cacheReadTokens: integer('cache_read_tokens').notNull().default(0),
    cacheWriteTokens: integer('cache_write_tokens').notNull().default(0),
    costUsd: doublePrecision('cost_usd').notNull(),
    at: ts('at').notNull().defaultNow(),
  },
  (t) => [index('ai_usage_at_idx').on(t.at)],
);

/** Въпрос от кандидат към кариерен консултант (с изчакване). */
export const consultantQuestions = pgTable(
  'consultant_questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    askerId: uuid('asker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Университет, за който е въпросът; null = общ въпрос. */
    uni: text('uni'),
    /** Консултантът, към когото е насочен; null = първият свободен от университета или общ. */
    consultantId: uuid('consultant_id').references(() => users.id, { onDelete: 'set null' }),
    text: text('text').notNull(),
    /** Къде е питал (напр. „Право, СУ“), за контекст. */
    context: text('context'),
    /** Направленията на кандидата, само ако е отметнал „Покажи моите посоки“. */
    sharedDirections: jsonb('shared_directions').$type<{ code: string; name: string }[]>(),
    status: questionStatusEnum('status').notNull().default('open'),
    answer: text('answer'),
    answeredBy: uuid('answered_by').references(() => users.id, { onDelete: 'set null' }),
    answeredAt: ts('answered_at'),
    seenAt: ts('seen_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('questions_asker_idx').on(t.askerId), index('questions_uni_idx').on(t.uni, t.status)],
);

export interface AssistantMessage {
  role: 'user' | 'assistant';
  text: string;
  sources?: { title: string; url: string }[];
  /** Отговорът е от търсене в официалните сайтове, не от проверените ни данни. */
  web?: boolean;
  escalate?: {
    uni: string | null;
    uniName: string | null;
    /** uni = консултант на университета; general = общ консултант; none = само официалният контакт. */
    target: 'uni' | 'general' | 'none';
    consultants: number;
    online: boolean;
    needsLogin: boolean;
    contact: { uni: string; name: string; email: string | null; phone: string | null; url: string | null } | null;
  } | null;
  at: string;
}

/** Разговор на влязъл потребител с AI помощника. Изтрива се 6 часа след последното съобщение (гостите го пазят само в браузъра). */
export const assistantChats = pgTable(
  'assistant_chats',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    messages: jsonb('messages').$type<AssistantMessage[]>().notNull().default([]),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('assistant_updated_idx').on(t.updatedAt)],
);

/** Брой въпроси на гост към AI помощника за деня (лимит 20, после – регистрация). Ключ: бисквитка или IP. */
export const assistantGuestUsage = pgTable(
  'assistant_guest_usage',
  {
    guestKey: text('guest_key').notNull(),
    day: text('day').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.guestKey, t.day] })],
);

/**
 * Интерес към направленията (за „най-популярните“ в менюто за сравнение): само брой на ден, без кой.
 * Отваряне на „Какво представлява“, добавяне за сравнение и резултат от теста; един човек – един глас на ден.
 */
export const directionInterest = pgTable(
  'direction_interest',
  {
    directionCode: text('direction_code').notNull(),
    day: text('day').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.directionCode, t.day] })],
);
