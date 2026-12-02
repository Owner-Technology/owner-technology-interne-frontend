// Corps d'un changement de formule ou de modalité (dev 2026-12-02). La mensualité saisie n'est jointe que si elle
// diffère de la grille : sinon le mois resterait recalculable par un futur changement de tranche.
const num = (v) => {
  const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const same = (a, b) => a != null && b != null && Math.abs(a - b) < 0.005;

export function contractBody(base, amounts, suggested) {
  const body = { ...base };
  for (const [entity, key] of [['owner', 'monthly_owner'], ['optilex', 'monthly_optilex']]) {
    const typed = num(amounts?.[entity]);
    if (typed != null && typed > 0 && !same(typed, suggested?.[entity])) body[key] = typed;
  }
  return body;
}
