import { useState } from "react";
import { Calculator, ChevronRight, FileDown, History, Layers, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { money } from "./calculation.js";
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

// En-tête de la personne ouverte (comme la carte « Rentabilité » de la page Leads) : identité et actions, puis les
// trois chiffres côte à côte, du plus important au moins important : ce qui est versé ce mois, la Rém. globale, la Caisse.
// Mouvement : tout change dans la même image ; seul le chiffre versé roule, le reste glisse de quelques pixels.
export function PersonHero({
  source, row, model, error, figures, monthText, readingDay, entry, teamShare, settings,
  onCoefficients, onTiers, onHistory, onTierValidate, tierPending, onPayslip, payslipBusy = false,
}) {
  const from = entryOffset(entry, 6);
  const glide = (step) => ({ from, delay: step * GLIDE_STEP });
  const { ticket, globale, caisse } = figures;
  const teamCoefficients = Object.entries(CHANNELS)
    .filter(([key]) => settings.acquisition?.[key]?.team != null)
    .map(([key, name]) => `${decimalLabel(settings.acquisition[key].team)} ${name.toLowerCase()}`)
    .join(", ");
  const nextMonth = monthName(addMonths(row.statement.period, 1));
  return (
    <section className="vr-card vr-hero" aria-label="Rémunération du mois">
      <header className="vr-hero-head">
        <Glide id={`${row.person}|${monthText}`} className="vr-identity" {...glide(0)}>
          <ProfileAvatar source={source} person={row.person} className="large" />
          <span>
            <h2>{row.name}</h2>
            <span className="vr-identity-meta">{row.head ? "Head of sales" : "Sales"} · {monthText}</span>
          </span>
        </Glide>
        <div className="vr-person-actions">
          {onPayslip && !error && (
            <button type="button" className="vr-button" onClick={onPayslip} disabled={payslipBusy}>
              <FileDown size={14} />{payslipBusy ? "Préparation…" : "Relevé PDF"}
            </button>
          )}
          <button type="button" className="vr-button" onClick={onCoefficients}><SlidersHorizontal size={14} />Coefficients</button>
          <button type="button" className="vr-button" onClick={onTiers}><Layers size={14} />Fixe & paliers</button>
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
          <div className="vr-hero-figures">
            <div className="vr-figure main" data-figure="net">
              <span className="vr-kicker">Versé ce mois</span>
              <strong className="vr-num vr-total"><Roll id={money(model?.total ?? null)} direction={entry.direction}>{money(model?.total ?? null)}</Roll></strong>
              <small className="vr-figure-note">Rém. nette, versée le 1er {nextMonth}</small>
            </div>
            <div className="vr-figure" data-figure="globale">
              <span className="vr-kicker">Rém. globale</span>
              <strong className="vr-num vr-total"><Glide id={money(globale)} {...glide(1)}>{money(globale)}</Glide></strong>
              {ticket && (
                <small className="vr-figure-note vr-num">
                  <Glide id={`${row.person}|parts|${money(ticket.variable)}|${money(model.fixed)}|${money(model.bonuses)}`} {...glide(1)}>
                    <span className="vr-figure-part">Variable {money(ticket.variable)}</span> · <span className="vr-figure-part">fixe {money(model.fixed)}</span>
                    {model.bonuses.n !== 0n && <> · <span className="vr-figure-part">primes {money(model.bonuses)}</span></>}
                  </Glide>
                </small>
              )}
            </div>
            <div className="vr-figure" data-figure="caisse">
              <span className="vr-kicker">En caisse</span>
              <strong className="vr-num vr-total soft"><Glide id={money(caisse)} {...glide(1)}>{money(caisse)}</Glide></strong>
              <small className="vr-figure-note">pas encore payé par les clients, en cumul</small>
            </div>
          </div>
          {model?.statementTier?.reached && model.statementTier.above && (
            <TierValidate tier={model.statementTier} pending={tierPending} onChoose={onTierValidate} />
          )}
        </>
      )}
    </section>
  );
}

// Le calcul du mois, ligne à ligne, à côté des ventes : chaque ligne montre ses ventes dans le panneau de droite
// (filtre du tableau, part d'équipe) ou ouvre sa modification ; la ligne des ventes affichées est marquée (active).
// Dessous, le détail de la Caisse et des clients perdus.
export function PersonCalc({
  row, model, figures, entry, missed, carried, active,
  onTiers, onFixed, onBreakdown, onTeam, onMissed, onBonusAdd, onBonusRemove,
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
    return (
      <Tag key={l.key} {...(onClick ? { type: "button", onClick, disabled: l.disabled, "aria-pressed": isActive || undefined } : {})} data-line={l.key}
        className={`vr-ticket-line${l.kind ? ` ${l.kind}` : ""}${onClick ? "" : " static"}${isActive ? " active" : ""}`}>
        <span className="vr-ticket-label">
          {l.label}{l.count && <span className="vr-ticket-count vr-num">{l.count}</span>}{l.detail && <small>{l.detail}</small>}{l.pill && tierPill}
          {l.attention && <span className="vr-pay-pills"><span className="vr-pill attention">{l.attention}</span></span>}
        </span>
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
      <h3 className="vr-card-title"><Calculator size={15} strokeWidth={2.1} />Le calcul</h3>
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
    </section>
  );
}

// Palier dépassé : toutes les ventes du mois sont validées par défaut ; Paul peut le désactiver pour cette personne
// (dev 30/11/2026). Le choix s'affiche tout de suite ; le serveur recalcule ensuite la Rém. nette et la Caisse.
function TierValidate({ tier, pending, onChoose }) {
  const busy = !!pending;
  const on = busy ? pending.value : !!tier.validate;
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
