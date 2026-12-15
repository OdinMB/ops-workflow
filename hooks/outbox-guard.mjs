#!/usr/bin/env node
// PreToolUse hook on Bash: in an ops repo (one with a to-decide/ folder), lets a gh call that
// writes to GitHub (gh issue create, gh pr create, gh api with a write method or fields) through
// only in a watched main session, and only for content decide.mjs act has just written out as an
// approved payload. Every other command passes untouched. Mechanises ADR-0006's accepted limits;
// see ADR-0007. Zero dependencies; tests in outbox-guard.test.mjs.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** How long after `act` its payload counts as fresh. The walk runs the act right after approval. */
export const FRESH_MINUTES = 60;
/** Where decide.mjs act writes payloads (its main's default payloadRoot). */
export const DEFAULT_PAYLOAD_ROOT = join(tmpdir(), 'ops-decide');

const HOW = 'Approve the item\'s card in /ops:decide, in a session the user is chatting in; its act step writes the payload this call must use.';
const RAW_GH_WRITE = /\bgh(?:\.exe)?\b[\s\S]*\b(?:issue|pr|api)\b/i;

/**
 * Splits a shell command into words, with `null` marking a command boundary (; & | ( ) newline,
 * backtick, $( ). Quotes are honoured; an unclosed quote throws.
 */
export function tokenize(command) {
  const out = [];
  let word = null;
  const push = () => { if (word !== null) out.push(word); word = null; };
  const boundary = () => { push(); if (out.length && out[out.length - 1] !== null) out.push(null); };
  for (let i = 0; i < command.length; i += 1) {
    const c = command[i];
    if (c === '\'') {
      const end = command.indexOf('\'', i + 1);
      if (end < 0) throw new Error('unclosed single quote');
      word = (word ?? '') + command.slice(i + 1, end);
      i = end;
    } else if (c === '"') {
      let j = i + 1;
      let text = '';
      while (j < command.length && command[j] !== '"') {
        if (command[j] === '\\' && '"\\$`'.includes(command[j + 1] ?? '')) { text += command[j + 1]; j += 2; } else { text += command[j]; j += 1; }
      }
      if (j >= command.length) throw new Error('unclosed double quote');
      word = (word ?? '') + text;
      i = j;
    } else if (c === '\\' && i + 1 < command.length) {
      if (command[i + 1] !== '\n') word = (word ?? '') + command[i + 1];
      i += 1;
    } else if (c === '$' && command[i + 1] === '(') {
      boundary();
      i += 1;
    } else if (';&|()\n`'.includes(c)) {
      boundary();
    } else if (/\s/.test(c)) {
      push();
    } else {
      word = (word ?? '') + c;
    }
  }
  push();
  return out;
}

const isGh = (word) => /^gh(?:\.exe)?$/i.test(word.split(/[\\/]/).pop());
const SHELLS = /^(?:ba|z|da|k)?sh(?:\.exe)?$|^cmd(?:\.exe)?$/i;

/** The argument lists of every gh call in the command, including one nested in sh -c, eval or "$( )". */
export function ghCalls(command, depth = 0) {
  const words = tokenize(command);
  const calls = [];
  const segments = [[]];
  for (const w of words) (w === null ? segments.push([]) : segments[segments.length - 1].push(w));
  for (const seg of segments) {
    const at = seg.findIndex(isGh);
    if (at >= 0) calls.push(seg.slice(at + 1));
    if (depth >= 2) continue;
    seg.forEach((w, i) => {
      const prev = seg[i - 1] ?? '';
      const nested = (/^[-/]c$/i.test(prev) && SHELLS.test((seg[i - 2] ?? '').split(/[\\/]/).pop()))
        || (i > 0 && seg[0] === 'eval') || w.includes('$(') || w.includes('`');
      if (nested && /\s/.test(w)) calls.push(...ghCalls(w, depth + 1));
    });
  }
  return calls;
}

/** Reads `--flag value`, `--flag=value` and `-Fvalue` forms; returns every value given. */
function flagValues(args, names) {
  const values = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    for (const n of names) {
      if (a === n) { values.push(args[i + 1] ?? ''); i += 1; break; }
      if (n.startsWith('--') && a.startsWith(`${n}=`)) { values.push(a.slice(n.length + 1)); break; }
      if (!n.startsWith('--') && a.startsWith(n) && a.length > n.length) { values.push(a.slice(n.length)); break; }
    }
  }
  return values;
}

const API_VALUE_FLAGS = new Set(['-X', '--method', '-f', '--raw-field', '-F', '--field', '-H', '--header', '--input',
  '-q', '--jq', '-t', '--template', '--cache', '--hostname', '-p', '--preview']);
const CREATE_VALUE_FLAGS = new Set(['-R', '--repo', '-t', '--title', '-b', '--body', '-F', '--body-file', '-a',
  '--assignee', '-l', '--label', '-m', '--milestone', '-p', '--project', '-B', '--base', '-H', '--head', '-T',
  '--template', '-r', '--reviewer', '-e', '--editor']);

function positionals(args, valueFlags) {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    if (valueFlags.has(args[i])) i += 1;
    else if (!args[i].startsWith('-')) out.push(args[i]);
  }
  return out;
}

/**
 * What a gh call does, as far as this guard cares: null for anything that writes nothing it
 * covers, else { kind: 'create', group } or { kind: 'api', endpoint }.
 */
export function classify(args) {
  if (args.includes('--help') || args.includes('-h')) return null;
  const [group, sub] = positionals(args, CREATE_VALUE_FLAGS);
  if ((group === 'issue' || group === 'pr') && (sub === 'create' || sub === 'new')) {
    if (args.includes('--web') || args.includes('-w')) return null;
    return { kind: 'create', group };
  }
  if (group !== 'api') return null;
  const rest = args.slice(args.indexOf('api') + 1);
  const [endpoint = ''] = positionals(rest, API_VALUE_FLAGS);
  const methods = flagValues(rest, ['--method', '-X']).map((m) => m.toUpperCase());
  const fields = flagValues(rest, ['--raw-field', '--field', '-f', '-F']);
  const input = flagValues(rest, ['--input']).length > 0;
  const method = methods.at(-1) ?? (fields.length || input ? 'POST' : 'GET');
  if (method === 'GET') return null;
  if (endpoint.replace(/^\//, '') === 'graphql' && !input && !fields.some((f) => /\bmutation\b/.test(f))) return null;
  return { kind: 'api', endpoint };
}

/** The ops repo this command runs in: the nearest folder up to the git root that holds to-decide/. */
export function opsRepo(start) {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, 'to-decide'))) return dir;
    if (existsSync(join(dir, '.git'))) return null;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** Payload folders decide.mjs act wrote within FRESH_MINUTES that name a GitHub repository. */
export function freshPayloads(root, now = new Date()) {
  if (!existsSync(root)) return [];
  const out = [];
  for (const name of readdirSync(root)) {
    const dir = join(root, name);
    const repoFile = join(dir, 'repo.txt');
    if (!existsSync(repoFile)) continue;
    const age = now.getTime() - statSync(repoFile).mtimeMs;
    if (age < 0 || age > FRESH_MINUTES * 60_000) continue;
    const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8').trim() : null);
    out.push({ dir, repo: read('repo.txt'), subject: read('subject.txt') });
  }
  return out;
}

/** A path, or text holding one, as the guard compares it: forward slashes; on Windows a Git Bash /c/ turned into c:/ and case folded. */
export function normPath(p, platform = process.platform) {
  let s = p.replace(/\\/g, '/');
  if (platform === 'win32') s = s.replace(/(^|[\s"'(=])\/([a-zA-Z])\//g, '$1$2:/').toLowerCase();
  return s.replace(/\/+$/, '');
}

function createMatches(args, payload, platform) {
  const repo = flagValues(args, ['--repo', '-R']).at(-1);
  if (!repo || repo.toLowerCase() !== payload.repo.toLowerCase()) return false;
  if (flagValues(args, ['--body', '-b']).length) return false;
  const bodyFile = flagValues(args, ['--body-file', '-F']).at(-1);
  const wanted = `${normPath(payload.dir, platform)}/body.txt`;
  if (!bodyFile || normPath(bodyFile, platform) !== wanted) return false;
  const title = flagValues(args, ['--title', '-t']).at(-1);
  if (title === undefined || payload.subject === null) return false;
  if (title.includes('$')) return normPath(title, platform).includes(`${normPath(payload.dir, platform)}/subject.txt`);
  return title.trim() === payload.subject;
}

function apiMatches(endpoint, payload) {
  const m = /^\/?repos\/[^/]+\/([^/?]+)/i.exec(endpoint);
  return Boolean(m) && m[1].toLowerCase() === payload.repo.split('/').pop().toLowerCase();
}

/**
 * The guard's verdict on one hook input: { block: false } or { block: true, reason }.
 * Options let tests pass their own environment, payload folder, clock and platform.
 */
export function guard(input, { env = process.env, payloadRoot = DEFAULT_PAYLOAD_ROOT, now = new Date(), platform = process.platform } = {}) {
  if (input?.tool_name !== 'Bash') return { block: false };
  const command = String(input.tool_input?.command ?? '');
  let calls;
  try {
    calls = ghCalls(command).map((args) => ({ args, what: classify(args) })).filter((c) => c.what);
  } catch {
    if (RAW_GH_WRITE.test(command) && opsRepo(input.cwd || env.CLAUDE_PROJECT_DIR || process.cwd())) {
      return { block: true, reason: `Ops outbox guard: this command could not be parsed, and it may write to GitHub from an ops repo. Write the gh call plainly. ${HOW}` };
    }
    return { block: false };
  }
  if (!calls.length) return { block: false };
  if (!opsRepo(input.cwd || env.CLAUDE_PROJECT_DIR || process.cwd())) return { block: false };
  if (env.CLAUDE_UNWATCHED && env.CLAUDE_UNWATCHED !== '0') {
    return { block: true, reason: 'Ops outbox guard: an unattended run (CLAUDE_UNWATCHED is set) writes nothing to GitHub from an ops repo; ops:decide says unattended runs act on nothing. Leave the step as an outbox item.' };
  }
  if (input.agent_id) {
    return { block: true, reason: 'Ops outbox guard: a subagent writes nothing to GitHub from an ops repo; ops:decide says subagents act on nothing. Name the step in your summary as an outbox item for the session to walk.' };
  }
  const payloads = freshPayloads(payloadRoot, now);
  for (const { args, what } of calls) {
    const ok = what.kind === 'create'
      ? payloads.some((p) => createMatches(args, p, platform))
      : payloads.some((p) => apiMatches(what.endpoint, p));
    if (!ok) {
      const detail = what.kind === 'create'
        ? `gh ${what.group} create must name --repo, --title and --body-file exactly as a payload from the last ${FRESH_MINUTES} minutes holds them (repo.txt, subject.txt, body.txt)`
        : `gh api may write only under repos/<owner>/<name> of a repository a payload from the last ${FRESH_MINUTES} minutes names`;
      return { block: true, reason: `Ops outbox guard: no approved payload matches this call; ${detail}. ${HOW}` };
    }
  }
  return { block: false };
}

const invoked = process.argv[1] ? resolve(process.argv[1]).toLowerCase() : '';
if (invoked === fileURLToPath(import.meta.url).toLowerCase()) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => { raw += chunk; });
  process.stdin.on('end', () => {
    let verdict;
    try {
      verdict = guard(JSON.parse(raw));
    } catch {
      verdict = RAW_GH_WRITE.test(raw)
        ? { block: true, reason: `Ops outbox guard: the hook input could not be read, and the command may write to GitHub. ${HOW}` }
        : { block: false };
    }
    if (verdict.block) {
      process.stderr.write(`${verdict.reason}\n`);
      process.exitCode = 2;
    }
  });
}
