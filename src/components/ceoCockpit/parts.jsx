// Pièces communes des onglets du tableau de bord CEO : la carte et le petit chiffre.
import { Reveal } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';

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
