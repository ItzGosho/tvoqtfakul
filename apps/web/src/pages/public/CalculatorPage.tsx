import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, useGet } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { InlineGrades, ChoiceChips } from '../../components/journey';
import { QuizNudge, readQuizDirections } from '../../components/QuizNudge';
import { ColumnBadge, Results, columnInfo } from '../../components/results';
import { ErrorBox, Field, PageHeading, Skeleton } from '../../components/ui';
import { Search } from '../../components/icons';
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
  // Докато се смята с новата оценка, остават предишните резултати (без скелет): списъкът и отворените
  // групи не се затварят, а изгледът не скача.
  const [lastMatch, setLastMatch] = useState<Match>();
  useEffect(() => {
    if (match.data) setLastMatch(match.data);
  }, [match.data]);
  const shownMatch = match.data ?? (ready && !match.error ? lastMatch : undefined);
  const total = universities.data?.reduce((sum, u) => sum + u.programmes, 0);
  // Избран град → само университетите в него (иначе можеш да избереш „София“ и ТУ-Пловдив едновременно).
  const allowedUnis = city ? places.data?.filter((u) => u.city.id === city).map((u) => u.code) : undefined;
  // Градовете идват от университетите (по реда им в данните), не са записани в кода.
  const cityOptions = [...new Map((places.data ?? []).map((u) => [u.city.id, u.city.name])).entries()].map(
    ([id, label]) => ({ id, label }),
  );
  const uniOptions = (universities.data ?? []).filter((u) => !allowedUnis || allowedUnis.includes(u.code));
  return (
    <>
      <PageHeading
        title="Калкулатор на бала"
        description="Сметни бала си по официалната формула и го сравни с минималния бал от миналата година."
      />
      <div className="calculator-intro">
        <InlineGrades collapsible primary reveal=".results-live" />
        <div className="calc-guide">
          <h2>Как работи</h2>
          <ol className="calc-steps">
            <li>
              <strong>Въведи оценките си.</strong> Успех от дипломата и ДЗИ по БЕЛ стигат за начало; другите изпити
              добави после.
            </li>
            <li>
              <strong>Виж бала си за всяка специалност.</strong> Смятаме го по формулата на университета, с линк към
              документа.
            </li>
            <li>
              <strong>Сравни с минимума.</strong> „Влизаш“, „На косъм“ или „Нереалистично“ спрямо последното класиране.
              Това е прогноза, не гаранция.
            </li>
          </ol>
          {total !== undefined && (
            <p className="calc-coverage">
              <strong>{total}</strong> специалности в <strong>{universities.data?.length}</strong> университета
            </p>
          )}
        </div>
      </div>
      {/* Без профил на влезлия да не мига подканата, докато профилът се зарежда. */}
      {!mine.length && (!user || (user.role === 'student' && profile.data)) && <QuizNudge where="calculator" />}
      <section className="results-section">
        <div className="results-head">
          <h2>Твоите възможности</h2>
          <p>{ready ? 'Разгледай, сравни и запази своите цели.' : 'Въведи оценките си, за да видиш своя бал.'}</p>
        </div>
        <div className="filters">
          <Field label="Търси специалност">
            {(id) => (
              <div className="input-icon">
                <Search size={18} />
                <input
                  id={id}
                  type="search"
                  placeholder="Например Право"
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
                {uniOptions.map((u) => (
                  <option key={u.code} value={u.code}>
                    {unis[u.code] ?? u.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <ChoiceChips
            label="Град"
            value={[city]}
            options={[{ id: '', label: 'Всички градове' }, ...cityOptions]}
            onChange={(v) => {
              const next = v[0] ?? '';
              setCity(next);
              // Университет от друг град вече не е избран.
              if (next && uni && places.data?.find((u) => u.code === uni)?.city.id !== next) setUni('');
            }}
          />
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
        </div>
        <ErrorBox error={universities.error} retry={() => void universities.refetch()} />
        <ErrorBox error={match.error} retry={() => void match.refetch()} />
        {shownMatch ? (
          <Results
            match={shownMatch}
            query={query}
            uni={uni}
            allowedUnis={allowedUnis}
            directions={onlyMine ? mine : undefined}
            prefer={mine}
          />
        ) : match.isPending && ready ? (
          <Skeleton />
        ) : (
          !match.error && (
            <div className="results-empty">
              <ul className="results-legend">
                {(['in', 'close', 'out'] as const).map((k) => (
                  <li key={k}>
                    <ColumnBadge column={k} />
                    <span>{columnInfo[k].description}</span>
                  </li>
                ))}
              </ul>
              <p className="muted">Не е нужна регистрация. Оценките остават само в тази сесия.</p>
            </div>
          )
        )}
      </section>
      <section className="help-strip">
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
