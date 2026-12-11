import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MotionStill, useMotionPrefs } from './motion.js';

// Dev 10/12/2026 : « le card noir en premier, il va s'ouvrir […] comme le foldable design de l'Apple Duo », puis « on voit
// déjà une partie du parc avant que ça se déplie », « un moment de transition très bien fait, où t'as jamais
// l'information », enfin « il y a toujours des glitches… les parties d'en bas attendent que l'animation finisse…
// assez rapide et smooth ». Comme sur le Duo (reconstitutions lues le 10/12 : empirical.health,
// taby1on/iphone-duo-simulator, akashtdev/iphone-duo-animation), l'image ne bouge pas avec le volet : elle reste à sa
// place, comme derrière une vitre, et c'est le volet qui passe devant elle.
// Mouvement (dev 10/12/2026 : « plus rapide… respecter les règles du motion design… les effets les plus beaux sont
// subtils ») :
//   · le panneau fermé se pose (courbe du style Owner) : la moitié gauche, nette (le titre, le stock, les résiliés) ;
//   · le volet se lève : opaque, de la couleur du panneau, il couvre la moitié gauche en se décollant, tourne autour de
//     la charnière du milieu en venant un peu vers soi et se pose à droite, puis s'efface sur le contenu. Pendant ce
//     temps le contenu se floute et s'assombrit : on ne lit rien à moitié ; il redevient net quand le volet se pose.
//     Un seul mouvement, sans ressort, d'où dérivent l'angle, le bord découvert, le flou et le recentrage ;
//     (dev 10/12/2026 : « juste le timing de l'ouverture un peu plus smooth ») le bord du volet est déjà ralenti aux deux
//     bouts par la projection (− cos de l'angle) : sur la courbe d'étirement, très lente au départ et à l'arrivée, il
//     traversait d'un coup (170 ms, 10 px/ms au plus fort). En `ease-in-out`, symétrique et plus douce, il traverse en
//     300 ms à moins de moitié de cette vitesse, et se pose au moment où il s'efface ;
//   · la suite de la page (Finance, Produit, Délais, Équipe) monte dès que le volet part, bloc après bloc (70 ms) ;
//   · ouvert : il ne reste rien de l'animation. Mouvement réduit : ouvert d'emblée.
// Ce qui faisait glitcher (mesuré dans WebKit le 10/12) : le volet translucide débordait du panneau en perspective et
// dessinait une frange grise sur le fond clair ; le flou laissait voir ce fond sur les bords ; la fin annulait
// l'animation avant que React ne passe à « ouvert », d'où une image du panneau refermé ; la suite de la page
// attendait un rendu de toute la page en pleine ouverture. Désormais : volet opaque (il ne s'efface qu'à plat),
// écran doublé de la couleur du panneau, animations retirées dans le même rendu que « ouvert », et la suite de la
// page animée par le navigateur, sans rendu React pendant l'ouverture.
// On attend les derniers chiffres connus (lecture du disque, quelques millisecondes) pour que le panneau fermé les
// montre ; sans eux, il s'ouvre quand même après un court instant.
const WAIT_MS = 400;       // au plus, l'attente des derniers chiffres connus
const ARRIVE_MS = 320;     // le panneau fermé se pose
const SHOW_MS = 160;       // son opacité, plus courte que son mouvement : il ne passe pas par un gris
const START_MS = 220;      // le volet part : le temps de lire le panneau fermé
const SWING_MS = 720;      // ouverture du volet
// Les deux fondus tiennent dans les premiers et derniers degrés de la rotation : translucide, le volet ne déborde pas.
const FLAP_IN_MS = 100;    // le volet apparaît encore à plat, sans déborder du panneau
const FLAP_OUT_MS = 120;   // il s'efface en se posant : la moitié droite se lit pendant qu'il finit de tourner
const TRAIL_MS = 480;      // un bloc de la suite de la page monte
const TRAIL_GAP_MS = 70;   // écart entre deux blocs (style Owner)
const EASE = 'cubic-bezier(.22, 1, .36, 1)';   // courbe du style Owner
const GLIDE = 'ease-in-out';                   // ouverture du volet : symétrique, sans à-coup au milieu
const PERSPECTIVE = 6000;  // px : le volet vient un peu vers soi, sans envahir la page
const BLUR = 12;           // px, au plus fort
const DIM = 0.4;           // assombrissement au plus fort
const PUSH = 0.015;        // le contenu fermé est un peu plus près, il se pose à sa taille en s'ouvrant
const SHADOW = 40;         // px : marge rendue à l'ombre du panneau à la pose
const STEPS = 24;

const angle = (k) => (Math.PI * k) / STEPS;
// Voile (flou, ombre) : monte avec le volet, reste jusqu'à l'approche de la pose, puis se lève.
const veil = (k) => { const s = Math.sin(angle(k)); return k <= STEPS / 2 ? s : s ** 0.6; };
// Bord libre du volet vu de face, depuis la charnière, en fraction de la demi-largeur (positif : à droite).
const edgeAt = (k, half) => (-Math.cos(angle(k)) * PERSPECTIVE) / (PERSPECTIVE - half * Math.sin(angle(k)));

// `trail(root)` : les blocs qui suivent le panneau dans la page et montent pendant qu'il s'ouvre.
export default function Unfold({ children, ready = true, trail }) {
  const { reduce } = useMotionPrefs();
  const [phase, setPhase] = useState(() => (reduce ? 'open' : ready ? 'folding' : 'waiting'));
  const root = useRef(null);
  useEffect(() => {
    if (phase !== 'waiting') return undefined;
    if (ready) { setPhase('folding'); return undefined; }
    const timer = setTimeout(() => setPhase('folding'), WAIT_MS);
    return () => clearTimeout(timer);
  }, [phase, ready]);

  useLayoutEffect(() => {
    if (phase !== 'folding') return undefined;
    const el = root.current;
    const part = (name) => el.querySelector(`.an-fold-${name}`);
    const half = el.offsetWidth / 2;
    const radius = getComputedStyle(el).getPropertyValue('--an-radius').trim() || '22px';
    const swing = { duration: SWING_MS, delay: START_MS, easing: GLIDE, fill: 'both' };
    const frames = (fn) => Array.from({ length: STEPS + 1 }, (_, k) => fn(k));
    // Ce que le volet découvre : la moitié gauche, puis la droite jusqu'au bord libre ; à la pose, l'ombre du panneau revient.
    const clip = (k) => {
      if (k === STEPS) return `inset(-${SHADOW}px -${SHADOW}px -${SHADOW}px -${SHADOW}px round ${radius})`;
      const right = half * (1 - Math.max(0, Math.min(1, edgeAt(k, half))));
      return `inset(0px ${right.toFixed(1)}px 0px 0px round ${radius})`;
    };
    const runs = [
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SHOW_MS, easing: EASE, fill: 'both' }),
      el.animate([{ transform: 'translateY(10px) scale(.985)' }, { transform: 'none' }], { duration: ARRIVE_MS, easing: EASE, fill: 'both' }),
      part('stage').animate([{ transform: 'translateX(25%)' }, { transform: 'translateX(0)' }], swing),
      part('flap').animate([{ transform: `perspective(${PERSPECTIVE}px) rotateY(0deg)` }, { transform: `perspective(${PERSPECTIVE}px) rotateY(180deg)` }], swing),
      part('flap').animate([{ opacity: 0 }, { opacity: 1, offset: FLAP_IN_MS / SWING_MS }, { opacity: 1, offset: 1 - FLAP_OUT_MS / SWING_MS }, { opacity: 0 }],
        { duration: SWING_MS, delay: START_MS, easing: 'linear', fill: 'both' }),
      part('hinge').animate(frames((k) => ({ opacity: Math.max(0, 1 - Math.abs(k / STEPS - 0.5) * 6) })), swing),
      part('screen').animate(frames((k) => ({ clipPath: clip(k) })), swing),
      part('lens').animate(frames((k) => ({
        filter: `blur(${(BLUR * veil(k)).toFixed(2)}px) brightness(${(1 - DIM * veil(k)).toFixed(3)})`,
        transform: `scale(${(1 + PUSH * Math.cos(angle(k) / 2)).toFixed(4)})`,
      })), swing),
      ...(trail?.(el) ?? []).map((node, i) => node.animate(
        [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
        { duration: TRAIL_MS, delay: START_MS + i * TRAIL_GAP_MS, easing: EASE, fill: 'both' },
      )),
    ];
    // Les animations restent sur leur dernière image jusqu'au rendu « ouvert » ; elles sont retirées dans ce même
    // rendu (nettoyage ci-dessous), jamais avant : aucune image du panneau refermé entre les deux.
    let done = false;
    Promise.all(runs.map((a) => a.finished.catch(() => null))).then(() => { if (!done) setPhase('open'); });
    return () => { done = true; runs.forEach((a) => a.cancel()); };
    // Une seule ouverture par arrivée sur la page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const moving = phase !== 'open';
  return (
    <div ref={root} className={`an-fold is-${phase}`}>
      <div className="an-fold-stage">
        <div className="an-fold-screen">
          <div className="an-fold-lens"><MotionStill on={moving}>{children}</MotionStill></div>
        </div>
        {phase === 'folding' && (
          <div className="an-fold-glass" aria-hidden="true">
            <div className="an-fold-flap" />
            <div className="an-fold-hinge" />
          </div>
        )}
      </div>
    </div>
  );
}
