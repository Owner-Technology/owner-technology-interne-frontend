// Verre liquide (dev 07/12/2026 : « c'est pas un vrai liquide glace », puis « la distorsion est fausse… c'est très
// documenté ») : un vrai verre ne floute pas seulement ce qui passe dessous, il le dévie. On suit ici la méthode
// documentée (« Liquid Glass in the Browser: Refraction with CSS and SVG », kube.io) :
//   1. le bord de l'île est bombé selon un profil de hauteur, le « squircle » convexe (transition douce vers le plat) ;
//   2. un rayon qui arrive droit sur ce bord est dévié par la loi de Snell (air 1 → verre 1,5) ; il ressort sous le
//      verre décalé de : hauteur du verre à cet endroit × tangente de l'angle de déviation ;
//   3. ce décalage est calculé une fois le long d'un rayon de l'île (127 points), ramené entre 0 et 1, puis reporté
//      tout autour de la forme, perpendiculairement au bord, dans une image : rouge = décalage horizontal, vert =
//      vertical, 128 = aucun ;
//   4. le navigateur applique cette image au fond (filtre SVG feDisplacementMap passé à backdrop-filter), avec pour
//      échelle le plus grand décalage, en pixels.
// Le décalage reste de l'ordre de la largeur du bord : le fond s'y lit comprimé, d'un seul tenant, comme au bord d'une
// goutte. (La première version poussait le fond à 84 px pour un bord de 17 : l'image s'y repliait et se dédoublait.)
// Seuls Chrome et Edge savent déformer le fond d'un élément ; Safari et Firefox gardent un verre dépoli soigné.

const GLASS_INDEX = 1.5;      // indice de réfraction du verre (l'air : 1)
const SAMPLES = 127;          // autant que de niveaux dans une couleur de l'image

// Hauteur du verre à la distance x du bord (0 = le bord, 1 = là où il devient plat), de 0 à 1 : squircle convexe.
export const lensHeight = (x) => (1 - (1 - Math.min(1, Math.max(0, x))) ** 4) ** 0.25;

// Décalage d'un rayon tombé à la distance x du bord, pour un verre dont l'épaisseur vaut `depth` fois la largeur du
// bord ; exprimé en largeurs de bord.
export function lensShift(x, depth = 1) {
  if (x <= 0 || x >= 1) return 0;
  const delta = 0.001;
  const slope = ((lensHeight(x + delta) - lensHeight(x - delta)) / (2 * delta)) * depth;   // pente de la surface
  const incoming = Math.atan(slope);                                    // angle du rayon avec la normale à la surface
  const refracted = Math.asin(Math.sin(incoming) / GLASS_INDEX);        // Snell : sin(i) = n · sin(r)
  return lensHeight(x) * depth * Math.tan(incoming - refracted);
}

const profiles = new Map();
// Le profil le long d'un rayon : `bend[k]` de 0 à 1 (k = 0 au bord), et `max`, le plus grand décalage en largeurs de bord.
export function lensProfile(depth = 1) {
  if (profiles.has(depth)) return profiles.get(depth);
  const raw = Array.from({ length: SAMPLES }, (_, k) => lensShift((k + 0.5) / SAMPLES, depth));
  const max = Math.max(...raw);
  const profile = { bend: raw.map((v) => v / max), max };
  profiles.set(depth, profile);
  return profile;
}
const bendAt = (profile, t) => {
  if (t >= 1 || t < 0) return 0;
  const at = t * SAMPLES - 0.5; const k = Math.max(0, Math.min(SAMPLES - 1, Math.floor(at))); const next = Math.min(SAMPLES - 1, k + 1);
  const mix = Math.max(0, Math.min(1, at - k));
  return profile.bend[k] * (1 - mix) + profile.bend[next] * mix;
};

// Pixels RGBA de la carte pour un rectangle arrondi (largeur, hauteur, rayon) dont le bord bombé fait `bezel` pixels.
// Chaque point du bord va chercher son image vers l'intérieur (jamais hors de l'élément, où le navigateur n'a rien à
// montrer). `scale` : le décalage maximal en pixels, à donner au filtre.
export function lensMapPixels(width, height, radius, bezel, depth = 1) {
  const w = Math.max(1, Math.round(width)); const h = Math.max(1, Math.round(height));
  const r = Math.min(radius, w / 2, h / 2);
  const edge = Math.max(1, Math.min(bezel, w / 2, h / 2));
  const profile = lensProfile(depth);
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
      const bend = inside <= 0 ? 0 : bendAt(profile, inside / edge);
      const i = (y * w + x) * 4;
      px[i] = 128 - nx * bend * 127; px[i + 1] = 128 - ny * bend * 127; px[i + 2] = 128; px[i + 3] = 255;
    }
  }
  return { width: w, height: h, data: px, scale: profile.max * edge * 2 };
}

const maps = new Map();
// La même carte, en image que le filtre SVG sait lire, et son échelle. Gardée en mémoire par taille.
// (L'échelle du filtre vaut deux fois le décalage maximal : une couleur va de -0,5 à +0,5 autour de 128.)
export function lensMap(width, height, radius, bezel, depth = 1) {
  const key = `${Math.round(width)}x${Math.round(height)}r${Math.round(radius)}b${bezel}d${depth}`;
  if (maps.has(key)) return maps.get(key);
  const map = lensMapPixels(width, height, radius, bezel, depth);
  const canvas = document.createElement("canvas");
  canvas.width = map.width; canvas.height = map.height;
  canvas.getContext("2d").putImageData(new ImageData(map.data, map.width, map.height), 0, 0);
  const out = { url: canvas.toDataURL("image/png"), scale: map.scale };
  if (maps.size > 24) maps.clear();
  maps.set(key, out);
  return out;
}

// Chrome et Edge (moteur Chromium) : les seuls à appliquer un filtre SVG au fond. Safari accepte l'écriture sans rien
// afficher, donc on ne peut pas le demander au navigateur : on regarde le moteur.
export const canRefract = () => typeof navigator !== "undefined" && /Chrome\//.test(navigator.userAgent) && typeof document !== "undefined";
