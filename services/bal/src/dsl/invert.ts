/**
 * Обръщане: „каква оценка ми трябва по X, за да стигна бал T?“
 *
 * Всяка формула е монотонна (само +, × с положителни коефициенти и max), затова
 * балът като функция от една оценка g е ненамаляваща. Тогава минималното g с
 * бал(g) ≥ T се намира с двоично търсене (бисекция) върху [3.00; 6.00].
 * Работи и когато оценката участва в max(...), където аналитичното решаване е неудобно.
 */
import type { Node } from './ast.js';
import { evaluate, type Grades } from './evaluate.js';

export const MIN_PASS = 3.0; // най-ниската успешна оценка на ДЗИ/изпит
export const MAX_GRADE = 6.0;

export type InvertResult =
  | { status: 'already'; grade: number } // и с 3.00 стигаш целта
  | { status: 'needed'; grade: number } // нужна е поне тази оценка
  | { status: 'unreachable' } // дори с 6.00 не стига
  | { status: 'irrelevant' }; // оценката не прави бала изчислим

export function invert(node: Node, grades: Grades, key: string, target: number): InvertResult {
  const balWith = (g: number) => evaluate(node, { ...grades, [key]: g }).value;

  const atMax = balWith(MAX_GRADE);
  if (atMax === null) return { status: 'irrelevant' };
  if (atMax < target) return { status: 'unreachable' };
  const atMin = balWith(MIN_PASS);
  if (atMin !== null && atMin >= target) return { status: 'already', grade: MIN_PASS };

  // Работим в цели стотни, за да е резултатът точна оценка с 2 знака.
  let lo = Math.round(MIN_PASS * 100); // bal(lo) < target
  let hi = Math.round(MAX_GRADE * 100); // bal(hi) >= target
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const v = balWith(mid / 100);
    if (v !== null && v >= target) hi = mid;
    else lo = mid;
  }
  return { status: 'needed', grade: hi / 100 };
}
