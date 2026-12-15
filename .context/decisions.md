# Decision log

The repository's architectural decisions, oldest first. Each decision lives in its own file under
`.context/decisions/`; this index lists them by title. Unlike the rest of `.context/`, the log is a
historical record: entries are appended and never rewritten. An accepted entry that no longer holds
is superseded by a later one, and both stay, the older one marked as superseded.

To add one: take the next free id, counting the ids listed here and the stub ids in every plan
under `.plans/` and `.plans/completed/` (which is why an id can be missing from this list); create
its file, `.context/decisions/NNNN-<short-slug>.md`; and add its line at the bottom of this list.

- [ADR-0001 · Retire the Cowork MCP bridge](decisions/0001-retire-cowork-mcp-bridge.md)
- [ADR-0002 · Ops yields a repo's product to autopilot when an autopilot/ folder is present](decisions/0002-yield-product-to-autopilot.md) — superseded by ADR-0003
- [ADR-0003 · Goals live in a root charter.md, and autopilot works in the ops layout instead of an autopilot/ folder](decisions/0003-root-charter-and-shared-layout-with-autopilot.md)
- [ADR-0004 · With autopilot as the caller, the ops planner and executor write nothing that identifies a person](decisions/0004-autopilot-called-agents-write-no-identifiers.md)
- [ADR-0005 · Each ops repo keeps one to-decide/ queue for the owner's decisions; any agent adds to it, and he walks it by priority](decisions/0005-to-decide-queue.md)
- [ADR-0006 · An outbox card he approves while chatting authorises that item's exact content once; unattended runs act on nothing](decisions/0006-outbox-card-authorises-its-content-once.md)
- [ADR-0007 · A plugin hook holds gh writes from an ops repo to a watched main session and a fresh approved payload](decisions/0007-outbox-guard-hook.md)
- [ADR-0008 · The approved-payload contract lives in one module that decide.mjs and the outbox guard both import](decisions/0008-one-payload-contract-module.md)
