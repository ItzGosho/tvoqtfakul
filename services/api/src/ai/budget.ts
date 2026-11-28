/**
 * Бюджет за AI: таван на месец (решение Q7: €10). При достигане AI спира, а сайтът
 * продължава с демо двигателя – калкулаторът и всичко останало не зависят от AI.
 */
import { gte, sum } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { aiUsage } from '../db/schema.js';

/** $ за 1M токена (Anthropic, ноември 2026). Кеш: четене 0.1×, запис 1.25× от входа. */
export const PRICES: Record<string, { input: number; output: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-opus-5-5': { input: 4, output: 20 },
};

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export function costUsd(model: string, u: TokenUsage): number {
  const p = PRICES[model] ?? PRICES['claude-opus-5-5']!; // непознат модел → смятаме по-скъпо, за да не надвишим тавана
  const read = u.cache_read_input_tokens ?? 0;
  const write = u.cache_creation_input_tokens ?? 0;
  return (u.input_tokens * p.input + read * p.input * 0.1 + write * p.input * 1.25 + u.output_tokens * p.output) / 1e6;
}

/** Търсене в интернет (web_search): $10 за 1000 търсения, отделно от токените. */
export const WEB_SEARCH_USD = 0.01;

export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function spentThisMonthUsd(db: Db): Promise<number> {
  const [r] = await db
    .select({ s: sum(aiUsage.costUsd) })
    .from(aiUsage)
    .where(gte(aiUsage.at, monthStart()));
  return Number(r?.s ?? 0);
}
