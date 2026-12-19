<div align="center">

<img src="./assets/logo.svg" alt="PakkaPay logo" width="460" />

<br />

### A payment screenshot can be faked. The blockchain can't.

**A talking cash counter for sellers who accept stablecoins and XLM. It creates a one-time payment code for every sale, watches the Stellar network, and turns green only when the money has really arrived. Fake, short, reused and misdirected payments are rejected with a clear reason, and every confirmed sale can be written to a Soroban smart contract as a receipt that can never be replayed.**

<br />

[![Website](https://img.shields.io/badge/Website-GitHub%20Pages-0a4d3a?style=for-the-badge&logo=github&logoColor=white)](https://hajrajadoon.github.io/pakkapay/)
![Stellar](https://img.shields.io/badge/Stellar-testnet-0e6a50?style=for-the-badge)
![Node](https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Soroban](https://img.shields.io/badge/Soroban-SDK%2030-6e56cf?style=for-the-badge)
![Tests](https://img.shields.io/badge/tests-55%20passing-2ea44f?style=for-the-badge)
![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)

<br />

**[Website](https://hajrajadoon.github.io/pakkapay/)** · **[Proof on Stellar](#proof-real-transactions-on-stellar-testnet)** · **[How It Works](#how-pakkapay-works)** · **[Getting Started](#getting-started)** · **[FAQ](#faq)**

<br />

> Built for **Stellar Hacks: Full Orbit** (Stellar Development Foundation × DoraHacks), December 2026.

</div>

---

## Table of Contents

- [Overview](#overview)
- [Live Deployment](#live-deployment)
- [Proof: Real Transactions on Stellar Testnet](#proof-real-transactions-on-stellar-testnet)
- [The Problem and Our Solution](#the-problem-and-our-solution)
- [Key Features](#key-features)
- [How PakkaPay Works](#how-pakkapay-works)
- [System Architecture](#system-architecture)
- [Workflow Diagrams](#workflow-diagrams)
- [The Payment Rules](#the-payment-rules)
- [Smart Contract: PakkaPay Ledger](#smart-contract-pakkapay-ledger)
- [Commands](#commands)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Using the Counter](#using-the-counter)
- [Stellar Integration](#stellar-integration)
- [Design Decisions](#design-decisions)
- [Security and Fair Play](#security-and-fair-play)
- [Limitations](#limitations)
- [FAQ](#faq)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Author](#author)

---

## Overview

*Pakka* is Urdu for "certain". PakkaPay is built around one question every small seller asks when a customer says "I've paid": **is the money really there?**

Today the answer is usually a screenshot, and screenshots can be edited, replayed or produced by spoof apps. PakkaPay replaces the screenshot with the ledger:

1. The seller enters an amount.
2. PakkaPay creates a **one-time order** with its own memo and a 10-minute timer, and shows a payment QR code.
3. The customer pays from any Stellar wallet.
4. PakkaPay **watches the seller's wallet on Stellar** and compares every payment with the order.
5. An exact match turns the screen **green and speaks "Payment received"**. Anything else stays unpaid and shows a **red reason**.
6. The confirmed payment is written to the **PakkaPay Ledger smart contract** on Soroban (optional), so each receipt exists on-chain exactly once.
7. If a customer shows a screenshot instead, the seller pastes its transaction ID into the **Receipt check**: fake, failed, paid-someone-else, already used, or genuine.

Everything runs on your own computer with Node.js. The server only reads public data from Stellar, so it never needs a private key.

<div align="center">
<img src="docs/screenshot-received.png" alt="PakkaPay counter turned green showing Received 6 XLM" width="760" />
<br /><sub>The counter after a real payment on Stellar testnet (15 December 2026): green screen, amount, order ID and a link to the public record.</sub>
</div>

---

## Live Deployment

| Component | Where | URL |
|---|---|---|
| **Website** (explainer + simulated counter) | GitHub Pages | [hajrajadoon.github.io/pakkapay](https://hajrajadoon.github.io/pakkapay/) |
| **Counter app** | Your own computer (no server needed) | `npm start` → `http://localhost:3000` |
| **Smart contract** (PakkaPay Ledger) | Stellar testnet | [`CBEY67DWMKM5J5XSAHRJPP2DHJIW7Z4YCR62J66TKDL3STYJZITID4V3`](https://stellar.expert/explorer/testnet/contract/CBEY67DWMKM5J5XSAHRJPP2DHJIW7Z4YCR62J66TKDL3STYJZITID4V3) |
| **Source code** | GitHub | [github.com/Hajrajadoon/pakkapay](https://github.com/Hajrajadoon/pakkapay) |
| **Demo video** | YouTube | *added at submission* |

| | |
|---|---|
| **Network** | Stellar testnet |
| **Data source** | Horizon API: `https://horizon-testnet.stellar.org` · Soroban RPC: `https://soroban-testnet.stellar.org` |
| **Seller wallets used in the demo** | [`GCCTLM…3MEEBE`](https://stellar.expert/explorer/testnet/account/GCCTLMKTEM36WOFT4ERIQXPPG4IPPHNMZNJTXSZXU35CA66MKP3MEEBE) (XLM runs, 15–17 Dec) · [`GDMH…TFOC`](https://stellar.expert/explorer/testnet/account/GDMHQ2SSEXTVEABJQY5L2ZTFEBKG6VCSFN4KXDEENWJF5E44CGCLTFOC) (PKRC demo seller, 17 Dec) |

The website's counter is a **browser simulation** so anyone can try the idea without setup. The real checks run in the Node app against Stellar, and the proof below was produced by that app.

![PakkaPay website](docs/landing.png)

---

## Proof: Real Transactions on Stellar Testnet

These were made on **15 and 17 December 2026**, during the hackathon, with the built-in demo buyer (`npm run pay`). Each hash opens the public record on Stellar Expert, and the **raw** link beside it is the network's own record (Horizon). If Stellar Expert says "not found" (it can lag or re-index its testnet data), the raw link still works.

| # | Order | What the buyer did | Result | Transaction |
|:-:|---|---|:-:|---|
| 1 | `PKP-D433A211` | Paid 5 XLM with the right memo | ✅ accepted | [`cc64e510…cd173`](https://stellar.expert/explorer/testnet/tx/cc64e51090415470fd1ed74903fac0d2cf2f35f9b9f8c7f42c4f86c9e98cd173) · [raw](https://horizon-testnet.stellar.org/transactions/cc64e51090415470fd1ed74903fac0d2cf2f35f9b9f8c7f42c4f86c9e98cd173) |
| 2 | `PKP-6068801A` | Paid **3** XLM on a 6 XLM sale (`--cheat underpay`) | ❌ rejected: underpaid | [`9a689695…2135b`](https://stellar.expert/explorer/testnet/tx/9a689695e6405a1f393d39b4ae0a91d1dc0061d0a30de7c6bc29644d94e2135b) · [raw](https://horizon-testnet.stellar.org/transactions/9a689695e6405a1f393d39b4ae0a91d1dc0061d0a30de7c6bc29644d94e2135b) |
| 3 | `PKP-6068801A` | Paid 6 XLM with a **made-up memo** (`--cheat wrongmemo`) | ❌ ignored | [`84b00701…43d80`](https://stellar.expert/explorer/testnet/tx/84b00701852befabac15868591e57f7947f41bbdf3e8111bb822c7d335243d80) · [raw](https://horizon-testnet.stellar.org/transactions/84b00701852befabac15868591e57f7947f41bbdf3e8111bb822c7d335243d80) |
| 4 | `PKP-6068801A` | Paid 6 XLM with the right memo | ✅ accepted | [`92c9789d…a4f2a`](https://stellar.expert/explorer/testnet/tx/92c9789da5031571eccdbbf20a3a339a2b36f6864a236845432e647bea5a4f2a) · [raw](https://horizon-testnet.stellar.org/transactions/92c9789da5031571eccdbbf20a3a339a2b36f6864a236845432e647bea5a4f2a) |

Order `PKP-6068801A` stayed unpaid through the two bad payments and turned green only on the third, correct one.

**PKRC payment (17 December 2026).** Order `PKP-A537C8C8` (Rs 1,500) was paid with **1,500 PKRC** (a testnet play token, issuer [`GAN4…ALFM`](https://stellar.expert/explorer/testnet/asset/PKRC-GAN4RFZQT3DFCA2E4SJLJCRFNONMHOLETS7IKHTHTYJEFXTOTAHHALFM)) to the demo seller `GDMH…TFOC`: [`db414546…f59aa7`](https://stellar.expert/explorer/testnet/tx/db414546e6ebda3478b6ce51c61b49a06e7fd2da67c37dace89add753af59aa7) · [raw](https://horizon-testnet.stellar.org/transactions/db414546e6ebda3478b6ce51c61b49a06e7fd2da67c37dace89add753af59aa7). The memo is the order ID, `PKP-A537C8C8`.

**On-chain receipt (17 December 2026).** Order `PKP-82A25E63` was paid with 5 XLM ([`7e805101…03cde`](https://stellar.expert/explorer/testnet/tx/7e805101998db96030dffcd2ce6fe57db521f750fd9652f257ff73985c703cde) · [raw](https://horizon-testnet.stellar.org/transactions/7e805101998db96030dffcd2ce6fe57db521f750fd9652f257ff73985c703cde)). The counter then called the contract, which stored the receipt: [`38e933f6…3a269`](https://stellar.expert/explorer/testnet/tx/38e933f6b4de6dbd5e30068baa613cb9b7d3a6ee19d9045cab8148c2fb53a269) · [raw](https://horizon-testnet.stellar.org/transactions/38e933f6b4de6dbd5e30068baa613cb9b7d3a6ee19d9045cab8148c2fb53a269) is the `record_payment("PKP-82A25E63", …, 50000000, "XLM")` call, visible on the [contract page](https://stellar.expert/explorer/testnet/contract/CBEY67DWMKM5J5XSAHRJPP2DHJIW7Z4YCR62J66TKDL3STYJZITID4V3). The contract was created on 17 December 2026 at 06:59 UTC by the GitHub Actions deploy workflow, with the registrar `GA2HS2WK…E7BOF` as its admin.

<div align="center">
<img src="docs/screenshot-rejected.png" alt="PakkaPay counter showing a red warning: received 3 XLM but 6 is required" width="760" />
<br /><sub>Payment #2 rejected live: "Received 3.0000000 XLM, but 6.0000000 is required."</sub>
</div>

---

## The Problem and Our Solution

**The problem**

- A seller who is busy or in a queue usually can't check the real balance quickly, so they trust the customer's screen.
- That screen is only a picture. It can be edited, an old one can be shown again, and spoof apps can imitate a payment app. Payment companies [report this fraud widely](https://www.cashfree.com/blog/fake-payment-screenshot-scams/).
- When the money never arrives, the seller loses the goods or the work, and small sellers have the least room to absorb that.

**Our solution:** stop trusting the customer's screen and trust the ledger, with every check automatic.

| Need | How PakkaPay addresses it |
|---|---|
| Know a payment is real | The counter reads the seller's wallet on Stellar and only confirms a matching payment |
| Know *which sale* it pays for | A unique memo per order; payments without it are not counted |
| Stop short payments | Amount is compared in exact integer units; less than the price is rejected with the numbers shown |
| Stop replays | A payment older than the order, or already used, is rejected; each confirmed payment is recorded once |
| Stop wrong-asset tricks | Asset code **and issuer** must match |
| Handle a customer who only shows a screenshot | **Receipt check** looks the transaction ID up on Stellar |
| Be usable in a busy shop | Big green or red screen, plus a spoken announcement in English or Urdu |
| Price in rupees | **PKRC** (1 token = 1 rupee) is a supported asset, shown as "Rs 1,500" and spoken as rupees |

---

## Key Features

- **🔐 One-time orders:** unique memo, SEP-0007 payment link in a QR code, 10-minute expiry.
- **⛓️ Real payment detection:** reads the seller's payments from Stellar Horizon; no private key needed.
- **🛡️ Strict matching:** memo, asset and issuer, amount at least the price, payment time, replay protection, failed transactions ignored.
- **🟢 / 🔴 Truthful screen:** waiting, received, rejected with reason, or expired.
- **🇵🇰 Pakistan-ready money:** price in rupees with **PKRC** (Pakistan's rupee stablecoin on Stellar) next to XLM and USDC. On testnet the demo uses a play token, because the real PKRC lives on mainnet.
- **🔊 Voice announcement:** the browser speaks "Payment received" in English, or in Urdu using an Urdu voice (or a Hindi voice as a fallback) if the browser has one. The Urdu words (ادائیگی موصول ہو گئی) always appear on the screen when Urdu is chosen.
- **📜 On-chain receipts:** a Soroban contract records each confirmed payment once; an order or a payment can never be recorded twice.
- **🧾 Receipt check:** classifies a pasted transaction ID as fake, failed, paid-someone-else, already used, genuine or unmatched.
- **🧪 Cheat-mode demo buyer:** `npm run pay -- --cheat underpay | wrongmemo | wrongwallet` proves each rejection live.
- **🧰 Pure and tested rules:** the matching logic is a pure function with unit tests, plus an end-to-end order-flow test.
- **🛟 Safe by design:** if the on-chain step is off or fails, the payment is still confirmed; the failure is shown beside the receipt.
- **📦 Small footprint:** Express, QR generation and the Stellar SDK; no database server, no build step.

---

## How PakkaPay Works

| Step | Stage | Description |
|:---:|---|---|
| **01** | **Create** | Seller enters an amount. PakkaPay makes an order, memo and QR code. |
| **02** | **Pay** | The customer sends the amount with the memo from any Stellar wallet. |
| **03** | **Watch** | The server polls the seller's recent payments on Stellar. |
| **04** | **Match** | Each payment is checked against the order's rules. |
| **05** | **Confirm** | Exact match: green screen, voice, link to the public record. Otherwise: red reason. |
| **06** | **Record** | The confirmed transaction is remembered locally so it cannot pay twice, and written to the smart contract. |

```mermaid
flowchart LR
    A["01 Create<br/>order + QR"] --> B["02 Pay<br/>any Stellar wallet"]
    B --> C["03 Watch<br/>seller wallet on Stellar"]
    C --> D["04 Match<br/>memo · asset · amount · time"]
    D --> E["05 Confirm<br/>green + voice, or red reason"]
    E --> F["06 Record<br/>payment used once"]

    style A fill:#0a4d3a,stroke:#0e6a50,color:#fff
    style B fill:#10231b,stroke:#55675d,color:#fff
    style C fill:#10231b,stroke:#55675d,color:#fff
    style D fill:#3d2a0f,stroke:#f2a516,color:#fff
    style E fill:#0a4d3a,stroke:#0e6a50,color:#fff
    style F fill:#10231b,stroke:#55675d,color:#fff
```

---

## System Architecture

PakkaPay runs entirely on the seller's computer. It reads the public Horizon API and stores its own orders in a local file.

```mermaid
flowchart TB
    subgraph STELLAR["Stellar testnet"]
        HZ["Horizon API<br/>payments · transactions"]
        FB["Friendbot<br/>test XLM"]
    end

    subgraph APP["PakkaPay (your computer)"]
        UI["public/<br/>counter screen"]
        API["src/app.js<br/>orders · receipt check"]
        VER["src/verify.js<br/>payment rules"]
        HOR["src/horizon.js<br/>read-only client"]
        DB["src/db.js<br/>data/db.json"]
    end

    subgraph CHAIN["Soroban (testnet)"]
        LED["PakkaPay Ledger contract<br/>record_payment · get_receipt"]
    end

    subgraph DEMO["Demo tools"]
        BUY["scripts/pay.js<br/>demo buyer + cheat modes"]
    end

    UI <--> API
    API --> VER
    API --> HOR --> HZ
    API <--> DB
    API -- "record_payment (registrar signs)" --> LED
    BUY -- "signed payment" --> HZ
    BUY --> API
    BUY --> FB

    style STELLAR fill:#0f1e4a,stroke:#6ea8ff,color:#fff
    style APP fill:#0a4d3a,stroke:#0e6a50,color:#fff
    style CHAIN fill:#2a1a3d,stroke:#8E4EC6,color:#fff
    style DEMO fill:#3d2a0f,stroke:#f2a516,color:#fff
```

### Components

| Component | Responsibility |
|---|---|
| **`src/verify.js`** | The payment rules and the receipt judge. Pure functions, no network or clock, fully unit-tested |
| **`src/horizon.js`** | Read-only Horizon client: recent payments with their memos, single transactions, timeouts and friendly errors |
| **`src/app.js`** | Express routes: create order, check order, list orders, receipt check |
| **`src/amount.js`** | Exact amount handling in integer units (no floating-point errors) |
| **`src/sep7.js`** | Builds the SEP-0007 payment link that goes inside the QR code |
| **`src/db.js`** | Small JSON-file store for orders and used payments |
| **`src/chain.js`** | Soroban client: writes receipts to the contract in the background, with friendly errors and retries |
| **`contract/`** | The PakkaPay Ledger smart contract (Rust, Soroban SDK 30) and its tests |
| **`src/buyer.js` · `scripts/`** | Demo buyer: builds and signs testnet payments, including deliberate cheats |
| **`public/`** | The counter screen (HTML, CSS, JavaScript) |
| **`docs/`** | The GitHub Pages website with the simulated counter |

---

## Workflow Diagrams

### Sale and Payment

```mermaid
sequenceDiagram
    autonumber
    actor S as Seller
    participant P as PakkaPay
    actor C as Customer
    participant H as Stellar (Horizon)

    S->>P: enter amount
    P->>P: create order PKP-XXXXXXXX (memo, 10 min)
    P-->>S: QR code, waiting screen
    C->>H: pay amount with memo
    loop every 2.5 s
        P->>H: recent payments to seller
        H-->>P: payments with memos
        P->>P: match rules
    end
    P-->>S: green screen + "Payment received"
    P->>P: remember transaction (cannot pay twice)
```

### Match Decision

```mermaid
flowchart TD
    A["Payment found for seller wallet"] --> B{"Same memo<br/>as the order?"}
    B -- "No" --> X0["Ignored"]
    B -- "Yes" --> C{"Transaction<br/>succeeded?"}
    C -- "No" --> X0
    C -- "Yes" --> D{"Made after the order<br/>and before it expired?"}
    D -- "No" --> X1["Rejected: stale or late"]
    D -- "Yes" --> E{"Already used for<br/>another order?"}
    E -- "Yes" --> X2["Rejected: reused"]
    E -- "No" --> F{"Asset and issuer<br/>match?"}
    F -- "No" --> X3["Rejected: wrong asset"]
    F -- "Yes" --> G{"Amount at least<br/>the price?"}
    G -- "No" --> X4["Rejected: underpaid"]
    G -- "Yes" --> OK["Accepted: green screen"]

    style X0 fill:#10231b,stroke:#55675d,color:#fff
    style X1 fill:#3d0f14,stroke:#ff6b7a,color:#fff
    style X2 fill:#3d0f14,stroke:#ff6b7a,color:#fff
    style X3 fill:#3d0f14,stroke:#ff6b7a,color:#fff
    style X4 fill:#3d0f14,stroke:#ff6b7a,color:#fff
    style OK fill:#0a4d3a,stroke:#0e6a50,color:#fff
```

### Order Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending: seller creates order
    Pending --> Paid: matching payment found
    Pending --> Pending: bad payment shown as red reason
    Pending --> Expired: 10 minutes pass
    Paid --> [*]
    Expired --> [*]
```

---

## The Payment Rules

An order is paid only if a payment satisfies **all** of these. Failures are shown to the seller as a red reason (except a different memo, which is simply not this sale's payment).

| Rule | Detail |
|---|---|
| Destination | Must be the seller's wallet |
| Memo | Text memo must equal the order ID exactly |
| Transaction | Must have succeeded on the network |
| Time | Not older than the order (10 s clock allowance), not after expiry (60 s grace) |
| Reuse | A transaction already counted for another order is refused |
| Asset | Same code **and** same issuer (XLM is native) |
| Amount | At least the order amount, compared as exact integers (7 decimal places); extra is accepted and flagged |

**Receipt check verdicts:** `fake` (no such transaction) · `failed` · `other_wallet` · `used` · `genuine_unclaimed` · `unmatched`.

---

## Smart Contract: PakkaPay Ledger

After the counter confirms a payment on Stellar, the **registrar** (a testnet key held by the counter) writes the receipt to a Soroban contract. The contract is a small, auditable rule-keeper:

| Function | What it does |
|---|---|
| `__constructor(admin)` | Runs once at deployment and sets the registrar |
| `record_payment(order_id, tx_hash, amount, asset)` | Registrar only. Stores a receipt and emits a `PaymentRecorded` event |
| `get_receipt(order_id)` | Returns the stored receipt, if any |
| `order_for_tx(tx_hash)` | Which order a payment was used for |
| `is_tx_used(tx_hash)` | Whether a payment was already used |
| `total_recorded()` · `admin()` | Counters and the registrar address |

**Rules enforced on-chain** (with tests): an order can be recorded **once** (`OrderAlreadyRecorded`), a payment can back **one** order (`PaymentAlreadyUsed`), the amount must be above zero (`InvalidAmount`), the order ID cannot be empty (`EmptyOrderId`), and only the registrar's signature is accepted.

**Honest scope:** the contract is a tamper-proof, replay-proof **receipt registry**. It does not itself move the customer's money: the payment is an ordinary Stellar payment that the counter verified, and the registrar is a trusted operator (the seller's own counter). Making the payment itself pass through a contract is on the roadmap.

**Verify it yourself:** the contract ID is in [Live Deployment](#live-deployment). Open it on Stellar Expert to see the deployed code and the `PaymentRecorded` events, or run `npm run contract:check`.

### Deploy the contract (once)

No Rust installation is needed on your computer: a GitHub Actions workflow builds and deploys it.

1. `npm run registrar:create` creates and funds a throwaway testnet registrar and prints its **public** address (`G...`).
2. On GitHub open **Actions → "Contract - test, build, deploy to testnet" → Run workflow**, paste that address as `admin`, and run it.
3. When it finishes, copy the **Contract ID** (`C...`) from the run summary.
4. `npm run contract:set -- C...` saves it in `.env` and fills it into this README and the website.
5. `npm start` again. The header shows **On-chain receipts: on**, and each paid sale gets a "Recorded on-chain" link.
6. `npm run contract:check` confirms the contract answers.

Contract tests run with `cd contract && cargo test`. A reference build of the wasm is in `contract/prebuilt/` (SHA-256 `7eece769b3357a2e09278a6d893ebc0123a3accbc55611a9e3a5cada2e644916`).

---

## Commands

| Command | Purpose |
|---|---|
| `npm install` | Installs dependencies |
| `npm start` | Starts the counter at `http://localhost:3000` |
| `npm test` | Runs the automated tests (Node) |
| `npm run buyer:usdc` | Adds a USDC trustline to the demo buyer (then fund it with test USDC, see below) |
| `npm run seller:demo` | Optional testnet fallback: a throwaway seller wallet that already trusts USDC and PKRC |
| `npm run pkrc:setup` | Creates a testnet **play** PKRC token and gives 100,000 to the demo buyer |
| `npm run pay -- --cheat wrongasset` | Pays XLM for a USDC or PKRC sale |
| `npm run registrar:create` | Creates and funds a throwaway testnet registrar for the contract |
| `npm run contract:set -- C...` | Saves the deployed contract ID in `.env`, README and website |
| `npm run contract:check` | Read-only check that the contract is deployed and answering |
| `cd contract && cargo test` | Runs the contract tests (Rust) |
| `npm run buyer:create` | Creates and funds a throwaway **testnet** buyer (saved in `.env`) |
| `npm run pay` | Demo buyer pays the newest pending order exactly |
| `npm run pay -- --cheat underpay` | Pays half the price |
| `npm run pay -- --cheat wrongmemo` | Right amount, made-up memo |
| `npm run pay -- --cheat wrongwallet` | Pays someone other than the seller |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Runtime** | Node.js 20+ (ES modules) |
| **Server** | Express 5 |
| **Stellar** | Horizon REST API (read), `@stellar/stellar-sdk` (demo buyer, contract calls), SEP-0007 payment links, testnet |
| **Smart contract** | Rust, Soroban SDK 30 (protocol 30), Stellar CLI 30 |
| **QR codes** | `qrcode` |
| **Frontend** | Plain HTML, CSS and JavaScript (no build step); browser speech synthesis |
| **State** | `data/db.json` (local file) |
| **Testing** | Node's built-in test runner (`node --test`), Rust unit tests for the contract, GitHub Actions |
| **Website** | Static HTML on GitHub Pages (`docs/`) |

---

## Project Structure

```text
pakkapay/
├── assets/                     Logo files (wordmark and mark)
├── contract/                   PakkaPay Ledger (Soroban, Rust) with tests and a reference wasm
├── .github/workflows/          CI: Node tests, contract build and deploy
├── docs/                       GitHub Pages website and screenshots
│   ├── index.html              Landing page with simulated counter
│   └── *.png · *.svg
├── public/                     The counter app screen
│   ├── index.html · style.css · app.js · logo.svg
├── scripts/
│   ├── buyer-usdc.js · pkrc-setup.js · seller-demo.js   USDC trustline, test PKRC token, demo seller
│   ├── create-registrar.js     Creates the testnet registrar for the contract
│   ├── set-contract.js · check-contract.js
│   ├── create-buyer.js         Creates a funded testnet buyer
│   └── pay.js                  Demo buyer with cheat modes
├── src/
│   ├── app.js                  API routes
│   ├── verify.js               Payment rules and receipt judge
│   ├── horizon.js              Read-only Stellar client
│   ├── chain.js                Soroban contract client
│   ├── amount.js · sep7.js · buyer.js · config.js · db.js
├── test/                       Automated tests
├── server.js                   Entry point
├── .env.example                Settings template
└── package.json · LICENSE · README.md
```

---

## Getting Started

### Quick start (no wallet needed, about 3 minutes)

For judges and first-time users. Needs Node.js 20+.

```powershell
git clone https://github.com/Hajrajadoon/pakkapay.git
cd pakkapay
npm install
npm run quickstart      # creates a funded testnet seller, a demo buyer and a test PKRC rupee token (free play money)
npm start               # http://localhost:3000
```

Open http://localhost:3000, choose **XLM** or **PKRC**, enter an amount, click **Show payment code**, then in a **second terminal** run `npm run pay`. The screen turns green. `npm run pay -- --cheat underpay` shows a rejection.

On-chain receipts need the registrar key of the deployed contract, so they are **off in a fresh clone**; the [proof section](#proof-real-transactions-on-stellar-testnet) links the real ones.


### Prerequisites

- **Node.js 20+** and **Git**
- A **Stellar testnet** wallet. Get free test XLM from [Stellar Lab](https://lab.stellar.org/account/fund) (set to Testnet, paste your public address, click Fund)

### Install and Configure

```powershell
git clone https://github.com/Hajrajadoon/pakkapay.git
cd pakkapay
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
```

Open `.env` and set your **public** address (starts with `G`):

```dotenv
SELLER_PUBLIC_KEY=G...your testnet public address...
```

### Run the Counter

```powershell
npm start
```

Open **http://localhost:3000**, enter an amount and click **Show payment code**.

### Pay It

**Option A: demo buyer (no wallet needed).** Keep `npm start` running and open a **second terminal** in the same folder:

```powershell
npm run buyer:create      # once
npm run pay               # the screen turns green and speaks
```

**Option B: a wallet.** Scan the QR, or open **Pay by hand** and send the exact amount to the shown address **with the memo**.

### Try USDC and PKRC (optional)

Both need a **trustline** on the seller wallet (a wallet must opt in to hold a token) and a funded demo buyer.

**USDC** (Circle's testnet USDC, issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`):
1. In your seller wallet (Varial): **Add token** → USDC with that issuer.
2. `npm run buyer:usdc` adds the trustline to the demo buyer and prints its address.
3. Open [Stellar Lab → Fund account](https://lab.stellar.org/account/fund) (Testnet), paste the buyer address, click **Fund** next to 20 USDC.
4. Restart `npm start`, create a **USDC** sale, run `npm run pay`.

**PKRC** (test token):
1. `npm run pkrc:setup` creates a play PKRC token, gives the demo buyer 100,000, saves `PKRC_ISSUER` in `.env`, and prints the issuer.
2. In your seller wallet: **Add token** → PKRC with that issuer.
3. Restart `npm start`. A **PKRC** button appears. Create a sale (shown as "Rs 1,500") and run `npm run pay`.
4. `npm run pay -- --cheat wrongasset` pays XLM for a PKRC sale and is rejected.

**If your wallet cannot add a custom token** (or you get "no trustline" when paying): the counter warns you under the asset buttons when the seller wallet lacks a trustline. As a testnet fallback, `npm run seller:demo` creates a throwaway demo seller wallet that already trusts USDC (and PKRC, if you ran `pkrc:setup` first), and saves it as `SELLER_PUBLIC_KEY`. Run it again after `pkrc:setup` to add PKRC. Restart `npm start` afterwards. The old address is kept as `OLD_SELLER_PUBLIC_KEY`.

The real PKRC is issued by JaybPay on Stellar **mainnet** (issuer `GAWW74Z6IXH7SWOHDQH25NDDYHIQEPFBO2ZUVUABBV5K6GQW2TVIM4GJ`). PakkaPay does not run on mainnet yet.

### Run the Tests

```powershell
npm test
```

---

## Using the Counter

1. Type the price, choose **XLM** (USDC is available but not yet tested live), and click **Show payment code**.
2. Let the customer scan the code. The screen shows **Waiting for payment** with a countdown.
3. **Green** means the money is on Stellar. Click the link to see the public record, then **Next sale**.
4. **Red** shows exactly why a payment was not accepted. The sale stays open for the right payment.
5. If a customer shows a screenshot, paste its transaction ID into **Customer showing a receipt?** and read the verdict.

---

## Stellar Integration

- **Reads** the seller's payments from Horizon (`/accounts/{id}/payments` with joined transactions) and single transactions (`/transactions/{hash}`).
- **Payment links** follow **SEP-0007** (`web+stellar:pay`) with destination, amount, memo and network passphrase.
- **Memos:** each order uses a 12-character text memo (`PKP-` plus 8 hex characters), within Stellar's text-memo limit.
- **Demo buyer** builds and signs ordinary payment transactions with `@stellar/stellar-sdk` and submits them to testnet.
- **No private keys** for the seller are ever used by the server. The only secret in `.env` is a disposable **testnet** buyer key.

---

## Design Decisions

| Decision | Why |
|---|---|
| **Trust the ledger, not the screen** | The ledger is the one thing a customer cannot edit |
| **Unique memo per order** | Ties a payment to one sale and makes replay checks simple |
| **Pure rules function** | The most important logic is easy to test and read |
| **Exact integer amounts** | No floating-point rounding surprises with money |
| **Failures show the reason** | A seller can act on "received 3, need 6"; a silent no cannot be used |
| **Receipt check as a second path** | Customers will still show screenshots; this turns them into a lookup |
| **Local, no database server** | Works on one laptop with no hosting or account |
| **Contract as a receipt registry** | Gives each sale a permanent, replay-proof public record without putting the seller's money in a contract |
| **On-chain step never blocks a sale** | The seller needs a fast green screen; a slow network must not hold up the counter |
| **Testnet first** | Honest and safe for a hackathon; the same checks apply to mainnet |

---

## Security and Fair Play

- **Testnet only.** Never put a real wallet's secret key or recovery phrase in `.env`.
- `.env` and the local order file are **git-ignored**.
- The server **listens on localhost only** and renders all server and chain text with `textContent`, not HTML.
- The server needs **no private key** to confirm payments. Writing receipts uses a separate, disposable **registrar** testnet key.
- All work in this repository was written during the hackathon period.

---

## Limitations

- Runs on **testnet** with play money; mainnet is not enabled.
- Only plain `payment` operations are recognised, not path payments.
- **USDC** is implemented and unit-tested but has not been shown live in the proof table yet. **PKRC** was shown live with a testnet play token; XLM is the main demonstrated path.
- The real **PKRC** is on Stellar **mainnet** and, per its issuer, in an early beta phase. On testnet PakkaPay uses a play token with the same code.
- The automated tests use a **simulated** network; the live Stellar path was verified by hand (see the proof table).
- Orders are stored in a **local file**, so the counter is single-device.
- Urdu **speech** depends on the voices in the browser: it uses an Urdu voice if there is one, otherwise a Hindi voice (the same spoken words), otherwise English. The Urdu text always shows on screen. Microsoft Edge usually has Urdu voices.
- The contract is a **receipt registry** written by a trusted registrar; it does not hold or route the payment itself.
- Wallet support for scanning SEP-0007 links varies; **Pay by hand** is the fallback.

---

## FAQ

<details>
<summary><b>Is this using real money?</b></summary>

No. It runs on Stellar testnet, where the money is free play money. The same checks would apply on mainnet, but that is not enabled here.
</details>

<details>
<summary><b>Does the customer need a special app?</b></summary>

No. Any wallet that can send a Stellar payment works. The customer sends the amount to the seller's address with the order's memo.
</details>

<details>
<summary><b>What if the customer forgets the memo?</b></summary>

The counter cannot tell which sale it belongs to, so it does not count it. The seller can still look the transaction up with the Receipt check.
</details>

<details>
<summary><b>How does PakkaPay stop a reused receipt?</b></summary>

Each confirmed transaction ID is recorded against its order. A payment older than the order, or already used, is refused, and the Receipt check reports "already counted for order …".
</details>

<details>
<summary><b>Does PakkaPay hold or move my money?</b></summary>

No. Customers pay straight to your wallet. PakkaPay only reads public data from Stellar to confirm it.
</details>

<details>
<summary><b>Why PKRC?</b></summary>

Sellers in Pakistan price in rupees. PKRC is a rupee stablecoin on Stellar (issued by JaybPay, 1 token = 1 rupee), so a customer can pay exactly the shown price with no conversion. PakkaPay treats it like any other asset: code and issuer must match.
</details>

<details>
<summary><b>Why does USDC need a "trustline"?</b></summary>

On Stellar a wallet must opt in to hold each token. The seller wallet needs a USDC (or PKRC) trustline before it can receive that token, otherwise the payment fails with `op_no_trust`.
</details>

<details>
<summary><b>Why Stellar?</b></summary>

Payments settle in seconds, fees are tiny, stablecoins like USDC live there, and every payment is public, so it can be verified by anyone.
</details>

<details>
<summary><b>Which counter on the website is real?</b></summary>

The website's counter is a browser **simulation** to explain the idea. The real one is the Node app in this repository, and the [proof table](#proof-real-transactions-on-stellar-testnet) shows real transactions it checked.
</details>

---

## Roadmap

- [x] One-time orders with memo, QR code and expiry
- [x] Real payment detection on Stellar testnet
- [x] Strict matching rules with red rejection reasons
- [x] Voice announcement (English)
- [x] Receipt check for transaction IDs
- [x] Demo buyer with cheat modes, tests, landing page
- [x] **Soroban receipt-registry contract** (code, 9 tests, CI build and deploy workflow)
- [x] **Urdu** on-screen text and voice (voice needs an Urdu voice on the computer)
- [x] Contract **deployed and verified on testnet**, with a first on-chain receipt
- [x] **PKRC** (rupee stablecoin) supported, with a play token on testnet
- [ ] Larger soundbox mode
- [x] **Live PKRC run** in the proof table (17 Dec)
- [ ] **Live USDC run** in the proof table
- [ ] **Hosted version** of the counter
- [ ] Payments that pass **through** the contract (exact amount enforced on-chain)
- [ ] Path-payment support and a mainnet option

---

## Contributing

1. Fork the repository
2. Create a branch: `git checkout -b feature/your-feature`
3. Run the tests: `npm test`
4. Commit: `git commit -m "Add your feature"`
5. Push and open a Pull Request

> Never commit secret keys, recovery phrases or `.env` files.

---

## License

Released under the **MIT License**. See [`LICENSE`](./LICENSE).

---

## Author

Built by **[Hajrajadoon](https://github.com/Hajrajadoon)** for **Stellar Hacks: Full Orbit** (Stellar Development Foundation × DoraHacks), December 2026.

---

<div align="center">

**[Website](https://hajrajadoon.github.io/pakkapay/)** · **[Source](https://github.com/Hajrajadoon/pakkapay)** · **[Stellar](https://stellar.org)**

**PakkaPay** · Received means received.

</div>
