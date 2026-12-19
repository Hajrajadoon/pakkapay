import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { loadConfig } from '../src/config.js';
import { HorizonError } from '../src/horizon.js';

const SELLER = 'GCCTLMKTEM36WOFT4ERIQXPPG4IPPHNMZNJTXSZXU35CA66MKP3MEEBE';

async function boot({ horizon, seller = SELLER } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pakka-'));
  const config = loadConfig({ sellerPublicKey: seller, dataFile: path.join(dir, 'db.json') });
  const clock = { t: Date.parse('2026-12-15T10:00:00Z') };
  const db = openDb(config.dataFile);
  const app = createApp({ config, db, horizon, now: () => clock.t });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  return { call, db, clock, close: () => server.close() };
}

test('full flow: create order, nothing yet, then a real payment turns it paid, and it cannot be reused', async () => {
  let records = [];
  const horizon = { recentPayments: async () => records, transaction: async () => null, transactionPayments: async () => [] };
  const s = await boot({ horizon });
  try {
    const created = await s.call('POST', '/api/orders', { amount: '5', asset: 'XLM' });
    assert.equal(created.status, 201);
    const o = created.body.order;
    assert.match(o.id, /^PKP-[0-9A-F]{8}$/);
    assert.ok(created.body.qr.startsWith('data:image/png;base64,'));
    assert.ok(o.paymentUri.includes('memo=' + o.memo));

    let got = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(got.body.order.status, 'pending');

    records = [{
      type: 'payment', to: SELLER, asset_type: 'native', amount: '5.0000000',
      created_at: new Date(s.clock.t + 5000).toISOString(), transaction_hash: 'a'.repeat(64), transaction_successful: true,
      transaction: { hash: 'a'.repeat(64), memo: o.memo, memo_type: 'text', successful: true },
    }];
    s.clock.t += 10_000;
    got = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(got.body.order.status, 'paid');
    assert.ok(got.body.order.explorerUrl.endsWith('a'.repeat(64)));
    assert.ok(got.body.order.rawUrl.endsWith('/transactions/' + 'a'.repeat(64)));

    // The same transaction cannot pay a second order (different memo anyway, plus the claim is recorded).
    assert.equal(s.db.state.claims['a'.repeat(64)], o.id);
    const second = (await s.call('POST', '/api/orders', { amount: '5' })).body.order;
    s.clock.t += 5000;
    const again = await s.call('GET', '/api/orders/' + second.id);
    assert.equal(again.body.order.status, 'pending');
  } finally { s.close(); }
});

test('underpayment shows an alert and stays pending', async () => {
  let records = [];
  const horizon = { recentPayments: async () => records, transaction: async () => null, transactionPayments: async () => [] };
  const s = await boot({ horizon });
  try {
    const o = (await s.call('POST', '/api/orders', { amount: '5' })).body.order;
    records = [{
      type: 'payment', to: SELLER, asset_type: 'native', amount: '1.0000000',
      created_at: new Date(s.clock.t + 1000).toISOString(), transaction_hash: 'b'.repeat(64), transaction_successful: true,
      transaction: { hash: 'b'.repeat(64), memo: o.memo, memo_type: 'text', successful: true },
    }];
    const got = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(got.body.order.status, 'pending');
    assert.equal(got.body.order.alerts[0].type, 'underpaid');
  } finally { s.close(); }
});

test('expired order', async () => {
  const horizon = { recentPayments: async () => [], transaction: async () => null, transactionPayments: async () => [] };
  const s = await boot({ horizon });
  try {
    const o = (await s.call('POST', '/api/orders', { amount: '1' })).body.order;
    s.clock.t += 11 * 60_000;
    const got = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(got.body.order.status, 'expired');
  } finally { s.close(); }
});

test('input validation and setup errors', async () => {
  const horizon = { recentPayments: async () => [], transaction: async () => null, transactionPayments: async () => [] };
  const s = await boot({ horizon });
  try {
    assert.equal((await s.call('POST', '/api/orders', { amount: '-3' })).status, 400);
    assert.equal((await s.call('POST', '/api/orders', { amount: '2', asset: 'DOGE' })).status, 400);
    assert.equal((await s.call('GET', '/api/orders/PKP-NOPE')).status, 404);
    assert.equal((await s.call('POST', '/api/receipt-check', { txHash: 'xyz' })).status, 400);
  } finally { s.close(); }
  const s2 = await boot({ horizon, seller: '' });
  try {
    const r = await s2.call('POST', '/api/orders', { amount: '2' });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /SELLER_PUBLIC_KEY/);
    assert.equal((await s2.call('GET', '/api/config')).body.sellerConfigured, false);
  } finally { s2.close(); }
});

test('network failure is reported, not crashed', async () => {
  const horizon = { recentPayments: async () => { throw new HorizonError('offline'); }, transaction: async () => null, transactionPayments: async () => [] };
  const s = await boot({ horizon });
  try {
    const o = (await s.call('POST', '/api/orders', { amount: '1' })).body.order;
    const got = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(got.status, 200);
    assert.equal(got.body.networkError, 'offline');
    assert.equal(got.body.order.status, 'pending');
  } finally { s.close(); }
});

test('receipt check says a made-up transaction is fake', async () => {
  const horizon = { recentPayments: async () => [], transaction: async () => null, transactionPayments: async () => [] };
  const s = await boot({ horizon });
  try {
    const r = await s.call('POST', '/api/receipt-check', { txHash: 'c'.repeat(64) });
    assert.equal(r.status, 200);
    assert.equal(r.body.verdict, 'fake');
  } finally { s.close(); }
});

// ---- on-chain receipts ----
const payRecords = (memo, when) => [{
  type: 'payment', to: SELLER, asset_type: 'native', amount: '5.0000000',
  created_at: new Date(when + 1000).toISOString(), transaction_hash: 'd'.repeat(64), transaction_successful: true,
  transaction: { hash: 'd'.repeat(64), memo, memo_type: 'text', successful: true },
}];
const tick = () => new Promise((r) => setTimeout(r, 30));

async function bootWithChain(chain) {
  let records = [];
  const horizon = { recentPayments: async () => records, transaction: async () => null, transactionPayments: async () => [] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pakka-'));
  const config = loadConfig({ sellerPublicKey: SELLER, dataFile: path.join(dir, 'db.json') });
  const clock = { t: Date.parse('2026-12-15T10:00:00Z') };
  const db = openDb(config.dataFile);
  const app = createApp({ config, db, horizon, chain, now: () => clock.t });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  return { call, clock, setRecords: (r) => { records = r; }, close: () => server.close() };
}

test('a paid order is recorded on-chain in the background', async () => {
  const seen = [];
  const chain = { enabled: true, contractId: 'CTEST', record: async (o) => { seen.push(o.id); return { txHash: 'e'.repeat(64) }; } };
  const s = await bootWithChain(chain);
  try {
    const o = (await s.call('POST', '/api/orders', { amount: '5' })).body.order;
    s.setRecords(payRecords(o.memo, s.clock.t));
    s.clock.t += 5000;
    const paid = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(paid.body.order.status, 'paid');
    await tick();
    const after = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(after.body.order.onchain.status, 'recorded');
    assert.ok(after.body.order.onchain.explorerUrl.endsWith('e'.repeat(64)));
    assert.deepEqual(seen, [o.id]);
    assert.equal((await s.call('GET', '/api/config')).body.onchain.enabled, true);
  } finally { s.close(); }
});

test('an on-chain failure never un-pays the order, and is retried up to 3 times', async () => {
  let calls = 0;
  const chain = { enabled: true, contractId: 'CTEST', record: async () => { calls += 1; throw new Error('RPC down'); } };
  const s = await bootWithChain(chain);
  try {
    const o = (await s.call('POST', '/api/orders', { amount: '5' })).body.order;
    s.setRecords(payRecords(o.memo, s.clock.t));
    s.clock.t += 5000;
    await s.call('GET', '/api/orders/' + o.id);
    for (let i = 0; i < 6; i += 1) { await tick(); await s.call('GET', '/api/orders/' + o.id); }
    const last = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(last.body.order.status, 'paid');
    assert.equal(last.body.order.onchain.status, 'failed');
    assert.match(last.body.order.onchain.error, /RPC down/);
    assert.equal(calls, 3);
  } finally { s.close(); }
});

test('without a contract the app behaves exactly as before', async () => {
  const s = await bootWithChain({ enabled: false });
  try {
    const o = (await s.call('POST', '/api/orders', { amount: '5' })).body.order;
    s.setRecords(payRecords(o.memo, s.clock.t));
    s.clock.t += 5000;
    const paid = await s.call('GET', '/api/orders/' + o.id);
    assert.equal(paid.body.order.status, 'paid');
    assert.equal(paid.body.order.onchain, null);
    assert.equal((await s.call('GET', '/api/config')).body.onchain.enabled, false);
  } finally { s.close(); }
});
