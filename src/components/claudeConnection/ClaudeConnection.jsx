// Page « Paramètres », bloc « Connexion à Claude » (dev 03/12/2026) : l'adresse à coller dans Claude, ce que Claude peut
// lire et faire sur la page Gestion des ads, les connexions ouvertes du compte (à couper) et le journal des appels.
// Le serveur décide qui la voit et ce que chacun peut faire (/api/v1/mcp-connexion) ; aucun nom ici, le dépôt est public.
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, History, Plug, Sparkles, Unplug } from "lucide-react";
import apiClient from "../../services/apiClient";
import { Card, Empty, Page, TableBox, Tag, Th } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";

const API = "/api/v1/mcp-connexion";
const when = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit",
  hour: "2-digit", minute: "2-digit" }) : "—");
const STATUS_TONE = { lu: "beige", fait: "green", "préparé, en attente d'accord": "yellow", abandonné: "beige", expiré: "beige",
  "refusé ou en erreur": "red" };
const EXTRA_TOOLS = { confirmer_action: "Confirmer une action", annuler_action: "Annuler une action" };

function useConnection() {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      setState({ data: await apiClient.get(API), loading: false, error: null });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message || "Lecture impossible" }));
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { ...state, retry: load };
}

function CopyAddress({ url }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* presse-papiers refusé : l'adresse reste sélectionnable */ }
  };
  return (
    <div className="cc-address">
      <code>{url}</code>
      <button type="button" className="cc-btn" onClick={copy}>
        {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copiée" : "Copier"}
      </button>
    </div>
  );
}

function Connections({ items, onCut }) {
  const [armed, setArmed] = useState(null);
  if (!items.length) return <Empty>Aucune connexion ouverte.</Empty>;
  return (
    <TableBox>
      <thead><tr><Th>Application</Th><Th>Connectée le</Th><Th>Dernier appel</Th><Th /></tr></thead>
      <tbody>
        {items.map((c) => (
          <tr key={c.id}>
            <td>{c.client}</td>
            <td>{when(c.since)}</td>
            <td>{when(c.last_used)}</td>
            <td style={{ textAlign: "right" }}>
              <button type="button" className={`cc-btn${armed === c.id ? " is-armed" : ""}`} onBlur={() => setArmed(null)}
                onClick={() => (armed === c.id ? onCut(c.id) : setArmed(c.id))}>
                <Unplug size={14} />{armed === c.id ? "Confirmer" : "Couper"}
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </TableBox>
  );
}

export default function ClaudeConnection() {
  const state = useConnection();
  const data = state.data;
  const [cutError, setCutError] = useState(null);
  const cut = async (id) => {
    setCutError(null);
    try {
      await apiClient.delete(`${API}/connexions/${id}`);
      state.retry();
    } catch (e) {
      setCutError(e.message || "Coupure impossible");
    }
  };
  const titles = { ...EXTRA_TOOLS, ...Object.fromEntries((data?.tools || []).map((t) => [t.name, t.title])) };
  const all = data?.journal_scope === "all";

  return (
    <Page title="Paramètres" sub="Brancher Claude sur le CRM pour suivre les ads depuis une conversation.">
      <style>{CSS}</style>
      <div className="cc-grid">
        <Card title="Connexion à Claude" Icon={Plug} state={state} skeleton={120}>
          {data && (
            <>
              <CopyAddress url={data.url} />
              <ol className="cc-steps">
                <li>Dans Claude : Paramètres, Connecteurs, Ajouter un connecteur personnalisé.</li>
                <li>Nom : Owner. Adresse : celle ci-dessus.</li>
                <li>Se connecter : le CRM s'ouvre, accepter.</li>
              </ol>
            </>
          )}
        </Card>

        <Card title="Ce que Claude peut faire" Icon={Sparkles} state={state} skeleton={120}
          hint={data && !data.can_act ? "Lecture seule pour ce compte." : undefined}>
          {data && (
            <ul className="cc-tools">
              {data.tools.map((t) => (
                <li key={t.name}>
                  <span className="cc-tool-title">{t.title}{t.action && <Tag tone="peach">Action</Tag>}</span>
                  <span className="cc-tool-desc">{t.description}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Connexions ouvertes" Icon={Unplug} state={state} skeleton={80}>
          {cutError && <div className="fst-error" role="alert">{cutError}</div>}
          {data && <Connections items={data.connections} onCut={cut} />}
        </Card>

        <Card title="Journal" Icon={History} state={state} skeleton={160}
          hint={all ? "Les appels de toutes les personnes connectées." : "Vos appels."}>
          {data && (data.journal.length ? (
            <TableBox>
              <thead><tr><Th>Quand</Th>{all && <Th>Qui</Th>}<Th>Outil</Th><Th>Résultat</Th><Th>Détail</Th></tr></thead>
              <tbody>
                {data.journal.map((j) => (
                  <tr key={j.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{when(j.at)}</td>
                    {all && <td>{j.who}</td>}
                    <td>{titles[j.tool] || j.tool}</td>
                    <td><Tag tone={STATUS_TONE[j.status] || "beige"}>{j.status}</Tag></td>
                    <td className="cc-note">{j.note || ""}</td>
                  </tr>
                ))}
              </tbody>
            </TableBox>
          ) : <Empty>Aucun appel pour l'instant.</Empty>)}
        </Card>
      </div>
    </Page>
  );
}

const CSS = `
.cc-grid { display: grid; gap: 14px; }
.cc-address { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.cc-address code { flex: 1; min-width: 0; padding: 10px 14px; border: 1px solid #ece9e4; border-radius: 12px; background: #faf9f7;
  font: 500 13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; color: #1c1b19; overflow-wrap: anywhere; user-select: all; }
.cc-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border: 1px solid #e8e4de; border-radius: 11px;
  background: #fff; font: 500 13px/1 inherit; color: #1c1b19; cursor: pointer; transition: background-color .12s; }
.cc-btn:hover { background: #f7f5f2; }
.cc-btn.is-armed { border-color: #f8cccc; background: #fde6e6; color: #c5221f; }
.cc-steps { margin: 16px 0 0; padding-left: 20px; display: grid; gap: 6px; color: #55514b; font-size: 13.5px; }
.cc-tools { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.cc-tools li { display: grid; gap: 2px; }
.cc-tool-title { display: inline-flex; align-items: center; gap: 8px; font-weight: 500; color: #1c1b19; font-size: 13.5px; }
.cc-tool-desc { color: #8b867e; font-size: 12.5px; line-height: 1.45; }
.cc-note { color: #55514b; font-size: 12.5px; max-width: 520px; }
.dark-mode .cc-address code { background: #1f1f1f; border-color: #2c2c2c; color: #ececec; }
.dark-mode .cc-btn { background: #1f1f1f; border-color: #2c2c2c; color: #ececec; }
.dark-mode .cc-btn:hover { background: #262626; }
.dark-mode .cc-steps, .dark-mode .cc-note { color: #b5b0a8; }
.dark-mode .cc-tool-title { color: #ececec; }
`;
