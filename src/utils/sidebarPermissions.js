// src/utils/sidebarPermissions.js
//
// Filtre des sections sidebar selon le rôle utilisateur. Partagé entre
// AcquisitionDirectorDashboard et les 3 wrappers d'embed CEO
// (CeoSheetView, CeoDispatchView, CeoLeaderboardView) pour qu'un
// Acquisition Director qui rejoint une de ces routes garde une sidebar
// cohérente avec ses permissions (pas la sidebar CEO complète).
//
// Pattern hardcoded — quand `role_permissions` devient la source de
// vérité pour la nav, remplacer par un fetch ou un lookup.

// Sub Tickets (/ceo/Sub-Tickets) : Paul (ceo), Timothy (head_of_acquisition),
// Gaylord (acquisition_director), Ismahane (finance_director), Mohamed (hr),
// Vincent (customer_success_manager) et les admins. Aucune adresse ici : le
// dépôt est public, la liste nominative vit dans le backend.
import { READ_ONLY_DIRECTION_ROLES } from "./readOnlyRoles.js";
import { withoutHiddenTabs } from "./hiddenPages.js";
import { hasBoardReadGrant } from "./boardAccess.js";
// Permissions du compte affiché (celles de la vue d'un autre compte si un admin en ouvre une).
import { storedPermissions } from "../services/viewAs.js";

export const SUB_TICKETS_ROLES = new Set(["admin", "ceo", "head_of_acquisition", "acquisition_director", "finance_director", "hr", "customer_success_manager"]);

const ROLE_SECTIONS = {
  acquisition_director: new Set(["recent", "acquisition"]),
  // Timothy remplit la page Campagnes : section Finance limitée à cet onglet.
  head_of_acquisition: new Set(["recent", "acquisition", "finance"]),
  // RH (hr) : aucune entrée depuis le 06/11/2026. Comme finance_director, ils voient toutes les
  // sections, onglets réservés retirés par ITEM_ROLE_GATE, en lecture seule (utils/readOnlyRoles.js).
  // CSM (Vincent) : Leaderboard (page d'arrivée) + Funnel Leads + Board Owner/Opti'Lex.
  customer_success_manager: new Set(["acquisition", "produit"]),
  // Marketing (audit du 23/11/2026) : Meta Ads lui est ouvert depuis le 22/11 ; le menu de cette page lui montrait tout le
  // tableau de bord, dont « Dashboard » qui menait à la connexion et des onglets qui renvoyaient à l'accueil.
  marketing: new Set(["acquisition"]),
};

// Filtre au niveau ONGLET (optionnel) : certains rôles n'ont qu'une partie des
// onglets d'une section. rôle -> { sectionKey: Set(itemIds) }. Une section
// autorisée sans entrée ici garde tous ses onglets.
const ROLE_ITEMS = {
  head_of_acquisition: {
    finance: new Set(["campaigns"]),
  },
  customer_success_manager: {
    acquisition: new Set(["leaderboard", "funnel_leads", "bot_ia"]),
    produit: new Set(["optilex_board"]),
  },
  // Les pages que leur garde ouvre au marketing (CeoWebinarView, CeoMetaAdsView, CeoCampaignsView).
  marketing: {
    acquisition: new Set(["webinar", "meta_ads", "campaigns"]),
  },
};

// Gate par ONGLET (id -> rôles autorisés). Un item listé ici n'apparaît QUE
// pour ces rôles, même pour un rôle qui voit par ailleurs toute la section.
// Additif : un id absent d'ici garde le comportement précédent.
// Les rôles en lecture seule de la direction (RH) voient aussi ces onglets, en lecture (dev 06/11/2026 : « il y a des
// pages qui lui manquent », comme sur le tableau de bord de la direction financière).
// Page « Leads webinaire » (23/11/2026) : les rôles des deux comptes qui la lisent ; le back garde le compte exact.
export const WEBINAR_LEADS_ROLES = ["admin", "head_of_sales_manager"];
// Page « Gestion des ads » (03/12/2026) : les rôles des comptes qui la lisent ; le back garde le compte exact.
export const ADS_MANAGEMENT_ROLES = ["admin", "ceo", "head_of_acquisition", "head_of_sales_manager", "finance_director"];
// Accès nominatif en lecture à cette page (dev 03/12/2026) : le serveur sert la permission `ads_management` à la connexion et
// à chaque vérification de session (/auth/me) aux seuls comptes de sa liste. Aucun nom ici : ce dépôt est public. Le serveur
// reste la garde qui fait foi sur chaque appel de la page, plafonds et pubs coupées compris.
export const ADS_MANAGEMENT_PERMISSION = "ads_management";


export function hasAdsManagementGrant(permissions = storedPermissions()) {
  return permissions?.[ADS_MANAGEMENT_PERMISSION] === true;
}

// La page « Gestion des ads » s'ouvre à ce compte : rôle de la page ou accès nominatif.
export function opensAdsManagement(role, permissions = storedPermissions()) {
  return ADS_MANAGEMENT_ROLES.includes(role) || hasAdsManagementGrant(permissions);
}

const ITEM_ROLE_GATE = {
  webinar_leads: new Set(WEBINAR_LEADS_ROLES),
  ads_management: new Set(ADS_MANAGEMENT_ROLES),
  sales_recordings: new Set(["ceo", "admin", "acquisition_director", "head_of_acquisition", "head_of_sales_manager", "head_of_sales", ...READ_ONLY_DIRECTION_ROLES]),
  // « Gestion des leads » dans le dashboard acquisition : réservé à head_of_acquisition
  // (Timothy) + admin/ceo. acquisition_director (Gaylord) ne le voit PAS.
  leads_management: new Set(["ceo", "admin", "head_of_acquisition", ...READ_ONLY_DIRECTION_ROLES]),
  // « Leads < 100 k€ » : Paul (ceo) et les admins (données de contact de leads non affectés).
  small_leads: new Set(["ceo", "admin", ...READ_ONLY_DIRECTION_ROLES]),
  // « Setters » : RDV posés par les setters et clients amenés (05/10), Paul (ceo), les admins et Gaylord
  // (acquisition_director, 06/10).
  setters_stats: new Set(["ceo", "admin", "acquisition_director", ...READ_ONLY_DIRECTION_ROLES]),
  // « Agenda des RDV » : Paul (ceo), Gaylord (acquisition_director), Timothy (head_of_acquisition), admins.
  // Même liste que l'API (calendar_internal.DIRECTOR_ROLES).
  acquisition_agenda: new Set(["ceo", "admin", "acquisition_director", "head_of_acquisition", ...READ_ONLY_DIRECTION_ROLES]),
  // Meta Ads : Paul (ceo), Timothy (head_of_acquisition), Gaylord
  // (acquisition_director), Ismahane (finance_director), les RH (hr, 26/10).
  // Même liste que l'API (META_ADS_ALLOWED_ROLES).
  meta_ads: new Set(["ceo", "admin", "finance_director", "acquisition_director", "head_of_acquisition", "marketing", "hr"]),
  // Sub Tickets : rôles des personnes de la liste nominative du backend
  // (bot_ia_prompts.py ALLOWED_EMAILS), qui reste la garde qui fait foi.
  bot_ia: SUB_TICKETS_ROLES,
  // « Analyse financière » : page en construction, Paul (ceo) et les admins.
  financial_analysis: new Set(["ceo", "admin"]),
  // « Leads » (dashboard des leads reçus, 18/11/2026) : le CEO, les admins et la tête de l'acquisition (19/11), comme l'API.
  leads_dashboard: new Set(["ceo", "admin", "head_of_acquisition"]),
  // « Automatisation des missions » (suivi des process d'Opti'Lex) : le CEO et les admins, comme l'API.
  optilex_automation: new Set(["ceo", "admin"]),
  // « Ma Tracking Sheet » : la page n'ouvre sans permission qu'aux rôles ceo et admin.
  my_tracking_sheet: new Set(["ceo", "admin"]),
  // Audit du 22/11/2026 : un onglet ne s'affiche plus pour un rôle que sa page refuse (le clic menait à la connexion).
  // « Absence » et « Heures de travail » : mêmes rôles que CeoCongesView et CeoWorkHoursView.
  conges: new Set(["ceo", "admin", "hr"]),
  work_hours: new Set(["ceo", "admin", "hr"]),
  // « Campagnes » : mêmes rôles que CeoCampaignsView.
  campaigns: new Set(["ceo", "admin", "marketing", "finance_director", "head_of_acquisition", ...READ_ONLY_DIRECTION_ROLES]),
};

// Accès nominatif au board en lecture (permission servie par le serveur, utils/boardAccess.js, dev 03/12/2026) : l'onglet
// du board rejoint la barre d'un rôle qui ne l'a pas. Rien d'autre de la section ne s'ouvre.
const BOARD_READ_ITEMS = { produit: new Set(["optilex_board"]) };

// ── Scope de navigation persistant (sessionStorage) ────────────────
// Les vues /ceo/* sont PARTAGÉES entre contextes (CEO, RH, Acquisition) et
// filtrent la sidebar selon le rôle du viewer -> un admin/ceo y voit TOUT.
// Pour qu'un dashboard de rôle (ex: RH) reste scopé à CE rôle même quand un
// admin/ceo navigue dans ses sous-vues, le dashboard pose un `navScope` ;
// les vues le lisent en priorité sur le rôle réel. Le dashboard CEO (vue
// "tout") le nettoie. sessionStorage -> pas de fuite entre onglets/sessions.
export function setNavScope(scope) {
  try {
    if (scope) sessionStorage.setItem("navScope", scope);
    else sessionStorage.removeItem("navScope");
  } catch { /* noop */ }
}

/**
 * Retourne la liste des sections autorisées pour ce rôle (ou le navScope
 * actif s'il est posé). Si aucune restriction, on retourne la liste complète
 * (admin et ceo voient tout ; la direction financière et les RH, tout sauf les onglets réservés).
 * `permissions` : celles du compte connecté (stockées à la connexion par défaut) ; seuls les accès nominatifs (board en
 * lecture, Gestion des ads) y sont lus.
 */
export function getVisibleSections(allSections, role, permissions) {
  let effective = role;
  try {
    const scope = sessionStorage.getItem("navScope");
    if (scope) effective = scope;
  } catch { /* noop */ }
  // Pages retirées des menus (utils/hiddenPages.js) : masquées avant tout autre filtre. Rôle effectif, comme les autres filtres :
  // un admin dans le contexte d'un dashboard de rôle (navScope) y voit la barre de CE rôle.
  allSections = withoutHiddenTabs(allSections, effective);
  // Gate par-item (global) : retire les onglets réservés à certains rôles.
  allSections = allSections.map((s) => (
    s.items
      ? { ...s, items: s.items.filter((it) => {
        const g = ITEM_ROLE_GATE[it.id];
        return !g || g.has(effective) || (it.id === "ads_management" && hasAdsManagementGrant(permissions));
      }) }
      : s
  ));
  const allowed = ROLE_SECTIONS[effective];
  if (!allowed) return allSections;
  const itemsFilter = ROLE_ITEMS[effective];
  const extra = hasBoardReadGrant(permissions) ? BOARD_READ_ITEMS : {};
  return allSections
    .filter((s) => allowed.has(s.key) || extra[s.key])
    .map((s) => {
      const add = extra[s.key];
      if (!allowed.has(s.key)) return { ...s, items: (s.items || []).filter((it) => add.has(it.id)) };
      const f = itemsFilter && itemsFilter[s.key];
      if (!f) return s;
      return { ...s, items: (s.items || []).filter((it) => f.has(it.id) || (add && add.has(it.id))) };
    })
    // Une section vidée par le filtre d'onglets ne s'affiche pas.
    .filter((s) => (s.items || []).length > 0);
}

export function isAcquisitionOnly(role) {
  return ROLE_SECTIONS[role] !== undefined;
}
