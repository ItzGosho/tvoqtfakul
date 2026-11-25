import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, useGet } from '../lib/api';
import { useMutation, queryClient } from '../lib/query';
import { useSession } from '../lib/session';
import { AlertCircle, Bookmark, Check, CheckCircle, Clock, X } from './icons';
import { Empty, ErrorBox, Forecast, Source } from './ui';
import { number, unis } from '../lib/format';
import type { Assessment, Column, Match, Profile, ProgrammeDetail } from '../lib/types';
export const columnInfo = {
  in: { label: 'Влизаш', description: 'Балът ти покрива миналогодишния минимум', icon: CheckCircle },
  close: { label: 'На косъм', description: 'С малко повече подготовка си по-близо', icon: Clock },
  out: { label: 'Нереалистично', description: 'Нужна е по-голяма промяна в оценките', icon: X },
  unknown: { label: 'Няма данни', description: 'Има бал, но няма публикуван минимум', icon: AlertCircle },
};
export function TargetButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const { user, grades, gender } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const profile = useGet<Profile>('/api/me/profile', user?.role === 'student');
  const saved = profile.data?.targets.includes(id) ?? false;
  const mutation = useMutation({
    mutationFn: async () => {
      const current = await api<Profile>('GET', '/api/me/profile');
      const targets = current.targets.includes(id) ? current.targets.filter((t) => t !== id) : [...current.targets, id];
      if (targets.length > 20) throw new Error('Можеш да запазиш до 20 цели.');
      return api<Profile>('PUT', '/api/me/profile', {
        targets,
        ...(!current.targets.includes(id) && Object.keys(grades).length && { grades, gender: gender ?? null }),
      });
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
  if (user && user.role !== 'student') return null;
  return (
    <div className="target-control">
      <button
        className={compact ? 'icon-button bookmark' : 'secondary'}
        disabled={mutation.isPending || (user?.role === 'student' && profile.isPending)}
        aria-label={saved ? 'Премахни от целите' : 'Добави към целите'}
        aria-pressed={saved}
        onClick={() =>
          user
            ? mutation.mutate(undefined)
            : navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`)
        }
      >
        {saved ? <Check size={18} /> : <Bookmark size={18} />}
        {!compact && (saved ? 'Добавено към целите' : 'Добави към целите')}
      </button>
      <ErrorBox error={mutation.error} />
    </div>
  );
}
function ProgrammeSource({ id }: { id: string }) {
  const detail = useGet<ProgrammeDetail>(`/bal/v1/programmes/${id}`);
  return detail.data ? (
    <Source url={detail.data.source.url}>Източник</Source>
  ) : (
    <Link className="source" to={`/programmes/${id}`}>
      Данни и източник
    </Link>
  );
}
export function ProgrammeCard({ result }: { result: Assessment }) {
  const p = result.programme;
  return (
    <article className="programme-card">
      <div className="card-top">
        <span className="university">
          <span className="uni-mark">{p.uni}</span>
          {unis[p.uni] ?? p.uni}
        </span>
        <TargetButton id={p.id} compact />
      </div>
      <Link className="programme-title" to={`/programmes/${p.id}`}>
        {p.name}
      </Link>
      <p className="card-meta">
        {p.form} · {p.year}
      </p>
      <div className="score-row">
        <div>
          <small>Твоят бал</small>
          <strong>{number(result.bal)}</strong>
        </div>
        <div className="minimum">
          <small>Минимум {result.thresholds?.year ?? ''}</small>
          <span>{number(result.thresholds?.round1)}</span>
        </div>
      </div>
      <div className={`score-note ${result.column ?? 'unknown'}`}>
        {result.bal == null
          ? 'Нужни са още оценки'
          : result.gapToIn == null
            ? 'Няма публикуван минимум'
            : result.gapToIn > 0
              ? `Не ти достигат ${number(result.gapToIn)} т.`
              : `${number(-result.gapToIn)} т. над минимума`}
      </div>
      <ProgrammeSource id={p.id} />
    </article>
  );
}
function ResultColumn({ kind, results, active }: { kind: Column; results: Assessment[]; active: boolean }) {
  const [limit, setLimit] = useState(4);
  const info = columnInfo[kind];
  const Icon = info.icon;
  return (
    <section
      className={`result-column ${kind} ${active ? 'mobile-active' : ''}`}
      id={`column-${kind}`}
      aria-label={info.label}
    >
      <div className="column-heading">
        <Icon size={20} />
        <h3>{info.label}</h3>
        <span>{results.length}</span>
      </div>
      <p className="column-description">{info.description}</p>
      <div className="column-cards">
        {results.slice(0, limit).map((r) => (
          <ProgrammeCard key={r.programme.id} result={r} />
        ))}
        {!results.length && (
          <Empty title="Няма специалности тук">
            <p>Опитай други оценки или филтри.</p>
          </Empty>
        )}
      </div>
      {results.length > limit && (
        <button className="secondary show-more" onClick={() => setLimit(limit + 8)}>
          Покажи още ({results.length - limit})
        </button>
      )}
    </section>
  );
}
export function Results({ match, query = '', uni = '' }: { match: Match; query?: string; uni?: string }) {
  const [tab, setTab] = useState<Column>('in');
  const filter = (rows: Assessment[]) =>
    rows.filter(
      (r) =>
        r.programme &&
        (!uni || r.programme.uni === uni) &&
        r.programme.name.toLocaleLowerCase('bg').includes(query.toLocaleLowerCase('bg')),
    );
  const kinds: Column[] = ['in', 'close', 'out'];
  const filtered = {
    in: filter(match.in),
    close: filter(match.close),
    out: filter(match.out),
    unknown: filter(match.unknown),
    notEligible: filter(match.notEligible),
  };
  return (
    <div aria-live="polite" aria-atomic="false">
      <div className="mobile-tabs" aria-label="Резултати">
        {kinds.map((k) => (
          <button
            key={k}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`${k} ${tab === k ? 'selected' : ''}`}
          >
            {columnInfo[k].label}
            <span>{filtered[k].length}</span>
          </button>
        ))}
      </div>
      <div className="results-grid">
        {kinds.map((k) => (
          <ResultColumn key={k} kind={k} active={tab === k} results={filtered[k]} />
        ))}
      </div>
      <Forecast
        programmeId={[...filtered.in, ...filtered.close, ...filtered.out, ...filtered.unknown][0]?.programme.id}
      />
      {(['unknown', 'notEligible'] as const).map((k) => (
        <details className="more-results" key={k}>
          <summary>
            {k === 'unknown' ? 'Специалности без публикуван минимум' : 'Специалности, за които трябват още оценки'}
            <span className="badge">{filtered[k].length}</span>
          </summary>
          <AdditionalResults rows={filtered[k]} />
        </details>
      ))}
    </div>
  );
}
function AdditionalResults({ rows }: { rows: Assessment[] }) {
  const [limit, setLimit] = useState(8);
  return (
    <>
      <div className="cards-grid">
        {rows.slice(0, limit).map((r) => (
          <ProgrammeCard key={r.programme.id} result={r} />
        ))}
      </div>
      {rows.length > limit && (
        <button className="secondary" onClick={() => setLimit(limit + 12)}>
          Покажи още
        </button>
      )}
      {!rows.length && <Empty title="Няма специалности в тази група" />}
    </>
  );
}
export function asMatch(results: Assessment[], margin: number): Match {
  return {
    margin,
    in: results.filter((r) => r.column === 'in'),
    close: results.filter((r) => r.column === 'close'),
    out: results.filter((r) => r.column === 'out'),
    unknown: results.filter((r) => r.column === 'unknown'),
    notEligible: results.filter((r) => !r.column && r.programme),
  };
}
