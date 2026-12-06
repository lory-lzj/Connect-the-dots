# Connect Your Dots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a local-first Android APK that turns brief ideas into editable, style-matched notes and supports fermentation, topic expansion, weekly planning, and user-managed backups.

**Architecture:** Build the client with React + TypeScript + Vite and package it with Capacitor for Android. Keep all user content in a native SQLite database on the device. Call AI through a small Hono/TypeScript relay deployed as a Cloudflare Worker; the relay validates tester access, applies rate / spend limits, forwards requests to the selected AI provider, and never persists request or response bodies. The provider and model remain server configuration.

**Tech Stack:** React, TypeScript, Vite, Capacitor Android, Capacitor-compatible SQLite plugin (select and validate in Task 1), Hono, Cloudflare Workers, Zod, Vitest, React Testing Library, Android Studio / Gradle.

**Spec:** `PRD.md`; approved architecture: `docs/superpowers/specs/2026-11-28-connect-your-dots-architecture-design.md`.

## Global Constraints

- Android APK only for v1; no store release, iOS, user accounts, cloud note database, or automatic cross-device sync.
- Bottom navigation remains visible on every screen: 灵感、发酵、主题、计划.
- Client-side idea, draft, profile, style, fermentation, topic, and plan data persist locally across app restarts.
- AI service secrets never ship in APK, client source, logs, or JSON backups.
- Relay is restricted to the owner and fixed testers through revocable access codes; it does not save user text.
- AI-generated material is always an editable draft and is never published automatically.
- Automatic fermentation and weekly fill are off by default and require explicit opt-in after a content-transfer explanation.
- Fermentation only uses user-added ideas; a consumed idea set cannot auto-generate twice unless re-added.
- Weekly fill checks on the last day of the week when the app is opened; it may generate at most one draft per week.
- JSON restore validates and previews a full replacement before confirmation; invalid backups leave existing data unchanged.

## Planned Verification Commands

The workspace should expose these root scripts during Task 1:

- `pnpm test:mobile` — mobile UI, data, and feature tests.
- `pnpm test:relay` — relay schema, access, limits, and provider tests.
- `pnpm build` — production builds for all workspace packages.
- `cd apps/mobile/android; .\gradlew.bat assembleDebug` — Windows debug APK build.

For release acceptance, also install the APK on a physical Android device and follow `docs/beta-release.md`; simulator-only verification does not prove local data survives a real device restart.

## Review Focus

- App process termination during a SQLite write or migration must not leave partial records or broken references.
- Repeated app launches or network retries must not duplicate fermentation or weekly drafts.
- Relay errors, invalid tester codes, rate limits, and provider outages must preserve local user content and draft edits.
- Relay and platform logs must not contain idea text, style samples, prompts, or generated note bodies.
- Missing, login-gated, or blocked reference URLs must fall back to a paste-text path without losing the sample record.
- Reference URL fetching must reject localhost, private-network addresses, unsafe redirects, and non-HTTP(S) schemes.

---

### Task 1: Create the mobile and relay workspace

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `apps/mobile/package.json`
- Create: `apps/mobile/vite.config.ts`
- Create: `apps/mobile/capacitor.config.ts`
- Create: `apps/mobile/src/main.tsx`
- Create: `apps/mobile/android/` (Capacitor-generated native project)
- Create: `services/ai-relay/package.json`
- Create: `services/ai-relay/wrangler.toml`
- Create: `packages/contracts/package.json`
- Create: `README.md`

**Interfaces:**
- Produces: a buildable React Android shell, a local relay development entry point, and a shared TypeScript contract package.

- [x] **Step 1: Define workspace scripts and dependency boundaries** for mobile, relay, and shared contracts.
- [x] **Step 2: Scaffold React + TypeScript + Vite** in `apps/mobile` and confirm a production web bundle builds.
- [x] **Step 3: Add Capacitor Android support** and generate the `android/` project from the mobile app.
- [x] **Step 4: Scaffold Hono relay and shared contracts** without adding provider credentials or user-data storage.
- [x] **Step 5: Document local prerequisites and commands** for Android Studio, SDK, device build, and relay local run.
- [x] **Step 6: Verify the foundation** with `pnpm build` and confirm the generated `apps/mobile/android/` Capacitor project contains the compiled app assets. Build / install the debug APK in Task 10 when the Android SDK environment is provisioned.

**Acceptance:** The production web bundle and relay compile; the Android Capacitor project is generated with bundled app assets; the relay starts locally; the build does not require an AI key. Physical APK installation is verified in Task 10.

### Task 2: Define local domain data and SQLite storage

**Files:**
- Create: `apps/mobile/src/data/db.ts`
- Create: `apps/mobile/src/data/migrations/001-initial-schema.ts`
- Create: `apps/mobile/src/data/repositories/ideas.ts`
- Create: `apps/mobile/src/data/repositories/drafts.ts`
- Create: `apps/mobile/src/data/repositories/profile.ts`
- Create: `apps/mobile/src/data/repositories/fermentation.ts`
- Create: `apps/mobile/src/data/repositories/topics.ts`
- Create: `apps/mobile/src/data/repositories/plans.ts`
- Create: `apps/mobile/src/data/repositories/settings.ts`
- Create: `apps/mobile/src/data/types.ts`
- Create: `apps/mobile/src/data/__tests__/repositories.test.ts`

**Interfaces:**
- Consumes: Capacitor runtime and selected SQLite plugin from Task 1.
- Produces: typed repository operations for all PRD data entities; repositories return domain records and persist stable IDs, timestamps, statuses, and source references.

- [x] **Step 1: Select the SQLite plugin after a compatibility spike** against the installed Capacitor version and Android build; record the chosen package and its required initialization in the README.
- [x] **Step 2: Define schema and migration** for ideas, drafts, profile, style samples / profiles, fermentation groups, topics, weekly plans, and settings.
- [x] **Step 3: Write repository tests** for create, read, update, delete, source references, and migration from an empty database.
- [x] **Step 4: Implement the minimal SQLite repositories** and transaction boundaries needed for destructive operations and imports.
- [x] **Step 5: Verify persistence** by restarting the SQLite connection and rerunning repository tests.

**Acceptance:** Every PRD data type round-trips through SQLite, references remain stable, and a failed transaction leaves the previous state intact.

### Task 3: Build the shared app shell and inspiration workflow

**Files:**
- Create: `apps/mobile/src/app/App.tsx`
- Create: `apps/mobile/src/app/navigation.tsx`
- Create: `apps/mobile/src/components/BottomNavigation.tsx`
- Create: `apps/mobile/src/features/inspiration/IdeaComposer.tsx`
- Create: `apps/mobile/src/features/inspiration/IdeaList.tsx`
- Create: `apps/mobile/src/features/inspiration/IdeaCard.tsx`
- Create: `apps/mobile/src/features/inspiration/IdeaDetail.tsx`
- Create: `apps/mobile/src/features/inspiration/__tests__/inspiration.test.tsx`

**Interfaces:**
- Consumes: idea repositories from Task 2.
- Produces: routes for 灵感、发酵、主题、计划 and settings; idea card actions emit `onCreate(ideaId)` and `onFerment(ideaId)`.

- [x] **Step 1: Write UI tests** for direct launch to 灵感, persistent four-tab navigation on main and secondary screens, quick save, edit, delete, and card actions.
- [x] **Step 2: Implement the shared shell and bottom navigation** without an onboarding screen.
- [x] **Step 3: Implement quick capture and recent idea cards** with right-side 创作 / 发酵 actions.
- [x] **Step 4: Implement idea detail and editing**; keep existing drafts if their source idea is edited or deleted, and present an impact warning where needed.
- [x] **Step 5: Verify on a narrow Android viewport** that idea text wraps while both actions remain discoverable. Verified on the Android 36 emulator at 320 × 640; text wraps and card actions remain visible.

**Acceptance:** First launch opens 灵感; all pages retain the same four tabs; idea actions can be triggered without opening detail.

### Task 4: Add beta access and the privacy-safe AI relay

**Files:**
- Create: `packages/contracts/src/ai.ts`
- Create: `services/ai-relay/src/index.ts`
- Create: `services/ai-relay/src/auth.ts`
- Create: `services/ai-relay/src/limits.ts`
- Create: `services/ai-relay/src/referenceFetch.ts`
- Create: `services/ai-relay/src/providers/provider.ts`
- Create: `services/ai-relay/src/providers/configured-provider.ts`
- Create: `services/ai-relay/src/__tests__/relay.test.ts`
- Create: `apps/mobile/src/features/settings/AiAccessSettings.tsx`
- Create: `apps/mobile/src/data/secureAccessCode.ts`

**Interfaces:**
- Produces: `POST /v1/ai/generate`, `POST /v1/ai/style`, `POST /v1/ai/extract-reference`, and `GET /v1/health` using validated JSON schemas from `packages/contracts`.
- Relay secrets are environment bindings; no secret is returned to the client.

- [x] **Step 1: Define request / response schemas** with task type, text payload, limited context, and bounded output size.
- [x] **Step 2: Write relay tests** for valid / revoked tester access, invalid input, rate limits, provider errors, body-redacted logging, and unsafe reference URL rejection.
- [x] **Step 3: Implement access-code validation and limits**; store only access credentials / counters as needed, never content bodies.
- [x] **Step 4: Implement a provider adapter** configured on the server; return structured results and normalized error codes.
- [x] **Step 5: Implement safe best-effort reference extraction** for public HTTP(S) URLs with host / redirect validation, response-size and timeout limits; provide paste-text fallback on unsupported pages.
- [x] **Step 6: Implement client access-code entry and connection check** using Android secure storage; the code is excluded from JSON backup.
- [x] **Step 7: Verify** with mocked provider requests, confirming no provider key or request body appears in client bundles or logs.

**Acceptance:** Fixed testers can call the relay; revoked / invalid codes are rejected; content is only forwarded; errors remain actionable; no notes are persisted by the relay.

### Task 5: Implement draft generation, profile, and writing style

**Files:**
- Create: `apps/mobile/src/features/editor/NoteEditor.tsx`
- Create: `apps/mobile/src/features/ai/aiClient.ts`
- Create: `apps/mobile/src/features/ai/generationContext.ts`
- Create: `apps/mobile/src/features/profile/IdentitySettings.tsx`
- Create: `apps/mobile/src/features/style/StyleLibrary.tsx`
- Create: `apps/mobile/src/features/style/StyleExtraction.tsx`
- Create: `apps/mobile/src/features/style/StyleTest.tsx`
- Create: `apps/mobile/src/features/ai/__tests__/generation.test.ts`

**Interfaces:**
- Consumes: relay contracts, local repositories, `onCreate(ideaId)`.
- Produces: locally stored draft with title, body, source IDs, selected style / identity references, and generation status.

- [x] **Step 1: Write tests** for generation context composition, output parsing, failure preservation, draft save, and source references.
- [x] **Step 2: Implement one shared editor** used by all generation sources, with edit, save, regenerate, and copy actions.
- [x] **Step 3: Implement identity settings and style library** for pasted samples and best-effort URL extraction with paste fallback.
- [x] **Step 4: Implement style extraction review and test imitation**; allow edits before setting the active style.
- [x] **Step 5: Connect the inspiration 创作 action** to generation and immediately open the saved draft editor.
- [x] **Step 6: Verify** no local content is removed when a request fails or the user leaves the editor.

**Acceptance:** A one-line idea produces an editable saved draft; style extraction and imitation work from pasted text; inaccessible links preserve the sample and offer paste fallback.

### Task 6: Implement fermentation and auto-generation

**Files:**
- Create: `apps/mobile/src/features/fermentation/FermentationHome.tsx`
- Create: `apps/mobile/src/features/fermentation/FermentationRules.tsx`
- Create: `apps/mobile/src/features/fermentation/fermentationService.ts`
- Create: `apps/mobile/src/features/fermentation/__tests__/fermentation.test.ts`
- Modify: `apps/mobile/src/features/inspiration/IdeaCard.tsx`

**Interfaces:**
- Consumes: local idea / fermentation repositories and shared draft-generation service.
- Produces: idempotent fermentation jobs keyed by group and rule revision; successful output is a local draft with all source IDs.

- [x] **Step 1: Write tests** for threshold behavior, opt-in disclosure, grouping, consumed-material tracking, retries, and duplicate suppression.
- [x] **Step 2: Implement the 发酵 action** to add one idea and show an undo toast.
- [x] **Step 3: Implement configurable trigger rules and automatic grouping** from explicitly added ideas.
- [x] **Step 4: Implement automatic generation** when the threshold is met while the app is active; save first-class local draft and show a “笔记已生成” notice.
- [x] **Step 5: On app resume, process any eligible pending fermentation once**; if offline or relay unavailable, keep it pending and offer retry.
- [x] **Step 6: Verify** already-consumed ideas do not auto-generate again unless explicitly re-added.

**Acceptance:** Reaching the configured threshold creates one draft without per-run confirmation, notifies the user, and never publishes externally.

### Task 7: Implement topic expansion

**Files:**
- Create: `apps/mobile/src/features/topics/TopicHome.tsx`
- Create: `apps/mobile/src/features/topics/TopicDetail.tsx`
- Create: `apps/mobile/src/features/topics/topicService.ts`
- Create: `apps/mobile/src/features/topics/__tests__/topics.test.tsx`

**Interfaces:**
- Consumes: recent local ideas and the shared relay / draft service.
- Produces: saved topic records with angle options and source references.

- [x] **Step 1: Write tests** for recommendation loading, save / unsave, empty state, offline state, and draft source references.
- [x] **Step 2: Implement topic list and detail** with different angles for each topic.
- [x] **Step 3: Connect selected angles to the shared editor** and preserve local topic data if AI fails.

**Acceptance:** User can inspect, save, and use an angle to create a draft; recommendations identify which local ideas informed them.

### Task 8: Implement weekly goal and automatic fill

**Files:**
- Create: `apps/mobile/src/features/plan/WeeklyPlanHome.tsx`
- Create: `apps/mobile/src/features/plan/AutoFillConsent.tsx`
- Create: `apps/mobile/src/features/plan/weeklyPlanService.ts`
- Create: `apps/mobile/src/features/plan/__tests__/weeklyPlan.test.ts`

**Interfaces:**
- Consumes: plan, draft, idea repositories and shared AI generation service.
- Produces: idempotent weekly fill job and one linked local draft at most per week.

- [x] **Step 1: Write tests** for goal progress, published count, draft count, last-day check, consent, and one-fill-per-week behavior.
- [x] **Step 2: Implement weekly goal and plan list** with manual status change to 已发布.
- [x] **Step 3: Implement automatic-fill opt-in and content disclosure** with settings to disable later.
- [x] **Step 4: On the last day of a week, check on app open**; if published notes plus drafts are below the goal, request one historical-material draft.
- [x] **Step 5: Verify** repeated opens and retries cannot create another automatic weekly draft.

**Acceptance:** Progress counts only user-marked published notes; a weekly gap produces at most one supplemental draft and never auto-publishes it.

### Task 9: Implement versioned backup and restore

**Files:**
- Create: `apps/mobile/src/features/data/BackupSettings.tsx`
- Create: `apps/mobile/src/data/backup/backupSchema.ts`
- Create: `apps/mobile/src/data/backup/exportBackup.ts`
- Create: `apps/mobile/src/data/backup/restoreBackup.ts`
- Create: `apps/mobile/src/data/backup/__tests__/backup.test.ts`

**Interfaces:**
- Consumes: all business repositories and secure access-code storage.
- Produces: versioned JSON export plus validated full-replacement restore with preview and confirmation.

- [x] **Step 1: Write tests** for export contents, omitted secrets, valid restore, corrupt / unsupported files, cancel, and rollback on failure.
- [x] **Step 2: Implement versioned JSON schema** for all business records and source references.
- [x] **Step 3: Implement Android file export / picker import** with success / failure feedback.
- [x] **Step 4: Implement pre-restore count preview and explicit replacement confirmation**; perform replacement atomically.
- [x] **Step 5: Verify** AI access codes and provider secrets are never exported or imported.

**Acceptance:** A backup restores all content and links on an empty install; invalid files or cancelled restore preserve existing data.

### Task 10: Android beta hardening and tester handoff

**Files:**
- Modify: `apps/mobile/android/app/build.gradle`
- Modify: `apps/mobile/android/app/src/main/AndroidManifest.xml`
- Create: `docs/beta-release.md`
- Create: `services/ai-relay/README.md`
- Create: `apps/mobile/scripts/build-debug-apk.ps1`

**Interfaces:**
- Consumes: complete app, configured relay endpoint, Android SDK, and approved provider credentials.
- Produces: installable signed beta APK, relay deployment instructions, tester access-code rotation steps, and manual smoke-test checklist.

- [x] **Step 1: Add Android permissions and app identity** required for network access and local notifications / system file picker as used.
- [x] **Step 2: Configure release signing without committing signing keys**; document secure local secrets.
- [ ] **Step 3: Build the APK** and verify installation, cold start, app resume, local persistence, and bottom navigation on a physical Android device. APK was installed and exercised on an Android 36 emulator; test idea persisted after force-stop and emulator system reboot. Physical device verification remains pending.
- [ ] **Step 4: Run the manual acceptance checklist** for idea capture, AI generation, fermentation, style, topics, weekly plan, export / restore, offline behavior, and revoked access. Automated feature tests pass; end-to-end AI and Android backup / restore checks remain pending relay configuration.
- [ ] **Step 5: Prepare the beta relay configuration** with provider key, fixed tester access code, hard spend cap / rate limit, and request-body logging disabled. Worker dry run passes; provider credentials and deployed relay configuration are not available yet.
- [x] **Step 6: Produce the tester handoff** with APK, setup steps, limitations, and backup reminder. See `docs/beta-release.md` and the built debug APK.

**Acceptance:** A fixed tester can install the APK directly, create local content with no account, use AI via the relay, and restore from a JSON backup. App-store publication is excluded.
