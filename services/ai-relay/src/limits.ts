import type { RelayEnv } from './types';

export async function consumeQuota(env: RelayEnv, now = new Date()): Promise<boolean> {
  const id = env.QUOTA_COUNTER.idFromName('app-global-v1');
  const response = await env.QUOTA_COUNTER.get(id).fetch('https://quota-counter/consume', {
    method: 'POST',
    body: JSON.stringify({
      day: now.toISOString().slice(0, 10),
      minute: now.toISOString().slice(0, 16),
      dailyLimit: Math.max(1, Number(env.DAILY_REQUEST_LIMIT ?? 60)),
      minuteLimit: Math.max(1, Number(env.MINUTE_REQUEST_LIMIT ?? 12)),
    }),
  });
  return response.ok;
}

export class QuotaCounter {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const input = await request.json() as { day: string; minute: string; dailyLimit: number; minuteLimit: number };
    const allowed = await this.state.storage.transaction(async (transaction) => {
      const daily = await transaction.get<{ bucket: string; count: number }>('daily');
      const minute = await transaction.get<{ bucket: string; count: number }>('minute');
      // Edge requests can arrive out of order around window boundaries.
      if ((daily && input.day < daily.bucket) || (minute && input.minute < minute.bucket)) return false;
      const dailyCount = daily?.bucket === input.day ? daily.count : 0;
      const minuteCount = minute?.bucket === input.minute ? minute.count : 0;
      if (dailyCount >= input.dailyLimit || minuteCount >= input.minuteLimit) return false;
      await transaction.put('daily', { bucket: input.day, count: dailyCount + 1 });
      await transaction.put('minute', { bucket: input.minute, count: minuteCount + 1 });
      return true;
    });
    return new Response(null, { status: allowed ? 204 : 429 });
  }
}
