// Creates a throwaway TESTNET "registrar" account (the one allowed to write receipts to the
// contract), funds it with Friendbot, and saves it in .env.
import fs from 'node:fs';
import { Keypair } from '@stellar/stellar-sdk';

const ENV = '.env';
let text = fs.existsSync(ENV) ? fs.readFileSync(ENV, 'utf8') : '';
const existing = text.match(/^REGISTRAR_SECRET=(S[A-Z2-7]{55})\s*$/m);
if (existing) {
  console.log('A registrar already exists in .env.');
  console.log('Registrar PUBLIC address (use this as the contract admin):', Keypair.fromSecret(existing[1]).publicKey());
  process.exit(0);
}

const kp = Keypair.random();
console.log('Funding a new testnet registrar with Friendbot...');
const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
if (!res.ok) {
  console.error(`Friendbot failed (status ${res.status}). Try again in a minute.`);
  process.exit(1);
}
const setLine = (key, value) => {
  const re = new RegExp(`^${key}=.*$`, 'm');
  if (re.test(text)) text = text.replace(re, `${key}=${value}`);
  else text += `${text && !text.endsWith('\n') ? '\n' : ''}${key}=${value}\n`;
};
setLine('REGISTRAR_SECRET', kp.secret());
fs.writeFileSync(ENV, text);
console.log('Done. Registrar PUBLIC address (use this as the contract admin):');
console.log(kp.publicKey());
console.log('Its secret key was saved in .env (testnet only, never commit or share it).');
