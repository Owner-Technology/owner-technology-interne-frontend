// Île des notifications (dev 07/12/2026) : la Dynamic Island revient en haut de la page, en verre liquide, pour les
// notifications seulement. La direction perdait ses notifications : ouvrir une notification la marquait lue et elle
// quittait « Non lues » au passage suivant de la liste, et le menu de gauche ne la montrait qu'une fois ouvert.
// L'île garde devant les yeux la plus récente des non lues jusqu'à ce qu'on la marque lue ou qu'on la replie : rien ne
// s'en va tout seul (l'ancien aperçu disparaissait au bout de 8 s), et l'ouvrir ne la marque pas lue (elle dit alors
// « Ouverte »). « +N » ouvre la liste du menu.
// Même source que le menu (useGlobalNotifications, une seule instance par page) : lire ici, c'est lu dans le menu.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- motion utilisé via JSX (faux positif)
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, Check, ChevronUp, List } from "lucide-react";
import { notificationDate } from "../../../utils/notificationPresentation.js";
import { actionOf, glyphOf } from "./notificationActions.js";
import { wasOpened } from "./openedNotifications.js";
import "./NotificationIsland.css";

// Repliée par la personne : gardé d'une page à l'autre (le menu, et l'île avec lui, remontent à chaque page).
const memory = { folded: null };
const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 };

const ago = (value) => {
  const { iso } = notificationDate(value);
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return `il y a ${d} j`;
};

export default function NotificationIsland({ items, unreadCount, left = 0, darkMode, hidden, onOpen, onMarkRead, onShowAll }) {
  const reduce = useReducedMotion();
  // La plus récente des non lues : celle qu'on a devant soi.
  const lead = items.find((n) => !n.read) || null;
  const [folded, setFolded] = useState(() => memory.folded);
  useEffect(() => { memory.folded = folded; }, [folded]);
  const [hover, setHover] = useState(false);
  // Une nouvelle notification passe devant et rouvre l'île, même repliée.
  const open = !!lead && (folded !== lead.id || hover);
  const others = Math.max(0, unreadCount - (lead ? 1 : 0));
  const action = lead ? actionOf(lead) : null;
  const Glyph = lead ? glyphOf(lead) : Bell;
  const leaveTimer = useRef(null);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);
  if (hidden || typeof document === "undefined") return null;

  const opened = lead ? wasOpened(lead.id) : false;
  const openLead = () => { setFolded(null); onOpen(lead, action?.target || null); };
  const readLead = () => { setFolded(null); onMarkRead([lead.id]); };
  const label = unreadCount ? `${unreadCount} notification${unreadCount > 1 ? "s" : ""} non lue${unreadCount > 1 ? "s" : ""}` : "Aucune notification non lue";

  return createPortal(
    <div className="nisl-dock" style={{ "--nisl-left": `${left}px` }}>
      <motion.div layout transition={reduce ? { duration: 0 } : SPRING}
        className={`nisl${open ? " is-open" : ""}${darkMode ? " is-dark" : ""}${unreadCount ? " has-unread" : ""}`}
        style={{ borderRadius: open ? 26 : 999 }}
        onMouseEnter={() => { clearTimeout(leaveTimer.current); if (lead && folded === lead.id) setHover(true); }}
        onMouseLeave={() => { leaveTimer.current = setTimeout(() => setHover(false), 350); }}
        role="region" aria-label="Notifications">
        <span className="nisl-sheen" aria-hidden="true" />
        <AnimatePresence mode="popLayout" initial={false}>
          {open ? (
            <motion.div key={`lead-${lead.id}`} className="nisl-lead" layout="position"
              initial={reduce ? false : { opacity: 0, y: 6, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, filter: "blur(4px)" }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
              <span className="nisl-icon"><Glyph size={16} strokeWidth={1.9} aria-hidden="true" /></span>
              <button type="button" className="nisl-text" onClick={openLead} title={action ? action.label : "Marquer comme lue"}>
                <strong>{lead.title || "Notification"}</strong>
                {lead.message && lead.message !== lead.title && <span>{lead.message}</span>}
                <time dateTime={notificationDate(lead.created_at).iso}>{ago(lead.created_at)}{opened ? " · Ouverte" : action ? ` · ${action.label}` : ""}</time>
              </button>
              <div className="nisl-actions">
                <button type="button" className={`nisl-btn${opened ? " nisl-done" : ""}`} onClick={readLead} aria-label="Marquer comme lue" title="Marquer comme lue">
                  <Check size={15} aria-hidden="true" />{opened && <span>Lue</span>}
                </button>
                <button type="button" className="nisl-btn nisl-more" onClick={onShowAll} title="Voir toutes les notifications">
                  <List size={15} aria-hidden="true" />{others > 0 && <span>+{others > 99 ? "99" : others}</span>}
                </button>
                <button type="button" className="nisl-btn" onClick={() => { setHover(false); setFolded(lead.id); }} aria-label="Replier" title="Replier"><ChevronUp size={15} /></button>
              </div>
            </motion.div>
          ) : (
            <motion.button key="pill" type="button" className="nisl-pill" layout="position" onClick={() => (lead ? (setFolded(null), setHover(false)) : onShowAll())}
              aria-label={label} title={label}
              initial={reduce ? false : { opacity: 0, filter: "blur(3px)" }} animate={{ opacity: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, filter: reduce ? "none" : "blur(3px)" }} transition={{ duration: 0.22 }}>
              <Bell size={15} strokeWidth={2} aria-hidden="true" />
              {unreadCount > 0 && <span className="nisl-count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
    </div>,
    document.body,
  );
}
