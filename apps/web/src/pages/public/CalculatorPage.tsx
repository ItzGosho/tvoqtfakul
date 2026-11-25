import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { GradesForm } from '../../components/GradesForm';
import { Results, columnInfo } from '../../components/results';
import { ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import { Compass, Search, Shield, Sparkles } from '../../components/icons';
import { unis } from '../../lib/format';
import type { Match, University } from '../../lib/types';

export function CalculatorPage() {
  const { grades, setGrades, gender, setGender } = useSession();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [uni, setUni] = useState('');
  const universities = useGet<University[]>('/bal/v1/universities');
  const ready = grades['DIP:AVG'] !== undefined && grades['DZI:BEL'] !== undefined;
  const match = useQuery({
    queryKey: ['/bal/v1/match', grades, gender],
    queryFn: () => api<Match>('POST', '/bal/v1/match', { grades, gender }),
    enabled: ready,
  });
  const total = universities.data?.reduce((sum, u) => sum + u.programmes, 0);
  return (
    <>
      <PageHeading
        eyebrow="ТВОЯТ СЛЕДВАЩ ИЗБОР"
        title="Виж накъде можеш да поемеш."
        description="Твоите оценки. Реални възможности. По-ясен избор."
      >
        <div className="heading-stamp">
          <Shield size={18} />
          <span>
            Проверени формули
            <br />
            <strong>Официални източници</strong>
          </span>
        </div>
      </PageHeading>
      <div className="calculator-intro">
        <section className="panel grade-panel">
          <GradesForm
            initial={grades}
            gender={gender}
            busy={match.isFetching}
            onSubmit={(g, s) => {
              setGrades(g);
              setGender(s);
            }}
          />
        </section>
        <aside className="guide-panel">
          <span className="eyebrow">ИЗБОРЪТ ЗАПОЧВА ОТ ТЕБ</span>
          <Compass size={40} />
          <h2>
            Повече яснота.
            <br />
            По-малко „ами ако“.
          </h2>
          <p>Виж къде ти стига балът и какво още ти трябва за желаната специалност.</p>
          <div className="guide-stats">
            <div>
              <strong>{total ?? '—'}</strong>
              <span>специалности</span>
            </div>
            <div>
              <strong>{universities.data?.length ?? '—'}</strong>
              <span>университета</span>
            </div>
          </div>
        </aside>
      </div>
      <section className="results-section">
        <div className="section-line results-toolbar">
          <div>
            <h2>Твоите възможности</h2>
            <p>{ready ? 'Разгледай, сравни и запази своите цели.' : 'Въведи оценките си, за да видиш своя бал.'}</p>
          </div>
          <div className="filters">
            <Field label="Търси специалност">
              {(id) => (
                <div className="input-icon">
                  <Search size={17} />
                  <input
                    id={id}
                    type="search"
                    placeholder="Търси специалност…"
                    value={query}
                    maxLength={100}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              )}
            </Field>
            <Field label="Университет">
              {(id) => (
                <select id={id} value={uni} onChange={(e) => setUni(e.target.value)}>
                  <option value="">Всички университети</option>
                  {universities.data?.map((u) => (
                    <option key={u.code} value={u.code}>
                      {unis[u.code] ?? u.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        </div>
        <ErrorBox error={universities.error} retry={() => void universities.refetch()} />
        <ErrorBox error={match.error} retry={() => void match.refetch()} />
        {match.isPending && ready ? (
          <Skeleton />
        ) : match.data ? (
          <Results match={match.data} query={query} uni={uni} />
        ) : (
          !match.error && (
            <div className="results-empty">
              <div className="results-grid">
                {(['in', 'close', 'out'] as const).map((k) => {
                  const Icon = columnInfo[k].icon;
                  return (
                    <section key={k} className={`preview-column ${k}`}>
                      <Icon />
                      <h3>{columnInfo[k].label}</h3>
                      <p>{columnInfo[k].description}</p>
                    </section>
                  );
                })}
              </div>
              <p className="muted">Не е нужна регистрация. Оценките остават само в тази сесия.</p>
            </div>
          )
        )}
      </section>
      <section className="help-strip">
        <Sparkles />
        <div>
          <h3>Още търсиш своята посока?</h3>
          <p>Започни от интересите си, а не само от оценките.</p>
        </div>
        <Link className="secondary" to="/directions">
          Разгледай направленията
        </Link>
      </section>
    </>
  );
}
