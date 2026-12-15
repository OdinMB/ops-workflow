// The approved-payload contract between decide.mjs act, which writes a payload, and the plugin's
// outbox guard (hooks/outbox-guard.mjs), which lets a gh write through only for one: where payloads
// go, what their files are called, which acts the walk runs through gh, and how long a payload
// counts as fresh. Both sides import this module, and a test runs one through the other (ADR-0008).
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACT_TABLE, ONE_TAP_ACTS } from './acts.mjs';

/** Where decide.mjs act writes payloads, one folder per item id, and where the guard looks for them. */
export const DEFAULT_PAYLOAD_ROOT = join(tmpdir(), 'ops-decide');

/** How long after `act` its payload counts as fresh. The walk runs the act right after approval. */
export const FRESH_MINUTES = 60;

/** The payload's file names. repo.txt's time stamp is the one freshness is measured on. */
export const PAYLOAD_FILES = {
  subject: 'subject.txt', body: 'body.txt', repo: 'repo.txt', act: 'act.txt', url: 'url.txt',
  mailto: 'mailto.txt', fields: 'fields.json', content: 'content.txt', path: 'path.txt',
};

/**
 * The acts the walk runs through gh itself: the one-tap lane. A github-release payload is a page
 * the user publishes, so it opens nothing; nor does a payload without act.txt.
 */
export const GH_ACTS = ONE_TAP_ACTS;

/** Which act a `gh <group> create` needs: { issue: 'github-issue', pr: 'github-pr' }. */
export const GH_CREATE_ACT = Object.fromEntries(GH_ACTS.map((act) => [ACT_TABLE[act].ghCreate, act]));

/** The acts whose payload also lets gh api writes through, under the target repository's name. */
export const GH_API_ACTS = GH_ACTS.filter((act) => ACT_TABLE[act].ghApi);
