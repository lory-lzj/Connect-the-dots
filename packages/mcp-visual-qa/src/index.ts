#!/usr/bin/env node
// Entry point for the Connect Your Dots Visual QA MCP server.
//
// MCP transport: stdio.
// - stdout is reserved exclusively for MCP protocol messages.
// - Diagnostic logging MUST go to stderr only.

import { pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { closeBrowser } from './browser.js';
import type { ToolCallResult } from './types.js';
import { getAppStatus, getAppStatusSchema } from './tools/get-app-status.js';
import { inspectPage, inspectPageSchema } from './tools/inspect-page.js';
import { captureScreenshot, captureScreenshotSchema } from './tools/capture-screenshot.js';

const SERVER_NAME = 'connect-your-dots-visual-qa';
const SERVER_VERSION = '0.1.0';

export const TOOL_NAMES = ['get_app_status', 'inspect_page', 'capture_screenshot'] as const;

function asCallResult(result: ToolCallResult): CallToolResult {
  return { content: result.content as CallToolResult['content'], isError: result.isError };
}

export function createServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

  server.registerTool(
    'get_app_status',
    {
      description:
        'Check whether the local Connect Your Dots web application is reachable at a URL (default http://localhost:5173). Does not start the application. Only approved local hosts (localhost, 127.0.0.1, ::1) are allowed, including safe redirect handling.',
      inputSchema: getAppStatusSchema,
    },
    async (args) => asCallResult(await getAppStatus(args)),
  );

  server.registerTool(
    'inspect_page',
    {
      description:
        'Open an approved local page and return its title, viewport, headings, visible text, interactive elements, and images. Navigation is restricted to approved local hosts.',
      inputSchema: inspectPageSchema,
    },
    async (args) => asCallResult(await inspectPage(args)),
  );

  server.registerTool(
    'capture_screenshot',
    {
      description:
        'Open an approved local page and capture a PNG screenshot, returned as MCP image content (base64) together with a short text summary. Navigation is restricted to approved local hosts.',
      inputSchema: captureScreenshotSchema,
    },
    async (args) => asCallResult(await captureScreenshot(args)),
  );

  return server;
}

export async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  transport.onclose = () => {
    void closeBrowser();
  };
  const shutdown = () => {
    void closeBrowser();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  await server.connect(transport);
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(process.argv[1]).href;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  main().catch((error) => {
    console.error(`visual-qa-mcp: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
