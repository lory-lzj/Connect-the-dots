import type { launch } from '@cloudflare/playwright';

export interface QuotaCounterNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
}

export type RelayEnv = {
  BROWSER?: Parameters<typeof launch>[0];
  AI_PROVIDER_URL: string;
  AI_PROVIDER_KEY: string;
  AI_MODEL: string;
  APP_ORIGINS?: string;
  DAILY_REQUEST_LIMIT?: string;
  MINUTE_REQUEST_LIMIT?: string;
  QUOTA_COUNTER: QuotaCounterNamespace;
};

export type ChatMessage = { role: 'system' | 'user'; content: string };
