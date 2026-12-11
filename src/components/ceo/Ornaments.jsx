// Ornements antiques du dashboard CEO, dessinés en SVG (légers, nets à toute taille).
// Ils encadrent l'information, ils ne la concurrencent jamais : un filet, des cercles
// d'orbite en fond, une couronne de laurier.
import { motion } from 'framer-motion';
import { EASE_OUT } from './motion.js';

// Titre d'une section : le nom, au besoin la règle qui le borne (« Owner uniquement »), les réglages à droite.
// Plus de filet dessous (dev 10/12/2026) : l'espace sépare les sections, pas un trait.
export function Inscription({ children, sub, right }) {
  return (
    <div className="an-inscription-row">
      <div className="an-inscription">
        <h2>{children}</h2>
        {sub && <span className="an-inscription-sub">{sub}</span>}
      </div>
      {right && <div className="an-inscription-right">{right}</div>}
    </div>
  );
}

// Cercles d'orbite du panneau lapis (clin d'œil à la carte murale) : trois anneaux
// d'or et un arc, en rotation très lente et continue (boucle sans couture, linéaire).
export function Orbits({ reduce }) {
  return (
    <svg className={`an-orbits${reduce ? ' is-still' : ''}`} viewBox="0 0 400 400" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        <circle cx="200" cy="200" r="170" strokeOpacity="0.55" strokeDasharray="2 7" />
        <circle cx="200" cy="200" r="122" strokeOpacity="0.8" />
        <circle cx="200" cy="200" r="76" strokeOpacity="0.5" strokeDasharray="1 5" />
        <path d="M200 30 A170 170 0 0 1 370 200" strokeOpacity="0.95" strokeWidth="1.6" />
        <circle cx="370" cy="200" r="3.2" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}

// Chapiteau : deux traits d'angle qui « posent » un bloc sur sa base.
export function CornerTicks() {
  return (
    <span className="an-corners" aria-hidden="true">
      <i /><i /><i /><i />
    </span>
  );
}
