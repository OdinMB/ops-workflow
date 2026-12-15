# The to-decide item, its card, and the folder

`scripts/decide.mjs` checks everything below that it can; what it cannot check (the plain words, the no-identifier rule in the sections) is the writer's to get right.

## The folder

Each ops repo has one `to-decide/` at its root, created on first use:

- `items/<YYYY-MM-DD>_<slug>.md`: one file per open item, every kind.
- `archive/`: decided items (answered, executed, handed over, dropped, expired, withdrawn), kept so the approved text and the user's answers stay auditable.
- `INDEX.md`, with exactly the text below. It never lists items, so adding an item never edits it, and two writers who create it on first use write the same file.
- `outbox/`, created with the first outbox item, as `outbox.md` says.

```markdown
# To decide

What waits for the user's decision in this project, one file per item. The `ops:decide` skill adds items as part of the work and walks them with the user (`/ops:decide`); this index never lists them.

- `items/`: open items, one per file, named `YYYY-MM-DD_<slug>.md`. Two kinds: `outbox` (an outgoing step, sent only once the user approves its card) and `question` (a decision only the user can make).
- `archive/`: decided items, kept so the approved text and the answers stay auditable.
- `outbox/`: the outgoing steps' settings and records: `channels.md` (which channels this project uses, and how far each may go), `ledger.md` (what went out and what came of it), `numbers.md` (traffic snapshots) and, while sending is paused, `HALT`.
```

`/ops:tidy` reads the folder through this `INDEX.md` and never moves, splits or archives what is in it.

## An item

Markdown with a flat frontmatter and sections. The file name's stem is the item's `id`: `YYYY-MM-DD_<slug>`, the slug in `a-z`, `0-9` and `-`, unique across `items/` and `archive/`. For an outbox item it is also the `utm_source` of its link.

**The frontmatter** is one `key: value` per line between `---` lines: no quotes, no lists, nothing that continues on a second line, no line longer than 2000 characters, and no key the item's kind does not have. An empty value is written `key:`. Times are UTC, written `2026-11-23T09:30Z`. No email address anywhere in it.

**Common keys, every kind:**

| key | value |
|---|---|
| `id` | the file name's stem |
| `kind` | `outbox` or `question` |
| `title` | the card's heading, in plain words |
| `created` | when it was written (UTC) |
| `expires` | when an outbox item lapses (required), or when a question should be decided by (optional) |
| `blocks` | one line: what waits on this answer; empty when nothing does |
| `effort` | rough seconds the user needs to decide, a positive whole number |
| `recommendation` | one line: what the agent advises, and why; for a question it names one of the options |
| `state` | `open`; on decision, the kind's end state (below) |

**Common sections:** `## What` (one or two plain lines: what this is) and `## Why` (what is at stake). Neither is ever sent. A section runs to the next `## ` heading, so a text that needs a heading of its own uses `###`.

### Outbox keys and sections

| key | value |
|---|---|
| `channel` | a channel id from the registry, also on the project's channels page |
| `lane` | `research`, `handoff` or `one-tap` (`registry.md`) |
| `act` | `github-issue`, `github-pr`, `github-release`, `email`, `form`, `link`, or `none` for research |
| `target` | where the act goes, and what dedup keys on: `owner/name` for the three GitHub acts (a curated list's repository for `github-pr`), otherwise the https URL of the form, thread, submission page or publishing page. Compared with the host lowercased and a trailing slash dropped |
| `to` | only for `email`, and never an address: `resolve at card: <URL of the page that publishes the submission address>` |
| `link` | the project URL the item promotes, or empty |
| `reply-expected` | `yes` or `no` |
| `goal` | one line: what the step is for, in the charter's terms |
| `guessed` | comma-separated: fields filled by a guess (`subject`, `text`, or a `## Form` field's name) |
| `left` | comma-separated: empty `## Form` fields left for the user, or the words `account`, `login`, `payment` |
| `reader` | optional: a reader check's one-line verdict, where the caller ran one |
| `approved`, `approved-sha256` | written by `act` on approval, never by hand |

Sections: `## Subject` (an email's subject, a post's or pull request's title; required for `email` and the GitHub acts), `## Text` (the exact outgoing text, a pull request's body included, with the registry row's disclosure line where it asks for one; for `act: none`, the facts and checklist the user writes from), and `## Form` (`field: value` lines, split at the first `: `, so a value may hold colons and URLs; required for `form`).

- **`{link}`.** Where the project link goes, in `## Subject`, `## Text` or a `## Form` value, write the placeholder `{link}`, never the URL: the script puts the link there as it goes out, tracked where the registry row allows, and the hash covers the result. `link` set with no `{link}` anywhere, or `{link}` with `link` empty, is refused, except that a research item's `link` goes into the registry row's template instead.
- **A curated-list pull request** (`github-pr`) carries its change as three `## Form` fields: `path:` (the list file), `after:` (the exact existing line the entry goes below) and `entry:` (the one line added). As form fields, the hash covers them.
- **Never filled by an agent:** a `## Form` field whose name contains, in any case, `terms`, `consent`, `privacy`, `newsletter`, `marketing`, `password`, `payment` or `card` stays empty and is named in `left`.

### Question keys and sections

| key | value |
|---|---|
| `from` | the repo-relative path of the file where the question was asked (a backlog file, a plan, a state file), shown on the card as "Asked in" |
| `discuss` | `yes` where a pick will not do and the decision needs a conversation, else `no` |
| `answered`, `answer` | written by the walk: when (UTC) and the chosen option's label or the user's words |

Sections: `## Options` (2–4 lines, each `- **<label>**: buys …; costs …`), `## Question` (the one question, in plain words) and, after a longer answer or a discussion, `## Answer`. The recommendation names one of the labels; the card shows that option first, marked as recommended.

### End states

| kind | end states |
|---|---|
| outbox | `executed` (a one-tap act ran), `handed-over` (the user got the link or the filled tab), `dropped`, `expired`, `withdrawn` |
| question | `answered`, `dropped` (the user said it needs no decision; the work keeps the recommendation), `withdrawn` |

**`withdrawn`**: the work the item belonged to was dropped before the user decided (a piece left out at a run's closing decision, an autopilot item that failed review or that the user left out of the batch). It is archived with no ledger row, so an outbox target can be proposed again.

### Two examples

```markdown
---
id: 2026-11-23_awesome-rss-feeds
kind: outbox
title: Add the project to awesome-rss-feeds
created: 2026-11-23T09:30Z
expires: 2026-12-23T09:30Z
blocks:
effort: 25
recommendation: Approve: the list takes news readers and asks makers to say so.
state: open
channel: github-curated-list
lane: one-tap
act: github-pr
target: example-org/awesome-rss-feeds
to:
link: https://project.example
reply-expected: yes
goal: Readers who already use feeds find the project
guessed: entry
left:
---

## What

One line added to a curated list of RSS readers.

## Why

People browse this list to choose a reader; one entry keeps sending them for years.

## Subject

Add Project Example

## Text

Adds one entry to the Readers section. I built this.

## Form

path: README.md
after: - [Other Reader](https://other.example) - Reads feeds.
entry: - [Project Example]({link}) - Calm daily news from public feeds.
```

```markdown
---
id: 2026-11-23_first-issue-audience
kind: question
title: Who is the first newsletter issue for?
created: 2026-11-23T09:30Z
expires: 2026-11-30T09:30Z
blocks: the newsletter draft in plans/newsletter.md
effort: 20
recommendation: Teachers, because they asked for it first and the first issue sets the voice.
state: open
from: plans/newsletter.md
discuss: no
---

## What

The audience the first issue speaks to.

## Why

Its voice carries into every later issue.

## Options

- **Teachers**: buys a clear voice and a group that asked; costs readers who are not teachers
- **Everyone**: buys reach; costs a voice that fits nobody in particular

## Question

Who should the first issue speak to?
```

## The card

`decide.mjs card` builds every card, so all cards read the same. Every kind: the title, **What this is** (`## What`), **Why** (`## Why`), **Waiting on this** (`blocks`, when set), then the kind's part, then **I recommend** (`recommendation`).

- **Outbox:** **If you approve**, one sentence for the act (`email`: a Gmail window opens with everything filled in, you press send; `form`: a browser tab opens with the form filled in, you check it and press submit; `link`: a page opens with the post filled in, you press post; `github-issue`, `github-pr`: I open the issue or pull request in the repository for you; `github-release`: a GitHub page opens with the release filled in, you publish it; `none`: nothing is sent, you get the facts and a checklist and the words are yours). Then where it goes, the exact content with the link in place, the links to open, what to copy by hand where no link carries it, `Guessed:` and `Left for you:` where set, the last contact with the same target, any other open item for that target ("Also queued"), the reader's line where there is one, and last `sha256: <hash>`.
- **Question:** "Asked in", **Your options** (each with what it buys and costs, the recommended one first), **The question**, "Needs a conversation" where `discuss: yes`, and "Overdue" once `expires` has passed.

No card label uses the words lane, record, ledger, utm, pointer or handoff. An outbox card under HALT is a "Paused: nothing can be sent" card with no link and no hash.

## The ASKED marker

The agent that writes a question puts `ASKED (decide <id>, since YYYY-MM-DD)` in the file named by `from`, right after the matter it concerns, as ops places `WAITING (`. Agents find a marker by its text, `ASKED (decide <id>`, never through `from`, since the marker may move (below).

**Any agent whose work meets a marker** reads `to-decide/archive/<id>.md`, else `to-decide/items/<id>.md`:

- **answered or dropped:** apply the answer (for `dropped`, keep the recommendation) as part of your work, under your own rules, and remove the marker;
- **still open:** go on with the recommendation where `blocks` is empty, and wait where it is not;
- **in neither folder:** leave the marker and say so in your summary.

The walk writes only inside `to-decide/`, and the marker rides whatever branch the work is on, so the answer reaches the work wherever it continues.

**A marker never stays in an archived plan.** A plan moved to `plans/completed/` is never read again. Before archiving a plan, `/ops:execute` handles each marker in it: an answered one was applied as part of the work and is removed; an open one moves into the backlog file the plan's work belongs to, as one entry `Revisit <matter> once to-decide item <id> is answered; went ahead with <recommendation>`, followed by the marker.

## No identifiers

Never write anything that identifies a person other than the user into an item, in any key or section: no names, email addresses, handles or profile links. Keep pointers to projects, organisations, repositories, threads or channels. The script refuses an email address in the frontmatter; the sections are the writer's and the reviewer's to keep clean, since a form legitimately carries the user's own details from the channels page's `Owner:`.
