// Île des notifications (dev 07/12/2026) : la Dynamic Island revient en haut de la page, en verre liquide, pour les
// notifications seulement.
// Comportement (dev 07/12/2026 : « elle reste ouverte tout le temps… aucune pensée système », puis « c'est pas comme
// avant, où je pouvais checker mes lus et non lus directement depuis la barre en haut… je vois juste une notification
// au hasard ») : l'île est la cloche du haut de page.
//   · au repos : une pastille, la cloche et le nombre de non lues (la cloche seule quand tout est lu) ;
//   · un appui sur la pastille : l'île se déploie sur la liste, la même que celle du menu (Non lues, Toutes, lues
//     récemment, marquer lu, retirer). Elle reste ouverte tant qu'on y travaille ; Échap, un appui ailleurs, ou ouvrir
//     une notification la replient ;
//   · une notification arrive : l'île s'ouvre sur elle seule quelques secondes, puis se replie d'elle-même ; le pointeur
//     ou le focus posé dessus la retient. Le texte mène à la notification, « Marquer comme lue » la range, la liste ouvre tout ;
//   · le pointeur qui passe n'ouvre rien : on ne montre jamais une notification que personne n'a demandée ;
//   · la liste du menu est ouverte : l'île s'efface, la liste dit déjà tout.
// Rien ne se perd : se replier ne marque rien lu.
// Même source que le menu (useGlobalNotifications, une seule instance par page) : lire ici, c'est lu dans le menu.
// Verre (dev 07/12/2026 : « c'est pas un vrai liquide glace », puis « la distorsion est fausse… c'est très documenté ») :
// le fond est dévié sur le bord bombé de l'île, comme au bord d'une goutte, selon la méthode documentée (liquidGlass.js) :
// légèrement dépoli, puis dévié, puis ravivé ; par-dessus, un liseré de lumière et un reflet qui suit le pointeur. Sur Safari et Firefox,
// qui ne savent pas déformer le fond : bord clair et cœur dépoli. Transparence réduite demandée : surface pleine.
// Mouvement (dev 07/12/2026 : « un in et un out… une manière de stretch, de bounce quand il y a besoin, très ease out ») :
// l'île descend du bord quand elle apparaît et y remonte quand elle n'a plus rien à dire ; d'une page à l'autre elle ne
// rejoue rien. Sa forme s'étire lentement, départ et arrivée doux (dev 07/12/2026 : « trop rapide… ease in, ease out »),
// et son contenu se pose pendant qu'elle finit sa course. Une notification qui arrive descend du haut, et l'île, si elle
// était déjà ouverte, se gonfle un instant ; celle qu'on marque lue est rangée vers la droite ; déployer ou replier la
// liste n'est qu'un fondu, la forme parle. Ouvrir une notification depuis l'île : elle se replie d'abord, la page change
// quand elle est rangée (même dev : « aucune notion de transition »). Animations réduites : fondus seuls.
// Les valeurs vivent dans notificationMotion.js.
// Auteur : quand le serveur le donne (`actor`), sa photo prend la place de l'icône (NotificationAvatar).
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- motion utilisé via JSX (faux positif)
import { AnimatePresence, animate, motion, useAnimationControls, useMotionValue, useReducedMotion } from "framer-motion";
import { Bell, Check, List } from "lucide-react";
import { notificationDate } from "../../../utils/notificationPresentation.js";
import { actionOf } from "./notificationActions.js";
import { wasOpened } from "./openedNotifications.js";
import { canRefract, lensMap } from "./liquidGlass.js";
import { ISLAND_BUMP, STRETCH, islandMotion, leadMotion, panelMotion, pillMotion } from "./notificationMotion.js";
import { timeOf } from "./notificationGestures.js";
import NotificationAvatar from "./NotificationAvatar.jsx";
import Count from "./NotificationCount.jsx";
import "./NotificationIsland.css";

// Gardé d'une page à l'autre (le menu, et l'île avec lui, remontent à chaque page) : l'île était là (elle ne rejoue pas
// son arrivée), et la date de la plus récente des non lues déjà vue (une notification plus récente est une arrivée).
const memory = { present: false, ready: false, newest: 0 };
const PEEK_MS = 6000;      // une arrivée reste ouverte ce temps-là, puis l'île se referme seule
const LEAVE_MS = 500;      // le pointeur parti, l'aperçu attend au moins cet instant avant de se replier
const RADIUS = { pill: 17, lead: 40, panel: 26 };   // rayon de l'île selon ce qu'elle montre (l'aperçu reste une gélule)
const BEZEL = 22;           // largeur du bord bombé, en pixels (au plus le rayon de la forme)
const DEPTH = 1.5;          // épaisseur du verre, en largeurs de bord : règle la force de la déviation
// Dépoli du fond selon ce que l'île montre : presque clair pour la pastille, plus dense sous du texte.
const FROST = { pill: 1.5, lead: 9, panel: 14 };

// Le filtre que le navigateur applique au fond : la carte de déviation (liquidGlass.js), et rien d'autre. Le dépoli et
// la saturation sont des fonctions CSS posées avant et après lui (backdrop-filter), qui savent traiter les bords.
function LensFilter({ id, w, h, r }) {
  const map = lensMap(w, h, r, Math.min(BEZEL, r), DEPTH);
  return (
    <svg className="nisl-defs" aria-hidden="true" width="0" height="0">
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={map.url} x="0" y="0" width={w} height={h} preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale={map.scale} xChannelSelector="R" yChannelSelector="G" />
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

export default function NotificationIsland({ items, unreadCount, loading, left = 0, darkMode, hidden, panel, onPanel, onOpen, onSettled, onMarkRead, children }) {
  const reduce = useReducedMotion();
  // La plus récente des non lues : celle qu'une arrivée met devant les yeux.
  const lead = items.find((n) => !n.read) || null;
  const leadId = lead?.id || null;
  // L'aperçu d'une arrivée (`peek`) dure quelques secondes ; le pointeur ou le focus clavier posé dessus le retient.
  const [peek, setPeek] = useState(null);
  const peekTimer = useRef(null);
  const peekUntil = useRef(0);
  const held = useRef({ pointer: false, focus: false });
  const isHeld = () => held.current.pointer || held.current.focus;
  useEffect(() => () => clearTimeout(peekTimer.current), []);
  const fold = () => { clearTimeout(peekTimer.current); setPeek(null); };
  const wake = (id) => {
    clearTimeout(peekTimer.current);
    peekUntil.current = Date.now() + PEEK_MS;
    setPeek(id);
    if (!isHeld()) peekTimer.current = setTimeout(fold, PEEK_MS);
  };
  const hold = (by) => { held.current[by] = true; clearTimeout(peekTimer.current); };
  // Lâché : l'aperçu finit son temps (un simple passage du pointeur ne l'écourte pas), au moins un court instant.
  const letGo = (by) => {
    held.current[by] = false;
    clearTimeout(peekTimer.current);
    if (!isHeld()) peekTimer.current = setTimeout(fold, Math.max(LEAVE_MS, peekUntil.current - Date.now()));
  };
  // Une arrivée : une non lue plus récente que tout ce qu'on a déjà vu. La première liste de la session ne réveille
  // rien (on ouvre le CRM au calme), un changement de page non plus. Liste déployée : elle y apparaît déjà, l'île se
  // gonfle seulement.
  const leadTime = lead ? timeOf(lead.created_at) : NaN;
  const [bumps, setBumps] = useState(0);
  useEffect(() => {
    if (!memory.ready) {
      if (loading) return;
      memory.ready = true;
      if (Number.isFinite(leadTime)) memory.newest = leadTime;
      return;
    }
    if (!leadId || !Number.isFinite(leadTime) || leadTime <= memory.newest) return;
    memory.newest = leadTime;
    // Un aperçu déjà ouvert se gonfle d'un souffle ; la liste déployée, elle, voit la carte arriver et le compteur
    // rebondir : la faire gonfler tout entière serait trop.
    if (!panel && !hidden && peek) setBumps((n) => n + 1);
    // Menu ouvert : la liste du menu la montre déjà, l'île ne la rejouera pas quand elle reviendra.
    if (!panel && !hidden) wake(leadId);
  }, [leadId, leadTime, loading]);   // eslint-disable-line react-hooks/exhaustive-deps -- seulement quand la tête de liste change
  const present = !hidden;
  const peeking = !panel && !!lead && peek === leadId;
  const face = panel ? "panel" : peeking ? `lead-${leadId}` : "pill";
  const kind = panel ? "panel" : peeking ? "lead" : "pill";
  const open = kind !== "pill";
  useEffect(() => { memory.present = present; }, [present]);
  const [wasPresent] = useState(() => memory.present);
  const others = Math.max(0, unreadCount - (lead ? 1 : 0));
  const action = lead ? actionOf(lead) : null;
  // Ce qui vient de se passer, pour choisir l'entrée et la sortie du contenu : une notification arrive (« arrive »),
  // celle de l'aperçu vient d'être lue (« advance » : elle est rangée), ou l'île se déploie ou se replie (« fold »).
  const [seen, setSeen] = useState(() => ({ face, leadId: peeking ? leadId : null, why: "fold" }));
  let why = seen.why;
  if (seen.face !== face) {
    if (kind === "lead") why = "arrive";
    else if (kind === "pill" && seen.leadId && !items.some((n) => n.id === seen.leadId && !n.read)) why = "advance";
    else why = "fold";
    setSeen({ face, leadId: peeking ? leadId : null, why });
  }
  const bump = useAnimationControls();
  useEffect(() => { if (bumps && !reduce) bump.start(ISLAND_BUMP); }, [bumps, reduce, bump]);
  // Échap ou un appui ailleurs replie : la liste comme l'aperçu.
  const shell = useRef(null);
  const close = () => { fold(); if (panel) onPanel(false); };
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (shell.current && !shell.current.contains(e.target)) close(); };
    // Échap replie seulement si la personne est sur l'île (ou nulle part) : fermer une fenêtre de la page ne la replie pas.
    const key = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const at = document.activeElement;
      if (at && at !== document.body && !shell.current?.contains(at)) return;
      close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); };
  }, [open, panel]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Au clavier, le focus suit le contenu quand il change : sinon il tombe dans le vide avec le bouton qui disparaît.
  // Le bouton qui s'en va est encore là le temps de sa sortie : on passe à l'onglet de la liste, au texte de l'aperçu,
  // ou à la pastille quand l'île se replie.
  useLayoutEffect(() => {
    const el = shell.current; const from = document.activeElement;
    if (!el || !from || !el.contains(from)) return;
    const to = kind === "panel" ? el.querySelector(".sb-notif-tabs .is-on")
      : [...el.querySelectorAll(`[data-nisl="${kind === "lead" ? "text" : "pill"}"]`)].filter((b) => b !== from && !b.closest("[data-motion-pop-id]")).pop();
    if (to) to.focus({ preventScroll: true });
  }, [face]);   // eslint-disable-line react-hooks/exhaustive-deps -- seulement quand le contenu change
  // La forme de l'île : elle prend vraiment la largeur, la hauteur et le rayon de son contenu du moment (pastille,
  // aperçu, liste), image par image. Ce n'est pas une mise à l'échelle : le contenu, le rayon et le verre restent justes
  // pendant qu'elle s'étire. Au premier affichage d'une page elle est posée d'emblée à sa taille, sans mouvement.
  const filterId = `nisl-lens-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [lens] = useState(canRefract);
  const fit = useRef(null);
  const w = useMotionValue(0); const h = useMotionValue(0); const r = useMotionValue(RADIUS.pill);
  const target = useRef(null);
  const shown = useRef(null);   // ce que l'île montrait avant ce changement de forme
  const runs = useRef([]);
  // `settled` : la forme est posée. La déviation du fond n'est dessinée qu'à ce moment-là, à la taille exacte (`glass`) ;
  // pendant l'étirement le verre est dépoli, et les deux se fondent l'un dans l'autre.
  const [settled, setSettled] = useState(true);
  const [glass, setGlass] = useState(null);
  const settledWith = useRef(onSettled);
  settledWith.current = onSettled;
  useEffect(() => () => runs.current.forEach((a) => a.stop()), []);
  useLayoutEffect(() => {
    const el = fit.current?.querySelector(`[data-face="${face}"]`);
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const go = () => {
      const to = { w: el.offsetWidth, h: el.offsetHeight, r: Math.min(RADIUS[kind], el.offsetHeight / 2) };
      const was = target.current;
      if (!to.w || !to.h || (was && was.w === to.w && was.h === to.h && was.r === to.r)) return;
      target.current = to;
      const move = shown.current === "panel" && kind === "panel" ? STRETCH.resize : STRETCH[kind];
      shown.current = kind;
      runs.current.forEach((a) => a.stop());
      const land = () => { runs.current = []; setGlass(to); setSettled(true); settledWith.current?.(kind); };
      if (!was || reduce) { w.set(to.w); h.set(to.h); r.set(to.r); land(); return; }
      setSettled(false);
      runs.current = [animate(w, to.w, { ...move, onComplete: land }), animate(h, to.h, move), animate(r, to.r, move)];
    };
    go();
    const ro = new ResizeObserver(go);
    ro.observe(el);
    return () => ro.disconnect();
  }, [face, kind, present, reduce]);   // eslint-disable-line react-hooks/exhaustive-deps -- les valeurs animées ne changent pas
  // Le reflet suit le pointeur : écrit dans le style, sans repasser par React.
  const trackLight = (e) => {
    const el = shell.current; if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--nisl-mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--nisl-my", `${e.clientY - r.top}px`);
  };
  if (typeof document === "undefined") return null;

  const opened = lead ? wasOpened(lead.id) : false;
  const openLead = () => { fold(); onOpen(lead, action?.target || null); };
  const readLead = () => onMarkRead([lead.id]);
  const showAll = () => { fold(); onPanel(true); };
  const label = unreadCount ? `Notifications, ${unreadCount} non lue${unreadCount > 1 ? "s" : ""}` : "Notifications";

  return createPortal(
    <div className="nisl-dock" style={{ "--nisl-left": `${left}px` }}>
      {present && lens && glass && <LensFilter id={filterId} w={glass.w} h={glass.h} r={glass.r} />}
      <AnimatePresence initial={!wasPresent}>
        {present && (
          <motion.div key="island" className="nisl-rise" variants={islandMotion(reduce)} initial="hidden" animate="shown" exit="gone">
            <motion.div className="nisl-bump" animate={bump}>
              <motion.div ref={shell}
                className={`nisl is-${kind}${darkMode ? " is-dark" : " is-owner"}${lens ? " has-lens" : ""}${settled ? "" : " is-moving"}`}
                style={{ width: w, height: h, borderRadius: r }} onPointerMove={trackLight}
                onPointerEnter={(e) => { if (e.pointerType !== "touch") hold("pointer"); }} onPointerLeave={(e) => { if (e.pointerType !== "touch") letGo("pointer"); }}
                onFocus={(e) => { if (e.target.matches?.(":focus-visible")) hold("focus"); }}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) letGo("focus"); }}
                role="region" aria-label="Notifications">
                <span className="nisl-lens" aria-hidden="true" style={lens && glass ? { backdropFilter: `blur(${FROST[kind]}px) url(#${filterId}) saturate(1.6) brightness(1.04)` } : undefined} />
                <span className="nisl-core" aria-hidden="true" />
                <span className="nisl-tint" aria-hidden="true" />
                <span className="nisl-spec" aria-hidden="true" />
                <span className="nisl-glow" aria-hidden="true" />
                <div className="nisl-fit" ref={fit}>
                <AnimatePresence mode="popLayout" initial={false} custom={why}>
                  {kind === "panel" ? (
                    <motion.div key="panel" className="nisl-panel" data-face="panel" variants={panelMotion(reduce)} initial="hidden" animate="shown" exit="gone">
                      {children}
                    </motion.div>
                  ) : kind === "lead" ? (
                    <motion.div key={face} className="nisl-lead" data-face={face} variants={leadMotion(reduce)} custom={why} initial="hidden" animate="shown" exit="gone">
                      <NotificationAvatar n={lead} className="nisl-icon" />
                      <button type="button" className="nisl-text" data-nisl="text" onClick={openLead} title={action ? action.label : undefined}>
                        <strong>{lead.title || "Notification"}</strong>
                        {lead.message && lead.message !== lead.title && <span>{lead.message}</span>}
                        <time dateTime={notificationDate(lead.created_at).iso}>{ago(lead.created_at)}{opened ? " · Ouverte" : action ? ` · ${action.label}` : ""}</time>
                      </button>
                      <div className="nisl-actions">
                        <button type="button" className="nisl-btn nisl-done" onClick={readLead} aria-label="Marquer comme lue">
                          <Check size={15} aria-hidden="true" /><span>Marquer comme lue</span>
                        </button>
                        <button type="button" className="nisl-btn nisl-more" onClick={showAll} aria-label="Voir toutes les notifications" title="Voir toutes les notifications">
                          <List size={15} aria-hidden="true" />{others > 0 && <span>+{others > 99 ? "99" : others}</span>}
                        </button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.button key="pill" type="button" className={`nisl-pill${unreadCount ? "" : " is-quiet"}`} data-nisl="pill" data-face="pill" onClick={showAll}
                      aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={false}
                      variants={pillMotion(reduce)} initial="hidden" animate="shown" exit="gone">
                      <Bell size={15} strokeWidth={2} aria-hidden="true" />
                      {unreadCount > 0 && <Count className="nisl-count" value={unreadCount > 99 ? "99+" : unreadCount} />}
                    </motion.button>
                  )}
                </AnimatePresence>
                </div>
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
