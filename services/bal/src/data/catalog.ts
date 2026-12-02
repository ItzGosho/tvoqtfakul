/**
 * Каталог: зарежда формулите и минималните балове от `data/` и ги свързва.
 * Формулите са данни, не код: нова година = нов JSON, без промяна в програмата.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, maxPossible, type Node } from '../dsl/index.js';
import { parseCsv } from './csv.js';
import { applyOverrides, type Overrides } from './overrides.js';

export interface MinRow {
  year: number;
  round: string; // "1", "2", "3", "доп"
  group: string; // "общо", "мъже", "жени", "платено", "жени (платено)", ...
  minBal: number;
  sourceUrl: string;
}

export interface Programme {
  id: string;
  uni: string;
  faculty: string;
  name: string;
  form: string;
  year: number;
  direction: string;
  /** Професионално направление по ПМС 125/2002 (напр. "4.6"), от data/fit/programme_directions.csv. */
  directionCode: string | null;
  formulaText: string;
  expr: string | null;
  ast: Node | null;
  parseError: string | null;
  maxBal: number | null; // по източника
  computedMax: number | null; // по формулата при всички 6.00
  notes: string;
  sourceUrl: string;
  sourceNote: string;
  minimums: MinRow[];
  /** Минимуми, отхвърлени като несъвместими с текущата формула (напр. по-високи от максимума ѝ). */
  rejectedMinimums: MinRow[];
  /**
   * Годината, по която се прави прогнозата: последната, за която университетът изобщо е публикувал
   * минимуми. Ако специалността няма ред за нея, прогноза няма (старите години са само история).
   */
  forecastYear: number | null;
}

export const UNIVERSITIES: Record<string, string> = {
  SU: 'Софийски университет „Св. Климент Охридски“',
  UNWE: 'УНСС',
  TUS: 'Технически университет – София',
  PU: 'Пловдивски университет „Паисий Хилендарски“',
  MUS: 'Медицински университет – София',
  MUP: 'Медицински университет – Пловдив',
  IUV: 'Икономически университет – Варна',
  TUV: 'Технически университет – Варна',
  MUV: 'Медицински университет – Варна',
  UAZ: 'Университет „Проф. д-р Асен Златаров“',
  RU: 'Русенски университет „Ангел Кънчев“',
  VTU: 'Великотърновски университет „Св. св. Кирил и Методий“',
  TRU: 'Тракийски университет',
  MUPL: 'Медицински университет – Плевен',
};

export function defaultDataDir(): string {
  if (process.env.TVOQTFAKUL_DATA_DIR) return resolve(process.env.TVOQTFAKUL_DATA_DIR);
  // src/data/catalog.ts и dist/data/catalog.js са на еднаква дълбочина → tvoqtfakul/data
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../../../data');
}

/** Нормализира име на специалност за съпоставяне между файловете (главни букви, кавички, интервали). */
export function normName(s: string): string {
  return s
    .toLocaleLowerCase('bg')
    .replace(/[„“”"'«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slug(s: string): string {
  const map: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l',
    м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch',
    ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya',
  };
  return normName(s)
    .split('')
    .map((c) => map[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export interface Catalog {
  programmes: Programme[];
  byId: Map<string, Programme>;
  unmatchedMinimums: number;
}

export function loadCatalog(dataDir = defaultDataDir(), overrides?: Overrides): Catalog {
  const programmes: Programme[] = [];
  const seen = new Map<string, number>();
  const formulaDir = join(dataDir, 'formulas');

  for (const file of readdirSync(formulaDir).sort()) {
    if (!/^[A-Z]+\.json$/.test(file)) continue; // пропуска examples_*, exams_*, README
    const records = JSON.parse(readFileSync(join(formulaDir, file), 'utf8')) as Record<string, unknown>[];
    for (const r of records) {
      const uni = String(r.uni);
      const name = String(r.programme);
      const form = String(r.form ?? 'редовна');
      let id = `${uni.toLowerCase()}-${slug(name)}-${slug(form)}`;
      const n = (seen.get(id) ?? 0) + 1;
      seen.set(id, n);
      if (n > 1) id = `${id}-${n}`;

      const expr = typeof r.formula_expr === 'string' && r.formula_expr.trim() ? r.formula_expr : null;
      let ast: Node | null = null;
      let parseError: string | null = null;
      if (expr) {
        try {
          ast = parse(expr);
        } catch (e) {
          parseError = (e as Error).message;
        }
      }
      programmes.push({
        id,
        uni,
        faculty: String(r.faculty ?? ''),
        name,
        form,
        year: Number(r.year),
        direction: String(r.direction ?? ''),
        directionCode: null,
        formulaText: String(r.formula_text ?? ''),
        expr,
        ast,
        parseError,
        maxBal: typeof r.max_bal === 'number' ? r.max_bal : null,
        computedMax: ast ? maxPossible(ast) : null,
        notes: String(r.notes ?? ''),
        sourceUrl: String(r.source_url ?? ''),
        sourceNote: String(r.source_note ?? ''),
        minimums: [],
        rejectedMinimums: [],
        forecastYear: null,
      });
    }
  }

  // Свързване на минималните балове по (университет, име, форма).
  const index = new Map<string, Programme[]>();
  for (const p of programmes) {
    const key = `${p.uni}|${normName(p.name)}|${normName(p.form)}`;
    index.set(key, [...(index.get(key) ?? []), p]);
  }
  let unmatched = 0;
  const minDir = join(dataDir, 'minimums');
  if (existsSync(minDir)) {
    for (const file of readdirSync(minDir)) {
      if (!file.endsWith('.csv')) continue;
      for (const row of parseCsv(readFileSync(join(minDir, file), 'utf8'))) {
        const minBal = Number(String(row.min_bal).replace(',', '.'));
        if (!Number.isFinite(minBal)) continue;
        const key = `${row.uni}|${normName(row.programme ?? '')}|${normName(row.form || 'редовна')}`;
        const targets = index.get(key);
        if (!targets) {
          unmatched++;
          continue;
        }
        for (const p of targets) {
          p.minimums.push({
            year: Number(row.year),
            round: String(row.round),
            group: String(row.group || 'общо'),
            minBal,
            sourceUrl: String(row.source_url ?? ''),
          });
        }
      }
    }
  }

  // Професионални направления: отделен файл, за да може да се допълва без промяна на формулите.
  const directionsFile = join(dataDir, 'fit', 'programme_directions.csv');
  if (existsSync(directionsFile)) {
    const byId = new Map(programmes.map((p) => [p.id, p]));
    for (const row of parseCsv(readFileSync(directionsFile, 'utf8'))) {
      const p = byId.get(String(row.programme_id));
      if (p && row.direction_code) p.directionCode = String(row.direction_code);
    }
  }

  const catalog: Catalog = { programmes, byId: new Map(programmes.map((p) => [p.id, p])), unmatchedMinimums: unmatched };
  if (overrides) applyOverrides(catalog, overrides);

  // Защита: минимумите може да са от друга година, в която формулата е била различна (или
  // името съвпада с друга специалност). Ако някой минимум е над максимума на текущата
  // формула, минимумите от тази година не са съпоставими и не ги ползваме за класификация.
  // Отхвърля се цялата година, а не само реда, но другите години остават.
  for (const p of programmes) {
    if (p.computedMax === null) continue;
    const max = p.computedMax;
    const badYears = new Set(p.minimums.filter((m) => m.minBal > max + 0.005).map((m) => m.year));
    if (badYears.size === 0) continue;
    p.rejectedMinimums = p.minimums.filter((m) => badYears.has(m.year));
    p.minimums = p.minimums.filter((m) => !badYears.has(m.year));
  }

  // Прогнозата е по последната година, за която университетът е публикувал минимуми.
  const latest = new Map<string, number>();
  for (const p of programmes) {
    for (const m of [...p.minimums, ...p.rejectedMinimums]) latest.set(p.uni, Math.max(latest.get(p.uni) ?? 0, m.year));
  }
  for (const p of programmes) p.forecastYear = latest.get(p.uni) ?? null;

  return catalog;
}
