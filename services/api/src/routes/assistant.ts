/**
 * AI помощник „Попитай“ (бутон на страниците на направление, специалност, университет и сравнение).
 *
 *  - Гост: без вход, до 20 въпроса на ден (по бисквитка и по IP), после – регистрация.
 *    Разговорът на госта се пази само в браузъра му.
 *  - Влязъл: разговорът се пази на сървъра 6 часа след последното съобщение, после се изтрива.
 *  - Отговор само по нашите данни, с източници. Без източник → „Нямам проверена информация“ и насочване:
 *    консултант на университета → общ консултант → официалният контакт на университета.
 */
import { randomBytes } from 'node:crypto';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Ctx } from '../app.js';
import { aiUsage, assistantChats, assistantGuestUsage, type AssistantMessage } from '../db/schema.js';
import { costUsd, spentThisMonthUsd, WEB_SEARCH_USD, type TokenUsage } from '../ai/budget.js';
import { demoAssistant, NO_INFO, type AssistantEngine, type AssistantReply } from '../ai/assistant.js';
import { Knowledge, unisMentioned, type KnowledgeDoc, type ProgrammeLite } from '../ai/knowledge.js';
import { admissionsContact } from '../lib/amenities.js';
import { routeQuestion } from '../lib/consultants.js';
import { directionByCode } from '../lib/data.js';
import { isOn } from '../lib/flags.js';
import { universityByCode } from '../lib/places.js';

export const GUEST_DAILY_LIMIT = 20;
/** По IP допускаме повече (няколко души в една мрежа, напр. училище). */
export const IP_DAILY_LIMIT = 60;
export const CHAT_TTL_HOURS = 6;
const GUEST_COOKIE = 'tvoqtfakul_guest';

const sofiaDay = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia' }).format(at);

interface ProgrammeDetail extends ProgrammeLite {
  formulaText: string;
  maxBal: number | null;
  source: { url: string; note: string };
  minimums: { year: number; round: string; group: string; minBal: number; sourceUrl: string }[];
}

type AskBody = {
  question: string;
  context?: { kind: 'direction' | 'programme' | 'university' | 'compare' | 'general'; id?: string; ids?: string[] };
  history?: { role: 'user' | 'assistant'; text: string }[];
};

export default async function assistantRoutes(app: FastifyInstance, { db, bal, config, assistant }: Ctx) {
  const tag = { tags: ['AI помощник'] };

  let kb: { at: number; k: Knowledge } | undefined;
  async function knowledge() {
    if (kb && Date.now() - kb.at < 10 * 60_000) return kb.k;
    let list: ProgrammeLite[] = [];
    try {
      list = (await bal.call<ProgrammeLite[]>('GET', '/v1/programmes')).body;
    } catch {
      // Без услугата за бал помощникът пак отговаря по направления и университети.
    }
    kb = { at: Date.now(), k: Knowledge.build(list) };
    return kb.k;
  }

  async function programme(id: string): Promise<ProgrammeDetail | null> {
    try {
      const r = await bal.call<ProgrammeDetail>('GET', `/v1/programmes/${encodeURIComponent(id)}`);
      return r.status === 200 ? r.body : null;
    } catch {
      return null;
    }
  }

  /** Тагове за бонус, допълнителни откъси, етикет и университет за насочване. */
  async function resolveContext(ctx: AskBody['context'], question: string) {
    const boost: string[] = [];
    const extra: KnowledgeDoc[] = [];
    let label: string | null = null;
    let uni: string | null = null;
    const addProgramme = async (id: string) => {
      const p = await programme(id);
      if (!p) return;
      boost.push(`prog:${p.id}`, `uni:${p.uni}`, ...(p.directionCode ? [`dir:${p.directionCode}`] : []));
      uni ??= p.uni;
      label ??= `${p.name}, ${universityByCode(p.uni)?.name ?? p.uni}`;
      if (p.source.url) {
        extra.push({
          id: `prog:${p.id}:formula`,
          title: `${p.name} (${p.form}), ${p.uni}: формула за бал и изпити`,
          text: `Формула за балообразуване: ${p.formulaText}${p.maxBal ? `; максимален бал ${p.maxBal}` : ''}. ${p.source.note}`.trim(),
          url: p.source.url,
          tags: [`prog:${p.id}`],
        });
        const last = Math.max(0, ...p.minimums.map((m) => m.year));
        const mins = p.minimums.filter((m) => m.year === last);
        if (mins.length)
          extra.push({
            id: `prog:${p.id}:minimums`,
            title: `${p.name} (${p.form}), ${p.uni}: минимален бал ${last}`,
            text: `Минимални балове при прием ${last}: ${mins.map((m) => `${m.round}. класиране, ${m.group}: ${m.minBal}`).join('; ')}.`,
            url: mins[0]!.sourceUrl || p.source.url,
            tags: [`prog:${p.id}`],
          });
      }
    };
    if (ctx?.kind === 'direction' && ctx.id && directionByCode(ctx.id)) {
      boost.push(`dir:${ctx.id}`);
      label = `Направление ${ctx.id} ${directionByCode(ctx.id)!.name}`;
    } else if (ctx?.kind === 'university' && ctx.id && universityByCode(ctx.id)) {
      boost.push(`uni:${ctx.id}`);
      uni = ctx.id;
      label = universityByCode(ctx.id)!.name;
    } else if (ctx?.kind === 'programme' && ctx.id) {
      await addProgramme(ctx.id);
    } else if (ctx?.kind === 'compare') {
      for (const id of (ctx.ids ?? []).slice(0, 3)) {
        if (/^\d+\.\d+$/.test(id) && directionByCode(id)) boost.push(`dir:${id}`);
        else if (universityByCode(id)) boost.push(`uni:${id}`);
        else await addProgramme(id);
      }
      label = 'Сравнение';
      uni = null;
    }
    const mentioned = unisMentioned(question);
    boost.push(...mentioned.map((u) => `uni:${u}`));
    if (mentioned.length === 1) uni = mentioned[0]!;
    return { boost, extra, label, uni };
  }

  async function engine(): Promise<AssistantEngine> {
    if (!assistant || (await isOn(db, 'demo_mode'))) return demoAssistant;
    if ((await spentThisMonthUsd(db)) * config.usdToEur >= config.aiMonthlyCapEur) return demoAssistant;
    return assistant;
  }

  /** Гост: брои въпроса; връща оставащите или null, ако лимитът е изчерпан. */
  async function countGuest(req: FastifyRequest, key: string): Promise<number | null> {
    const day = sofiaDay();
    const bump = async (k: string) => {
      const [r] = await db
        .insert(assistantGuestUsage)
        .values({ guestKey: k, day, count: 1 })
        .onConflictDoUpdate({
          target: [assistantGuestUsage.guestKey, assistantGuestUsage.day],
          set: { count: sql`${assistantGuestUsage.count} + 1` },
        })
        .returning({ count: assistantGuestUsage.count });
      return r!.count;
    };
    const current = async (k: string) =>
      (
        await db
          .select({ count: assistantGuestUsage.count })
          .from(assistantGuestUsage)
          .where(and(eq(assistantGuestUsage.guestKey, k), eq(assistantGuestUsage.day, day)))
      )[0]?.count ?? 0;
    const ipKey = `ip:${req.ip}`;
    if ((await current(key)) >= GUEST_DAILY_LIMIT || (await current(ipKey)) >= IP_DAILY_LIMIT) return null;
    const n = await bump(key);
    await bump(ipKey);
    return GUEST_DAILY_LIMIT - n;
  }

  async function cleanup() {
    await db
      .delete(assistantChats)
      .where(lt(assistantChats.updatedAt, new Date(Date.now() - CHAT_TTL_HOURS * 3600_000)));
    await db
      .delete(assistantGuestUsage)
      .where(lt(assistantGuestUsage.day, sofiaDay(new Date(Date.now() - 2 * 86_400_000))));
  }

  const chatOf = async (userId: string) => {
    const [c] = await db.select().from(assistantChats).where(eq(assistantChats.userId, userId));
    if (!c || Date.now() - c.updatedAt.getTime() > CHAT_TTL_HOURS * 3600_000) return null;
    return c;
  };

  const turnSchema = {
    type: 'object',
    required: ['role', 'text'],
    additionalProperties: false,
    properties: { role: { type: 'string', enum: ['user', 'assistant'] }, text: { type: 'string', maxLength: 3000 } },
  } as const;

  app.post<{ Body: AskBody }>(
    '/api/assistant/ask',
    {
      config: { rateLimit: { max: 30, timeWindow: '10 minutes' } },
      schema: {
        ...tag,
        description: `Въпрос към помощника. Гост: до ${GUEST_DAILY_LIMIT} на ден, после 429 с code=register_required. Отговор само с източници; иначе answered=false и escalate (към кого да се обърнеш).`,
        body: {
          type: 'object',
          required: ['question'],
          additionalProperties: false,
          properties: {
            question: { type: 'string', minLength: 2, maxLength: 500 },
            context: {
              type: 'object',
              additionalProperties: false,
              required: ['kind'],
              properties: {
                kind: { type: 'string', enum: ['direction', 'programme', 'university', 'compare', 'general'] },
                id: { type: 'string', maxLength: 120 },
                ids: { type: 'array', maxItems: 3, items: { type: 'string', maxLength: 120 } },
              },
            },
            history: { type: 'array', maxItems: 6, items: turnSchema },
          },
        },
      },
    },
    async (req, reply) => {
      if (!(await isOn(db, 'assistant')))
        return reply.code(403).send({ statusCode: 403, error: 'Forbidden', message: 'Помощникът е изключен' });
      await cleanup();

      let remaining: number | null = null;
      let history = req.body.history ?? [];
      const chat = req.user ? await chatOf(req.user.id) : null;
      if (req.user) {
        history = (chat?.messages ?? []).slice(-6).map(({ role, text }) => ({ role, text }));
      } else {
        let key = req.cookies[GUEST_COOKIE];
        if (!key || !/^[a-f0-9]{32}$/.test(key)) {
          key = randomBytes(16).toString('hex');
          reply.setCookie(GUEST_COOKIE, key, {
            httpOnly: true,
            secure: config.cookieSecure,
            sameSite: 'lax',
            path: '/api/assistant',
            maxAge: 2 * 86_400,
          });
        }
        remaining = await countGuest(req, `g:${key}`);
        if (remaining === null)
          return reply.code(429).send({
            statusCode: 429,
            error: 'Too Many Requests',
            code: 'register_required',
            message: `Изчерпа ${GUEST_DAILY_LIMIT}-те въпроса за днес без профил. Регистрирай се безплатно, за да продължиш.`,
          });
      }

      const question = req.body.question.trim();
      const ctx = await resolveContext(req.body.context, question);
      const k = await knowledge();
      // Към краткия въпрос добавяме последния въпрос на потребителя, за да работят уточнения („а там?“).
      const lastUser = [...history].reverse().find((t) => t.role === 'user')?.text ?? '';
      const query = question.split(/\s+/).length <= 4 ? `${question} ${lastUser}` : question;
      const extraK = new Knowledge(ctx.extra);
      const hits = [...extraK.search(query, ctx.boost, 3), ...k.search(query, ctx.boost, 8)]
        .sort((a, b) => b.score - a.score)
        .slice(0, 8);

      const eng = await engine();
      let out: AssistantReply;
      let used = eng.name;
      try {
        out = await eng.answer({ question, history, hits, contextLabel: ctx.label, boost: ctx.boost });
      } catch (e) {
        req.log.warn({ err: e }, 'AI помощникът се провали; превключвам на демо');
        out = await demoAssistant.answer({ question, history, hits, contextLabel: ctx.label, boost: ctx.boost });
        used = 'demo';
      }
      const record = (u: { model: string } & TokenUsage, searches = 0) =>
        db.insert(aiUsage).values({
          userId: req.user?.id ?? null,
          model: u.model,
          inputTokens: u.input_tokens,
          outputTokens: u.output_tokens,
          cacheReadTokens: u.cache_read_input_tokens ?? 0,
          cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
          costUsd: costUsd(u.model, u) + searches * WEB_SEARCH_USD,
        });
      if (out.usage) await record(out.usage);

      const seen = new Set<string>();
      // Само реални откъси: двигателят може да посочи несъществуващ номер.
      let sources = out.used
        .filter((i) => hits[i])
        .map((i) => hits[i]!.doc)
        .filter((d) => !seen.has(d.url) && seen.add(d.url))
        .map((d) => ({ title: d.title, url: d.url }));

      // Данните ни нямат отговор → търсим в официалните сайтове (само с Claude и под месечния таван).
      let web = false;
      if (!out.answered && used === 'claude' && eng.searchWeb && config.aiWebSearch) {
        try {
          const w = await eng.searchWeb({ question, history, contextLabel: ctx.label });
          await record(w.usage, w.searches);
          if (w.answered) {
            out = { answered: true, answer: w.answer, used: [] };
            sources = w.sources;
            web = true;
          }
        } catch (e) {
          req.log.warn({ err: e }, 'Търсенето онлайн се провали');
        }
      }

      let escalate: AssistantMessage['escalate'] = null;
      if (!out.answered) {
        const r = await routeQuestion(db, ctx.uni);
        escalate = {
          uni: ctx.uni,
          uniName: ctx.uni ? (universityByCode(ctx.uni)?.name ?? ctx.uni) : null,
          target: r.target,
          consultants: r.consultants.length,
          online: r.consultants.some((c) => c.online),
          needsLogin: !req.user,
          contact: ctx.uni ? admissionsContact(ctx.uni) : null,
        };
      }

      const answer = out.answered ? out.answer : NO_INFO;
      if (req.user) {
        const at = new Date().toISOString();
        const messages: AssistantMessage[] = [
          ...(chat?.messages ?? []),
          { role: 'user' as const, text: question, at },
          { role: 'assistant' as const, text: answer, sources, web, escalate, at },
        ].slice(-40);
        await db
          .insert(assistantChats)
          .values({ userId: req.user.id, messages, updatedAt: new Date() })
          .onConflictDoUpdate({ target: assistantChats.userId, set: { messages, updatedAt: new Date() } });
      }

      return {
        answered: out.answered,
        answer,
        sources,
        web,
        escalate,
        engine: used,
        remaining,
        expiresInHours: CHAT_TTL_HOURS,
      };
    },
  );

  app.get(
    '/api/assistant/chat',
    {
      schema: {
        ...tag,
        description: `Разговорът на влезлия потребител (пази се ${CHAT_TTL_HOURS} ч. след последното съобщение).`,
      },
    },
    async (req) => {
      if (!req.user) return { messages: [], expiresAt: null, guest: true, limit: GUEST_DAILY_LIMIT };
      const c = await chatOf(req.user.id);
      return {
        messages: c?.messages ?? [],
        expiresAt: c ? new Date(c.updatedAt.getTime() + CHAT_TTL_HOURS * 3600_000).toISOString() : null,
        guest: false,
      };
    },
  );

  app.delete('/api/assistant/chat', { schema: { ...tag, description: 'Изтрива разговора сега.' } }, async (req) => {
    if (req.user) await db.delete(assistantChats).where(eq(assistantChats.userId, req.user.id));
    return { ok: true };
  });
}
