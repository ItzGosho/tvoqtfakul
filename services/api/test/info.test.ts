import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import { belPlan } from '../src/lib/belplan.js';
import { buildIcs } from '../src/lib/ics.js';

let env: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => (env = await setup({ seed: false })));
afterAll(async () => env.close());

describe('публични данни', () => {
  it('здраве: 200, а без bal 503', async () => {
    expect((await env.app.inject('/api/health')).json()).toEqual({ ok: true, db: true, bal: true });
    env.setBalDown(true);
    expect((await env.app.inject('/api/health')).statusCode).toBe(503);
    env.setBalDown(false);
  });

  it('52 направления с източник', async () => {
    const r = (await env.app.inject('/api/directions')).json();
    expect(r.directions).toHaveLength(52);
    expect(r.source.url).toMatch(/^https:/);
    const d = (await env.app.inject('/api/directions/4.6')).json();
    expect(d.name).toBe('Информатика и компютърни науки');
    expect((await env.app.inject('/api/directions/99.9')).statusCode).toBe(404);
  });

  it('ДЗИ: дати от заповедта на МОН', async () => {
    const r = (await env.app.inject('/api/dzi')).json();
    expect(r.dates.order).toBe('РД09-3343/31.08.2026');
    expect(r.dates.belDzi).toBe('2027-05-19T08:30:00+03:00');
  });

  it('календар: филтър по университет', async () => {
    const r = (await env.app.inject('/api/calendar?unis=SU')).json();
    expect(r.dzi.length).toBeGreaterThanOrEqual(2);
    expect(r.universities2026Reference.length).toBeGreaterThan(0);
    expect(r.universities2026Reference.every((e: { uniCode: string }) => e.uniCode === 'SU')).toBe(true);
    expect((await env.app.inject('/api/calendar?unis=su;drop')).statusCode).toBe(400);
  });

  it('iCal файл по RFC 5545', async () => {
    const r = await env.app.inject('/api/calendar.ics');
    expect(r.headers['content-type']).toContain('text/calendar');
    expect(r.body.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(r.body).toContain('SUMMARY:ДЗИ по БЕЛ');
    expect(r.body).toContain('DTSTART:20270519T053000Z');
    for (const line of r.body.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });

  it('iCal: екраниране и цял ден', () => {
    const s = buildIcs(
      't',
      [{ uid: 'u', title: 'a, b; c', start: '2027-02-04', end: '2027-02-19' }],
      new Date('2026-11-23T00:00:00Z'),
    );
    expect(s).toContain(String.raw`SUMMARY:a\, b\; c`);
    expect(s).toContain('DTSTART;VALUE=DATE:20270204');
    expect(s).toContain('DTEND;VALUE=DATE:20270220');
  });

  it('план за БЕЛ: покрива всички теми и завършва с пробни изпити', async () => {
    const p = belPlan({ from: new Date('2026-11-23'), hoursPerWeek: 5 });
    expect(p.weeksLeft).toBe(25);
    expect(p.weeks).toHaveLength(25);
    expect(p.weeks.at(-1)!.kind).toBe('final');
    expect(p.weeks.filter((w) => w.kind !== 'learn')).toHaveLength(3);
    const focus = p.weeks.flatMap((w) => w.focus).join('|');
    expect(focus).toContain('Любовта');
    expect(focus).toContain('Книжовноезикови норми');
    expect(p.weeks.find((w) => w.kind === 'mock')!.tasks[0]).toMatch(/ДЗИ .* 2026/);
  });
  it('критериите за съчинението: два вида текст по 30 точки', () => {
    const c = belPlan({ from: new Date('2026-11-23') }).essayCriteria;
    expect(c.types.map((t) => t.name)).toEqual(['Интерпретативно съчинение', 'Есе']);
    for (const t of c.types) {
      expect(t.groups.reduce((n, g) => n + g.points, 0)).toBe(30);
      for (const g of t.groups) expect(g.items.reduce((n, i) => n + i.max, 0)).toBe(g.points);
    }
  });

  it('план за БЕЛ: валидира часовете', async () => {
    expect((await env.app.inject('/api/bel/plan?hoursPerWeek=50')).statusCode).toBe(400);
    expect((await env.app.inject('/api/bel/plan?hoursPerWeek=3')).json().hoursPerWeek).toBe(3);
  });

  it('план за БЕЛ: малко време → само пробен изпит и бележка', () => {
    const p = belPlan({ from: new Date('2027-05-03') });
    expect(p.weeksLeft).toBe(2);
    expect(p.note).toContain('малко време');
  });

  it('OpenAPI документацията е достъпна', async () => {
    const r = await env.app.inject('/api/docs/json');
    expect(r.statusCode).toBe(200);
    expect(Object.keys(r.json().paths).length).toBeGreaterThan(25);
  });
});
