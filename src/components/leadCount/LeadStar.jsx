// L'astérisque des leads Ads Meta (dev 01/01/2027 : « mettre un petit astérisque dessus, et on voit le détail »), le même
// sur toutes les pages. Le chiffre reste celui de la page ; ici, seulement l'astérisque et sa bulle.
// Mouvement : la bulle monte de 4 px en fondu au survol, au focus ou au clic ; Échap la ferme ; fondu seul en mouvement réduit.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { leadCountRows } from './model.js';
import './leadStar.css';

const GAP = 8, MARGIN = 12;

// `nested` : posé dans un bouton (tuile, bloc de schéma), il laisse le clavier au bouton et répond au survol et au clic.
export default function LeadStar({ counted, nested = false }) {
  const rows = leadCountRows(counted);
  const id = useId();
  const anchor = useRef(null);
  const tip = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const close = useCallback(() => { setOpen(false); setPos(null); }, []);

  useLayoutEffect(() => {
    if (!open || !anchor.current || !tip.current) return;
    const a = anchor.current.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = tip.current;
    const above = a.top - h - GAP;
    setPos({ left: Math.min(Math.max(MARGIN, a.left + a.width / 2 - w / 2), window.innerWidth - w - MARGIN), top: above >= MARGIN ? above : a.bottom + GAP });
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('scroll', close, true); };
  }, [open, close]);

  if (!rows) return null;
  return (
    <>
      <span ref={anchor} className="lead-star" {...(nested ? { 'aria-hidden': true } : { role: 'button', tabIndex: 0, 'aria-label': 'Détail du nombre de leads', 'aria-describedby': open ? id : undefined })}
        onMouseEnter={() => setOpen(true)} onMouseLeave={close} onFocus={() => setOpen(true)} onBlur={close}
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); setOpen(true); } }}>*</span>
      {open && createPortal(
        <span ref={tip} id={id} role="tooltip" className={`lead-star-tip${pos ? ' is-in' : ''}`} style={pos || { left: 0, top: 0 }}>
          {rows.map((r) => <span key={r.key} className={r.total ? 'is-total' : undefined}><span>{r.label}</span><b>{r.value}</b></span>)}
        </span>, document.body)}
    </>
  );
}
