import { useEffect, useRef, useState } from 'react';
import apiClient from '../../services/apiClient';
import { dashboardCacheKey, readCached, readMemory, writeCached } from '../../services/dashboardCache.js';

// Chargement d'un indicateur du dashboard : un chemin d'API, un état {data, loading,
// error}, un rafraîchissement périodique suspendu quand l'onglet est caché. Un échec
// après un premier chargement garde les dernières données connues (jamais un 0 à la
// place d'un chiffre). `refreshMs` : 60 s par défaut ; les sources lourdes ou mises
// à jour chaque nuit passent une valeur plus longue.
// Dev 10/12/2026 : plus de temps de chargement. Les derniers chiffres connus s'affichent
// tout de suite (services/dashboardCache.js), la réponse fraîche les remplace dès qu'elle
// arrive. `keep` allège ce qui est gardé sur le disque (dashboardCacheShapes.js) ; la page,
// elle, calcule toujours sur la réponse complète. `enabled` à false : rien n'est lu ni demandé (accès pas encore vérifié).
const seed = (key) => {
  const data = readMemory(key);
  return data != null ? { data, loading: false, error: false } : { data: null, loading: true, error: false };
};

export default function useDashboardData(path, refreshMs = 60000, { keep, enabled = true } = {}) {
  const key = enabled ? dashboardCacheKey(apiClient.getUser()?.id, path) : null;
  const [state, setState] = useState(() => seed(key));
  const [retry, setRetry] = useState(0);
  const keepRef = useRef(keep);
  keepRef.current = keep;
  const shownKey = useRef(key);
  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false, busy = false, fresh = false;
    if (shownKey.current !== key) { shownKey.current = key; setState(seed(key)); }
    if (readMemory(key) == null) {
      readCached(key).then((data) => {
        if (!stopped && !fresh && data != null) setState({ data, loading: false, error: false });
      });
    }
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const data = await apiClient.get(path);
        fresh = true;
        writeCached(key, data, keepRef.current ? keepRef.current(data) : data);
        if (!stopped) setState({ data, loading: false, error: false });
      } catch {
        if (!stopped) setState((prev) => ({ data: prev.data, loading: false, error: prev.data == null }));
      } finally { busy = false; }
    };
    load();
    const tick = () => { if (!document.hidden) load(); };
    const timer = setInterval(tick, refreshMs);
    document.addEventListener('visibilitychange', tick);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [path, key, retry, refreshMs, enabled]);
  return { ...state, retry: () => { shownKey.current = null; setRetry((n) => n + 1); } };
}
