import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { useMotionPrefs } from './motion.js';
import { canRefract, lensMap } from '../shared/Sidebar/liquidGlass.js';

// Bulle de détail : le calcul, la source, la ventilation d'un chiffre. Une ligne = { label, value } ;
// une part = { kind: 'part', sign, label, value } ; son résultat = { kind: 'total', label, value } ;
// une explication = { note }.
// Dev 10/12/2026 : le détail s'ouvre AU CLIC (ou Entrée, Espace), jamais au passage de la souris, et reste
// ouvert jusqu'à un clic ailleurs, un second clic ou Échap. Un seul ouvert à la fois. Au survol, seul le
// fond du chiffre se réchauffe pour dire qu'il s'ouvre. La bulle naît du chiffre : sous lui
// (au-dessus seulement près du bas de l'écran, sur une hauteur fixe pour que toute une rangée
// tranche pareil). Rendue dans un portail pour échapper aux cadres masqués ; suit le défilement.
// Dev 10/12/2026 : « quelque chose de transparent, un peu comme l'île des notifications… pas une boîte ». La bulle est
// en verre liquide, le même que l'île (shared/Sidebar/liquidGlass.js) : sur Chrome et Edge, le fond est dévié sur son
// bord bombé ; ailleurs, bord clair et cœur dépoli. Pas de pointe : elle grandit depuis le chiffre.
// Mouvement : elle s'ouvre en 0,2 s (courbe du style Owner) en grandissant de 0,96 à 1 depuis le chiffre, et se range
// en 0,12 s. Le verre suit l'opacité couche par couche (une opacité sur la bulle entière couperait le fond qu'il dévie).
// Mouvement réduit : simple fondu.
const ROOM_BELOW = 230;
const GAP = 10;
const OPEN = { duration: 0.2, ease: [0.22, 1, 0.36, 1] };
const CLOSE = { duration: 0.12, ease: [0.4, 0, 1, 1] };
const BEZEL = 14;   // px : largeur du bord bombé
const DEPTH = 1.2;  // relief du bord (1,5 sur l'île, plus grande)

// Le filtre qui dévie le fond sur le bord (Chromium seulement, voir canRefract).
function LensFilter({ id, w, h, r }) {
  const map = lensMap(w, h, r, Math.min(BEZEL, r), DEPTH);
  return (
    <svg className="an-glass-defs" aria-hidden="true" width="0" height="0">
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={map.url} x="0" y="0" width={w} height={h} preserveAspectRatio="none" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale={map.scale} xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

export default function Bubble({ rows, title, children, className = '', dark = false, align = 'center' }) {
  const anchorRef = useRef(null);
  const bubbleRef = useRef(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, placement: 'bottom' });
  const { reduce } = useMotionPrefs();
  const hasRows = Array.isArray(rows) && rows.length > 0;
  const [lens] = useState(canRefract);
  const [glass, setGlass] = useState(null);
  const filterId = `an-glass-${id.replace(/[^a-zA-Z0-9]/g, '')}`;

  const recompute = useCallback(() => {
    const a = anchorRef.current;
    if (!a) return;
    const target = a.firstElementChild || a;
    const r = target.getBoundingClientRect();
    const w = bubbleRef.current?.offsetWidth ?? 240;
    const placement = window.innerHeight - r.bottom < ROOM_BELOW ? 'top' : 'bottom';
    let left = align === 'start' ? r.left + Math.min(w / 2, r.width / 2) : align === 'end' ? r.right - Math.min(w / 2, r.width / 2) : r.left + r.width / 2;
    left = Math.max(w / 2 + 8, Math.min(window.innerWidth - w / 2 - 8, left));
    setPos(placement === 'bottom' ? { top: r.bottom + GAP, left, placement } : { bottom: window.innerHeight - r.top + GAP, left, placement });
  }, [align]);

  useEffect(() => {
    if (!open) return undefined;
    recompute();
    const raf = requestAnimationFrame(recompute);
    const outside = (e) => {
      if (anchorRef.current?.contains(e.target) || bubbleRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); anchorRef.current?.focus(); } };
    window.addEventListener('scroll', recompute, true);
    window.addEventListener('resize', recompute);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', recompute, true);
      window.removeEventListener('resize', recompute);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, recompute]);

  // La carte du bord se calcule à la taille de la bulle ouverte (largeur, hauteur, rayon).
  useLayoutEffect(() => {
    if (!open || !lens) return;
    const el = bubbleRef.current;
    if (!el) return;
    const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 16;
    setGlass((g) => (g && g.w === el.offsetWidth && g.h === el.offsetHeight ? g : { w: el.offsetWidth, h: el.offsetHeight, r }));
  }, [open, lens, rows, title]);

  // Le reflet suit le pointeur (sans re-rendu).
  const trackLight = (e) => {
    const el = bubbleRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--an-glass-mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--an-glass-my', `${e.clientY - r.top}px`);
  };

  if (!hasRows) return <div className={className}>{children}</div>;
  const below = pos.placement === 'bottom';
  const lines = rows.filter((row) => row.label != null);
  const toggle = () => setOpen((o) => !o);
  return (
    <div
      ref={anchorRef}
      className={`an-bubble-anchor${open ? ' is-open' : ''} ${className}`}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      aria-controls={open ? id : undefined}
      onClick={toggle}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
    >
      {children}
      {createPortal(
        <AnimatePresence>
          {open && (
            <Motion.div
              ref={bubbleRef}
              id={id}
              role="dialog"
              aria-label={title || 'Détail'}
              className={`an-bubble an-bubble--${pos.placement}${dark ? ' is-dark' : ''}${lens && glass ? ' has-lens' : ''}`}
              style={{ top: pos.top, bottom: pos.bottom, left: pos.left, transformOrigin: below ? 'center top' : 'center bottom' }}
              initial={reduce ? { x: '-50%', '--an-glass-o': 0 } : { x: '-50%', '--an-glass-o': 0, y: below ? -4 : 4, scale: 0.96 }}
              animate={{ x: '-50%', '--an-glass-o': 1, y: 0, scale: 1, transition: reduce ? { duration: 0.15 } : OPEN }}
              exit={reduce ? { '--an-glass-o': 0, transition: CLOSE } : { '--an-glass-o': 0, y: below ? -3 : 3, scale: 0.98, transition: CLOSE }}
              onPointerMove={trackLight}
              // Rendue dans un portail, la bulle reste dans l'arbre React du chiffre : sans cela, un clic ou une
              // touche dans la bulle remonterait jusqu'à lui et la refermerait.
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
            >
              {lens && glass && <LensFilter id={filterId} w={glass.w} h={glass.h} r={glass.r} />}
              <span className="an-glass-lens" aria-hidden="true" style={lens && glass ? { backdropFilter: `blur(8px) url(#${filterId}) saturate(1.7) brightness(1.04)` } : undefined} />
              <span className="an-glass-core" aria-hidden="true" />
              <span className="an-glass-tint" aria-hidden="true" />
              <span className="an-glass-spec" aria-hidden="true" />
              <span className="an-glass-glow" aria-hidden="true" />
              <div className="an-bubble-body">
                {title && <div className="an-bubble-title">{title}</div>}
                {lines.map((row) => (
                  <div key={`${row.kind || 'row'}-${row.label}`} className={`an-bubble-row${row.kind ? ` an-bubble-row--${row.kind}` : ''}`}>
                    <span>{row.sign && <i className="an-bubble-sign" aria-hidden="true">{row.sign}</i>}{row.label}</span>
                    <strong>{row.value}</strong>
                  </div>
                ))}
                {rows.filter((row) => row.note).map((row, i) => <p key={`note-${i}`} className="an-bubble-note">{row.note}</p>)}
              </div>
            </Motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
