import { body, createUser, handler, json, requireTrainer } from '@/lib/core';
export const POST = handler(async (req) => {
  await requireTrainer(req);
  const u = await createUser((await body(req)).name, null);
  return json({ id: u.id, name: u.name });
});
