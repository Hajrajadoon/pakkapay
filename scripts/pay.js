// Demo buyer: pays the newest pending order from your counter, or cheats on purpose.
//   npm run pay                          pays the exact amount (a real payment)
//   npm run pay -- --cheat underpay      pays half the amount
//   npm run pay -- --cheat wrongmemo     right amount, made-up memo
//   npm run pay -- --cheat wrongwallet   pays someone else (yourself) instead of the seller
//   npm run pay -- --cheat wrongasset    pays XLM for a USDC or PKRC sale
import { Horizon, Keypair, Networks } from '@stellar/stellar-sdk';
import { loadConfig } from '../src/config.js';
import { buildPaymentTransaction } from '../src/buyer.js';
import { toStroops, fromStroops } from '../src/amount.js';
import { sellerMismatchWarning, trustlineProblem } from '../src/diagnose.js';

const config = loadConfig();
const args = process.argv.slice(2);
const cheatIdx = args.indexOf('--cheat');
const cheat = cheatIdx >= 0 ? args[cheatIdx + 1] : null;
if (cheat && !['underpay', 'wrongmemo', 'wrongwallet', 'wrongasset'].includes(cheat)) {
  console.error('Unknown cheat. Use: underpay, wrongmemo, wrongwallet or wrongasset.');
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

const mismatch = sellerMismatchWarning(order.seller, config.sellerPublicKey);
if (mismatch) console.warn(mismatch + '\n');

let amount = order.amount;
let memo = order.memo;
let destination = order.seller;
let payAsset = order.asset;
if (cheat === 'underpay') amount = fromStroops(toStroops(order.amount) / 2n || 1n);
if (cheat === 'wrongmemo') memo = 'PKP-FAKE0000';
if (cheat === 'wrongwallet') destination = buyer.publicKey();
if (cheat === 'wrongasset') {
  if (!order.asset.issuer) {
    console.error('wrongasset needs a USDC or PKRC sale (it pays XLM instead). Create a USDC or PKRC sale first.');
    process.exit(1);
  }
  payAsset = { code: 'XLM', issuer: null };
}

const server = new Horizon.Server(config.horizonUrl);
let account;
try {
  account = await server.loadAccount(buyer.publicKey());
} catch {
  console.error('Could not load the demo buyer account. Check your internet connection, or run: npm run buyer:create');
  process.exit(1);
}

if (payAsset.issuer) {
  const setup = payAsset.code === 'PKRC' ? 'npm run pkrc:setup' : 'npm run buyer:usdc';
  const problem = trustlineProblem(payAsset, account.balances, setup);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  const bal = account.balances.find((b) => b.asset_code === payAsset.code && b.asset_issuer === payAsset.issuer);
  if (toStroops(bal.balance) < toStroops(amount)) {
    console.error(`The demo buyer has only ${bal.balance} ${payAsset.code} but needs ${amount}. ${payAsset.code === 'USDC' ? 'Fund it with test USDC (see the README).' : 'Run: ' + setup}`);
    process.exit(1);
  }
}

console.log(`Order ${order.id}: paying ${amount} ${payAsset.code}${cheat ? ` (cheat: ${cheat})` : ''}...`);
try {
  const tx = buildPaymentTransaction({
    keypair: buyer,
    sequence: account.sequenceNumber(),
    destination,
    asset: payAsset,
    amount,
    memo,
    networkPassphrase: Networks.TESTNET,
  });
  const result = await server.submitTransaction(tx);
  console.log('Sent. Transaction ID:', result.hash);
  console.log('Explorer:', config.explorerTxUrl + result.hash);
} catch (err) {
  const codes = err?.response?.data?.extras?.result_codes;
  const ops = codes?.operations || [];
  if (ops.includes('op_no_trust')) {
    console.error(`Payment failed: the receiving wallet has no ${payAsset.code} trustline. In your wallet (Varial) choose Add token and add ${payAsset.code} with issuer ${payAsset.issuer}.`);
  } else if (ops.includes('op_underfunded')) {
    console.error(`Payment failed: not enough ${payAsset.code} in the demo buyer account.`);
  } else {
    console.error('Payment failed:', codes ? JSON.stringify(codes) : err.message);
  }
  process.exit(1);
}
