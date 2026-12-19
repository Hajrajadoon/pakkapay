import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { isValidAmount, normalizeAmount } from './amount.js';
import { buildPaymentUri } from './sep7.js';
import { checkOrder, judgeReceipt } from './verify.js';
import { HorizonError } from './horizon.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const HASH_RE = /^[a-f0-9]{64}$/i;

export function createApp({ config, db, horizon, chain = { enabled: false }, now = () => Date.now() }) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(publicDir));

  const assets = {
    XLM: { code: 'XLM', issuer: null },
    USDC: { code: 'USDC', issuer: config.usdcIssuer },
  };
  // PKRC: Pakistan's rupee stablecoin on Stellar. Offered only when an issuer is configured.
  if (config.pkrcValid) assets.PKRC = { code: 'PKRC', issuer: config.pkrcIssuer };

  const needSeller = (req, res, next) => {
    if (!config.sellerValid) {
      return res.status(400).json({
        error: 'Seller address is missing. Put your Stellar testnet public address (starts with G) in the .env file as SELLER_PUBLIC_KEY, then restart.',
      });
    }
    next();
  };

  // Two links per transaction: the Stellar Expert page, and the raw record straight from Horizon.
  // Expert can lag behind the network, the raw record is always the network's own answer.
  const rawUrl = (hash) => `${config.horizonUrl}/transactions/${hash}`;
  const publicOrder = (o) => ({
    ...o,
    explorerUrl: o.txHash ? config.explorerTxUrl + o.txHash : null,
    rawUrl: o.txHash ? rawUrl(o.txHash) : null,
    onchain: o.onchain
      ? {
        ...o.onchain,
        explorerUrl: o.onchain.txHash ? config.explorerTxUrl + o.onchain.txHash : null,
      }
      : null,
  });

  // On-chain recording runs in the background. It never changes whether the order is paid.
  const inflight = new Set();
  function recordOnChain(order) {
    if (!chain.enabled || inflight.has(order.id)) return;
    inflight.add(order.id);
    const attempts = (order.onchain?.attempts || 0) + 1;
    order.onchain = { status: 'pending', attempts };
    db.save();
    chain.record(order)
      .then((r) => { order.onchain = { status: 'recorded', txHash: r.txHash, attempts }; })
      .catch((err) => { order.onchain = { status: 'failed', error: err.message, attempts }; })
      .finally(() => { inflight.delete(order.id); db.save(); });
  }

  app.get('/api/config', (req, res) => {
    res.json({
      sellerConfigured: config.sellerValid,
      seller: config.sellerValid ? config.sellerPublicKey : null,
      onchain: {
        enabled: Boolean(chain.enabled),
        contractId: chain.enabled ? chain.contractId : null,
        contractUrl: chain.enabled ? config.explorerContractUrl + chain.contractId : null,
      },
      network: 'Stellar Testnet',
      assets: Object.keys(assets),
      assetIssuers: Object.fromEntries(Object.entries(assets).filter(([, a]) => a.issuer).map(([k, a]) => [k, a.issuer])),
      pkrcIsTest: Boolean(assets.PKRC) && config.pkrcIssuer !== config.mainnetPkrcIssuer,
      orderTtlMinutes: config.orderTtlMinutes,
    });
  });

  // Does the seller wallet hold a trustline for each token? Without one it cannot receive that token.
  app.get('/api/seller-status', needSeller, async (req, res) => {
    if (typeof horizon.account !== 'function') return res.json({ unknown: true });
    try {
      const acc = await horizon.account(config.sellerPublicKey);
      if (!acc) return res.json({ funded: false, trusted: {} });
      const balances = acc.balances || [];
      const trusted = {};
      for (const a of Object.values(assets)) {
        if (a.issuer) trusted[a.code] = balances.some((b) => b.asset_code === a.code && b.asset_issuer === a.issuer);
      }
      res.json({ funded: true, trusted });
    } catch {
      res.json({ unknown: true });
    }
  });

  app.post('/api/orders', needSeller, async (req, res, next) => {
    try {
      const { amount, asset: assetKey = 'XLM' } = req.body || {};
      if (!isValidAmount(amount)) {
        return res.status(400).json({ error: 'Enter an amount greater than 0 with at most 7 decimals, for example 5 or 12.50.' });
      }
      const asset = assets[assetKey];
      if (!asset) return res.status(400).json({ error: `Choose one of: ${Object.keys(assets).join(', ')}.` });

      const id = 'PKP-' + crypto.randomBytes(4).toString('hex').toUpperCase(); // 12 chars, fits a Stellar text memo
      const created = now();
      const order = {
        id,
        memo: id,
        amount: normalizeAmount(amount),
        asset,
        seller: config.sellerPublicKey,
        createdAt: new Date(created).toISOString(),
        expiresAt: new Date(created + config.orderTtlMinutes * 60_000).toISOString(),
        status: 'pending',
        alerts: [],
      };
      const uri = buildPaymentUri({
        destination: order.seller,
        amount: order.amount,
        memo: order.memo,
        asset,
        networkPassphrase: config.networkPassphrase,
      });
      order.paymentUri = uri;
      db.state.orders[id] = order;
      db.save();
      const qr = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 2, width: 360 });
      res.status(201).json({ order: publicOrder(order), qr });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders', (req, res) => {
    const list = Object.values(db.state.orders)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20)
      .map(publicOrder);
    res.json({ orders: list });
  });

  // Checking an order asks the network, so it is the "is it really paid?" moment.
  app.get('/api/orders/:id', needSeller, async (req, res, next) => {
    try {
      const order = db.state.orders[req.params.id];
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      if (order.status === 'pending') {
        let records;
        try {
          records = await horizon.recentPayments(order.seller);
        } catch (err) {
          if (err instanceof HorizonError) {
            return res.json({ order: publicOrder(order), networkError: err.message });
          }
          throw err;
        }
        const result = checkOrder(order, records, db.state.claims, now());
        order.alerts = result.alerts;
        if (result.status === 'paid') {
          order.status = 'paid';
          order.txHash = result.txHash;
          order.paidAt = result.paidAt;
          order.received = result.received;
          order.overpaid = result.overpaid;
          db.state.claims[result.txHash] = order.id;
          db.save();
          recordOnChain(order);
        } else if (result.status === 'expired') {
          order.status = 'expired';
        }
        db.save();
      } else if (order.status === 'paid' && chain.enabled && !inflight.has(order.id)) {
        // After a restart, or a temporary network problem, try the on-chain record again (max 3 tries).
        const oc = order.onchain;
        if (oc && (oc.status === 'pending' || (oc.status === 'failed' && (oc.attempts || 0) < 3))) {
          recordOnChain(order);
        }
      }
      res.json({ order: publicOrder(order) });
    } catch (err) {
      next(err);
    }
  });

  // Receipt check: a customer shows a transaction ID. Is it real, and is it still unused?
  app.post('/api/receipt-check', needSeller, async (req, res, next) => {
    try {
      const hash = String(req.body?.txHash || '').trim();
      if (!HASH_RE.test(hash)) {
        return res.status(400).json({ error: 'A transaction ID is 64 characters of letters a-f and numbers 0-9.' });
      }
      const tx = await horizon.transaction(hash.toLowerCase());
      const payments = tx ? await horizon.transactionPayments(hash.toLowerCase()) : [];
      const result = judgeReceipt({
        tx,
        payments,
        seller: config.sellerPublicKey,
        orders: db.state.orders,
        claims: db.state.claims,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof HorizonError) return res.status(502).json({ error: err.message });
      next(err);
    }
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server. Check the terminal for details.' });
  });

  return app;
}
