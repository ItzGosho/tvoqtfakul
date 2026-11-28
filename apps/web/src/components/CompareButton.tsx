import { Link } from 'react-router-dom';
import { MAX_COMPARE, toggleCompare, useCompare, type CompareKind } from '../lib/compare';
import { Check, Plus } from './icons';

export function CompareButton({ kind, id }: { kind: CompareKind; id: string }) {
  const list = useCompare();
  const inList = list.kind === kind && list.ids.includes(id);
  const count = list.kind === kind ? list.ids.length : 0;
  return (
    <span className="compare-control">
      <button className="secondary" aria-pressed={inList} onClick={() => toggleCompare(kind, id)}>
        {inList ? <Check size={18} /> : <Plus size={18} />}
        {inList ? 'В сравнението' : 'Добави за сравнение'}
      </button>
      {count > 0 && (
        <Link to="/compare">
          Сравни ({count}/{MAX_COMPARE})
        </Link>
      )}
    </span>
  );
}
