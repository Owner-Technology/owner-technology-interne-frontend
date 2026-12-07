// Notifications dans le menu de gauche (dev 09/11/2026) : en haut du menu, une ligne « Notifications » qui passe
// au rouge, avec son compteur, tant qu'il reste quelque chose à lire. Un clic ouvre la liste DANS le menu (il
// s'élargit le temps de la lecture) : Toutes / Non lues, chaque notification avec son action, « Tout marquer comme
// lu » en bas. Échap ou la flèche de retour referment.
// Gestion (dev 16/11/2026, « je ne peux pas les lire en intégralité », « un système de coche pour la suppression de
// masse ») : le texte se lit en entier (« Lire la suite »), la liste s'allonge (« Voir plus »), et « Sélectionner »
// fait apparaître des cases pour marquer lu ou retirer plusieurs notifications d'un coup. Retirer ne touche que sa
// propre liste : les autres destinataires gardent la leur.
// Non lues (dev 21/11/2026) : la liste s'ouvre sur « Non lues ». Depuis le 07/12/2026, ouvrir une notification ou la
// lire en entier ne la marque plus lue : elle reste dans « Non lues » jusqu'à « Marquer comme lue » (bouton de la carte,
// sélection ou « Tout marquer comme lu »). La direction perdait celles qu'elle avait ouvertes.
// Lu et récentes (dev 07/12/2026 : « se dire que ça, c'est un message qui a été lu… si je veux revoir les récents, je peux
// les voir ») : une notification lue porte une coche ; sous les non lues, « Lues récemment »
// garde les dernières lues à portée de main (l'onglet « Toutes » mène au reste). Marquer lue, c'est la voir descendre là.
// Deux places (dev 07/12/2026 : « checker mes lus et non lus directement depuis la barre en haut ») : la même liste se
// déploie dans le menu et dans l'île du haut de page (`island`), jamais les deux à la fois.
// Auteur (même jour : « avoir la photo de profil de celui qui notifie ») : quand le serveur donne l'auteur (`actor`), sa photo
// remplace l'icône ; sans photo, ses initiales.
// Corbeille (dev 07/12/2026 : « une poubelle où on peut voir ce qu'on a mis dans la corbeille récemment, mais ça se
// supprime au bout de 4, 5 jours… tu vois la notification qui va dans la poubelle ») : un troisième onglet, « Corbeille ».
// Une notification retirée y vole sous les yeux (notificationFly.js) et son compteur monte à l'arrivée ; on l'y retrouve
// 5 jours, avec « Restaurer », qui la remet dans « Non lues ».
// Mouvement : chaque élément prend son entrée et sa sortie dans notificationMotion.js (la règle y est écrite). La liste
// n'entre en mouvement que quand on l'ouvre ; d'une page à l'autre (chaque page remonte le menu) elle reste immobile,
// au même endroit de défilement.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
// eslint-disable-next-line no-unused-vars -- motion utilisé via JSX (faux positif)
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Bell, Check, CheckCheck, ChevronUp, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import { notificationDate } from "../../../utils/notificationPresentation.js";
import { actionOf } from "./notificationActions.js";
import { panelMemory } from "./panelMemory.js";
import { wasOpened } from "./openedNotifications.js";
import { UNDO_MS } from "./useGlobalNotifications.js";
import { pinIntoView } from "../../../utils/pinIntoView.js";
import { AWAY, EASE, EASE_CSS, SPRING, cardMotion, dayMotion, footMotion, roomMotion, swapMotion, tabMotion } from "./notificationMotion.js";
import { FLY_LAND_MS, flyToBin } from "./notificationFly.js";
import Count from "./NotificationCount.jsx";
import NotificationAvatar from "./NotificationAvatar.jsx";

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
      { duration: 280, easing: EASE_CSS });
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

const TABS = [["all", "Toutes"], ["unread", "Non lues"], ["trash", "Corbeille"]];
const RECENT_SHOWN = 3;
const TRASH_DAYS = 5;   // ce que le serveur garde (même durée côté back : TRASH_DAYS)
const SORTS = [["read", "Par lecture"], ["date", "Par date"]];   // ordre de « Toutes »
const FIRST_CARDS = 8;     // ce qui tient dans la liste sans défiler
const REST_MS = 520;       // le reste des cartes, une fois l'île ouverte ou la bande glissée

export function NotificationsPanel({ island = false, items, recent = [], trash = [], trashKnown = false, unreadCount, total, view, sort = "date", onSort, onView, onMore, loading, failed, onRetry, onOpen, onMarkRead, onReadAll, onDismiss, onRestore, onOpenTrash, toast, onClose }) {
  const reduce = useReducedMotion();
  const panelRef = useRef(null);
  // La corbeille est un onglet de la liste, pas une liste du serveur comme les deux autres : `tab` dit ce qu'on regarde.
  const [bin, setBin] = useState(() => !!panelMemory.bin && trashKnown);
  useEffect(() => { panelMemory.bin = bin; }, [bin]);
  useEffect(() => { if (!trashKnown) setBin(false); }, [trashKnown]);
  const tab = bin ? "trash" : view;
  const tabs = trashKnown ? TABS : TABS.slice(0, 2);
  // Cartes encore en vol vers la corbeille : son compteur ne monte qu'à leur arrivée.
  const [flying, setFlying] = useState(0);
  const landTimers = useRef([]);
  useEffect(() => () => landTimers.current.forEach(clearTimeout), []);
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
  // Les premières cartes d'abord (dev 07/12/2026 : « ça bugue… ça tourne vraiment au ralenti ») : monter trente cartes
  // d'un coup fige le navigateur à l'instant où l'île s'ouvre ou la liste glisse. On pose ce qui se voit ; le reste suit
  // une fois le mouvement fini, ou dès que la personne fait défiler. Une liste simplement remontée par un changement
  // de page est posée entière (elle retrouve sa place).
  const [whole, setWhole] = useState(() => !entering);
  useEffect(() => {
    if (whole) return undefined;
    const t = setTimeout(() => setWhole(true), REST_MS);
    return () => clearTimeout(t);
  }, [whole, tab]);
  const keepPlace = (e) => { panelMemory.scroll = e.currentTarget.scrollTop; if (!whole) setWhole(true); };
  // Sens du changement d'onglet (+1 vers la droite, -1 vers la gauche) : le contenu suit le pouce.
  const [dir, setDir] = useState(1);
  const changeView = (k) => {
    if (k === tab) return;
    setDir(TABS.findIndex(([t]) => t === k) > TABS.findIndex(([t]) => t === tab) ? 1 : -1);
    panelMemory.scroll = 0;
    moved.current.clear();
    setWhole(false);
    setSelecting(false);
    if (k === "trash") { setBin(true); onOpenTrash?.(); return; }
    setBin(false);
    if (k !== view) onView(k);
  };
  // Changer d'ordre : même liste, rangée autrement ; l'ancienne s'efface, la nouvelle apparaît (pas de glissement).
  const changeSort = (k) => {
    if (k === sort) return;
    setDir(0);
    panelMemory.scroll = 0;
    moved.current.clear();
    onSort(k);
  };
  // Comment chaque notification qui va quitter la liste s'en va : retirée (« remove ») ou lue (« read »), et son rang
  // dans un départ groupé. Lu par les cartes qui sortent au moment de leur départ (AnimatePresence `custom`).
  const [leaving, setLeaving] = useState({});
  const leavingTimer = useRef(null);
  const markLeaving = (list, kind) => {
    // Retirée sous les yeux : elle vole vers la corbeille ; hors de vue (ou animations réduites) : elle part avec la liste.
    const cardOf = (n) => panelRef.current?.querySelector(`[data-notif="${n.id}"]`);
    const target = kind === "remove" && !reduce ? panelRef.current?.querySelector("[data-notif-bin]") : null;
    const flown = target ? flyToBin(list.map(cardOf).filter(Boolean), target, () => setFlying((f) => Math.max(0, f - 1))) : [];
    if (flown.length) {
      setFlying((f) => f + flown.length);
      // Filet : un vol coupé (onglet en arrière-plan) ne laisse pas le compteur en retard.
      landTimers.current.push(setTimeout(() => setFlying(0), FLY_LAND_MS + 1200));
    }
    const how = (n) => (flown.includes(cardOf(n)) ? "bin" : kind);
    setLeaving(Object.fromEntries(list.map((n, order) => [n.id, { kind: how(n), order }])));
    clearTimeout(leavingTimer.current);   // les départs finis, plus rien n'est en route
    leavingTimer.current = setTimeout(() => setLeaving({}), 1600);
  };
  useEffect(() => () => clearTimeout(leavingTimer.current), []);
  // Ouvrir ou lire en entier ne marque plus lu (dev 07/12/2026) : seule une notification marquée lue quitte « Non lues ».
  const shown = view === "unread" ? items.filter((n) => !n.read) : items;
  // Titres de la liste : par jour d'arrivée ; rangée par lecture, les non lues ensemble puis les lues par jour de lecture.
  const byReading = view === "all" && sort === "read";
  // Rangée par lecture, une carte marquée lue change de bloc : elle quitte les non lues (sa place se referme) et entre en
  // tête des lues (sa place s'ouvre). Deux clés distinctes, pour que la liste ne soit jamais réordonnée sous les yeux.
  const moved = useRef(new Set());
  const moving = (list) => { if (byReading) list.forEach((n) => moved.current.add(n.id)); };
  const cardKey = (n) => (byReading ? `${n.read ? "lue" : "nonlue"}:${n.id}` : n.id);
  const groupOf = (n) => (!byReading ? dayKeyOf(n.created_at) : n.read ? `lu:${dayKeyOf(n.read_at)}` : "nonlu");
  const groupLabel = (key) => {
    if (key === "nonlu") return "Non lues";
    if (!key.startsWith("lu:")) return dayLabel(key);
    const day = key.slice(3);
    if (!day) return "Lues";
    const label = dayLabel(day);
    return /^(Aujourd’hui|Hier)$/.test(label) ? `Lues ${label.toLowerCase()}` : `Lues le ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
  };
  // « Lues récemment », sous les non lues : les dernières lues restent à portée de main.
  const left = Math.max(0, total - items.length);
  // Seulement une fois toutes les non lues affichées : tant qu'il en reste à charger (« Voir plus »), rien ne s'intercale.
  const recents = view === "unread" && left === 0 && !failed ? recent.filter((r) => !shown.some((n) => n.id === r.id)).slice(0, RECENT_SHOWN) : [];
  // Changer d'onglet ou quitter la sélection repart de zéro.
  useEffect(() => { setPicked(new Set()); setConfirm(false); }, [view, selecting]);
  // « Toutes » : la notification ouverte est chargée (« Voir plus » au besoin), puis amenée sous les yeux.
  // Une demande qui n'a rien ramené n'est pas refaite (audit du 07/12/2026 : la notification en cours une fois retirée,
  // la liste se chargeait toute seule en entier, puis redemandait sans fin au plafond du serveur).
  const askedAt = useRef(-1);
  useEffect(() => {
    if (view !== "all" || !current || loading || items.some((n) => n.id === current) || left <= 0) return;
    if (askedAt.current === items.length) return;
    askedAt.current = items.length;
    onMore();
  }, [view, current, loading, items, left, onMore]);
  // Retirée, la notification en cours ne l'est plus : rien à surligner ni à retrouver.
  const forget = (gone) => { if (current && gone.includes(current)) { panelMemory.current = null; setCurrent(null); } };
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
  const readPicked = async () => { moving(shown.filter((n) => picked.has(n.id))); markLeaving(shown.filter((n) => picked.has(n.id)), "read"); await onMarkRead(ids, { undo: true }); setSelecting(false); };
  const removePicked = async () => {
    if (!confirm) { setConfirm(true); return; }
    markLeaving(shown.filter((n) => picked.has(n.id)), "remove");
    forget(ids);
    await onDismiss(ids);
    setSelecting(false);
  };
  const removeOne = (ids1) => { markLeaving([...shown, ...recents].filter((n) => ids1.includes(n.id)), "remove"); forget(ids1); return onDismiss(ids1); };
  // Marquer lue, d'un geste explicite : la seule façon (avec la sélection et « Tout marquer comme lu ») de quitter « Non lues ».
  const readOne = (n) => { moving([n]); markLeaving([n], "read"); return onMarkRead([n.id]); };
  const readAll = () => { moving(shown.filter((n) => !n.read)); markLeaving(shown.filter((n) => !n.read), "read"); return onReadAll(); };
  const restoreOne = (n) => { markLeaving([n], "restore"); return onRestore?.([n.id]); };
  const binCount = Math.max(0, trash.length - flying);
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
  const card = (n, i, extra = {}) => (
    <NotificationItem key={extra.recent ? `recent:${n.id}` : cardKey(n)} arrive={!extra.recent && moved.current.has(n.id)} n={n} i={i} reduce={reduce} selecting={selecting && !extra.recent} on={picked.has(n.id)}
      open={!!expanded[n.id]} current={current === n.id} onToggle={() => toggle(n.id)} onExpand={() => expand(n)} onOpen={openOne}
      onRead={() => readOne(n)} onDismiss={removeOne} {...extra} />
  );
  return (
    <section ref={panelRef} className={`sb-notif-panel${selecting ? " is-selecting" : ""}`} aria-label="Notifications">
      <header className="sb-notif-head">
        {/* Dans le menu on revient au menu ; dans l'île (`island`) on la replie. */}
        <button type="button" className="sb-notif-back" onClick={onClose} aria-label={island ? "Replier les notifications" : "Revenir au menu"} title={island ? "Replier" : undefined}>
          {island ? <ChevronUp size={16} aria-hidden="true" /> : <ArrowLeft size={16} aria-hidden="true" />}
        </button>
        <h2>Notifications</h2>
        <button type="button" className={`sb-notif-select${selecting ? " is-on" : ""}`} onClick={() => setSelecting((v) => !v)} disabled={bin || (!selecting && !shown.length)}
          aria-pressed={selecting}>{selecting ? "Terminé" : "Sélectionner"}</button>
        <div className="sb-notif-tabs" role="tablist" aria-label="Filtrer les notifications">
          {tabs.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "is-on" : ""} onClick={() => changeView(k)}>
              {/* Le pouce glisse d'un onglet à l'autre (un seul, partagé). */}
              {tab === k && <motion.i layoutId="sb-notif-thumb" className="sb-notif-thumb" transition={reduce ? { duration: 0 } : SPRING.thumb} aria-hidden="true" />}
              <span className="sb-notif-tab-label">
                {k === "trash" && <span className="sb-notif-bin" data-notif-bin=""><Trash2 size={13} aria-hidden="true" /></span>}
                {l}
                {k === "unread" && unreadCount > 0 && <Count className="sb-notif-tab-count" value={unreadCount} />}
                {k === "trash" && binCount > 0 && <Count className="sb-notif-tab-count is-quiet" value={binCount} />}
              </span>
            </button>
          ))}
        </div>
      </header>
      <div className="sb-notif-stage">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          {bin ? (
          <motion.div key="trash" ref={listRef} className="sb-notif-list ceo-side-scroll" onScroll={keepPlace}
            variants={tabMotion(reduce)} custom={dir} initial="hidden" animate="shown" exit="gone">
            <AnimatePresence initial={false} custom={leaving}>
              {(whole ? trash : trash.slice(0, FIRST_CARDS)).map((n) => <TrashItem key={n.id} n={n} reduce={reduce} onRestore={() => restoreOne(n)} />)}
              {!trash.length && (
                <motion.div key="empty:trash" className="sb-notif-empty-room" variants={roomMotion(reduce)} initial="hidden" animate="shown" exit="gone">
                  <div className="sb-notif-empty"><Trash2 size={22} aria-hidden="true" /><p>La corbeille est vide.</p></div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          ) : (
          <motion.div key={`${view}:${byReading ? "lecture" : "date"}`} ref={listRef} className="sb-notif-list ceo-side-scroll" onScroll={keepPlace}
            variants={tabMotion(reduce)} custom={dir} initial="hidden" animate="shown" exit="gone">
            <AnimatePresence initial={false} custom={leaving}>
              {(whole ? shown : shown.slice(0, FIRST_CARDS)).flatMap((n, i) => {
                const key = groupOf(n);
                const head = i === 0 || key !== groupOf(shown[i - 1])
                  ? [<motion.div key={`day:${key}`} className="sb-notif-day" variants={dayMotion(reduce)} initial="hidden" animate="shown" exit="gone">{groupLabel(key)}</motion.div>]
                  : [];
                return [...head, card(n, i)];
              })}
              {!shown.length && !loading && !failed && (
                <motion.div key={`empty:${view}`} className={`sb-notif-empty-room${recents.length ? " has-recent" : ""}`} variants={roomMotion(reduce)} initial="hidden" animate="shown" exit="gone">
                  <div className="sb-notif-empty">
                    {view === "unread" ? (
                      <motion.span className="sb-notif-done" initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                        transition={{ ...SPRING.check, delay: 0.16 }}><CheckCheck size={20} aria-hidden="true" /></motion.span>
                    ) : <Bell size={22} aria-hidden="true" />}
                    <p>{view === "unread" ? "Tout est lu." : "Aucune notification."}</p>
                  </div>
                </motion.div>
              )}
              {recents.length > 0 && (
                <motion.div key="recent-head" className="sb-notif-day is-recent" variants={dayMotion(reduce)} initial="hidden" animate="shown" exit="gone">Lues récemment</motion.div>
              )}
              {recents.map((n, i) => card(n, i, { recent: true }))}
            </AnimatePresence>
            {!shown.length && loading && <NotificationSkeleton reduce={reduce} />}
            {!shown.length && !loading && failed && (
              <div className="sb-notif-empty is-failed" role="alert">
                <ShieldAlert size={22} aria-hidden="true" />
                <p>Les notifications n’ont pas pu être chargées.</p>
                <button type="button" className="sb-notif-retry" onClick={onRetry}>Réessayer</button>
              </div>
            )}
            {whole && left > 0 && shown.length > 0 && (
              <button type="button" className="sb-notif-load" onClick={onMore} disabled={loading}>
                {loading ? "Chargement…" : `Voir plus · ${left} autre${left > 1 ? "s" : ""}`}
              </button>
            )}
          </motion.div>
          )}
        </AnimatePresence>
      </div>
      <UndoToast toast={toast} reduce={reduce} />
      <footer className="sb-notif-foot">
        <AnimatePresence mode="popLayout" initial={false}>
          {bin ? (
            <motion.p key="trash" className="sb-notif-foot-note" variants={footMotion(reduce)} initial="hidden" animate="shown" exit="gone">
              Vidée au bout de {TRASH_DAYS} jours
            </motion.p>
          ) : selecting ? (
            <motion.div key="bulk" className="sb-notif-bulk" variants={footMotion(reduce)} initial="hidden" animate="shown" exit="gone">
              <button type="button" className="sb-notif-all" onClick={() => setPicked(allPicked ? new Set() : new Set(shown.map((n) => n.id)))}>
                <span className={`sb-notif-check${allPicked ? " is-on" : ""}`} aria-hidden="true">{allPicked && <Check size={13} strokeWidth={3} />}</span>
                {picked.size ? `${picked.size} sélectionnée${picked.size > 1 ? "s" : ""}` : "Tout sélectionner"}
              </button>
              <span className="sb-notif-bulk-acts">
                <button type="button" onClick={readPicked} disabled={!picked.size}><CheckCheck size={15} aria-hidden="true" />Marquer comme lues</button>
                <button type="button" className={`sb-notif-remove${confirm ? " is-confirm" : ""}`} onClick={removePicked} disabled={!picked.size}>
                  <Trash2 size={14} aria-hidden="true" />{confirm ? `Retirer ${picked.size} ?` : "Retirer"}
                </button>
              </span>
            </motion.div>
          ) : (
            <motion.div key="all" className="sb-notif-foot-row" variants={footMotion(reduce)} initial="hidden" animate="shown" exit="gone">
              <button type="button" onClick={readAll} disabled={!unreadCount}><CheckCheck size={15} aria-hidden="true" />Tout marquer comme lu</button>
              {view === "all" && onSort && (
                <span className="sb-notif-sort" role="radiogroup" aria-label="Ordre de la liste">
                  {SORTS.map(([k, l]) => (
                    <button key={k} type="button" role="radio" aria-checked={sort === k} className={sort === k ? "is-on" : ""} onClick={() => changeSort(k)}>
                      {sort === k && <motion.i layoutId={`sb-notif-sort-${island ? "ile" : "menu"}`} className="sb-notif-sort-thumb" transition={reduce ? { duration: 0 } : SPRING.thumb} aria-hidden="true" />}
                      <span>{l}</span>
                    </button>
                  ))}
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </footer>
    </section>
  );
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

// Une notification dans la corbeille : ce qu'elle disait, quand on l'a retirée, et « Restaurer ».
function TrashItem({ n, reduce, onRestore }) {
  const message = n.message && n.message !== n.title ? n.message : "";
  return (
    <motion.article data-notif={n.id} className="sb-notif-item is-read is-binned" variants={cardMotion(n.id, reduce)} initial={false} animate="shown" exit="gone">
      <span className="sb-notif-lead"><span className="sb-notif-who"><NotificationAvatar n={n} /></span></span>
      <div className="sb-notif-body">
        <div className="sb-notif-top">
          <strong title={n.title || n.message}>{n.title || n.message}</strong>
          <time dateTime={notificationDate(n.dismissed_at).iso} title={notificationDate(n.dismissed_at).label}>Retirée {ago(n.dismissed_at)}</time>
        </div>
        {message && <p>{message}</p>}
        <div className="sb-notif-acts">
          <button type="button" className="sb-notif-action" onClick={onRestore}><RotateCcw size={13} aria-hidden="true" />Restaurer</button>
        </div>
      </div>
    </motion.article>
  );
}

function NotificationItem({ n, arrive, reduce, selecting, on, open, current, recent, onToggle, onExpand, onOpen, onRead, onDismiss }) {
  const action = actionOf(n);
  const message = n.message && n.message !== n.title ? n.message : "";
  const { titleRef, textRef, clipped } = useClipped(n.id, open, [n.title, n.message]);
  const canExpand = open || clipped;
  const { cardRef, expand } = useHeightGlide(open, reduce, onExpand);
  const opened = !n.read && wasOpened(n.id);
  const swap = swapMotion(reduce);
  // Une carte n'anime son arrivée que si elle arrive sous les yeux : poussée en direct, ou tout juste lue (elle descend
  // dans « Lues récemment »). Une liste qui se charge ou s'allonge est posée d'un bloc : une seule entrée par conteneur.
  const arrives = n.fresh || recent || arrive;
  return (
    <motion.article ref={cardRef} id={recent ? undefined : `notif-${n.id}`} data-notif={n.id}
      className={`sb-notif-item${n.read ? " is-read" : " is-unread"}${on ? " is-picked" : ""}${open ? " is-open" : ""}${current ? " is-current" : ""}${n.fresh ? " is-fresh" : ""}`}
      variants={cardMotion(n.id, reduce)} initial={arrives ? "hidden" : false} animate="shown" exit="gone"
      onClick={selecting ? onToggle : undefined}>
      <span className="sb-notif-lead">
        <AnimatePresence mode="popLayout" initial={false}>
          {selecting ? (
            <motion.span key="check" className={`sb-notif-check${on ? " is-on" : ""}`} role="checkbox" aria-checked={on} aria-label={`Sélectionner : ${n.title || n.message}`}
              variants={swap} initial="hidden" animate="shown" exit="gone"
              tabIndex={0} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(); } }}>
              {on && <Check size={13} strokeWidth={3} aria-hidden="true" />}
            </motion.span>
          ) : (
            <motion.span key="who" className="sb-notif-who" variants={swap} initial="hidden" animate="shown" exit="gone"><NotificationAvatar n={n} /></motion.span>
          )}
        </AnimatePresence>
      </span>
      <div className="sb-notif-body">
        <div className="sb-notif-top">
          <strong ref={titleRef} title={open ? undefined : n.title || n.message} onClick={!selecting && canExpand ? expand : undefined}>{n.title || n.message}</strong>
          <time dateTime={notificationDate(n.created_at).iso} title={notificationDate(n.created_at).label}>{ago(n.created_at)}</time>
          {opened && <span className="sb-notif-opened">Ouverte</span>}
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
            {!n.read && <button type="button" className="sb-notif-read" onClick={onRead}><Check size={13} aria-hidden="true" />Marquer comme lue</button>}
          </div>
        )}
      </div>
      {/* L'état se lit en haut à droite : rien tant qu'elle est à lire, « Ouverte » une fois ouverte, une coche une fois
          lue. Les gestes sont en bas (dev 07/12/2026 : « le petit point vert ne veut rien dire » : il doublait le bouton,
          et « Lue » se lisait comme un état alors que c'était un geste). */}
      {!selecting && (
        <span className="sb-notif-state">
          <AnimatePresence initial={false}>
            {n.read && (
              <motion.span key="read" className="sb-notif-readmark" title="Lue" variants={swap} initial="hidden" animate="shown" exit="gone">
                <Check size={12} strokeWidth={2.4} aria-hidden="true" /><span className="sb-sr">Lue</span>
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      )}
      {!selecting && (
        <button type="button" className="sb-notif-del" onClick={() => onDismiss([n.id])} aria-label="Retirer de ma liste" title="Retirer de ma liste">
          <Trash2 size={13} aria-hidden="true" />
        </button>
      )}
    </motion.article>
  );
}
