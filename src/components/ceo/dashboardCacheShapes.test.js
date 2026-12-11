import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBoardStats, computeDirectors, computeOnboarding, etatPeriodOptions } from '../../utils/ceoDashboardStats.js';
import { computeKpis, scopedOpeningDebt, scopedPaidForMonth, scopedPeriodAmounts, scopedPosition } from '../../pages/TrackingSheetFinance/constants.js';
import { BOARD_FIELDS, FINANCE_FIELDS, keepBoard, keepFinance } from './dashboardCacheShapes.js';

// Ce que le disque garde doit suffire aux calculs : chaque champ lu par eux est dans la liste, et les chiffres
// calculés sur la forme allégée sont ceux de la réponse complète.
const NOW = new Date(2026, 11, 10, 12);
const spy = (rows, seen) => rows.map((r) => new Proxy(r, { get(t, k) { if (typeof k === 'string') seen.add(k); return t[k]; } }));
const personal = { client_full_name_nda: 'Nom Prénom', email: 'client@example.com', contact_phone: '0600000000', siren: '000000000' };

const boardRow = (over) => ({
  ...personal, numero_client: 'n°1', is_pending_contract: false, owner_signed_at: '2026-03-10T10:00:00+00:00',
  etat: 'Signé', etat_affiche: 'Signé', etat_date: null, etat_manuel: null, meteo_score: null, csm_rated: false,
  rdv_onboarding_done: false, rdv_onboarding_date: null, rdv_onboarding_date_manual: null, onboarding_to_confirm: false,
  rdv_lancement_date: null, rdv_lancement_done: false, mensuel_ht: 290,
  ...over,
});
const BOARD = { clients: [
  boardRow({ numero_client: 'n°1', meteo_score: 5, csm_rated: true }),
  boardRow({ numero_client: 'n°2', meteo_score: 3, rdv_onboarding_done: true }),
  boardRow({ numero_client: 'n°3', etat_affiche: 'Résiliation', etat_date: '2026-11-05' }),
  boardRow({ numero_client: 'n°4', etat_affiche: 'Self-Résiliation', etat_date: '2026-08-20' }),
  boardRow({ numero_client: 'n°5', etat_affiche: 'Rétractation', etat_date: '2026-12-02' }),
  boardRow({ numero_client: 'n°6', etat_affiche: 'En cours de résiliation', meteo_score: 1 }),
  boardRow({ numero_client: 'n°7', is_pending_contract: true }),
  boardRow({ numero_client: 'n°8', owner_signed_at: null }),
  boardRow({ numero_client: 'n°9', etat_affiche: 'Pause', etat_date: '2026-10-01' }),
  boardRow({ numero_client: 'n°10', etat_affiche: 'Liquidation' }),
  boardRow({ numero_client: 'n°11', rdv_onboarding_date: '2026-12-15T10:00:00+00:00' }),
  boardRow({ numero_client: 'n°12', rdv_onboarding_date_manual: '2026-12-08T10:00:00+00:00', onboarding_to_confirm: true }),
  boardRow({ numero_client: 'n°13', etat_affiche: "Attente Opti'Lex", owner_signed_at: '2025-11-02T10:00:00+00:00' }),
] };
const ARR = { 'n°3': 1200, 'n°5': 600 };
const IDENTITIES = { clients: { 'n°1': { directors: ['a'], directors_documented: true }, 'n°2': { directors: ['b', 'c'], directors_documented: true } } };

test('board : les calculs ne lisent que des champs gardés, et donnent les mêmes chiffres sur la forme allégée', () => {
  const seen = new Set();
  const rows = spy(BOARD.clients, seen);
  const kept = keepBoard(BOARD).clients;
  for (const { value } of etatPeriodOptions(NOW)) {
    computeBoardStats(rows, value, ARR, NOW);
    assert.deepEqual(computeBoardStats(kept, value, ARR, NOW), computeBoardStats(BOARD.clients, value, ARR, NOW), value);
  }
  computeOnboarding(rows);
  computeDirectors(rows, IDENTITIES);
  assert.deepEqual(computeOnboarding(kept), computeOnboarding(BOARD.clients));
  assert.deepEqual(computeDirectors(kept, IDENTITIES), computeDirectors(BOARD.clients, IDENTITIES));
  assert.deepEqual([...seen].filter((f) => !BOARD_FIELDS.includes(f)), []);
});

const financeRow = (over) => ({
  client: 'Société', client_id: 1, period: '2026-12', expected_optilex_ttc: 100, received_optilex_ttc: 0,
  expected_owner: 0, received_owner: 0, balance_owner: 0, imputation_owner: null, payment_date_owner: null, received_overdue_owner: 0,
  ...over,
});
const FINANCE = { period: '2026-12', total: 4, periods: [
  financeRow({ client_id: 1, expected_owner: 290, received_owner: 290, payment_date_owner: '2026-12-05', imputation_owner: '2026-12' }),
  financeRow({ client_id: 2, expected_owner: 290, balance_owner: -580 }),
  financeRow({ client_id: 3, expected_owner: 190, received_owner: 380, received_overdue_owner: 190, payment_date_owner: '2026-12-03', balance_owner: -190 }),
  financeRow({ client_id: 4, expected_owner: 0, received_owner: 0, balance_owner: 0 }),
] };

test('finance : la récupération ne lit que des champs gardés, et donne les mêmes chiffres sur la forme allégée', () => {
  const seen = new Set();
  const rows = spy(FINANCE.periods, seen);
  computeKpis(rows, 'owner');
  for (const r of rows) {
    scopedPeriodAmounts(r, 'owner'); scopedPaidForMonth(r, 'owner'); scopedOpeningDebt(r, 'owner'); scopedPosition(r, 'owner', 'recovered_prior');
  }
  assert.deepEqual([...seen].filter((f) => !FINANCE_FIELDS.includes(f)), []);
  assert.deepEqual(computeKpis(keepFinance(FINANCE).periods, 'owner'), computeKpis(FINANCE.periods, 'owner'));
});

test('rien de personnel ne part sur le disque', () => {
  const kept = [...keepBoard(BOARD).clients, ...keepFinance(FINANCE).periods];
  for (const r of kept) for (const f of [...Object.keys(personal), 'client', 'client_id']) assert.equal(f in r, false, f);
});
