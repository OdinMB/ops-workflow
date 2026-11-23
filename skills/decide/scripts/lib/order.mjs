// Puts the open items in the order the owner walks them: due, blocking, quick, then the rest.
import { parseStamp } from './item.mjs';

export const TIERS = ['due', 'blocking', 'quick', 'rest'];
export const DEFAULT_DUE_HOURS = 48;
export const DEFAULT_QUICK_SECONDS = 30;

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The tier of one item, and whether it is an overdue question or an outbox item past its expiry. */
export function tierOf(item, { now, dueHours = DEFAULT_DUE_HOURS, quickSeconds = DEFAULT_QUICK_SECONDS }) {
  const f = item.fields;
  const expires = parseStamp(f.expires);
  const past = Boolean(expires && now >= expires);
  if (past && f.kind === 'outbox') return { tier: null, expired: true, overdue: false };
  const discuss = f.discuss === 'yes';
  if (expires && (past || expires - now <= dueHours * 3_600_000)) return { tier: 'due', expired: false, overdue: past };
  if ((f.blocks ?? '').trim() !== '') return { tier: 'blocking', expired: false, overdue: false };
  if (!discuss && Number(f.effort) <= quickSeconds) return { tier: 'quick', expired: false, overdue: false };
  return { tier: 'rest', expired: false, overdue: false };
}

function compareWithinTier(a, b) {
  const discuss = (x) => (x.item.fields.discuss === 'yes' ? 1 : 0);
  if (discuss(a) !== discuss(b)) return discuss(a) - discuss(b);
  const ea = parseStamp(a.item.fields.expires)?.getTime() ?? Infinity;
  const eb = parseStamp(b.item.fields.expires)?.getTime() ?? Infinity;
  if (ea !== eb) return ea < eb ? -1 : 1;
  const ca = parseStamp(a.item.fields.created)?.getTime() ?? Infinity;
  const cb = parseStamp(b.item.fields.created)?.getTime() ?? Infinity;
  if (ca !== cb) return ca < cb ? -1 : 1;
  return compareText(a.item.fields.id ?? a.item.stem, b.item.fields.id ?? b.item.stem);
}

/**
 * Orders items that passed the format check. Returns the walk's order (each with its tier and
 * whether it is overdue) and the outbox items past expiry, which the walk archives instead.
 */
export function orderItems(items, options) {
  const placed = items.map((item) => ({ item, ...tierOf(item, options) }));
  const order = placed.filter((p) => p.tier)
    .sort((a, b) => (TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier)) || compareWithinTier(a, b));
  const expired = placed.filter((p) => p.expired).map((p) => p.item);
  return { order, expired };
}
