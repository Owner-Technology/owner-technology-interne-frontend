// Palette des pages CEO et du menu de gauche (clair / sombre). Sortie de CeoDashboard.jsx le 09/11/2026 pour que
// le menu de gauche s'affiche sur n'importe quelle page sans charger le tableau de bord CEO. Les neutres lisent les couleurs
// de référence (src/styles/tokens.css, dev 08/12/2026), qui passent d'elles-mêmes en sombre avec la classe dark-mode.
export const getColors = (dark) => ({
  bg: 'var(--o-card)',
  surface: 'var(--o-page)',
  border: 'var(--o-line)',
  text: 'var(--o-ink)',
  muted: 'var(--o-muted)',
  subtle: 'var(--o-hover)',
  secondary: 'var(--o-ink-2)',
  accent: dark ? '#7c8adb' : '#5b6abf',
  shadow: dark ? '0 1px 3px rgba(0,0,0,0.2), 0 4px 16px rgba(0,0,0,0.15)' : '0 1px 2px rgba(0,0,0,0.04), 0 4px 12px rgba(0,0,0,0.03)',
});
