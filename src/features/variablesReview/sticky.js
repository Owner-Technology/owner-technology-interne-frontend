// Colonne collante qui ne piège jamais le défilement (dev 03/12/2026 : le calcul défilait dans sa propre boîte,
// coupé en bas, et la page semblait bloquée). Plus courte que l'écran, la colonne reste en haut ; plus haute, elle
// défile avec la page et s'arrête quand son bas arrive en bas de l'écran. Tout se lit en faisant défiler la page.
// S'utilise comme ref (React 19 : la fonction rendue est le nettoyage).
export function stickyColumn(el, gap = 16) {
  if (!el) return undefined;
  const place = () => el.style.setProperty("--vr-stick", `${Math.min(gap, window.innerHeight - el.offsetHeight - gap)}px`);
  place();
  const observer = new ResizeObserver(place);
  observer.observe(el);
  window.addEventListener("resize", place);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", place);
  };
}
