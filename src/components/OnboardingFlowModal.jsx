// Parcours « Faire l'onboarding » (board, Client Success). Repensé le 08/12/2026 (dev : « qu'il puisse changer depuis le
// pop-up », « une UX rassurante, qui montre exactement la situation », « ne pas hésiter à revoir cette architecture ») à
// partir des journaux du CRM (ce que les CSM corrigent et notent : la date d'onboarding, le téléphone, le nom, l'e-mail
// d'envoi ; leurs notes parlent d'abord de rendez-vous, d'adresse, de résiliation et de paiement) :
// - en tête, quatre repères (paiements, contrats, onboarding, météo), chacun en ordre (coche verte) ou à faire (point
//   orange) ; un clic éclaire le bloc qui le détaille, un changement fait depuis la fenêtre le fait défiler et l'éclaire ;
// - le dossier sur une seule page : les rendez-vous en frise (la date d'onboarding se change par-dessus, sans quitter la
//   fenêtre), ce qui reste à signer s'il y en a ; à droite la finance, le contact modifiable sur place (nom, e-mail
//   d'envoi choisi parmi les adresses connues, téléphone ; la coche dit « enregistré », un échec garde la saisie) et la
//   dernière note de la fiche ;
// - la clôture à part : trois issues (réalisé, nouvelle date, no show). « Réalisé » déplie la météo d'onboarding, qui
//   s'enregistre avec le geste ; puis confettis et ticket « Bravo », et le billet de la fiche se découpe à la fermeture
//   (dev 29/10/2026). No show : 17/11/2026. Le jour J, rien n'est dû avant la fin du rendez-vous.
// Peau : fenêtre en verre dépoli (le board flou derrière, un liseré qui suit la souris), corps sans cartes, rubriques en
// micro-libellés.
// Mouvement : la fenêtre monte et se précise (flou → net), les repères arrivent un à un ; le dossier et la clôture sont
// deux plateaux côte à côte, le passage les fait glisser (0,5 s) pendant que la fenêtre prend la hauteur du nouveau, dont
// les blocs arrivent du côté où l'on va, du flou au net ; la pastille « Dossier / Clôture » glisse (ressort 520 / 40) ;
// la valeur d'un repère qui change roule à sa place ; la barre du reçu se remplit. Mouvement réduit : simples fondus.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion as Motion, AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";
import apiClient from "../services/apiClient";
import { AlertCabinetBlock } from "./CabinetAlertBlock";
import { parisInstantLabel } from "../utils/parisDates";
import { OnboardingRatingForm } from "./BoardIntegrationSheet";
import { METEO_MEANING, MeteoIcon, meteoStyle } from "./meteo.jsx";
import { WEATHER, weatherPresentation } from "../utils/weatherCase";
import BoardOnboardingDateCorrection from "./BoardOnboardingDateCorrection";
import { onboardingDateOf, parisWallTime } from "../utils/boardIntegration";
import { emailChoices } from "../utils/boardContacts.js";
import { Barcode, ConfettiBurst, OnboardedPass } from "./OnboardingPass.jsx";
import { Tag } from "./DashParts.jsx";
import "./OnboardingFlowModal.css";

const NAVY = "var(--o-ink)";
const TEXT = "var(--o-ink)"; // texte des avertissements météo (main 3fac728)
const MUTED = "var(--o-ink-3)";
const CARD = "var(--o-card)";
const GREEN = "#0b7a4b";
const BRAND = "#3e7d5a";
const AMBER = "#c2500e";
const RED = "#c5221f";
const EASE = [0.22, 1, 0.36, 1];   // courbe du style Owner : arrivée, ouverture, déplacement
const AWAY = [0.5, 0, 0.75, 0.25];  // rangement : ce qui s'en va
const SPRING = { type: "spring", stiffness: 520, damping: 40 };

const VIEWS = [{ key: "dossier", label: "Dossier" }, { key: "cloture", label: "Clôture" }];
const CONVENTION_PENDING = ["scheduled", "ongoing", "expired", "awaiting_owner_signature"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const ARROW = { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

const fmtDate = (iso) => {
  if (!iso) return "";
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return /^\d{2}\/\d{2}\/\d{4}/.test(String(iso)) ? String(iso).slice(0, 10) : "";
};
const fmtDT = (iso) => {
  const base = fmtDate(iso);
  if (!base) return "";
  const t = String(iso).match(/T(\d{2}):(\d{2})/);
  return t && (+t[1] || +t[2]) ? `${base} · ${t[1]}h${t[2]}` : base;
};
const fmtDayMonth = (iso) => {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return "";
  return `${+m[3]} ${MONTHS[+m[2] - 1]}${m[4] && (+m[4] || +m[5]) ? ` · ${m[4]}h${m[5]}` : ""}`;
};
// Jour relatif, à l'heure de Paris : « aujourd'hui », « demain », « dans 5 jours », « il y a 3 jours » (deux semaines au plus).
const relDay = (iso) => {
  const d = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const diff = Math.round((Date.parse(d) - Date.parse(parisWallTime().slice(0, 10))) / 86400000);
  if (diff === 0) return "aujourd'hui";
  if (diff === 1) return "demain";
  if (diff === -1) return "hier";
  if (diff > 1 && diff < 15) return `dans ${diff} jours`;
  if (diff < -1 && diff > -15) return `il y a ${-diff} jours`;
  return "";
};
const euros = (n) => {
  const v = Number(n || 0);
  const cents = Number.isInteger(v) ? 0 : 2;   // 728,80 € et non 728,8 € ; 490 € sans décimales
  return `${v.toLocaleString("fr-FR", { minimumFractionDigits: cents, maximumFractionDigits: 2 })}\u00a0€`;
};
const ov = (r, ovrKey, origKey) => (r?.[ovrKey] != null && r[ovrKey] !== "" ? r[ovrKey] : r?.[origKey]);

const OPTILEX_LABELS = {
  scheduled: ["Envoi planifié", AMBER], awaiting_owner_signature: ["En attente de la signature Owner", AMBER],
  ongoing: ["Envoyée, en attente de signature", AMBER], done: ["Signée", GREEN], expired: ["Expirée", RED],
};
const PHASE_TONES = { done: GREEN, no_date: MUTED, before: BRAND, day_j: BRAND, billing: NAVY };
const PHASE_SHORT = { done: "Réalisé", no_date: "Sans date", before: "À venir", day_j: "Jour J", billing: "En cours" };
const PHASE_SUB = {
  before: (f) => (f?.billing_start ? `rien n'est dû avant le ${fmtDate(f.billing_start).slice(0, 5)}` : "rien n'est dû avant le rendez-vous"),
  billing: (f) => (f?.billing_start ? `facturé depuis le ${fmtDate(f.billing_start).slice(0, 5)}` : "facturation démarrée"),
  no_date: () => "pas de date de départ",
  done: () => "facturation en cours",
};
const lateOf = (f) => {
  const cur = f?.current;
  return (cur?.overdue_owner || 0) + (cur?.overdue_optilex || 0) + (f?.prior_owner || 0) + (f?.prior_optilex || 0);
};
const meteoLabelOf = (brief, rated) => {
  const w = rated?.onboarding || brief.sheet?.onboarding;
  if (!w?.weather) return null;
  const st = w.weather_context?.version === 2 ? weatherPresentation(w.weather, w.weather_context) : meteoStyle(w.weather);
  return { score: w.weather, label: w.weather_context?.version === 2 ? st?.label : METEO_MEANING[w.weather]?.txt, st };
};

function Button({ children, onClick, primary, danger, disabled, small }) {
  const bg = disabled ? "#ece9e4" : danger ? RED : primary ? NAVY : CARD;
  const color = disabled ? MUTED : (primary || danger) ? "#fff" : NAVY;
  return (
    <Motion.button type="button" whileTap={disabled ? undefined : { scale: 0.97 }} disabled={disabled} onClick={onClick}
      style={{ padding: small ? "7px 12px" : "10px 16px", borderRadius: 10, border: primary || danger || disabled ? "none" : `1px solid ${NAVY}`, background: bg, color,
        fontSize: small ? 12 : 13, fontWeight: 500, cursor: disabled ? "default" : "pointer", fontFamily: "inherit" }}>
      {children}
    </Motion.button>
  );
}

// Copie un lien en un clic (lien Meet ou lien de prise de rendez-vous à donner au client).
const copyText = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
// Pastilles d'un rendez-vous (dev 08/12/2026) : la visio (rejoindre, ou copier son lien d'une icône) et le lien que le
// client utilise pour placer ou déplacer son lancement (le copier, ou l'ouvrir d'une icône). Le lien du client reste là
// que le rendez-vous soit placé ou non (« il faut toujours que le CSM puisse copier le lien »). Copie refusée par le
// navigateur : le lien s'affiche dessous, déjà sélectionné.
const ICON = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
const COPY_PATH = <><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15h-.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" /></>;
const CHECK_PATH = <path d="M20 6 9 17l-5-5" />;
function useCopy(text, onFail) {
  const [state, setState] = useState(null); // null | "ok" | "ko"
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await copyText(text);
    setState(ok ? "ok" : "ko"); if (!ok) onFail?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(null), 1500);
  };
  return [state, copy];
}
// L'icône de copie cède la place à la coche (petit ressort), sur place.
const CopyGlyph = ({ state }) => (
  <span className="of-glyph">
    <AnimatePresence mode="popLayout" initial={false}>
      <Motion.svg key={state === "ok" ? "ok" : "copy"} {...ICON} strokeWidth={state === "ok" ? 2.6 : 1.9}
        initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
        transition={state === "ok" ? { type: "spring", stiffness: 520, damping: 22 } : { duration: 0.12 }}>
        {state === "ok" ? CHECK_PATH : COPY_PATH}
      </Motion.svg>
    </AnimatePresence>
  </span>
);
function RdvLinks({ entry, kind }) {
  const [manual, setManual] = useState(false);
  const open = !entry?.done;
  const link = kind && open ? entry?.link : null;
  const meet = entry?.meet_link;
  const [meetState, copyMeet] = useCopy(meet);
  const [linkState, copyLink] = useCopy(link, () => setManual(true));
  if (!meet && !link) return null;
  return (
    <>
      <div className="of-tl-acts">
        {meet && (
          <span className={`of-chip${meetState === "ok" ? " is-ok" : ""}`}>
            <a href={meet} target="_blank" rel="noreferrer"><svg {...ICON}><rect x="2.5" y="6" width="13.5" height="12" rx="2.5" /><path d="m16 10.5 5.5-3v9L16 13.5" /></svg>Rejoindre le Meet</a>
            {open && <button type="button" className="is-icon" onClick={copyMeet} title={meetState === "ok" ? "Lien Meet copié" : "Copier le lien Meet"} aria-label="Copier le lien Meet">
              <CopyGlyph state={meetState} /><span className="of-sr" aria-live="polite">{meetState === "ok" ? "Copié" : ""}</span>
            </button>}
          </span>
        )}
        {link && (
          <span className={`of-chip${linkState === "ok" ? " is-ok" : ""}`}>
            <button type="button" onClick={copyLink} aria-label="Copier le lien du client">
              <CopyGlyph state={linkState} />
              <span className="of-swap" aria-live="polite">
                <span className={linkState ? "is-out" : ""}>Lien du client</span>
                <span className={`of-swap-alt${linkState ? " is-in" : ""}`} style={linkState === "ko" ? { color: RED } : undefined}>{linkState === "ko" ? "Refusé" : "Copié"}</span>
              </span>
            </button>
            <a href={link} target="_blank" rel="noreferrer" className="is-icon" title="Ouvrir la page du client" aria-label="Ouvrir la page de prise de rendez-vous du client">
              <svg {...ICON}><path d="M7 17 17 7M8 7h9v9" /></svg>
            </a>
          </span>
        )}
      </div>
      {manual && <input readOnly autoFocus value={link} onFocus={(e) => e.target.select()} aria-label="Lien du client, à copier à la main" className="of-linkfield" />}
    </>
  );
}

const DOC_ICON = <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>;
const SEND_ICON = <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>;

// ── Repères de tête : le verdict de chaque sujet, d'après le dossier. "ok" en ordre, "todo" à faire, "wait" neutre. ──
function statusItems(brief, rated, completedDate) {
  const f = brief.finance;
  const cur = f?.current;
  const late = lateOf(f);
  const expected = cur ? (cur.expected_owner || 0) + (cur.expected_optilex_ttc || 0) : 0;
  const received = cur ? (cur.received_owner || 0) + (cur.received_optilex_ttc || 0) : 0;
  const pay = f?.is_late || late > 0 ? { tone: "todo", value: "En retard", sub: late > 0 ? euros(late) : "à évoquer" }
    : ["before", "no_date", "day_j"].includes(brief.phase)
      ? { tone: "ok", value: "Rien de dû", sub: brief.phase === "before" && f?.billing_start ? `avant le ${fmtDayMonth(f.billing_start)}` : brief.phase === "day_j" ? "avant la fin du rendez-vous" : "pas de date de départ" }
      : !cur || expected === 0 ? { tone: "wait", value: "Rien ce mois", sub: "pas de ligne de facturation" }
        : received >= expected ? { tone: "ok", value: "À jour", sub: `${euros(received)} reçus` }
          : { tone: "wait", value: "En attente", sub: `${euros(received)} sur ${euros(expected)}` };
  const ownerPending = !!brief.contracts?.owner_status && brief.contracts.owner_status !== "done";
  const convPending = CONVENTION_PENDING.includes(brief.contracts?.optilex_status);
  const contracts = ownerPending || convPending
    ? { tone: "todo", value: "À signer", sub: ownerPending && convPending ? "Owner et Opti'Lex" : ownerPending ? "contrat Owner" : "convention Opti'Lex" }
    : { tone: "ok", value: "Signés", sub: "Owner et Opti'Lex" };
  const o = brief.onboarding;
  const when = o.at || o.day;
  const onb = o.done ? { tone: "ok", value: "Réalisé", sub: completedDate ? `le ${fmtDayMonth(completedDate)}` : "" }
    : o.reschedule_pending ? { tone: "todo", value: "À recaler", sub: when ? `prévu le ${fmtDayMonth(when).split(" · ")[0]}` : "sans date" }
      : when ? { tone: "wait", value: fmtDayMonth(when), sub: relDay(when) || "prévu" }
        : { tone: "todo", value: "Sans date", sub: "à fixer" };
  const sheet = brief.sheet;
  const m = meteoLabelOf(brief, rated);
  const meteo = m ? { tone: "ok", value: m.label || `${m.score}/5`, sub: `${m.score}/5` }
    : sheet?.has_form && sheet.available ? { tone: "todo", value: "À poser", sub: "à la clôture" }
      : sheet?.has_form ? { tone: "wait", value: "En attente", sub: "relais du commercial" }
        : { tone: "wait", value: "Ancienne fiche", sub: "dans « Météo client »" };
  return [
    { key: "pay", label: "Paiements", ...pay },
    { key: "contracts", label: "Contrats", ...contracts },
    { key: "onb", label: "Onboarding", ...onb },
    { key: "meteo", label: "Météo", ...meteo },
  ];
}
const StatusGlyph = ({ tone }) => (
  <span className={`of-glyph-st is-${tone}`} aria-hidden="true">
    {tone === "ok" && <svg viewBox="0 0 12 12" width="12" height="12"><path d="m3.2 6.2 1.9 1.9 3.8-4" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </span>
);
const TONE_WORD = { ok: "en ordre", todo: "à faire", wait: "" };
function StatusBand({ items, onJump }) {
  return (
    <div className="of-stats">
      {items.map((it, i) => (
        <Motion.button key={it.key} type="button" className={`of-stat is-${it.tone}`} onClick={() => onJump(it.key)} style={{ "--i": i }}
          whileTap={{ scale: 0.98 }} aria-label={`${it.label} : ${it.value}${it.sub ? `, ${it.sub}` : ""}${TONE_WORD[it.tone] ? ` (${TONE_WORD[it.tone]})` : ""}`}>
          <span className="of-stat-k"><StatusGlyph tone={it.tone} />{it.label}</span>
          <span className="of-stat-v">
            <AnimatePresence mode="popLayout" initial={false}>
              <Motion.strong key={it.value} initial={{ y: 14, opacity: 0, filter: "blur(3px)" }} animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={{ y: -14, opacity: 0, transition: { duration: 0.16, ease: AWAY } }} transition={{ duration: 0.34, ease: EASE }}>{it.value}</Motion.strong>
            </AnimatePresence>
          </span>
          <small>{it.sub || " "}</small>
        </Motion.button>
      ))}
    </div>
  );
}

// ── Finance : la situation d'abord, puis attendu et reçu, la barre du reçu sur l'attendu, le retard en rouge. ──────
function FinanceBlock({ brief }) {
  const f = brief.finance;
  const cur = f?.current;
  const late = lateOf(f);
  const endsAt = brief.onboarding.ends_at ? fmtDT(brief.onboarding.ends_at).split("·")[1]?.trim() : null;
  const phaseSub = f?.is_late ? "à évoquer, sans bloquer l'onboarding"
    : brief.phase === "day_j" ? `rien n'est dû avant la fin du rendez-vous${endsAt ? `, ${endsAt}` : ""}`
      : PHASE_SUB[brief.phase]?.(f) || null;
  const expected = cur ? (cur.expected_owner || 0) + (cur.expected_optilex_ttc || 0) : 0;
  const received = cur ? (cur.received_owner || 0) + (cur.received_optilex_ttc || 0) : 0;
  const share = expected > 0 ? Math.min(1, received / expected) : 0;
  return (
    <div className="of-fin">
      <div className="of-fin-lead">
        <strong style={{ color: f?.is_late ? RED : PHASE_TONES[brief.phase] || NAVY }}>{f?.is_late ? "En retard" : PHASE_SHORT[brief.phase] || "—"}</strong>
        {phaseSub && <span>{phaseSub}</span>}
      </div>
      {cur ? (
        <>
          <dl className="of-fin-rows">
            <div><dt>Attendu {fmtDate(f.month)?.slice(3) || "ce mois"}</dt><dd>{euros(expected)}</dd></div>
            <div><dt>Reçu</dt><dd>{euros(received)}</dd></div>
            {late > 0 && <div className="is-late"><dt>{(f.prior_owner > 0 || f.prior_optilex > 0) ? "En retard, dont antérieur" : "En retard"}</dt><dd>{euros(late)}</dd></div>}
          </dl>
          {expected > 0 && (
            <div className="of-fin-bar" role="img" aria-label={`Reçu ${euros(received)} sur ${euros(expected)} attendus`} title={`Owner ${euros(cur.received_owner)} sur ${euros(cur.expected_owner)} · Opti'Lex ${euros(cur.received_optilex_ttc)} sur ${euros(cur.expected_optilex_ttc)}`}>
              <i style={{ transform: `scaleX(${share})` }} className={share >= 1 ? "is-full" : ""} />
            </div>
          )}
        </>
      ) : <p className="of-fin-empty">Pas encore de ligne de facturation ce mois-ci</p>}
    </div>
  );
}

// ── Contact modifiable sur place (dev 08/12/2026 : « qu'il puisse changer depuis le pop-up ») ─────────────────────
// Un clic sur la valeur l'ouvre en saisie ; Entrée ou la sortie du champ enregistre, Échap annule. Enregistré : une
// coche se pose à côté. Échec : la saisie reste ouverte, avec ce qui s'est passé.
const PENCIL = <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />;
const SAVED_CHECK = (
  <Motion.svg className="of-saved" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
    exit={{ opacity: 0, transition: { duration: 0.2 } }} transition={{ type: "spring", stiffness: 520, damping: 22 }}>
    <circle cx="8" cy="8" r="8" fill="#2f7a4f" /><path d="m4.6 8.2 2.3 2.3 4.5-4.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Motion.svg>
);
function useSavedFlag() {
  const [saved, setSaved] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flag = () => { setSaved(true); clearTimeout(timer.current); timer.current = setTimeout(() => setSaved(false), 1800); };
  return [saved, flag];
}
function InlineField({ label, value, onSave, canEdit, type = "text", inputMode }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, flagSaved] = useSavedFlag();
  const cancelled = useRef(false);
  const start = () => { if (!canEdit) return; cancelled.current = false; setDraft(value || ""); setError(""); setEditing(true); };
  const commit = async () => {
    if (cancelled.current || busy) return;
    const v = draft.trim();
    if (v === String(value || "").trim()) { setEditing(false); return; }
    setBusy(true); setError("");
    try { await onSave(v); setEditing(false); flagSaved(); }
    catch { setError("Pas enregistré. Réessayez."); }
    finally { setBusy(false); }
  };
  return (
    <div className={`of-field${editing ? " is-editing" : ""}`}>
      <small>{label}</small>
      {editing ? (
        <input autoFocus type={type} inputMode={inputMode} value={draft} disabled={busy} aria-label={label} aria-invalid={!!error}
          onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commit(); }
            if (e.key === "Escape") { e.stopPropagation(); cancelled.current = true; setEditing(false); setError(""); }
          }} />
      ) : (
        <button type="button" className="of-field-val" onClick={start} disabled={!canEdit} title={canEdit ? `Modifier : ${label.toLowerCase()}` : undefined}>
          <span className={value ? "" : "is-none"}>{value || "—"}</span>
          {canEdit && <svg {...ARROW} width="13" height="13" strokeWidth="1.8" className="of-field-pen">{PENCIL}</svg>}
          <AnimatePresence>{saved && SAVED_CHECK}</AnimatePresence>
        </button>
      )}
      {error && <span role="alert" className="of-field-err">{error}</span>}
    </div>
  );
}
// E-mail d'envoi (contrats et e-mails Opti'Lex) : choisi parmi les adresses connues du client, ou ajouté. Même règle que
// le menu de la fiche : l'adresse d'Owner efface la correction.
function EmailField({ row, num, patch, canEdit }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [extra, setExtra] = useState([]);
  const [fresh, setFresh] = useState("");
  const [saved, flagSaved] = useSavedFlag();
  const current = ov(row, "email_ovr", "email") || "";
  const owner = String(row.email || "").trim().toLowerCase();
  const choices = useMemo(() => emailChoices(row, extra), [row, extra]);
  const corrected = !!row.email_ovr && String(row.email_ovr).trim().toLowerCase() !== owner;
  const put = async (email) => {
    setBusy(true); setError("");
    try {
      await patch(num, { email_ovr: email.toLowerCase() === owner ? null : email }, { throwOnError: true });
      setOpen(false); flagSaved();
    } catch { setError("Pas enregistré. Réessayez."); }
    finally { setBusy(false); }
  };
  const add = async () => {
    const e = fresh.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || busy) { setError("Adresse incomplète."); return; }
    setBusy(true); setError("");
    try {
      await apiClient.post("/api/v1/optilex/email-history", { numero_client: num, emails: [{ email: e, source: "owner" }] });
      setExtra((p) => (p.some((x) => x.toLowerCase() === e.toLowerCase()) ? p : [...p, e]));
      setFresh("");
    } catch { setError("Pas enregistré. Réessayez."); setBusy(false); return; }
    setBusy(false);
    await put(e);
  };
  return (
    <div className={`of-field${open ? " is-editing" : ""}`}>
      <small>E-mail d'envoi</small>
      <button type="button" className="of-field-val" onClick={() => canEdit && setOpen((o) => !o)} disabled={!canEdit} aria-expanded={open}
        title={canEdit ? "Changer l'adresse d'envoi" : undefined}>
        <span className={current ? "" : "is-none"}>{current || "—"}</span>
        {corrected && <Tag tone={AMBER}>corrigée</Tag>}
        {canEdit && <svg {...ARROW} width="13" height="13" strokeWidth="1.8" className="of-field-pen" style={{ transform: open ? "rotate(180deg)" : undefined }}><path d="m6 9 6 6 6-6" /></svg>}
        <AnimatePresence>{saved && SAVED_CHECK}</AnimatePresence>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <Motion.div key="list" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: 0.18, ease: AWAY } }}
            transition={{ duration: 0.28, ease: EASE }} style={{ overflow: "hidden" }}>
            <div className="of-email-list" role="listbox" aria-label="Adresses connues">
              {choices.map((c) => {
                const on = c.email.toLowerCase() === current.toLowerCase();
                return (
                  <button key={c.email} type="button" role="option" aria-selected={on} className={on ? "is-on" : ""} disabled={busy} onClick={() => (on ? setOpen(false) : put(c.email))}>
                    <span>{c.email}</span><small>{c.source}</small>
                    {on && <svg {...ARROW} width="14" height="14" strokeWidth="2.4"><path d="M20 6 9 17l-5-5" /></svg>}
                  </button>
                );
              })}
              <form className="of-email-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
                <input type="email" value={fresh} onChange={(e) => { setFresh(e.target.value); setError(""); }} placeholder="Autre adresse" aria-label="Ajouter une adresse" disabled={busy}
                  onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }} />
                <button type="submit" disabled={busy || !fresh.trim()}>{busy ? "…" : "Utiliser"}</button>
              </form>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>
      {error && <span role="alert" className="of-field-err">{error}</span>}
    </div>
  );
}
function ContactBlock({ row, num, patch, canEdit }) {
  // Même règle que la fiche : une correction n'est posée que si elle diffère de l'original ; sinon elle s'efface.
  const saveOvr = (ovrKey, origKey) => (v) => {
    const orig = String(row[origKey] ?? "").trim();
    return patch(num, { [ovrKey]: v && v !== orig ? v : null }, { throwOnError: true });
  };
  return (
    <div className="of-contact">
      <InlineField label="Nom" value={ov(row, "contact_name_ovr", "contact_name")} onSave={saveOvr("contact_name_ovr", "contact_name")} canEdit={canEdit} />
      <EmailField row={row} num={num} patch={patch} canEdit={canEdit} />
      <InlineField label="Téléphone" type="tel" inputMode="tel" value={ov(row, "phone_ovr", "contact_phone")} onSave={saveOvr("phone_ovr", "contact_phone")} canEdit={canEdit} />
    </div>
  );
}

// ── Dernière note de la fiche (les disponibilités du client, l'adresse à privilégier, un impayé signalé…). ──────────
const NOTE_DAY = (iso) => {
  const day = new Date(iso).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  return relDay(day) || fmtDate(day);
};
function useLastNote(num) {
  const [note, setNote] = useState(undefined); // undefined : en chargement ; null : aucune
  useEffect(() => {
    let alive = true;
    apiClient.get(`/api/v1/optilex/comments?numero_client=${encodeURIComponent(num)}`)
      .then((r) => {
        if (!alive) return;
        const top = (r?.comments || []).filter((c) => !c.parent_id && String(c.body || "").trim());
        top.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
        setNote(top[0] || null);
      })
      .catch(() => { if (alive) setNote(null); });
    return () => { alive = false; };
  }, [num]);
  return note;
}
function LastNote({ note }) {
  if (!note) return null;
  return (
    <figure className="of-note">
      <blockquote>{note.body}</blockquote>
      <figcaption>{note.author_name || "—"} · {NOTE_DAY(note.created_at)}</figcaption>
    </figure>
  );
}

// Convention Opti'Lex pas encore signée : son état, l'envoi, le dernier signalement au cabinet ; « Prévenir le
// cabinet » déplie le formulaire sur place (ancienne étape « Convention », mêmes gestes).
function ConventionFlag({ brief, num }) {
  const [open, setOpen] = useState(false);
  const c = brief.contracts;
  const [label, tone] = OPTILEX_LABELS[c.optilex_status];
  const alert = brief.last_cabinet_alert;
  const facts = [
    c.optilex_sent_at && `envoyée le ${fmtDate(c.optilex_sent_at)}${c.recipient_email ? ` à ${c.recipient_email}` : ""}`,
    alert && `cabinet prévenu le ${parisInstantLabel(alert.created_at).split(" · ")[0]}${alert.author_name ? ` par ${alert.author_name}` : ""}`,
  ].filter(Boolean);
  return (
    <div>
      <div className="of-flag">
        <span className="of-flag-ic"><svg {...ICON} width="16" height="16">{DOC_ICON}</svg></span>
        <div className="of-flag-tx">
          <span>Convention Opti'Lex<Tag tone={tone}>{label.split(",")[0]}</Tag></span>
          {facts.length > 0 && <small>{facts.join(" · ")}</small>}
        </div>
        <Motion.button type="button" className="of-chip-solo" whileTap={{ scale: 0.97 }} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <svg {...ICON}>{SEND_ICON}</svg>Prévenir le cabinet
        </Motion.button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <Motion.div key="cab" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: 0.18, ease: AWAY } }}
            transition={{ duration: 0.28, ease: EASE }} style={{ overflow: "hidden" }}>
            <div className="of-flag-more"><AlertCabinetBlock numero={num} status={c.optilex_status} prefill={null} /></div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Feuille de calendrier d'un rendez-vous : le mois, le jour. Sans date : une feuille en pointillés, « à placer ».
function DateLeaf({ iso }) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) {
    return (
      <span className="of-leaf is-none" aria-hidden="true">
        <svg {...ARROW} width="18" height="18" strokeWidth="1.7"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17M12 13v4.5M9.75 15.25h4.5" /></svg>
      </span>
    );
  }
  return <span className="of-leaf" aria-hidden="true"><i>{MONTHS[+m[2] - 1]}</i><b>{+m[3]}</b></span>;
}


// Les trois rendez-vous en frise, dans l'ordre du parcours : la feuille de date sur le fil, le nom et l'état, la date ;
// à droite le geste (changer la date de l'onboarding, reprogrammer ou annuler un lancement) ; les liens en pastilles.
// La date d'onboarding se change par-dessus la fenêtre, sans la quitter (la plus corrigée à la main d'après les journaux).
const RESCHEDULE_ICON = <><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" /><path d="M16 2v4M8 2v4M3 10h5" /><circle cx="16" cy="16" r="6" /><path d="M16 14v2.3l1.5 1.2" /></>;
function RdvTimeline({ brief, onReschedule, onCancel, canEdit, flashKey, onbRef }) {
  const a = brief.appointments;
  const today = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const row = (key, label, entry, kind) => {
    const placed = !!entry?.at;
    const isOnb = kind === "onboarding";
    const canResched = canEdit && !!onReschedule && !entry?.done && (isOnb || (kind && placed));
    const canCancel = canEdit && !isOnb && kind && placed && !entry.done && !!onCancel && String(entry.at).slice(0, 10) >= today;
    return (
      <div className={`of-tl-row${entry?.done ? " is-done" : ""}${isOnb && flashKey === "onb" ? " is-flash" : ""}`} key={key} ref={isOnb ? onbRef : undefined}>
        <DateLeaf iso={entry?.at || entry?.day} />
        <div className="of-tl-main">
          <div className="of-tl-top">
            <span>{label}</span>
            {entry?.done ? <Tag tone={GREEN}>Effectué</Tag> : entry?.reschedule_pending ? <Tag tone={AMBER}>À recaler</Tag> : placed ? <Tag tone={BRAND}>Prévu</Tag> : null}
            {(canResched || canCancel) && (
              <span className="of-tl-side">
                {canResched && <Motion.button type="button" className="of-chip-solo" whileTap={{ scale: 0.97 }} onClick={() => onReschedule(kind)}>
                  <svg {...ICON}>{RESCHEDULE_ICON}</svg>{isOnb ? (placed || entry?.day ? "Changer la date" : "Fixer la date") : "Reprogrammer"}
                </Motion.button>}
                {canCancel && <button type="button" className="of-tl-cancel" onClick={() => onCancel(kind)}>Annuler</button>}
              </span>
            )}
          </div>
          <strong className={placed || entry?.day ? "" : "is-none"}>
            {placed ? fmtDT(entry.at) : entry?.day ? fmtDate(entry.day) : "Pas encore de date"}
            {!entry?.done && relDay(entry?.at || entry?.day) && <em> · {relDay(entry?.at || entry?.day)}</em>}
          </strong>
          <RdvLinks entry={entry} kind={isOnb ? null : kind} />
          {kind && !isOnb && !entry?.link && !placed && <p className="ofd-note is-warn">Aucun lien de prise de rendez-vous pour ce client. Il sera créé au prochain passage automatique, sinon signalez-le.</p>}
        </div>
      </div>
    );
  };
  return (
    <div className="of-tl">
      {row("onb", "Onboarding Owner", { ...brief.onboarding, reschedule_pending: brief.onboarding.reschedule_pending }, "onboarding")}
      {/* L'intégration Opti'Lex n'existe plus (dev 08/12/2026) : retirée de la frise. */}
      {row("fisc", "Lancement fiscal", a.fiscal, "fiscal")}
      {row("soc", "Lancement social", a.social, "social")}
    </div>
  );
}

// ── Ticket « Bravo », no show, rendez-vous passé ──────────────────────────────────────────────────────────────
const PARTY = <>
  <path d="M10 54 26 14l24 24Z" fill="#f7a23b" />
  <path d="M15.5 40.5 22 24M20.6 48 32 22M28 46.5 38 30" stroke="#e8553f" strokeWidth="4.2" strokeLinecap="round" />
  <path d="M10 54 26 14l24 24Z" fill="none" stroke="#d9762b" strokeWidth="1.6" strokeLinejoin="round" />
  <path d="M33 16c2-6 8-7 10-3M44 26c5-3 10 0 9 4M38 8l2-5M52 16l5-2M48 9l3-4" stroke="#3e7d5a" strokeWidth="2.6" strokeLinecap="round" fill="none" />
  <circle cx="56" cy="24" r="2.4" fill="#5b8def" /><circle cx="42" cy="5" r="2" fill="#e85d75" /><rect x="30" y="4" width="4" height="4" rx="1" fill="#f5b301" transform="rotate(20 32 6)" />
</>;
// Ticket « Bravo » (dev 29/10/2026, « way better… on ne voit même pas la météo, pas bien découpé ») : un vrai billet
// dessiné en SVG (encoches à la perforation, bord festonné en bas) mesuré à sa taille, entier dans la fenêtre ; la
// météo d'onboarding en tuile pastel avec son pictogramme, ou « À poser » avec le bouton pour la poser.
function CelebrationTicket({ brief, row, num, rated, onClose, onRate }) {
  const meteo = meteoLabelOf(brief, rated);
  const w = meteo ? WEATHER[meteo.score] : null;
  const now = new Date();
  const day = now.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" });
  const time = now.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).replace(":", "h");
  const box = useRef(null);
  const perf = useRef(null);
  const [shape, setShape] = useState(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setShape({ w: el.offsetWidth, h: el.offsetHeight, c: perf.current?.offsetTop || 0 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Contour : coins arrondis en haut, encoches de part et d'autre de la perforation, festons en bas.
  const path = shape && ((W, H, c, r = 22, n = 16, f = 9) => {
    let d = `M${r} 0H${W - r}A${r} ${r} 0 0 1 ${W} ${r}V${c - n}A${n} ${n} 0 0 0 ${W} ${c + n}V${H - f}`;
    const count = Math.max(6, Math.round(W / (f * 2.4)));
    const step = W / count;
    for (let i = 0; i < count; i++) d += `A${step / 2} ${f} 0 0 1 ${W - step * (i + 1)} ${H - f}`;
    return `${d}V${c + n}A${n} ${n} 0 0 0 0 ${c - n}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  })(shape.w, shape.h, shape.c);
  return (
    <div className="of-bravo">
      <Motion.div ref={box} className="of-bravo-ticket" initial={{ opacity: 0, y: 26, scale: 0.94, rotate: -1.5 }} animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 22 }}>
        {shape && (
          <svg className="of-bravo-shape" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`} aria-hidden="true">
            <defs><filter id="of-bravo-sh" x="-12%" y="-8%" width="124%" height="122%"><feDropShadow dx="0" dy="12" stdDeviation="14" floodColor="#1c1b19" floodOpacity="0.13" /></filter></defs>
            <path d={path} fill="#fff" stroke="rgba(43,41,39,.056)" filter="url(#of-bravo-sh)" />
          </svg>
        )}
        <div className="of-bravo-top">
          <Motion.svg width="62" height="58" viewBox="0 0 64 60" aria-hidden="true" initial={{ scale: 0.3, rotate: -25, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.3 }}>{PARTY}</Motion.svg>
          <h3>Bravo !</h3>
          <p>L'onboarding de {brief.client.societe || row.crm_societe || num} est réalisé.</p>
        </div>
        <div ref={perf} className="of-bravo-perf" aria-hidden="true" />
        <div className="of-bravo-body">
          <div className="of-bravo-grid">
            <div><span>Client</span><strong>{brief.client.societe || row.crm_societe || "—"}</strong></div>
            <div className="is-right"><span>Dossier</span><strong>{num}</strong></div>
            <div><span>Réalisé le</span><strong>{day} · {time}</strong></div>
            <div className="is-right"><span>Passe</span><strong className="of-bravo-pass"><OnboardedPass size={15} />Onboardé</strong></div>
          </div>
          <div className="of-bravo-meteo" style={w ? { "--bm-tile": w.tile, "--bm-ink": w.ink } : undefined}>
            <span className="of-bravo-meteo-ic">{meteo ? <MeteoIcon score={meteo.score} size={26} color={w?.ink || meteo.st?.color} /> : <MeteoIcon score={5} size={24} color="#a8a39b" />}</span>
            <div>
              <span>Météo d'onboarding</span>
              <strong>{meteo ? `${meteo.score}/5 · ${meteo.label}` : "Pas encore posée"}</strong>
            </div>
            {!meteo && onRate && <button type="button" className="of-bravo-rate" onClick={onRate}>Poser la météo</button>}
          </div>
          <div className="of-bravo-code"><Barcode value={num} height={38} width={200} className="of-barcode" /><span>{num}</span></div>
        </div>
      </Motion.div>
      <Motion.div className="of-bravo-actions" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.3 }}>
        <Button primary onClick={onClose}>Terminer</Button>
      </Motion.div>
    </div>
  );
}

// No show du rendez-vous prévu (Vincent, 17/11/2026 ; dev 18/11 : « à recaler sans date » et no show, c'est la même
// chose, « c'est No show qu'on doit garder ») : la carte « No show » remplace « À recaler, sans date ». Sans blocage de
// date (dev 18/11) : elle note le no show au nom du Client Success, quand il le sait, et laisse la fiche « à recaler »
// jusqu'à la nouvelle date. Il reste dans l'historique de la fiche et dans les chiffres, même si l'onboarding est réalisé
// plus tard.
function useNoShowOf(num, day) {
  const [saved, setSaved] = useState(null);
  useEffect(() => {
    if (!day) return undefined;
    let alive = true;
    apiClient.get(`/api/v1/optilex/etat-history?numero_client=${encodeURIComponent(num)}`)
      .then((r) => { if (alive) setSaved((r?.no_shows || []).find((n) => n.rdv_date === day && n.qualified_by_name) || null); })
      .catch(() => {});
    return () => { alive = false; };
  }, [num, day]);
  return saved;
}

// Rendez-vous passé (pour la phrase de la carte) : heure de Paris quand on la connaît.
function appointmentPassed(onboarding) {
  const at = String(onboarding?.at || "");
  const now = parisWallTime();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at)) return at.slice(0, 16) <= now.slice(0, 16);
  const day = String(onboarding?.day || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && day < now.slice(0, 10);
}


// ── Clôture (dev 08/12/2026 : « la clôture peut se faire d'une meilleure manière ») : trois issues, une seule choisie ;
// celle-ci se déplie (la météo d'onboarding pour « Réalisé », la note pour « No show ») et le bouton du pied fait son
// geste. La météo s'enregistre avec « Marquer l'onboarding réalisé » : un seul geste.
const OUTCOME_ICONS = {
  done: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  date: RESCHEDULE_ICON,
  noshow: <><circle cx="12" cy="8" r="3.5" /><path d="M5.5 20c.8-3.3 3.4-5.5 6.5-5.5 1.2 0 2.3.3 3.2.9M17 16l4 4M21 16l-4 4" /></>,
};
function ClotureView({ brief, num, rated, busy, outcome, setOutcome, note, setNote, weatherDue, weatherRef, onRated, completedDate, noShow, canEdit }) {
  const alreadyDone = brief.onboarding.done;
  const when = brief.onboarding.at || brief.onboarding.day;
  const meteo = meteoLabelOf(brief, rated);
  const sheet = brief.sheet;
  const { day, canNoShow, missed, saved } = noShow;
  const options = [
    { key: "done", label: "Réalisé", disabled: alreadyDone,
      sub: alreadyDone ? `fait${completedDate ? ` le ${fmtDate(completedDate)}` : ""}` : meteo ? `météo : ${meteo.label}` : weatherDue ? "avec la météo d'onboarding" : when ? `rendez-vous du ${fmtDayMonth(when)}` : "" },
    { key: "date", label: "Nouvelle date", disabled: !canEdit, sub: when ? `au lieu du ${fmtDayMonth(when)}` : "aucun rendez-vous prévu" },
    { key: "noshow", label: "No show", disabled: !canNoShow,
      sub: !canNoShow ? (alreadyDone ? "onboarding déjà réalisé" : "aucun rendez-vous prévu") : saved ? `noté${saved.qualified_by_name ? ` par ${saved.qualified_by_name}` : ""}` : `${missed ? "pas venu" : "rendez-vous"} le ${fmtDayMonth(day)}` },
  ];
  return (
    <div className="of-outcomes" role="radiogroup" aria-label="Issue de l'onboarding">
      {options.map((o, i) => {
        const on = outcome === o.key;
        const more = on && (o.key === "noshow" || (o.key === "done" && weatherDue));
        return (
          <div key={o.key} className={`of-outcome of-block${on ? " is-on" : ""}${o.disabled ? " is-off" : ""}`} style={{ "--k": i }}>
            <button type="button" role="radio" aria-checked={on} disabled={o.disabled || !!busy} onClick={() => setOutcome(o.key)}>
              <span className="of-radio" aria-hidden="true">{on && <Motion.i layoutId="of-radio-dot" transition={SPRING} />}</span>
              <span className="of-outcome-ic"><svg {...ICON} width="17" height="17">{OUTCOME_ICONS[o.key]}</svg></span>
              <span className="of-outcome-tx"><strong>{o.label}</strong>{o.sub && <small>{o.sub}</small>}</span>
            </button>
            <AnimatePresence initial={false}>
              {more && (
                <Motion.div key="more" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: 0.18, ease: AWAY } }}
                  transition={{ duration: 0.32, ease: EASE }} style={{ overflow: "hidden" }}>
                  <div className={`of-outcome-more${o.key === "done" ? " is-meteo" : ""}`}>
                    {o.key === "done"
                      ? <div className="of-meteo"><OnboardingRatingForm numero={num} onSaved={onRated} controlRef={weatherRef} /></div>
                      : <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} placeholder="Note (facultatif)" aria-label="Note du no show" />}
                  </div>
                </Motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
      {sheet?.has_form && !sheet.available && !alreadyDone && <p className="ofd-note of-block" style={{ "--k": 3 }}>La météo d'onboarding viendra après le relais du commercial.</p>}
    </div>
  );
}

// Hauteur de chaque plateau, mesurée en continu : la fenêtre prend celle du plateau affiché.
function useHeights(refs, key) {
  const [h, setH] = useState({});
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => {
      setH((prev) => {
        const next = {};
        let changed = false;
        for (const [k, r] of Object.entries(refs)) {
          next[k] = r.current ? r.current.offsetHeight : 0;
          if (next[k] !== prev[k]) changed = true;
        }
        return changed ? next : prev;
      });
    });
    for (const r of Object.values(refs)) if (r.current) ro.observe(r.current);
    return () => ro.disconnect();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return h;
}

export default function OnboardingFlowModal({ row, num, onClose, patch, onReschedule, onCancel, blocked, refreshKey, onChanged, canEdit = true }) {
  const [view, setView] = useState("dossier");
  const [dir, setDir] = useState(1);
  const [entering, setEntering] = useState(null);   // plateau qui vient d'arriver : ses blocs arrivent un à un
  const [leaving, setLeaving] = useState(false);    // la fenêtre se retire, puis `onClose`
  const reduce = useReducedMotion();
  const bodyRef = useRef(null);
  const paneRefs = { dossier: useRef(null), cloture: useRef(null) };
  // À la fermeture, le focus revient au bouton qui a ouvert la fenêtre.
  useEffect(() => {
    const opener = document.activeElement;
    return () => { if (opener?.isConnected) opener.focus?.({ preventScroll: true }); };
  }, []);
  const [brief, setBrief] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState("");
  const [rated, setRated] = useState(null);
  const [closingMessage, setClosingMessage] = useState("");
  const [celebrate, setCelebrate] = useState(false);   // onboarding réalisé : confettis et ticket « Bravo »
  const [completedDate, setCompletedDate] = useState(() => onboardingDateOf(row));
  const [outcome, setOutcome] = useState(null);       // issue choisie : "done" | "date" | "noshow"
  const [flash, setFlash] = useState(null);           // bloc éclairé après un clic sur un repère ou un changement
  const noteLoaded = useRef(false);
  const weatherRef = useRef(null);                   // météo en cours de saisie (issue « Réalisé »)
  const [unsavedClose, setUnsavedClose] = useState(false);
  const lastNote = useLastNote(num);
  const heights = useHeights(paneRefs, !!brief && !celebrate && !closingMessage);
  const refs = { pay: useRef(null), contracts: useRef(null), onb: useRef(null) };
  const glass = useRef(null);
  // Reflet du verre : il suit la souris, sans rendu React (variables CSS posées sur la fenêtre).
  const onGlassMove = (e) => {
    const el = glass.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--gx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  };

  useEffect(() => { setCompletedDate(onboardingDateOf(row)); }, [row.rdv_onboarding_done_date, row.rdv_onboarding_date_manual, row.rdv_onboarding_date, row.rdv_onboarding_done]);

  useEffect(() => {
    let alive = true;
    apiClient.get(`/api/v1/optilex/onboarding-brief?numero_client=${encodeURIComponent(num)}`)
      // Relue après un recalage (refreshKey) : la note de recalage n'est chargée qu'à l'ouverture, une saisie en cours
      // est gardée.
      .then((b) => {
        if (!alive) return;
        setBrief(b);
        if (!noteLoaded.current) { noteLoaded.current = true; setNote(b?.onboarding?.reschedule_note || ""); }
      })
      .catch(() => { if (alive) setError("Impossible de charger la situation du client. Fermez et réessayez."); });
    return () => { alive = false; };
  }, [num, refreshKey]);

  // Éclaire un bloc (1,2 s) après l'avoir amené à l'écran.
  const flashTimer = useRef(null);
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  const lightUp = useCallback((key) => {
    const el = refs[key]?.current;
    if (el) el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    setFlash(null);
    requestAnimationFrame(() => setFlash(key));
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1300);
  }, [reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  const goView = useCallback(async (to) => {
    if (to === view) return;
    setUnsavedClose(false);
    setDir(to === "cloture" ? 1 : -1);
    setEntering(to);
    setView(to);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [view]);
  useEffect(() => {
    if (!entering) return undefined;
    const t = setTimeout(() => setEntering(null), 900);
    return () => clearTimeout(t);
  }, [entering]);

  // Une nouvelle date d'onboarding (fixée par-dessus la fenêtre) : retour au dossier, la date roule et s'éclaire.
  const prevWhen = useRef(undefined);
  useEffect(() => {
    if (!brief) return;
    const when = brief.onboarding.at || brief.onboarding.day || null;
    if (prevWhen.current !== undefined && prevWhen.current !== when) {
      if (view === "cloture") { setOutcome(null); goView("dossier"); }
      setTimeout(() => lightUp("onb"), view === "cloture" ? 520 : 0);
    }
    prevWhen.current = when;
  }, [brief]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => (brief ? statusItems(brief, rated, completedDate) : []), [brief, rated, completedDate]);
  const jump = (key) => {
    if (key === "meteo") {
      if (!brief?.onboarding.done) { setOutcome("done"); goView("cloture"); }
      return;
    }
    if (view !== "dossier") { goView("dossier"); setTimeout(() => lightUp(key), 520); return; }
    lightUp(key);
  };

  // No show du rendez-vous prévu : sans blocage de date (dev 18/11/2026), noté dès que le CSM le sait.
  const noShowDay = String(brief?.onboarding?.day || brief?.onboarding?.at || "").slice(0, 10);
  const canNoShow = !!brief && canEdit && !brief.onboarding.done && /^\d{4}-\d{2}-\d{2}$/.test(noShowDay);
  const savedNoShow = useNoShowOf(num, view === "cloture" && canNoShow ? noShowDay : null);
  const noShow = { day: noShowDay, canNoShow, missed: canNoShow && appointmentPassed(brief.onboarding), saved: savedNoShow };
  // La fiche attend la météo du Client Success : elle s'enregistre avec « Réalisé ».
  const sheet = brief?.sheet;
  const weatherDue = !!(sheet?.has_form && sheet.available && !sheet.onboarding?.completed && !rated);

  // La fenêtre se retire (0,18 s) avant de rendre la main : rien ne disparaît sec.
  const leave = useCallback(() => { setLeaving(true); setTimeout(onClose, 180); }, [onClose]);
  const requestClose = useCallback(() => {
    if (busy || leaving) return;
    if (view === "cloture" && weatherRef.current?.dirty && !unsavedClose) { setUnsavedClose(true); return; }
    leave();
  }, [busy, leaving, view, unsavedClose, leave]);

  const finish = async (changes, message, key) => {
    setBusy(key); setError("");
    try {
      await patch(num, changes, { throwOnError: true });
      onChanged?.();
      // Réalisé : la fête reste à l'écran jusqu'à « Terminer » ; no show : message bref puis fermeture.
      if (key === "done") { setCelebrate(true); setBusy(null); return; }
      setClosingMessage(message);
      setTimeout(leave, 1400);
    } catch {
      setError("L'enregistrement a échoué. Réessayez.");
      setBusy(null);
    }
  };
  const markDone = async () => {
    if (weatherDue) {
      const d = weatherRef.current;
      if (!d?.dirty) { setError("Choisissez la météo du client."); return; }
      if (!d.complete) { d.reveal(); return; }
      setBusy("done"); setError("");
      const ok = await d.save();
      if (!ok) { setBusy(null); return; }
    }
    finish({ rdv_onboarding_done: true }, "", "done");
  };
  const recordNoShow = async () => {
    if (!savedNoShow) {
      setBusy("later"); setError("");
      try { await apiClient.post("/api/v1/optilex/onboarding-no-show", { numero_client: num, rdv_date: noShowDay }); }
      catch (e) { setError(typeof e?.data?.detail === "string" ? e.data.detail : "Le no show n'a pas été enregistré. Réessayez."); setBusy(null); return; }
    }
    finish({ onboarding_reschedule_pending: true, onboarding_reschedule_note: note.trim() || null },
      savedNoShow ? "Note mise à jour." : "No show noté, onboarding à recaler.", "later");
  };

  // Échap ferme la fenêtre, sauf quand une fenêtre de recalage est ouverte par-dessus (blocked).
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !blocked) requestClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked, requestClose]);
  useEffect(() => { setError(""); }, [outcome, view]);

  const done = !!brief?.onboarding.done;
  const pending = brief && (CONVENTION_PENDING.includes(brief.contracts?.optilex_status) || (!!brief.contracts?.owner_status && brief.contracts.owner_status !== "done"));
  const ownerStatus = brief?.contracts?.owner_status;
  const travel = reduce ? 0 : dir;
  const ready = brief && !celebrate && !closingMessage;
  const block = (k, extra = "") => ({ className: `of-block${extra}`, style: { "--k": k } });
  const foot = view === "dossier"
    ? (done ? { label: "Fermer", run: leave } : { label: <>Clôturer l'onboarding<svg {...ARROW}><path d="M5 12h14M13 6l6 6-6 6" /></svg></>, run: () => goView("cloture"), off: !canEdit })
    : outcome === "done" ? { label: busy === "done" ? "Enregistrement…" : "Marquer l'onboarding réalisé", off: done, run: markDone }
      : outcome === "date" ? { label: "Fixer la nouvelle date", run: () => onReschedule?.("onboarding") }
        : outcome === "noshow" ? { label: busy === "later" ? "Enregistrement…" : savedNoShow ? "Mettre à jour la note" : "Noter le no show", off: !canNoShow, run: recordNoShow }
          : { label: "Choisir une issue", off: true };

  return createPortal(
    <MotionConfig reducedMotion="user">
    <div role="dialog" aria-modal="true" aria-label="Faire l'onboarding" className="of-root">
      <Motion.div className="of-veil" initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: leaving ? 0.18 : 0.24 }} onClick={requestClose} />
      <Motion.div ref={glass} className="of-win" onPointerMove={onGlassMove}
        initial={{ opacity: 0, y: 22, scale: 0.96, filter: "blur(6px)" }} animate={leaving ? { opacity: 0, y: 12, scale: 0.98 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
        transition={leaving ? { duration: 0.18, ease: AWAY } : { duration: 0.38, ease: EASE }}>
        <div className="of-head">
          <div className="of-head-top">
            <div style={{ minWidth: 0 }}>
              <div className="of-kicker is-brand">Faire l'onboarding</div>
              <div className="of-title">{row.crm_societe || row.societe_sheet || num}</div>
              <div className="of-sub">{[ov(row, "contact_name_ovr", "contact_name"), num].filter(Boolean).join(" · ")}</div>
            </div>
            <div className="of-head-side">
              {ready && !done && (
                <div className="of-views" role="tablist" aria-label="Partie de la fenêtre">
                  {VIEWS.map((v) => {
                    const on = view === v.key;
                    return (
                      <button key={v.key} type="button" role="tab" aria-selected={on} className={on ? "is-on" : ""} disabled={!!busy || (v.key === "cloture" && !canEdit)} onClick={() => goView(v.key)}>
                        {on && <Motion.i layoutId="of-view-pill" className="of-view-pill" transition={SPRING} />}
                        <span>{v.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <button type="button" className="of-close" aria-label="Fermer" disabled={!!busy} onClick={requestClose}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>
            </div>
          </div>
          {brief && !celebrate && !closingMessage ? <StatusBand items={items} onJump={jump} />
            : !brief && !error ? <div className="of-stats is-skel" aria-hidden="true"><i /><i /><i /><i /></div> : null}
        </div>

        {/* Le message d'un geste refusé (« Choisissez la météo ») s'efface dès que la personne agit à nouveau. */}
        <div className="of-body" ref={bodyRef} onPointerDown={() => { if (error && brief) setError(""); }}>
          {celebrate ? (
            <CelebrationTicket brief={brief} row={row} num={num} rated={rated} onClose={leave} onRate={null} />
          ) : closingMessage ? (
            <Motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3, ease: EASE }}
              style={{ padding: 28, textAlign: "center", color: GREEN, fontSize: 15, fontWeight: 500 }}>{closingMessage}</Motion.div>
          ) : !brief && !error ? (
            // Squelette à la taille du dossier : rien ne saute quand la situation arrive.
            <div className="of-skel" role="status" aria-label="Chargement de la situation du client"><i className="is-main" /><i className="is-side" /></div>
          ) : error && !brief ? (
            <div role="alert" style={{ padding: 20, color: RED, fontSize: 13 }}>{error}</div>
          ) : (
            <Motion.div className="of-track-wrap" initial={false} animate={heights[view] ? { height: heights[view] } : undefined} transition={{ duration: 0.46, ease: EASE }}>
              <Motion.div className="of-track" initial={false} animate={{ x: view === "dossier" ? "0%" : "-50%" }} transition={{ duration: 0.52, ease: EASE }}>
                {/* Dossier */}
                <Motion.div ref={paneRefs.dossier} className={`of-pane${entering === "dossier" ? " is-enter" : ""}`} style={{ "--of-dir": travel }} inert={view !== "dossier"}
                  initial={false} animate={view === "dossier" ? { opacity: 1, filter: "blur(0px)" } : { opacity: 0, filter: "blur(6px)" }} transition={{ duration: 0.4, ease: EASE }}>
                  <div className="of-dossier">
                    <div className="of-main">
                      {done && (
                        <section {...block(0, " of-done")}>
                          <div className="of-done-k">Onboarding réalisé{completedDate ? ` le ${fmtDate(completedDate)}` : ""}</div>
                          <BoardOnboardingDateCorrection numero={num} initialDate={completedDate} completed onSaved={(date) => { setCompletedDate(date); onChanged?.(); }} />
                        </section>
                      )}
                      <section {...block(0)}>
                        <h4 className="of-sec-title">Rendez-vous</h4>
                        <RdvTimeline brief={brief} onReschedule={onReschedule} onCancel={onCancel} canEdit={canEdit} flashKey={flash} onbRef={refs.onb} />
                      </section>
                      {pending && (
                        <section ref={refs.contracts} {...block(2, flash === "contracts" ? " is-flash" : "")}>
                          <h4 className="of-sec-title">À signer</h4>
                          {ownerStatus && ownerStatus !== "done" && (
                            <div className="of-flag">
                              <span className="of-flag-ic"><svg {...ICON} width="16" height="16">{DOC_ICON}</svg></span>
                              <div className="of-flag-tx"><span>Contrat Owner<Tag tone={AMBER}>{OPTILEX_LABELS[ownerStatus]?.[0].split(",")[0] || "Non signé"}</Tag></span></div>
                            </div>
                          )}
                          {CONVENTION_PENDING.includes(brief.contracts?.optilex_status) && <ConventionFlag brief={brief} num={num} />}
                        </section>
                      )}
                    </div>
                    <aside className="of-side">
                      <section ref={refs.pay} {...block(1, flash === "pay" ? " is-flash" : "")}>
                        <div className="of-sec-head">
                          <h4 className="of-sec-title">Finance</h4>
                          {brief.finance?.etat_finance && <span className="of-when">{brief.finance.etat_finance}</span>}
                        </div>
                        <FinanceBlock brief={brief} />
                      </section>
                      <section {...block(2)}>
                        <h4 className="of-sec-title">Contact</h4>
                        <ContactBlock row={row} num={num} patch={patch} canEdit={canEdit} />
                        {/* Case cochée par le sales à la déclaration (dev 13/11/2026). */}
                        {brief.client.client_complique && <p className="ofd-note is-warn" style={{ marginTop: 10 }}><b>Client compliqué</b>, signalé par le commercial. Son lancement fiscal se fait avec le responsable du pôle fiscal.</p>}
                      </section>
                      {lastNote && (
                        <section {...block(3)}>
                          <h4 className="of-sec-title">Dernière note</h4>
                          <LastNote note={lastNote} />
                        </section>
                      )}
                    </aside>
                  </div>
                </Motion.div>
                {/* Clôture */}
                <Motion.div ref={paneRefs.cloture} className={`of-pane${entering === "cloture" ? " is-enter" : ""}`} style={{ "--of-dir": travel }} inert={view !== "cloture"}
                  initial={false} animate={view === "cloture" ? { opacity: 1, filter: "blur(0px)" } : { opacity: 0, filter: "blur(6px)" }} transition={{ duration: 0.4, ease: EASE }}>
                  {!done && (
                    <ClotureView brief={brief} num={num} rated={rated} busy={busy} outcome={outcome} setOutcome={setOutcome} note={note} setNote={setNote}
                      weatherDue={weatherDue} weatherRef={weatherRef} onRated={(d) => { setRated(d); setUnsavedClose(false); onChanged?.(); }}
                      completedDate={completedDate} noShow={noShow} canEdit={canEdit} />
                  )}
                </Motion.div>
              </Motion.div>
            </Motion.div>
          )}
        </div>

        {ready && unsavedClose && (
          <div role="alert" className="of-unsaved">
            <div><strong>Météo choisie mais pas enregistrée.</strong> Elle sera perdue si vous fermez.</div>
            <Button small onClick={leave}>Fermer sans enregistrer</Button>
          </div>
        )}
        {ready && (
          <div className="of-foot">
            <button type="button" className="of-back" style={{ visibility: view === "cloture" ? "visible" : "hidden" }} disabled={view !== "cloture" || !!busy}
              onClick={() => goView("dossier")}><svg {...ARROW}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>Dossier</button>
            <div className="of-foot-end">
              <AnimatePresence mode="popLayout" initial={false}>
                {error && <Motion.span key={error} role="alert" className="of-foot-err" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22, ease: EASE }}>{error}</Motion.span>}
              </AnimatePresence>
              <Button primary disabled={!!busy || foot.off} onClick={foot.run}><span className="of-next">{foot.label}</span></Button>
            </div>
          </div>
        )}
      </Motion.div>
      {celebrate && <ConfettiBurst />}
    </div>
    </MotionConfig>,
    document.body
  );
}
