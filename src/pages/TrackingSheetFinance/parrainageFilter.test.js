import test from 'node:test';
import assert from 'node:assert/strict';

import { PARRAINAGE_FILTER, isParrainage, parrainageCount } from './parrainageFilter.js';

test('la clé du menu Filtre est « parrainage »', () => {
  assert.equal(PARRAINAGE_FILTER, 'parrainage');
});

test('un client est en parrainage quand le board porte le drapeau du Client Success', () => {
  assert.equal(isParrainage({ parrainage_eligible: true }), true);
  assert.equal(isParrainage({ parrainage_eligible: false }), false);
  assert.equal(isParrainage({}), false);
  assert.equal(isParrainage(null), false);
  assert.equal(isParrainage(undefined), false);
});

test('compte les clients en parrainage, sans board ni drapeau = pas en parrainage', () => {
  assert.equal(parrainageCount([{ parrainage_eligible: true }, null, {}, { parrainage_eligible: true }]), 2);
  assert.equal(parrainageCount([]), 0);
  assert.equal(parrainageCount(undefined), 0);
});
