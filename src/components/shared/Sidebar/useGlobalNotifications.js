// Notifications globales du CRM, pour le menu de gauche (dev 09/11/2026 : la navbar disparaît, ses notifications
// passent dans le menu). Même source et mêmes règles que la navbar : liste lue au montage puis toutes les 30 s,
// poussées en direct par le ws-relay (événement window `global_notification`, filtré par rôle), lecture d'une
// notification ou de toutes côté serveur.
// Gestion (dev 16/11/2026, la direction en a des centaines) : la liste s'allonge (« Voir plus »), l'onglet
// « Non lues » demande au serveur TOUTES les non lues, et on peut retirer des notifications de sa liste en masse.
// Sécurité (dev 22/11/2026, « que l'utilisateur se sente safe ») : retirer et « tout marquer comme lu » se défont pendant
// quelques secondes (« Annuler ») ; rien ne part au serveur avant. Un enregistrement refusé se dit, et la liste revient à
// l'état du serveur.
// Audit du 23/11/2026 : le geste en attente, ceux en route et le message vivent au niveau du module, partagés par les menus
// de chaque page (le menu remonte à chaque page) : changer de page ne coupe plus le délai, « Annuler » reste proposé, un
// refus arrivé après le changement de page se dit sur la nouvelle page, et une liste lue pendant l'envoi ne fait rien
// revenir. Fermer ou recharger l'onglet envoie le geste en attente (requête `keepalive`) au lieu de le perdre.
// « Tout marquer comme lu » ne couvre que les notifications reçues jusqu'au clic (borne `before`).
// Lues récemment (dev 07/12/2026 : « si je veux revoir mes messages, enfin les récents, je peux les voir ») : les dernières
// notifications lues, gardées au niveau du module comme les gestes. Une notification marquée lue y entre tout de suite,
// sans attendre le serveur ; « Annuler » ou un retrait l'en sort ; le serveur fait foi à chaque envoi terminé.
// Audit du 07/12/2026 (dev : « le système dur, le checking des notifications ») : un second clic sur un geste déjà parti
// ne refait rien (il envoyait le premier et remplaçait son « Annuler » par un autre qui ne défaisait rien) ; « Annuler »
// relit le serveur (il jetait une lecture en route sans la refaire) ; une arrivée poussée n'est plus effacée par une
// lecture partie avant elle (elle est remise en tête de la réponse) ; « Lues récemment » garde ce qu'on vient de lire face à un serveur qui ne date pas les
// lectures ; la longueur de liste suit d'une page à l'autre et s'arrête au plafond du serveur.
// Corbeille (dev 07/12/2026 : « une poubelle où on peut voir ce qu'on a mis dans la corbeille récemment, mais ça se
// supprime au bout de 4, 5 jours ») : une notification retirée y entre tout de suite ; le serveur la garde 5 jours.
// « Restaurer » la remet dans la liste, non lue (elle se retrouve dans « Non lues », l'onglet où la liste s'ouvre).
// Un serveur qui ne connaît pas la corbeille (404) : pas d'onglet, retirer marche comme avant.
import { useCallback, useEffect, useRef, useState } from "react";
import apiClient from "../../../services/apiClient";
import { applyGestures, byReading, covers, newestDate, timeOf } from "./notificationGestures.js";

const POLL_MS = 30000;
// Onglet choisi, gardé d'une page à l'autre (21/11/2026) : ouvrir une notification change de page sans fermer la liste.
let lastView = "unread";
// Ordre de « Toutes » (dev 07/12/2026) : « read » = dans l'ordre où la personne les a marquées lues (par défaut),
// « date » = par date d'arrivée. Une préférence de ce poste, gardée d'une visite à l'autre.
const SORT_KEY = "owner_notifications_sort";
let lastSort = (() => { try { return localStorage.getItem(SORT_KEY) === "date" ? "date" : "read"; } catch { return "read"; } })();
export const PAGE = 30;
const MAX = 500;           // plafond du serveur pour une liste (au-delà il refuse la demande)
// Longueur demandée (« Voir plus »), gardée comme l'onglet : la liste restée ouverte revient telle quelle sur la page suivante.
let lastLimit = PAGE;
export const UNDO_MS = 4500;
const RECENT = 8;          // combien de « lues récemment » on garde sous la main
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const byDate = (a, b) => String(b.created_at || "").localeCompare(String(a.created_at || ""));
// Dernière liste connue, gardée d'une page à l'autre (audit du 22/11/2026) : le menu remonte à chaque page et repart de
// là, au lieu d'une liste vide qui affichait « Tout est lu. » le temps du chargement.
const cache = { key: null, items: [], unread: 0, total: 0 };

// Lecteurs hors menu (notifications d'une page, 08/12/2026) : la même liste et les mêmes compteurs, sans seconde boucle
// de relecture. `owner` : le compte pour lequel la liste a été lue ; `byPage` : les non lues par page, si le serveur les
// compte.
const watchers = new Set();
let published = null;
export const peekNotifications = () => published;
export function watchNotifications(listener) {
  watchers.add(listener);
  return () => watchers.delete(listener);
}

// Gestes et message partagés par tous les menus de l'onglet.
// pending : le geste qu'« Annuler » peut encore défaire ; inflight : envoyés, pas encore enregistrés ; version : change à
// chaque envoi terminé (une lecture partie avant est relue) ; toast : { key, tone, text, entry?, undo? }.
// recent : les dernières lues, la plus récemment lue d'abord ; recentAt : dernière lecture du serveur.
// loaded : une liste du serveur a déjà été reçue dans cet onglet (l'île n'annonce une arrivée qu'après).
// trash : la corbeille, le dernier retrait d'abord ; trashKnown : le serveur a une corbeille.
const store = { pending: null, inflight: new Set(), version: 0, toast: null, toastTimer: null, recent: [], recentAt: 0, loaded: false,
  trash: [], trashAt: 0, trashKnown: true,
  owner: null, byPage: null, byPageAt: 0,
  listeners: new Set(), restorers: new Set(), reloaders: new Set() };
const emit = () => store.listeners.forEach((f) => f());
const gestures = () => [...store.inflight, ...(store.pending ? [store.pending] : [])];
// Déjà parti ou en attente pour cette notification : un second clic (double clic, carte encore là le temps de sa sortie)
// ne refait pas le geste.
const waitingOn = (kind, n) => gestures().some((g) => g.kind === kind && covers(g, n));
function setRecent(list) { store.recent = list.slice(0, RECENT); emit(); }
// « Annuler » : les lues récentes reviennent comme avant le geste (`before`), ce qui a été lu entre-temps reste devant.
const recentBack = (before, undone = () => false) => setRecent([...store.recent.filter((r) => !undone(r) && !before.some((b) => b.id === r.id)), ...before]);
const readAtOf = (n) => (n.read_at ? timeOf(n.read_at) : NaN);
async function loadRecent() {
  if (!apiClient.getToken()) return;
  const version = store.version;
  store.recentAt = Date.now();
  try {
    const data = await apiClient.get(`/api/v1/notifications/global?limit=${PAGE}&read_only=true`);
    if (!Array.isArray(data?.notifications) || version !== store.version) return;
    const waiting = gestures();
    // Un serveur qui ne connaît pas `read_only` renvoie toute la liste : on n'en garde que les lues. Les retraits en
    // attente s'appliquent ici aussi.
    const fromServer = applyGestures(waiting.filter((g) => g.kind === "remove"), data.notifications, 0, 0).list.filter((n) => n.read);
    const dated = fromServer.length > 0 && fromServer.every((n) => Number.isFinite(readAtOf(n)));
    if (dated) fromServer.sort((a, b) => readAtOf(b) - readAtOf(a));
    // Lues ici, pas encore enregistrées (« Annuler » encore possible, envoi en route) : elles restent en tête. Un serveur
    // qui ne date pas les lectures (`read_at` absent) ne sait pas dire laquelle vient d'être lue, et ne renvoie que les
    // plus récentes reçues : ce qu'on a lu ici reste alors en tête, enregistré ou non.
    const here = store.recent.filter((r) => r.justRead && (dated
      ? !fromServer.some((n) => n.id === r.id) && waiting.some((g) => g.kind === "read" && covers(g, r))
      : true));
    setRecent([...here, ...fromServer.filter((n) => !here.some((r) => r.id === n.id))]);
  } catch { /* réseau : la liste connue reste */ }
}
const TRASH = "/api/v1/notifications/global/trash";
function setTrash(list) { store.trash = list; emit(); }
async function loadTrash() {
  if (!apiClient.getToken() || !store.trashKnown) return;
  const version = store.version;
  store.trashAt = Date.now();
  try {
    const data = await apiClient.get(TRASH);
    if (!Array.isArray(data?.notifications) || version !== store.version) return;
    const waiting = gestures();
    // Retirées ici, pas encore enregistrées : elles restent en tête. Celles qu'on est en train de restaurer n'y sont plus.
    const coming = store.trash.filter((r) => r.justGone && !data.notifications.some((n) => n.id === r.id) && waiting.some((g) => g.kind === "remove" && covers(g, r)));
    setTrash([...coming, ...data.notifications.filter((n) => !waiting.some((g) => g.kind === "restore" && covers(g, n)))]);
  } catch (e) {
    if (e?.status === 404) { store.trashKnown = false; setTrash([]); }   // réseau : la corbeille connue reste
  }
}
function showToast(next) {
  clearTimeout(store.toastTimer);
  store.toast = next;
  if (next && !next.undo) store.toastTimer = setTimeout(() => { store.toast = null; emit(); }, 5000);
  emit();
}
// Requête qui survit à la fermeture de l'onglet ; le jeton est celui du moment du geste (une déconnexion l'efface).
function postKeepalive(entry) {
  const token = entry.token || apiClient.getToken();
  return fetch(`${apiClient.baseUrl}${entry.path}`, { method: "POST", keepalive: true,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(entry.body || {}) })
    .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res; });
}
function send(entry, { keepalive = false } = {}) {
  store.inflight.add(entry);
  const settle = (ok) => {
    store.inflight.delete(entry);
    store.version += 1;
    if (!ok) showToast({ key: Date.now(), tone: "error", text: entry.failText });
    // Lecture refusée : ce qu'on croyait lu sort des « lues récemment ».
    if (!ok && entry.kind === "read") store.recent = store.recent.filter((r) => !(r.justRead && covers(entry, r)));
    // Refus : la liste revient à ce que le serveur sait. Réussite : les lectures parties avant l'envoi sont relues.
    store.reloaders.forEach((reload) => reload());
    loadRecent();
    if (entry.kind !== "read") loadTrash();
    return ok;
  };
  // `done` : la fin de l'envoi, réussi (true) ou non (« Restaurer » attend que le retrait soit enregistré avant de le
  // défaire).
  entry.done = (keepalive ? postKeepalive(entry) : apiClient.post(entry.path, entry.body)).then(() => settle(true), () => settle(false));
  return entry.done;
}
// Lecture demandée par une page : le même envoi que la cloche (les listes sont relues ensuite), même pour une
// notification hors de la liste du menu. Résout `true` quand le serveur l'a enregistrée.
export function markNotificationsRead(ids) {
  const wanted = [...new Set(ids)];
  if (!wanted.length) return Promise.resolve(true);
  const running = [...store.inflight].find((g) => g.kind === "read" && g.ids !== "all" && wanted.every((id) => g.ids.includes(id)));
  if (running) return running.done;
  return send({ kind: "read", ids: wanted, at: new Date().toISOString(), path: "/api/v1/notifications/global/read",
    body: { ids: wanted }, failText: "La lecture n’a pas été enregistrée. La liste a été rechargée." });
}
function commitPending({ keepalive = false } = {}) {
  const p = store.pending;
  if (!p) return;
  clearTimeout(p.timer);
  store.pending = null;
  if (store.toast?.entry === p) { store.toast = null; emit(); }
  send(p, { keepalive });
}
function offerUndo(entry, text) {
  commitPending();   // un nouveau geste envoie le précédent
  entry.token = apiClient.getToken();
  store.pending = entry;
  entry.timer = setTimeout(() => { if (store.pending === entry) commitPending(); }, UNDO_MS);
  showToast({ key: Date.now(), tone: "info", text, entry, undo: () => {
    if (store.pending !== entry) return;
    clearTimeout(entry.timer);
    store.pending = null;
    store.toast = null;
    store.restorers.forEach((restore) => restore(entry));
    entry.onUndo?.();   // ce qui vit au niveau du module (les « lues récemment ») : défait une seule fois
    emit();
    // Le serveur n'a rien reçu : sa liste fait foi (une lecture en route au moment d'annuler a été jetée par `restore`).
    store.reloaders.forEach((reload) => reload());
  } });
}
if (typeof window !== "undefined") {
  // Onglet fermé, rechargé, déconnexion : le geste en attente part quand même.
  window.addEventListener("pagehide", () => commitPending({ keepalive: true }));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") commitPending({ keepalive: true }); });
}

export default function useGlobalNotifications() {
  const sameAsCache = cache.key === `${lastView}|${lastSort}|${lastLimit}`;
  const [items, setItems] = useState(() => (sameAsCache ? cache.items : []));
  // Compteurs du serveur : toutes les non lues visibles, et combien la liste demandée en contient en tout.
  const [unread, setUnread] = useState(() => cache.unread);
  const [total, setTotal] = useState(() => (sameAsCache ? cache.total : 0));
  const [view, setView] = useState(() => lastView);   // "all" | "unread" — la liste s'ouvre sur les non lues (dev 21/11/2026)
  const [limit, setLimit] = useState(() => lastLimit);
  const [sort, setSortShown] = useState(() => lastSort);
  // La liste demandée au serveur : « Non lues » n'a qu'un ordre (par date).
  const sortParam = view === "all" && sort === "read" ? "&sort=read" : "";
  const [loaded, setLoaded] = useState(() => store.loaded);
  // En chargement tant qu'aucune liste n'est connue pour cet onglet ; `failed` : le premier chargement a échoué.
  const [loading, setLoading] = useState(() => !sameAsCache);
  const [failed, setFailed] = useState(false);
  const [toast, setToast] = useState(() => store.toast);
  const [recent, setRecentShown] = useState(() => store.recent);
  const alive = useRef(true);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const unreadRef = useRef(unread);
  unreadRef.current = unread;
  const totalRef = useRef(total);
  totalRef.current = total;
  const [trash, setTrashShown] = useState(() => store.trash);
  const [trashKnown, setTrashKnown] = useState(() => store.trashKnown);
  // Une réponse partie avant une écriture locale (lu, retiré, changement d'onglet) est jetée : elle remettrait l'ancien état.
  const seq = useRef(0);
  // Arrivées poussées en direct, le temps qu'une lecture du serveur les contienne.
  const pushed = useRef([]);

  const load = useCallback(async () => {
    if (!apiClient.getToken()) return;
    const mine = seq.current;
    const version = store.version;
    const started = Date.now();
    const who = apiClient.getUser()?.id ?? null;
    try {
      const data = await apiClient.get(`/api/v1/notifications/global?limit=${limit}${view === "unread" ? "&unread_only=true" : ""}${sortParam}`);
      if (!alive.current || mine !== seq.current || !Array.isArray(data?.notifications)) return;
      // Un envoi s'est terminé pendant la lecture : la réponse date d'avant ; la relecture qu'il a demandée fait foi.
      if (version !== store.version) return;
      Object.assign(store, { owner: who, byPage: data.unread_by_page || null, byPageAt: started });
      const fromServer = Number.isFinite(data.unread_count) ? data.unread_count : data.notifications.filter((n) => !n.read).length;
      // Poussées pendant le trajet de cette lecture : la réponse ne les connaît pas encore, elles restent en tête.
      const late = pushed.current.filter((p) => p.at >= started && !data.notifications.some((n) => n.id === p.n.id)).map((p) => ({ ...p.n, fresh: true }));
      const shown = applyGestures(gestures(), [...late, ...data.notifications], fromServer + late.length,
        (Number.isFinite(data.total_count) ? data.total_count : data.notifications.length) + late.length);
      setItems(shown.list);
      setUnread(shown.unreadCount);
      // Au plafond du serveur la liste ne s'allonge plus : « Voir plus » n'est pas proposé pour ce qu'on ne peut pas charger.
      setTotal(Math.min(shown.total, MAX));
      setFailed(false);
      store.loaded = true;
      setLoaded(true);
    } catch {
      // Réseau : la liste affichée reste ; sans liste du tout, l'échec se dit (« Réessayer ») au lieu de « Tout est lu. ».
      if (alive.current && !itemsRef.current.length) setFailed(true);
    }
    finally { if (alive.current) setLoading(false); }
  }, [limit, view, sortParam]);

  // La liste du moment, pour la page suivante.
  useEffect(() => { Object.assign(cache, { key: `${view}|${sort}|${limit}`, items, unread, total }); }, [view, sort, limit, items, unread, total]);
  useEffect(() => {
    if (!loaded) return;
    published = { owner: store.owner, items, unreadCount: unread, byPage: store.byPage, byPageAt: store.byPageAt };
    watchers.forEach((listener) => listener(published));
  }, [loaded, items, unread]);
  const retry = useCallback(() => { setFailed(false); setLoading(true); load(); }, [load]);

  // Relecture de 30 s seulement onglet visible (dev 07/12/2026, « optimiser cette barre de notification ») : un onglet
  // caché ne relit rien ; au retour sur l'onglet, la liste est relue tout de suite.
  useEffect(() => {
    alive.current = true;
    load();
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    const reload = () => { seq.current += 1; load(); };
    store.reloaders.add(reload);
    return () => { alive.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", tick); store.reloaders.delete(reload); };
  }, [load]);

  // Le message partagé, et « Annuler » appliqué à la liste de ce menu (même si le geste a été fait sur la page d'avant).
  useEffect(() => {
    const onChange = () => { setToast(store.toast); setRecentShown(store.recent); setTrashShown(store.trash); setTrashKnown(store.trashKnown); };
    const restore = (entry) => { seq.current += 1; entry.restore({ setItems, setUnread, setTotal }); };
    store.listeners.add(onChange);
    store.restorers.add(restore);
    onChange();
    // Les « lues récemment » : relues au plus une fois par passage de liste (le menu remonte à chaque page).
    if (Date.now() - store.recentAt > POLL_MS) loadRecent();
    if (Date.now() - store.trashAt > POLL_MS) loadTrash();
    return () => { store.listeners.delete(onChange); store.restorers.delete(restore); };
  }, []);

  useEffect(() => {
    const onPush = (e) => {
      const notif = e.detail;
      if (!notif?.id) return;
      const me = apiClient.getUser();
      // Seconde barrière derrière le back (fuite d'avant le 08/10) : jamais la notification d'une autre personne,
      // jamais celle d'un autre rôle.
      if (notif.target_user_id && String(notif.target_user_id) !== String(me?.id)) return;
      if (notif.target_roles && !notif.target_roles.includes(me?.role)) return;
      if (itemsRef.current.some((p) => p.id === notif.id)) return;
      // Une lecture partie avant l'arrivée ne la contient pas : `load` la remet en tête de sa réponse.
      pushed.current = [...pushed.current.filter((p) => Date.now() - p.at < 2 * POLL_MS), { n: notif, at: Date.now() }];
      // Arrivée en direct : marquée « fresh », la carte s'éclaire un instant pour qu'on la voie arriver.
      setItems((prev) => (prev.some((p) => p.id === notif.id) ? prev : [{ ...notif, fresh: true }, ...prev]));
      setUnread((u) => u + 1);
      setTotal((t) => t + 1);
    };
    window.addEventListener("global_notification", onPush);
    return () => window.removeEventListener("global_notification", onPush);
  }, []);

  // Changer d'onglet ou allonger la liste : une réponse encore en route pour l'ancienne demande est jetée.
  const changeView = useCallback((next) => { seq.current += 1; lastView = next; lastLimit = PAGE; setView(next); setLimit(PAGE); setLoading(true); }, []);
  // Changer d'ordre : la liste affichée se range tout de suite (`shownItems`), le serveur confirme la première page.
  const setSort = useCallback((next) => {
    if (next === lastSort) return;
    seq.current += 1; lastSort = next; lastLimit = PAGE; setSortShown(next); setLimit(PAGE);
    try { localStorage.setItem(SORT_KEY, next); } catch { /* navigation privée : l'ordre vaut pour cette visite */ }
  }, []);
  const showMore = useCallback(() => {
    if (lastLimit >= MAX) return;
    seq.current += 1; lastLimit = Math.min(lastLimit + PAGE, MAX); setLimit(lastLimit); setLoading(true);
  }, []);
  // La liste refermée : on revient à la longueur de départ (le passage des 30 s ne relit pas une liste longue pour rien).
  const rest = useCallback(() => { if (lastLimit === PAGE) return; seq.current += 1; lastLimit = PAGE; setLimit(PAGE); }, []);

  // Marquer lue (bouton « Marquer comme lue », point vert, île) : sans « Annuler » ; `undo` : la sélection « Lu ».
  const markRead = useCallback(async (ids, { undo = false } = {}) => {
    const justRead = itemsRef.current.filter((n) => ids.includes(n.id) && !n.read && !waitingOn("read", n));
    if (!justRead.length) return;
    seq.current += 1;
    const before = justRead.map((n) => n.id);
    const recentBefore = store.recent;
    setRecent([...justRead.map((n) => ({ ...n, read: true, fresh: false, justRead: true })), ...recentBefore.filter((r) => !before.includes(r.id))]);
    setUnread((u) => Math.max(0, u - before.length));
    const at = new Date().toISOString();
    setItems((prev) => prev.map((n) => (before.includes(n.id) ? { ...n, read: true, read_at: at } : n)));
    const entry = { kind: "read", ids: before, at, path: "/api/v1/notifications/global/read", body: { ids: before },
      failText: "La lecture n’a pas été enregistrée. La liste a été rechargée.",
      onUndo: () => recentBack(recentBefore, (r) => before.includes(r.id)),
      restore: ({ setItems: set, setUnread: count }) => {
        set((prev) => prev.map((n) => (before.includes(n.id) ? { ...n, read: false, read_at: null } : n)));
        count((u) => u + before.length);
      } };
    if (!undo) { await send(entry); return; }
    offerUndo(entry, `${plural(before.length, "notification marquée", "notifications marquées")} comme lue${before.length > 1 ? "s" : ""}`);
  }, []);

  const markAllRead = useCallback(async () => {
    if (gestures().some((g) => g.kind === "read" && g.ids === "all")) return;   // déjà demandé : en attente ou en route
    seq.current += 1;
    // Borne : la plus récente des notifications vues ; une notification arrivée pendant le délai reste non lue.
    const known = itemsRef.current;
    const gesture = { kind: "read", ids: "all", before: newestDate(known), at: new Date().toISOString() };
    const justRead = known.filter((n) => !n.read && covers(gesture, n));
    const wasUnread = new Set(justRead.map((n) => n.id));
    const count = unreadRef.current;
    const recentBefore = store.recent;
    setRecent([...justRead.map((n) => ({ ...n, read: true, fresh: false, justRead: true })), ...recentBefore.filter((r) => !wasUnread.has(r.id))]);
    setItems((prev) => prev.map((n) => (covers(gesture, n) && !n.read ? { ...n, read: true, read_at: gesture.at } : n)));
    setUnread((u) => Math.max(0, u - count));
    offerUndo({ ...gesture, path: "/api/v1/notifications/global/read-all", body: gesture.before ? { before: gesture.before } : {},
      failText: "« Tout marquer comme lu » n’a pas été enregistré. La liste a été rechargée.",
      onUndo: () => recentBack(recentBefore, (r) => wasUnread.has(r.id)),
      restore: ({ setItems: set, setUnread: countSet }) => {
        set((prev) => prev.map((n) => (wasUnread.has(n.id) ? { ...n, read: false, read_at: null } : n)));
        // Ajouté, pas remplacé : une notification arrivée pendant le délai reste comptée.
        countSet((u) => u + count);
      } }, `${plural(count, "notification marquée", "notifications marquées")} comme lue${count > 1 ? "s" : ""}`);
  }, []);

  // Retirer de SA liste (les autres destinataires la gardent) ; le serveur la compte aussi comme lue.
  const dismiss = useCallback(async (ids) => {
    const fresh = (n) => ids.includes(n.id) && !waitingOn("remove", n);
    const gone = itemsRef.current.filter(fresh);
    // Retirée depuis « Lues récemment » : elle n'est pas forcément dans la liste affichée (onglet « Non lues »).
    const recentBefore = store.recent;
    const goneRecent = recentBefore.filter((r) => fresh(r));
    const goneIds = [...new Set([...gone, ...goneRecent].map((n) => n.id))];
    if (!goneIds.length) return false;
    seq.current += 1;
    const goneUnread = gone.filter((n) => !n.read).length;
    setRecent(recentBefore.filter((r) => !goneIds.includes(r.id)));
    // Dans la corbeille tout de suite, sans attendre le serveur.
    const at = new Date().toISOString();
    const binned = goneIds.map((id) => gone.find((n) => n.id === id) || goneRecent.find((n) => n.id === id));
    if (store.trashKnown) setTrash([...binned.map((n) => ({ ...n, read: true, fresh: false, dismissed_at: at, justGone: true })), ...store.trash.filter((r) => !goneIds.includes(r.id))]);
    setUnread((u) => Math.max(0, u - goneUnread));
    setTotal((t) => Math.max(0, t - gone.length));
    setItems((prev) => prev.filter((n) => !goneIds.includes(n.id)));
    offerUndo({ kind: "remove", ids: goneIds, path: "/api/v1/notifications/global/dismiss", body: { ids: goneIds },
      failText: "Le retrait n’a pas été enregistré. La liste a été rechargée.",
      // Seules les retirées reviennent, à leur place d'avant ; ce qui a été lu entre-temps reste en tête.
      onUndo: () => { setTrash(store.trash.filter((r) => !goneIds.includes(r.id))); if (goneRecent.length) recentBack(recentBefore); },
      restore: ({ setItems: set, setUnread: count, setTotal: totalSet }) => {
        set((prev) => [...prev, ...gone.filter((g) => !prev.some((n) => n.id === g.id))].sort(byDate));
        count((u) => u + goneUnread);
        totalSet((t) => t + gone.length);
      } }, `${plural(goneIds.length, "notification retirée", "notifications retirées")}`);
    return true;
  }, []);

  // Sortir de la corbeille : la notification revient dans la liste, non lue.
  const restore = useCallback(async (ids) => {
    const back = store.trash.filter((n) => ids.includes(n.id) && !waitingOn("restore", n));
    if (!back.length) return;
    // Un retrait pas encore enregistré part d'abord (« Annuler » encore proposé, envoi en route) : le serveur doit le
    // connaître avant de le défaire.
    const removals = gestures().filter((g) => g.kind === "remove" && back.some((n) => covers(g, n)));
    if (store.pending && removals.includes(store.pending)) commitPending();
    seq.current += 1;
    // eslint-disable-next-line no-unused-vars -- la date de retrait et la marque locale ne suivent pas la notification
    const restored = back.map(({ dismissed_at, justGone, ...n }) => ({ ...n, read: false, read_at: null }));
    const backIds = restored.map((n) => n.id);
    const entry = { kind: "restore", ids: backIds, items: restored, path: "/api/v1/notifications/global/restore", body: { ids: backIds },
      failText: "La restauration n’a pas été enregistrée. La liste a été rechargée." };
    store.inflight.add(entry);   // dès maintenant : une liste lue pendant l'attente garde la notification restaurée
    setTrash(store.trash.filter((n) => !backIds.includes(n.id)));
    const shown = applyGestures([entry], itemsRef.current, unreadRef.current, totalRef.current);
    setItems(shown.list);
    setUnread(shown.unreadCount);
    setTotal(Math.min(shown.total, MAX));
    showToast({ key: Date.now(), tone: "info", text: `${plural(backIds.length, "notification remise", "notifications remises")} dans Non lues` });
    await Promise.all(removals.map((g) => g.done));
    await send(entry);
  }, []);
  const openTrash = useCallback(() => { loadTrash(); }, []);

  // Rangée selon l'ordre choisi dès maintenant, sans attendre le serveur : un geste (lue, annulée) range la carte tout de
  // suite, et la liste encore rangée dans l'autre ordre ne se réordonne pas sous les yeux à l'arrivée de la réponse.
  const shownItems = view !== "all" ? items : sort === "read" ? byReading(items) : [...items].sort(byDate);
  return { sort, setSort, trash, trashKnown, restore, openTrash, items: shownItems, recent, unreadCount: unread, total, view, setView: changeView, showMore, rest, loading, loaded, failed, retry, markRead, markAllRead, dismiss, toast };
}
