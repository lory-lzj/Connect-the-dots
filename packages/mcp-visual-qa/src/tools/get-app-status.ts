// get_app_status: check whether the local Vite application is reachable.
// Does not start the application. Redirects are followed manually so every
// target is validated against the approved local-host whitelist BEFORE a
// request is sent to it.

import { z } from 'zod';
import type { AppStatus, ToolCallResult } from '../types.js';
import { isApprovedLocalUrl } from '../browser.js';

export const DEFAULT_BASE_URL = 'http://localhost:5173';
const REACH_TIMEOUT_MS = 5_000;
const MAX_REDIRECTS = 5;

export const getAppStatusSchema = z.object({
  baseUrl: z.string().trim().min(1).optional(),
});

export interface GetAppStatusInput {
  baseUrl?: string;
}

function statusResult(status: AppStatus, isError = false): ToolCallResult {
  return { isError, content: [{ type: 'text', text: JSON.stringify(status, null, 2) }] };
}

type ProbeOutcome =
  | { ok: true; status: number; finalUrl: string }
  | { ok: false; status: number | null; finalUrl: string; error: string };

async function probe(baseUrl: string, signal: AbortSignal): Promise<ProbeOutcome> {
  let currentUrl = baseUrl;
  const visited = new Set<string>();
  let redirects = 0;

  while (true) {
    if (redirects > MAX_REDIRECTS) {
      return { ok: false, status: null, finalUrl: currentUrl, error: `TOO_MANY_REDIRECTS: exceeded ${MAX_REDIRECTS} redirects.` };
    }
    if (visited.has(currentUrl)) {
      return { ok: false, status: null, finalUrl: currentUrl, error: 'REDIRECT_LOOP: circular redirect detected.' };
    }
    visited.add(currentUrl);

    const response = await fetch(currentUrl, { method: 'GET', redirect: 'manual', signal });
    const isRedirect = response.status >= 300 && response.status < 400;
    if (!isRedirect) {
      return { ok: true, status: response.status, finalUrl: response.url || currentUrl };
    }

    const location = response.headers.get('location');
    if (!location) {
      return { ok: true, status: response.status, finalUrl: response.url || currentUrl };
    }

    const nextUrl = new URL(location, currentUrl).href;
    if (!isApprovedLocalUrl(nextUrl)) {
      return { ok: false, status: response.status, finalUrl: currentUrl, error: 'UNSAFE_REDIRECT: redirect target is not an approved local host.' };
    }
    currentUrl = nextUrl;
    redirects += 1;
  }
}

export async function getAppStatus(input: GetAppStatusInput = {}): Promise<ToolCallResult> {
  const parsed = getAppStatusSchema.safeParse(input);
  if (!parsed.success) {
    return statusResult({
      ok: false,
      status: null,
      url: '',
      latencyMs: null,
      error: `INVALID_INPUT: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`,
    }, true);
  }
  const url = (parsed.data.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  if (!isApprovedLocalUrl(url)) {
    return statusResult({ ok: false, status: null, url, latencyMs: null, error: 'UNSAFE_URL: only approved local hosts are allowed.' }, true);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REACH_TIMEOUT_MS);
  const startedAt = Date.now();
  try {
    const outcome = await probe(url, controller.signal);
    const latencyMs = Date.now() - startedAt;
    if (outcome.ok) {
      return statusResult({ ok: true, status: outcome.status, url: outcome.finalUrl, latencyMs });
    }
    return statusResult({ ok: false, status: outcome.status, url: outcome.finalUrl, latencyMs, error: outcome.error }, true);
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const message = error instanceof Error && error.name === 'AbortError'
      ? 'TIMEOUT: no response within the probe deadline.'
      : error instanceof Error ? `FETCH_FAILED: ${error.message}` : 'FETCH_FAILED';
    return statusResult({ ok: false, status: null, url, latencyMs, error: message }, true);
  } finally {
    clearTimeout(timer);
  }
}
