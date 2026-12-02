/**
 * Изчисляване на бал по AST + обяснение откъде идва всяка точка.
 *
 * Липсващи оценки:
 *  - в сума (`+`) или произведение липсващ член прави целия бал неизчислим
 *    и се връща изискване „нужна е оценка по …“;
 *  - в `max(...)` / `coalesce(...)` липсващите варианти се пропускат;
 *    неизчислим е само ако липсват всички.
 */
import { collectVars, varKey, type Node } from './ast.js';

/** Входни оценки: ключ "DZI:BEL" → 2.00–6.00. */
export type Grades = Readonly<Record<string, number>>;

/** Принос на една оценка в бала, напр. 3 × ДЗИ БЕЛ (5.50) = 16.50. */
export interface Contribution {
  key: string;
  grade: number;
  coef: number;
  points: number;
}

/** Изискване: нужна е поне една от изброените оценки. */
export interface Requirement {
  anyOf: string[];
}

export interface EvalResult {
  value: number | null;
  contributions: Contribution[];
  missing: Requirement[];
}

/**
 * Намира оценката за дадена променлива.
 * Допускане (документирано): ако формулата иска ДЗИ по профилирана подготовка (DZI2), а кандидатът има само
 * ДЗИ на общо ниво по същия предмет, ползваме него. Изключение (`strict`): формулата сама различава двете нива
 * за предмета (напр. ВТУ: общо ниво ×2, профилирано ×2,4); тогава общото ниво не се брои за профилирано.
 */
export function lookup(grades: Grades, key: string, strict?: ReadonlySet<string>): number | undefined {
  const direct = grades[key];
  if (direct !== undefined) return direct;
  if (key.startsWith('DZI2:') && !strict?.has(key)) return grades[`DZI:${key.slice(5)}`];
  return undefined;
}

/** DZI2 ключовете, за които формулата има и отделен DZI по същия предмет. */
function strictKeys(node: Node): Set<string> {
  const vars = collectVars(node);
  return new Set([...vars].filter((k) => k.startsWith('DZI2:') && vars.has(`DZI:${k.slice(5)}`)));
}

export function evaluate(node: Node, grades: Grades, strict: ReadonlySet<string> = strictKeys(node)): EvalResult {
  switch (node.k) {
    case 'num':
      return { value: node.v, contributions: [], missing: [] };

    case 'var': {
      const key = varKey(node.kind, node.code);
      const g = lookup(grades, key, strict);
      if (g === undefined) return { value: null, contributions: [], missing: [{ anyOf: [key] }] };
      return { value: g, contributions: [{ key, grade: g, coef: 1, points: g }], missing: [] };
    }

    case 'add': {
      const parts = node.items.map((n) => evaluate(n, grades, strict));
      const missing = parts.flatMap((r) => r.missing);
      if (parts.some((r) => r.value === null)) return { value: null, contributions: [], missing };
      return {
        value: parts.reduce((s, r) => s + (r.value as number), 0),
        contributions: parts.flatMap((r) => r.contributions),
        missing: [],
      };
    }

    case 'mul': {
      const parts = node.items.map((n) => evaluate(n, grades, strict));
      const missing = parts.flatMap((r) => r.missing);
      if (parts.some((r) => r.value === null)) return { value: null, contributions: [], missing };
      const value = parts.reduce((p, r) => p * (r.value as number), 1);
      // Линеен случай (коефициент × израз): мащабираме приносите на единствения неконстантен член.
      const nonConst = parts.filter((r) => r.contributions.length > 0);
      const constFactor = parts
        .filter((r) => r.contributions.length === 0)
        .reduce((p, r) => p * (r.value as number), 1);
      const contributions =
        nonConst.length === 1
          ? nonConst[0]!.contributions.map((c) => ({
              ...c,
              coef: c.coef * constFactor,
              points: c.points * constFactor,
            }))
          : parts.flatMap((r) => r.contributions);
      return { value, contributions, missing: [] };
    }

    case 'max':
    case 'coalesce': {
      const parts = node.items.map((n) => evaluate(n, grades, strict));
      const available = parts.filter((r) => r.value !== null);
      if (available.length === 0) {
        // Всяка алтернатива иска по една оценка (напр. max(DZI(MATH), EXAM(KSI_MATH))): стига коя да е от тях.
        if (parts.every((r) => r.missing.length === 1)) {
          const anyOf = [...new Set(parts.flatMap((r) => r.missing[0]!.anyOf))];
          return { value: null, contributions: [], missing: [{ anyOf }] };
        }
        // Алтернатива иска няколко оценки заедно: обединението им би обещало бал от една оценка, а той няма да се
        // сметне. Показваме честно най-късия път: алтернативата с най-малко липсващи групи.
        const shortest = parts.reduce((best, r) => (r.missing.length < best.missing.length ? r : best));
        return { value: null, contributions: [], missing: shortest.missing };
      }
      const chosen =
        node.k === 'coalesce'
          ? available[0]!
          : available.reduce((best, r) => ((r.value as number) > (best.value as number) ? r : best));
      return { value: chosen.value, contributions: chosen.contributions, missing: [] };
    }
  }
}

/** Закръгляне на бал до 2 знака, както го публикуват университетите. */
export function round2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

/** Максимален възможен бал: всички оценки са 6.00. */
export function maxPossible(node: Node): number {
  const all6 = new Proxy({} as Record<string, number>, { get: () => 6 });
  const r = evaluate(node, all6);
  return round2(r.value ?? 0);
}
