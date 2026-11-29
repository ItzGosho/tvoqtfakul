import { Link } from 'react-router-dom';
import { useAction, useGet } from '../../lib/api';
import { useSession } from '../../lib/session';
import { InlineGrades, ChoiceChips } from '../../components/journey';
import { QuizNudge } from '../../components/QuizNudge';
import { ErrorBox, PageHeading, Skeleton, Success } from '../../components/ui';
import { NO_PREFERENCES, type Profile, type Programme } from '../../lib/types';

// Завършилите тази година и учениците от 8–12 клас (учебната година започва през септември).
const thisYear = new Date().getMonth() >= 8 ? new Date().getFullYear() + 1 : new Date().getFullYear();
const GRADUATION_YEARS = Array.from({ length: 5 }, (_, i) => thisYear - 1 + i);

export function ProfilePage() {
  const { setGrades, setGender } = useSession();
  const q = useGet<Profile>('/api/me/profile');
  const catalogue = useGet<Programme[]>('/bal/v1/programmes');
  const mutation = useAction<Profile>('PUT', '/api/me/profile', (p) => {
    setGrades(p.grades);
    setGender(p.gender ?? undefined);
  });
  const prefs = q.data?.preferences ?? NO_PREFERENCES;
  return (
    <>
      <PageHeading
        title="Твоите оценки и цели"
        description="Можеш да използваш очаквани оценки и да ги променяш по всяко време."
      />
      <ErrorBox error={q.error} />
      {q.isPending ? (
        <Skeleton />
      ) : (
        q.data && (
          <>
            {!q.data.fit && <QuizNudge where="profile" />}
            <div className="detail-grid">
              {/* InlineGrades е панел сам по себе си: без втора рамка около него. */}
              <div className="profile-main">
                <InlineGrades profile />
                <p className="muted">
                  Оценките по отделни предмети се добавят в страницата на специалността, когато са нужни. Запази ги тук,
                  за да се използват за целите ти.
                </p>
                <section className="panel">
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
                    <p className="muted">
                      Още нямаш запазени специалности. <Link to="/calculator">Добави от калкулатора</Link>
                    </p>
                  )}
                </section>
              </div>
              <section className="panel profile-prefs">
                <h2>Предпочитания</h2>
                <p className="muted">Запазват се веднага при избор.</p>
                <ErrorBox error={mutation.error} />
                <ChoiceChips
                  label="Град"
                  multiple
                  value={prefs.cities}
                  options={[
                    { id: 'sofia', label: 'София' },
                    { id: 'plovdiv', label: 'Пловдив' },
                    { id: 'varna', label: 'Варна' },
                  ]}
                  onChange={(cities) => mutation.mutate({ preferences: { ...prefs, cities } })}
                />
                {(['needsDorm', 'workWhileStudying', 'abroad'] as const).map((key) => (
                  <ChoiceChips
                    key={key}
                    label={
                      {
                        needsDorm: 'Общежитие',
                        workWhileStudying: 'Работа, докато учиш',
                        abroad: 'Обучение в чужбина',
                      }[key]
                    }
                    value={[prefs[key] === null ? 'unknown' : prefs[key] ? 'yes' : 'no']}
                    options={[
                      { id: 'yes', label: 'Да' },
                      { id: 'no', label: 'Не' },
                      { id: 'unknown', label: 'Не знам' },
                    ]}
                    onChange={(v) =>
                      mutation.mutate({
                        preferences: { ...prefs, [key]: v[0] === 'unknown' ? null : v[0] === 'yes' },
                      })
                    }
                  />
                ))}
                <ChoiceChips
                  label="Година на завършване (12 клас)"
                  value={q.data.graduationYear ? [String(q.data.graduationYear)] : []}
                  options={GRADUATION_YEARS.map((y) => ({ id: String(y), label: String(y) }))}
                  onChange={(v) => v[0] && mutation.mutate({ graduationYear: Number(v[0]) })}
                />
                {mutation.isSuccess && <Success>Промените са запазени</Success>}
              </section>
            </div>
          </>
        )
      )}
    </>
  );
}
