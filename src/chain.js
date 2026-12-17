// Records confirmed payments in the PakkaPay Ledger smart contract (Soroban, Stellar testnet).
// The payment is already confirmed on screen by the time this runs; a problem here never
// changes that, it is reported next to the receipt instead.
import {
  rpc, Contract, TransactionBuilder, Keypair, StrKey, nativeToScVal, scValToNative, BASE_FEE,
} from '@stellar/stellar-sdk';
import { toStroops } from './amount.js';

function friendlyError(err) {
  const msg = String(err?.message || err || '');
  if (msg.includes('Error(Contract, #1)')) return 'This order was already recorded on-chain.';
  if (msg.includes('Error(Contract, #2)')) return 'This payment was already recorded for another order.';
  if (msg.includes('Error(Contract, #3)')) return 'The contract refused the amount.';
  if (/account not found|not found/i.test(msg) && /account/i.test(msg)) {
    return 'The registrar account has no testnet funds. Run: npm run registrar:create';
  }
  return msg.replace(/\s+/g, ' ').slice(0, 200) || 'Unknown error.';
}

export function createChain({
  contractId, registrarSecret, rpcUrl, networkPassphrase, serverFactory, sleep,
}) {
  const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let problem = null;
  if (!contractId && !registrarSecret) problem = 'not configured';
  else if (!StrKey.isValidContract(contractId || '')) problem = 'CONTRACT_ID is missing or not a valid contract address';
  else if (!StrKey.isValidEd25519SecretSeed(registrarSecret || '')) problem = 'REGISTRAR_SECRET is missing or invalid';
  const enabled = problem === null;

  const makeServer = () => (serverFactory ? serverFactory() : new rpc.Server(rpcUrl));

  async function buildAndSend(method, args) {
    const server = makeServer();
    const kp = Keypair.fromSecret(registrarSecret);
    const account = await server.getAccount(kp.publicKey());
    const op = new Contract(contractId).call(method, ...args);
    let tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
      .addOperation(op).setTimeout(60).build();
    tx = await server.prepareTransaction(tx); // simulates, so contract errors surface here
    tx.sign(kp);
    const sent = await server.sendTransaction(tx);
    if (sent.status === 'ERROR' || sent.status === 'TRY_AGAIN_LATER') {
      throw new Error(`The network did not accept the record (${sent.status}).`);
    }
    for (let i = 0; i < 30; i += 1) {
      const res = await server.getTransaction(sent.hash);
      if (res.status === 'SUCCESS') return { txHash: sent.hash };
      if (res.status === 'FAILED') throw new Error('The record transaction failed on-chain.');
      await wait(1000);
    }
    throw new Error('Timed out waiting for the on-chain record.');
  }

  async function record(order) {
    if (!enabled) throw new Error(`On-chain recording is off: ${problem}.`);
    const hash = Buffer.from(order.txHash || '', 'hex');
    if (hash.length !== 32) throw new Error('Missing or invalid payment transaction hash.');
    try {
      return await buildAndSend('record_payment', [
        nativeToScVal(order.id, { type: 'string' }),
        nativeToScVal(hash, { type: 'bytes' }),
        nativeToScVal(toStroops(order.received || order.amount), { type: 'i128' }),
        nativeToScVal(order.asset.code, { type: 'symbol' }),
      ]);
    } catch (err) {
      throw new Error(friendlyError(err));
    }
  }

  // Read-only call (no fee, nothing is written). Used by `npm run contract:check`.
  async function read(method, args = []) {
    if (!enabled) throw new Error(`On-chain recording is off: ${problem}.`);
    const server = makeServer();
    const kp = Keypair.fromSecret(registrarSecret);
    const account = await server.getAccount(kp.publicKey());
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
      .addOperation(new Contract(contractId).call(method, ...args)).setTimeout(60).build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw new Error(friendlyError(sim.error));
    return scValToNative(sim.result.retval);
  }

  return { enabled, problem, contractId: enabled ? contractId : null, record, read };
}
