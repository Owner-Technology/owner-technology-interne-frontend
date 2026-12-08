// Après un clic sur une notification : attendre que la fiche affiche l'élément d'origine, l'amener sous les yeux et le
// mettre en évidence. Résout « found » (affiché), « missing » (la fiche est chargée et il n'y est plus), « unknown » (pas
// affiché à temps) ou « cancelled » (la personne a refermé la fiche ou cliqué ailleurs).
import { pinIntoView } from '../../utils/pinIntoView.js';

const FICHE = {
  finance: (intent) => `[data-fiche-client="${CSS.escape(String(intent.client))}"]`,
  board: (intent) => `.ob-detail-panel[data-fiche-numero="${CSS.escape(String(intent.numero))}"]`,
};
// Commentaires, météos et notes : la fiche sait déjà les placer et les surligner.
const OWN_HIGHLIGHT = new Set(['note', 'comment', 'weather']);

function locate(page, intent) {
  const fiche = document.querySelector(FICHE[page](intent));
  if (!fiche) return { fiche: null };
  const one = (selector) => fiche.querySelector(selector);
  const byId = (id) => one(`#${CSS.escape(id)}`);
  const { kind, id } = intent.target;
  const found = (el, ready = false) => ({ fiche, el, ready });
  switch (kind) {
    case 'note': return found(byId(`fx-n:${id}`), !!one('.fx[data-ready]'));
    case 'comment': return found(byId(`msg-${id}`), !!one('#ob-comments[data-ready]'));
    case 'weather': return found(byId(`weather-${id}`), !!one('#ob-comments[data-ready]'));
    case 'history': return found(one(`[data-pgn="${CSS.escape(id)}"]`), !!one('[data-pgn-history]'));
    case 'state-review': {
      // La décision à prendre ; plus rien à traiter : la rubrique Paiements elle-même. Pas lu (erreur) : on attend.
      const block = one('[data-state-review]');
      const status = block?.dataset.stateReview;
      if (!status || status === 'error') return found(null);
      return found(block.hidden ? byId('fd-panel-payments') : block);
    }
    case 'tab': return found(byId(`${page === 'finance' ? 'fd' : 'ob'}-panel-${id}`));
    case 'convention': return found(one('.ob-dp-convention') || one('.ob-dp-main'));
    case 'rdv': return found(one('[data-pgn="rdv"]'));
    default: return found(fiche);
  }
}

const RING = '#e2c94f';
const FILL = 'rgba(251, 241, 194, .55)';
const CLEAR = 'rgba(251, 241, 194, 0)';

// Surlignage passager. Par l'API d'animation du navigateur : les éléments gardent leurs propres animations CSS (une
// classe les remplacerait, puis les rejouerait). Animations réduites : même repère, sans fondu.
function flash(el, kind) {
  // Entrée d'historique : une bande de fond (son conteneur rogne tout ce qui dépasse à droite). Ailleurs : un liseré
  // autour du bloc, sans mordre sur son texte ; à l'intérieur pour la fiche entière.
  const frame = (ring, fill) => (kind === 'history'
    ? { boxShadow: `-7px 0 0 0 ${fill}, inset 0 0 0 999px ${fill}`, borderRadius: '8px' }
    : { outline: `2px solid ${ring}`, outlineOffset: kind === 'fiche' ? '-3px' : '3px', borderRadius: '12px', boxShadow: `inset 0 0 0 999px ${fill}` });
  const on = frame(RING, FILL);
  const end = matchMedia('(prefers-reduced-motion: reduce)').matches ? on : frame('transparent', CLEAR);
  el.getAnimations().filter((a) => a.id === 'pgn-flash').forEach((a) => a.cancel());
  el.animate([{ ...on, offset: 0 }, { ...on, offset: 0.5 }, { ...end, offset: 1 }], { duration: 2600, easing: 'ease-out' }).id = 'pgn-flash';
}

export function revealTarget(page, intent, { gone } = {}, { timeout = 12000, grace = 1600 } = {}) {
  let timer = null;
  let finish = () => {};
  const done = new Promise((resolve) => {
    const started = Date.now();
    let seen = false;
    let readySince = 0;
    finish = (outcome) => { clearTimeout(timer); resolve(outcome); };
    const tick = () => {
      const { fiche, el, ready } = locate(page, intent);
      if (el && el.getClientRects().length) {
        if (!OWN_HIGHLIGHT.has(intent.target.kind)) { pinIntoView(() => el); flash(el, intent.target.kind); }
        return finish('found');
      }
      if (seen && !fiche) return finish('cancelled');
      seen = seen || !!fiche;
      if (fiche?.dataset.ficheMissing || gone?.()) return finish('missing');
      readySince = ready ? readySince || Date.now() : 0;
      if (readySince && Date.now() - readySince > grace) return finish('missing');
      if (Date.now() - started > timeout) return finish('unknown');
      timer = setTimeout(tick, 100);
      return undefined;
    };
    timer = setTimeout(tick, 80);
  });
  return { done, cancel: () => finish('cancelled') };
}
