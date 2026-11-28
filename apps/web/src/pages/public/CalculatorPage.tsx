import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { InlineGrades, ChoiceChips } from '../../components/journey';
import { QuizNudge, readQuizDirections } from '../../components/QuizNudge';
import { Results, columnInfo } from '../../components/results';
import { ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import { Compass, Search, Shield, Sparkles } from '../../components/icons';
import { unis } from '../../lib/format';
import type { Match, Profile, University, UniversitySummary } from '../../lib/types';

export function CalculatorPage() {
  const { user, grades, gender } = useSession();
  const [params] = useSearchParams();
  const profile = useGet<Profile>('/api/me/profile', user?.role === 'student');
  // „Твоите направления“: от линка (?direction=4.6) или от теста/интервюто в профила.
  const mine = params.get('direction')
    ? params.get('direction')!.split(',')
    : (profile.data?.fit?.directions.map((d) => d.code) ?? (user ? [] : readQuizDirections()));
  // По подразбиране всички специалности, твоите направления са най-горе (prefer). Само при връзка към
  // конкретно направление (?direction=4.6) се показват само неговите.
  const [onlyMine, setOnlyMine] = useState(!!params.get('direction'));
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [uni, setUni] = useState('');
  const [city, setCity] = useState('');
  const places = useGet<UniversitySummary[]>('/api/universities');
  const universities = useGet<University[]>('/bal/v1/universities');
  const ready = grades['DIP:AVG'] !== undefined && grades['DZI:BEL'] !== undefined;
  const match = useQuery({
    queryKey: ['/bal/v1/match', grades, gender],
    queryFn: () => api<Match>('POST', '/bal/v1/match', { grades, gender }),
    enabled: ready,
  });
  const total = universities.data?.reduce((sum, u) => sum + u.programmes, 0);
  // Избран град → само университетите в него (иначе можеш да избереш „София“ и ТУ-Пловдив едновременно).
  const allowedUnis = city ? places.data?.filter((u) => u.city.id === city).map((u) => u.code) : undefined;
  const uniOptions = (universities.data ?? []).filter((u) => !allowedUnis || allowedUnis.includes(u.code));
  return (
    <>
      <PageHeading
        eyebrow="КАНДИДАТСТВАНЕ"
        title="Калкулатор на бала"
        description="Сметни бала си по официалната формула и го сравни с минималния бал от миналата година."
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
        <InlineGrades collapsible primary reveal=".results-live" />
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
      <ol className="calc-steps">
        <li>
          <strong>Въведи оценките си.</strong> Успех от дипломата и ДЗИ по БЕЛ стигат за начало; другите изпити добави
          после.
        </li>
        <li>
          <strong>Виж бала си за всяка специалност.</strong> Смятаме го по формулата на университета, с линк към
          документа.
        </li>
        <li>
          <strong>Сравни с минимума.</strong> „Влизаш“, „На косъм“ или „Нереалистично“ спрямо последното класиране. Това
          е прогноза, не гаранция.
        </li>
      </ol>
      {/* Без профил на влезлия да не мига подканата, докато профилът се зарежда. */}
      {!mine.length && (!user || (user.role === 'student' && profile.data)) && <QuizNudge where="calculator" />}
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
            {mine.length > 0 && (
              <ChoiceChips
                label="Направления"
                value={[onlyMine ? 'mine' : 'all']}
                options={[
                  { id: 'mine', label: `Моите направления (${mine.length})` },
                  { id: 'all', label: 'Всички' },
                ]}
                onChange={(v) => setOnlyMine(v[0] !== 'all')}
              />
            )}
            <ChoiceChips
              label="Град"
              value={[city]}
              options={[
                { id: '', label: 'Всички градове' },
                { id: 'sofia', label: 'София' },
                { id: 'plovdiv', label: 'Пловдив' },
                { id: 'varna', label: 'Варна' },
              ]}
              onChange={(v) => {
                const next = v[0] ?? '';
                setCity(next);
                // Университет от друг град вече не е избран.
                if (next && uni && places.data?.find((u) => u.code === uni)?.city.id !== next) setUni('');
              }}
            />
            <ChoiceChips
              label="Университет"
              options={[
                { id: '', label: 'Всички' },
                ...uniOptions.map((u) => ({ id: u.code, label: unis[u.code] ?? u.name })),
              ]}
              value={[uni]}
              onChange={(v) => setUni(v[0] ?? '')}
            />
          </div>
        </div>
        <ErrorBox error={universities.error} retry={() => void universities.refetch()} />
        <ErrorBox error={match.error} retry={() => void match.refetch()} />
        {match.isPending && ready ? (
          <Skeleton />
        ) : match.data ? (
          <Results
            match={match.data}
            query={query}
            uni={uni}
            allowedUnis={allowedUnis}
            directions={onlyMine ? mine : undefined}
            prefer={mine}
          />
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
