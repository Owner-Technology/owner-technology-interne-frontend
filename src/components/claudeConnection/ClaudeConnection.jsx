// Page « Paramètres » (dev 03/12/2026). Pas de titre : on vient de cliquer sur Paramètres. À gauche, les rubriques ; la
// première est « Connexions », qui accueillera d'autres applications plus tard. Aujourd'hui une seule : Claude, branché
// sur la page Gestion des ads (adresse à coller, accès, connexions ouvertes, journal des appels).
// Le serveur décide qui la voit et ce que chacun peut faire (/api/v1/mcp-connexion) ; aucun nom ici, le dépôt est public.
import { Fragment, useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, Copy, Unplug } from "lucide-react";
import { MotionConfig } from "framer-motion";
import apiClient from "../../services/apiClient";
import { Card, Empty, TableBox, Tag, Th } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";

const API = "/api/v1/mcp-connexion";
const JOURNAL_PAGE = 10;
const when = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit",
  hour: "2-digit", minute: "2-digit" }) : "—");
const STATUS = { lu: ["Lu", "beige"], fait: ["Fait", "green"], "préparé, en attente d'accord": ["En attente", "yellow"],
  abandonné: ["Abandonné", "beige"], expiré: ["Expiré", "beige"], "refusé ou en erreur": ["Refusé", "red"] };
const EXTRA_TOOLS = { confirmer_action: "Confirmer", annuler_action: "Annuler" };

// Le logo de Claude, en trait, de la couleur du texte (le menu et la page restent sans couleur).
const ClaudeMark = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
  </svg>
);

// Les connexions que la page sait montrer. Une nouvelle application = une entrée de plus.
const CONNECTIONS = [{ id: "claude", label: "Claude", Icon: ClaudeMark, Panel: ClaudePanel }];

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
    <div className="st-address">
      <code>{url}</code>
      <button type="button" className="st-btn" onClick={copy}>
        {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copiée" : "Copier"}
      </button>
    </div>
  );
}

function Connections({ items, onCut }) {
  const [armed, setArmed] = useState(null);
  if (!items.length) return <Empty>Aucune connexion ouverte.</Empty>;
  return (
    <ul className="st-rows">
      {items.map((c) => (
        <li key={c.id}>
          <span className="st-row-main">{c.client}</span>
          <span className="st-row-meta">Connectée le {when(c.since)} · dernier appel {when(c.last_used)}</span>
          <button type="button" className={`st-btn${armed === c.id ? " is-armed" : ""}`} onBlur={() => setArmed(null)}
            onClick={() => (armed === c.id ? onCut(c.id) : setArmed(c.id))}>
            <Unplug size={14} />{armed === c.id ? "Confirmer" : "Couper"}
          </button>
        </li>
      ))}
    </ul>
  );
}

// Journal : une ligne courte par appel ; le détail (la phrase de l'action, la raison d'un refus) s'ouvre au clic.
function Journal({ rows, all, titles }) {
  const [shown, setShown] = useState(JOURNAL_PAGE);
  const [open, setOpen] = useState(null);
  if (!rows.length) return <Empty>Aucun appel pour l'instant.</Empty>;
  return (
    <>
      <TableBox>
        <thead><tr><Th>Quand</Th>{all && <Th>Qui</Th>}<Th>Outil</Th><Th>Résultat</Th></tr></thead>
        <tbody>
          {rows.slice(0, shown).map((j) => {
            const [label, tone] = STATUS[j.status] || [j.status, "beige"];
            const expanded = open === j.id;
            return (
              <Fragment key={j.id}>
                <tr className={j.note ? "st-has-detail" : undefined} aria-expanded={j.note ? expanded : undefined}
                  onClick={j.note ? () => setOpen(expanded ? null : j.id) : undefined}>
                  <td style={{ whiteSpace: "nowrap" }}>{when(j.at)}</td>
                  {all && <td style={{ whiteSpace: "nowrap" }}>{j.who}</td>}
                  <td>{titles[j.tool] || j.tool}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <Tag tone={tone}>{label}</Tag>
                    {j.note && <ChevronDown size={14} className={`st-chev${expanded ? " is-open" : ""}`} aria-hidden="true" />}
                  </td>
                </tr>
                {expanded && <tr className="st-detail-row"><td colSpan={all ? 4 : 3}>{j.note}</td></tr>}
              </Fragment>
            );
          })}
        </tbody>
      </TableBox>
      {rows.length > shown && (
        <button type="button" className="st-more" onClick={() => setShown((n) => n + JOURNAL_PAGE)}>Afficher plus</button>
      )}
    </>
  );
}

function ClaudePanel({ state }) {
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
  const reads = (data?.tools || []).filter((t) => !t.action);
  const acts = (data?.tools || []).filter((t) => t.action);

  return (
    <div className="st-panel">
      <Card title="Adresse du connecteur" state={state} skeleton={90}>
        {data && (
          <>
            <CopyAddress url={data.url} />
            <ol className="st-steps">
              <li>Claude : Paramètres, Connecteurs, Ajouter un connecteur personnalisé.</li>
              <li>Coller l'adresse, puis Se connecter.</li>
            </ol>
          </>
        )}
      </Card>

      <Card title="Accès" state={state} skeleton={60}>
        {data && (
          <dl className="st-access">
            <dt>Lecture</dt>
            <dd>{reads.map((t) => <Tag key={t.name} tone="beige">{t.title}</Tag>)}</dd>
            <dt>Actions</dt>
            <dd>{acts.length ? acts.map((t) => <Tag key={t.name} tone="peach">{t.title}</Tag>) : <span className="st-none">Aucune</span>}</dd>
          </dl>
        )}
      </Card>

      <Card title="Connexions ouvertes" state={state} skeleton={60}>
        {cutError && <div className="fst-error" role="alert">{cutError}</div>}
        {data && <Connections items={data.connections} onCut={cut} />}
      </Card>

      <Card title="Journal" state={state} skeleton={160}>
        {data && <Journal rows={data.journal} all={data.journal_scope === "all"} titles={titles} />}
      </Card>
    </div>
  );
}

export default function ClaudeConnection() {
  const state = useConnection();
  const [active, setActive] = useState(CONNECTIONS[0].id);
  const { Panel } = CONNECTIONS.find((c) => c.id === active) || CONNECTIONS[0];
  const linked = (state.data?.connections || []).length > 0;
  return (
    <MotionConfig reducedMotion="user">
      <div className="fst-root">
        <style>{CSS}</style>
        <div className="st-layout">
          <nav className="st-nav" aria-label="Paramètres">
            <div className="st-nav-head">Connexions</div>
            {CONNECTIONS.map((c) => {
              const Mark = c.Icon;
              return (
                <button key={c.id} type="button" className={`st-nav-item${c.id === active ? " is-active" : ""}`}
                  aria-current={c.id === active ? "page" : undefined} onClick={() => setActive(c.id)}>
                  <Mark size={16} />
                  <span>{c.label}</span>
                  {c.id === "claude" && linked && <span className="st-dot" title="Connecté" aria-label="Connecté" />}
                </button>
              );
            })}
          </nav>
          <Panel state={state} />
        </div>
      </div>
    </MotionConfig>
  );
}

const CSS = `
.st-layout { max-width: 1080px; margin: 0 auto; display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 28px; align-items: start; }
@media (max-width: 760px) { .st-layout { grid-template-columns: 1fr; gap: 16px; } }
.st-nav { position: sticky; top: 0; display: grid; gap: 2px; }
.st-nav-head { padding: 6px 10px 8px; font-size: 10.5px; font-weight: 500; letter-spacing: .09em; text-transform: uppercase; color: var(--muted); }
.st-nav-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; font-size: 13.5px; color: var(--ink-2);
  text-align: left; transition: background-color .12s, color .12s; }
.st-nav-item:hover { background: var(--hover); color: var(--ink); }
.st-nav-item.is-active { background: var(--card); color: var(--ink); font-weight: 500; box-shadow: 0 0 0 1px var(--line); }
.st-nav-item span:first-of-type { flex: 1; }
.st-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--green); }
.st-panel { display: grid; gap: 14px; min-width: 0; }
.st-address { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.st-address code { flex: 1; min-width: 0; padding: 10px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg);
  font: 500 13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--ink); overflow-wrap: anywhere; user-select: all; }
.st-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border: 1px solid var(--line) !important; border-radius: 11px;
  background: var(--card) !important; font-size: 13px; font-weight: 500; color: var(--ink); transition: background-color .12s; white-space: nowrap; }
.st-btn:hover { background: var(--hover) !important; }
.st-btn.is-armed { border-color: #f8cccc !important; background: #fde6e6 !important; color: #c5221f; }
.st-steps { margin: 14px 0 0; padding-left: 20px; display: grid; gap: 4px; color: var(--ink-2); font-size: 13px; }
.st-access { display: grid; grid-template-columns: 80px 1fr; gap: 10px 14px; margin: 0; align-items: baseline; }
.st-access dt { font-size: 12.5px; color: var(--muted); }
.st-access dd { margin: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.st-none { font-size: 13px; color: var(--muted); }
.st-rows { list-style: none; margin: 0; padding: 0; display: grid; }
.st-rows li { display: flex; align-items: center; gap: 14px; padding: 10px 0; border-top: 1px solid var(--line-soft); }
.st-rows li:first-child { border-top: 0; padding-top: 0; }
.st-row-main { font-weight: 500; font-size: 13.5px; }
.st-row-meta { flex: 1; font-size: 12.5px; color: var(--muted); }
.st-has-detail { cursor: pointer; }
.st-detail-row td { padding-top: 0 !important; font-size: 12.5px; line-height: 1.45; color: var(--ink-2); white-space: normal; border-top: 0 !important; }
.st-chev { margin-left: 6px; vertical-align: middle; color: var(--faint); transition: transform .18s; }
.st-chev.is-open { transform: rotate(180deg); }
.st-more { margin-top: 10px; padding: 6px 10px; border-radius: 9px; font-size: 13px; color: var(--ink-2); }
.st-more:hover { background: var(--hover); color: var(--ink); }
`;
