import test from 'node:test';
import assert from 'node:assert/strict';
import { clientNumber } from './clientNumber.js';

test('le préfixe n° n’apparaît qu’une fois', () => {
  assert.equal(`Client ${clientNumber('n°1019')}`, 'Client n°1019');
  assert.equal(clientNumber('N° 1019'), 'n°1019');
  assert.equal(clientNumber('1019'), 'n°1019');
  assert.equal(clientNumber(978), 'n°978');
});

test('sans numéro, rien', () => {
  assert.equal(clientNumber(''), '');
  assert.equal(clientNumber(null), '');
  assert.equal(clientNumber('n°'), '');
});
