// src/utils/hiddenPages.js
//
// Pages retirées des menus (dev 19/11/2026 : « retire pas réellement, enlève juste la visibilité pour tout le monde »).
// Seule la VISIBILITÉ dans la navigation change : les pages, leurs routes et leur code restent en place, et une adresse
// directe ouvre toujours la page. La liste porte les ids d'onglet du menu du CEO (SIDEBAR_SECTIONS) : le même id sert
// aux entrées des autres menus (« Mes pages », menu des tracking sheets, barre du haut).
//
// Pour rendre une page de nouveau visible : retirer sa ligne ici, rien d'autre à toucher.

// Masquées pour tout le monde : Qualité Leads, Funnel Leads, Auto-affectation, Leads < 100 k€.
export const HIDDEN_FOR_ALL = new Set(["lead_quality", "funnel_leads", "autoassign", "small_leads"]);

// Masquées sauf pour les rôles listés : ces pages ne restent visibles que pour les comptes admin (la direction technique).
// « Gestion des leads » depuis le 19/11/2026 ; Leads, Webinaire, Meta Ads, Campagnes et Sub Tickets depuis le 03/12/2026
// (« Gestion des ads » les remplace pour les autres). Aucun nom ni aucune adresse ici : le dépôt est public, et la garde
// qui fait foi reste celle de la page et de l'API.
const ADMIN_ONLY = new Set(["admin"]);
export const VISIBLE_ONLY_TO = new Map(
  ["leads_management", "leads_dashboard", "webinar", "meta_ads", "campaigns", "bot_ia"].map((tab) => [tab, ADMIN_ONLY]),
);

// `role` : le rôle de la personne connectée ; dans le menu d'un dashboard de rôle (navScope), le rôle de ce périmètre : un admin
// y voit la barre de ce rôle, comme pour tous les autres filtres de `sidebarPermissions.js`.
export function isHiddenTab(tab, role) {
  if (HIDDEN_FOR_ALL.has(tab)) return true;
  const only = VISIBLE_ONLY_TO.get(tab);
  return only ? !only.has(role) : false;
}

// Sections du menu du CEO ({ items: [{ id }] }) sans les onglets masqués ; les séparateurs sans `items` passent tels quels.
export function withoutHiddenTabs(sections, role) {
  return sections.map((s) => (s.items ? { ...s, items: s.items.filter((it) => !isHiddenTab(it.id, role)) } : s));
}
