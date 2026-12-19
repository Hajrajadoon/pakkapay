// Plain-language explanations for the demo buyer script (scripts/pay.js).
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-6)}` : '');

// The counter that is running may be a different copy of the project than the folder you are typing in.
export function sellerMismatchWarning(orderSeller, envSeller) {
  if (!envSeller || !orderSeller || orderSeller === envSeller) return null;
  return `Warning: the counter that is running receives at ${short(orderSeller)}, but this folder's .env says ${short(envSeller)}. ` +
    'You probably have two copies of PakkaPay open. Press Ctrl+C in every terminal running "npm start", then run "npm start" again in THIS folder only.';
}

// Returns null when the buyer can pay the asset, otherwise a message that explains why not.
export function trustlineProblem(asset, balances, setupCommand) {
  if (!asset || !asset.issuer) return null;
  if (balances.some((b) => b.asset_code === asset.code && b.asset_issuer === asset.issuer)) return null;
  const others = balances.filter((b) => b.asset_code === asset.code).map((b) => short(b.asset_issuer));
  let msg = `The demo buyer has no ${asset.code} trustline for the issuer this sale uses (${short(asset.issuer)}).`;
  if (others.length) {
    msg += ` It does hold ${asset.code} from ${others.join(', ')}, which is a different issuer. ` +
      'That means the counter and this folder use different settings (two copies of the project).';
  } else {
    msg += ` Run: ${setupCommand}`;
  }
  return msg;
}
