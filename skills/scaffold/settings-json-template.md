# settings.json Template for Ops Repos

This is the `.claude/settings.json` and `.claude/settings.local.json` template for ops repos scaffolded with `/ops:scaffold`.

## .claude/settings.json (version controlled)

```json
{
  "permissions": {
    "allow": [],
    "blockWritesOutsideWorkingDirectories": true
  },
  "enabledPlugins": {
    "ops@ops-workflow": true
  }
}
```

- **Enables ops plugin** — the ops plugin is disabled at user level by default, so ops repos must explicitly activate it.
- The `permissions.allow` array starts empty. The scaffold skill may add entries based on connected codebases or other project needs.
- **Writes stay in the repo** — `blockWritesOutsideWorkingDirectories` makes the `Write`, `Edit` and `NotebookEdit` tools refuse paths outside the working directories in every permission mode, which enforces the `CLAUDE.md` rule that everything this repo produces stays in it (Claude Code v2.1.314 or later; earlier versions ignore it). It is the documented way to say "outside this folder": `Edit(...)` deny rules are gitignore patterns relative to this folder or the settings file and cannot name everything outside it. It does not limit shell commands, so `decide.mjs` and redirected `gh` output still reach the system's temporary folder. A connected codebase's own `Edit`/`Write` deny rules (the scaffold skill's "Connected Coding Repo") stay, since `/add-dir` could make it a working directory.

## .claude/settings.local.json (gitignored)

```json
{
  "enabledPlugins": {
    "typescript-lsp@claude-plugins-official": false,
    "pyright-lsp@claude-plugins-official": false,
    "context7@claude-plugins-official": false
  }
}
```

- **Disables coding plugins** — LSP servers and context7 are irrelevant in a non-code repo. Disabling them here overrides the user-level setting for this project only.
- This file is gitignored so it doesn't affect teammates who may have different plugin setups.

## Notes

- Only include plugins that need to differ from user-level defaults. Plugins not listed here inherit the user-level setting.
