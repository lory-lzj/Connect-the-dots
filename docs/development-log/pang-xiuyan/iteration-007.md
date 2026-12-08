# Iteration 007 – Implement the Visual QA MCP Server

## 1. Overview

- Date: 2026-12-08
- Status: Implemented and verified (typecheck, build, and independent MCP protocol smoke test passed)
- Development area: MCP tooling
- Related feature/module: `packages/mcp-visual-qa/`

## 2. Problem and Objective

### Problem

The three tools existed but there was no MCP server or stdio transport, so the package could not be run as an MCP server.

### Objective

Wire the three tools into a real MCP server using the official SDK and stdio transport, with correct stdout/stderr discipline and browser cleanup.

## 3. Prompt and Agent Approach

### User Prompt

Summary: implement `McpServer` + `StdioServerTransport`, register the three tools reusing their Zod schemas, convert tool results to MCP content, keep stdout protocol-only, close the browser on shutdown, and verify with an independent MCP client.

### Agent Approach

Inspected the SDK v1.32.2 API surface (`McpServer.registerTool`, `StdioServerTransport`, `CallToolResult`), then rewrote `src/index.ts` to build the server, register the tools, and run over stdio with `closeBrowser` on transport close and process signals.

## 4. Code Changes

| File | Change Type | Description |
|---|---|---|
| `packages/mcp-visual-qa/src/index.ts` | Modified | MCP server factory, tool registration, stdio transport, browser cleanup. |
| `packages/mcp-visual-qa/README.md` | Modified | Documented tools, local-only scope, build/run, and stdio behavior. |
| `docs/development-log/pang-xiuyan/iteration-007.md` | Added | This record. |

## 5. Verification

| Check | Result | Evidence |
|---|---|---|
| Typecheck | Passed | `tsc --noEmit` exited 0. |
| Build | Passed | `tsc` emitted `dist/`. |
| MCP protocol smoke test | Passed | Client connected, initialization succeeded, 3 tools listed, all three invoked, external URL rejected, invalid input errored without killing the server, and client close terminated the server process. |
| Screenshot image content | Passed | `capture_screenshot` returned text + image; `image/png` MIME and valid PNG bytes. |

## 6. Outcome

- Implemented: functional stdio MCP server with three registered tools, browser lifecycle cleanup, and README documentation.
- Verified: typecheck, build, and an independent MCP client smoke test.
- Incomplete: connecting Codex or another client to the server (out of scope until authorized).

## 7. Problems and Limitations

- Playwright 1.65.2 does not route `page.goto` redirect targets through `page.route`, so navigation redirect safety still relies on pre-navigation resolution plus a post-navigation `page.url()` backstop.
- The server was smoke-tested against a temporary local HTTP server, not the real Vite application.

## 8. Feedback and Revisions

No external feedback received yet.

## 9. Git Record

- Branch: main
- Commit hash: Not yet committed
- Commit message: N/A
- Push status: Not committed

## 10. Reflection and Next Steps

### What worked?

Reusing the existing Zod schemas for `registerTool` kept validation consistent, and wiring `closeBrowser` to transport close provided clean shutdown.

### What could be improved?

Add a conformance/end-to-end test against the real Vite dev server once it is authorized to run.

### Next iteration

Connect Codex or another MCP client to the server and perform a real-app visual QA pass.
