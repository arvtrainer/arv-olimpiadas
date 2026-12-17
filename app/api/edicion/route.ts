import { getConfig, handler, json } from '@/lib/core';
export const dynamic = 'force-dynamic';
export const GET = handler(async () => json({ edition: (await getConfig()).current }));
