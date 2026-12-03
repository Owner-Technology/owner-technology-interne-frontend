// Accès « Équipe », « Enregistrement sales » et « Agenda des RDV » : trois onglets d'une même page (CeoSalesSpaceView), qui se passent de
// l'un à l'autre par la barre SalesNav. « Agenda » et « Enregistrement » ne sont plus dans le menu de gauche.
// Les droits sont ceux qu'avait le menu : on repasse par `getVisibleSections` (garde par rôle, pages masquées, périmètre de navigation),
// dans la section « acquisition » où ces entrées se trouvaient. Un onglet n'apparaît donc que pour qui voyait l'entrée du menu.
import { getVisibleSections } from '../../utils/sidebarPermissions.js';
import { READ_ONLY_DIRECTION_ROLES } from '../../utils/readOnlyRoles.js';

export const SALES_HUB_LINKS = [
  { id: 'acquisition_agenda', label: 'Agenda des RDV', to: '/ceo/agenda', hint: 'Les rendez-vous de l’équipe, jour par jour' },
  { id: 'sales_recordings', label: 'Enregistrement sales', to: '/ceo/sales-recordings', hint: 'Les appels et analyses de chaque commercial' },
];

// Page Équipe : qui peut l'ouvrir ; sans cette limite l'onglet mènerait à un retour à l'accueil.
export const TEAM_PAGE_ROLES = new Set(['admin', 'ceo', 'hr', 'acquisition_director', 'head_of_acquisition', 'finance_director']);
const TEAM_LINK = { id: 'sales_team', label: 'Équipe Sales / Setters', to: '/ceo/sales-team', hint: 'Les sales, les setters et leurs ventes du mois' };

export function visibleHubLinks(role) {
  const sections = getVisibleSections([{ key: 'acquisition', label: 'ACQUISITION', items: SALES_HUB_LINKS.map(({ id, label }) => ({ id, label })) }], role);
  const ids = new Set(sections.flatMap((s) => (s.items || []).map((it) => it.id)));
  return SALES_HUB_LINKS.filter((l) => ids.has(l.id));
}

// Les onglets de la barre, dans l'ordre Équipe, Enregistrement, Agenda ; un rôle sans droit sur une page n'a pas d'onglet pour elle.
export function hubTabs(role) {
  const links = visibleHubLinks(role);
  const rec = links.find((l) => l.id === 'sales_recordings');
  const agenda = links.find((l) => l.id === 'acquisition_agenda');
  const team = TEAM_PAGE_ROLES.has(role) ? TEAM_LINK : null;
  return [team, rec, agenda].filter(Boolean);
}

// Qui peut OUVRIR chaque page (les gardes de chacune ; la barre, elle, suit aussi le menu : hubTabs).
export const SALES_PAGE_ROLES = {
  sales_team: TEAM_PAGE_ROLES,
  sales_recordings: new Set(['admin', 'ceo', 'acquisition_director', 'head_of_acquisition', 'head_of_sales_manager', 'head_of_sales', ...READ_ONLY_DIRECTION_ROLES]),
  acquisition_agenda: new Set(['admin', 'ceo', 'acquisition_director', 'head_of_acquisition', ...READ_ONLY_DIRECTION_ROLES]),
};
export const canOpenSalesPage = (id, role) => !!SALES_PAGE_ROLES[id]?.has(role);

// La page demandée par l'adresse (le routeur ne tient compte ni de la casse ni de la barre finale).
const PAGE_BY_PATH = { '/ceo/sales-team': 'sales_team', '/ceo/sales-recordings': 'sales_recordings', '/ceo/agenda': 'acquisition_agenda' };
export const salesPageForPath = (pathname) => PAGE_BY_PATH[String(pathname || '').toLowerCase().replace(/\/+$/, '')] || 'sales_team';

// Les onglets à monter dès l'arrivée : ceux de la barre du rôle et la page demandée, dans la limite de ses droits.
export function mountedSalesPages(role, current) {
  const wanted = new Set([...hubTabs(role).map((t) => t.id), current]);
  return Object.keys(SALES_PAGE_ROLES).filter((id) => wanted.has(id) && canOpenSalesPage(id, role));
}
