import { toStroops, fromStroops } from './amount.js';

const SKEW_MS = 10_000;   // allowed clock difference between this computer and the network
const GRACE_MS = 60_000;  // a payment sent just before expiry still counts

function sameAsset(record, asset) {
  if (!asset.issuer) return record.asset_type === 'native';
  return record.asset_code === asset.code && record.asset_issuer === asset.issuer;
}

function assetLabel(asset) {
  return asset.code || 'XLM';
}

/**
 * Decide whether an order has really been paid.
 * Pure function: no network, no clock, no disk. `records` are Horizon payment records
 * (with their transaction joined in). Anything that does not match EXACTLY is rejected
 * and reported as an alert, never counted.
 */
export function checkOrder(order, records, claims, nowMs = Date.now()) {
  const alerts = [];
  const seen = new Set();
  const alert = (type, txHash, detail) => {
    const key = `${type}:${txHash}`;
    if (seen.has(key)) return;
    seen.add(key);
    alerts.push({ type, txHash, detail });
  };

  const createdMs = Date.parse(order.createdAt);
  const expiresMs = Date.parse(order.expiresAt);
  const want = toStroops(order.amount);

  for (const r of records) {
    if (r.type !== 'payment' || r.to !== order.seller) continue;
    const tx = r.transaction;
    if (!tx || tx.memo_type !== 'text' || tx.memo !== order.memo) continue;
    if (r.transaction_successful === false || tx.successful === false) continue;

    const hash = r.transaction_hash || tx.hash;
    const paidMs = Date.parse(r.created_at);

    if (paidMs < createdMs - SKEW_MS) {
      alert('stale', hash, 'This payment is older than the order.');
      continue;
    }
    if (paidMs > expiresMs + GRACE_MS) {
      alert('late', hash, 'This payment arrived after the order expired.');
      continue;
    }
    if (claims[hash] && claims[hash] !== order.id) {
      alert('reused', hash, `This payment was already used for order ${claims[hash]}.`);
      continue;
    }
    if (!sameAsset(r, order.asset)) {
      const got = r.asset_type === 'native' ? 'XLM' : r.asset_code;
      alert('wrong_asset', hash, `Paid in ${got}, but the order is in ${assetLabel(order.asset)}.`);
      continue;
    }
    const got = toStroops(r.amount);
    if (got < want) {
      alert('underpaid', hash, `Received ${r.amount} ${assetLabel(order.asset)}, but ${order.amount} is required.`);
      continue;
    }
    return {
      status: 'paid',
      txHash: hash,
      paidAt: r.created_at,
      received: fromStroops(got),
      overpaid: got > want,
      alerts,
    };
  }

  if (nowMs > expiresMs) return { status: 'expired', alerts };
  return { status: 'pending', alerts };
}

/**
 * Judge a transaction a customer claims to have made (the "receipt check").
 * `tx` is the Horizon transaction or null if it does not exist, `payments` its payment operations.
 */
export function judgeReceipt({ tx, payments, seller, orders, claims }) {
  if (!tx) {
    return {
      verdict: 'fake',
      message: 'No transaction with this ID exists on Stellar testnet. This receipt is fake.',
    };
  }
  if (tx.successful === false) {
    return { verdict: 'failed', message: 'This transaction exists but it failed, so no money moved.' };
  }
  const toSeller = payments.filter((p) => p.type === 'payment' && p.to === seller);
  if (toSeller.length === 0) {
    return {
      verdict: 'other_wallet',
      message: 'This is a real transaction, but it did not pay your wallet.',
    };
  }
  const p = toSeller[0];
  const label = p.asset_type === 'native' ? 'XLM' : p.asset_code;
  const claimedBy = claims[tx.hash];
  if (claimedBy) {
    return {
      verdict: 'used',
      message: `Genuine payment of ${p.amount} ${label}, but it was already counted for order ${claimedBy}. Do not accept it again.`,
      orderId: claimedBy,
    };
  }
  const order = Object.values(orders).find((o) => o.memo === tx.memo);
  if (order) {
    return {
      verdict: 'genuine_unclaimed',
      message: `Genuine payment of ${p.amount} ${label} for order ${order.id}. It will be counted when that order's screen refreshes.`,
      orderId: order.id,
    };
  }
  return {
    verdict: 'unmatched',
    message: `Genuine payment of ${p.amount} ${label} to your wallet, but it does not belong to any of your orders.`,
  };
}
