// Usage: npm run contract:set -- C...   (your deployed contract ID)
// Saves CONTRACT_ID in .env and fills it into README.md and docs/index.html.
import fs from 'node:fs';
import { StrKey } from '@stellar/stellar-sdk';

const id = (process.argv[2] || '').trim();
if (!StrKey.isValidContract(id)) {
  console.error('That is not a valid contract ID. It starts with C and is 56 characters long.');
  process.exit(1);
}

let env = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
if (/^CONTRACT_ID=.*$/m.test(env)) env = env.replace(/^CONTRACT_ID=.*$/m, `CONTRACT_ID=${id}`);
else env += `${env && !env.endsWith('\n') ? '\n' : ''}CONTRACT_ID=${id}\n`;
fs.writeFileSync('.env', env);
console.log('Saved CONTRACT_ID in .env');

for (const file of ['README.md', 'docs/index.html']) {
  if (!fs.existsSync(file)) continue;
  const before = fs.readFileSync(file, 'utf8');
  const after = before.split('CONTRACT_ID_PENDING').join(id);
  fs.writeFileSync(file, after);
  console.log(`${file}: ${before === after ? 'nothing to replace' : 'contract ID filled in'}`);
}
console.log('Restart the app (npm start) to switch on-chain receipts.');
