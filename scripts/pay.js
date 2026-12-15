// Demo buyer: pays the newest pending order from your counter, or cheats on purpose.
//   npm run pay                       pays the exact amount (a real payment)
//   npm run pay -- --cheat underpay   pays half the amount
//   npm run pay -- --cheat wrongmemo  pays the right amount with a made-up memo
//   npm run pay -- --cheat wrongwallet pays someone else (yourself) instead of the seller
import { Horizon, Keypair, Networks } from '@stellar/stellar-sdk';
import { loadConfig } from '../src/config.js';
import { buildPaymentTransaction } from '../src/buyer.js';
import { toStroops, fromStroops } from '../src/amount.js';

const config = loadConfig();
const args = process.argv.slice(2);
const cheatIdx = args.indexOf('--cheat');
const cheat = cheatIdx >= 0 ? args[cheatIdx + 1] : null;
if (cheat && !['underpay', 'wrongmemo', 'wrongwallet'].includes(cheat)) {
  console.error('Unknown cheat. Use: underpay, wrongmemo or wrongwallet.');
  process.exit(1);
}

const secret = process.env.BUYER_SECRET;
if (!secret) {
  console.error('No demo buyer yet. Run: npm run buyer:create');
  process.exit(1);
}
const buyer = Keypair.fromSecret(secret);

let order;
try {
  const res = await fetch(`http://localhost:${config.port}/api/orders`);
  const { orders } = await res.json();
  order = orders.find((o) => o.status === 'pending');
} catch {
  console.error(`Could not reach PakkaPay at http://localhost:${config.port}. Is "npm start" running?`);
  process.exit(1);
}
if (!order) {
  console.error('No pending order. Create one on the counter screen first.');
  process.exit(1);
}
if (order.asset.issuer) {
  console.error('The demo buyer only holds XLM. Create the order in XLM, or pay USDC from your own wallet.');
  process.exit(1);
}

let amount = order.amount;
let memo = order.memo;
let destination = order.seller;
if (cheat === 'underpay') amount = fromStroops(toStroops(order.amount) / 2n || 1n);
if (cheat === 'wrongmemo') memo = 'PKP-FAKE0000';
if (cheat === 'wrongwallet') destination = buyer.publicKey();

console.log(`Order ${order.id}: paying ${amount} XLM${cheat ? ` (cheat: ${cheat})` : ''}...`);
const server = new Horizon.Server(config.horizonUrl);
try {
  const account = await server.loadAccount(buyer.publicKey());
  const tx = buildPaymentTransaction({
    keypair: buyer,
    sequence: account.sequenceNumber(),
    destination,
    asset: order.asset,
    amount,
    memo,
    networkPassphrase: Networks.TESTNET,
  });
  const result = await server.submitTransaction(tx);
  console.log('Sent. Transaction ID:', result.hash);
  console.log('Explorer:', config.explorerTxUrl + result.hash);
} catch (err) {
  const codes = err?.response?.data?.extras?.result_codes;
  console.error('Payment failed:', codes ? JSON.stringify(codes) : err.message);
  process.exit(1);
}
