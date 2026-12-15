---
description: Create a batch of ops plans continuously without user input, storing any user questions in a .md file to be processed with the user afterwards.
disable-model-invocation: true
---

# Task

You will be going on a plan writing spree for non-code work. I will provide a list of tasks or ideas. Write an ops plan for each of these items without interruptions.

Follow the `ops:work-autonomously` skill throughout.

# Guidelines

- Create a follow-up file per the `ops:work-autonomously` skill.
- At the start of the batch, pick a short slug-style **batch prefix** that names the theme of this batch (e.g. `music`, `q2-launch`, `donor-outreach`). Use the user's framing if they offered one; otherwise derive it from the tasks. Keep it lowercase, hyphenated, and brief.
- Filenames of plans should reference the goal of the plan, with today's date and the batch+order prefix: `<batch>-<NN>-YYYY-MM-DD-<slug>.md` (e.g. `music-01-2026-04-19-launch-brief.md`). The batch prefix keeps multiple concurrent ordered batches in `plans/` from stepping on each other.
- Planners may run in parallel, at most three at once, as **Planning** below says.
- **Scope check**: Plans must never include implementing changes in app codebases. This workflow produces content, research, specs, and briefs — not code. If the repo's CLAUDE.md has an `## Autopilot` section, a plan for code or product work also ends with an entry in `backlog/ideas.md` linking its spec, so autopilot routes it to a repository and weighs it against the charter.

# Triage

Before planning, classify each task as **trivial** or **needs-plan**:

- **Trivial** — a single obvious deliverable with no open questions: a small content edit, a one-paragraph note, updating a single field in a tracker, pasting known information into a document, a short email draft. No research required, no structural decisions, no stakeholder calls to resolve.
- **Needs-plan** — everything else: multi-step work, research, content requiring judgment, anything with open questions a planner could usefully surface.

When in doubt, treat it as needs-plan.

Trivial tasks skip the planner entirely and go into a single `plans/<batch>-direct-tasks.md` file as numbered entries. Non-trivial tasks get planned as usual. **Use the same numeric prefix sequence for both** so execution order across the whole batch is preserved. With batch prefix `music`:

- Task 1 (trivial) → entry `01.` in `plans/music-direct-tasks.md`
- Task 2 (needs-plan) → `plans/music-02-YYYY-MM-DD-<slug>.md`
- Task 3 (trivial) → entry `03.` in `plans/music-direct-tasks.md`
- Task 4 (needs-plan) → `plans/music-04-YYYY-MM-DD-<slug>.md`

`<batch>-direct-tasks.md` format:

```markdown
# Direct Tasks (music)

01. <task description — one or two sentences, enough for an executor agent to act on>
03. <task description>
```

If no trivial tasks are present, don't create the file.

# Planning

For each **needs-plan** task, spawn a planner with `subagent_type: "ops:planner"` and this prompt, giving it a notes file of its own in place of the shared follow-up file:

```
Task description: <the task or idea to plan>
Follow-up file path: plans/<batch>-<NN>-agent-notes.md
Plan file path: plans/<batch>-<NN>-YYYY-MM-DD-<slug>.md
Other planners run beside you: write only new question items, and put a question that matches an open item in your notes file instead of adding to that item.
```

Planners share this folder, so each writes only its own plan file, its own notes file and new question items of its own; no planner writes the follow-up file or any shared file. Before spawning the first planner, create `to-decide/` with its first-use files where it is missing (`ops:decide`, "Adding an item", step 2), so no two planners race to create them; and tell each planner in its prompt that a question matching an open item goes in its notes file rather than into that item, for you to add once it returns. Create each notes file before spawning its planner, with the follow-up file's section headings. Run planners for tasks that don't directly relate to each other in parallel, **at most three at once**; start the next as one returns. Run a planner whose task builds on another task's plan after that plan exists.

After each planner returns, review its summary, then fold its notes file into the follow-up file, section by section, and delete the notes file (`ops:work-autonomously` allows that deletion). Only this session writes the follow-up file.

Once all planners have returned, load `ops:decide` with the Skill tool and do its "Adding an item" step 5 for the question items they wrote (their `Decide items:` lines): one commit touching only `to-decide/`, landed as that skill's "Landing to-decide items" says for the branch this session is on. Nothing else of this batch is committed.

# Review

Once all plans are written, walk the follow-up file with the user through `/ops:review-followup`, which records each resolution in its plan and then deletes the file.

Then offer to go through what's to decide (`ops:decide`). For each question it answers, apply the answer to its plan and remove the plan's `ASKED` marker, as `/ops:review-followup` does for follow-up answers.
