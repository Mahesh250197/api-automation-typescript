type ResponseData<T> = { status: number; body: T; contentType: string | null };

export async function request<T = Record<string, unknown>>(base: string, path: string, options: {
  method?: string; body?: unknown; token?: string; key?: string; rawBody?: string;
} = {}): Promise<ResponseData<T>> {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) headers.authorization = `Bearer ${options.token}`;
  if (options.key !== undefined) headers["idempotency-key"] = options.key;
  if (options.body !== undefined || options.rawBody !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(new URL(path, base), {
    method: options.method ?? "GET", headers,
    body: options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    signal: AbortSignal.timeout(5000)
  });
  return { status: response.status, body: await response.json() as T, contentType: response.headers.get("content-type") };
}
