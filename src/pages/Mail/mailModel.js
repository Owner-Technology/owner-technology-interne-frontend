// Boîte mail dans le CRM (dev 08/12/2026, CSM d'abord) : appels au serveur et mise en forme. Le serveur décide qui a une
// boîte et laquelle (sa propre adresse, jamais un paramètre) : le front n'envoie aucune adresse de boîte.
import apiClient from '../../services/apiClient';
import { clientNumber } from '../../utils/clientNumber.js';

export const MAIL_API = '/api/v1/mailbox';

// Une seule question au serveur par compte et par onglet : le menu la pose sur chaque page. Un autre compte connecté dans
// le même onglet repose la question.
let access = { user: null, answer: null };
export function mailboxAccess() {
  const user = apiClient.getUser()?.id || null;
  if (!user) return Promise.resolve(false);
  if (access.user !== user || !access.answer) {
    const answer = apiClient.get(`${MAIL_API}/me`).then((r) => !!r?.enabled)
      .catch(() => { if (access.answer === answer) access = { user: null, answer: null }; return false; });
    access = { user, answer };
  }
  return access.answer;
}

export const mailApi = {
  list: (box, q, page) => apiClient.get(`${MAIL_API}/messages?${new URLSearchParams({ box, q: q || '', page: page || '' })}`),
  read: (id, images) => apiClient.get(`${MAIL_API}/messages/${encodeURIComponent(id)}${images ? '?images=1' : ''}`),
  act: (id, action) => apiClient.post(`${MAIL_API}/messages/${encodeURIComponent(id)}/${action}`, {}),
  reply: (id, body, replyAll) => apiClient.post(`${MAIL_API}/messages/${encodeURIComponent(id)}/reply`, { body, reply_all: !!replyAll }),
  // Partage en commentaire « Interne » d'un client : le serveur relit le mail dans la boîte, rien du mail ne part d'ici.
  share: (id, payload) => apiClient.post(`${MAIL_API}/messages/${encodeURIComponent(id)}/share`, payload),
  clients: (q) => apiClient.get(`${MAIL_API}/clients?${new URLSearchParams({ q })}`),
  // Pièce jointe : toujours téléchargée, jamais ouverte dans le CRM.
  async download(id, file) {
    const res = await apiClient._authenticatedFetch(
      `${apiClient.baseUrl}${MAIL_API}/messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(file.id)}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Téléchargement impossible. Réessayez.');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = file.name || 'piece-jointe'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

// Message lisible pour chaque refus du serveur ; 403 = boîte non ouverte pour ce compte.
export function mailError(err) {
  if (err?.status === 403) return { text: 'Votre boîte n’est pas ouverte dans le CRM.', retry: false };
  if (err?.status === 503) return { text: 'La boîte ne répond pas pour le moment.', retry: true };
  if (err?.status === 404) return { text: 'Ce mail n’existe plus dans la boîte.', retry: false };
  return { text: err?.status === 422 && err.message ? err.message : 'Le chargement n’a pas abouti.', retry: true };
}

const TZ = 'Europe/Paris';
const dayKey = (d) => d.toLocaleDateString('fr-FR', { timeZone: TZ });
// Heure du jour, sinon jour et mois, sinon la date complète.
export function mailTime(ms) {
  if (!ms) return '';
  const d = new Date(ms), now = new Date();
  if (dayKey(d) === dayKey(now)) return d.toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const sameYear = d.toLocaleDateString('fr-FR', { timeZone: TZ, year: 'numeric' }) === now.toLocaleDateString('fr-FR', { timeZone: TZ, year: 'numeric' });
  return d.toLocaleDateString('fr-FR', sameYear ? { timeZone: TZ, day: 'numeric', month: 'short' } : { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit' });
}
export const mailFullTime = (ms) => (ms ? new Date(ms).toLocaleString('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '');

export const personLabel = (p) => (p?.name || p?.email || '').trim();
// « n°409 » ou « 409 » selon la fiche : un seul « n° » à l'écran.
export const clientLabel = (numero) => `Client ${clientNumber(numero)}`;
export const clientPath = (numero) => `/ceo/optilex-board?client=${encodeURIComponent(numero)}`;

export function sizeLabel(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

// Document de l'iframe : HTML déjà nettoyé par le serveur, enfermé une seconde fois. Aucun script (CSP + sandbox sans
// allow-scripts), images distantes seulement sur demande, liens dans un nouvel onglet sans référent.
export function mailDocument(html, images, framed = false) {
  const img = images ? 'data: cid: https: http:' : 'data: cid:';
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'; font-src data:">
<meta name="referrer" content="no-referrer"><base target="_blank">
<style>html,body{margin:0;padding:0;background:#fff;color:#282826;font:13.5px/1.55 Inter,-apple-system,BlinkMacSystemFont,system-ui,sans-serif;overflow-wrap:anywhere}
body{padding:${framed ? '16px 18px' : '2px 0 8px'}}img{max-width:100%;height:auto}img:not([src]){display:none}table{max-width:100%}a{color:#1b6fd0}pre{white-space:pre-wrap}
blockquote{margin:8px 0;padding-left:12px;border-left:2px solid #eceae8;color:#5a5855}</style></head><body>${html || ''}</body></html>`;
}
