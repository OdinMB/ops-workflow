# ops

A [Claude Code](https://claude.com/claude-code) plugin for the stuff that isn't code.

Research, strategy, content, compliance: the ops plugin gives Claude a structured repo to manage all of it. State files track what exists. Backlog tracks what's next. References hold research. Artifacts hold deliverables. Claude plans work, executes it, and keeps everything organized. Best part: you can tell it /ops:get-to-work and walk away. It'll find tasks, prioritize, execute, commit, repeat. Come back to a summary of what got done.

For solo founders and indie hackers who use Claude for development and want the same workflow for everything else.

> **Note:** This is a Claude Code plugin. Use it in the Claude Code terminal, or in Claude Desktop with the **Code** mode enabled (not Cowork). The plugin's slash commands, skills, and agents all require Claude Code's runtime, and it ships no bridge to Cowork.

## Quick Example

You're launching an AI tutoring startup. The code is handled, but you also need to research competitors, write grant applications, draft marketing copy, and track legal compliance.

**Set up a project:**

```
> /ops:scaffold
```

Claude asks a few questions about your project, then creates a structured repo: a charter of who it's for and what you're aiming at, and folders for state, backlog, references, artifacts, and plans.

**Do some work:**

```
> /ops:handle research competitor pricing for AI tutoring tools
```

Claude plans the research, you approve, and it executes — searching the web, writing up findings in `references/`, updating `state/` with the competitive landscape, and adding opportunities to the `backlog/`.

**Step away and let Claude work through the backlog:**

```
> /ops:get-to-work
```

Claude autonomously finds work — scanning existing goals for gaps and looking outward for new opportunities — then prioritizes, executes, and commits after each task. When you return, it walks you through what it decided and what needs your input.

**See where things stand:**

```
> /ops:whats-next
```

A synthesized executive summary — what's been done, what's in progress, and a prioritized list of what to do next.

**Bring in outside information:**

```
> /ops:update we got accepted into the TechStars AI cohort, program starts April 15
```

Claude classifies the information, updates the relevant state and backlog files, and adjusts priorities accordingly. You can also drop files (PDFs, notes, screenshots) into the `.update/` folder and run `/ops:update` — Claude will process everything in the inbox.

**Keep the knowledge base clean:**

```
> /ops:tidy
```

Runs 9 consistency checks — stale dates, orphaned files, INDEX.md accuracy, WAITING markers — auto-fixes what it can, flags the rest.

## What the repo looks like after 1h of autonomous work

```
ai-tutoring-ops/
├── CLAUDE.md
├── MEMORY.md
├── charter.md                               # Goals, who it's for, non-goals
├── state/
│   ├── INDEX.md
│   ├── product.md                           # Current platform capabilities
│   ├── competitive-landscape.md             # Who's out there, how they price
│   └── accelerator.md                       # TechStars status and milestones
├── backlog/
│   ├── INDEX.md
│   ├── marketing.md                         # Outreach tasks, prioritized
│   ├── grants.md                            # Grant opportunities to pursue
│   └── partnerships.md                      # Integration and partnership leads
├── references/
│   ├── INDEX.md
│   ├── competitors/
│   │   ├── INDEX.md
│   │   └── pricing-analysis.md              # Detailed pricing comparison
│   ├── grants/
│   │   ├── INDEX.md
│   │   └── nsf-sbir-requirements.md         # Eligibility and deadlines
│   └── legal/
│       ├── INDEX.md
│       └── coppa-compliance.md              # Requirements for K-12 ed-tech
├── artifacts/
│   ├── INDEX.md
│   ├── grants/
│   │   └── 2026-03-01_nsf-sbir-application.md
│   └── marketing/
│       └── cold-outreach-template.md
├── plans/
│   ├── INDEX.md
│   └── completed/
│       ├── INDEX.md
│       ├── 2026-02-20_competitor-research.md
│       └── 2026-03-01_nsf-sbir-application.md
├── .update/
└── .tmp/
```

Every folder has an `INDEX.md` that provides a complete overview at its level of abstraction, with links to sub-files for deeper detail. `charter.md` is the one place the project's goals live, and every finder and ranking measures work against it.

Ops also works alongside Odin's autopilot, a private product-manager skill. Where a repo's `CLAUDE.md` has an `## Autopilot` section, autopilot works in this same layout and runs the project's unattended work, so `/ops:get-to-work` steps aside there. Ops sends product and code ideas to `backlog/ideas.md` for autopilot to route, files user feedback only anonymised, in `references/users/feedback.md`, and leaves autopilot's two files of its own, `state/autopilot.md` and `references/autopilot-policy.md`, alone.

## Decide

```
> /ops:decide
```

Walks what waits for your decision in this project, most urgent first: outgoing steps (an email, a form, a post, a directory submission, a pull request to a curated list, an answer in a thread) and the questions agents could not settle for you. Any ops command adds to it as part of its work, into `to-decide/`, instead of leaving you a file to copy-paste or a question buried in a follow-up file.

Nothing goes out until you approve its card. Approving sends nothing by itself: an email opens filled in Gmail and you press send, a form opens filled in a browser tab and you submit it, and only a pull request to a curated list or an issue in your own repository is opened for you. Each card shows the exact text and a hash of it, and only that text goes out. An answer to a question is written on the question and picked up by the next run that works on the matter. The first outgoing step creates the project's channels page (`to-decide/outbox/channels.md`), which says which channels the project uses and how far each may go, within a dated registry of what each platform and the law allow. Filling forms needs the playwright plugin; without it you get links or fields to copy.

## Installation

```bash
claude plugin marketplace add OdinMB/ops-workflow
claude plugin install ops@ops-workflow
```

The marketplace registers as `ops-workflow`, so the plugin's id is `ops@ops-workflow` — the key that `/ops:scaffold` writes into a new ops repo's `.claude/settings.json`.

## All Commands

### Interactive

| Command           | What It Does                                                                 |
| ----------------- | ---------------------------------------------------------------------------- |
| `/ops:handle`     | End-to-end workflow: plan → approve → execute. Use for all non-trivial work. |
| `/ops:decide`     | Walk what waits for your decision, most urgent first: outgoing steps and agents' questions. |
| `/ops:whats-next` | Executive summary with prioritized "what to do next".                        |
| `/ops:update`     | Ingest external information into the knowledge base.                         |
| `/ops:tidy`       | Run consistency checks on the knowledge structure. Auto-fixes what it can.   |
| `/ops:recap`      | Summarize what happened since a given date. Short lead, then the detail.     |
| `/ops:scaffold`   | Set up a new ops repo from scratch.                                          |

### Autonomous

| Command                | What It Does                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/ops:get-to-work`     | Fully autonomous loop: find work → prioritize → execute → repeat. Step away and come back to a follow-up review. |
| `/ops:batch-plan`      | Write multiple plans without interruption, up to three at a time.                                                |
| `/ops:batch-execute`   | Execute multiple approved plans sequentially without interruption.                                               |
| `/ops:batch-handle`    | Plan and then execute a batch of tasks in one run, with a single review at the end.                              |
| `/ops:review-followup` | Walk through decisions Claude made during autonomous runs.                                                       |

### Discovery

| Command           | What It Does                                                     |
| ----------------- | ---------------------------------------------------------------- |
| `/ops:find-tasks` | Scan the project through 7 lenses to surface new backlog items.  |
| `/ops:find-opps`  | Look beyond existing plans for new directions and opportunities. |
| `/ops:find-all`   | Run both finders in parallel and get briefed on what they found. |

## Safety

All autonomous commands enforce these rules:

- **No real-world actions** — never sends emails, submits forms, posts to social media, or calls external APIs. The one exception is yours: in `/ops:decide`, with you in the session, your approval of an outgoing step's card runs that exact content once, and even then an email is only a link you send and a form is only filled, never submitted. A plugin hook enforces the GitHub part: in an ops repo, a `gh` call that opens an issue or pull request or writes through `gh api` is refused in an unattended run (`CLAUDE_UNWATCHED`), in a subagent, and wherever it does not match a payload `/ops:decide` approved for that act in the last hour. The hook watches the Bash tool only: `gh` run through the PowerShell tool, where that tool is enabled, is not checked
- **Only listed deletions** — processed `.update/` inbox files, a batch's finished direct-tasks file, and the worktrees, branches and per-task notes files a run created and merged; every other intended deletion is recorded for your review
- **One writer per folder** — executors run one at a time by default; when `/ops:get-to-work` runs them in parallel, each gets its own nested worktree made from the run's branch. Parallel planners in `/ops:batch-plan` (at most three) each write only their own plan and notes file, and the session alone writes the follow-up file
- **Explicit-path commits** — each commit names its paths, so a run never sweeps someone else's half-finished work into its commit
- **No remote push** — only local branches and commits, except a commit touching only `to-decide/` on the repo's default branch, which is pushed so its items wait for you wherever you open the repo; nothing in it goes out or changes the project's work before you answer. Where your own rules forbid that push, a watched session asks once and an unattended run leaves it local
- **Goals stay yours** — a run never changes `charter.md`; a goal that looks wrong comes to you as a question
- **Transparent decisions** — when uncertain, records its reasoning for you to review

## License

MIT

---

<details>
<summary>Technical Details</summary>

### Architecture

Commands (listed above) are orchestrators built from composable skills (`ops:plan`, `ops:execute`, `prioritize`, etc.); some of those skills are typed as commands themselves (`/ops:update`, `/ops:decide`, `/ops:find-tasks`, `/ops:find-opps`), while `prioritize` and `work-autonomously` are internal helpers hidden from the `/` menu. `/ops:tidy`, `/ops:find-all`, `/ops:scaffold`, `/ops:get-to-work` and the batch commands run only when you type them. Autonomous commands delegate to **agents** — isolated sub-processes that run a skill, write outputs to files, and return only a concise summary to keep the orchestrator's context clean.

### The get-to-work Loop

```
[Cycle 1]
  task-finder agent → scan 7 lenses → add backlog items
      ↓ (escalate if low yield)
  opps-finder agent → find new directions → add backlog items
      ↓
  prioritize → select up to 3 feasible tasks worth doing
      ↓
  executor agents → execute each task, update state, commit
      ↓
[Cycle 2, 3, ...] until stopping conditions met
      ↓
  /ops:review-followup → walk through decisions with user
```

### Permissions and Autonomous Execution

The autonomous commands (`/ops:get-to-work`, `/ops:batch-execute`) run for extended periods without user intervention. How their tool calls get approved depends on the permission mode, so name the mode when you start an unattended run rather than relying on whatever your settings default to:

- **Auto mode** — a classifier judges each action, so a run rarely stops for a prompt and needs no long allow list. Headless: `CLAUDE_UNWATCHED=1 claude -p --permission-mode auto "/ops:get-to-work"` (`CLAUDE_UNWATCHED=1` marks the session as one nobody is watching, for hooks that hold unattended runs to stricter rules; it does nothing where no hook reads it. No effort variable: each agent keeps its own effort). A headless run stops its background work 10 minutes after its last turn and still exits 0, so a long workflow can be lost silently: set `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` (milliseconds; `0` waits indefinitely) in the `env` of your settings, and treat a run whose stderr contains `Background tasks still running` as failed.
- **Default or `dontAsk` mode** — only what your allow list covers runs without asking; in `dontAsk`, everything else is refused.

**If the process keeps pausing for permission prompts, it's not truly autonomous.** Outside auto mode, configure your `settings.json` (globally at `~/.claude/settings.json` or per-project at `.claude/settings.json`) with `allow` lists covering:

- File operations: `Bash(ls *)`, `Bash(mv *)`, `Bash(rm ".tmp/*")`
- Git commands (commits name their paths: `git add -- <paths>`, then `git commit -m "…" -- <paths>`): `Bash(git add *)`, `Bash(git status *)`, `Bash(git log *)`, `Bash(git diff *)`, `Bash(git branch *)`, `Bash(git commit *)`
- Web access: `WebSearch`, `WebFetch`
- Skill invocation: `Skill(execute)`, etc.
- The to-decide script: the `decide` skill approves `node "<its folder>/scripts/decide.mjs" …` itself while it runs (its `allowed-tools`). For the agents that preload it, and for later turns of a session, add `Bash(node "<plugin folder>/skills/decide/scripts/decide.mjs" *)`, quotes included, with the plugin's folder written out in full (`claude plugin list` shows it), so the rule's only star is the trailing one

Outside auto mode, pushing a to-decide commit prompts unless your allow list covers it; a refused prompt leaves the commit waiting for the next push.

See Claude Code's [permissions documentation](https://docs.anthropic.com/en/docs/claude-code/security) for details.

### Contributing to the Plugin

Work on a clone of your own, and point the marketplace at it as a local directory. Claude Code reads a plugin from a local-directory marketplace in place, never from its cache, so an edit to the clone takes effect at the next session start or `/reload-plugins`, with no push, version bump, or `/plugin update`.

In `~/.claude/settings.json`, declare the marketplace under the same name with a `directory` source:

```json
"extraKnownMarketplaces": {
  "ops-workflow": {
    "source": { "source": "directory", "path": "/absolute/path/to/ops-workflow" },
    "autoUpdate": false
  }
}
```

Then run `claude plugin marketplace add /absolute/path/to/ops-workflow` once. The name comes from `.claude-plugin/marketplace.json`, so it must stay `ops-workflow` for the plugin to keep its `ops@ops-workflow` id; installed plugins and every project's `enabledPlugins` entry survive the switch. Don't use `claude plugin marketplace remove` for it: that uninstalls the plugin and strips its `enabledPlugins` entries. `claude plugin list` shows `Read from: <your path>` once it took.

The plugin's code is the to-decide script and the outbox guard hook (`hooks/`), both zero-dependency Node; after changing either, or the registry, run their tests from the repo's root: `node --test "skills/decide/scripts/*.test.mjs" "hooks/*.test.mjs"`.

The plugin's design decisions are recorded in [`.context/decisions.md`](.context/decisions.md), one file per decision in `.context/decisions/`.

</details>
