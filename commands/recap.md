---
description: Summarize what happened in the project since a given date. Produces a short lead on what's different now, backed by tables and lists covering completed work, state changes, backlog movement, and key decisions. Use when the user wants to catch up on project activity, review recent progress, or generate a status update for stakeholders. Trigger on phrases like "what happened since", "catch me up", "recap", "what did we do", "summary of recent work", "progress since", "status update since".
model: sonnet
allowed-tools: Read, Glob, Grep, Bash
---

Summarize what happened in this project since the date specified: $ARGUMENTS

If no date is provided, ask the user for one.

## Instructions

### 1. Parse the Date

Convert $ARGUMENTS to an absolute date (YYYY-MM-DD). Handle natural language like "last week", "March 1", "two weeks ago", "Monday". If the input is ambiguous or missing, ask the user.

Store the resolved date as `$SINCE`.

### 2. Gather Evidence

Collect changes from these sources. Read them in parallel where possible. Skip sources that don't exist.

#### a. Completed Plans

Read `plans/completed/INDEX.md`. Identify plans with date prefixes >= `$SINCE`. Read each matching plan file — focus on the **Objective**, **Outcome**, **Key Decisions**, and **Artifacts** sections. Leave autopilot cycle records (`*autopilot-cycle*`) to h.

#### b. Active Plans

Glob `plans/*.md` and skip `INDEX.md` — every other file directly under `plans/` is an active plan (`plans/INDEX.md` deliberately lists none of them), except an autopilot cycle record (`*autopilot-cycle*`), which h reads, and a run's own files, which are not plans either: `*_get-to-work-followup.md`, `*_get-to-work-summary.md`, `/ops:find-all`'s `YYYY-MM-DD_survey.md` and an agent's `*-agent-notes.md`. Note any that were created after `$SINCE` (check their date prefix or file modification context). These represent work that started but hasn't finished yet.

#### c. Git History

Run `git log --oneline --after=$SINCE` to see commits in the date range. This captures changes that might not have corresponding plans (quick fixes, direct updates, autonomous work).

#### d. State File Changes

Grep all files under `state/` for `_Last updated:` lines. Flag any with dates >= `$SINCE` — these represent reality that changed during the period.

#### e. New Artifacts

Scan `artifacts/` (and subfolders) for files with date prefixes >= `$SINCE`. These are deliverables produced during the period.

#### f. MEMORY.md Changes

Check git log for commits that touched MEMORY.md or `charter.md` since `$SINCE`. If any exist, note what Key Learnings or context was added, and which goals, audiences or non-goals changed.

#### g. Backlog Movement

Compare the current backlog state against git history to identify items that were added or removed since `$SINCE`. Use `git log --oneline --after=$SINCE -- backlog/` to approximate this.

#### h. Autopilot Cycles

If the repo's CLAUDE.md has an `## Autopilot` section, read autopilot's cycle records dated on or after `$SINCE`: `plans/YYYY-MM-DD_autopilot-cycle*.md` while the user has yet to decide what one offered, and in `plans/completed/` after. Note what autopilot built, landed or proposed in the period, in both repositories.

### 3. Assess Volume and Set Granularity

Count the total number of changes (completed plans + state updates + artifacts + significant commits). The output should scale with what actually happened — **never pad quiet periods with filler**. A busy period needs compression; a quiet period just needs less output.

- **Quiet period** (1-3 changes): A short, structured list. Might be 100-150 words total. That's fine.
- **Moderate period** (4-8 changes): Table of completed work plus brief lists for state changes and backlog. ~200-400 words.
- **Busy period** (9-15 changes): Table with thematic grouping. Expand only the 2-3 most significant items. ~400-600 words.
- **Very busy period** (16+ changes): Organize by theme/area. Summarize patterns ("5 competitor research tasks completed, covering X, Y, Z"). Call out only the most notable items individually. Cap at ~600 words.

### 4. Output

Open with a short prose lead, then give the detail in structured lists and tables. Skip any section with no content.

---

#### Header

```
# Recap: $SINCE to today
_<N> days | <change count> changes_
```

#### Lead

Two to four sentences of prose: what's different about the project now, what moved, and what stalled. This is the only prose in the recap — everything below it is structured.

#### Completed Work

The core section. Always use a table when there are 3+ items, a bullet list for 1-2.

**Table format (3+ items):**
```
| # | What | Artifacts | Impact |
|---|------|-----------|--------|
| 1 | <description> | <filenames> | <what it unlocked> |
```

**List format (1-2 items):**
```
- **<description>** — <impact> _(plan: <filename>)_
```

Prioritize by impact, not chronology. Group related work on adjacent rows.

#### State Changes (omit if none)

```
## State Changes
- **<state area>**: <what's different now> _(state/<file>.md)_
```

#### In Progress (omit if no active plans started in this period)

```
## In Progress
- **<plan name>** — <what remains>
```

#### Backlog Changes (omit if nothing notable)

```
## Backlog Changes
- Added: <item> _(backlog/<file>.md)_
- Removed: <item>
```

#### Autopilot (omit if no cycle record falls in the period)

```
## Autopilot
- Built or landed: <what> _(plans/completed/<date>_autopilot-cycle.md)_
- Proposed: <what>
```

#### Key Learnings (omit if neither MEMORY.md nor the charter changed)

```
## Key Learnings
- <insight>
- Goal changed: <what, and from what> _(charter.md)_
```

---

### Rules

- **Read-only.** Do not write or modify any files.
- **No padding.** If little happened, the recap is short. Never inflate quiet periods with extra detail or prose to fill space.
- **Lead in prose, detail in tables.** Two to four sentences on what's different about the project now — what moved, what stalled — then the structured sections. No narrative padding beyond the lead.
- **Prioritize by impact.** Lead with the most significant changes, not the most recent.
- **Reference sources.** Mention filenames so the user can dig deeper.
- **Skip empty sections.** Only include sections that have content.
- **No project introduction.** The user knows what the project is. Start with what happened.
- **Connect the dots.** When changes are related, make the connection clear — in the lead, in the impact column, or by grouping related work on adjacent rows.
