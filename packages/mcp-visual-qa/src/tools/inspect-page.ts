// inspect_page: return the page title, viewport, headings, visible text,
// interactive elements, and images for the local app.
// Avoid collecting unnecessary sensitive page data by capping result sizes.

import { z } from 'zod';
import type { InteractiveElement, PageHeading, PageImage, PageSnapshot, ToolCallResult } from '../types.js';
import { isApprovedLocalUrl, navigate } from '../browser.js';

const DEFAULT_BASE_URL = 'http://localhost:5173';
const DEFAULT_MAX_TEXT_LENGTH = 20_000;

export const inspectPageSchema = z.object({
  url: z.string().trim().min(1).optional(),
  maxTextLength: z.number().int().positive().max(50_000).optional(),
});

export interface InspectPageInput {
  url?: string;
  maxTextLength?: number;
}

function errorResult(message: string): ToolCallResult {
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: message }, null, 2) }] };
}

export async function inspectPage(input: InspectPageInput = {}): Promise<ToolCallResult> {
  const parsed = inspectPageSchema.safeParse(input);
  if (!parsed.success) {
    return errorResult(`INVALID_INPUT: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`);
  }
  const url = (parsed.data.url ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const maxTextLength = parsed.data.maxTextLength ?? DEFAULT_MAX_TEXT_LENGTH;
  if (!isApprovedLocalUrl(url)) return errorResult('UNSAFE_URL: only approved local hosts are allowed.');
  try {
    const page = await navigate(url);
    const title = (await page.title()).trim();
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const headings: PageHeading[] = await page.evaluate(() =>
      Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'))
        .slice(0, 200)
        .map((node) => ({ tag: node.tagName.toLowerCase(), text: (node.textContent ?? '').trim().slice(0, 500) })),
    );
    const interactive: InteractiveElement[] = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('button, a, input, textarea, select, [role]'))
        .slice(0, 200)
        .map((el) => {
          const tag = el.tagName.toLowerCase();
          const disabled = (el as HTMLInputElement).disabled === true;
          const selector = el.id ? `${tag}#${el.id}` : tag;
          return {
            role: el.getAttribute('role'),
            name: (el.getAttribute('aria-label') ?? el.textContent ?? (el as HTMLInputElement).placeholder ?? '').trim().slice(0, 200),
            tag,
            selector,
            disabled,
            visible: el.offsetParent !== null,
          };
        }),
    );
    const images: PageImage[] = await page.evaluate(() =>
      Array.from(document.images).slice(0, 100).map((img) => ({ src: img.currentSrc || img.src || null, alt: img.alt || null })),
    );
    const visibleText = ((await page.evaluate(() => document.body?.innerText ?? '')) || '').trim().slice(0, maxTextLength);
    const snapshot: PageSnapshot = { url: page.url(), title, viewport, headings, visibleText, interactive, images };
    return { content: [{ type: 'text', text: JSON.stringify(snapshot, null, 2) }] };
  } catch (error) {
    return errorResult(error instanceof Error ? error.message : 'NAVIGATION_FAILED');
  }
}
