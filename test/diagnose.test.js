import test from 'node:test';
import assert from 'node:assert/strict';
import { sellerMismatchWarning, trustlineProblem } from '../src/diagnose.js';

const A = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const B = 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

test('no warning when the counter and this folder use the same seller', () => {
  assert.equal(sellerMismatchWarning(A, A), null);
  assert.equal(sellerMismatchWarning(A, ''), null);
});
test('warns when the running counter uses a different seller', () => {
  assert.match(sellerMismatchWarning(A, B), /two copies/);
});
test('no problem when the buyer trusts the exact asset', () => {
  assert.equal(trustlineProblem({ code: 'PKRC', issuer: A }, [{ asset_code: 'PKRC', asset_issuer: A }], 'x'), null);
  assert.equal(trustlineProblem({ code: 'XLM', issuer: null }, [], 'x'), null);
});
test('explains a missing trustline and what to run', () => {
  assert.match(trustlineProblem({ code: 'PKRC', issuer: A }, [{ asset_type: 'native' }], 'npm run pkrc:setup'), /npm run pkrc:setup/);
});
test('explains a trustline to a different issuer', () => {
  const m = trustlineProblem({ code: 'PKRC', issuer: A }, [{ asset_code: 'PKRC', asset_issuer: B }], 'npm run pkrc:setup');
  assert.match(m, /different issuer/);
  assert.match(m, /two copies/);
});
