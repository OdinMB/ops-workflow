# Outbox items: filling them, and the project's outbox files

The outbox kind's settings and records live in `to-decide/outbox/`, created with the project's first outbox item. The user edits them like any other file, also from GitHub's web editor.

## Fill and flag

- **Every field is filled,** guesses included: a category, a tagline, tags, "how did you hear about us". `guessed` names each field you guessed, so the card shows it.
- **The user's own details.** A form that asks for the user's name or email gets the channels page's `Owner:`; the no-identifier rule concerns other people. An email body ends with the page's `Sign-off:`, because a body passed in Gmail's link replaces the user's signature. Until `Owner:` and `Sign-off:` are filled, list those fields under `left`.
- **Left for the user,** named in `left` and never filled: legal checkboxes (terms, consent, newsletter or marketing opt-ins), payment, passwords, and creating an account (`account`, `login`, `payment` where the form has no field for it).
- **Email** goes only to an address the target publishes for submissions. `to` names the page that publishes it (`resolve at card: <URL>`); the walk reads the address from that page and passes it to the script, which never writes it down.
- **Disclosure.** The registry row's `disclosure` column says which fixed line `## Text` must carry: `involvement` ("I built this.") where self-promotion must be declared, `ai` ("Drafted with AI help.") where the platform labels AI-assisted text, else none. No AI label where no platform asks: every text is approved by the user, who holds editorial responsibility for it.

## The channels page, `channels.md`

The project's outbox settings: which registry channels it uses, how far each may go, and a few key lines. The script reads its table and key lines, so their shapes are fixed:

```markdown
# Outbox channels

Site: https://project.example
Own repos: owner/project, owner/project-data
Numbers repo: owner/project
Voice file: path/to/voice.md
Audience: charter.md
Owner: <the user's name and email, for forms that ask>
Sign-off: <how emails end>
Gmail account: 0

| channel | lane | notes |
|---|---|---|
| github-curated-list | one-tap | |
| directory-form | handoff | |
| hn-show | research | only for real milestones |
```

- `channel` is a registry channel id; `lane` is the lane it may use, at or below the registry's ceiling (the lower of the two wins); `notes` is free text.
- `Own repos:` lists the repositories issues and releases may target, and any item on a channel whose template writes into `{repo}` (`registry.md`). `Numbers repo:` is the repository whose GitHub traffic the walk snapshots. `Voice file:` is the writing-voice file drafts follow. `Audience:` points at the charter or the personas. `Gmail account:` is the account's index in Gmail's URL (`/mail/u/<n>/`), 0 when empty.

**First use.** Seed the table with the registry channels that fit the project's goals (`charter.md`, else `MEMORY.md`) and audience, each at its registry ceiling. Take `Owner:` and `Sign-off:` from what the repo says about its owner (`CLAUDE.md`, `MEMORY.md`, `charter.md`, the README), never from git's user, which on a cloud machine is not the user. `Gmail account: 0`; the other key lines from the repo, or empty. Create an empty `ledger.md` (an empty `Last walk:` line, the header row below and an empty `## Notes`) and an empty `numbers.md`. Your summary tells the user once to look the channels page over.

## The ledger, `ledger.md`

Contacts, outcomes and waiting-fors in one table, newest first, one row per decided outbox item (none for `withdrawn`), updated in place, below a `Last walk:` line that every walk sets to its date at its close:

```markdown
Last walk: 2026-11-23

| date | target | channel | act | utm_source | state | outcome | chase date | public link | item |
|---|---|---|---|---|---|---|---|---|---|
| 2026-11-23 | example-org/awesome-rss-feeds | github-curated-list | github-pr | 2026-11-23_awesome-rss-feeds | executed | WAITING (reply from example-org/awesome-rss-feeds, since 2026-11-23) | 2026-11-30 | https://github.com/example-org/awesome-rss-feeds/pull/12 | 2026-11-23_awesome-rss-feeds |

## Notes

- 2026-11-23: Reached teachers through 3 communities and 2 education directories; individual teachers can't be contacted cold.
```

- **state:** `executed` (a one-tap act ran), `handed-over` (the user got the link or the filled tab), `posted` (the user confirmed a handover), `not-done` (the user answered Skipped), `dropped`, `expired`.
- **outcome:** empty, or ops' marker `WAITING (reply from <target>, since YYYY-MM-DD)` where `reply-expected: yes`, later replaced by `replied`, `no-reply` or `removed`. Because it is the existing marker, `/ops:whats-next` lists it; `/ops:tidy` leaves it to the walk.
- **chase date:** set with the marker, 7 days after the act unless instructed.
- **Transitions:** Approve → `executed` (one-tap) or `handed-over`; a one-tap act with `reply-expected: yes` gets the marker and chase date at once. "Posted" (or a pasted link, which goes in `public link`) → `posted`, plus the marker and chase date where a reply is expected; "Skipped" → `not-done`; Drop → `dropped`; an item past `expires` → `expired`.
- **Dedup** counts every row but `expired` and `not-done`: a target held there, or by another open item, is not proposed again.
- **`## Notes`** keeps the one-line notes of a legitimate version done in place of what an instruction asked for; the walk's first card shows those added since the last walk.
- **`Last walk:`** is what "since the last walk" measures from, for outbox items (their `created`) and for `## Notes`; empty means no walk yet, so everything counts as new.

## Numbers, `numbers.md`

Dated snapshots, aggregates only: GitHub traffic (views, clones, referrers, popular paths) and stars of the `Numbers repo:`, any analytics numbers the user types in, and one `Walk YYYY-MM-DD: stars <n>, views <n>` line per walk that takes a snapshot. The walk takes one only where `Numbers repo:` is set and some ledger row links to that repository. GitHub keeps referrer data for 14 days, so a walk at least every 14 days keeps the history complete; a longer gap only leaves a hole in optional data.

## HALT

If `to-decide/outbox/HALT` exists, nothing goes out: no agent adds an outbox item (the step stays a `Step left for you:` line in its summary), `act` refuses, and `card` prints a "Paused: nothing can be sent" card with no link. The walk offers such items only Not now and Drop, and removing HALT on the user's answer. Questions are unaffected. The user can create or delete it from GitHub's web editor.

## Pointers, never people

Targets are keyed by organisation, list, repository, thread or channel URL, never by a person. Dedup is by pointer only: no session can search the user's mailbox, so the outbox never originates email to a person, and a reply to someone who wrote first happens only when the user raises it in a walk, as a block to copy into their mail client's Reply, with nothing about the person written down. The gap this leaves: someone reached both by email and on a thread, or through a one-person blog's contact page, can be contacted twice unnoticed.
