// src/components/CommonVoicemailPool.jsx
//
// « Barrage répondeur commun » — les DEUX pools du chantier réactivité :
//   · Pool RÉACTIVITÉ : leads chauds jamais appelés (SLA raté). Premier arrivé,
//     premier servi : « Je le prends » suffit, puis 3 jours pour poser un RDV.
//   · Pool TRAITEMENT : leads à J+3 sans RDV + ancien pool 2 mois. VERROUILLÉ :
//     récupérable uniquement en positionnant un R1 (le barrage anti « je prends
//     d'abord, j'appelle après »). Compteur d'appels PARTAGÉ + date du dernier
//     appel pour éviter le gérant harcelé.
// Auto-alimenté via GET /tracking/pools (les props legacy leads/claimingId/
// onClaim sont acceptées mais ignorées : TrackingSheet reste intact).

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import apiClient from "../services/apiClient";
import { leadAvatar } from "../utils/leadAvatar";
import { poolBusinessDetails, sortByMyLastCall } from "../utils/commonPoolPresentation";
import { applyCall, elapsedLabel, firstName, holdLeft, mergeLive, waitLabel } from "./poolCommun/poolLive";
import PoolHistory from "./poolCommun/PoolHistory";
import { connectPoolLive } from "./poolCommun/poolSocket";
import Pager from "./shared/Pager";

const ORIGIN_TONE = { bg: "rgba(139,134,126,0.12)", text: "#8c867d" };

const fmtAge = (iso) => {
  if (!iso) return null;
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "à l'instant";
  const m = Math.floor(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 60) return `il y a ${d} j`;
  return `il y a ${Math.floor(d / 30)} mois`;
};
// Dernier appelant et temps écoulé (02/12/2026) : « Lamia · 12 s », à la seconde pendant une heure, puis l'âge habituel.
function CallStamp({ lead, C }) {
  const [now, setNow] = useState(Date.now());
  const live = elapsedLabel(lead.pool_last_call_at, now);
  useEffect(() => {
    if (!live) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [lead.pool_last_call_at, Boolean(live)]);
  if (!lead.pool_last_call_at) return null;
  const who = firstName(lead.pool_last_caller_name);
  return (
    <span style={{ color: live ? "#b42318" : C.muted, fontWeight: live ? 500 : 400, fontVariantNumeric: "tabular-nums" }}>
      · {who ? `${who} · ` : ""}{live || fmtAge(lead.pool_last_call_at)}
    </span>
  );
}
// Sursis du dernier appelant (08/12/2026) : à la place de « J'ai appelé », le temps qui reste avant que le lead quitte
// le pool. Même boîte que le bouton, rien ne bouge ; à zéro, la ligne part.
function HoldCountdown({ lead, onEnd }) {
  const [now, setNow] = useState(Date.now());
  const left = holdLeft(lead.hold_until, now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (left === 0) onEnd(lead.id); }, [left === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span title="Plus de 8 appels : vous seul voyez encore ce lead, jusqu'à la fin du compte à rebours"
      style={{ padding: "5px 9px", borderRadius: 7, border: "1px solid #f5cdc8", background: "#fdeeec", color: "#b42318",
        fontSize: 11, fontWeight: 500, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
      Sort dans {waitLabel(Date.parse(lead.hold_until), now)}
    </span>
  );
}

// Valeurs slugifiées selon le canal (« 3_-_5 », « entre_100_000_€… ») -> lisible.
const clean = (v) => (v ? String(v).replace(/_/g, " ").replace(/\s+/g, " ").trim() : null);
const fmtDate = (v) => { const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : null; };
// Créneaux RDV en 24h, bornés aux heures d'appel (9h-19h, heure de Paris) :
// évite le sélecteur natif AM/PM localisé et interdit un RDV hors ouverture.
const RDV_SLOTS = (() => {
  const a = [];
  for (let h = 9; h <= 19; h++) {
    a.push(`${String(h).padStart(2, "0")}:00`);
    if (h < 19) a.push(`${String(h).padStart(2, "0")}:30`);
  }
  return a;
})();

// ── Coordonnées « à copier » ────────────────────────────────────────────────
// Le numéro reste du texte hors bouton pour les extensions de téléphonie.
// Sa copie passe par l'icône dédiée ; l'email conserve sa puce cliquable.
const IC_PHONE = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);
const IC_MAIL = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" />
  </svg>
);
const IC_COPY = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);
const IC_CHECK = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

function CopyChip({ kind, value, C, darkMode }) {
  const [copied, setCopied] = useState(false);
  const [hover, setHover] = useState(false);
  if (!value) return null;
  const isPhone = kind === "phone";
  const copy = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = value; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* noop */ }
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  const accent = darkMode ? "#d6d6d6" : "#55514b"; // encre (style Owner, 11/11/2026 ; avant : bleu sarcelle)
  const bg = copied
    ? (darkMode ? "rgba(62,125,90,0.20)" : "#e2f6ea")
    : hover ? (darkMode ? "rgba(255,255,255,0.10)" : "#f1eee9")
            : (darkMode ? "rgba(255,255,255,0.05)" : "#f8f7f5");
  const border = copied ? "#3e7d5a" : hover ? accent : (darkMode ? "rgba(255,255,255,0.10)" : "#ede9e3");
  if (isPhone) {
    return (
      <span style={{
        display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 9px",
        borderRadius: 8, border: `1px solid ${border}`, background: bg,
        transition: "background 0.15s, border-color 0.15s",
      }}>
        <span aria-hidden="true" style={{ display: "flex", color: accent, flexShrink: 0 }}>{IC_PHONE}</span>
        {/* La copie ne remplace pas ce texte : une extension peut y injecter son bouton. */}
        <span key={value} style={{ fontSize: 12.5, fontWeight: 500, color: C.text, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
          {value}
        </span>
        <button
          type="button"
          onClick={copy}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          onFocus={() => setHover(true)}
          onBlur={() => setHover(false)}
          aria-label={copied ? "Numéro copié" : "Copier le numéro"}
          title={copied ? "Copié" : "Copier le numéro"}
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            padding: 2, margin: -2, border: "none", borderRadius: 3, background: "transparent",
            color: copied ? "#3e7d5a" : (hover ? accent : C.muted), cursor: "pointer",
          }}
        >
          {copied ? IC_CHECK : IC_COPY}
        </button>
      </span>
    );
  }
  return (
    <button
      onClick={copy}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={copied ? "Copié" : `Copier ${isPhone ? "le numéro" : "l'email"}`}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        padding: isPhone ? "4px 9px" : "4px 9px",
        borderRadius: 8, border: `1px solid ${border}`, background: bg,
        cursor: "pointer", fontFamily: "inherit", transition: "background 0.15s, border-color 0.15s",
        maxWidth: isPhone ? 160 : 190,
      }}
    >
      <span style={{ display: "flex", color: copied ? "#3e7d5a" : accent, flexShrink: 0 }}>
        {isPhone ? IC_PHONE : IC_MAIL}
      </span>
      <span style={{
        fontSize: isPhone ? 12.5 : 12, fontWeight: isPhone ? 700 : 600,
        color: copied ? "#3e7d5a" : C.text, whiteSpace: "nowrap",
        overflow: "hidden", textOverflow: "ellipsis", fontVariantNumeric: "tabular-nums",
      }}>
        {copied ? "Copié" : value}
      </span>
      <span style={{ display: "flex", color: copied ? "#3e7d5a" : (hover ? accent : C.muted), flexShrink: 0 }}>
        {copied ? IC_CHECK : IC_COPY}
      </span>
    </button>
  );
}

// Rangée de coordonnées cliquables, posée sous le nom. S'adapte aux proportions
// existantes (wrap), ne déforme rien autour.
function ContactRow({ lead, C, darkMode }) {
  if (!lead.phone && !lead.email) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8, paddingLeft: 18 }}>
      <CopyChip kind="phone" value={lead.phone} C={C} darkMode={darkMode} />
      <CopyChip kind="email" value={lead.email} C={C} darkMode={darkMode} />
    </div>
  );
}

// ── Chip « secteur » pastel ──────────────────────────────────────────────────
// Une teinte douce par origine, déterministe (même origine => même couleur).
// PALETTE PLACEHOLDER : à remplacer par les couleurs du dev (un seul endroit).
const TAG_PALETTES = [
  { bg: "#f2ecfd", dbg: "rgba(124,77,214,0.20)", fg: "#7c4dd6" },
  { bg: "#e9f0fe", dbg: "rgba(59,111,212,0.20)", fg: "#3b6fd4" },
  { bg: "#f0ede8", dbg: "rgba(44,156,143,0.20)", fg: "#2c9c8f" },
  { bg: "#fdf2e2", dbg: "rgba(191,122,30,0.20)", fg: "#bf7a1e" },
  { bg: "#fdeaf2", dbg: "rgba(219,39,119,0.20)", fg: "#db2777" },
  { bg: "#eaf6e9", dbg: "rgba(47,122,83,0.20)", fg: "#2f7a53" },
  { bg: "#f4f2ef", dbg: "rgba(139,134,126,0.20)", fg: "#807a71" },
];
function tagPalette(s) {
  let h = 0; const str = String(s || "");
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return TAG_PALETTES[h % TAG_PALETTES.length];
}
function OriginTag({ origin, darkMode }) {
  if (!origin) return null;
  const p = tagPalette(origin);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", padding: "3px 10px", borderRadius: 7, fontSize: 11.5, fontWeight: 500, whiteSpace: "nowrap", background: darkMode ? p.dbg : p.bg, color: p.fg }}>
      {origin}
    </span>
  );
}

// Avatar du lead : visage dessiné selon le genre déduit du prénom, stable par
// lead. Décoratif — ne porte aucune logique.
function LeadFace({ lead }) {
  return (
    <img src={leadAvatar(lead.full_name, lead.id, lead.origin, lead.campaign_name)} alt="" width={44} height={44}
      loading="lazy"
      style={{ width: 44, height: 44, borderRadius: 12, flexShrink: 0, display: "block", objectFit: "cover" }} />
  );
}

function LeadBusinessDetails({ lead, C }) {
  const { revenue, headcount } = poolBusinessDetails(lead);
  if (!revenue && !headcount) return null;
  return (
    <div style={{ display: "grid", gap: 3, marginTop: 5, fontSize: 11.5, lineHeight: 1.4, color: C.text, maxWidth: 300, overflowWrap: "anywhere" }}>
      {revenue && <strong style={{ fontWeight: 500 }}>CA : {revenue}</strong>}
      {headcount && <strong style={{ fontWeight: 500 }}>Salariés : {headcount}</strong>}
    </div>
  );
}

// Bouton « ne souhaite pas être rappelé » — corbeille discrète, rouge au survol.
function OptOutX({ lead, C, busy, onOptOut }) {
  const [h, setH] = useState(false);
  return (
    <button onClick={() => onOptOut(lead.id, lead.full_name)} disabled={busy}
      onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      title="Ne souhaite pas être rappelé : mettre ce lead à la corbeille (archivé, plus jamais rappelé)"
      style={{ width: 28, height: 28, borderRadius: 7, border: "none",
        background: h ? (C.muted && C.text ? "rgba(180,35,24,0.10)" : "transparent") : "transparent",
        color: h ? "#b42318" : C.muted, cursor: "pointer",
        display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        transition: "background 0.15s, color 0.15s" }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      </svg>
    </button>
  );
}

// Ligne d'infos qualifiantes (mêmes données que le lead détail).
function InfoLine({ lead, C }) {
  const bits = [
    clean(lead.headcount || lead.employee_range) ? `${clean(lead.headcount || lead.employee_range)} salariés` : null,
    clean(lead.revenue) ? `CA ${clean(lead.revenue)}` : null,
    clean(lead.sector) || null,
    lead.siren ? `SIREN ${lead.siren}` : null,
    fmtDate(lead.created_at) ? `entré le ${fmtDate(lead.created_at)}` : null,
  ].filter(Boolean);
  if (!bits.length) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 10px", marginTop: 6, paddingLeft: 18, fontSize: 11.5, color: C.muted }}>
      {bits.map((b, i) => (
        <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          {i > 0 && <span style={{ opacity: 0.4 }}>·</span>}{b}
        </span>
      ))}
    </div>
  );
}

// Compteur d'appels PARTAGÉ du pool (« appelé 5 fois, la dernière il y a 2 h »).
function PoolCallsBadge({ lead, C, darkMode }) {
  const n = lead.pool_calls || 0;
  if (!n) return <span style={{ fontSize: 11, color: C.muted, whiteSpace: "nowrap" }}>jamais appelé depuis le pool</span>;
  const hot = n >= 6;
  return (
    <span title="Appels passés par l'équipe depuis le pool" style={{
      fontSize: 11, fontWeight: 500, whiteSpace: "nowrap", padding: "2px 9px", borderRadius: 20,
      color: hot ? "#b42318" : "#b45309",
      background: hot ? (darkMode ? "rgba(180,35,24,0.16)" : "#fdecea") : (darkMode ? "rgba(180,83,9,0.16)" : "#fff3e3"),
    }}>
      {n} appel{n > 1 ? "s" : ""} pool{lead.pool_last_call_at ? ` · ${fmtAge(lead.pool_last_call_at)}` : ""}
    </span>
  );
}

// Mes propres appels sur ce lead : le compteur d'équipe ne dit pas si MOI je
// l'ai déjà eu au téléphone, ni quand. C'est ce qui manquait pour ne pas
// rappeler deux fois le même la même semaine.
function MyCallsBadge({ lead, C, darkMode }) {
  const n = lead.my_calls || 0;
  if (!n) return null;
  return (
    <span title="Vos appels à vous sur ce lead" style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      fontSize: 11, fontWeight: 500, whiteSpace: "nowrap", padding: "2px 9px", borderRadius: 20,
      color: darkMode ? "#93c5fd" : "#1d4ed8",
      background: darkMode ? "rgba(29,78,216,0.18)" : "#e8effd",
    }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 6L9 17l-5-5" />
      </svg>
      vous : {n} appel{n > 1 ? "s" : ""}{lead.my_last_call_at ? ` · ${fmtAge(lead.my_last_call_at)}` : ""}
    </span>
  );
}

// ── Fil de messages PARTAGÉ par lead ────────────────────────────────────────
// Enveloppe sur chaque carte : clic -> popup avec les messages laissés par les
// autres sales (promesse de RDV impossible à placer, « ne pas rappeler avant
// telle date »…) + zone d'ajout. Append-only : l'auteur vient du JWT côté
// backend, le contexte se transmet d'un sales à l'autre sans s'écraser.

function initialsOf(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

function EnvelopeButton({ lead, C, darkMode, onOpen }) {
  const [h, setH] = useState(false);
  const n = lead.pool_comments || 0;
  // Messages postés par d'AUTRES depuis mon dernier passage sur le fil :
  // l'enveloppe passe en ROUGE qui pulse pour que ça se voie de loin.
  const unseen = lead.pool_comments_unseen || 0;
  const accent = "#0891b2";
  const red = "#dc2626";
  const tone = unseen ? red : accent;
  return (
    <button onClick={() => onOpen(lead)}
      onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      title={unseen
        ? `${unseen} nouveau${unseen > 1 ? "x" : ""} message${unseen > 1 ? "s" : ""} sur ce lead — cliquer pour lire`
        : n ? `${n} message${n > 1 ? "s" : ""} laissé${n > 1 ? "s" : ""} sur ce lead — cliquer pour lire ou répondre`
        : "Laisser un message sur ce lead pour les autres sales"}
      style={{ position: "relative", width: 30, height: 28, borderRadius: 7, border: "none",
        background: h
          ? (unseen ? (darkMode ? "rgba(220,38,38,0.16)" : "#fdecec") : (darkMode ? "rgba(8,145,178,0.16)" : "#e6f6fa"))
          : "transparent",
        color: unseen ? red : (n ? accent : (h ? accent : C.muted)), cursor: "pointer",
        display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        transition: "background 0.15s, color 0.15s" }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" />
      </svg>
      {(unseen > 0 || n > 0) && (
        <span style={{ position: "absolute", top: -4, right: -4, minWidth: 15, height: 15, padding: "0 4px",
          borderRadius: 8, background: tone, color: "#fff", fontSize: 9.5, fontWeight: 500,
          display: "inline-flex", alignItems: "center", justifyContent: "center", lineHeight: 1,
          animation: unseen ? "cvpPulse 1.6s ease-in-out infinite" : "none",
          boxShadow: unseen ? "0 0 0 0 rgba(220,38,38,0.45)" : "none" }}>
          {(unseen || n) > 99 ? "99+" : (unseen || n)}
        </span>
      )}
    </button>
  );
}

// Popup du fil : messages du plus ancien au plus récent (lecture naturelle),
// saisie en bas, Cmd/Ctrl+Entrée pour publier, Échap ou clic dehors pour fermer.
function PoolCommentsModal({ lead, C, darkMode, onClose, onPosted }) {
  const [comments, setComments] = useState(null);   // null = chargement
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [loadErr, setLoadErr] = useState(false);
  const listRef = useRef(null);
  const accent = "#0891b2";

  useEffect(() => {
    let alive = true;
    apiClient.get(`/api/v1/tracking/pools/${lead.id}/comments`)
      .then((r) => { if (alive) setComments(r.comments || []); })
      .catch(() => { if (alive) { setComments([]); setLoadErr(true); } });
    return () => { alive = false; };
  }, [lead.id]);

  // Toujours montrer le dernier message : au chargement et après chaque ajout.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [comments]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    const body = draft.trim();
    if (!body || posting) return;
    setPosting(true);
    try {
      const created = await apiClient.post(`/api/v1/tracking/pools/${lead.id}/comments`, { body });
      setComments((prev) => [...(prev || []), created]);
      setDraft("");
      onPosted(lead.id, created.pool_comments);
    } catch {
      setLoadErr(true);
    } finally { setPosting(false); }
  };

  return createPortal(
    <>
      <style>{`@keyframes cvpModalIn{from{opacity:0;transform:translateY(10px) scale(0.97)}to{opacity:1;transform:none}}
        @keyframes cvpFadeIn{from{opacity:0}to{opacity:1}}
        @keyframes cvpMsgIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
        @keyframes cvpSpin{to{transform:rotate(360deg)}}`}</style>
      {/* Le centrage vient du conteneur flex, PAS d'un transform sur la boîte :
          la frame finale de cvpModalIn (transform:none) écraserait un
          translate(-50%,-50%) et décentrerait le popup. */}
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 10070, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(2px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: 16, animation: "cvpFadeIn 0.16s ease both" }}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{
        width: "min(480px, 100%)", maxHeight: "min(600px, calc(100vh - 48px))", display: "flex", flexDirection: "column",
        background: darkMode ? "#212121" : "#fff", border: `1px solid ${C.border}`, borderRadius: 16,
        boxShadow: "0 24px 64px rgba(0,0,0,0.35)", animation: "cvpModalIn 0.2s cubic-bezier(0.16,1,0.3,1) both", overflow: "hidden" }}>

        {/* En-tête : qui est ce lead */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 16px", borderBottom: `1px solid ${C.border}` }}>
          <LeadFace lead={lead} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 500, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {lead.full_name || lead.company_name || "Sans nom"}
            </div>
            <div style={{ fontSize: 11.5, color: C.muted }}>Messages de l'équipe sur ce lead</div>
          </div>
          <button onClick={onClose} title="Fermer (Échap)"
            style={{ width: 30, height: 30, borderRadius: 8, border: "none", background: "transparent", color: C.muted, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
            onMouseEnter={(e) => { e.currentTarget.style.background = darkMode ? "rgba(255,255,255,0.06)" : "#f6f4f2"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Fil */}
        <div ref={listRef} style={{ flex: 1, minHeight: 120, overflowY: "auto", padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
          {comments === null ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "28px 0" }}>
              <span style={{ width: 22, height: 22, borderRadius: "50%", border: `2.5px solid ${C.border}`, borderTopColor: accent, animation: "cvpSpin 0.7s linear infinite" }} />
            </div>
          ) : comments.length === 0 ? (
            <div style={{ textAlign: "center", color: C.muted, fontSize: 12.5, padding: "24px 12px", lineHeight: 1.5 }}>
              Aucun message pour l'instant.
            </div>
          ) : comments.map((c, i) => (
            <div key={c.id} style={{ display: "flex", gap: 9, animation: `cvpMsgIn 0.22s ease ${Math.min(i * 0.03, 0.3)}s both` }}>
              <span style={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0, background: darkMode ? "rgba(8,145,178,0.22)" : "#e6f6fa", color: accent, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 500 }}>
                {initialsOf(c.author_name || c.author_email)}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 7, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: C.text }}>{c.author_name || c.author_email || "—"}</span>
                  <span style={{ fontSize: 10.5, color: C.muted }}>{fmtAge(c.created_at)}</span>
                </div>
                <div style={{ fontSize: 13, color: C.text, lineHeight: 1.45, marginTop: 2, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{c.body}</div>
              </div>
            </div>
          ))}
          {loadErr && (
            <div style={{ fontSize: 11.5, color: "#b42318", textAlign: "center" }}>
              Un envoi ou un chargement a échoué. Vérifiez votre connexion et réessayez.
            </div>
          )}
        </div>

        {/* Saisie */}
        <div style={{ padding: "12px 16px 14px", borderTop: `1px solid ${C.border}`, background: darkMode ? "rgba(255,255,255,0.02)" : "#fcfbfa" }}>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} autoFocus
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
            placeholder="Votre message pour les autres sales…"
            style={{ width: "100%", resize: "vertical", padding: "9px 12px", borderRadius: 10, border: `1px solid ${C.border}`,
              background: darkMode ? "rgba(255,255,255,0.04)" : "#fff", color: C.text, fontSize: 13, fontFamily: "inherit",
              lineHeight: 1.45, outline: "none", boxSizing: "border-box" }} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
            <span style={{ fontSize: 10.5, color: C.muted }}>Cmd/Ctrl + Entrée pour publier</span>
            <button onClick={submit} disabled={!draft.trim() || posting}
              style={{ padding: "7px 16px", borderRadius: 8, border: "none", fontSize: 12.5, fontWeight: 500, fontFamily: "inherit",
                cursor: draft.trim() && !posting ? "pointer" : "default",
                background: draft.trim() ? accent : (darkMode ? "rgba(255,255,255,0.08)" : "#e8e4de"),
                color: draft.trim() ? "#fff" : C.muted, transition: "background 0.2s" }}>
              {posting ? "…" : "Publier"}
            </button>
          </div>
        </div>
      </div>
      </div>
    </>,
    document.body,
  );
}

const MINE_FILTERS = [
  {
    key: "all", label: "Tous",
    icon: <><path d="M3 6h18" /><path d="M3 12h18" /><path d="M3 18h18" /></>,
  },
  {
    key: "mine", label: "Appelés par moi",
    icon: <><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.7a2 2 0 0 1-.4 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.5 2.7.6a2 2 0 0 1 1.7 2z" /><path d="M17 3.5l1.6 1.6L22 1.8" /></>,
  },
  {
    key: "not_mine", label: "Jamais appelés par moi",
    icon: <><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.7a2 2 0 0 1-.4 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.5 2.7.6a2 2 0 0 1 1.7 2z" /><path d="M2 2l20 20" /></>,
  },
];

// Pool commun des commerciaux : le sales récupère le lead pour lui-même. Plus de mode setter depuis le
// 06/10/2026 (le pool commun est réservé aux commerciaux).
export default function CommonVoicemailPool({ leads = [], loading = false, claimingId = null, onClaim, canClaim = true, C, darkMode }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [busyId, setBusyId] = useState(null);      // claim en cours
  const [calledFlash, setCalledFlash] = useState({}); // feedback bouton « j'ai appelé »
  const [callingIds, setCallingIds] = useState({});   // « J'ai appelé » en cours d'envoi
  const callingRef = useRef(new Set());
  const [rdvFor, setRdvFor] = useState(null);      // lead_id du mini-formulaire RDV ouvert
  const [rdvDate, setRdvDate] = useState("");
  const [rdvKind, setRdvKind] = useState("r1"); // le sales choisit R1 ou R2 au claim
  const [claimedMsg, setClaimedMsg] = useState(null);
  const [commentsFor, setCommentsFor] = useState(null); // lead dont le fil de messages est ouvert
  const [q, setQ] = useState("");
  // « Demande à être rappelé » : une toutes les 5 minutes par personne (02/12/2026). Instant de la prochaine permise.
  const [callbackAt, setCallbackAt] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  // Un seul pool affiché à la fois : le sales choisit son mode de travail.
  const [pool, setPool] = useState("traitement");
  // Seul « Appelés par moi » trie par dernier appel personnel.
  const [mine, setMine] = useState("all");
  const [callOrder, setCallOrder] = useState("oldest");
  // Pagination : 100 leads par page, les plus récents d'abord (ordre serveur).
  // Toutes les pages découpent le MÊME instantané chargé en une fois : l'ordre
  // est partagé entre les pages. Le tri personnel précède le découpage.
  // Changer de pool, filtre, tri ou recherche ramène à la page 1.
  const PAGE_SIZE = 100;
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [pool, q, mine, callOrder]);
  const toPage = (n) => { setPage(n); window.scrollTo({ top: 0, behavior: "smooth" }); };
  useEffect(() => { if (pool !== "traitement") setMine("all"); }, [pool]);

  const fetchPools = async (search) => {
    try {
      const term = (search !== undefined ? search : q).trim();
      const d = await apiClient.get(`/api/v1/tracking/pools${term ? `?q=${encodeURIComponent(term)}` : ""}`);
      if (d && d.reactivite) {
        setData(d); setErr(null);
        setCallbackAt(Date.now() + (d.callback_wait_seconds || 0) * 1000);
      }
    } catch (e) { setErr("Impossible de charger les pools."); }
  };
  useEffect(() => {
    fetchPools("");
    const t = setInterval(() => fetchPools(), 60000);
    return () => clearInterval(t);
  }, []);
  // Lecture légère : appels de l'heure (compteur, dernier appelant) et leads sortis du pool.
  const readLive = async () => {
    try {
      const live = await apiClient.get("/api/v1/tracking/pools/live");
      setData((d) => mergeLive(d, live));
      setCallbackAt(Date.now() + (live.callback_wait_seconds || 0) * 1000);
    } catch { /* la liste complète repasse chaque minute */ }
  };
  const readers = useRef({});
  readers.current = { full: () => fetchPools(), light: readLive };
  // Direct (08/12/2026) : le relais signale chaque changement du pool, la page relit aussitôt (signaux regroupés, léger
  // décalage d'un poste à l'autre). Sans direct, relecture légère toutes les 10 s comme avant.
  const [live, setLive] = useState(false);
  useEffect(() => {
    let timer = null;
    let full = false;
    const stop = connectPoolLive({
      getTicket: () => apiClient.post("/api/v1/tracking/pools/live-ticket", {}),
      onLive: setLive,
      onChange: (change) => {
        full = full || change.full;
        if (timer) return;
        timer = setTimeout(() => {
          const read = full ? readers.current.full : readers.current.light;
          timer = null;
          full = false;
          read();
        }, 200 + Math.random() * 400);
      },
    });
    return () => { stop(); clearTimeout(timer); };
  }, []);
  useEffect(() => {
    if (live) return undefined;
    const t = setInterval(() => readers.current.light(), 10000);
    return () => clearInterval(t);
  }, [live]);
  // nowTick ne sert qu'à redessiner chaque seconde pendant le délai ; l'heure lue est toujours l'heure réelle.
  const callbackLocked = nowTick > 0 && callbackAt > Date.now();
  useEffect(() => {
    if (callbackAt <= Date.now()) return undefined;
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [callbackAt]);
  // La recherche interroge la base (un lead hors des premiers chargés doit
  // rester trouvable), avec un délai pour ne pas requêter à chaque frappe.
  useEffect(() => {
    const t = setTimeout(() => fetchPools(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  const reaAll = data?.reactivite || [];
  const trtAll = useMemo(() => {
    // Un sursis fini ne revient pas avec la relecture complète (horloge du poste en avance sur le serveur).
    const rows = (data?.traitement || []).filter((lead) => !lead.hold_until || holdLeft(lead.hold_until, Date.now()) > 0);
    if (mine === "mine") return sortByMyLastCall(rows.filter((lead) => (lead.my_calls || 0) > 0), callOrder);
    if (mine === "not_mine") return rows.filter((lead) => (lead.my_calls || 0) === 0);
    return rows;
  }, [data, mine, callOrder]);
  const activeAll = pool === "reactivite" ? reaAll : trtAll;
  const pages = Math.max(1, Math.ceil(activeAll.length / PAGE_SIZE));
  const cur = Math.min(page, pages);
  const pageSlice = (arr, isActive) =>
    isActive ? arr.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE) : arr.slice(0, PAGE_SIZE);
  const rea = pageSlice(reaAll, pool === "reactivite");
  const trt = pageSlice(trtAll, pool === "traitement");
  // Compteurs = totaux RÉELS du pool, pas le nombre de leads chargés.
  const totRea = data?.totals?.reactivite ?? reaAll.length;
  const totTrt = data?.totals?.traitement ?? trtAll.length;

  const claimRea = async (id) => {
    setBusyId(id);
    try {
      await apiClient.post(`/api/v1/tracking/pools/reactivite/${id}/claim`);
      setClaimedMsg("Lead récupéré — appelez-le maintenant, il est dans vos leads (3 jours pour poser un RDV).");
      fetchPools();
    } catch (e) {
      setClaimedMsg(e?.message?.includes("409") || e?.status === 409 ? "Trop tard — quelqu'un vient de le prendre." : "Récupération impossible.");
      fetchPools();
    } finally { setBusyId(null); setTimeout(() => setClaimedMsg(null), 5000); }
  };

  const claimTrt = async (id) => {
    if (!rdvDate) return;
    setBusyId(id);
    try {
      await apiClient.post(`/api/v1/tracking/pools/traitement/${id}/claim`, { r1_date: rdvDate, rdv_kind: rdvKind });
      setClaimedMsg(`Lead récupéré avec son RDV, il est dans vos ${rdvKind === "r2" ? "R2" : "R1"} placés.`);
      setRdvFor(null); setRdvDate("");
      fetchPools();
    } catch (e) {
      const detail = e?.detail || e?.message || "";
      setClaimedMsg(String(detail).includes("futur") ? "Le RDV doit être dans le futur." : "Trop tard — quelqu'un vient de le prendre.");
      fetchPools();
    } finally { setBusyId(null); setTimeout(() => setClaimedMsg(null), 5000); }
  };

  // Le prospect a demandé à ne plus être contacté : on le sort du pool et on
  // l'archive, pour qu'aucun autre sales ne le rappelle après son refus.
  const optOut = async (id, name) => {
    if (!window.confirm(`Retirer ${name || "ce lead"} du pool commun ?\n\nÀ utiliser quand la personne a dit qu'elle ne souhaite pas être rappelée : le lead est archivé et personne ne le rappellera.`)) return;
    setBusyId(id);
    try {
      await apiClient.post(`/api/v1/tracking/pools/${id}/opt-out`);
      setClaimedMsg("Lead retiré du pool et archivé — il ne sera plus rappelé.");
      fetchPools();
    } catch {
      setClaimedMsg("Retrait impossible — le lead n'est peut-être plus dans le pool.");
      fetchPools();
    } finally { setBusyId(null); setTimeout(() => setClaimedMsg(null), 5000); }
  };

  // « Demande à être rappelé » : le prospect a promis un rappel — le sales
  // récupère le lead SANS RDV, dans son onglet « À rappeler », pour 3 jours
  // (même fenêtre que la réactivité ; sans traitement, retour au pool).
  const claimCallback = async (id) => {
    setBusyId(id);
    try {
      await apiClient.post(`/api/v1/tracking/pools/traitement/${id}/claim-callback`);
      setClaimedMsg("Lead récupéré dans votre onglet « À rappeler » — vous avez 3 jours pour le traiter.");
      fetchPools();
    } catch (e) {
      setClaimedMsg(e?.status === 429 ? e.message : "Trop tard — ce lead vient d'être pris ou a quitté le pool.");
      fetchPools();
    } finally { setBusyId(null); setTimeout(() => setClaimedMsg(null), 5000); }
  };

  const markCalled = async (id) => {
    // Un clic par appel (audit du 03/12/2026) : un double clic ne compte pas deux appels.
    if (callingRef.current.has(id)) return;
    callingRef.current.add(id);
    setCallingIds((p) => ({ ...p, [id]: true }));
    try {
      const r = await apiClient.post(`/api/v1/tracking/pools/${id}/called`);
      if (r.held) {
        // Plus de 8 appels (08/12/2026) : le lead reste 15 min ici seulement, le temps de poser un RDV ou un rappel.
        setData((d) => applyCall(d, id, r));
        setClaimedMsg(`Plus de ${r.calls_max} appels : ce lead quitte le pool dans ${r.hold_minutes} min. D'ici là, vous seul le voyez.`);
        setTimeout(() => setClaimedMsg(null), 7000);
        return;
      }
      if (r.exited) {
        // Plus de 8 appels (02/12/2026) : le lead quitte le pool, il reviendra en Seconde chance chez les setters.
        setData((d) => mergeLive(d, { calls: [], exited: [id] }));
        setClaimedMsg(`Plus de ${r.calls_max} appels : ce lead sort du pool commun. Il reviendra dans ${r.return_months} mois en Seconde chance chez les setters.`);
        setTimeout(() => setClaimedMsg(null), 7000);
        fetchPools();
        return;
      }
      setCalledFlash((p) => ({ ...p, [id]: true }));
      setTimeout(() => setCalledFlash((p) => ({ ...p, [id]: false })), 1800);
      setData((d) => applyCall(d, id, r));
    } catch (e) {
      if (e?.status === 404) {
        // Déjà sorti ou pris par un collègue : la ligne disparaît, rien à recliquer.
        setData((d) => mergeLive(d, { calls: [], exited: [id] }));
        setClaimedMsg("Ce lead n'est plus dans le pool commun.");
        setTimeout(() => setClaimedMsg(null), 5000);
        fetchPools();
        return;
      }
      // Un clic perdu SANS feedback = un appel jamais compté et un sales qui
      // croit avoir noté (cas Voratovic/Gomis pendant le gel API du 02/09).
      // On le DIT, et on ne pose pas le flash « Noté ✓ ».
      setClaimedMsg("« J'ai appelé » n'a PAS été enregistré (connexion ou serveur) — recliquez dans un instant.");
      setTimeout(() => setClaimedMsg(null), 6000);
    } finally {
      callingRef.current.delete(id);
      setCallingIds((p) => ({ ...p, [id]: false }));
    }
  };

  // Fin du sursis sans geste : la ligne part, comme pour les autres depuis le 9e appel.
  const endHold = (id) => setData((d) => mergeLive(d, { calls: [], exited: [id] }));

  // Un message vient d'être publié : le badge de l'enveloppe suit sans refetch.
  const onCommentPosted = (leadId, newCount) => {
    setData((d) => !d ? d : {
      ...d,
      traitement: d.traitement.map((l) => l.id === leadId ? { ...l, pool_comments: newCount, pool_comments_unseen: 0 } : l),
      reactivite: d.reactivite.map((l) => l.id === leadId ? { ...l, pool_comments: newCount, pool_comments_unseen: 0 } : l),
    });
    setCommentsFor((c) => (c && c.id === leadId ? { ...c, pool_comments: newCount } : c));
  };

  // Ouvrir le fil = l'avoir lu : le backend marque le passage (GET), on éteint
  // le rouge tout de suite côté UI sans attendre le prochain polling.
  const openComments = (lead) => {
    setCommentsFor(lead);
    setData((d) => !d ? d : {
      ...d,
      traitement: d.traitement.map((l) => l.id === lead.id ? { ...l, pool_comments_unseen: 0 } : l),
      reactivite: d.reactivite.map((l) => l.id === lead.id ? { ...l, pool_comments_unseen: 0 } : l),
    });
  };

  const card = (extra = {}) => ({
    borderRadius: 14, border: `1px solid ${C.border}`,
    background: darkMode ? "rgba(255,255,255,0.03)" : "#fff", ...extra,
  });
  // Styles de tableau (partagés par les deux pools).
  const thS = { fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, textAlign: "left", padding: "8px 10px", borderBottom: `1px solid ${C.border}`, whiteSpace: "nowrap", background: darkMode ? "rgba(255,255,255,0.02)" : "#fdfdfc" };
  const tdS = { padding: "7px 10px", borderBottom: `1px solid ${darkMode ? "rgba(255,255,255,0.06)" : "#f7f5f2"}`, verticalAlign: "middle", fontSize: 12.5, color: C.text };
  // Variante « serrée » : la colonne se réduit à son contenu, tout se rapproche
  // du bord gauche, l'espace libre s'accumule en fin de ligne (demande dev).
  const thT = { ...thS };
  const tdT = { ...tdS, whiteSpace: "nowrap" };
  // Colonne Actions ÉPINGLÉE à droite : sur petit écran le tableau défile
  // horizontalement et la corbeille sortait de l'écran (retour dev 2026-09-03).
  // Fond opaque obligatoire (sinon le contenu défile visiblement dessous) +
  // ombre gauche pour marquer la séparation.
  const actionsBg = darkMode ? "#282828" : "#fff";
  const thActions = { ...thS, textAlign: "right", position: "sticky", right: 0, zIndex: 2, background: darkMode ? "rgba(38,38,38,1)" : "#fdfdfc", boxShadow: "-8px 0 8px -8px rgba(28,27,25,0.18)" };
  const tdActions = { ...tdS, whiteSpace: "nowrap", textAlign: "right", position: "sticky", right: 0, zIndex: 1, background: actionsBg, boxShadow: "-8px 0 8px -8px rgba(28,27,25,0.18)" };

  if (!data && !err) {
    return <div style={{ padding: 32, textAlign: "center", color: C.muted, fontSize: 13 }}>Chargement des pools…</div>;
  }
  if (err) {
    return <div style={{ padding: 32, textAlign: "center", color: "#b42318", fontSize: 13 }}>{err}</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <style>{`@keyframes cvpPulse{0%,100%{transform:scale(1);box-shadow:0 0 0 0 rgba(220,38,38,0.45)}50%{transform:scale(1.12);box-shadow:0 0 0 4px rgba(220,38,38,0)}}`}</style>
      {claimedMsg && (
        <div style={{ padding: "10px 16px", borderRadius: 10, background: darkMode ? "rgba(62,125,90,0.18)" : "#e7f0eb", color: "#3e7d5a", fontSize: 12.5, fontWeight: 500 }}>
          {claimedMsg}
        </div>
      )}
      {/* Switch entre les deux pools */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "inline-flex", gap: 4, padding: 4, borderRadius: 12, background: darkMode ? "rgba(255,255,255,0.05)" : "#f6f4f2" }}>
          {[
            { key: "reactivite", label: "Réactivité", n: totRea, color: "#ef4444" },
            { key: "traitement", label: "Traitement", n: totTrt, color: "#0891b2" },
            ...(data?.can_see_history ? [{ key: "historique", label: "Historique", n: null, color: "#8b867e" }] : []),
          ].map((p) => {
            const on = pool === p.key;
            return (
              <button key={p.key} type="button" onClick={() => setPool(p.key)}
                style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "8px 16px", borderRadius: 9, border: "none", cursor: "pointer", fontFamily: "inherit",
                  fontSize: 13, fontWeight: 500, transition: "background 0.15s, color 0.15s",
                  background: on ? (darkMode ? "rgba(255,255,255,0.10)" : "#fff") : "transparent",
                  color: on ? C.text : C.muted,
                  boxShadow: on ? "0 1px 3px rgba(28,27,25,0.10)" : "none" }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: on ? p.color : C.muted, opacity: on ? 1 : 0.5 }} />
                {p.label}
                {p.n !== null && <span style={{ fontSize: 11.5, fontWeight: 500, color: on ? p.color : C.muted }}>{p.n}</span>}
              </button>
            );
          })}
        </div>
        <div style={{ display: pool === "traitement" ? "inline-flex" : "none", gap: 4, padding: 4, borderRadius: 12, background: darkMode ? "rgba(255,255,255,0.05)" : "#f6f4f2" }}>
          {MINE_FILTERS.map((f) => {
            const on = mine === f.key;
            return (
              <button key={f.key} type="button" onClick={() => setMine(f.key)} title={f.label}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 13px", borderRadius: 9, border: "none", cursor: "pointer", fontFamily: "inherit",
                  fontSize: 12.5, fontWeight: 500, transition: "background 0.15s, color 0.15s",
                  background: on ? (darkMode ? "rgba(255,255,255,0.10)" : "#fff") : "transparent",
                  color: on ? C.text : C.muted,
                  boxShadow: on ? "0 1px 3px rgba(28,27,25,0.10)" : "none" }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {f.icon}
                </svg>
                {f.label}
              </button>
            );
          })}
        </div>
        {pool === "traitement" && mine === "mine" && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, color: C.muted }}>
            Mon dernier appel
            <select aria-label="Trier par mon dernier appel" value={callOrder} onChange={(e) => setCallOrder(e.target.value)}
              style={{ padding: "9px 11px", borderRadius: 9, border: `1px solid ${C.border}`, background: darkMode ? "#282828" : "#fff", color: C.text, fontSize: 12.5, fontFamily: "inherit" }}>
              <option value="oldest">Plus anciens d’abord</option>
              <option value="newest">Plus récents d’abord</option>
            </select>
          </label>
        )}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher (nom, société, téléphone)…"
          style={{ display: pool === "historique" ? "none" : undefined, flex: 1, minWidth: 240, maxWidth: 420, padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.border}`, background: darkMode ? "rgba(255,255,255,0.04)" : "#fff", color: C.text, fontSize: 13, fontFamily: "inherit", outline: "none" }} />
      </div>

      {/* ── POOL RÉACTIVITÉ ── */}
      <div style={{ display: pool === "reactivite" ? "block" : "none" }}>
        {rea.length === 0 ? (
          <div style={{ ...card({ padding: "14px 16px" }), color: C.muted, fontSize: 12.5 }}>
            Aucun lead en attente de premier appel — c'est bon signe.
          </div>
        ) : (
          <div style={{ ...card(), overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
                <thead><tr>
                  <th style={thS}>Lead</th>
                  <th style={thT}>Secteur</th>
                  <th style={thT}>Téléphone</th>
                  <th style={thT}>Email</th>
                  {canClaim && <th style={thActions} aria-label="Actions" />}
                </tr></thead>
                <tbody>
                  {rea.map((lead) => (
                    <tr key={lead.id} style={{ transition: "background 0.12s" }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = darkMode ? "rgba(255,255,255,0.03)" : "#faf9f7"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                      <td style={tdS}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <LeadFace lead={lead} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 500, color: C.text, whiteSpace: "nowrap" }}>{lead.full_name || lead.company_name || "Sans nom"}</div>
                            {lead.pool_entered_at && <div style={{ fontSize: 10.5, color: "#ef4444", fontWeight: 500 }}>arrivé {fmtAge(lead.pool_entered_at)}</div>}
                            {fmtDate(lead.created_at) && <div style={{ fontSize: 10.5, color: C.muted }}>entré le {fmtDate(lead.created_at)}</div>}
                            <LeadBusinessDetails lead={lead} C={C} />
                          </div>
                        </div>
                      </td>
                      <td style={tdT}><OriginTag origin={lead.origin} darkMode={darkMode} /></td>
                      <td style={tdT}><CopyChip kind="phone" value={lead.phone} C={C} darkMode={darkMode} /></td>
                      <td style={tdT}><CopyChip kind="email" value={lead.email} C={C} darkMode={darkMode} /></td>
                      {canClaim && (
                        <td style={tdActions}>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                            <button onClick={() => claimRea(lead.id)} disabled={busyId === lead.id}
                              style={{ padding: "5px 12px", borderRadius: 8, border: "none", background: busyId === lead.id ? C.muted : "#3e7d5a", color: "#fff", fontSize: 11.5, fontWeight: 500, cursor: busyId === lead.id ? "wait" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                              {busyId === lead.id ? "…" : "Je le prends"}
                            </button>
                            <EnvelopeButton lead={lead} C={C} darkMode={darkMode} onOpen={openComments} />
                            <OptOutX lead={lead} C={C} busy={busyId === lead.id} onOptOut={optOut} />
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {pool === "reactivite" && (
          <Pager page={cur} pages={pages} total={activeAll.length} onPage={toPage} C={C} darkMode={darkMode} />
        )}
      </div>

      {/* ── POOL TRAITEMENT ── */}
      <div style={{ display: pool === "traitement" ? "block" : "none" }}>
        {trt.length === 0 ? (
          <div style={{ ...card({ padding: "14px 16px" }), color: C.muted, fontSize: 12.5 }}>Pool vide.</div>
        ) : (
          <div style={{ ...card(), overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 780 }}>
                <thead><tr>
                  <th style={thS}>Lead</th>
                  <th style={thT}>Secteur</th>
                  <th style={thT}>Téléphone</th>
                  <th style={thT}>Email</th>
                  {canClaim && <th style={thActions} aria-label="Actions" />}
                </tr></thead>
                <tbody>
                  {trt.map((lead) => (
                    <Fragment key={lead.id}>
                      <tr style={{ transition: "background 0.12s" }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = darkMode ? "rgba(255,255,255,0.03)" : "#faf9f7"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                        <td style={tdS}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <LeadFace lead={lead} />
                          <div style={{ minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontWeight: 500, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 180 }}>{lead.full_name || lead.company_name || "Sans nom"}</span>
                            <span title="Appels passés par l'équipe depuis le pool"
                              style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, whiteSpace: "nowrap", flexShrink: 0,
                                color: (lead.pool_calls || 0) >= 6 ? "#b42318" : (lead.pool_calls || 0) > 0 ? "#b45309" : C.muted }}>
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
                              <b style={{ fontWeight: 500 }}>{lead.pool_calls || 0}</b>
                              <CallStamp lead={lead} C={C} />
                            </span>
                          </div>
                          <div style={{ fontSize: 10.5, color: C.muted }}>
                            {lead.company_name && lead.full_name && <div>{lead.company_name}</div>}
                            {fmtDate(lead.created_at) && <div>entré le {fmtDate(lead.created_at)}</div>}
                          </div>
                          <LeadBusinessDetails lead={lead} C={C} />
                          {mine === "mine" && <div style={{ marginTop: 5 }}><MyCallsBadge lead={lead} C={C} darkMode={darkMode} /></div>}
                          </div>
                          </div>
                        </td>
                        <td style={tdT}><OriginTag origin={lead.origin} darkMode={darkMode} /></td>
                        <td style={tdT}><CopyChip kind="phone" value={lead.phone} C={C} darkMode={darkMode} /></td>
                        <td style={tdT}><CopyChip kind="email" value={lead.email} C={C} darkMode={darkMode} /></td>
                        {canClaim && (
                          <td style={tdActions}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                              {holdLeft(lead.hold_until, Date.now()) > 0 ? (
                                <HoldCountdown lead={lead} onEnd={endHold} />
                              ) : (
                                <button onClick={() => markCalled(lead.id)} disabled={!!callingIds[lead.id]}
                                  style={{ padding: "5px 9px", borderRadius: 7, border: `1px solid ${C.border}`, background: calledFlash[lead.id] ? "#3e7d5a" : "transparent", color: calledFlash[lead.id] ? "#fff" : C.text, fontSize: 11, fontWeight: 500, cursor: callingIds[lead.id] ? "wait" : "pointer", fontFamily: "inherit", transition: "background 0.2s, color 0.2s", whiteSpace: "nowrap" }}>
                                  {calledFlash[lead.id] ? "Noté ✓" : "J'ai appelé"}
                                </button>
                              )}
                              <button onClick={() => claimCallback(lead.id)} disabled={busyId === lead.id || callbackLocked}
                                title={callbackLocked ? "Une « Demande à être rappelé » toutes les 5 minutes" : "Le prospect a demandé à être rappelé : récupérer ce lead dans votre onglet « À rappeler » pour 3 jours, sans poser de RDV"}
                                style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 7, border: "1px solid #fcd9a8", background: busyId === lead.id || callbackLocked ? "#f3e8d8" : "#fdf4e7", color: "#b45309", opacity: callbackLocked ? 0.6 : 1, fontSize: 11, fontWeight: 500, cursor: busyId === lead.id ? "wait" : callbackLocked ? "not-allowed" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="16 2 16 8 22 8" /><line x1="22" y1="2" x2="16" y2="8" />
                                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
                                </svg>
                                {busyId === lead.id ? "…" : callbackLocked ? `Demande à être rappelé · ${waitLabel(callbackAt, Date.now())}` : "Demande à être rappelé"}
                              </button>
                              <button onClick={() => { setRdvFor(rdvFor === lead.id ? null : lead.id); setRdvDate(""); setRdvKind("r1"); }}
                                style={{ padding: "5px 10px", borderRadius: 7, border: `1px solid ${rdvFor === lead.id ? "#3e7d5a" : "#cfe8d9"}`, background: rdvFor === lead.id ? "#3e7d5a" : "#e9f5ee", color: rdvFor === lead.id ? "#fff" : "#2f7a53", fontSize: 11, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                                Prendre avec un RDV
                              </button>
                              <EnvelopeButton lead={lead} C={C} darkMode={darkMode} onOpen={openComments} />
                              <OptOutX lead={lead} C={C} busy={busyId === lead.id} onOptOut={optOut} />
                            </div>
                          </td>
                        )}
                      </tr>
                      {rdvFor === lead.id && (
                        <tr>
                          <td colSpan={canClaim ? 5 : 4} style={{ padding: "0 14px 12px", borderBottom: `1px solid ${darkMode ? "rgba(255,255,255,0.06)" : "#f7f5f2"}`, background: darkMode ? "rgba(255,255,255,0.02)" : "#fcfbfa" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", paddingTop: 10 }}>
                              <div style={{ display: "inline-flex", gap: 3, padding: 3, borderRadius: 8, background: darkMode ? "rgba(255,255,255,0.05)" : "#f4f2ef" }}>
                                {["r1", "r2"].map((k) => (
                                  <button key={k} type="button" onClick={() => setRdvKind(k)}
                                    style={{ padding: "4px 11px", borderRadius: 6, border: "none", cursor: "pointer", fontFamily: "inherit",
                                      fontSize: 11.5, fontWeight: 500, transition: "background 0.15s, color 0.15s",
                                      background: rdvKind === k ? (darkMode ? "rgba(255,255,255,0.12)" : "#fff") : "transparent",
                                      color: rdvKind === k ? C.text : C.muted,
                                      boxShadow: rdvKind === k ? "0 1px 2px rgba(28,27,25,0.10)" : "none" }}>
                                    {k.toUpperCase()}
                                  </button>
                                ))}
                              </div>
                              <span style={{ fontSize: 12, color: C.muted }}>le</span>
                              {(() => {
                                const rdvDay = (rdvDate || "").slice(0, 10);
                                const rdvTime = (rdvDate || "").length >= 16 ? rdvDate.slice(11, 16) : "";
                                const inp = { padding: "6px 10px", borderRadius: 8, border: `1px solid ${C.border}`, background: darkMode ? "rgba(255,255,255,0.04)" : "#fff", color: C.text, fontSize: 12.5, fontFamily: "inherit", outline: "none" };
                                return (
                                  <>
                                    <input type="date" value={rdvDay}
                                      onChange={(e) => setRdvDate(e.target.value ? `${e.target.value}T${rdvTime || "09:00"}` : "")}
                                      style={inp} />
                                    <select value={rdvTime} disabled={!rdvDay}
                                      onChange={(e) => rdvDay && setRdvDate(`${rdvDay}T${e.target.value}`)}
                                      style={{ ...inp, cursor: rdvDay ? "pointer" : "not-allowed" }}>
                                      <option value="">Heure…</option>
                                      {RDV_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                    <span style={{ fontSize: 11, color: C.muted, whiteSpace: "nowrap" }}>heure de Paris</span>
                                  </>
                                );
                              })()}
                              <button onClick={() => claimTrt(lead.id)} disabled={!rdvDate || rdvDate.length < 16 || busyId === lead.id}
                                style={{ padding: "7px 14px", borderRadius: 8, border: "none", background: !rdvDate ? C.muted : "#3e7d5a", color: "#fff", fontSize: 12, fontWeight: 500, cursor: !rdvDate ? "default" : "pointer", fontFamily: "inherit" }}>
                                {busyId === lead.id ? "…" : "Confirmer le RDV et récupérer"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {pool === "traitement" && (
          <Pager page={cur} pages={pages} total={activeAll.length} onPage={toPage} C={C} darkMode={darkMode} />
        )}
      </div>

      {pool === "historique" && data?.can_see_history && <PoolHistory C={C} darkMode={darkMode} />}

      {/* Popup du fil de messages du lead sélectionné */}
      {commentsFor && (
        <PoolCommentsModal lead={commentsFor} C={C} darkMode={darkMode}
          onClose={() => setCommentsFor(null)} onPosted={onCommentPosted} />
      )}
    </div>
  );
}
