// Tells a script whether it is the program node was started with, so a module that exports its
// functions for tests runs its command-line part only when invoked. Shared by decide.mjs and the
// outbox guard (hooks/outbox-guard.mjs).
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The real path of a file, case folded, so a symlink or junction in the plugin path still matches import.meta.url. */
export function realKey(path) {
  try {
    return realpathSync(resolve(path)).toLowerCase();
  } catch {
    return resolve(path).toLowerCase();
  }
}

/** Whether the module at `metaUrl` (its import.meta.url) is the script node was started with. */
export function isEntryPoint(metaUrl, argv1 = process.argv[1]) {
  return Boolean(argv1) && realKey(argv1) === realKey(fileURLToPath(metaUrl));
}
