// Historique du pool commun (02/12/2026) : chaque geste des commerciaux sur le pool, du plus récent au plus ancien.
// Onglet affiché seulement quand le serveur le permet (`can_see_history` de GET /tracking/pools).
import { useEffect, useMemo, useState } from "react";
import apiClient from "../../services/apiClient";
import { HISTORY_ACTIONS, mergeHistory, nextLabel, stampLabel } from "./poolLive";

export default function PoolHistory({ C, darkMode }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(null);
  const [who, setWho] = useState("");
  const [kind, setKind] = useState("");
  const [more, setMore] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async (before, refresh) => {
    if (!refresh) setBusy(true);
    try {
      const d = await apiClient.get(`/api/v1/tracking/pools/history?limit=300${before ? `&before=${before}` : ""}`);
      // Rafraîchissement : nouveaux gestes en tête, les pages « Plus ancien » déjà ouvertes restent (audit 03/12/2026).
      setRows((r) => (before ? [...(r || []), ...d.items] : refresh ? mergeHistory(r, d.items) : d.items));
      if (!refresh) setMore(d.next_before);
      setErr(null);
    } catch (e) {
      setErr(e?.message || "Historique indisponible.");
    } finally { if (!refresh) setBusy(false); }
  };
  useEffect(() => {
    load();
    const t = setInterval(() => load(null, true), 30000);
    return () => clearInterval(t);
  }, []);

  const people = useMemo(() => {
    const m = new Map();
    for (const r of rows || []) m.set(r.actor_email, r.actor_name || r.actor_email);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "fr"));
  }, [rows]);
  const shown = (rows || []).filter((r) => (!who || r.actor_email === who) && (!kind || r.action === kind));

  const sel = { padding: "8px 11px", borderRadius: 9, border: `1px solid ${C.border}`, background: darkMode ? "#282828" : "#fff", color: C.text, fontSize: 12.5, fontFamily: "inherit" };
  const th = { fontSize: 10, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, textAlign: "left", padding: "8px 10px", borderBottom: `1px solid ${C.border}`, whiteSpace: "nowrap" };
  const td = { padding: "7px 10px", borderBottom: `1px solid ${darkMode ? "rgba(255,255,255,0.06)" : "#f7f5f2"}`, fontSize: 12.5, color: C.text, verticalAlign: "top" };

  if (err && !rows) return <div style={{ padding: 24, color: "#b42318", fontSize: 13 }}>{err}</div>;
  if (!rows) return <div style={{ padding: 24, color: C.muted, fontSize: 13 }}>Chargement de l’historique…</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <select aria-label="Personne" value={who} onChange={(e) => setWho(e.target.value)} style={sel}>
          <option value="">Toute l’équipe</option>
          {people.map(([email, name]) => <option key={email} value={email}>{name}</option>)}
        </select>
        <select aria-label="Geste" value={kind} onChange={(e) => setKind(e.target.value)} style={sel}>
          <option value="">Tous les gestes</option>
          {Object.entries(HISTORY_ACTIONS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>
      <div style={{ borderRadius: 14, border: `1px solid ${C.border}`, background: darkMode ? "rgba(255,255,255,0.03)" : "#fff", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
          <thead><tr>
            <th style={th}>Quand</th><th style={th}>Qui</th><th style={th}>Geste</th><th style={th}>Lead</th><th style={th}>Ensuite</th>
          </tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} style={{ background: r.burst ? (darkMode ? "rgba(180,35,24,0.10)" : "#fdf3f2") : "transparent" }}>
                <td style={{ ...td, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{stampLabel(r.at)}</td>
                <td style={{ ...td, whiteSpace: "nowrap" }}>{r.actor_name || r.actor_email}</td>
                <td style={{ ...td, whiteSpace: "nowrap" }}>
                  {r.label}
                  {r.burst && <span style={{ marginLeft: 6, fontSize: 11, color: "#b42318" }}>en rafale</span>}
                </td>
                <td style={td}>
                  {r.lead_name || r.company || `Lead ${r.lead_id}`}
                  {r.company && r.lead_name && <div style={{ fontSize: 11, color: C.muted }}>{r.company}</div>}
                </td>
                <td style={{ ...td, color: C.muted }}>{nextLabel(r)}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={5} style={{ ...td, color: C.muted }}>Aucun geste.</td></tr>}
          </tbody>
        </table>
      </div>
      {more && (
        <button type="button" disabled={busy} onClick={() => load(more)}
          style={{ alignSelf: "center", padding: "7px 16px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent", color: C.text, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" }}>
          {busy ? "…" : "Plus ancien"}
        </button>
      )}
    </div>
  );
}
