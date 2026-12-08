// Appels des pages publiques des tickets (invitation, suivi d'un invité) : sans connexion, donc sans apiClient (qui
// renverrait vers la page de connexion sur un 401). Même adresse d'API que le reste du CRM.
import apiClient from '../../services/apiClient';

async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${apiClient.baseUrl}/api/v1/tickets/public${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(typeof data?.detail === 'string' ? data.detail : data?.detail?.message || 'Erreur');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const code = (value) => encodeURIComponent(String(value || ''));
export const publicTickets = {
  invite: (invite) => call(`/invite/${code(invite)}`),
  submit: (invite, payload) => call(`/invite/${code(invite)}`, { method: 'POST', body: payload }),
  follow: (token) => call(`/follow/${code(token)}`),
  reply: (token, body) => call(`/follow/${code(token)}/messages`, { method: 'POST', body: { body } }),
  async upload(token, file) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${apiClient.baseUrl}/api/v1/tickets/public/follow/${code(token)}/files`, { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(typeof data?.detail === 'string' ? data.detail : data?.detail?.message || 'Envoi du fichier impossible.');
      err.status = res.status;
      throw err;
    }
    return data;
  },
  async blob(token, id) {
    const res = await fetch(`${apiClient.baseUrl}/api/v1/tickets/public/follow/${code(token)}/files/${encodeURIComponent(String(id))}`);
    if (!res.ok) throw new Error('Fichier indisponible.');
    return res.blob();
  },
};
