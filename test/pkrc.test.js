import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keypair, Networks } from '@stellar/stellar-sdk';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { loadConfig } from '../src/config.js';
import { buildPaymentTransaction } from '../src/buyer.js';
import { checkOrder } from '../src/verify.js';

const SELLER = 'GCCTLMKTEM36WOFT4ERIQXPPG4IPPHNMZNJTXSZXU35CA66MKP3MEEBE';
const PKRC_ISSUER = Keypair.random().publicKey();
const horizon = { recentPayments: async () => [], transaction: async () => null, transactionPayments: async () => [] };

async function boot(overrides) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pkrc-'));
  const config = loadConfig({ sellerPublicKey: SELLER, dataFile: path.join(dir, 'db.json'), ...overrides });
  const app = createApp({ config, db: openDb(config.dataFile), horizon });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  return { call, close: () => server.close() };
}

test('PKRC is offered only when an issuer is configured', async () => {
  const off = await boot({ pkrcIssuer: '' });
  try {
    assert.deepEqual((await off.call('GET', '/api/config')).body.assets, ['XLM', 'USDC']);
    assert.equal((await off.call('POST', '/api/orders', { amount: '10', asset: 'PKRC' })).status, 400);
  } finally { off.close(); }
  const on = await boot({ pkrcIssuer: PKRC_ISSUER });
  try {
    const cfg = (await on.call('GET', '/api/config')).body;
    assert.deepEqual(cfg.assets, ['XLM', 'USDC', 'PKRC']);
    assert.equal(cfg.pkrcIsTest, true);
    const created = await on.call('POST', '/api/orders', { amount: '1500', asset: 'PKRC' });
    assert.equal(created.status, 201);
    assert.equal(created.body.order.asset.code, 'PKRC');
    assert.equal(created.body.order.asset.issuer, PKRC_ISSUER);
    assert.ok(created.body.order.paymentUri.includes(`asset_code=PKRC&asset_issuer=${PKRC_ISSUER}`));
  } finally { on.close(); }
});

test('the real mainnet PKRC issuer is not flagged as a test token', async () => {
  const cfg = loadConfig({ pkrcIssuer: loadConfig().mainnetPkrcIssuer });
  assert.equal(cfg.pkrcValid, true);
  const s = await boot({ pkrcIssuer: cfg.mainnetPkrcIssuer });
  try { assert.equal((await s.call('GET', '/api/config')).body.pkrcIsTest, false); } finally { s.close(); }
});

test('PKRC payments follow the same rules: XLM does not pay a PKRC order, PKRC from another issuer does not either', () => {
  const T0 = Date.parse('2026-12-17T10:00:00Z');
  const order = {
    id: 'PKP-AAAA1111', memo: 'PKP-AAAA1111', amount: '1500.0000000', asset: { code: 'PKRC', issuer: PKRC_ISSUER }, seller: SELLER,
    createdAt: new Date(T0).toISOString(), expiresAt: new Date(T0 + 600_000).toISOString(),
  };
  const rec = (over) => ({
    type: 'payment', to: SELLER, amount: '1500.0000000', created_at: new Date(T0 + 5000).toISOString(),
    transaction_hash: 'h1', transaction_successful: true,
    transaction: { hash: 'h1', memo: 'PKP-AAAA1111', memo_type: 'text', successful: true }, ...over,
  });
  assert.equal(checkOrder(order, [rec({ asset_type: 'native' })], {}, T0 + 9000).alerts[0].type, 'wrong_asset');
  assert.equal(checkOrder(order, [rec({ asset_type: 'credit_alphanum4', asset_code: 'PKRC', asset_issuer: Keypair.random().publicKey() })], {}, T0 + 9000).alerts[0].type, 'wrong_asset');
  assert.equal(checkOrder(order, [rec({ asset_type: 'credit_alphanum4', asset_code: 'PKRC', asset_issuer: PKRC_ISSUER })], {}, T0 + 9000).status, 'paid');
});

test('the demo buyer builds a PKRC payment with the right asset and memo', () => {
  const kp = Keypair.random();
  const tx = buildPaymentTransaction({
    keypair: kp, sequence: 5, destination: SELLER, asset: { code: 'PKRC', issuer: PKRC_ISSUER },
    amount: '1500.0000000', memo: 'PKP-AAAA1111', networkPassphrase: Networks.TESTNET,
  });
  const op = tx.operations[0];
  assert.equal(op.asset.code, 'PKRC');
  assert.equal(op.asset.issuer, PKRC_ISSUER);
  assert.equal(op.amount, '1500.0000000');
});

test('seller-status tells which tokens the seller wallet cannot receive yet', async () => {
  const mk = (balances) => ({ recentPayments: async () => [], transaction: async () => null, transactionPayments: async () => [], account: async () => (balances ? { balances } : null) });
  const run = async (hz) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-'));
    const config = loadConfig({ sellerPublicKey: SELLER, pkrcIssuer: PKRC_ISSUER, dataFile: path.join(dir, 'db.json') });
    const app = createApp({ config, db: openDb(config.dataFile), horizon: hz });
    const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/seller-status`);
    const cfgRes = await fetch(`http://127.0.0.1:${server.address().port}/api/config`);
    const out = { status: await res.json(), cfg: await cfgRes.json() };
    server.close();
    return out;
  };
  const none = await run(mk([{ asset_type: 'native', balance: '9999' }]));
  assert.deepEqual(none.status.trusted, { USDC: false, PKRC: false });
  assert.equal(none.cfg.assetIssuers.PKRC, PKRC_ISSUER);
  const usdcOnly = await run(mk([{ asset_type: 'native' }, { asset_code: 'USDC', asset_issuer: loadConfig().usdcIssuer, balance: '5' }]));
  assert.deepEqual(usdcOnly.status.trusted, { USDC: true, PKRC: false });
  const both = await run(mk([{ asset_code: 'USDC', asset_issuer: loadConfig().usdcIssuer }, { asset_code: 'PKRC', asset_issuer: PKRC_ISSUER }]));
  assert.deepEqual(both.status.trusted, { USDC: true, PKRC: true });
  assert.equal((await run(mk(null))).status.funded, false);
  const noMethod = await run({ recentPayments: async () => [], transaction: async () => null, transactionPayments: async () => [] });
  assert.equal(noMethod.status.unknown, true);
});

test('trustline transaction contains one changeTrust per token', async () => {
  const { buildTrustTransaction } = await import('../src/buyer.js');
  const kp = Keypair.random();
  const tx = buildTrustTransaction({
    keypair: kp, sequence: 7, networkPassphrase: Networks.TESTNET,
    assets: [{ code: 'USDC', issuer: loadConfig().usdcIssuer }, { code: 'PKRC', issuer: PKRC_ISSUER }],
  });
  assert.equal(tx.operations.length, 2);
  assert.deepEqual(tx.operations.map((o) => o.type), ['changeTrust', 'changeTrust']);
  assert.deepEqual(tx.operations.map((o) => o.line.code), ['USDC', 'PKRC']);
});
