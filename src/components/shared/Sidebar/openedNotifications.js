// Notifications déjà ouvertes (dev 07/12/2026) : ouvrir ne marque plus lu, mais l'île et la liste montrent qu'on y est
// déjà allé. Commodité de ce poste seulement (navigateur) : le serveur ne connaît que « lu » ou « non lu ».
const KEY = "owner_notifications_opened";
const MAX = 300;

function readAll() {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}

export function wasOpened(id) {
  return readAll().includes(String(id));
}

export function markOpened(id) {
  const list = readAll().filter((x) => x !== String(id));
  list.unshift(String(id));
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* stockage indisponible : rien à garder */ }
}
