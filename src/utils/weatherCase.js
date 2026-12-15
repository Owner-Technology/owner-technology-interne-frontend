// tile / ink : tuile pastel et encre de la fenêtre « Faire le point sur le client » (palette du dev, 29/10/2026 :
// sauge, citron, pêche, corail, mauve).
export const WEATHER = {
  5: { label: 'Satisfait', description: 'Client satisfait, aucun signal d’alerte.', color: '#16824a', bg: '#eaf7ef', tile: '#d6ead4', ink: '#3f7f4b' },
  4: { label: 'À surveiller', description: 'Pas de mécontentement exprimé, mais présence de signaux faibles : manque de visibilité, délais, incompréhension du service ou faible perception de la valeur.', color: '#956500', bg: '#fff7df', tile: '#fef3b0', ink: '#8f6f00' },
  3: { label: 'Mécontent', description: 'Insatisfaction exprimée ou expérience dégradée.', color: '#bd5912', bg: '#fff0e4', tile: '#ffd6a5', ink: '#b45d14' },
  2: { label: 'Critique', description: 'Forte insatisfaction, perte de confiance ou risque de résiliation.', color: '#c33434', bg: '#fff0f0', tile: '#ffc1b6', ink: '#bf4436' },
};
// Les notes qu'on peut poser, de la meilleure à la plus basse. Le niveau 1 « Résiliation » est retiré (CEO 09/12/2026,
// dev 15/12/2026) : une résiliation se lit dans l'état du client, pas dans sa météo. Le serveur range toute note 1 en
// Critique ; `weatherLevel` fait de même à l'affichage pour une note 1 qui lui aurait échappé.
export const WEATHER_LEVELS = [5, 4, 3, 2];
const weatherLevel = (score) => (score === 1 ? 2 : score);
export const QUALIFICATION_FIELDS = [
  ['reason', 'Motif', 'Quel est le problème ?'],
  ['expectation', 'Attente client', 'Que souhaite le client ?'],
  ['actions', 'Action à envisager', 'Quelle action proposez-vous ?'],
];
export function weatherPresentation(score, context) {
  if (!score) return null;
  if (context?.version === 2) return WEATHER[weatherLevel(score)];
  return score <= 2 ? { ...WEATHER[2], legacy: true } : score === 3 ? { ...WEATHER[3], legacy: true } : { ...WEATHER[5], legacy: true };
}
export function qualificationComplete(score, form) {
  return !!score && (score > 3 || QUALIFICATION_FIELDS.every(([key]) => !!form?.[key]?.trim()));
}

export function weatherFilter(score, context) {
  if (score == null) return 'none';
  return context?.version === 2 ? String(weatherLevel(score)) : score <= 2 ? '2' : score === 3 ? '3' : '5';
}

export function weatherRatingLabel(score, context) {
  const presentation = weatherPresentation(score, context);
  if (!presentation) return "À noter";
  return presentation.legacy
    ? `${presentation.label} · ancienne échelle ${score}/5`
    : `${weatherLevel(score)}/5 · ${presentation.label}`;
}
