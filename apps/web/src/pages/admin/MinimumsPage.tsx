import { useState } from 'react';
import { useAction } from '../../lib/api';
import { Confirm, ErrorBox, Field, PageHeading, Success } from '../../components/ui';
import { AdminNav } from './AdminNav';

export function MinimumsPage() {
  const [csv, setCsv] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [fileError, setFileError] = useState<Error>();
  const m = useAction<{ imported: number }>('POST', '/api/admin/minimums/import');
  return (
    <>
      <PageHeading title="Импорт на минимуми" description="Добавете данни с посочен източник за всеки ред." />
      <AdminNav />
      <section className="panel stack">
        <p>
          Колони: <code>programme_id,year,round,group,min_bal,source_url</code>
        </p>
        <Field label="CSV файл">
          {(id) => (
            <input
              id={id}
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 2_000_000) {
                  setFileError(new Error('Файлът трябва да е до 2 MB.'));
                  return;
                }
                setCsv(await file.text());
                setFileError(undefined);
                m.reset();
              }}
            />
          )}
        </Field>
        <Field label="Данни за импорт">
          {(id) => (
            <textarea
              id={id}
              rows={12}
              className="csv-input"
              spellCheck={false}
              value={csv}
              maxLength={2_000_000}
              onChange={(e) => {
                setCsv(e.target.value);
                m.reset();
              }}
            />
          )}
        </Field>
        <ErrorBox error={fileError ?? m.error} />
        {m.isSuccess && <Success>Импортирани редове: {m.data?.imported}</Success>}
        <button className="primary align-start" disabled={!csv.trim() || m.isPending} onClick={() => setConfirm(true)}>
          Преглед и импорт
        </button>
        {confirm && (
          <Confirm
            title="Импорт на показаните данни"
            description="Редовете ще бъдат добавени към минимумите и записани в одитния дневник."
            onCancel={() => setConfirm(false)}
            busy={m.isPending}
            onConfirm={() => {
              m.mutate({ csv });
              setConfirm(false);
            }}
          />
        )}
      </section>
    </>
  );
}
