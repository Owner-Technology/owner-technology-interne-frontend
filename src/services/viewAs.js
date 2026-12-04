// Vue d'un autre compte (04/12/2026) : un admin ouvre le CRM tel qu'une personne le voit, en lecture seule.
// Le serveur donne un jeton de la personne (une heure, sans renouvellement) et refuse toute écriture faite avec lui.
// Ce jeton vit dans le sessionStorage de l'onglet : la session de l'admin (localStorage) reste intacte, ses autres
// onglets ne changent pas, et « Revenir à mon compte » efface seulement la vue.

const KEY = "ot.viewAs";

export function readViewAs() {
  try {
    const v = JSON.parse(globalThis.sessionStorage?.getItem(KEY) || "null");
    if (!v?.token) return null;
    if (v.until && Date.now() > v.until) { clearViewAs(); return null; }
    return v;
  } catch {
    return null;
  }
}

export function writeViewAs(v) {
  try { globalThis.sessionStorage?.setItem(KEY, JSON.stringify(v)); } catch { /* stockage indisponible */ }
}

export function updateViewAs(patch) {
  const v = readViewAs();
  if (v) writeViewAs({ ...v, ...patch });
}

export function clearViewAs() {
  try { globalThis.sessionStorage?.removeItem(KEY); } catch { /* stockage indisponible */ }
}

// Permissions du compte affiché : celles de la vue si elle est ouverte, sinon celles de la session.
export function storedPermissions() {
  const v = readViewAs();
  if (v) return v.permissions || {};
  try { return JSON.parse(globalThis.localStorage?.getItem("permissions") || "{}") || {}; } catch { return {}; }
}
