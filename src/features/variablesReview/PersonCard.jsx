import { useEffect, useState } from "react";
import { motion as Motion } from "framer-motion";
import { ChevronRight, FileDown, History, Layers, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { money } from "./calculation.js";
import { InfoTip } from "./InfoTip.jsx";
import { entryOffset, GLIDE_STEP, SPRING_UI } from "./motion.js";
import { CHANNELS, decimalLabel, monthName } from "./presentation.js";
import { StatusIcon } from "./StatusIcon.jsx";
import { ticketLines, tierNote } from "./ticket.js";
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

// Carte de la personne ouverte, comme la feuille de paie « Apports d'affaires » (dev 30/11/2026) :
// - « Rém. globale » : fixe, primes, commissions de toutes les ventes signées dans le mois (payées ou non) et, pour
//   un head, sa part sur les ventes de son équipe signées dans le mois ; clients perdus exclus ;
// - « Caisse » : ce que les clients n'ont pas encore payé, en cumul comme la feuille de paie : les ventes du mois
//   (payées un mois suivant, ou pas encore payées) et ce qui reste des mois d'avant (carried) ; versé avec la paie
//   du mois où le client paie ;
// - « Rém. nette » : versée pour le mois = Rém. globale − Caisse du mois + ventes d'avant payées ce mois ;
// - clients perdus : hors des trois chiffres, listés sous la Caisse.
// Chaque ligne ouvre sa modification ou les ventes concernées ; les règles ne valent que pour ce mois.
// Mouvement : tout change dans la même image ; seul le grand total roule, l'identité et les
// valeurs secondaires glissent de quelques pixels, décalées de 30 ms. Une valeur inchangée ne bouge pas.
export function PersonCard({
  source, row, model, error, settings, monthText, readingDay, entry, teamShare, missed, gross, carried,
  onCoefficients, onTiers, onHistory, onFixed, onBreakdown, onTeam, onMissed, onBonusAdd, onBonusRemove, onCheckRules, onTierValidate,
  onPayslip, payslipBusy = false,
}) {
  const from = entryOffset(entry, 6);
  const glide = (step) => ({ from, delay: step * GLIDE_STEP });
  const period = row.statement.period;
  const fixedMissing = !!model?.fixedCell && row.statement.fixedNeedsReview && model.fixed.n === 0n;
  const bonuses = settings.bonuses || [];
  const teamCoefficients = Object.entries(CHANNELS)
    .filter(([key]) => settings.acquisition?.[key]?.team != null)
    .map(([key, name]) => `${decimalLabel(settings.acquisition[key].team)} ${name.toLowerCase()}`)
    .join(", ");
  const missedLines = (groups, scope, statuses) => statuses.filter((status) => groups[status].count > 0).map((status) => {
    const group = groups[status], { tone } = MISSED[status], amount = money(group.amount);
    const label = status === "deferred" && group.months.length === 1
      ? `Payées en ${monthName(group.months[0], period)}` : MISSED[status].label;
    return (
      <Glide as="div" key={`${scope}|${status}`} id={`${row.person}|${scope}|${status}|${group.count}|${amount}`} className="vr-missed-item" {...glide(2)}>
        <button type="button" className="vr-pay-line" data-missed={`${scope}-${status}`} onClick={() => onMissed(scope, status)}>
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
  // Ticket du mois : lignes calculées par ticketLines (même source que le relevé PDF), branchées ici sur les actions
  // de la carte (ventes concernées, paliers, fixe, primes, détail de la rémunération).
  const ticket = model && gross ? ticketLines({ period, model, gross, teamShare, missed, bonuses, fixedMissing }) : null;
  const globale = ticket ? ticket.globale : model?.total;
  // Caisse en cumul : ventes du mois pas encore payées + ce qui reste des mois d'avant.
  const caisse = ticket ? (carried ? ticket.caisse.amount.add(carried.amount) : ticket.caisse.amount) : null;
  const carriedLine = (group, scope, label) => group && group.count > 0 && (
    <Glide as="div" key={`carried|${scope}`} id={`${row.person}|carried|${scope}|${group.count}|${money(group.amount)}`} className="vr-missed-item" {...glide(2)}>
      <div className="vr-pay-line static" data-carried={scope}>
        <span className="vr-pay-label"><StatusIcon tone="waiting" size={14} />{label}<small>{plural(group.count, "vente")}</small></span>
        <b className="vr-num">{money(group.amount)}</b>
        <span />
      </div>
    </Glide>
  );
  const actions = {
    "sales:ALL": () => onMissed("own", "ALL"), "sales:counted": () => onMissed("own", "counted"),
    "sales:deferred": () => onMissed("own", "deferred"), "sales:pending": () => onMissed("own", "pending"),
    "sales:lost": () => onMissed("own", "lost"), tiers: onTiers, team: onTeam || onBreakdown, fixed: onFixed,
    bonus: onBonusAdd, breakdown: onBreakdown,
  };
  const icons = { chevron: <ChevronRight size={15} />, pencil: <Pencil size={13} />, plus: <Plus size={15} /> };
  const tierPill = <span className="vr-pill" title="Comptée ce mois-ci grâce au palier atteint, même si le client n’a pas encore payé">au palier</span>;
  const lineView = (l) => {
    if (l.kind === "choice") return <TierChoice key={l.key} line={l} onChoose={onTierValidate} />;
    if (l.kind === "note") {
      return (
        <div key={l.key} data-line={l.key} className="vr-ticket-line note static">
          <span className="vr-ticket-label">{tierNote(l.tier, money)}</span>
        </div>
      );
    }
    const amount = typeof l.amount === "string" ? l.amount : `${l.sign ? `${l.sign} ` : ""}${money(l.amount)}`;
    const remove = l.action === "bonus-remove";
    const onClick = remove ? null : actions[l.action];
    const Tag = onClick ? "button" : "div";
    return (
      <Tag key={l.key} {...(onClick ? { type: "button", onClick, disabled: l.disabled } : {})} data-line={l.key}
        className={`vr-ticket-line${l.kind ? ` ${l.kind}` : ""}${onClick ? "" : " static"}`}>
        <span className="vr-ticket-label">
          {l.label}{l.detail && <small> · {l.detail}</small>}{l.pill && tierPill}
          {l.attention && <span className="vr-pay-pills"><span className="vr-pill attention">{l.attention}</span></span>}
        </span>
        <span className="vr-ticket-count vr-num">{l.count}</span>
        <b className={`vr-ticket-amount vr-num${l.struck ? " struck" : ""}`}>
          <Glide id={`${l.key}|${amount}`} {...glide(2)}>{l.struck ? <s>{amount}</s> : amount}</Glide>
        </b>
        <span className="vr-ticket-go">
          {remove ? <IconButton label={`Retirer ${l.label}`} onClick={() => onBonusRemove(l.bonus)}><Trash2 size={13} /></IconButton> : icons[l.icon]}
        </span>
      </Tag>
    );
  };
  return (
    <section className="vr-card vr-person-card" aria-label="Rémunération du mois">
      <header className="vr-person-head">
        <Glide id={`${row.person}|${monthText}`} className="vr-identity" {...glide(0)}>
          <ProfileAvatar source={source} person={row.person} className="large" />
          <span>
            <h2>{row.name}</h2>
            <span className="vr-identity-meta">{row.head ? "Head of sales" : "Sales"} · {monthText}</span>
          </span>
        </Glide>
        <InfoTip label="À propos de ce calcul">
          <ul>
            <li>Rém. globale : fixe, primes et commissions de toutes les ventes signées dans le mois, payées ou non{teamShare ? ", avec la part d’équipe sur les ventes de l’équipe signées dans le mois" : ""}. Les clients perdus n’y sont pas.</li>
            <li>Caisse : ce que les clients n’ont pas encore payé, en cumul. Les ventes du mois dont la première échéance Owner n’est pas payée dans le mois, plus ce qui reste des mois d’avant ; versé avec la paie du mois où le client paie.</li>
            <li>Rém. nette : la Rém. globale moins la Caisse du mois, plus les ventes des mois d’avant payées ce mois ; versée le 1er du mois suivant.</li>
            <li>Rétractation actée au board : aucune commission, même si le client avait payé.</li>
            <li>Palier (ventes signées dans le mois, rétractations retirées) : dès qu’il est atteint, toutes ces ventes comptent ce mois-ci, payées ou non, et la personne touche au moins le palier (fixe et commissions compris) ; les primes s’ajoutent. Sous le premier palier, chaque vente compte au mois où le client paie.</li>
            <li>Commission : base × coefficient. Base : prix Owner de la grille / 12 pour 1-2 et 3-5 salariés ; à partir de 6 salariés en cold call, Ads et cold call setter, (total × 80 %) / 12, comme l’Excel. Ventes signées avant septembre 2026 : (total × 80 %) / 12 à toutes les tranches.</li>
            {teamShare && <li>Part d’équipe : chaque vente d’un membre de son équipe CRM, au mois où le client paie sa 1re échéance ; base de la vente × {teamCoefficients}.</li>}
            <li>Barème en vérification.</li>
            {readingDay && <li>Données CRM lues le {readingDay}.</li>}
          </ul>
        </InfoTip>
        <div className="vr-person-actions">
          {onPayslip && !error && (
            <button type="button" className="vr-button" onClick={onPayslip} disabled={payslipBusy}>
              <FileDown size={14} />{payslipBusy ? "Préparation…" : "Relevé PDF"}
            </button>
          )}
          <button type="button" className="vr-button" onClick={onCoefficients}><SlidersHorizontal size={14} />Coefficients</button>
          <button type="button" className="vr-button" onClick={onTiers}><Layers size={14} />Fixe & paliers</button>
          <IconButton label="Historique des modifications" onClick={onHistory}><History size={16} /></IconButton>
        </div>
      </header>

      {error ? (
        <div className="vr-error" role="alert">Calcul bloqué : {error}<button type="button" onClick={onCheckRules}>Vérifier les règles</button></div>
      ) : (
        <div className="vr-pay">
          <div className="vr-pay-side" data-side="paid">
            <div className="vr-pay-head duo">
              <div className="vr-figure">
                <span className="vr-kicker">Rém. globale</span>
                <strong className="vr-num vr-total"><Roll id={money(globale)} direction={entry.direction}>{money(globale)}</Roll></strong>
                {ticket && (
                  <small className="vr-figure-note vr-num">
                    <Glide id={`${row.person}|parts|${money(ticket.variable)}|${money(model.fixed)}|${money(model.bonuses)}`} {...glide(1)}>
                      Variable {money(ticket.variable)} · fixe {money(model.fixed)}{model.bonuses.n !== 0n && <> · primes {money(model.bonuses)}</>}
                    </Glide>
                  </small>
                )}
              </div>
              <div className="vr-figure">
                <span className="vr-kicker">Rém. nette</span>
                <strong className="vr-num vr-total"><Glide id={money(model?.total ?? null)} {...glide(1)}>{money(model?.total ?? null)}</Glide></strong>
                <small className="vr-figure-note">versée ce mois</small>
              </div>
            </div>
            <span className="vr-pay-group">Détail de la Rém. globale</span>
            <div className="vr-ticket">
              {ticket?.lines.flatMap((l, i, all) => (all[i - 1]?.key === "globale"
                ? [<span key="to-net" className="vr-pay-group vr-ticket-group">De la Rém. globale à la Rém. nette</span>, lineView(l)]
                : [lineView(l)]))}
            </div>
          </div>
          <div className="vr-pay-side missed" data-side="missed">
            <div className="vr-pay-head">
              <span className="vr-kicker">Caisse</span>
              <strong className="vr-num vr-total-missed"><Glide id={money(caisse)} {...glide(1)}>{money(caisse)}</Glide></strong>
              <small className="vr-figure-note">pas encore payé par les clients, en cumul</small>
            </div>
            <span className="vr-pay-group">Détail de la Caisse</span>
            <div className="vr-pay-lines">
              {!ownCaisse.length && !teamCaisse.length && !(carried?.count > 0) && <div className="vr-pay-none">Rien en caisse : tous les clients ont payé.</div>}
              {ownCaisse.length > 0 && <span className="vr-pay-group">Ventes du mois</span>}
              {ownCaisse}
              {teamCaisse.length > 0 && <span className="vr-pay-group">Part d’équipe du mois</span>}
              {teamCaisse}
              {carried?.count > 0 && <span className="vr-pay-group">Mois d’avant, pas encore payées</span>}
              {carriedLine(carried?.own, "own", "Ses ventes")}
              {carriedLine(carried?.team, "team", "Part d’équipe")}
              {(ownLost.length > 0 || teamLost.length > 0) && <span className="vr-pay-group">Hors rémunération</span>}
              {ownLost}
              {teamLost}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// Au-dessus du palier : Paul choisit ce qui est versé ce mois-ci. Le choix s'affiche tout de suite ; le serveur recalcule
// ensuite la Rém. nette et la Caisse.
const TIER_CHOICES = [["all", "Toutes les ventes du mois"], ["paid", "Ventes payées seulement"]];
function TierChoice({ line, onChoose }) {
  const [shown, setShown] = useState(line.choice);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setShown(line.choice); setBusy(false); }, [line.choice]);
  const choose = async (key) => {
    if (key === shown || busy) return;
    setShown(key);
    setBusy(true);
    const ok = await onChoose?.(key === "all");
    if (ok === false) setShown(line.choice);
    setBusy(false);
  };
  return (
    <div data-line={line.key} className="vr-ticket-line choice static">
      <span className="vr-ticket-label">{line.label}</span>
      <div className={`vr-segments vr-tier-choice${busy ? " busy" : ""}`} role="radiogroup" aria-label={line.label}>
        {TIER_CHOICES.map(([key, name]) => (
          <button type="button" role="radio" aria-checked={shown === key} key={key} disabled={busy}
            className={`vr-segment ${shown === key ? "active" : ""}`} onClick={() => choose(key)}>
            {shown === key && <Motion.span layoutId={`vr-tier-choice-${line.key}`} className="vr-segment-active" transition={SPRING_UI} />}
            <span>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
