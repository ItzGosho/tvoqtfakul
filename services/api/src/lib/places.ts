/**
 * Университети, градове и общежития: `data/places/`.
 *
 * - universities.json – българските университети (общежития, работа и учене, линкове);
 * - cities.json       – градовете (разходи, работа, какво има да правиш);
 * - abroad.json       – университети извън България. Те нямат формула за бал, затова носят
 *                       собствени специалности с изискванията за прием в общия формат (AdmissionInfo).
 *
 * Всеки факт има източник. Липсващо = null, никога не е измислено.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AdmissionInfo } from './admission.js';
import { dataDir } from './data.js';

export interface PriceRange {
  min: number | null;
  max: number | null;
  year?: string | number | null;
  note?: string | null;
}

export interface Dorms {
  available: boolean | null;
  summary: string | null;
  places?: number | null;
  pricePerMonthBgn?: PriceRange | null;
  pricePerMonthEur?: PriceRange | null;
  eligibility?: string | null;
  howToApply?: string | null;
  sourceUrls: string[];
}

export interface WorkStudy {
  forms: string[];
  summary: string | null;
  careerCenterUrl?: string | null;
  sourceUrls: string[];
}

/** Специалност в чуждестранен университет: без формула, с изисквания в общия формат. */
export interface AbroadProgramme {
  id: string;
  name: string;
  directionCode: string;
  language: string;
  durationYears: number | null;
  admission: AdmissionInfo;
}

export interface UniversityProfile {
  code: string;
  name: string;
  /** ISO 3166-1 alpha-2; BG за българските. */
  country: string;
  city: string;
  website: string | null;
  admissionsUrl: string | null;
  dorms: Dorms | null;
  workStudy: WorkStudy | null;
  checkedAt: string | null;
  programmes?: AbroadProgramme[];
}

export interface City {
  id: string;
  name: string;
  country?: string;
  /** Останалите полета (разходи, работа, живот, транспорт) се подават към интерфейса както са в данните. */
  [key: string]: unknown;
}

function readArray<T>(rel: string): T[] {
  const file = join(dataDir(), rel);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T[]) : [];
}

let cache: { universities: UniversityProfile[]; cities: City[] } | undefined;

export function places() {
  if (cache) return cache;
  const bg = readArray<Omit<UniversityProfile, 'country'> & { country?: string }>('places/universities.json').map(
    (u) => ({ ...u, country: u.country ?? 'BG' }) as UniversityProfile,
  );
  const abroad = readArray<UniversityProfile>('places/abroad.json');
  cache = { universities: [...bg, ...abroad], cities: readArray<City>('places/cities.json') };
  return cache;
}

/** Само за тестове: данните се четат наново. */
export const resetPlaces = () => (cache = undefined);

export const universityByCode = (code: string) => places().universities.find((u) => u.code === code);
export const cityById = (id: string) => places().cities.find((c) => c.id === id);

/** Цената на общежитието в евро (от 2026 г. България е в еврозоната; 1 € = 1,95583 лв.). */
export function dormPriceEur(d: Dorms | null): { min: number; max: number } | null {
  if (!d) return null;
  if (d.pricePerMonthEur?.min != null)
    return { min: d.pricePerMonthEur.min, max: d.pricePerMonthEur.max ?? d.pricePerMonthEur.min };
  if (d.pricePerMonthBgn?.min != null) {
    const eur = (bgn: number) => Math.round((bgn / 1.95583) * 100) / 100;
    return { min: eur(d.pricePerMonthBgn.min), max: eur(d.pricePerMonthBgn.max ?? d.pricePerMonthBgn.min) };
  }
  return null;
}

/** Кратка карта на университета за списъци и препоръки. */
export function universityCard(u: UniversityProfile) {
  const city = cityById(u.city);
  return {
    code: u.code,
    name: u.name,
    country: u.country,
    city: { id: u.city, name: city?.name ?? u.city },
    website: u.website,
    dorms: { available: u.dorms?.available ?? null, priceEur: dormPriceEur(u.dorms) },
    workStudyForms: u.workStudy?.forms ?? [],
  };
}
