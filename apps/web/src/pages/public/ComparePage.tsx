// „Чудя се между няколко неща“: до 3 направления или до 3 специалности една до друга.
// Работи без вход (списъкът е само в този таб); запазване на специалности → „Моите цели“.
import { useState } from 'react';
import { X } from '../../components/icons';
import { Link } from 'react-router-dom';
import { api, useGet } from '../../lib/api';
import { useQuery } from '../../lib/query';
import { useSession } from '../../lib/session';
import { MAX_COMPARE, toggleCompare, useCompare, writeCompare } from '../../lib/compare';
import { AskPanel } from '../../components/AskPanel';
import { ChoiceChips } from '../../components/journey';
import { TargetButton } from '../../components/results';
import { Empty, ErrorBox, PageHeading, Skeleton, Source } from '../../components/ui';
import { Fee, YesNo, years } from '../../components/facts';
import type { AmenitySummary, Contact, Direction, DirectionProfile } from '../../lib/types';

interface DirectionItem {
  code: string;
  name: string;
  areaName: string;
  summary: string | null;
  whatYouStudy: string[];
  years: DirectionProfile['years'] | null;
  careers: DirectionProfile['careers'];
  employment: DirectionProfile['employment'];
  programmes: number;
  universities: { code: string; name: string }[];
  sources: DirectionProfile['sources'];
}
interface ProgrammeItem {
  id: string;
  name: string;
  form: string;
  faculty: string;
  uni: string;
  uniName: string;
  city: string | null;
  directionCode: string | null;
  directionName: string | null;
  years: DirectionProfile['years'] | null;
  formulaText: string;
  maxBal: number | null;
  lastMinimum: { year: number; minBal: number; sourceUrl: string } | null;
  chance: { bal: number | null; column: string | null; missing: string[] } | null;
  amenities: AmenitySummary;
  contact: Contact;
  source: { url: string; note: string };
}
type Result =
  { kind: 'direction'; items: DirectionItem[] } | { kind: 'programme'; items: ProgrammeItem[]; note: string };

const COLUMN: Record<string, string> = {
  in: 'Влизаш',
  close: 'На косъм',
  out: 'Нереалистично',
  unknown: 'Няма минимум',
};

function Row({ label, children }: { label: string; children: React.ReactNode[] }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      {children.map((c, i) => (
        <td key={i}>{c}</td>
      ))}
    </tr>
  );
}

export function ComparePage() {
  const { grades } = useSession();
  const list = useCompare();
  const [choosing, setChoosing] = useState(list.ids.length === 0);
  const all = useGet<{ directions: Direction[] }>('/api/directions');
  // Първо 5-те най-търсени в момента (интерес в сайта за 14 дни), останалите – с „Покажи всички“.
  const popular = useGet<{ directions: { code: string }[] }>('/api/directions/popular?limit=5');
  const [showAll, setShowAll] = useState(false);
  const eligible = (all.data?.directions ?? []).filter((d) => d.hasProgrammes !== false);
  // Целият списък само при „Покажи всички“ или ако популярните не се заредят; докато се зареждат –
  // само избраните (без да мига дългият списък).
  const fullList = showAll || !!popular.error || (popular.data && !popular.data.directions.length);
  const top = popular.data?.directions.map((d) => d.code) ?? [];
  // Избраните остават видими, дори да не са сред популярните.
  const shown = fullList
    ? eligible
    : [
        ...top.map((c) => eligible.find((d) => d.code === c)),
        ...eligible.filter((d) => list.ids.includes(d.code) && !top.includes(d.code)),
      ].filter((d): d is Direction => !!d);
  const q = useQuery({
    queryKey: ['/api/compare', list, grades],
    queryFn: () =>
      api<Result>('POST', '/api/compare', {
        kind: list.kind,
        ids: list.ids,
        ...(list.kind === 'programme' && Object.keys(grades).length && { grades }),
      }),
    enabled: list.ids.length > 0,
  });
  const r = q.data;
  return (
    <>
      <PageHeading
        title="Сравни"
        description={`Сложи до ${MAX_COMPARE} направления или до ${MAX_COMPARE} специалности една до друга. Само факти с източник.`}
      />
      <section className="panel">
        <div className="segmented" role="group" aria-label="Какво сравняваш">
          <button
            className="secondary"
            aria-pressed={list.kind === 'direction'}
            onClick={() => {
              if (list.kind !== 'direction') {
                writeCompare({ kind: 'direction', ids: [] });
                setChoosing(true);
              }
            }}
          >
            Направления
          </button>
          <button
            className="secondary"
            aria-pressed={list.kind === 'programme'}
            onClick={() => list.kind !== 'programme' && writeCompare({ kind: 'programme', ids: [] })}
          >
            Специалности
          </button>
        </div>
        {list.kind === 'direction' ? (
          <>
            <ErrorBox error={all.error} retry={() => void all.refetch()} />
            {list.ids.length > 0 && (
              <button
                className="secondary compare-picker-toggle"
                aria-expanded={choosing}
                onClick={() => setChoosing(!choosing)}
              >
                {choosing ? 'Покажи сравнението' : `Промени избора (${list.ids.length}/${MAX_COMPARE})`}
              </button>
            )}
            {choosing && (
              <div className="compare-options" tabIndex={0} role="region" aria-label="Избор на направления">
                <ChoiceChips
                  label={`Избери до ${MAX_COMPARE} направления`}
                  multiple
                  max={MAX_COMPARE}
                  value={list.ids}
                  options={shown.map((d) => ({ id: d.code, label: d.name }))}
                  onChange={(ids) => writeCompare({ kind: 'direction', ids })}
                />
                {!fullList && popular.data && eligible.length > shown.length && (
                  <button type="button" className="text-button" onClick={() => setShowAll(true)}>
                    Покажи всички ({eligible.length})
                  </button>
                )}
                {showAll && top.length > 0 && (
                  <button type="button" className="text-button" onClick={() => setShowAll(false)}>
                    Покажи по-малко
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <p>
            Добави специалности с бутона „Добави за сравнение“ на страницата им (от{' '}
            <Link to="/directions">направленията</Link> или <Link to="/calculator">калкулатора</Link>).
          </p>
        )}
      </section>
      {!list.ids.length ? (
        list.kind === 'direction' && choosing ? null : (
          <Empty title="Още няма какво да сравниш">
            <button
              className="secondary"
              onClick={() => {
                writeCompare({ kind: 'direction', ids: [] });
                setChoosing(true);
              }}
            >
              Избери направления
            </button>
          </Empty>
        )
      ) : q.isPending ? (
        <Skeleton />
      ) : (
        <>
          <ErrorBox error={q.error} retry={() => void q.refetch()} />
          {r && r.items.length > 1 && (
            <p className="compare-scroll-hint">Плъзни таблицата наляво и надясно, за да сравниш всички колони.</p>
          )}
          {r?.kind === 'direction' && (
            <div
              className="table-scroll compare-scroll"
              tabIndex={0}
              role="region"
              aria-label="Сравнение (може да се скролва)"
            >
              <table className="compare-table" style={{ '--compare-cols': r.items.length } as React.CSSProperties}>
                <thead>
                  <tr>
                    <th scope="col">Направление</th>
                    {r.items.map((d) => (
                      <th scope="col" key={d.code}>
                        <div className="compare-head">
                          <Link to={`/directions/${d.code}`}>{d.name}</Link>
                          <button
                            className="text-button compare-remove"
                            aria-label={`Махни ${d.name}`}
                            onClick={() => toggleCompare('direction', d.code)}
                          >
                            <X size={15} /> Махни
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <Row label="Накратко">{r.items.map((d) => d.summary ?? '—')}</Row>
                  <Row label="Колко години">{r.items.map((d) => years(d.years))}</Row>
                  <Row label="Какво се учи">{r.items.map((d) => d.whatYouStudy.slice(0, 5).join(', ') || '—')}</Row>
                  <Row label="Какво се работи">
                    {r.items.map((d) => d.careers.map((c) => c.title).join(', ') || '—')}
                  </Row>
                  <Row label="Реализация (РСВУ)">
                    {r.items.map((d) =>
                      d.employment.length
                        ? d.employment.map((e) => `${e.indicator}: ${e.value} ${e.unit}`).join('; ')
                        : 'Няма данни',
                    )}
                  </Row>
                  <Row label="Къде се учи">
                    {r.items.map(
                      (d) => `${d.programmes} специалности в ${d.universities.map((u) => u.name).join(', ')}`,
                    )}
                  </Row>
                  <Row label="Източници">
                    {r.items.map((d) => (
                      <>
                        {d.sources.slice(0, 2).map((s) => (
                          <Source key={s.url} url={s.url}>
                            {s.title}
                          </Source>
                        ))}
                      </>
                    ))}
                  </Row>
                </tbody>
              </table>
            </div>
          )}
          {r?.kind === 'programme' && (
            <>
              <div
                className="table-scroll compare-scroll"
                tabIndex={0}
                role="region"
                aria-label="Сравнение (може да се скролва)"
              >
                <table className="compare-table" style={{ '--compare-cols': r.items.length } as React.CSSProperties}>
                  <thead>
                    <tr>
                      <th scope="col">Специалност</th>
                      {r.items.map((p) => (
                        <th scope="col" key={p.id}>
                          <div className="compare-head">
                            <Link to={`/programmes/${p.id}`}>{p.name}</Link>
                            <small>{p.uniName}</small>
                            <button
                              className="text-button compare-remove"
                              aria-label={`Махни ${p.name}`}
                              onClick={() => toggleCompare('programme', p.id)}
                            >
                              <X size={15} /> Махни
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <Row label="Град и форма">{r.items.map((p) => `${p.city ?? '—'} · ${p.form}`)}</Row>
                    <Row label="Направление">{r.items.map((p) => p.directionName ?? '—')}</Row>
                    <Row label="Колко години">{r.items.map((p) => years(p.years))}</Row>
                    <Row label="Формула">{r.items.map((p) => p.formulaText || '—')}</Row>
                    <Row label="Последен минимум">
                      {r.items.map((p) =>
                        p.lastMinimum ? `${p.lastMinimum.minBal} (${p.lastMinimum.year})` : 'Няма данни',
                      )}
                    </Row>
                    <Row label="Твоят шанс">
                      {r.items.map((p) =>
                        p.chance?.bal != null
                          ? `${p.chance.bal} · ${COLUMN[p.chance.column ?? ''] ?? '—'}`
                          : 'Добави оценки в калкулатора',
                      )}
                    </Row>
                    <Row label="Годишна такса">
                      {r.items.map((p) => (
                        <Fee fee={p.amenities.fee} />
                      ))}
                    </Row>
                    <Row label="Общежитие">
                      {r.items.map((p) => (
                        <YesNo value={p.amenities.dorms} />
                      ))}
                    </Row>
                    <Row label="Индивидуален план">
                      {r.items.map((p) => (
                        <YesNo value={p.amenities.individualPlan} />
                      ))}
                    </Row>
                    <Row label="Еразъм+">
                      {r.items.map((p) => (
                        <YesNo value={p.amenities.erasmus} />
                      ))}
                    </Row>
                    <Row label="Кариерен център">
                      {r.items.map((p) => (
                        <YesNo value={p.amenities.careerCenter} />
                      ))}
                    </Row>
                    <Row label="Запази">
                      {r.items.map((p) => (
                        <TargetButton id={p.id} />
                      ))}
                    </Row>
                    <Row label="Източник">
                      {r.items.map((p) => (
                        <Source url={p.source.url} />
                      ))}
                    </Row>
                  </tbody>
                </table>
              </div>
              <p className="muted">{r.note}</p>
            </>
          )}
          <AskPanel context={{ kind: 'compare', ids: list.ids }} label="сравнението" />
        </>
      )}
    </>
  );
}
