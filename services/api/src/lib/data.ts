/**
 * Статични данни от `data/` (направления, учебни планове, РСВУ, календар, ДЗИ).
 * Зареждат се веднъж при старт; всеки запис носи източник.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './csv.js';

/** Критерии за оценяване на задача 41 (есе / интерпретативно съчинение), data/dzi/essay_criteria.json. */
export interface EssayCriteria {
  _meta: {
    task: string;
    max_points: number;
    format_source_url: string;
    format_source_note: string;
    parameters_source_url: string;
    breakdown_note: string;
  };
  types: Record<
    'interpretive' | 'essay',
    { name: string; groups: { name: string; points: number; items: { text: string; max: number }[] }[] }
  >;
}

export function dataDir(): string {
  if (process.env.TVOQTFAKUL_DATA_DIR) return resolve(process.env.TVOQTFAKUL_DATA_DIR);
  // src/lib/data.ts и dist/lib/data.js са на еднаква дълбочина → tvoqtfakul/data
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../../../data');
}

const readJson = <T>(rel: string): T => JSON.parse(readFileSync(join(dataDir(), rel), 'utf8')) as T;
const readCsv = (rel: string) => parseCsv(readFileSync(join(dataDir(), rel), 'utf8'));

export interface Direction {
  code: string;
  name: string;
  areaCode: string;
  areaName: string;
}

interface DirectionsFile {
  source_url: string;
  source_note: string;
  caveat: string;
  areas: { code: string; name: string; directions: { code: string; name: string }[] }[];
}

export interface CalendarEvent {
  uni: string;
  event: string;
  start: string | null;
  end: string | null;
  source_url: string;
}

let cache: ReturnType<typeof load> | undefined;

function load() {
  const dir = readJson<DirectionsFile>('fit/directions.json');
  const directions: Direction[] = dir.areas.flatMap((a) =>
    a.directions.map((d) => ({ code: d.code, name: d.name, areaCode: a.code, areaName: a.name })),
  );
  const curricula = readJson<{ records: { uni: string; programme: string; direction_code: string }[] }>(
    'fit/curricula.json',
  ).records;
  const rsvu = readCsv('fit/rsvu.csv');
  const cal2026 = readJson<CalendarEvent[]>('calendar/2026.json');
  const cal2027 = existsSync(join(dataDir(), 'calendar/2027.json'))
    ? readJson<CalendarEvent[]>('calendar/2027.json')
    : [];
  const dates = readJson<{
    order: { number: string; source_url: string };
    exam_dates: {
      may_june: {
        bel_mandatory: string;
        second_mandatory_or_professional_qualification: string;
        additional_optional: string;
      };
    };
    application_deadlines_zayavlenia_for_DZI?: { may_june?: { submit_and_register_in_EIISP?: string } };
  }>('dzi/dates_2027.json');
  const dziProgrammes = readJson<{ subjects: Record<string, unknown> }>('dzi/programmes.json').subjects;
  const pastPapers = readCsv('dzi/past_papers.csv');
  const pointsToGrade = readJson<Record<string, unknown>>('dzi/points_to_grade.json');
  const essayCriteria = readJson<EssayCriteria>('dzi/essay_criteria.json');
  return {
    directions,
    directionsSource: { url: dir.source_url, note: dir.source_note, caveat: dir.caveat },
    curricula,
    rsvu,
    calendar: { 2026: cal2026, 2027: cal2027 },
    dates,
    dziProgrammes,
    pastPapers,
    pointsToGrade,
    essayCriteria,
  };
}

export const data = () => (cache ??= load());

export const directionByCode = (code: string) => data().directions.find((d) => d.code === code);

/** "2027-05-19 08:30" → Date в българско време (UTC+3 през май). */
function sofia(s: string): string {
  const [d, t = '00:00'] = s.split(' ');
  return `${d}T${t}:00+03:00`;
}

export function dziDates() {
  const m = data().dates.exam_dates.may_june;
  return {
    belDzi: sofia(m.bel_mandatory),
    secondDzi: sofia(m.second_mandatory_or_professional_qualification),
    optional: m.additional_optional,
    application: data().dates.application_deadlines_zayavlenia_for_DZI?.may_june?.submit_and_register_in_EIISP ?? null,
    order: data().dates.order.number,
    sourceUrl: data().dates.order.source_url,
  };
}

export function daysUntil(iso: string, now = new Date()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000));
}
