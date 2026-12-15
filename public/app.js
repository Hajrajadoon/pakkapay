'use strict';
// PakkaPay counter screen. All text from the server or the chain is inserted with textContent.
const $ = (id) => document.getElementById(id);

const state = { asset: 'XLM', order: null, timer: null, clock: null, busy: false };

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
function fmtAmount(order) {
  const n = Number(order.amount);
  return `${Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 7 }) : order.amount} ${order.asset.code}`;
}

function speak(text) {
  if (!$('sound').checked || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    window.speechSynthesis.speak(u);
  } catch { /* speech is optional */ }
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
  $('new-sale').hidden = order.status === 'pending';

  if (order.status === 'paid') {
    setDisplay('paid');
    $('status-line').textContent = order.overpaid ? 'Received (customer paid extra)' : 'Received';
    $('amount-big').textContent = `${order.received ? Number(order.received).toLocaleString(undefined, { maximumFractionDigits: 7 }) : order.amount} ${order.asset.code}`;
    $('countdown').textContent = '';
  } else if (order.status === 'expired') {
    setDisplay('expired');
    $('status-line').textContent = 'Expired. Start a new sale.';
    $('countdown').textContent = '';
  } else if ((order.alerts || []).length) {
    setDisplay('alert waiting');
    $('status-line').textContent = 'Payment rejected. Still waiting for the right one';
  } else {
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
        speak(`Payment received. ${Number(order.received).toString()} ${order.asset.code === 'XLM' ? 'lumens' : order.asset.code}.`);
        stopPolling();
        loadRecent();
        return;
      }
      if (order.status !== 'pending') { stopPolling(); loadRecent(); return; }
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

async function init() {
  document.querySelectorAll('.seg button').forEach((b) => {
    b.addEventListener('click', () => {
      state.asset = b.dataset.asset;
      document.querySelectorAll('.seg button').forEach((x) => {
        const on = x === b;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', String(on));
      });
    });
  });
  $('create').addEventListener('click', createOrder);
  $('amount').addEventListener('keydown', (e) => { if (e.key === 'Enter') createOrder(); });
  $('new-sale').addEventListener('click', () => { showIdle(); $('amount').value = ''; $('amount').focus(); });
  $('check').addEventListener('click', checkReceipt);
  $('tx-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') checkReceipt(); });
  ['m-addr', 'm-amount', 'm-memo'].forEach(copyOnClick);

  try {
    const cfg = await api('GET', '/api/config');
    $('network').textContent = cfg.network;
    $('seller').textContent = cfg.seller ? `Receiving at ${shortAddr(cfg.seller)}` : '';
    $('setup').hidden = cfg.sellerConfigured;
    $('create').disabled = !cfg.sellerConfigured;
  } catch {
    $('form-error').textContent = 'Cannot reach the PakkaPay server. Is "npm start" running?';
  }
  loadRecent();
}

init();
