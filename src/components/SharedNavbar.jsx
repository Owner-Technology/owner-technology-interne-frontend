import { canSeeIntegrationPreview } from "./integrationPreview/model";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';
import { GlobalNotificationPanel, GlobalNotificationPreview } from './GlobalNotifications.jsx';
import { notificationTarget, notificationPlacement, freshNotifications } from '../utils/notificationPresentation.js';
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import apiClient from "../services/apiClient";
import { isTypingTarget } from '../utils/typingTarget.js';
import lightIcon from "../assets/light.png";
import darkIcon from "../assets/dark.png";
import meetIcon from "../assets/meet.png";
import { usesDashboardOnlyNavbar } from "../utils/dashboardAudience.js";
import { isHiddenTab } from "../utils/hiddenPages.js";
import { SHOW_GENERAL_NOTIFICATIONS } from "./shared/Sidebar/generalNotifications.js";

const COLORS = {
  primary: "#6366f1",
  secondary: "#fb923c",
  tertiary: "#10b981",
};

// Role display names
const ROLE_LABELS = {
  admin: "Admin",
  sales: "Sales",
  head_of_sales: "Head of Sales",
  head_of_sales_manager: "Head of Sales Manager",
  setter: "Setter",
  setter_manager: "Setter Manager",
  ceo: "CEO",
  tech: "Tech",
  marketing: "Marketing",
  hr: "HR",
  finance_director: "Finance Director",
  customer_success_manager: "Customer Success Manager",
};

// ── KEYFRAMES (injected once) ───────────────────────────────────────────────
const NOTIF_STYLES_ID = 'navbar-notif-styles';
if (typeof document !== 'undefined' && !document.getElementById(NOTIF_STYLES_ID)) {
  const style = document.createElement('style');
  style.id = NOTIF_STYLES_ID;
  style.textContent = `
    @keyframes islandNotifOpen {
      16%  { transform: scale(0.94, 0.84); }
      55%  { transform: scale(1.015, 1.02); }
    }
    @keyframes navDotPulse {
      0%, 80%, 100% { opacity: 0.25; transform: translateY(0); }
      40% { opacity: 1; transform: translateY(-3px); }
    }
    @keyframes navCheckDraw {
      0% { stroke-dashoffset: 24; }
      100% { stroke-dashoffset: 0; }
    }
    @keyframes navCheckScale {
      0% { transform: scale(0.5); opacity: 0; }
      50% { transform: scale(1.15); opacity: 1; }
      100% { transform: scale(1); opacity: 1; }
    }
    @keyframes navNotifFadeIn {
      0% { opacity: 0; transform: translateX(8px); }
      100% { opacity: 1; transform: translateX(0); }
    }
    @keyframes navDotPop {
      0%   { transform: scale(0);    opacity: 0; }
      55%  { transform: scale(1.35); opacity: 1; }
      75%  { transform: scale(0.88); }
      100% { transform: scale(1);    opacity: 1; }
    }
    @keyframes navDestLabel {
      0%   { opacity: 0; transform: translateX(10px) scale(0.9); }
      65%  { opacity: 1; transform: translateX(-2px) scale(1.03); }
      100% { opacity: 1; transform: translateX(0) scale(1); }
    }
    @keyframes navbarLogoutArm {
      from { transform: translateX(6px) scale(0.96); }
      to { transform: none; }
    }
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes bellShake {
      0%, 100% { transform: rotate(0deg); }
      10% { transform: rotate(14deg); }
      20% { transform: rotate(-12deg); }
      30% { transform: rotate(10deg); }
      40% { transform: rotate(-8deg); }
      50% { transform: rotate(5deg); }
      60% { transform: rotate(-3deg); }
      70% { transform: rotate(1deg); }
      80% { transform: rotate(0deg); }
    }
    @keyframes notifIslandAppear {
      0% { opacity: 0; transform: scale(0.6) translateZ(0); }
      60% { opacity: 1; transform: scale(1.06) translateZ(0); }
      100% { opacity: 1; transform: scale(1) translateZ(0); }
    }
    @keyframes notifPanelExpand {
      0% { opacity: 0; clip-path: inset(0 0 100% 0 round 22px); }
      50% { opacity: 1; clip-path: inset(0 0 2% 0 round 22px); }
      100% { opacity: 1; clip-path: inset(0 0 0% 0 round 22px); }
    }
    @keyframes notifItemSlide {
      from { opacity: 0; transform: translateY(-6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes notifBadgePop {
      0% { transform: scale(0.5); }
      60% { transform: scale(1.3); }
      100% { transform: scale(1); }
    }
  `;
  document.head.appendChild(style);
}

// ── Statut dispo/indispo sales (chantier réactivité 2026-08-30) ──────────────
// Badge type Slack, visible uniquement pour les utilisateurs du pool
// d'auto-affectation (show). Le retour en disponible est MANUEL : le sales
// clique son badge, ici ou dans sa tracking sheet. Pas de fenêtre modale — la
// version popup se rouvrait toute seule à chaque rafraîchissement (31/08).
function AvailabilityControl({ darkMode }) {
  const [st, setSt] = useState(null);
  const pollRef = useRef(null);
  useEffect(() => {
    const fetchSt = async () => {
      try {
        if (!apiClient.getToken()) return;
        const d = await apiClient.get('/api/v1/tracking/availability/me');
        if (d && typeof d.show !== 'undefined') setSt(d);
      } catch {}
    };
    fetchSt();
    pollRef.current = setInterval(fetchSt, 30000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);
  const setAvail = async (available) => {
    try {
      await apiClient.post('/api/v1/tracking/availability', { available });
      setSt(s => (s ? { ...s, available, needs_prompt: false } : s));
    } catch {}
  };
  if (!st || !st.show) return null;
  const on = !!st.available;
  const green = '#22c55e', red = '#ef4444';
  return (
    <>
      <button
        onClick={() => setAvail(!on)}
        title={on ? "Vous recevez des leads — cliquer pour passer indisponible" : "Auto-affectation en pause — cliquer pour repasser disponible"}
        style={{
          display: 'flex', alignItems: 'center', gap: 7,
          padding: '8px 12px', height: 52, marginLeft: 8,
          borderRadius: 16,
          border: `1px solid ${darkMode ? 'rgba(42,43,54,0.6)' : 'rgba(226,230,239,0.6)'}`,
          background: darkMode ? 'rgba(30,31,40,0.45)' : 'rgba(255,255,255,0.40)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          boxShadow: darkMode ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 20px rgba(0,0,0,0.06)',
          cursor: 'pointer', fontFamily: 'inherit', pointerEvents: 'auto',
          transition: 'background 0.15s',
        }}
        onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? 'rgba(30,31,40,0.65)' : 'rgba(255,255,255,0.65)'}
        onMouseLeave={(e) => e.currentTarget.style.background = darkMode ? 'rgba(30,31,40,0.45)' : 'rgba(255,255,255,0.40)'}
      >
        <span style={{ position: 'relative', width: 10, height: 10, flexShrink: 0 }}>
          <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: on ? green : red }} />
          {on && <span style={{ position: 'absolute', inset: -3, borderRadius: '50%', border: `1.5px solid ${green}`, opacity: 0.5, animation: 'availPulse 2.2s ease-out infinite' }} />}
        </span>
        <span style={{ fontSize: 12.5, fontWeight: 650, color: darkMode ? '#e5e7ef' : '#1e2330', whiteSpace: 'nowrap' }}>
          {on ? 'Dispo' : 'Indispo'}
        </span>
      </button>
      <style>{`@keyframes availPulse{0%{transform:scale(0.7);opacity:0.6}80%{transform:scale(1.5);opacity:0}100%{opacity:0}}`}</style>
    </>
  );
}

// `toastOnly` (09/11/2026, la navbar quitte les pages au profit du menu de gauche) : seules les bulles d'action
// (envoi en cours, envoyé, lead déplacé, RDV créé) restent, posées en haut de l'écran le temps de l'annonce ;
// ni barre, ni notifications globales (elles vivent dans le menu de gauche).
export default function SharedNavbar({ session, darkMode, setDarkMode, notification, hideDarkToggle, centerShift = 0, toastOnly = false }) {
  const navigate = useNavigate();
  const dashboardOnly = usesDashboardOnlyNavbar(apiClient.getUser());

  // ── COLLAPSE STATE (Dynamic Island) ─────────────────────────────────────────
  const [islandOpen, setIslandOpen] = useState(false);

  // ── NOTIFICATION STATE (internal phase tracking) ────────────────────────────
  const [notifPhase, setNotifPhase] = useState(null); // 'sending' | 'sent' | { type: 'lead_moved', ... } | null
  const [isOpening, setIsOpening] = useState(false);  // triggers squeeze animation on open
  const [isClosing, setIsClosing] = useState(false);  // keeps notification content during close transition
  const [closingWidth, setClosingWidth] = useState(null); // measured content-box width at close start
  const notifTimerRef = useRef(null);
  const openTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const islandRef = useRef(null);
  const closeAnimRef = useRef(null);  // WAAPI close animation — stored for reliable cancel
  const hoverDelayRef = useRef(null); // delay before collapsing when notifs present

  useEffect(() => {
    return () => {
      if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (hoverDelayRef.current) clearTimeout(hoverDelayRef.current);
    };
  }, []);

  const triggerOpenAnim = () => {
    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    setIsOpening(true);
    openTimerRef.current = setTimeout(() => setIsOpening(false), 560);
  };

  const triggerClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    const el = islandRef.current;
    if (!el) { setNotifPhase(null); return; }

    // ── Web Animations API: bypass React batching entirely ──
    // Measure the ACTUAL rendered dimensions right now
    const cs = getComputedStyle(el);
    const fromWidth = el.offsetWidth;                       // border-box
    const fromPadding = cs.padding;                          // e.g. "10px 16px"
    const fromRadius = cs.borderRadius;                      // e.g. "16px"
    const fromGap = cs.gap || '12px';

    // Target collapsed values (must match the collapsed inline styles)
    const toWidth = 56;                                      // border-box ≈ avatar + padding
    const toPadding = '8px 10px';
    const toRadius = '50px';
    const toGap = '0px';

    // Keep notification content visible during animation
    setIsClosing(true);
    // Clear notifPhase immediately — the animation holds the visual state
    setNotifPhase(null);

    // Animate with WAAPI — runs on compositor, immune to React renders
    const duration = 650;
    const easing = 'cubic-bezier(0.65, 0, 0.35, 1)'; // ease-in-out: visible deceleration at end

    // Cancel any previous close animation still running
    if (closeAnimRef.current) { try { closeAnimRef.current.cancel(); } catch (_) {} }

    closeAnimRef.current = el.animate([
      { width: `${fromWidth}px`, padding: fromPadding, borderRadius: fromRadius, gap: fromGap, overflow: 'hidden', offset: 0 },
      { width: `${toWidth}px`,   padding: toPadding,   borderRadius: toRadius,   gap: toGap,   overflow: 'hidden', offset: 1 },
    ], {
      duration,
      easing,
      fill: 'forwards',  // hold final frame until React catches up
    });
    // No WAAPI on content — island overflow:hidden clips it naturally as width shrinks

    // After animation completes, clean up
    closeTimerRef.current = setTimeout(() => {
      setIsClosing(false);
      setClosingWidth(null);
      // Cancel WAAPI fill so React inline styles take over
      if (closeAnimRef.current) { try { closeAnimRef.current.cancel(); } catch (_) {} closeAnimRef.current = null; }
    }, duration + 50);
  };

  useEffect(() => {
    if (notification === 'sending') {
      triggerOpenAnim();
      setNotifPhase('sending');
    } else if (notification === 'sent') {
      setNotifPhase('sent');
      if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
      notifTimerRef.current = setTimeout(() => triggerClose(), 2500);
    } else if (notification?.type === 'lead_moved' || notification?.type === 'calendar_created') {
      // Cancel any running close animation from previous notification
      if (closeAnimRef.current) { try { closeAnimRef.current.cancel(); } catch (_) {} closeAnimRef.current = null; }
      if (closeTimerRef.current) { clearTimeout(closeTimerRef.current); }
      setIsClosing(false);
      triggerOpenAnim();
      setNotifPhase(notification);
      if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
      notifTimerRef.current = setTimeout(() => triggerClose(), 2500);
    } else if (!notification) {
      if (notifPhase === 'sending') setNotifPhase(null);
    }
  }, [notification]);

  // ── USER STATE ──────────────────────────────────────────────────────────────
  const [displayName, setDisplayName] = useState('Utilisateur');
  const [userRole, setUserRole] = useState(null);
  const [jobTitle, setJobTitle] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(null);

  useEffect(() => {
    const checkUser = async () => {
      let user = apiClient.getUser();

      // Always refresh from backend to get latest data (avatar_url, etc.)
      if (apiClient.getToken()) {
        try {
          const fresh = await apiClient.getMe();
          user = apiClient.getUser(); // Re-read after getMe updates localStorage
          console.log('SharedNavbar: fresh user from getMe:', JSON.stringify(user));
        } catch (e) {
          // Ignore - use whatever we have
        }
      }

      const firstName = user?.first_name || user?.name?.split(' ')[0] || null;
      const name = firstName ||
                   user?.name ||
                   session?.name ||
                   session?.user?.user_metadata?.name ||
                   session?.user?.user_metadata?.full_name ||
                   'Utilisateur';

      setDisplayName(name);
      setUserRole(user?.role);
      setJobTitle((user?.job_title || '').trim());
      const resolvedAvatar = user?.avatar_url || session?.user?.avatar_url || session?.user?.user_metadata?.avatar_url || null;
      console.log('SharedNavbar: avatar_url resolved to:', resolvedAvatar);
      setAvatarUrl(resolvedAvatar);
    };

    checkUser();
  }, [session]);

  // ── NOTIFICATION ISLAND STATE ────────────────────────────────────────────────
  const [notifIslandOpen, setNotifIslandOpen] = useState(false);
  const [notifBellShake, setNotifBellShake] = useState(false);
  const [notifTab, setNotifTab] = useState('unread'); // 'unread' | 'read'
  const notifIslandRef = useRef(null);
  const notifPanelRef = useRef(null);
  const notifBellRef = useRef(null);
  const [globalPreview, setGlobalPreview] = useState(null);
  const [notifPosition, setNotifPosition] = useState(null);
  const seenNotifs = useRef(new Set());
  const notifsHydrated = useRef(false);
  const incomingNotifs = useRef(null);

  const [globalNotifs, setGlobalNotifs] = useState([]);
  const unreadCount = globalNotifs.filter(n => !n.read).length;
  const notifPollRef = useRef(null);

  incomingNotifs.current = (items, push = false) => {
    const fresh = freshNotifications(items, seenNotifs.current);
    setGlobalNotifs(prev => push ? [...items.filter(n => !prev.some(p => p.id === n.id)), ...prev] : items);
    if (SHOW_GENERAL_NOTIFICATIONS && (push || notifsHydrated.current) && fresh.length && !notifIslandOpen) {
      setGlobalPreview(fresh[0]);
    }
    if (!push) notifsHydrated.current = true;
  };
  // L'aperçu d'une nouvelle notification reste jusqu'à ce qu'on l'ouvre ou le ferme (dev 07/12/2026 : il partait seul au
  // bout de 8 s et la direction ne retrouvait plus la notification).

  // Fetch global notifications on mount + poll every 30s
  useEffect(() => {
    if (toastOnly) return undefined;
    const fetchNotifs = async () => {
      try {
        const token = apiClient.getToken();
        if (!token) return;
        const data = await apiClient.get('/api/v1/notifications/global?limit=20');
        if (data?.notifications) incomingNotifs.current(data.notifications);
      } catch {}
    };
    fetchNotifs();
    notifPollRef.current = setInterval(fetchNotifs, 30000);
    return () => { if (notifPollRef.current) clearInterval(notifPollRef.current); };
  }, []);

  // Handle WebSocket global_notification push (listen on window custom event)
  useEffect(() => {
    const handler = (e) => {
      const notif = e.detail;
      if (!notif?.id) return;
      // Check role filter
      const user = apiClient.getUser();
      if (notif.target_roles && !notif.target_roles.includes(user?.role)) return;
      incomingNotifs.current([notif], true);
    };
    window.addEventListener('global_notification', handler);
    return () => window.removeEventListener('global_notification', handler);
  }, []);

  // Mark as read
  const markNotifsRead = async (ids) => {
    try {
      await apiClient.post('/api/v1/notifications/global/read', { ids });
      setGlobalNotifs(prev => prev.map(n => ids.includes(n.id) ? { ...n, read: true } : n));
    } catch {}
  };
  const markAllRead = async () => {
    try {
      await apiClient.post('/api/v1/notifications/global/read-all');
      setGlobalNotifs(prev => prev.map(n => ({ ...n, read: true })));
    } catch {}
  };

  const openGlobalNotification = (notif) => {
    setGlobalPreview(null);
    const target = notificationTarget(notif, apiClient.getUser()?.role);
    // Ouvrir ne marque plus lu (dev 07/12/2026) : la notification reste « Non lue » jusqu'à « Marquer comme lue ».
    if (target) {
      setNotifIslandOpen(false);
      setIslandOpen(false);
      navigate(target);
    } else {
      setNotifIslandOpen(true);
    }
  };

  // Close panel on outside click
  useEffect(() => {
    if (!notifIslandOpen) return;
    const close = (e) => {
      if (notifIslandRef.current && !notifIslandRef.current.contains(e.target) && !notifPanelRef.current?.contains(e.target)) {
        setNotifIslandOpen(false);
        if (islandRef.current && !islandRef.current.contains(e.target)) {
          setIslandOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [notifIslandOpen]);

  // Bell shake every 4s while unread and panel is closed
  useEffect(() => {
    if (SHOW_GENERAL_NOTIFICATIONS && unreadCount > 0 && !notifIslandOpen) {
      setNotifBellShake(true);
      const shakeOff = setTimeout(() => setNotifBellShake(false), 800);
      const interval = setInterval(() => {
        setNotifBellShake(true);
        setTimeout(() => setNotifBellShake(false), 800);
      }, 4000);
      return () => { clearTimeout(shakeOff); clearInterval(interval); };
    } else {
      setNotifBellShake(false);
    }
  }, [unreadCount, notifIslandOpen]);

  // ── KEYBOARD SHORTCUT ───────────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Shift+S → TrackingSheet (jamais pendant une saisie, éditeur enrichi compris ; seulement si l'accès existe)
      if (e.shiftKey && e.key === 'S' && !isTypingTarget(document.activeElement)) {
        if (apiClient.hasAccess('tracking_sheet')) {
          e.preventDefault();
          navigate('/tracking-sheet');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  // ── LOGOUT ──────────────────────────────────────────────────────────────────
  // En deux temps (dev 27/10/2026 : le bouton, collé à l'interrupteur du mode
  // sombre, se cliquait par erreur) : un premier clic arme le bouton, qui demande
  // confirmation pendant 4 s ; seul le second clic déconnecte.
  const [logoutArmed, setLogoutArmed] = useState(false);
  const logoutTimerRef = useRef(null);
  useEffect(() => {
    if (!logoutArmed) return undefined;
    logoutTimerRef.current = setTimeout(() => setLogoutArmed(false), 4000);
    return () => clearTimeout(logoutTimerRef.current);
  }, [logoutArmed]);
  const logout = () => {
    apiClient.logout();
  };

  // ── DERIVED STATE ─────────────────────────────────────────────────────────
  const isNotifActive = !!notifPhase;
  const forceOpen = isNotifActive || isClosing || !!globalPreview; // Keep island "open" during WAAPI close animation
  const collapsed = !islandOpen && !forceOpen;

  useLayoutEffect(() => {
    if (!notifIslandOpen && !globalPreview) return;
    const update = () => {
      const nav = islandRef.current?.getBoundingClientRect();
      const bell = notifIslandRef.current?.getBoundingClientRect();
      if (nav && bell) setNotifPosition(notificationPlacement(nav,bell,window.innerWidth,window.innerHeight));
    };
    update();
    const observer = new ResizeObserver(update);
    if (islandRef.current) observer.observe(islandRef.current);
    if (notifIslandRef.current) observer.observe(notifIslandRef.current);
    window.addEventListener('resize',update);
    return () => { observer.disconnect(); window.removeEventListener('resize',update); };
  }, [notifIslandOpen, globalPreview, collapsed, centerShift]);
  useEffect(() => {
    const close = e => {
      if (e.key !== 'Escape' || (!notifIslandOpen && !globalPreview)) return;
      setNotifIslandOpen(false); setGlobalPreview(null); setIslandOpen(false); notifBellRef.current?.focus();
    };
    window.addEventListener('keydown',close);
    return () => window.removeEventListener('keydown',close);
  }, [notifIslandOpen,globalPreview]);

  if (toastOnly && !isNotifActive && !isClosing) return null;
  return (
    <div className="owner-shared-navbar" style={{
      position: 'fixed',
      top: '6px',
      left: 0,
      right: 0,
      zIndex: 1000,
      display: 'flex',
      justifyContent: 'center',
      padding: '12px 24px',
      pointerEvents: 'none',
      fontFamily: 'sans-serif',
      transform: `translateX(-${centerShift || 0}px)`,
    }}>
      <div
        ref={islandRef} data-owner-island="true"
        onMouseEnter={() => { if (hoverDelayRef.current) { clearTimeout(hoverDelayRef.current); hoverDelayRef.current = null; } !isNotifActive && setIslandOpen(true); }}
        onMouseLeave={() => { if (!isNotifActive && !notifIslandOpen) { if (unreadCount > 0) { hoverDelayRef.current = setTimeout(() => setIslandOpen(false), 450); } else { setIslandOpen(false); } } }}
        style={{
          pointerEvents: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: collapsed ? (unreadCount > 0 ? '6px' : '0px') : '12px',
          padding: collapsed ? (unreadCount > 0 ? '8px 3px 8px 10px' : '8px 10px') : '10px 16px',
          borderRadius: collapsed ? '50px' : '16px',
          background: darkMode ? 'rgba(30,31,40,0.45)' : 'rgba(255,255,255,0.40)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: `1px solid ${darkMode ? 'rgba(42,43,54,0.6)' : 'rgba(226,230,239,0.6)'}`,
          boxShadow: darkMode ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 20px rgba(0,0,0,0.06)',
          fontFamily: 'sans-serif',
          // Permanent GPU layer — prevents subpixel drop when animation de-promotes the layer
          transform: 'translateZ(0)',
          overflow: collapsed ? 'hidden' : 'visible',
          maxWidth: collapsed ? (unreadCount > 0 ? '105px' : '56px') : (notifPhase?.type === 'lead_moved' || notifPhase?.type === 'calendar_created' ? '480px' : isNotifActive ? '360px' : '700px'),
          // CSS transition handles hover open/close only. Notification close uses WAAPI (triggerClose).
          transition: 'max-width 0.55s cubic-bezier(0.16, 1, 0.3, 1), padding 0.4s cubic-bezier(0.16, 1, 0.3, 1), gap 0.35s cubic-bezier(0.16, 1, 0.3, 1), border-radius 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.04s',
          animation: isOpening ? 'islandNotifOpen 0.52s cubic-bezier(0.34, 1.56, 0.64, 1) both' : undefined,
        }}>

        {/* ── NOTIFICATION MODE ── */}
        {(isNotifActive || isClosing) ? (
          <>
            {/* Avatar — height:34px wrapper matches normal-mode collapsed height (dark mode + logout are 34px) */}
            <div style={{ height: 34, display: 'flex', alignItems: 'center', flexShrink: 0 }}>
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt=""
                  style={{ width: 32, height: 32, borderRadius: '50%', border: `2px solid ${darkMode ? '#2a2b36' : '#e2e6ef'}` }}
                />
              ) : (
                <div style={{
                  width: 32, height: 32, borderRadius: '50%',
                  background: userRole === 'admin' ? COLORS.primary : COLORS.tertiary,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '14px', color: '#fff', fontWeight: 600
                }}>
                  {userRole === 'admin' ? '👑' : '👤'}
                </div>
              )}
            </div>

            {/* Notification content — WAAPI handles close fade. Children have own stagger animations. */}
            <div data-notif-content style={{
              display: 'flex', alignItems: 'center', gap: 8,
              overflow: 'hidden', whiteSpace: 'nowrap',
            }}>
              {notifPhase === 'sending' ? (
                <>
                  {/* Spinner circle */}
                  <svg width="18" height="18" viewBox="0 0 18 18" style={{ flexShrink: 0, animation: 'spin 1s linear infinite' }}>
                    <circle cx="9" cy="9" r="7" fill="none" stroke={darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'} strokeWidth="2" />
                    <circle cx="9" cy="9" r="7" fill="none" stroke={COLORS.secondary} strokeWidth="2" strokeLinecap="round"
                      strokeDasharray="32" strokeDashoffset="24" />
                  </svg>
                  <span style={{ fontSize: 13, fontWeight: 600, color: darkMode ? '#f5f5f7' : '#1d1d1f' }}>
                    Envoi en cours
                  </span>
                  <span style={{ display: 'flex', gap: 2, marginLeft: -4 }}>
                    {[0, 1, 2].map(i => (
                      <span key={i} style={{
                        width: 3, height: 3, borderRadius: '50%',
                        background: darkMode ? '#f5f5f7' : '#1d1d1f',
                        animation: `navDotPulse 1.2s ease-in-out ${i * 0.2}s infinite`,
                      }} />
                    ))}
                  </span>
                </>
              ) : notifPhase === 'sent' ? (
                <>
                  {/* Animated check */}
                  <div style={{ animation: 'navCheckScale 0.45s cubic-bezier(0.34,1.56,0.64,1) both', flexShrink: 0 }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="11" fill={COLORS.tertiary} opacity="0.15" />
                      <path d="M7 12.5l3.5 3.5 6.5-7"
                        stroke={COLORS.tertiary} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                        style={{ strokeDasharray: 24, animation: 'navCheckDraw 0.4s cubic-bezier(0.22,1,0.36,1) 0.15s both' }}
                      />
                    </svg>
                  </div>
                  <span style={{
                    fontSize: 13, fontWeight: 600, color: COLORS.tertiary,
                    animation: 'navNotifFadeIn 0.3s cubic-bezier(0.22,1,0.36,1) 0.1s both',
                  }}>
                    Contrat envoyé
                  </span>
                </>
              ) : notifPhase?.type === 'calendar_created' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  {/* Meet icon — spring pop, 150ms delay */}
                  <img src={meetIcon} alt="Meet" style={{
                    width: 20, height: 20, objectFit: 'contain', flexShrink: 0,
                    animation: 'navDotPop 0.42s cubic-bezier(0.34,1.56,0.64,1) 0.15s backwards',
                  }} />
                  {/* Text — slide in, 210ms delay */}
                  <span style={{
                    fontSize: 13, fontWeight: 600, color: darkMode ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.45)',
                    whiteSpace: 'nowrap',
                    animation: 'navNotifFadeIn 0.32s cubic-bezier(0.16,1,0.3,1) 0.21s backwards',
                  }}>
                    Le rendez-vous {notifPhase.rdvType} a été créé pour
                  </span>
                  {/* First name — spring slide, 340ms delay */}
                  <span style={{
                    fontSize: 13, fontWeight: 700, color: darkMode ? '#f5f5f7' : '#1d1d1f', flexShrink: 0,
                    animation: 'navDestLabel 0.4s cubic-bezier(0.34,1.56,0.64,1) 0.34s backwards',
                  }}>
                    {notifPhase.firstName}
                  </span>
                </div>
              ) : notifPhase?.type === 'lead_moved' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  {/* Dot — spring pop, 150ms delay */}
                  <div style={{
                    width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
                    background: notifPhase.destColor,
                    boxShadow: `0 0 8px ${notifPhase.destColor}90`,
                    animation: 'navDotPop 0.42s cubic-bezier(0.34,1.56,0.64,1) 0.15s backwards',
                  }} />
                  {/* Lead name — slide in, 210ms delay */}
                  <span style={{
                    fontSize: 13, fontWeight: 700, color: darkMode ? '#f5f5f7' : '#1d1d1f',
                    maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    animation: 'navNotifFadeIn 0.32s cubic-bezier(0.16,1,0.3,1) 0.21s backwards',
                  }}>
                    {notifPhase.name}
                  </span>
                  {/* Arrow — fade in, 280ms delay */}
                  <span style={{
                    fontSize: 12, color: darkMode ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.28)', flexShrink: 0,
                    animation: 'navNotifFadeIn 0.25s cubic-bezier(0.16,1,0.3,1) 0.28s backwards',
                  }}>→</span>
                  {/* Destination label — spring slide, 340ms delay */}
                  <span style={{
                    fontSize: 13, fontWeight: 600, color: notifPhase.destColor, flexShrink: 0,
                    animation: 'navDestLabel 0.4s cubic-bezier(0.34,1.56,0.64,1) 0.34s backwards',
                  }}>
                    {notifPhase.destLabel}
                  </span>
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <>
            {/* ── NORMAL MODE ── */}
            {/* User Profile — clickable → /profile */}
            <div
              onClick={() => collapsed ? setIslandOpen(true) : navigate('/profile')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: collapsed ? '0px' : '10px',
                paddingRight: collapsed ? '0' : '12px',
                borderRight: collapsed ? 'none' : `1px solid ${darkMode ? '#2a2b36' : '#e2e6ef'}`,
                cursor: 'pointer',
                borderRadius: '10px',
                transition: 'background 0.15s, gap 0.35s ease, padding 0.35s ease',
                flexShrink: 0,
              }}
              onMouseEnter={(e) => { if (!collapsed) e.currentTarget.style.background = darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt=""
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    border: `2px solid ${darkMode ? '#2a2b36' : '#e2e6ef'}`
                  }}
                />
              ) : (
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: userRole === 'admin' ? COLORS.primary : COLORS.tertiary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '14px',
                  color: '#fff',
                  fontWeight: 600
                }}>
                  {userRole === 'admin' ? '👑' : '👤'}
                </div>
              )}
              <div style={{
                display: 'flex', flexDirection: 'column', gap: '1px',
                maxWidth: collapsed ? 0 : '140px',
                opacity: collapsed ? 0 : 1,
                overflow: 'hidden', whiteSpace: 'nowrap',
                transition: 'max-width 0.35s ease, opacity 0.25s ease',
              }}>
                <span style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: darkMode ? '#f5f5f7' : '#1d1d1f',
                  lineHeight: 1.2
                }}>
                  {displayName}
                </span>
                <span style={{
                  fontSize: '11px',
                  color: darkMode ? '#8b8d93' : '#86868b',
                  lineHeight: 1.2
                }}>
                  {jobTitle || ROLE_LABELS[userRole] || userRole || 'Membre'}
                </span>
              </div>
            </div>

            {/* Bell + badge inside navbar pill (collapsed only) */}
            {SHOW_GENERAL_NOTIFICATIONS && unreadCount > 0 && (
              <div style={{
                position: 'relative',
                maxWidth: collapsed ? 25 : 0,
                opacity: collapsed ? 1 : 0,
                overflow: collapsed ? 'visible' : 'hidden',
                transition: 'max-width 0.35s cubic-bezier(0.16,1,0.3,1), opacity 0.25s ease',
                pointerEvents: collapsed ? 'auto' : 'none',
                flexShrink: 0,
                cursor: 'pointer',
              }}
                onClick={(e) => { e.stopPropagation(); setIslandOpen(true); }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                  stroke={darkMode ? '#f5f5f7' : '#1d1d1f'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
                  style={{ animation: (notifBellShake && collapsed) ? 'bellShake 0.8s ease-in-out' : 'none', transformOrigin: 'top center', marginTop: 3, marginLeft: 4 }}
                >
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <span style={{
                  position: 'absolute', top: -5, right: -7,
                  minWidth: 15, height: 15, borderRadius: 8,
                  background: '#ef4444', color: '#fff',
                  fontSize: 9, fontWeight: 700,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  padding: '0 3px',
                  animation: 'notifBadgePop 0.35s cubic-bezier(0.34,1.56,0.64,1) both',
                  border: `2px solid ${darkMode ? 'rgba(30,31,40,0.9)' : 'rgba(255,255,255,0.9)'}`,
                }}>
                  {unreadCount}
                </span>
              </div>
            )}

            {/* Mes pages - Dropdown */}
            {!dashboardOnly && <><div style={{
              position: 'relative',
              opacity: collapsed ? 0 : 1,
              maxWidth: collapsed ? 0 : '200px',
              overflow: collapsed ? 'hidden' : 'visible',
              transition: 'opacity 0.25s ease, max-width 0.35s ease',
              pointerEvents: collapsed ? 'none' : 'auto',
              flexShrink: 0,
            }}>
              <button
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0,
                  padding: '8px 12px',
                  minHeight: 34,
                  maxHeight: 34,
                  borderRadius: 10,
                  border: 'none',
                  background: darkMode ? '#2a2b2e' : '#eef0f6',
                  color: darkMode ? '#eef0f6' : '#1e2330',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b36' : '#e2e6ef'}
                onMouseLeave={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#eef0f6'}
                onClick={(e) => {
                  const dropdown = e.currentTarget.nextElementSibling;
                  dropdown.style.display = dropdown.style.display === 'none' ? 'flex' : 'none';
                }}
              >
                <span>Mes pages</span>
                <span style={{ fontSize: '10px', opacity: 0.6, marginLeft: '6px' }}>▼</span>
              </button>
              {/* Dropdown menu */}
              <div
                style={{
                  display: 'none',
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  flexDirection: 'column',
                  gap: '4px',
                  padding: '8px',
                  borderRadius: '12px',
                  background: darkMode ? '#242428' : '#ffffff',
                  border: `1px solid ${darkMode ? '#2a2b36' : '#e2e6ef'}`,
                  boxShadow: darkMode ? '0 8px 24px rgba(0,0,0,0.5)' : '0 8px 24px rgba(0,0,0,0.12)',
                  minWidth: '160px',
                  zIndex: 1000
                }}
                onMouseLeave={(e) => e.currentTarget.style.display = 'none'}
              >
                {/* Navigation items - dynamically shown based on backend permissions */}
                {apiClient.getUser()?.role === 'customer_success_manager' && (
                  <button
                    onClick={() => navigate("/ceo/leaderboard")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Dashboard
                  </button>
                )}

                {apiClient.hasAccess('leaderboard') && (
                  <button
                    onClick={() => navigate("/")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Suivi des ventes
                  </button>
                )}

                {apiClient.hasAccess('admin_leads') && (
                  <button
                    onClick={() => navigate("/admin/leads")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Monitoring Lead
                  </button>
                )}

                {apiClient.hasAccess('leads_management') && !isHiddenTab('leads_management', apiClient.getUser()?.role) && (
                  <button
                    onClick={() => navigate("/leads-management")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Gestion des Leads
                  </button>
                )}

                {apiClient.hasAccess('monitoring_perf') && (
                  <button
                    onClick={() => navigate("/monitoring-perf")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Monitoring Sales
                  </button>
                )}

                {apiClient.hasAccess('tracking_sheet') && (
                  <button
                    onClick={() => navigate("/tracking-sheet")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Tracking Sheet
                  </button>
                )}

                {apiClient.hasAccess('tracking_sheet_setter') && (
                  <button
                    onClick={() => navigate("/tracking-setter")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Tracking Setter
                  </button>
                )}

                {apiClient.hasAccess('eod_reports') && (
                  <button
                    onClick={() => navigate("/eod-report")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    End of Day
                  </button>
                )}

                {apiClient.hasAccess('eod_dashboard') && (
                  <button
                    onClick={() => navigate("/eod-dashboard")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Dashboard EOD
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'marketing') && (
                  <button
                    onClick={() => navigate("/campaigns")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Campagnes
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo' || apiClient.getUser()?.role === 'marketing') && (
                  <button
                    onClick={() => navigate("/marketing")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Marketing
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo') && (
                  <button
                    onClick={() => navigate("/ceo")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    CEO Dashboard
                  </button>
                )}

                {['admin', 'ceo', 'acquisition_director', 'head_of_acquisition', 'head_of_sales_manager'].includes(apiClient.getUser()?.role) && !isHiddenTab('funnel_leads', apiClient.getUser()?.role) && (
                  <button
                    onClick={() => navigate("/funnel-leads")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Funnel Leads
                  </button>
                )}

                {canSeeIntegrationPreview(apiClient.getUser()) && (
                  <button onClick={() => { navigate('/tracking-sheet'); }}
                    style={{display:'flex',alignItems:'center',gap:8,padding:'10px 12px',borderRadius:8,border:'none',background:'transparent',color:darkMode?'#f5f5f7':'#1d1d1f',fontSize:14,fontWeight:500,cursor:'pointer',textAlign:'left',width:'100%'}}>
                    Fiche Owner · ma tracking sheet
                  </button>
                )}

                {/* Tracking Finance : la page n'avait AUCUNE entrée de menu —
                    l'équipe finance ne pouvait tout simplement pas y arriver
                    (signalé 2026-08-27 par Lény, Aurélie et Ingrid). */}
                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo' || apiClient.getUser()?.role === 'finance_director' || apiClient.getUser()?.role === 'finance_team') && (
                  <button
                    onClick={() => navigate("/tracking-finance")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Finance
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo' || apiClient.getUser()?.role === 'finance_director' || apiClient.getUser()?.role === 'finance_team') && (
                  <button
                    onClick={() => navigate("/dialer")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Power Dialer
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'optilex' || apiClient.getUser()?.role === 'finance_team') && (
                  <button
                    onClick={() => navigate("/optilex-board")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Board Owner
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo' || apiClient.getUser()?.role === 'marketing' || apiClient.getUser()?.role === 'acquisition_director', 'head_of_acquisition') && (
                  <button
                    onClick={() => navigate("/meta-ads")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Meta Ads
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo') && (
                  <button
                    onClick={() => navigate("/ceo/variables")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Calcul des variables
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo') && (
                  <button
                    onClick={() => navigate("/variables/setters")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Contribution des setters
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo' || apiClient.getUser()?.role === 'hr') && (
                  <button
                    onClick={() => navigate("/rh-dashboard")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Dashboard RH
                  </button>
                )}

                {(apiClient.getUser()?.role === 'admin' || apiClient.getUser()?.role === 'ceo' || apiClient.getUser()?.role === 'hr') && (
                  <button
                    onClick={() => navigate("/work-hours")}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                      borderRadius: '8px', border: 'none', background: 'transparent',
                      color: darkMode ? '#f5f5f7' : '#1d1d1f', fontSize: '14px', fontWeight: 500,
                      cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    Heures de travail
                  </button>
                )}

              </div>
            </div>

            {/* Dark Mode Toggle */}
            <div style={{
              width: collapsed ? 0 : '80px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: collapsed ? 'hidden' : 'visible',
              opacity: collapsed ? 0 : hideDarkToggle ? 0.4 : 1,
              transition: 'width 0.35s ease, opacity 0.25s ease',
              pointerEvents: collapsed || hideDarkToggle ? 'none' : 'auto',
              flexShrink: 0,
            }}>
              <img
                src={darkMode ? darkIcon : lightIcon}
                alt={darkMode ? "Dark mode" : "Light mode"}
                onClick={() => { if (!hideDarkToggle) setDarkMode(!darkMode); }}
                title={hideDarkToggle ? "Reposez vos yeux 🌙" : darkMode ? "Mode clair" : "Mode sombre"}
                style={{
                  width: '80px',
                  height: 'auto',
                  cursor: 'pointer',
                  transition: 'transform 0.2s ease'
                }}
                onMouseEnter={(e) => e.target.style.transform = 'scale(1.05)'}
                onMouseLeave={(e) => e.target.style.transform = 'scale(1)'}
              />
            </div></>}

            {/* Comptes « dashboard seul » (Paul) : « Mes pages » leur reste masqué ; hors du
                dashboard (sa Tracking Sheet, 2026-09-30), un retour direct vers /ceo. */}
            {dashboardOnly && ['ceo', 'admin'].includes(apiClient.getUser()?.role)
              && !window.location.pathname.startsWith('/ceo') && (
              <button
                onClick={() => navigate('/ceo')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 12px', minHeight: 34, maxHeight: 34, borderRadius: 10, border: 'none',
                  background: darkMode ? '#2a2b2e' : '#eef0f6', color: darkMode ? '#eef0f6' : '#1e2330',
                  fontSize: 13, fontWeight: 500, cursor: 'pointer', transition: 'background 0.15s',
                  opacity: collapsed ? 0 : 1, maxWidth: collapsed ? 0 : '200px', overflow: 'hidden',
                  pointerEvents: collapsed ? 'none' : 'auto', flexShrink: 0, whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? '#2a2b36' : '#e2e6ef'}
                onMouseLeave={(e) => e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#eef0f6'}
              >
                <span aria-hidden="true">←</span>
                <span>Dashboard</span>
              </button>
            )}

            {/* Logout — en deux temps : ⏻ arme, « Se déconnecter » confirme, ✕ annule. */}
            <div
              role="group"
              aria-label="Déconnexion"
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                height: 34,
                marginLeft: collapsed ? 0 : 6,
                paddingLeft: collapsed ? 0 : 8,
                borderLeft: collapsed ? 'none' : `1px solid ${darkMode ? '#2a2b36' : '#e2e6ef'}`,
                maxWidth: collapsed ? 0 : 220,
                opacity: collapsed ? 0 : 1,
                overflow: 'hidden',
                transition: 'max-width 0.35s ease, opacity 0.25s ease',
                pointerEvents: collapsed ? 'none' : 'auto',
                flexShrink: 0,
              }}
            >
              {logoutArmed ? (
                <>
                  <button
                    type="button"
                    onClick={logout}
                    autoFocus
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      height: 34, padding: '0 12px', borderRadius: 10, border: 'none',
                      background: darkMode ? '#ff453a' : '#ff3b30', color: '#fff',
                      fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
                      fontFamily: 'inherit',
                      animation: 'navbarLogoutArm 0.22s cubic-bezier(0.16, 1, 0.3, 1) both',
                    }}
                  >
                    <span aria-hidden="true">⏻</span>
                    Se déconnecter
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoutArmed(false)}
                    aria-label="Annuler la déconnexion"
                    title="Annuler"
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      width: 34, height: 34, borderRadius: 10, border: 'none',
                      background: darkMode ? '#2a2b2e' : '#f5f5f7',
                      color: darkMode ? '#8b8d93' : '#86868b',
                      cursor: 'pointer', fontSize: 14, fontFamily: 'inherit',
                    }}
                  >
                    ✕
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setLogoutArmed(true)}
                  title="Déconnexion"
                  aria-label="Déconnexion"
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    width: 34, height: 34, borderRadius: 10, border: 'none',
                    background: darkMode ? '#2a2b2e' : '#f5f5f7',
                    color: darkMode ? '#8b8d93' : '#86868b',
                    cursor: 'pointer', fontSize: 14,
                    transition: 'background 0.2s, color 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = darkMode ? '#3a3b40' : '#e9e9ee';
                    e.currentTarget.style.color = darkMode ? '#eef0f6' : '#1e2330';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = darkMode ? '#2a2b2e' : '#f5f5f7';
                    e.currentTarget.style.color = darkMode ? '#8b8d93' : '#86868b';
                  }}
                >
                  ⏻
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── STATUT DISPO/INDISPO (chantier réactivité) ── */}
      {!collapsed && !dashboardOnly && <AvailabilityControl darkMode={darkMode} />}

      {/* ── NOTIFICATION ISLAND (visible only when navbar is expanded) ── */}
      {SHOW_GENERAL_NOTIFICATIONS && globalNotifs.length > 0 && !collapsed && (
        <div
          ref={notifIslandRef}
          onMouseEnter={() => { if (hoverDelayRef.current) { clearTimeout(hoverDelayRef.current); hoverDelayRef.current = null; } setIslandOpen(true); }}
          onMouseLeave={() => { if (!notifIslandOpen) { hoverDelayRef.current = setTimeout(() => setIslandOpen(false), 450); } }}
          style={{
            pointerEvents: 'auto',
            position: 'relative',
            marginLeft: 8,
            animation: 'notifIslandAppear 0.45s cubic-bezier(0.34,1.56,0.64,1) both',
            transform: 'translateZ(0)',
          }}
        >
          {/* Notification pill */}
          <button ref={notifBellRef} aria-label="Notifications" aria-expanded={notifIslandOpen}
            onClick={() => { setGlobalPreview(null); setNotifIslandOpen(!notifIslandOpen); if (!notifIslandOpen) setNotifTab(unreadCount ? 'unread' : 'read'); }}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 12px', height: 52,
              borderRadius: 16,
              border: `1px solid ${darkMode ? 'rgba(42,43,54,0.6)' : 'rgba(226,230,239,0.6)'}`,
              background: darkMode ? 'rgba(30,31,40,0.45)' : 'rgba(255,255,255,0.40)',
              backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
              boxShadow: darkMode ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 20px rgba(0,0,0,0.06)',
              cursor: 'pointer', fontFamily: 'inherit',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = darkMode ? 'rgba(30,31,40,0.65)' : 'rgba(255,255,255,0.65)'}
            onMouseLeave={(e) => e.currentTarget.style.background = darkMode ? 'rgba(30,31,40,0.45)' : 'rgba(255,255,255,0.40)'}
          >
            {/* Bell icon */}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke={darkMode ? '#f5f5f7' : '#1d1d1f'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
              style={{ animation: notifBellShake ? 'bellShake 0.8s ease-in-out' : 'none', transformOrigin: 'top center' }}
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {/* Badge */}
            {unreadCount > 0 && <span style={{
              minWidth: 18, height: 18, borderRadius: 10,
              background: '#ef4444', color: '#fff',
              fontSize: 11, fontWeight: 700,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: '0 5px',
              animation: 'notifBadgePop 0.35s cubic-bezier(0.34,1.56,0.64,1) both',
            }}>
              {unreadCount}
            </span>}
          </button>


        </div>
      )}
      {createPortal(<AnimatePresence>
        {notifIslandOpen && notifPosition && <GlobalNotificationPanel key="notifications-panel" panelRef={notifPanelRef} notifications={globalNotifs} tab={notifTab} setTab={setNotifTab} unreadCount={unreadCount} onReadAll={markAllRead} onRead={(n) => markNotifsRead([n.id])} onOpen={openGlobalNotification} onClose={() => { setNotifIslandOpen(false); setIslandOpen(false); notifBellRef.current?.focus(); }} darkMode={darkMode} position={notifPosition} />}
        {globalPreview && !notifIslandOpen && notifPosition && <GlobalNotificationPreview key={globalPreview.id} notification={globalPreview} onOpen={openGlobalNotification} onClose={() => setGlobalPreview(null)} darkMode={darkMode} position={notifPosition} />}
      </AnimatePresence>, document.body)}
    </div>
  );
}
