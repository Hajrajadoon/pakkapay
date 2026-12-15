// Stellar amounts have at most 7 decimals. We compare them as whole "stroops" (BigInt) so
// there are no floating point surprises.
const AMOUNT_RE = /^\d{1,12}(\.\d{1,7})?$/;

export function isValidAmount(text) {
  return typeof text === 'string' && AMOUNT_RE.test(text.trim()) && toStroops(text) > 0n;
}

export function toStroops(text) {
  const [whole, frac = ''] = String(text).trim().split('.');
  return BigInt(whole) * 10_000_000n + BigInt(frac.padEnd(7, '0').slice(0, 7));
}

export function fromStroops(value) {
  const v = BigInt(value);
  const whole = v / 10_000_000n;
  const frac = String(v % 10_000_000n).padStart(7, '0');
  return `${whole}.${frac}`;
}

export function normalizeAmount(text) {
  return fromStroops(toStroops(text));
}
