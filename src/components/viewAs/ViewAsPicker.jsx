// Choix du compte à voir (admins, 04/12/2026) : la liste des comptes actifs, une recherche, un clic ouvre la vue
// (services/viewAs.js). Le serveur reste juge : lui seul donne le jeton, aux seuls admins.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import apiClient from "../../services/apiClient";
import { userTitle } from "../../utils/roleLabels.js";

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function ViewAsPicker({ onClose }) {
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const input = useRef(null);
  const me = apiClient.getUser();
  const dark = typeof document !== "undefined" && document.body.classList.contains("dark-mode");

  useEffect(() => {
    input.current?.focus();
    apiClient.getUsers()
      .then((list) => setUsers((list || []).filter((u) => u.is_active && u.id !== me?.id)))
      .catch((e) => setError(e.message || "Liste indisponible."));
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [me?.id, onClose]);

  const shown = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return (users || []).filter((u) => {
      const hay = norm(`${u.full_name} ${userTitle(u)}`);
      return words.every((w) => hay.includes(w));
    });
  }, [users, q]);

  const open = async (u) => {
    setBusy(u.id);
    setError(null);
    try {
      await apiClient.startViewAs(u.id);
    } catch (e) {
      setError(e.message || "Ouverture impossible.");
      setBusy(null);
    }
  };

  return createPortal(
    <div className={`va-back${dark ? " is-dark" : ""}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <style>{CSS}</style>
      <div className="va-card" role="dialog" aria-modal="true" aria-label="Voir le compte de…">
        <input ref={input} className="va-search" placeholder="Voir le compte de…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && shown[0] && !busy) open(shown[0]); }} />
        {error && <p className="va-error" role="alert">{error}</p>}
        <ul className="va-list">
          {!users && !error && <li className="va-empty">Chargement…</li>}
          {users && shown.length === 0 && <li className="va-empty">Aucun compte</li>}
          {shown.map((u) => (
            <li key={u.id}>
              <button type="button" disabled={!!busy} onClick={() => open(u)}>
                <strong>{u.full_name}</strong><small>{busy === u.id ? "Ouverture…" : userTitle(u)}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

const CSS = `
.va-back { position: fixed; inset: 0; z-index: 10050; display: flex; align-items: flex-start; justify-content: center; padding: 12vh 16px 16px;
  background: rgba(20, 19, 17, .32); font-family: Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif; }
.va-card { width: 100%; max-width: 420px; max-height: 70vh; display: flex; flex-direction: column; border: 1px solid #ece9e4; border-radius: 16px;
  background: #fff; color: #1c1b19; box-shadow: 0 18px 50px rgba(0,0,0,.16); overflow: hidden; }
.va-search { border: 0; border-bottom: 1px solid #ece9e4; padding: 14px 16px; font: 500 14.5px/1.3 inherit; outline: none; background: transparent; color: inherit; }
.va-error { margin: 10px 12px 0; padding: 8px 12px; border-radius: 10px; background: #fde6e6; color: #c5221f; font-size: 13px; }
.va-list { list-style: none; margin: 0; padding: 6px; overflow-y: auto; }
.va-list button { width: 100%; display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 9px 10px; border: 0;
  border-radius: 9px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.va-list button:hover:not(:disabled) { background: #f4f2ef; }
.va-list button:disabled { cursor: default; opacity: .6; }
.va-list strong { font-size: 13.5px; font-weight: 500; }
.va-list small { font-size: 12px; color: #8a857d; white-space: nowrap; }
.va-empty { padding: 10px; font-size: 13px; color: #8a857d; }
.va-back.is-dark .va-card { background: #1c1c1c; border-color: #2c2c2c; color: #ececec; }
.va-back.is-dark .va-search { border-color: #2c2c2c; }
.va-back.is-dark .va-list button:hover:not(:disabled) { background: #262626; }
`;
