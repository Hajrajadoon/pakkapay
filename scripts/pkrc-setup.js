// Creates a TEST rupee token called PKRC on Stellar testnet and gives 100,000 of it to the demo buyer.
// The real PKRC (by JaybPay) lives on Stellar mainnet only, so this is a play token for the demo.
import {
  Asset, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder,
} from '@stellar/stellar-sdk';
import { loadConfig } from '../src/config.js';
import { setEnvLine } from './envfile.js';

const config = loadConfig();
if (!process.env.BUYER_SECRET) {
  console.error('No demo buyer yet. Run: npm run buyer:create');
  process.exit(1);
}
const buyer = Keypair.fromSecret(process.env.BUYER_SECRET);
const server = new Horizon.Server(config.horizonUrl);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadAccountWithRetry(pub) {
  for (let i = 0; i < 6; i += 1) {
    try { return await server.loadAccount(pub); } catch { await sleep(1500); }
  }
  throw new Error('Could not load the account from Stellar testnet.');
}

try {
  let issuer;
  const existing = process.env.PKRC_ISSUER_SECRET;
  if (existing) {
    issuer = Keypair.fromSecret(existing);
  } else {
    issuer = Keypair.random();
    console.log('Creating the test PKRC issuer and funding it with Friendbot...');
    const res = await fetch(`https://friendbot.stellar.org/?addr=${issuer.publicKey()}`);
    if (!res.ok) throw new Error(`Friendbot failed (status ${res.status}). Try again in a minute.`);
    setEnvLine('PKRC_ISSUER_SECRET', issuer.secret());
    setEnvLine('PKRC_ISSUER', issuer.publicKey());
  }
  const pkrc = new Asset('PKRC', issuer.publicKey());

  const buyerAccount = await loadAccountWithRetry(buyer.publicKey());
  const hasLine = buyerAccount.balances.some((b) => b.asset_code === 'PKRC' && b.asset_issuer === issuer.publicKey());
  if (!hasLine) {
    const trust = new TransactionBuilder(buyerAccount, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.changeTrust({ asset: pkrc })).setTimeout(60).build();
    trust.sign(buyer);
    await server.submitTransaction(trust);
    console.log('The demo buyer now trusts PKRC.');
  }

  const issuerAccount = await loadAccountWithRetry(issuer.publicKey());
  const mint = new TransactionBuilder(issuerAccount, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: buyer.publicKey(), asset: pkrc, amount: '100000' }))
    .setTimeout(60).build();
  mint.sign(issuer);
  await server.submitTransaction(mint);
  console.log('Gave the demo buyer 100,000 test PKRC.');

  console.log('\nTest PKRC issuer:', issuer.publicKey());
  console.log('Saved PKRC_ISSUER in .env. Restart the app (npm start) to see the PKRC button.');
  console.log('\nLast step: your SELLER wallet must trust this token before it can receive it.');
  console.log('In Varial: Add token, asset code PKRC, issuer ' + issuer.publicKey());
} catch (err) {
  const codes = err?.response?.data?.extras?.result_codes;
  console.error('Failed:', codes ? JSON.stringify(codes) : err.message);
  process.exit(1);
}
