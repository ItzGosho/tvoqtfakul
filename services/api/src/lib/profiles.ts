/**
 * Профили на направленията („Какво представлява“) от `data/fit/profiles/*.json`.
 * Всеки файл е масив от профили; форматът и правилото за истината са в `data/fit/profiles/SPEC.md`.
 * `goodFit` и `mayNotLike` са обобщение на сайта и всяко изречение носи основание (`basis`).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './data.js';

export interface DirectionProfile {
  code: string;
  name: string;
  summary: string;
  whatYouStudy: string[];
  years: { bachelor: number | null; master: number | null; integratedMaster: number | null; note: string | null };
  careers: { title: string; nkpd: string | null }[];
  employment: { indicator: string; value: string; unit: string; year: number | null; sourceUrl: string | null }[];
  goodFit: { text: string; basis: string }[];
  mayNotLike: { text: string; basis: string }[];
  schoolSubjects: string[];
  sources: { title: string; url: string }[];
  gaps: string[];
  checkedAt: string | null;
}

let cache: Map<string, DirectionProfile> | undefined;

export function profiles(): Map<string, DirectionProfile> {
  if (cache) return cache;
  cache = new Map();
  const dir = join(dataDir(), 'fit', 'profiles');
  if (!existsSync(dir)) return cache;
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    const list = JSON.parse(readFileSync(join(dir, f), 'utf8')) as DirectionProfile[];
    for (const p of Array.isArray(list) ? list : [list]) if (p?.code && p.summary) cache.set(p.code, p);
  }
  return cache;
}

export const profileByCode = (code: string) => profiles().get(code) ?? null;
export const resetProfiles = () => (cache = undefined);
