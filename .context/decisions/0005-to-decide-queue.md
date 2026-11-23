---
id: ADR-0005
title: Each ops repo keeps one to-decide/ queue for the owner's decisions; any agent adds to it, and he walks it by priority
status: accepted
date: 2026-11-23
deciders: ["claude-code (AI)", "Odin Mühlenbein"]
context-repo: OdinMB/ops-workflow
themes: [personal-data, ai-risk]
---

# ADR-0005 · Each ops repo keeps one to-decide/ queue for the owner's decisions; any agent adds to it, and he walks it by priority

## Context

Work in an ops repo ended in steps and questions only the owner could settle. Outgoing steps (posting, submitting, emailing) became a file to copy-paste or a backlog item; he found it again, opened the drafts, found the target and pasted into each platform, and nothing recorded whether he did it or what came of it. Questions an agent could not settle landed under "User Input Needed" in a follow-up file, in a run's summary or in a plan's assumptions, and waited until he happened to run `/ops:review-followup`. Both were one part of larger work, and both were found again by hand.

The plan (`2026-11-22_outbox.md`, in the repo's `.plans/`) records the owner's direction from three rounds on 2026-11-22 and 2026-11-23, relayed to the planning agent by a workflow: an ops capability, no separate repository, every project's data in its own -pm repo, no mail connector and no GTD dependency, no producer skill and no schedule of its own; then "general shape, one kind": one queue per project of everything needing his decision, cleared by priority, with outgoing steps as one kind. The exploration it rests on is `~/.claude/DOCS/2026-11-22_non-coding-autonomy-exploration.md`, with research on platform policies and German law read on 2026-11-22. The ops agents already recorded questions under "User Input Needed", proceeded on their best assumption, and preloaded skills through their frontmatter; ADR-0004 had them write nothing that identifies a person when autopilot calls them.

## Decision

One ops skill, `decide`, has two uses: adding an item, which any agent does as one step of its work, and going through what's to decide, the owner's review, with cards ordered by due date, what they block and how quick they are. Items live in each ops repo's `to-decide/`, one file per item in `items/`, decided ones in `archive/`, in one format the kinds share (`kind`, `title`, `created`, `expires`, `blocks`, `effort`, `recommendation`, `state`, plus each kind's own keys). At launch there are two kinds. An **outbox** item is an outgoing step, every field filled, checked by a zero-dependency Node script against a dated channel registry in the plugin and the project's channels page. A **question** is a decision only the owner can make, with 2–4 options and a recommendation; its answer is recorded on the item and found again through an `ASKED (decide <id>, since …)` marker where the work continues, and the next agent that meets the marker applies it under its own rules. The walk only shows cards and collects answers: each kind executes by its own rules, and no answer lands code. A commit touching only `to-decide/` is pushed to the default branch by any run, watched or not, where the user's own rules allow that push; where they forbid it, a watched session asks once and an unwatched run leaves it local. Nothing in it goes out or changes the project's work before his answer. There is no producer skill and no schedule entry point. The details settled within this decision:

- `SKILL.md` holds the adding rules and landing; the walk, the item format, the outbox's rules and the registry live under `references/`, so the executor and planner, which preload the skill through their `skills:` frontmatter whatever their caller, carry only what they need. They find the script through the preloaded skill's base-directory line, with the plugin's `installed_plugins.json` entry as fallback, and carry a guard that falls back to today's routes when the skill did not load. Under autopilot the executor writes outbox items only; the updater keeps its follow-up route.
- A Controversial Decision becomes a question only where reversing it would change what the project does, promises or says; calls about how the work was done stay in the follow-up file.
- Ordering is the script's: tiers due (within 48 hours, or a question past its date), blocking, quick (30 seconds or less, never a discussion), rest, both thresholds overridable; the walk asks quick cards four to a question call. Not now leaves an item unchanged; questions never lapse, an overdue one comes first.
- A subagent writes and checks items in its own folder; whoever commits does the housekeeping, the dedup re-check and the landing. A run on a branch of its own commits its items apart, task by task, and `/ops:review-followup` cherry-picks them onto the default branch first, with no decision asked, then offers the walk. Items whose work is left out at a run's closing decision, or of an autopilot batch, are archived as `withdrawn`, with no ledger row, so the target stays open.
- A question's `from` records where it was asked; markers are found by their text, and `/ops:execute` moves an open marker out of a plan it archives into a backlog entry.
- One `to-decide/` folder with an `INDEX.md` whose fixed text never lists items, so parallel writers never race on it; `/ops:tidy` exempts it and flags unapplied answers; `/ops:whats-next` counts items and lists unapplied answers with Grep alone.
- The outbox kind: the channels page seeded at the registry's ceilings, with `Owner:` and `Sign-off:` from the repo's own text, never git's user; fill and flag with `guessed` and `left` and a fixed list of legal and payment fields never filled; HALT stops outbox additions and acts only; the ledger's waiting-fors use ops' `WAITING (` marker; outbox `expires` is required, 72 hours for thread answers and 30 days otherwise by default; a registry row checked more than 183 days ago caps its channel at research; email links fall back to a copy block above 1,800 characters.
- ADR-0004's line that the planner and executor write nothing that identifies a person now holds for every to-decide item, whatever the caller: the script refuses an email address in an item's frontmatter, and targets are pointers to organisations, lists, repositories, threads or channels.
- Later kinds (autopilot's ship question, a run's closing decision, autopilot's "Needs you", the updater's questions) join only under a decision of their own that states their authorisation.

## Consequences

Outgoing steps and questions now wait in one place per project, ordered for him, and an answer reaches the work through its marker on whatever branch the work is on. The plugin carries its first code, a script with its own tests, and a registry whose rows go stale: someone has to re-read each row's source within 183 days or its channel drops to research. Every executor may now write a question, so parallel worktrees in `/ops:get-to-work` can create the queue's first-use files twice and merge them, and a duplicate target across parallel tasks is caught only when he sees "also queued" on a card. The push exception widens what unattended runs may push, which the user's own rules can still forbid; a run whose push is refused leaves items local until the next push, and a headless run nobody returns to keeps its items on its branch, where a thread answer can lapse unseen. Answers depend on a later run meeting the marker: an answer can sit unapplied until `/ops:tidy` or `/ops:whats-next` lists it. Revisit when a further kind is proposed, when the marker-based routing leaves answers unapplied in practice, or when the walk's weekly cost exceeds about ten minutes.

## Alternatives considered

- **Outbox only, questions later** — the owner chose the general shape on 2026-11-23.
- **Migrating autopilot's "Needs you" and the closing decisions of runs at launch** — each has its own authorisation, so each joins under a decision of its own.
- **The walk writing answers into the source file** — a commit outside `to-decide/`, and the source may sit on a run's branch the walk cannot reach; the `ASKED` marker replaces it.
- **Ordering by the model at each walk** — unstable between walks and untestable.
- **A producer skill with its own finding pipeline, caps and schedule entry point** — dropped by the owner on 2026-11-23: adding items is part of every agent's normal work.
- **Holding autopilot's items on its batch branch until the batch yes** — a second approval for what the card already approves.
- **A separate outbox repository, or a per-repo switch** — superseded by the owner's build-form decision, and nothing goes out unasked, so no switch is needed.
- **Files spread over `state/`, `backlog/` and `artifacts/`** — several tidy exemptions, and no "touches only `to-decide/`" check git can make.
- **A queue on `autopilot/outbox-*` branches** — a merge before every walk, and a prefix autopilot reserves.
- **Links and hashes built by the model, or with shell tools** — no length fallback, no lane check, not on every machine; **JSON items** — foreign to an ops repo read in GitHub's editor.
