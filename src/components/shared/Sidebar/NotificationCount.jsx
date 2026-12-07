// Un compteur qui change rebondit, pour qu'on voie que le geste a été pris en compte (menu, onglet, île).
// Pas au premier affichage : seulement quand la valeur change sous les yeux.
import { useEffect, useRef } from "react";
// eslint-disable-next-line no-unused-vars -- motion utilisé via JSX (faux positif)
import { motion, useReducedMotion } from "framer-motion";
import { SPRING } from "./notificationMotion.js";

export default function Count({ value, className }) {
  const reduce = useReducedMotion();
  const shownOnce = useRef(false);
  useEffect(() => { shownOnce.current = true; }, []);
  return (
    <motion.span key={value} className={className} initial={shownOnce.current && !reduce ? { scale: 1.35 } : false} animate={{ scale: 1 }}
      transition={SPRING.bounce}>{value}</motion.span>
  );
}
