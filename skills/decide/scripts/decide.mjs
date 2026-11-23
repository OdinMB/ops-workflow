#!/usr/bin/env node
// The to-decide queue's script: orders the open items (list), turns one item into its exact card
// (card) and, for an approved outbox item, its payload (act), refusing what the format, the
// registry, the channels page or HALT forbid. Zero dependencies; tests in decide.test.mjs.
import { existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkItem, listOf, readItem } from './lib/item.mjs';
import { loadProject, normaliseTarget } from './lib/project.mjs';
import { gateOutbox } from './lib/gate.mjs';
import { buildLinks, itemHash } from './lib/links.mjs';
import { DEFAULT_DUE_HOURS, DEFAULT_QUICK_SECONDS, orderItems } from './lib/order.mjs';
import { renderCard } from './lib/card.mjs';
import { buildAct, recordApproval, writePayload } from './lib/act.mjs';

export { readItem, checkItem } from './lib/item.mjs';
export { orderItems } from './lib/order.mjs';
export { outgoingHash, buildLinks } from './lib/links.mjs';
export { renderCard } from './lib/card.mjs';
export { buildAct, applyListEntry } from './lib/act.mjs';

const DEFAULT_REGISTRY = fileURLToPath(new URL('../references/registry.md', import.meta.url));
const USAGE = [
  'usage: decide.mjs list <to-decide folder> [--due-hours <n>] [--quick-seconds <n>]',
  '       decide.mjs card <item> [--to <address>] [--cc <address>] [--bcc <address>]',
  '       decide.mjs act <item> <sha256> [--to …] [--cc …] [--bcc …] [--base-file <path>]',
].join('\n');

class UsageError extends Error {}

function parseArgs(args, positional, options) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith('--')) {
      pos.push(arg);
      continue;
    }
    const name = arg.slice(2);
    if (!options.includes(name)) throw new UsageError(`unknown option ${arg}`);
    if (i + 1 >= args.length) throw new UsageError(`${arg} needs a value`);
    if (name in opts) throw new UsageError(`${arg} is given twice`);
    opts[name] = args[i + 1];
    i += 1;
  }
  if (pos.length !== positional) throw new UsageError(`expected ${positional} argument(s), got ${pos.length}`);
  return { pos, opts };
}

function wholeNumber(value, fallback, flag) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) throw new UsageError(`${flag} takes a whole number, not ${value}`);
  return Number(value);
}

function refuse(reasons) {
  return { code: 1, out: reasons.map((r) => `refused: ${r}`).join('\n') };
}

function list(args, { now }) {
  const { pos: [dir], opts } = parseArgs(args, 1, ['due-hours', 'quick-seconds']);
  const dueHours = wholeNumber(opts['due-hours'], DEFAULT_DUE_HOURS, '--due-hours');
  const quickSeconds = wholeNumber(opts['quick-seconds'], DEFAULT_QUICK_SECONDS, '--quick-seconds');
  const itemsDir = join(dir, 'items');
  if (!existsSync(itemsDir)) return refuse([`${dir} has no items/ folder`]);
  const passing = [];
  const failing = [];
  for (const name of readdirSync(itemsDir).filter((n) => n.endsWith('.md')).sort()) {
    const item = readItem(join(itemsDir, name));
    const errors = checkItem(item);
    if (errors.length) failing.push({ item, errors });
    else passing.push(item);
  }
  const { order, expired } = orderItems(passing, { now, dueHours, quickSeconds });
  const all = [...passing, ...failing.map((x) => x.item)];
  const byKind = (kind) => all.filter((i) => i.fields.kind === kind).length;
  const inTier = (tier) => order.filter((o) => o.tier === tier).length;
  const lines = order.map((o, i) => {
    const f = o.item.fields;
    return `${i + 1}. ${o.tier} · ${f.id} · ${f.kind} · ${f.title}${o.overdue ? ' · overdue' : ''}`;
  });
  if (!all.length) lines.push('nothing waits for a decision');
  for (const item of expired) lines.push(`expired · ${item.fields.id} · ${item.fields.kind} · ${item.fields.title}`);
  for (const { item, errors } of failing) lines.push(`failing · ${item.stem} · ${errors[0]}`);
  lines.push([
    `counts: open ${all.length} (outbox ${byKind('outbox')}, question ${byKind('question')})`,
    `due ${inTier('due')}`, `overdue ${order.filter((o) => o.overdue).length}`, `blocking ${inTier('blocking')}`,
    `quick ${inTier('quick')}`, `rest ${inTier('rest')}`, `expired ${expired.length}`, `failing ${failing.length}`,
  ].join(' · '));
  return { code: 0, out: lines.join('\n') };
}

function lastContactWith(project, target) {
  const normal = normaliseTarget(target);
  let best = null;
  for (const row of project.ledger) {
    if (normaliseTarget(row.target) !== normal) continue;
    if (!best || row.date > best.date) best = row;
  }
  return best;
}

function alsoQueuedFor(project, item) {
  const normal = normaliseTarget(item.fields.target);
  return project.openItems()
    .filter((other) => other.stem !== item.stem && other.fields.kind === 'outbox' && normaliseTarget(other.fields.target) === normal)
    .map((other) => other.fields.id || other.stem);
}

/** Reads, checks and builds one item for a card or an act. */
function prepare(path, opts, { registryPath, now }) {
  if (!existsSync(path)) return { refusals: [`${path} does not exist`] };
  const item = readItem(path);
  const addresses = { to: listOf(opts.to).join(','), cc: listOf(opts.cc).join(','), bcc: listOf(opts.bcc).join(',') };
  const refusals = checkItem(item);
  if (basename(dirname(resolve(path))) !== 'items') refusals.push('an item is read from to-decide/items/');
  const project = loadProject(dirname(dirname(resolve(path))), registryPath);
  const id = item.fields.id || item.stem;
  if (project.archived.has(id)) refusals.push(`archive/ already holds an item ${id}; give this one another id`);
  if (item.fields.kind === 'question') {
    if (addresses.to || addresses.cc || addresses.bcc) refusals.push('an address is only passed for an email, never for a question');
    return { item, project, addresses, refusals };
  }
  if (item.fields.kind !== 'outbox') return { item, project, addresses, refusals };
  const halt = project.halt && refusals.length === 0;
  if (!project.halt) refusals.push(...gateOutbox(item, project, { now, addresses }));
  if (refusals.length || halt) return { item, project, addresses, refusals, halt };
  const row = project.registry.rows.get(item.fields.channel);
  const gmailAccount = project.channels.keys['Gmail account'] || '0';
  const built = buildLinks(item, row, { ...addresses, gmailAccount });
  return { item, project, addresses, refusals, built, hash: itemHash(item, built, addresses) };
}

function card(args, context) {
  const { pos: [path], opts } = parseArgs(args, 1, ['to', 'cc', 'bcc']);
  const p = prepare(path, opts, context);
  if (p.refusals.length) return refuse(p.refusals);
  const { item } = p;
  if (item.fields.kind === 'outbox' && !p.halt && item.fields.act === 'email' && !p.addresses.to) {
    return { code: 0, out: 'check passed; address resolved at the walk' };
  }
  return {
    code: 0,
    out: renderCard(item, {
      now: context.now, halt: p.halt, built: p.built, hash: p.hash, addresses: p.addresses,
      lastContact: item.fields.kind === 'outbox' && !p.halt ? lastContactWith(p.project, item.fields.target) : null,
      alsoQueued: item.fields.kind === 'outbox' && !p.halt ? alsoQueuedFor(p.project, item) : [],
    }),
  };
}

function act(args, context) {
  const { pos: [path, given], opts } = parseArgs(args, 2, ['to', 'cc', 'bcc', 'base-file']);
  if (!/^[0-9a-f]{64}$/.test(given)) throw new UsageError('the second argument is the sha256 the card printed');
  const p = prepare(path, opts, context);
  if (p.item?.fields.kind === 'question') return refuse(['act is only for outbox items; the walk writes a question\'s answer']);
  if (p.halt) return refuse(['paused: the project\'s outbox has a HALT file, so nothing goes out']);
  if (p.refusals.length) return refuse(p.refusals);
  const { item } = p;
  if (item.fields.act === 'email' && !p.addresses.to) return refuse(['an email needs --to, the address resolved at the walk']);
  if (item.fields.act === 'github-pr' && !opts['base-file']) return refuse(['a github-pr needs --base-file, the list file as just fetched']);
  if (p.hash !== given) return { code: 2, out: 'text changed since the card; show it again' };
  let files;
  try {
    files = buildAct(item, p.built, { baseFile: opts['base-file'] });
  } catch (error) {
    return refuse([error.message]);
  }
  const dir = join(context.payloadRoot, item.fields.id);
  writePayload(dir, files);
  recordApproval(path, p.hash, context.now);
  return { code: 0, out: `approved ${item.fields.id}\npayload: ${dir}` };
}

/** Runs one command. Returns the exit code and what to print; tests pass their own registry, clock and payload folder. */
export function main(argv, { registryPath = DEFAULT_REGISTRY, now = new Date(), payloadRoot = join(tmpdir(), 'ops-decide') } = {}) {
  const [command, ...rest] = argv;
  const context = { registryPath, now, payloadRoot };
  try {
    if (command === 'list') return list(rest, context);
    if (command === 'card') return card(rest, context);
    if (command === 'act') return act(rest, context);
    throw new UsageError(`unknown command ${command ?? '(none)'}`);
  } catch (error) {
    if (error instanceof UsageError) return { code: 3, out: `${error.message}\n${USAGE}` };
    throw error;
  }
}

const invoked = process.argv[1] ? resolve(process.argv[1]).toLowerCase() : '';
if (invoked === fileURLToPath(import.meta.url).toLowerCase()) {
  let result;
  try {
    result = main(process.argv.slice(2));
  } catch (error) {
    result = { code: 1, out: `refused: ${error.message}` };
  }
  if (result.out) process.stdout.write(`${result.out}\n`);
  process.exitCode = result.code;
}
