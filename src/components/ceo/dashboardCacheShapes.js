import { DISPLAY_ETAT_FIELDS } from '../../utils/boardClientState.js';

// Ce que le dashboard CEO garde sur le disque des deux grosses lectures : seulement les champs que ses calculs lisent,
// aucun nom ni coordonnée de client. Le board passe de ~6 Mo à ~450 Ko, la Finance de ~3 Mo à ~500 Ko.
// Listes relevées en enregistrant les lectures des calculs sur les vraies données (10/12/2026) ; le test
// dashboardCacheShapes.test.js échoue si un calcul se met à lire un champ absent d'ici.
// Board : computeBoardStats (toutes les périodes), computeOnboarding, computeDirectors ; l'état affiché vient de
// boardClientState, seul à le nommer.
export const BOARD_FIELDS = [
  ...DISPLAY_ETAT_FIELDS, 'csm_rated', 'etat_date', 'etat_manuel', 'is_pending_contract', 'meteo_score', 'numero_client',
  'onboarding_to_confirm', 'owner_signed_at', 'owner_status', 'rdv_onboarding_date', 'rdv_onboarding_date_manual', 'rdv_onboarding_done',
];
// Finance : computeKpis et les comptes de clients de la récupération, part Owner (les deux `overdue_owner_*` servent au
// calcul de repli d'une ligne sans `balance_owner`).
export const FINANCE_FIELDS = [
  'balance_owner', 'expected_owner', 'imputation_owner', 'overdue_owner_cumulative', 'overdue_owner_current_month',
  'payment_date_owner', 'received_overdue_owner', 'received_owner',
];

const pick = (fields) => (row) => {
  const out = {};
  for (const f of fields) if (row[f] !== undefined) out[f] = row[f];
  return out;
};

export const keepBoard = (data) => ({ clients: (data?.clients || []).map(pick(BOARD_FIELDS)) });
export const keepFinance = (data) => ({ period: data?.period, total: data?.total, periods: (data?.periods || []).map(pick(FINANCE_FIELDS)) });
