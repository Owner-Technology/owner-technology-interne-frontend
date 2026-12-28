// contractEnd.test.js — la fin de contrat déplacée (direction finance, 23/12/2026).
//
// Lancement : `npm test` (cité dans le script `test` de package.json).

import test from 'node:test';
import assert from 'node:assert/strict';

import { contractTermTotals, endReportMonths } from './contractEnd.js';

const row = (period, eo, ex, ro = null, rx = null) => ({
  period: `${period}-01`, expected_owner: eo, expected_optilex_ttc: ex, received_owner: ro, received_optilex_ttc: rx,
});

// Deux mois reportés à la fin : octobre et novembre 2026 à zéro, puis douze mensualités jusqu'à novembre 2027.
const term = { owner: { start: '2026-10', months: 14 }, optilex: { start: '2026-10', months: 12 } };
const periods = [
  row('2026-10', 0, 1080), row('2026-11', 0, 1080), row('2026-12', 2310, 1080, 2310, 0), row('2027-01', 2310, 1080),
  row('2027-10', 2310, 1080), row('2027-11', 2310, 1080),
];

test('le client doit toujours douze mensualités, réparties sur quatorze mois', () => {
  assert.deepEqual(contractTermTotals(periods, 'owner', term), { total: 27720, encaisse: 2310, restant: 25410 });
});

test('chaque volet garde sa durée : Opti’Lex reste à douze mois', () => {
  assert.equal(contractTermTotals(periods, 'optilex', term).total, 12960);
  assert.equal(contractTermTotals(periods, 'global', term).total, 27720 + 12960);
});

test('chaque mois reporté a son mois d’arrivée, l’année suivante comprise', () => {
  assert.deepEqual(endReportMonths('2027-12', 3), ['2027-12', '2028-01', '2028-02']);
  assert.deepEqual(endReportMonths(undefined, 2), []);
});
