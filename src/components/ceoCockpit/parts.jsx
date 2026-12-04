// Pièces communes des onglets du tableau de bord CEO : la carte, le petit chiffre, la présence aux RDV.
import { Reveal } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { pct1 } from './figures.js';

// Une carte se montre dès qu'elle entre dans l'écran (1 % de sa hauteur) : à l'ouverture, le haut de la rangée suivante
// se voit en bas de page et donne envie de descendre, au lieu d'un vide (une carte haute attendait 15 % de sa hauteur).
export const Box = ({ title, Icon, aside, tone, className = '', children }) => (
  <Reveal amount={0.01} className={`cp-box${tone ? ` is-${tone}` : ''} ${className}`}>
    <header className="cp-box-head">
      <span className="cp-box-title">{Icon && <span className="cp-box-icon"><Icon size={16} strokeWidth={2} /></span>}{title}</span>
      {aside}
    </header>
    {children}
  </Reveal>
);

export const Mini = ({ label, value, sub }) => (
  <div className="cp-mini">
    <span className="cp-mini-label">{label}</span>
    <span className="cp-mini-value fst-num">{value}</span>
    {sub && <span className="cp-mini-sub">{sub}</span>}
  </div>
);

// Présence aux RDV du mois (R1 et R2 dont la date tombe dans le mois), tous canaux ou un canal choisi.
const RDV_PARTS = [
  ['held', 'Honorés', '#4cc96f'], ['no_show', 'Absents', '#f0a3a0'], ['cancelled', 'Annulés', '#d8d3cb'],
  ['to_reschedule', 'À reprogrammer', '#e8e2d8'], ['to_qualify', 'À qualifier', '#f3dc8c'], ['upcoming', 'À venir', '#c7bce4'],
];

export function RdvBlock({ title, b }) {
  const parts = RDV_PARTS.filter(([k]) => b[k]);
  return (
    <div className="cp-rdv">
      <span className="cp-rdv-title">{title}</span>
      <div className="cp-rdv-big fst-num">{pct1(b.presence_pct)}<span className="cp-big-unit">de présence</span></div>
      <div className="cp-rdv-bar" aria-hidden="true">
        {parts.map(([k, , color]) => <i key={k} style={{ flexGrow: b[k], background: color }} />)}
      </div>
      <div className="cp-rdv-legend">
        {parts.map(([k, label, color]) => (
          <span key={k}><span className="cp-dot" style={{ background: color }} />{label}<b className="fst-num">{b[k]}</b></span>
        ))}
      </div>
    </div>
  );
}
