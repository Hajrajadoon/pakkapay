// OPTIONAL fallback for the testnet demo: creates a throwaway "demo seller" wallet that can hold USDC and PKRC,
// because some wallets cannot add custom tokens. It saves the new address as SELLER_PUBLIC_KEY in .env.
// Testnet only. The old seller address is kept in .env as OLD_SELLER_PUBLIC_KEY so you can switch back.
// Safe to run again: it adds any missing trustlines (for example after "npm run pkrc:setup").
import {
  Horizon, Keypair, Networks,
} from '@stellar/stellar-sdk';
import { loadConfig } from '../src/config.js';
import { buildTrustTransaction } from '../src/buyer.js';
import { setEnvLine } from './envfile.js';

const config = loadConfig();
const server = new Horizon.Server(config.horizonUrl);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadWithRetry(pub) {
  for (let i = 0; i < 6; i += 1) {
    try { return await server.loadAccount(pub); } catch { await sleep(1500); }
  }
  throw new Error('Could not load the account from Stellar testnet.');
}

try {
  let kp;
  if (process.env.DEMO_SELLER_SECRET) {
    kp = Keypair.fromSecret(process.env.DEMO_SELLER_SECRET);
  } else {
    kp = Keypair.random();
    console.log('Creating a demo seller wallet and funding it with Friendbot...');
    const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
    if (!res.ok) throw new Error(`Friendbot failed (status ${res.status}). Try again in a minute.`);
    if (config.sellerPublicKey) setEnvLine('OLD_SELLER_PUBLIC_KEY', config.sellerPublicKey);
    setEnvLine('DEMO_SELLER_SECRET', kp.secret());
    setEnvLine('SELLER_PUBLIC_KEY', kp.publicKey());
  }

  const wanted = [{ code: 'USDC', issuer: config.usdcIssuer }];
  if (config.pkrcValid) wanted.push({ code: 'PKRC', issuer: config.pkrcIssuer });

  const account = await loadWithRetry(kp.publicKey());
  const missing = wanted.filter((a) => !account.balances.some((b) => b.asset_code === a.code && b.asset_issuer === a.issuer));
  if (missing.length) {
    const tx = buildTrustTransaction({
      keypair: kp, sequence: account.sequenceNumber(), assets: missing, networkPassphrase: Networks.TESTNET,
    });
    await server.submitTransaction(tx);
    console.log(`Added trustlines: ${missing.map((a) => a.code).join(', ')}`);
  } else {
    console.log('All trustlines are already in place.');
  }
  if (!config.pkrcValid) console.log('Note: PKRC is not set up yet. Run "npm run pkrc:setup", then run this command again.');

  console.log('\nDemo seller address:', kp.publicKey());
  console.log('Saved as SELLER_PUBLIC_KEY in .env. Restart the app (npm start).');
  console.log('This is a throwaway TESTNET wallet. Never use it for real money.');
} catch (err) {
  const codes = err?.response?.data?.extras?.result_codes;
  console.error('Failed:', codes ? JSON.stringify(codes) : err.message);
  process.exit(1);
}
