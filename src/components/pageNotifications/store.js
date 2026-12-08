// Données des notifications d'une page. La liste et les compteurs viennent du moteur de la plateforme
// (useGlobalNotifications : une relecture de 30 s, onglet visible) : aucune seconde boucle ici. Un complément n'est
// demandé que s'il manque : la liste de la page à l'ouverture de son panneau, ou toutes les non lues quand la liste du
// menu n'en contient qu'une partie et que le serveur ne sait pas les compter par page. Rien ne passe d'un compte à l'autre.
import { useSyncExternalStore } from 'react';
import apiClient from '../../services/apiClient.js';
import { markNotificationsRead, peekNotifications, watchNotifications } from '../shared/Sidebar/useGlobalNotifications.js';
import { idsOf, isComplete, pageView } from './pageNotifications.js';

const API = '/api/v1/notifications/global';
const MAX = 500;              // plafond du serveur
const STALE_MS = 5 * 60000;   // au-delà, la liste complète des non lues est redemandée

const blank = (owner) => ({ owner, engine: null, all: null, unread: {}, history: {}, read: new Map(), failed: {},
  open: new Set(), pending: new Set() });
let state = blank(null);
let views = {};
let unwatch = null;
const listeners = new Set();

// Autre compte dans le même onglet : rien de la personne précédente ne reste.
function checkOwner() {
  const id = apiClient.getUser()?.id ?? null;
  if (id === state.owner) return;
  state = blank(id);
  views = {};
}
function emit() {
  views = {};
  listeners.forEach((f) => f());
}
function view(page) {
  checkOwner();
  views[page] ||= {
    ...pageView(page, { role: apiClient.getUser()?.role, engine: state.engine, all: state.all, unread: state.unread[page],
      history: state.history[page], read: state.read }),
    loading: state.pending.has(`unread:${page}`) || state.pending.has(`history:${page}`),
    failed: !!(state.failed[`unread:${page}`] || state.failed[`history:${page}`]),
  };
  return views[page];
}

// Une demande par clé à la fois ; la réponse destinée à un autre compte est jetée.
function request(key, query, keep) {
  const mine = state;
  if (mine.pending.has(key)) return;
  mine.pending.add(key);
  apiClient.get(`${API}?${query}`)
    .then((data) => {
      if (mine !== state || !Array.isArray(data?.notifications)) return;
      mine.failed[key] = false;
      keep(data);
    })
    .catch(() => { mine.failed[key] = true; })
    .finally(() => { mine.pending.delete(key); if (mine === state) emit(); });
}
function fetchAll(engine) {
  request('all', `limit=${MAX}&unread_only=true`, (data) => {
    state.all = { list: data.notifications, at: Date.now(), newest: engine.items[0]?.id ?? null, total: engine.unreadCount };
  });
}
// `page` : le serveur qui la connaît ne renvoie que celles de la page ; sinon il l'ignore et le tri se fait ici.
function fetchPage(page) {
  if (!isComplete(state.engine)) {
    request(`unread:${page}`, `limit=${MAX}&unread_only=true&page=${page}`, (data) => {
      state.unread[page] = { list: data.notifications, at: Date.now() };
    });
  }
  const limit = state.engine?.byPage ? 200 : MAX;
  request(`history:${page}`, `limit=${limit}&page=${page}`, (data) => {
    state.history[page] = { list: data.notifications, limit };
  });
  emit();
}

function onEngine(next) {
  checkOwner();
  if (!next || next.owner !== state.owner) return;
  const before = state.engine;
  state.engine = next;
  const newest = next.items[0]?.id ?? null;
  if (isComplete(next)) {
    state.all = null;
    state.unread = {};
  } else if (!next.byPage) {
    const kept = state.all;
    if (!kept || kept.newest !== newest || next.unreadCount > kept.total || Date.now() - kept.at > STALE_MS) fetchAll(next);
  }
  // Panneau ouvert : sa liste suit ce qui arrive.
  if (before && (next.unreadCount > before.unreadCount || (before.items[0]?.id ?? null) !== newest)) state.open.forEach(fetchPage);
  emit();
}

function subscribe(listener) {
  checkOwner();
  listeners.add(listener);
  if (!unwatch) {
    unwatch = watchNotifications(onEngine);
    onEngine(peekNotifications());
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size || !unwatch) return;
    unwatch();
    unwatch = null;
  };
}

export function openPage(page) {
  checkOwner();
  state.open.add(page);
  fetchPage(page);
}
export function closePage(page) {
  state.open.delete(page);
}
export const retryPage = (page) => fetchPage(page);

// Lue seulement quand le serveur l'a enregistrée : rien n'est coché d'avance.
export async function markPageRead(page, notification) {
  checkOwner();
  const mine = state;
  const ids = idsOf(notification);
  const ok = await markNotificationsRead(ids);
  if (ok && mine === state) {
    const at = Date.now();
    ids.forEach((id, i) => state.read.set(id, { at, page, primary: i === 0 }));
    emit();
  }
  return ok;
}

const noSubscription = () => () => {};
export const usePageNotifications = (page) => useSyncExternalStore(subscribe, () => view(page));
// Non lues d'une page (`null` : pas encore connu) ; `page` vide : aucun abonnement.
export const usePageUnread = (page) => useSyncExternalStore(page ? subscribe : noSubscription, () => (page ? view(page).count : null));
