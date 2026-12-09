// Contacts partagés entre le board Owner/Opti'Lex et la page Finance
// (table client_contact, servie par le board dans `row.shared_contacts`).
// Ce que la finance ajoute (email, téléphone, numéro WhatsApp) doit se voir sur la fiche.

// Liste de `row.shared_contacts` où se range chaque type (le numéro WhatsApp à part depuis le 17/11/2026 :
// jamais un téléphone du board, jamais primaire).
const BUCKETS = { email: 'emails', phone: 'phones', whatsapp: 'whatsapp' };
export const sharedOf = (contacts, kind) => contacts?.[BUCKETS[kind]] || [];
const isNumber = (kind) => kind === 'phone' || kind === 'whatsapp';

// Numéro comparable : chiffres seuls, indicatif français ramené à 0.
export function phoneKey(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0033')) return `0${digits.slice(4)}`;
  if (digits.startsWith('33') && digits.length === 11) return `0${digits.slice(2)}`;
  return digits;
}

// Emails ajoutés côté finance, pour le menu de l'email (étiquette « Finance »).
export function sharedEmailOptions(row) {
  const emails = row?.shared_contacts?.emails || [];
  return emails
    .filter((e) => e?.value)
    .map((e) => ({ email: String(e.value).trim(), source: e.label ? `Finance · ${e.label}` : 'Finance' }));
}

// Adresses d'envoi connues d'un client (menu de l'e-mail de la fiche et fenêtre « Faire l'onboarding ») : celle d'Owner,
// celles d'Opti'Lex (client et dirigeants, par SIREN), l'historique, celles de la finance, puis celles ajoutées à la
// main (`extra`). Sans doublon, dans cet ordre.
export function emailChoices(row, extra = []) {
  const seen = new Set();
  const list = [];
  const add = (email, source) => {
    const e = String(email || '').trim();
    if (!e || seen.has(e.toLowerCase())) return;
    seen.add(e.toLowerCase());
    list.push({ email: e, source });
  };
  add(row?.email, 'Owner');
  const optilex = Array.isArray(row?.email_optilex_options) && row.email_optilex_options.length
    ? row.email_optilex_options
    : (row?.email_optilex ? [{ email: row.email_optilex, label: '' }] : []);
  for (const o of optilex) if (o?.email) add(o.email, o.label ? `Opti'Lex · ${o.label}` : "Opti'Lex");
  for (const h of (Array.isArray(row?.email_history) ? row.email_history : [])) if (h?.email) add(h.email, h.source === 'optilex' ? "Opti'Lex" : 'Owner');
  for (const o of sharedEmailOptions(row)) add(o.email, o.source);
  for (const e of extra) add(e, 'Owner');
  return list;
}

// Rang des contacts (dev 29/10/2026 : « primaire, secondaire, etc., pas pro / perso ») : le contact principal
// (client_contact.is_primary) d'abord, puis les autres dans leur ordre ; sans principal désigné, la valeur du board
// est la primaire. Libellés : Primaire, Secondaire, Tertiaire, puis 4e, 5e…
const RANKS = ['Primaire', 'Secondaire', 'Tertiaire'];
export const rankLabel = (i) => RANKS[i] || `${i + 1}e`;
const keyOf = (kind, value) => (isNumber(kind) ? phoneKey(value) : String(value || '').trim().toLowerCase());

// Tous les e-mails ou téléphones du client, sans doublon : la valeur du board (chaque numéro d'un champ
// « +33… - 06… » compte), puis les contacts partagés avec la finance. Chacun porte son rang.
export function contactEntries(kind, boardValue, shared = []) {
  const out = [];
  const seen = new Map();
  const push = (value, contact) => {
    const v = String(value || '').trim();
    const k = keyOf(kind, v);
    if (!v || (isNumber(kind) ? k.length < 8 : !k)) return;
    const prev = seen.get(k);
    if (prev) {
      if (contact && !prev.id) Object.assign(prev, { id: contact.id, primary: !!contact.is_primary });
      return;
    }
    const entry = { value: v, id: contact?.id ?? null, primary: !!contact?.is_primary, fromBoard: !contact };
    seen.set(k, entry);
    out.push(entry);
  };
  const boardParts = kind === 'phone' ? String(boardValue || '').split(/\s[-–]\s|[,;/|·]/) : [boardValue];
  for (const part of boardParts) push(part, null);
  for (const c of shared) push(c?.value, c);
  const hasPrimary = out.some((e) => e.primary);
  const ordered = hasPrimary ? [...out.filter((e) => e.primary), ...out.filter((e) => !e.primary)] : out;
  return ordered.map((e, i) => ({ ...e, primary: i === 0, rank: rankLabel(i) }));
}
