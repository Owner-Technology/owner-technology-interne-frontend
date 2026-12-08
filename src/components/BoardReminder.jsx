// « Rappel programmé » sur la fiche client du board (demande du Client Success, dev 08/12/2026).
// Le bouton pose un événement de 10 min dans l'agenda de la personne qui clique, en « disponible » : il ne bloque
// aucun créneau. La bulle liste des moments tout prêts : un clic pose le rappel. « Autre moment » déplie un jour et
// une heure. Un rappel déjà posé se lit sur le bouton ; rouvrir la bulle permet de le déplacer ou de le retirer.
// Mouvement (dev 08/12/2026 : « plus instinctif dès qu'on clique dessus, à l'apparition ») : la bulle sort du bouton
// (elle grandit depuis son centre, 0,26 s) et l'aiguille de l'horloge avance d'un quart tant qu'elle est ouverte ;
// au clic sur un moment, sa ligne tourne puis se coche, la bulle se range dans le bouton (0,17 s), le bouton passe au
// vert et son icône rebondit une fois ; « Autre moment » se déplie en hauteur. Mouvement réduit : fondus seuls.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion as Motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";
import apiClient from "../services/apiClient";
import { addDays, customStart, mineOf, missing, othersOf, parisNow, presets, reminderLabel, splitAt, whenLabel } from "../utils/boardReminder.js";
import { EASE } from "./perfSales/motion.jsx";
import { AWAY } from "./shared/Sidebar/notificationMotion.js";
import "./BoardReminder.css";

const POP_WIDTH = 284;
const DONE_MS = 460;                               // le temps de voir la coche avant que la bulle se range

const popMotion = (reduce) => (reduce
  ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.15 } }, exit: { opacity: 0, transition: { duration: 0.12 } } }
  : {
    initial: { opacity: 0, scale: 0.9, y: -6 },
    animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.26, ease: EASE } },
    exit: { opacity: 0, scale: 0.9, y: -6, transition: { duration: 0.17, ease: AWAY } },
  });
const unfoldMotion = (reduce) => (reduce
  ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.15 } }, exit: { opacity: 0, transition: { duration: 0.12 } } }
  : {
    initial: { height: 0, opacity: 0 },
    animate: { height: "auto", opacity: 1, transition: { duration: 0.24, ease: EASE } },
    exit: { height: 0, opacity: 0, transition: { duration: 0.16, ease: EASE } },
  });

function ReminderIcon({ size = 16 }) {
  return (
    <svg className="brm-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.8 16.6a1 1 0 0 0 1.2-.3l.4-.5A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.5.4a1 1 0 0 0-.3 1.2 14 14 0 0 0 6.4 6.4" />
      <circle cx="17.5" cy="6.5" r="4.5" />
      <path className="brm-hand" d="M17.5 4.3v2.2l1.6.9" />
    </svg>
  );
}

// Ce qui se lit au bout d'une ligne : son heure, puis le tour d'attente, puis la coche. Même case : rien ne bouge.
function Outcome({ state, reduce, children }) {
  return (
    <span className="brm-out">
      <span className={state ? "is-hidden" : ""}>{children}</span>
      {state === "busy" && <span className="brm-spin" aria-label="Enregistrement" />}
      {state === "done" && (
        <Motion.span className="brm-done" initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }}
          transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 420, damping: 16 }}>
          <Check size={15} strokeWidth={2.4} aria-label="Rappel programmé" />
        </Motion.span>
      )}
    </span>
  );
}

export default function BoardReminder({ numero, name }) {
  const reduce = useReducedMotion();
  const [reminders, setReminders] = useState([]);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [now, setNow] = useState(parisNow);
  const [custom, setCustom] = useState(false);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(null);          // la ligne en cours : clé d'un moment, "custom" ou "remove"
  const [done, setDone] = useState(null);          // la ligne qui vient d'être enregistrée
  const [error, setError] = useState("");
  const [pop, setPop] = useState(0);               // rebond de l'icône quand le rappel vient d'être posé
  const btnRef = useRef(null);
  const popRef = useRef(null);
  const pending = useRef(null);                    // ce que le serveur vient d'enregistrer, montré quand la bulle se range
  const timer = useRef(null);

  // La bulle se range : c'est là que le bouton prend son nouvel état, pour que l'œil suive le rappel jusqu'à lui.
  const finish = useCallback((focus = true) => {
    clearTimeout(timer.current);
    const settled = pending.current;
    pending.current = null;
    if (settled) { setReminders(settled.apply); if (settled.pop) setPop((n) => n + 1); }
    setOpen(false);
    if (focus) btnRef.current?.focus();
  }, []);

  useEffect(() => {
    let alive = true;
    clearTimeout(timer.current); pending.current = null;
    setReminders([]); setOpen(false);
    if (!numero) return undefined;
    apiClient.get(`/api/v1/optilex/reminders?numero_client=${encodeURIComponent(numero)}`)
      .then((r) => { if (alive) setReminders(r?.reminders || []); })
      .catch(() => {});                           // lecture d'appoint : la fiche s'ouvre sans elle
    return () => { alive = false; clearTimeout(timer.current); };
  }, [numero]);

  const mine = mineOf(reminders);
  const others = othersOf(reminders);

  const toggle = () => {
    if (open) { finish(); return; }
    const fresh = parisNow();
    const current = splitAt(mine?.at);
    const start = current ? { day: current.day, time: mine.at.slice(11, 16) } : customStart(fresh.day);
    setNow(fresh); setError(""); setBusy(null); setDone(null); setCustom(false);
    setDay(start.day); setTime(start.time);
    const r = btnRef.current.getBoundingClientRect();
    const width = document.documentElement.clientWidth;      // sans la barre de défilement, comme `right` en position fixe
    const right = Math.max(12, width - r.right);
    // La bulle grandit depuis le centre du bouton, où qu'il soit par rapport à elle.
    const center = r.left + r.width / 2 - (width - right - POP_WIDTH);
    setPos({ top: r.bottom + 8, right, origin: `${Math.min(POP_WIDTH, Math.max(0, center))}px -8px` });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const shut = () => finish(false);
    const onScroll = (e) => { if (!popRef.current?.contains(e.target)) shut(); };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); finish(); } };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", shut);
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", shut);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, finish]);
  useLayoutEffect(() => { if (open) popRef.current?.querySelector(".brm-row:not(:disabled)")?.focus(); }, [open]);

  // Flèches haut et bas : d'un moment à l'autre.
  const onArrows = (e) => {
    if (!["ArrowDown", "ArrowUp"].includes(e.key) || !e.target.classList?.contains("brm-row")) return;
    const rows = [...popRef.current.querySelectorAll(".brm-row:not(:disabled)")];
    const next = rows[(rows.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length];
    if (next) { e.preventDefault(); next.focus(); }
  };

  const save = async (at, key) => {
    if (busy || !at || at === mine?.at) return;
    setBusy(key); setError("");
    try {
      const r = await apiClient.post("/api/v1/optilex/reminders", { numero_client: numero, at });
      pending.current = { apply: (list) => [...list.filter((x) => !x.mine), r.reminder], pop: true };
      setDone(key);
      timer.current = setTimeout(finish, DONE_MS);
    } catch (e) {
      setError(e?.message || "Le rappel n'a pas pu être enregistré. Réessayez.");
      setBusy(null);
    }
  };
  const remove = async () => {
    if (!mine || busy) return;
    setBusy("remove"); setError("");
    try {
      await apiClient.delete(`/api/v1/optilex/reminders/${mine.id}`);
      pending.current = { apply: (list) => list.filter((x) => x.id !== mine.id), pop: false };
      finish();
    } catch (e) {
      setError(e?.message || "Le rappel n'a pas pu être retiré. Réessayez.");
      setBusy(null);
    }
  };

  const stateOf = (key) => (done === key ? "done" : busy === key ? "busy" : null);
  const lack = missing(day, time, now);
  const customAt = lack ? null : `${day}T${time.slice(0, 5)}`;
  const label = mine ? `Rappel ${reminderLabel(mine.at, now.day)}` : "Rappel programmé";
  return (
    <>
      <button ref={btnRef} type="button" className={`brm-btn${mine ? " is-set" : ""}${open ? " is-open" : ""}`} onClick={toggle}
        aria-haspopup="dialog" aria-expanded={open} title={mine ? "Déplacer ou retirer le rappel" : "Programmer un rappel dans mon agenda"}>
        <span key={pop} className={`brm-btn-ic${pop ? " is-pop" : ""}`}><ReminderIcon /></span>
        <span className="brm-btn-t">{label}</span>
      </button>
      {pos && createPortal(
        <>
          {open && <div className="brm-veil" onClick={() => finish()} />}
          <AnimatePresence>
            {open && (
              <Motion.div ref={popRef} key="pop" className={`brm-pop${busy ? " is-busy" : ""}`} role="dialog" aria-label="Rappel programmé" onKeyDown={onArrows}
                {...popMotion(reduce)}
                style={{ top: pos.top, right: pos.right, width: POP_WIDTH, maxHeight: `calc(100vh - ${pos.top + 12}px)`, transformOrigin: pos.origin }}>
                <div className="brm-title">Rappeler {name}</div>
                {others.map((o) => (
                  <div key={o.id} className="brm-other"><span>{o.by_name}</span><span>{reminderLabel(o.at, now.day)}</span></div>
                ))}
                {mine && (
                  <div className="brm-mine">
                    <span>Prévu {reminderLabel(mine.at, now.day)}</span>
                    <button type="button" className="brm-remove" onClick={remove} disabled={!!busy}>
                      <span className={busy === "remove" ? "is-hidden" : ""}>Retirer</span>
                      {busy === "remove" && <span className="brm-spin" aria-label="Retrait" />}
                    </button>
                  </div>
                )}
                {error && <div className="brm-error" role="alert">{error}</div>}

                {presets(now).map((p) => {
                  const current = p.at === mine?.at;
                  return (
                    <button key={p.key} type="button" className={`brm-row${stateOf(p.key) ? " is-active" : ""}${current ? " is-current" : ""}`}
                      disabled={!!busy || current} onClick={() => save(p.at, p.key)}>
                      <span>{p.label}</span>
                      <Outcome state={stateOf(p.key)} reduce={reduce}>{whenLabel(p.at, now.day)}</Outcome>
                    </button>
                  );
                })}

                <div className="brm-sep" />
                <button type="button" className={`brm-row brm-more${custom ? " is-open" : ""}`} aria-expanded={custom} disabled={!!busy} onClick={() => setCustom((v) => !v)}>
                  <span>Autre moment</span>
                  <ChevronRight className="brm-chev" size={15} strokeWidth={1.9} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {custom && (
                    <Motion.div key="custom" className="brm-custom" {...unfoldMotion(reduce)}>
                      <div className="brm-fields">
                        <input type="date" className="brm-field" aria-label="Jour" value={day} min={now.day} max={addDays(now.day, 365)} disabled={!!busy}
                          onChange={(e) => { setDay(e.target.value); setError(""); }} />
                        <input type="time" className="brm-field" aria-label="Heure" value={time} step={300} disabled={!!busy}
                          onChange={(e) => { setTime(e.target.value); setError(""); }} />
                      </div>
                      <div className="brm-foot">
                        <span className={`brm-sum${lack ? "" : " is-ready"}`}>{lack || reminderLabel(customAt, now.day)}</span>
                        <button type="button" className={`brm-go${stateOf("custom") ? " is-active" : ""}`} disabled={!customAt || customAt === mine?.at || !!busy} onClick={() => save(customAt, "custom")}>
                          <Outcome state={stateOf("custom")} reduce={reduce}>{mine ? "Déplacer" : "Programmer"}</Outcome>
                        </button>
                      </div>
                    </Motion.div>
                  )}
                </AnimatePresence>
              </Motion.div>
            )}
          </AnimatePresence>
        </>,
        document.body,
      )}
    </>
  );
}
