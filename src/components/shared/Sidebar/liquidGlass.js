// Verre liquide (dev 07/12/2026 : « c'est pas un vrai liquide glace ») : un vrai verre ne floute pas seulement ce qui
// passe dessous, il le déforme. Le bord d'une goutte est bombé : la lumière y est déviée vers le centre, et le fond s'y
// lit comprimé, comme dans une loupe. On calcule ici la carte de cette déviation pour une forme arrondie ; le
// navigateur l'applique au fond (filtre SVG feDisplacementMap passé à backdrop-filter).
// Seuls Chrome et Edge savent déformer le fond d'un élément ; Safari et Firefox gardent un verre dépoli soigné.

const GLASS_INDEX = 1.5;                                  // indice de réfraction du verre
const MAX_BEND = Math.tan(Math.PI / 2 - Math.asin(1 / GLASS_INDEX));

// Déviation de la lumière à la distance t du bord (0 = le bord, 1 = là où le verre redevient plat), de 0 à 1.
// Profil du bombé : un « squircle » convexe ; la pente donne l'angle d'entrée, la loi de Snell l'angle de sortie.
// La physique seule concentre tout sur deux ou trois pixels : à la taille de l'île on ne verrait qu'un trait. On
// l'élargit donc d'une retombée douce, pour que la bande déformée se lise sur les coins comme sur un vrai verre épais.
export function lensBend(t) {
  if (t >= 1) return 0;
  const u = 1 - Math.max(t, 0.002);
  const slope = (u ** 3) / ((1 - u ** 4) ** 0.75);
  const incoming = Math.atan(slope);
  const refracted = Math.asin(Math.sin(incoming) / GLASS_INDEX);
  const physical = Math.min(1, Math.tan(incoming - refracted) / MAX_BEND);
  return 0.45 * physical + 0.55 * u ** 2.4;
}

// Part de « cœur » à la distance t du bord : 0 sur le bord (le verre y reste net, c'est là qu'on voit la déformation),
// 1 au centre (léger dépoli, pour lire le texte posé dessus).
export function lensCore(t) {
  const k = Math.min(1, Math.max(0, (t - 0.3) / 0.5));
  return k * k * (3 - 2 * k);
}

// Pixels RGBA de la carte pour un rectangle arrondi (largeur, hauteur, rayon) dont le bombé fait `bezel` pixels.
// Rouge = décalage horizontal, vert = décalage vertical, 128 = aucun ; bleu = part de cœur dépoli (lensCore). Chaque
// point du bord va chercher son image plus loin vers l'intérieur (jamais hors de l'élément, où le navigateur n'a rien
// à montrer).
export function lensMapPixels(width, height, radius, bezel) {
  const w = Math.max(1, Math.round(width)); const h = Math.max(1, Math.round(height));
  const r = Math.min(radius, w / 2, h / 2);
  const px = new Uint8ClampedArray(w * h * 4);
  const hx = w / 2 - r; const hy = h / 2 - r;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2; const dy = y + 0.5 - h / 2;
      const qx = Math.abs(dx) - hx; const qy = Math.abs(dy) - hy;
      let inside; let nx = 0; let ny = 0;                 // distance au bord, et sa normale (vers l'extérieur)
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy);
        inside = r - len; nx = (qx / len) * Math.sign(dx); ny = (qy / len) * Math.sign(dy);
      } else if (qx > qy) { inside = r - qx; nx = Math.sign(dx); } else { inside = r - qy; ny = Math.sign(dy); }
      const bend = inside <= 0 ? 0 : lensBend(inside / bezel);
      const i = (y * w + x) * 4;
      px[i] = 128 - nx * bend * 127; px[i + 1] = 128 - ny * bend * 127; px[i + 2] = inside <= 0 ? 0 : lensCore(inside / bezel) * 255; px[i + 3] = 255;
    }
  }
  return { width: w, height: h, data: px };
}

const urls = new Map();
// La même carte, en image que le filtre SVG sait lire. Gardée en mémoire par taille.
export function lensMapURL(width, height, radius, bezel) {
  const key = `${Math.round(width)}x${Math.round(height)}r${Math.round(radius)}b${bezel}`;
  if (urls.has(key)) return urls.get(key);
  const map = lensMapPixels(width, height, radius, bezel);
  const canvas = document.createElement("canvas");
  canvas.width = map.width; canvas.height = map.height;
  canvas.getContext("2d").putImageData(new ImageData(map.data, map.width, map.height), 0, 0);
  const url = canvas.toDataURL("image/png");
  if (urls.size > 24) urls.clear();
  urls.set(key, url);
  return url;
}

// Chrome et Edge (moteur Chromium) : les seuls à appliquer un filtre SVG au fond. Safari accepte l'écriture sans rien
// afficher, donc on ne peut pas le demander au navigateur : on regarde le moteur.
export const canRefract = () => typeof navigator !== "undefined" && /Chrome\//.test(navigator.userAgent) && typeof document !== "undefined";
