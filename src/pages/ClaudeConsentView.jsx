// src/pages/ClaudeConsentView.jsx
//
// Page d'accord de la connexion de Claude (dev 03/12/2026) : Claude envoie la personne ici (/connexion-claude?demande=…)
// depuis l'API ; connectée au CRM, elle accepte ou refuse, puis son navigateur repart vers Claude. Le serveur vérifie la
// demande, la personne et ce qu'elle peut faire (/api/v1/mcp-connexion/demande).
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import apiClient from "../services/apiClient";

const API = "/api/v1/mcp-connexion/demande/";

export default function ClaudeConsentView() {
  const [params] = useSearchParams();
  const grant = params.get("demande") || "";
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const dark = typeof document !== "undefined" && document.body.classList.contains("dark-mode");

  useEffect(() => {
    if (!/^[a-f0-9]{32}$/.test(grant)) { setError("Cette demande n'est pas valide. Relancez la connexion depuis Claude."); return; }
    apiClient.get(API + grant).then(setInfo).catch((e) => setError(e.message || "Demande introuvable."));
  }, [grant]);

  const decide = async (decision) => {
    setBusy(true);
    try {
      const { redirect } = await apiClient.post(API + grant, { decision });
      window.location.assign(redirect);
    } catch (e) {
      setError(e.message || "Réponse impossible.");
      setBusy(false);
    }
  };

  return (
    <div className={`cc-consent${dark ? " is-dark" : ""}`}>
      <style>{CSS}</style>
      <main className="cc-consent-card">
        <h1>Connecter Claude au CRM</h1>
        {error && <p className="cc-consent-error" role="alert">{error}</p>}
        {!error && !info && <p className="cc-consent-text">Chargement…</p>}
        {!error && info && (
          <>
            <p className="cc-consent-text">
              {info.client} ({info.redirect_host}) pourra lire les leads, la dépense, le CPL, les R1 et R2 par campagne
              {info.can_act ? ", et couper ou relancer une pub après votre accord dans la conversation." : ", en lecture seule."}
            </p>
            <div className="cc-consent-actions">
              <button type="button" className="is-main" disabled={busy} onClick={() => decide("allow")}>Autoriser</button>
              <button type="button" disabled={busy} onClick={() => decide("deny")}>Refuser</button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

const CSS = `
.cc-consent { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px 16px; background: #f4f2ef;
  font-family: Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif; color: #1c1b19; }
.cc-consent.is-dark { background: #141414; color: #ececec; }
.cc-consent-card { width: 100%; max-width: 440px; padding: 28px; border: 1px solid #ece9e4; border-radius: 22px; background: #fff; }
.cc-consent.is-dark .cc-consent-card { background: #1c1c1c; border-color: #2c2c2c; }
.cc-consent-card h1 { margin: 0 0 12px; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; }
.cc-consent-text { margin: 0; font-size: 14px; line-height: 1.55; color: #55514b; }
.cc-consent.is-dark .cc-consent-text { color: #b5b0a8; }
.cc-consent-error { margin: 0; padding: 10px 14px; border: 1px solid #f8cccc; border-radius: 12px; background: #fde6e6; color: #c5221f; font-size: 13.5px; }
.cc-consent-actions { display: flex; gap: 10px; margin-top: 22px; }
.cc-consent-actions button { flex: 1; padding: 11px 14px; border: 1px solid #e8e4de; border-radius: 12px; background: #fff; color: #1c1b19;
  font: 500 14px/1 inherit; cursor: pointer; }
.cc-consent-actions button.is-main { background: #2b2927; border-color: #2b2927; color: #fff; }
.cc-consent-actions button:disabled { opacity: .6; cursor: default; }
`;
