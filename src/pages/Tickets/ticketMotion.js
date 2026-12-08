// Mouvement des pages Tickets (dev 08/12/2026 : « améliorer le motion design, l'UI et l'UX ») : courbes Owner et petits
// outils partagés par la liste, la fiche, les fenêtres et l'espace invité.
// - Une fenêtre se range vers le bouton qui l'a ouverte (position retenue à l'ouverture, à défaut vers le bas), 300 ms,
//   courbe de rangement, échelle 0,08 ; le voile s'efface en même temps. Mouvement réduit : simple fondu.
// - Les cartes d'une liste arrivent en cascade (38 ms, 8 au plus) une seule fois ; celles qui partent glissent et se
//   referment, les autres remontent à leur place.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EASE } from '../../components/perfSales/motion.jsx';

export { EASE };
// Courbe de rangement : ce qui s'en va vers un endroit (fenêtre qui se replie, ligne retirée).
export const AWAY = [0.5, 0, 0.75, 0.25];

// Arrivée d'une carte de liste : montée de 8 px en fondu, cascade plafonnée ; départ : fondu sur place, la place se referme.
export const cardMotion = (index = 0, reduce = false) => ({
  initial: reduce ? { opacity: 0 } : { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: reduce ? 0.15 : 0.32, ease: EASE, delay: reduce ? 0 : Math.min(index, 8) * 0.038 } },
  exit: reduce ? { opacity: 0, transition: { duration: 0.12 } } : { opacity: 0, scale: 0.985, transition: { duration: 0.16, ease: AWAY } },
});

// Retrait d'une ligne (accès coupé) : teinte rouge, glissement à droite, puis la place se referme.
export const removeMotion = (reduce = false) => (reduce
  ? { opacity: 0, transition: { duration: 0.15 } }
  : {
    x: 56, opacity: 0, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0, backgroundColor: 'rgba(229, 72, 77, .08)',
    transition: {
      backgroundColor: { duration: 0.12 },
      x: { duration: 0.28, ease: AWAY, delay: 0.08 },
      opacity: { duration: 0.28, ease: AWAY, delay: 0.08 },
      height: { duration: 0.26, ease: EASE, delay: 0.26 },
      marginTop: { duration: 0.26, ease: EASE, delay: 0.26 },
      paddingTop: { duration: 0.26, ease: EASE, delay: 0.26 },
      paddingBottom: { duration: 0.26, ease: EASE, delay: 0.26 },
    },
  });

// Fenêtre qui se range vers son déclencheur : à poser sur la boîte de la fenêtre (`ref`) et à étaler dans ses props
// de mouvement (`initial`, `animate`, `exit`).
export function useFoldBack(reduce = false) {
  const ref = useRef(null);
  const trigger = useRef(null);
  const [to, setTo] = useState(null);
  if (trigger.current == null && typeof document !== 'undefined') {
    const el = document.activeElement;
    trigger.current = el && el !== document.body ? el.getBoundingClientRect() : false;
  }
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const from = trigger.current;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    setTo(from
      ? { x: from.left + from.width / 2 - cx, y: from.top + from.height / 2 - cy }
      : { x: 0, y: window.innerHeight - box.top });
  }, []);
  const motion = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.15 } }, exit: { opacity: 0, transition: { duration: 0.15 } } }
    : {
      initial: { opacity: 0, y: 14, scale: 0.985 },
      animate: { opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: 0.3, ease: EASE } },
      exit: { opacity: 0, x: to?.x ?? 0, y: to?.y ?? 60, scale: 0.08, transition: { duration: 0.3, ease: AWAY, opacity: { duration: 0.3, ease: [0.6, 0, 1, 1] } } },
    };
  return { ref, ...motion };
}

// L'heure qui avance : rafraîchit un « En cours depuis 3 h » chaque minute, sans rien recharger.
export function useNow(every = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

// Balises posées sur une page publique tant qu'elle est ouverte (jeton dans l'adresse : jamais transmis, jamais indexé).
export function useHeadMeta(tags) {
  const key = JSON.stringify(tags);
  useEffect(() => {
    const added = [];
    for (const [name, content] of Object.entries(JSON.parse(key))) {
      let el = document.head.querySelector(`meta[name="${name}"]`);
      const previous = el ? el.getAttribute('content') : null;
      if (!el) { el = document.createElement('meta'); el.setAttribute('name', name); document.head.appendChild(el); }
      el.setAttribute('content', content);
      added.push({ el, previous });
    }
    return () => added.forEach(({ el, previous }) => (previous == null ? el.remove() : el.setAttribute('content', previous)));
  }, [key]);
}

// Repli quand le presse-papiers est refusé (page non sécurisée, autorisation absente) : copie par une zone de texte cachée.
function copyBySelection(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  area.remove();
  return ok;
}

// Copie dans le presse-papiers avec un « Copié » qui revient seul.
export function useCopy(delay = 1600) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text) => {
    let done = false;
    try { await navigator.clipboard.writeText(text); done = true; } catch { done = copyBySelection(text); }
    if (done) {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), delay);
    }
    return done;
  }, [delay]);
  return [copied, copy];
}
