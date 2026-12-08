// src/components/shared/Sidebar/Sidebar.jsx
//
// Sidebar Notion-style partagée par les pages de l'écosystème CEO. Depuis le 09/11/2026 elle remplace aussi la
// navbar : notifications en haut (ligne rouge tant qu'il reste à lire, liste ouverte dans le menu), profil, mode
// sombre et déconnexion en bas. Historique : partagée d'abord par 5 pages :
//   CeoDashboard, CeoSheetView, CeoDispatchView, CeoLeaderboardView,
//   AcquisitionDirectorDashboard.
//
// Extrait initialement depuis CeoDashboard.jsx (commentaire historique
// avait flag "extraire au 3e usage"; on était à 5).
//
// Le composant attend :
//   - sections : déjà construites côté caller (voir SIDEBAR_SECTIONS dans
//     CeoDashboard.jsx — généré depuis SIDEBAR_TABS, spécifique au métier
//     Owner). On garde la responsabilité métier côté CeoDashboard, le shared
//     ne fait QUE le rendu.
//   - C       : palette { bg, text, muted, border, ... } — typiquement
//                getColors(darkMode) côté caller.
//   - darkMode : booléen pour les hover styles
//   - activeTab + setActiveTab : routing/state côté caller
//   - width / collapsed / onToggle : pilotage de la largeur animée
//
// Ton Owner (docs/STYLE-OWNER.md) : en mode clair le menu porte sa propre palette chaude (OWNER_C), quelle que soit
// celle de la page, avec les formes et le mouvement du menu de la page Finance (règles `.ceo-side.is-owner` de
// Sidebar.css). Dev 10/11/2026 : « le menu de gauche, pour tout le monde, peu importe le rôle, on va aller sur ce
// style-là ». Le mode sombre garde la palette C de la page.
//
// Les classes CSS `.ceo-side`, `.ceo-side-item`, `.ceo-side-scroll`,
// `.ceo-icon-btn` sont conservées telles quelles (déjà injectées dans le
// `<style>` de chaque page hôte).

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ChevronDown, Ticket } from "lucide-react";
import RefIcon from "../icons/RefIcon.jsx";
import OwnerMark from "./OwnerMark.jsx";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import apiClient from "../../../services/apiClient";
import useGlobalNotifications from "./useGlobalNotifications.js";
import { NotificationsPanel, NotificationsRow } from "./SidebarNotifications.jsx";
import { panelMemory } from "./panelMemory.js";
import { FOLD_MS, levelMotion } from "./notificationMotion.js";
import NotificationIsland from "./NotificationIsland.jsx";
import { markOpened } from "./openedNotifications.js";
import { myPages } from "../../../navigation/myPages.js";
import { otherPagesSection } from "../../../navigation/dashboardMenu.jsx";
import SidebarProfile from "./SidebarProfile.jsx";
import { hasAdsManagementGrant } from "../../../utils/sidebarPermissions.js";
import SidebarAvailability from "./SidebarAvailability.jsx";
import { usesDashboardOnlyNavbar } from "../../../utils/dashboardAudience.js";
import { isTypingTarget } from "../../../utils/typingTarget.js";
import { homeRouteFor } from "../../../navigation/home.js";
import { mailboxAccess } from "../../../pages/Mail/mailModel.js";
import MailPanel, { useMailPanel } from "./MailPanel.jsx";
import "./Sidebar.css";

// État de survol PERSISTANT entre les navigations. Sur les dashboards CEO/Acquisition, chaque
// onglet est une ROUTE distincte : cliquer un onglet remonte toute la page (donc la Sidebar).
// Sans persistance, la barre se replierait juste après un clic alors que la souris est encore
// dessus (onMouseEnter ne re-déclenche pas sur un élément monté sous le curseur) -> incohérent.
// On garde l'état au niveau module : au remontage, la barre reste ouverte si on la survolait.
let railHovered = false;

// Roue crantée, sans couleur comme les autres icônes du menu.
const SETTINGS_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

// Timings (motion design). Un menu de nav = utilitaire : le mouvement doit s'effacer, ne laisser
// que la vitesse. Pas de ressort (traîne de stabilisation = sensation de lenteur), pas de rebond.
// Ease-out court et net. Ouverture vive, fermeture encore plus rapide (les sorties sont + rapides
// que les entrées). easeOutExpo : gros déplacement immédiat puis pose douce.
const OPEN_T = { duration: 0.06, ease: [0.16, 1, 0.3, 1] };
const CLOSE_T = { duration: 0.08, ease: [0.16, 1, 0.3, 1] };
// Ton Owner : le menu se déplie comme celui de la page Finance (300 ms, sortie douce).
const OWNER_T = { duration: 0.3, ease: [0.22, 1, 0.36, 1] };
// Palette du menu en mode clair : toile grège, encre chaude (docs/STYLE-OWNER.md).
// Teintes relevées au pixel sur la référence Notion du dev (08/12/2026) : toile #faf8f6, entrée active #efedec.
const OWNER_C = { bg: "#faf8f6", surface: "#faf8f6", border: "#eceae8", text: "#282826", muted: "#9b9997", subtle: "#efedec", secondary: "#5a5855", accent: "#2b2927" };
// Sombre (dev 08/12/2026 : « le dark mode doit ressembler à ça », capture Notion sombre) : gris neutres, menu #202020 sur
// une page #191919, survol et élément actif #2c2c2c, texte #d4d4d4, icônes #9b9b9b. Plus aucun bleu.
const OWNER_DARK_C = { bg: "#202020", surface: "#202020", border: "#2f2f2f", text: "#d4d4d4", muted: "#9b9b9b", subtle: "#2c2c2c", secondary: "#9b9b9b", accent: "#e6e6e6" };
const EXPANDED_W = 260;   // largeur de la barre dépliée au survol
const NOTIF_W = 380;      // largeur le temps de lire les notifications

// ── Layout perso de la sidebar (ordre sections + items), fusionné avec le défaut ──
// Les sections/items absents du layout sauvegardé sont AJOUTÉS à la fin -> rien perdu
// si le catalogue de pages évolue plus tard.
function applyLayout(sections, layout) {
  if (!layout || !Array.isArray(layout.sections)) return sections;
  const byKey = new Map(sections.map((s) => [s.key, s]));
  const out = [];
  layout.sections.forEach((k) => { if (byKey.has(k)) { out.push(byKey.get(k)); byKey.delete(k); } });
  sections.forEach((s) => { if (byKey.has(s.key)) out.push(s); });
  return out.map((sec) => {
    const order = (layout.items || {})[sec.key];
    if (!Array.isArray(order)) return sec;
    const bi = new Map(sec.items.map((it) => [it.id, it]));
    const oi = [];
    order.forEach((id) => { if (bi.has(id)) { oi.push(bi.get(id)); bi.delete(id); } });
    sec.items.forEach((it) => { if (bi.has(it.id)) oi.push(it); });
    return { ...sec, items: oi };
  });
}
function buildLayout(sections) {
  return {
    sections: sections.map((s) => s.key),
    items: Object.fromEntries(sections.map((s) => [s.key, s.items.map((it) => it.id)])),
  };
}

export default function Sidebar({ width, collapsed, onToggle, sections, activeTab, setActiveTab, C: pageC, darkMode, setDarkMode, headerExtra, onSamePageView }) {
  // Les tableaux de bord n'affichent que leurs propres onglets, sans « Mes pages » (dev 10/11/2026 : « mon menu de
  // gauche est hyper long »). « Mes pages » vit sur les pages hors tableau de bord (PageWithSidebar, SheetSidebar).
  // Survol = dépliage automatique (réactif) : si la barre est repliée, la survoler
  // l'ouvre (largeur étendue + labels) ; en sortir la referme. Le bouton de pin
  // (onToggle/collapsed) reste prioritaire : barre épinglée ouverte = toujours ouverte.
  const owner = !darkMode;
  // Boîte mail (dev 08/12/2026) : l'entrée n'apparaît que si le serveur a ouvert la boîte de la personne.
  const [hasMail, setHasMail] = useState(false);
  useEffect(() => { let alive = true; mailboxAccess().then((ok) => { if (alive) setHasMail(ok); }); return () => { alive = false; }; }, []);
  const mailPanel = useMailPanel();
  const mailButton = useRef(null);
  const C = useMemo(() => ({ ...pageC, ...(owner ? OWNER_C : OWNER_DARK_C) }), [owner, pageC]);
  const reduced = useReducedMotion();
  const [hovered, setHovered] = useState(() => railHovered);
  const setHover = (v) => { railHovered = v; setHovered(v); };
  // Notifications : la liste s'ouvre dans le menu, qui reste déplié et s'élargit le temps de la lecture.
  const navigate = useNavigate();
  const notifs = useGlobalNotifications();
  // Ouverte, la liste le reste en ouvrant une notification et d'une page à l'autre (dev 21/11/2026 : « je ne reste pas
  // sur la notification à gauche, ça se ferme automatiquement »). Elle se ferme par la flèche, la cloche ou Échap.
  const [notifOpen, setNotifOpen] = useState(() => panelMemory.open);
  // Accès servis par le serveur (Paramètres, accès nominatifs) relus une fois par chargement (04/12/2026) : sur une page
  // sans garde de session (Suivi des ventes), ils dataient sinon de la dernière connexion et un accès ajouté depuis restait
  // caché.
  const [, setSessionRead] = useState(0);
  useEffect(() => {
    let live = true;
    apiClient.refreshSessionOnce().then(() => { if (live) setSessionRead((n) => n + 1); });
    return () => { live = false; };
  }, []);
  // La même liste se déploie aussi dans l'île, en haut de la page (dev 07/12/2026 : « checker mes lus et non lus
  // directement depuis la barre en haut »). Une seule des deux est ouverte à la fois ; celle de l'île se replie quand on
  // ouvre une notification (elle couvrirait ce qu'on vient d'ouvrir) et ne suit pas d'une page à l'autre.
  const [islandOpen, setIslandOpen] = useState(false);
  useEffect(() => {
    panelMemory.open = notifOpen;
    if (!notifOpen && !islandOpen) { panelMemory.current = null; panelMemory.shown = false; panelMemory.bin = false; panelMemory.scroll = 0; panelMemory.expanded = {}; notifs.rest(); }
  }, [notifOpen, islandOpen]);   // eslint-disable-line react-hooks/exhaustive-deps -- `rest` ne change pas
  const asideRef = useRef(null);
  const effCollapsed = collapsed && !hovered && !notifOpen;
  const effWidth = notifOpen ? NOTIF_W : (collapsed && hovered) ? EXPANDED_W : width;
  useEffect(() => {
    if (!notifOpen) return undefined;
    // Échap ferme la liste seulement si la personne y est (ou nulle part) : fermer une fenêtre de la page ne la ferme plus.
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const at = document.activeElement;
      if (at && at !== document.body && !asideRef.current?.contains(at)) return;
      focusIntent.current = "bell";
      setNotifOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [notifOpen]);
  // Raccourci Shift+S → Tracking Sheet, repris de la navbar (jamais pendant une saisie, seulement si l'accès existe).
  useEffect(() => {
    const onKey = (e) => {
      if (e.shiftKey && e.key === "S" && !isTypingTarget(document.activeElement) && apiClient.hasAccess("tracking_sheet")
        && window.location.pathname !== "/tracking-sheet") {
        e.preventDefault();
        navigate("/tracking-sheet");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
  // En-tête sous le logo : celui de la page (la sheet y met la dispo du sales qu'elle affiche) ; à défaut, la dispo
  // de la personne connectée, comme la navbar la montrait sur chaque page (le back décide qui la voit), sauf pour
  // les comptes « tableau de bord seul » (dashboardAudience.js), à qui la navbar ne la montrait pas.
  const header = headerExtra
    || (usesDashboardOnlyNavbar(apiClient.getUser()) ? null : (c) => <SidebarAvailability C={C} darkMode={darkMode} collapsed={c} />);
  // Chaque ouverture repart sur « Non lues » (dev 21/11/2026).
  const toggleNotifs = () => {
    if (!notifOpen && notifs.view !== "unread") notifs.setView("unread");
    focusIntent.current = notifOpen ? "bell" : "panel";
    setIslandOpen(false);
    setNotifOpen((o) => !o);
  };
  const toggleIsland = (open) => {
    if (open && notifs.view !== "unread") notifs.setView("unread");
    setIslandOpen(open);
  };
  // Clavier : à l'ouverture le focus entre dans la liste (onglet choisi), à la fermeture il revient sur la cloche. Pas au
  // retour de la liste sur une nouvelle page (le focus n'est pas volé).
  const focusIntent = useRef(null);
  useEffect(() => {
    const intent = focusIntent.current;
    focusIntent.current = null;
    if (intent === "panel") requestAnimationFrame(() => document.querySelector(".sb-notif-tabs .is-on")?.focus());
    if (intent === "bell") requestAnimationFrame(() => document.querySelector(".sb-notif-btn")?.focus());
  }, [notifOpen]);
  // « Autres pages » des rôles à tableau de bord : repliée, ouverte d'elle-même quand on est sur l'une d'elles.
  const { pathname } = useLocation();
  const others = useMemo(() => {
    const role = apiClient.getUser()?.role;
    const sec = otherPagesSection(role, myPages(undefined, null), sections);
    return sec && sec.items.some((i) => i.path === pathname) ? { ...sec, collapsed: false } : sec;
  }, [sections, pathname]);
  // Ouvrir ne marque plus lu (dev 07/12/2026) : la notification reste dans « Non lues » jusqu'à « Marquer comme lue ».
  const openNotification = (n, target) => {
    if (!target) return;
    markOpened(n.id);
    // Une vue de la page où l'on est déjà (ex. « Voir le pool » depuis la sheet) : la page change de vue elle-même, car
    // elle ne relit l'adresse qu'à son ouverture (`onSamePageView`, fourni par le menu des sheets).
    const url = new URL(target, window.location.origin);
    if (url.pathname === window.location.pathname && url.searchParams.get("view") && onSamePageView?.(url.searchParams.get("view"))) return;
    navigate(target);   // la liste reste ouverte sur la notification
  };
  // Depuis l'île (dev 07/12/2026 : « aucune notion de transition ») : elle se replie d'abord, la page change quand elle
  // est rangée. Le menu, et l'île avec lui, remontent à chaque page : un repli encore en cours serait coupé net.
  // C'est la fin du repli qui ouvre la page (`onSettled`), pas un délai compté à part ; le délai n'est qu'un filet.
  const leaving = useRef(null);
  useEffect(() => () => clearTimeout(leaving.current?.timer), []);
  const leave = () => {
    const l = leaving.current;
    if (!l) return;
    leaving.current = null;
    clearTimeout(l.timer);
    openNotification(l.n, l.target);
  };
  const openFromIsland = (n, target) => {
    if (!target) return;
    clearTimeout(leaving.current?.timer);
    leaving.current = { n, target, timer: setTimeout(leave, reduced ? 0 : FOLD_MS + 400) };
    setIslandOpen(false);
  };
  // Mode sombre : l'état de la page (setDarkMode) et la préférence partagée (localStorage + classe dark-mode,
  // que les pages relisent).
  const toggleDark = () => {
    const next = !darkMode;
    if (setDarkMode) setDarkMode(next);
    try { localStorage.setItem("darkMode", String(next)); } catch { /* stockage indisponible */ }
    document.body.classList.toggle("dark-mode", next);
    document.documentElement.classList.toggle("dark-mode", next);
  };
  // Le LAYOUT (labels + centrage icônes) suit un état RETARDÉ : à la fermeture, les labels restent
  // rendus pendant que le panneau rétrécit (l'overflow:hidden les rogne -> le panneau "avale" le
  // texte, cohérent), puis on bascule en mode replié à la fin de l'animation. À l'ouverture, direct.
  const [renderCollapsed, setRenderCollapsed] = useState(() => collapsed && !railHovered);
  useEffect(() => { if (!effCollapsed) setRenderCollapsed(false); }, [effCollapsed]);

  // Backstop cross-navigateur du survol. Après un remontage de la barre SOUS le curseur (clic sur
  // un onglet-route), Chrome ne déclenche PAS onMouseLeave (pas d'onMouseEnter apparié sur un
  // élément monté sous la souris) -> la barre resterait ouverte. Safari, lui, le faisait par
  // géométrie. On corrige d'après la position réelle du curseur : la barre est pleine hauteur et
  // ancrée à gauche, donc seul X compte. Hystérésis (ouvre dans le rail replié <= width, ferme au
  // sortir du panneau étendu > EXPANDED_W) pour éviter toute oscillation pendant l'animation.
  // Actif uniquement en mode épinglé-replié (sinon pas de logique de survol).
  useEffect(() => {
    if (!collapsed) return undefined;
    const onMove = (e) => {
      if (notifOpen) return; // liste ouverte : le menu reste déplié
      const inside = e.clientX <= (railHovered ? EXPANDED_W : width);
      if (inside !== railHovered) setHover(inside);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapsed, width, notifOpen]);

  // ── Layout réordonnable (drag-and-drop) persistant PAR COMPTE ──
  // Layout perso mis en CACHE localStorage -> appliqué SYNCHRONE au montage : à chaque navigation
  // la barre remonte directement dans le bon ordre, plus de flash "ordre par défaut -> ordre perso"
  // quand le GET /sidebar-layout répond en différé (c'était la cause du réarrangement des items).
  const LAYOUT_CACHE_KEY = "ceoSidebarLayout:" + (apiClient.getUser()?.email || "x");
  const readCachedLayout = () => { try { return JSON.parse(localStorage.getItem(LAYOUT_CACHE_KEY) || "null"); } catch { return null; } };
  const layoutRef = useRef(readCachedLayout());
  const [ordered, setOrdered] = useState(() => applyLayout(sections, layoutRef.current));
  useEffect(() => {
    let alive = true;
    apiClient.get("/api/v1/me/sidebar-layout")
      .then((d) => {
        if (!alive) return;
        const l = (d && d.layout) || null;
        layoutRef.current = l;
        try { localStorage.setItem(LAYOUT_CACHE_KEY, JSON.stringify(l)); } catch { /* quota */ }
        setOrdered(applyLayout(sections, l));
      })
      .catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setOrdered(applyLayout(sections, layoutRef.current)); }, [sections]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const persist = (next) => { const l = buildLayout(next); layoutRef.current = l; try { localStorage.setItem(LAYOUT_CACHE_KEY, JSON.stringify(l)); } catch { /* quota */ } apiClient.put("/api/v1/me/sidebar-layout", l).catch(() => {}); };
  const onDragEnd = (e) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const type = String(active.id).split(":")[0];
    setOrdered((prev) => {
      if (type === "sec") {
        const oi = prev.findIndex((s) => "sec:" + s.key === active.id);
        const ni = prev.findIndex((s) => "sec:" + s.key === over.id);
        if (oi < 0 || ni < 0) return prev;
        let next = arrayMove(prev, oi, ni);
        const ri = next.findIndex((s) => s.key === "recent");
        if (ri > 0) next = arrayMove(next, ri, 0); // Récentes reste épinglé en tête
        persist(next);
        return next;
      }
      if (type === "it") {
        const si = prev.findIndex((s) => s.items.some((it) => "it:" + it.id === active.id));
        if (si < 0) return prev;
        const sec = prev[si];
        const oi = sec.items.findIndex((it) => "it:" + it.id === active.id);
        const ni = sec.items.findIndex((it) => "it:" + it.id === over.id);
        if (ni < 0) return prev; // pas de saut inter-section
        const items = arrayMove(sec.items, oi, ni);
        const next = prev.map((s, i) => (i === si ? { ...s, items } : s));
        persist(next);
        return next;
      }
      return prev;
    });
  };

  return (
    <>
      {/* Spacer : réserve la largeur repliée dans le flux -> les éléments de la page ne bougent JAMAIS. */}
      <div style={{ width, flexShrink: 0, alignSelf: 'stretch' }} aria-hidden />
      {createPortal(
      <motion.aside
        ref={asideRef}
        className={`ceo-side${darkMode ? " is-dark" : ""}${owner ? " is-owner" : ""}`}
        // Dépliée par-dessus la page (survol, notifications) : le ton Owner lui donne alors son relief.
        data-floating={collapsed && !renderCollapsed ? "true" : undefined}
        animate={{ width: effWidth }}
        initial={false}
        transition={owner ? (reduced ? { duration: 0 } : OWNER_T) : effCollapsed ? CLOSE_T : OPEN_T}
        onAnimationComplete={() => { if (effCollapsed) setRenderCollapsed(true); }}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        // Clavier (audit du 23/11/2026) : le rail replié s'ouvre quand le focus y entre au clavier, comme au survol, et se
        // replie quand il en sort ; sinon on parcourait des icônes sans leurs noms.
        onFocus={(e) => { if (collapsed && e.target.matches?.(":focus-visible")) setHover(true); }}
        onBlur={(e) => { if (collapsed && !e.currentTarget.contains(e.relatedTarget)) setHover(false); }}
        style={{
          // overlay : la barre étendue passe PAR-DESSUS le contenu (pas de reflow de la page)
          position: 'fixed', left: 0, top: 0, height: '100vh', zIndex: 40,
          // police explicite (le portal vers body lui ferait perdre celle de .ceo-page) :
          // identique au menu de gauche de la TrackingSheet Sales.
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
          background: C.bg,
          borderRight: `1px solid ${C.border}`,
          '--sb-bg': C.bg, '--sb-text': C.text, '--sb-muted': C.muted, '--sb-border': C.border,
          '--sb-subtle': C.subtle, '--sb-secondary': C.secondary, '--sb-accent': C.accent,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: renderCollapsed ? 'none' : (darkMode ? '4px 0 24px rgba(0,0,0,0.45)' : '4px 0 24px rgba(16,24,40,0.10)'),
        }}
      >
      {/* Scroll invisible : on peut scroller le menu, mais jamais de barre visible
          (source unique ici, prime sur le CSS .ceo-side-scroll des vues wrapper). */}
      <style>{`
        .ceo-side-scroll::-webkit-scrollbar { width: 0 !important; height: 0 !important; display: none !important; }
        .ceo-side-scroll { scrollbar-width: none !important; -ms-overflow-style: none !important; }
      `}</style>
      <div style={{ flexShrink: 0 }}>
        <WorkspaceHeader collapsed={renderCollapsed} C={C} />
        {/* Contenu propre à la page sous l'en-tête (ex. disponibilité des sales), rendu selon l'état replié. */}
        {header && <div className="sb-header-extra">{header(renderCollapsed)}</div>}
        <IconRow collapsed={renderCollapsed} C={C} onHome={() => navigate(homeRouteFor(apiClient.getUser()?.role))}
          mail={hasMail ? { onClick: mailPanel.toggle, open: mailPanel.open, ref: mailButton } : null} />
        <NotificationsRow collapsed={renderCollapsed} unread={notifs.unreadCount} open={notifOpen} onToggle={toggleNotifs} />
      </div>

      {/* Menu ⇄ liste des notifications : on entre dans la liste par la droite, on revient au menu par la gauche
          (notificationMotion.js). Rien ne joue au montage : d'une page à l'autre, ce qui était là reste là. */}
      <div className="sb-level-stage">
      <AnimatePresence mode="popLayout" initial={false}>
      {notifOpen ? (
        <motion.div key="notifs" className="sb-level" variants={levelMotion(1, reduced)} initial="hidden" animate="shown" exit="gone">
        <NotificationsPanel items={notifs.items} recent={notifs.recent} unreadCount={notifs.unreadCount} total={notifs.total} view={notifs.view} sort={notifs.sort} onSort={notifs.setSort}
          onView={notifs.setView} onMore={notifs.showMore} loading={notifs.loading} failed={notifs.failed} onRetry={notifs.retry} onOpen={openNotification}
          onMarkRead={notifs.markRead} onReadAll={notifs.markAllRead} onDismiss={notifs.dismiss} toast={notifs.toast}
          trash={notifs.trash} trashKnown={notifs.trashKnown} onRestore={notifs.restore} onOpenTrash={notifs.openTrash}
          onClose={() => { focusIntent.current = "bell"; setNotifOpen(false); }} />
        </motion.div>
      ) : (
      <motion.nav key="menu" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 0' }} className="sb-level ceo-side-scroll"
        variants={levelMotion(-1, reduced)} initial="hidden" animate="shown" exit="gone">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={ordered.map((s) => 'sec:' + s.key)} strategy={verticalListSortingStrategy}>
            {ordered.map((sec) => (
              <SidebarSection
                key={sec.key}
                section={sec}
                collapsed={renderCollapsed}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                C={C}
                darkMode={darkMode}
                draggable={sec.key !== 'recent'}
              />
            ))}
          </SortableContext>
        </DndContext>
        {others && !renderCollapsed && (
          <SidebarSection key={others.key} section={others} collapsed={false} activeTab={others.items.find((i) => i.path === pathname)?.id || null}
            setActiveTab={(id) => { const page = others.items.find((i) => i.id === id); if (page && page.path !== pathname) navigate(page.path); }}
            C={C} darkMode={darkMode} draggable={false} />
        )}
      </motion.nav>
      )}
      </AnimatePresence>
      </div>

      <div style={{ flexShrink: 0 }}>
        {/* Tickets (dev 08/12/2026) : les demandes au pôle tech, pour tout le monde. Paramètres (dev 03/12/2026) : dessous,
            pour l'instant aux seuls comptes que le serveur ouvre à la page Gestion des ads (connexion de Claude). */}
        <div className="sb-settings">
          <SidebarItem item={{ id: 'tickets', label: 'Tickets', icon: <Ticket size={18} strokeWidth={2} aria-hidden="true" /> }} collapsed={renderCollapsed}
            active={pathname === '/tickets'} onClick={() => { if (pathname !== '/tickets') navigate('/tickets'); }}
            C={C} darkMode={darkMode} />
          {hasAdsManagementGrant() && (
            <SidebarItem item={{ id: 'settings', label: 'Paramètres', icon: SETTINGS_ICON }} collapsed={renderCollapsed}
              active={pathname === '/parametres'} onClick={() => { if (pathname !== '/parametres') navigate('/parametres'); }}
              C={C} darkMode={darkMode} />
          )}
        </div>
        <SidebarProfile collapsed={renderCollapsed} darkMode={darkMode} onToggleDark={toggleDark} />
        <SidebarFooter collapsed={renderCollapsed} onToggle={onToggle} C={C} />
      </div>
      </motion.aside>,
      document.body)}
      {hasMail && <MailPanel panel={mailPanel} left={effWidth} darkMode={darkMode} triggerRef={mailButton} />}
      {/* Île des notifications (07/12/2026) : la cloche du haut de page. Elle se déploie sur la même liste que le menu. */}
      <NotificationIsland items={notifs.items} unreadCount={notifs.unreadCount} loading={!notifs.loaded} hidden={notifOpen} left={width} darkMode={darkMode}
        panel={islandOpen && !notifOpen} onPanel={toggleIsland}
        onOpen={openFromIsland} onSettled={(kind) => { if (kind === "pill") leave(); }} onMarkRead={(ids) => notifs.markRead(ids)}>
        <NotificationsPanel island items={notifs.items} recent={notifs.recent} unreadCount={notifs.unreadCount} total={notifs.total} view={notifs.view} sort={notifs.sort} onSort={notifs.setSort}
          onView={notifs.setView} onMore={notifs.showMore} loading={notifs.loading} failed={notifs.failed} onRetry={notifs.retry}
          onOpen={openFromIsland}
          onMarkRead={notifs.markRead} onReadAll={notifs.markAllRead} onDismiss={notifs.dismiss} toast={notifs.toast}
          trash={notifs.trash} trashKnown={notifs.trashKnown} onRestore={notifs.restore} onOpenTrash={notifs.openTrash}
          onClose={() => setIslandOpen(false)} />
      </NotificationIsland>
    </>
  );
}

function WorkspaceHeader({ collapsed, C }) {
  return (
    <div style={{
      padding: collapsed ? '10px 8px' : '10px 8px 6px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 6,
    }}>
      <button
        className="ceo-icon-btn sb-brand"
        style={{
          flex: 1,
          display: 'flex', alignItems: 'center', gap: 10,
          justifyContent: collapsed ? 'center' : 'flex-start',
          padding: collapsed ? '5px 6px' : '5px 7px',
          borderRadius: 4,
          border: 'none', background: 'transparent', cursor: 'pointer',
          fontFamily: 'inherit', textAlign: 'left', color: C.text,
          minWidth: 0,
        }}
      >
        {/* Le sigle seul, sans cadre, à la couleur de l'encre : son axe tombe sur celui des pictos du menu. */}
        <OwnerMark size={24} className="sb-brand-mark" />
        {!collapsed && (
          <>
            <span className="sb-brand-name" style={{
              fontSize: 14.5, fontWeight: 600, color: C.text,
              letterSpacing: '-0.015em',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              Owner Technology
            </span>
            <ChevronDown size={14} style={{ color: C.muted, flexShrink: 0, marginLeft: 'auto' }} />
          </>
        )}
      </button>
    </div>
  );
}

// Maison et bulle pleines, redessinées d'après la maquette Figma du dev (08/12/2026 : « améliore un peu nos icônes avec
// ces icônes-là […] pixel au pixel près ») : toit à débord et cheminée, porte découpée ; bulle ronde, queue en bas à gauche.
const HOME_FILLED = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M11.4 3.4a.9.9 0 0 1 1.2 0l3.9 3.3V5a.6.6 0 0 1 .6-.6h1.4a.6.6 0 0 1 .6.6v4.1l2.3 1.9a.8.8 0 0 1-.5 1.4H19v7.4a1.2 1.2 0 0 1-1.2 1.2h-3.6v-5.4a.8.8 0 0 0-.8-.8h-2.8a.8.8 0 0 0-.8.8V21H6.2A1.2 1.2 0 0 1 5 19.8v-7.4H3.1a.8.8 0 0 1-.5-1.4Z" />
  </svg>
);
const BUBBLE_FILLED = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 3.6c-5.2 0-9.3 3.4-9.3 7.7 0 2.3 1.2 4.3 3.1 5.7-.2 1.3-.8 2.5-1.6 3.4-.2.3 0 .7.4.7 2-.1 3.8-.8 5-1.9.8.2 1.6.3 2.4.3 5.2 0 9.3-3.4 9.3-7.9S17.2 3.6 12 3.6Z" />
  </svg>
);

// Boîte de réception (dev 08/12/2026 : « tu dois le mettre à la place de recherche, qui est inutile actuellement ») :
// la loupe sort, l'icône de la boîte prend sa place pour les comptes dont le serveur a ouvert la boîte.
function IconRow({ collapsed, C, onHome, mail }) {
  const items = [
    { key: 'home',   icon: HOME_FILLED,                 label: 'Accueil', onClick: onHome },
    { key: 'chat',   icon: BUBBLE_FILLED,               label: 'Discussions' },
    ...(mail ? [{ key: 'mail', icon: <RefIcon name="inbox" size={18} />, label: 'Boîte de réception', onClick: mail.onClick, pressed: mail.open, ref: mail.ref }] : []),
  ];
  return (
    <div style={{
      display: collapsed ? 'flex' : 'grid',
      flexDirection: collapsed ? 'column' : undefined,
      gridTemplateColumns: collapsed ? undefined : `repeat(${items.length}, 1fr)`,
      gap: 2,
      padding: collapsed ? '4px 8px 8px' : '0 8px 6px',
    }}>
      {items.map((it) => (
        <button
          key={it.key}
          ref={it.ref}
          type="button"
          className="ceo-icon-btn"
          title={it.label}
          aria-label={it.label}
          aria-pressed={it.pressed}
          data-pressed={it.pressed ? 'true' : undefined}
          onClick={it.onClick}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            gap: 8,
            padding: '6px 0',
            borderRadius: 4,
            border: 'none', background: 'transparent', cursor: 'pointer',
            color: C.muted, fontFamily: 'inherit',
          }}
        >
          {it.icon}
        </button>
      ))}
    </div>
  );
}

function SidebarSection({ section, collapsed, activeTab, setActiveTab, C, darkMode, draggable = false }) {
  const [open, setOpen] = useState(() => !section.collapsed);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: 'sec:' + section.key, disabled: !draggable });
  const dragStyle = draggable ? { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1, position: 'relative', zIndex: isDragging ? 50 : undefined } : undefined;
  const handleProps = draggable ? { ...attributes, ...listeners } : {};
  // Catégorie du menu (Ressources humaines, Acquisition, Finance, Produit) : un filet au-dessus, son icône et son nom en
  // clair, sans couleur (dev 03/12/2026 : « une vraie séparation des sections »). Les autres sections gardent leur libellé.
  const headed = Boolean(section.heading);
  return (
    <div ref={draggable ? setNodeRef : undefined} className={headed ? 'sb-sec is-headed' : 'sb-sec'}
      style={{ padding: collapsed ? '4px 6px' : '4px 8px', ...dragStyle }}>
      {!collapsed && headed && (
        <button className="sb-sec-head" onClick={() => setOpen((o) => !o)} aria-expanded={open} {...handleProps}
          style={{ cursor: draggable ? 'grab' : 'pointer' }}>
          <span className="sb-sec-head-ic">{section.icon}</span>
          <span className="sb-sec-head-txt">{section.heading}</span>
          <ChevronDown size={13} className="sb-sec-head-chev" style={{ transform: open ? 'rotate(0deg)' : 'rotate(-90deg)' }} />
        </button>
      )}
      {/* Le haut du menu (Dashboard, Ma Tracking Sheet) n'a pas de titre : « Récentes » ne disait pas ce qu'il contient. */}
      {!collapsed && !headed && section.key !== 'recent' && (
        <button
          className="sb-sec-label"
          onClick={() => setOpen((o) => !o)}
          {...handleProps}
          style={{
            width: '100%',
            display: 'flex', alignItems: 'center', gap: 4,
            padding: '4px 6px',
            border: 'none', background: 'transparent', cursor: draggable ? 'grab' : 'pointer',
            fontFamily: 'inherit',
            color: C.muted,
            fontSize: 12, fontWeight: 600,
            letterSpacing: '0.01em',
            borderRadius: 4,
            textTransform: 'uppercase',
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2c2c2c' : '#f5f5f4'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
        >
          <ChevronDown
            size={12}
            style={{
              transform: open ? 'rotate(0deg)' : 'rotate(-90deg)',
              transition: 'transform 0.15s ease',
              color: C.muted,
            }}
          />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {section.label}
          </span>
        </button>
      )}

      <AnimatePresence initial={false}>
        {(open || collapsed) && (
          <motion.div
            key="items"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 2 }}>
              {draggable ? (
                <SortableContext items={section.items.map((it) => 'it:' + it.id)} strategy={verticalListSortingStrategy}>
                  {section.items.map((item) => (
                    <SortableItem key={item.id} item={item} collapsed={collapsed} active={activeTab === item.id} onClick={() => setActiveTab(item.id)} C={C} darkMode={darkMode} />
                  ))}
                </SortableContext>
              ) : (
                section.items.map((item) => (
                  <SidebarItem key={item.id} item={item} collapsed={collapsed} active={activeTab === item.id} onClick={() => setActiveTab(item.id)} C={C} darkMode={darkMode} />
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SidebarItem({ item, collapsed, active, onClick, C, darkMode }) {
  return (
    <button
      className="ceo-side-item"
      title={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      aria-disabled={item.disabled || undefined}
      onClick={onClick}
      style={{
        opacity: item.disabled ? 0.45 : 1,
        display: 'flex', alignItems: 'center', gap: 8,
        padding: collapsed ? '6px 0' : '4px 6px',
        justifyContent: collapsed ? 'center' : 'flex-start',
        border: 'none',
        background: active ? (darkMode ? '#2c2c2c' : '#eeeeec') : 'transparent',
        cursor: item.disabled ? 'default' : 'pointer',
        borderRadius: 4,
        fontFamily: 'inherit',
        color: C.text,
        fontSize: 14,
        textAlign: 'left',
        width: '100%',
        minWidth: 0,
        position: 'relative',
      }}
    >
      <span style={{
        width: 20, height: 20, flexShrink: 0, borderRadius: 4,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        color: active ? C.text : C.muted,
      }}>
        {item.icon}
      </span>
      {!collapsed && (
        <span style={{
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          fontWeight: active ? 500 : 400,
          color: C.text,
          flex: 1,
        }}>
          {item.label}
        </span>
      )}
      {item.badge != null && item.badge.value > 0 && (
        collapsed
          ? <span className={`sb-item-dot is-${item.badge.tone || "muted"}`} aria-hidden="true" />
          : <span className={`sb-item-badge is-${item.badge.tone || "muted"}${item.badge.flash ? " is-flash" : ""}`}>{item.badge.value}</span>
      )}
    </button>
  );
}

function SortableItem({ item, collapsed, active, onClick, C, darkMode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: 'it:' + item.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, position: 'relative', zIndex: isDragging ? 50 : undefined };
  return (
    // Réordonné à la souris seulement (PointerSensor) : l'enveloppe ne prend pas le focus, le bouton suffit (une seule
    // tabulation par entrée).
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} tabIndex={-1} role={undefined} aria-roledescription={undefined}>
      <SidebarItem item={item} collapsed={collapsed} active={active} onClick={onClick} C={C} darkMode={darkMode} />
    </div>
  );
}

function SidebarFooter({ collapsed, onToggle, C }) {
  return (
    <div style={{
      borderTop: `1px solid ${C.border}`,
      padding: collapsed ? '6px 6px' : '6px 8px',
      display: 'flex',
      flexDirection: collapsed ? 'column' : 'row',
      alignItems: 'center',
      gap: 6,
    }}>
      {!collapsed && (
        <button
          className="ceo-side-item"
          style={{
            flex: 1,
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '6px 8px',
            border: 'none', background: 'transparent', cursor: 'pointer',
            borderRadius: 4,
            fontFamily: 'inherit',
            color: C.text,
            fontSize: 13,
            textAlign: 'left',
            minWidth: 0,
          }}
        >
          <RefIcon name="compose" size={15} style={{ color: C.muted }} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Nouvelle discussion
          </span>
          <span style={{
            fontSize: 11, color: C.muted,
            background: C.bg,
            border: `1px solid ${C.border}`,
            borderRadius: 3,
            padding: '0 4px',
            fontFamily: 'inherit',
          }}>
            ⌘O
          </span>
        </button>
      )}

      <button
        onClick={onToggle}
        title={collapsed ? 'Étendre la barre latérale' : 'Réduire la barre latérale'}
        className="ceo-icon-btn"
        style={{
          width: 28, height: 28,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          border: 'none', background: 'transparent', cursor: 'pointer',
          borderRadius: 4,
          color: C.muted,
        }}
      >
        <RefIcon name="collapse" size={16} style={collapsed ? { transform: 'scaleX(-1)' } : undefined} />
      </button>
    </div>
  );
}
