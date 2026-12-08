# Development Log

This directory holds the project's development iteration records, with one isolated directory per team member.

## Purpose

The development log keeps a reliable, evidence-based history of who implemented what, how it was verified, and what remains incomplete. It supports project evaluation, handoff, and maintenance.

## Members and directories

| Member | GitHub username | Log directory |
| --- | --- | --- |
| PANGXiuyan | PANGXiuyan | `pang-xiuyan/` |
| lory-lzj | lory-lzj | `lory-lzj/` |
| Kylie-REN | Kylie-REN | `kylie-ren/` |

The authoritative mapping lives in `members.json`.

## Independent numbering

Each member's iteration numbering is independent and starts at `001`:

- `docs/development-log/pang-xiuyan/iteration-001.md`
- `docs/development-log/lory-lzj/iteration-001.md`
- `docs/development-log/kylie-ren/iteration-001.md`

A member directory is created only when that member performs their first qualifying development iteration. Do not create empty directories or empty logs just to initialize the structure.

## Identity and ownership

- Identification uses the repository Git author email (`git config --get user.email`, falling back to the global value) matched case-insensitively against `members.json`.
- The GitHub username is team metadata only; it is not inferred from the authenticated GitHub account.
- Logs are written only into the identified member's own directory. Never edit, overwrite, move, or delete another member's logs.
- If the email is missing, unmatched, or ambiguous, log creation stops and the user is asked to verify their identity; nothing is written.

## What requires a log

Required for real development work:

- Implementing new features
- Modifying application code
- Debugging code
- Fixing bugs
- Refactoring code
- Testing or verifying code changes

Not required for:

- Pure documentation maintenance
- Git-only operations
- Simple questions or consultations
- Reading or inspecting code without making development changes

## Log format

Use the template defined in the Development Iteration Logger Skill, including Overview, Problem and Objective, Prompt and Agent Approach, Code Changes, Verification, Outcome, Problems and Limitations, Feedback and Revisions, Git Record, and Reflection and Next Steps.

Verification is evidence-based: distinguish Implemented, Verified, Partially verified, Not verified, and Failed, and never claim a build, test, manual check, screenshot, or user feedback occurred unless it actually did.

## Legacy logs

`iteration-001.md` at the root of this directory predates per-member directories. It is preserved in place and is not moved, renamed, or reassigned. New logs go under each member's own directory.
