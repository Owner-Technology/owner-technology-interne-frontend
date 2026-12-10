// finance.test.js — les règles de calcul de la page finance, verrouillées.
//
// Pourquoi ce fichier existe (demande dev 2026-08-29) : « faut que ça n'arrive
// plus, je vais pas tout le temps te dire là où il y a un problème ».
//
// Chaque test ci-dessous correspond à un bug RÉEL, constaté en production par
// l'équipe finance. Ils sont écrits à partir des chiffres exacts du dossier
// concerné : si quelqu'un casse la règle, le test le dit avant l'utilisateur.
//
// Lancement : `npm test` (runner intégré à Node, aucune dépendance ajoutée).
// Le build en dépend : `npm run build` lance le garde-fou puis ces tests avant
// de compiler, donc une règle cassée bloque le déploiement Vercel.
//
// ⚠️ Un NOUVEAU fichier de test doit être ajouté au script `test` de
// package.json : on cite les fichiers un par un plutôt que d'utiliser un motif
// générique, qui exigerait Node 21+ alors que la version de Node sur Vercel
// n'est pas épinglée.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  scopedCredit, entityCredit, scopedOverdueToDate,
  scopedOverdueCurrent, scopedOverdueCum, computeKpis, creanceAgeMonths,
  isExitCandidate,
  financeAutomationFilter,
  matchesNonAutomated,
  pauseRange,
} from './constants.js';

test('non automatisé : sans attendu du mois, le client est exclu même avec une dette antérieure', () => {
  for (const expected of [0, '0.00', null, undefined, -50]) {
    const r = { auto_debit: 'NON', expected_owner: expected, expected_optilex_ttc: expected,
      overdue_owner_cumulative: 300, overdue_optilex_cumulative: 100 };
    for (const scope of ['owner', 'optilex', 'global']) {
      assert.equal(matchesNonAutomated(r, scope), false, `${scope}: ${expected}`);
    }
  }
});

test('non automatisé : un attendu Opti’Lex ne fait pas apparaître le client dans la vue Owner', () => {
  const r = { auto_debit: 'NON', expected_owner: 0, expected_optilex_ttc: '108.00' };
  assert.equal(matchesNonAutomated(r, 'owner'), false);
  assert.equal(matchesNonAutomated(r, 'optilex'), true);
  assert.equal(matchesNonAutomated(r, 'global'), true);
  const inverse = { ...r, expected_owner: 231, expected_optilex_ttc: 0 };
  assert.equal(matchesNonAutomated(inverse, 'owner'), true);
  assert.equal(matchesNonAutomated(inverse, 'optilex'), false);
  assert.equal(matchesNonAutomated(inverse, 'global'), true);
});

test('non automatisé : un attendu payé reste à automatiser, les prélèvements actifs restent exclus', () => {
  const r = { expected_owner: 231, received_owner: 231, expected_optilex_ttc: 108,
    received_optilex_ttc: 108, auto_debit: 'Non souhaitais' };
  assert.equal(matchesNonAutomated(r, 'owner'), true);
  assert.equal(matchesNonAutomated(r, 'global'), true);
  for (const status of ['OUI', 'En attend', null, 'inconnu']) {
    for (const scope of ['owner', 'optilex', 'global']) {
      assert.equal(matchesNonAutomated({ ...r, auto_debit: status }, scope), false);
    }
  }
  const partial = { ...r, auto_debit: 'Partiellement Owner' };
  assert.equal(matchesNonAutomated(partial, 'owner'), false);
  assert.equal(matchesNonAutomated(partial, 'optilex'), true);
  assert.equal(matchesNonAutomated(partial, 'global'), false);
});

test('filtres Finances : Owner seul, Opti’Lex seul et les deux ne se mélangent pas', () => {
  assert.equal(financeAutomationFilter('Partiellement Owner'), 'finance:auto_owner');
  assert.equal(financeAutomationFilter('Partiellement Optilex'), 'finance:auto_optilex');
  assert.equal(financeAutomationFilter('Partiellement Optilex Non souhaité Owner'), 'finance:auto_optilex');
  assert.equal(financeAutomationFilter('OUI'), 'finance:auto_both');
  assert.equal(financeAutomationFilter('  partiellement owner  '), 'finance:auto_owner');
  assert.equal(financeAutomationFilter('oui'), 'finance:auto_both');
  for (const value of ['NON', 'Non souhaitais', 'En attend', null, undefined, '', 'inconnu']) {
    assert.equal(financeAutomationFilter(value), null, String(value));
  }
});

const row = (o = {}) => ({
  overdue_owner_current_month: 0,
  overdue_owner_cumulative: 0,
  overdue_optilex_current_month: 0,
  overdue_optilex_cumulative: 0,
  ...o,
});

// ── Trop-perçu ────────────────────────────────────────────────────────────
// Incident n°454 HOLDING MASTER AMBU, 2026-08-29 : le client verse 4 235 €
// pour 1 155 € dus (1 925 d'échéance + 2 310 d'arriérés). Il est créditeur de
// 770 €, mais le filtre affichait « Trop-perçu 0 » parce que le calcul ne
// regardait que le cumul des mois ANTÉRIEURS.
test('trop-perçu : le mois en cours compte, pas seulement les créances anciennes', () => {
  const r = row({ overdue_owner_current_month: -3080, overdue_owner_cumulative: 2310 });
  assert.equal(scopedCredit(r, 'owner'), 770);
  assert.equal(scopedOverdueToDate(r, 'owner'), 0);
});

test('trop-perçu : un client en retard n’est jamais créditeur', () => {
  const r = row({ overdue_owner_current_month: 500, overdue_owner_cumulative: 200 });
  assert.equal(scopedCredit(r, 'owner'), 0);
});

test('trop-perçu : un crédit ancien seul reste visible', () => {
  // Incident n°404 NOVOLEX : trop-payé de juin, 192,50 € à rembourser.
  const r = row({ overdue_owner_cumulative: -192.5 });
  assert.equal(scopedCredit(r, 'owner'), 192.5);
});

test('trop-perçu : une dette d’un côté ne masque pas un crédit de l’autre', () => {
  const r = row({ overdue_owner_current_month: 300, overdue_optilex_current_month: -100 });
  assert.equal(scopedCredit(r, 'global'), 100, 'le crédit Opti’lex doit rester visible');
  assert.equal(scopedCredit(r, 'owner'), 0);
  assert.equal(scopedCredit(r, 'optilex'), 100);
});

test('trop-perçu par entité : le remboursement vise la bonne entité', () => {
  const r = row({ overdue_owner_cumulative: -770, overdue_optilex_cumulative: -120 });
  assert.equal(entityCredit(r, 'owner'), 770);
  assert.equal(entityCredit(r, 'optilex'), 120);
});

// ── Vision active ─────────────────────────────────────────────────────────
// Les filtres additionnaient les deux entités quelle que soit la vision : un
// retard Opti'lex faisait matcher un filtre consulté en vision Owner.
test('vision : chaque helper ne compte que l’entité affichée', () => {
  const r = row({
    overdue_owner_current_month: 100, overdue_optilex_current_month: 40,
    overdue_owner_cumulative: 10, overdue_optilex_cumulative: 5,
  });
  assert.equal(scopedOverdueCurrent(r, 'owner'), 100);
  assert.equal(scopedOverdueCurrent(r, 'optilex'), 40);
  assert.equal(scopedOverdueCurrent(r, 'global'), 140);
  assert.equal(scopedOverdueCum(r, 'owner'), 10);
  assert.equal(scopedOverdueToDate(r, 'global'), 155);
});

// ── Cohérence des notions entre elles ─────────────────────────────────────
// Le point qui a réellement fait mal : deux surfaces peuvent afficher deux
// chiffres pour la même réalité. On verrouille le lien entre les deux.
test('cohérence : dette et crédit sont distincts et conservent le solde par entité', () => {
  for (const cur of [-3080, -100, 0, 250]) {
    for (const cum of [-500, 0, 2310]) {
      const r = row({ overdue_owner_current_month: cur, overdue_owner_cumulative: cum });
      const debt = scopedOverdueToDate(r, 'owner');
      const credit = scopedCredit(r, 'owner');
      assert.equal(debt - credit, cur + cum);
      assert.ok(debt >= 0 && credit >= 0);
      assert.ok(debt === 0 || credit === 0);
    }
  }
});

test('cohérence : un client à jour n’a ni retard ni crédit', () => {
  const r = row();
  assert.equal(scopedOverdueToDate(r, 'global'), 0);
  assert.equal(scopedCredit(r, 'global'), 0);
});

// ── Tolérance aux données réelles ─────────────────────────────────────────
test('robustesse : champs absents ou nuls, jamais de NaN', () => {
  for (const r of [{}, { overdue_owner_cumulative: null }, { overdue_owner_current_month: '' }]) {
    assert.ok(Number.isFinite(scopedCredit(r, 'global')), 'crédit doit rester un nombre');
    assert.ok(Number.isFinite(scopedOverdueToDate(r, 'global')), 'solde doit rester un nombre');
  }
});

test('robustesse : montants en chaîne (JSON backend)', () => {
  const r = row({ overdue_owner_current_month: '-3080.00', overdue_owner_cumulative: '2310.00' });
  assert.equal(scopedCredit(r, 'owner'), 770);
});

// ── Totaux du bandeau ─────────────────────────────────────────────────────
// Demande dev 2026-09-01 : les totaux doivent suivre le filtre actif, quel
// qu'il soit — y compris un filtre créé par l'équipe.
const ligne = (o = {}) => ({
  expected_owner: 0, expected_optilex_ttc: 0,
  received_owner: 0, received_optilex_ttc: 0,
  received_overdue_owner: 0, received_overdue_optilex_ttc: 0,
  overdue_owner_current_month: 0, overdue_owner_cumulative: 0,
  overdue_optilex_current_month: 0, overdue_optilex_cumulative: 0,
  ...o,
});

test('totaux : ne somment que les lignes affichées', () => {
  const toutes = [
    ligne({ expected_owner: 100, received_owner: 100 }),
    ligne({ expected_owner: 200, overdue_owner_current_month: 200 }),
    ligne({ expected_owner: 300, overdue_owner_current_month: 300 }),
  ];
  const filtrees = toutes.slice(1);              // « Retard du mois »

  const global = computeKpis(toutes, 'owner', toutes.length);
  assert.equal(global.expectedGlobal, 600);
  assert.equal(global.filtered, false, 'sans filtre, le bandeau ne signale rien');

  const k = computeKpis(filtrees, 'owner', toutes.length);
  assert.equal(k.total, 2);
  assert.equal(k.totalAll, 3);
  assert.equal(k.filtered, true, 'le bandeau doit signaler son périmètre');
  assert.equal(k.expectedGlobal, 500, 'la ligne à jour ne doit plus compter');
  assert.equal(k.overdueTotalWithCum, 500);
  assert.equal(k.receivedTotal, 0);
});

test('totaux : le retard additionne mois en cours ET créances antérieures', () => {
  const k = computeKpis(
    [ligne({ overdue_owner_current_month: 120, overdue_owner_cumulative: 380 })],
    'owner', 1,
  );
  assert.equal(k.overdueTotal, 120);
  assert.equal(k.overdueCumTotal, 380);
  assert.equal(k.overdueTotalWithCum, 500);
});

test('totaux : la vision active filtre les entités', () => {
  const rows = [ligne({ expected_owner: 100, expected_optilex_ttc: 40 })];
  assert.equal(computeKpis(rows, 'owner', 1).expectedGlobal, 100);
  assert.equal(computeKpis(rows, 'optilex', 1).expectedGlobal, 40);
  assert.equal(computeKpis(rows, 'global', 1).expectedGlobal, 140);
});

test('totaux : aucune ligne affichée ne casse rien', () => {
  const k = computeKpis([], 'owner', 730);
  assert.equal(k.total, 0);
  assert.equal(k.expectedGlobal, 0);
  assert.equal(k.filtered, true);
  assert.equal(k.receivedPct, null, 'pas de pourcentage sans dénominateur');
});

// ── Ancienneté des créances ───────────────────────────────────────────────
// Demande dev 2026-09-01 : distinguer les créances de plus / moins de 2 mois.
// L'ancienneté vient du premier mois d'une dette JAMAIS soldée depuis.
test('ancienneté : null quand le client n’a aucune dette datée', () => {
  assert.equal(creanceAgeMonths({}, 'owner'), null);
  assert.equal(creanceAgeMonths({ overdue_owner_since: null }, 'global'), null);
});

test('ancienneté : ne lit que l’entité de la vision active', () => {
  const r = { overdue_owner_since: '2025-10-01', overdue_optilex_since: '2026-08-01', overdue_owner_cumulative: 100, overdue_optilex_cumulative: 50 };
  assert.ok(creanceAgeMonths(r, 'owner') > creanceAgeMonths(r, 'optilex'),
    'la dette Owner est plus ancienne');
  assert.equal(creanceAgeMonths({ overdue_optilex_since: '2026-08-01' }, 'owner'), null);
});

test('ancienneté : en Globale, c’est la dette la PLUS ANCIENNE qui commande', () => {
  const r = { overdue_owner_since: '2025-10-01', overdue_optilex_since: '2026-08-01', overdue_owner_cumulative: 100, overdue_optilex_cumulative: 50 };
  assert.equal(creanceAgeMonths(r, 'global'), creanceAgeMonths(r, 'owner'));
});

// ── Clients à sortir (créances antérieures) ───────────────────────────────
// Règle dev 2026-09-03 : un client en liquidation ou en résiliation ne quitte
// pas le filtre « Créances antérieures » tant que ses créances ne sont ni
// récupérées ni passées en perte. On ne l'invisibilise pas, on l'alerte.
test('à sortir : fin de relation + créances antérieures dues + pas de perte', () => {
  const r = row({ overdue_owner_cumulative: 800, client: { is_loss: false } });
  assert.equal(isExitCandidate(r, 'Liquidation', 'owner'), true);
  assert.equal(isExitCandidate(r, 'En cours de résiliation', 'global'), true, 'la procédure ouverte compte déjà');
  assert.equal(isExitCandidate(r, 'Signé', 'owner'), false, 'un client actif n’est pas à sortir');
});

test('à sortir : la perte actée ou l’absence de créance le fait sortir', () => {
  const perdu = row({ overdue_owner_cumulative: 800, client: { is_loss: true } });
  assert.equal(isExitCandidate(perdu, 'Liquidation', 'owner'), false, 'perte actée = traité');
  const solde = row({ overdue_owner_cumulative: 0, client: { is_loss: false } });
  assert.equal(isExitCandidate(solde, 'Liquidation', 'owner'), false, 'rien à récupérer');
});

test('à sortir : la vision active compte, comme pour les autres filtres', () => {
  const r = row({ overdue_optilex_cumulative: 120, client: { is_loss: false } });
  assert.equal(isExitCandidate(r, 'Résiliation', 'owner'), false);
  assert.equal(isExitCandidate(r, 'Résiliation', 'optilex'), true);
});


test('renaming a company preserves the historical representative and searches the new name', async () => {
  const { splitClientIdentity, matchesClientSearch, normalizeSearch } = await import('./constants.js');
  const client = {societe: "Old Company- Alice NOM", company_name: 'New Company - Lille'};
  assert.deepEqual(splitClientIdentity(client), {societeName: 'New Company - Lille', representant: 'Alice NOM'});
  assert.equal(matchesClientSearch({client}, normalizeSearch('New Company')), true);
});

test('both recorded family names and all NDA people remain searchable', async () => {
  const { matchesClientSearch, normalizeSearch, ndaPersonLabel, distinctCrmName } = await import('./constants.js');
  const person = {fullName: 'Delphine LECOMTE', maritalName: 'BRACQUEMOND'};
  assert.match(ndaPersonLabel(person), /LECOMTE.*BRACQUEMOND/);
  const client = {representative_name: 'LECOMTE Delphine / Jean MARTIN', identity_aliases: ['BRACQUEMOND Delphine']};
  for (const name of ['lecomte', 'bracquemond', 'martin']) assert.equal(matchesClientSearch({client}, normalizeSearch(name)), true);
  assert.equal(distinctCrmName({crm_name: 'LECOMTE Delphine', representatives: [{fullName:'Delphine LECOMTE'}]}), null);
});


test('les avances d’un client ne réduisent pas le retard d’un autre client', () => {
  const rows = [ligne({ overdue_owner_current_month: 100 }), ligne({ overdue_owner_cumulative: -80 })];
  const k = computeKpis(rows, 'owner');
  assert.equal(k.overdueTotalWithCum, 100);
  assert.equal(k.credit, 80);
});

test('une avance antérieure couvre le mois avant le filtre retard du mois', () => {
  const r = row({ overdue_owner_current_month: 165, overdue_owner_cumulative: -330 });
  assert.equal(scopedOverdueCurrent(r, 'owner'), 0);
  assert.equal(scopedOverdueCum(r, 'owner'), 0);
  assert.equal(scopedCredit(r, 'owner'), 165);
});

test('le global ne compense pas une dette Owner avec un crédit Optilex', () => {
  const r = row({ overdue_owner_current_month: 300, overdue_optilex_current_month: -100 });
  assert.equal(scopedOverdueToDate(r, 'global'), 300);
  assert.equal(scopedCredit(r, 'global'), 100);
});

test('le bandeau reprend les soldes API, le recouvrement utilise la dette d’ouverture', () => {
  const r = ligne({ expected_owner: 100, received_owner: 50, received_overdue_owner: 20,
    balance_owner: { opening_debt: '80', prior_remaining: '60', current_remaining: '50',
      current_overdue: '0', not_due: '50', credit: '0', recovered_prior: '20' } });
  const k = computeKpis([r], 'owner');
  assert.equal(k.expectedGlobal, 100);
  assert.equal(k.receivedTotal, 50);
  assert.equal(k.overdueTotal, 0);
  assert.equal(k.overdueCumTotal, 60);
  assert.equal(k.overdueTotalWithCum, 60);
  assert.equal(k.notDue, 50);
  assert.equal(k.openingDebt, 80);
  assert.equal(k.recoveredPrior, 20);
  assert.equal(parseFloat(k.receivedPct.replace(',', '.')), 50);
  assert.equal(parseFloat(k.overdueRecoveredPct.replace(',', '.')), 25);
});

test('la vue Onboarding classe la date Owner en passée ou à venir, jamais sans date', async () => {
  const { onboardingPhaseOf, canFilterMeteo } = await import('./constants.js');
  const today = new Date(2026, 8, 18, 15, 30);
  assert.equal(onboardingPhaseOf({ client: { rdv_onboarding: '2026-09-18' } }, today), 'past', 'le jour même est passé');
  assert.equal(onboardingPhaseOf({ client: { rdv_onboarding: '17/09/2026' } }, today), 'past');
  assert.equal(onboardingPhaseOf({ client: { rdv_onboarding: '2026-09-19' } }, today), 'upcoming');
  assert.equal(onboardingPhaseOf({ client: {} }, today), null);
  assert.equal(canFilterMeteo({ id: '94b5dcc1-a1bb-41ac-94fe-14cf047cffef', role: 'finance_director' }), true);
  assert.equal(canFilterMeteo({ id: '3402830c-035f-4617-ac0f-dc42fa00c8a6', role: 'admin' }), true);   // Ben Issa Amrane, comme le dev
  assert.equal(canFilterMeteo({ id: 'someone-else', role: 'finance_director' }), false);
  assert.equal(canFilterMeteo(null), false);
});

test('la recherche trouve les contacts secondaires, les téléphones et les sociétés rattachées', async () => {
  const { matchesClientSearch, normalizeSearch } = await import('./constants.js');
  const client = {
    numero_client: 'n°12', societe: 'Boulangerie Martin - Paul MARTIN', email: 'paul@martin.fr', phone: '0612345678',
    identity_aliases: ['MARTIN Paul', 'Holding Martin'], contact_emails: ['compta@cabinet-dupont.fr'], contact_phones: ['+33 7 98 76 54 32'],
  };
  for (const q of ['cabinet-dupont', 'holding martin', '06 12 34', '+33 7 98', '0798765432']) {
    assert.equal(matchesClientSearch({client}, normalizeSearch(q)), true, q);
  }
  assert.equal(matchesClientSearch({client}, normalizeSearch('0655')), false);
  assert.equal(matchesClientSearch({client}, normalizeSearch('12')), true, 'numéro client, pas les chiffres seuls du téléphone');
  assert.equal(matchesClientSearch({client: {societe: 'Autre'}}, normalizeSearch('cabinet')), false);
});

test('un client qui a payé une fois dans sa vie, quelle que soit l’entité ou la vision, a payé', async () => {
  const { hasEverPaid } = await import('./constants.js');
  assert.equal(hasEverPaid({ client: {}, received_total_owner: 0, received_total_optilex_ttc: '108.00' }), true, 'Opti’lex seul compte');
  assert.equal(hasEverPaid({ client: { ever_paid: true }, received_total_owner: 0, received_total_optilex_ttc: 0 }), true, 'cash du classeur avant l’historique');
  assert.equal(hasEverPaid({ client: { ever_paid: false }, received_total_owner: 0, received_total_optilex_ttc: 0 }), false);
  assert.equal(hasEverPaid({ received_total_owner: null }), false);
});

test('un contrat en attente Opti’lex devient une ligne finance flaguée, sans montant ni numéro', async () => {
  const { pendingFinanceRow, isPendingOptilexRow, matchesClientSearch, normalizeSearch } = await import('./constants.js');
  const r = pendingFinanceRow({ row_key: 'c:42', crm_societe: 'SAS Exemple', contact_name: 'Jean EXEMPLE', email: 'j@exemple.fr',
    contact_phone: '0611223344', owner_signed_at: '2026-09-10T10:00:00', optilex_status: 'ongoing' }, '2026-09-01');
  assert.equal(isPendingOptilexRow(r), true);
  assert.equal(r.client.numero_client, null);
  assert.equal(r.client.societe, 'SAS Exemple');
  assert.equal(r.client.representative_name, 'Jean EXEMPLE');
  assert.equal(r.expected_owner, undefined);
  assert.equal(matchesClientSearch(r, normalizeSearch('exemple')), true);
  assert.equal(computeKpis([r].filter((x) => !x.pending), 'owner', 1).total, 0);
});

test('la vision Globale est ouverte à toute la page, équipe finance comprise (dev 2026-09-23)', async () => {
  const { canUseGlobalScope, displayedPayDate, SCOPE_FIELDS } = await import('./constants.js');
  for (const role of ['finance_director', 'admin', 'finance_team', 'ceo']) {
    assert.equal(canUseGlobalScope({ id: 'x', role }), true, role);
  }
  assert.equal(canUseGlobalScope(null), true, 'sans utilisateur, la garde de rôle de la page a déjà redirigé');
  // « Date paie. » : la date saisie fait foi ; sinon l'échéance du moteur,
  // jamais la projection du classeur (qui dérive dans le mois précédent).
  const f = SCOPE_FIELDS.owner;
  assert.deepEqual(displayedPayDate({ payment_date_owner: '2026-09-15', payment_date_owner_projected: false, due_date_owner: '2026-09-20' }, f),
    { value: '2026-09-15', projected: false });
  assert.deepEqual(displayedPayDate({ payment_date_owner: '2026-08-31', payment_date_owner_projected: true, due_date_owner: '2026-09-27' }, f),
    { value: '2026-09-27', projected: true });
  assert.deepEqual(displayedPayDate({ payment_date_owner: null, due_date_owner: null }, f), { value: null, projected: true });
});

import { matchesPriorDebt, scopedOpeningDebt } from './constants.js';
import { orderedReceipts } from './receipts.js';

test('créance réglée : sortie de la vue Créances antérieures, attendu conservé, dans les trois visions', () => {
  for (const scope of ['owner', 'optilex', 'global']) {
    const before = { opening_owner_since: '2026-07-01', opening_optilex_since: '2026-07-01',
      balance_owner: { opening_debt: 100, prior_remaining: 100, recovered_prior: 0 },
      balance_optilex: { opening_debt: 50, prior_remaining: 50, recovered_prior: 0 } };
    const after = { ...before,
      balance_owner: { opening_debt: 100, prior_remaining: 0, recovered_prior: 100 },
      balance_optilex: { opening_debt: 50, prior_remaining: 0, recovered_prior: 50 } };
    assert.equal(scopedOpeningDebt(before, scope), scopedOpeningDebt(after, scope));
    assert.equal(matchesPriorDebt(before, scope, 'all', '2026-09'), true);
    assert.equal(matchesPriorDebt(before, scope, 'old', '2026-09'), true);
    assert.equal(matchesPriorDebt(after, scope, 'all', '2026-09'), false);
    assert.equal(matchesPriorDebt(after, scope, 'old', '2026-09'), false);
    assert.equal(matchesPriorDebt(after, scope, 'recent', '2026-09'), false);
    const partial = { ...before, balance_owner: { opening_debt: 100, prior_remaining: 40, recovered_prior: 60 },
      balance_optilex: { opening_debt: 50, prior_remaining: 10, recovered_prior: 40 } };
    assert.equal(matchesPriorDebt(partial, scope, 'all', '2026-09'), true);
    const initial = computeKpis([before], scope), settled = computeKpis([after], scope);
    assert.equal(initial.openingDebt, settled.openingDebt);
    assert.equal(settled.recoveredPrior, settled.openingDebt);
    assert.equal(settled.overdueCumTotal, 0);
  }
});

test('mise en demeure envoyée : le client passe des créances antérieures au pré-contentieux, même soldé', () => {
  const debt = { opening_owner_since: '2026-07-01', balance_owner: { opening_debt: 100, prior_remaining: 100, recovered_prior: 0 } };
  const notice = { ...debt, client: { formal_notice: true } };
  for (const age of ['all', 'old', 'recent']) assert.equal(matchesPriorDebt(notice, 'owner', age, '2026-09'), false);
  assert.equal(matchesPriorDebt(notice, 'owner', 'pre_contentieux', '2026-09'), true);
  assert.equal(matchesPriorDebt(debt, 'owner', 'pre_contentieux', '2026-09'), false);
  assert.equal(matchesPriorDebt(debt, 'owner', 'old', '2026-09'), true);
  const settled = { ...notice, balance_owner: { opening_debt: 100, prior_remaining: 0, recovered_prior: 100 } };
  assert.equal(matchesPriorDebt(settled, 'owner', 'pre_contentieux', '2026-09'), true);   // jusqu'au retrait par la finance
});

test('encaissements : dernière saisie en premier, fuseaux comparés et doublons exclus', () => {
  const items = [
    { id: 'old', entity: 'optilex', at: '2026-09-19T20:17:00+02:00', psp: 'IFX' },
    { id: 'new', entity: 'owner', at: '2026-09-21T08:29:00+02:00', psp: 'Learnypay' },
    { id: 'latest', entity: 'optilex', at: '2026-09-21T11:54:00Z', psp: 'IFX' },
  ];
  assert.deepEqual(orderedReceipts([...items, items[1]]).map(r => r.id), ['latest', 'new', 'old']);
  assert.deepEqual(orderedReceipts(items, 'owner').map(r => r.id), ['new']);
  assert.deepEqual(orderedReceipts(items, 'optilex').map(r => r.id), ['latest', 'old']);
  assert.equal(orderedReceipts(items)[0].psp, 'IFX');
  assert.equal(items[0].id, 'old');
});

// ── Équipe finance : proposer, et corriger un reste dû (dev 2026-09-23) ──
test('proposer : réservé au rôle finance_team ; les corrections de reste dû se ramènent au mois corrigé', async () => {
  const { canProposeAmounts, outstandingByMonth } = await import('./constants.js');
  assert.equal(canProposeAmounts('finance_team'), true);
  assert.equal(canProposeAmounts('finance_director'), false);
  assert.equal(canProposeAmounts('admin'), false);
  // Un ajustement 'outstanding' daté d'août corrige le reste dû de JUILLET, quel que soit son signe.
  const corrections = [
    { entity: 'owner', amount: -35, period: '2026-08-01' },
    { entity: 'owner', amount: 10, period: '2026-08-01' },
    { entity: 'optilex', amount: -12, period: '2026-10-01' },
  ];
  assert.deepEqual(outstandingByMonth(corrections, 'owner'), { '2026-07': -25 });
  assert.deepEqual(outstandingByMonth(corrections, 'optilex'), { '2026-09': -12 });
  assert.deepEqual(outstandingByMonth(corrections, 'global'), { '2026-07': -25, '2026-09': -12 });
  assert.deepEqual(outstandingByMonth([], 'owner'), {});
});

// ── Attente Opti'Lex : où en est le RDV d'intégration ? (dev 2026-09-23) ──
test('RDV d’intégration Opti’Lex : effectué (jalon) ≠ date passée ≠ à venir ≠ sans date', async () => {
  const { optilexIntegrationPhaseOf } = await import('./constants.js');
  const now = new Date('2026-09-23T12:00:00Z');
  assert.equal(optilexIntegrationPhaseOf(null, now), 'none', 'contrat sans ligne board');
  assert.equal(optilexIntegrationPhaseOf({}, now), 'none');
  assert.equal(optilexIntegrationPhaseOf({ rdv_lancement_date: '2026-09-02T16:00:00+00:00', rdv_lancement_done: true }, now), 'done', 'coché sur le board');
  assert.equal(optilexIntegrationPhaseOf({ rdv_lancement_done: true }, now), 'done', 'coché même sans date');
  assert.equal(optilexIntegrationPhaseOf({ rdv_lancement_date: '2026-09-02T16:00:00+00:00' }, now), 'past', 'date passée, pas coché');
  assert.equal(optilexIntegrationPhaseOf({ rdv_lancement_date: '2026-09-23T09:00:00+00:00', rdv_lancement_done: false }, now), 'upcoming', 'le jour même reste à venir, comme le board');
  assert.equal(optilexIntegrationPhaseOf({ rdv_lancement_date: '2026-10-02T09:00:00+00:00' }, now), 'upcoming');
  // Minuit Paris passé alors qu'il est encore la veille en UTC : jour Paris.
  assert.equal(optilexIntegrationPhaseOf({ rdv_lancement_date: '2026-09-23T09:00:00+00:00' }, new Date('2026-09-23T22:30:00Z')), 'past');
});

// ── Reports : chaque mois dit vers où sa créance est partie (n°743, 28/09) ──
import { deferralLinks } from './constants.js';

test('un report relie le mois déchargé et le mois receveur', () => {
  const sept = [
    { entity: 'owner', amount: -4032, period: '2026-10-01', created_at: '2026-09-28T09:07:28Z' },
    { entity: 'owner', amount: 4032, period: '2026-10-01', created_at: '2026-09-28T09:07:28Z' },
  ];
  const links = deferralLinks(sept, 'owner');
  assert.deepEqual(links['2026-09'].to, [{ month: '2026-10', amount: 4032 }]);
  assert.deepEqual(links['2026-10'].from, [{ month: '2026-09', amount: 4032 }]);
  assert.deepEqual(deferralLinks(sept, 'optilex'), {});
});

test('un report de plusieurs mois garde chaque source', () => {
  const links = deferralLinks([
    { entity: 'owner', amount: -100, period: '2026-08-01', created_at: 't' },
    { entity: 'owner', amount: -50, period: '2026-09-01', created_at: 't' },
    { entity: 'owner', amount: 150, period: '2026-10-01', created_at: 't' },
    // Un autre report, indépendant, sur le même client.
    { entity: 'owner', amount: -20, period: '2026-11-01', created_at: 'u' },
    { entity: 'owner', amount: 20, period: '2026-12-01', created_at: 'u' },
  ], 'global');
  assert.deepEqual(links['2026-07'].to, [{ month: '2026-10', amount: 100 }]);
  assert.deepEqual(links['2026-08'].to, [{ month: '2026-10', amount: 50 }]);
  assert.deepEqual(links['2026-10'].from, [{ month: '2026-07', amount: 100 }, { month: '2026-08', amount: 50 }]);
  assert.deepEqual(links['2026-10'].to, [{ month: '2026-12', amount: 20 }]);
  assert.deepEqual(links['2026-12'].from, [{ month: '2026-10', amount: 20 }]);
});

// ── Reports d'attendu : juillet reporté sur août, n°687 (28/09) ──
import { reportsByMonth } from './constants.js';

test('un report relie le mois reporté et le mois qui reçoit, avec le montant', () => {
  const reports = [
    { id: 'r1', entity: 'owner', from_month: '2026-07', to_month: '2026-08', amount: 539 },
    { id: 'r2', entity: 'owner', from_month: '2026-09', to_month: '2026-10', amount: 18.5 },
    { id: 'r3', entity: 'optilex', from_month: '2026-07', to_month: '2026-08', amount: 50 },
  ];
  const owner = reportsByMonth(reports, 'owner');
  assert.deepEqual(owner['2026-07'], { to: [{ month: '2026-08', amount: 539 }], from: [] });
  assert.deepEqual(owner['2026-08'], { to: [], from: [{ month: '2026-07', amount: 539 }] });
  assert.deepEqual(owner['2026-10'].from, [{ month: '2026-09', amount: 18.5 }]);
  assert.equal(reportsByMonth(reports, 'global')['2026-08'].from.length, 2);
  assert.deepEqual(reportsByMonth(reports, 'optilex')['2026-09'], undefined);
});

import { deMonthLabel } from './constants.js';

test('le mois prend sa préposition', () => {
  assert.equal(deMonthLabel('2026-08'), 'd’août 2026');
  assert.equal(deMonthLabel('2026-10'), 'd’octobre 2026');
  assert.equal(deMonthLabel('2026-09'), 'de septembre 2026');
});

import {installmentSubline} from './installmentLabel.js';
test('statement always identifies billed month separately from a payment in another month',()=>{
 const july=installmentSubline({month:'2026-07',status:'paid',payDate:'2026-06-29'});
 assert.match(july,/Juillet 2026/);assert.match(july,/29 juin 2026/);
 const august=installmentSubline({month:'2026-08',status:'late',payDate:'2026-07-29'});
 assert.match(august,/Août 2026/);assert.match(august,/29 juillet 2026/);
 assert.ok(!august.includes('Prévue le'));
});
test('month remains explicit for partial, future, paused and deferred installments',()=>{
 for(const status of ['partial','upcoming','paused','deferred']) {
  assert.match(installmentSubline({month:'2026-08',status,payDate:'2026-07-29',received:20,expected:100}),/Août 2026/);
 }
 const report=installmentSubline({month:'2026-08',status:'deferred',reportedTo:[{month:'2026-09',amount:100}]});
 assert.match(report,/Août 2026/);assert.match(report,/septembre 2026/);
});


// L'accès nominatif aux dates n'ouvre jamais la saisie des montants.
import { canEditAmounts } from './constants.js';
import { canEditPaymentDates, canEnterPayments, financeRole, loadPaymentDateAccess, paymentDateIdentity } from './paymentDateAccess.js';

test('dates de paiement : refus par défaut, autorisation serveur stricte et propre au compte', () => {
  const user = { id: 'finance-one', role: 'finance_team' };
  for (const access of [undefined, null, {}, { identity: paymentDateIdentity(user), allowed: 'true' },
    { identity: 'finance-two:finance_team', allowed: true }]) {
    assert.equal(canEditPaymentDates(user, access), false);
  }
  assert.equal(canEditPaymentDates(user, { identity: paymentDateIdentity(user), allowed: true }), true);
  assert.equal(canEditAmounts(user.role), false);
  assert.equal(canEditPaymentDates({ role: 'finance_team' }, { identity: null, allowed: true }), false);
  assert.equal(canEditPaymentDates(null, { identity: null, allowed: true }), false);
  for (const role of ['setter', 'sales', 'customer_success_manager']) {
    const other = { id: user.id, role };
    assert.equal(canEditPaymentDates(other, { identity: paymentDateIdentity(other), allowed: true }), false);
  }
});

test('dates de paiement : la direction conserve ses accès sans dépendre de la réponse nominative', () => {
  for (const role of ['admin', 'ceo', 'finance_director']) {
    assert.equal(canEditPaymentDates({ id: 'direction', role }, null), true);
    assert.equal(canEditAmounts(role), true);
  }
});

test('dates de paiement : réponse non mise en cache, erreurs et réponse invalide ferment l’accès', async () => {
  const user = { id: 'finance-one', role: 'finance_team' };
  for (const response of [{ can_edit_payment_dates: true }, { can_edit_payment_dates: false },
    { can_edit_payment_dates: 'true' }, {}, null, new Error('403')]) {
    const client = {
      getUser: () => user,
      request: async (endpoint, options) => {
        assert.equal(endpoint, '/api/v1/finance-periods/access');
        assert.deepEqual(options, { method: 'GET', cache: 'no-store' });
        if (response instanceof Error) throw response;
        return response;
      },
    };
    const access = await loadPaymentDateAccess(client);
    assert.equal(canEditPaymentDates(user, access), response?.can_edit_payment_dates === true);
  }
});

test('dates de paiement : une réponse arrivée après un changement de compte est ignorée', async () => {
  let user = { id: 'finance-one', role: 'finance_team' };
  let resolve;
  const client = { getUser: () => user, request: () => new Promise(r => { resolve = r; }) };
  const pending = loadPaymentDateAccess(client);
  user = { id: 'finance-two', role: 'finance_team' };
  resolve({ can_edit_payment_dates: true });
  assert.equal(await pending, null);
  assert.equal(canEditPaymentDates(user, { identity: 'finance-one:finance_team', allowed: true }), false);
  user = null;
  client.request = () => { throw new Error('Aucune requête sans compte'); };
  assert.equal(await loadPaymentDateAccess(client), null);
});

test('direction financière nominative : le rôle de la page vient du serveur, lié au compte', async () => {
  const user = { id: 'finance-one', role: 'finance_team' };
  const client = { getUser: () => user, request: async () => ({ can_edit_payment_dates: true, finance_role: 'finance_director' }) };
  const access = await loadPaymentDateAccess(client);
  assert.equal(financeRole(user, access), 'finance_director');
  assert.equal(canEditAmounts(financeRole(user, access)), true);
  assert.equal(canEditPaymentDates(user, access), true);
  // Sans réponse, réponse d'un autre compte, rôle inconnu ou autre rôle de compte : rien ne s'élargit.
  for (const other of [null, {}, { identity: 'finance-two:finance_team', role: 'finance_director' },
    { identity: paymentDateIdentity(user), role: 'admin' }, { identity: paymentDateIdentity(user), role: 'finance_team' }]) {
    assert.equal(financeRole(user, other), 'finance_team');
  }
  for (const role of ['sales', 'customer_success_manager', 'setter']) {
    const account = { id: user.id, role };
    assert.equal(financeRole(account, { identity: paymentDateIdentity(account), role: 'finance_director' }), role);
  }
  assert.equal(financeRole({ id: 'boss', role: 'ceo' }, null), 'ceo');
  const failing = { getUser: () => user, request: async () => { throw new Error('403'); } };
  assert.equal(financeRole(user, await loadPaymentDateAccess(failing)), 'finance_team');
});

// Saisie des paiements retirée par le serveur à un compte qui garde ses droits de direction : encaissements, dates, ventilation.
test('saisie des paiements : retirée par le serveur, la direction du compte reste', async () => {
  const user = { id: 'finance-one', role: 'finance_team' };
  const client = { getUser: () => user, request: async () => ({
    can_edit_payment_dates: false, can_enter_payments: false, finance_role: 'finance_director' }) };
  const access = await loadPaymentDateAccess(client);
  assert.equal(access.paymentEntry, false);
  assert.equal(canEnterPayments(user, access), false);
  assert.equal(canEditPaymentDates(user, access), false);                     // le rôle de direction ne rouvre pas les dates
  assert.equal(financeRole(user, access), 'finance_director');                // le reste des gestes de direction demeure
  assert.equal(canEditAmounts(financeRole(user, access)), true);
});

test('saisie des paiements : ouverte par défaut, avant la réponse, en cas d’erreur et pour les autres comptes', async () => {
  const user = { id: 'finance-one', role: 'finance_team' };
  for (const access of [undefined, null, {}, { identity: paymentDateIdentity(user) },
    { identity: paymentDateIdentity(user), paymentEntry: true },
    { identity: 'finance-two:finance_team', paymentEntry: false }]) {          // réponse d'un autre compte : ignorée
    assert.equal(canEnterPayments(user, access), true);
  }
  assert.equal(canEnterPayments(null, { identity: null, paymentEntry: false }), true);
  const direction = { id: 'direction', role: 'finance_director' };
  const client = { getUser: () => direction, request: async () => ({ can_edit_payment_dates: true, can_enter_payments: true }) };
  const access = await loadPaymentDateAccess(client);
  assert.equal(canEnterPayments(direction, access), true);
  assert.equal(canEditPaymentDates(direction, access), true);
  // Réponse sans le champ (serveur plus ancien) ou en échec : l'écran ne ferme rien, seul le serveur refuse.
  for (const request of [async () => ({ can_edit_payment_dates: true }), async () => { throw new Error('403'); }]) {
    assert.equal((await loadPaymentDateAccess({ getUser: () => direction, request })).paymentEntry, true);
  }
});

test('pause : la fiche affiche début et fin quand les deux sont connus', () => {
  const r = { etat_manuel: 'Pause', etat_date: '2026-10-01', pause_end_date: '2026-12-31' };
  assert.equal(pauseRange(r).text, 'du 01/10/2026 au 31/12/2026');
  assert.equal(pauseRange(r).title, 'Pause du 01/10/2026 au 31/12/2026');
  // Une date ISO complète donne le même jour.
  assert.equal(pauseRange({ ...r, etat_date: '2026-10-01T00:00:00Z', pause_end_date: '2026-12-31T00:00:00Z' }).text,
    'du 01/10/2026 au 31/12/2026');
});

test('pause : sans fin connue, la fin est « non définie » et la relance reste dans l’infobulle', () => {
  const r = { etat_manuel: 'Pause', etat_date: '2026-10-01', pause_end_date: null };
  assert.equal(pauseRange(r).text, 'du 01/10/2026 · fin non définie');
  assert.equal(pauseRange(r).title, 'Pause depuis le 01/10/2026, fin non définie');
  const relance = pauseRange({ ...r, pause_relance_date: '2026-12-05' });
  assert.equal(relance.text, 'du 01/10/2026 · fin non définie');
  assert.equal(relance.title, 'Pause depuis le 01/10/2026, fin non définie, à relancer le 05/12/2026');
});

test('pause : venue du Sheet ou sans aucune date, les dates sont « non définies »', () => {
  for (const r of [
    { etat_manuel: null, etat: 'Pause' },
    { etat_manuel: 'Pause', etat_date: null, pause_end_date: null },
    { etat_manuel: 'Pause', etat_date: '', pause_end_date: 'pas une date' },
    // Les dates d'un autre état posé ne sont jamais celles d'une pause.
    { etat_manuel: 'Signé', etat_date: '2026-10-01', pause_end_date: '2026-12-31' },
    null, undefined,
  ]) {
    assert.equal(pauseRange(r).text, 'dates non définies', JSON.stringify(r));
  }
});

// ── Trop-perçu imputé au mois suivant (dev 2026-11-06, n°736) ──────────────
// 231 €/mois, 462 € saisis le 22/10 : « tout le trop-perçu ne reste pas sur
// le mois en cours. Il va soit aller payer un retard, soit aller payer la
// prochaine mensualité. » Novembre garde ses 231 € d'attendu, déjà payés.
import {
  scopedPaidForMonth, scopedAdvance, advanceNote, surplusNote, advanceLinks, unmatchedAdvanceMonths, monthsLabel, formatPercent,
} from './constants.js';

const imp = (o = {}) => ({
  paid_for_month: 0, advance_applied: 0, surplus_to_prior: 0, surplus_to_next: 0,
  advance_from: [], surplus_to: [], ...o,
});

test('trop-perçu : octobre compte 231, son surplus part sur novembre', () => {
  const october = row({
    expected_owner: '231.00', received_owner: '462.00',
    imputation_owner: imp({ paid_for_month: '231.00', surplus_to_next: '231.00', surplus_to: [{ period: '2026-11', amount: '231.00' }] }),
  });
  assert.equal(scopedPaidForMonth(october, 'owner'), 231);
  assert.equal(surplusNote(october, 'owner').text, '→ nov.');
  assert.equal(surplusNote(october, 'owner').amount, 231);
  assert.equal(advanceNote(october, 'owner'), null);
});

test('trop-perçu : novembre est payé par l’avance d’octobre, sans encaissement', () => {
  const november = row({
    expected_owner: '231.00', received_owner: null,
    imputation_owner: imp({ advance_applied: '231.00', paid_for_month: '231.00', advance_from: [{ period: '2026-10', amount: '231.00' }] }),
  });
  assert.equal(scopedAdvance(november, 'owner'), 231);
  assert.equal(scopedPaidForMonth(november, 'owner'), 231);
  assert.equal(advanceNote(november, 'owner').text, 'avance d’octobre');
  const k = computeKpis([november], 'owner');
  assert.equal(k.receivedTotal, 231);
  assert.equal(k.cashTotal, 0);
  assert.equal(k.advanceTotal, 231);
  assert.equal(k.receivedPct, formatPercent(231, 231));
});

test('avance née d’un paiement sans attendu en face : à vérifier, plus en silence', () => {
  const renewal = row({
    expected_owner: '4200.00', received_owner: null,
    imputation_owner: imp({ advance_applied: '4200.00', paid_for_month: '4200.00',
      advance_from: [{ period: null, amount: '4200.00' }], unmatched_from: [{ period: '2025-12', amount: '4200.00' }] }),
  });
  const note = advanceNote(renewal, 'owner');
  assert.equal(note.text, 'avance à vérifier');
  assert.equal(note.unmatched, true);
  assert.match(note.title, /sans attendu en face \(décembre 2025\)/);
  assert.deepEqual(unmatchedAdvanceMonths(renewal, 'optilex'), []);
});

test('trop-perçu : chaque euro compte une fois sur les deux mois', () => {
  const october = row({ expected_owner: 231, received_owner: 462, imputation_owner: imp({ paid_for_month: 231, surplus_to_next: 231 }) });
  const november = row({ expected_owner: 231, imputation_owner: imp({ advance_applied: 231, paid_for_month: 231 }) });
  assert.equal(computeKpis([october], 'owner').receivedTotal, 231);
  assert.equal(computeKpis([october], 'owner').cashTotal, 462);
  assert.equal(computeKpis([october], 'owner').receivedTotal + computeKpis([november], 'owner').receivedTotal, 462);
});

test('trop-perçu : un retard passe avant le mois suivant, plusieurs mois se lisent', () => {
  const arrears = row({ imputation_owner: imp({ surplus_to_prior: 231 }) });
  assert.equal(surplusNote(arrears, 'owner').text, '→ retard');
  const three = row({
    imputation_owner: imp({ surplus_to_next: 462, surplus_to: [{ period: '2026-12', amount: 231 }, { period: '2026-11', amount: 231 }] }),
  });
  assert.equal(surplusNote(three, 'owner').text, '→ nov., déc.');
  assert.equal(monthsLabel(['2026-08']), 'août');
  const unplaced = row({ imputation_owner: imp({ surplus_to_next: 100, surplus_to: [{ period: null, amount: 100 }] }) });
  assert.equal(surplusNote(unplaced, 'owner').text, '→ crédit');
});

test('trop-perçu : plusieurs sources d’avance se disent « antérieures »', () => {
  const mixed = row({ imputation_owner: imp({ advance_applied: 616, advance_from: [{ period: '2026-07', amount: 0.01 }, { period: null, amount: 615.99 }] }) });
  assert.equal(advanceNote(mixed, 'owner').text, 'avances antérieures');
  assert.match(advanceNote(mixed, 'owner').title, /juillet 2026/);
  const credit = row({ imputation_owner: imp({ advance_applied: 300, advance_from: [{ period: null, amount: 300 }] }) });
  assert.equal(advanceNote(credit, 'owner').text, 'payé d’avance');
});

test('trop-perçu : la vision Globale additionne les deux entités par mois', () => {
  const november = row({
    imputation_owner: imp({ advance_applied: 231, paid_for_month: 231, advance_from: [{ period: '2026-10', amount: 231 }] }),
    imputation_optilex: imp({ advance_applied: 108, paid_for_month: 108, advance_from: [{ period: '2026-10', amount: 108 }] }),
  });
  assert.deepEqual(advanceLinks(november, 'global', 'from'), [{ month: '2026-10', amount: 339 }]);
  assert.equal(advanceLinks(november, 'owner', 'from')[0].amount, 231);
  assert.equal(scopedAdvance(november, 'global'), 339);
});

test('trop-perçu : une API sans le bloc imputation garde le reçu et le surplus du mois', () => {
  const old = row({ expected_owner: 231, received_owner: 462 });
  assert.equal(scopedPaidForMonth(old, 'owner'), 231);
  assert.equal(scopedAdvance(old, 'owner'), 0);
  assert.equal(surplusNote(old, 'owner').text, '→ mois suivant');
});

test('échéancier : un mois payé d’avance ne prétend pas avoir été prélevé', () => {
  const advance = { amount: 231, text: 'avance d’octobre' };
  const nov = installmentSubline({ month: '2026-11', status: 'paid', payDate: '2026-11-06', received: 0, advance });
  assert.match(nov, /Novembre 2026/);
  assert.match(nov, /avance d’octobre/);
  assert.ok(!nov.includes('Prélevée'));
  const oct = installmentSubline({ month: '2026-10', status: 'paid', payDate: '2026-10-22', received: 462, surplus: { amount: 231, text: '→ nov.' } });
  assert.match(oct, /Prélevée le 22 octobre 2026/);
  assert.match(oct, /\+231,00 € → nov\./);
});

test('la recherche trouve un client par son numéro WhatsApp, sous toutes ses formes', async () => {
  const { matchesClientSearch, normalizeSearch } = await import('./constants.js');
  const client = { numero_client: 'n°90', societe: 'Société Exemple', contact_phones: ['0600000001'], contact_whatsapp: ['+33 6 00 00 00 02'] };
  for (const q of ['06 00 00 00 02', '+33 6 00 00 00 02', '0600000002']) {
    assert.equal(matchesClientSearch({ client }, normalizeSearch(q)), true, q);
  }
  assert.equal(matchesClientSearch({ client: { societe: 'Autre', contact_whatsapp: [] } }, normalizeSearch('0600000002')), false);
});

import { LIQUIDATION_CLAIMS, liquidationClaimOf } from './constants.js';

test('liquidation : créance non déclarée par défaut, déclarée en vert, non déclarée en rouge', () => {
  assert.deepEqual(LIQUIDATION_CLAIMS.map((c) => c.label),
    ['Créance non déclarée', 'Créance déclarée', 'Créance perdue', 'Liquidation clôturée']);
  assert.equal(liquidationClaimOf({}).key, 'non_declaree');
  assert.equal(liquidationClaimOf(null).tone, 'danger');
  assert.equal(liquidationClaimOf({ liquidation_claim: 'declaree' }).tone, 'success');
  assert.equal(liquidationClaimOf({ liquidation_claim: 'perdue' }).tone, null);
  assert.equal(liquidationClaimOf({ liquidation_claim: 'inconnu' }).key, 'non_declaree');
});
