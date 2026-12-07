// La notification retirée entre dans la corbeille (dev 07/12/2026 : « tu vois la notification qui va dans la poubelle,
// un peu à la Apple, où t'as un stretch de l'information qui rentre dans la poubelle… comme on l'avait fait dans les
// tracking sheets »). Même mouvement que la fiche qui rejoint son onglet dans les tracking sheets : une copie de la carte
// s'étire, se pince, puis est aspirée par la corbeille, qui réagit à l'arrivée. La vraie carte, elle, referme sa place.
// Hors fil principal (WAAPI). Animations réduites : pas de vol, la carte s'efface (décidé par l'appelant).
const DURATION = 720;
const STAGGER = 45;         // départ groupé : chacune son tour
const MAX_FLOWN = 10;       // au-delà, le reste part avec la liste (il est hors de vue de toute façon)
export const FLY_LAND_MS = 560;   // la carte a disparu dans la corbeille : la corbeille réagit, son compteur monte

// Les couleurs de la carte viennent de ses ancêtres (menu ou île, clair ou sombre) : la copie les garde en refaisant leur
// chaîne de classes, sans boîte (`display: contents`).
function ghostOf(card, rect) {
  const copy = card.cloneNode(true);
  copy.removeAttribute("id");
  copy.classList.add("is-flying");
  // La police et la couleur du texte s'héritent de plus haut que les classes (la page) : prises sur la carte elle-même.
  const look = getComputedStyle(card);
  copy.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;margin:0;`
    + `font-family:${look.fontFamily};font-size:${look.fontSize};line-height:${look.lineHeight};color:${look.color};`;
  let root = copy;
  for (let a = card.parentElement; a && a !== document.body; a = a.parentElement) {
    const shell = document.createElement("div");
    if (typeof a.className === "string") shell.className = a.className;
    shell.classList.add("sb-notif-ghost");
    shell.appendChild(root);
    root = shell;
  }
  root.setAttribute("aria-hidden", "true");
  return { root, copy };
}

// `cards` : les cartes qui partent, dans l'ordre ; `bin` : la corbeille. Rend celles qui volent (les autres sont hors de
// vue) ; `onLand` est appelé une fois par carte arrivée.
export function flyToBin(cards, bin, onLand = () => {}) {
  if (!bin || typeof bin.animate !== "function") return [];
  const to = bin.getBoundingClientRect();
  const view = bin.closest(".sb-notif-panel")?.querySelector(".sb-notif-list")?.getBoundingClientRect();
  const flown = [];
  for (const card of cards) {
    if (flown.length >= MAX_FLOWN) break;
    const rect = card.getBoundingClientRect();
    // Seulement ce qu'on a sous les yeux : une carte à moitié sortie de la liste déborderait sur l'en-tête.
    const seen = view ? Math.min(rect.bottom, view.bottom) - Math.max(rect.top, view.top) : rect.height;
    if (!rect.height || seen < rect.height * 0.6) continue;
    const { root, copy } = ghostOf(card, rect);
    const dx = to.left + to.width / 2 - (rect.left + rect.width / 2);
    const dy = to.top + to.height / 2 - (rect.top + rect.height / 2);
    const at = (x, y, tilt, sx, sy) => `perspective(600px) translate3d(${dx * x}px, ${dy * y}px, 0) rotateX(${tilt}deg) scaleX(${sx}) scaleY(${sy})`;
    document.body.appendChild(root);
    const delay = flown.length * STAGGER;
    // Temps 1 : la carte s'étire en hauteur et se pince (elle « prend son élan ») ; temps 2 : l'entonnoir vers la corbeille.
    const flight = copy.animate([
      { transform: at(0, 0, 0, 1, 1), opacity: 1 },
      { transform: at(0, 0.005, 6, 0.96, 1.18), opacity: 1, offset: 0.06 },
      { transform: at(0, 0.01, 12, 0.91, 1.28), opacity: 1, offset: 0.13 },
      { transform: at(0.04, 0.04, 16, 0.86, 1.18), opacity: 1, offset: 0.2 },
      { transform: at(0.22, 0.14, 24, 0.62, 0.82), opacity: 0.97, offset: 0.32 },
      { transform: at(0.48, 0.34, 36, 0.32, 0.55), opacity: 0.92, offset: 0.46 },
      { transform: at(0.74, 0.6, 46, 0.11, 0.28), opacity: 0.7, offset: 0.62 },
      { transform: at(0.91, 0.84, 54, 0.03, 0.1), opacity: 0.35, offset: 0.78 },
      { transform: at(1, 1, 60, 0.01, 0.02), opacity: 0.08 },
    ], { duration: DURATION, delay, easing: "cubic-bezier(0.22, 0, 0.68, 0.35)", fill: "both" });
    const end = () => root.remove();
    flight.onfinish = end;
    flight.oncancel = end;
    setTimeout(() => {
      onLand();
      // La corbeille « avale » : elle se gonfle et se repose.
      bin.animate([{ transform: "scale(1)" }, { transform: "scale(1.32)", offset: 0.35 }, { transform: "scale(1)" }],
        { duration: 380, easing: "cubic-bezier(.22, 1, .36, 1)" });
    }, delay + FLY_LAND_MS);
    flown.push(card);
  }
  return flown;
}
