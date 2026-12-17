import { AppError, body, getConfig, handler, json, login } from '@/lib/core';
export const POST = handler(async (req) => {
  const b = await body(req);
  if (b.create && !(await getConfig()).current.open) throw new AppError('Las Olimpiadas están cerradas ahora mismo.', 403);
  const u = await login(b.name, b.pin, b.create === true);
  return json({ session: `${u.id}.${u.token}`, name: u.name });
});
