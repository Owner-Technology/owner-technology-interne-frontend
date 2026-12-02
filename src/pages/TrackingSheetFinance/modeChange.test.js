// modeChange.test.js — la mensualité n'est envoyée que si elle diffère de la grille (dev 2026-12-02).
import test from 'node:test';
import assert from 'node:assert/strict';
import { contractBody } from './modeChange.js';

const base = { payment_mode: 'MONTHLY', effective: '2026-12' };
const grid = { owner: 369.6, optilex: 172.8 };

test("la mensualité de la grille n'est pas envoyée", () => {
  assert.deepEqual(contractBody(base, { owner: '369,60', optilex: '172.8' }, grid), base);
});

test("la mensualité saisie pour un ancien client est envoyée", () => {
  assert.deepEqual(contractBody(base, { owner: '231', optilex: '108,00' }, grid),
    { ...base, monthly_owner: 231, monthly_optilex: 108 });
});

test('une saisie vide ou nulle est ignorée', () => {
  assert.deepEqual(contractBody(base, { owner: '', optilex: '0' }, grid), base);
  assert.deepEqual(contractBody(base, null, grid), base);
});
