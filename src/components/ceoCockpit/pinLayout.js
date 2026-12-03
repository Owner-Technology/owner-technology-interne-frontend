// Place les étiquettes au-dessus d'une barre découpée en segments, sans qu'aucune ne chevauche une autre ni ne soit
// traversée par le trait d'une autre. Tout est en pixels, mesuré à l'écran.
// Une étiquette part du début de son segment et s'écrit vers la droite ; si elle n'y tient pas, elle s'écrit vers la
// gauche ; la dernière peut aussi se poser au bout de son segment. On retient le placement qui prend le moins d'étages.
const GAP = 12;    // entre deux étiquettes d'un même étage
const LINE = 6;    // autour du trait d'une étiquette plus haute
const EDGE = 2;    // tolérance au bord de la barre
const COST = { start: 0, tail: 1, back: 2, forced: 3 };

function choices(pin, width) {
  const out = [];
  if (pin.from + pin.w <= width + EDGE) out.push({ x: pin.from, end: false, l: pin.from, r: pin.from + pin.w, cost: COST.start });
  if (pin.last && pin.to - pin.w >= -EDGE) out.push({ x: pin.to, end: true, l: pin.to - pin.w, r: pin.to, cost: COST.tail });
  if (pin.from - pin.w >= -EDGE) out.push({ x: pin.from, end: true, l: pin.from - pin.w, r: pin.from, cost: COST.back });
  if (!out.length) {
    // Plus large que la place disponible des deux côtés : on la cale du côté où elle déborde le moins.
    const end = pin.from > width / 2;
    out.push({ x: pin.from, end, l: end ? pin.from - pin.w : pin.from, r: end ? pin.from : pin.from + pin.w, cost: COST.forced });
  }
  return out;
}

function clash(a, b) {
  if (a.level === b.level && a.l < b.r + GAP && b.l < a.r + GAP) return true;
  if (a.level > b.level && a.x > b.l - LINE && a.x < b.r + LINE) return true;   // le trait de a traverse b
  if (b.level > a.level && b.x > a.l - LINE && b.x < a.r + LINE) return true;
  return false;
}

const better = (a, b) => a.levels !== b.levels ? a.levels < b.levels : a.cost !== b.cost ? a.cost < b.cost : a.sum < b.sum;

// pins : [{ from, to, w, last }] dans l'ordre de la barre → [{ x, end, level }] dans le même ordre.
export function placePins(pins, width, maxLevel = 3) {
  const options = pins.map((p) => choices(p, width));
  const picked = [];
  let best = null;
  const walk = (i) => {
    if (i === pins.length) {
      const score = { levels: Math.max(0, ...picked.map((p) => p.level)), cost: picked.reduce((t, p) => t + p.cost, 0), sum: picked.reduce((t, p) => t + p.level, 0) };
      if (!best || better(score, best.score)) best = { score, picked: picked.map((p) => ({ x: p.x, end: p.end, level: p.level })) };
      return;
    }
    for (const option of options[i]) {
      for (let level = 0; level <= maxLevel; level += 1) {
        const candidate = { ...option, level };
        if (picked.some((p) => clash(p, candidate))) continue;
        picked.push(candidate);
        walk(i + 1);
        picked.pop();
      }
    }
  };
  walk(0);
  // Aucune solution sans chevauchement (barre très étroite) : un étage par étiquette, à tour de rôle.
  return best ? best.picked : options.map((o, i) => ({ x: o[0].x, end: o[0].end, level: i % (maxLevel + 1) }));
}
