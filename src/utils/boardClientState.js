export const PENDING_EXITS = ['En cours de résiliation', 'En cours de rétractation'];
// Clients partis : hors parc, hors cases d'onboarding du board et du dashboard CEO.
export const EXITED_ETATS = ['Résiliation', 'Self-Résiliation', 'Rétractation', 'Liquidation', 'Sans suite'];
// Onboarding (dev 10/11/2026 : « dans ce qui reste à faire, on ne compte pas les résiliations et les rétractations ») :
// un client qui part, même pas encore effectivement (« en cours de … »), n'entre dans aucune case d'onboarding.
export const LEAVING_ETATS = [...PENDING_EXITS, 'En cours de liquidation'];
export const isOutOfOnboarding = (displayedState) => EXITED_ETATS.includes(displayedState) || LEAVING_ETATS.includes(displayedState);

// État affiché d'un client du board : calculé UNE seule fois, par le back
// (champ `etat_affiche` de GET /optilex/board), jamais recalculé ici. Le board,
// sa fiche, le dashboard CEO, la page Finance et la synchro vers le SaaS
// Opti'Lex lisent tous cette valeur : ils ne peuvent plus diverger (décision
// dev 26/10/2026, le board fait foi). Aucune règle de repli côté front.
export const displayEtat = (row) => row.etat_affiche ?? null;
// Champs lus par displayEtat : une copie allégée d'une ligne du board doit les garder (dashboard CEO, cache).
export const DISPLAY_ETAT_FIELDS = ['etat_affiche'];
// Une ligne réduite (route « Analyse financière », 18/11/2026) remise dans la forme du board : l'état affiché ne se pose
// qu'ici, comme il ne se lit que par `displayEtat`.
export const withDisplayEtat = (row, etat) => ({ ...row, etat_affiche: etat ?? null });

// Ligne après un POST /optilex/etat-change réussi : l'état posé tel que le
// serveur l'a enregistré, et l'état affiché qu'il en déduit. Sans cela, l'écran
// garderait l'ancien état jusqu'au prochain rechargement du board.
export function withConfirmedEtat(row, saved) {
  return {
    ...row,
    etat_manuel: saved.etat ?? null,
    etat_date: saved.etat_date ?? null,
    etat_affiche: saved.etat_affiche ?? null,
  };
}

// Deux poses peuvent partir coup sur coup sur un même client (l'état, puis sa
// date d'effet) : seule la réponse de la DERNIÈRE fait foi, quel que soit
// l'ordre d'arrivée des réponses. `start(clé)` renvoie un test « suis-je
// toujours la dernière demande pour cette clé ? ».
export function createLatestRequestTracker() {
  const latest = new Map();
  return {
    start(key) {
      const n = (latest.get(key) || 0) + 1;
      latest.set(key, n);
      return () => latest.get(key) === n;
    },
  };
}

// Un client compte dès la signature de son contrat Owner (dev 11/12/2026 : « il faut qu'on compte à la signature du
// contrat Owner », la déclaration ajoute la fiche, pas le client) : une fiche, ou un contrat Owner signé dont la vente
// n'est pas encore déclarée. Un contrat encore en vol (Owner pas signé) n'est pas un client.
export const isOwnerClient = (row) => !row.is_pending_contract || row.owner_status === 'done';

// Départ acté (dev 11/12/2026 : « à partir du moment où il acte une résiliation, le client ne compte plus en signé ») :
// une résiliation, rétractation ou liquidation posée sur la fiche, même pour une date d'effet à venir. La ligne
// s'affiche « en cours de … » jusqu'à cette date, mais le client est déjà perdu.
export const isActedExit = (row) => EXITED_ETATS.includes(row.etat_manuel);

// Clients signés (onglet « Signé » du board, carte « Clients actifs » du dashboard CEO) : même règle que la
// feuille Perf.Financière de la direction, « Nbr de clients signés » (dev 10/12/2026). Un client ni parti ni en
// pause ; un départ annoncé mais pas acté (« en cours de … », orange chez la direction) ou l'attente Opti'Lex
// comptent encore, la ligne garde son badge. Un départ acté ne compte plus, même avant sa date d'effet.
const SIGNED_CLIENT_ETATS = ['Signé', "Attente Opti'Lex", ...LEAVING_ETATS];
export function matchesSignedClient(row, displayedState) {
  return isOwnerClient(row) && !isActedExit(row) && SIGNED_CLIENT_ETATS.includes(displayedState);
}

export function isCurrentProductClient(row, displayedState) {
  return !row.is_pending_contract && !!row.numero_client
    && !EXITED_ETATS.includes(displayedState);
}
