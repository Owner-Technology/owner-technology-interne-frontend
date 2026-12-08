// Appels de l'espace invité des tickets (V6, 08/12/2026) : sans connexion, donc sans apiClient (qui renverrait vers la page
// de connexion sur un 401). Le jeton de l'invité est dans l'adresse ; aucun en-tête Referer n'est envoyé.
import apiClient from '../../services/apiClient';

const enc = (value) => encodeURIComponent(String(value ?? ''));
const base = (token) => `${apiClient.baseUrl}/api/v1/tickets/public/space/${enc(token)}`;

async function read(res, fallback) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail;
    const err = new Error(typeof detail === 'string' ? detail : detail?.message || fallback);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function call(token, path = '', { method = 'GET', body } = {}) {
  const res = await fetch(`${base(token)}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  return read(res, 'Erreur');
}

export const guestSpace = {
  load: (token) => call(token),
  create: (token, payload) => call(token, '/tickets', { method: 'POST', body: payload }),
  ticket: (token, n) => call(token, `/tickets/${enc(n)}`),
  reply: (token, n, body) => call(token, `/tickets/${enc(n)}/messages`, { method: 'POST', body: { body } }),
  async upload(token, n, file) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${base(token)}/tickets/${enc(n)}/files`, { method: 'POST', body: form, referrerPolicy: 'no-referrer' });
    return read(res, 'Envoi du fichier impossible.');
  },
  async blob(token, n, id) {
    const res = await fetch(`${base(token)}/tickets/${enc(n)}/files/${enc(id)}`, { referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!res.ok) throw new Error('Fichier indisponible.');
    return res.blob();
  },
};
