// Board en lecture seule pour un compte nommé (dev 03/12/2026) : le serveur sert la permission, l'écran suit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOARD_READ_PERMISSION, boardViewRole, hasBoardReadGrant, isBoardReadGrantee, opensCeoBoard } from "./boardAccess.js";
import { getVisibleSections } from "./sidebarPermissions.js";

const GRANT = { [BOARD_READ_PERMISSION]: true };
const NONE = {};

test("la permission vient du serveur, rien d'autre ne l'accorde", () => {
  assert.equal(BOARD_READ_PERMISSION, "optilex_board_read");
  assert.equal(hasBoardReadGrant(GRANT), true);
  assert.equal(hasBoardReadGrant(NONE), false);
  assert.equal(hasBoardReadGrant({ [BOARD_READ_PERMISSION]: "true" }), false);
  assert.equal(hasBoardReadGrant(null), false);
});

test("le compte voit le board du Client Success, son rôle ailleurs ne change pas", () => {
  assert.equal(isBoardReadGrantee("head_of_acquisition", GRANT), true);
  assert.equal(boardViewRole("head_of_acquisition", GRANT), "customer_success_manager");
  assert.equal(boardViewRole("head_of_acquisition", NONE), "head_of_acquisition");
  // Un rôle du board garde sa propre vue (et ses droits d'écriture) même avec la permission.
  for (const role of ["admin", "ceo", "customer_success_manager", "finance_director", "optilex", "finance_team"]) {
    assert.equal(isBoardReadGrantee(role, GRANT), false, role);
    assert.equal(boardViewRole(role, GRANT), role, role);
  }
});

test("le board de la direction s'ouvre aux rôles de sa route et à l'accès nominatif", () => {
  for (const role of ["admin", "ceo", "customer_success_manager", "finance_director", "hr"]) assert.equal(opensCeoBoard(role, NONE), true, role);
  for (const role of ["head_of_acquisition", "sales", "optilex", "finance_team", "marketing"]) assert.equal(opensCeoBoard(role, NONE), false, role);
  assert.equal(opensCeoBoard("head_of_acquisition", GRANT), true);
});

const ids = (list) => list.map((id) => ({ id, label: id }));
const SECTIONS = [
  { key: "recent", items: ids(["dashboard"]) },
  { key: "acquisition", items: ids(["leads_dashboard", "perf_sales", "leads_management", "campaigns"]) },
  { key: "finance", items: ids(["dispatch", "campaigns"]) },
  { key: "produit", items: ids(["optilex_board", "optilex_automation"]) },
];
const visible = (role, permissions) => getVisibleSections(SECTIONS, role, permissions).flatMap((s) => s.items.map((it) => `${s.key}:${it.id}`));

test("menu : l'onglet du board s'ajoute pour l'accès nominatif, rien d'autre de la section", () => {
  const without = visible("head_of_acquisition", NONE);
  const withGrant = visible("head_of_acquisition", GRANT);
  assert.ok(!without.includes("produit:optilex_board"));
  assert.deepEqual(withGrant, [...without, "produit:optilex_board"]);
  assert.ok(!withGrant.includes("produit:optilex_automation"));
});

test("menu : la permission ne retire ni n'ajoute rien aux rôles qui ont déjà le board", () => {
  for (const role of ["customer_success_manager", "ceo", "admin", "hr"]) assert.deepEqual(visible(role, GRANT), visible(role, NONE), role);
});

test("fil du board : l'accès nominatif écrit et tague, pièces jointes, réactions et météo restent en lecture", () => {
  const board = readFileSync(new URL("../pages/OptilexBoard.jsx", import.meta.url), "utf8");
  assert.match(board, /const boardMessagesOpen = \(\) => \{\s*try \{ return isBoardReadGrantee\(\(apiClient\.getUser\(\) \|\| \{\}\)\.role\); \}/);
  assert.match(board, /<CommentThread numero=\{num\} readOnly=\{readOnly\} messagesOpen=\{boardMessagesOpen\(\)\}/);
  assert.match(board, /const msgReadOnly = readOnly && !messagesOpen;/);
  // Messages : saisie, @, envoi, visibilité, réponse, modifier ou supprimer les siens.
  assert.match(board, /<MentionTextarea id=\{composerId\} \{\.\.\.mro\}/);
  assert.match(board, /onClick=\{insertAt\} \{\.\.\.mro\}/);
  assert.match(board, /\|\| posting \|\| !!blocker\} \{\.\.\.mro\}>/);
  assert.match(board, /if \(msgReadOnly \|\| \(!body && !files\.length\)/);
  assert.match(board, /const sendReply = async \(kind, parent, body\) => \{\s*if \(msgReadOnly\) return false;/);
  assert.match(board, /canEdit: \(c\) => !msgReadOnly && canEdit\(c\)/);
  // Le reste : pièces jointes, réactions, météo.
  assert.match(board, /onClick=\{\(\) => fileInput\.current\?\.click\(\)\} disabled=\{posting\} \{\.\.\.ro\}/);
  assert.match(board, /const addFiles = \(list\) => \{\s*if \(readOnly\) return;/);
  assert.match(board, /const react = async \(kind, id, emoji\) => \{\s*if \(readOnly\) return;/);
  assert.match(board, /<MeteoPicker triggerLabel="Ajouter une météo" onSave=\{onAddWeather\} disabled=\{!numero\} readOnly=\{readOnly\}/);
});
