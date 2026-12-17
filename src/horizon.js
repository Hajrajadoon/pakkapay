// Thin read-only client for the Stellar Horizon API (public testnet server).
export class HorizonError extends Error {}

export function createHorizon({ baseUrl, fetchImpl = fetch }) {
  const txCache = new Map();

  async function getJson(path) {
    let res;
    try {
      res = await fetchImpl(baseUrl + path, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
    } catch (err) {
      throw new HorizonError(`Could not reach Stellar testnet (${err.message}). Check your internet connection.`);
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new HorizonError(`Stellar testnet answered with status ${res.status}.`);
    return res.json();
  }

  async function transaction(hash) {
    if (txCache.has(hash)) return txCache.get(hash);
    const tx = await getJson(`/transactions/${hash}`);
    if (tx) txCache.set(hash, tx);
    return tx;
  }

  // Latest payments involving the seller account, each with its transaction (and memo) attached.
  async function recentPayments(account) {
    const data = await getJson(
      `/accounts/${account}/payments?order=desc&limit=50&join=transactions&include_failed=false`
    );
    if (!data) return []; // account does not exist yet (not funded)
    const records = data._embedded?.records || [];
    for (const r of records) {
      if (r.type === 'payment' && r.to === account && !r.transaction) {
        r.transaction = await transaction(r.transaction_hash);
      }
    }
    return records;
  }

  // The account record (balances, trustlines). Null if the account does not exist yet.
  async function account(id) {
    return getJson(`/accounts/${id}`);
  }

  async function transactionPayments(hash) {
    const data = await getJson(`/transactions/${hash}/payments`);
    return data?._embedded?.records || [];
  }

  return { recentPayments, transaction, transactionPayments, account };
}
