---
name: team-collaboration-workflow
description: Keep shared Git collaboration safe in this project. Applies automatically to tasks that create, modify, or delete project files, and can be invoked explicitly as `$team-collaboration-workflow`. Before changing code, check the working tree, fetch the remote, and compare branch state; pull only with `git pull --ff-only` when the tree is clean and local is only behind; stop and report on local changes, divergence, or anomalies. After development, verify and report locally; commit and push only after explicit user approval, re-fetching immediately before push, and never overwrite or clean up teammates' work.
---

# Team Collaboration Workflow

## Purpose

Protect a shared repository from accidental conflicts and overwrites. Every change must be traceable, verified locally, and committed or pushed only with explicit user approval.

## When This Skill Activates

- Automatic: any task that will create, modify, or delete project files (source, docs, config, dependencies, and similar).
- Explicit: when the user invokes `$team-collaboration-workflow`, or asks for Git coordination such as a safe commit, push, pull, or pre-merge check.
- Read-only inspection or reporting that changes nothing follows the same inspection discipline but takes no mutating steps.

## Mandatory Rules

1. Before development, inspect the working tree, fetch the remote, and compare branch state.
2. Pull only with `git pull --ff-only`, and only when the working tree is completely clean (no staged, unstaged, or untracked files) and the local branch is only behind the remote (fast-forward, no divergence).
3. Stop and report when there are local modifications, diverged branches, or any abnormal state.
4. After development, run relevant local verification and report the results.
5. Commit and push only after explicit user approval.
6. Fetch and check the remote before commit, and fetch again immediately before push; if new remote commits appeared, stop and report.
7. Never overwrite, clean, or integrate teammates' changes without authorization.

## Workflow

### Before changing files

1. Run `git status` and `git status --short` to check staged, unstaged, and untracked files.
2. Run `git fetch origin` to refresh remote references.
3. Compare branch state with `git rev-list --left-right --count HEAD...origin/<branch>` or `git status -sb`.
4. Proceed only when the working tree is completely clean (no staged, unstaged, or untracked files) and there is no divergence.

### Pull policy

Run `git pull --ff-only` only when both hold:

- The working tree is completely clean: no staged changes, no unstaged changes, and no untracked files or directories.
- The local branch is strictly behind and fast-forwardable to the remote (left count `0`, right count `> 0`).

If any untracked file or directory exists, stop and report. Do not clean the working tree with stash, delete, overwrite, or any other action; wait for the user. Do not merge, rebase, or resolve conflicts on your own.

### During development

- Do not checkout or switch branches, merge, rebase, cherry-pick, reset, clean, or force push without explicit user instruction.
- Preserve other people's changes and untracked directories; never delete or overwrite them.

### After development

- Run relevant local checks (build, lint, tests, or equivalent) and report what was actually verified versus merely implemented.

### Commit and push (gated)

- Do not commit or push without explicit user approval.
- Before commit: run `git fetch origin` and check the remote state; stop and report if the remote has advanced.
- After commit and immediately before push: run `git fetch origin` again. If new remote commits appeared since the pre-commit check, stop the push and report.
- Do not auto-merge, rebase, or cherry-pick to resolve a moved remote; wait for the user.
- Stage only the files the user approved, commit with the agreed message, then push to the tracking branch. Never force push.

## Explicit vs Automatic Invocation

- Automatic: the skill loads when a task will modify project files.
- Explicit `$team-collaboration-workflow`: use it when the user directly asks for coordination-only help (safe commit, push, pull, or pre-merge audit), even if no file is modified yet.

## Reporting

Always report: current branch, working-tree state, fetch/compare result, exactly what will change, what was verified, and whether the remote changed before push.
