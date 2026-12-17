import 'dotenv/config';
import { StrKey, Networks } from '@stellar/stellar-sdk';

export function loadConfig(overrides = {}) {
  const env = process.env;
  const cfg = {
    sellerPublicKey: (env.SELLER_PUBLIC_KEY || '').trim(),
    port: Number(env.PORT) || 3000,
    host: '127.0.0.1',
    horizonUrl: (env.HORIZON_URL || 'https://horizon-testnet.stellar.org').replace(/\/+$/, ''),
    orderTtlMinutes: Number(env.ORDER_TTL_MINUTES) || 10,
    usdcIssuer: (env.USDC_ISSUER || 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5').trim(),
    networkPassphrase: Networks.TESTNET,
    explorerTxUrl: 'https://stellar.expert/explorer/testnet/tx/',
    dataFile: 'data/db.json',
    sorobanRpcUrl: (env.SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org').replace(/\/+$/, ''),
    pkrcIssuer: (env.PKRC_ISSUER || '').trim(),
    mainnetPkrcIssuer: 'GAWW74Z6IXH7SWOHDQH25NDDYHIQEPFBO2ZUVUABBV5K6GQW2TVIM4GJ',
    contractId: (env.CONTRACT_ID || '').trim(),
    registrarSecret: (env.REGISTRAR_SECRET || '').trim(),
    explorerContractUrl: 'https://stellar.expert/explorer/testnet/contract/',
    ...overrides,
  };
  cfg.sellerValid = StrKey.isValidEd25519PublicKey(cfg.sellerPublicKey);
  cfg.pkrcValid = StrKey.isValidEd25519PublicKey(cfg.pkrcIssuer);
  return cfg;
}
