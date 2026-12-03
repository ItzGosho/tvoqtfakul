import { parse } from '../../../../services/bal/src/dsl/parser';
import type { Node } from '../../../../services/bal/src/dsl/ast';
import { gradeName, subjects } from './format';

/** Display the parsed calculation, preserving grouping and the order of fallback choices. */
export function readableFormula(expression?: string | null): string | null {
  if (!expression) return null;
  function render(node: Node): string {
    if (node.k === 'num') return new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 10 }).format(node.v);
    if (node.k === 'var') {
      const subject = subjects[node.code];
      if (node.kind === 'DIP_AVG') return 'успех от дипломата';
      if (!subject) return gradeName(`${node.kind}:${node.code}`);
      if (node.kind === 'DIP') return `оценка по ${subject} от дипломата`;
      if (node.kind === 'EXAM') return `изпит по ${subject}`;
      return `ДЗИ по ${subject}${node.kind === 'DZI2' ? ' (профилирана подготовка)' : ''}`;
    }
    if (node.k === 'max') return `по-високото от (${node.items.map(render).join('; ')})`;
    if (node.k === 'coalesce') return `първата налична оценка от (${node.items.map(render).join('; ')})`;
    if (node.k === 'add')
      // „− 500“ (изваждане на число, напр. НБУ), а не „+ -500“.
      return node.items
        .map((item, i) =>
          item.k === 'num' && item.v < 0
            ? `${i ? ' − ' : '−'}${render({ k: 'num', v: -item.v })}`
            : `${i ? ' + ' : ''}${render(item)}`,
        )
        .join('');
    return node.items.map((item) => (item.k === 'add' ? `(${render(item)})` : render(item))).join(' × ');
  }
  try {
    return render(parse(expression));
  } catch {
    return null;
  }
}
