/**
 * AST (абстрактно синтактично дърво) на езика за формули за бал.
 *
 * Пример: `3*DZI(BEL) + max(DIP(MATH), DIP(INF))`
 *   add[ mul[num 3, var DZI:BEL], max[var DIP:MATH, var DIP:INF] ]
 */

/** Вид на оценката, която формулата използва. */
export type VarKind =
  | 'DZI' //  ДЗИ на профилирано ниво (B2 за езиците)
  | 'DZI2' // ДЗИ на общо ниво (B1 за езиците)
  | 'DIP' //  оценка от дипломата по предмет
  | 'EXAM' // университетски (кандидатстудентски) изпит
  | 'DIP_AVG'; // общ успех от дипломата

export type Node =
  | { k: 'num'; v: number }
  | { k: 'var'; kind: VarKind; code: string }
  | { k: 'add'; items: Node[] }
  | { k: 'mul'; items: Node[] }
  | { k: 'max'; items: Node[] }
  | { k: 'coalesce'; items: Node[] };

/** Уникален ключ на променлива, напр. "DZI:BEL" или "DIP:AVG". Използва се и във входните оценки. */
export function varKey(kind: VarKind, code: string): string {
  return kind === 'DIP_AVG' ? 'DIP:AVG' : `${kind}:${code}`;
}

/** Всички променливи (ключове), които се срещат във формулата. */
export function collectVars(node: Node, out = new Set<string>()): Set<string> {
  if (node.k === 'var') out.add(varKey(node.kind, node.code));
  else if (node.k !== 'num') node.items.forEach((n) => collectVars(n, out));
  return out;
}
