// Menu des tableaux de bord par rôle (audit du 22-23/11/2026) : un onglet ne s'affiche que pour un rôle que sa page laisse
// entrer. Mêmes identifiants que navigation/dashboardMenu.jsx (SIDEBAR_TABS).
import test from "node:test";
import assert from "node:assert/strict";
import { getVisibleSections } from "./sidebarPermissions.js";
import { homeRouteFor } from "../navigation/home.js";

const ids = (list) => list.map((id) => ({ id, label: id }));
const SECTIONS = [
  { key: "recent", items: ids(["dashboard", "my_tracking_sheet"]) },
  { key: "human", items: ids(["conges", "variables", "work_hours"]) },
  { key: "acquisition", items: ids(["leads_dashboard", "perf_sales", "lead_quality", "leaderboard", "sales_team", "setters_stats", "acquisition_agenda",
    "sales_recordings", "webinar", "meta_ads", "campaigns", "funnel_leads", "leads_management", "small_leads", "autoassign", "sequences", "bot_ia"]) },
  { key: "finance", items: ids(["dispatch", "financial_analysis"]) },
  { key: "produit", items: ids(["optilex_board", "optilex_automation"]) },
];
const visible = (role) => getVisibleSections(SECTIONS, role).flatMap((s) => s.items.map((it) => it.id));

// Leads, Webinaire, Meta Ads, Campagnes et Sub Tickets : au menu des admins seulement depuis le 03/12/2026 (utils/hiddenPages.js).
const ADMIN_ONLY = ["leads_dashboard", "webinar", "meta_ads", "campaigns", "bot_ia"];

test("marketing : ses trois pages (Webinaire, Meta Ads, Campagnes) sont au menu des admins seulement : menu vide", () => {
  assert.deepEqual(visible("marketing"), []);
});

test("Leads, Webinaire, Meta Ads, Campagnes et Sub Tickets : au menu du seul rôle admin", () => {
  for (const role of ["ceo", "finance_director", "hr", "acquisition_director", "head_of_acquisition", "head_of_sales_manager",
    "customer_success_manager", "marketing"]) for (const id of ADMIN_ONLY) assert.ok(!visible(role).includes(id), `${role} ${id}`);
  for (const id of ADMIN_ONLY) assert.ok(visible("admin").includes(id), id);
});

test("Absence et Heures de travail : direction, admin et RH seulement", () => {
  for (const role of ["ceo", "admin", "hr"]) {
    assert.ok(visible(role).includes("conges"), role);
    assert.ok(visible(role).includes("work_hours"), role);
  }
  for (const role of ["finance_director", "acquisition_director", "head_of_acquisition", "customer_success_manager", "marketing"]) {
    assert.ok(!visible(role).includes("conges"), role);
    assert.ok(!visible(role).includes("work_hours"), role);
  }
});

test("Campagnes : pas pour la direction de l'acquisition (sa page la refuse)", () => {
  assert.ok(!visible("acquisition_director").includes("campaigns"));
});

test("Client Success : Leaderboard et le board (Funnel Leads retiré de tous les menus, Sub Tickets admin seul)", () => {
  assert.deepEqual(visible("customer_success_manager").sort(), ["leaderboard", "optilex_board"]);
  for (const role of ["ceo", "admin", "customer_success_manager", "marketing"]) assert.ok(!visible(role).includes("funnel_leads"), role);
});

test("CEO et admin voient tout le menu, sauf les pages retirées des menus", () => {
  for (const role of ["ceo", "admin"]) {
    const v = visible(role);
    for (const id of ["dashboard", "conges", "work_hours", "dispatch", "optilex_board", "financial_analysis"]) assert.ok(v.includes(id), `${role} ${id}`);
  }
});

test("une section vidée par le filtre ne s'affiche pas", () => {
  assert.deepEqual(getVisibleSections(SECTIONS, "marketing").map((s) => s.key), []);
});

test("page d'arrivée de chaque rôle", () => {
  const expected = {
    ceo: "/ceo", finance_director: "/ceo", hr: "/ceo", acquisition_director: "/acquisition-director", head_of_acquisition: "/acquisition-director",
    customer_success_manager: "/ceo/leaderboard", finance_team: "/tracking-finance", optilex: "/optilex-board",
    admin: "/", sales: "/", head_of_sales: "/", head_of_sales_manager: "/", setter: "/", setter_manager: "/", marketing: "/", tech: "/",
  };
  for (const [role, home] of Object.entries(expected)) assert.equal(homeRouteFor(role), home, role);
  assert.equal(homeRouteFor(undefined), "/");
  assert.equal(homeRouteFor("inconnu"), "/");
});

test("Gestion des ads : rôles de la page, ou accès nominatif servi par le serveur (lecture, dev 03/12/2026)", async () => {
  const { opensAdsManagement } = await import("./sidebarPermissions.js");
  const withAds = [{ key: "acquisition", items: ids(["ads_management", "meta_ads"]) }];
  const seen = (role, permissions) => getVisibleSections(withAds, role, permissions).flatMap((s) => s.items.map((it) => it.id));
  assert.ok(!seen("hr", {}).includes("ads_management"));
  assert.ok(seen("hr", { ads_management: true }).includes("ads_management"));
  assert.ok(!seen("hr", { ads_management: "true" }).includes("ads_management"));
  assert.ok(seen("head_of_acquisition", {}).includes("ads_management"));
  assert.equal(opensAdsManagement("hr", {}), false);
  assert.equal(opensAdsManagement("hr", { ads_management: true }), true);
  assert.equal(opensAdsManagement("ceo", {}), true);
});
