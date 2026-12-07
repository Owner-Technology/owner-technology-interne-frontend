// Île des notifications (dev 07/12/2026) : la Dynamic Island revient en haut de la page, en verre liquide, pour les
// notifications seulement. La direction perdait ses notifications : ouvrir une notification la marquait lue et elle
// quittait « Non lues » au passage suivant de la liste, et le menu de gauche ne la montrait qu'une fois ouvert.
// L'île garde devant les yeux la plus récente des non lues jusqu'à ce qu'on la marque lue ou qu'on la replie : rien ne
// s'en va tout seul (l'ancien aperçu disparaissait au bout de 8 s), et l'ouvrir ne la marque pas lue (elle dit alors
// « Ouverte »). « +N » ouvre la liste du menu.
// Même source que le menu (useGlobalNotifications, une seule instance par page) : lire ici, c'est lu dans le menu.
// Verre (dev 07/12/2026 : « c'est pas un vrai liquide glace ») : le fond est déformé sur le bord bombé de l'île, comme
// dans une goutte (liquidGlass.js), avec un liseré de lumière et un reflet qui suit le pointeur. Sur Safari et Firefox,
// qui ne savent pas déformer le fond : bord clair et cœur dépoli. Transparence réduite demandée : surface pleine.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- motion utilisé via JSX (faux positif)
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, Check, ChevronUp, List } from "lucide-react";
import { notificationDate } from "../../../utils/notificationPresentation.js";
import { actionOf, glyphOf } from "./notificationActions.js";
import { wasOpened } from "./openedNotifications.js";
import { canRefract, lensMapURL } from "./liquidGlass.js";
import "./NotificationIsland.css";

// Repliée par la personne : gardé d'une page à l'autre (le menu, et l'île avec lui, remontent à chaque page).
const memory = { folded: null };
const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 };
const BEZEL = 17;          // largeur du bord bombé, en pixels
const BEND = 84;           // force de la déviation au ras du bord
const ONLY = { r: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", g: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", b: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" };
const CORE = "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0";   // le bleu de la carte devient la part de cœur dépoli

// Le filtre que le navigateur applique au fond. D'abord la déviation du bord, sur l'image nette : le rouge, le vert
// et le bleu sont déviés un peu différemment, comme dans un vrai verre (frange irisée au ras du bord). Puis le cœur
// seul est légèrement dépoli pour lire le texte ; le bord reste net, c'est lui qui fait le verre.
function LensFilter({ id, w, h, r }) {
  const map = lensMapURL(w, h, r, BEZEL);
  return (
    <svg className="nisl-defs" aria-hidden="true" width="0" height="0">
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={map} x="0" y="0" width={w} height={h} preserveAspectRatio="none" result="map" />
        {[["r", 1], ["g", 0.94], ["b", 0.88]].map(([c, k]) => [
          <feDisplacementMap key={`d${c}`} in="SourceGraphic" in2="map" scale={BEND * k} xChannelSelector="R" yChannelSelector="G" result={`d${c}`} />,
          <feColorMatrix key={`c${c}`} in={`d${c}`} type="matrix" values={ONLY[c]} result={c} />,
        ])}
        <feBlend in="r" in2="g" mode="screen" result="rg" />
        <feBlend in="rg" in2="b" mode="screen" result="bent" />
        <feGaussianBlur in="bent" stdDeviation="4.5" result="soft" />
        <feColorMatrix in="map" type="matrix" values={CORE} result="core" />
        <feComposite in="soft" in2="core" operator="in" result="softCore" />
        <feMerge result="glass"><feMergeNode in="bent" /><feMergeNode in="softCore" /></feMerge>
        <feColorMatrix in="glass" type="saturate" values="1.45" />
      </filter>
    </svg>
  );
}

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
  // Taille réelle de l'île (pas celle du mouvement en cours) : la carte de déviation est dessinée à cette taille.
  const shell = useRef(null);
  const filterId = `nisl-lens-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [lens] = useState(canRefract);
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const el = shell.current;
    if (!lens || !el || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => setBox((b) => (b && b.w === el.offsetWidth && b.h === el.offsetHeight ? b : { w: el.offsetWidth, h: el.offsetHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [lens, hidden]);
  // Le reflet suit le pointeur : écrit dans le style, sans repasser par React.
  const trackLight = (e) => {
    const el = shell.current; if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--nisl-mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--nisl-my", `${e.clientY - r.top}px`);
  };
  if (hidden || typeof document === "undefined") return null;

  const opened = lead ? wasOpened(lead.id) : false;
  const openLead = () => { setFolded(null); onOpen(lead, action?.target || null); };
  const readLead = () => { setFolded(null); onMarkRead([lead.id]); };
  const label = unreadCount ? `${unreadCount} notification${unreadCount > 1 ? "s" : ""} non lue${unreadCount > 1 ? "s" : ""}` : "Aucune notification non lue";

  return createPortal(
    <div className="nisl-dock" style={{ "--nisl-left": `${left}px` }}>
      {lens && box && <LensFilter id={filterId} w={box.w} h={box.h} r={box.h / 2} />}
      <motion.div ref={shell} layout transition={reduce ? { duration: 0 } : SPRING}
        className={`nisl${open ? " is-open" : ""}${darkMode ? " is-dark" : ""}${unreadCount ? " has-unread" : ""}${lens ? " has-lens" : ""}`}
        style={{ borderRadius: 999 }} onPointerMove={trackLight}
        onMouseEnter={() => { clearTimeout(leaveTimer.current); if (lead && folded === lead.id) setHover(true); }}
        onMouseLeave={() => { leaveTimer.current = setTimeout(() => setHover(false), 350); }}
        role="region" aria-label="Notifications">
        <span className="nisl-lens" aria-hidden="true" style={lens && box ? { backdropFilter: `url(#${filterId}) brightness(1.03)` } : undefined} />
        {!lens && <span className="nisl-core" aria-hidden="true" />}
        <span className="nisl-tint" aria-hidden="true" />
        <span className="nisl-spec" aria-hidden="true" />
        <span className="nisl-glow" aria-hidden="true" />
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
