// Notifications dans le menu de gauche (dev 09/11/2026) : en haut du menu, une ligne « Notifications » qui passe
// au rouge, avec son compteur, tant qu'il reste quelque chose à lire. Un clic ouvre la liste DANS le menu (il
// s'élargit le temps de la lecture) : Toutes / Non lues, chaque notification avec son action, « Tout marquer comme
// lu » en bas. Échap ou la flèche de retour referment.
// Gestion (dev 16/11/2026, « je ne peux pas les lire en intégralité », « un système de coche pour la suppression de
// masse ») : le texte se lit en entier (« Lire la suite »), la liste s'allonge (« Voir plus »), et « Sélectionner »
// fait apparaître des cases pour marquer lu ou retirer plusieurs notifications d'un coup. Retirer ne touche que sa
// propre liste : les autres destinataires gardent la leur.
// Non lues (dev 21/11/2026) : la liste s'ouvre sur « Non lues ». Depuis le 07/12/2026, ouvrir une notification ou la
// lire en entier ne la marque plus lue : elle reste dans « Non lues » jusqu'à « Marquer comme lue » (bouton, point vert,
// sélection ou « Tout marquer comme lu »). La direction perdait celles qu'elle avait ouvertes.
// Mouvement (dev 21/11/2026 : « quand on les supprime, quand on les ouvre, que ce soit vraiment rassurant ») : une
// notification retirée se teinte de rouge et glisse vers la droite avant que la place se referme ; une notification lue
// quitte « Non lues » en se repliant ; plusieurs à la fois partent en cascade ; le point vert se rétracte ; le texte
// révélé apparaît en fondu ; les compteurs rebondissent quand ils changent. Animations réduites : simple fondu.
// Arrivée sur une page (dev 07/12/2026 : « quand tu arrives sur un message, la transition est mauvaise ») : chaque page
// remonte le menu, et la liste rejouait son entrée (fondu, glissé) puis repartait du haut avant de recentrer la
// notification ouverte. Désormais la liste n'entre en mouvement que quand on l'ouvre ; d'une page à l'autre elle reste
// immobile, au même endroit de défilement, la notification ouverte posée sur une surface claire (plus de barre à gauche).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
// eslint-disable-next-line no-unused-vars -- motion utilisé via JSX (faux positif)
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Bell, Check, CheckCheck, ShieldAlert, Trash2 } from "lucide-react";
import { notificationDate } from "../../../utils/notificationPresentation.js";
import { actionOf, glyphOf } from "./notificationActions.js";
import { panelMemory } from "./panelMemory.js";
import { wasOpened } from "./openedNotifications.js";
import { UNDO_MS } from "./useGlobalNotifications.js";
import { pinIntoView } from "../../../utils/pinIntoView.js";

const ago = (value) => {
  const { iso } = notificationDate(value);
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} j`;
};
// Titre ou texte coupé (mesuré, pas deviné à la longueur) : « Lire la suite » affiche tout. La mesure est gardée d'une
// page à l'autre : la liste remontée a d'emblée la même hauteur, rien ne bouge sous les yeux.
const clipMemory = new Map();
function useClipped(id, open, deps) {
  const titleRef = useRef(null);
  const textRef = useRef(null);
  const [clipped, setClipped] = useState(() => clipMemory.get(id) || false);
  useLayoutEffect(() => {
    if (open) return undefined;
    const t = titleRef.current; const p = textRef.current;
    const measure = () => {
      const v = !!((t && t.scrollWidth > t.clientWidth + 1) || (p && p.scrollHeight > p.clientHeight + 1));
      clipMemory.set(id, v);
      setClipped(v);
    };
    measure();
    // Le menu s'élargit à l'ouverture du panneau : on remesure quand la largeur change.
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    [t, p].forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [open, ...deps]);   // eslint-disable-line react-hooks/exhaustive-deps
  return { titleRef, textRef, clipped };
}

// « Lire la suite » / « Réduire » (dev 17/11/2026, « des lettres qui grossissent ») : la carte change de hauteur pour de
// vrai, en glissant de l'ancienne à la nouvelle, au lieu d'être étirée. Le texte garde sa taille et les cartes
// du dessous suivent d'elles-mêmes. Un second clic pendant le mouvement repart de la hauteur du moment.
function useHeightGlide(open, reduce, onExpand) {
  const cardRef = useRef(null);
  const fromRef = useRef(null);
  const expand = () => { fromRef.current = cardRef.current?.getBoundingClientRect().height ?? null; onExpand(); };
  useLayoutEffect(() => {
    const el = cardRef.current; const from = fromRef.current;
    fromRef.current = null;
    if (!el || from == null || reduce || typeof el.animate !== "function") return undefined;
    const to = el.getBoundingClientRect().height;
    if (Math.abs(to - from) < 1) return undefined;
    el.style.overflow = "hidden";
    const anim = el.animate([{ boxSizing: "border-box", height: `${from}px` }, { boxSizing: "border-box", height: `${to}px` }],
      { duration: 240, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    const done = () => { el.style.overflow = ""; };
    anim.onfinish = done; anim.oncancel = done;
    return () => anim.cancel();
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  return { cardRef, expand };
}

export function NotificationsRow({ collapsed, unread, open, onToggle }) {
  const label = unread ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications";
  return (
    <div className={`sb-notif-row${collapsed ? " is-collapsed" : ""}`}>
      <button type="button" className={`sb-notif-btn${unread ? " has-unread" : ""}${open ? " is-open" : ""}`} onClick={onToggle}
        aria-expanded={open} aria-label={label} title={collapsed ? label : undefined}>
        <span className="sb-notif-bell"><Bell size={16} strokeWidth={2} aria-hidden="true" /></span>
        {!collapsed && <span className="sb-notif-label">Notifications</span>}
        {unread > 0 && <Count className="sb-notif-count" value={unread > 99 ? "99+" : unread} />}
      </button>
    </div>
  );
}

const EASE = [0.22, 1, 0.36, 1];          // courbe du style Owner
const AWAY = [0.5, 0, 0.75, 0.25];        // ce qui s'en va (mouvement de rangement)
// Un compteur qui change rebondit, pour qu'on voie que le geste a été pris en compte.
// Pas au premier affichage : seulement quand la valeur change sous les yeux.
function Count({ value, className }) {
  const reduce = useReducedMotion();
  const shownOnce = useRef(false);
  useEffect(() => { shownOnce.current = true; }, []);
  return (
    <motion.span key={value} className={className} initial={shownOnce.current && !reduce ? { scale: 1.35 } : false} animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 18 }}>{value}</motion.span>
  );
}


// Repère de jour : « Aujourd'hui », « Hier », puis « Lundi 16 novembre » (heure de Paris).
const dayKeyOf = (value) => {
  const { iso } = notificationDate(value);
  return iso ? new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date(iso)) : "";
};
function dayLabel(key) {
  if (!key) return "";
  const today = dayKeyOf(new Date().toISOString());
  const yesterday = dayKeyOf(new Date(Date.now() - 86400000).toISOString());
  if (key === today) return "Aujourd’hui";
  if (key === yesterday) return "Hier";
  const label = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${key}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function NotificationsPanel({ items, unreadCount, total, view, onView, onMore, loading, failed, onRetry, onOpen, onMarkRead, onReadAll, onDismiss, toast, onClose }) {
  const reduce = useReducedMotion();
  const [expanded, setExpanded] = useState(() => panelMemory.expanded || {});
  useEffect(() => { panelMemory.expanded = expanded; }, [expanded]);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [confirm, setConfirm] = useState(false);
  // La notification ouverte en dernier : surlignée dans la liste, retrouvée et montrée dans chaque onglet.
  const [current, setCurrent] = useState(() => panelMemory.current);
  // Ouverte à l'instant (geste de la personne) ou simplement remontée par le changement de page.
  const [entering] = useState(() => !panelMemory.shown);
  useEffect(() => { panelMemory.shown = true; }, []);
  const listRef = useRef(null);
  useLayoutEffect(() => {
    if (!entering && listRef.current) listRef.current.scrollTop = panelMemory.scroll || 0;
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // Comment chaque notification qui va quitter la liste s'en va : retirée (« remove ») ou lue (« read »), et son rang
  // dans un départ groupé. Lu par les cartes qui sortent au moment de leur départ (AnimatePresence `custom`).
  const [leaving, setLeaving] = useState({});
  const leavingTimer = useRef(null);
  const markLeaving = (list, kind) => {
    setLeaving(Object.fromEntries(list.map((n, order) => [n.id, { kind, order }])));
    clearTimeout(leavingTimer.current);   // les départs finis, plus rien n'est en route
    leavingTimer.current = setTimeout(() => setLeaving({}), 1600);
  };
  useEffect(() => () => clearTimeout(leavingTimer.current), []);
  // Ouvrir ou lire en entier ne marque plus lu (dev 07/12/2026) : seule une notification marquée lue quitte « Non lues ».
  const shown = view === "unread" ? items.filter((n) => !n.read) : items;
  const left = Math.max(0, total - items.length);
  // Changer d'onglet ou quitter la sélection repart de zéro.
  useEffect(() => { setPicked(new Set()); setConfirm(false); }, [view, selecting]);
  // « Toutes » : la notification ouverte est chargée (« Voir plus » au besoin), puis amenée sous les yeux.
  useEffect(() => {
    if (view !== "all" || !current || loading || items.some((n) => n.id === current) || left <= 0) return;
    onMore();
  }, [view, current, loading, items, left, onMore]);
  // Centrée et gardée là le temps que la liste finisse de se remplir (même outil que les messages de la fiche).
  const shownFor = useRef(entering ? null : `${view}|${current}`);   // remontée : déjà à sa place
  const stopShow = useRef(() => {});
  useEffect(() => () => stopShow.current(), []);
  useEffect(() => {
    if (!current || shownFor.current === `${view}|${current}` || !document.getElementById(`notif-${current}`)) return;
    shownFor.current = `${view}|${current}`;
    stopShow.current();
    stopShow.current = pinIntoView(() => document.getElementById(`notif-${current}`), { hold: 1200 });
  });
  useEffect(() => { setConfirm(false); }, [picked]);
  const toggle = (id) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const allPicked = shown.length > 0 && shown.every((n) => picked.has(n.id));
  const ids = [...picked];
  const readPicked = async () => { markLeaving(shown.filter((n) => picked.has(n.id)), "read"); await onMarkRead(ids, { undo: true }); setSelecting(false); };
  const removePicked = async () => {
    if (!confirm) { setConfirm(true); return; }
    markLeaving(shown.filter((n) => picked.has(n.id)), "remove");
    await onDismiss(ids);
    setSelecting(false);
  };
  const removeOne = (ids1) => { markLeaving(shown.filter((n) => ids1.includes(n.id)), "remove"); return onDismiss(ids1); };
  // Marquer lue, d'un geste explicite : la seule façon (avec la sélection et « Tout marquer comme lu ») de quitter « Non lues ».
  const readOne = (n) => { markLeaving([n], "read"); return onMarkRead([n.id]); };
  const readAll = () => { markLeaving(shown.filter((n) => !n.read), "read"); return onReadAll(); };
  // Ouvrir une notification : elle devient la notification en cours, surlignée, et reste non lue (dev 07/12/2026 : la
  // direction perdait celles qu'elle avait ouvertes) ; la liste ne se ferme pas.
  const openOne = (n, target) => {
    if (target) {
      panelMemory.current = n.id;
      setCurrent(n.id);
      shownFor.current = `${view}|${n.id}`;   // déjà sous les yeux : pas de défilé
    }
    onOpen(n, target);
  };
  const expand = (n) => setExpanded((e) => ({ ...e, [n.id]: !e[n.id] }));
  return (
    <section className={`sb-notif-panel${selecting ? " is-selecting" : ""}${entering ? " is-entering" : ""}`} aria-label="Notifications">
      <header className="sb-notif-head">
        <button type="button" className="sb-notif-back" onClick={onClose} aria-label="Revenir au menu"><ArrowLeft size={16} aria-hidden="true" /></button>
        <h2>Notifications</h2>
        <button type="button" className={`sb-notif-select${selecting ? " is-on" : ""}`} onClick={() => setSelecting((s) => !s)} disabled={!selecting && !shown.length}
          aria-pressed={selecting}>{selecting ? "Terminé" : "Sélectionner"}</button>
        <div className="sb-notif-tabs" role="tablist" aria-label="Filtrer les notifications">
          {[["all", "Toutes"], ["unread", "Non lues"]].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "is-on" : ""} onClick={() => onView(k)}>
              {l}{k === "unread" && unreadCount > 0 && <Count value={unreadCount} />}
            </button>
          ))}
        </div>
      </header>
      <div ref={listRef} className="sb-notif-list ceo-side-scroll" onScroll={(e) => { panelMemory.scroll = e.currentTarget.scrollTop; }}>
        <AnimatePresence initial={false} custom={leaving}>
          {shown.flatMap((n, i) => {
            const key = dayKeyOf(n.created_at);
            const head = i === 0 || key !== dayKeyOf(shown[i - 1].created_at)
              ? [<motion.div key={`day:${key}`} className="sb-notif-day" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}>{dayLabel(key)}</motion.div>]
              : [];
            return [...head,
              <NotificationItem key={n.id} n={n} i={i} reduce={reduce} selecting={selecting} on={picked.has(n.id)} open={!!expanded[n.id]}
                current={current === n.id} onToggle={() => toggle(n.id)} onExpand={() => expand(n)} onOpen={openOne} onRead={() => readOne(n)} onDismiss={removeOne} />];
          })}
        </AnimatePresence>
        {!shown.length && loading && <NotificationSkeleton reduce={reduce} />}
        {!shown.length && !loading && failed && (
          <div className="sb-notif-empty is-failed" role="alert">
            <ShieldAlert size={22} aria-hidden="true" />
            <p>Les notifications n’ont pas pu être chargées.</p>
            <button type="button" className="sb-notif-retry" onClick={onRetry}>Réessayer</button>
          </div>
        )}
        {!shown.length && !loading && !failed && (
          <motion.div className="sb-notif-empty" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE, delay: 0.12 }}>
            {view === "unread" ? (
              <motion.span className="sb-notif-done" initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 16, delay: 0.2 }}><CheckCheck size={20} aria-hidden="true" /></motion.span>
            ) : <Bell size={22} aria-hidden="true" />}
            <p>{view === "unread" ? "Tout est lu." : "Aucune notification."}</p>
          </motion.div>
        )}
        {left > 0 && shown.length > 0 && (
          <button type="button" className="sb-notif-load" onClick={onMore} disabled={loading}>
            {loading ? "Chargement…" : `Voir plus · ${left} autre${left > 1 ? "s" : ""}`}
          </button>
        )}
      </div>
      <UndoToast toast={toast} reduce={reduce} />
      <footer className="sb-notif-foot">
        {selecting ? (
          <div className="sb-notif-bulk">
            <button type="button" className="sb-notif-all" onClick={() => setPicked(allPicked ? new Set() : new Set(shown.map((n) => n.id)))}>
              <span className={`sb-notif-check${allPicked ? " is-on" : ""}`} aria-hidden="true">{allPicked && <Check size={13} strokeWidth={3} />}</span>
              {picked.size ? `${picked.size} sélectionnée${picked.size > 1 ? "s" : ""}` : "Tout sélectionner"}
            </button>
            <span className="sb-notif-bulk-acts">
              <button type="button" onClick={readPicked} disabled={!picked.size} title="Marquer comme lues"><CheckCheck size={15} aria-hidden="true" />Lu</button>
              <button type="button" className={`sb-notif-remove${confirm ? " is-confirm" : ""}`} onClick={removePicked} disabled={!picked.size}>
                <Trash2 size={14} aria-hidden="true" />{confirm ? `Retirer ${picked.size} ?` : "Retirer"}
              </button>
            </span>
          </div>
        ) : (
          <button type="button" onClick={readAll} disabled={!unreadCount}><CheckCheck size={15} aria-hidden="true" />Tout marquer comme lu</button>
        )}
      </footer>
    </section>
  );
}

// Arrivée en cascade ; départ selon `leaving` (passé par AnimatePresence au moment où la carte quitte la liste) :
// retirée = teinte rouge, glissement à droite, puis la place se referme ; lue ou partie autrement = fondu, puis la place
// se referme. Dans un départ groupé, chaque carte attend son tour.
const COLLAPSE = { height: 0, paddingTop: 0, paddingBottom: 0, borderBottomWidth: 0, overflow: "hidden" };
function itemMotion(id, reduce) {
  return {
    hidden: { opacity: 0, y: 10 },
    shown: (i) => ({ opacity: 1, y: 0, transition: { delay: typeof i === "number" ? Math.min(i, 8) * 0.038 : 0, duration: 0.32, ease: EASE } }),
    gone: (leaving) => {
      const how = leaving && typeof leaving === "object" ? leaving[id] : null;
      const delay = how ? Math.min(how.order, 10) * 0.045 : 0;
      if (reduce) return { opacity: 0, transition: { duration: 0.15, delay } };
      if (how?.kind === "remove") {
        return { ...COLLAPSE, opacity: 0, x: 56, backgroundColor: "var(--sb-red-bg)",
          transition: { default: { duration: 0.26, ease: EASE, delay: delay + 0.2 }, backgroundColor: { duration: 0.12, delay },
            x: { duration: 0.28, ease: AWAY, delay: delay + 0.04 }, opacity: { duration: 0.22, delay: delay + 0.1 } } };
      }
      return { ...COLLAPSE, opacity: 0,
        transition: { default: { duration: how ? 0.28 : 0.2, ease: EASE, delay: delay + (how ? 0.1 : 0) }, opacity: { duration: 0.18, delay } } };
    },
  };
}

// Premier chargement : trois cartes d'attente plutôt qu'une liste vide (rien ne laisse croire qu'il n'y a rien).
function NotificationSkeleton({ reduce }) {
  return (
    <div className="sb-notif-skel" aria-hidden="true">
      {[0, 1, 2].map((k) => (
        <motion.div key={k} className="sb-notif-skel-row" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ delay: k * 0.06, duration: 0.25 }}>
          <span className="sb-notif-skel-ic" /><span className="sb-notif-skel-lines"><i /><i /></span>
        </motion.div>
      ))}
    </div>
  );
}

// Le geste qui vient d'être fait, et son « Annuler » tant qu'il n'est pas parti (la barre fond pendant ce temps) ; un
// refus du serveur s'affiche ici aussi, en rouge.
function UndoToast({ toast, reduce }) {
  return (
    <div className="sb-notif-toast-slot" role="status" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.key} className={`sb-notif-toast is-${toast.tone}`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10, transition: { duration: 0.18, ease: AWAY } }}
            transition={{ duration: 0.28, ease: EASE }}>
            {toast.tone === "error" ? <ShieldAlert size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
            <span>{toast.text}</span>
            {toast.undo && <button type="button" onClick={toast.undo}>Annuler</button>}
            {toast.undo && !reduce && (
              <motion.i className="sb-notif-toast-bar" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }}
                transition={{ duration: UNDO_MS / 1000, ease: "linear" }} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotificationItem({ n, i, reduce, selecting, on, open, current, onToggle, onExpand, onOpen, onRead, onDismiss }) {
  const Glyph = glyphOf(n);
  const action = actionOf(n);
  const message = n.message && n.message !== n.title ? n.message : "";
  const { titleRef, textRef, clipped } = useClipped(n.id, open, [n.title, n.message]);
  const canExpand = open || clipped;
  const { cardRef, expand } = useHeightGlide(open, reduce, onExpand);
  const opened = !n.read && wasOpened(n.id);
  return (
    <motion.article ref={cardRef} id={`notif-${n.id}`} className={`sb-notif-item${n.read ? "" : " is-unread"}${on ? " is-picked" : ""}${open ? " is-open" : ""}${current ? " is-current" : ""}${n.fresh ? " is-fresh" : ""}`}
      variants={itemMotion(n.id, reduce)} custom={i} initial={reduce ? false : "hidden"} animate="shown" exit="gone"
      onClick={selecting ? onToggle : undefined}>
      {selecting ? (
        <span className={`sb-notif-check${on ? " is-on" : ""}`} role="checkbox" aria-checked={on} aria-label={`Sélectionner : ${n.title || n.message}`}
          tabIndex={0} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(); } }}>
          {on && <Check size={13} strokeWidth={3} aria-hidden="true" />}
        </span>
      ) : (
        <span className="sb-notif-ic"><Glyph size={16} strokeWidth={1.9} aria-hidden="true" /></span>
      )}
      <div className="sb-notif-body">
        <div className="sb-notif-top">
          <strong ref={titleRef} title={open ? undefined : n.title || n.message} onClick={!selecting && canExpand ? expand : undefined}>{n.title || n.message}</strong>
          <time dateTime={notificationDate(n.created_at).iso} title={notificationDate(n.created_at).label}>{ago(n.created_at)}</time>
        </div>
        {message && <p ref={textRef} className={`${open ? "is-open" : ""}${!selecting && canExpand ? " is-expandable" : ""}`} onClick={!selecting && canExpand ? expand : undefined}>{message}</p>}
        {!selecting && canExpand && <button type="button" className="sb-notif-more" aria-expanded={open} onClick={expand}>{open ? "Réduire" : "Lire la suite"}</button>}
        {!selecting && (action || !n.read) && (
          <div className="sb-notif-acts">
            {action && (
              <button type="button" className="sb-notif-action" onClick={() => onOpen(n, action.target)}>
                <action.Icon size={13} aria-hidden="true" />{action.label}
              </button>
            )}
            {!n.read && <button type="button" className="sb-notif-read" onClick={onRead} aria-label="Marquer comme lue" title="Marquer comme lue"><Check size={13} aria-hidden="true" />Lue</button>}
            {opened && <span className="sb-notif-opened">Ouverte</span>}
          </div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {!selecting && !n.read && (
          <motion.button key="dot" type="button" className="sb-notif-dot" onClick={onRead} aria-label="Marquer comme lue" title="Marquer comme lue"
            exit={reduce ? { opacity: 0 } : { scale: 0, opacity: 0, transition: { duration: 0.22, ease: AWAY } }} />
        )}
      </AnimatePresence>
      {!selecting && (
        <button type="button" className="sb-notif-del" onClick={() => onDismiss([n.id])} aria-label="Retirer de ma liste" title="Retirer de ma liste">
          <Trash2 size={13} aria-hidden="true" />
        </button>
      )}
    </motion.article>
  );
}
