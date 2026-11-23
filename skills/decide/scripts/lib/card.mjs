// Writes the card the owner decides on, in plain words, the same way for every item of a kind.
import { listOf, optionsOf, parseStamp, recommendedOption } from './item.mjs';

const IF_YOU_APPROVE = {
  email: 'A Gmail window opens with everything filled in; you press send.',
  form: 'A browser tab opens with the form filled in; you check it and press submit.',
  link: 'A page opens with the post filled in; you press post.',
  'github-issue': 'I open the issue in {repo} for you.',
  'github-pr': 'I open the pull request in {repo} for you.',
  'github-release': 'A GitHub page opens with the release filled in; you publish it.',
  none: 'Nothing is sent: you get the facts and a checklist, and the words are yours.',
};
const IF_YOU_APPROVE_BY_HAND = {
  link: 'A page opens; you paste in what is marked to copy, and press post.',
  'github-release': 'A GitHub page opens; you paste in what is marked to copy, and publish it.',
};

function stampWords(value) {
  const date = parseStamp(value);
  return date ? `${date.toISOString().slice(0, 10)} ${date.toISOString().slice(11, 16)} UTC` : value;
}

function labelled(label, text) {
  return text.includes('\n') ? `${label}\n${text}` : `${label} ${text}`;
}

function head(item) {
  const f = item.fields;
  const lines = [f.title, '', labelled('What this is:', item.sections.What), labelled('Why:', item.sections.Why)];
  if ((f.blocks ?? '').trim()) lines.push(`Waiting on this: ${f.blocks}`);
  return lines;
}

function tail(item) {
  return ['', `I recommend: ${item.fields.recommendation}`];
}

export function renderQuestionCard(item, { now }) {
  const f = item.fields;
  const recommended = recommendedOption(item);
  const options = optionsOf(item);
  const isRecommended = (option) => option.label === recommended?.label;
  const ordered = [...options.filter(isRecommended), ...options.filter((o) => !isRecommended(o))];
  const lines = [...head(item), `Asked in: ${f.from}`, '', 'Your options:'];
  for (const option of ordered) {
    const mark = isRecommended(option) ? ' (recommended)' : '';
    lines.push(`- ${option.label}${mark}: buys ${option.buys}; costs ${option.costs}`);
  }
  lines.push('', labelled('The question:', item.sections.Question));
  if (f.discuss === 'yes') lines.push('Needs a conversation.');
  const expires = parseStamp(f.expires);
  if (expires && now >= expires) lines.push(`Overdue: this was to be decided by ${stampWords(f.expires)}.`);
  else if (expires) lines.push(`Decide by: ${stampWords(f.expires)}.`);
  return [...lines, ...tail(item)].join('\n');
}

export function renderPausedCard(item) {
  return [
    'Paused: nothing can be sent. The project\'s outbox has a HALT file, so this card can only wait (Not now) or be dropped,',
    'or you can remove HALT and see it again.', '', ...head(item), ...tail(item),
  ].join('\n');
}

/** The card for any item: a question's, a paused outbox item's, or an outbox item's with its links and hash. */
export function renderCard(item, view) {
  if (item.fields.kind === 'question') return renderQuestionCard(item, view);
  return view.halt ? renderPausedCard(item) : renderOutboxCard(item, view);
}

export function renderOutboxCard(item, { built, hash, addresses, lastContact, alsoQueued }) {
  const f = item.fields;
  const byHand = built.copyFields.length > 0 && IF_YOU_APPROVE_BY_HAND[f.act];
  const sentence = (byHand || IF_YOU_APPROVE[f.act]).replace('{repo}', f.target);
  const lines = [...head(item), '', `If you approve: ${sentence}`, `Goes to: ${f.target}`];
  if (addresses.to) lines.push(`To: ${addresses.to}`);
  if (addresses.cc) lines.push(`Cc: ${addresses.cc}`);
  if (addresses.bcc) lines.push(`Bcc: ${addresses.bcc}`);
  if (built.subject) lines.push(labelled('Subject:', built.subject));
  if (built.text) lines.push(labelled(f.act === 'none' ? 'Facts and checklist:' : 'Text:', built.text));
  if (built.form.length) lines.push('Form:', ...built.form.map(({ name, value }) => `${name}: ${value}`));
  if (built.gmail) lines.push(`Gmail: ${built.gmail}`, `Mail app: ${built.mailto}`);
  if (built.actUrl) {
    const label = ['github-issue', 'github-pr'].includes(f.act) ? 'If GitHub cannot be reached from here:' : 'Open this page:';
    lines.push(`${label} ${built.actUrl}`);
  }
  if (built.copyFields.length) lines.push(`Copy by hand: ${built.copyFields.join(', ')}`);
  if (listOf(f.guessed).length) lines.push(`Guessed: ${listOf(f.guessed).join(', ')}`);
  if (listOf(f.left).length) lines.push(`Left for you: ${listOf(f.left).join(', ')}`);
  lines.push(lastContact
    ? `Last contact with this target: ${lastContact.date} · ${lastContact.channel} · ${lastContact.state}`
    : 'Last contact with this target: none');
  if (alsoQueued.length) lines.push(`Also queued for this target: ${alsoQueued.join(', ')}`);
  if (f.reader) lines.push(`Reader check: ${f.reader}`);
  return [...lines, ...tail(item), '', `sha256: ${hash}`].join('\n');
}
