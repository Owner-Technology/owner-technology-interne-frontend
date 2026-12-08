// État des créances d'un client dans la fiche du board (dev 29/10/2026 : « savoir s'il est à jour sur ses paiements,
// en retard… ; s'il clique, un beau pop-up avec du détail »). Lecture seule de /optilex/client-receivables, qui
// reprend les chiffres de la page Finance. Réservé à la direction, à la finance et au Client Success.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- motion utilisé via JSX (faux positif)
import { MotionConfig, motion } from "framer-motion";
import apiClient from "../services/apiClient";
import "./OnboardingFlowModal.css";   // l'enveloppe de verre partagée avec « Faire l'onboarding »
import "./BoardReceivables.css";
import { regularizedNote } from "../utils/boardRegularized.js";

export const RECEIVABLES_ROLES = ["admin", "ceo", "finance_director", "finance_team", "customer_success_manager"];

const Ico = ({ children, size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
// Une teinte et un pictogramme par état (palette pastel du dev ; pictogrammes au trait, famille des propriétés de la
// fiche) : un reçu coché, un calendrier et son horloge (en retard), un calendrier et son départ, un reçu en pause,
// un reçu barré (perte), un cercle en pointillé (inconnu de la finance).
const RECEIPT = "M6.5 3h11a1.5 1.5 0 0 1 1.5 1.5V21l-2.4-1.6-2.3 1.6-2.3-1.6-2.3 1.6-2.3-1.6L5 21V4.5A1.5 1.5 0 0 1 6.5 3Z";
const STATES = {
  up_to_date: { label: "À jour", tone: "sage", icon: <><path d={RECEIPT} fill="currentColor" fillOpacity=".14" /><path className="rv-tick" d="m9 11.5 2.2 2.2L15.5 9.5" /></> },
  late: { label: "En retard", tone: "coral", icon: <><rect x="3" y="4.5" width="14" height="13.5" rx="2.4" fill="currentColor" fillOpacity=".14" /><path d="M7 2.5V6M13 2.5V6M3 9h14" /><circle cx="17" cy="17" r="5" style={{ fill: "var(--rv-tile)" }} /><path className="rv-hand" d="M17 14.6V17l1.6 1.1" /></> },
  not_started: { label: "Pas encore facturé", tone: "sky", icon: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="currentColor" fillOpacity=".12" /><path d="M8 3v4M16 3v4M3.5 10h17" /><path className="rv-flag" d="M10 18.5v-6h4.5l-1 1.5 1 1.5H10" /></> },
  stopped: { label: "Facturation arrêtée", tone: "mist", icon: <><path d={RECEIPT} fill="currentColor" fillOpacity=".12" /><path d="M10.5 9v5M13.5 9v5" /></> },
  loss: { label: "Perte déclarée", tone: "wine", icon: <><path d={RECEIPT} fill="currentColor" fillOpacity=".14" /><path d="m9.5 9 5 5M14.5 9l-5 5" /></> },
  unknown: { label: "Non suivi en finance", tone: "mist", icon: <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /> },
};
// États d'un mois, ceux de l'échéancier de la page Finance (report, pause et régularisation compris).
const money = (v) => (v == null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: Number(v) % 1 ? 2 : 0 }).format(v));
const day = (iso) => { try { return iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : ""; } catch { return ""; } };
const monthLabel = (ym, long = false) => {
  const [y, m] = String(ym || "").split("-").map(Number);
  if (!y || !m) return "";
  return new Date(y, m - 1, 15).toLocaleDateString("fr-FR", long ? { month: "long", year: "numeric" } : { month: "short" }).replace(".", "");
};

function useReceivables(numero) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setData(null); setError("");
    apiClient.get(`/api/v1/optilex/client-receivables?numero_client=${encodeURIComponent(numero)}`)
      .then((r) => { if (alive) setData(r); })
      .catch((e) => { if (alive) setError(e?.message || "Créances indisponibles."); });
    return () => { alive = false; };
  }, [numero]);
  return { data, error };
}

// Valeur de la ligne « Créances » : la pastille d'état, le montant en retard s'il y en a, et un repère discret.
export function ReceivablesValue({ numero, company, person }) {
  const { data, error } = useReceivables(numero);
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  if (error) return <span className="rv-none">Indisponible pour le moment</span>;
  if (!data) return <span className="rv-skel" aria-label="Chargement des créances" />;
  const st = STATES[data.status] || STATES.unknown;
  const hint = data.status === "late" ? `${data.overdue_months || 0} mois`
    : data.status === "up_to_date" && data.last_payment ? `payé le ${day(data.last_payment.date)}`
    : data.status === "not_started" && data.next_due ? `1re échéance en ${monthLabel(data.next_due.month, true)}` : "";
  const openModal = () => setOpen(true);
  return (
    <>
      <button ref={btn} type="button" className={`rv-chip is-${st.tone}${data.status === "late" ? " is-alert" : ""}`} onClick={openModal}
        title="Voir le détail des créances" disabled={data.status === "unknown"}>
        <Ico size={15}>{st.icon}</Ico>
        <span>{st.label}{data.status === "late" && data.overdue_amount ? ` · ${money(data.overdue_amount)}` : ""}</span>
      </button>
      {hint && <span className="rv-hint">{hint}</span>}
      {open && createPortal(<ReceivablesModal data={data} company={company} person={person} numero={numero} onClose={() => { setOpen(false); btn.current?.focus(); }} />, document.body)}
    </>
  );
}

// Fenêtre de détail (dev 08/12/2026 : « le même style que l'autre », la fenêtre « Faire l'onboarding ») : le même verre,
// le même en-tête (client, numéro), le verdict en grand et sa phrase, puis deux colonnes : à gauche la situation
// (attendu, payé, en retard ou à régler ce mois) et sa barre, les paiements ; à droite les mois qui comptent, du plus
// récent au plus ancien, chacun avec son état et son montant en clair (les mois sans rien d'attendu ne s'affichent pas).
// Mouvement : la fenêtre monte et se défloute (0,38 s, courbe Owner), les blocs arrivent l'un après l'autre, la barre se
// remplit ; elle repart en 0,18 s. Mouvement réduit : fondus seuls.
const EASE = [0.22, 1, 0.36, 1];     // courbe du style Owner
const AWAY = [0.5, 0, 0.75, 0.25];   // départ
const VERDICT = { up_to_date: "light-dark(#2f7a4f, var(--o-green-d))", late: "light-dark(#bf4436, var(--o-red-d))", not_started: "var(--o-ink)", stopped: "var(--o-ink-2)", loss: "light-dark(#85334e, var(--o-lilac-d))", unknown: "var(--o-ink-2)" };
const MONTH_TEXT = { paid: "Payé", regularized: "Régularisé", partial: "Partiel", unpaid: "Impayé", deferred: "Reporté", paused: "En pause", upcoming: "À venir" };
const nowKey = () => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }).slice(0, 7);
const capital = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const sameName = (a, b) => { const k = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase(); return k(a) === k(b); };

function verdictLine(data) {
  const now = nowKey();
  const due = data.next_due;
  if (data.status === "late") return `${money(data.overdue_amount)} en retard${data.overdue_months ? `, depuis ${data.overdue_months} mois` : ""}`;
  if (data.status === "loss") return "perte déclarée par la finance";
  if (data.status === "stopped") return data.billing_stopped_from ? `facturation arrêtée depuis ${monthLabel(data.billing_stopped_from, true)}` : "facturation arrêtée";
  if (data.status === "not_started") return due ? `première échéance : ${money(due.amount)} en ${monthLabel(due.month, true)}` : "rien n'est encore facturé";
  if (due && due.month === now) return `${money(due.amount)} à régler ce mois-ci, rien en retard`;
  return due ? `rien n'est dû, prochaine échéance en ${monthLabel(due.month, true)}` : "rien n'est dû";
}
function monthAmount(p) {
  if (p.state === "upcoming") return `${money(p.expected)} attendus`;
  if (p.state === "deferred") return `${money(p.expected)} reportés`;
  if (p.state === "paused") return "rien d'attendu";
  if (p.state === "paid" || p.state === "regularized") return money(p.paid);
  return `${money(p.paid)} sur ${money(p.expected)}`;
}

function ReceivablesModal({ data, company, person, numero, onClose }) {
  const st = STATES[data.status] || STATES.unknown;
  const glass = useRef(null);
  const [leaving, setLeaving] = useState(false);
  const close = useRef(null);
  close.current = () => { if (leaving) return; setLeaving(true); setTimeout(onClose, 180); };
  useEffect(() => {
    glass.current?.focus({ preventScroll: true });   // la fenêtre prend le focus (Tab mène à la croix), sans anneau à l'ouverture
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close.current(); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);
  const onGlassMove = (e) => {
    const el = glass.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--gx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  };
  const expected = data.expected_to_date || 0;
  const paid = data.paid_to_date || 0;
  const late = data.overdue_amount || 0;
  const thisMonth = data.status !== "late" && data.next_due?.month === nowKey() ? data.next_due.amount : 0;
  const share = expected > 0 ? Math.min(1, paid / expected) : 0;
  const months = (data.periods || []).filter((p) => p.state && p.state !== "none").slice().reverse();
  return (
    <MotionConfig reducedMotion="user">
      <div role="dialog" aria-modal="true" aria-label="Créances du client" className="of-root rv-root">
        <motion.div className="of-veil" initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: leaving ? 0.18 : 0.24 }} onClick={() => close.current()} />
        <motion.div ref={glass} tabIndex={-1} className="of-win rv-win" onPointerMove={onGlassMove}
          initial={{ opacity: 0, y: 22, scale: 0.96, filter: "blur(6px)" }}
          animate={leaving ? { opacity: 0, y: 12, scale: 0.98 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
          transition={leaving ? { duration: 0.18, ease: AWAY } : { duration: 0.38, ease: EASE }}>
          <div className="of-head">
            <div className="of-head-top">
              <div style={{ minWidth: 0 }}>
                <div className="of-kicker is-brand">Créances</div>
                <div className="of-title">{company || person || numero}</div>
                <div className="of-sub">{[company && !sameName(company, person) ? person : null, numero].filter(Boolean).join(" · ")}</div>
              </div>
              <button type="button" className="of-close" aria-label="Fermer" onClick={() => close.current()}><Ico size={18}><path d="M18 6 6 18M6 6l12 12" /></Ico></button>
            </div>
          </div>
          <div className="of-body">
            <div className="rv-grid">
              <div className="rv-col">
                <section className="rv-sec" style={{ "--k": 0 }}>
                  <h4 className="of-sec-title">Situation</h4>
                  <div className="of-fin">
                    <div className="of-fin-lead rv-lead">
                      <strong style={{ color: VERDICT[data.status] || VERDICT.unknown }}><span className={`rv-lead-ic is-${st.tone}`}><Ico size={17}>{st.icon}</Ico></span>{st.label}</strong>
                      <span>{verdictLine(data)}</span>
                    </div>
                    {(expected > 0 || paid > 0 || data.credit > 0) && <dl className="of-fin-rows">
                      <div><dt>Attendu à date</dt><dd>{money(expected)}</dd></div>
                      <div><dt>Payé à date</dt><dd>{money(paid)}</dd></div>
                      {late > 0 && <div className="is-late"><dt>En retard</dt><dd>{money(late)}</dd></div>}
                      {thisMonth > 0 && <div><dt>À régler ce mois-ci</dt><dd>{money(thisMonth)}</dd></div>}
                      {data.credit > 0 && <div><dt>Avance du client</dt><dd>{money(data.credit)}</dd></div>}
                    </dl>}
                    {expected > 0 && (
                      <div className="of-fin-bar" role="img" aria-label={`Payé ${money(paid)} sur ${money(expected)} attendus`}>
                        <i style={{ transform: `scaleX(${share})` }} className={share >= 1 ? "is-full" : ""} />
                      </div>
                    )}
                  </div>
                </section>
                {(data.last_payment || data.promise) && (
                  <section className="rv-sec" style={{ "--k": 1 }}>
                    <h4 className="of-sec-title">Paiements</h4>
                    <dl className="of-fin-rows">
                      {data.last_payment && <div><dt>Dernier paiement</dt><dd>{money(data.last_payment.amount)} <em>le {day(data.last_payment.date)}</em></dd></div>}
                      {data.promise && <div><dt>Promesse de paiement</dt><dd>{money(data.promise.amount)} <em>le {day(data.promise.date)}</em></dd></div>}
                    </dl>
                    {data.promise?.note && <p className="rv-note">{data.promise.note}</p>}
                  </section>
                )}
              </div>
              <section className="rv-sec rv-side" style={{ "--k": 2 }}>
                <h4 className="of-sec-title">Mois par mois</h4>
                {months.length ? (
                  <ul className="rv-months">
                    {months.map((p, i) => (
                      <li key={p.month} className={`rv-m is-${p.state}`} style={{ "--i": Math.min(i, 8) }}
                        title={p.state === "regularized" ? `Régularisé${regularizedNote(p, { day, monthLabel }).replace(", régularisé", "")}` : undefined}>
                        <i className="rv-m-dot" />
                        <span className="rv-m-month">{capital(monthLabel(p.month, true))}</span>
                        <span className="rv-m-state">{MONTH_TEXT[p.state] || p.state}</span>
                        <span className="rv-m-amount">{monthAmount(p)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="of-fin-empty">Aucune échéance sur les douze derniers mois</p>}
              </section>
            </div>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
