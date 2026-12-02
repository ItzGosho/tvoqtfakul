import { AlertCircle, Check, MapPin, Plus, X } from './icons';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, useGet } from '../lib/api';
import { useQuery } from '../lib/query';
import { useSession } from '../lib/session';
import { ChoiceChips, InlineGrades } from './journey';
import { UniversityCard } from './UniversityCard';
import { Empty, ErrorBox, Forecast, Skeleton } from './ui';
import type { Direction, DirectionPick, Recommendations } from '../lib/types';
const COLUMN_LABEL = { in: 'влизаш', close: 'близо', out: 'не достига', unknown: 'няма минимум' } as const;

export function RecommendationResults({ initial }: { initial: Recommendations }) {
  const { grades, gender } = useSession();
  const [codes, setCodes] = useState(initial.directions.map((d) => d.code));
  const [adding, setAdding] = useState(false);
  const [showUnis, setShowUnis] = useState(false);
  const all = useGet<{ directions: Direction[] }>('/api/directions', adding);
  const query = useQuery({
    queryKey: ['/api/recommendations', codes, initial.preferences, grades, gender],
    queryFn: () =>
      api<Recommendations>('POST', '/api/recommendations', {
        directions: codes,
        preferences: initial.preferences,
        grades,
        gender,
      }),
    enabled: codes.length > 0,
  });
  const data = query.data;
  return (
    <div className="recommendation-results" aria-live="polite">
      <div className="cards-grid direction-results-grid">
        {codes.map((code) => {
          const d =
            initial.directions.find((d) => d.code === code) ?? all.data?.directions.find((d) => d.code === code);
          return (
            <article className="panel direction-result" key={code}>
              <div className="section-line">
                <h2>{d?.name ?? code}</h2>
                <button
                  className="icon-button direction-remove"
                  aria-label={`Премахни ${d?.name ?? code}`}
                  onClick={() => setCodes(codes.filter((c) => c !== code))}
                >
                  <X size={18} />
                </button>
              </div>
              {d && 'why' in d && (
                <p className="direction-why">
                  <Check size={18} />
                  <span>{d.why}</span>
                </p>
              )}
              {d && 'warning' in d && d.warning && (
                <p className="direction-warning">
                  <AlertCircle size={18} />
                  <span>{d.warning}</span>
                </p>
              )}
              {d && 'summary' in d && d.summary && <p className="muted direction-summary">{d.summary}</p>}
              {d && 'programmes' in d && !!d.programmes?.length && (
                <DirectionPicks
                  programmes={d.programmes}
                  more={d.more ?? 0}
                  chosenCities={'chosenCities' in d ? (d.chosenCities ?? null) : null}
                  focus={'focus' in d ? (d.focus ?? null) : null}
                />
              )}
              <Link className="secondary direction-explore" to={`/directions/${code}`}>
                Какво представлява
              </Link>
            </article>
          );
        })}
      </div>
      <button className="secondary result-add" aria-expanded={adding} onClick={() => setAdding(!adding)}>
        <Plus size={18} /> Добави направление
      </button>
      {adding && (
        <>
          <ErrorBox error={all.error} retry={() => void all.refetch()} />
          <ChoiceChips
            label="Избери направления"
            multiple
            max={10}
            value={codes}
            options={(all.data?.directions ?? []).map((d) => ({ id: d.code, label: d.name }))}
            onChange={setCodes}
          />
        </>
      )}
      <details className="panel result-grades">
        <summary>Виж шансовете си с оценки</summary>
        {(!data?.gradesUsed || !grades['DIP:AVG'] || !grades['DZI:BEL']) && (
          <p>Добави оценките си, за да видиш шансовете.</p>
        )}
        <InlineGrades collapsible />
      </details>
      <ErrorBox error={query.error} retry={() => void query.refetch()} />
      {!codes.length ? (
        <Empty title="Избери поне едно направление">
          <button className="secondary" onClick={() => setAdding(true)}>
            Добави направление
          </button>
        </Empty>
      ) : query.isPending ? (
        <Skeleton />
      ) : (
        data && (
          <>
            <button className="secondary" onClick={() => setShowUnis(!showUnis)} aria-expanded={showUnis}>
              {showUnis
                ? 'Скрий университетите'
                : `Всички университети за тези направления (${data.universities.length})`}
            </button>
            {showUnis && data.universities.map((u) => <UniversityCard key={u.code} university={u} />)}
            {!data.universities.length && (
              <Empty title="Няма специалности в тези направления">
                <button className="secondary" onClick={() => setAdding(true)}>
                  Избери друго направление
                </button>
              </Empty>
            )}
            <Forecast />
            <p className="muted">{data.abroadNote ?? 'Чужбина: ще бъде добавено.'}</p>
          </>
        )
      )}
    </div>
  );
}

const listCities = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} или ${names[names.length - 1]}` : names[0];

// Специалностите под направлението. Ако изборът в теста иска точно определени (напр. „Английски език“ →
// английска филология), те са най-отгоре, а другите от направлението са под тях с надпис. Във всяка група:
// първо избраните градове, после другите, казано ясно.
function DirectionPicks({
  programmes,
  more,
  chosenCities,
  focus,
}: {
  programmes: DirectionPick[];
  more: number;
  chosenCities: string[] | null;
  focus: { label: string; found: number } | null;
}) {
  const forYou = focus ? programmes.filter((p) => p.forYou) : programmes;
  const others = focus ? programmes.filter((p) => !p.forYou) : [];
  const row = (p: DirectionPick) => (
    <li key={p.id}>
      <Link to={`/programmes/${p.id}`}>{p.name}</Link>
      <small>
        {' '}
        {p.uniName} · {p.city.name}
        {p.column && ` · ${COLUMN_LABEL[p.column]}`}
      </small>
    </li>
  );
  const inCities = (chosenCities ?? []).length
    ? `${/^[ВвФф]/.test(chosenCities![0] ?? '') ? 'във' : 'в'} ${listCities(chosenCities!)}`
    : '';
  const byCity = (list: DirectionPick[], what: string) => {
    const inChosen = chosenCities ? list.filter((p) => p.inChosenCity) : list;
    const elsewhere = chosenCities ? list.filter((p) => !p.inChosenCity) : [];
    return (
      <>
        {chosenCities && !inChosen.length && !!list.length && (
          <p className="direction-city-note">
            <MapPin size={18} />
            <span>
              {inCities.replace(/^./, (c) => c.toLocaleUpperCase('bg'))} няма {what}. Ето къде се учи в други градове.
            </span>
          </p>
        )}
        {!!inChosen.length && <ul className="plain direction-picks">{inChosen.map(row)}</ul>}
        {!!elsewhere.length && (
          <>
            {!!inChosen.length && <p className="direction-picks-label">В други градове</p>}
            <ul className="plain direction-picks direction-picks-elsewhere">{elsewhere.map(row)}</ul>
          </>
        )}
      </>
    );
  };
  return (
    <div className="direction-picks-wrap">
      {focus && !focus.found && (
        <p className="direction-city-note">
          <AlertCircle size={18} />
          <span>
            Специалност точно за {focus.label} няма в нито един от нашите университети. Ето други от направлението,
            които може да ти харесат.
          </span>
        </p>
      )}
      {focus && !!focus.found && <p className="direction-picks-label direction-picks-first">За {focus.label}</p>}
      {byCity(forYou, focus?.found ? `специалност за ${focus.label}` : 'специалност от това направление')}
      {!!others.length && !!forYou.length && (
        <p className="direction-picks-label">Други от направлението, които може също да ти харесат</p>
      )}
      {byCity(others, 'други специалности от направлението')}
      {!!more && <p className="muted direction-picks-more">и още {more} в университетите по-долу</p>}
    </div>
  );
}
