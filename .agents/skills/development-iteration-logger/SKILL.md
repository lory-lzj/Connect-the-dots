
---
name: development-iteration-logger
description: Records and organizes software development iterations per team member. Before writing a log, identify the current member from the Git author email against docs/development-log/members.json, then write only into that member's own directory with independent iteration numbering. Use this skill for actual development work (implementing, modifying, debugging, fixing, refactoring, or testing code), not for documentation-only, Git-only, or consultation tasks.
---

# Development Iteration Logger

## 1. Purpose

This skill helps maintain a reliable and traceable development history throughout the project.

For every meaningful development iteration, document:

- What problem or requirement was addressed.
- What the user asked the coding agent to do.
- What approach the agent took.
- Which files were actually changed.
- What tests or verification steps were actually performed.
- What worked, what failed, and what remains unresolved.
- What should happen next.

The goal is to make development decisions transparent, reproducible, and useful for project evaluation and future maintenance.

## 2. Core Principles

### 2.1 Evidence before claims

Never claim that a feature works merely because code was written.

Distinguish clearly between:

- Implemented: code changes have been made.
- Verified: the relevant behavior or result has been tested.
- Partially verified: only some aspects have been tested.
- Not verified: no relevant test has been performed.
- Failed: verification was attempted but did not pass.

Never fabricate test results, screenshots, user feedback, commit hashes, or implementation details.

### 2.2 Preserve the actual development process

Record meaningful decisions, including:

- Changes in implementation approach.
- Problems encountered.
- Bugs and their causes, when known.
- Revisions made after testing.
- Decisions to postpone or reject an implementation.

Do not rewrite the development history to make the process appear smoother than it actually was.

### 2.3 Respect the existing project

Before documenting changes:

- Inspect the relevant project files.
- Check the existing documentation structure.
- Reuse existing conventions where possible.
- Do not overwrite existing logs.
- Do not modify unrelated files just to create documentation.

### 2.4 Human approval

The coding agent may prepare iteration records, but it must not:

- Commit or push changes without explicit user authorization.
- Claim that a Git operation succeeded without checking its result.
- Invent user feedback or decisions.
- Mark unfinished work as completed.

## 3. When to Use This Skill

Required for qualifying development work:

- Implementing new features.
- Modifying application code.
- Debugging code.
- Fixing bugs.
- Refactoring code.
- Testing or verifying code changes.

Do not create an iteration log for:

- Pure documentation maintenance.
- Git-only operations.
- Simple questions or consultations.
- Reading or inspecting code without making development changes.

Do not interpret ordinary documentation edits or Git operations as qualifying code-development iterations. For very small related changes, group them into one iteration; do not create a record for every trivial action.

## 4. Member Identification and Log Ownership

### 4.1 Automatic member identification

Before creating a log:

1. Read `docs/development-log/members.json`.
2. Get the repository Git author email with `git config --get user.email`.
3. Match it against `members[].git_email` case-insensitively after trimming whitespace.
4. If no repository-local value exists, use `git config --global --get user.email`.
5. Precedence: repository-local email first, then global email.

Rules:

- Do not change Git configuration.
- Do not use the authenticated GitHub account as the identity source.
- Do not infer identity from display name, OS username, folder name, or assumptions.
- Do not silently fall back to another member, and do not select a member from a previous conversation or log.

If the email is missing, unmatched, or ambiguous, stop before creating a log, report the current Git email and the problem, and ask the user to verify their Git identity or update the mapping. Never write into another member's directory. If `members.json` is missing or invalid JSON, stop and report.

### 4.2 Independent iteration numbering

After identifying the member:

1. Inspect only that member's log directory.
2. Find the highest existing iteration number for that member.
3. Assign the next number formatted as three digits (`iteration-001.md`, `iteration-002.md`, and so on).
4. Start at `001` if the member has no previous logs.

Do not derive numbering from another member's logs.

### 4.3 File safety and ownership

- Only create or update logs inside the identified member's directory.
- Never overwrite an existing iteration log.
- If the next expected filename already exists, inspect numbering again and choose the next unused number.
- Never edit another member's log, and never move or delete existing logs.
- Do not create temporary shared logs at the root of `docs/development-log/`.
- If the identity is uncertain, stop.

### 4.4 Git record accuracy

- A log may be created before a Git commit exists; record `Not yet committed` or `Pending`.
- Never invent commit hashes.
- If the iteration is committed later and the log can be safely updated as part of the same member's work, record the actual verified hash.
- If no commit is made, keep the pending/not-committed status.
- Do not perform Git operations solely to complete a log.

## 5. Iteration Workflow

### Stage A: Before implementation

Identify and record:

1. Iteration number.
2. Date.
3. Task name.
4. Problem or requirement.
5. Expected outcome.
6. Relevant files or modules.
7. User-provided prompt or a faithful summary of it.

Inspect the current implementation before proposing changes.

### Stage B: During implementation

Record the important development decisions:

1. Implementation approach.
2. Main technical decisions.
3. Files created, modified, or deleted.
4. Important code changes.
5. Problems encountered.
6. Any changes to the original plan.

Do not record speculative file changes as completed changes.

### Stage C: After implementation

Inspect the actual changes using Git diff or equivalent file comparisons when available.

Run relevant checks when appropriate, such as:

- Build.
- Lint.
- Type checking.
- Unit tests.
- Integration tests.
- Manual UI or functional verification.

Record the exact commands or verification methods when available.

For each check, report:

- What was tested.
- Whether it passed or failed.
- Any relevant output.
- What remains untested.

Never state that the application was manually tested unless it actually was.

### Stage D: Documentation

Create or update the iteration record after reviewing the available evidence.

Use the existing documentation conventions if the project already has them.

By default, use:

`docs/development-log/<member-log-directory>/iteration-XXX.md`

Replace `<member-log-directory>` with the identified member's `log_directory` from `members.json`, and `XXX` with that member's next sequential three-digit iteration number.

Before creating a new record:

- Check only that member's existing log directory.
- Identify the next available number for that member.
- Avoid overwriting existing records.
- Do not create empty logs or empty member directories.

## 6. Iteration Record Template

Use the following structure for each iteration:

# Iteration XXX — [Task Name]

## 1. Overview

- Date:
- Status:
- Development area:
- Related feature/module:

## 2. Problem and Objective

### Problem

Describe the issue or requirement that motivated this iteration.

### Objective

Describe the intended outcome.

## 3. Prompt and Agent Approach

### User Prompt

Preserve the original prompt when available. Otherwise, provide a clearly labeled summary.

### Agent Approach

Describe the implementation strategy and important decisions.

## 4. Code Changes

| File | Change Type | Description |
|---|---|---|
| | Added / Modified / Deleted | |

Only include changes supported by actual file comparisons or other reliable evidence.

## 5. Verification

| Check | Result | Evidence |
|---|---|---|
| Build | Not run / Passed / Failed | |
| Lint | Not run / Passed / Failed | |
| Tests | Not run / Passed / Failed | |
| Manual verification | Not run / Passed / Failed / Partial | |

Include relevant details and error messages.

## 6. Outcome

- What was implemented?
- What was successfully verified?
- What remains incomplete?

## 7. Problems and Limitations

Document bugs, unexpected behavior, technical limitations, and unresolved issues.

## 8. Feedback and Revisions

Record actual feedback and the corresponding changes.

If no feedback has been received, state: "No external feedback received yet."

## 9. Git Record

- Branch:
- Commit hash:
- Commit message:
- Push status:

Only fill in information that has been verified.

## 10. Reflection and Next Steps

### What worked?

### What could be improved?

### Next iteration

## 7. Documentation Quality

All records should:

- Be concise but sufficiently detailed.
- Use clear technical language.
- Distinguish facts from interpretations.
- Preserve important technical decisions.
- Avoid exaggerated claims.
- Be understandable to someone who did not participate in the development.

Use English for the formal development records unless the user requests another language.

The user may communicate with the coding agent in Chinese. Preserve the meaning of the original instructions when translating them into the development record.

## 8. Final Reporting

When the user asks for an iteration summary or project development report:

1. Review the existing iteration records.
2. Identify the development timeline.
3. Summarize major features and revisions.
4. Highlight actual verification evidence.
5. Identify unresolved problems.
6. Connect user feedback with corresponding changes when evidence exists.

Do not treat the iteration records as proof that every feature is complete.

The final report must accurately reflect the actual development history.
