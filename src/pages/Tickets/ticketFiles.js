// Pièces jointes des tickets (dev 08/12/2026) : captures, PDF et vidéos courtes, 20 Mo au plus. Envoi en multipart (champ
// `file`), téléchargement avec le jeton puis en blob ; pour l'invité, les mêmes routes sous /public/follow/{jeton}.
import apiClient from '../../services/apiClient';

const API = '/api/v1/tickets';
export const TICKET_FILE_ACCEPT = 'image/*,.pdf,video/mp4,video/quicktime,video/webm';
export const TICKET_FILE_HINT = 'capture, PDF ou vidéo courte · 20 Mo au plus';
const MAX_FILES = 10;
const MAX_BYTES = 20 * 1024 * 1024;

export const isImage = (file) => /^image\//.test(file?.mime_type || file?.type || '') || /\.(png|jpe?g|gif|webp|heic)$/i.test(file?.file_name || file?.name || '');
const allowed = (file) => /^(image\/|video\/)/.test(file.type || '') || file.type === 'application/pdf' || /\.(pdf|png|jpe?g|gif|webp|heic|mp4|mov|webm)$/i.test(file.name || '');

// Fichiers choisis ou déposés : dix au plus, 20 Mo chacun, images, PDF ou vidéos. Rend [fichiers gardés, refus éventuel].
export function pickTicketFiles(current, incoming) {
  const list = [...current];
  let refused = '';
  for (const file of Array.from(incoming || [])) {
    if (list.length >= MAX_FILES) { refused = `${MAX_FILES} pièces jointes au plus.`; break; }
    if (!allowed(file)) { refused = `« ${file.name} » : une capture, un PDF ou une vidéo.`; continue; }
    if (file.size > MAX_BYTES) { refused = `« ${file.name} » dépasse 20 Mo.`; continue; }
    list.push({ key: `${file.name}-${file.size}-${file.lastModified}-${list.length}`, file, thumb: isImage({ type: file.type, name: file.name }) ? URL.createObjectURL(file) : null });
  }
  return [list, refused];
}

export const sizeLabel = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} Ko`;
  return `${(n / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
};

async function failure(response) {
  const data = await response.json().catch(() => ({}));
  const detail = data?.detail;
  const err = new Error(typeof detail === 'string' ? detail : detail?.message || 'Envoi du fichier impossible.');
  err.status = response.status;
  err.data = data;
  return err;
}

// Connecté : jeton du compte (et son renouvellement) par apiClient.
export const ticketFiles = {
  async upload(number, file) {
    const form = new FormData();
    form.append('file', file);
    const response = await apiClient._authenticatedFetch(`${apiClient.baseUrl}${API}/${number}/files`, { method: 'POST', body: form });
    if (!response.ok) throw await failure(response);
    return response.json();
  },
  async blob(number, id) {
    const response = await apiClient._authenticatedFetch(`${apiClient.baseUrl}${API}/${number}/files/${id}`, { method: 'GET' });
    if (!response.ok) throw await failure(response);
    return response.blob();
  },
};

// Ouvre ou enregistre un fichier reçu en blob.
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name || 'fichier'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
