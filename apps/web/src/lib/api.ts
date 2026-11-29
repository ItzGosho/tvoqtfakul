import { useMutation, useQuery, useQueryClient } from './query';
export { queryClient } from './query';
export class ApiError extends Error {
  constructor(
    public status: number,
    public body: {
      message: string;
      fields?: { field: string; problem: string }[];
      errors?: { row: number; error: string }[];
    },
  ) {
    super(body.message);
  }
}
export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: {
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(method !== 'GET' && { 'x-requested-with': 'tvoqtfakul' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/'))
      window.dispatchEvent(new Event('tvoqtfakul:unauthorized'));
    throw new ApiError(
      res.status,
      data ?? {
        message:
          res.status >= 500
            ? 'Сървърът не отговаря в момента. Опитай отново след малко.'
            : 'Връзката със сървъра е прекъсната.',
      },
    );
  }
  return data as T;
}
export function useGet<T>(path: string, enabled = true) {
  return useQuery({ queryKey: [path], queryFn: () => api<T>('GET', path), enabled });
}
export function useAction<T = unknown, B = unknown>(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  success?: (data: T) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: B) => api<T>(method, path, body),
    onSuccess: (data) => {
      void client.invalidateQueries();
      success?.(data);
    },
  });
}
