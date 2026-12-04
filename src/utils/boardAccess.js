// src/utils/boardAccess.js
//
// Board Owner/Opti'Lex en lecture seule pour un compte nommé (dev 03/12/2026 : la même vision que le Client Success,
// mais en lecture seule). Le serveur décide seul : il sert la
// permission `optilex_board_read` à la connexion et à chaque vérification de session (/auth/me). Ce dépôt est public :
// aucun nom ni aucune adresse ici. Le serveur reste la garde qui fait foi : il n'ouvre à ce compte que les routes de
// lecture du board, en le traitant comme le Client Success, et ses messages du fil (écrire, taguer, modifier ou
// supprimer les siens, dev 03/12/2026) ; toute autre écriture répond 403.

import { READ_ONLY_DIRECTION_ROLES } from "./readOnlyRoles.js";
// Permissions du compte affiché (celles de la vue d'un autre compte si un admin en ouvre une).
import { storedPermissions } from "../services/viewAs.js";

export const BOARD_READ_PERMISSION = "optilex_board_read";
// Ce que ce compte voit du board : la vue du Client Success, tous les contrôles d'écriture désactivés.
export const BOARD_READ_VIEW_ROLE = "customer_success_manager";

// Rôles qui ouvrent le board de la direction (/ceo/optilex-board) : même liste que la route d'App.jsx.
export const CEO_BOARD_ROLES = ["admin", "ceo", "customer_success_manager", "finance_director"];
// Rôles du board du cabinet et de la facturation (/optilex-board).
export const CABINET_BOARD_ROLES = ["admin", "optilex", "finance_team"];


// `permissions` : celles du compte connecté (localStorage « permissions » par défaut).
export function hasBoardReadGrant(permissions = storedPermissions()) {
  return permissions?.[BOARD_READ_PERMISSION] === true;
}

// Le compte lit le board par cet accès nominatif, sans rôle du board.
export function isBoardReadGrantee(role, permissions = storedPermissions()) {
  return hasBoardReadGrant(permissions) && !CEO_BOARD_ROLES.includes(role) && !CABINET_BOARD_ROLES.includes(role);
}

// Le board de la direction (/ceo/optilex-board) s'ouvre à ce compte : rôle du board, lecture seule de la direction (RH),
// ou accès nominatif en lecture.
export function opensCeoBoard(role, permissions = storedPermissions()) {
  return CEO_BOARD_ROLES.includes(role) || READ_ONLY_DIRECTION_ROLES.has(role) || hasBoardReadGrant(permissions);
}

// Rôle selon lequel le board s'affiche : le rôle réel, ou la vue du Client Success pour l'accès nominatif.
export function boardViewRole(role, permissions = storedPermissions()) {
  return isBoardReadGrantee(role, permissions) ? BOARD_READ_VIEW_ROLE : role;
}
