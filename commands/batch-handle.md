---
description: Plan and execute a batch of ops tasks continuously without user input. Combines /ops:batch-plan and /ops:batch-execute for end-to-end autonomous handling of many items in a row. Never for code changes.
disable-model-invocation: true
---

# Task

You will be going on a plan-and-execute spree for non-code work. I will provide a list of tasks or ideas. For each one, write an ops plan and then execute it — without interruptions.

Follow the `ops:work-autonomously` skill throughout.

**Scope check**: This workflow produces content, research, specs, and briefs — not code. Never include app codebase changes in plans or execution. Where the repo's CLAUDE.md has an `## Autopilot` section, code or product work also becomes an entry in `backlog/ideas.md`, as `/ops:batch-plan` says.

# Process

This command composes the two existing batch commands. Run them in sequence using a **single shared follow-up file** so questions and decisions from both phases land in the same place for review.

## 1. Planning phase

Follow `/ops:batch-plan` to produce ordered plan files in `plans/` using a shared batch prefix (e.g. `music-01-YYYY-MM-DD-<slug>.md`, `music-02-…`, …). Create the follow-up file at the start of this phase — reuse it for the execution phase instead of creating a second one. Planners write to notes files of their own, at most three at once, and you fold each into the follow-up file when its planner returns, as `/ops:batch-plan` says; no planner writes the follow-up file.

Skip `/ops:batch-plan`'s own review step: do NOT run `/ops:review-followup` between phases, and do NOT delete the follow-up file. The user reviews everything once at the end.

## 2. Execution phase

Follow `/ops:batch-execute` against the plans just written, passing the same follow-up file. Execute plans in the order their prefixes indicate.

Skip `/ops:batch-execute`'s final `/ops:review-followup` step as well — you'll run it once at the very end.

## 3. Review

Once all plans are executed, run `/ops:review-followup` on the shared follow-up file. After all items are resolved, confirm with the user to merge the branch back into the main branch, then perform the merge.

# Why compose instead of duplicate

`/ops:batch-plan` and `/ops:batch-execute` already encode the details of each phase (planner/executor sub-agents, commit discipline, insight persistence, follow-up conventions). This command exists only to chain them with a shared follow-up file and a single review at the end — don't restate their instructions here.
