// Données de la barre du versé (PayBar.jsx) et des pastilles du bilan (PersonCard.jsx), tirées du ticket (ticket.js).
import { ZERO } from "./calculation.js";

export const SEGMENTS = ["month", "tier", "team", "fixed", "bonuses", "remainder"];
// Lignes « dont » attendues du client : hachurées dans le bilan comme sur la barre ; leur somme est la Caisse du mois.
export const HELD_LINES = new Set(["month-pending", "month-deferred", "team-later"]);

// Nom court de chaque part sur la barre ; « payée(s) » quand la ligne du bilan a aussi une part en caisse.
const SHORT = { month: "Commissions", tier: "Palier", team: "Part d’équipe", fixed: "Fixe", bonuses: "Primes", remainder: "Ajustements", before: "Ventes d’avant" };
const PAID = { month: "Commissions payées", team: "Part d’équipe payée" };

const amountOf = (l) => (l && typeof l.amount !== "string" ? l.amount : null);
const positive = (a) => a && a.toNumber() > 0;

// Règle : la barre est la Rém. nette puis la Caisse du mois. À gauche, d'un seul tenant, ce qui est versé le 1er,
// part par part dans l'ordre du bilan (la part payée des commissions et de la part d'équipe, palier, fixe, primes,
// ajustements, ventes d'avant) : sa somme est exactement la Rém. nette. À droite, hachurée, la part des commissions et
// de la part d'équipe que les clients n'ont pas encore payée : sa somme est exactement la Caisse du mois.
export function payBar(ticket) {
  if (!ticket) return null;
  const by = Object.fromEntries(ticket.lines.map((l) => [l.key, l]));
  const heldOf = (parent) => ticket.lines
    .filter((l) => HELD_LINES.has(l.key) && l.key.startsWith(`${parent}-`))
    .reduce((sum, l) => sum.add(amountOf(l) ?? ZERO), ZERO);
  const paid = [], held = [];
  for (const key of [...SEGMENTS, "before"]) {
    const line = by[key];
    const amount = amountOf(line);
    if (!amount) continue;
    const away = key === "month" || key === "team" ? heldOf(key) : ZERO;
    const kept = amount.sub(away);
    if (positive(kept)) paid.push({ key, seg: key, label: positive(away) ? PAID[key] : SHORT[key], amount: kept, action: line.action });
    if (positive(away)) held.push({ key: `${key}-held`, seg: key, label: `${SHORT[key]} en caisse`, amount: away, action: line.action, held: true });
  }
  const sum = (list) => list.reduce((s, p) => s.add(p.amount), ZERO);
  return { paid, held, net: sum(paid), caisse: sum(held), caisseLine: by.caisse };
}
