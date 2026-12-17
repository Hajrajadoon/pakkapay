import { loadConfig } from './src/config.js';
import { openDb } from './src/db.js';
import { createHorizon } from './src/horizon.js';
import { createChain } from './src/chain.js';
import { createApp } from './src/app.js';

const config = loadConfig();
const db = openDb(config.dataFile);
const horizon = createHorizon({ baseUrl: config.horizonUrl });
const chain = createChain({
  contractId: config.contractId,
  registrarSecret: config.registrarSecret,
  rpcUrl: config.sorobanRpcUrl,
  networkPassphrase: config.networkPassphrase,
});
const app = createApp({ config, db, horizon, chain });

app.listen(config.port, config.host, () => {
  console.log(`PakkaPay is running: http://localhost:${config.port}`);
  if (!config.sellerValid) {
    console.log('\nSetup needed: copy .env.example to .env and set SELLER_PUBLIC_KEY to your Stellar testnet address (starts with G).\n');
  } else {
    console.log(`Seller wallet: ${config.sellerPublicKey}`);
  }
  console.log(chain.enabled
    ? `On-chain receipts: ON (contract ${chain.contractId})`
    : `On-chain receipts: off (${chain.problem}). Payments still work.`);
});
