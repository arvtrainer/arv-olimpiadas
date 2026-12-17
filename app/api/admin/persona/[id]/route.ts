import { AppError, body, deleteUser, getConfig, getUser, handler, json, linkHistory, renameUser, requireTrainer, resetPin, saveResult, userResults } from '@/lib/core';
type Ctx = { params: Promise<{ id: string }> };
async function load(req: Request, ctx: Ctx) {
  await requireTrainer(req);
  const u = await getUser((await ctx.params).id);
  if (!u) throw new AppError('Esta persona ya no está en la lista.', 404);
  return u;
}
export const GET = handler<Ctx>(async (req, ctx) => {
  const u = await load(req, ctx);
  const c = await getConfig();
  return json({ name: u.name, edition: c.current, results: await userResults(c.current.id, u.id) });
});
export const PUT = handler<Ctx>(async (req, ctx) => {
  const u = await load(req, ctx);
  const [c, b] = await Promise.all([getConfig(), body(req)]);
  if (b.edition !== c.current.id) throw new AppError('Ha empezado otra edición. Vuelve a cargar la página.', 409);
  await saveResult(c.current, u.id, b.test, b.value);
  return json({ ok: true });
});
export const PATCH = handler<Ctx>(async (req, ctx) => {
  const u = await load(req, ctx);
  const b = await body(req);
  if (b.resetPin) await resetPin(u);
  else if (b.hist) await linkHistory(u, b.hist);
  else await renameUser(u, b.name);
  return json({ ok: true });
});
export const DELETE = handler<Ctx>(async (req, ctx) => {
  await deleteUser(await load(req, ctx));
  return json({ ok: true });
});
