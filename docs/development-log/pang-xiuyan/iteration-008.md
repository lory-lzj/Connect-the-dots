# Iteration 008 – Real Vite App End-to-End Visual QA Test

## 1. Overview

- Date: 2026-12-08
- Status: Passed (end-to-end integration test against the real Vite application)
- Development area: MCP tooling
- Related feature/module: `packages/mcp-visual-qa/`

## 2. Problem and Objective

### Problem

The MCP server had only been tested against temporary local HTTP pages, not the real Connect Your Dots application.

### Objective

Start the real Vite dev server, connect an independent MCP client to the built server, run all three tools against the real app, and verify security, lifecycle, and cleanup.

## 3. Prompt and Agent Approach

### User Prompt

Summary: run an end-to-end visual QA test against the actual Vite app using an independent MCP client, verify all three tools, security regressions, browser/process lifecycle, and cleanup, without modifying application code or Codex configuration.

### Agent Approach

Started `corepack pnpm --filter @connect/mobile dev` (port 5173), confirmed a 200 text/html response, then drove the built MCP server through the SDK MCP client with stdio transport and verified tools, security, and shutdown behavior.

## 4. Code Changes

| File | Change Type | Description |
|---|---|---|
| `docs/development-log/pang-xiuyan/iteration-008.md` | Added | This record. |

No application, package, or MCP source files were modified.

## 5. Verification

| Check | Result | Evidence |
|---|---|---|
| Vite startup | Passed | Vite v7.3.8 ready at `http://localhost:5173/`; HTTP 200 text/html. |
| MCP initialization | Passed | Client connected; identity `connect-your-dots-visual-qa` `0.1.0`; 3 tools listed. |
| `get_app_status` | Passed | `ok=true`, `status=200`, final URL `http://localhost:5173/`. |
| `inspect_page` | Passed | title `Connect Your Dots`, viewport 1280x720, headings `h1`/`h2`, interactive count, and the observed local-data error state. |
| `capture_screenshot` | Passed | text + image blocks, `image/png`, valid PNG magic, 1280x720. |
| Security | Passed | External URL rejected (`UNSAFE_URL`); redirect to non-approved host rejected (`UNSAFE_REDIRECT`) with zero tracker hits. |
| Tool error resilience | Passed | Invalid input returned an error; server still served `tools/list`. |
| Browser lifecycle | Passed | `chrome-headless-shell.exe` was a child of the server before close; after client close the server exited and no headless Chromium remained. |
| Cleanup | Passed | Vite stopped; port 5173 released. |

## 6. Outcome

- Verified: the real Vite app can be inspected and screenshotted through the three MCP tools with correct security and process lifecycle.
- Observed: in a plain browser the app reports the expected local-database error (`无法打开本地数据，请重新启动应用。`) because Capacitor SQLite is not available in the web context; this is an application runtime state, not an MCP defect.
- Incomplete: connecting Codex to the server remains out of scope.

## 7. Problems and Limitations

- The web-context app cannot initialize its native SQLite layer, so the inspected UI shows the startup error state rather than fully interactive content.
- Screenshot was validated for PNG format and dimensions, not for visual correctness.

## 8. Feedback and Revisions

No external feedback received yet.

## 9. Git Record

- Branch: main
- Commit hash: Not yet committed
- Commit message: N/A
- Push status: Not committed

## 10. Reflection and Next Steps

### What worked?

Driving the built server through the official MCP client against a live Vite server validated the full stack in one pass.

### What could be improved?

For a fully interactive web test, run the app in a Capacitor-enabled context or provide a web-compatible data store.

### Next iteration

Connect Codex to the MCP server and perform a real-app visual QA workflow.
