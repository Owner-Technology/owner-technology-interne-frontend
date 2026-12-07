// Ce que le serveur ne sait pas encore (audit du 23/11/2026) : les gestes de la cloche en attente (« Annuler » possible) ou
// partis mais pas encore enregistrés, appliqués à chaque réponse du serveur. Sans cela, une liste lue pendant ce temps
// (passage des 30 s, menu d'une nouvelle page) faisait revenir une notification retirée ou repasser en non lu une lue.
// Module pur : testé par notificationGestures.test.js.
//
// Un geste : { kind: "remove" | "read", ids: [id…] | "all", before?: date, at?: date de lecture } ; « all » avec `before` ne couvre que les
// notifications reçues jusqu'à cette date (celles arrivées pendant le délai restent non lues).
// Corbeille (dev 07/12/2026) : { kind: "restore", ids, items } remet dans la liste des notifications sorties de la
// corbeille, non lues, à leur date.

// Date d'une notification en millisecondes ; une date sans fuseau est en UTC (même règle que notificationDate).
export function timeOf(value) {
  if (!value) return NaN;
  const text = String(value);
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? text : `${text}Z`).getTime();
}

export function covers(gesture, n) {
  if (gesture.ids !== "all") return gesture.ids.includes(n.id);
  if (!gesture.before) return true;
  const t = timeOf(n.created_at);
  return !Number.isFinite(t) || t <= timeOf(gesture.before);
}

// La plus récente des notifications connues : la borne de « Tout marquer comme lu », prise dans les dates du serveur
// (pas l'horloge du poste, qui peut avancer ou retarder).
export function newestDate(items) {
  let best = null;
  for (const n of items) {
    const t = timeOf(n.created_at);
    if (Number.isFinite(t) && (best === null || t > timeOf(best))) best = n.created_at;
  }
  return best;
}

// « Toutes », rangée par lecture (dev 07/12/2026 : « ça devrait regarder l'ordre dans lequel j'ai mis marqué comme lu ») :
// les non lues d'abord, les plus récentes en tête ; puis les lues, la dernière marquée lue d'abord. Même ordre que le
// serveur (`sort=read`), réappliqué ici pour qu'un geste range la carte tout de suite.
export function byReading(list) {
  const unread = list.filter((n) => !n.read);
  const read = list.filter((n) => n.read).map((n, k) => [n, k]);
  read.sort(([a, i], [b, j]) => {
    const ta = timeOf(a.read_at); const tb = timeOf(b.read_at);
    if (Number.isFinite(ta) !== Number.isFinite(tb)) return Number.isFinite(ta) ? -1 : 1;
    return (Number.isFinite(ta) && tb !== ta ? tb - ta : 0) || i - j;
  });
  return [...unread, ...read.map(([n]) => n)];
}

// Réponse du serveur → ce qu'il faut afficher, gestes appliqués dans l'ordre.
export function applyGestures(gestures, list, unreadCount, total) {
  let out = list;
  let unread = unreadCount;
  let count = total;
  for (const g of gestures) {
    const hit = out.filter((n) => covers(g, n));
    const hitUnread = hit.filter((n) => !n.read).length;
    if (g.kind === "remove") {
      out = out.filter((n) => !covers(g, n));
      unread -= hitUnread;
      count -= hit.length;
    } else if (g.kind === "restore") {
      const missing = g.items.filter((r) => !out.some((n) => n.id === r.id));
      // Plus ancienne que la fin d'une liste qui a une suite : elle est comptée, et viendra avec « Voir plus ».
      const more = out.length < count;
      const last = out.length ? timeOf(out[out.length - 1].created_at) : -Infinity;
      const back = missing.filter((r) => !more || !(timeOf(r.created_at) < last)).map((r) => ({ ...r, read: false, read_at: null }));
      out = [...out, ...back].sort((a, b) => (timeOf(b.created_at) || 0) - (timeOf(a.created_at) || 0));
      unread += missing.length;
      count += missing.length;
    } else if (g.ids === "all") {
      out = out.map((n) => (covers(g, n) && !n.read ? { ...n, read: true, read_at: g.at || n.read_at || null } : n));
      // Les plus récentes arrivent en tête de liste : les non lues qui restent sont celles reçues après le geste.
      unread = out.filter((n) => !n.read).length;
    } else {
      out = out.map((n) => (covers(g, n) && !n.read ? { ...n, read: true, read_at: g.at || n.read_at || null } : n));
      unread -= hitUnread;
    }
  }
  return { list: out, unreadCount: Math.max(0, unread), total: Math.max(0, count) };
}
