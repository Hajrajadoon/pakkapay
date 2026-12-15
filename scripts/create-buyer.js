// Creates a throwaway TESTNET buyer account, funds it with Friendbot, and saves its secret in .env.
import fs from 'node:fs';
import { Keypair } from '@stellar/stellar-sdk';

const ENV = '.env';
let text = fs.existsSync(ENV) ? fs.readFileSync(ENV, 'utf8') : '';
const existing = text.match(/^BUYER_SECRET=(S[A-Z2-7]{55})\s*$/m);
if (existing) {
  console.log('A demo buyer already exists in .env. Public address:', Keypair.fromSecret(existing[1]).publicKey());
  console.log('Delete the BUYER_SECRET line in .env if you want a new one.');
  process.exit(0);
}

const kp = Keypair.random();
console.log('Funding a new testnet buyer with Friendbot...');
const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
if (!res.ok) {
  console.error(`Friendbot failed (status ${res.status}). Try again in a minute.`);
  process.exit(1);
}
if (/^BUYER_SECRET=.*$/m.test(text)) {
  text = text.replace(/^BUYER_SECRET=.*$/m, `BUYER_SECRET=${kp.secret()}`);
} else {
  text += `${text && !text.endsWith('\n') ? '\n' : ''}BUYER_SECRET=${kp.secret()}\n`;
}
fs.writeFileSync(ENV, text);
console.log('Done. Demo buyer address:', kp.publicKey());
console.log('Its secret key was saved in .env (testnet only, never commit or share it).');
