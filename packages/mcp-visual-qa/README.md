# @connect/mcp-visual-qa

A custom, project-specific MCP server for visual inspection and QA of the Connect Your Dots Vite + React web application.

## Tools

- `get_app_status` — check whether the local web app (default `http://localhost:5173`) is reachable. Does not start the application.
- `inspect_page` — return the page title, viewport, headings, visible text, interactive elements, and images.
- `capture_screenshot` — capture a PNG screenshot and return it as MCP image content (base64) together with a short text summary.

## Scope and safety

- Local Vite web application only; it does not target the Android WebView or APK.
- Only approved local hosts are allowed: `localhost`, `127.0.0.1`, and `::1`.
- Redirects are followed hop-by-hop and validated against that whitelist before each request; external redirects, loops, and over-limit chains are rejected.
- Browser subresource requests to non-approved hosts are blocked.

## Architecture

- TypeScript ESM, Node >= 22, local stdio MCP server.
- Official `@modelcontextprotocol/sdk` (`McpServer` + `StdioServerTransport`).
- Playwright drives a lazy, reused Chromium instance; browser resources are closed when the transport closes.
- `stdout` carries only MCP protocol messages; diagnostics go to `stderr`.

## Build and run

```bash
corepack pnpm --filter @connect/mcp-visual-qa build
node packages/mcp-visual-qa/dist/index.js
```

The server communicates over stdin/stdout using the MCP JSON-RPC protocol. It is our own implementation built on the official SDK and the Playwright library; it does not use or embed a third-party Playwright MCP server.
