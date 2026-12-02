import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
// Small in-memory request cache. Private records are cleared on every session change.
type Entry = {
  data?: unknown;
  error: Error | null;
  pending: boolean;
  updated: number;
  promise?: Promise<void>;
  listeners: Set<() => void>;
  revision: number;
  invalidated: boolean;
  generation: number;
};
const cache = new Map<string, Entry>();
function entry(key: string): Entry {
  let e = cache.get(key);
  if (!e) {
    e = {
      error: null,
      pending: false,
      updated: 0,
      listeners: new Set(),
      revision: 0,
      invalidated: false,
      generation: 0,
    };
    cache.set(key, e);
  }
  return e;
}
function emit(e: Entry) {
  e.revision++;
  e.listeners.forEach((fn) => fn());
}
export const queryClient = {
  async invalidateQueries() {
    cache.forEach((e) => {
      e.updated = 0;
      e.invalidated = true;
      emit(e);
    });
  },
  clear() {
    cache.forEach((e) => {
      e.generation++;
      e.promise = undefined;
      e.pending = false;
      e.data = undefined;
      e.error = null;
      e.updated = 0;
      e.invalidated = true;
      emit(e);
    });
  },
  setQueryData(key: unknown[], value: unknown) {
    const e = entry(JSON.stringify(key));
    e.generation++;
    e.promise = undefined;
    e.pending = false;
    e.invalidated = false;
    e.data = value;
    e.error = null;
    e.updated = Date.now();
    emit(e);
  },
};
export const useQueryClient = () => queryClient;
export function useQuery<T>({
  queryKey,
  queryFn,
  enabled = true,
  staleTime = 30_000,
  keepPreviousFor,
}: {
  queryKey: unknown[];
  queryFn: () => Promise<T>;
  enabled?: boolean;
  staleTime?: number;
  /** При нов ключ (напр. нови оценки) показва предишните данни, докато дойдат новите, вместо празно зареждане –
   *  само ако предишните са за същото (напр. същия id). */
  keepPreviousFor?: string;
}) {
  const key = JSON.stringify(queryKey);
  const e = entry(key);
  const fn = useRef(queryFn);
  fn.current = queryFn;
  const revision = useSyncExternalStore(
    useCallback(
      (cb) => {
        e.listeners.add(cb);
        return () => {
          e.listeners.delete(cb);
        };
      },
      [e],
    ),
    () => e.revision,
    () => e.revision,
  );
  const run = useCallback(async () => {
    if (e.promise) return e.promise;
    e.pending = true;
    e.error = null;
    e.invalidated = false;
    const generation = e.generation;
    const task = (async () => {
      try {
        const data = await fn.current();
        if (generation === e.generation) e.data = data;
      } catch (error) {
        if (generation === e.generation)
          e.error = error instanceof Error ? error : new Error('Връзката е прекъсната. Опитай отново.');
      } finally {
        if (generation === e.generation) {
          e.pending = false;
          e.updated = Date.now();
          e.promise = undefined;
          emit(e);
        }
      }
    })();
    e.promise = task;
    emit(e);
    return task;
  }, [e]);
  useEffect(() => {
    if (enabled && (e.updated === 0 || Date.now() - e.updated > staleTime)) void run();
  }, [enabled, key, run, staleTime]);
  useEffect(() => {
    if (enabled && e.invalidated && !e.pending) void run();
  }, [enabled, revision, e, run]);
  const previous = useRef<{ scope: string; data: T } | null>(null);
  if (keepPreviousFor !== undefined && e.data !== undefined)
    previous.current = { scope: keepPreviousFor, data: e.data as T };
  const kept =
    keepPreviousFor !== undefined && previous.current?.scope === keepPreviousFor ? previous.current.data : undefined;
  const data = (e.data ?? (e.error ? undefined : kept)) as T | undefined;
  return {
    data,
    error: e.error,
    isPending: enabled && data === undefined && !e.error,
    isFetching: e.pending,
    refetch: run,
  };
}
export function useMutation<T, B>({
  mutationFn,
  onSuccess,
}: {
  mutationFn: (body: B) => Promise<T>;
  onSuccess?: (data: T) => void | Promise<void>;
}) {
  const [state, setState] = useState<{ data?: T; error: Error | null; isPending: boolean; isSuccess: boolean }>({
    error: null,
    isPending: false,
    isSuccess: false,
  });
  const locked = useRef(false);
  const mutateAsync = async (body: B) => {
    if (locked.current) throw new Error('Изчакай предишната заявка.');
    locked.current = true;
    setState({ error: null, isPending: true, isSuccess: false });
    try {
      const data = await mutationFn(body);
      await onSuccess?.(data);
      setState({ data, error: null, isPending: false, isSuccess: true });
      return data;
    } catch (error) {
      const err = error instanceof Error ? error : new Error('Връзката е прекъсната.');
      setState({ error: err, isPending: false, isSuccess: false });
      throw err;
    } finally {
      locked.current = false;
    }
  };
  return {
    ...state,
    mutateAsync,
    mutate: (body: B) => {
      void mutateAsync(body).catch(() => {});
    },
    reset: () => setState({ error: null, isPending: false, isSuccess: false }),
  };
}
