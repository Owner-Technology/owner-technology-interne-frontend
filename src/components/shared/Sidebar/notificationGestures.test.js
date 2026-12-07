import test from "node:test";
import assert from "node:assert/strict";
import { applyGestures, byReading, covers, newestDate, timeOf } from "./notificationGestures.js";

const n = (id, created_at, read = false) => ({ id, created_at, read });
const LIST = [n("c", "2026-11-22T10:05:00"), n("b", "2026-11-22T10:00:00"), n("a", "2026-11-21T09:00:00", true)];

test("sans geste, la réponse du serveur passe telle quelle", () => {
  assert.deepEqual(applyGestures([], LIST, 2, 3), { list: LIST, unreadCount: 2, total: 3 });
});

test("retrait en attente : la notification ne revient pas, compteurs et total suivent", () => {
  const r = applyGestures([{ kind: "remove", ids: ["b"] }], LIST, 2, 3);
  assert.deepEqual(r.list.map((x) => x.id), ["c", "a"]);
  assert.equal(r.unreadCount, 1);
  assert.equal(r.total, 2);
});

test("retrait d'une notification déjà lue : le compteur de non lues ne bouge pas", () => {
  const r = applyGestures([{ kind: "remove", ids: ["a"] }], LIST, 2, 3);
  assert.equal(r.unreadCount, 2);
  assert.equal(r.total, 2);
});

test("lecture en attente : la notification reste affichée, lue", () => {
  const r = applyGestures([{ kind: "read", ids: ["c"] }], LIST, 2, 3);
  assert.equal(r.list.find((x) => x.id === "c").read, true);
  assert.equal(r.unreadCount, 1);
  assert.equal(r.total, 3);
});

test("tout lire : seules les notifications reçues jusqu'à la borne sont lues", () => {
  const late = n("d", "2026-11-22T10:06:00");
  const r = applyGestures([{ kind: "read", ids: "all", before: "2026-11-22T10:05:00" }], [late, ...LIST], 3, 4);
  assert.equal(r.list.find((x) => x.id === "d").read, false);
  assert.equal(r.list.find((x) => x.id === "c").read, true);
  assert.equal(r.unreadCount, 1);
});

test("tout lire sans borne connue : tout est lu", () => {
  const r = applyGestures([{ kind: "read", ids: "all" }], LIST, 2, 3);
  assert.equal(r.unreadCount, 0);
  assert.ok(r.list.every((x) => x.read));
});

test("gestes cumulés : un retrait en route puis une lecture en attente", () => {
  const r = applyGestures([{ kind: "remove", ids: ["c"] }, { kind: "read", ids: ["b"] }], LIST, 2, 3);
  assert.deepEqual(r.list.map((x) => [x.id, x.read]), [["b", true], ["a", true]]);
  assert.equal(r.unreadCount, 0);
  assert.equal(r.total, 2);
});

test("les compteurs ne passent jamais sous zéro", () => {
  const r = applyGestures([{ kind: "remove", ids: ["b", "c"] }], LIST, 1, 1);
  assert.equal(r.unreadCount, 0);
  assert.equal(r.total, 0);
});

test("dates : sans fuseau = UTC, avec fuseau respecté, formats mêlés comparés au temps près", () => {
  assert.equal(timeOf("2026-11-22T10:00:00"), Date.UTC(2026, 10, 22, 10, 0, 0));
  assert.equal(timeOf("2026-11-22T11:00:00+01:00"), Date.UTC(2026, 10, 22, 10, 0, 0));
  assert.ok(covers({ kind: "read", ids: "all", before: "2026-11-22T10:00:00Z" }, n("x", "2026-11-22T11:00:00.000+01:00")));
  assert.ok(!covers({ kind: "read", ids: "all", before: "2026-11-22T10:00:00Z" }, n("x", "2026-11-22T10:00:00.500Z")));
  assert.ok(Number.isNaN(timeOf(null)));
});

test("borne de « Tout marquer comme lu » : la plus récente des dates connues, dans le format du serveur", () => {
  assert.equal(newestDate(LIST), "2026-11-22T10:05:00");
  assert.equal(newestDate([n("x", "2026-11-22T11:30:00+01:00"), n("y", "2026-11-22T10:20:00Z")]), "2026-11-22T11:30:00+01:00");
  assert.equal(newestDate([]), null);
  assert.equal(newestDate([n("x", null)]), null);
});

// Corbeille (07/12/2026) : une notification restaurée revient non lue, à sa date, et se compte.
test("restaurer : la notification revient non lue, à sa place, et les compteurs suivent", () => {
  const list = [{ id: "a", created_at: "2026-12-07T10:00:00", read: false }, { id: "c", created_at: "2026-12-05T10:00:00", read: true }];
  const g = { kind: "restore", ids: ["b"], items: [{ id: "b", created_at: "2026-12-06T10:00:00", read: true, read_at: "2026-12-06T11:00:00" }] };
  const out = applyGestures([g], list, 1, 2);
  assert.deepEqual(out.list.map((n) => n.id), ["a", "b", "c"]);
  assert.equal(out.list[1].read, false);
  assert.equal(out.list[1].read_at, null);
  assert.equal(out.unreadCount, 2);
  assert.equal(out.total, 3);
});
test("restaurer : déjà dans la réponse du serveur, rien n'est doublé", () => {
  const list = [{ id: "b", created_at: "2026-12-06T10:00:00", read: false }];
  const out = applyGestures([{ kind: "restore", ids: ["b"], items: [{ id: "b", created_at: "2026-12-06T10:00:00" }] }], list, 1, 1);
  assert.equal(out.list.length, 1);
  assert.equal(out.unreadCount, 1);
  assert.equal(out.total, 1);
});
test("restaurer : plus ancienne que la fin d'une liste qui a une suite, elle attend « Voir plus » mais se compte", () => {
  const list = [{ id: "a", created_at: "2026-12-07T10:00:00", read: false }];
  const out = applyGestures([{ kind: "restore", ids: ["z"], items: [{ id: "z", created_at: "2026-12-01T10:00:00" }] }], list, 5, 9);
  assert.deepEqual(out.list.map((n) => n.id), ["a"]);
  assert.equal(out.unreadCount, 6);
  assert.equal(out.total, 10);
});

test("« Toutes » rangée par lecture : non lues d'abord, puis la dernière marquée lue en tête", () => {
  const n = (id, read_at, read = !!read_at) => ({ id, created_at: `2026-12-07T1${id}:00:00Z`, read, read_at });
  const list = [n(5, null), n(4, "2026-12-07T15:01:00Z"), n(3, null), n(2, "2026-12-07T15:03:00Z"), n(1, null, true), n(0, "2026-12-07T15:02:00Z")];
  assert.deepEqual(byReading(list).map((x) => x.id), [5, 3, 2, 0, 4, 1]);   // non lues 5, 3 ; puis 2 (15:03), 0 (15:02), 4 (15:01), 1 (sans date)
  // Marquer 3 comme lue maintenant : elle passe en tête des lues.
  const after = applyGestures([{ kind: "read", ids: [3], at: "2026-12-07T15:09:00Z" }], list, 2, 6);
  assert.deepEqual(byReading(after.list).map((x) => x.id), [5, 3, 2, 0, 4, 1]);   // 5 seule non lue, puis 3 (lue à l'instant), 2, 0, 4, 1 (sans date)
  assert.equal(after.list.find((x) => x.id === 3).read_at, "2026-12-07T15:09:00Z");
  // Une déjà lue garde sa date de lecture.
  assert.equal(applyGestures([{ kind: "read", ids: [4], at: "2026-12-07T16:00:00Z" }], list, 2, 6).list.find((x) => x.id === 4).read_at, "2026-12-07T15:01:00Z");
});
