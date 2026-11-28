import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { as, setup } from './helpers.js';
import { aiInterviews, aiUsage } from '../src/db/schema.js';
import { claudeEngine, systemPrompt } from '../src/ai/claude.js';
import { costUsd } from '../src/ai/budget.js';
import { DEMO_QUESTIONS } from '../src/ai/demo.js';
import { MAX_TURNS, type EngineReply, type InterviewEngine } from '../src/ai/types.js';
import { data } from '../src/lib/data.js';

/** Фалшив „Claude“: отговаря по сценарий и брои извикванията. */
function fakeClaude(script: (turn: number, mustFinish: boolean) => EngineReply | Error) {
  const calls: { mustFinish: boolean; history: number }[] = [];
  const engine: InterviewEngine = {
    name: 'claude',
    async next({ history, mustFinish }) {
      calls.push({ mustFinish, history: history.length });
      const r = script(calls.length, mustFinish);
      if (r instanceof Error) throw r;
      return r;
    },
  };
  return { engine, calls };
}
const usage = {
  model: 'claude-haiku-5-5',
  input_tokens: 3000,
  output_tokens: 200,
  cache_read_input_tokens: 2500,
  cache_creation_input_tokens: 0,
};

describe('демо двигател (без мрежа)', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => (env = await setup()));
  afterAll(async () => env.close());

  it('цяло интервю → 3–5 валидни направления, разговорът се изтрива', async () => {
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    expect((await c.get('/api/ai/status')).json()).toMatchObject({
      enabled: true,
      engine: 'demo',
      reason: 'no_api_key',
    });
    const start = (await c.post('/api/ai/interviews')).json();
    expect(start.reply).toContain('Първи въпрос');
    const answers = [
      'Програмирам игри и правя сайтове',
      'Математиката ми е най-лесна, историята най-трудна',
      'С компютри и данни',
      'Да автоматизирам скучни неща',
      'Заплата и свобода',
      'Предпочитам по-бързо да започна работа',
      'Не искам да работя с болни хора',
    ];
    let last: any;
    for (const [i, a] of answers.entries()) {
      last = (await c.post(`/api/ai/interviews/${start.id}/messages`, { text: a })).json();
      if (i < DEMO_QUESTIONS.length) expect(last.done).toBe(false);
    }
    expect(last.done).toBe(true);
    const codes = last.result.directions.map((d: { code: string }) => d.code);
    expect(codes).toContain('4.6');
    expect(codes.length).toBeGreaterThanOrEqual(3);
    expect(codes.length).toBeLessThanOrEqual(5);
    const [row] = await env.db.select().from(aiInterviews).where(eq(aiInterviews.id, start.id));
    expect(row!.transcript).toEqual([]);
    expect(row!.status).toBe('done');
    expect((await c.get('/api/me/profile')).json().fit.directions[0].name).toBeTruthy();
    expect((await c.post(`/api/ai/interviews/${start.id}/messages`, { text: 'още' })).statusCode).toBe(409);
  });

  it('чуждо интервю не се вижда', async () => {
    const a = await as(env.app, 'uchenik@tvoqtfakul.test');
    const b = await as(env.app, 'uchenik2@tvoqtfakul.test');
    const { id } = (await a.post('/api/ai/interviews')).json();
    expect((await b.get(`/api/ai/interviews/${id}`)).statusCode).toBe(404);
    expect((await b.post(`/api/ai/interviews/${id}/messages`, { text: 'x' })).statusCode).toBe(404);
    await a.del(`/api/ai/interviews/${id}`);
    expect((await a.get(`/api/ai/interviews/${id}`)).json()).toMatchObject({ status: 'aborted', transcript: [] });
  });

  it('флагът ai_interview изключва интервюто', async () => {
    const admin = await as(env.app, 'admin@tvoqtfakul.test');
    await admin.put('/api/admin/flags/ai_interview', { enabled: false });
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    expect((await c.post('/api/ai/interviews')).statusCode).toBe(503);
    await admin.put('/api/admin/flags/ai_interview', { enabled: true });
  });
});

describe('двигател Claude: бюджет, лимити, резервен вариант', () => {
  it('записва разхода, спира на 10-ия ход и филтрира невалидни кодове', async () => {
    const { engine, calls } = fakeClaude((n, mustFinish) =>
      mustFinish
        ? {
            reply: 'Благодаря!',
            done: true,
            directions: [
              { code: '4.6', why: 'a' },
              { code: '99.1', why: 'измислен' },
              { code: '4.6', why: 'дубликат' },
              { code: '4.5', why: 'b' },
              { code: '3.8', why: 'c' },
            ],
            summary: 'обобщение',
            usage,
          }
        : { reply: `Въпрос ${n + 1}?`, done: false, directions: [], summary: '', usage },
    );
    const env = await setup({ ai: engine });
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    const { id, engine: name } = (await c.post('/api/ai/interviews')).json();
    expect(name).toBe('claude');
    let r: any;
    for (let i = 0; i < MAX_TURNS; i++)
      r = (await c.post(`/api/ai/interviews/${id}/messages`, { text: `отговор ${i}` })).json();
    expect(r.done).toBe(true);
    expect(calls.at(-1)!.mustFinish).toBe(true);
    expect(calls.filter((x) => x.mustFinish)).toHaveLength(1);
    expect(r.result.directions.map((d: { code: string }) => d.code)).toEqual(['4.6', '4.5', '3.8']);
    const rows = await env.db.select().from(aiUsage);
    expect(rows).toHaveLength(MAX_TURNS);
    expect(rows[0]!.costUsd).toBeCloseTo(costUsd('claude-haiku-5-5', usage), 10);
    const admin = await as(env.app, 'admin@tvoqtfakul.test');
    expect((await admin.get('/api/admin/ai-usage')).json()).toMatchObject({ calls: MAX_TURNS, capEur: 10 });
    await env.close();
  });

  it('при грешка на AI продължава с демо двигателя', async () => {
    const { engine } = fakeClaude(() => new Error('API down'));
    const env = await setup({ ai: engine });
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    const { id } = (await c.post('/api/ai/interviews')).json();
    const r = (await c.post(`/api/ai/interviews/${id}/messages`, { text: 'обичам химия' })).json();
    expect(r).toMatchObject({ done: false, engine: 'demo', reply: DEMO_QUESTIONS[0] });
    await env.close();
  });

  it('при изчерпан месечен таван минава на демо (калкулаторът не зависи от AI)', async () => {
    const { engine, calls } = fakeClaude(() => ({ reply: '?', done: false, directions: [], summary: '', usage }));
    const env = await setup({ ai: engine, config: { aiMonthlyCapEur: 0.0001 } });
    await env.db.insert(aiUsage).values({ model: 'claude-haiku-5-5', inputTokens: 1, outputTokens: 1, costUsd: 1 });
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    expect((await c.get('/api/ai/status')).json()).toMatchObject({ engine: 'demo', reason: 'monthly_cap' });
    const { id } = (await c.post('/api/ai/interviews')).json();
    await c.post(`/api/ai/interviews/${id}/messages`, { text: 'x' });
    expect(calls).toHaveLength(0);
    await env.close();
  });

  it('лимит интервюта на ден за истинския AI', async () => {
    const { engine } = fakeClaude(() => ({ reply: '?', done: false, directions: [], summary: '', usage }));
    const env = await setup({ ai: engine, config: { aiInterviewsPerDay: 2 } });
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    expect((await c.post('/api/ai/interviews')).statusCode).toBe(201);
    expect((await c.post('/api/ai/interviews')).statusCode).toBe(201);
    expect((await c.post('/api/ai/interviews')).statusCode).toBe(429);
    await env.close();
  });

  it('демо режимът (флаг) заобикаля Claude напълно', async () => {
    const { engine, calls } = fakeClaude(() => new Error('не трябва да се вика'));
    const env = await setup({ ai: engine });
    const admin = await as(env.app, 'admin@tvoqtfakul.test');
    await admin.put('/api/admin/flags/demo_mode', { enabled: true });
    const c = await as(env.app, 'uchenik@tvoqtfakul.test');
    const { id, engine: name } = (await c.post('/api/ai/interviews')).json();
    expect(name).toBe('demo');
    await c.post(`/api/ai/interviews/${id}/messages`, { text: 'x' });
    expect(calls).toHaveLength(0);
    await env.close();
  });
});

describe('claudeEngine: форма на заявката към Anthropic API', () => {
  function fakeClient(response: object) {
    const requests: any[] = [];
    const client = { messages: { parse: async (req: unknown) => (requests.push(req), response) } };
    return { client: client as any, requests };
  }
  const dirs = data().directions;

  it('кеширан системен промпт, без начален поздрав, лек модел, структуриран изход', async () => {
    const { client, requests } = fakeClient({
      stop_reason: 'end_turn',
      parsed_output: { reply: 'Следващ?', done: false, directions: [], summary: '' },
      usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    });
    const e = claudeEngine({ apiKey: 'x', model: 'claude-haiku-5-5', client });
    const r = await e.next({
      history: [
        { role: 'assistant', text: 'Здравей' },
        { role: 'user', text: 'Обичам физика' },
      ],
      directions: dirs,
      mustFinish: false,
      grades: {},
    });
    expect(r.reply).toBe('Следващ?');
    const req = requests[0];
    expect(req.model).toBe('claude-haiku-5-5');
    expect(req.system[0].cache_control).toEqual({ type: 'ephemeral' });
    expect(req.system[0].text).toContain('4.6 Информатика и компютърни науки');
    expect(req.messages).toEqual([{ role: 'user', content: 'Обичам физика' }]);
    expect(req.output_config.format).toBeTruthy();
    expect(req.temperature).toBeUndefined();
  });

  it('при mustFinish добавя системно съобщение накрая', async () => {
    const { client, requests } = fakeClient({
      stop_reason: 'end_turn',
      parsed_output: { reply: 'Край', done: true, directions: [{ code: '4.1', why: 'физика' }], summary: 's' },
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    const e = claudeEngine({ apiKey: 'x', model: 'claude-haiku-5-5', client });
    await e.next({ history: [{ role: 'user', text: 'a' }], directions: dirs, mustFinish: true, grades: {} });
    expect(requests[0].messages.at(-1).role).toBe('system');
  });

  it('при отказ (refusal) връща учтив въпрос, а не грешка', async () => {
    const { client } = fakeClient({
      stop_reason: 'refusal',
      parsed_output: null,
      usage: { input_tokens: 1, output_tokens: 0 },
    });
    const e = claudeEngine({ apiKey: 'x', model: 'claude-haiku-5-5', client });
    const r = await e.next({ history: [{ role: 'user', text: 'a' }], directions: dirs, mustFinish: false, grades: {} });
    expect(r.done).toBe(false);
    expect(r.reply).toContain('върнем');
  });

  it('системният промпт забранява чувствителни лични данни', () => {
    const p = systemPrompt(dirs);
    expect(p).toContain('Не питай за лични данни');
    expect(p).toContain('116 111');
    expect(p.split('\n').filter((l) => /^\d+\.\d+ /.test(l))).toHaveLength(52);
  });
});

describe('цена', () => {
  it('Haiku 5.5: кешираното четене е 10 пъти по-евтино', () => {
    expect(costUsd('claude-haiku-5-5', { input_tokens: 1e6, output_tokens: 0 })).toBeCloseTo(0.1);
    expect(
      costUsd('claude-haiku-5-5', { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1e6 }),
    ).toBeCloseTo(0.01);
    expect(costUsd('claude-haiku-5-5', { input_tokens: 0, output_tokens: 1e6 })).toBeCloseTo(0.5);
  });
});
