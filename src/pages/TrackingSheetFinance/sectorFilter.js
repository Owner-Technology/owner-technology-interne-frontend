// Filtre « Secteur d'activité » du Suivi des paiements (dev 03/12/2026) : le secteur vient du board Owner / Opti'Lex.
// Clés du menu Filtre : « secteur:<secteur du board> », « secteur:none » quand il n'est pas renseigné.
// Les secteurs cochés se cumulent entre eux (l'un OU l'autre) et restreignent le reste des filtres (ET).
export const SECTOR_PREFIX = 'secteur:';

export const sectorKeyOf = (boardRow) => {
  const s = String(boardRow?.secteur_activite || '').trim();
  return s || 'none';
};

// Secteurs cochés, sans le préfixe.
export const sectorSelection = (filters) => {
  const out = new Set();
  for (const f of filters || []) {
    if (typeof f === 'string' && f.startsWith(SECTOR_PREFIX)) out.add(f.slice(SECTOR_PREFIX.length));
  }
  return out;
};

export const matchesSectors = (boardRow, sectors) => !sectors?.size || sectors.has(sectorKeyOf(boardRow));

// Options du menu : chaque secteur présent avec son volume, du plus fréquent au moins fréquent, « none » en dernier.
// `label` met en forme un secteur (orthographe du board).
export const sectorCounts = (boardRows, label = (s) => s) => {
  const counts = new Map();
  for (const br of boardRows) {
    const k = sectorKeyOf(br);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count, label: key === 'none' ? 'Non renseigné' : label(key) }))
    .sort((a, b) => (a.key === 'none') - (b.key === 'none') || b.count - a.count || a.label.localeCompare(b.label, 'fr'));
};
