import React, { useEffect } from 'react';
import SalesNav from './SalesNav';
import './salesSpace.css';

// Squelette unique des trois pages de l'espace Sales (Équipe Sales / Setters, Enregistrement sales, Agenda des RDV) :
//   navigation entre les pages → titre au marqueur (+ onglets de la page à droite) → contenu.
// Le layout fixe les largeurs, les marges, le fond, les jetons de couleur (clair / sombre) et la police ; chaque page ne fournit que son contenu.
//   current  : 'sales_team' | 'sales_recordings' | 'acquisition_agenda'
//   actions  : onglets propres à la page (bascule de vue), rangés à droite du titre
//   inline   : posé dans un écran qui a déjà son fond et ses marges (onglet « Équipe Sales » du /ceo, tracking sheet) : sans panneau
//   showNav  : false pour une page posée dans un autre écran (enregistrements dans la tracking sheet) ; sans `title`, pas d'en-tête (fiche d'un sales)
const FONT_ID = 'rc-font-geist';
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap';

export default function SalesLayout({ current, title, actions, darkMode = false, inline = false, showNav = true, children }) {
  // Geist (comme la Performance Sales) : demandée une fois, à l'ouverture d'une de ces pages ; sans elle, Inter prend le relais.
  useEffect(() => {
    if (document.getElementById(FONT_ID)) return;
    const l = document.createElement('link');
    l.id = FONT_ID; l.rel = 'stylesheet'; l.href = FONT_HREF;
    document.head.appendChild(l);
  }, []);
  return (
    <div className={`sx-page${inline ? ' is-inline' : ''}${showNav ? '' : ' is-bare'}`}>
      <div className={`sx-root${darkMode ? ' is-dark' : ''}`}>
        {showNav ? <SalesNav current={current} /> : null}
        {title ? (
          <header className="sx-head">
            <h1 className="sx-title"><span>{title}</span></h1>
            {actions ? <div className="sx-actions">{actions}</div> : null}
          </header>
        ) : null}
        <div className="sx-body">{children}</div>
      </div>
    </div>
  );
}
