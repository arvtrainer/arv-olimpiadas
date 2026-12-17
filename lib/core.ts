import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { TESTS, testById } from '@/data/pruebas';
import { store } from './store';
import { clean, Result } from './resultado';
import { buildProfile, fromResult, HistEdition, HistFile, Mark, matchNames, norm, Profile } from './historial';

// Todas las claves empiezan por "oli:" para no mezclarse con el quiz ni con las tareas,
// que usan la misma base de datos.
const K = {
  config: 'oli:config',
  users: 'oli:users', // id -> User
  names: 'oli:names', // nombre normalizado -> id
  res: (ed: string) => `oli:res:${ed}`, // "id|prueba" -> Result
  hist: 'oli:hist', // nombre del Excel -> marcas de ediciones anteriores
  histIndex: 'oli:hist:index', // ediciones y nombres que hay en el historial
  fails: (w: string) => `oli:fails:${w}`,
};

export class AppError extends Error {
  constructor(message: string, public status = 400, public extra: any = {}) {
    super(message);
  }
}
export const json = (data: any, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export function handler<C = any>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof AppError) return json({ error: e.message, ...e.extra }, e.status);
      console.error(e);
      return json({ error: 'No se ha podido completar. Inténtalo de nuevo.' }, 500);
    }
  };
}
export const body = async (req: Request) => (await req.json().catch(() => null)) || {};

/* ---------- Edición ---------- */
export type Edition = { id: string; name: string; open: boolean; days: string[] };
export type Config = { current: Edition; past: Edition[] };
const DEFAULT: Config = {
  current: { id: 'ed1', name: 'Diciembre 2026', open: true, days: ['Lunes', 'Martes', 'Miércoles', 'Jueves'] },
  past: [],
};
export const getConfig = async () => (await store().get<Config>(K.config)) || DEFAULT;
export const setConfig = (c: Config) => store().set(K.config, c);

/* ---------- Personas ---------- */
export type User = { id: string; name: string; key: string; pin: string | null; token: string; at: number; hist?: string[] };

export const normName = norm;
export const tidyName = (s: string) =>
  s.trim().replace(/\s+/g, ' ').split(' ')
    .map((w) => w.charAt(0).toLocaleUpperCase('es') + w.slice(1).toLocaleLowerCase('es')).join(' ');

const hashPin = (pin: string, salt = randomBytes(8).toString('hex')) =>
  `${salt}:${scryptSync(pin, salt, 24).toString('hex')}`;
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const getUser = (id: string) => store().hget<User>(K.users, id);
const saveUser = (u: User) => store().hset(K.users, u.id, u);
export const allUsers = async () => Object.values(await store().hgetall<User>(K.users));

export function checkName(raw: any) {
  const name = tidyName(String(raw || '')).slice(0, 60);
  const key = normName(name);
  if (key.split(' ').length < 2) throw new AppError('Escribe el nombre y al menos un apellido.');
  return { name, key };
}

export async function createUser(rawName: any, pin: string | null): Promise<User> {
  const { name, key } = checkName(rawName);
  const u: User = { id: randomUUID().slice(0, 13), name, key, pin: pin && hashPin(pin), token: randomBytes(18).toString('hex'), at: Date.now() };
  await saveUser(u);
  if (!(await store().hsetnx(K.names, key, u.id))) {
    await store().hdel(K.users, u.id);
    throw new AppError('Ya hay una persona con ese nombre.', 409);
  }
  return u;
}

async function limited<T>(who: string, max: number, ok: () => T | false): Promise<T> {
  const k = K.fails(who);
  if (Number((await store().get(k)) || 0) >= max) throw new AppError('Demasiados intentos. Espera 10 minutos o pide ayuda a tu entrenador.', 429);
  const r = ok();
  if (r === false) {
    await store().incr(k, 600);
    throw new AppError('El código no es correcto.', 401);
  }
  return r as T;
}

export async function login(rawName: any, pin: any, create: boolean): Promise<User> {
  const { name, key } = checkName(rawName);
  if (!/^\d{4}$/.test(String(pin))) throw new AppError('El código tiene que tener 4 cifras.');
  const id = await store().hget<string>(K.names, key);
  if (!id) {
    if (!create) throw new AppError('Nombre nuevo', 404, { nuevo: true, name });
    return createUser(name, String(pin));
  }
  const u = await getUser(id);
  if (!u) throw new AppError('No se encuentra a esta persona. Avisa a tu entrenador.', 404);
  if (!u.pin) {
    // Persona creada por un entrenador, o código reiniciado: estrena código ahora
    u.pin = hashPin(String(pin));
    await saveUser(u);
    return u;
  }
  const [salt] = u.pin.split(':');
  await limited(u.id, 5, () => same(hashPin(String(pin), salt), u.pin!));
  return u;
}

export async function requireUser(req: Request): Promise<User> {
  const [id, token] = (req.headers.get('x-sesion') || '').split('.');
  const u = id ? await getUser(id) : null;
  if (!u || !token || !same(token, u.token)) throw new AppError('Vuelve a entrar con tu nombre y tu código.', 401);
  return u;
}

export async function renameUser(u: User, raw: any) {
  const { name, key } = checkName(raw);
  if (key !== u.key) {
    if (!(await store().hsetnx(K.names, key, u.id))) throw new AppError('Ya hay una persona con ese nombre.', 409);
    await store().hdel(K.names, u.key);
  }
  await saveUser({ ...u, name, key });
}
export async function resetPin(u: User) {
  await saveUser({ ...u, pin: null, token: randomBytes(18).toString('hex') });
  await store().del(K.fails(u.id));
}
export async function deleteUser(u: User) {
  const c = await getConfig();
  for (const ed of [c.current, ...c.past]) for (const t of TESTS) await store().hdel(K.res(ed.id), `${u.id}|${t.id}`);
  await store().hdel(K.names, u.key);
  await store().hdel(K.users, u.id);
}

/* ---------- Entrenadores ---------- */
export async function requireTrainer(req: Request, given?: string) {
  const real = process.env.TRAINER_PIN;
  if (!real) throw new AppError('Falta configurar TRAINER_PIN en Vercel.', 500);
  const ip = (req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  await limited(`t:${ip}`, 10, () => same(String(given ?? req.headers.get('x-pin') ?? ''), real));
}

/* ---------- Resultados ---------- */
export async function userResults(ed: string, uid: string) {
  const raw = await store().hmget<Result>(K.res(ed), TESTS.map((t) => `${uid}|${t.id}`));
  const out: Record<string, Result> = {};
  for (const t of TESTS) if (raw[`${uid}|${t.id}`]) out[t.id] = raw[`${uid}|${t.id}`];
  return out;
}
export async function allResults(ed: string) {
  const out: Record<string, Record<string, Result>> = {};
  for (const [f, r] of Object.entries(await store().hgetall<Result>(K.res(ed)))) {
    const [uid, t] = f.split('|');
    (out[uid] ||= {})[t] = r;
  }
  return out;
}
export async function saveResult(ed: Edition, uid: string, testId: any, raw: any) {
  const t = Object.hasOwn(testById, testId) ? testById[testId] : null;
  if (!t) throw new AppError('Esa prueba no existe.');
  let r: Result | null;
  try {
    r = clean(t, raw);
  } catch {
    throw new AppError('Ese número no parece correcto. Revísalo.', 422);
  }
  if (!r) await store().hdel(K.res(ed.id), `${uid}|${t.id}`);
  else await store().hset(K.res(ed.id), `${uid}|${t.id}`, { ...r, at: Date.now() });
}

/* ---------- Historial de ediciones anteriores ---------- */
type Index = { editions: HistEdition[]; names: { key: string; name: string }[]; at: number };
export const histIndex = async () => (await store().get<Index>(K.histIndex)) || { editions: [], names: [], at: 0 };

export async function saveHistory(f: HistFile) {
  const old = await histIndex();
  const all = Object.entries(f.people).map(([key, p]) => [key, p.marks] as const);
  for (let i = 0; i < all.length; i += 100) await store().hsetAll(K.hist, Object.fromEntries(all.slice(i, i + 100)));
  const names = Object.entries(f.people).map(([key, p]) => ({ key, name: p.name })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  await store().set(K.histIndex, { editions: f.editions, names, at: Date.now() });
  for (const n of old.names) if (!f.people[n.key]) await store().hdel(K.hist, n.key);
}

// Marcas del Excel + las apuntadas en la app, por orden de edición
export async function profile(u: User): Promise<{ profile: Profile; linked: string[]; index: Index; auto: boolean }> {
  const [c, index] = await Promise.all([getConfig(), histIndex()]);
  const keys = index.names.map((n) => n.key);
  const linked = u.hist ? u.hist.filter((k) => keys.includes(k)) : matchNames(u.key, keys);
  const apps = [...c.past].reverse().concat(c.current);
  const [rows, results] = await Promise.all([
    linked.length ? store().hmget<Record<string, Record<string, Mark>>>(K.hist, linked) : {},
    Promise.all(apps.map((e) => userResults(e.id, u.id))),
  ]);
  const inApp = new Set(apps.map((e) => norm(e.name)));
  const parts = index.editions
    .filter((e) => !inApp.has(norm(e.name)))
    .map((ed) => ({ ed, marks: Object.assign({}, ...linked.map((k) => (rows as any)[k]?.[ed.id] || {})) }));
  apps.forEach((e, i) => {
    const marks: Record<string, Mark> = {};
    for (const t of TESTS) { const m = results[i][t.id] && fromResult(t, results[i][t.id]); if (m) marks[t.id] = m; }
    parts.push({ ed: { id: e.id, name: e.name }, marks });
  });
  return { profile: buildProfile(parts), linked, index, auto: !u.hist };
}
export async function linkHistory(u: User, keys: any) {
  if (!Array.isArray(keys)) throw new AppError('Elige un nombre de la lista.');
  const all = (await histIndex()).names.map((n) => n.key);
  await saveUser({ ...u, hist: [...new Set(keys.filter((k) => all.includes(k)))] as string[] });
}
