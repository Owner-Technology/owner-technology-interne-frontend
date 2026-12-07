// Pagination commune (pool de messagerie, board Opti'Lex) : précédent, accès direct à une page, suivant.
// `unit` = [singulier, pluriel] de ce qu'on compte ; `onPage` décide où revenir en haut (page ou tableau).
export default function Pager({ page, pages, total, unit = ["lead", "leads"], onPage, C, darkMode = false }) {
  if (pages <= 1) return null;
  const chev = (d) => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {d === "l" ? <polyline points="15 18 9 12 15 6" /> : <polyline points="9 18 15 12 9 6" />}
    </svg>
  );
  const btn = (dis) => ({
    display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 13px",
    borderRadius: 9, border: `1px solid ${C.border}`,
    background: darkMode ? "rgba(255,255,255,0.04)" : "#fff",
    color: dis ? C.muted : C.text, fontSize: 12.5, fontWeight: 500,
    cursor: dis ? "default" : "pointer", fontFamily: "inherit", opacity: dis ? 0.5 : 1,
    transition: "background 0.15s",
  });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 14, marginTop: 14 }}>
      <button disabled={page <= 1} onClick={() => onPage(page - 1)} style={btn(page <= 1)}>{chev("l")} Précédent</button>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.muted, whiteSpace: "nowrap" }}>
        Page
        <select aria-label="Aller à la page" value={page} onChange={(e) => onPage(Number(e.target.value))}
          style={{ ...btn(false), padding: "6px 8px", fontWeight: 500 }}>
          {Array.from({ length: pages }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
        </select>
        / {pages} · {total.toLocaleString("fr-FR")} {total > 1 ? unit[1] : unit[0]}
      </label>
      <button disabled={page >= pages} onClick={() => onPage(page + 1)} style={btn(page >= pages)}>Suivant {chev("r")}</button>
    </div>
  );
}
