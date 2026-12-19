'use strict';
// PakkaPay counter screen. All text from the server or the chain is inserted with textContent.
const $ = (id) => document.getElementById(id);

const state = { asset: 'XLM', order: null, timer: null, clock: null, busy: false, lang: 'en', afterPaid: 0, contract: null, issuers: {} };

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function shortAddr(a) { return a ? `${a.slice(0, 6)}…${a.slice(-6)}` : ''; }
function fmtNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 7 }) : String(value);
}
function fmtAmount(order) {
  const text = fmtNumber(order.amount);
  return order.asset.code === 'PKRC' ? `Rs ${text}` : `${text} ${order.asset.code}`;
}

function findVoice(prefix, namePattern) {
  if (!('speechSynthesis' in window)) return null;
  const re = new RegExp(`^${prefix}([-_]|$)`, 'i');
  return window.speechSynthesis.getVoices().find((v) => re.test(v.lang) || namePattern.test(v.name)) || null;
}
const urduVoice = () => findVoice('ur', /urdu|اردو|uzma|asad/i);
const hindiVoice = () => findVoice('hi', /hindi|हिन्दी/i);

function speak(text, lang, voice) {
  if (!$('sound').checked || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
  } catch { /* speech is optional */ }
}

// Order of preference when Urdu is chosen: an Urdu voice, then a Hindi voice (spoken Urdu and
// Hindi are the same for this phrase), then English.
function speakReceived(order) {
  const amount = Number(order.received).toString();
  const code = order.asset.code;
  const unit = {
    en: code === 'XLM' ? 'lumens' : code === 'PKRC' ? 'rupees' : code,
    ur: code === 'XLM' ? 'لومنز' : code === 'PKRC' ? 'روپے' : 'ڈالر',
    hi: code === 'XLM' ? 'लूमेन्स' : code === 'PKRC' ? 'रुपये' : 'डॉलर',
  };
  if (state.lang === 'ur') {
    const ur = urduVoice();
    if (ur) {
      speak(`ادائیگی موصول ہو گئی۔ ${amount} ${unit.ur}`, ur.lang || 'ur-PK', ur);
      return;
    }
    const hi = hindiVoice();
    if (hi) {
      speak(`पैसे मिल गए। ${amount} ${unit.hi}`, hi.lang || 'hi-IN', hi);
      return;
    }
  }
  speak(`Payment received. ${amount} ${unit.en}.`, 'en-US', null);
}

const URDU = {
  waiting: 'ادائیگی کا انتظار ہے',
  paid: 'ادائیگی موصول ہو گئی',
  rejected: 'ادائیگی قبول نہیں ہوئی',
  expired: 'وقت ختم ہو گیا',
};

function setUrdu(key) {
  const el = $('urdu');
  if (state.lang !== 'ur' || !key) { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = URDU[key];
}

function renderOnchain(order) {
  const el = $('onchain');
  const oc = order.onchain;
  if (!oc || order.status !== 'paid') { el.hidden = true; return; }
  el.hidden = false;
  el.className = 'onchain';
  el.textContent = '';
  if (oc.status === 'recorded') {
    el.append('Recorded on-chain: ');
    const a = document.createElement('a');
    a.href = oc.explorerUrl || '#';
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = 'see the contract transaction';
    el.appendChild(a);
  } else if (oc.status === 'pending') {
    el.textContent = 'Recording on-chain…';
  } else {
    el.className = 'onchain bad';
    el.textContent = `On-chain record failed (${oc.error || 'unknown error'}). The payment is still confirmed.`;
  }
}

function setDisplay(cls) {
  $('display').className = `display ${cls}`;
}

function showIdle() {
  stopPolling();
  state.order = null;
  setDisplay('idle');
  $('d-idle').hidden = false;
  $('d-live').hidden = true;
}

function renderOrder(order, qr) {
  state.order = order;
  $('d-idle').hidden = true;
  $('d-live').hidden = false;
  if (qr) $('qr').src = qr;
  $('amount-big').textContent = fmtAmount(order);
  $('order-id').textContent = order.id;
  $('m-addr').textContent = order.seller;
  $('m-amount').textContent = order.amount;
  $('m-memo').textContent = order.memo;

  const alerts = $('alerts');
  alerts.textContent = '';
  for (const a of order.alerts || []) {
    const li = document.createElement('li');
    li.textContent = `Not accepted: ${a.detail}`;
    alerts.appendChild(li);
  }

  const link = $('tx-link');
  link.hidden = !order.explorerUrl;
  if (order.explorerUrl) link.href = order.explorerUrl;
  const raw = $('tx-raw');
  raw.hidden = !order.rawUrl;
  if (order.rawUrl) raw.href = order.rawUrl;
  $('new-sale').hidden = order.status === 'pending';

  renderOnchain(order);
  if (order.status === 'paid') {
    setUrdu('paid');
    setDisplay('paid');
    $('status-line').textContent = order.overpaid ? 'Received (customer paid extra)' : 'Received';
    $('amount-big').textContent = fmtAmount({ amount: order.received || order.amount, asset: order.asset });
    $('countdown').textContent = '';
  } else if (order.status === 'expired') {
    setUrdu('expired');
    setDisplay('expired');
    $('status-line').textContent = 'Expired. Start a new sale.';
    $('countdown').textContent = '';
  } else if ((order.alerts || []).length) {
    setUrdu('rejected');
    setDisplay('alert waiting');
    $('status-line').textContent = 'Payment rejected. Still waiting for the right one';
  } else {
    setUrdu('waiting');
    setDisplay('waiting');
    $('status-line').textContent = 'Waiting for payment';
  }
}

function tickCountdown() {
  const o = state.order;
  if (!o || o.status !== 'pending') return;
  const left = Math.max(0, Date.parse(o.expiresAt) - Date.now());
  const m = Math.floor(left / 60000);
  const s = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
  $('countdown').textContent = `expires in ${m}:${s}`;
}

function stopPolling() {
  clearTimeout(state.timer);
  clearInterval(state.clock);
  state.timer = null;
  state.clock = null;
}

function startPolling(orderId) {
  stopPolling();
  state.clock = setInterval(tickCountdown, 1000);
  tickCountdown();
  const poll = async () => {
    if (!state.order || state.order.id !== orderId) return;
    try {
      const { order, networkError } = await api('GET', `/api/orders/${orderId}`);
      if (!state.order || state.order.id !== orderId) return;
      const wasPending = state.order.status === 'pending';
      renderOrder(order);
      const net = $('net-error');
      net.hidden = !networkError;
      net.textContent = networkError ? `${networkError} Retrying…` : '';
      if (order.status === 'paid' && wasPending) {
        speakReceived(order);
        state.afterPaid = 0;
        loadRecent();
      }
      // Keep checking a little longer while the on-chain receipt is being written.
      const waitingOnChain = order.status === 'paid' && order.onchain && order.onchain.status === 'pending' && state.afterPaid < 40;
      if (order.status === 'paid') state.afterPaid += 1;
      if (order.status !== 'pending' && !waitingOnChain) { stopPolling(); loadRecent(); return; }
    } catch (err) {
      const net = $('net-error');
      net.hidden = false;
      net.textContent = `${err.message} Retrying…`;
    }
    state.timer = setTimeout(poll, 2500);
  };
  state.timer = setTimeout(poll, 1500);
}

async function createOrder() {
  if (state.busy) return;
  const amount = $('amount').value.trim().replace(',', '.');
  $('form-error').textContent = '';
  state.busy = true;
  $('create').disabled = true;
  try {
    const { order, qr } = await api('POST', '/api/orders', { amount, asset: state.asset });
    $('net-error').hidden = true;
    renderOrder(order, qr);
    startPolling(order.id);
    loadRecent();
  } catch (err) {
    $('form-error').textContent = err.message;
  } finally {
    state.busy = false;
    $('create').disabled = false;
  }
}

async function loadRecent() {
  try {
    const { orders } = await api('GET', '/api/orders');
    const ul = $('recent');
    ul.textContent = '';
    if (!orders.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'No sales yet. Enter an amount to start.';
      ul.appendChild(li);
      return;
    }
    for (const o of orders.slice(0, 6)) {
      const li = document.createElement('li');
      const left = document.createElement('span');
      left.className = 'amt';
      left.textContent = fmtAmount(o);
      const chip = document.createElement('span');
      chip.className = `chip ${o.status}`;
      chip.textContent = o.status === 'paid' ? 'Paid' : o.status === 'expired' ? 'Expired' : 'Waiting';
      li.append(left, chip);
      ul.appendChild(li);
    }
  } catch { /* the list is a nicety */ }
}

async function checkReceipt() {
  const box = $('verdict');
  const txHash = $('tx-input').value.trim();
  box.hidden = false;
  box.className = 'verdict warn';
  box.textContent = 'Checking Stellar…';
  try {
    const r = await api('POST', '/api/receipt-check', { txHash });
    box.className = 'verdict ' + (r.verdict === 'genuine_unclaimed' ? 'good' : r.verdict === 'unmatched' ? 'warn' : 'bad');
    box.textContent = r.message;
  } catch (err) {
    box.className = 'verdict bad';
    box.textContent = err.message;
  }
}

function copyOnClick(id) {
  const node = $(id);
  const copy = async () => {
    try { await navigator.clipboard.writeText(node.textContent); } catch { return; }
    const old = node.textContent;
    node.textContent = 'Copied';
    setTimeout(() => { node.textContent = old; }, 900);
  };
  node.addEventListener('click', copy);
  node.addEventListener('keydown', (e) => { if (e.key === 'Enter') copy(); });
}

function buildAssetButtons(assets, pkrcIsTest) {
  const seg = $('seg');
  seg.textContent = '';
  const note = $('asset-note');
  const select = async (code) => {
    state.asset = code;
    seg.querySelectorAll('button').forEach((x) => {
      const on = x.dataset.asset === code;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    });
    note.className = 'hint';
    note.textContent = code === 'PKRC' && pkrcIsTest
      ? 'PKRC here is a testnet play token. The real PKRC (by JaybPay) lives on Stellar mainnet.'
      : '';
    // Tokens need a trustline on the seller wallet. Warn early instead of failing at payment time.
    if (state.issuers[code]) {
      try {
        const st = await api('GET', '/api/seller-status');
        if (state.asset === code && st.trusted && st.trusted[code] === false) {
          note.className = 'hint warn';
          note.textContent = `Your seller wallet has no ${code} trustline yet, so ${code} payments will fail. In your wallet add the token ${code} with issuer ${state.issuers[code]}.`;
        }
      } catch { /* the warning is a nicety */ }
    }
  };
  assets.forEach((code) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.asset = code;
    b.textContent = code;
    b.addEventListener('click', () => select(code));
    seg.appendChild(b);
  });
  select(assets[0] || 'XLM');
}

async function init() {
  buildAssetButtons(['XLM', 'USDC'], false);
  try { state.lang = localStorage.getItem('pakka.lang') === 'ur' ? 'ur' : 'en'; } catch { /* storage may be blocked */ }
  $('voice-lang').value = state.lang;
  $('voice-lang').addEventListener('change', (e) => {
    state.lang = e.target.value === 'ur' ? 'ur' : 'en';
    try { localStorage.setItem('pakka.lang', state.lang); } catch { /* ignore */ }
    if (state.order) renderOrder(state.order);
  });
  $('voice-test').addEventListener('click', () => speakReceived({ received: '5', asset: { code: 'XLM' } }));
  $('create').addEventListener('click', createOrder);
  $('amount').addEventListener('keydown', (e) => { if (e.key === 'Enter') createOrder(); });
  $('new-sale').addEventListener('click', () => { showIdle(); $('amount').value = ''; $('amount').focus(); });
  $('check').addEventListener('click', checkReceipt);
  $('tx-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') checkReceipt(); });
  ['m-addr', 'm-amount', 'm-memo'].forEach(copyOnClick);

  try {
    const cfg = await api('GET', '/api/config');
    $('network').textContent = cfg.network;
    state.issuers = cfg.assetIssuers || {};
    if (Array.isArray(cfg.assets) && cfg.assets.length) buildAssetButtons(cfg.assets, Boolean(cfg.pkrcIsTest));
    $('seller').textContent = cfg.seller ? `Receiving at ${shortAddr(cfg.seller)}` : '';
    $('setup').hidden = cfg.sellerConfigured;
    $('create').disabled = !cfg.sellerConfigured;
    if (cfg.onchain && cfg.onchain.enabled) {
      const pill = $('chain-pill');
      pill.hidden = false;
      pill.href = cfg.onchain.contractUrl;
      pill.title = `Contract ${cfg.onchain.contractId}`;
    }
  } catch {
    $('form-error').textContent = 'Cannot reach the PakkaPay server. Is "npm start" running?';
  }
  loadRecent();
}

init();
