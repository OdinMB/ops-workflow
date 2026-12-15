---
description: Consistency check for non-code repos with INDEX.md hierarchy. Verifies INDEX.md accuracy, MEMORY.md references, orphaned files, stale dates, and WAITING markers.
model: sonnet
disable-model-invocation: true
allowed-tools: Read, Edit, Write, Glob, Grep, Bash(ls *), Bash(rm *), Bash(mv *)
---

# Ops Housekeeping

Scan this project's knowledge structure for inconsistencies and staleness, fix everything that can be fixed automatically, then brief the user on the little that's left for them to decide.

## Pre-check: Process .update/ Inbox

Before running consistency checks, process any pending files in `.update/`. Spawn the updater (`subagent_type: "ops:updater"`) to handle this in an isolated context. Pass it a follow-up file path at `.tmp/housekeeping-update-followup.md`.

If `.update/` is empty or doesn't exist, skip this step.

Wait for the updater agent to finish before proceeding — the consistency checks should run against the freshly-updated knowledge base.

## Phase 1: Scan

If the repo's CLAUDE.md has an `## Autopilot` section, autopilot's files are checked like any others, with three limits:

- `state/autopilot.md` and `references/autopilot-policy.md` are autopilot's own: fix their `INDEX.md` entries, but never split, move, rename, rewrite or delete them.
- Never move or rename a file or folder autopilot finds by path: those the section names, and `backlog/ideas.md`, `backlog/code.md`, `references/discards.md`, `references/decisions.md`, `references/users/` and `state/harness.md`.
- An autopilot cycle record (`plans/*autopilot-cycle*`, with the folder of variant screenshots beside it, which needs no `INDEX.md`) stays where autopilot put it; autopilot moves it to `plans/completed/` once the user has decided what it offered.

An `autopilot/` folder left from before autopilot moved into this layout waits for autopilot to migrate it: leave it out of every check and fix.

`to-decide/`, the queue of what waits for the user's decision (`ops:decide`), is indexed through its own `INDEX.md`, whose fixed text never lists items: the files in `to-decide/items/` and `to-decide/archive/` are exempt from checks 1, 3 and 9. Never move, split, rename or archive `items/`, `archive/`, `outbox/ledger.md` or `outbox/HALT`, or anything in them.

### 1. INDEX.md Accuracy

For every folder that contains an `INDEX.md`:

1. Read the `INDEX.md`.
2. List the actual files and subfolders in that directory.
3. Flag:
   - **Missing entries**: files/subfolders that exist but aren't listed in `INDEX.md`
   - **Stale entries**: entries in `INDEX.md` that reference files/subfolders that no longer exist
   - **Outdated summaries**: entries whose one-line description doesn't match the file's actual content (spot-check the 3 largest files per folder)

### 2. MEMORY.md References

1. Read `MEMORY.md`.
2. Check every file path or folder reference it mentions — verify they exist.
3. Check that `state/` file summaries in MEMORY.md roughly match the actual file content.
4. Flag references to deleted or renamed files.

### 3. Orphaned Files

Find `.md` files that aren't listed in any `INDEX.md`. Exclude:
- `MEMORY.md`, `charter.md`, `CLAUDE.md`, `README.md` (root-level files)
- Files in `.claude/`, `.context/`, `.plans/`, `.tmp/` directories
- Files in `plans/` (active plans aren't indexed)

### 4. Stale Dates

Check `_Last updated:_` lines in `state/` and `backlog/` files. Flag any that are older than 60 days — they may need review.

### 5. WAITING Markers

Grep for `WAITING (` across all files except `to-decide/outbox/ledger.md`, whose waiting-fors the walk of the to-decide queue lists from their 7-day chase date and alone updates. For each match:
- Extract who/what is being waited on and the since-date
- Flag any that are older than 30 days — they may need follow-up

Also grep for `ASKED (decide ` across all files. For each marker, read `to-decide/archive/<id>.md`, else `to-decide/items/<id>.md`, and flag it when the item is answered or dropped (an answer no run has applied yet) or exists in neither folder. Flag only: applying an answer is the work's own.

### 6. Stale Backlog Items

Check `backlog/` files for items that appear to be completed — e.g., they describe work whose output already exists in `references/`, `artifacts/`, `state/`, or `plans/completed/`. Completed items should be deleted from the backlog (done items aren't backlog), so flag them for removal. Also flag items marked "done" or "completed" inline — they should be deleted, not marked.

### 7. Backlog Priority Order

Backlog items within each file should be ordered by priority (highest first). Check each `backlog/` file for obvious priority violations — e.g., low-effort hygiene tasks listed above high-impact strategic items, or items that clearly don't flow from most to least important. Flag files where the ordering looks off.

### 8. Plans Hygiene

1. Check `plans/` for files that look completed (filled Outcome section, all checkboxes checked, or `Status: completed`) but haven't been moved to `plans/completed/`. A run's own files are not plans and are left out: `*_get-to-work-followup.md`, `*_get-to-work-summary.md`, `/ops:find-all`'s `YYYY-MM-DD_survey.md` and an agent's `*-agent-notes.md`.
2. Check `plans/completed/` for files missing date prefixes.

### 9. Subfolder Candidates

Flag any folder with 5+ `.md` files that don't have subfolders — it may be time to organize.

### Working Record

As you scan, keep findings as a checklist grouped by check type. This is your own working record: it carries you through the fix phase and tells you what's left over for the user. It is **not** the briefing — never read it out.

```markdown
# Housekeeping Record
_Generated: <today's date>_

## INDEX.md Issues
- [ ] `references/marketing/INDEX.md` — missing entry for `seo-strategy.md`
- [ ] `state/INDEX.md` — stale entry for `partnerships.md` (file deleted)

## MEMORY.md Issues
- [ ] Reference to `state/funding.md` — file doesn't exist (renamed to `state/grants.md`?)

## Orphaned Files
- [ ] `references/legal/gdpr-notes.md` — not in any INDEX.md

## Stale Documents
- [ ] `state/audience.md` — last updated 2025-12-03 (100+ days ago)

## Stale WAITING Markers
- [ ] `backlog/growth.md:15` — WAITING (Nieman Lab reply, since 2026-01-10) — 63 days

## Unapplied Answers
- [ ] `plans/newsletter.md:12` — ASKED (decide 2026-03-02_first-issue-audience) — answered "Teachers", not yet applied

## Stale Backlog Items
- [ ] `backlog/growth.md:8` — "Research podcast directories" — output exists at `references/podcasting/directories.md`, delete from backlog

## Backlog Priority Order
- [ ] `backlog/growth.md` — low-effort hygiene items ranked above strategic opportunities

## Plans Hygiene
- [ ] `plans/social-media-setup.md` — looks completed but not moved

## Subfolder Candidates
- [ ] `references/marketing/` — 7 files, consider organizing
```

If a section has no findings, omit it.

## Phase 2: Fix

With the record in hand, fix every issue you can. Specifically:

| Issue type | Action |
|---|---|
| Missing INDEX.md entry | Add the entry with an accurate one-line summary |
| Stale INDEX.md entry (file deleted) | Remove the entry |
| Outdated INDEX.md summary | Update the summary to match actual content |
| MEMORY.md references deleted file | Remove or update the reference |
| Orphaned file | Add it to the appropriate INDEX.md |
| Stale backlog item (work already done) | Delete the item from the backlog file |
| Backlog item marked "done"/"completed" | Delete it |
| Completed plan not moved | Move to `plans/completed/` with date prefix; where it carries an `ASKED (decide ` marker, leave it and flag it instead, since `/ops:execute`'s archive step moves the marker first |
| Completed plan in `plans/completed/` missing date prefix | Rename to add date prefix |
| Folder that has outgrown flat organization | Decide the subfolder split yourself, move the files, and update the affected `INDEX.md` files. This is your call — never ask the user how to organize a folder |

Do **not** auto-fix:
- Stale dates (flag only — the content may still be accurate)
- Stale WAITING markers (flag only — needs the user's judgement)
- `ASKED (decide ` markers (flag only — the work that continues applies the answer)
- Backlog priority order (flag only — needs the user's judgement)

After fixing, update the record: change `[ ]` to `[x]` for each fixed item and append a brief note of what was done.

## Phase 3: Brief the User

The record is not the briefing. Say in one line what you brought back into line — the kinds of drift you corrected, plus the fact that you reorganized a folder if you did. No file-by-file walkthrough, no issue count, no count of files scanned.

Then bring only what needs the user's judgement, a short paragraph each, framed so they can decide it without opening anything:

- **A state file whose facts may have moved** — what it currently claims, what decision is resting on that claim, and what changes if the claim is out of date.
- **A WAITING marker old enough that the answer probably isn't coming** — who it's on and how long it's been, and what the project can't settle until it resolves. Offer chase it, drop it and proceed on a stated assumption, or keep waiting, and say which you'd pick.
- **An answer waiting to be applied** — the matter the marker sits beside, what the user answered, and that the next run working on that file applies it; or, for a marker whose item is gone, that the question can no longer be found. Offer to apply it now through `/ops:handle`, or leave it to the next run.
- **A backlog file whose order no longer matches what matters** — what's sitting at the top, what's below it that now looks more consequential, and what it costs to leave the order alone.

End each with your recommendation and the one thing you need: a question about priority, intended direction, or acceptable cost. Use **AskUserQuestion** where the choice is closed-form. If nothing needs their judgement, say so in a sentence and stop.

## Rules

- **Be specific in the record.** Always note the exact filename and what's wrong — that's what makes the fix phase possible. In the briefing, name a file only when the file itself is what the user is deciding about.
- **Don't over-flag.** Minor wording differences between an INDEX.md summary and a file's content are fine. Only flag when the summary is clearly wrong or misleading.
