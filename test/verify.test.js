import test from 'node:test';
import assert from 'node:assert/strict';
import { checkOrder, judgeReceipt } from '../src/verify.js';
import { isValidAmount, toStroops, normalizeAmount } from '../src/amount.js';

const SELLER = 'GCCTLMKTEM36WOFT4ERIQXPPG4IPPHNMZNJTXSZXU35CA66MKP3MEEBE';
const T0 = Date.parse('2026-12-15T10:00:00Z');
const order = (over = {}) => ({
  id: 'PKP-AAAA1111', memo: 'PKP-AAAA1111', amount: '5.0000000',
  asset: { code: 'XLM', issuer: null }, seller: SELLER,
  createdAt: new Date(T0).toISOString(), expiresAt: new Date(T0 + 600_000).toISOString(), ...over,
});
const pay = (over = {}, tx = {}) => ({
  type: 'payment', to: SELLER, from: 'GBUYER', asset_type: 'native', amount: '5.0000000',
  created_at: new Date(T0 + 30_000).toISOString(), transaction_hash: 'h1', transaction_successful: true,
  transaction: { hash: 'h1', memo: 'PKP-AAAA1111', memo_type: 'text', successful: true, ...tx }, ...over,
});
const now = T0 + 60_000;

test('exact payment is accepted', () => {
  const r = checkOrder(order(), [pay()], {}, now);
  assert.equal(r.status, 'paid');
  assert.equal(r.txHash, 'h1');
  assert.equal(r.overpaid, false);
});
test('no payment stays pending', () => {
  assert.equal(checkOrder(order(), [], {}, now).status, 'pending');
});
test('underpayment is rejected and reported', () => {
  const r = checkOrder(order(), [pay({ amount: '2.0000000' })], {}, now);
  assert.equal(r.status, 'pending');
  assert.equal(r.alerts[0].type, 'underpaid');
});
test('overpayment is accepted and flagged', () => {
  const r = checkOrder(order(), [pay({ amount: '7.5000000' })], {}, now);
  assert.equal(r.status, 'paid');
  assert.equal(r.overpaid, true);
});
test('payment with a different memo is ignored', () => {
  const r = checkOrder(order(), [pay({}, { memo: 'PKP-BBBB2222' })], {}, now);
  assert.equal(r.status, 'pending');
  assert.equal(r.alerts.length, 0);
});
test('payment to another wallet is ignored', () => {
  assert.equal(checkOrder(order(), [pay({ to: 'GSOMEONEELSE' })], {}, now).status, 'pending');
});
test('payment older than the order is rejected as stale', () => {
  const r = checkOrder(order(), [pay({ created_at: new Date(T0 - 3_600_000).toISOString() })], {}, now);
  assert.equal(r.status, 'pending');
  assert.equal(r.alerts[0].type, 'stale');
});
test('payment already used for another order is rejected as reused', () => {
  const r = checkOrder(order(), [pay()], { h1: 'PKP-OTHER000' }, now);
  assert.equal(r.status, 'pending');
  assert.equal(r.alerts[0].type, 'reused');
});
test('wrong asset is rejected', () => {
  const o = order({ asset: { code: 'USDC', issuer: 'GISSUER' } });
  const r = checkOrder(o, [pay()], {}, now);
  assert.equal(r.status, 'pending');
  assert.equal(r.alerts[0].type, 'wrong_asset');
});
test('USDC from a different issuer is rejected', () => {
  const o = order({ asset: { code: 'USDC', issuer: 'GISSUER' } });
  const r = checkOrder(o, [pay({ asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GFAKE' })], {}, now);
  assert.equal(r.alerts[0].type, 'wrong_asset');
});
test('correct USDC is accepted', () => {
  const o = order({ asset: { code: 'USDC', issuer: 'GISSUER' } });
  const r = checkOrder(o, [pay({ asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GISSUER' })], {}, now);
  assert.equal(r.status, 'paid');
});
test('failed transactions are ignored', () => {
  const r = checkOrder(order(), [pay({ transaction_successful: false })], {}, now);
  assert.equal(r.status, 'pending');
});
test('non-text memo is ignored', () => {
  assert.equal(checkOrder(order(), [pay({}, { memo_type: 'id' })], {}, now).status, 'pending');
});
test('order expires when unpaid', () => {
  assert.equal(checkOrder(order(), [], {}, T0 + 601_000).status, 'expired');
});
test('payment long after expiry is rejected as late', () => {
  const r = checkOrder(order(), [pay({ created_at: new Date(T0 + 900_000).toISOString() })], {}, T0 + 901_000);
  assert.equal(r.alerts[0].type, 'late');
});
test('amount helpers', () => {
  assert.equal(isValidAmount('5'), true);
  assert.equal(isValidAmount('12.50'), true);
  assert.equal(isValidAmount('0'), false);
  assert.equal(isValidAmount('-1'), false);
  assert.equal(isValidAmount('1.12345678'), false);
  assert.equal(isValidAmount('abc'), false);
  assert.equal(toStroops('0.1') + toStroops('0.2'), toStroops('0.3'));
  assert.equal(normalizeAmount('12.5'), '12.5000000');
});

const receiptBase = { seller: SELLER, orders: {}, claims: {} };
const realTx = { hash: 'h1', successful: true, memo: 'PKP-AAAA1111' };
const toMe = [{ type: 'payment', to: SELLER, asset_type: 'native', amount: '5.0000000' }];
test('receipt: unknown transaction is fake', () => {
  assert.equal(judgeReceipt({ ...receiptBase, tx: null, payments: [] }).verdict, 'fake');
});
test('receipt: failed transaction', () => {
  assert.equal(judgeReceipt({ ...receiptBase, tx: { ...realTx, successful: false }, payments: toMe }).verdict, 'failed');
});
test('receipt: paid someone else', () => {
  const p = [{ type: 'payment', to: 'GOTHER', asset_type: 'native', amount: '5' }];
  assert.equal(judgeReceipt({ ...receiptBase, tx: realTx, payments: p }).verdict, 'other_wallet');
});
test('receipt: already used', () => {
  const j = judgeReceipt({ ...receiptBase, tx: realTx, payments: toMe, claims: { h1: 'PKP-AAAA1111' } });
  assert.equal(j.verdict, 'used');
});
test('receipt: genuine but not yet counted', () => {
  const orders = { 'PKP-AAAA1111': { id: 'PKP-AAAA1111', memo: 'PKP-AAAA1111' } };
  assert.equal(judgeReceipt({ ...receiptBase, tx: realTx, payments: toMe, orders }).verdict, 'genuine_unclaimed');
});
test('receipt: genuine but unrelated to any order', () => {
  assert.equal(judgeReceipt({ ...receiptBase, tx: realTx, payments: toMe }).verdict, 'unmatched');
});
