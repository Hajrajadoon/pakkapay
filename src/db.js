import fs from 'node:fs';
import path from 'node:path';

// A tiny JSON-file store. Good enough for one counter on one machine.
export function openDb(file) {
  const state = { orders: {}, claims: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    state.orders = parsed.orders || {};
    state.claims = parsed.claims || {};
  } catch {
    // first run or unreadable file: start empty
  }
  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
  }
  return { state, save };
}
