/**
 * „Най-популярните в момента“ направления: истински интерес в сайта за последните 14 дни.
 * Пазим само брой на направление на ден (`direction_interest`), не кой. Един човек (IP или
 * бисквитка) се брои веднъж на ден за направление; хешът е само в паметта и се чисти всеки ден.
 * Докато няма достатъчно интерес, редът идва от броя специалности в направлението.
 */
import { createHash } from 'node:crypto';
import { gte, sql } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { directionInterest } from '../db/schema.js';

const WINDOW_DAYS = 14;
const sofiaDay = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia' }).format(at);

export function popularity(db: Db) {
  let day = '';
  const seen = new Set<string>();

  /** Отбелязва интерес; не хвърля грешка (броенето никога не чупи заявката). */
  async function bump(codes: string[], who: string) {
    const today = sofiaDay();
    if (today !== day || seen.size > 200_000) {
      seen.clear();
      day = today;
    }
    const person = createHash('sha256').update(who).digest('base64url').slice(0, 16);
    const fresh = [...new Set(codes)].filter((c) => !seen.has(`${person}:${c}`));
    for (const c of fresh) seen.add(`${person}:${c}`);
    if (!fresh.length) return;
    await db
      .insert(directionInterest)
      .values(fresh.map((directionCode) => ({ directionCode, day: today, count: 1 })))
      .onConflictDoUpdate({
        target: [directionInterest.directionCode, directionInterest.day],
        set: { count: sql`${directionInterest.count} + 1` },
      })
      .catch(() => undefined);
  }

  /** Подредени по интерес (14 дни), после по броя специалности. */
  async function top(eligible: Map<string, number>, limit: number) {
    const since = sofiaDay(new Date(Date.now() - WINDOW_DAYS * 86_400_000));
    const rows = await db
      .select({ code: directionInterest.directionCode, n: sql<number>`sum(${directionInterest.count})::int` })
      .from(directionInterest)
      .where(gte(directionInterest.day, since))
      .groupBy(directionInterest.directionCode);
    const votes = new Map(rows.map((r) => [r.code, Number(r.n)]));
    return [...eligible.keys()]
      .sort((a, b) => (votes.get(b) ?? 0) - (votes.get(a) ?? 0) || eligible.get(b)! - eligible.get(a)!)
      .slice(0, limit);
  }

  async function cleanup() {
    const old = sofiaDay(new Date(Date.now() - 2 * WINDOW_DAYS * 86_400_000));
    await db.delete(directionInterest).where(sql`${directionInterest.day} < ${old}`);
  }

  return { bump, top, cleanup };
}
