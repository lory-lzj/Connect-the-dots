// capture_screenshot: capture a PNG screenshot of the local app and return it
// as MCP image content (base64), not a filesystem path.

import { z } from 'zod';
import type { ScreenshotSummary, ToolCallResult } from '../types.js';
import { isApprovedLocalUrl, navigate } from '../browser.js';

const DEFAULT_BASE_URL = 'http://localhost:5173';

export const captureScreenshotSchema = z.object({
  url: z.string().trim().min(1).optional(),
  fullPage: z.boolean().optional(),
  viewport: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }).optional(),
});

export interface CaptureScreenshotInput {
  url?: string;
  fullPage?: boolean;
  viewport?: { width: number; height: number };
}

function errorResult(message: string): ToolCallResult {
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: message }, null, 2) }] };
}

export async function captureScreenshot(input: CaptureScreenshotInput = {}): Promise<ToolCallResult> {
  const parsed = captureScreenshotSchema.safeParse(input);
  if (!parsed.success) {
    return errorResult(`INVALID_INPUT: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`);
  }
  const url = (parsed.data.url ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  if (!isApprovedLocalUrl(url)) return errorResult('UNSAFE_URL: only approved local hosts are allowed.');
  try {
    const page = await navigate(url, { viewport: parsed.data.viewport });
    const buffer = await page.screenshot({ type: 'png', fullPage: parsed.data.fullPage ?? false });
    const summary: ScreenshotSummary = { url: page.url(), viewport: page.viewportSize() ?? null, bytes: buffer.length, mimeType: 'image/png' };
    return {
      content: [
        { type: 'text', text: JSON.stringify(summary, null, 2) },
        { type: 'image', data: buffer.toString('base64'), mimeType: 'image/png' },
      ],
    };
  } catch (error) {
    return errorResult(error instanceof Error ? error.message : 'SCREENSHOT_FAILED');
  }
}
