// Turns an approved outbox item into its payload files and records the approval on the item.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GITHUB_ACTS } from './acts.mjs';
import { formatStamp } from './item.mjs';
import { PAYLOAD_FILES as FILE } from './payload.mjs';

/** Inserts `entry` below the one line equal to `after` (a trailing CR ignored), keeping the file's line ending. */
export function applyListEntry(base, after, entry) {
  const eol = base.includes('\r\n') ? '\r\n' : '\n';
  const lines = base.split('\n');
  const matches = lines.flatMap((line, i) => (line.replace(/\r$/, '') === after.replace(/\r$/, '') ? [i] : []));
  if (matches.length !== 1) {
    const how = matches.length === 0 ? 'is not found (0 times)' : `occurs ${matches.length} times`;
    throw new Error(`the after: line ${how} in the base file; it must occur exactly once`);
  }
  const at = matches[0];
  const isLast = at === lines.length - 1;
  const inserted = isLast ? `${eol}${entry}` : `${entry}${eol === '\r\n' ? '\r' : ''}`;
  if (isLast) lines[at] = `${lines[at]}${inserted}`;
  else lines.splice(at + 1, 0, inserted);
  return lines.join('\n');
}

/** The payload files of an approved item, by file name (payload.mjs names them). */
export function buildAct(item, built, { baseFile } = {}) {
  const f = item.fields;
  const files = {};
  if (built.subject) files[FILE.subject] = built.subject;
  if (built.text) files[FILE.body] = built.text;
  if (f.act === 'email') {
    files[FILE.url] = built.gmail;
    files[FILE.mailto] = built.mailto;
  } else if (f.act === 'form') {
    files[FILE.fields] = `${JSON.stringify(Object.fromEntries(built.form.map(({ name, value }) => [name, value])), null, 2)}\n`;
    files[FILE.url] = f.target;
  } else if (built.actUrl) {
    files[FILE.url] = built.actUrl;
  }
  if (GITHUB_ACTS.includes(f.act)) {
    files[FILE.repo] = f.target;
    // The plugin's outbox guard (hooks/outbox-guard.mjs) lets a gh call through only for the act it belongs to.
    files[FILE.act] = f.act;
  }
  if (f.act === 'github-pr') {
    // Only the built (hashed) values: built.form holds every field of the item, {link} filled in.
    const value = (name) => built.form.find((x) => x.name.toLowerCase() === name)?.value;
    files[FILE.content] = applyListEntry(readFileSync(baseFile, 'utf8'), value('after'), value('entry'));
    files[FILE.path] = value('path');
  }
  return files;
}

/** Empties the item's payload folder and writes the files into it. */
export function writePayload(dir, files) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
}

/** Writes approved and approved-sha256 into the item's frontmatter, replacing earlier ones. */
export function recordApproval(path, hash, now) {
  const raw = readFileSync(path, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);
  const end = lines.indexOf('---', 1);
  const kept = lines.slice(1, end).filter((l) => !/^approved(-sha256)?:/.test(l));
  const next = ['---', ...kept, `approved: ${formatStamp(now)}`, `approved-sha256: ${hash}`, ...lines.slice(end)];
  writeFileSync(path, next.join(eol));
}
