// Boîte de réception ouverte depuis le menu (dev 08/12/2026 : « Ils ont un truc ici, inbox, dans le menu, et puis dès
// qu'ils cliquent, on a ça qui s'ouvre », capture Notion ; « tu dois le mettre à la place de recherche »). Un panneau se
// déplie contre le menu : titre, épingle, repli, filtre ; la liste des mails ; « Vous êtes à jour » quand il n'y a rien.
// Un mail s'ouvre dans la fiche de droite (MailSheet) sans quitter la page. Épinglé, le panneau reste ouvert d'une page
// à l'autre et au clic ailleurs ; sinon un clic hors du panneau et de la fiche le referme. Le serveur décide qui a une
// boîte et n'ouvre que la sienne.
// Mouvement (dev 08/12/2026) : le panneau glisse depuis le menu (12 px, 280 ms) et y repart en se rangeant (220 ms) ; un
// mail lu perd son point en se rétractant. Mouvement réduit : fondus seuls.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion as Motion, useReducedMotion } from "framer-motion";
import { Check, ChevronsLeft, ListFilter, Paperclip, Pin } from "lucide-react";
import MailSheet, { MailFailure } from "../../../pages/Mail/MailSheet.jsx";
import { clientLabel, mailApi, mailError, mailTime, personLabel } from "../../../pages/Mail/mailModel.js";
import { isTypingTarget } from "../../../utils/typingTarget.js";
import "../../../pages/Mail/mail.css";

const EASE = [0.22, 1, 0.36, 1];      // courbe du style Owner
const AWAY = [0.5, 0, 0.75, 0.25];    // rangement vers le menu
const VIEWS = [
  { key: "inbox", label: "Boîte de réception", box: "inbox", q: "" },
  { key: "unread", label: "Non lus", box: "inbox", q: "is:unread" },
  { key: "sent", label: "Envoyés", box: "sent", q: "" },
];
const PIN_KEY = "mailPanelPinned";
const readPin = () => { try { return localStorage.getItem(PIN_KEY) === "true"; } catch { return false; } };
// Ouvert et épinglé : retrouvé à la page suivante (le menu est remonté à chaque page).
const memory = { open: false };

export function useMailPanel() {
  const [pinned, setPinned] = useState(readPin);
  const [open, setOpen] = useState(() => memory.open && readPin());
  useEffect(() => { memory.open = open; }, [open]);
  const pin = (value) => { setPinned(value); try { localStorage.setItem(PIN_KEY, String(value)); } catch { /* stockage indisponible */ } };
  return { open, setOpen, pinned, pin, toggle: () => setOpen((v) => !v) };
}

export default function MailPanel({ panel, left, darkMode, triggerRef }) {
  const reduce = useReducedMotion();
  const [view, setView] = useState("inbox");
  const [list, setList] = useState({ view: "inbox", messages: [], next: "", loading: true, more: false, error: null });
  const [openId, setOpenId] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const seq = useRef(0);
  const ref = useRef(null);
  const { open, setOpen, pinned, pin } = panel;
  const current = VIEWS.find((v) => v.key === view);

  // Même vue : la liste reste affichée pendant le rechargement. Autre vue : on repart d'une liste vide, jamais les mails
  // de la boîte sous le titre « Non lus ».
  const load = useCallback((page = "") => {
    const mine = ++seq.current;
    setList((s) => (s.view === view ? { ...s, loading: !page, more: !!page, error: null }
      : { view, messages: [], next: "", loading: true, more: false, error: null }));
    mailApi.list(current.box, current.q, page)
      .then((r) => { if (mine === seq.current) setList((s) => ({ view, messages: page ? [...s.messages, ...r.messages] : r.messages, next: r.next_page_token || "", loading: false, more: false, error: null })); })
      .catch((err) => { if (mine === seq.current) setList((s) => ({ ...s, loading: false, more: false, error: mailError(err) })); });
  }, [view, current.box, current.q]);
  useEffect(() => { if (open) load(""); }, [open, load]);

  // Non épinglé : un clic hors du panneau, de la fiche et du bouton du menu le referme. Échap aussi, hors saisie.
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => {
      if (pinned || openId) return;
      const t = e.target;
      if (ref.current?.contains(t) || triggerRef.current?.contains(t) || t.closest?.(".ml-sheet, .ab-sheet-close")) return;
      setOpen(false);
    };
    const key = (e) => { if (e.key === "Escape" && !openId && !isTypingTarget(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", key); };
  }, [open, pinned, openId, setOpen, triggerRef]);
  useEffect(() => {
    if (!openId) return undefined;
    const key = (e) => { if (e.key === "Escape" && !isTypingTarget(e.target)) setOpenId(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [openId]);

  const patch = useCallback((id, change) => setList((s) => ({ ...s, messages: s.messages.map((m) => (m.id === id ? { ...m, ...change } : m)) })), []);
  const onRead = useCallback((id) => patch(id, { unread: false }), [patch]);
  const onUnread = useCallback((id) => { patch(id, { unread: true }); setOpenId(null); }, [patch]);
  const onArchived = useCallback((id) => { setOpenId(null); setList((s) => ({ ...s, messages: s.messages.filter((m) => m.id !== id) })); }, []);

  return createPortal(
    <>
      <AnimatePresence>
        {open && (
          <Motion.aside key="ml-panel" ref={ref} className={`ml-panel${darkMode ? " is-dark" : ""}`} aria-label="Boîte de réception"
            style={{ left }} initial={reduce ? { opacity: 0 } : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0, left }}
            exit={reduce ? { opacity: 0, transition: { duration: 0.15 } } : { opacity: 0, x: -16, transition: { duration: 0.22, ease: AWAY } }}
            transition={{ duration: reduce ? 0.15 : 0.28, ease: EASE, left: { duration: 0.2, ease: EASE } }}>
            <header className="ml-panel-head">
              <h2>{current.key === "inbox" ? "Boîte de réception" : current.label}</h2>
              <button type="button" className="ml-panel-btn" aria-pressed={pinned} onClick={() => pin(!pinned)}
                title={pinned ? "Désépingler" : "Épingler : le panneau reste ouvert"}><Pin size={17} strokeWidth={1.6} /></button>
              <button type="button" className="ml-panel-btn" onClick={() => setOpen(false)} title="Fermer (Échap)"><ChevronsLeft size={18} strokeWidth={1.6} /></button>
              <div className="ml-panel-filter">
                <button type="button" className="ml-panel-btn" aria-expanded={filterOpen} aria-pressed={view !== "inbox"}
                  onClick={() => setFilterOpen((v) => !v)} title="Filtrer"><ListFilter size={17} strokeWidth={1.6} /></button>
                <AnimatePresence>
                  {filterOpen && (
                    <Motion.div className="ml-panel-menu" role="menu" initial={{ opacity: 0, y: -4, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.2, ease: EASE }}>
                      {VIEWS.map((v) => (
                        <button key={v.key} type="button" role="menuitemradio" aria-checked={v.key === view}
                          onClick={() => { setView(v.key); setFilterOpen(false); setOpenId(null); }}>
                          {v.label}{v.key === view && <Check size={15} />}
                        </button>
                      ))}
                    </Motion.div>
                  )}
                </AnimatePresence>
              </div>
            </header>
            <div className="ml-panel-body">
              <PanelList list={list} view={view} openId={openId} onOpen={setOpenId} onRetry={() => load("")} onMore={() => load(list.next)} />
            </div>
          </Motion.aside>
        )}
      </AnimatePresence>
      <MailSheet id={open ? openId : null} onClose={() => setOpenId(null)} onRead={onRead} onUnread={onUnread} onArchived={onArchived} />
    </>,
    document.body,
  );
}

function PanelList({ list, view, openId, onOpen, onRetry, onMore }) {
  const reduce = useReducedMotion();
  if (list.loading && !list.messages.length) {
    return (
      <div aria-busy="true" aria-label="Chargement des mails">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="ml-item is-skel">
            <span className="is-line" style={{ width: "46%" }} /><span className="is-line" style={{ width: `${62 + (i % 3) * 10}%` }} /><span className="is-line" style={{ width: "80%" }} />
          </div>
        ))}
      </div>
    );
  }
  if (list.error && !list.messages.length) return <div className="ml-panel-pad"><MailFailure error={list.error} onRetry={onRetry} /></div>;
  if (!list.messages.length) {
    return (
      <div className="ml-caught-up">
        <Check size={34} strokeWidth={1.2} aria-hidden="true" />
        <p>{view === "sent" ? "Aucun mail envoyé" : "Vous êtes à jour"}</p>
      </div>
    );
  }
  return (
    <>
      <AnimatePresence initial={false}>
        {list.messages.map((m, i) => (
          <Motion.button key={m.id} type="button" className={`ml-item${m.unread ? " is-unread" : ""}${openId === m.id ? " is-open" : ""}`} onClick={() => onOpen(m.id)}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.24, ease: EASE, delay: reduce ? 0 : Math.min(i, 14) * 0.022 } }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 40, transition: { duration: 0.24, ease: AWAY } }}>
            <span className="ml-item-top">
              <AnimatePresence initial={false}>
                {m.unread && <Motion.span key="dot" className="ml-dot" aria-label="Non lu" exit={{ scale: 0, transition: { duration: 0.22, ease: AWAY } }} />}
              </AnimatePresence>
              <span className="ml-item-who">{view === "sent" ? `À ${(m.to || []).map(personLabel).join(", ") || "–"}` : personLabel(m.from)}</span>
              {m.has_attachments && <Paperclip size={13} className="ml-clip" aria-label="Pièce jointe" />}
              <time className="ml-time">{mailTime(m.date)}</time>
            </span>
            <span className="ml-item-subj">{m.subject || "(Sans objet)"}</span>
            {m.snippet && <span className="ml-item-snip">{m.snippet}</span>}
            {m.client && <span className="ml-item-client">{clientLabel(m.client)}</span>}
          </Motion.button>
        ))}
      </AnimatePresence>
      {list.error && <div className="ml-panel-pad"><MailFailure error={list.error} onRetry={onMore} /></div>}
      {list.next && !list.error && (
        <div className="ml-more"><button type="button" className="ml-panel-more" onClick={onMore} disabled={list.more}>{list.more ? "Chargement…" : "Plus de mails"}</button></div>
      )}
    </>
  );
}
