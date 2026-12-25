import { allResults, allUsers, AppError, body, getConfig, handler, histIndex, json, requireTrainer, setConfig } from '@/lib/core';
import { hasValue, testsOf } from '@/lib/resultado';
import { DAYS, TESTS } from '@/data/pruebas';
import { storageConfigured } from '@/lib/store';

export const GET = handler(async (req) => {
  await requireTrainer(req);
  const [c, users] = await Promise.all([getConfig(), allUsers()]);
  const h = await histIndex();
  const res = await allResults(c.current.id);
  return json({
    ...c,
    storage: storageConfigured() || !process.env.VERCEL,
    history: { people: h.names.length, editions: h.editions.map((e) => e.name), at: h.at },
    people: users
      .map((u) => ({ id: u.id, name: u.name, done: TESTS.filter((t) => hasValue(res[u.id]?.[t.id])).map((t) => t.id),
        days: DAYS.map((_, d) => testsOf(d, res[u.id] || {}).filter((t) => hasValue(res[u.id]?.[t])).length) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
  });
});

const cleanName = (s: any) => {
  const n = String(s || '').trim().slice(0, 30);
  if (!n) throw new AppError('Escribe el nombre de la edición.');
  return n;
};

// Cambiar nombre, abrir/cerrar o elegir el cuarto día
export const PATCH = handler(async (req) => {
  await requireTrainer(req);
  const b = await body(req);
  const c = await getConfig();
  const cur = { ...c.current };
  if (b.name !== undefined) cur.name = cleanName(b.name);
  if (typeof b.open === 'boolean') cur.open = b.open;
  if (b.day4 === 'Jueves' || b.day4 === 'Viernes') cur.days = [...cur.days.slice(0, 3), b.day4];
  await setConfig({ ...c, current: cur });
  return json({ ok: true });
});

// Empezar una edición nueva. La anterior queda guardada y se puede descargar.
export const POST = handler(async (req) => {
  await requireTrainer(req);
  const b = await body(req);
  const c = await getConfig();
  const name = cleanName(b.name);
  await setConfig({
    current: { id: `ed${Date.now().toString(36)}`, name, open: true, days: c.current.days },
    past: [{ ...c.current, open: false }, ...c.past],
  });
  return json({ ok: true });
});
