# Test registry

A fixture for `decide.test.mjs`, shaped like `../../references/registry.md`. Its rows are made up.

## Channels

| channel | verdict | ceiling | acts | prefill | tracking | disclosure | source | checked |
|---|---|---|---|---|---|---|---|---|
| github-curated-list | lists accept one honest PR | one-tap | github-pr,link | copy fields | no | involvement | https://example.org/awesome | 2026-11-20 |
| github-own-issue | own repo | one-tap | github-issue,link | https://github.com/{repo}/issues/new?title={subject}&body={text} | yes | none | https://example.org/gh | 2026-11-20 |
| github-own-release | own repo | handoff | github-release | https://github.com/{repo}/releases/new?title={subject}&body={text} | yes | none | https://example.org/gh | 2026-11-20 |
| submission-email | published submission address | handoff | email | copy fields | yes | none | https://example.org/uwg | 2026-11-20 |
| directory-form | directories | handoff | form,link | copy fields | yes | none | https://example.org/dir | 2026-11-20 |
| reddit-post | within the subreddit's rules | handoff | link | https://www.reddit.com/submit?url={link}&title={subject} | yes | involvement | https://example.org/reddit | 2026-11-20 |
| hn-show | words are his | research | none | https://news.ycombinator.com/submitlink?u={link} | no | none | https://example.org/hn | 2026-11-20 |
| dev-article | labelled | handoff | link | copy fields | yes | ai | https://example.org/dev | 2026-11-20 |
| long-template | test only | handoff | link | https://example.org/post?t={text} | yes | none | https://example.org/long | 2026-11-20 |
| old-channel | checked long ago | handoff | link | copy fields | yes | none | https://example.org/old | 2025-01-01 |
| capped | capped by the page | handoff | link | copy fields | yes | none | https://example.org/capped | 2026-11-20 |
| all-acts | test only | one-tap | github-issue,github-pr,github-release,email,form,link,none | copy fields | yes | none | https://example.org/all | 2026-11-20 |
| broken-ceiling | test only | two-tap | link | copy fields | yes | none | https://example.org/x | 2026-11-20 |
| broken-act | test only | handoff | fax | copy fields | yes | none | https://example.org/x | 2026-11-20 |
| broken-tracking | test only | handoff | link | copy fields | maybe | none | https://example.org/x | 2026-11-20 |
| broken-date | test only | handoff | link | copy fields | yes | none | https://example.org/x | 2026-13-45 |
| short-row | test only | handoff | link | copy fields | yes | none | 2026-11-20 |

## Disclosure lines

| disclosure | line |
|---|---|
| involvement | I built this. |
| ai | Drafted with AI help. |
