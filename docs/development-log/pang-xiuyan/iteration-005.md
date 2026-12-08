# Iteration 005 – Implement Browser Layer and Three Visual QA Tools

## 1. Overview

- Date: 2026-12-08
- Status: Implemented and verified (typecheck, build, and runtime tests passed)
- Development area: MCP tooling
- Related feature/module: `packages/mcp-visual-qa/`

## 2. Problem and Objective

### Problem

The MCP package was scaffold-only; the browser layer and the three tool handlers were TODO placeholders, and the IPv6 localhost whitelist did not work.

### Objective

Implement a lazy, reusable Playwright browser layer with local-URL safety, and implement `get_app_status`, `inspect_page`, and `capture_screenshot` with validation, error handling, and MCP-compatible return content.

## 3. Prompt and Agent Approach

### User Prompt

Summary: implement the browser automation layer and the three tool handlers, fix the IPv6 localhost whitelist, add redirect-boundary protection, validate inputs, and verify with typecheck, build, and independent runtime tests. Do not implement MCP server registration or stdio in this phase.

### Agent Approach

Rewrote `src/browser.ts` with lazy Chromium launch, page reuse, navigation timeouts, redirect checks, and `closeBrowser()`. Added zod input schemas and implemented the three tools returning MCP text/image content blocks. Fixed the IPv6 check by normalizing bracketed hostnames. During testing, found and fixed an `page.evaluate` closure bug where module constants were referenced inside browser context.

## 4. Code Changes

| File | Change Type | Description |
|---|---|---|
| `packages/mcp-visual-qa/src/browser.ts` | Modified | Lazy launch/reuse, timeouts, redirect guard, cleanup. |
| `packages/mcp-visual-qa/src/types.ts` | Modified | Added MCP content block and `ToolCallResult` types. |
| `packages/mcp-visual-qa/src/tools/get-app-status.ts` | Modified | Reachability probe with timeout and URL safety. |
| `packages/mcp-visual-qa/src/tools/inspect-page.ts` | Modified | Page snapshot extraction with bounded results. |
| `packages/mcp-visual-qa/src/tools/capture-screenshot.ts` | Modified | PNG screenshot returned as base64 image content. |
| `docs/development-log/pang-xiuyan/iteration-005.md` | Added | This record. |

## 5. Verification

| Check | Result | Evidence |
|---|---|---|
| Typecheck | Passed | `tsc -p tsconfig.json --noEmit` exited 0. |
| Build | Passed | `tsc -p tsconfig.json` emitted `dist/`. |
| URL validation | Passed | localhost/127.0.0.1/[::1]/https-localhost accepted; external https and file rejected. |
| `get_app_status` | Passed | local server returned 200/ok; closed port returned error. |
| `inspect_page` | Passed | title, h1, interactive count, image count, and visible text extracted; reuse returned the same title. |
| `capture_screenshot` | Passed | returned text + image blocks, mime `image/png`, valid PNG base64 prefix. |
| Browser lifecycle | Passed | Chromium launched, reused, and closed cleanly. |

## 6. Outcome

- Implemented: browser layer, three tools, input validation, URL and redirect safety.
- Verified: typecheck, build, and independent runtime tests.
- Incomplete: MCP server registration and stdio transport remain for the next phase.

## 7. Problems and Limitations

- Redirect escape is enforced in code but was not runtime-tested end-to-end because reaching an external redirect target requires outbound network access.
- The tools were tested against a temporary local HTTP server, not the real Vite dev server.

## 8. Feedback and Revisions

No external feedback received yet.

## 9. Git Record

- Branch: main
- Commit hash: Not yet committed
- Commit message: N/A
- Push status: Not committed

## 10. Reflection and Next Steps

### What worked?

Keeping URL validation centralized in the browser module and testing tools independently against a local server exposed the `page.evaluate` closure bug early.

### What could be improved?

Add an end-to-end stdio smoke test once the server is wired in the next phase.

### Next iteration

Phase 2E: register the three tools with `McpServer` + `StdioServerTransport` and verify stdio operation.
