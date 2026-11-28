import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { featureFlags } from '../db/schema.js';

/** Флагове по подразбиране. Създават се при старт, ако ги няма; после се сменят от админ панела. */
export const DEFAULT_FLAGS = [
  { key: 'registration', enabled: true, public: true, description: 'Регистрация на нови потребители' },
  {
    key: 'teacher_registration',
    enabled: false,
    public: true,
    description: 'Заявки за учителски профил (скрито: ролята е заменена от кариерен консултант)',
  },
  { key: 'consultants', enabled: true, public: true, description: 'Кариерни консултанти: регистрация и въпроси' },
  {
    key: 'assistant',
    enabled: true,
    public: true,
    description: 'AI помощник за въпроси за специалности и университети',
  },
  { key: 'ai_interview', enabled: true, public: true, description: 'AI интервю за насока' },
  {
    key: 'demo_mode',
    enabled: false,
    public: true,
    description: 'Демо режим: AI интервюто ползва записан сценарий, без външни заявки (за представяне без интернет)',
  },
  {
    key: 'teacher_dashboard',
    enabled: false,
    public: true,
    description: 'Класове с код и табло за учители (скрито)',
  },
] as const;

export type FlagKey = (typeof DEFAULT_FLAGS)[number]['key'];

export async function ensureFlags(db: Db): Promise<void> {
  await db
    .insert(featureFlags)
    .values(DEFAULT_FLAGS.map((f) => ({ ...f })))
    .onConflictDoNothing();
}

export async function isOn(db: Db, key: FlagKey): Promise<boolean> {
  const [row] = await db.select({ enabled: featureFlags.enabled }).from(featureFlags).where(eq(featureFlags.key, key));
  return row?.enabled ?? false;
}
