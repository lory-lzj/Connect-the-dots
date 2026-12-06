import { describe, expect, it } from 'vitest';
import { app } from '../index';

describe('health endpoint', () => {
  it('returns a simple ready status without exposing configuration', async () => {
    const response = await app.request('/v1/health', {}, {
      AI_PROVIDER_URL: 'https://api.deepseek.com/chat/completions',
      AI_PROVIDER_KEY: 'secret-not-for-clients', AI_MODEL: 'deepseek-flash',
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('returns unconfigured status rather than ready when runtime configuration is absent', async () => {
    const response = await app.request('/v1/health');
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'CONFIG_MISSING' } });
  });
});
