import React, { useEffect } from 'react';
import SalesNav from './SalesNav';
import './salesSpace.css';

// Squelette unique des trois pages de l'espace Sales (Équipe Sales / Setters, Enregistrement sales, Agenda des RDV) :
//   titre au marqueur (+ onglets de la page à droite) → navigation entre les pages → contenu.
// Le layout fixe les marges, les jetons de couleur (clair / sombre) et la police ; chaque page ne fournit que son contenu. La largeur est
// celle de l'écran qui le porte, qui donne aussi le fond (CeoSalesSpaceView : .sx-space ; tracking sheet : son onglet).
//   current  : 'sales_team' | 'sales_recordings' | 'acquisition_agenda'
//   actions  : onglets propres à la page (bascule de vue), rangés à droite du titre
//   showNav  : false pour une page posée dans un autre écran (enregistrements dans la tracking sheet) ; sans `title`, pas d'en-tête (fiche d'un sales)
const FONT_ID = 'rc-font-geist';
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap';

export default function SalesLayout({ current, title, actions, darkMode = false, showNav = true, children }) {
  // Geist (comme la Performance Sales) : demandée une fois, à l'ouverture d'une de ces pages ; sans elle, Inter prend le relais.
  useEffect(() => {
    if (document.getElementById(FONT_ID)) return;
    const l = document.createElement('link');
    l.id = FONT_ID; l.rel = 'stylesheet'; l.href = FONT_HREF;
    document.head.appendChild(l);
  }, []);
  return (
    <div className={`sx-page${showNav ? '' : ' is-bare'}`}>
      <div className={`sx-root${darkMode ? ' is-dark' : ''}`}>
        {title ? (
          <header className="sx-head">
            <h1 className="sx-title"><span>{title}</span></h1>
            {actions ? <div className="sx-actions">{actions}</div> : null}
          </header>
        ) : null}
        {showNav ? <SalesNav current={current} /> : null}
        <div className="sx-body">{children}</div>
      </div>
    </div>
  );
}
