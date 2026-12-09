import { useEffect, useRef } from "react";

// Clavier d'une fenêtre : la page derrière ne défile plus, le focus entre dans la fenêtre et n'en sort pas (Tab),
// Échap ferme (sauf si un champ l'a déjà pris : `preventDefault`), le focus revient au déclencheur à la fermeture.
// `onClose` est lu au moment du geste : une fonction recréée à chaque rendu ne relance rien.
export function useDialogKeys(ref, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus({ preventScroll: true });
    const key = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented) close.current();
      if (e.key !== "Tab" || !ref.current) return;
      const focusable = [
        ...ref.current.querySelectorAll(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ),
      ].filter(
        (el) => el.getClientRects().length && !el.closest("fieldset[disabled]"),
      );
      const first = focusable[0],
        last = focusable.at(-1);
      if (
        e.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === ref.current)
      ) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      prev?.focus?.({ preventScroll: true });
    };
  }, [ref]);
}
