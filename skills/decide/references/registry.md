# The channel registry

Which outgoing channels an outbox item may use, how far each may go, and what no item ever does. `scripts/decide.mjs` reads the two tables below, so their columns are fixed. The rows come from research read on 2026-11-22 (platform policies and German law for an individual promoting a side project; not legal advice). A project chooses its own channels, at or below these ceilings, on its channels page (`outbox.md`).

## Lanes and acts

| lane | meaning | acts allowed |
|---|---|---|
| `research` | facts, timing and a checklist; the words are the user's and the user posts | `none` |
| `handoff` | the exact text plus a link or a filled browser tab; the user sends, posts, publishes or submits | `email`, `form`, `link`, `github-release` |
| `one-tap` | run by the walk on the user's card approval, through the session's GitHub access | `github-issue` (own repositories only), `github-pr` (a curated-list entry) |

Any other lane value is refused. Autonomous posting has no lane: it gets one only under a decision of its own. The script keeps the same table, with what each act needs, in `scripts/lib/acts.mjs`; a test holds the two together.

**Acts:** `github-issue` (an issue in a repository under the channels page's `Own repos:`), `github-pr` (one entry added to a curated list, from the user's fork), `github-release` (a prefilled release page in an own repository; a release or tag is never an agent's act), `email` (a Gmail compose link and a `mailto:` link, the user presses send), `form` (filled in a browser tab and left unsubmitted), `link` (a page to post from, prefilled where the platform allows), `none` (research only).

## Channels

Columns: `channel` (the id items and channels pages use) · `verdict` (what the platform or the law allows) · `ceiling` (the highest lane) · `acts` (comma-separated) · `prefill` (a URL template whose placeholders are `{link}`, `{subject}`, `{text}` and `{repo}`, or `copy fields`; `{repo}` is the target of a GitHub act, or the `<owner>/<name>` of a `https://github.com/<owner>/<name>` target for any other act, and a row whose template takes `{repo}` writes into that repository, so every item on it must target one under `Own repos:`) · `tracking` (`yes` where a `utm_source` on the link is welcome) · `disclosure` (`involvement`, `ai` or `none`, below) · `source` · `checked` (the date the verdict was read). A row checked more than 183 days ago caps its channel at `research` until someone reads its source again and updates the date; the refusal names `/plugin update`, since this file ships with the plugin. For the maintainer, the script's tests start failing six weeks before the oldest row would cap.

| channel | verdict | ceiling | acts | prefill | tracking | disclosure | source | checked |
|---|---|---|---|---|---|---|---|---|
| github-curated-list | Allowed with involvement stated: one pull request per item, duplicates searched first, the list's lint passed; low-effort pull requests are closed at once. Never in bulk. | one-tap | github-pr,link | copy fields | no | involvement | https://cdn.jsdelivr.net/gh/sindresorhus/awesome@HEAD/contributing.md | 2026-11-22 |
| github-own-issue | The project's own repository: an issue there is the owner's to open. Never an issue on someone else's repository. | one-tap | github-issue,link | https://github.com/{repo}/issues/new?title={subject}&body={text} | yes | none | https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies | 2026-11-22 |
| github-own-release | The project's own repository; a release or tag is only ever the owner's act, so it stays a prefilled page. | handoff | github-release | https://github.com/{repo}/releases/new?title={subject}&body={text} | yes | none | https://docs.github.com/en/repositories/releasing-projects-on-github/automation-for-release-forms-with-query-parameters | 2026-11-22 |
| github-thread | Other people's repositories: one genuine, human-sent comment is fine; agent-sent or bulk activity is banned. Only a reply where someone asked for what the project does, posted by the user. | handoff | link | copy fields | yes | involvement | https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies | 2026-11-22 |
| reddit-post | An agent self-promoting is effectively banned; the user posting a draft by hand where the subreddit's rules allow it is fine. Subreddit rules override and often allow promotion only in a weekly thread. | handoff | link | copy fields | yes | involvement | https://www.thestar.com.my/tech/tech-news/2026/07/07/reddit-is-cracking-down-on-ai-marketing-slop-with-its-own-ai | 2026-11-22 |
| reddit-thread | A reply, posted by the user from their own account, in a thread where someone asked for what the project does, within the subreddit's rules. | handoff | link | copy fields | yes | involvement | https://www.helpnetsecurity.com/2026/03/26/reddit-human-verification-changes/ | 2026-11-22 |
| hn-show | Generated or AI-edited text and automated posting are banned; Show HN needs something to try and a maker around to discuss. The agent prepares facts, timing and a checklist; the user writes and posts. | research | none | https://news.ycombinator.com/submitlink?u={link} | no | none | https://news.ycombinator.com/newsguidelines.html | 2026-11-22 |
| product-hunt | Bots, vote requests and AI-written comments are banned; a launch page the user writes and posts is fine. | research | none | copy fields | yes | none | https://help.producthunt.com/en/articles/3615694-community-guidelines | 2026-11-22 |
| stack-overflow | All use of generative AI when posting content is prohibited. | research | none | copy fields | no | none | https://toolongdidntread.it.com/companies/stack-overflow/guidelines/v/20260729_rev01 | 2026-11-22 |
| linkedin | Bots and automation are banned; manual posting only, and the user's personal account is only ever written by the user. | research | none | copy fields | yes | none | https://www.linkedin.com/help/linkedin/answer/a1341387 | 2026-11-22 |
| bluesky-project | No bot ban; broadcast from the project's own labelled account is fine, replies to strangers are spam. Posted by the user. | handoff | link | https://bsky.app/intent/compose?text={text} | yes | none | https://bsky.social/about/support/community-guidelines | 2026-11-22 |
| mastodon-project | Depends on the instance: many ban bots, automation needs the automated flag. Broadcast from the project's own account, posted by the user. | handoff | link | copy fields | yes | none | https://fedi.tips/?p=1275 | 2026-11-22 |
| x-project | Broadcast from a labelled project account is allowed; keyword replies, unsolicited mentions, DMs, automated likes or follows and identical cross-posting are banned. Posted by the user. | handoff | link | copy fields | yes | none | https://docs.x.com/developer-guidelines | 2026-11-22 |
| dev-article | Allowed if fact-checked and labelled, but an AI-assisted article may not promote a business, the author's own included: only an article worth reading on its own. | handoff | link | copy fields | yes | ai | https://dev.to/devteam/guidelines-for-ai-assisted-articles-on-dev-17n6 | 2026-11-22 |
| medium-article | AI-assisted text must be labelled; unlabelled AI text is buried and kept out of the Partner Program. | handoff | link | copy fields | yes | ai | https://help.medium.com/hc/en-us/articles/22576852947223 | 2026-11-22 |
| directory-form | No primary policy found for AlternativeTo, SaaS directories, Hashnode or Indie Hackers: the agent fills the submission form, the user reads the site's terms and submits. | handoff | form,link | copy fields | yes | none | https://www.indiehackers.com/post/how-i-got-my-first-100-users-2fc9d71c34 | 2026-11-22 |
| submission-email | Email only to an address the target publishes for submissions (a newsletter's or directory's tip address). Any other email to someone who has not opted in is unlawful by default in Germany. | handoff | email | copy fields | yes | none | https://www.gesetze-im-internet.de/uwg_2004/__7.html | 2026-11-22 |
| newsletter | The project's own newsletter, sent by the user through its provider to people who subscribed. | handoff | link | copy fields | yes | none | https://www.gesetze-im-internet.de/uwg_2004/__7.html | 2026-11-22 |

**Prefill templates.** Confirmed on 2026-11-23 against each provider's own documentation, fetched that day: `issues/new?title=&body=` (GitHub, "Creating an issue from a URL query"), `releases/new?title=&body=` (GitHub, "Automation for release forms with query parameters"; the tag is left for the user to choose), `intent/compose?text=` (Bluesky, "Intent links") and `submitlink?u=` (Hacker News's own bookmarklet page). None was yet opened in a logged-in browser. Reddit's submit page, X's post intent and DEV's editor could not be confirmed that day, so those rows are `copy fields` until someone confirms a template and dates it here.

## Disclosure lines

The fixed line `## Text` carries where a row's `disclosure` asks for one; `card` refuses an item whose text lacks it. No AI label where no platform asks for one: every text is approved by the user, who holds editorial responsibility for it.

| disclosure | line |
|---|---|
| involvement | I built this. |
| ai | Drafted with AI help. |

## Red lines

The research's twelve, verbatim (read 2026-11-22):

1. Posting or commenting on HN, Stack Overflow, Product Hunt or LinkedIn, or on Reddit outside a registered, labelled app account and the subreddit's own rules.
2. Replying to, @mentioning or DMing strangers on any platform. The X developer guidelines (undated, read 2026-11-22) ban keyword replies, unsolicited mentions and welcome DMs; elsewhere this counts as spam.
3. Sending any email, or contact-form message, to anyone who has not opted in, including "quick feedback?" requests (UWG §7; BGH VI ZR 225/17).
4. Building or keeping a scraped list of strangers' contact data.
5. Writing as Odin on his personal accounts, or creating persona, sock-puppet or multiple accounts.
6. Voting, starring, following or liking, or asking others to.
7. Opening PRs or issues on other people's repositories, or bulk-submitting to lists or directories.
8. Automating a user account on Discord, Slack or LinkedIn (self-bots).
9. Posting identical content across channels or accounts.
10. Publishing on a matter of public interest without an AI label (AI Act Art. 50(4)).
11. Making claims about users, numbers, endorsements or reviews that are not verifiable.
12. Accepting any platform's terms, creating accounts, or paying for anything.

"Odin" in line 5 is the owner the research was written for; read it as the user. Sources: https://news.ycombinator.com/newsguidelines.html, https://docs.x.com/developer-guidelines, https://www.gesetze-im-internet.de/uwg_2004/__7.html, https://www.lto.de/recht/nachrichten/n/bgh-vizr225-17-online-shop-rechnung-email-kundenzufriedenheitsumfrage-verbotene-werbung, https://www.dr-datenschutz.de/berliner-datenschutz-werbung-mittels-lobbyliste-verwarnung/, https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies, https://support.discord.com/hc/articles/115002192352, https://artificialintelligenceact.eu/article/50/, https://help.producthunt.com/en/articles/3615694-community-guidelines.

They hold in three ways:

- **In every lane, whoever presses the button.** No agent adds an item that needs one, and no instruction lifts it: @mentions and DMs to strangers (2); email or a contact-form message to anyone who has not opted in, a published submission address being the only email target (3); a scraped list of strangers' contact data (4); personas, sock-puppets or second accounts (5); voting, starring, following or liking, or asking others to (6); self-bots (8); identical content across channels (9); unverifiable claims about users, numbers, endorsements or reviews (11); accepting terms, creating accounts, paying (12), which an item leaves to the user under `left`.
- **Never sent by an agent, but handed to the user.** Posting on Hacker News, Stack Overflow, Product Hunt or LinkedIn (1), in the research lane, where the words are the user's; posting on Reddit within the subreddit's rules (1), as a handoff; a reply to a stranger in a public thread (2), only as a handoff the user posts from their own account, only where someone asked for what the project does, with their involvement stated (a "thread answer"); writing on the user's personal accounts (5), which only the user does.
- **Run on the user's card approval, one at a time.** A pull request to a curated list, with the user's involvement stated, and an issue in the user's own repository (7): never in bulk, never an issue on someone else's repository.

Line 10 concerns autonomous posting, which no lane allows: every text here is approved by the user, who holds editorial responsibility for it, which is the article's human-review exception.
