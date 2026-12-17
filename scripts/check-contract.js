// Read-only check that the contract is deployed and answers. Writes nothing, costs nothing.
import { loadConfig } from '../src/config.js';
import { createChain } from '../src/chain.js';

const config = loadConfig();
const chain = createChain({
  contractId: config.contractId,
  registrarSecret: config.registrarSecret,
  rpcUrl: config.sorobanRpcUrl,
  networkPassphrase: config.networkPassphrase,
});
if (!chain.enabled) {
  console.error(`Not ready: ${chain.problem}. Set CONTRACT_ID and run npm run registrar:create first.`);
  process.exit(1);
}
try {
  const [admin, total] = [await chain.read('admin'), await chain.read('total_recorded')];
  console.log('Contract:', chain.contractId);
  console.log('Registrar (admin) on the contract:', admin);
  console.log('Receipts recorded so far:', total);
  console.log('OK: the contract is deployed and answering.');
} catch (err) {
  console.error('Check failed:', err.message);
  process.exit(1);
}
