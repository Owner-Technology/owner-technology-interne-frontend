// src/pages/WorkHours.jsx
//
// Heures de travail (menu Humain). Accès : admin, ceo, hr.
// Source : agendas Google de l'équipe, servis depuis un snapshot en base
// rafraîchi par cron toutes les 15 min ; calcul backend : semaine de 7 JOURS
// (le week-end compte dans le réalisé), vacances déclarées neutralisées,
// événements non-travail exclus, chevauchements fusionnés.
//
// Nouvelle page (2026-09-04, brief dev) : « moyenne d'heures par jour et par
// semaine, en haut, par pôle et par personne ; cocher des gens fait un total
// ET une moyenne équipe ; l'attendu part d'une base de 40 h et s'adapte aux
// absences, mi-temps, vacances ; filtrer, trier, cocher en masse par domaine ;
// et un vrai changement de front, une meilleure page. »
//
// Structure :
//   ┌ en-tête : titre + période (Semaine | Mois, ‹ ›, Aujourd'hui) ────────┐
//   │ RAIL (gauche)                    │ CLASSEMENT (droite)                │
//   │  · Équipe cochée : réalisé,      │  · tri par colonne                 │
//   │    attendu + barre, moy/j, moy/s │  · une ligne par personne :        │
//   │  · Un pôle par ligne : case de   │    cellules (jours ou semaines),   │
//   │    coche en masse, icône, total, │    moy/j, moy/sem, attendu (jours  │
//   │    attendu + barre, moy/j, moy/s │    travaillés au crayon), total    │
//   │    — cliquer le nom filtre.      │    + barre, évolution              │
//   └──────────────────────────────────┴────────────────────────────────────┘
// La logique (agrégation, attendu, moyennes) vit dans utils/workHoursPeriod.js,
// testée. Rien ne s'anime hors une entrée de page ; l'écran reste pendant les
// chargements.
//
// Planning daté (2026-11-05) : le crayon de la colonne « Attendu » ouvre l'arrivée
// de la personne et son rythme à chaque date d'effet (ScheduleEditor, PUT
// /api/v1/hr/work-hours/schedule). Un jour compte dans l'attendu seulement après
// l'arrivée et au rythme en vigueur ce jour-là ; le réalisé n'est jamais touché.
// Tant que le serveur ne sert pas working_days_history, l'ancien éditeur des jours
// reste proposé.

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import apiClient from "../services/apiClient";
import SharedNavbar from "../components/SharedNavbar";
import {
  PencilIcon, ChevronLeftIcon, ChevronRightIcon,
  DevsIcon, SalesIcon, SettersIcon, FinanceIcon, MarketingIcon, DirectionIcon,
  RhIcon, ClientSuccessIcon, OtherIcon,
} from "../components/icons/PoleIcons.jsx";
import {
  DAY_LABELS, MONTHS_FR, DEFAULT_WORKING_DAYS,
  mondayOf, iso, addDays, fmtDay, monthKey, fmtH, statusFor, buildPeriod, aggregate, mondaysCovering,
  draftFromRow, validateDraft,
} from "../utils/workHoursPeriod.js";
import "./workHours.css";

// Couleurs : des variables CSS de workHours.css (clair / sombre), jamais de teinte codée ici.
const NAVY = "var(--wh-ink)";
const GREEN = "var(--wh-good-fill)";
const VIOLET = "var(--wh-near)";
const BORDER = "var(--wh-line)";
const MUTED = "var(--wh-muted)";
const FAINT = "var(--wh-faint)";
const TEXT = "var(--wh-ink)";
const CARD = "var(--wh-card)";
const FONT = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif";
// Teinte d'une couleur à `pct` % (remplace l'ancien « couleur + canal alpha en hexadécimal »).
const sentence = (t) => { const x = String(t || "").toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };
const tint = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;
// Le statut vient de statusFor (utils) ; ses seuils ne changent pas, seule sa peau est celle de la page.
const toneOf = (st) => (st.label === "objectif atteint" ? "good" : st.label === "proche de l'objectif" ? "near" : st.label === "sous l'objectif" ? "low" : "none");
const STATUS_SKIN = {
  good: { color: "var(--wh-good)", fill: "var(--wh-good-fill)", bg: "var(--wh-good-bg)" },
  near: { color: "var(--wh-near)", fill: "var(--wh-near)", bg: "var(--wh-near-bg)" },
  low: { color: "var(--wh-low)", fill: "var(--wh-low-fill)", bg: "var(--wh-low-bg)" },
  none: { color: "var(--wh-muted)", fill: "var(--wh-faint)", bg: "var(--wh-line-soft)" },
};
const skinOf = (st) => ({ ...st, ...STATUS_SKIN[toneOf(st)] });
const HERO_TONE = { good: "#7dd3a0", near: "#c4b5fd", low: "#fca5a5", none: "#fca5a5" };

const POLE_ICONS = {
  Devs: DevsIcon, Sales: SalesIcon, Setters: SettersIcon, Finance: FinanceIcon,
  Marketing: MarketingIcon, Direction: DirectionIcon, RH: RhIcon,
  "Client Success": ClientSuccessIcon, Autre: OtherIcon,
};
const poleIcon = (pole) => POLE_ICONS[pole] || OtherIcon;
// Une couleur par pôle (variables de workHours.css) : case, icône, avatar et pastille du classement.
const POLE_COLORS = {
  Devs: "var(--wh-p-devs)", Sales: "var(--wh-p-sales)", Setters: "var(--wh-p-setters)", Finance: "var(--wh-p-finance)",
  Marketing: "var(--wh-p-marketing)", Direction: "var(--wh-p-direction)", RH: "var(--wh-p-rh)", "Client Success": "var(--wh-p-cs)", Autre: "var(--wh-p-other)",
};
const poleColor = (pole) => POLE_COLORS[pole] || POLE_COLORS.Autre;
// Les agendas ne sont tenus que depuis mai 2026 : pas de période avant.
const FIRST_MONTH = { y: 2026, m: 4 };
const FIRST_WEEK = "2026-05-04";
const minsAgo = (ts) => Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000));
const DAY_SHORT = ["L", "M", "M", "J", "V", "S", "D"];

const SORTS = [
  { key: "total", label: "Total" },
  { key: "gap", label: "Écart" },
  { key: "avgDay", label: "Moy./jour" },
  { key: "name", label: "Nom" },
];

/* ───────────────────────────── Pièces ───────────────────────────── */

// Le mode sombre est porté par `body.dark-mode` (posé par la vue CEO ou par le menu) : on le suit, sans le poser.
function useBodyDark() {
  const read = () => typeof document !== "undefined" && document.body.classList.contains("dark-mode");
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const sync = () => setDark(read());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

function Avatar({ p, size = 34 }) {
  const [err, setErr] = useState(false);
  const pc = poleColor(p.pole);
  const initials = (p.name || p.email).split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");
  const base = { width: size, height: size, borderRadius: "50%", flexShrink: 0, boxSizing: "border-box", boxShadow: `0 0 0 2px var(--wh-card), 0 0 0 3.5px ${tint(pc, 33)}` };
  if (p.avatar_url && !err) {
    return <img src={p.avatar_url} alt="" onError={() => setErr(true)} style={{ ...base, objectFit: "cover", display: "block" }} />;
  }
  return (
    <span style={{ ...base, background: tint(pc, 10), color: pc, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: Math.round(size * 0.36), fontWeight: 700, letterSpacing: "0.02em" }}>
      {initials}
    </span>
  );
}

// Le détail qui n'a pas sa place à l'écran : une bulle, ouverte au clic (Échap ou clic ailleurs la ferme).
function InfoBubble({ label, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const escape = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  return (
    <span ref={ref} className="wh-info">
      <button type="button" className="wh-info-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>i</button>
      {open && <div className="wh-pop wh-info-pop" role="dialog" aria-label={label}>{children}</div>}
    </span>
  );
}

// Barre réalisé / attendu : une transition CSS, rien d'autre.
function Bar({ value, max, color, height = 6, track = "var(--wh-track)" }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <span style={{ display: "block", height, borderRadius: height, background: track, overflow: "hidden" }}>
      <span style={{ display: "block", height: "100%", width: `${pct}%`, borderRadius: height, background: color, transition: "width 0.45s cubic-bezier(0.16,1,0.3,1)" }} />
    </span>
  );
}

function Check({ on, partial = false, color = "var(--wh-good-fill)", size = 17 }) {
  const active = on || partial;
  return (
    <span style={{ width: size, height: size, borderRadius: 5, border: `1.5px solid ${active ? color : "var(--wh-faint)"}`, background: on ? color : "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 0.12s, border-color 0.12s" }}>
      {on && <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="var(--wh-card)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}
      {!on && partial && <span style={{ width: size * 0.45, height: 2, borderRadius: 1, background: color }} />}
    </span>
  );
}

// Éditeur des jours travaillés (RH) : sept cases, une par jour.
function WorkingDaysEditor({ initial, onSave, onCancel, saving }) {
  const [days, setDays] = useState(() => new Set(initial));
  const toggle = (d) => setDays((s) => { const n = new Set(s); if (n.has(d)) n.delete(d); else n.add(d); return n; });
  return (
    <div onClick={(e) => e.stopPropagation()}
      style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 20, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, boxShadow: "var(--wh-shadow-menu)", padding: "10px 12px", width: 236 }}>
      <div style={{ fontSize: 10.5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: MUTED, marginBottom: 8 }}>Jours travaillés</div>
      <div style={{ display: "flex", gap: 4, marginBottom: 10 }}>
        {DAY_SHORT.map((l, i) => {
          const d = i + 1;
          const on = days.has(d);
          return (
            <button key={d} type="button" onClick={() => toggle(d)} title={DAY_LABELS[i]}
              style={{ flex: 1, height: 28, borderRadius: 7, border: `1px solid ${on ? "var(--wh-accent)" : BORDER}`, background: on ? "var(--wh-accent)" : CARD, color: on ? "var(--wh-on-charcoal)" : i >= 5 ? FAINT : TEXT, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              {l}
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 11, color: MUTED, flex: 1 }}>{days.size} j × 8 h = {fmtH(days.size * 8)}/sem</span>
        <button type="button" onClick={onCancel} style={{ border: "none", background: "transparent", color: MUTED, fontSize: 11.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>Annuler</button>
        <button type="button" disabled={saving || days.size === 0} onClick={() => onSave([...days].sort())}
          style={{ border: "none", background: "var(--wh-accent)", color: "var(--wh-on-charcoal)", borderRadius: 9, padding: "5px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", opacity: days.size === 0 ? 0.5 : 1 }}>
          {saving ? "…" : "Enregistrer"}
        </button>
      </div>
    </div>
  );
}

// Sept cases, une par jour (rendu de l'éditeur ci-dessus, réutilisé par le planning daté).
function DayToggles({ days, onToggle, label }) {
  return (
    <div role="group" aria-label={label} style={{ display: "flex", gap: 4 }}>
      {DAY_SHORT.map((l, i) => {
        const d = i + 1;
        const on = days.includes(d);
        return (
          <button key={d} type="button" onClick={() => onToggle(d)} title={DAY_LABELS[i]} aria-pressed={on}
            style={{ flex: 1, height: 28, borderRadius: 7, border: `1px solid ${on ? "var(--wh-accent)" : BORDER}`, background: on ? "var(--wh-accent)" : CARD, color: on ? "var(--wh-on-charcoal)" : i >= 5 ? FAINT : TEXT, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

// Écran étroit : l'éditeur devient une feuille pleine largeur rendue dans le body (un popover ancré dans le tableau
// sortirait de l'écran, et un ancêtre animé empêche un « fixed » de se repérer sur la fenêtre).
function useNarrow(query = "(max-width: 640px)") {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setNarrow(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return narrow;
}

const EDITOR_LABEL = { fontSize: 10.5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: MUTED, marginBottom: 6 };
const EDITOR_DATE = { border: `1px solid ${BORDER}`, borderRadius: 9, colorScheme: "light dark", padding: "4px 7px", fontSize: 12, color: TEXT, fontFamily: "inherit", background: CARD, minWidth: 0, flex: 1 };
const EDITOR_LINK = { border: "none", background: "transparent", color: "var(--wh-link)", fontSize: 11.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", padding: 0 };

// Planning daté (RH) : date d'arrivée + rythme initial + changements, chacun avec sa date d'effet.
// Un brouillon local, validé puis envoyé d'un bloc ; rien n'est rétroactif : un rythme ne vaut qu'à partir de sa date.
function ScheduleEditor({ row, today, onSave, onCancel, saving, error }) {
  const [draft, setDraft] = useState(() => draftFromRow(row));
  const [problem, setProblem] = useState(null);
  const [seq, setSeq] = useState(0);
  const narrow = useNarrow();
  const dark = useBodyDark();
  const checked = validateDraft(draft);
  const dirty = JSON.stringify(checked.payload) !== JSON.stringify(validateDraft(draftFromRow(row)).payload);
  const edit = (fn) => { setProblem(null); setDraft(fn); };
  const setRowOf = (key, patch) => edit((d) => ({ ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const toggleDay = (key, day) => edit((d) => ({
    ...d,
    rows: d.rows.map((r) => (r.key !== key ? r : { ...r, days: r.days.includes(day) ? r.days.filter((x) => x !== day) : [...r.days, day].sort((a, b) => a - b) })),
  }));
  const addChange = () => {
    const taken = new Set(draft.rows.map((r) => r.from));
    let from = today;
    while (taken.has(from)) from = addDays(from, 1);
    const last = draft.rows[draft.rows.length - 1];
    edit((d) => ({ ...d, rows: [...d.rows, { key: `n${seq}`, from, days: [...last.days] }] }));
    setSeq((n) => n + 1);
  };
  const submit = () => {
    if (!checked.ok) { setProblem(checked.errors[0]); return; }
    onSave(checked.payload);
  };
  // Le rythme en vigueur aujourd'hui, et ceux à venir.
  const currentKey = draft.rows.reduce((best, r) => (r.from <= today && (best === null || r.from >= best.from) ? r : best), null)?.key;

  const place = narrow
    ? { position: "fixed", left: 12, right: 12, top: 72, zIndex: 1000, maxHeight: "calc(100vh - 96px)", overflowY: "auto" }
    : { position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 20, width: 340 };
  const panel = (
    <div role="dialog" aria-label="Arrivée et rythme de travail" onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}
      style={{ ...place, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, boxShadow: "var(--wh-shadow-menu)", padding: "10px 12px", textAlign: "left", fontFamily: FONT, color: TEXT }}>
      <div style={EDITOR_LABEL}>Arrivée</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <input type="date" aria-label="Date d'arrivée" value={draft.start} onChange={(e) => edit((d) => ({ ...d, start: e.target.value }))} style={EDITOR_DATE} />
        {draft.start && <button type="button" onClick={() => edit((d) => ({ ...d, start: "" }))} style={EDITOR_LINK}>Effacer</button>}
      </div>

      <div style={EDITOR_LABEL}>Rythme de travail</div>
      {draft.rows.map((r, i) => (
        <div key={r.key} style={{ marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5, minHeight: 26 }}>
            {i === 0 ? (
              <span style={{ fontSize: 11.5, fontWeight: 500, color: TEXT, flex: 1 }}>{draft.start ? "Dès l'arrivée" : "Rythme initial"}</span>
            ) : (
              <>
                <span style={{ fontSize: 11.5, fontWeight: 500, color: TEXT, whiteSpace: "nowrap" }}>À partir du</span>
                <input type="date" aria-label={`Date d'effet du changement ${i}`} value={r.from} onChange={(e) => setRowOf(r.key, { from: e.target.value })} style={EDITOR_DATE} />
              </>
            )}
            {r.key === currentKey && <span style={{ fontSize: 10, fontWeight: 600, color: "var(--wh-good)", whiteSpace: "nowrap" }}>en cours</span>}
            {r.from > today && <span style={{ fontSize: 10, fontWeight: 600, color: MUTED, whiteSpace: "nowrap" }}>à venir</span>}
            {i > 0 && (
              <button type="button" onClick={() => edit((d) => ({ ...d, rows: d.rows.filter((x) => x.key !== r.key) }))} title="Supprimer ce changement" aria-label={`Supprimer le changement ${i}`}
                style={{ border: "none", background: "transparent", color: MUTED, fontSize: 16, lineHeight: 1, cursor: "pointer", padding: "0 2px", fontFamily: "inherit" }}>×</button>
            )}
          </div>
          <DayToggles days={r.days} onToggle={(d) => toggleDay(r.key, d)} label={i === 0 ? "Jours du rythme initial" : `Jours du changement ${i}`} />
          <div style={{ fontSize: 10.5, color: MUTED, marginTop: 3 }}>{r.days.length} j/sem</div>
        </div>
      ))}
      <button type="button" onClick={addChange} style={EDITOR_LINK}>+ Ajouter un changement</button>

      {(problem || error) && (
        <div role="alert" style={{ marginTop: 8, padding: "6px 9px", borderRadius: 8, background: "var(--wh-danger-bg)", color: "var(--wh-danger)", fontSize: 11.5 }}>{problem || error}</div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 6, marginTop: 10 }}>
        <button type="button" onClick={onCancel} style={{ border: "none", background: "transparent", color: MUTED, fontSize: 11.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>Annuler</button>
        <button type="button" disabled={saving || !dirty} onClick={submit}
          style={{ border: "none", background: "var(--wh-accent)", color: "var(--wh-on-charcoal)", borderRadius: 9, padding: "5px 10px", fontSize: 11.5, fontWeight: 600, cursor: saving || !dirty ? "default" : "pointer", fontFamily: "inherit", opacity: !dirty ? 0.5 : 1 }}>
          {saving ? "…" : "Enregistrer"}
        </button>
      </div>
    </div>
  );
  // Rendu sous <body> : il faut y reposer la portée des couleurs (`.wh-root`) et le mode sombre.
  return narrow ? createPortal(<div className={`wh-root${dark ? " is-dark" : ""}`} style={{ background: "transparent" }}>{panel}</div>, document.body) : panel;
}

// Détail d'un attendu qui n'est pas « le même rythme tout le mois » : une ligne par période (arrivée, changements).
function segmentLines(r) {
  return (r.segments || []).map((g) => {
    const range = g.from === g.to ? fmtDay(g.from) : `${fmtDay(g.from)} – ${fmtDay(g.to)}`;
    if (!g.employed) return `${range} : avant l'arrivée, rien d'attendu`;
    return `${range} : ${g.days.length} j/sem (${g.days.map((d) => DAY_LABELS[d - 1]).join(", ")}) → ${g.available.toLocaleString("fr-FR")} j · ${fmtH(g.perDay * g.available)}`;
  });
}

/* ──────────────────────────────── Page ─────────────────────────────────── */

export default function WorkHours({ embed = false }) {
  const navigate = useNavigate();
  const dark = useBodyDark();
  const user = apiClient.getUser();
  useEffect(() => {
    if (!user || !["admin", "ceo", "hr"].includes(user.role)) navigate("/");
  }, [user, navigate]);

  // Période : Semaine (lundi ISO) ou Mois (année, mois 0-11).
  const [mode, setMode] = useState("week");
  const [week, setWeek] = useState(() => iso(mondayOf(new Date())));
  const [month, setMonth] = useState(() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; });

  const [period, setPeriod] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [unchecked, setUnchecked] = useState(() => new Set());
  const [poleFilter, setPoleFilter] = useState(null);
  const [sortBy, setSortBy] = useState("total");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState(null);

  // Chargement : l'écran reste tel quel pendant qu'on va chercher la période.
  useEffect(() => {
    let alive = true;
    setRefreshing(true);
    setError(null);
    const get = (w) => apiClient.get(`/api/v1/hr/work-hours?week=${w}`);
    const job = mode === "week"
      ? Promise.all([get(week), get(addDays(week, -7)).catch(() => null)])
        .then(([w, prev]) => buildPeriod({ mode: "week", weeks: [w], prevWeek: prev }))
      : Promise.all(mondaysCovering(month.y, month.m).map(get))
        .then((weeks) => buildPeriod({ mode: "month", weeks, y: month.y, m: month.m }));
    job
      .then((p) => { if (alive) setPeriod(p); })
      .catch((e) => { if (alive) setError(e?.data?.detail || e?.message || "Erreur de chargement"); })
      .finally(() => { if (alive) { setLoading(false); setRefreshing(false); } });
    return () => { alive = false; };
  }, [mode, week, month.y, month.m, reloadTick]);

  const today = iso(new Date());
  const isCurrent = mode === "week" ? week === iso(mondayOf(new Date())) : monthKey(month.y, month.m) === today.slice(0, 7);
  const canGoBack = mode === "week" ? week > FIRST_WEEK : monthKey(month.y, month.m) > monthKey(FIRST_MONTH.y, FIRST_MONTH.m);
  const shift = (dir) => {
    if (mode === "week") setWeek((w) => addDays(w, dir * 7));
    else setMonth(({ y, m }) => { const d = new Date(y, m + dir, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  };
  const goToday = () => { const n = new Date(); setWeek(iso(mondayOf(n))); setMonth({ y: n.getFullYear(), m: n.getMonth() }); };
  const periodLabel = mode === "week"
    ? (period?.cells?.length === 7 ? `${fmtDay(period.cells[0].day)} – ${fmtDay(period.cells[6].day)}` : `Semaine du ${fmtDay(week)}`)
    : `${MONTHS_FR[month.m][0].toUpperCase()}${MONTHS_FR[month.m].slice(1)} ${month.y}`;

  /* Lignes, classement, agrégats. */
  const rows = useMemo(() => (period?.rows || []).filter((r) => r.accessible), [period]);
  const checked = useMemo(() => rows.filter((r) => !unchecked.has(r.email)), [rows, unchecked]);
  const team = useMemo(() => aggregate(checked), [checked]);
  const teamStatus = statusFor(team.total, team.expectedNow);

  const rankByEmail = useMemo(() => {
    const m = {};
    [...rows].sort((a, b) => b.total - a.total).forEach((r, i) => { m[r.email] = i; });
    return m;
  }, [rows]);

  const visible = useMemo(() => {
    const arr = poleFilter ? rows.filter((r) => r.pole === poleFilter) : [...rows];
    if (sortBy === "avgDay") arr.sort((a, b) => (b.avgDay ?? -1) - (a.avgDay ?? -1));
    else if (sortBy === "gap") arr.sort((a, b) => (b.total - b.expectedNow) - (a.total - a.expectedNow));
    else if (sortBy === "name") arr.sort((a, b) => a.name.localeCompare(b.name, "fr"));
    else arr.sort((a, b) => b.total - a.total);
    return arr;
  }, [rows, poleFilter, sortBy]);

  // Un pôle par ligne du rail, toujours présent, dans un ordre stable.
  const poles = useMemo(() => {
    const m = new Map();
    for (const r of rows) {
      const cur = m.get(r.pole) || { pole: r.pole, members: [], on: [] };
      cur.members.push(r);
      if (!unchecked.has(r.email)) cur.on.push(r);
      m.set(r.pole, cur);
    }
    return [...m.values()]
      .map((v) => ({ ...v, agg: aggregate(v.on) }))
      .sort((a, b) => b.members.length - a.members.length || a.pole.localeCompare(b.pole));
  }, [rows, unchecked]);

  const toggle = (email) => setUnchecked((prev) => {
    const next = new Set(prev);
    if (next.has(email)) next.delete(email); else next.add(email);
    return next;
  });
  const togglePole = (pole) => setUnchecked((prev) => {
    const members = rows.filter((r) => r.pole === pole).map((r) => r.email);
    const allOn = members.every((e) => !prev.has(e));
    const next = new Set(prev);
    members.forEach((e) => { if (allOn) next.add(e); else next.delete(e); });
    return next;
  });
  const toggleAll = () => setUnchecked((prev) => (prev.size ? new Set() : new Set(rows.map((r) => r.email))));

  const saveWorkingDays = async (email, days) => {
    setSaving(true);
    setEditError(null);
    try {
      await apiClient.put("/api/v1/hr/work-hours/working-days", { email, days });
      setEditing(null);
      setReloadTick((t) => t + 1);
    } catch (e) {
      setEditError(e?.data?.detail || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  // Planning daté : le serveur remplace l'arrivée et l'historique d'un bloc, puis on relit la période.
  const saveSchedule = async (email, payload) => {
    setSaving(true);
    setEditError(null);
    try {
      await apiClient.put("/api/v1/hr/work-hours/schedule", { email, ...payload });
      setEditing(null);
      setReloadTick((t) => t + 1);
    } catch (e) {
      setEditError(e?.data?.detail || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };
  const editingSchedule = !!rows.find((r) => r.email === editing)?.scheduleSupported;

  const cells = period?.cells || [];
  // Tout tient dans la largeur, sans défilement : colonnes de chiffres
  // compactes, la place restante va à la personne (retour dev 2026-09-04).
  const cellsWidth = mode === "week" ? 258 : Math.max(180, cells.length * 46);
  const GRID = `26px minmax(170px, 1.6fr) ${cellsWidth}px 62px 62px 70px 100px`;
  
  return (
    <div className={`wh-root${dark ? " is-dark" : ""}`} style={{ fontFamily: FONT, minHeight: embed ? "auto" : "100vh", ...(embed ? { background: "transparent" } : {}), color: TEXT }}>
      {!embed && <SharedNavbar />}

      <div className="wh-page" style={{ maxWidth: 1400, margin: "0 auto" }}>

        {/* ── En-tête ── */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 32 }}>
          <div>
            <h1 className="wh-title" title="Agendas Google, semaine de 7 jours · attendu = jours travaillés × 8 h, absences déduites">Heures de travail</h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {period && isCurrent && mode === "week" && period.refreshedAt && (
              <span className="wh-chip is-live" title={`Dernier relevé : ${new Date(period.refreshedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`}>
                {minsAgo(period.refreshedAt) === 0 ? "À l'instant" : `Relevé il y a ${minsAgo(period.refreshedAt)} min`}
              </span>
            )}
            {period?.closed && (
              <span className="wh-chip">
                {mode === "week" ? "Semaine figée" : "Mois clos"}
              </span>
            )}
            {refreshing && !loading && (
              <span className="wh-chip">chargement…</span>
            )}
            <span className="wh-seg" role="group" aria-label="Période">
              {[["week", "Semaine"], ["month", "Mois"]].map(([k, l]) => (
                <button key={k} type="button" className="wh-seg-btn" aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>
              ))}
            </span>
            <span className="wh-nav">
              <button type="button" onClick={() => shift(-1)} disabled={!canGoBack} className="wh-nav-btn" title="Période précédente" aria-label="Période précédente">
                <ChevronLeftIcon size={16} />
              </button>
              <span className="wh-nav-label" aria-live="polite">{periodLabel}</span>
              <button type="button" onClick={() => shift(1)} disabled={isCurrent} className="wh-nav-btn" title="Période suivante" aria-label="Période suivante">
                <ChevronRightIcon size={16} />
              </button>
            </span>
            {!isCurrent && (
              <button type="button" onClick={goToday} className="wh-btn">Aujourd'hui</button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="wh-layout">
            <div className="wh-skel" aria-busy="true" style={{ height: 420 }} />
            <div className="wh-skel" aria-busy="true" style={{ height: 420 }} />
          </div>
        ) : error && !period ? (
          <div className="wh-card" role="alert" style={{ padding: 48, textAlign: "center", color: "var(--wh-danger)", fontSize: 13.5 }}>{error}</div>
        ) : (
          <div className="wh-layout" style={{ opacity: refreshing ? 0.7 : 1, transition: "opacity 0.2s ease" }}>

            {/* ══ RAIL : équipe cochée + pôles ══ */}
            <aside style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              <div className="wh-card wh-team">
                <button type="button" className="wh-team-head" onClick={toggleAll} title={unchecked.size ? "Tout cocher" : "Tout décocher"}>
                  <Check on={unchecked.size === 0} partial={unchecked.size > 0 && checked.length > 0} color={HERO_TONE.good} />
                  <span className="wh-card-title">Équipe</span>
                  <span className="wh-count">{checked.length}/{rows.length}</span>
                </button>
                <div className="wh-hero">
                  <span className="wh-big">{fmtH(team.total)}</span>
                  <span className={`wh-delta is-${toneOf(teamStatus)}`} title={teamStatus.label}>
                    {team.total - team.expectedNow >= 0 ? "+" : ""}{fmtH(team.total - team.expectedNow)}
                  </span>
                </div>
                <div style={{ marginTop: 18 }}><Bar value={team.total} max={team.expectedNow} color={HERO_TONE[toneOf(teamStatus)]} track="rgba(255,255,255,0.14)" height={6} /></div>
                <dl className="wh-facts">
                  <div title={!period?.closed ? `${fmtH(team.expectedNow)} attendues à ce stade` : undefined}><dt>Attendu</dt><dd>{fmtH(team.expected)}</dd></div>
                  <div><dt>Par jour</dt><dd>{team.avgDay != null ? fmtH(team.avgDay) : "—"}</dd></div>
                  <div><dt>Par semaine</dt><dd>{team.avgWeek != null ? fmtH(team.avgWeek) : "—"}</dd></div>
                </dl>
              </div>

              <div className="wh-card wh-poles">
                <div className="wh-card-head">
                  <span className="wh-card-title">Pôles</span>
                  {poleFilter && <button type="button" className="wh-link" onClick={() => setPoleFilter(null)}>Tout afficher</button>}
                </div>
                {poles.map((v) => {
                  const Icon = poleIcon(v.pole);
                  const st = skinOf(statusFor(v.agg.total, v.agg.expectedNow));
                  const allOn = v.on.length === v.members.length;
                  const someOn = v.on.length > 0 && !allOn;
                  const filtered = poleFilter === v.pole;
                  const detail = [`attendu ${fmtH(v.agg.expected)}`, v.agg.avgDay != null ? `${fmtH(v.agg.avgDay)} par jour` : null, v.agg.avgWeek != null ? `${fmtH(v.agg.avgWeek)} par semaine` : null].filter(Boolean).join(" · ");
                  return (
                    <div key={v.pole} className="wh-pole" data-filtered={filtered} style={{ "--pc": poleColor(v.pole), opacity: v.on.length === 0 ? 0.55 : 1 }}>
                      <button type="button" className="wh-pole-check" onClick={() => togglePole(v.pole)} title={allOn ? `Décocher tout le pôle ${v.pole}` : `Cocher tout le pôle ${v.pole}`}>
                        <Check on={allOn} partial={someOn} color={poleColor(v.pole)} />
                      </button>
                      <span className="wh-ico"><Icon size={15} /></span>
                      <button type="button" className="wh-pole-main" onClick={() => setPoleFilter(filtered ? null : v.pole)} title={`${detail}\n${filtered ? "Afficher tout le monde" : `N'afficher que ${v.pole}`}`}>
                        <span className="wh-pole-line">
                          <span className="wh-pole-name">{v.pole}<small>{v.on.length}/{v.members.length}</small></span>
                          <span className="wh-pole-total" style={{ color: st.color }}>{fmtH(v.agg.total)}</span>
                        </span>
                        <Bar value={v.agg.total} max={v.agg.expectedNow} color={st.fill} height={5} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* ══ CLASSEMENT ══ */}
            <div className="wh-card wh-rank">
              <div className="wh-card-head">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <span className="wh-card-title">Classement{poleFilter ? ` · ${poleFilter}` : ""}</span>
                  <InfoBubble label="Lire le classement">
                    <p>Rang sur la période, tous pôles confondus.</p>
                    <p><b style={{ color: "var(--wh-good)" }}>Vert</b> : attendu atteint · <b style={{ color: "var(--wh-near)" }}>violet</b> : au moins 87,5 % · <b style={{ color: "var(--wh-low)" }}>rouge</b> : en dessous.</p>
                  </InfoBubble>
                </span>
                <span className="wh-seg is-small" role="group" aria-label="Trier par">
                  {SORTS.map((o) => (
                    <button key={o.key} type="button" className="wh-seg-btn" aria-pressed={sortBy === o.key} onClick={() => setSortBy(o.key)}>{o.label}</button>
                  ))}
                </span>
              </div>

              {editError && !editingSchedule && <div className="wh-alert" role="alert" style={{ marginBottom: 12 }}>{editError}</div>}

              <div className="wh-head" style={{ gridTemplateColumns: GRID }}>
                <span /><span>Personne</span>
                <span style={{ display: "grid", gridTemplateColumns: `repeat(${cells.length || 1}, 1fr)`, gap: 4 }}>
                  {cells.map((c) => (
                    <span key={c.key} title={mode === "month" ? `Semaine du ${fmtDay(c.key)}` : undefined} style={{ textAlign: "center", color: c.weekend ? "var(--wh-faint)" : undefined, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {sentence(c.label)}
                    </span>
                  ))}
                </span>
                <span className="is-num">Moy./jour</span><span className="is-num">Moy./sem</span><span className="is-num">Attendu</span><span className="is-num">Total</span>
              </div>

              {visible.length === 0 && <div className="wh-empty">Personne sur cette période.</div>}

              {visible.map((r) => {
                const off = unchecked.has(r.email);
                const rank = rankByEmail[r.email] ?? 0;
                const st = skinOf(statusFor(r.total, r.expectedNow));
                const isEditing = editing === r.email;
                const partTime = r.workingDays.length !== DEFAULT_WORKING_DAYS.length || r.workingDays.some((d) => d > 5);
                const denom = mode === "week" ? r.perDay * 1.3 : r.perDay * r.workingDays.length * 1.3;
                return (
                  <div key={r.email} className={`wh-row${rank === 0 ? " is-first" : ""}`} onClick={() => !isEditing && toggle(r.email)}
                    style={{ gridTemplateColumns: GRID, opacity: off ? 0.45 : 1 }}>
                    <Check on={!off} />

                    <span style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
                      <span className="wh-rank-n">{rank + 1}</span>
                      <Avatar p={r} size={36} />
                      <span style={{ minWidth: 0 }}>
                        <span className="wh-name">{r.name}</span>
                        <span className="wh-sub-line">
                          <span className="wh-pole-tag" style={{ "--pc": poleColor(r.pole) }}>{r.pole}</span>
                          {(partTime || r.rhythmChanged) && <span className="is-rhythm">{r.rhythmChanged ? r.rhythmLabel : `${r.workingDays.length} j/sem`}</span>}
                          {r.arrival && <span title="Rien n'est attendu avant cette date">{r.notArrived ? "arrive" : "arrivée"} le {fmtDay(r.arrival)}</span>}
                          {r.vacCount > 0 && <span className="is-abs">{r.vacCount.toLocaleString("fr-FR")} j. d'absence</span>}
                        </span>
                      </span>
                    </span>

                    <span style={{ display: "grid", gridTemplateColumns: `repeat(${cells.length || 1}, 1fr)`, gap: 4 }}>
                      {r.cells.map((c) => {
                        if (c.vacAll) {
                          return <span key={c.key} className="wh-cell is-abs" title={`${c.label} : absence validée, neutralisée`}>abs</span>;
                        }
                        const h = c.hours;
                        if (c.beforeStart && !(h > 0)) {
                          return <span key={c.key} className="wh-cell is-none" title={`${c.label} : avant l'arrivée${r.start ? ` (${fmtDay(r.start)})` : ""}, rien d'attendu`}>·</span>;
                        }
                        const tone = c.weekend ? VIOLET : GREEN;
                        const pct = (Math.min(Math.round((h / denom) * 46) + 10, 56) / 255) * 100;
                        const filled = !c.future && h > 0;
                        return (
                          <span key={c.key} className={`wh-cell${filled ? "" : " is-none"}${c.weekend ? " is-weekend" : ""}`}
                            title={c.future ? `${c.label} : à venir` : `${c.label} : ${fmtH(h)}${c.vac ? " · absence partielle déduite" : ""}`}
                            style={filled ? { background: tint(tone, pct * 1.2) } : undefined}>
                            {filled ? fmtH(h) : "·"}{c.absenceDays === 0.5 && <small>½ abs.</small>}
                          </span>
                        );
                      })}
                    </span>

                    <span className="wh-num is-num" style={r.avgDay == null ? { color: "var(--wh-faint)" } : undefined}>{r.avgDay != null ? fmtH(r.avgDay) : "·"}</span>
                    <span className="wh-num is-num" style={r.avgWeek == null ? { color: "var(--wh-faint)" } : undefined}>{r.avgWeek != null ? fmtH(r.avgWeek) : "·"}</span>

                    {/* Attendu sur la période + jours travaillés (crayon) */}
                    <span style={{ textAlign: "right", position: "relative" }} onClick={(e) => e.stopPropagation()}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
                        <span className="wh-num" title={r.rhythmChanged || r.arrival
                          ? [`Attendu : ${fmtH(r.expectedFull)} · absences déduites${!period?.closed ? ` · ${fmtH(r.expectedNow)} à ce stade` : ""}`, ...segmentLines(r)].join("\n")
                          : `${r.workingDays.length} jour${r.workingDays.length > 1 ? "s" : ""} travaillé${r.workingDays.length > 1 ? "s" : ""} par semaine (${r.workingDays.map((d) => DAY_LABELS[d - 1]).join(", ")}) × ${fmtH(r.perDay)} · absences déduites${!period?.closed ? ` · ${fmtH(r.expectedNow)} à ce stade` : ""}`}>
                          {r.notArrived ? "—" : fmtH(r.expectedFull)}
                        </span>
                        <button type="button" className="wh-edit" title={r.scheduleSupported ? "Arrivée et rythme de travail" : "Jours travaillés par semaine (temps partiel…)"} aria-label={`Modifier le rythme de ${r.name}`}
                          onClick={() => { setEditError(null); setEditing(isEditing ? null : r.email); }}>
                          <PencilIcon size={12} />
                        </button>
                      </span>
                      {isEditing && (r.scheduleSupported ? (
                        <ScheduleEditor row={r} today={today} saving={saving} error={editError}
                          onSave={(payload) => saveSchedule(r.email, payload)} onCancel={() => setEditing(null)} />
                      ) : (
                        <WorkingDaysEditor initial={r.workingDays} saving={saving}
                          onSave={(days) => saveWorkingDays(r.email, days)} onCancel={() => setEditing(null)} />
                      ))}
                    </span>

                    <span style={{ textAlign: "right" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
                        {mode === "week" && r.delta != null && Math.abs(r.delta) >= 0.25 && (
                          <span className="wh-evo" title="vs la même portion de la semaine précédente" style={{ color: r.delta > 0 ? "var(--wh-good)" : "var(--wh-abs)" }}>
                            {r.delta > 0 ? "+" : "−"}{fmtH(Math.abs(r.delta))}
                          </span>
                        )}
                        <span className="wh-total" title={`${st.label} · attendu à ce stade ${fmtH(r.expectedNow)}`} style={{ color: st.color, background: st.bg }}>
                          {fmtH(r.total)}
                        </span>
                      </span>
                      <span style={{ display: "block", marginTop: 8 }}><Bar value={r.total} max={r.expectedNow} color={st.fill} height={4} /></span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
