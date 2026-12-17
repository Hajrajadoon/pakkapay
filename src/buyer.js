// Helpers for the demo "buyer" scripts (testnet only).
import { Account, Asset, BASE_FEE, Memo, Operation, TransactionBuilder } from '@stellar/stellar-sdk';

export function toSdkAsset(asset) {
  return asset && asset.issuer ? new Asset(asset.code, asset.issuer) : Asset.native();
}

export function buildPaymentTransaction({ keypair, sequence, destination, asset, amount, memo, networkPassphrase }) {
  const source = new Account(keypair.publicKey(), String(sequence));
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.payment({ destination, asset: toSdkAsset(asset), amount }))
    .addMemo(Memo.text(memo))
    .setTimeout(60)
    .build();
  tx.sign(keypair);
  return tx;
}

// A transaction that makes `keypair`'s account trust each of the given (non-native) assets.
export function buildTrustTransaction({ keypair, sequence, assets, networkPassphrase }) {
  const source = new Account(keypair.publicKey(), String(sequence));
  const builder = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase });
  for (const a of assets) builder.addOperation(Operation.changeTrust({ asset: toSdkAsset(a) }));
  const tx = builder.setTimeout(60).build();
  tx.sign(keypair);
  return tx;
}
