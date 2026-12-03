import test from 'node:test';
import assert from 'node:assert/strict';
import { SALES_HUB_LINKS, SALES_PAGE_ROLES, TEAM_PAGE_ROLES, canOpenSalesPage, hubTabs, mountedSalesPages, salesPageForPath, visibleHubLinks } from './salesHubLinks.js';

const ids = (role) => visibleHubLinks(role).map((l) => l.id);
const AGENDA = 'acquisition_agenda';
const REC = 'sales_recordings';

test('les deux accès pointent vers les routes existantes', () => {
  assert.deepEqual(SALES_HUB_LINKS.map((l) => [l.id, l.to]), [[AGENDA, '/ceo/agenda'], [REC, '/ceo/sales-recordings']]);
});

test('mêmes droits que l’ancien menu de gauche : agenda et enregistrements pour la direction', () => {
  for (const role of ['ceo', 'admin', 'acquisition_director', 'head_of_acquisition', 'hr']) {
    assert.deepEqual(ids(role), [AGENDA, REC], role);
  }
});

test('enregistrements seuls pour la tête des sales (pas d’agenda)', () => {
  assert.deepEqual(ids('head_of_sales_manager'), [REC]);
  assert.deepEqual(ids('head_of_sales'), [REC]);
});

test('aucun accès pour les autres rôles ni sans rôle', () => {
  for (const role of ['sales', 'setter', 'finance_director', 'marketing', 'customer_success_manager', undefined, null, '']) {
    assert.deepEqual(ids(role), [], String(role));
  }
});

const tabs = (role) => hubTabs(role).map((t) => t.id);
const TEAM = 'sales_team';

test('barre de navigation : Équipe, Enregistrement, Agenda dans cet ordre, vers les routes existantes', () => {
  assert.deepEqual(hubTabs('ceo').map((t) => [t.id, t.to]), [[TEAM, '/ceo/sales-team'], [REC, '/ceo/sales-recordings'], [AGENDA, '/ceo/agenda']]);
  for (const role of ['admin', 'acquisition_director', 'head_of_acquisition', 'hr']) assert.deepEqual(tabs(role), [TEAM, REC, AGENDA], role);
});

test('barre de navigation : pas d’onglet vers une page que le rôle ne peut pas ouvrir', () => {
  // La tête des sales ouvre les enregistrements mais pas la page Équipe : un seul onglet, donc pas de barre (SalesNav n’affiche rien sous deux onglets).
  assert.deepEqual(tabs('head_of_sales_manager'), [REC]);
  assert.deepEqual(tabs('head_of_sales'), [REC]);
  // La direction financière ouvre la page Équipe mais ni l’agenda ni les enregistrements : un seul onglet.
  assert.deepEqual(tabs('finance_director'), [TEAM]);
  for (const role of ['sales', 'setter', 'marketing', 'customer_success_manager', undefined, null, '']) assert.deepEqual(tabs(role), [], String(role));
});

test('l’onglet Équipe suit la garde de la page Équipe', () => {
  assert.deepEqual([...TEAM_PAGE_ROLES].sort(), ['acquisition_director', 'admin', 'ceo', 'finance_director', 'head_of_acquisition', 'hr']);
});

test('droits d’ouverture de chaque page : ceux que chacune avait', () => {
  const who = (id) => [...SALES_PAGE_ROLES[id]].sort();
  assert.deepEqual(who(REC), ['acquisition_director', 'admin', 'ceo', 'head_of_acquisition', 'head_of_sales', 'head_of_sales_manager', 'hr']);
  assert.deepEqual(who(AGENDA), ['acquisition_director', 'admin', 'ceo', 'head_of_acquisition', 'hr']);
  assert.equal(canOpenSalesPage(TEAM, 'finance_director'), true);
  assert.equal(canOpenSalesPage(REC, 'finance_director'), false);
  assert.equal(canOpenSalesPage('autre', 'admin'), false);
  assert.equal(canOpenSalesPage(TEAM, undefined), false);
});

test('la page suit l’adresse, sans tenir compte de la casse ni de la barre finale', () => {
  assert.equal(salesPageForPath('/ceo/sales-team'), TEAM);
  assert.equal(salesPageForPath('/ceo/sales-recordings/'), REC);
  assert.equal(salesPageForPath('/CEO/Agenda'), AGENDA);
  assert.equal(salesPageForPath('/ceo/autre'), TEAM);
});

test('onglets montés à l’arrivée : tout ce que le rôle peut ouvrir, et rien d’autre', () => {
  for (const page of [TEAM, REC, AGENDA]) assert.deepEqual(mountedSalesPages('ceo', page), [TEAM, REC, AGENDA], page);
  assert.deepEqual(mountedSalesPages('head_of_sales', REC), [REC]);
  assert.deepEqual(mountedSalesPages('finance_director', TEAM), [TEAM]);
  // Adresse tapée à la main sans le droit : la page n'est pas montée.
  assert.deepEqual(mountedSalesPages('finance_director', AGENDA), [TEAM]);
  assert.deepEqual(mountedSalesPages('sales', TEAM), []);
});
