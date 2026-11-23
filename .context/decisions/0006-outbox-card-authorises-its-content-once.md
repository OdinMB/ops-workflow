---
id: ADR-0006
title: An outbox card he approves while chatting authorises that item's exact content once; unattended runs act on nothing
status: accepted
date: 2026-11-23
deciders: ["claude-code (AI)", "Odin Mühlenbein"]
context-repo: OdinMB/ops-workflow
themes: [ai-risk, personal-data]
---

# ADR-0006 · An outbox card he approves while chatting authorises that item's exact content once; unattended runs act on nothing

## Context

`ops:work-autonomously` listed the real-world actions an unattended run never takes (sending, submitting, posting, external-state API calls, contacting anyone) and said nothing about a session the owner is chatting in. Autopilot, which spawns the ops agents, held a stricter line, "not on his yes either", so every outreach step came back to him as manual copy-paste even when he was sitting in the session. ADR-0005 put outgoing steps into a per-project queue whose walk shows him each step's exact text and field values on a card.

The exploration of 2026-11-22 (`~/.claude/DOCS/2026-11-22_non-coding-autonomy-exploration.md`, "Rule changes the recommendation needs", item 1) proposed a live-card rule: his answer to a card that showed one item's exact text authorises that text once, a stored hash ensures only matching text is executed, the channel's registry row must allow the act, anything unrecallable runs only as a link, and unattended runs act on nothing. The plan records this as the owner's rule change, relayed to the planning agent by a workflow, together with his decisions that the review session executes only undoable GitHub acts and that email is a Gmail compose link and a website form is filled and left for him to submit. The owner's global rules already said a tag or a GitHub release is never an agent's act, even when he asks. The research behind the registry found that most platforms ban automated or AI-written posting from a person's account, and that cold email to strangers is unlawful by default in Germany.

## Decision

In a session the owner is chatting in, inside `ops:decide`'s walk, his answer to an outbox card that showed one item's exact text and field values authorises that content once. `decide.mjs act` recomputes a SHA-256 over everything that goes out or is filled in (channel, act, target, resolved addresses, subject, text, form fields, the link as it goes out) and refuses unless it matches the hash the card printed; it re-runs every check the card ran, so the registry row, the channels page's lane, HALT and expiry still apply; and it writes the approved payload to files the executing step reads, recording the approval on the item. Only then does the act run, within its lane: a one-tap act (an issue in a repository under `Own repos:`, one entry added to a curated list by a pull request from his fork) runs through the session's GitHub access; an email is only ever a Gmail compose link, with a `mailto:` fallback, that he opens and sends; a website form is filled in a browser tab and left for him to submit, never a box ticked or a password typed; a release stays a prefilled page he publishes; everything else is a link or text he posts himself. Unattended runs and subagents act on nothing. A question's answer is not an act and needs no exception. The rule is stated once, in `ops:decide` ("Each kind keeps its own authorisation"), which the deciding session loads; `ops:work-autonomously`'s list and every other file point there.

## Consequences

The last mile of outreach costs him one approval per item instead of opening drafts and pasting into each platform, and the hash catches an item changed between the card and his tap. The hash and `act`'s refusal make "only matching content" mechanical for everything built from the payload, the pull request's file change and a form's values included. The residual is real: nothing but the skill's text stops a session from calling `gh` with other text, editing another list file, or typing other values or ticking a box in the browser tab. A one-tap act cannot be recalled once run, so a mistaken approval of a pull request or issue lands in public until he closes it. The rule rests on the walk running only in a watched session, which the walk checks from the environment and the absence of a schedule; a session that misjudges that would still act only on cards whose hash matches. Revisit if an act ever runs without a card he saw, if a platform in the registry starts counting such approved posts as automated, or before any lane for autonomous posting is added, which needs a decision of its own.

## Alternatives considered

- **Keep "never" in every session** — the copy-paste cost stays, and the queue would only move files around.
- **Treat a card tap as a typed live yes, as code landing asks** — a mis-tap could then send unrecallable mail; the card authorises only reversible acts and links.
- **A Gmail draft on approval** — needs a mail connector, which the owner ruled out.
- **Submitting a form on Approve** — a submission cannot be recalled, and forms carry legal checkboxes only he may tick.
- **One yes for the whole queue** — no exact-text guarantee per item.
- **`card` writing the payload with no hash and no `act`** — turned down: the live-card rule stores a hash and executes only matching text, and the hash also catches an item changed between card and tap.
- **Discussions and posts on owned accounts as one-tap acts** — `gh` has no discussion command, and the owner limited what the walk executes to undoable GitHub acts, so posts on owned accounts are links he posts from in this version.
