// Tests for outbox-guard.mjs. Run with `node --test "hooks/*.test.mjs"` from the plugin's root.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, ghCalls, guard, normPath, tokenize, FRESH_MINUTES } from './outbox-guard.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const NOW = new Date('2026-12-15T12:00:00Z');

/** An ops repo (with to-decide/), a plain repo, and a payload root holding one fresh payload. */
function setup({ age = 5, act = 'github-issue' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'outbox-guard-'));
  const ops = join(root, 'ops');
  mkdirSync(join(ops, 'to-decide', 'items'), { recursive: true });
  mkdirSync(join(ops, '.git'));
  const plain = join(root, 'plain');
  mkdirSync(join(plain, '.git'), { recursive: true });
  const payloadRoot = join(root, 'payloads');
  const dir = join(payloadRoot, '2026-12-15_awesome-list');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'repo.txt'), 'example-org/awesome-list');
  writeFileSync(join(dir, 'subject.txt'), 'Add Example');
  writeFileSync(join(dir, 'body.txt'), 'Adds Example.');
  if (act) writeFileSync(join(dir, 'act.txt'), act);
  const stamp = new Date(NOW.getTime() - age * 60_000);
  utimesSync(join(dir, 'repo.txt'), stamp, stamp);
  return { ops, plain, payloadRoot, dir };
}

const input = (command, cwd, extra = {}) => ({ tool_name: 'Bash', tool_input: { command }, cwd, ...extra });
const run = (s, command, { cwd = s.ops, env = {}, extra = {} } = {}) => guard(input(command, cwd, extra), {
  env, payloadRoot: s.payloadRoot, now: NOW, platform: 'linux',
});
const fp = (s, f) => join(s.dir, f).replace(/\\/g, '/');
const issueCall = (s, repo = 'example-org/awesome-list') => `gh issue create --repo ${repo} --title "Add Example" --body-file "${fp(s, 'body.txt')}"`;

describe('tokenize and ghCalls', () => {
  test('quotes, escapes and boundaries', () => {
    assert.deepEqual(tokenize(`a 'b c' "d \\"e\\"" f&&g`), ['a', 'b c', 'd "e"', 'f', null, 'g']);
    assert.throws(() => tokenize('echo "open'));
  });
  test('finds gh behind wrappers, paths, sh -c and $( )', () => {
    assert.deepEqual(ghCalls('cd x && /usr/bin/gh pr create --repo a/b'), [['pr', 'create', '--repo', 'a/b']]);
    assert.equal(ghCalls('bash -c "gh issue create --repo a/b"').length, 1);
    assert.equal(ghCalls('echo "$(gh api -X POST repos/a/b/forks)"').length, 1);
    assert.equal(ghCalls('eval "gh api -X DELETE repos/a/b"').length, 1);
  });
  test('a commit message that mentions gh is not a gh call', () => {
    assert.deepEqual(ghCalls('git commit -m "use gh pr create later"'), []);
  });
});

describe('classify', () => {
  test('creates', () => {
    assert.deepEqual(classify(['issue', 'create', '--repo', 'a/b']), { kind: 'create', group: 'issue' });
    assert.deepEqual(classify(['pr', 'new']), { kind: 'create', group: 'pr' });
    assert.equal(classify(['pr', 'create', '--web']), null);
    assert.equal(classify(['pr', 'create', '--help']), null);
    assert.equal(classify(['pr', 'list']), null);
  });
  test('api writes and reads', () => {
    assert.equal(classify(['api', 'repos/a/b']), null);
    assert.equal(classify(['api', '-X', 'GET', 'search/issues', '-f', 'q=x']), null);
    assert.deepEqual(classify(['api', '-XPOST', 'repos/a/b/forks']), { kind: 'api', endpoint: 'repos/a/b/forks' });
    assert.deepEqual(classify(['api', '--method=PUT', 'repos/a/b/contents/x']), { kind: 'api', endpoint: 'repos/a/b/contents/x' });
    assert.deepEqual(classify(['api', 'repos/a/b/git/refs', '-f', 'ref=x']), { kind: 'api', endpoint: 'repos/a/b/git/refs' });
    assert.deepEqual(classify(['api', 'repos/a/b/issues', '--input', 'x.json']), { kind: 'api', endpoint: 'repos/a/b/issues' });
    assert.equal(classify(['api', 'graphql', '-f', 'query={ viewer { login } }']), null);
    assert.deepEqual(classify(['api', 'graphql', '-f', 'query=mutation { x }']), { kind: 'api', endpoint: 'graphql' });
  });
  test('a GraphQL query the guard cannot read counts as a write', () => {
    const graphql = (command) => classify(ghCalls(command)[0]);
    assert.equal(graphql('gh api graphql -f query=\'query($o: String!) { repository(owner: $o) { id } }\' -f o=x'), null);
    assert.deepEqual(graphql('gh api graphql -F query=@m.graphql'), { kind: 'api', endpoint: 'graphql' });
    assert.deepEqual(graphql('gh api graphql -f query="$(cat m.graphql)"'), { kind: 'api', endpoint: 'graphql' });
    assert.deepEqual(graphql('gh api graphql -f query="$Q"'), { kind: 'api', endpoint: 'graphql' });
    assert.deepEqual(graphql('gh api graphql -f query=$(cat m.graphql)'), { kind: 'api', endpoint: 'graphql' });
    assert.deepEqual(graphql('gh api graphql -f owner=x'), { kind: 'api', endpoint: 'graphql' });
  });
});

describe('guard', () => {
  test('lets every other command through', () => {
    const s = setup();
    assert.equal(run(s, 'git status').block, false);
    assert.equal(run(s, 'gh pr list --repo a/b', { env: { CLAUDE_UNWATCHED: '1' } }).block, false);
    assert.equal(guard({ tool_name: 'Read', tool_input: {} }).block, false);
  });
  test('outside an ops repo nothing is checked', () => {
    const s = setup();
    assert.equal(run(s, 'gh pr create --repo a/b --title t --body x', { cwd: s.plain, env: { CLAUDE_UNWATCHED: '1' } }).block, false);
  });
  test('an unattended run is refused', () => {
    const s = setup();
    const v = run(s, issueCall(s), { env: { CLAUDE_UNWATCHED: '1' } });
    assert.equal(v.block, true);
    assert.match(v.reason, /CLAUDE_UNWATCHED/);
  });
  test('a subagent is refused', () => {
    const s = setup();
    const v = run(s, issueCall(s), { extra: { agent_id: 'agent-1', agent_type: 'ops:executor' } });
    assert.equal(v.block, true);
    assert.match(v.reason, /subagent/);
  });
  test('a watched session acting on a fresh payload passes', () => {
    const s = setup();
    assert.equal(run(s, issueCall(s)).block, false);
    assert.equal(run(s, `gh issue create --repo example-org/awesome-list --title "$(cat ${fp(s, 'subject.txt')})" --body-file ${fp(s, 'body.txt')}`).block, false);
    const pr = setup({ act: 'github-pr' });
    assert.equal(run(pr, 'gh api -X POST repos/my-login/awesome-list/git/refs -f ref=refs/heads/x -f sha=abc').block, false);
    assert.equal(run(pr, 'gh api -X PUT "repos/$LOGIN/awesome-list/contents/README.md" -f content="$(base64 -w0 c.txt)"').block, false);
    assert.equal(run(pr, `gh pr create --repo example-org/awesome-list --head me:x --title "Add Example" --body-file ${fp(pr, 'body.txt')}`).block, false);
  });
  test('a payload opens only its own act', () => {
    const issue = setup();
    assert.equal(run(issue, `gh pr create --repo example-org/awesome-list --head me:x --title "Add Example" --body-file ${fp(issue, 'body.txt')}`).block, true);
    assert.equal(run(issue, 'gh api -X POST repos/my-login/awesome-list/forks').block, true);
    const pr = setup({ act: 'github-pr' });
    assert.equal(run(pr, issueCall(pr)).block, true);
    const release = setup({ act: 'github-release' });
    assert.equal(run(release, issueCall(release)).block, true);
    assert.equal(run(release, `gh pr create --repo example-org/awesome-list --title "Add Example" --body-file ${fp(release, 'body.txt')}`).block, true);
    assert.equal(run(release, 'gh api -X POST repos/example-org/awesome-list/releases').block, true);
    const old = setup({ act: null });
    assert.equal(run(old, issueCall(old)).block, true);
  });
  test('a title with a literal $ is compared as written; an expanded one must read subject.txt', () => {
    const s = setup();
    writeFileSync(join(s.dir, 'subject.txt'), 'Save $5');
    const body = fp(s, 'body.txt');
    assert.equal(run(s, `gh issue create --repo example-org/awesome-list --title 'Save $5' --body-file ${body}`).block, false);
    assert.equal(run(s, `gh issue create --repo example-org/awesome-list --title "Save \\$5" --body-file ${body}`).block, false);
    assert.equal(run(s, `gh issue create --repo example-org/awesome-list --title "Save $5" --body-file ${body}`).block, true);
    assert.equal(run(s, `gh issue create --repo example-org/awesome-list --title "$T" --body-file ${body}`).block, true);
  });
  test('Windows paths and Git Bash /c/ paths match the payload folder', () => {
    const s = setup();
    const win = (command) => guard(input(command, s.ops), { env: {}, payloadRoot: s.payloadRoot, now: NOW, platform: 'win32' });
    const back = join(s.dir, 'body.txt').replace(/\//g, '\\');
    assert.equal(win(`gh issue create --repo example-org/awesome-list --title "Add Example" --body-file "${back}"`).block, false);
    const fwd = fp(s, 'body.txt');
    const drive = /^([A-Za-z]):\//.exec(fwd);
    if (drive) {
      const gitBash = `/${drive[1].toLowerCase()}/${fwd.slice(3)}`;
      assert.equal(win(`gh issue create --repo example-org/awesome-list --title "Add Example" --body-file ${gitBash}`).block, false);
    }
    assert.equal(win(`gh issue create --repo example-org/awesome-list --title "Add Example" --body-file "C:\\other\\body.txt"`).block, true);
  });
  test('a nested write through sh -c, eval or a heredoc fed to a shell is checked', () => {
    const s = setup();
    assert.equal(run(s, 'bash -c "gh api -X DELETE repos/a/b"').block, true);
    assert.equal(run(s, 'eval "gh issue create --repo a/b --title t --body x"').block, true);
    assert.equal(run(s, 'bash <<\'EOF\'\ngh issue create --repo a/b --title t --body x\nEOF').block, true);
    assert.equal(run(s, 'bash -c "gh issue create --repo a/b"', { env: { CLAUDE_UNWATCHED: '1' } }).block, true);
    assert.equal(run(s, 'bash <<EOF\ngh issue create --repo a/b --title t --body x\necho it\'s done\nEOF').block, true);
  });
  test('comments and heredoc bodies do not trip the guard', () => {
    const s = setup();
    assert.equal(run(s, 'echo x # gh issue create --repo a/b').block, false);
    assert.equal(run(s, 'cat > notes.md <<EOF\nIt\'s about the gh pr workflow\nEOF\ngit status').block, false);
    assert.equal(run(s, 'cat <<<"gh issue"').block, false);
  });
  test('an unwatched run is refused whatever CLAUDE_UNWATCHED holds', () => {
    const s = setup();
    assert.equal(run(s, issueCall(s), { env: { CLAUDE_UNWATCHED: '0' } }).block, true);
    assert.equal(run(s, issueCall(s), { env: { CLAUDE_UNWATCHED: '' } }).block, true);
  });
  test('a call that differs from the payload is refused', () => {
    const s = setup();
    assert.equal(run(s, issueCall(s, 'example-org/other')).block, true);
    assert.equal(run(s, `gh issue create --repo example-org/awesome-list --title "Other" --body-file ${fp(s, 'body.txt')}`).block, true);
    assert.equal(run(s, 'gh issue create --repo example-org/awesome-list --title "Add Example" --body "other text"').block, true);
    assert.equal(run(s, 'gh issue create --repo example-org/awesome-list --title "Add Example" --body-file /tmp/other.txt').block, true);
    assert.equal(run(s, 'gh api -X POST repos/my-login/other-repo/forks').block, true);
    assert.equal(run(s, 'gh api graphql -f query="mutation { addStar }"').block, true);
  });
  test('a stale or missing payload is refused', () => {
    const stale = setup({ age: FRESH_MINUTES + 1 });
    assert.equal(run(stale, issueCall(stale)).block, true);
    const s = setup();
    const v = guard(input(issueCall(s), s.ops), { env: {}, payloadRoot: join(s.ops, 'none'), now: NOW, platform: 'linux' });
    assert.equal(v.block, true);
    assert.match(v.reason, /no approved payload/);
  });
  test('an unparsable command that may write from an ops repo is refused; elsewhere it passes', () => {
    const s = setup();
    assert.equal(run(s, 'gh issue create --title "open').block, true);
    assert.equal(run(s, 'echo "open').block, false);
    assert.equal(run(s, 'gh issue create --title "open', { cwd: s.plain }).block, false);
  });
});

test('normPath folds Windows paths', () => {
  assert.equal(normPath('C:\\Users\\X\\Temp\\ops-decide\\a\\body.txt', 'win32'), 'c:/users/x/temp/ops-decide/a/body.txt');
  assert.equal(normPath('/c/Users/X/Temp/', 'win32'), 'c:/users/x/temp');
  assert.equal(normPath('/c/Users/X', 'linux'), '/c/Users/X');
});

test('the hook process exits 2 with a reason on stderr, 0 otherwise, and 2 on unreadable input naming gh api', () => {
  const s = setup();
  const script = join(here, 'outbox-guard.mjs');
  const env = { ...process.env, CLAUDE_UNWATCHED: '1' };
  const blocked = spawnSync(process.execPath, [script], { input: JSON.stringify(input(issueCall(s), s.ops)), env, encoding: 'utf8' });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /Ops outbox guard/);
  const passed = spawnSync(process.execPath, [script], { input: JSON.stringify(input('ls', s.ops)), env, encoding: 'utf8' });
  assert.equal(passed.status, 0);
  const broken = spawnSync(process.execPath, [script], { input: '{"tool_input": "gh api -X POST', env, encoding: 'utf8' });
  assert.equal(broken.status, 2);
  const brokenOther = spawnSync(process.execPath, [script], { input: '{"tool_input": "ls', env, encoding: 'utf8' });
  assert.equal(brokenOther.status, 0);
});

test('hooks.json runs the guard on Bash through the plugin root', async () => {
  const { readFileSync } = await import('node:fs');
  const config = JSON.parse(readFileSync(join(here, 'hooks.json'), 'utf8'));
  const [entry] = config.hooks.PreToolUse;
  assert.equal(entry.matcher, 'Bash');
  assert.match(entry.hooks[0].command, /\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/outbox-guard\.mjs/);
  assert.equal(entry.hooks[0].if, 'Bash(*gh*)');
});
