import { useCallback, useMemo, useState } from 'react';
import { parisCurrentPeriod } from '../../pages/TrackingSheetFinance/periodFollow.js';
import { monthShort, rangeFor } from '../../pages/TrackingSheetFinance/statistics/period.js';

// Premier mois des statistiques du board (dev, 07/12/2026), le même que `STATS_START` du serveur, qui fait foi : seulement
// les nouveaux clients et les no show qualifiés, peu d'antériorité mais une donnée propre.
const SINCE = '2026-11';
// On arrive sur toute notre antériorité (dev 08/12/2026) : « 3 mois » et « Année » n'ont pas de sens tant qu'on n'a pas
// l'historique ; restent un mois précis et une période choisie.
export const BOARD_MODES = [
  { key: 'all', label: `Depuis ${monthShort(SINCE)} ${SINCE.slice(0, 4)}` },
  { key: 'month', label: 'Mois' },
  { key: 'custom', label: 'Période' },
];

// La période se règle dans l'en-tête du board : son état vit chez le board, qui la passe à l'onglet. Une période commencée
// avant `SINCE` est lue à partir de `SINCE`.
export default function useStatisticsPeriod() {
  const current = parisCurrentPeriod();
  const [period, setPeriod] = useState({ mode: 'all', anchor: current, custom: null });
  const range = useMemo(() => {
    if (period.mode === 'all') return { from: SINCE, to: current };
    const picked = rangeFor(period.mode, period.anchor, current, period.custom);
    return picked.from < SINCE ? { ...picked, from: SINCE } : picked;
  }, [period, current]);
  const onChange = useCallback((patch) => setPeriod((p) => ({ ...p, ...patch })), []);
  return { ...period, current, range, onChange, since: SINCE, modes: BOARD_MODES };
}
