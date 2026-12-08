# Iteration 006 – Redirect Security Hardening

## 1. Overview

- Date: 2026-12-08
- Status: Implemented and verified (typecheck, build, and security runtime tests passed)
- Development area: MCP tooling
- Related feature/module: `packages/mcp-visual-qa/`

## 2. Problem and Objective

### Problem

`get_app_status` used `redirect: 'follow'`, allowing outbound requests to external hosts before a final-URL check, and Playwright navigation only checked the final URL after `page.goto`, leaving intermediate external redirects unblocked.

### Objective

Harden both paths so every redirect destination is validated against the approved local-host whitelist before a request is sent, and block external subresources, without breaking legitimate local redirects.

## 3. Prompt and Agent Approach

### User Prompt

Summary: switch `get_app_status` to manual redirect handling with per-hop whitelist validation, max redirects, and loop detection; harden Playwright navigation to reject unsafe navigation requests before they are sent and block external subresources; then run security and regression tests.

### Agent Approach

Rewrote `get_app_status` to follow redirects manually with `redirect: 'manual'`. For Playwright, added a request policy that blocks non-approved subresources, and discovered empirically that the installed Playwright version does not route `page.goto` redirect targets through `page.route`. Therefore navigation redirects are resolved and validated hop-by-hop before the browser navigates, with a post-navigation `page.url()` backstop.

## 4. Code Changes

| File | Change Type | Description |
|---|---|---|
| `packages/mcp-visual-qa/src/tools/get-app-status.ts` | Modified | Manual redirect following with whitelist validation, max redirects, and loop detection. |
| `packages/mcp-visual-qa/src/browser.ts` | Modified | Request policy for subresources, plus pre-navigation redirect-chain resolution. |
| `docs/development-log/pang-xiuyan/iteration-006.md` | Added | This record. |

## 5. Verification

| Check | Result | Evidence |
|---|---|---|
| Typecheck | Passed | `tsc --noEmit` exited 0. |
| Build | Passed | `tsc` emitted `dist/`. |
| Security tests | Passed | 18 assertions: URL whitelist, local/external redirects, loop, chain limit, Playwright navigation block, subresource block, reuse, cleanup. |
| Regression tests | Passed | Closed-port status, `inspect_page`, `capture_screenshot` all still work. |

## 6. Outcome

- Implemented: safe manual redirect handling and Playwright navigation/subresource protection.
- Verified: external destinations were never contacted (tracker hit count remained zero) across fetch and Playwright paths.
- Incomplete: MCP server registration and stdio remain for the next phase.

## 7. Problems and Limitations

- Playwright 1.65.2 does not route `page.goto` redirect targets through `page.route`, so navigation redirects are handled by pre-navigation manual resolution rather than request interception; a race between pre-resolution and navigation is mitigated by the post-navigation `page.url()` backstop.
- Redirect loop and chain-limit handling were tested against temporary local HTTP servers, not the real Vite server.

## 8. Feedback and Revisions

No external feedback received yet.

## 9. Git Record

- Branch: main
- Commit hash: Not yet committed
- Commit message: N/A
- Push status: Not committed

## 10. Reflection and Next Steps

### What worked?

Pre-resolving the redirect chain before navigation, combined with subresource interception, stopped external contact deterministically.

### What could be improved?

Re-evaluate Playwright interception once a newer version routes redirect targets through `page.route`.

### Next iteration

Phase 2E: register the three tools with `McpServer` + `StdioServerTransport` and verify stdio operation.
