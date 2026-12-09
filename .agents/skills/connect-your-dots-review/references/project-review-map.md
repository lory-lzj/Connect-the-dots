# Connect Your Dots review map

## Acceptance sources

- In `PRD.md`, read the version/update paragraph and only the relevant feature or acceptance section. For the 1.1 navigation and interaction update, cross-check `docs/superpowers/plans/2026-11-30-notes-navigation.md` and the matching entry in `releases/README.md`. For changes to the fermentation notification, use the 1.1.1 release entry and PRD §10.2.
- In the 1.1.x baseline the main tabs are 灵感 / 笔记 / 计划 / 我的, and 笔记 contains 笔记 / 发酵 / 主题. Confirming a custom or historical label assigns the idea to that group. Canceling does not write. The 1.1.1 success toast only shows “已加入发酵” and dismisses after two seconds. If a later accepted change exists, use that change's criteria.
- Treat older mentions of topic favorites, AI access-code checks, and an AI service settings entry as historical unless the target explicitly restores them. For the relay, cross-check the PRD's current configuration section and `services/ai-relay/README.md`. If authoritative requirements conflict and the conflict cannot be resolved, report the ambiguity and its effect on the verdict.

## Where to look

| Flow | Evidence to trace |
| --- | --- |
| Navigation, draft entry, notifications | `apps/mobile/src/app/App.tsx`, `components/BottomNavigation.tsx`, `components/FermentationToast.tsx`, `styles.css`, and sibling tests. Draft cards from each relevant source should open the saved editable draft. |
| Fermentation | `features/fermentation/FermentationLabelDialog.tsx`, `fermentationService.ts`, and `features/inspiration/__tests__/inspiration.test.tsx`. Check confirmation versus cancel, exact group/label, repeated adds, original idea retention, and draft source references when generation changes. |
| Plan and AI | `features/plan`, `features/ai`, `services/ai-relay`, and `packages/contracts`. Check consent before automatic requests, retry/deduplication and retention of local inputs, manual publish progress, and request/response compatibility where affected. |
| Backup and persistence | `data/db.ts`, `data/migrations`, `data/backup`, `features/data`, and `packages/contracts/src/backup.ts`. Check non-mutating preview, cancel/invalid import preservation, full restore and source links, legacy schema compatibility, and native file/share behavior where affected. |

Feature paths in the table are relative to `apps/mobile/src` unless an explicit workspace path is shown.

## Verification entry points

Run from the project root with the Node.js and pnpm versions declared in `package.json`. With the 1.1.1 lockfile, prefer Node 24 for suites that import `node:sqlite`. If Node 22 and Vite fail together at test import with “Cannot bundle built-in module”, retry under Node 24 and report any remaining setup failure separately. A focused example for the 1.1.1 fermentation flow:

```sh
pnpm --filter @connect/mobile test src/components/__tests__/FermentationToast.test.tsx src/features/inspiration/__tests__/inspiration.test.tsx
```

Use `pnpm test:mobile`, `pnpm test:relay`, or `pnpm test` when the touched behavior warrants broader coverage. React component and App tests run in jsdom. Relevant repository tests use temporary SQLite databases through Node. Android-only behavior needs its own device or emulator check. A connection health check does not prove that real generation works.
