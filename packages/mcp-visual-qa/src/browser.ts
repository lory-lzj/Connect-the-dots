// Browser lifecycle for the Visual QA MCP server.
// - Lazy Chromium startup, single reused browser/page, explicit timeouts,
//   error handling, and cleanup via closeBrowser().
// - Security policy: only approved local hosts may be contacted. Main-frame
//   navigation and subresource requests to non-approved hosts are blocked
//   BEFORE the request is sent. Inline data:/blob:/about: resources are
//   allowed because they do not make network requests.

import { chromium, type Browser, type Page } from 'playwright';
import type { LocalHost } from './types.js';

export const APPROVED_HOSTS: readonly LocalHost[] = ['localhost', '127.0.0.1', '::1'];
const DEFAULT_NAVIGATION_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

interface BrowserHandle {
  browser: Browser;
  page: Page | null;
}

let handle: BrowserHandle | null = null;
let blockedNavigationUrl: string | null = null;

export function normalizeHostname(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '').toLowerCase();
}

export function isApprovedLocalUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return APPROVED_HOSTS.includes(normalizeHostname(url.hostname) as LocalHost);
  } catch {
    return false;
  }
}

function isAllowedRequestUrl(rawUrl: string): boolean {
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('about:')) return true;
  return isApprovedLocalUrl(rawUrl);
}

async function installRequestPolicy(page: Page): Promise<void> {
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (isAllowedRequestUrl(url)) {
      await route.continue();
      return;
    }
    if (route.request().isNavigationRequest()) {
      blockedNavigationUrl = url;
    }
    await route.abort('blockedbyclient');
  });
}

// Playwright does not route the navigation requests produced by following a
// `page.goto` redirect in the installed Playwright version, so the redirect
// chain is resolved and validated here BEFORE the browser navigates. Every
// hop is checked against the approved local-host whitelist.
async function resolveNavigationUrl(baseUrl: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let currentUrl = baseUrl;
  const visited = new Set<string>();
  let redirects = 0;
  try {
    while (true) {
      if (redirects > MAX_REDIRECTS) {
        throw new Error(`UNSAFE_REDIRECT: exceeded ${MAX_REDIRECTS} redirects.`);
      }
      if (visited.has(currentUrl)) {
        throw new Error('UNSAFE_REDIRECT: circular redirect detected.');
      }
      visited.add(currentUrl);

      const response = await fetch(currentUrl, { method: 'GET', redirect: 'manual', signal: controller.signal });
      const isRedirect = response.status >= 300 && response.status < 400;
      if (!isRedirect) {
        return response.url || currentUrl;
      }
      const location = response.headers.get('location');
      if (!location) return currentUrl;

      const nextUrl = new URL(location, currentUrl).href;
      if (!isApprovedLocalUrl(nextUrl)) {
        throw new Error(`UNSAFE_REDIRECT: redirect to ${nextUrl} is not an approved local host.`);
      }
      currentUrl = nextUrl;
      redirects += 1;
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function getBrowser(): Promise<Browser> {
  if (handle?.browser?.isConnected()) return handle.browser;
  try {
    const browser = await chromium.launch({ headless: true });
    handle = { browser, page: null };
    return browser;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown launch error';
    throw new Error(`BROWSER_LAUNCH_FAILED: ${message}`);
  }
}

export async function getPage(): Promise<Page> {
  const browser = await getBrowser();
  if (handle?.page && !handle.page.isClosed()) return handle.page;
  const page = await browser.newPage();
  await installRequestPolicy(page);
  handle = { browser, page };
  return page;
}

export interface NavigateOptions {
  viewport?: { width: number; height: number };
  timeoutMs?: number;
}

export async function navigate(rawUrl: string, options: NavigateOptions = {}): Promise<Page> {
  if (!isApprovedLocalUrl(rawUrl)) {
    throw new Error('UNSAFE_URL: navigation is limited to approved local hosts.');
  }
  const resolvedUrl = await resolveNavigationUrl(rawUrl, options.timeoutMs ?? DEFAULT_NAVIGATION_TIMEOUT_MS);
  const page = await getPage();
  if (options.viewport) await page.setViewportSize(options.viewport);
  page.setDefaultNavigationTimeout(options.timeoutMs ?? DEFAULT_NAVIGATION_TIMEOUT_MS);
  blockedNavigationUrl = null;
  try {
    await page.goto(resolvedUrl, { waitUntil: 'domcontentloaded' });
  } catch (error) {
    if (blockedNavigationUrl) {
      throw new Error(`UNSAFE_REDIRECT: navigation to ${blockedNavigationUrl} was blocked because it is not an approved local host.`);
    }
    throw error;
  }
  const finalUrl = page.url();
  if (!isApprovedLocalUrl(finalUrl)) {
    throw new Error('UNSAFE_REDIRECT: navigation escaped the approved local-host boundary.');
  }
  return page;
}

export async function closeBrowser(): Promise<void> {
  const current = handle;
  handle = null;
  blockedNavigationUrl = null;
  if (current?.browser && current.browser.isConnected()) {
    await current.browser.close();
  }
}
