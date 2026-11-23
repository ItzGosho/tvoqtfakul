import { and, count, eq, gte } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Ctx } from '../app.js';
import { aiInterviews, aiUsage, profiles, type FitResult, type Turn } from '../db/schema.js';
import { requireUser } from '../lib/auth.js';
import { data, directionByCode } from '../lib/data.js';
import { isOn } from '../lib/flags.js';
import { costUsd, spentThisMonthUsd } from '../ai/budget.js';
import { demoEngine } from '../ai/demo.js';
import { GREETING, MAX_TURNS, type EngineReply, type InterviewEngine } from '../ai/types.js';

type Availability = { engine: InterviewEngine; reason: null | 'demo_mode' | 'no_api_key' | 'monthly_cap' };

export default async function aiRoutes(app: FastifyInstance, { db, config, ai }: Ctx) {
  const tag = { tags: ['AI интервю'] };

  async function pickEngine(): Promise<Availability> {
    if (await isOn(db, 'demo_mode')) return { engine: demoEngine, reason: 'demo_mode' };
    if (!ai) return { engine: demoEngine, reason: 'no_api_key' };
    if ((await spentThisMonthUsd(db)) * config.usdToEur >= config.aiMonthlyCapEur)
      return { engine: demoEngine, reason: 'monthly_cap' };
    return { engine: ai, reason: null };
  }

  async function grades(userId: string) {
    const [p] = await db.select({ g: profiles.grades }).from(profiles).where(eq(profiles.userId, userId));
    return p?.g ?? {};
  }

  /** Извиква двигателя; при грешка на Claude продължава с демо двигателя, за да не се губи разговорът. */
  async function step(req: FastifyRequest, history: Turn[], mustFinish: boolean) {
    const av = await pickEngine();
    const input = { history, directions: data().directions, mustFinish, grades: await grades(req.user.id) };
    let out: EngineReply;
    let used = av.engine.name;
    try {
      out = await av.engine.next(input);
    } catch (e) {
      req.log.warn({ err: e }, 'AI двигателят се провали; превключвам на демо');
      out = await demoEngine.next(input);
      used = 'demo';
    }
    if (out.usage) {
      await db.insert(aiUsage).values({
        userId: req.user.id,
        model: out.usage.model,
        inputTokens: out.usage.input_tokens,
        outputTokens: out.usage.output_tokens,
        cacheReadTokens: out.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: out.usage.cache_creation_input_tokens ?? 0,
        costUsd: costUsd(out.usage.model, out.usage),
      });
    }
    return { out, used, reason: av.reason };
  }

  /** Само кодове от официалния списък, без повторения, най-много 5. */
  function toResult(out: EngineReply, engine: 'claude' | 'demo'): FitResult | null {
    const seen = new Set<string>();
    const directions = out.directions.flatMap((d) => {
      const dir = directionByCode(d.code);
      if (!dir || seen.has(dir.code)) return [];
      seen.add(dir.code);
      return [{ code: dir.code, name: dir.name, why: d.why }];
    });
    if (!directions.length) return null;
    return { directions: directions.slice(0, 5), summary: out.summary, engine, at: new Date().toISOString() };
  }

  app.get(
    '/api/ai/status',
    { preHandler: requireUser, schema: { ...tag, description: 'Кой двигател ще се ползва и защо.' } },
    async () => {
      const enabled = await isOn(db, 'ai_interview');
      const av = await pickEngine();
      return { enabled, engine: av.engine.name, reason: av.reason, maxTurns: MAX_TURNS };
    },
  );

  app.post(
    '/api/ai/interviews',
    {
      preHandler: requireUser,
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: { ...tag, description: 'Започва интервю. Връща първия въпрос.' },
    },
    async (req, reply) => {
      if (!(await isOn(db, 'ai_interview')))
        return reply.code(503).send({ statusCode: 503, error: 'Disabled', message: 'AI интервюто е изключено' });
      const av = await pickEngine();
      if (av.engine.name === 'claude') {
        const dayAgo = new Date(Date.now() - 86_400_000);
        const [r] = await db
          .select({ n: count() })
          .from(aiInterviews)
          .where(
            and(
              eq(aiInterviews.userId, req.user.id),
              eq(aiInterviews.engine, 'claude'),
              gte(aiInterviews.createdAt, dayAgo),
            ),
          );
        if ((r?.n ?? 0) >= config.aiInterviewsPerDay)
          return reply.code(429).send({
            statusCode: 429,
            error: 'Too Many Requests',
            message: `До ${config.aiInterviewsPerDay} интервюта на ден. Опитай пак утре.`,
          });
      }
      const [row] = await db
        .insert(aiInterviews)
        .values({ userId: req.user.id, engine: av.engine.name, transcript: [{ role: 'assistant', text: GREETING }] })
        .returning();
      return reply.code(201).send({
        id: row!.id,
        engine: av.engine.name,
        reason: av.reason,
        reply: GREETING,
        turn: 0,
        maxTurns: MAX_TURNS,
        done: false,
      });
    },
  );

  app.post<{ Params: { id: string }; Body: { text: string } }>(
    '/api/ai/interviews/:id/messages',
    {
      preHandler: requireUser,
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        ...tag,
        description: 'Отговор на ученика → следващ въпрос или резултат (done=true).',
        params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } },
        body: {
          type: 'object',
          required: ['text'],
          additionalProperties: false,
          properties: { text: { type: 'string', minLength: 1, maxLength: 1000 } },
        },
      },
    },
    async (req, reply) => {
      const [iv] = await db
        .select()
        .from(aiInterviews)
        .where(and(eq(aiInterviews.id, req.params.id), eq(aiInterviews.userId, req.user.id)));
      if (!iv) return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Няма такова интервю' });
      if (iv.status !== 'active')
        return reply.code(409).send({ statusCode: 409, error: 'Conflict', message: 'Интервюто е приключило' });

      const turn = iv.turns + 1;
      const history: Turn[] = [...iv.transcript, { role: 'user', text: req.body.text.trim() }];
      const { out, used, reason } = await step(req, history, turn >= MAX_TURNS);
      let result = out.done ? toResult(out, used) : null;
      if (out.done && !result) {
        // Моделът завърши без валидни направления → резервен резултат, за да не остане ученикът без нищо.
        result = toResult(
          await demoEngine.next({
            history,
            directions: data().directions,
            mustFinish: true,
            grades: await grades(req.user.id),
          }),
          'demo',
        );
      }

      if (result) {
        // Край: пазим само структурирания резултат; разговорът се изтрива (решение Q14).
        const updated = await db
          .update(aiInterviews)
          .set({ status: 'done', transcript: [], turns: turn, result, updatedAt: new Date() })
          .where(and(eq(aiInterviews.id, iv.id), eq(aiInterviews.turns, iv.turns)))
          .returning({ id: aiInterviews.id });
        if (!updated.length)
          return reply.code(409).send({ statusCode: 409, error: 'Conflict', message: 'Паралелна заявка; опитай пак' });
        await db
          .insert(profiles)
          .values({ userId: req.user.id, fit: result })
          .onConflictDoUpdate({ target: profiles.userId, set: { fit: result, updatedAt: new Date() } });
        return { reply: out.reply, done: true, turn, engine: used, reason, result };
      }

      const updated = await db
        .update(aiInterviews)
        .set({ transcript: [...history, { role: 'assistant', text: out.reply }], turns: turn, updatedAt: new Date() })
        .where(and(eq(aiInterviews.id, iv.id), eq(aiInterviews.turns, iv.turns)))
        .returning({ id: aiInterviews.id });
      if (!updated.length)
        return reply.code(409).send({ statusCode: 409, error: 'Conflict', message: 'Паралелна заявка; опитай пак' });
      return { reply: out.reply, done: false, turn, maxTurns: MAX_TURNS, engine: used, reason };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/ai/interviews/:id',
    {
      preHandler: requireUser,
      schema: { ...tag, params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } } },
    },
    async (req, reply) => {
      const [iv] = await db
        .select()
        .from(aiInterviews)
        .where(and(eq(aiInterviews.id, req.params.id), eq(aiInterviews.userId, req.user.id)));
      if (!iv) return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Няма такова интервю' });
      return {
        id: iv.id,
        status: iv.status,
        engine: iv.engine,
        turn: iv.turns,
        maxTurns: MAX_TURNS,
        transcript: iv.transcript,
        result: iv.result,
      };
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/ai/interviews/:id',
    {
      preHandler: requireUser,
      schema: {
        ...tag,
        description: 'Прекратява интервюто и изтрива разговора.',
        params: { type: 'object', properties: { id: { type: 'string', format: 'uuid' } } },
      },
    },
    async (req) => {
      await db
        .update(aiInterviews)
        .set({ status: 'aborted', transcript: [], updatedAt: new Date() })
        .where(
          and(
            eq(aiInterviews.id, req.params.id),
            eq(aiInterviews.userId, req.user.id),
            eq(aiInterviews.status, 'active'),
          ),
        );
      return { ok: true };
    },
  );
}
