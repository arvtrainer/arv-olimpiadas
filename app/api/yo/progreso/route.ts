import { handler, json, profile, requireUser } from '@/lib/core';
export const GET = handler(async (req) => json((await profile(await requireUser(req))).profile));
