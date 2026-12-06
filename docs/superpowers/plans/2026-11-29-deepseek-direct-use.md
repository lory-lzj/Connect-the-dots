# DeepSeek 安装即用 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans in the existing workspace. Follow the user's standing instruction to execute sequentially with tests per stage.

**Goal:** Remove tester-code setup and connect the app to the owner's DeepSeek API through the existing Cloudflare Worker.

**Architecture:** One credential-free app endpoint with an atomic global quota; DeepSeek provider key is a server-side secret. Settings checks readiness without a billable generation request.

**Tech Stack:** Existing React, Capacitor, Hono, Cloudflare Worker / Durable Object, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-29-deepseek-direct-use-design.md`

## Global Constraints

No provider key in APK, client files or backup. No tester access code. Use the real deployed URL only after deployment. Preserve local notes. No skipped / deleted tests; adapt access-code behavior tests to the explicitly changed requirement.

## Review Focus

- No-key configuration fails before upstream fetch.
- Distinct clients share one global quota, across generation / style / reference paths.
- Readiness is explicit and does not spend DeepSeek tokens.
- Failed network / invalid response cannot appear as connected.
- DeepSeek request disables thinking so output budget serves the note body.

### Task 1: Credential-free client and globally limited DeepSeek relay

**Files:** `services/ai-relay/src/{index,types,limits}.ts`, `src/providers/provider.ts`, `wrangler.toml`; `apps/mobile/src/features/ai/aiClient.ts`, `features/settings/AiAccessSettings.tsx`; associated existing test files.

**Interfaces:** `createAiClient({relayBaseUrl, fetcher?})` has no storage dependency. `GET /v1/health` returns `{status:'ok'}` only when provider configuration exists. All AI POST routes consume quota name `app-global-v1` before upstream work. Provider body uses `thinking:{type:'disabled'}` only for official DeepSeek hosts.

- [x] Write / adapt tests for no-code client, code-free settings readiness, missing provider config, global quota across clients and tasks, quota service failure, DeepSeek upstream parameters and secret redaction.
- [x] Run tests, observe expected failures, implement minimal changes, run `pnpm test` and `pnpm build` to pass. Final: mobile 66 / relay 23; includes two out-of-order quota-window regressions observed RED then GREEN.
- [x] Update PRD and deployment / beta documentation; run Worker dry run.

### Task 2: Deploy and handoff

**Files:** ignored Wrangler config / client environment; final APK; `docs/beta-release.md` verification status.

**Interfaces:** User completes Cloudflare OAuth and supplies `AI_PROVIDER_KEY` in official Secret settings; deployed URL becomes `VITE_AI_RELAY_URL`.

- [x] Verify Cloudflare account authorization and deploy Worker. Actual URL: `https://connect-your-dots-ai-relay.connect-ai-relay.workers.dev`.
- [x] Configure `AI_PROVIDER_KEY` as a Worker Secret and make real generation requests. On 2026-11-30, health and note / style generation returned HTTP 200. A dashboard plain-text binding was discovered and migrated to `secret_text`; see the credential-rotation follow-up in the ledger.
- [x] Build APK containing the deployed relay URL and verify APK signature / install / no-code settings on Android emulator. SHA-256 `E0B91973EE32C489B74CA86ADCABEE79651FA2F524E1CB061A0380D2F8F1FEBD`; 13,452,457 bytes. Bundle has actual relay URL and no `X-Access-Code`, tester input, or provider-key binding.
- [x] Report actual completed checks and external prerequisites still pending.

Self-review: all requirements map to the tasks above. Keep ignored legacy secure-storage utilities to avoid deleting unrelated tested code; active client / UI must not use them. Existing repository has no Git history, so use the workspace plan and verification outputs for tracking.

## Final verification — 2026-11-30

Runtime smoke checks exposed an unbounded client fetch and a missing explicit note title/body format. Added failing regressions before each fix. Final `pnpm test`: mobile 67/67, relay 27/27; `pnpm build` and final APK build pass. Final APK signature verified; SHA-256 `E8CB5A3D708D239071AD7133220056ABC931648E7C4E58B3F03DFF3C4A2E3682`, 13,452,457 bytes. Final APK generated a real titled Chinese draft through DeepSeek; native SQLite verification found the new draft and source relationship. Existing ideas and draft survived an upgrade installation / restart. Emulator required the host's HTTP proxy to reach workers.dev; the user's phone also needs network access to that domain.

Security follow-up for owner: the original dashboard binding was plain text and appeared in a Wrangler configuration-diff output. It is now encrypted as a Secret, and matching local log text was redacted. The owner should create a new DeepSeek key, replace the existing `AI_PROVIDER_KEY` Secret and deploy, then revoke the old key. No raw key appears in source, APK, documentation or backup. Prior tool output cannot be withdrawn.
