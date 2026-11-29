import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGet } from '../../lib/api';
import { Empty, ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import { Search } from '../../components/icons';
import { number, unis } from '../../lib/format';
import type { Programme } from '../../lib/types';
import { AdminNav } from './AdminNav';

export function FormulasPage() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(t);
  }, [text]);
  const q = useGet<Programme[]>(`/bal/v1/programmes?q=${encodeURIComponent(query)}`);
  const [limit, setLimit] = useState(30);
  return (
    <>
      <PageHeading
        eyebrow="Проверими данни"
        title="Редактор на формули"
        description="Изберете специалност. Всяка промяна изисква източник и проверка."
      />
      <AdminNav />
      <Field label="Търсене по специалност">
        {(id) => (
          <div className="input-icon">
            <Search />
            <input
              id={id}
              type="search"
              value={text}
              maxLength={100}
              onChange={(e) => {
                setText(e.target.value);
                setLimit(30);
              }}
              placeholder="Например: Право"
            />
          </div>
        )}
      </Field>
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        <div className="panel table-scroll">
          <table>
            <thead>
              <tr>
                <th>Специалност</th>
                <th>Университет</th>
                <th>Максимален бал</th>
                <th>Формула</th>
              </tr>
            </thead>
            <tbody>
              {q.data?.slice(0, limit).map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link to={`/admin/formulas/${p.id}`}>{p.name}</Link>
                    <small className="block">{p.form}</small>
                  </td>
                  <td>{unis[p.uni]}</td>
                  <td>{number(p.maxBal)}</td>
                  <td>
                    {p.computable ? 'Налична' : 'Нужна е формула'}
                    {p.edited ? ' · редактирана' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!q.data?.length && <Empty title="Няма съвпадения" />}
          {(q.data?.length ?? 0) > limit && (
            <button className="secondary" onClick={() => setLimit(limit + 40)}>
              Покажете още
            </button>
          )}
        </div>
      )}
    </>
  );
}
