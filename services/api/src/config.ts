/** Настройки от средата. Всичко чувствително идва само от env (виж .env.example). */
export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  /** Публичният адрес на сайта, напр. https://tvoqtfakul.tech. Ползва се за проверка на Origin. */
  webOrigin: string;
  cookieSecure: boolean;
  balUrl: string;
  balInternalToken: string;
  anthropicApiKey: string | undefined;
  aiModel: string;
  aiMonthlyCapEur: number;
  /** Търсене в официалните сайтове, когато данните ни нямат отговор (AI_WEB_SEARCH=0 го спира). */
  aiWebSearch: boolean;
  usdToEur: number;
  aiInterviewsPerDay: number;
  dataDir: string | undefined;
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Липсва променлива на средата ${name}`);
  return v;
}

export function loadConfig(): Config {
  const jwtSecret = required('JWT_SECRET');
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET трябва да е поне 32 знака');
  return {
    port: Number(process.env.PORT ?? 4000),
    databaseUrl: required('DATABASE_URL'),
    jwtSecret,
    webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
    cookieSecure: process.env.COOKIE_SECURE !== 'false',
    balUrl: process.env.BAL_URL ?? 'http://localhost:4001',
    balInternalToken: required('BAL_INTERNAL_TOKEN'),
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || undefined,
    aiModel: process.env.AI_MODEL ?? 'claude-sonnet-5-5',
    aiMonthlyCapEur: Number(process.env.AI_MONTHLY_CAP_EUR ?? 80),
    aiWebSearch: process.env.AI_WEB_SEARCH !== '0',
    usdToEur: Number(process.env.USD_TO_EUR ?? 0.92),
    aiInterviewsPerDay: Number(process.env.AI_INTERVIEWS_PER_DAY ?? 3),
    dataDir: process.env.TVOQTFAKUL_DATA_DIR,
  };
}

/** Настройки за тестове: без външни услуги. */
export function testConfig(over: Partial<Config> = {}): Config {
  return {
    port: 0,
    databaseUrl: 'pglite://memory',
    jwtSecret: 'test-secret-test-secret-test-secret-123',
    webOrigin: 'http://localhost:5173',
    cookieSecure: false,
    balUrl: 'inject://bal',
    balInternalToken: 'test-internal-token',
    anthropicApiKey: undefined,
    aiModel: 'claude-haiku-5-5',
    aiMonthlyCapEur: 10,
    aiWebSearch: true,
    usdToEur: 0.92,
    aiInterviewsPerDay: 3,
    dataDir: undefined,
    ...over,
  };
}
