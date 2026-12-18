# PakkaPay: how to run (for judges and agents)

Needs Node.js 20 or newer. Everything runs on Stellar **testnet** with free play money. No secrets are required.

```
npm install
npm run quickstart     # creates and funds a testnet seller, a demo buyer and a test PKRC rupee token; writes .env
npm start              # counter at http://localhost:3000
```

Then open http://localhost:3000, choose XLM or PKRC, enter an amount, click "Show payment code".
In a second terminal:

```
npm run pay                          # real payment: screen turns green
npm run pay -- --cheat underpay      # rejected: red warning
npm run pay -- --cheat wrongmemo     # ignored
npm run pay -- --cheat wrongasset    # needs a USDC or PKRC sale
```

Tests: `npm test` (Node) and `cd contract && cargo test` (Soroban contract).

Smart contract: PakkaPay Ledger, `CBEY67DWMKM5J5XSAHRJPP2DHJIW7Z4YCR62J66TKDL3STYJZITID4V3` on Stellar testnet
(https://stellar.expert/explorer/testnet/contract/CBEY67DWMKM5J5XSAHRJPP2DHJIW7Z4YCR62J66TKDL3STYJZITID4V3).
On-chain receipts are written only if the contract is configured with its registrar key (see README, "Deploy the contract");
the rest of the app works without it.
