import { describe, expect, it } from 'vitest';
import { QuotaCounter } from '../limits';

type TestStorage = {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  transaction<T>(operation: (transaction: TestStorage) => Promise<T>): Promise<T>;
};

function makeState() {
  const values = new Map<string, unknown>();
  const storage: TestStorage = {
    get: async <T>(key: string) => values.get(key) as T | undefined,
    put: async (key: string, value: unknown) => { values.set(key, value); },
    transaction: async <T>(operation: (transaction: typeof storage) => Promise<T>) => operation(storage),
  };
  return { state: { storage } as unknown as DurableObjectState, values };
}

describe('durable quota counter', () => {
  it.each([
    { window: 'day', current: ['2026-11-30', '2026-11-30T00:00'], stale: ['2026-11-29', '2026-11-29T23:59'], dailyLimit: 1, minuteLimit: 10 },
    { window: 'minute', current: ['2026-11-30', '2026-11-30T00:01'], stale: ['2026-11-30', '2026-11-30T00:00'], dailyLimit: 10, minuteLimit: 1 },
  ])('never resets the $window budget when an old request arrives late', async ({ current, stale, dailyLimit, minuteLimit }) => {
    const { state } = makeState();
    const counter = new QuotaCounter(state);
    const send = ([day, minute]: string[]) => counter.fetch(new Request('https://quota/consume', {
      method: 'POST', body: JSON.stringify({ day, minute, dailyLimit, minuteLimit }),
    }));
    expect((await send(current)).status).toBe(204);
    expect((await send(stale)).status).toBe(429);
    expect((await send(current)).status).toBe(429);
  });

  it('limits requests within each window and reuses storage keys across windows', async () => {
    const { state, values } = makeState();
    const counter = new QuotaCounter(state);
    const send = (day: string, minute: string) => counter.fetch(new Request('https://quota/consume', {
      method: 'POST', body: JSON.stringify({ day, minute, dailyLimit: 1, minuteLimit: 10 }),
    }));

    expect((await send('2026-11-29', '2026-11-29T09:00')).status).toBe(204);
    expect((await send('2026-11-29', '2026-11-29T09:01')).status).toBe(429);
    expect((await send('2026-11-30', '2026-11-30T09:00')).status).toBe(204);
    expect(values.size).toBe(2);
  });
});
