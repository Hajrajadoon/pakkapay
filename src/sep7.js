// Builds a SEP-0007 payment link. Wallets that support it can open it straight from the QR.
export function buildPaymentUri({ destination, amount, memo, asset, networkPassphrase }) {
  const q = [
    ['destination', destination],
    ['amount', amount],
    ['memo', memo],
    ['memo_type', 'MEMO_TEXT'],
    ['network_passphrase', networkPassphrase],
  ];
  if (asset && asset.issuer) {
    q.push(['asset_code', asset.code], ['asset_issuer', asset.issuer]);
  }
  return 'web+stellar:pay?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}
