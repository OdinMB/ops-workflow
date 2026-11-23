// Reads what the plugin and the project hold about outgoing steps: the dated channel registry, the
// project's channels page, its ledger, HALT, and the other items in its to-decide folder.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ACTS, LANES } from './acts.mjs';
import { normaliseNewlines, parseItem, listOf } from './item.mjs';

const REGISTRY_COLUMNS = ['channel', 'verdict', 'ceiling', 'acts', 'prefill', 'tracking', 'disclosure', 'source', 'checked'];
const DISCLOSURE_COLUMNS = ['disclosure', 'line'];
const CHANNEL_COLUMNS = ['channel', 'lane', 'notes'];
const LEDGER_COLUMNS = ['date', 'target', 'channel', 'act', 'utm_source', 'state', 'outcome', 'chase date', 'public link', 'item'];
const DISCLOSURES = ['involvement', 'ai', 'none'];
const PLACEHOLDERS = ['link', 'subject', 'text', 'repo'];
const PAGE_KEYS = ['Site', 'Own repos', 'Numbers repo', 'Voice file', 'Audience', 'Owner', 'Sign-off', 'Gmail account'];

/** Every Markdown table in a text: its header cells and its data rows, each with its line number. */
export function parseTables(text) {
  const tables = [];
  let block = [];
  const lines = normaliseNewlines(text).split('\n');
  const close = () => {
    if (block.length >= 2 && /^\|?\s*:?-{3,}/.test(block[1].text)) {
      tables.push({
        header: cells(block[0].text).map((c) => c.toLowerCase()),
        rows: block.slice(2).map((r) => ({ cells: cells(r.text), line: r.line })),
      });
    }
    block = [];
  };
  lines.forEach((text, i) => {
    if (text.trim().startsWith('|')) block.push({ text: text.trim(), line: i + 1 });
    else close();
  });
  close();
  return tables;
}

function cells(line) {
  let inner = line.trim();
  if (inner.startsWith('|')) inner = inner.slice(1);
  if (inner.endsWith('|')) inner = inner.slice(0, -1);
  return inner.split('|').map((c) => c.trim());
}

function findTable(tables, columns) {
  return tables.find((t) => t.header.length === columns.length && t.header.every((h, i) => h === columns[i]));
}

function isDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/**
 * The registry's channel rows, keyed by channel. A malformed row is kept as an error under its
 * channel, so every item on that channel is refused while the other rows still work.
 */
export function parseRegistry(text) {
  const tables = parseTables(text);
  const table = findTable(tables, REGISTRY_COLUMNS);
  const rows = new Map();
  const errors = new Map();
  if (!table) return { rows, errors, disclosureLines: new Map(), problem: `the registry has no table with the columns ${REGISTRY_COLUMNS.join(' · ')}` };
  for (const { cells: c, line } of table.rows) {
    const channel = c[0] || `line ${line}`;
    const problem = registryRowProblem(c);
    if (rows.has(channel) || errors.has(channel)) {
      errors.set(channel, `registry row ${channel} (line ${line}) repeats a channel`);
      rows.delete(channel);
    } else if (problem) {
      errors.set(channel, `registry row ${channel} (line ${line}) ${problem}`);
    } else {
      const [, verdict, ceiling, acts, prefill, tracking, disclosure, source, checked] = c;
      rows.set(channel, { channel, verdict, ceiling, acts: listOf(acts), prefill, tracking, disclosure, source, checked, line });
    }
  }
  const disclosureLines = new Map();
  const lineTable = findTable(tables, DISCLOSURE_COLUMNS);
  for (const { cells: c } of lineTable?.rows ?? []) if (c[0] && c[1]) disclosureLines.set(c[0], c[1]);
  return { rows, errors, disclosureLines, problem: null };
}

function registryRowProblem(c) {
  if (c.length !== REGISTRY_COLUMNS.length) return `has ${c.length} cells, not ${REGISTRY_COLUMNS.length}`;
  const [, , ceiling, acts, prefill, tracking, disclosure, , checked] = c;
  if (!LANES.includes(ceiling)) return `has ceiling "${ceiling}", which is not one of ${LANES.join(', ')}`;
  const unknownAct = listOf(acts).find((a) => !ACTS.includes(a));
  if (unknownAct || listOf(acts).length === 0) return `names an unknown act "${unknownAct ?? acts}"`;
  if (!['yes', 'no'].includes(tracking)) return `has tracking "${tracking}", not yes or no`;
  if (!DISCLOSURES.includes(disclosure)) return `has disclosure "${disclosure}", not one of ${DISCLOSURES.join(', ')}`;
  if (!isDate(checked)) return `has checked "${checked}", not a YYYY-MM-DD date`;
  if (prefill !== 'copy fields') {
    if (!/^https:\/\/\S+$/.test(prefill)) return `has prefill "${prefill}", neither an https URL template nor "copy fields"`;
    const unknown = [...prefill.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).find((p) => !PLACEHOLDERS.includes(p));
    if (unknown !== undefined) return `has prefill placeholder {${unknown}}; only ${PLACEHOLDERS.map((p) => `{${p}}`).join(', ')} are filled`;
  }
  return null;
}

/** The project's channels page: its key lines and its channel rows (an unknown lane is an error). */
export function parseChannels(text) {
  const keys = {};
  for (const line of normaliseNewlines(text).split('\n')) {
    const m = /^(?:- )?([A-Za-z -]+):[ \t]*(.*)$/.exec(line.trim());
    if (m && PAGE_KEYS.includes(m[1]) && !(m[1] in keys)) keys[m[1]] = m[2].trim();
  }
  const rows = new Map();
  const errors = new Map();
  for (const { cells: c, line } of findTable(parseTables(text), CHANNEL_COLUMNS)?.rows ?? []) {
    const channel = c[0];
    if (!channel) continue;
    if (!LANES.includes(c[1])) errors.set(channel, `channels page row ${channel} (line ${line}) has lane "${c[1]}", not one of ${LANES.join(', ')}`);
    else rows.set(channel, { channel, lane: c[1], notes: c[2] ?? '' });
  }
  return { keys, rows, errors };
}

/** The ledger's rows as objects keyed by column name, in file order (newest first). */
export function parseLedger(text) {
  const table = findTable(parseTables(text), LEDGER_COLUMNS);
  return (table?.rows ?? []).map(({ cells: c }) => Object.fromEntries(LEDGER_COLUMNS.map((k, i) => [k, c[i] ?? ''])));
}

/** A target as compared for dedup: the host lowercased and a trailing slash dropped; a repo lowercased. */
export function normaliseTarget(target) {
  const value = (target ?? '').trim();
  const m = /^(https?:\/\/)([^/?#]+)(.*)$/i.exec(value);
  const normal = m ? `${m[1].toLowerCase()}${m[2].toLowerCase()}${m[3]}` : value.toLowerCase();
  return normal.endsWith('/') ? normal.slice(0, -1) : normal;
}

/** The newest ledger row for the same target, or null. */
export function lastContactWith(project, target) {
  const normal = normaliseTarget(target);
  let best = null;
  for (const row of project.ledger) {
    if (normaliseTarget(row.target) !== normal) continue;
    if (!best || row.date > best.date) best = row;
  }
  return best;
}

/** The ids of the other open outbox items for the same target. */
export function alsoQueuedFor(project, item) {
  const normal = normaliseTarget(item.fields.target);
  return project.openItems()
    .filter((other) => other.stem !== item.stem && other.fields.kind === 'outbox' && normaliseTarget(other.fields.target) === normal)
    .map((other) => other.fields.id || other.stem);
}

function readIfExists(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

function markdownStems(dir) {
  return existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.md')).map((n) => n.replace(/\.md$/, '')) : [];
}

/** Everything a card or an act needs to know beyond the item itself. */
export function loadProject(toDecide, registryPath) {
  const registryText = readIfExists(registryPath);
  const registry = registryText === null
    ? { rows: new Map(), errors: new Map(), disclosureLines: new Map(), problem: `the registry ${registryPath} is missing` }
    : parseRegistry(registryText);
  const channelsText = readIfExists(join(toDecide, 'outbox', 'channels.md'));
  const ledgerText = readIfExists(join(toDecide, 'outbox', 'ledger.md'));
  const itemsDir = join(toDecide, 'items');
  return {
    toDecide,
    registry,
    channels: channelsText === null ? null : parseChannels(channelsText),
    ledger: ledgerText === null ? [] : parseLedger(ledgerText),
    halt: existsSync(join(toDecide, 'outbox', 'HALT')),
    archived: new Set(markdownStems(join(toDecide, 'archive'))),
    openItems: () => markdownStems(itemsDir).map((stem) => {
      const path = join(itemsDir, `${stem}.md`);
      return parseItem(readFileSync(path, 'utf8'), path);
    }),
  };
}
