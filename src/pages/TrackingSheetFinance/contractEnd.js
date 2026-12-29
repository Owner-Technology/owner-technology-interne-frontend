// Fin de contrat : la durée en cours et les mois où un report « à la fin du contrat » arrive (direction finance,
// 23/12/2026). Les dates viennent du serveur (`contract_term`, `contract_end_slots` du profil) ; ici, seulement ce que
// l'écran en déduit.
import { scopedPeriodAmounts, shiftMonth } from './constants.js';

const periodKey = (p) => String(p.period).slice(0, 7);

// Total et encaissé de l'année de contrat en cours quand sa durée n'est plus celle par défaut : chaque volet a la sienne,
// parce qu'un report peut ne concerner que l'un des deux. Même règle qu'en douze mois : un mois absent de l'échéancier
// compte au dernier montant mensuel.
export const contractTermTotals = (periods, scope, term) => {
  let total = 0;
  let encaisse = 0;
  for (const entity of scope === 'global' ? ['owner', 'optilex'] : [scope]) {
    const span = term?.[entity];
    if (!span) continue;
    const byMonth = new Map((periods || []).map((p) => [periodKey(p), scopedPeriodAmounts(p, entity)]));
    let monthly = 0;
    for (let i = 0; i < span.months; i += 1) {
      const a = byMonth.get(shiftMonth(span.start, i));
      if (a) {
        total += a.expected;
        encaisse += a.received + a.receivedOverdue;
        if (a.expected > 0) monthly = a.expected;
      } else {
        total += monthly;
      }
    }
  }
  return { total, encaisse, restant: total - encaisse };
};

// Les mois d'arrivée, dans l'ordre des mois reportés : chacun le sien, à la suite.
export const endReportMonths = (firstSlot, count) => (
  firstSlot ? Array.from({ length: count }, (_, i) => shiftMonth(firstSlot, i)) : []
);

// Les mois du contrat que l'échéancier n'a pas encore : un report peut les viser, le serveur les crée à ce moment-là
// (équipe finance, 29/12/2026 : la liste s'arrêtait à mai 2027).
export const monthsToContractEnd = (lastKey, endKey) => {
  const out = [];
  if (!lastKey || !endKey) return out;
  for (let m = shiftMonth(lastKey, 1); m <= endKey; m = shiftMonth(m, 1)) out.push(m);
  return out;
};
