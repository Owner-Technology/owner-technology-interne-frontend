// src/pages/CeoSalesSpaceView.jsx
//
// L'ESPACE SALES : /ceo/sales-team, /ceo/sales-recordings et /ceo/agenda sont UNE seule page. React garde ce composant d'une
// adresse à l'autre (les trois routes le placent au même endroit de l'arbre) :
//   · à l'arrivée, un seul écran de chargement : la page s'affiche dès que l'onglet demandé est prêt (les deux autres ont encore
//     0,4 s pour arriver avec lui, sinon ils finissent cachés) ; les lectures lentes (appels Allo, fichiers Drive, vue Setters)
//     partent après l'affichage ;
//   · ensuite les onglets restent montés (seul celui de l'adresse est affiché) : en changer ne recharge rien, et chacun garde sa
//     recherche, ses filtres et sa date ;
//   · même largeur pour les trois : toute la zone à droite du menu (.sx-space), comme l'ancien onglet « Équipe Sales » du /ceo.
// Les droits de chaque page sont ceux qu'elle avait (components/salesSpace/salesHubLinks.js) ; un onglet n'est monté que si le
// rôle peut l'ouvrir.

import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import apiClient from "../services/apiClient";
import Sidebar from "../components/shared/Sidebar";
import PageLoading from "../components/PageLoading.jsx";
// Pris à leur source : en passant par CeoDashboard.jsx, la page entraînait aussi le code du tableau de bord.
import { SIDEBAR_SECTIONS, openDashboardTab } from "../navigation/dashboardMenu.jsx";
import { getColors } from "../utils/ceoColors.js";
import { getVisibleSections } from "../utils/sidebarPermissions";
import { SALES_PAGE_ROLES, canOpenSalesPage, mountedSalesPages, salesPageForPath } from "../components/salesSpace/salesHubLinks";
import CeoSalesTeamView from "./CeoSalesTeamView.jsx";
import CeoSalesRecordingsView from "./CeoSalesRecordingsView.jsx";
import CeoAgendaView from "./CeoAgendaView.jsx";

const PANELS = { sales_team: CeoSalesTeamView, sales_recordings: CeoSalesRecordingsView, acquisition_agenda: CeoAgendaView };
// Une lecture qui traîne ne retient pas la page : passé ce délai elle s'affiche, et l'onglet concerné montre sa propre attente.
const MAX_WAIT_MS = 8000;
// Une fois l'onglet demandé prêt, temps encore laissé aux deux autres avant d'afficher.
const GRACE_MS = 400;

export default function CeoSalesSpaceView() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const current = salesPageForPath(pathname);
  const role = apiClient.getUser()?.role;
  const allowed = canOpenSalesPage(current, role);
  useEffect(() => { if (!allowed) navigate("/"); }, [allowed, navigate]);

  // ── DARK MODE (read-only sync) ──────────────────────────────────────
  // La classe `dark-mode` du body est posée par le bouton de thème de la barre latérale : on la suit à chaque changement.
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("darkMode") === "true");
  useEffect(() => {
    const onStorage = (e) => { if (e.key === "darkMode") setDarkMode(e.newValue === "true"); };
    const sync = () => {
      const isDark = document.body.classList.contains("dark-mode");
      setDarkMode((prev) => (prev !== isDark ? isDark : prev));
    };
    window.addEventListener("storage", onStorage);
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    sync();
    return () => { window.removeEventListener("storage", onStorage); observer.disconnect(); };
  }, []);

  // ── SIDEBAR COLLAPSE ────────────────────────────────────────────────
  const [sideCollapsed, setSideCollapsed] = useState(() => {
    const stored = localStorage.getItem("ceoSideCollapsed_v2");
    return stored === null ? true : stored === "true";
  });
  useEffect(() => { localStorage.setItem("ceoSideCollapsed_v2", String(sideCollapsed)); }, [sideCollapsed]);

  // ── ONGLETS ET PREMIER AFFICHAGE ────────────────────────────────────
  const pages = useMemo(() => mountedSalesPages(role, current), [role, current]);
  const [done, setDone] = useState({});
  const onReady = useMemo(() => Object.fromEntries(Object.keys(SALES_PAGE_ROLES).map(
    (id) => [id, () => setDone((d) => (d[id] ? d : { ...d, [id]: true }))],
  )), []);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (pages.every((id) => done[id])) setOpen(true); }, [pages, done]);
  const currentReady = !!done[current];
  useEffect(() => {
    if (!currentReady) return undefined;
    const t = setTimeout(() => setOpen(true), GRACE_MS);
    return () => clearTimeout(t);
  }, [currentReady]);
  useEffect(() => { const t = setTimeout(() => setOpen(true), MAX_WAIT_MS); return () => clearTimeout(t); }, []);

  // Changer d'onglet repart du haut : la hauteur de défilement de l'onglet quitté n'a pas de sens sur le suivant.
  useEffect(() => { window.scrollTo(0, 0); }, [current]);

  const C = useMemo(() => getColors(darkMode), [darkMode]);
  const visibleSections = useMemo(() => getVisibleSections(SIDEBAR_SECTIONS, role), [role]);

  const handleSidebarTabClick = (tabId) => {
    if (tabId === "sales_team" && current === "sales_team") return;
    openDashboardTab(navigate, role, tabId);
  };

  if (!allowed) return null;

  return (
    <>
      {!open && <PageLoading />}
      <div
        className="ceo-page"
        style={{
          display: open ? "flex" : "none",
          minHeight: "100vh",
          background: darkMode ? "#13141b" : "#ffffff",
          fontFamily: "Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
          WebkitFontSmoothing: "antialiased",
          MozOsxFontSmoothing: "grayscale",
          textRendering: "optimizeLegibility",
        }}
      >
        <style>{`
          .ceo-side { transition: width 0.22s cubic-bezier(0.4,0,0.2,1); }
          .ceo-side-item { transition: background 0.12s ease; }
          .ceo-side-item:hover { background: ${darkMode ? "rgba(255,255,255,0.05)" : "#f5f5f4"}; }
          .ceo-icon-btn { transition: background 0.12s, color 0.12s; }
          .ceo-icon-btn:hover { background: ${darkMode ? "rgba(255,255,255,0.05)" : "#f5f5f4"}; }
          .ceo-side-scroll::-webkit-scrollbar { width: 10px; }
          .ceo-side-scroll::-webkit-scrollbar-thumb { background: transparent; border-radius: 4px; border: 2px solid transparent; background-clip: padding-box; }
          .ceo-side-scroll:hover::-webkit-scrollbar-thumb { background: ${darkMode ? "rgba(255,255,255,0.18)" : "rgba(55,53,47,0.16)"}; background-clip: padding-box; }
          .ceo-side-scroll::-webkit-scrollbar-track { background: transparent; }
        `}</style>

        <div style={{ position: "sticky", top: 0, alignSelf: "flex-start", height: "100vh", display: "flex" }}>
          <Sidebar
            width={sideCollapsed ? 56 : 260}
            collapsed={sideCollapsed}
            onToggle={() => setSideCollapsed((v) => !v)}
            sections={visibleSections}
            activeTab="sales_team"
            setActiveTab={handleSidebarTabClick}
            C={C}
            darkMode={darkMode}
            setDarkMode={setDarkMode}
          />
        </div>

        <div className={`sx-space${darkMode ? " is-dark" : ""}`}>
          {pages.map((id) => {
            const Panel = PANELS[id];
            return (
              <div key={id} hidden={id !== current}>
                <Panel active={id === current} shown={open} darkMode={darkMode} C={C} onReady={onReady[id]} />
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
