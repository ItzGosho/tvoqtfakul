/**
 * Клиент към микроуслугата за бал. Основното API не смята балове само – пита `bal` по HTTP.
 * В тестовете същият интерфейс се реализира с app.inject() върху истинската услуга.
 */
export interface BalResponse<T = unknown> {
  status: number;
  body: T;
}

export interface BalClient {
  call<T = any>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    body?: unknown,
    internal?: boolean,
  ): Promise<BalResponse<T>>;
}

export class BalUnavailableError extends Error {
  constructor(cause: unknown) {
    super('Услугата за бал не отговаря', { cause });
  }
}

export function httpBal(baseUrl: string, internalToken: string, timeoutMs = 5000): BalClient {
  return {
    async call(method, path, body, internal = false) {
      const headers: Record<string, string> = {};
      if (body !== undefined) headers['content-type'] = 'application/json';
      if (internal) headers['x-internal-token'] = internalToken;
      let res: Response;
      try {
        res = await fetch(new URL(path, baseUrl), {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (e) {
        throw new BalUnavailableError(e);
      }
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    },
  };
}
