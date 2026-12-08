---
name: team-collaboration-workflow
description: Main-only Git collaboration for this small team. Everyone works directly on `main`, each member owns their assigned modules, and stable, verified changes are committed and pushed in small batches. Applies automatically to tasks that create, modify, or delete project files, and can be invoked explicitly as `$team-collaboration-workflow`. Before changing code, confirm the branch is `main`, check the working tree, fetch, and compare local `main` with `origin/main`; sync only with `git pull --ff-only` when the tree is clean and local is only behind; respect module ownership and communicate before touching shared files; verify locally after development; commit and push only after explicit user approval, re-fetching before pushing.
---

# Team Collaboration Workflow

## Purpose

Protect a shared, small-team repository using a Main-only workflow: everyone develops on `main`, owns their modules, and lands stable work in small batches without overwriting each other.

## Team Model

- Main-only: all three members work directly on `main`; feature branches and pull requests are not required for daily work.
- Independent modules: each member owns their assigned modules and should not change other members' code without agreement.
- Shared files: before modifying a shared file (for example `App.tsx`, global CSS, routing, the AI client, or `package.json`), explain why and flag the impact, and ask the user to coordinate with the relevant member.
- Small-batch commits: commit and push after each relatively independent feature or related batch of changes, not after every file. Keep commit messages accurate.
- Avoid two members editing the same file at once; if that risk appears, stop and report.

## When This Skill Activates

- Automatic: any task that will create, modify, or delete project files.
- Explicit: when the user invokes `$team-collaboration-workflow`, or asks for Git coordination such as a safe sync, commit, or push.
- Read-only inspection or reporting that changes nothing follows the same discipline but takes no mutating steps.

## Pre-flight Checks

Before any file-modifying task:

1. Confirm the current branch is `main`.
2. Run `git status` to check staged, unstaged, and untracked files.
3. Run `git fetch origin`.
4. Check ahead / behind / diverged for `main` vs `origin/main`, for example with `git rev-list --left-right --count main...origin/main` or `git status -sb`.
5. Check whether the files this task touches already contain uncommitted changes from other members.

## Sync Policy

- Run `git pull --ff-only` only when the working tree is completely clean and local `main` is only behind `origin/main` (fast-forward, no divergence).
- If staged, unstaged, or untracked files exist, do not stash, delete, or overwrite them.
- If the remote has new commits but the working tree is not clean, stop automatic sync and report.
- If local and remote have diverged, do not merge, rebase, or reset on your own.
- Never break another member's work just to sync the remote.
- Untracked files unrelated to the current task are not permission to delete anything: report them, and decide whether to sync based on whether the current task actually needs it.

## File Boundaries During Development

- Inspect related components, files, and dependencies before editing.
- Prefer files in the module assigned to the current task.
- Reuse existing components; do not refactor other modules unnecessarily.
- When modifying a shared file, state the reason and potential impact.
- Do not modify, overwrite, or delete another member's uncommitted work.
- Do not checkout or switch branches, and do not merge, rebase, cherry-pick, reset, clean, or force push without explicit user instruction.
- If there is a risk of two members editing the same file, stop the related change and report.

## After Development: Verification

- Check `git diff` and `git status`.
- List exactly which files were added, modified, and deleted.
- Run the relevant build, lint, typecheck, tests, or other appropriate checks for this change.
- If a check cannot be run, say why.
- Do not describe a test as passed if it was not run.
- Distinguish Implemented, Verified, Partially verified, Not verified, and Failed.

## Commit and Push (Gated)

Commit and push require explicit user approval. After approval:

1. Run `git status` and `git fetch origin` again.
2. Check local `main` vs `origin/main`.
3. Stage only the files the user approved; do not include other members' changes.
4. Review the staged diff and confirm the scope is correct.
5. Commit with an accurate message.
6. Run `git fetch origin` again after committing.
7. If `origin/main` gained new commits during the commit, stop the push and report; never force push.
8. If the remote is unchanged and the push is safe, push to `main`.
9. After pushing, confirm local `main` and `origin/main` are in sync.

Never commit or push without explicit approval.

## Iteration Logging

During actual implementation, code modification, debugging, refactoring, and code testing, explicitly invoke `$development-iteration-logger`.

- The Logger identifies the current member from the Git author email against `docs/development-log/members.json` and writes only into that member's individual directory with independent numbering.
- Pure documentation maintenance, Git-only operations, and simple consultations do not require an iteration log.
- If the Logger cannot match the member identity, it stops log creation; this must not interrupt unrelated safe read-only inspection.
- Do not duplicate the Logger's identity matching, numbering, or log-creation rules here; `$development-iteration-logger` is the authoritative source for those behaviors.

## Explicit vs Automatic Invocation

- Automatic: the skill loads when a task will modify project files.
- Explicit `$team-collaboration-workflow`: use it for coordination-only help (safe sync, commit, or push) even when no file is modified yet.

## Reporting

Always report: current branch, working-tree state, fetch/compare result, exactly what will change, what was verified, and whether the remote changed before push.
