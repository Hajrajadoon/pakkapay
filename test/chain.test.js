import test from 'node:test';
import assert from 'node:assert/strict';
import { Account, Keypair, StrKey } from '@stellar/stellar-sdk';
import { createChain } from '../src/chain.js';

const CONTRACT = StrKey.encodeContract(Buffer.alloc(32, 7));
const SECRET = Keypair.random().secret();
const base = { contractId: CONTRACT, registrarSecret: SECRET, networkPassphrase: 'Test SDF Network ; September 2015', sleep: async () => {} };
const order = () => ({
  id: 'PKP-D433A211', txHash: 'ab'.repeat(32), amount: '5.0000000', received: '5.0000000', asset: { code: 'XLM', issuer: null },
});

function fakeServer({ send = 'PENDING', finals = ['SUCCESS'], prepareError = null, sent = [] } = {}) {
  let i = 0;
  return {
    getAccount: async (pub) => new Account(pub, '10'),
    prepareTransaction: async (tx) => { if (prepareError) throw new Error(prepareError); return tx; },
    sendTransaction: async (tx) => { sent.push(tx); return { status: send, hash: 'f'.repeat(64) }; },
    getTransaction: async () => ({ status: finals[Math.min(i++, finals.length - 1)] }),
  };
}

test('disabled when not configured, with a reason', async () => {
  const c = createChain({ ...base, contractId: '', registrarSecret: '' });
  assert.equal(c.enabled, false);
  await assert.rejects(c.record(order()), /off/);
});
test('disabled when the contract ID or secret is malformed', () => {
  assert.equal(createChain({ ...base, contractId: 'nope' }).enabled, false);
  assert.equal(createChain({ ...base, registrarSecret: 'nope' }).enabled, false);
});
test('records a payment: calls record_payment and returns the transaction hash', async () => {
  const sent = [];
  const c = createChain({ ...base, serverFactory: () => fakeServer({ sent }) });
  assert.equal(c.enabled, true);
  const r = await c.record(order());
  assert.equal(r.txHash, 'f'.repeat(64));
  const call = sent[0].operations[0].func.invokeContract;
  assert.equal(String(call.functionName), 'record_payment');
  assert.equal(call.args.length, 4);
});
test('waits through NOT_FOUND until SUCCESS', async () => {
  const c = createChain({ ...base, serverFactory: () => fakeServer({ finals: ['NOT_FOUND', 'NOT_FOUND', 'SUCCESS'] }) });
  assert.equal((await c.record(order())).txHash, 'f'.repeat(64));
});
test('a failed on-chain transaction is reported', async () => {
  const c = createChain({ ...base, serverFactory: () => fakeServer({ finals: ['FAILED'] }) });
  await assert.rejects(c.record(order()), /failed on-chain/);
});
test('a rejected submission is reported', async () => {
  const c = createChain({ ...base, serverFactory: () => fakeServer({ send: 'ERROR' }) });
  await assert.rejects(c.record(order()), /did not accept/);
});
test('contract errors become friendly messages', async () => {
  const dup = createChain({ ...base, serverFactory: () => fakeServer({ prepareError: 'HostError: Error(Contract, #1)' }) });
  await assert.rejects(dup.record(order()), /already recorded on-chain/);
  const reuse = createChain({ ...base, serverFactory: () => fakeServer({ prepareError: 'HostError: Error(Contract, #2)' }) });
  await assert.rejects(reuse.record(order()), /another order/);
});
test('times out instead of hanging forever', async () => {
  const c = createChain({ ...base, serverFactory: () => fakeServer({ finals: ['NOT_FOUND'] }) });
  await assert.rejects(c.record(order()), /Timed out/);
});
test('refuses an order with no valid payment hash', async () => {
  const c = createChain({ ...base, serverFactory: () => fakeServer() });
  await assert.rejects(c.record({ ...order(), txHash: 'zz' }), /transaction hash/);
});
