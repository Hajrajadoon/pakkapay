// Adds a USDC trustline to the demo buyer (testnet). Then fund it with test USDC (see README).
import { Asset, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { loadConfig } from '../src/config.js';

const config = loadConfig();
if (!process.env.BUYER_SECRET) {
  console.error('No demo buyer yet. Run: npm run buyer:create');
  process.exit(1);
}
const kp = Keypair.fromSecret(process.env.BUYER_SECRET);
const server = new Horizon.Server(config.horizonUrl);
try {
  const account = await server.loadAccount(kp.publicKey());
  const has = account.balances.some((b) => b.asset_code === 'USDC' && b.asset_issuer === config.usdcIssuer);
  if (!has) {
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.changeTrust({ asset: new Asset('USDC', config.usdcIssuer) }))
      .setTimeout(60).build();
    tx.sign(kp);
    await server.submitTransaction(tx);
    console.log('USDC trustline added to the demo buyer.');
  } else {
    console.log('The demo buyer already has a USDC trustline.');
  }
  console.log('\nNext: get test USDC for the buyer.');
  console.log('1. Open https://lab.stellar.org/account/fund (network: Testnet)');
  console.log('2. Paste this buyer address:', kp.publicKey());
  console.log('3. Click Fund next to "20 USDC".');
  console.log('\nAlso make sure your SELLER wallet has a USDC trustline (Varial: Add token, USDC, issuer ' + config.usdcIssuer + ').');
} catch (err) {
  const codes = err?.response?.data?.extras?.result_codes;
  console.error('Failed:', codes ? JSON.stringify(codes) : err.message);
  process.exit(1);
}
