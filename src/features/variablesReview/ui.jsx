import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, motion as Motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { InfoTip } from "./InfoTip.jsx";
import { EXIT } from "./motion.js";

export const IconButton = ({ label, children, className = "", ...props }) => (
  <button type="button" className={`vr-icon ${className}`} aria-label={label} title={label} {...props}>
    {children}
  </button>
);

// Mouvement (dev 08/12/2026 : « une pensée un peu plus motion design, la manière dont on va ouvrir le card, qui va
// se déployer, la manière dont les informations vont s'afficher ») : la fenêtre naît du bouton qui l'ouvre. Sa carte part
// de la forme du bouton (position, taille, rayon et teinte) et s'étire jusqu'à sa vraie taille, courbe douce sans ressort ;
// le voile s'assombrit en même temps. Quand la carte est presque posée, le contenu monte de 10 px en cascade : titre, puis
// chaque bloc, puis les boutons. À la fermeture, le contenu s'efface et la carte revole dans son bouton. Sans bouton connu
// (ouverture par le code), la carte monte de 16 px. Mouvement réduit : simple fondu.
// Courbe d'étirement validée le 07/12 (« ease in, ease out ») : départ et arrivée doux, aucun dépassement.
const STRETCH = [0.6, 0, 0.2, 1];
const DEPLOY = { duration: 0.5, ease: STRETCH };
const STOW = { duration: 0.42, ease: STRETCH };
const RADIUS = 16;

// Dernier bouton pressé : la fenêtre s'ouvre depuis lui (Safari ne donne pas le focus à un bouton cliqué).
let lastPress = null;
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.("button, a, [role='button']");
    lastPress = el ? { el, at: performance.now() } : null;
  }, true);
}
const findTrigger = () => {
  const pressed = lastPress && lastPress.el.isConnected && performance.now() - lastPress.at < 1500 ? lastPress.el : null;
  const el = pressed || document.activeElement;
  if (!el || el === document.body || !el.isConnected) return null;
  return el.querySelector("[data-deploy-from]") || el;
};
// Forme du bouton dans le repère de la carte.
const shapeOf = (el, frame) => {
  const t = el.getBoundingClientRect(),
    f = frame.getBoundingClientRect(),
    style = getComputedStyle(el),
    bg = style.backgroundColor;
  return {
    left: t.left - f.left, top: t.top - f.top, width: t.width, height: t.height,
    borderRadius: Math.min(parseFloat(style.borderTopLeftRadius) || 0, t.width / 2, t.height / 2),
    backgroundColor: bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent" ? bg : null,
  };
};

export function Modal({ title, subtitle, info, onClose, children, wide = false }) {
  const container = useRef(null),
    frame = useRef(null),
    shell = useRef(null),
    reduce = useReducedMotion(),
    [trigger] = useState(findTrigger),
    [deploying, setDeploying] = useState(!reduce);
  useLayoutEffect(() => {
    // Défilement bloqué avant de mesurer : la barre qui disparaît élargit la fenêtre du navigateur.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const s = shell.current,
      f = frame.current,
      card = getComputedStyle(s).backgroundColor,
      settle = () => Object.assign(s.style, { left: "0px", top: "0px", width: "100%", height: "100%", borderRadius: `${RADIUS}px`, backgroundColor: "" });
    let controls;
    if (reduce || !trigger) {
      controls = animate(s, reduce ? { opacity: [0, 1] } : { opacity: [0, 1], y: [16, 0] }, reduce ? { duration: 0.15 } : DEPLOY);
    } else {
      const from = shapeOf(trigger, f);
      Object.assign(s.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: `${from.borderRadius}px` });
      controls = animate(s, {
        left: [from.left, 0], top: [from.top, 0], width: [from.width, f.offsetWidth], height: [from.height, f.offsetHeight],
        borderRadius: [from.borderRadius, RADIUS], backgroundColor: [from.backgroundColor || card, card],
      }, DEPLOY);
      controls.then(settle);
    }
    const done = setTimeout(() => setDeploying(false), 1000);
    return () => { controls.stop(); settle(); clearTimeout(done); document.body.style.overflow = overflow; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- une seule ouverture par fenêtre
  // Rangement : relu au moment de fermer (le bouton peut avoir disparu, la carte avoir changé de hauteur).
  const stow = useCallback(() => {
    const s = shell.current, f = frame.current;
    if (reduce || !trigger?.isConnected || !s || !f) return { opacity: 0, transition: EXIT };
    const to = shapeOf(trigger, f);
    return {
      left: [0, to.left], top: [0, to.top], width: [f.offsetWidth, to.width], height: [f.offsetHeight, to.height],
      borderRadius: [RADIUS, to.borderRadius], backgroundColor: [getComputedStyle(s).backgroundColor, to.backgroundColor || getComputedStyle(s).backgroundColor],
      transition: { ...STOW, delay: 0.08 },
    };
  }, [reduce, trigger]);
  useEffect(() => {
    const previous = document.activeElement;
    const focusable = () => [
      ...container.current.querySelectorAll(
        "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]",
      ),
    ];
    // Champ déjà focalisé par autoFocus (React ne pose pas l'attribut) : on le garde ;
    // sinon le premier élément du contenu, jamais le (i) ni la croix de l'en-tête.
    if (!container.current.contains(document.activeElement))
      (focusable().find((el) => !el.closest("header")) || focusable()[0])?.focus();
    const trap = (e) => {
      if (e.key !== "Tab") return;
      const items = focusable(),
        first = items[0],
        last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    const el = container.current;
    el.addEventListener("keydown", trap);
    return () => {
      el.removeEventListener("keydown", trap);
      previous?.focus?.();
    };
  }, []);
  return (
    <div className="vr-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <Motion.div
        className="vr-backdrop"
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: reduce ? 0.15 : 0.4, ease: STRETCH } }}
        exit={{ opacity: 0, transition: reduce ? EXIT : { ...STOW, delay: 0.08 } }}
      />
      <div ref={frame} className={`vr-dialog-frame ${wide ? "wide" : ""}`}>
        <Motion.div ref={shell} className="vr-dialog-shell" aria-hidden="true" custom={stow} variants={{ stow: (fn) => fn() }} exit="stow" />
        <Motion.section
          ref={container}
          className={`vr-dialog ${deploying ? "deploy" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
          initial={reduce ? { opacity: 0 } : false}
          animate={{ opacity: 1, transition: { duration: 0.15 } }}
          exit={{ opacity: 0, transition: { duration: 0.12, ease: "linear" } }}
        >
          <header>
            <div>
              <h2>{title}{info && <InfoTip label={`À propos : ${title}`}>{info}</InfoTip>}</h2>
              {subtitle && <div className="vr-dialog-subtitle">{subtitle}</div>}
            </div>
            <IconButton label="Fermer" onClick={onClose}>
              <X size={18} />
            </IconButton>
          </header>
          {children}
        </Motion.section>
      </div>
    </div>
  );
}
