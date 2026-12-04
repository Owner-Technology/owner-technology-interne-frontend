// Bandeau de la vue d'un autre compte (04/12/2026) : à qui est la vue, et le retour au compte de l'admin.
import apiClient from "../../services/apiClient";

export default function ViewAsBanner() {
  const view = apiClient.getViewAs();
  if (!view) return null;
  return (
    <div className="va-banner" role="status">
      <style>{CSS}</style>
      <span>Compte de <strong>{view.user?.full_name || "?"}</strong> · lecture seule</span>
      <button type="button" onClick={() => apiClient.endViewAs()}>Revenir à mon compte</button>
    </div>
  );
}

const CSS = `
.va-banner { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 10040; display: flex; align-items: center; gap: 12px;
  max-width: calc(100vw - 32px); padding: 7px 7px 7px 16px; border-radius: 999px; background: #2b2927; color: #f4f2ef;
  font: 400 13px/1.3 Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif; box-shadow: 0 10px 30px rgba(0,0,0,.22); }
.va-banner strong { font-weight: 600; }
.va-banner span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.va-banner button { flex-shrink: 0; padding: 6px 12px; border: 0; border-radius: 999px; background: #f4f2ef; color: #1c1b19; font: 500 12.5px/1 inherit; cursor: pointer; }
`;
