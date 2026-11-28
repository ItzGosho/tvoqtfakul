/**
 * Удобства на университетите (`data/places/amenities/<CODE>.json`): контакти, цени на общежития,
 * учене и работа, такси по направление, стипендии, Еразъм+, кариерен център, студентски живот, достъпност.
 * Само факти с източник; липсващото е null. Форматът е в `data/places/amenities/SPEC.md`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './data.js';
import { universityByCode } from './places.js';

type Sourced<T> = (T & { sourceUrl?: string | null }) | null;

export interface Amenities {
  code: string;
  checkedAt: string | null;
  contacts: Sourced<{ admissionsEmail: string | null; admissionsPhone: string | null; admissionsUrl: string | null }>;
  dormPrices: Sourced<{
    min: number | null;
    max: number | null;
    currency: string | null;
    per: string | null;
    year: string | null;
    note?: string | null;
  }>;
  workAndStudy: {
    forms?: string[];
    individualPlan?: Sourced<{ available: boolean | null; summary: string | null }>;
    note?: string | null;
  } | null;
  fees: {
    summary?: string | null;
    byDirection?: {
      directionCode: string;
      stateFundedPerYear: number | null;
      paidPerYear: number | null;
      currency: string | null;
      year: string | null;
      note?: string | null;
      sourceUrl: string | null;
    }[];
    sourceUrl?: string | null;
  } | null;
  scholarships: Sourced<{ summary: string | null }>;
  erasmus: Sourced<{ available: boolean | null; summary: string | null }>;
  careerCenter: Sourced<{ available: boolean | null; summary: string | null; url?: string | null }>;
  studentLife: Sourced<{ sport?: string | null; clubs?: string | null; canteen?: string | null }>;
  accessibility: Sourced<{ summary: string | null }>;
  gaps: string[];
}

const cache = new Map<string, Amenities | null>();

export function amenities(code: string): Amenities | null {
  if (cache.has(code)) return cache.get(code)!;
  const file = join(dataDir(), 'places', 'amenities', `${code}.json`);
  let value: Amenities | null = null;
  if (existsSync(file)) {
    try {
      value = JSON.parse(readFileSync(file, 'utf8')) as Amenities;
    } catch {
      value = null;
    }
  }
  cache.set(code, value);
  return value;
}

export const resetAmenities = () => cache.clear();

/** Официален контакт за прием: от удобствата, иначе страницата за прием от профила на университета. */
export function admissionsContact(code: string) {
  const c = amenities(code)?.contacts;
  const u = universityByCode(code);
  return {
    uni: code,
    name: u?.name ?? code,
    email: c?.admissionsEmail ?? null,
    phone: c?.admissionsPhone ?? null,
    url: c?.admissionsUrl ?? u?.admissionsUrl ?? u?.website ?? null,
    sourceUrl: c?.sourceUrl ?? u?.admissionsUrl ?? null,
  };
}

/** Кратко резюме за таблицата „Къде се учи“ и за сравнението. */
export function amenitySummary(code: string, directionCode?: string | null) {
  const a = amenities(code);
  const u = universityByCode(code);
  const fee = directionCode ? a?.fees?.byDirection?.find((f) => f.directionCode === directionCode) : undefined;
  return {
    dorms: u?.dorms?.available ?? null,
    dormPrice: a?.dormPrices && a.dormPrices.min !== null ? a.dormPrices : null,
    forms: a?.workAndStudy?.forms ?? u?.workStudy?.forms ?? [],
    individualPlan: a?.workAndStudy?.individualPlan?.available ?? null,
    fee: fee ?? null,
    scholarships: a?.scholarships?.summary ? true : null,
    erasmus: a?.erasmus?.available ?? null,
    careerCenter: a?.careerCenter?.available ?? null,
    accessibility: a?.accessibility?.summary ? true : null,
    checkedAt: a?.checkedAt ?? u?.checkedAt ?? null,
  };
}
