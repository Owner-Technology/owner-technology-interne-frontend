import test from 'node:test';
import assert from 'node:assert/strict';
import { signatureDraftOf, signatureProblem } from './emailSignature.js';

test('une signature sans titre s’enregistre ; le nom et l’e-mail sont requis, le téléphone est contrôlé', () => {
  const form = signatureDraftOf({ full_name: 'Sam Exemple', title: null, phone: null, email: 'sam@example.test' });
  assert.deepEqual(form, { full_name: 'Sam Exemple', title: '', phone: '', email: 'sam@example.test' });
  assert.equal(signatureProblem(form), null);
  assert.equal(signatureProblem({ ...form, phone: '06 12 34 56 78' }), null);
  assert.equal(signatureProblem({ ...form, phone: 'appelez-moi' }), 'Le téléphone ne doit contenir que des chiffres.');
  assert.equal(signatureProblem({ ...form, full_name: ' ' }), 'Indiquez votre prénom et votre nom.');
  assert.equal(signatureProblem({ ...form, email: 'sam' }), 'Indiquez une adresse e-mail valide.');
});
