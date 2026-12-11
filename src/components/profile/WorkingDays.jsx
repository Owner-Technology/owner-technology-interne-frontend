// « Jours de travail » du Profil (dev 11/12/2026 : « On a mis un truc vraiment motion design [pour déclarer une absence].
// Ce serait bien pareil pour jours de travail »). Mêmes règles qu'avant : les jours cochés font les EOD attendus et les
// jours de leads ; un changement se confirme, puis le serveur peut le verrouiller jusqu'à une date (can_change).
// Mouvement :
// - un jour choisi se remplit d'anthracite depuis son centre (ressort 520/34), la pression l'enfonce (0,94) ;
// - dès que le choix diffère de l'enregistré, le pied s'ouvre en hauteur avec le nombre de jours, qui glisse d'une
//   valeur à la suivante (0,2 s) ; le verrou et l'erreur s'ouvrent aussi en hauteur ;
// - la confirmation monte en fondu et se range vers le bouton qui l'a ouverte (useFoldBack, comme « Déclarer une
//   absence ») ; réussite : coche dans le bouton (ressort 420/16), puis la fenêtre se range.
// Mouvement réduit : fondus seuls, le remplissage apparaît sans grandir.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion as Motion, useReducedMotion } from "framer-motion";
import { Check, Lock, X } from "lucide-react";
import apiClient from "../../services/apiClient";
import { EASE } from "../perfSales/motion.jsx";
import { useFoldBack } from "../../pages/Tickets/ticketMotion.js";
import { Collapse } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";
import { useDialogKeys } from "../absences/dialogKeys";
import "../teamTime/declare.css";
import "./profile.css";

const DAYS = [
  { key: 1, short: "Lun", long: "Lundi" },
  { key: 2, short: "Mar", long: "Mardi" },
  { key: 3, short: "Mer", long: "Mercredi" },
  { key: 4, short: "Jeu", long: "Jeudi" },
  { key: 5, short: "Ven", long: "Vendredi" },
  { key: 6, short: "Sam", long: "Samedi" },
  { key: 7, short: "Dim", long: "Dimanche" },
];
const DEFAULT_DAYS = [1, 2, 3, 4, 5];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sameDays = (a, b) => [...a].sort().join(",") === [...b].sort().join(",");
const longDate = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default function WorkingDays({ onSaved }) {
  const reduce = useReducedMotion();
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [saved, setSaved] = useState(DEFAULT_DAYS);
  const [lock, setLock] = useState({ canChange: true, next: null });
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let alive = true;
    apiClient.getWorkingDays()
      .then((wd) => {
        if (!alive) return;
        const d = wd?.working_days || DEFAULT_DAYS;
        setDays(d);
        setSaved(d);
        setLock({ canChange: wd?.can_change !== false, next: wd?.next_change_allowed_at || null });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const changed = !sameDays(days, saved);
  const toggle = (key) => {
    if (!lock.canChange) return;
    setError("");
    setDays((prev) => (prev.includes(key) ? prev.filter((d) => d !== key) : [...prev, key].sort()));
  };
  const save = async () => {
    const resp = await apiClient.updateWorkingDays(days);
    const d = resp?.working_days || days;
    setSaved(d);
    setDays(d);
    setLock({ canChange: resp?.can_change !== false, next: resp?.next_change_allowed_at || null });
    onSaved?.(d);
  };

  return (
    <section className="fst-card pf-card">
      <div className="fst-card-head">
        <h3 className="fst-card-title">Jours de travail</h3>
      </div>
      <div className="pf-days" role="group" aria-label="Jours de travail">
        {DAYS.map((day) => {
          const on = days.includes(day.key);
          return (
            <Motion.button key={day.key} type="button" className="pf-day" aria-pressed={on} aria-label={day.long} title={day.long}
              disabled={!lock.canChange} data-on={on || undefined} whileTap={lock.canChange && !reduce ? { scale: 0.94 } : undefined}
              onClick={() => toggle(day.key)}>
              <Motion.span className="pf-day-fill" aria-hidden="true" initial={false}
                animate={on ? { opacity: 1, scale: 1 } : { opacity: 0, scale: reduce ? 1 : 0.55 }}
                transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 520, damping: 34 }} />
              <span className="pf-day-label">{day.short}</span>
            </Motion.button>
          );
        })}
      </div>

      <Collapse open={!lock.canChange && Boolean(lock.next)}>
        <p className="pf-lock"><Lock size={14} aria-hidden="true" />Modifiable à partir du {lock.next ? longDate(lock.next) : ""}</p>
      </Collapse>
      <Collapse open={Boolean(error)}>
        <p className="dc-error pf-error" role="alert">{error}</p>
      </Collapse>
      <Collapse open={lock.canChange && changed}>
        <div className="pf-days-foot">
          <DaysCount n={days.length} reduce={reduce} />
          <button type="button" className="dc-cancel" onClick={() => { setDays(saved); setError(""); }}>Annuler</button>
          <button type="button" className="dc-go" disabled={days.length === 0} title={days.length === 0 ? "Choisissez au moins un jour" : undefined}
            onClick={() => setConfirming(true)}>
            <span>Enregistrer</span>
          </button>
        </div>
      </Collapse>

      <ConfirmDays open={confirming} days={days} onClose={() => setConfirming(false)}
        onConfirm={save} onError={(e) => { setConfirming(false); setError(e?.message || "Erreur lors de la mise à jour."); }} />
    </section>
  );
}

// Le nombre de jours par semaine : il glisse d'une valeur à la suivante.
function DaysCount({ n, reduce }) {
  const slide = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -10 } };
  return (
    <div className="dc-count" aria-live="polite">
      <div className="dc-count-big">
        <AnimatePresence mode="popLayout" initial={false}>
          <Motion.b key={n} className="fst-num" {...slide} transition={{ duration: 0.2, ease: EASE }}>{n}</Motion.b>
        </AnimatePresence>
        <span>{n > 1 ? "jours par semaine" : "jour par semaine"}</span>
      </div>
    </div>
  );
}

function ConfirmDays({ open, ...props }) {
  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>{open && <ConfirmBox {...props} />}</AnimatePresence>
    </MotionConfig>,
    document.body,
  );
}

function ConfirmBox({ days, onClose, onConfirm, onError }) {
  const reduce = useReducedMotion();
  const box = useFoldBack(reduce);
  useDialogKeys(box.ref, onClose);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const go = async () => {
    if (saving || done) return;
    setSaving(true);
    try {
      await onConfirm();
      setDone(true);
      await sleep(reduce ? 250 : 650);
      onClose();
    } catch (e) {
      onError(e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Motion.div className="ab-root dc-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} transition={{ duration: 0.2 }}>
      <Motion.div ref={box.ref} className="dc-dialog fst-root fst-embed pf-confirm" role="dialog" aria-modal="true" aria-label="Confirmer vos jours de travail" tabIndex={-1}
        initial={box.initial} animate={box.animate} exit={box.exit}>
        <header className="dc-head">
          <h3>Confirmer vos jours de travail ?</h3>
          <button type="button" className="dc-x" onClick={onClose} aria-label="Fermer"><X size={17} /></button>
        </header>
        <div className="dc-body">
          <div className="pf-days is-summary" aria-label="Jours choisis">
            {DAYS.map((day) => (
              <span key={day.key} className="pf-day" data-on={days.includes(day.key) || undefined}>
                {days.includes(day.key) && <span className="pf-day-fill" aria-hidden="true" />}
                <span className="pf-day-label">{day.short}</span>
              </span>
            ))}
          </div>
        </div>
        <footer className="dc-foot">
          <span style={{ flex: 1 }} />
          <button type="button" className="dc-cancel" onClick={onClose}>Annuler</button>
          <button type="button" className="dc-go" disabled={saving} data-done={done || undefined} onClick={go}>
            <span className={saving || done ? "is-hidden" : undefined}>Confirmer</span>
            <span className={saving && !done ? undefined : "is-hidden"}>Enregistrement…</span>
            <span className={done ? undefined : "is-hidden"}>
              <Motion.span className="dc-tick" initial={false} animate={done ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 16 }}><Check size={15} strokeWidth={2.4} /></Motion.span>
              Enregistrés
            </span>
          </button>
        </footer>
      </Motion.div>
    </Motion.div>
  );
}
