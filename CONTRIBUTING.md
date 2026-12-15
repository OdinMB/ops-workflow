# Contributing to Ops Workflow

Thank you for your interest in contributing!

## How to Contribute

1. Fork the repository
2. Create a feature branch (`git checkout -b my-feature`)
3. Make your changes
4. Submit a pull request

To try a change in your own sessions as you make it, point the marketplace at your clone as a local directory; the README's "Contributing to the Plugin" (under Technical Details) says how.

Before you submit:

- **Run the tests** after changing the to-decide script, the outbox guard (`hooks/`) or the channel registry, from the repo's root: `node --test "skills/decide/scripts/*.test.mjs" "hooks/*.test.mjs"`. One of them fails six weeks before the registry's oldest `checked` date would cap its channels at research: re-read those rows' sources and update their dates. Nothing runs the tests on a schedule, so that warning shows only if someone runs them in those six weeks.
- **No dependencies.** The script and the hook are zero-dependency Node.
- **Name skills by their namespace.** In agent and skill text, write `ops:<skill>` (`ops:plan`, `ops:execute`); for what the user types, `/ops:<name>`. A bare `/plan` can point at Claude Code's own command.
- **Check the decision log.** Design decisions are recorded in [`.context/decisions.md`](.context/decisions.md), one file per decision in `.context/decisions/`; a change that goes against one says so and records a new decision.

## Copyright & Rights Waiver

By submitting a pull request or otherwise contributing to this project, you agree to the following:

1. **You irrevocably waive all copyright, moral rights, and intellectual property claims** in your contribution. Your contribution becomes the sole property of the project owner.
2. You confirm that you have the right to make this waiver — your contribution is your own original work, or you have the necessary rights to submit it.
3. You understand that the project owner may use, relicense, sublicense, or otherwise do anything with the project (including your contribution) without restriction.
4. You retain the right to use your own contribution for any other purpose.

This policy ensures the project owner retains full flexibility to license, distribute, and evolve the project without needing consent from every contributor.

## Questions?

If you have questions about this policy, open an issue or contact the maintainer before contributing.
