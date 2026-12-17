import { AppError, getUser, handler, json, profile, requireTrainer } from '@/lib/core';
export const GET = handler<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  await requireTrainer(req);
  const u = await getUser((await ctx.params).id);
  if (!u) throw new AppError('Esta persona ya no está en la lista.', 404);
  const p = await profile(u);
  return json({ ...p.profile, linked: p.linked, auto: p.auto, names: p.index.names });
});
