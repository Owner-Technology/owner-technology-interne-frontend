import test from 'node:test';
import assert from 'node:assert/strict';
import { deckPayload, isAttended, needsDeckDate, qualityPayload } from './deckPayload.js';

test('absent : il faut choisir de relancer ou non ; le choix part dans la qualification', () => {
  assert.equal(deckPayload('r1', { choice: 'no_show' }), null);
  assert.deepEqual(deckPayload('r1', { choice: 'no_show', relance: 'relance' }), { result: 'no_show', attended: false, date: '', relance: true });
  assert.deepEqual(deckPayload('r2', { choice: 'no_show', relance: 'silence' }), { result: 'no_show', attended: false, date: '', relance: false });
});

test('reporté : nouvelle date maintenant, ou à reporter sans date', () => {
  assert.equal(deckPayload('r1', { choice: 'rescheduled' }), null);
  assert.equal(deckPayload('r1', { choice: 'rescheduled', when: 'date' }), null);
  assert.deepEqual(deckPayload('r1', { choice: 'rescheduled', when: 'date', date: '2026-10-21T14:30' }), { result: 'rescheduled', attended: false, date: '2026-10-21T14:30' });
  assert.deepEqual(deckPayload('r1', { choice: 'rescheduled', when: 'later' }), { result: 'to_reschedule', attended: false, date: '' });
  assert.deepEqual(deckPayload('r2', { choice: 'reporte', when: 'later' }), { result: 'a_reporter', attended: false, date: '' });
  assert.equal(needsDeckDate('r2', { choice: 'reporte', when: 'date' }), true);
  assert.equal(needsDeckDate('r2', { choice: 'reporte', when: 'later' }), false);
});

test('les autres choix ne changent pas', () => {
  assert.deepEqual(deckPayload('r1', { choice: 'done', next: 'later' }), { result: 'done', attended: true, date: '', followUp: 'later' });
  assert.equal(deckPayload('r1', { choice: 'done', next: 'r2_set' }), null);
  assert.equal(needsDeckDate('r1', { choice: 'done', next: 'r2_set' }), true);
  assert.deepEqual(deckPayload('r1', { choice: 'cancelled' }), { result: 'cancelled', attended: false, date: '' });
  assert.deepEqual(deckPayload('r2', { choice: 'present', result: 'reflexion' }), { result: 'reflexion', attended: true, date: '' });
  assert.deepEqual(deckPayload('r2', { choice: 'annule' }), { result: 'annule', attended: false, date: '' });
});

test('client présent : closable ou non, et pourquoi, obligatoires', () => {
  const at = '2026-12-02T14:30';
  assert.equal(isAttended('r1', { choice: 'done' }), true);
  assert.equal(isAttended('r2', { choice: 'present' }), true);
  assert.equal(isAttended('r1', { choice: 'no_show' }), false);
  assert.equal(qualityPayload('r1', at, { choice: 'done' }), null);
  assert.equal(qualityPayload('r1', at, { choice: 'done', closable: 'no', why: ' ok ' }), null);
  assert.deepEqual(qualityPayload('r1', at, { choice: 'done', closable: 'no', why: '  Pas de   trésorerie ' }),
    { stage: 'r1', rdv_at: at, closable: false, reason: 'Pas de trésorerie' });
  assert.deepEqual(qualityPayload('r3', `${at}:00`, { choice: 'present', closable: 'yes', why: 'Budget prêt' }),
    { stage: 'r3', rdv_at: at, closable: true, reason: 'Budget prêt' });
  assert.equal(qualityPayload('r2', at, { choice: 'annule', closable: 'yes', why: 'Budget prêt' }), null);
});
