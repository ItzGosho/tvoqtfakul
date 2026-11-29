import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { queryClient, useQuery } from './query';
import { api, ApiError, useGet } from './api';
import type { Flags, Gender, Grades, Profile, User } from './types';
interface SessionState {
  user: User | null;
  loading: boolean;
  error: Error | null;
  retry: () => void;
  flags?: Flags;
  grades: Grades;
  setGrades: (v: Grades) => void;
  saveGrades: (v: Grades, gender?: Gender) => Promise<void>;
  gender?: Gender;
  setGender: (v: Gender | undefined) => void;
}
const Session = createContext<SessionState | null>(null);

// Оценките на гост се пазят само в този таб (sessionStorage), за да не се губят при презареждане.
// Нищо не се изпраща към сървъра; затварянето на таба ги изтрива.
const GUEST_GRADES = 'tvoqtfakul:guest-grades';
function readGuestGrades(): Grades {
  try {
    return JSON.parse(sessionStorage.getItem(GUEST_GRADES) ?? '{}') as Grades;
  } catch {
    return {};
  }
}
function writeGuestGrades(grades: Grades) {
  try {
    sessionStorage.setItem(GUEST_GRADES, JSON.stringify(grades));
  } catch {
    // поверителен режим или забранено хранилище: просто не пазим
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const auth = useQuery({
    queryKey: ['/api/auth/me'],
    queryFn: async () => {
      try {
        return await api<{ user: User }>('GET', '/api/auth/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return { user: null };
        throw e;
      }
    },
  });
  const flags = useGet<Flags>('/api/flags');
  const profile = useGet<Profile>('/api/me/profile', auth.data?.user?.role === 'student');
  const [grades, setGrades] = useState<Grades>(readGuestGrades);
  const [gender, setGender] = useState<Gender>();
  const [loadedUser, setLoadedUser] = useState<string | null>(null);
  useEffect(() => {
    const id = auth.data?.user?.id ?? null;
    if (id !== loadedUser && (profile.data || !id || auth.data?.user?.role !== 'student')) {
      setGrades(id && profile.data ? profile.data.grades : {});
      setGender(id ? (profile.data?.gender ?? undefined) : undefined);
      setLoadedUser(id);
    }
  }, [auth.data, profile.data, loadedUser]);
  useEffect(() => {
    if (!auth.isPending && !auth.data?.user) writeGuestGrades(grades);
  }, [grades, auth.isPending, auth.data]);
  return (
    <Session.Provider
      value={{
        user: auth.data?.user ?? null,
        loading: auth.isPending,
        error: auth.error ?? flags.error,
        retry: () => {
          void auth.refetch();
          void flags.refetch();
        },
        flags: flags.data,
        grades,
        setGrades,
        saveGrades: async (next, sex) => {
          if (auth.data?.user?.role === 'student') {
            const saved = await api<Profile>('PUT', '/api/me/profile', {
              grades: next,
              ...(sex !== undefined && { gender: sex }),
            });
            queryClient.setQueryData(['/api/me/profile'], saved);
            await queryClient.invalidateQueries();
          }
          setGrades(next);
          if (sex !== undefined) setGender(sex);
        },
        gender,
        setGender,
      }}
    >
      {children}
    </Session.Provider>
  );
}
export function useSession() {
  const value = useContext(Session);
  if (!value) throw new Error('Липсва контекст');
  return value;
}
