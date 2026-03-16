export class TimeoutError extends Error {
  constructor(message: string = 'Request timed out') {
    super(message);
    this.name = 'TimeoutError';
  }
}

type FetchWithTimeoutInit = RequestInit & { timeoutMs?: number };

export const fetchWithTimeout = async (input: RequestInfo | URL, init: FetchWithTimeoutInit = {}) => {
  const { timeoutMs = 12000, ...rest } = init;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(input, { ...rest, signal: controller.signal });
    return response;
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new TimeoutError(`Request timed out after ${timeoutMs}ms`);
    }
    throw e;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const fetchJsonWithTimeout = async <T>(
  input: RequestInfo | URL,
  init: FetchWithTimeoutInit = {}
): Promise<T> => {
  const response = await fetchWithTimeout(input, init);
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status}: ${body.slice(0, 200)}`);
  }
  return response.json() as Promise<T>;
};
