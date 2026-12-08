# AGENTS.md

Project-level instructions for coding agents working in this repository.

## Team model

- This is a small three-person team that develops directly on `main`; feature branches and pull requests are not required for day-to-day work.
- Each member owns their assigned modules and should not modify other members' code without agreement.
- Before modifying a shared file, raise it with the user so the relevant member can be consulted.

## Before modifying project files

- Follow `$team-collaboration-workflow` for every task that creates, modifies, or deletes project files.
- Confirm the branch is `main`, then check `git status` and `git fetch origin` to compare local and remote state.
- Do not commit or push without the user's explicit approval.

## Development iteration logs

- Explicitly invoke `$development-iteration-logger` for qualifying development work: implementing features, modifying application code, debugging, fixing bugs, refactoring, and testing or verifying code changes.
- Documentation-only work, Git-only operations, and simple consultations do not require an iteration log.
- The Logger identifies each member by the Git author email in `docs/development-log/members.json` and writes only to that member's own directory.
- Never write to another member's log directory.

## After development

- Run relevant local verification and report the results to the user before proposing a commit or push.

## Boundaries

- Do not overwrite, clean, or integrate teammates' changes without authorization.
