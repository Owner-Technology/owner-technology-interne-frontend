import { useState } from "react";
import { money } from "./calculation.js";
import { payBar } from "./payBarData.js";

// Barre du versé, en tête de la personne (dev 08/12/2026 : « c'est vraiment une bonne idée, on peut mieux la présenter »).
// Règle (payBarData.js) : à gauche, d'un seul tenant, ce qui est versé le 1er, part par part ; sa somme est la Rém.
// nette. À droite, hachurée, ce que les clients n'ont pas encore payé ; sa somme est la Caisse du mois.
// Couleurs : un dégradé d'encre par part, la même teinte que la pastille de sa ligne dans le bilan ; vert sourd pour
// les ventes d'avant ; la part en caisse garde la teinte de sa ligne, hachurée. Dessous, une légende chiffrée : chaque
// montant est celui d'une ligne du bilan, au centime près.
// Mouvement : les parts glissent à leur nouvelle largeur (0,6 s, courbe du style Owner) quand la personne ou le mois
// change ; survoler une part ou sa légende éteint les autres (0,15 s). Mouvement réduit : sans glissement.
export function PayBar({ ticket, onAction, nextMonth }) {
  const [focus, setFocus] = useState(null);
  const bar = payBar(ticket);
  if (!bar || bar.net.toNumber() + bar.caisse.toNumber() <= 0) return null;
  const hasHeld = bar.held.length > 0;
  const hover = (key) => ({ onMouseEnter: () => setFocus(key), onMouseLeave: () => setFocus(null), onFocus: () => setFocus(key), onBlur: () => setFocus(null) });
  const lit = (key) => (focus && focus !== key ? " dim" : "");
  const segment = (p, zone) => (
    <button key={p.key} type="button" className={`vr-paybar-seg${p.held ? " held" : ""}${lit(zone === "held" ? "caisse" : p.key)}`}
      style={{ flexGrow: p.amount.toNumber(), "--seg": `var(--vr-seg-${p.seg})` }} disabled={!p.action}
      title={`${p.label} · ${money(p.amount)}`} aria-label={`${p.label} ${money(p.amount)}`}
      onClick={() => onAction?.(p.action)} {...hover(zone === "held" ? "caisse" : p.key)} />
  );
  const key = (p) => (
    <li key={p.key}>
      <button type="button" className={`vr-paybar-key${lit(p.key)}`} disabled={!p.action} onClick={() => onAction?.(p.action)} {...hover(p.key)}>
        <i className={`vr-swatch${p.held ? " held" : ""}`} style={{ "--seg": `var(--vr-seg-${p.seg})` }} aria-hidden="true" />
        <span>{p.label}</span>
        <b className="vr-num">{money(p.amount)}</b>
      </button>
    </li>
  );
  const caisseKey = { key: "caisse", seg: "held", held: true, label: "Caisse du mois", amount: bar.caisse, action: bar.caisseLine?.action };
  return (
    <div className="vr-paybar">
      <div className="vr-paybar-zones">
        <div className="vr-paybar-zone" style={{ flexGrow: bar.net.toNumber() }}>
          <span className="vr-paybar-zone-label">Versé le 1er {nextMonth}</span>
          <div className="vr-paybar-track">{bar.paid.map((p) => segment(p, "paid"))}</div>
        </div>
        {hasHeld && (
          <div className="vr-paybar-zone held" style={{ flexGrow: bar.caisse.toNumber() }}>
            <span className="vr-paybar-zone-label">Caisse du mois</span>
            <div className="vr-paybar-track">{bar.held.map((p) => segment(p, "held"))}</div>
          </div>
        )}
      </div>
      <ul className="vr-paybar-legend">
        {bar.paid.map(key)}
        {hasHeld && key(caisseKey)}
      </ul>
    </div>
  );
}
