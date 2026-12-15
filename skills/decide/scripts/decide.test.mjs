// Tests for decide.mjs. Run with `node --test "skills/decide/scripts/*.test.mjs"` from the plugin's root.
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync, unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  main, readItem, checkItem, orderItems, outgoingHash, buildLinks, applyListEntry,
} from './decide.mjs';
import { parseRegistry, parseTables } from './lib/project.mjs';
import { ACT_TABLE, ACTS_BY_LANE, ONE_TAP_ACTS } from './lib/acts.mjs';
import { effectiveCeiling, staleFrom } from './lib/gate.mjs';
import { DEFAULT_PAYLOAD_ROOT, FRESH_MINUTES, GH_ACTS, PAYLOAD_FILES } from './lib/payload.mjs';
import { isEntryPoint } from './lib/entry.mjs';
import { guard } from '../../../hooks/outbox-guard.mjs';

/** How long before a shipped registry row goes stale its test starts failing, for the maintainer to re-date it. */
const REFRESH_WARNING_DAYS = 42;

const here = dirname(fileURLToPath(import.meta.url));
const registryPath = join(here, 'fixtures', 'registry.md');
const NOW = new Date('2026-11-23T12:00:00Z');

const PAGE_ROWS = [
  ['github-curated-list', 'one-tap'], ['github-own-issue', 'one-tap'], ['github-own-release', 'handoff'],
  ['submission-email', 'handoff'], ['directory-form', 'handoff'], ['reddit-post', 'handoff'],
  ['hn-show', 'research'], ['dev-article', 'handoff'], ['long-template', 'handoff'], ['old-channel', 'handoff'],
  ['capped', 'research'], ['all-acts', 'one-tap'], ['broken-ceiling', 'handoff'], ['broken-act', 'handoff'],
  ['broken-tracking', 'handoff'], ['broken-date', 'handoff'], ['short-row', 'handoff'], ['weird-lane', 'sideways'],
];

function channelsPage({ gmail = 'Gmail account: 1', ownRepos = 'Own repos: me/proj, Me/Other', rows = PAGE_ROWS } = {}) {
  return [
    '# Outbox channels', '', 'Site: https://example.org', ownRepos, 'Numbers repo: me/proj', 'Voice file: voice.md',
    'Audience: charter.md', 'Owner:', 'Sign-off: Odin', gmail, '',
    '| channel | lane | notes |', '|---|---|---|', ...rows.map(([c, l]) => `| ${c} | ${l} | |`), '',
  ].join('\n');
}

function itemText(fields, sections) {
  const fm = Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => (v === '' ? `${k}:` : `${k}: ${v}`));
  const body = Object.entries(sections).filter(([, v]) => v !== undefined).map(([k, v]) => `## ${k}\n\n${v}\n`);
  return ['---', ...fm, '---', '', ...body].join('\n');
}

function outbox(id, fields = {}, sections = {}) {
  return itemText({
    id, kind: 'outbox', title: 'Post the launch note', created: '2026-11-23T08:00Z', expires: '2026-12-20T08:00Z',
    blocks: '', effort: '20', recommendation: 'Approve: the subreddit asked for tools like this.', state: 'open',
    channel: 'reddit-post', lane: 'handoff', act: 'link', target: 'https://www.reddit.com/r/example', to: '',
    link: 'https://example.org', 'reply-expected': 'no', goal: 'first readers', guessed: '', left: '', ...fields,
  }, {
    What: 'A post in r/example.', Why: 'Its weekly thread asks for tools like this one.',
    Subject: 'A calmer news reader', Text: 'I built this. Try it: {link}', ...sections,
  });
}

function emailItem(id, fields = {}, sections = {}) {
  return outbox(id, {
    channel: 'submission-email', act: 'email', target: 'https://news.example.org/submit',
    to: 'resolve at card: https://news.example.org/submit', ...fields,
  }, { Subject: 'Tip: a calmer news reader', Text: 'Hello,\n\nA tool for you: {link}\n\nOdin', ...sections });
}

function formItem(id, fields = {}, sections = {}) {
  return outbox(id, {
    channel: 'directory-form', act: 'form', target: 'https://dir.example.org/add', guessed: 'category', ...fields,
  }, {
    Subject: undefined, Text: undefined,
    Form: 'name: Actually Relevant\nwebsite: {link}\ncategory: News\nAccept terms:', ...sections,
  });
}

function prItem(id, fields = {}, sections = {}) {
  return outbox(id, {
    channel: 'github-curated-list', lane: 'one-tap', act: 'github-pr', target: 'someone/awesome-news',
    'reply-expected': 'yes', ...fields,
  }, {
    Subject: 'Add Actually Relevant', Text: 'Adds one entry. I built this.',
    Form: 'path: README.md\nafter: - [Alpha](https://alpha.example) - First.\nentry: - [Actually Relevant]({link}) - Calm news.',
    ...sections,
  });
}

function question(id, fields = {}, sections = {}) {
  return itemText({
    id, kind: 'question', title: 'Who is the first issue for?', created: '2026-11-23T08:00Z', blocks: '', effort: '20',
    recommendation: 'Teachers, because they asked first.', state: 'open', from: 'backlog/growth.md', discuss: 'no', ...fields,
  }, {
    What: 'The audience of the first newsletter issue.', Why: 'It sets the voice for the next ones.',
    Options: '- **Teachers**: buys a clear voice; costs other readers\n- **Everyone**: buys reach; costs focus',
    Question: 'Who should the first issue speak to?', ...sections,
  });
}

let payloadRoot;
beforeEach(() => { payloadRoot = mkdtempSync(join(tmpdir(), 'decide-payload-')); });

function project({ channels = channelsPage(), halt = false, ledger, items = {}, archive = {}, raw = {} } = {}) {
  const td = join(mkdtempSync(join(tmpdir(), 'decide-test-')), 'to-decide');
  for (const dir of ['items', 'archive', 'outbox']) mkdirSync(join(td, dir), { recursive: true });
  if (channels !== null) writeFileSync(join(td, 'outbox', 'channels.md'), channels);
  if (halt) writeFileSync(join(td, 'outbox', 'HALT'), '');
  if (ledger) writeFileSync(join(td, 'outbox', 'ledger.md'), ledger);
  for (const [id, text] of Object.entries(items)) writeFileSync(join(td, 'items', `${id}.md`), text);
  for (const [id, text] of Object.entries(archive)) writeFileSync(join(td, 'archive', `${id}.md`), text);
  for (const [name, text] of Object.entries(raw)) writeFileSync(join(td, 'items', name), text);
  return td;
}

function run(args, opts = {}) {
  return main(args, { registryPath, now: NOW, payloadRoot, ...opts });
}

function only(id, text, opts = {}) {
  const td = project({ ...opts, items: { [id]: text, ...(opts.items ?? {}) } });
  return { td, path: join(td, 'items', `${id}.md`) };
}

function hashOf(out) {
  const m = /^sha256: ([0-9a-f]{64})$/m.exec(out);
  return m ? m[1] : null;
}

function checked(text, id = '2026-11-23_x') {
  const td = project({ items: { [id]: text } });
  return checkItem(readItem(join(td, 'items', `${id}.md`)));
}

const ID = '2026-11-23_launch-post';

describe('common format', () => {
  test('a valid outbox item and a valid question pass, also with their end keys', () => {
    assert.deepEqual(checked(outbox('2026-11-23_x')), []);
    assert.deepEqual(checked(question('2026-11-23_x')), []);
    assert.deepEqual(checked(outbox('2026-11-23_x', {
      state: 'executed', approved: '2026-11-23T12:00Z', 'approved-sha256': 'a'.repeat(64),
    })), []);
    assert.deepEqual(checked(question('2026-11-23_x', {
      state: 'answered', answered: '2026-11-23T12:00Z', answer: 'Teachers',
    }, { Answer: 'Teachers, with one line for parents.' })), []);
  });

  test('refuses an unknown kind and a key unknown for the kind', () => {
    assert.match(checked(outbox('2026-11-23_x', { kind: 'memo' })).join('\n'), /kind/);
    assert.match(checked(outbox('2026-11-23_x', { from: 'backlog/a.md' })).join('\n'), /from/);
    assert.match(checked(question('2026-11-23_x', { channel: 'hn-show' })).join('\n'), /channel/);
  });

  for (const key of ['title', 'created', 'effort', 'recommendation']) {
    test(`refuses a missing ${key}`, () => {
      assert.match(checked(question('2026-11-23_x', { [key]: undefined })).join('\n'), new RegExp(key));
    });
  }

  test('refuses multi-line values', () => {
    const block = question('2026-11-23_x', { recommendation: '|' });
    assert.match(checked(block).join('\n'), /multi-line/);
    const continued = question('2026-11-23_x').replace('discuss: no', 'discuss: no\n  and more');
    assert.notDeepEqual(checked(continued), []);
  });

  test('refuses an email-like string in the frontmatter', () => {
    assert.match(checked(question('2026-11-23_x', { blocks: 'reply to jane@example.org' })).join('\n'), /email/);
  });

  test('refuses an overlong frontmatter line at once, without scanning it', () => {
    const long = 'a'.repeat(80_000);
    const started = Date.now();
    const errors = checked(outbox('2026-11-23_x', { goal: long, target: `https://${long} x`, link: `https://${long} x` })).join('\n');
    assert.ok(Date.now() - started < 1000, `took ${Date.now() - started} ms`);
    assert.match(errors, /frontmatter line goal is longer than \d+ characters/);
    assert.match(errors, /frontmatter line target is longer/);
  });

  test('a long value under the limit is still checked, and quickly', () => {
    const long = 'a'.repeat(1_900);
    const started = Date.now();
    const errors = checked(outbox('2026-11-23_x', { goal: long, target: `https://${long} x` })).join('\n');
    assert.ok(Date.now() - started < 1000, `took ${Date.now() - started} ms`);
    assert.match(errors, /target must be an https URL/);
    assert.doesNotMatch(errors, /goal/);
  });

  test('the email and URL checks stay linear on long values that reach them past the parser', () => {
    // The line cap keeps such values out of a file; this hands them to checkItem directly, so a
    // return of the backtracking regexes shows here as a timeout.
    const td = project({ items: { '2026-11-23_x': outbox('2026-11-23_x') } });
    const item = readItem(join(td, 'items', '2026-11-23_x.md'));
    const long = 'a'.repeat(80_000);
    Object.assign(item.fields, { goal: long, blocks: `${long}@`, target: `https://${long} x`, link: `http://${long} x` });
    const started = Date.now();
    const errors = checkItem(item).join('\n');
    assert.ok(Date.now() - started < 1000, `took ${Date.now() - started} ms`);
    assert.match(errors, /target must be an https URL/);
    assert.match(errors, /link must be an http or https URL/);
    assert.doesNotMatch(errors, /email/);
  });

  test('refuses a missing ## What or ## Why', () => {
    assert.match(checked(question('2026-11-23_x', {}, { What: undefined })).join('\n'), /What/);
    assert.match(checked(question('2026-11-23_x', {}, { Why: undefined })).join('\n'), /Why/);
  });

  test('refuses a malformed date and a malformed effort', () => {
    assert.match(checked(question('2026-11-23_x', { created: '2026-11-23 08:00' })).join('\n'), /created/);
    assert.match(checked(question('2026-11-23_x', { created: '2026-02-30T08:00Z' })).join('\n'), /created/);
    for (const effort of ['0', '-5', '1.5', 'quick']) {
      assert.match(checked(question('2026-11-23_x', { effort })).join('\n'), /effort/);
    }
  });

  test('refuses an id that differs from the file name or breaks its pattern', () => {
    assert.match(checked(question('2026-11-23_other')).join('\n'), /id/);
    assert.match(checked(question('2026-11-23_Bad_Slug'), '2026-11-23_Bad_Slug').join('\n'), /id/);
  });

  test('card refuses an id archive/ already holds', () => {
    const td = project({ items: { [ID]: question(ID) }, archive: { [ID]: question(ID) } });
    const r = run(['card', join(td, 'items', `${ID}.md`)]);
    assert.equal(r.code, 1);
    assert.match(r.out, /archive/);
  });

  test('expires is required for outbox items and optional for questions', () => {
    assert.match(checked(outbox('2026-11-23_x', { expires: undefined })).join('\n'), /expires/);
    assert.deepEqual(checked(question('2026-11-23_x', { expires: undefined })), []);
    assert.deepEqual(checked(question('2026-11-23_x', { expires: '2026-11-30T08:00Z' })), []);
  });

  test('withdrawn is an end state of both kinds; the other kind\'s end state is refused', () => {
    assert.deepEqual(checked(outbox('2026-11-23_x', { state: 'withdrawn' })), []);
    assert.deepEqual(checked(question('2026-11-23_x', { state: 'withdrawn' })), []);
    assert.match(checked(outbox('2026-11-23_x', { state: 'answered' })).join('\n'), /state/);
    assert.match(checked(question('2026-11-23_x', { state: 'executed' })).join('\n'), /state/);
  });
});

describe('question format', () => {
  const opt = (n) => Array.from({ length: n }, (_, i) => `- **Option ${i + 1}**: buys b${i}; costs c${i}`).join('\n');
  test('2 and 4 options pass; 1 and 5 are refused', () => {
    const rec = { recommendation: 'Option 1, the cheapest.' };
    assert.deepEqual(checked(question('2026-11-23_x', rec, { Options: opt(2) })), []);
    assert.deepEqual(checked(question('2026-11-23_x', rec, { Options: opt(4) })), []);
    assert.match(checked(question('2026-11-23_x', rec, { Options: opt(1) })).join('\n'), /option/i);
    assert.match(checked(question('2026-11-23_x', rec, { Options: opt(5) })).join('\n'), /option/i);
  });

  test('refuses an option line without buys and costs', () => {
    const options = '- **Teachers**: a clear voice\n- **Everyone**: buys reach; costs focus';
    assert.match(checked(question('2026-11-23_x', {}, { Options: options })).join('\n'), /buys/);
  });

  test('refuses a recommendation that names no option, and a missing question', () => {
    assert.match(checked(question('2026-11-23_x', { recommendation: 'Parents.' })).join('\n'), /recommendation/);
    assert.match(checked(question('2026-11-23_x', {}, { Question: undefined })).join('\n'), /Question/);
  });

  test('refuses a from that is empty, absolute or leaves the repo', () => {
    for (const from of ['', '/etc/passwd', 'C:/x/y.md', '../other/backlog.md', 'backlog/../../x.md']) {
      assert.match(checked(question('2026-11-23_x', { from })).join('\n'), /from/, from);
    }
  });

  test('refuses discuss other than yes or no', () => {
    assert.match(checked(question('2026-11-23_x', { discuss: 'maybe' })).join('\n'), /discuss/);
  });

  test('card refuses --to on a question', () => {
    const { path } = only(ID, question(ID));
    const r = run(['card', path, '--to', 'a@example.org']);
    assert.equal(r.code, 1);
  });

  test('a question past expires prints, marked overdue, and HALT does not touch it', () => {
    const { path } = only(ID, question(ID, { expires: '2026-11-20T08:00Z' }), { halt: true });
    const r = run(['card', path]);
    assert.equal(r.code, 0);
    assert.match(r.out, /Overdue/);
    assert.doesNotMatch(r.out, /Paused/);
  });
});

describe('order (list)', () => {
  function listed(items, args = []) {
    const td = project({ items });
    const r = run(['list', td, ...args]);
    const order = [...r.out.matchAll(/^\d+\. (\S+) · (\S+)/gm)].map((m) => `${m[1]} ${m[2]}`);
    return { r, order };
  }

  test('lands items in tiers due, blocking, quick, rest, and counts each once', () => {
    const items = {
      '2026-11-23_rest': question('2026-11-23_rest', { effort: '300' }),
      '2026-11-23_quick': question('2026-11-23_quick', { effort: '10' }),
      '2026-11-23_blocking': question('2026-11-23_blocking', { effort: '300', blocks: 'the newsletter plan' }),
      '2026-11-23_due-and-blocking': question('2026-11-23_due-and-blocking', {
        effort: '300', blocks: 'the launch', expires: '2026-11-24T08:00Z',
      }),
      '2026-11-23_overdue': question('2026-11-23_overdue', { effort: '300', expires: '2026-11-20T08:00Z' }),
    };
    const { r, order } = listed(items);
    assert.equal(r.code, 0);
    assert.deepEqual(order, [
      'due 2026-11-23_overdue', 'due 2026-11-23_due-and-blocking', 'blocking 2026-11-23_blocking',
      'quick 2026-11-23_quick', 'rest 2026-11-23_rest',
    ]);
    assert.match(r.out, /open 5 \(outbox 0, question 5\)/);
    assert.match(r.out, /due 2/);
    assert.match(r.out, /overdue 1/);
    assert.match(r.out, /blocking 1/);
    assert.match(r.out, /quick 1/);
  });

  test('a discuss item with small effort is never quick and comes last in its tier', () => {
    const { order } = listed({
      '2026-11-23_talk': question('2026-11-23_talk', { effort: '5', discuss: 'yes' }),
      '2026-11-23_slow': question('2026-11-23_slow', { effort: '900' }),
      '2026-11-23_fast': question('2026-11-23_fast', { effort: '5' }),
    });
    assert.deepEqual(order, ['quick 2026-11-23_fast', 'rest 2026-11-23_slow', 'rest 2026-11-23_talk']);
  });

  test('within a tier: earliest expires, none last, then created, then id', () => {
    const { order } = listed({
      '2026-11-23_b': question('2026-11-23_b', { effort: '300', created: '2026-11-21T08:00Z' }),
      '2026-11-23_a': question('2026-11-23_a', { effort: '300', created: '2026-11-21T08:00Z' }),
      '2026-11-23_old': question('2026-11-23_old', { effort: '300', created: '2026-11-20T08:00Z' }),
      '2026-11-23_late': question('2026-11-23_late', { effort: '300', expires: '2026-12-30T08:00Z' }),
      '2026-11-23_soon': question('2026-11-23_soon', { effort: '300', expires: '2026-12-01T08:00Z' }),
    });
    assert.deepEqual(order, [
      'rest 2026-11-23_soon', 'rest 2026-11-23_late', 'rest 2026-11-23_old', 'rest 2026-11-23_a', 'rest 2026-11-23_b',
    ]);
  });

  test('--due-hours and --quick-seconds move items between tiers', () => {
    const items = {
      '2026-11-23_week': question('2026-11-23_week', { effort: '60', expires: '2026-11-28T08:00Z' }),
    };
    assert.deepEqual(listed(items).order, ['rest 2026-11-23_week']);
    assert.deepEqual(listed(items, ['--due-hours', '168']).order, ['due 2026-11-23_week']);
    assert.deepEqual(listed(items, ['--quick-seconds', '60']).order, ['quick 2026-11-23_week']);
  });

  test('expired outbox items are counted for archiving, and a malformed item is listed as failing', () => {
    const { r, order } = listed({
      '2026-11-23_gone': outbox('2026-11-23_gone', { expires: '2026-11-22T08:00Z' }),
      '2026-11-23_live': outbox('2026-11-23_live'),
      '2026-11-23_broken': question('2026-11-23_broken', { effort: 'soon' }),
    });
    assert.deepEqual(order, ['quick 2026-11-23_live']);
    assert.match(r.out, /^expired · 2026-11-23_gone/m);
    assert.match(r.out, /^failing · 2026-11-23_broken · .*effort/m);
    assert.match(r.out, /expired 1/);
    assert.match(r.out, /failing 1/);
    assert.match(r.out, /open 3 \(outbox 2, question 1\)/);
  });

  test('orderItems is usable on its own', () => {
    const td = project({ items: { '2026-11-23_q': question('2026-11-23_q', { effort: '5' }) } });
    const item = readItem(join(td, 'items', '2026-11-23_q.md'));
    const { order } = orderItems([item], { now: NOW });
    assert.equal(order[0].tier, 'quick');
  });

  test('a usage error exits 3', () => {
    assert.equal(run(['list']).code, 3);
    assert.equal(run(['list', 'x', '--due-hours', 'soon']).code, 3);
    assert.equal(run(['shout']).code, 3);
  });
});

describe('outbox parsing', () => {
  test('refuses names in guessed or left that are not fields of the item', () => {
    assert.match(checked(outbox('2026-11-23_x', { guessed: 'tagline' })).join('\n'), /guessed/);
    assert.match(checked(outbox('2026-11-23_x', { left: 'captcha' })).join('\n'), /left/);
    assert.deepEqual(checked(outbox('2026-11-23_x', { guessed: 'subject, text' })), []);
  });

  test('refuses a github-pr lacking path, after or entry', () => {
    for (const drop of ['path', 'after', 'entry']) {
      const form = 'path: README.md\nafter: - [A](a) - b\nentry: - [B]({link}) - c'.split('\n')
        .filter((l) => !l.startsWith(`${drop}:`)).join('\n');
      assert.match(checked(prItem('2026-11-23_x', {}, { Form: form })).join('\n'), new RegExp(drop));
    }
  });

  test('refuses a bad reply-expected and a link that disagrees with {link}', () => {
    assert.match(checked(outbox('2026-11-23_x', { 'reply-expected': 'perhaps' })).join('\n'), /reply-expected/);
    assert.match(checked(outbox('2026-11-23_x', {}, { Text: 'I built this. No link here.' })).join('\n'), /\{link\}/);
    assert.match(checked(outbox('2026-11-23_x', { link: '' })).join('\n'), /\{link\}/);
    assert.deepEqual(checked(outbox('2026-11-23_x', { link: '' }, { Text: 'I built this.' })), []);
  });

  test('a form value holding a URL parses whole', () => {
    const td = project({ items: { '2026-11-23_x': formItem('2026-11-23_x', {}, { Form: 'website: https://x.org/a?b=c' }) } });
    const item = readItem(join(td, 'items', '2026-11-23_x.md'));
    assert.deepEqual(item.form, [{ name: 'website', value: 'https://x.org/a?b=c' }]);
  });

  test('a thread item expiring 10 days after created passes; reader is optional', () => {
    assert.deepEqual(checked(outbox('2026-11-23_x', { expires: '2026-12-03T08:00Z' })), []);
    assert.deepEqual(checked(outbox('2026-11-23_x', { reader: 'A reader would click: it answers their question.' })), []);
  });
});

describe('never-fill guard', () => {
  test('refuses a value in a field named for terms, consent, newsletter and the like', () => {
    for (const field of ['Accept Terms', 'newsletter_opt_in', 'Card number', 'Password']) {
      const text = formItem('2026-11-23_x', {}, { Form: `name: A\nwebsite: {link}\n${field}: yes` });
      assert.match(checked(text).join('\n'), /never/i, field);
    }
  });

  test('the same field left empty and listed in left passes; left may name account', () => {
    assert.deepEqual(checked(formItem('2026-11-23_x', { left: 'Accept terms' })), []);
    assert.deepEqual(checked(formItem('2026-11-23_x', { left: 'Accept terms, account' })), []);
    assert.match(checked(formItem('2026-11-23_x', { left: 'name' })).join('\n'), /left/);
  });
});

describe('hash', () => {
  const base = {
    channel: 'reddit-post', act: 'link', target: 'https://www.reddit.com/r/example', to: '', cc: '', bcc: '',
    subject: 'A calmer news reader', text: 'I built this.\nTry it.', form: [{ name: 'entry', value: 'x' }, { name: 'name', value: 'y' }],
    link: 'https://example.org/?utm_source=2026-11-23_x',
  };

  test('changes with any one character of what goes out', () => {
    const h = outgoingHash(base);
    for (const [key, value] of Object.entries({
      channel: 'reddit-posts', act: 'linx', target: 'https://www.reddit.com/r/exampl', to: 'a@b.org', cc: 'c@d.org',
      bcc: 'e@f.org', subject: 'A calmer news readeR', text: 'I built this.\nTry it!', link: 'https://example.org/?utm_source=2026-11-23_y',
    })) {
      assert.notEqual(outgoingHash({ ...base, [key]: value }), h, key);
    }
    assert.notEqual(outgoingHash({ ...base, form: [{ name: 'entry', value: 'X' }, { name: 'name', value: 'y' }] }), h);
  });

  test('cannot be kept by moving text from one field into the next', () => {
    const a = outgoingHash({ ...base, subject: 'A\ntext\nB', text: 'C' });
    const b = outgoingHash({ ...base, subject: 'A', text: 'B\ntext\nC' });
    assert.notEqual(a, b);
  });

  test('ignores line endings and the order the form fields were written in', () => {
    const h = outgoingHash(base);
    assert.equal(outgoingHash({ ...base, text: 'I built this.\r\nTry it.' }), h);
    assert.equal(outgoingHash({ ...base, form: [...base.form].reverse() }), h);
  });

  test('the card hash is the same for CRLF and LF files, and ignores What, Why, title, effort and recommendation', () => {
    const lf = outbox(ID);
    const h = hashOf(run(['card', only(ID, lf).path]).out);
    assert.ok(h);
    assert.equal(hashOf(run(['card', only(ID, lf.replace(/\n/g, '\r\n')).path]).out), h);
    const other = outbox(ID, { title: 'Another title', effort: '99', recommendation: 'Skip it.' }, { What: 'Other.', Why: 'Other.' });
    assert.equal(hashOf(run(['card', only(ID, other).path]).out), h);
    const changed = outbox(ID, {}, { Text: 'I built this. Try it now: {link}' });
    assert.notEqual(hashOf(run(['card', only(ID, changed).path]).out), h);
  });
});

describe('act', () => {
  function approved(path) {
    return /^approved-sha256: ([0-9a-f]{64})$/m.exec(readFileSync(path, 'utf8'))?.[1] ?? null;
  }

  test('a mismatched hash exits 2 and writes nothing', () => {
    const { path } = only(ID, outbox(ID));
    const before = readFileSync(path, 'utf8');
    const r = run(['act', path, 'b'.repeat(64)]);
    assert.equal(r.code, 2);
    assert.match(r.out, /changed since the card/);
    assert.equal(readFileSync(path, 'utf8'), before);
    assert.equal(existsSync(join(payloadRoot, ID)), false);
  });

  test('refuses a question', () => {
    const { path } = only(ID, question(ID));
    assert.equal(run(['act', path, 'a'.repeat(64)]).code, 1);
  });

  test('on a match it records the approval and writes the payload', () => {
    const { path } = only(ID, outbox(ID));
    const h = hashOf(run(['card', path]).out);
    const r = run(['act', path, h]);
    assert.equal(r.code, 0, r.out);
    assert.equal(approved(path), h);
    assert.match(readFileSync(path, 'utf8'), /^approved: 2026-11-23T12:00Z$/m);
    assert.equal(readFileSync(join(payloadRoot, ID, 'subject.txt'), 'utf8'), 'A calmer news reader');
    assert.equal(readFileSync(join(payloadRoot, ID, 'body.txt'), 'utf8'),
      'I built this. Try it: https://example.org?utm_source=2026-11-23_launch-post');
    assert.match(readFileSync(join(payloadRoot, ID, 'url.txt'), 'utf8'), /^https:\/\/www\.reddit\.com\/submit\?/);
    assert.equal(hashOf(run(['card', path]).out), h, 'the approval keys do not change the hash');
  });

  test('empties the payload folder first', () => {
    const { path } = only(ID, outbox(ID));
    mkdirSync(join(payloadRoot, ID), { recursive: true });
    writeFileSync(join(payloadRoot, ID, 'stale.txt'), 'old');
    assert.equal(run(['act', path, hashOf(run(['card', path]).out)]).code, 0);
    assert.equal(existsSync(join(payloadRoot, ID, 'stale.txt')), false);
  });

  test('a form payload holds exactly the hashed values', () => {
    const { path } = only(ID, formItem(ID, { left: 'Accept terms' }));
    const h = hashOf(run(['card', path]).out);
    assert.equal(run(['act', path, h]).code, 0);
    const fields = JSON.parse(readFileSync(join(payloadRoot, ID, 'fields.json'), 'utf8'));
    assert.deepEqual(fields, {
      name: 'Actually Relevant', website: 'https://example.org?utm_source=2026-11-23_launch-post', category: 'News', 'Accept terms': '',
    });
    assert.equal(readFileSync(join(payloadRoot, ID, 'url.txt'), 'utf8'), 'https://dir.example.org/add');
  });

  test('an email needs --to, and its payload holds the subject and the text with the tracked link', () => {
    const { path } = only(ID, emailItem(ID));
    const check = run(['card', path]);
    assert.equal(check.code, 0);
    assert.equal(check.out.trim(), 'check passed; address resolved at the walk');
    assert.equal(run(['act', path, 'a'.repeat(64)]).code, 1);
    const h = hashOf(run(['card', path, '--to', 'tips@news.example.org']).out);
    assert.ok(h);
    assert.equal(run(['act', path, h, '--to', 'tips@news.example.org']).code, 0);
    assert.equal(readFileSync(join(payloadRoot, ID, 'subject.txt'), 'utf8'), 'Tip: a calmer news reader');
    assert.equal(readFileSync(join(payloadRoot, ID, 'body.txt'), 'utf8'),
      'Hello,\n\nA tool for you: https://example.org?utm_source=2026-11-23_launch-post\n\nOdin');
    assert.doesNotMatch(readFileSync(path, 'utf8'), /tips@/);
    assert.notEqual(run(['act', path, h, '--to', 'other@news.example.org']).code, 0);
  });

  test('a github-pr needs a base file whose after line occurs exactly once', () => {
    const { td, path } = only(ID, prItem(ID));
    const h = hashOf(run(['card', path]).out);
    assert.equal(run(['act', path, h]).code, 1);
    const none = join(td, 'none.md');
    writeFileSync(none, '# List\n\n- [Beta](b) - Second.\n');
    assert.equal(run(['act', path, h, '--base-file', none]).code, 1);
    const twice = join(td, 'twice.md');
    writeFileSync(twice, '- [Alpha](https://alpha.example) - First.\n- [Alpha](https://alpha.example) - First.\n');
    assert.equal(run(['act', path, h, '--base-file', twice]).code, 1);
    const base = join(td, 'base.md');
    writeFileSync(base, '# List\r\n\r\n- [Alpha](https://alpha.example) - First.\r\n- [Beta](b) - Second.\r\n');
    const r = run(['act', path, h, '--base-file', base]);
    assert.equal(r.code, 0, r.out);
    assert.equal(readFileSync(join(payloadRoot, ID, 'content.txt'), 'utf8'),
      '# List\r\n\r\n- [Alpha](https://alpha.example) - First.\r\n- [Actually Relevant](https://example.org) - Calm news.\r\n- [Beta](b) - Second.\r\n');
    assert.equal(readFileSync(join(payloadRoot, ID, 'path.txt'), 'utf8'), 'README.md');
    assert.equal(readFileSync(join(payloadRoot, ID, 'repo.txt'), 'utf8'), 'someone/awesome-news');
    assert.equal(readFileSync(join(payloadRoot, ID, 'act.txt'), 'utf8'), 'github-pr');
  });

  test('what card refuses is refused even with a matching hash', () => {
    const halted = only(ID, outbox(ID));
    const h1 = hashOf(run(['card', halted.path]).out);
    writeFileSync(join(halted.td, 'outbox', 'HALT'), '');
    assert.equal(run(['act', halted.path, h1]).code, 1);

    const lane = only(ID, outbox(ID));
    const h2 = hashOf(run(['card', lane.path]).out);
    writeFileSync(join(lane.td, 'outbox', 'channels.md'),
      channelsPage({ rows: PAGE_ROWS.map(([c, l]) => [c, c === 'reddit-post' ? 'research' : l]) }));
    assert.equal(run(['act', lane.path, h2]).code, 1);

    const repo = only(ID, outbox(ID, {
      channel: 'github-own-issue', lane: 'one-tap', act: 'github-issue', target: 'me/proj',
    }, { Text: 'Track the launch: {link}' }));
    const h3 = hashOf(run(['card', repo.path]).out);
    assert.ok(h3);
    writeFileSync(join(repo.td, 'outbox', 'channels.md'), channelsPage({ ownRepos: 'Own repos: me/elsewhere' }));
    assert.equal(run(['act', repo.path, h3]).code, 1);

    const late = only(ID, outbox(ID));
    const h4 = hashOf(run(['card', late.path]).out);
    assert.equal(run(['act', late.path, h4], { now: new Date('2026-12-21T00:00:00Z') }).code, 1);
  });

  test('an unknown option exits 3', () => {
    const { path } = only(ID, outbox(ID));
    assert.equal(run(['act', path, 'a'.repeat(64), '--send-now']).code, 3);
    assert.equal(run(['act', path]).code, 3);
  });

  test('applyListEntry keeps the base file\'s line ending', () => {
    assert.equal(applyListEntry('a\nb\n', 'a', 'c'), 'a\nc\nb\n');
    assert.equal(applyListEntry('a\r\nb', 'a', 'c'), 'a\r\nc\r\nb');
    assert.equal(applyListEntry('x\na', 'a', 'c'), 'x\na\nc');
    assert.throws(() => applyListEntry('a\na\n', 'a', 'c'), /twice|2 times/);
    assert.throws(() => applyListEntry('b\n', 'a', 'c'), /not found|0 times/);
  });
});

describe('lane gate', () => {
  function refusal(text) {
    const { path } = only(ID, text);
    const r = run(['card', path]);
    return r.code === 1 ? r.out : '';
  }

  test('refuses a lane above the channels page, above the registry ceiling, or unknown', () => {
    assert.match(refusal(outbox(ID, { channel: 'capped' })), /lane/);
    assert.match(refusal(outbox(ID, { lane: 'one-tap' })), /lane/);
    assert.match(refusal(outbox(ID, { lane: 'sideways' })), /lane/);
  });

  test('a registry row checked more than 183 days ago caps at research, and the refusal says how to recover', () => {
    const out = refusal(outbox(ID, { channel: 'old-channel' }));
    assert.match(out, /checked on \d{4}-\d{2}-\d{2}, more than 183 days ago, so it is capped at research/);
    assert.match(out, /\/plugin update/);
    assert.match(out, /research lane/);
  });

  test('a row goes stale the day after its checked date plus STALE_DAYS', () => {
    const row = { checked: '2026-01-01', ceiling: 'one-tap' };
    const page = { lane: 'one-tap' };
    assert.equal(staleFrom('2026-01-01').toISOString(), '2026-07-03T00:00:00.000Z');
    assert.equal(effectiveCeiling(row, page, new Date('2026-07-03T00:00:00Z')).stale, false);
    assert.equal(effectiveCeiling(row, page, new Date('2026-07-03T00:00:01Z')).stale, true);
  });

  test('allows each act only in its lane', () => {
    const acts = (act, lane, extra = {}) => refusal(outbox(ID, { channel: 'all-acts', act, lane, ...extra }));
    assert.match(acts('email', 'one-tap', { to: 'resolve at card: https://x.example.org' }), /one-tap/);
    assert.match(acts('form', 'one-tap'), /one-tap/);
    assert.match(acts('link', 'one-tap'), /one-tap/);
    assert.match(acts('github-release', 'one-tap', { target: 'me/proj' }), /one-tap/);
    assert.match(acts('none', 'handoff'), /research/);
    assert.match(acts('link', 'research'), /research/);
    assert.equal(acts('none', 'research'), '');
    assert.equal(acts('link', 'handoff'), '');
  });

  test('refuses an act the registry row does not list', () => {
    assert.match(refusal(outbox(ID, { act: 'form' }, { Form: 'name: x' })), /act/);
  });

  test('refuses a channel missing from the registry or the channels page', () => {
    assert.match(refusal(outbox(ID, { channel: 'carrier-pigeon' })), /registry/);
    const page = channelsPage({ rows: PAGE_ROWS.filter(([c]) => c !== 'reddit-post') });
    const { path } = only(ID, outbox(ID), { channels: page });
    const r = run(['card', path]);
    assert.equal(r.code, 1);
    assert.match(r.out, /channels page/);
  });

  test('refuses a missing disclosure line and passes a present one', () => {
    assert.match(refusal(outbox(ID, {}, { Text: 'Try it: {link}' })), /I built this\./);
    assert.match(refusal(outbox(ID, { channel: 'dev-article' }, { Text: 'Try it: {link}' })), /Drafted with AI help\./);
    assert.equal(refusal(outbox(ID, { channel: 'dev-article' }, { Text: 'Try it: {link}\n\nDrafted with AI help.' })), '');
  });

  test('refuses a github-issue or github-release target outside Own repos', () => {
    const issue = (target) => refusal(outbox(ID, {
      channel: 'github-own-issue', lane: 'one-tap', act: 'github-issue', target,
    }, { Text: 'Track the launch: {link}' }));
    assert.match(issue('someone/else'), /Own repos/);
    assert.equal(issue('me/other'), '');
    const release = refusal(outbox(ID, { channel: 'github-own-release', act: 'github-release', target: 'someone/else' }));
    assert.match(release, /Own repos/);
  });

  test('a link on a channel whose template writes into {repo} takes the repository from its target, own repos only', () => {
    const page = channelsPage({ rows: PAGE_ROWS.map(([c, l]) => [c, c === 'github-own-issue' ? 'handoff' : l]) });
    const link = (target) => {
      const { path } = only(ID, outbox(ID, { channel: 'github-own-issue', act: 'link', target }, { Text: 'Track it: {link}' }),
        { channels: page });
      return run(['card', path]);
    };
    const own = link('https://github.com/Me/Other');
    assert.equal(own.code, 0, own.out);
    assert.match(own.out, /^Open this page: https:\/\/github\.com\/Me\/Other\/issues\/new\?title=/m);
    assert.doesNotMatch(own.out, /github\.com\/\/issues/);
    const theirs = link('https://github.com/someone/else/issues');
    assert.equal(theirs.code, 1);
    assert.match(theirs.out, /someone\/else is not under Own repos/);
    const elsewhere = link('https://example.org/issues');
    assert.equal(elsewhere.code, 1);
    assert.match(elsewhere.out, /https:\/\/github\.com\/<owner>\/<name>/);
  });
});

describe('act table', () => {
  test('the registry\'s lane table lists the same acts per lane as the script', () => {
    const text = readFileSync(join(here, '..', 'references', 'registry.md'), 'utf8');
    const table = parseTables(text).find((t) => t.header.join('|') === 'lane|meaning|acts allowed');
    const documented = Object.fromEntries(table.rows.map(({ cells: [lane, , acts] }) => [
      lane.replace(/`/g, ''), [...acts.matchAll(/`([^`]+)`/g)].map((m) => m[1]).sort(),
    ]));
    const coded = Object.fromEntries(Object.entries(ACTS_BY_LANE).map(([lane, acts]) => [lane, [...acts].sort()]));
    assert.deepEqual(documented, coded);
  });

  test('every one-tap act names the gh create it opens, each a different one', () => {
    const groups = ONE_TAP_ACTS.map((act) => ACT_TABLE[act].ghCreate);
    assert.ok(groups.every((g) => g === 'issue' || g === 'pr'), groups.join(', '));
    assert.equal(new Set(groups).size, groups.length);
    assert.deepEqual(GH_ACTS, ONE_TAP_ACTS);
    assert.ok(!GH_ACTS.includes('github-release'), 'a release payload opens nothing');
  });
});

describe('registry parsing', () => {
  test('the plugin\'s own registry has no malformed row and both disclosure lines', () => {
    const shipped = parseRegistry(readFileSync(join(here, '..', 'references', 'registry.md'), 'utf8'));
    assert.equal(shipped.problem, null);
    assert.deepEqual([...shipped.errors.values()], []);
    assert.ok(shipped.rows.size > 0);
    assert.deepEqual([...shipped.disclosureLines.keys()].sort(), ['ai', 'involvement']);
  });

  test(`the plugin's own registry stays fresh for at least ${REFRESH_WARNING_DAYS} more days`, () => {
    // Fails on the real clock, weeks before a shipped row caps its channel at research in every
    // installed copy: re-read the row's source, update its checked date, and ship the plugin.
    const shipped = parseRegistry(readFileSync(join(here, '..', 'references', 'registry.md'), 'utf8'));
    const oldest = [...shipped.rows.values()].map((r) => r.checked).sort()[0];
    const caps = staleFrom(oldest);
    const warnFrom = new Date(caps.getTime() - REFRESH_WARNING_DAYS * 86_400_000);
    assert.ok(new Date() < warnFrom, `references/registry.md has rows checked on ${oldest}, which cap their channels at `
      + `research after ${caps.toISOString().slice(0, 10)}: re-read their sources, update the checked dates, and release the plugin`);
  });

  test('a malformed row refuses its channel, naming the row, and other rows still work', () => {
    for (const channel of ['broken-ceiling', 'broken-act', 'broken-tracking', 'broken-date', 'short-row']) {
      const { path } = only(ID, outbox(ID, { channel }));
      const r = run(['card', path]);
      assert.equal(r.code, 1, channel);
      assert.match(r.out, new RegExp(channel), channel);
    }
    assert.equal(run(['card', only(ID, outbox(ID)).path]).code, 0);
  });

  test('a channels-page row with an unknown lane is refused', () => {
    const { path } = only(ID, outbox(ID, { channel: 'weird-lane' }));
    const r = run(['card', path]);
    assert.equal(r.code, 1);
    assert.match(r.out, /weird-lane/);
  });
});

describe('HALT and expiry', () => {
  test('under HALT an outbox card prints the banner with no link and no hash, and act refuses', () => {
    const { path } = only(ID, outbox(ID), { halt: true });
    const r = run(['card', path]);
    assert.equal(r.code, 0);
    assert.match(r.out, /Paused: nothing can be sent/);
    assert.doesNotMatch(r.out, /https?:\/\//);
    assert.equal(hashOf(r.out), null);
    assert.equal(run(['act', path, 'a'.repeat(64)]).code, 1);
  });

  test('an outbox item past expires is refused', () => {
    const { path } = only(ID, outbox(ID, { expires: '2026-11-23T11:59Z' }));
    const r = run(['card', path]);
    assert.equal(r.code, 1);
    assert.match(r.out, /expired/);
  });
});

describe('card content', () => {
  test('both kinds show the title, what this is, why and the recommendation', () => {
    for (const text of [outbox(ID), question(ID)]) {
      const r = run(['card', only(ID, text).path]);
      assert.equal(r.code, 0, r.out);
      for (const label of ['What this is:', 'Why:', 'I recommend:']) assert.ok(r.out.includes(label), label);
    }
  });

  test('a question shows every option with what it buys and costs, the recommended one marked, and the question', () => {
    const r = run(['card', only(ID, question(ID, { discuss: 'yes', recommendation: 'Everyone, for reach.' })).path]);
    const options = r.out.split('\n').filter((l) => l.startsWith('- '));
    assert.deepEqual(options, [
      '- Everyone (recommended): buys reach; costs focus',
      '- Teachers: buys a clear voice; costs other readers',
    ]);
    assert.match(r.out, /Who should the first issue speak to\?/);
    assert.match(r.out, /Needs a conversation/);
    assert.match(r.out, /backlog\/growth\.md/);
  });

  test('Guessed and Left for you appear exactly when set', () => {
    const plain = run(['card', only(ID, outbox(ID)).path]).out;
    assert.doesNotMatch(plain, /Guessed:|Left for you:/);
    const flagged = run(['card', only(ID, formItem(ID, { left: 'Accept terms, account' })).path]).out;
    assert.match(flagged, /^Guessed: category$/m);
    assert.match(flagged, /^Left for you: Accept terms, account$/m);
  });

  test('names the last contact with the same target, or none, and other items queued for it', () => {
    const ledger = [
      '| date | target | channel | act | utm_source | state | outcome | chase date | public link | item |',
      '|---|---|---|---|---|---|---|---|---|---|',
      '| 2026-11-10 | https://www.reddit.com/r/example | reddit-post | link | 2026-11-09_b | posted | | | | 2026-11-09_b |',
      '| 2026-10-01 | https://www.reddit.com/r/example | reddit-post | link | 2026-09-30_a | not-done | | | | 2026-09-30_a |',
      '| 2026-11-15 | https://elsewhere.example.org | reddit-post | link | 2026-11-14_c | posted | | | | 2026-11-14_c |',
    ].join('\n');
    const twin = outbox('2026-11-23_twin', { target: 'https://WWW.Reddit.com/r/example/' });
    const { path } = only(ID, outbox(ID), { ledger, items: { '2026-11-23_twin': twin } });
    const r = run(['card', path]);
    assert.match(r.out, /Last contact with this target: 2026-11-10 · reddit-post · posted/);
    assert.match(r.out, /Also queued for this target: 2026-11-23_twin/);
    const alone = run(['card', only(ID, outbox(ID)).path]).out;
    assert.match(alone, /Last contact with this target: none/);
    assert.doesNotMatch(alone, /Also queued/);
  });
});

describe('links', () => {
  function built(text) {
    const { td, path } = only(ID, text);
    return { td, r: run(['card', path]) };
  }

  test('adds utm_source beside an existing query, never ref=, and none where the row says untracked', () => {
    const r = built(outbox(ID, { link: 'https://example.org/read?lang=de#top' })).r;
    assert.ok(r.out.includes('https://example.org/read?lang=de&utm_source=2026-11-23_launch-post#top'), r.out);
    assert.doesNotMatch(r.out, /[?&]ref=/);
    const pr = built(prItem(ID)).r;
    assert.ok(pr.out.includes('[Actually Relevant](https://example.org)'), pr.out);
    assert.doesNotMatch(pr.out, /utm_source/);
  });

  test('percent-encodes template values and fills only the named placeholders', () => {
    const r = built(outbox(ID, {}, { Subject: 'Fish & chips? #1 für {repo} 50%' })).r;
    const url = /https:\/\/www\.reddit\.com\/submit\?\S+/.exec(r.out)[0];
    const params = new URL(url).searchParams;
    assert.equal(params.get('title'), 'Fish & chips? #1 für {repo} 50%');
    assert.equal(params.get('url'), 'https://example.org?utm_source=2026-11-23_launch-post');
    assert.ok(url.includes('%20') && !url.includes(' '));
  });

  test('a long act URL and a copy-fields row give no URL to open, only fields to copy', () => {
    const long = built(outbox(ID, { channel: 'long-template' }, { Text: `Try it: {link} ${'x'.repeat(1900)}` })).r;
    assert.equal(long.code, 0, long.out);
    assert.doesNotMatch(long.out, /example\.org\/post\?/);
    assert.match(long.out, /^Copy by hand: subject, text$/m);
    const copy = built(outbox(ID, { channel: 'dev-article' }, { Text: 'Try it: {link}\nDrafted with AI help.' })).r;
    assert.doesNotMatch(copy.out, /^Open this page:/m);
    assert.match(copy.out, /^Copy by hand: subject, text$/m);
  });

  test('a research item carries the project link untracked and nothing else', () => {
    const text = outbox(ID, { channel: 'hn-show', lane: 'research', act: 'none', target: 'https://news.ycombinator.com/show' },
      { Subject: 'Show HN: a calmer news reader', Text: 'Facts: it ships daily.\nChecklist: be around for two hours.' });
    const r = built(text).r;
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^Open this page: https:\/\/news\.ycombinator\.com\/submitlink\?u=https%3A%2F%2Fexample\.org$/m);
    assert.doesNotMatch(r.out, /utm_source/);
    assert.ok(hashOf(r.out));
  });

  test('buildLinks is usable on its own', () => {
    const { path } = only(ID, outbox(ID));
    const item = readItem(path);
    const row = { prefill: 'https://example.org/p?u={link}&s={subject}', tracking: 'yes', acts: ['link'] };
    const links = buildLinks(item, row, {});
    assert.equal(links.actUrl, 'https://example.org/p?u=https%3A%2F%2Fexample.org%3Futm_source%3D2026-11-23_launch-post&s=A%20calmer%20news%20reader');
    assert.deepEqual(links.copyFields, ['text']);
  });
});

describe('email', () => {
  const to = ['--to', 'tips@news.example.org'];
  function card(text, args = to, page) {
    const { path } = only(ID, text, page ? { channels: page } : {});
    return run(['card', path, ...args]);
  }
  const gmailOf = (out) => /^Gmail: (\S+)$/m.exec(out)?.[1];
  const mailtoOf = (out) => /^Mail app: (\S+)$/m.exec(out)?.[1];

  test('builds the Gmail compose link with the account from the channels page, leaving out empty fields', () => {
    const r = card(emailItem(ID));
    assert.equal(r.code, 0, r.out);
    const gmail = new URL(gmailOf(r.out));
    assert.equal(`${gmail.origin}${gmail.pathname}`, 'https://mail.google.com/mail/u/1/');
    assert.equal(gmail.searchParams.get('tf'), 'cm');
    assert.equal(gmail.searchParams.get('to'), 'tips@news.example.org');
    assert.equal(gmail.searchParams.has('cc'), false);
    assert.equal(gmail.searchParams.has('bcc'), false);
    const both = card(emailItem(ID), [...to, '--cc', 'desk@news.example.org', '--bcc', 'me@example.org']);
    const params = new URL(gmailOf(both.out)).searchParams;
    assert.equal(params.get('cc'), 'desk@news.example.org');
    assert.equal(params.get('bcc'), 'me@example.org');
    const zero = card(emailItem(ID), to, channelsPage({ gmail: '' }));
    assert.match(gmailOf(zero.out), /\/mail\/u\/0\//);
    const bad = card(emailItem(ID), to, channelsPage({ gmail: 'Gmail account: work' }));
    assert.equal(bad.code, 1);
    assert.match(bad.out, /Gmail account/);
  });

  test('round-trips special characters and encodes spaces and line breaks', () => {
    const subject = 'Q&A? #1 + 100% für alle';
    const text = 'Line one & more?\nLine #2 + 50% ü\n{link}';
    const r = card(emailItem(ID, {}, { Subject: subject, Text: text }));
    const gmail = gmailOf(r.out);
    assert.ok(gmail.includes('%20') && gmail.includes('%0A') && !gmail.includes(' '));
    const params = new URL(gmail).searchParams;
    assert.equal(params.get('su'), subject);
    assert.equal(params.get('body'), text.replace('{link}', 'https://example.org?utm_source=2026-11-23_launch-post'));
    const mailto = mailtoOf(r.out);
    assert.match(mailto, /^mailto:tips@news\.example\.org\?/);
    assert.ok(mailto.includes('%0D%0A'));
    const body = decodeURIComponent(/[?&]body=([^&]*)/.exec(mailto)[1]);
    assert.equal(body, text.replace('{link}', 'https://example.org?utm_source=2026-11-23_launch-post').replace(/\n/g, '\r\n'));
  });

  test('above 1,800 characters both links keep to, cc and subject, and the body is copied by hand', () => {
    const r = card(emailItem(ID, {}, { Text: `Hello {link} ${'long words '.repeat(200)}` }), [...to, '--cc', 'desk@news.example.org']);
    const gmail = new URL(gmailOf(r.out)).searchParams;
    assert.equal(gmail.get('to'), 'tips@news.example.org');
    assert.equal(gmail.get('cc'), 'desk@news.example.org');
    assert.equal(gmail.has('su'), true);
    assert.equal(gmail.has('body'), false);
    assert.doesNotMatch(mailtoOf(r.out), /body=/);
    assert.match(mailtoOf(r.out), /cc=desk@news\.example\.org/);
    assert.match(r.out, /^Copy by hand: text$/m);
    assert.match(r.out, /^If you approve: A Gmail window opens with the address and subject filled in; you paste in the text and press send\.$/m);
    assert.doesNotMatch(r.out, /everything filled in/);
  });

  test('without --to card only checks; with an address on another act it refuses', () => {
    const check = card(emailItem(ID), []);
    assert.equal(check.out.trim(), 'check passed; address resolved at the walk');
    assert.equal(hashOf(check.out), null);
    const link = card(outbox(ID), to);
    assert.equal(link.code, 1);
    assert.match(link.out, /email/);
  });

  test('refuses an email item whose to is not a page to resolve the address from', () => {
    assert.match(checked(emailItem('2026-11-23_x', { to: 'the editor' })).join('\n'), /to/);
    assert.match(checked(outbox('2026-11-23_x', { to: 'resolve at card: https://x.example.org' })).join('\n'), /to/);
  });
});

describe('payload contract with the outbox guard', () => {
  // decide.mjs act writes the payload; hooks/outbox-guard.mjs reads it. Each side's own tests use
  // their own idea of the other, so these run a real act and pass walk.md's gh calls to the guard.
  const fwd = (p) => p.replace(/\\/g, '/');
  const approve = (text, opts = {}, { id = ID, root } = {}) => {
    const { td, path } = only(id, text);
    const ctx = root === undefined ? {} : { payloadRoot: root };
    const h = hashOf(run(['card', path], ctx).out);
    const extra = opts.baseFile ? ['--base-file', opts.baseFile(td)] : [];
    const r = run(['act', path, h, ...extra], ctx);
    assert.equal(r.code, 0, r.out);
    const dir = /^payload: (.+)$/m.exec(r.out)[1];
    const read = (name) => readFileSync(join(dir, PAYLOAD_FILES[name]), 'utf8');
    return { td, dir, read };
  };
  const allows = (td, command, options = { payloadRoot }) => {
    const verdict = guard({ tool_name: 'Bash', tool_input: { command }, cwd: dirname(td) }, { env: {}, ...options });
    return verdict.block ? verdict.reason : true;
  };
  const issueItem = (id) => outbox(id, {
    channel: 'github-own-issue', lane: 'one-tap', act: 'github-issue', target: 'me/proj',
  }, { Text: 'Track the launch: {link}' });

  test('an approved issue passes the guard as walk.md writes the gh call, and nothing else does', () => {
    const { td, dir, read } = approve(issueItem(ID));
    const body = `"${fwd(dir)}/${PAYLOAD_FILES.body}"`;
    assert.equal(allows(td, `gh issue create --repo ${read('repo')} --title "$(cat ${fwd(dir)}/${PAYLOAD_FILES.subject})" --body-file ${body}`), true);
    assert.equal(allows(td, `gh issue create --repo ${read('repo')} --title "${read('subject')}" --body-file ${body}`), true);
    assert.notEqual(allows(td, `gh issue create --repo ${read('repo')} --title "Something else" --body-file ${body}`), true);
    assert.notEqual(allows(td, `gh pr create --repo ${read('repo')} --title "${read('subject')}" --body-file ${body}`), true);
    assert.notEqual(allows(td, 'gh api -X POST repos/me/proj/issues -f title=x'), true);
  });

  test('an approved curated-list pull request passes its fork, branch, file and pull request calls', () => {
    const baseFile = (td) => {
      const base = join(td, 'base.md');
      writeFileSync(base, '# List\n\n- [Alpha](https://alpha.example) - First.\n');
      return base;
    };
    const { td, dir, read } = approve(prItem(ID), { baseFile });
    const [, name] = read('repo').split('/');
    assert.equal(allows(td, `gh repo fork ${read('repo')} --clone=false`), true);
    assert.equal(allows(td, `gh api -X POST repos/my-login/${name}/git/refs -f ref=refs/heads/add-entry -f sha=abc`), true);
    assert.equal(allows(td, `gh api -X PUT "repos/my-login/${name}/contents/${read('path')}" -f branch=add-entry -f sha=def -f content="$(base64 -w0 ${fwd(dir)}/${PAYLOAD_FILES.content})"`), true);
    assert.equal(allows(td, `gh pr create --repo ${read('repo')} --head my-login:add-entry --title "${read('subject')}" --body-file "${fwd(dir)}/${PAYLOAD_FILES.body}"`), true);
    assert.notEqual(allows(td, `gh issue create --repo ${read('repo')} --title "${read('subject')}" --body-file "${fwd(dir)}/${PAYLOAD_FILES.body}"`), true);
  });

  test('with neither side told where payloads go, the guard finds what act wrote', () => {
    const id = `2026-11-23_contract-${process.pid}`;
    const { td, dir, read } = approve(issueItem(id), {}, { id, root: DEFAULT_PAYLOAD_ROOT });
    try {
      assert.equal(fwd(dirname(dir)), fwd(DEFAULT_PAYLOAD_ROOT));
      const command = `gh issue create --repo ${read('repo')} --title "${read('subject')}" --body-file "${fwd(dir)}/${PAYLOAD_FILES.body}"`;
      assert.equal(allows(td, command, {}), true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test(`walk.md states the guard's freshness window, ${FRESH_MINUTES} minutes`, () => {
    const walk = readFileSync(join(here, '..', 'references', 'walk.md'), 'utf8');
    assert.match(walk, new RegExp(`from the last ${FRESH_MINUTES} minutes`));
  });
});

describe('entry point', () => {
  test('run through a junction or symlinked folder, the script still runs its command', () => {
    const base = mkdtempSync(join(tmpdir(), 'decide-link-'));
    const copy = join(base, 'copy');
    cpSync(here, copy, { recursive: true });
    const link = join(base, 'link');
    symlinkSync(copy, link, 'junction');
    try {
      const td = project();
      const r = spawnSync(process.execPath, [join(link, 'decide.mjs'), 'list', td], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /nothing waits for a decision/);
    } finally {
      unlinkSync(link);
      rmSync(base, { recursive: true, force: true });
    }
  });

  test('isEntryPoint compares real paths, and is false without a script', () => {
    const self = fileURLToPath(import.meta.url);
    assert.equal(isEntryPoint(import.meta.url, self), true);
    assert.equal(isEntryPoint(import.meta.url, join(here, 'decide.mjs')), false);
    assert.equal(isEntryPoint(import.meta.url, null), false);
    assert.equal(isEntryPoint(import.meta.url, ''), false);
  });
});
