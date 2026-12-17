import { Redis } from '@upstash/redis';

// Almacenamiento: Redis de Vercel (Upstash) en producción.
// Si no hay credenciales (pruebas en local), usa memoria.

type Json = any;

export interface Store {
  get<T = Json>(key: string): Promise<T | null>;
  set(key: string, value: Json, opts?: { ex?: number; nx?: boolean }): Promise<boolean>;
  del(...keys: string[]): Promise<void>;
  expire(key: string, seconds: number): Promise<void>;
  hset(key: string, field: string, value: Json): Promise<void>;
  hsetnx(key: string, field: string, value: Json): Promise<boolean>;
  hget<T = Json>(key: string, field: string): Promise<T | null>;
  hdel(key: string, field: string): Promise<void>;
  hgetall<T = Json>(key: string): Promise<Record<string, T>>;
  hlen(key: string): Promise<number>;
  hmget<T = Json>(key: string, fields: string[]): Promise<Record<string, T>>;
  incr(key: string, ex: number): Promise<number>;
  hsetAll(key: string, values: Record<string, Json>): Promise<void>;
}

function redisStore(url: string, token: string): Store {
  const r = new Redis({ url, token });
  return {
    async get(key) {
      return (await r.get(key)) as any;
    },
    async set(key, value, opts) {
      const o: any = {};
      if (opts?.ex) o.ex = opts.ex;
      if (opts?.nx) o.nx = true;
      const res = await r.set(key, value, o);
      return res === 'OK';
    },
    async del(...keys) {
      if (keys.length) await r.del(...keys);
    },
    async expire(key, seconds) {
      await r.expire(key, seconds);
    },
    async hset(key, field, value) {
      await r.hset(key, { [field]: value });
    },
    async hsetnx(key, field, value) {
      return (await r.hsetnx(key, field, value)) === 1;
    },
    async hget(key, field) {
      return (await r.hget(key, field)) as any;
    },
    async hdel(key, field) {
      await r.hdel(key, field);
    },
    async hgetall(key) {
      return ((await r.hgetall(key)) as any) || {};
    },
    async hlen(key) {
      return await r.hlen(key);
    },
    async hmget(key, fields) {
      return ((await r.hmget(key, ...fields)) as any) || {};
    },
    async hsetAll(key, values) {
      await r.hset(key, values);
    },
    async incr(key, ex) {
      const n = await r.incr(key);
      if (n === 1) await r.expire(key, ex);
      return n;
    },
  };
}

function memoryStore(): Store {
  const g = globalThis as any;
  if (!g.__arvMem) g.__arvMem = new Map<string, { v: any; exp?: number }>();
  const m: Map<string, { v: any; exp?: number }> = g.__arvMem;
  const live = (k: string) => {
    const e = m.get(k);
    if (e && e.exp && e.exp < Date.now()) {
      m.delete(k);
      return undefined;
    }
    return e;
  };
  const clone = (x: any) => (x === undefined ? null : JSON.parse(JSON.stringify(x)));
  const hash = (k: string) => {
    let e = live(k);
    if (!e) {
      e = { v: {} };
      m.set(k, e);
    }
    return e.v as Record<string, any>;
  };
  return {
    async get(key) {
      return clone(live(key)?.v);
    },
    async set(key, value, opts) {
      if (opts?.nx && live(key)) return false;
      m.set(key, { v: clone(value), exp: opts?.ex ? Date.now() + opts.ex * 1000 : undefined });
      return true;
    },
    async del(...keys) {
      keys.forEach((k) => m.delete(k));
    },
    async expire(key, seconds) {
      const e = live(key);
      if (e) e.exp = Date.now() + seconds * 1000;
    },
    async hset(key, field, value) {
      hash(key)[field] = clone(value);
    },
    async hsetnx(key, field, value) {
      const h = hash(key);
      if (field in h) return false;
      h[field] = clone(value);
      return true;
    },
    async hget(key, field) {
      return clone(live(key)?.v?.[field]);
    },
    async hdel(key, field) {
      const e = live(key);
      if (e) delete e.v[field];
    },
    async hgetall(key) {
      return clone(live(key)?.v || {});
    },
    async hlen(key) {
      return Object.keys(live(key)?.v || {}).length;
    },
    async hmget(key, fields) {
      const h = live(key)?.v || {};
      return clone(Object.fromEntries(fields.map((f) => [f, h[f] ?? null])));
    },
    async hsetAll(key, values) {
      Object.assign(hash(key), clone(values));
    },
    async incr(key, ex) {
      const e = live(key);
      if (!e) m.set(key, { v: 1, exp: Date.now() + ex * 1000 });
      else e.v += 1;
      return (e?.v as number) ?? 1;
    },
  };
}

let cached: Store | null = null;

export function store(): Store {
  if (cached) return cached;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    cached = redisStore(url, token);
  } else {
    if (process.env.VERCEL) {
      console.warn('[arv-olimpiadas] Falta conectar el almacenamiento Redis en Vercel.');
    }
    cached = memoryStore();
  }
  return cached;
}

export function storageConfigured(): boolean {
  return Boolean(
    (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) &&
      (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN)
  );
}
