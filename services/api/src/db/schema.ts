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

export const roleEnum = pgEnum('role', ['student', 'teacher', 'admin']);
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
  /** Увеличава се при смяна на парола/роля → всички стари сесии стават невалидни. */
  tokenVersion: integer('token_version').notNull().default(0),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export type Grades = Record<string, number>;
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
