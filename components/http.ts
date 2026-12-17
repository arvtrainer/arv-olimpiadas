export async function api(path: string, opts: { method?: string; body?: any; headers?: Record<string, string> } = {}) {
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      keepalive: opts.method === 'PUT',
    });
  } catch {
    throw Object.assign(new Error('No hay conexión. Comprueba el wifi o los datos.'), { status: 0, data: {} });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'No se ha podido completar.'), { status: res.status, data });
  return data;
}
export const local = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string | null) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
