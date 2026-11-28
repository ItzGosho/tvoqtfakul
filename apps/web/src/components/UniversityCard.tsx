import { ProgrammeRow, UniversityMissingGrades } from './UniversityProgrammes';
import { Link } from 'react-router-dom';
import { ProgrammeCard } from './results';
import { useGet } from '../lib/api';
import { ColumnBadge } from './results';
import { number } from '../lib/format';
import type { UniversityMatch, Programme, Column } from '../lib/types';
export function UniversityCard({ university: u }: { university: UniversityMatch }) {
  const catalogue = useGet<Programme[]>(`/bal/v1/programmes?uni=${encodeURIComponent(u.code)}`);
  return (
    <section className="panel university-card">
      <div className="section-line">
        <h2>
          <Link to={`/universities/${u.code}`}>{u.name}</Link>
        </h2>
        <Link to={`/cities/${u.city.id}`}>{u.city.name}</Link>
      </div>
      <p>
        Общежития: {u.dorms.available === null ? 'няма данни' : u.dorms.available ? 'да' : 'не'}
        {u.dorms.priceEur ? ` · ${number(u.dorms.priceEur.min)}–${number(u.dorms.priceEur.max)} € / месец` : ''}
      </p>
      <p>Форми: {u.workStudyForms.join(' · ') || 'няма данни'}</p>
      {u.reasons.map((r) => (
        <p className="score-note in" key={r}>
          ✓ {r}
        </p>
      ))}
      {u.warnings.map((w) => (
        <p className="score-note close" key={w}>
          ⚠ {w}
        </p>
      ))}
      <div className="actions">
        {(['in', 'close', 'out', 'unknown'] as Column[]).map((column) => (
          <span key={column}>
            <ColumnBadge column={column} /> {u.columns[column]}
          </span>
        ))}
      </div>
      <UniversityMissingGrades name={u.name} rows={u.programmes} />
      <ul className="programme-list">
        {u.programmes
          .slice(0, 3)
          .filter((p) => p.bal == null)
          .map((p) => (
            <ProgrammeRow key={p.id} id={p.id} name={p.name} form={p.form} />
          ))}
      </ul>
      <div className="cards-grid">
        {u.programmes
          .slice(0, 3)
          .filter((p) => p.bal != null)
          .map((p) => (
            <ProgrammeCard
              key={p.id}
              city={u.city.name}
              result={{
                ...p,
                programme: {
                  ...p,
                  uni: u.code,
                  maxBal: catalogue.data?.find((item) => item.id === p.id)?.maxBal ?? null,
                },
              }}
            />
          ))}
      </div>
      <Link className="secondary" to={`/universities/${u.code}`}>
        Виж всички {u.programmes.length}
      </Link>
    </section>
  );
}
