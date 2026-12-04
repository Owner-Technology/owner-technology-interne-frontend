// Signature d'e-mail des Paramètres du sales (dev 04/12/2026) : ce qui manque pour l'enregistrer.
// Titre facultatif (« sales » est mal vu des prospects) ; mêmes règles que le serveur (email_signatures.clean_signature).
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
const PHONE_RE = /^[0-9+() .-]{6,24}$/;

export function signatureProblem(form) {
  if ((form.full_name || '').trim().length < 2) return 'Indiquez votre prénom et votre nom.';
  if (!EMAIL_RE.test((form.email || '').trim())) return 'Indiquez une adresse e-mail valide.';
  const phone = (form.phone || '').trim();
  if (phone && !PHONE_RE.test(phone)) return 'Le téléphone ne doit contenir que des chiffres.';
  return null;
}

export function signatureDraftOf(sig) {
  return { full_name: sig?.full_name || '', title: sig?.title || '', phone: sig?.phone || '', email: sig?.email || '' };
}
