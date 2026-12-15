// Reads one to-decide item and checks it against the shared format and its kind's own fields.
// Nothing here looks outside the item file: the registry, the channels page and HALT are gate.mjs's.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ACT_TABLE, ACTS, GITHUB_ACTS, LANES, SUBJECT_ACTS } from './acts.mjs';

export const KINDS = ['outbox', 'question'];

const COMMON_KEYS = ['id', 'kind', 'title', 'created', 'expires', 'blocks', 'effort', 'recommendation', 'state'];
const KIND_KEYS = {
  outbox: ['channel', 'lane', 'act', 'target', 'to', 'link', 'reply-expected', 'goal', 'guessed', 'left', 'reader',
    'approved', 'approved-sha256'],
  question: ['from', 'discuss', 'answered', 'answer'],
};
const REQUIRED = {
  common: ['id', 'kind', 'title', 'created', 'effort', 'recommendation', 'state'],
  outbox: ['expires', 'channel', 'lane', 'act', 'target', 'reply-expected', 'goal'],
  question: ['from', 'discuss'],
};
const END_STATES = {
  outbox: ['executed', 'handed-over', 'dropped', 'expired', 'withdrawn'],
  question: ['answered', 'dropped', 'withdrawn'],
};
const STAMP_KEYS = ['created', 'expires', 'answered', 'approved'];
const LEFT_WORDS = ['account', 'login', 'payment'];
const NEVER_FILL = ['terms', 'consent', 'privacy', 'newsletter', 'marketing', 'password', 'payment', 'card'];
const ID_PATTERN = /^\d{4}-\d{2}-\d{2}_[a-z0-9-]+$/;
// The lookbehind starts a match only where a run of address characters starts, so a long run
// without @ is scanned once, not once from each of its characters.
const EMAIL_LIKE = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
/** A frontmatter line longer than this is refused unread: every value fits on one short line. */
export const MAX_FRONTMATTER_LINE = 2000;
const OPTION_LINE = /^- \*\*(.+?)\*\*: buys (.+?); costs (.+)$/;
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
export const LINK_PLACEHOLDER = '{link}';

/** Parses a UTC stamp written as YYYY-MM-DDTHH:MMZ; returns a Date, or null if it is not one. */
export function parseStamp(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})Z$/.exec(value ?? '');
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi));
  const same = date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
    && date.getUTCHours() === h && date.getUTCMinutes() === mi;
  return same ? date : null;
}

export function formatStamp(date) {
  return `${date.toISOString().slice(0, 16)}Z`;
}

export function normaliseNewlines(text) {
  return text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

/** Orders two strings by code unit, the same on every machine (no locale). */
export function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A comma-separated key value as a list of trimmed, non-empty names. */
export function listOf(value) {
  return (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

export function readItem(path) {
  return parseItem(readFileSync(path, 'utf8'), path);
}

export function parseItem(raw, path) {
  const text = normaliseNewlines(raw);
  const errors = [];
  const fields = {};
  const lines = text.split('\n');
  let body = '';
  if (lines[0] !== '---') {
    errors.push('the file does not start with a --- frontmatter line');
  } else {
    const end = lines.indexOf('---', 1);
    if (end === -1) {
      errors.push('the frontmatter is not closed with a --- line');
    } else {
      for (const line of lines.slice(1, end)) {
        if (line.trim() === '') continue;
        if (line.length > MAX_FRONTMATTER_LINE) {
          const key = /^([a-z][a-z0-9-]*):/.exec(line)?.[1] ?? `"${line.slice(0, 40)}…"`;
          errors.push(`frontmatter line ${key} is longer than ${MAX_FRONTMATTER_LINE} characters; every value fits on one short line`);
          continue;
        }
        const m = /^([a-z][a-z0-9-]*):(?: (.*))?$/.exec(line);
        if (!m) {
          errors.push(`frontmatter line "${line.trim()}" is not one "key: value" line (multi-line or malformed)`);
          continue;
        }
        const key = m[1];
        const value = (m[2] ?? '').trim();
        if (key in fields) errors.push(`key ${key} appears twice`);
        else if (/^[|>][-+]?$/.test(value)) errors.push(`key ${key} is multi-line; every value fits on its line`);
        fields[key] = value;
      }
      body = lines.slice(end + 1).join('\n');
    }
  }
  const sections = parseSections(body, errors);
  const form = 'Form' in sections ? parseForm(sections.Form, errors) : [];
  return { path, stem: basename(path).replace(/\.md$/, ''), fields, sections, form, errors };
}

function parseSections(body, errors) {
  const sections = {};
  let name = null;
  let buffer = [];
  const flush = () => {
    if (name === null) return;
    if (name in sections) errors.push(`section ## ${name} appears twice`);
    else sections[name] = trimBlankLines(buffer);
  };
  for (const line of body.split('\n')) {
    const heading = /^## (.+?)\s*$/.exec(line);
    if (heading) {
      flush();
      name = heading[1];
      buffer = [];
    } else if (name !== null) {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

function trimBlankLines(lines) {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === '') start += 1;
  while (end > start && lines[end - 1].trim() === '') end -= 1;
  return lines.slice(start, end).join('\n');
}

function parseForm(text, errors) {
  const form = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const split = line.indexOf(': ');
    let name;
    let value;
    if (split > 0) {
      name = line.slice(0, split).trim();
      value = line.slice(split + 2);
    } else if (/^[^:]+:\s*$/.test(line)) {
      name = line.slice(0, line.indexOf(':')).trim();
      value = '';
    } else {
      errors.push(`## Form line "${line}" is not "field: value"`);
      continue;
    }
    if (form.some((f) => f.name.toLowerCase() === name.toLowerCase())) errors.push(`## Form field ${name} appears twice`);
    else form.push({ name, value });
  }
  return form;
}

export function formValue(item, name) {
  return item.form.find((f) => f.name.toLowerCase() === name.toLowerCase())?.value;
}

/** The options of a question, as written in its ## Options section. */
export function optionsOf(item) {
  return (item.sections.Options ?? '').split('\n').filter((l) => l.trim() !== '').map((line) => {
    const m = OPTION_LINE.exec(line.trim());
    return m ? { label: m[1].trim(), buys: m[2].trim(), costs: m[3].trim(), line } : { label: null, line };
  });
}

/** The option the recommendation names first; null when it names none. */
export function recommendedOption(item) {
  const text = (item.fields.recommendation ?? '').toLowerCase();
  let best = null;
  for (const option of optionsOf(item)) {
    if (!option.label) continue;
    const at = text.indexOf(option.label.toLowerCase());
    if (at === -1) continue;
    if (!best || at < best.at || (at === best.at && option.label.length > best.option.label.length)) best = { at, option };
  }
  return best?.option ?? null;
}

/** Every format problem of an item, as plain sentences; an empty list means it passes. */
export function checkItem(item) {
  const errors = [...item.errors];
  const f = item.fields;
  if (!KINDS.includes(f.kind)) {
    errors.push(`kind must be outbox or question, not "${f.kind ?? ''}"`);
    return errors;
  }
  const known = new Set([...COMMON_KEYS, ...KIND_KEYS[f.kind]]);
  for (const key of Object.keys(f)) if (!known.has(key)) errors.push(`key ${key} is not a ${f.kind} key`);
  for (const key of [...REQUIRED.common, ...REQUIRED[f.kind]]) {
    if (!f[key]) errors.push(`key ${key} is missing or empty`);
  }
  for (const [key, value] of Object.entries(f)) {
    if (EMAIL_LIKE.test(value)) errors.push(`key ${key} holds an email address; an address is passed at the walk, never written`);
  }
  if (f.id && !ID_PATTERN.test(f.id)) errors.push(`id ${f.id} is not YYYY-MM-DD_<slug> with the slug in a-z, 0-9 and -`);
  if (f.id && f.id !== item.stem) errors.push(`id ${f.id} differs from the file name ${item.stem}`);
  for (const key of STAMP_KEYS) {
    if (f[key] && !parseStamp(f[key])) errors.push(`${key} "${f[key]}" is not a UTC time written as 2026-11-23T09:30Z`);
  }
  if (f.effort && !/^[1-9]\d*$/.test(f.effort)) errors.push('effort must be a positive whole number of seconds');
  if (f.state && f.state !== 'open' && !END_STATES[f.kind].includes(f.state)) {
    errors.push(`state ${f.state} is not open or one of ${END_STATES[f.kind].join(', ')}`);
  }
  for (const name of ['What', 'Why']) if (!item.sections[name]) errors.push(`## ${name} is missing or empty`);
  errors.push(...(f.kind === 'outbox' ? checkOutboxFormat(item) : checkQuestionFormat(item)));
  return errors;
}

function checkOutboxFormat(item) {
  const errors = [];
  const f = item.fields;
  if (f.lane && !LANES.includes(f.lane)) errors.push(`lane ${f.lane} is not one of ${LANES.join(', ')}`);
  if (f.act && !ACTS.includes(f.act)) errors.push(`act ${f.act} is not one of ${ACTS.join(', ')}`);
  if (f['reply-expected'] && !['yes', 'no'].includes(f['reply-expected'])) errors.push('reply-expected must be yes or no');
  if (f.target) {
    if (GITHUB_ACTS.includes(f.act) && !REPO_PATTERN.test(f.target)) errors.push(`target of a ${f.act} must be owner/name, not ${f.target}`);
    if (!GITHUB_ACTS.includes(f.act) && !isHttpsUrl(f.target)) errors.push(`target must be an https URL, not ${f.target}`);
  }
  if (f.link && !isHttpUrl(f.link)) errors.push(`link must be an http or https URL, not ${f.link}`);
  if (f['approved-sha256'] && !/^[0-9a-f]{64}$/.test(f['approved-sha256'])) errors.push('approved-sha256 is not a SHA-256 hex digest');
  if (f.act === 'email') {
    if (!/^resolve at card: https:\/\/\S+$/.test(f.to ?? '')) errors.push('to of an email must read "resolve at card: <URL of the page that publishes the address>"');
  } else if (f.to) {
    errors.push('to is only for an email; leave it empty');
  }
  const outgoing = [item.sections.Subject, item.sections.Text, ...item.form.map((x) => x.value)].filter(Boolean);
  const usesLink = outgoing.some((t) => t.includes(LINK_PLACEHOLDER));
  if (f.link && !usesLink && f.act !== 'none') errors.push('link is set but no {link} marks where it goes');
  if (!f.link && usesLink) errors.push('{link} is used but link is empty');
  if (SUBJECT_ACTS.includes(f.act) && !item.sections.Subject) errors.push(`## Subject is missing; a ${f.act} needs one`);
  if (ACT_TABLE[f.act]?.text && !item.sections.Text) errors.push('## Text is missing or empty');
  if (f.act === 'form' && item.form.length === 0) errors.push('## Form is missing; a form needs its fields');
  if (f.act === 'github-pr') {
    for (const name of ['path', 'after', 'entry']) {
      if (!formValue(item, name)) errors.push(`a github-pr needs ${name} in ## Form; ${name} is missing or empty`);
    }
  }
  errors.push(...checkGuessedAndLeft(item));
  for (const { name, value } of item.form) {
    const folded = name.toLowerCase();
    const word = NEVER_FILL.find((w) => folded.includes(w));
    if (word && value.trim() !== '') errors.push(`field "${name}" (${word}) is never filled by an agent; leave it empty and list it under left`);
  }
  return errors;
}

function checkGuessedAndLeft(item) {
  const errors = [];
  const formNames = item.form.map((x) => x.name.toLowerCase());
  for (const name of listOf(item.fields.guessed)) {
    const lower = name.toLowerCase();
    const isSection = (lower === 'subject' && item.sections.Subject) || (lower === 'text' && item.sections.Text);
    if (!isSection && !formNames.includes(lower)) errors.push(`guessed names ${name}, which is not subject, text or a ## Form field`);
  }
  for (const name of listOf(item.fields.left)) {
    const lower = name.toLowerCase();
    if (LEFT_WORDS.includes(lower)) continue;
    if (!formNames.includes(lower)) errors.push(`left names ${name}, which is neither a ## Form field nor one of ${LEFT_WORDS.join(', ')}`);
    else if (formValue(item, name).trim() !== '') errors.push(`left names ${name}, which holds a value; a field left for the owner stays empty`);
  }
  return errors;
}

function checkQuestionFormat(item) {
  const errors = [];
  const f = item.fields;
  const options = optionsOf(item);
  for (const option of options) {
    if (!option.label) errors.push(`option line "${option.line.trim()}" is not "- **<label>**: buys …; costs …"`);
  }
  if (options.length < 2 || options.length > 4) errors.push(`a question has 2 to 4 options in ## Options, not ${options.length}`);
  if (!item.sections.Question) errors.push('## Question is missing or empty');
  if (f.recommendation && options.some((o) => o.label) && !recommendedOption(item)) {
    errors.push('the recommendation names none of the options');
  }
  if (f.from) {
    if (/^([/\\]|[A-Za-z]:)/.test(f.from)) errors.push(`from ${f.from} is absolute; write the path from the repo's root`);
    else if (f.from.split(/[/\\]/).includes('..')) errors.push(`from ${f.from} leaves the repo`);
  }
  if (f.discuss && !['yes', 'no'].includes(f.discuss)) errors.push('discuss must be yes or no');
  return errors;
}

// A host, then nothing or a path, query or fragment, with no whitespace anywhere. The host and the
// rest cannot overlap, so a long value fails in one pass.
function isHttpsUrl(value) {
  return /^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/.test(value);
}

function isHttpUrl(value) {
  return /^https?:\/\/[^\s/?#]+(?:[/?#]\S*)?$/.test(value);
}
