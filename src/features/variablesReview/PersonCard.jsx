import { useState } from "react";
import { ChevronRight, FileDown, Gift, History, Layers, Pencil, Plus, SlidersHorizontal, Trash2, Wallet } from "lucide-react";
import { money } from "./calculation.js";
import { PayBar } from "./PayBar.jsx";
import { HELD_LINES, SEGMENTS } from "./payBarData.js";
import { InfoTip } from "./InfoTip.jsx";
import { entryOffset, GLIDE_STEP } from "./motion.js";
import { addMonths, CHANNELS, decimalLabel, monthName } from "./presentation.js";
import { StatusIcon } from "./StatusIcon.jsx";
import { stickyColumn } from "./sticky.js";
import { tierNote } from "./ticket.js";
import { ProfileAvatar } from "./profileAvatar.jsx";
import { Glide, Roll } from "./transitions.jsx";
import { IconButton } from "./ui.jsx";

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
// Lignes de la Caisse et des clients perdus : même mot, même icône et même couleur que les groupes du tableau.
const MISSED = {
  deferred: { label: "Payées plus tard", tone: "later" },
  pending: { label: "Pas encore payées", tone: "waiting" },
  lost: { label: "Clients perdus", tone: "lost" },
};

// En-tête de la personne ouverte (dev 08/12/2026, direction B « Bilan en deux colonnes ») : la personne et le mois en
// haut ; le variable net en grand, aligné à gauche, centimes plus petits ; la date de versement et la Caisse en cumul
// dessous ; les gestes pour personnaliser en pilules de texte, un seul plein (le relevé). À droite, la barre du versé
// (PayBar.jsx). Le palier du mois se règle dans le bilan, sous le calcul.
// Mouvement : seul le chiffre versé roule, le reste glisse de quelques pixels ; les fenêtres naissent de leur pilule.
export function PersonHero({
  source, row, model, error, figures, monthText, readingDay, entry, teamShare, settings, month,
  onCoefficients, onTiers, onFixed, onBonus, onHistory, onPayslip, payslipBusy = false, onStep,
}) {
  const from = entryOffset(entry, 6);
  const glide = (step) => ({ from, delay: step * GLIDE_STEP });
  const { ticket, caisse } = figures;
  const net = money(model?.total ?? null);
  const teamCoefficients = Object.entries(CHANNELS)
    .filter(([key]) => settings.acquisition?.[key]?.team != null)
    .map(([key, name]) => `${decimalLabel(settings.acquisition[key].team)} ${name.toLowerCase()}`)
    .join(", ");
  const nextMonth = monthName(addMonths(row.statement.period, 1));
  return (
    <section className="vr-card vr-hero" aria-label="Rémunération du mois">
      <header className="vr-hero-head">
        <Glide id={`${row.person}|${monthText}`} className="vr-identity" {...glide(0)}>
          <ProfileAvatar source={source} person={row.person} />
          <span>
            <h2>{row.name}</h2>
            <span className="vr-identity-meta">{row.head ? "Head of sales" : "Sales"}</span>
          </span>
        </Glide>
        <div className="vr-person-actions">
          {month}
          <IconButton label="Historique des modifications" onClick={onHistory}><History size={16} /></IconButton>
          <InfoTip label="À propos de ce calcul" align="end">
            <ul>
              <li>Versé ce mois (Rém. nette) : la Rém. globale moins la Caisse du mois, plus les ventes des mois d’avant payées ce mois ; versée le 1er du mois suivant.</li>
              <li>Rém. globale : fixe, primes et commissions de toutes les ventes signées dans le mois, payées ou non{teamShare ? ", avec la part d’équipe sur les ventes de l’équipe signées dans le mois" : ""}. Les clients perdus n’y sont pas.</li>
              <li>En caisse : ce que les clients n’ont pas encore payé, en cumul. Les ventes du mois dont la première échéance Owner n’est pas payée dans le mois, plus ce qui reste des mois d’avant ; versé avec la paie du mois où le client paie.</li>
              <li>Rétractation actée au board : aucune commission, même si le client avait payé.</li>
              <li>Palier (ventes signées dans le mois, rétractations retirées) : dès qu’il est atteint, toutes ces ventes comptent ce mois-ci, payées ou non, et la personne touche au moins le palier (fixe et commissions compris) ; les primes s’ajoutent. Sous le premier palier, chaque vente compte au mois où le client paie.</li>
              <li>Commission : base × coefficient. Base : prix Owner de la grille / 12 pour 1-2 et 3-5 salariés ; à partir de 6 salariés en cold call, Ads et cold call setter, (total × 80 %) / 12, comme l’Excel. Ventes signées avant septembre 2026 : (total × 80 %) / 12 à toutes les tranches.</li>
              {teamShare && <li>Part d’équipe : chaque vente d’un membre de son équipe CRM, au mois où le client paie sa 1re échéance ; base de la vente × {teamCoefficients}.</li>}
              <li>Choix sur une vente (sa pastille de statut) : au forfait de son mois, versée un mois choisi, ou non comptée ; appliqué par le calcul lui-même, palier et part d’équipe compris.</li>
              {readingDay && <li>Données CRM lues le {readingDay}.</li>}
            </ul>
          </InfoTip>
        </div>
      </header>
      {error ? (
        <div className="vr-error" role="alert">Calcul bloqué : {error}<button type="button" onClick={onTiers}>Vérifier les règles</button></div>
      ) : (
        <>
          <div className="vr-hero-body">
            <div className="vr-balance">
              <span className="vr-balance-label">Variable net · {monthText}</span>
              <strong className="vr-num vr-balance-amount" data-figure="net">
                <Roll id={net} direction={entry.direction}><Cents text={net} /></Roll>
              </strong>
              <span className="vr-balance-under">
                <span>Versé le 1er {nextMonth}</span>
                <span className="vr-figure" data-figure="caisse" title="Pas encore payé par les clients, en cumul">
                  En caisse <b className="vr-num"><Glide id={money(caisse)} {...glide(1)}>{money(caisse)}</Glide></b>
                </span>
              </span>
            </div>
            <nav className="vr-actions" aria-label="Personnaliser">
              <ActionPill icon={<Gift size={15} />} label="Prime…" onClick={onBonus} />
              {onFixed && <ActionPill icon={<Wallet size={15} />} label="Fixe…" onClick={onFixed} />}
              <ActionPill icon={<Layers size={15} />} label="Paliers…" onClick={onTiers} />
              <ActionPill icon={<SlidersHorizontal size={15} />} label="Coefficients…" onClick={onCoefficients} />
              {onPayslip && <ActionPill main icon={<FileDown size={15} />} label={payslipBusy ? "Préparation…" : "Relevé"} onClick={onPayslip} disabled={payslipBusy} />}
            </nav>
            <PayBar ticket={ticket} onAction={onStep} nextMonth={nextMonth} />
          </div>
        </>
      )}
    </section>
  );
}

function ActionPill({ icon, label, onClick, disabled = false, main = false }) {
  return (
    <button type="button" className={`vr-action${main ? " main" : ""}`} onClick={onClick} disabled={disabled}>
      {icon}<span>{label}</span>
    </button>
  );
}

// Montant en grand : euros à la taille du chiffre, centimes et symbole plus petits (relevé bancaire).
function Cents({ text }) {
  const m = /^(.*?)(,\d\d)(\s?€)$/.exec(text || "");
  return m ? <>{m[1]}<small>{m[2]}{m[3]}</small></> : text;
}

// Pastille d'une ligne du bilan : même teinte que son segment sur la barre du versé ; hachurée quand la somme attend
// le client (Caisse du mois et lignes « dont pas encore payées »).
const PARENT = { "month-": "month", "team-": "team", "before-": "before" };
function dotOf(l) {
  if (l.key === "caisse") return { held: true, seg: "held" };
  if (SEGMENTS.includes(l.key) || l.key === "before") return { seg: l.key };
  const prefix = Object.keys(PARENT).find((p) => l.key.startsWith(p));
  if (!prefix || l.struck) return null;
  return { seg: PARENT[prefix], held: HELD_LINES.has(l.key) };
}

// Le bilan du mois, du fixe au net, toujours ouvert à gauche des ventes (dev 08/12/2026, direction B) : chaque ligne
// montre ses ventes dans le panneau de droite (filtre du tableau, part d'équipe) ou ouvre sa modification ; la ligne
// des ventes affichées est marquée (active). Dessous, le détail de la Caisse et des clients perdus, puis le palier.
export function PersonCalc({
  row, model, figures, entry, missed, carried, active,
  onTiers, onFixed, onBreakdown, onTeam, onMissed, onBonusAdd, onBonusRemove, onTierMode, onTierValidate, tierPending,
}) {
  // Dernière ligne cliquée : seule elle est marquée quand plusieurs lignes mènent aux mêmes ventes.
  const [clicked, setClicked] = useState(null);
  const from = entryOffset(entry, 6);
  const glide = (step) => ({ from, delay: step * GLIDE_STEP });
  const period = row.statement.period;
  const { ticket } = figures;
  if (!model || !ticket) return null;
  const marked = (key, action) => !!active && action === active && (clicked?.action !== active || clicked.key === key);
  const missedLines = (groups, scope, statuses) => statuses.filter((status) => groups[status].count > 0).map((status) => {
    const group = groups[status], { tone } = MISSED[status], amount = money(group.amount);
    const label = status === "deferred" && group.months.length === 1
      ? `Payées en ${monthName(group.months[0], period)}` : MISSED[status].label;
    const action = scope === "team" ? "team" : `sales:${status}`;
    return (
      <Glide as="div" key={`${scope}|${status}`} id={`${row.person}|${scope}|${status}|${group.count}|${amount}`} className="vr-missed-item" {...glide(2)}>
        <button type="button" className={`vr-pay-line${marked(`${scope}-${status}`, action) ? " active" : ""}`} data-missed={`${scope}-${status}`}
          onClick={() => { setClicked({ key: `${scope}-${status}`, action }); onMissed(scope, status); }}>
          <span className="vr-pay-label"><StatusIcon tone={tone} size={14} />{label}<small>{plural(group.count, "vente")}</small></span>
          <b className="vr-num">{amount}</b>
          <ChevronRight size={15} className="vr-pay-go" />
        </button>
        {status === "pending" && group.reasons.length > 1 && (
          <ul className="vr-missed-reasons">
            {group.reasons.map((r) => <li key={r.key}>{r.label}<span className="vr-num">{r.count}</span></li>)}
          </ul>
        )}
      </Glide>
    );
  });
  // Caisse : clients payés après le mois ou pas encore payés, ventes de la personne puis, pour un head, de son
  // équipe. Clients perdus : à part, hors des trois chiffres.
  const CAISSE = ["deferred", "pending"];
  const ownCaisse = missed ? missedLines(missed.own, "own", CAISSE) : [];
  const teamCaisse = missed?.team ? missedLines(missed.team, "team", CAISSE) : [];
  const ownLost = missed ? missedLines(missed.own, "own", ["lost"]) : [];
  const teamLost = missed?.team ? missedLines(missed.team, "team", ["lost"]) : [];
  // Ses ventes des mois d'avant : la ligne les montre à droite, où chacune se corrige. Part d'équipe : lecture seule.
  const carriedLine = (group, scope, label) => {
    if (!group || group.count === 0) return null;
    const content = (
      <>
        <span className="vr-pay-label"><StatusIcon tone="waiting" size={14} />{label}<small>{plural(group.count, "vente")}</small></span>
        <b className="vr-num">{money(group.amount)}</b>
      </>
    );
    return (
      <Glide as="div" key={`carried|${scope}`} id={`${row.person}|carried|${scope}|${group.count}|${money(group.amount)}`} className="vr-missed-item" {...glide(2)}>
        {scope === "own" ? (
          <button type="button" className={`vr-pay-line${marked("carried-own", "sales:carried") ? " active" : ""}`} data-carried={scope}
            onClick={() => { setClicked({ key: "carried-own", action: "sales:carried" }); onMissed("own", "carried"); }}>
            {content}<ChevronRight size={15} className="vr-pay-go" />
          </button>
        ) : <div className="vr-pay-line static" data-carried={scope}>{content}<span /></div>}
      </Glide>
    );
  };
  const actions = {
    "sales:ALL": () => onMissed("own", "ALL"), "sales:counted": () => onMissed("own", "counted"),
    "sales:deferred": () => onMissed("own", "deferred"), "sales:pending": () => onMissed("own", "pending"),
    "sales:lost": () => onMissed("own", "lost"), "sales:excluded": () => onMissed("own", "excluded"),
    tiers: onTiers, team: onTeam || onBreakdown, fixed: onFixed, bonus: onBonusAdd, breakdown: onBreakdown,
  };
  const icons = { chevron: <ChevronRight size={15} />, pencil: <Pencil size={13} />, plus: <Plus size={15} /> };
  const tierPill = <span className="vr-pill" title="Comptée ce mois-ci grâce au palier atteint, même si le client n’a pas encore payé">au palier</span>;
  const lineView = (l) => {
    if (l.kind === "note") {
      return (
        <div key={l.key} data-line={l.key} className="vr-ticket-line note static">
          <span className="vr-ticket-label">{tierNote(l.tier, money)}</span>
        </div>
      );
    }
    const amount = typeof l.amount === "string" ? l.amount : `${l.sign ? `${l.sign} ` : ""}${money(l.amount)}`;
    const remove = l.action === "bonus-remove";
    const run = remove ? null : actions[l.action];
    const onClick = run && (() => { setClicked({ key: l.key, action: l.action }); run(); });
    const Tag = onClick ? "button" : "div";
    // Ligne des ventes affichées à droite : marquée, sauf « toutes » (aucun filtre) et les sous-lignes de même action.
    const isActive = marked(l.key, l.action) && active !== "sales:ALL" && !(l.kind === "sub" && l.action === "team");
    const dot = dotOf(l);
    const dotView = <span className={`vr-dot${dot?.held ? " held" : ""}`} aria-hidden="true" style={dot ? { "--seg": `var(--vr-seg-${dot.seg})` } : { visibility: "hidden" }} />;
    return (
      <Tag key={l.key} {...(onClick ? { type: "button", onClick, disabled: l.disabled, "aria-pressed": isActive || undefined } : {})} data-line={l.key}
        className={`vr-ticket-line${l.kind ? ` ${l.kind}` : ""}${onClick ? "" : " static"}${isActive ? " active" : ""}`}>
        {l.kind === "sub" ? (
          <span className="vr-ticket-label">
            {dotView}{l.label}{l.count && <span className="vr-ticket-count vr-num">{l.count}</span>}{l.detail && <small>{l.detail}</small>}{l.pill && tierPill}
            {l.attention && <span className="vr-pay-pills"><span className="vr-pill attention">{l.attention}</span></span>}
          </span>
        ) : (
          // Article de ticket : le libellé et ses pointillés sur la ligne du montant, le nombre de ventes et le détail dessous.
          <span className="vr-ticket-label item">
            <span className="vr-ticket-name">
              {dotView}{l.label}{l.pill && tierPill}
              {l.attention && <span className="vr-pay-pills"><span className="vr-pill attention">{l.attention}</span></span>}
            </span>
            {(l.count || l.detail) && (
              <span className="vr-ticket-meta">{l.count && <span className="vr-ticket-count vr-num">{l.count}</span>}{l.detail && <small>{l.detail}</small>}</span>
            )}
          </span>
        )}
        <b className={`vr-ticket-amount vr-num${l.struck ? " struck" : ""}`}>
          <Glide id={`${l.key}|${amount}`} {...glide(2)}>{l.struck ? <s>{amount}</s> : amount}</Glide>
        </b>
        <span className="vr-ticket-go">
          {remove ? <IconButton label={`Retirer ${l.label}`} onClick={() => onBonusRemove(l.bonus)}><Trash2 size={13} /></IconButton> : icons[l.icon]}
        </span>
      </Tag>
    );
  };
  const hasCaisse = ownCaisse.length > 0 || teamCaisse.length > 0 || carried?.count > 0;
  return (
    <section ref={stickyColumn} className="vr-card vr-calc-card" aria-label="Calcul du mois">
      <h3 className="vr-bilan-title">Du fixe au net</h3>
      <div className="vr-ticket">
        {ticket.lines.flatMap((l, i, all) => (all[i - 1]?.key === "globale"
          ? [<span key="to-net" className="vr-pay-group vr-ticket-group">De la Rém. globale au versé</span>, lineView(l)]
          : [lineView(l)]))}
      </div>
      <div className="vr-calc-caisse">
        <span className="vr-pay-group">En caisse</span>
        <div className="vr-pay-lines">
          {!hasCaisse && <div className="vr-pay-none">Rien en caisse : tous les clients ont payé.</div>}
          {ownCaisse.length > 0 && <span className="vr-pay-subgroup">Ventes du mois</span>}
          {ownCaisse}
          {teamCaisse.length > 0 && <span className="vr-pay-subgroup">Part d’équipe du mois</span>}
          {teamCaisse}
          {carried?.count > 0 && <span className="vr-pay-subgroup">Mois d’avant, pas encore payées</span>}
          {carriedLine(carried?.own, "own", "Ses ventes")}
          {carriedLine(carried?.team, "team", "Part d’équipe")}
        </div>
        {(ownLost.length > 0 || teamLost.length > 0) && (
          <>
            <span className="vr-pay-group">Hors rémunération</span>
            <div className="vr-pay-lines">{ownLost}{teamLost}</div>
          </>
        )}
      </div>
      {model.statementTier && (model.statementTier.reached || model.statementTier.frozen || model.statementTier.mode) && (
        <div className="vr-bilan-tier">
          <TierMode tier={model.statementTier} pending={tierPending} onChoose={onTierMode} />
          {model.statementTier.reached && model.statementTier.above && !model.statementTier.mode && (
            <TierValidate tier={model.statementTier} pending={tierPending} onChoose={onTierValidate} />
          )}
        </div>
      )}
    </section>
  );
}

// Palier du mois choisi à la main, même pour un mois déjà versé (dev 08/12/2026 : retomber sur ce qui a été versé) :
// selon la règle (ou la paie versée), palier appliqué (toutes les ventes du mois versées ce mois-là), ou sans palier
// (chaque vente au paiement du client). Le serveur recalcule la Rém. nette et la Caisse.
const TIER_MODES = [[null, "Selon la règle"], ["tier", "Palier appliqué"], ["paid", "Sans palier"]];
function TierMode({ tier, pending, onChoose }) {
  const busy = !!pending;
  const current = busy && "mode" in pending ? pending.mode : tier.mode || null;
  return (
    <div className={`vr-tier-mode${busy ? " busy" : ""}`} role="radiogroup" aria-label="Palier du mois">
      <span className="vr-kicker">{tier.reached ? `Palier ${tier.reached.sales} ventes` : "Palier"}</span>
      <div className="vr-segments">
        {TIER_MODES.map(([key, name]) => (
          <button type="button" role="radio" aria-checked={current === key} key={name} disabled={busy}
            className={`vr-segment ${current === key ? "active" : ""}`} onClick={() => current !== key && onChoose?.(key)}>
            {current === key && <span className="vr-segment-active" />}
            <span>{name}</span>
          </button>
        ))}
        {busy && <span className="vr-tier-validate-spinner" role="status" aria-label="Recalcul en cours" />}
      </div>
    </div>
  );
}

// Palier dépassé : toutes les ventes du mois sont validées par défaut ; Paul peut le désactiver pour cette personne
// (dev 30/11/2026). Le choix s'affiche tout de suite ; le serveur recalcule ensuite la Rém. nette et la Caisse.
function TierValidate({ tier, pending, onChoose }) {
  const busy = !!pending;
  const on = busy && "value" in pending ? pending.value : !!tier.validate;
  const toggle = (next) => { if (!busy) onChoose?.(next); };
  return (
    <label className={`vr-tier-validate${busy ? " busy" : ""}`}>
      <span className="vr-switch">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)}
          aria-label="Valider toutes les ventes du mois" />
        <span aria-hidden="true" />
      </span>
      <span className="vr-tier-validate-text">
        <b>Valider toutes les ventes du mois</b>
        <small>{busy ? "Recalcul de la Rém. nette…" : `Palier ${tier.reached.sales} ventes dépassé`}</small>
      </span>
      {busy && <span className="vr-tier-validate-spinner" role="status" aria-label="Recalcul en cours" />}
    </label>
  );
}
