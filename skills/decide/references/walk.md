# Going through what's to decide

The user's review of one project's queue, in a session they are watching, in that project's ops repo. `<script>` below is `node "<folder>/scripts/decide.mjs"`, `<folder>` being this skill's folder as `SKILL.md` gives it ("Where the files are"), quotes included so the skill's `allowed-tools` matches. Speak in plain words throughout: the user decides at the level of what goes out and what the project does, never of files or keys.

## 1. Gate

- **Only watched.** Do nothing if the environment variable `CLAUDE_UNWATCHED` is set to anything, if you are a subagent, or if a schedule or loop fed the prompt: say in one line that the walk needs the user, and stop.
- **The default branch.** If the clone is not on its default branch (a parked run's branch, say), switch to it with a clean tree and switch back at the close; with uncommitted changes, stop and say why. Where the branch it was on holds commits that touch only `to-decide/` and are not on the default branch yet, say so and offer landing them from that branch first (`SKILL.md`, "Landing to-decide items"); for a run's branch, `/ops:review-followup` does that as its first step anyway.
- **Pull**, then run `<script> list to-decide`. If `to-decide/` is missing, say that nothing waits for the user here yet, and stop.
- **Expired outbox items**, which `list` names under `expired`: move each to `archive/` with `state: expired` and a ledger row `expired`.

## 2. Numbers

Only where the channels page's `Numbers repo:` is set **and** some row of `outbox/ledger.md` has a link or target in that repository: write today's snapshot to `outbox/numbers.md` (stars from the public API; traffic through `gh api repos/<numbers repo>/traffic/views`, `…/traffic/clones`, `…/traffic/popular/referrers` and `…/traffic/popular/paths`, or a line `traffic not read: <why>`) and the line `Walk YYYY-MM-DD: stars <n>, views <n>`. Otherwise skip this step without a word: most projects link a website, whose visits the user reads in their analytics.

## 3. Card 0, the summary

In plain sentences, from `list`'s counts: how many items wait, by kind ("6 to decide: 4 outgoing steps, 2 questions"), which are due or overdue, which block other work, and how many are quick. If `to-decide/outbox/HALT` exists, say first that nothing can be sent while it is there, and that outgoing steps can only wait, be dropped, or come back once HALT is removed.

Then, where `to-decide/outbox/` exists:

- outbox items created since the last walk (the ledger's `Last walk:` line; empty means everything is new), and the ledger's `## Notes` added since then (things done in a legitimate form instead of what was asked);
- what waits for a reply, and which waiting-fors are past their chase date. For one that points at something public (an issue, a pull request, a thread), read its public state and offer: replied, no reply, removed, or chase again in 7 days;
- where step 2 ran, what changed in stars and GitHub visits since the last `Walk` line, with a note when that line is more than 14 days old;
- the `utm_source` values to filter by in the user's analytics for the last 14 days (Other: type in what you saw, which goes to `numbers.md`);
- one question per ledger row still `handed-over`: "Did you post it?" with **Posted**, **Not yet**, **Skipped**, and Other to paste the link. Posted (or a link, which goes in the `public link` cell) sets `posted`, plus the `WAITING (` marker and chase date where `reply-expected`; Not yet asks again next walk; Skipped sets `not-done`.

## 4. Cards, in `list`'s order

Run `<script> card to-decide/items/<id>.md` for each item and print its output verbatim. For an email, first read the page its `to` names, find the published submission address there, and pass it with `--to` (and `--cc`, `--bcc` where the page asks for them); the address is never written to any file. **Quick items go up to four at a time:** print their cards, then one AskUserQuestion holding one question per card. Every other item gets an AskUserQuestion of its own. The user can end the walk at any card; the rest stay open.

Items `list` names under `failing` are shown with their reason in plain words, and offered only Not now and Drop.

### Outbox answers: Approve, Not now, Drop

The harness's Other means "redraft it like this".

- **Approve.** Run `<script> act to-decide/items/<id>.md <sha256>` with the hash the card printed (and the same `--to`, `--cc`, `--bcc`; for a curated-list pull request, `--base-file` as below). It refuses if anything changed; then show the card again. On success it prints the payload folder; the step below reads only the files in it.
  - **The plugin's outbox guard** (a hook, ADR-0007) lets a `gh` write through from an ops repo only here: in the main session, not unattended, and only as an issue or curated-list payload from the last 60 minutes holds it (an issue from an issue's payload, a pull request and its `gh api` writes from a curated-list one; a release payload opens nothing). Give `--repo` the text of `repo.txt`, `--title` the text of `subject.txt` (literally or as `"$(cat <payload folder>/subject.txt)"`) and `--body-file` the path of `body.txt` in the payload folder, as `act` printed it; a `gh api` write goes under `repos/<owner>/<name>` of that repository or of your fork of it. A refusal names what did not match.
  - **One-tap, an issue** in a repository under `Own repos:`: `gh issue create --repo <repo.txt> --title <subject.txt> --body-file <body.txt>`.
  - **One-tap, a curated-list pull request.** Before `act`, only reads: upstream's default branch and its head SHA, and the list file at the item's `path` at that commit with its blob SHA (`gh api "repos/<owner/name>/contents/<path>?ref=<head sha>"`), saved to the system's temporary folder through the shell (an ops repo's settings may block the Write tool outside the repo); then run `act` with `--base-file <saved file>`, which inserts the entry below the `after` line. Nothing is written to GitHub until `act` exits 0. After `act`: `gh repo fork <owner/name> --clone=false` (it reuses an existing fork); create a branch on the user's fork at upstream's head SHA (a `git/refs` POST), so the change applies to upstream's current file, never to a stale fork; PUT `content.txt` to `path.txt` on that branch with the blob SHA the contents API asks for; then `gh pr create --repo <owner/name> --head <user's login>:<branch> --title <subject.txt> --body-file <body.txt>`. Every `gh pr` call names `--repo`. Each of these writes may ask for permission. If the GitHub route fails, fall back to the act's link.
  - **Email** and **link**: show the links from the card (Gmail and Mail app for an email), with copy fields only for what no link carries.
  - **A form**, in a local session where the Playwright tools answer: with the visible browser where the session has one (`mcp__playwright-headed__*`, its window and saved logins; the default browser may run headless with no logins), open the target page, fill each field from `fields.json` and nothing else, and leave the tab open and unsubmitted. Never click submit, send or post, never tick a box, never type a password; a login is the user's, once per site, in that browser's own profile. Leave the tool's `filename` unset and delete `.playwright-mcp/` in the same turn. Where the tools are missing, the browser is in use by another session (do not retry), or the session runs in the cloud, fall back to the row's prefill link, else a block to copy per field.
  - **Research:** show the facts and the checklist; its link carries only the project's URL. The words are the user's.
  - Then write the ledger row (`executed` for one-tap, `handed-over` otherwise; the `WAITING (` marker and a chase date 7 days on for an executed act with `reply-expected`), set the item's `state` to match, move it to `archive/`, and delete its payload folder.
- **Not now** leaves the item as it is; its expiry still applies.
- **Drop** writes a ledger row `dropped`, so the target is not proposed again, sets `state: dropped` and archives the item.
- **Other** redrafts the item in this turn, in the channels page's voice, and shows the new card; only the user's answer to the new card authorises the new text.
- **When `card` refuses:** an expired item is archived with a ledger row `expired`; any other refusal is shown in plain words, with only Not now and Drop.
- **Under HALT:** only Not now and Drop, and removing HALT if the user says so.

### Question answers

Offer the item's options, the recommended one first and marked so; the free slots take **Discuss now** (where `discuss: yes`), then **Not now**. Other takes the user's own answer, or "later", "discuss" or "no decision needed".

- **An answer** writes `state: answered`, `answered` (now, UTC) and `answer` (the label or the user's words, one line), and where the answer is longer, a `## Answer` section; then moves the item to `archive/`. "No decision needed" sets `state: dropped` instead. Nothing else is done: the agent that next meets the `ASKED` marker applies it (`format.md`).
- **Discuss now** turns the walk into a conversation on that matter. At its end, write a short `## Answer`, read it back for the user's OK, record it as above, and offer to go on with the next card. Anything the conversation changes outside `to-decide/` follows the session's usual landing rules, not the queue's.

## 5. Close

- Where a form tab was opened, ask whether the user has submitted or closed it, and close the Playwright browser after their answer. Delete the `ops-decide` folder under the system's temporary folder.
- Where `to-decide/outbox/` exists, set the ledger's `Last walk:` line to today (add it above the table where it is missing), even when the user ended the walk early.
- Commit `to-decide/` by pathspec and push it as `SKILL.md`'s "Landing to-decide items" says. Changes from a discussion go in commits of their own, and their push waits for the user's word, asked once.
- A push refused as not fast-forward gets one `git pull --rebase` and one more push. In a conflict, the ledger keeps both sides' rows, except that where another run expired an item the walk decided, the walk's row and archive move win. If it still fails, the close says the commits wait locally.
- Close in one plain line: what was decided, what went out, what waits, and the next follow-up due.
