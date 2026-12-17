import { AppError, body, getConfig, handler, json, requireUser, saveResult, userResults } from '@/lib/core';
export const GET = handler(async (req) => {
  const [u, c] = await Promise.all([requireUser(req), getConfig()]);
  return json({ name: u.name, edition: c.current, results: await userResults(c.current.id, u.id) });
});
export const PUT = handler(async (req) => {
  const [u, c, b] = await Promise.all([requireUser(req), getConfig(), body(req)]);
  if (!c.current.open || b.edition !== c.current.id) throw new AppError('Esta edición ya está cerrada. Habla con tu entrenador.', 403);
  await saveResult(c.current, u.id, b.test, b.value);
  return json({ ok: true });
});
