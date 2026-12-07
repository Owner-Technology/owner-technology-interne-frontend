// Mouvement des notifications : la règle unique (dev 07/12/2026 : « une animation, il y a toujours un in et un out…
// une manière de stretch, une manière de bounce quand il y a besoin, et tout ça très ease out… pas grossier »).
// Chaque élément a ici son entrée et sa sortie ; le menu, la liste et l'île ne décident rien eux-mêmes, ils prennent
// leur mouvement dans ce fichier. Les principes :
//   · tout arrive en ease-out (EASE) : départ franc, fin très douce, jamais d'à-coup ;
//   · une sortie reprend l'axe de l'entrée, en plus court ;
//   · ce qui est rangé par un geste (lu, retiré) part vers une destination, en accélérant (AWAY) ;
//   · l'étirement de l'île (dev 07/12/2026 : « l'ouverture est trop rapide… ease in, ease out… quelque chose de propre,
//     surtout quand ça s'étend comme ça ») : la forme part doucement, s'étire, se pose doucement (GLIDE), sans ressort ni
//     dépassement ; son contenu se pose pendant qu'elle finit de s'étirer. Même courbe, durée resserrée ensuite
//     (dev 07/12/2026 : « l'ouverture et la fermeture… elle est trop lente ») : un peu moins d'une demi-seconde pour
//     déployer la liste, un tiers de seconde pour replier ;
//   · le rebond (bounce) est réservé à ce qui vient d'arriver ou de changer sous les yeux : une notification
//     poussée, un compteur. Rien d'autre ne rebondit ;
//   · une seule entrée par conteneur : si la liste glisse, ses cartes sont déjà là ;
//   · horizontal = changer de niveau ou d'onglet (on avance vers la droite, on revient vers la gauche) ;
//     vertical = le temps (le plus récent arrive par le haut, la pile remonte quand on range) ;
//   · animations réduites : un simple fondu, l'état change quand même.
export const EASE = [0.22, 1, 0.36, 1];          // courbe du style Owner (ease-out)
export const EASE_CSS = "cubic-bezier(.22, 1, .36, 1)";
export const AWAY = [0.5, 0, 0.75, 0.25];        // ce qui est rangé : démarre doucement, file
export const GLIDE = [0.6, 0, 0.2, 1];           // l'île qui s'étire ou se replie : départ doux, arrivée douce
// L'île change de forme : déployer la liste (la plus grande course), montrer une arrivée, se replier.
export const STRETCH = { panel: { duration: 0.46, ease: GLIDE }, lead: { duration: 0.4, ease: GLIDE }, pill: { duration: 0.34, ease: GLIDE },
  // La liste déjà ouverte change de hauteur (autre onglet, cartes rangées) : elle suit son contenu, du même pas que lui.
  resize: { duration: 0.34, ease: EASE } };
// Le temps du repli : ouvrir une notification depuis l'île attend qu'elle soit rangée avant de changer de page.
export const FOLD_MS = STRETCH.pill.duration * 1000;

export const SPRING = {
  thumb: { type: "spring", stiffness: 520, damping: 40 },                // le pouce d'onglet glisse
  bounce: { type: "spring", stiffness: 520, damping: 18 },               // compteur : petit, vif
  check: { type: "spring", stiffness: 420, damping: 16 },                // coche de « Tout est lu » : la réussite, rare
};
const fade = (duration = 0.15) => ({ opacity: 0, transition: { duration } });

// ── Horizontal ─────────────────────────────────────────────────────────────────────────────────────────────────
// Menu ⇄ liste des notifications : on entre dans la liste (elle arrive de la droite, le menu s'efface vers la
// gauche), on en revient par la flèche (l'inverse). `side` : +1 pour la liste, -1 pour le menu.
export const levelMotion = (side, reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, x: 22 * side },
  shown: { opacity: 1, x: 0, transition: { duration: reduce ? 0.15 : 0.34, ease: EASE } },
  gone: reduce ? fade() : { opacity: 0, x: 14 * side, transition: { duration: 0.18, ease: EASE } },
});
// Toutes ⇄ Non lues ⇄ Corbeille (dev 07/12/2026 : « le sliding entre toutes, non lu et corbeille, il est horrible…
// ça tourne vraiment au ralenti ») : les deux listes glissent ensemble, comme une seule bande, dans le sens du pouce :
// même durée et même courbe pour celle qui part et celle qui arrive, sur toute la largeur. Écrit en `transform`
// entier pour que le navigateur l'anime lui-même, hors du fil principal : la bande reste fluide pendant que la
// nouvelle liste se monte. `dir` (+1 vers l'onglet de droite, -1 vers celui de gauche) est lu au moment du changement,
// à l'entrée comme à la sortie (AnimatePresence `custom`).
const SLIDE = { duration: 0.34, ease: EASE };
// `dir` à 0 : la même liste rangée autrement (ordre de « Toutes ») : simple fondu enchaîné, sur place.
export const tabMotion = (reduce) => ({
  hidden: (dir) => (reduce || !dir ? { opacity: 0, transform: "translateX(0%)" } : { opacity: 1, transform: `translateX(${dir * 100}%)` }),
  shown: (dir) => (reduce || !dir ? { opacity: 1, transform: "translateX(0%)", transition: { duration: reduce ? 0.15 : 0.22, ease: EASE, delay: reduce ? 0 : 0.06 } }
    : { opacity: 1, transform: "translateX(0%)", transition: SLIDE }),
  gone: (dir) => (reduce || !dir ? { opacity: 0, transition: { duration: 0.14 } } : { transform: `translateX(${-dir * 100}%)`, transition: SLIDE }),
});

// ── Vertical : les cartes de la liste ──────────────────────────────────────────────────────────────────────────
// La place d'une carte : sa hauteur, ses marges intérieures et l'écart avec la suivante (tout se referme, sinon la
// pile saute de deux pixels quand la carte quitte la page).
const CLOSED = { height: 0, paddingTop: 0, paddingBottom: 0, marginBottom: 0, overflow: "hidden" };
const OPEN = { height: "auto", paddingTop: 12, paddingBottom: 12, marginBottom: 2 };
// Une carte qui arrive ouvre sa place (les autres descendent avec elle, sans saut) puis apparaît ; une carte qui
// part selon `leaving[id]` : retirée = elle vole vers la corbeille (« bin ») ou, hors de vue, glisse à droite (« remove ») ;
// restaurée = repart vers la liste ; lue = s'efface. Dans tous les cas la place se referme ensuite. Dans un départ groupé, chacune attend son tour (45 ms, 10 au plus).
export const cardMotion = (id, reduce) => ({
  hidden: reduce ? { opacity: 0 } : { ...CLOSED, opacity: 0, scale: 0.98 },
  shown: reduce ? { opacity: 1, transition: { duration: 0.15 } } : {
    ...OPEN, opacity: 1, scale: 1, transitionEnd: { overflow: "visible" },
    transition: { default: { duration: 0.34, ease: EASE }, opacity: { duration: 0.26, ease: EASE, delay: 0.08 }, scale: { duration: 0.34, ease: EASE, delay: 0.04 } },
  },
  gone: (leaving) => {
    const how = leaving && typeof leaving === "object" ? leaving[id] : null;
    const delay = how ? Math.min(how.order, 10) * 0.045 : 0;
    if (reduce) return { opacity: 0, transition: { duration: 0.15, delay } };
    // Elle vole vers la corbeille (notificationFly.js) : c'est sa copie qu'on voit partir, la vraie carte disparaît et
    // referme sa place pendant le vol.
    if (how?.kind === "bin") {
      return { ...CLOSED, opacity: 0, transition: { default: { duration: 0.32, ease: EASE, delay: delay + 0.2 }, opacity: { duration: 0 } } };
    }
    // Sortie de la corbeille : elle repart vers la liste (à gauche, d'où l'on vient), puis la place se referme.
    if (how?.kind === "restore") {
      return { ...CLOSED, opacity: 0, x: -48,
        transition: { default: { duration: 0.28, ease: EASE, delay: 0.18 }, x: { duration: 0.26, ease: AWAY }, opacity: { duration: 0.2, delay: 0.08 } } };
    }
    if (how?.kind === "remove") {
      return { ...CLOSED, opacity: 0, x: 56, backgroundColor: "var(--sb-red-bg)",
        transition: { default: { duration: 0.28, ease: EASE, delay: delay + 0.2 }, backgroundColor: { duration: 0.12, delay },
          x: { duration: 0.28, ease: AWAY, delay: delay + 0.04 }, opacity: { duration: 0.22, delay: delay + 0.1 } } };
    }
    return { ...CLOSED, opacity: 0, scale: 0.98,
      transition: { default: { duration: 0.3, ease: EASE, delay: delay + 0.08 }, opacity: { duration: 0.18, ease: EASE, delay } } };
  },
});
// Repère de jour : il ouvre et referme sa place comme une carte, sans se faire remarquer.
export const dayMotion = (reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, overflow: "hidden" },
  shown: reduce ? { opacity: 1 } : { opacity: 1, height: "auto", paddingTop: 10, paddingBottom: 6, transitionEnd: { overflow: "visible" }, transition: { duration: 0.3, ease: EASE } },
  gone: reduce ? fade() : { opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, overflow: "hidden", transition: { duration: 0.24, ease: EASE } },
});
// Un bloc qui ouvre et referme sa place (état « Tout est lu. ») : hauteur et fondu, le contenu garde ses marges.
export const roomMotion = (reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, height: 0, overflow: "hidden" },
  shown: reduce ? { opacity: 1 } : { opacity: 1, height: "auto", transitionEnd: { overflow: "visible" },
    transition: { height: { duration: 0.32, ease: EASE }, opacity: { duration: 0.3, ease: EASE, delay: 0.1 } } },
  gone: reduce ? fade() : { opacity: 0, height: 0, overflow: "hidden", transition: { height: { duration: 0.24, ease: EASE, delay: 0.04 }, opacity: { duration: 0.14 } } },
});
// Petit élément remplacé sur place (icône ⇄ case à cocher, point « non lu » ⇄ coche « lue », pied de liste) :
// l'ancien se rétracte, le nouveau se pose, les deux en même temps.
export const swapMotion = (reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 },
  shown: { opacity: 1, scale: 1, transition: reduce ? { duration: 0.15 } : { duration: 0.24, ease: EASE } },
  gone: reduce ? fade(0.1) : { opacity: 0, scale: 0.6, transition: { duration: 0.14, ease: EASE } },
});
export const footMotion = (reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: { duration: reduce ? 0.15 : 0.26, ease: EASE } },
  gone: reduce ? fade(0.1) : { opacity: 0, y: 6, transition: { duration: 0.14, ease: EASE } },
});

// ── L'île ──────────────────────────────────────────────────────────────────────────────────────────────────────
// L'île apparaît quand il y a quelque chose à lire : elle descend du bord et se déploie. Elle repart par où elle est
// venue, plus vite, quand il n'y a plus rien (ou que la liste du menu prend le relais). D'une page à l'autre elle est
// déjà là : rien ne rejoue.
export const islandMotion = (reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, y: -26, scale: 0.9 },
  shown: { opacity: 1, y: 0, scale: 1, transition: { duration: reduce ? 0.15 : 0.46, ease: EASE } },
  gone: reduce ? fade() : { opacity: 0, y: -18, scale: 0.94, transition: { duration: 0.22, ease: EASE } },
});
// Une notification vient d'arriver : l'île se gonfle d'un souffle et se repose (le seul rebond de l'île).
export const ISLAND_BUMP = { scale: [1, 1.03, 1], y: [0, 2, 0], transition: { duration: 0.5, ease: EASE, times: [0, 0.32, 1] } };
// La pastille repliée : elle se pose quand le contenu s'en va, s'efface quand il revient.
export const pillMotion = (reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9 },
  shown: { opacity: 1, scale: 1, transition: { duration: reduce ? 0.15 : 0.26, ease: EASE, delay: reduce ? 0 : 0.15 } },
  gone: fade(0.14),
});
// Le contenu de l'île, selon ce qui s'est passé (`why`, lu au moment du changement) :
//   « arrive »  une notification plus récente passe devant : elle descend du haut, l'ancienne s'enfonce ;
//   « advance » celle de l'aperçu vient d'être lue : elle est rangée vers la droite, la pastille revient ;
//   « fold »    l'île se déploie ou se replie : simple fondu, c'est sa forme qui parle.
export const leadMotion = (reduce) => ({
  hidden: (why) => (reduce || why === "fold" ? { opacity: 0 } : why === "arrive" ? { opacity: 0, y: -14 } : { opacity: 0, y: 12 }),
  shown: { opacity: 1, x: 0, y: 0, transition: { duration: reduce ? 0.15 : 0.34, ease: EASE, delay: reduce ? 0 : 0.12 } },
  gone: (why) => {
    if (reduce || why === "fold") return fade(0.16);
    if (why === "arrive") return { opacity: 0, y: 10, transition: { duration: 0.18, ease: EASE } };
    return { opacity: 0, x: 34, transition: { opacity: { duration: 0.18, delay: 0.06 }, x: { duration: 0.24, ease: AWAY } } };
  },
});
// La liste déployée dans l'île : la forme s'étire d'abord, la liste se pose dedans pendant qu'elle finit sa course ; au
// repli elle s'efface d'abord, la forme se referme sur du vide.
export const panelMotion = (reduce) => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, y: -8 },
  shown: { opacity: 1, y: 0, transition: { duration: reduce ? 0.15 : 0.34, ease: EASE, delay: reduce ? 0 : 0.18 } },
  gone: fade(0.16),
});
