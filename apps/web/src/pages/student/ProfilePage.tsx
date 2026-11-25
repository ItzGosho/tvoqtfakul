import { Link } from 'react-router-dom';
import { useAction, useGet } from '../../lib/api';
import { useSession } from '../../lib/session';
import { GradesForm } from '../../components/GradesForm';
import { ErrorBox, Field, PageHeading, Skeleton, Success } from '../../components/ui';
import type { Profile, Programme } from '../../lib/types';

export function ProfilePage() {
  const { grades, setGrades, gender, setGender } = useSession();
  const q = useGet<Profile>('/api/me/profile');
  const catalogue = useGet<Programme[]>('/bal/v1/programmes');
  const mutation = useAction<Profile>('PUT', '/api/me/profile', (p) => {
    setGrades(p.grades);
    setGender(p.gender ?? undefined);
  });
  return (
    <>
      <PageHeading
        eyebrow="ЛИЧЕН ПРОФИЛ"
        title="Твоите оценки и цели"
        description="Можеш да използваш очаквани оценки и да ги променяш по всяко време."
      />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <div className="detail-grid">
            <section className="panel">
              <GradesForm
                initial={grades}
                gender={gender}
                profile
                busy={mutation.isPending}
                onSubmit={(grades, gender) => mutation.mutate({ grades, gender: gender ?? null })}
              />
              <ErrorBox error={mutation.error} />
              {mutation.isSuccess && <Success>Оценките са запазени.</Success>}
            </section>
            <section className="panel stack">
              <h2>Година на завършване</h2>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  mutation.mutate({ graduationYear: Number(new FormData(e.currentTarget).get('year')) });
                }}
              >
                <Field label="Година">
                  {(id) => (
                    <input
                      id={id}
                      name="year"
                      type="number"
                      min="2025"
                      max="2035"
                      required
                      defaultValue={q.data!.graduationYear ?? 2027}
                    />
                  )}
                </Field>
                <button className="secondary" disabled={mutation.isPending}>
                  Запази годината
                </button>
              </form>
              <hr />
              <h2>Запазени специалности</h2>
              {q.data.targets.length ? (
                q.data.targets.map((id) => (
                  <div className="list-row" key={id}>
                    <Link to={`/programmes/${id}`}>
                      {catalogue.data?.find((p) => p.id === id)?.name ?? 'Специалност'}
                    </Link>
                    <button
                      className="text-button"
                      onClick={() => mutation.mutate({ targets: q.data!.targets.filter((x) => x !== id) })}
                      disabled={mutation.isPending}
                    >
                      Премахни
                    </button>
                  </div>
                ))
              ) : (
                <p>Още нямаш цели. Добави от калкулатора.</p>
              )}
              <p className="muted">
                Оценките по отделни предмети се добавят в страницата на специалността, когато са нужни. Запази ги тук,
                за да се използват за целите ти.
              </p>
            </section>
          </div>
        )
      )}
    </>
  );
}
