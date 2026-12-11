// Pages encore en construction (dev 11/12/2026 : « à côté de Gestion des ads, tu vas mettre un point orange. Ça veut dire
// que c'est encore en construction ») : le menu pose un point orange à côté de leur nom. Une seule liste, par onglet du
// tableau de bord ; une page de « Mes pages » en hérite par son onglet (`tab`). Retirer la clé quand la page est finie.
const UNDER_CONSTRUCTION = new Set([
  "ads_management",      // Gestion des ads
  "perf_sales",          // Perf Sales
  "setters_stats",       // Perf Setters
  "sequences",           // Séquences email
  "financial_analysis",  // Analyse financière
  "variables",           // Variables Sales
]);

export const isUnderConstruction = (tab) => UNDER_CONSTRUCTION.has(tab);
