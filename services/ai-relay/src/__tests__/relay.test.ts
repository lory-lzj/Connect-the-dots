import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../index';

function makeEnvironment(options: { dailyLimit?: number; providerKey?: string } = {}) {
  const counts = new Map<string, number>();
  return {
    env: {
      AI_PROVIDER_URL: 'https://provider.example/v1/chat/completions',
      AI_PROVIDER_KEY: options.providerKey ?? 'provider-secret',
      AI_MODEL: 'test-model',
      APP_ORIGINS: 'https://localhost,http://localhost:5173',
      DAILY_REQUEST_LIMIT: String(options.dailyLimit ?? 40),
      QUOTA_COUNTER: {
        idFromName: (name: string) => name,
        get: (id: string) => ({ fetch: async (_input: RequestInfo, init?: RequestInit) => {
          const { day, minute, dailyLimit, minuteLimit } = JSON.parse(String(init?.body));
          const dayKey = `${id}:day:${day}`;
          const minuteKey = `${id}:minute:${minute}`;
          if ((counts.get(dayKey) ?? 0) >= dailyLimit || (counts.get(minuteKey) ?? 0) >= minuteLimit) return new Response(null, { status: 429 });
          counts.set(dayKey, (counts.get(dayKey) ?? 0) + 1);
          counts.set(minuteKey, (counts.get(minuteKey) ?? 0) + 1);
          return new Response(null, { status: 204 });
        } }),
      },
    },
    counts,
  };
}

const request = (path: string, accessCode = 'test-code', body: unknown = { task: 'note', text: '加班回家后也想留一点时间给自己' }) => new Request(`https://relay.test${path}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Access-Code': accessCode },
  body: JSON.stringify(body),
});

afterEach(() => vi.unstubAllGlobals());

describe('AI relay', () => {
  it('forwards validated content and returns the provider result without logging the body', async () => {
    const fetchProvider = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: '一篇可以编辑的笔记' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchProvider);
    const log = vi.spyOn(console, 'log');
    const warn = vi.spyOn(console, 'warn');
    const { env } = makeEnvironment();

    const response = await app.request(request('/v1/ai/generate'), {}, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: '一篇可以编辑的笔记' });
    expect(fetchProvider).toHaveBeenCalledOnce();
    expect(String(log.mock.calls) + String(warn.mock.calls)).not.toContain('加班回家后');
  });

  it('allows a fresh install with no access-code header to generate a note', async () => {
    const fetchProvider = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'note' } }] })));
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment();

    const input = request('/v1/ai/generate');
    input.headers.delete('X-Access-Code');
    const response = await app.request(input, {}, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: 'note' });
    expect(fetchProvider).toHaveBeenCalledOnce();
  });

  it('allows the Capacitor content-type preflight without reflecting unknown origins', async () => {
    const { env } = makeEnvironment();
    const response = await app.request(new Request('https://relay.test/v1/ai/generate', {
      method: 'OPTIONS',
      headers: { Origin: 'https://localhost', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    }), {}, env);

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost');
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type');
    const unknownOrigin = await app.request(new Request('https://relay.test/v1/ai/generate', { method: 'OPTIONS', headers: { Origin: 'https://attacker.example', 'Access-Control-Request-Method': 'POST' } }), {}, env);
    expect(unknownOrigin.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('rejects malformed input without forwarding it', async () => {
    const fetchProvider = vi.fn();
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment();

    const response = await app.request(request('/v1/ai/generate', 'test-code', { task: 'note', text: '' }), {}, env);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'INVALID_REQUEST' } });
    expect(fetchProvider).not.toHaveBeenCalled();
  });

  it('enforces one global daily quota across clients and different AI tasks', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: 'draft' } }] }), { status: 200 })));
    const { env, counts } = makeEnvironment({ dailyLimit: 1 });

    const first = await app.request(request('/v1/ai/generate'), {}, env);
    const second = await app.request(request('/v1/ai/style', 'other-code', { samples: ['样本'] }), {}, env);

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
    expect([...counts.keys()].every((key) => key.startsWith('app-global-v1:'))).toBe(true);
    expect([...counts.keys()].every((key) => !key.includes('加班回家'))).toBe(true);
  });

  it('reports a missing provider key without calling DeepSeek', async () => {
    const fetchProvider = vi.fn();
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment({ providerKey: '' });
    const response = await app.request(request('/v1/ai/generate'), {}, env);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'CONFIG_MISSING' } });
    expect(fetchProvider).not.toHaveBeenCalled();
    const health = await app.request('https://relay.test/v1/health', {}, env);
    expect(health.status).toBe(503);
  });

  it('checks configured readiness without spending upstream tokens or quota', async () => {
    const fetchProvider = vi.fn();
    vi.stubGlobal('fetch', fetchProvider);
    const { env, counts } = makeEnvironment();
    const response = await app.request('https://relay.test/v1/health', {}, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(fetchProvider).not.toHaveBeenCalled();
    expect(counts.size).toBe(0);
  });

  it('stops forwarding when quota storage is unavailable', async () => {
    const fetchProvider = vi.fn();
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment();
    env.QUOTA_COUNTER.get = () => ({ fetch: async () => { throw new Error('storage unavailable'); } });
    const response = await app.request(request('/v1/ai/generate'), {}, env);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'LIMITS_UNAVAILABLE' } });
    expect(fetchProvider).not.toHaveBeenCalled();
  });

  it('sends the DeepSeek key only upstream and disables thinking for short note generation', async () => {
    const fetchProvider = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: 'DeepSeek note' } }] })));
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment();
    env.AI_PROVIDER_URL = 'https://api.deepseek.com/chat/completions';
    env.AI_MODEL = 'deepseek-flash';
    const response = await app.request(request('/v1/ai/generate'), {}, env);
    expect(response.status).toBe(200);
    const [url, init] = fetchProvider.mock.calls[0];
    expect(url).toBe(env.AI_PROVIDER_URL);
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer provider-secret' });
    expect(JSON.parse(String(init?.body))).toMatchObject({ model: 'deepseek-flash', thinking: { type: 'disabled' }, stream: false });
    expect(await response.text()).not.toContain('provider-secret');
  });

  it('returns a normalized provider error without leaking request text or provider details', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('credential provider-secret failed', { status: 503 })));
    const { env } = makeEnvironment();

    const response = await app.request(request('/v1/ai/generate'), {}, env);
    const body = await response.text();

    expect(response.status).toBe(502);
    expect(body).toContain('AI_UNAVAILABLE');
    expect(body).not.toContain('provider-secret');
    expect(body).not.toContain('加班回家后');
  });

  it('accepts bounded style samples and forwards them to the style task', async () => {
    const fetchProvider = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: '表达直接，短句较多' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment();

    const response = await app.request(request('/v1/ai/style', 'test-code', { samples: ['我写下今天的感受。'] }), {}, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: '表达直接，短句较多' });
    expect(JSON.parse(String(fetchProvider.mock.calls[0]?.[1]?.body)).messages.at(-1).content).toContain('我写下今天的感受');
  });

  it.each(['http://127.0.0.1/admin', 'http://localhost/admin', 'http://private.192.168.1.10.nip.io/admin'])('rejects private-network reference URL %s without issuing a network request', async (url) => {
    const fetchProvider = vi.fn();
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment();

    const response = await app.request(request('/v1/ai/extract-reference', 'test-code', { url }), {}, env);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'UNSAFE_REFERENCE_URL' } });
    expect(fetchProvider).not.toHaveBeenCalled();
  });

  it('does not follow a reference redirect to an unvalidated destination', async () => {
    const fetchProvider = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('', { status: 302, headers: { Location: 'http://localhost/private' } }));
    vi.stubGlobal('fetch', fetchProvider);
    const { env } = makeEnvironment();

    const response = await app.request(request('/v1/ai/extract-reference', 'test-code', { url: 'https://example.org/post' }), {}, env);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: { code: 'REFERENCE_UNAVAILABLE' } });
    expect(fetchProvider).toHaveBeenCalledOnce();
    expect(fetchProvider.mock.calls[0]?.[1]).toMatchObject({ redirect: 'manual' });
  });
});
