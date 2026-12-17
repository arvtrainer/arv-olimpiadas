import { body, handler, json, requireTrainer } from '@/lib/core';
import { storageConfigured } from '@/lib/store';
export const POST = handler(async (req) => {
  await requireTrainer(req, String((await body(req)).pin || ''));
  return json({ ok: true, storage: storageConfigured() || !process.env.VERCEL });
});
