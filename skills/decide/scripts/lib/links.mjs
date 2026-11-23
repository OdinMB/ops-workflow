// Builds what an outbox item sends: the tracked link, the act URL from the registry's template, the
// Gmail and mailto links for an email, the fields left to copy by hand, and the hash over all of it.
import { createHash } from 'node:crypto';
import { GITHUB_ACTS, LINK_PLACEHOLDER, listOf, normaliseNewlines } from './item.mjs';

export const URL_LIMIT = 1800;
const ONE_TAP_ACTS = ['github-issue', 'github-pr'];

/** The project link as it goes out: utm_source=<id> beside any existing query, before any fragment. */
export function trackedLink(link, id) {
  const hashAt = link.indexOf('#');
  const base = hashAt === -1 ? link : link.slice(0, hashAt);
  const fragment = hashAt === -1 ? '' : link.slice(hashAt);
  const joiner = !base.includes('?') ? '?' : (base.endsWith('?') || base.endsWith('&') ? '' : '&');
  return `${base}${joiner}utm_source=${encodeURIComponent(id)}${fragment}`;
}

function fill(text, link) {
  return (text ?? '').split(LINK_PLACEHOLDER).join(link);
}

/** Percent-encodes a list of addresses, keeping @ and the commas between them readable. */
function encodeAddresses(value) {
  return listOf(value).map((a) => encodeURIComponent(a).replace(/%40/g, '@')).join(',');
}

function query(pairs) {
  return pairs.filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('&');
}

function emailLinks({ account, to, cc, bcc, subject, text, withBody }) {
  const enc = encodeURIComponent;
  const gmail = `https://mail.google.com/mail/u/${account}/?${query([
    ['tf', 'cm'], ['to', encodeAddresses(to)], ['cc', encodeAddresses(cc)], ['bcc', encodeAddresses(bcc)],
    ['su', enc(subject)], ['body', withBody ? enc(text) : ''],
  ])}`;
  const mailQuery = query([
    ['cc', encodeAddresses(cc)], ['bcc', encodeAddresses(bcc)], ['subject', enc(subject)],
    ['body', withBody ? enc(text.replace(/\n/g, '\r\n')) : ''],
  ]);
  const mailto = `mailto:${encodeAddresses(to)}${mailQuery ? `?${mailQuery}` : ''}`;
  return { gmail, mailto };
}

/**
 * Everything an outbox item sends, with {link} filled in. `row` is the item's registry row;
 * `options` carries the resolved addresses and the Gmail account for an email.
 */
export function buildLinks(item, row, { to = '', cc = '', bcc = '', gmailAccount = '0' } = {}) {
  const f = item.fields;
  const research = f.act === 'none';
  const link = f.link ? (row.tracking === 'yes' && !research ? trackedLink(f.link, f.id) : f.link) : '';
  const subject = fill(item.sections.Subject, link);
  const text = fill(item.sections.Text, link);
  const form = item.form.map(({ name, value }) => ({ name, value: fill(value, link) }));
  const built = { link, subject, text, form, actUrl: null, copyFields: [], gmail: null, mailto: null };
  if (f.act === 'email') {
    let links = emailLinks({ account: gmailAccount || '0', to, cc, bcc, subject, text, withBody: true });
    if (links.gmail.length > URL_LIMIT || links.mailto.length > URL_LIMIT) {
      links = emailLinks({ account: gmailAccount || '0', to, cc, bcc, subject, text, withBody: false });
      built.copyFields = ['text'];
    }
    return { ...built, ...links };
  }
  const values = {
    link: encodeURIComponent(link),
    subject: research ? '' : encodeURIComponent(subject),
    text: research ? '' : encodeURIComponent(text),
    repo: GITHUB_ACTS.includes(f.act) ? f.target : '',
  };
  const template = row.prefill === 'copy fields' ? null : row.prefill;
  const actUrl = template ? template.replace(/\{(link|subject|text|repo)\}/g, (_, name) => values[name]) : null;
  built.actUrl = actUrl && actUrl.length <= URL_LIMIT ? actUrl : null;
  if (!research && !ONE_TAP_ACTS.includes(f.act) && f.act !== 'form') {
    const carried = built.actUrl ? template : '';
    built.copyFields = [['subject', subject], ['text', text]]
      .filter(([name, value]) => value && !carried.includes(`{${name}}`)).map(([name]) => name);
  }
  return built;
}

/**
 * SHA-256 over everything that goes out or is filled in, in a fixed order. Each block is its name,
 * the value's length in bytes and the value, so text moved from one field into the next changes it.
 */
export function outgoingHash({ channel, act, target, to = '', cc = '', bcc = '', subject = '', text = '', form = [], link = '' }) {
  const fields = [...form].map(({ name, value }) => [`form:${name}`, value])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const blocks = [['channel', channel], ['act', act], ['target', target], ['to', to], ['cc', cc], ['bcc', bcc],
    ['subject', subject], ['text', text], ...fields, ['link', link]];
  const canonical = blocks.map(([name, value]) => {
    const v = normaliseNewlines(value ?? '');
    return `${name}\n${Buffer.byteLength(v, 'utf8')}\n${v}\n`;
  }).join('');
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/** The hash of an item as built for its card. */
export function itemHash(item, built, { to = '', cc = '', bcc = '' } = {}) {
  const f = item.fields;
  return outgoingHash({
    channel: f.channel, act: f.act, target: f.target, to, cc, bcc,
    subject: built.subject, text: built.text, form: built.form, link: built.link,
  });
}
