import test from 'node:test';
import assert from 'node:assert/strict';
import { avatarTone, conversationTitle, dayLabel, groupByDay, initials, listTime, messageText, phoneLabel, replyWindow } from './whatsappChat.js';

const NOW = new Date('2026-12-03T10:00:00Z');   // 11 h à Paris

test('le titre est la société, sinon le nom WhatsApp, sinon le numéro lisible', () => {
  assert.equal(conversationTitle({ client: { societe: 'Société Exemple' }, contact_name: 'Jean', wa_phone: '33600000001' }), 'Société Exemple');
  assert.equal(conversationTitle({ client: null, contact_name: 'Jean', wa_phone: '33600000001' }), 'Jean');
  assert.equal(conversationTitle({ wa_phone: '33600000001' }), '+33 6 00 00 00 01');
  assert.equal(phoneLabel('590690123456'), '+590690123456');
});

test('une pièce sans texte se lit par son type, une légende la suit', () => {
  assert.equal(messageText({ kind: 'text', body: 'Bonjour' }), 'Bonjour');
  assert.equal(messageText({ kind: 'image', body: null }), 'Photo');
  assert.equal(messageText({ kind: 'document', body: 'facture.pdf' }), 'Document · facture.pdf');
  assert.equal(messageText({ kind: 'inconnu' }), 'Message non pris en charge');
});

test('l’heure de la liste suit les jours de Paris', () => {
  assert.equal(listTime('2026-12-03T08:05:00Z', NOW), '09:05');
  assert.equal(listTime('2026-12-02T22:30:00Z', NOW), 'Hier');           // 23 h 30 le 2 à Paris : la veille
  assert.equal(listTime('2026-12-02T23:30:00Z', NOW), '00:30');          // 0 h 30 le 3 à Paris : aujourd'hui
  assert.equal(listTime('2026-12-01T12:00:00Z', NOW), 'mardi');
  assert.equal(listTime('2026-11-20T12:00:00Z', NOW), '20/11/26');
  assert.equal(dayLabel('2026-12-03T06:00:00Z', NOW), 'Aujourd’hui');
  assert.equal(dayLabel('2026-12-02T06:00:00Z', NOW), 'Hier');
});

test('les messages se rangent par jour de Paris', () => {
  const groups = groupByDay([
    { id: 1, created_at: '2026-12-02T22:30:00Z' },
    { id: 2, created_at: '2026-12-02T23:30:00Z' },
    { id: 3, created_at: '2026-12-03T09:00:00Z' },
  ]);
  assert.deepEqual(groups.map((g) => g.messages.map((m) => m.id)), [[1], [2, 3]]);
});

test('la fenêtre de réponse est ouverte 24 h après le dernier message du client', () => {
  assert.deepEqual(replyWindow('2026-12-03T12:30:00Z', NOW), { open: true, label: '2 h 30' });
  assert.deepEqual(replyWindow('2026-12-03T10:20:00Z', NOW), { open: true, label: '20 min' });
  assert.equal(replyWindow('2026-12-03T09:59:00Z', NOW).open, false);
  assert.equal(replyWindow(null, NOW).open, false);
});

test('le rond d’une discussion : deux initiales et une teinte stable', () => {
  assert.equal(initials('Transport Poclet & Neskovic'), 'TP');
  assert.equal(initials("FitCaen'p"), 'FI');
  assert.equal(initials('+33 6 00 00 00 01'), '#');
  assert.equal(initials(''), '?');
  assert.deepEqual(avatarTone('Venus'), avatarTone('Venus'));
});
