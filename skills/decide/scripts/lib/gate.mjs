// Decides whether an outbox item may go out as written: its registry row, the project's channels
// page, the lane and the act, the disclosure line, Own repos, expiry and addresses.
import { ACTS_BY_LANE, LANES, OWN_REPO_ACTS, itemRepo } from './acts.mjs';
import { parseStamp, listOf } from './item.mjs';

/** A registry row checked more than this many days ago caps its channel at research (registry.md, Channels). */
export const STALE_DAYS = 183;

function laneRank(lane) {
  return LANES.indexOf(lane);
}

/** The moment a row checked on `checked` (YYYY-MM-DD) goes stale: any time after it. */
export function staleFrom(checked) {
  return new Date(Date.parse(`${checked}T00:00:00Z`) + STALE_DAYS * 86_400_000);
}

/** The highest lane the item's channel may use now: min(registry ceiling, channels page), stale rows capped at research. */
export function effectiveCeiling(row, pageRow, now) {
  const stale = now > staleFrom(row.checked);
  const ranks = [laneRank(row.ceiling), laneRank(pageRow.lane), ...(stale ? [laneRank('research')] : [])];
  return { lane: LANES[Math.min(...ranks)], stale };
}

/** The registry row and channels-page row an outbox item uses, or the reasons it has none. */
export function channelRows(item, project) {
  const errors = [];
  const channel = item.fields.channel;
  const { registry, channels } = project;
  if (registry.problem) errors.push(registry.problem);
  const row = registry.rows.get(channel);
  if (registry.errors.has(channel)) errors.push(registry.errors.get(channel));
  else if (!row && !registry.problem) errors.push(`channel ${channel} is not in the registry`);
  let pageRow = null;
  if (!channels) {
    errors.push('the channels page, to-decide/outbox/channels.md, is missing');
  } else if (channels.errors.has(channel)) {
    errors.push(channels.errors.get(channel));
  } else {
    pageRow = channels.rows.get(channel) ?? null;
    if (!pageRow) errors.push(`channel ${channel} is not on the channels page`);
  }
  return { row: errors.length ? null : row, pageRow, errors };
}

/** Every reason an outbox item may not go out now; empty means the gate is open. */
export function gateOutbox(item, project, { now, addresses }) {
  const f = item.fields;
  const { row, pageRow, errors } = channelRows(item, project);
  if (row && pageRow) {
    const ceiling = effectiveCeiling(row, pageRow, now);
    if (laneRank(f.lane) > laneRank(ceiling.lane)) {
      const why = ceiling.stale
        ? `its registry row was checked on ${row.checked}, more than ${STALE_DAYS} days ago, so it is capped at research. `
          + 'The registry ships with the ops plugin: /plugin update brings re-checked rows once the maintainer has released them, or redraft the item for the research lane'
        : `the highest lane allowed is ${ceiling.lane} (registry ${row.ceiling}, channels page ${pageRow.lane})`;
      errors.push(`lane ${f.lane} is too high for ${f.channel}: ${why}`);
    }
    if (!row.acts.includes(f.act)) errors.push(`act ${f.act} is not one the registry allows on ${f.channel} (${row.acts.join(', ')})`);
    const disclosure = row.disclosure === 'none' ? null : project.registry.disclosureLines.get(row.disclosure);
    if (row.disclosure !== 'none' && !disclosure) errors.push(`the registry has no line for disclosure ${row.disclosure}`);
    if (disclosure && !(item.sections.Text ?? '').includes(disclosure)) {
      errors.push(`## Text lacks the disclosure line "${disclosure}" that ${f.channel} asks for`);
    }
  }
  if (f.act === 'none' && LANES.includes(f.lane) && f.lane !== 'research') {
    errors.push(`act none belongs only in the research lane, not ${f.lane}`);
  } else if (LANES.includes(f.lane) && !ACTS_BY_LANE[f.lane].includes(f.act)) {
    errors.push(`act ${f.act} is not allowed in the ${f.lane} lane, which allows only ${ACTS_BY_LANE[f.lane].join(', ')}`);
  }
  // A template that writes into {repo} opens a page in that repository, so, like an own-repo act,
  // it may only point at one of the user's own repositories, whatever the act.
  const writesIntoRepo = Boolean(row?.prefill.includes('{repo}'));
  if (OWN_REPO_ACTS.includes(f.act) || writesIntoRepo) {
    const repo = itemRepo(f);
    const own = listOf(project.channels?.keys['Own repos']).map((r) => r.toLowerCase());
    if (!repo) errors.push(`${f.channel} opens a page in a repository, so the target must be https://github.com/<owner>/<name>, not ${f.target}`);
    else if (!own.includes(repo.toLowerCase())) errors.push(`target ${repo} is not under Own repos: on the channels page`);
  }
  const expires = parseStamp(f.expires);
  if (expires && now >= expires) errors.push(`the item expired on ${f.expires}`);
  const given = Object.entries(addresses).filter(([, v]) => v).map(([k]) => `--${k}`);
  if (f.act !== 'email' && given.length) errors.push(`${given.join(', ')} given, but an address is only passed for an email`);
  if (f.act === 'email') {
    const account = project.channels?.keys['Gmail account'] ?? '';
    if (account !== '' && !/^\d+$/.test(account)) errors.push(`Gmail account: "${account}" on the channels page is not a whole number`);
    for (const [flag, value] of Object.entries(addresses)) {
      if (value && listOf(value).some((a) => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(a))) errors.push(`--${flag} ${value} is not an email address`);
    }
  }
  return errors;
}
