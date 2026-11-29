import { useState } from 'react';
import { SaveSheet } from './SaveSheet';
import { MissingGrades } from './GradesForm';
import { Link, useLocation } from 'react-router-dom';
import { api, useGet } from '../lib/api';
import { useMutation, queryClient } from '../lib/query';
import { useSession } from '../lib/session';
import { AlertCircle, Bookmark, Check, CheckCircle, Clock, X } from './icons';
import { Empty, ErrorBox, Forecast } from './ui';
import { number, unis } from '../lib/format';
import type { Assessment, Column, Match, Profile } from '../lib/types';
export const columnInfo = {
  in: { label: 'Влизаш', description: 'Балът ти покрива миналогодишния минимум', icon: CheckCircle },
  close: { label: 'На косъм', description: 'С малко повече подготовка си по-близо', icon: Clock },
  out: { label: 'Нереалистично', description: 'Нужна е по-голяма промяна в оценките', icon: X },
  unknown: { label: 'Няма данни', description: 'Има бал, но няма публикуван минимум', icon: AlertCircle },
};
export function TargetButton({
  id,
  compact = false,
  primary = false,
}: {
  id: string;
  compact?: boolean;
  primary?: boolean;
}) {
  const { user, grades, gender } = useSession();
  const [saving, setSaving] = useState(false);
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
    <div className={`target-control ${primary ? 'programme-target' : ''}`}>
      <button
        className={compact ? 'icon-button bookmark' : primary ? 'primary' : 'secondary'}
        disabled={mutation.isPending || (user?.role === 'student' && profile.isPending)}
        aria-label={saved ? 'Премахни от целите' : 'Добави към целите'}
        aria-pressed={saved}
        onClick={() => (user ? mutation.mutate(undefined) : setSaving(true))}
      >
        {saved ? <Check size={18} /> : <Bookmark size={18} />}
        {!compact && (saved ? 'Добавено към целите' : 'Добави към целите')}
      </button>
      <ErrorBox error={mutation.error} />
      {saving && <SaveSheet id={id} onClose={() => setSaving(false)} />}
    </div>
  );
}
export function ColumnBadge({ column }: { column: Column | null }) {
  const kind = column ?? 'unknown';
  const info = columnInfo[kind];
  const Icon = info.icon;
  return (
    <span className={`status-pill ${kind}`}>
      <Icon size={16} />
      {info.label}
    </span>
  );
}
export function ProgrammeCard({
  result,
  city,
  badge = true,
}: {
  result: Omit<Assessment, 'programme'> & {
    programme: Pick<Assessment['programme'], 'id' | 'name' | 'uni' | 'form' | 'maxBal'>;
  };
  city?: string;
  /** В колона „Влизаш“/„На косъм“ заглавието вече казва статуса: без повторение в картата. */
  badge?: boolean;
}) {
  const { grades, setGrades } = useSession();
  const p = result.programme;
  return (
    <article className="programme-card">
      <div className="card-top">
        <span className="university">{unis[p.uni] ?? p.uni}</span>
        <TargetButton id={p.id} compact />
      </div>
      <Link className="programme-title" to={`/programmes/${p.id}`}>
        {p.name}
      </Link>
      <p className="card-meta">
        {city ? `${city} · ` : ''}
        {p.form}
      </p>
      <div className="score-row">
        {/* Без всички оценки балът е „—“: тогава само минимумът и „Нужни са още оценки“. */}
        {result.bal != null && (
          <div>
            <small>Твоят бал</small>
            <strong>
              {number(result.bal)}
              {p.maxBal != null && <small> / {number(p.maxBal)}</small>}
            </strong>
          </div>
        )}
        <div className="minimum">
          <small>Минимум {result.thresholds?.year ?? ''}</small>
          <span>{result.thresholds?.round1 == null ? 'Няма данни' : number(result.thresholds.round1)}</span>
        </div>
      </div>
      {badge && result.bal != null && <ColumnBadge column={result.column} />}
      <p className={`score-note ${result.column ?? 'unknown'}`}>
        {result.bal == null
          ? 'Нужни са още оценки'
          : result.gapToIn == null
            ? 'Няма публикуван минимум'
            : result.gapToIn > 0
              ? `Не ти достигат ${number(result.gapToIn)} т.`
              : `${number(-result.gapToIn)} т. над минимума`}
      </p>
      <Link className="source" to={`/programmes/${p.id}`}>
        Данни и източник
      </Link>
      {!!result.missing?.length && (
        <details className="card-missing">
          <summary>Добави липсващите оценки</summary>
          <MissingGrades bare groups={result.missing} grades={grades} onChange={setGrades} />
        </details>
      )}
    </article>
  );
}
function ResultColumn({ kind, results, active }: { kind: Column; results: Assessment[]; active: boolean }) {
  const [limit, setLimit] = useState(4);
  const { pathname } = useLocation();
  const info = columnInfo[kind];
  const Icon = info.icon;
  return (
    <section
      className={`result-column ${kind} ${active ? 'mobile-active' : ''}`}
      id={`column-${kind}`}
      aria-label={info.label}
    >
      <div className="column-heading">
        <Icon size={18} aria-hidden="true" />
        <h3>{info.label}</h3>
        <span className="column-count">{results.length}</span>
      </div>
      <p className="column-description">{info.description}</p>
      <div className="column-cards">
        {results.slice(0, limit).map((r) => (
          <ProgrammeCard key={r.programme.id} result={r} badge={false} />
        ))}
        {!results.length && (
          <Empty title="Няма специалности тук">
            {pathname === '/calculator' ? (
              <p>Опитай други оценки или филтри.</p>
            ) : (
              <Link to="/calculator">Виж всички специалности в калкулатора</Link>
            )}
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
/** Специалностите от предпочитаните направления – първи; иначе редът не се сменя (стабилно сортиране). */
export function preferFirst<T extends { programme: { directionCode?: string | null } | null }>(
  rows: T[],
  prefer?: string[],
): T[] {
  if (!prefer?.length) return rows;
  const mine = (r: T) => Number(prefer.includes(r.programme?.directionCode ?? ''));
  return [...rows].sort((a, b) => mine(b) - mine(a));
}
export function Results({
  match,
  query = '',
  uni = '',
  allowedUnis,
  directions,
  prefer,
}: {
  match: Match;
  query?: string;
  uni?: string;
  allowedUnis?: string[];
  /** Само специалности в тези направления; празно/undefined = всички. */
  directions?: string[];
  /** Тези направления са най-горе във всяка колона (от теста „Открий посока“). */
  prefer?: string[];
}) {
  const [tab, setTab] = useState<Column>('in');
  const filter = (rows: Assessment[]) =>
    preferFirst(rows, prefer).filter(
      (r) =>
        r.programme &&
        (!uni || r.programme.uni === uni) &&
        (!allowedUnis || allowedUnis.includes(r.programme.uni)) &&
        (!directions?.length || directions.includes(r.programme.directionCode ?? '')) &&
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
    <div className="results-live" aria-live="polite" aria-atomic="false">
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
      {!rows.length && (
        <Empty title="Няма специалности в тази група">
          <Link to="/directions">Открий посока</Link>
        </Empty>
      )}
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
