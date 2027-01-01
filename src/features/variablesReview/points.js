// Écarts possibles d'un mois, avant que la paie soit faite (dev 31/12/2026 : « lui donner le résultat qu'on a, puis lui
// dire là où potentiellement peuvent être les écarts, un peu plus subtilement »). Logique pure, sans React (points.test.js).
// Un point vit dans le brouillon, sous « point:<AAAA-MM>:<nom> » :
//   { period, order, person, label, why, lines: [{ contractId, kind: "own" | "team" }], unpaid,
//     options: [{ id, label, effect: -1 | 0 | 1, set: { <clé de réglage>: valeur | null } }], assumed, answer }
// - options : les deux façons de compter les lignes ; effect : ce que l'option fait au net par rapport au calcul de départ
//   (−1 : les lignes en moins, 1 : en plus) ; unpaid : seules les lignes pas encore payées pèsent ;
// - choisir applique les réglages de l'option (« sale:<contrat> », « team:<contrat> », relevé « crm:… »), les mêmes que
//   ceux de la page : le serveur recalcule. assumed : l'option comptée tant que personne n'a choisi ; answer : la choisie.
import { Rational } from "./calculation.js";

export const POINT_PREFIX = "point:";
const ZERO = Rational.from("0");
const isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const times = (amount, effect) => (effect > 0 ? amount : effect < 0 ? ZERO.sub(amount) : ZERO);

// Points du mois, dans l'ordre. Un point illisible est ignoré : la paie suit les réglages en place.
export function pointsOf(draft, period) {
  return Object.entries(draft?.settings || {})
    .filter(([key, p]) => key.startsWith(POINT_PREFIX) && isMap(p) && p.period === period && typeof p.label === "string"
      && typeof p.person === "string" && Array.isArray(p.lines) && Array.isArray(p.options) && p.options.length > 1
      && p.options.every((o) => o?.id && o.label && isMap(o.set)) && p.options.some((o) => o.id === p.assumed))
    .map(([key, p]) => {
      const answer = p.options.find((o) => o.id === p.answer) || null;
      return { ...p, key, answer, applied: answer || p.options.find((o) => o.id === p.assumed) };
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key));
}

export const openPoints = (points) => points.filter((p) => !p.answer);

// Un réglage de relevé se complète (null retire le champ) ; les autres se remplacent en entier (null les retire).
function patch(settings, key, value) {
  const next = { ...settings };
  if (key.startsWith("crm:") && isMap(value)) {
    const merged = { ...next[key] };
    for (const [field, v] of Object.entries(value)) {
      if (v === null) delete merged[field];
      else merged[field] = v;
    }
    if (Object.keys(merged).length) next[key] = merged;
    else delete next[key];
  } else if (value === null) delete next[key];
  else next[key] = value;
  return next;
}

// Réglages du brouillon une fois l'option choisie. Chaque option porte les mêmes clés : en changer défait la précédente.
export function settlePoint(settings, key, optionId) {
  const point = settings?.[key];
  const option = point?.options?.find((o) => o.id === optionId);
  if (!option) return settings;
  const next = Object.entries(option.set).reduce((all, [k, v]) => patch(all, k, v), settings);
  return { ...next, [key]: { ...point, answer: optionId } };
}

// Lignes d'un point, lues dans la source : la vente, ou la part d'équipe sur cette vente.
export function pointLines(point, source, calculator) {
  const byContract = new Map((source.entries || []).map((e) => [e.contractId, e]));
  return point.lines.flatMap((line) => {
    const entry = byContract.get(line.contractId);
    const ref = line.kind === "team" ? entry?.teamCell : entry?.amountCell;
    if (!ref) return [];
    try {
      return [{ client: entry.client, amount: calculator.value(ref), paidOn: entry.paidOn || null, kind: line.kind || "own",
        seller: line.kind === "team" ? entry.person : null, contractId: line.contractId }];
    } catch {
      return [];   // montant illisible : la ligne ne pèse pas
    }
  }).filter((l) => !(point.unpaid && l.paidOn));
}

// Le point prêt à afficher : ses lignes, et pour chaque option la différence avec ce qui est compté maintenant.
// delta : l'écart possible, c'est-à-dire la différence de la première option qui n'est pas comptée.
export function readPoint(point, source, calculator) {
  const lines = pointLines(point, source, calculator);
  const sum = lines.reduce((total, l) => total.add(l.amount), ZERO);
  const now = times(sum, point.applied.effect);
  const options = point.options.map((o) => ({ ...o, delta: times(sum, o.effect).sub(now) }));
  return { ...point, lines, options, delta: options.find((o) => o.id !== point.applied.id).delta };
}
