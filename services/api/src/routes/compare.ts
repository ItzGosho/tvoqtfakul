/**
 * Сравнение („Чудя се между няколко неща“): до 3 направления ИЛИ до 3 специалности една до друга.
 * Без вход; само факти с източник. Ако се подадат оценки, специалностите показват и бала.
 */
import type { FastifyInstance } from 'fastify';
import type { Ctx } from '../app.js';
import { admissionsContact, amenitySummary } from '../lib/amenities.js';
import { directionByCode } from '../lib/data.js';
import { cityById, universityByCode } from '../lib/places.js';
import { profileByCode } from '../lib/profiles.js';

interface Detail {
  id: string;
  uni: string;
  name: string;
  faculty: string;
  form: string;
  directionCode: string | null;
  formulaText: string;
  maxBal: number | null;
  source: { url: string; note: string };
  minimums: { year: number; round: string; group: string; minBal: number; sourceUrl: string }[];
}

export default async function compareRoutes(app: FastifyInstance, { bal, popularity }: Ctx) {
  app.post<{ Body: { kind: 'direction' | 'programme'; ids: string[]; grades?: Record<string, number> } }>(
    '/api/compare',
    {
      schema: {
        tags: ['откриване'],
        description: 'Сравнение на 2–3 направления или 2–3 специалности (от един и същи вид).',
        body: {
          type: 'object',
          required: ['kind', 'ids'],
          additionalProperties: false,
          properties: {
            kind: { type: 'string', enum: ['direction', 'programme'] },
            ids: {
              type: 'array',
              minItems: 1,
              maxItems: 3,
              uniqueItems: true,
              items: { type: 'string', maxLength: 120 },
            },
            grades: { type: 'object', additionalProperties: { type: 'number', minimum: 2, maximum: 6 } },
          },
        },
      },
    },
    async (req, reply) => {
      const { kind, ids, grades } = req.body;
      if (kind === 'direction') {
        const unknown = ids.filter((c) => !directionByCode(c));
        if (unknown.length)
          return reply
            .code(404)
            .send({ statusCode: 404, error: 'Not Found', message: `Няма направление ${unknown.join(', ')}` });
        void popularity.bump(ids, req.ip);
        const items = await Promise.all(
          ids.map(async (code) => {
            const d = directionByCode(code)!;
            const p = profileByCode(code);
            const list = (
              await bal.call<{ uni: string }[]>('GET', `/v1/programmes?direction=${encodeURIComponent(code)}`)
            ).body;
            return {
              code,
              name: d.name,
              areaName: d.areaName,
              summary: p?.summary ?? null,
              whatYouStudy: p?.whatYouStudy ?? [],
              years: p?.years ?? null,
              careers: p?.careers ?? [],
              employment: p?.employment ?? [],
              schoolSubjects: p?.schoolSubjects ?? [],
              programmes: list.length,
              universities: [...new Set(list.map((x) => x.uni))].map((u) => ({
                code: u,
                name: universityByCode(u)?.name ?? u,
              })),
              sources: p?.sources ?? [],
            };
          }),
        );
        return { kind, items };
      }

      const details: Detail[] = [];
      for (const id of ids) {
        const r = await bal.call<Detail>('GET', `/v1/programmes/${encodeURIComponent(id)}`);
        if (r.status !== 200)
          return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: `Няма специалност ${id}` });
        details.push(r.body);
      }
      const assessed = new Map<string, { bal: number | null; column: string | null; missing: string[] }>();
      if (grades && Object.keys(grades).length) {
        const r = await bal.call<{
          results: { id: string; bal?: number | null; column?: string | null; missing?: string[] }[];
        }>('POST', '/v1/evaluate-batch', { grades, ids });
        for (const a of r.body.results)
          assessed.set(a.id, { bal: a.bal ?? null, column: a.column ?? null, missing: a.missing ?? [] });
      }
      const items = details.map((p) => {
        const u = universityByCode(p.uni);
        const last = Math.max(0, ...p.minimums.map((m) => m.year));
        const mins = p.minimums.filter((m) => m.year === last && m.group === 'общо');
        return {
          id: p.id,
          name: p.name,
          form: p.form,
          faculty: p.faculty,
          uni: p.uni,
          uniName: u?.name ?? p.uni,
          city: u ? (cityById(u.city)?.name ?? u.city) : null,
          directionCode: p.directionCode,
          directionName: p.directionCode ? (directionByCode(p.directionCode)?.name ?? null) : null,
          years: p.directionCode ? (profileByCode(p.directionCode)?.years ?? null) : null,
          formulaText: p.formulaText,
          maxBal: p.maxBal,
          lastMinimum: mins.length
            ? { year: last, minBal: Math.min(...mins.map((m) => m.minBal)), sourceUrl: mins[0]!.sourceUrl }
            : null,
          chance: assessed.get(p.id) ?? null,
          amenities: amenitySummary(p.uni, p.directionCode),
          contact: admissionsContact(p.uni),
          source: p.source,
        };
      });
      return { kind, items, note: 'Прогноза по миналогодишни минимуми, не гаранция за прием.' };
    },
  );
}
