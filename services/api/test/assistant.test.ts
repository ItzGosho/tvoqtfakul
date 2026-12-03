import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, as, setup } from './helpers.js';
import { sentences, type AssistantEngine } from '../src/ai/assistant.js';
import { Knowledge, placesMentioned, tokenize, unisMentioned } from '../src/ai/knowledge.js';
import { readFileSync } from 'node:fs';
import { assistantChats } from '../src/db/schema.js';
import { GUEST_DAILY_LIMIT } from '../src/routes/assistant.js';

/** Фалшив Claude: цитира първия откъс или казва, че няма отговор (за въпроси с „луна“). */
const calls: { hits: number; label: string | null }[] = [];
const fake: AssistantEngine = {
  name: 'claude',
  async answer({ question, hits, contextLabel }) {
    calls.push({ hits: hits.length, label: contextLabel });
    if (/луна/.test(question) || !hits.length) return { answered: false, answer: '', used: [] };
    return {
      answered: true,
      answer: `Според [1]: ${hits[0]!.doc.text.slice(0, 80)}`,
      used: [0, 99],
      usage: { model: 'claude-haiku-5-5', input_tokens: 1000, output_tokens: 100 },
    };
  },
};

let env: Awaited<ReturnType<typeof setup>>;
let demo: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  env = await setup({ assistant: fake });
  demo = await setup();
});
afterAll(async () => {
  await env.close();
  await demo.close();
});

describe('база знания', () => {
  it('думи → основи, без служебни думи', () => {
    expect(tokenize('Има ли общежития в СУ?')).toEqual(['общежи', 'су']);
  });
  it('разпознава университети', () => {
    expect(unisMentioned('Колко струва общежитие в УНСС?')).toEqual(['UNWE']);
    expect(unisMentioned('ТУ-Варна или Технически университет София')).toEqual(expect.arrayContaining(['TUV', 'TUS']));
  });
  it('познава всеки университет от данните по име и по град (новите не се изпускат)', () => {
    const read = (f: string) => JSON.parse(readFileSync(new URL(`../../../data/places/${f}`, import.meta.url), 'utf8'));
    const cities = new Map<string, string>(
      read('cities.json').map((c: { id: string; name: string }) => [c.id, c.name]),
    );
    const unis: { code: string; name: string; city: string }[] = read('universities.json');
    expect(unis.length).toBe(25);
    for (const u of unis) {
      expect(unisMentioned(`Какво е общежитието в ${u.name}?`), u.name).toContain(u.code);
      expect(placesMentioned(`Има ли общежития в ${cities.get(u.city)}?`), u.city).toContain(u.code);
    }
  });
  it('откъсите имат източник и контекстът повдига свързаните', () => {
    const k = Knowledge.build();
    expect(k.docs.every((d) => /^https?:\/\//.test(d.url))).toBe(true);
    const hits = k.search('общежития', ['uni:PU']);
    expect(hits[0]!.doc.tags).toContain('uni:PU');
  });
});

describe('AI помощник', () => {
  it('гост: отговор с източници от нашите данни; невалидните цитати се изхвърлят', async () => {
    const g = new Client(env.app);
    const r = await g.post('/api/assistant/ask', {
      question: 'Има ли общежития?',
      context: { kind: 'university', id: 'SU' },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body).toMatchObject({ answered: true, engine: 'claude', remaining: GUEST_DAILY_LIMIT - 1, escalate: null });
    expect(body.sources).toHaveLength(1);
    expect(body.sources[0].url).toMatch(/^https?:\/\//);
    expect(calls.at(-1)!.label).toContain('Софийски');
  });

  it('без проверена информация → „Нямам проверена информация“ и насочване към консултант', async () => {
    const g = new Client(env.app);
    const r = (await g.post('/api/assistant/ask', { question: 'Има ли луна над СУ?' })).json();
    expect(r.answered).toBe(false);
    expect(r.answer).toContain('Нямам проверена информация');
    expect(r.sources).toEqual([]);
    expect(r.escalate).toMatchObject({ uni: 'SU', target: 'uni', consultants: 1, needsLogin: true });
    expect(r.escalate.contact.url).toMatch(/^https:\/\//);
  });

  it('гост: след 20 въпроса на ден иска регистрация', async () => {
    const g = new Client(demo.app);
    let last;
    for (let i = 0; i < GUEST_DAILY_LIMIT; i++) {
      last = await g.post('/api/assistant/ask', { question: 'Колко години се учи медицина?' });
      expect(last.statusCode).toBe(200);
      // Гост-бисквитката се пази между заявките.
      const set = last.cookies.find((c) => c.name === 'tvoqtfakul_guest');
      if (set) g.cookie = `tvoqtfakul_guest=${set.value}`;
    }
    expect(last!.json().remaining).toBe(0);
    const over = await g.post('/api/assistant/ask', { question: 'Още един въпрос?' });
    expect(over.statusCode).toBe(429);
    expect(over.json().code).toBe('register_required');
  });

  it('демо двигател без ключ: отговаря от откъсите или казва, че няма информация', async () => {
    const s = await as(demo.app, 'uchenik@tvoqtfakul.test');
    const ok = (await s.post('/api/assistant/ask', { question: 'Какви форми на обучение има в УНСС?' })).json();
    expect(ok).toMatchObject({ answered: true, engine: 'demo', remaining: null });
    expect(ok.sources.length).toBeGreaterThan(0);
    const no = (await s.post('/api/assistant/ask', { question: 'Кой ще спечели световното по футбол?' })).json();
    expect(no.answered).toBe(false);
    expect(no.escalate).toMatchObject({ uni: null, target: 'general', needsLogin: false });
  });

  it('влязъл: разговорът се пази на сървъра и изтича след 6 часа', async () => {
    const s = await as(env.app, 'uchenik4@tvoqtfakul.test');
    await s.post('/api/assistant/ask', {
      question: 'Какво се учи в информатика?',
      context: { kind: 'direction', id: '4.6' },
    });
    const chat = (await s.get('/api/assistant/chat')).json();
    expect(chat.messages).toHaveLength(2);
    expect(chat.messages[1].role).toBe('assistant');
    expect(new Date(chat.expiresAt).getTime()).toBeGreaterThan(Date.now() + 5.9 * 3600_000);
    await env.db.update(assistantChats).set({ updatedAt: new Date(Date.now() - 7 * 3600_000) });
    expect((await s.get('/api/assistant/chat')).json().messages).toEqual([]);
    await s.post('/api/assistant/ask', { question: 'Колко години?' });
    expect((await s.get('/api/assistant/chat')).json().messages).toHaveLength(2);
    await s.del('/api/assistant/chat');
    expect((await s.get('/api/assistant/chat')).json().messages).toEqual([]);
  });

  it('записва разхода в бюджета', async () => {
    const a = await as(env.app, 'admin@tvoqtfakul.test');
    const u = (await a.get('/api/admin/ai-usage')).json();
    expect(JSON.stringify(u)).toContain('claude-haiku-5-5');
  });
});

describe('демо двигател: мястото от въпроса е с предимство', () => {
  it('„общежития в Пловдив“ от страницата на 4.6 → само пловдивски източници', async () => {
    const r = await new Client(demo.app).post('/api/assistant/ask', {
      question: 'Има ли общежития в Пловдив?',
      context: { kind: 'direction', id: '4.6' },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.answered).toBe(true);
    expect(body.sources.length).toBeGreaterThan(0);
    for (const s of body.sources) expect(s.title).toMatch(/Пловдив/);
  });
});

describe('демо двигател: не отговаря с несвързани откъси', () => {
  const ask = (question: string, context?: object) =>
    new Client(demo.app)
      .post('/api/assistant/ask', { question, ...(context ? { context } : {}) })
      .then((r) => r.json());

  it('въпрос за второ висше в държавна поръчка не връща „Право“ и „Корабоплаване“', async () => {
    const body = await ask('ако вече съм магистър по нещо може ли да уча в държавна поръчка по друга специалност');
    const titles = body.sources.map((s: { title: string }) => s.title).join(' | ');
    expect(titles).not.toMatch(/Право|корабоплаване/i);
  });

  it('отговорът е кратък: само изреченията, свързани с въпроса', async () => {
    const body = await ask('Колко струва общежитието в Пловдив?');
    expect(body.answered).toBe(true);
    expect(body.answer.length).toBeLessThan(1100);
    expect(body.answer).toMatch(/€|евро|EUR/);
  });
});

describe('демо двигател: изречения и честота на думите', () => {
  it('не реже след „ул.“, „г.“ и „напр.“', () => {
    expect(sentences('Съвет (ул. „Цар Асен“ 24). Бакалавър 4 г., магистър 1 г.. Клубове, напр. Алумни. Край.')).toEqual(
      ['Съвет (ул. „Цар Асен“ 24).', 'Бакалавър 4 г., магистър 1 г..', 'Клубове, напр. Алумни.', 'Край.'],
    );
  });
  it('служебни думи като „докато“ не правят въпроса „непознат“', async () => {
    const r = (
      await new Client(demo.app).post('/api/assistant/ask', { question: 'Мога ли да работя докато уча в ТУ?' })
    ).json();
    expect(r.answered).toBe(true);
  });
  it('„Колко години се учи?“ запазва обобщаващото първо изречение', async () => {
    const r = (
      await new Client(demo.app).post('/api/assistant/ask', {
        question: 'Колко години се учи?',
        context: { kind: 'direction', id: '4.6' },
      })
    ).json();
    expect(r.answer).toMatch(/бакалавър 4 г\./);
  });
});
