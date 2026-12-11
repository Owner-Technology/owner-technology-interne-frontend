// Derniers chiffres connus des tableaux de bord : la page s'affiche tout de suite avec eux, puis la réponse fraîche
// les remplace. Deux étages : la mémoire de la session (la réponse complète, pour revenir sur la page sans attendre)
// et IndexedDB (ce que l'appelant choisit d'y garder : des formes allégées, sans nom ni coordonnée de client).
// Une entrée par compte et par chemin ; tout est effacé quand la session se ferme. Sans IndexedDB (navigation privée,
// stockage refusé), seule la mémoire sert et la page attend sa première réponse comme avant.
const DB_NAME = 'owner-dashboard-cache';
const STORE = 'entries';
const MAX_AGE_MS = 14 * 24 * 3600 * 1000;
const WRITE_EVERY_MS = 60 * 1000;

const memory = new Map();
const lastWrite = new Map();
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function run(mode, fn) {
  return openDb().then((db) => new Promise((resolve) => {
    if (!db) { resolve(null); return; }
    try {
      const tx = db.transaction(STORE, mode);
      const out = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(out?.result ?? null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

// Clé d'une lecture : le compte affiché (la vue d'un autre compte a la sienne) et le chemin.
export function dashboardCacheKey(userId, path) {
  return userId ? `${userId}|${path}` : null;
}

export function readMemory(key) {
  return key ? memory.get(key) ?? null : null;
}

export async function readCached(key) {
  if (!key) return null;
  const hit = memory.get(key);
  if (hit != null) return hit;
  const entry = await run('readonly', (store) => store.get(key));
  if (!entry || Date.now() - entry.at > MAX_AGE_MS) return null;
  if (!memory.has(key)) memory.set(key, entry.value);
  return memory.get(key);
}

// `full` reste en mémoire pour la session ; `kept` (par défaut la même chose) part dans IndexedDB, au plus une fois
// par minute et par clé : un rafraîchissement toutes les 60 s ne réécrit pas le disque à chaque fois.
export function writeCached(key, full, kept = full) {
  if (!key) return;
  memory.set(key, full);
  const now = Date.now();
  if (now - (lastWrite.get(key) || 0) < WRITE_EVERY_MS) return;
  lastWrite.set(key, now);
  run('readwrite', (store) => store.put({ at: now, value: kept }, key));
}

// À l'arrivée d'un compte : les entrées d'un autre compte ou trop anciennes partent (une fermeture de session coupée
// par la navigation n'a pas toujours le temps d'effacer le disque).
export function pruneDashboardCache(userId) {
  if (!userId) return;
  run('readwrite', (store) => {
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const mine = String(cursor.key).startsWith(`${userId}|`);
      if (!mine || Date.now() - (cursor.value?.at || 0) > MAX_AGE_MS) cursor.delete();
      cursor.continue();
    };
    return null;
  });
}

export function clearDashboardCache() {
  memory.clear();
  lastWrite.clear();
  run('readwrite', (store) => store.clear());
}
