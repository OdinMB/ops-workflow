// What each act is, in one table: the lane it belongs to, what its item must hold, whether its
// target must be an own repository, and the card's "If you approve" sentences. The other modules
// read this table instead of keeping lists of their own (the outbox guard too, through
// payload.mjs); references/registry.md's lane table mirrors it, and a test holds the two together.

export const LANES = ['research', 'handoff', 'one-tap'];

/**
 * lane: the one lane the act belongs to. github: its target is owner/name. subject, text: the item
 * needs ## Subject, ## Text. ownRepo: its target must be under the channels page's Own repos:.
 * approve: the card's sentence; byHand: the sentence when some field must be copied by hand.
 * ghCreate: for a one-tap act, which the walk runs through gh, the `gh <group> create` it opens;
 * ghApi: whether its gh api writes (a fork's branch and file) are let through too.
 */
export const ACT_TABLE = {
  'github-issue': {
    lane: 'one-tap', github: true, subject: true, text: true, ownRepo: true, ghCreate: 'issue', ghApi: false,
    approve: 'I open the issue in {repo} for you.',
  },
  'github-pr': {
    lane: 'one-tap', github: true, subject: true, text: true, ownRepo: false, ghCreate: 'pr', ghApi: true,
    approve: 'I open the pull request in {repo} for you.',
  },
  'github-release': {
    lane: 'handoff', github: true, subject: true, text: true, ownRepo: true,
    approve: 'A GitHub page opens with the release filled in; you publish it.',
    byHand: 'A GitHub page opens; you paste in what is marked to copy, and publish it.',
  },
  email: {
    lane: 'handoff', github: false, subject: true, text: true, ownRepo: false,
    approve: 'A Gmail window opens with everything filled in; you press send.',
    byHand: 'A Gmail window opens with the address and subject filled in; you paste in the text and press send.',
  },
  form: {
    lane: 'handoff', github: false, subject: false, text: false, ownRepo: false,
    approve: 'A browser tab opens with the form filled in; you check it and press submit.',
  },
  link: {
    lane: 'handoff', github: false, subject: false, text: true, ownRepo: false,
    approve: 'A page opens with the post filled in; you press post.',
    byHand: 'A page opens; you paste in what is marked to copy, and press post.',
  },
  none: {
    lane: 'research', github: false, subject: false, text: true, ownRepo: false,
    approve: 'Nothing is sent: you get the facts and a checklist, and the words are yours.',
  },
};

export const ACTS = Object.keys(ACT_TABLE);
const actsWhere = (test) => ACTS.filter((act) => test(ACT_TABLE[act]));
export const GITHUB_ACTS = actsWhere((a) => a.github);
export const SUBJECT_ACTS = actsWhere((a) => a.subject);
export const OWN_REPO_ACTS = actsWhere((a) => a.ownRepo);
export const ONE_TAP_ACTS = actsWhere((a) => a.lane === 'one-tap');
export const ACTS_BY_LANE = Object.fromEntries(LANES.map((lane) => [lane, actsWhere((a) => a.lane === lane)]));

const GITHUB_REPO_URL = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)(?:[/?#]|$)/i;

/**
 * The repository an item writes into, for a registry template's {repo}: the target of a GitHub act,
 * or the owner/name of a https://github.com/<owner>/<name> target; '' where there is none.
 */
export function itemRepo(fields) {
  if (GITHUB_ACTS.includes(fields.act)) return fields.target ?? '';
  return GITHUB_REPO_URL.exec(fields.target ?? '')?.[1] ?? '';
}
