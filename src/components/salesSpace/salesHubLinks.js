// Accès « Équipe », « Enregistrement sales » et « Agenda des RDV » : les trois pages se passent de l'une à l'autre par une même barre
// (SalesNav, dans components/salesSpace/). « Agenda » et « Enregistrement » ne sont plus dans le menu de gauche.
// Les droits sont ceux qu'avait le menu : on repasse par `getVisibleSections` (garde par rôle, pages masquées, périmètre de navigation),
// dans la section « acquisition » où ces entrées se trouvaient. Un onglet n'apparaît donc que pour qui voyait l'entrée du menu.
import { getVisibleSections } from '../../utils/sidebarPermissions.js';

export const SALES_HUB_LINKS = [
  { id: 'acquisition_agenda', label: 'Agenda des RDV', to: '/ceo/agenda', hint: 'Les rendez-vous de l’équipe, jour par jour' },
  { id: 'sales_recordings', label: 'Enregistrement sales', to: '/ceo/sales-recordings', hint: 'Les appels et analyses de chaque commercial' },
];

// Page Équipe : mêmes rôles que la garde de CeoSalesTeamView (ALLOWED_ROLES) ; sans cela l'onglet mènerait à un retour à l'accueil.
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
