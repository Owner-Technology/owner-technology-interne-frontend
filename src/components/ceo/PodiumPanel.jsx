import { useEffect, useState } from 'react';
import { dashboardCacheKey, readCached, readMemory, writeCached } from '../../services/dashboardCache.js';
import { motion } from 'framer-motion';
import { Target } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { READ_ONLY_PROPS } from '../../utils/readOnlyRoles.js';
import firstPlace from '../../assets/1st-place.png';
import secondPlace from '../../assets/2st-place.png';
import thirdPlace from '../../assets/3st-place.png';
import trophyIcon from '../../assets/medal-gold.png';
import silverMedalIcon from '../../assets/medal-silver.png';
import bronzeMedalIcon from '../../assets/medal-bronze.png';
import crownIcon from '../../assets/crown.png';
import podiumArt from '../../assets/ceo-podium-fresque.webp';
import MedalStack from '../MedalStack.jsx';
import { loadPodiumMedals, nameKey } from '../../utils/podiumMedals.js';
import { intFr, Share } from './Figures.jsx';
import { EASE_OUT, useMotionPrefs } from './motion.js';

const RANK_MEDALS = [firstPlace, secondPlace, thirdPlace];
const MEDAL_ICONS = { gold: trophyIcon, silver: silverMedalIcon, bronze: bronzeMedalIcon };
const getInitials = (name) => {
  const parts = (name || '').split(' ');
  return parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : (name || '?').slice(0, 2).toUpperCase();
};

// Les distinctions de « Suivi des ventes », mêmes sources : trophées du 1er de chaque
// mois (/leaderboard/trophies), médailles d'argent et de bronze (2e et 3e de chaque mois
// terminé, classements mensuels mis en cache 6 h), couronne du meilleur de tous les temps.
// Chargées après le reste de la page : elles décorent, elles n'attendent rien. Les dernières connues s'affichent
// tout de suite (dashboardCache), les fraîches les remplacent.
const NO_HONOURS = { gold: {}, silver: {}, bronze: {}, allTimeTop: null };
function useHonours(enabled) {
  const key = dashboardCacheKey(apiClient.getUser()?.id, 'ceo:honours');
  const [honours, setHonours] = useState(() => readMemory(key) || NO_HONOURS);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false, fresh = false;
    if (!readMemory(key)) readCached(key).then((cached) => { if (!cancelled && !fresh && cached) setHonours(cached); });
    const timer = setTimeout(async () => {
      const [trophies, allTime, podium] = await Promise.all([
        apiClient.get('/api/v1/leaderboard/trophies').catch(() => null),
        apiClient.getLeaderboardStats('all').catch(() => null),
        loadPodiumMedals(apiClient).catch(() => null),
      ]);
      if (cancelled) return;
      fresh = true;
      const next = {
        gold: trophies?.monthly_winners || {},
        silver: podium?.second || {},
        bronze: podium?.third || {},
        allTimeTop: allTime?.all_sellers?.[0]?.name || null,
      };
      writeCached(key, next);
      setHonours(next);
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [enabled, key]);
  return honours;
}

// Classement du mois : les quatre premiers commerciaux, leurs ventes, leurs distinctions,
// et l'objectif mensuel (ventes cibles) que le CEO, l'admin ou la direction financière éditent.
// `readOnly` (rôles en lecture seule) : le bouton Objectifs reste visible, désactivé.
export default function PodiumPanel({ leaderboard, loading, objective, canEdit, onEditObjectives, readOnly = false }) {
  const { reduce, item } = useMotionPrefs();
  const sellers = (leaderboard?.all_sellers || []).slice(0, 4);
  const max = Math.max(1, ...sellers.map((s) => s.sales || 0));
  const monthSales = leaderboard?.totals?.sales ?? null;
  const honours = useHonours(sellers.length > 0);
  return (
    <motion.article className="an-panel an-podium" variants={item} aria-label="Classement du mois">
      <div className="an-podium-art" aria-hidden="true">
        <img src={podiumArt} alt="" loading="lazy" decoding="async" onLoad={(e) => e.currentTarget.classList.add('is-ready')} />
      </div>
      <div className="an-panel-title"><h3>Classement<small>top commerciaux</small></h3></div>
      <div className="an-podium-rows">
        {sellers.map((seller, i) => (
          <motion.div
            key={seller.name || i}
            className="an-podium-row"
            initial={reduce ? false : { opacity: 0, x: -8 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE_OUT, delay: 0.1 + i * 0.07 }}
          >
            <span className="an-podium-rank" aria-label={`${i + 1}e`}>
              {RANK_MEDALS[i] ? <img src={RANK_MEDALS[i]} alt="" /> : i + 1}
            </span>
            <span className={`an-podium-avatar${honours.allTimeTop && seller.name === honours.allTimeTop ? ' is-crowned' : ''}`}>
              {seller.avatar_url ? <img src={seller.avatar_url} alt="" decoding="async" onLoad={(e) => e.currentTarget.classList.add('is-ready')} /> : getInitials(seller.name)}
              {honours.allTimeTop && seller.name === honours.allTimeTop && (
                <img src={crownIcon} className="an-podium-crown" alt="Top ventes all-time" title="Top ventes all-time" />
              )}
            </span>
            <span className="an-podium-name">
              <span className="an-podium-name-row">
                <span className="an-podium-name-text">{seller.name}</span>
                <motion.span style={{ display: 'inline-flex' }} initial={reduce ? false : { opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={reduce ? { duration: 0 } : { duration: 0.4, ease: EASE_OUT }} key={`${honours.gold[seller.name] || 0}-${honours.silver[nameKey(seller.name)] || 0}-${honours.bronze[nameKey(seller.name)] || 0}`}>
                  <MedalStack
                    counts={{ gold: honours.gold[seller.name], silver: honours.silver[nameKey(seller.name)], bronze: honours.bronze[nameKey(seller.name)] }}
                    icons={MEDAL_ICONS}
                  />
                </motion.span>
              </span>
            </span>
            <span className="an-podium-bar" aria-hidden="true">
              <motion.div initial={reduce ? false : { scaleX: 0 }} whileInView={{ scaleX: (seller.sales || 0) / max }} viewport={{ once: true, amount: 0.5 }} transition={reduce ? { duration: 0 } : { duration: 0.8, ease: EASE_OUT, delay: 0.25 + i * 0.07 }} />
            </span>
            <span className="an-podium-value">{seller.sales || 0}</span>
          </motion.div>
        ))}
        {sellers.length === 0 && (
          <div className="an-figure-cap" style={{ padding: '18px 0', textAlign: 'center' }}>{loading ? 'Chargement…' : 'Aucune donnée'}</div>
        )}
      </div>
      <div className="an-panel-foot" style={{ marginTop: 'auto' }}>
        <div className="an-objective">
          <Target size={15} strokeWidth={2} aria-hidden="true" />
          <span>
            Objectif du mois : <strong style={{ color: 'var(--an-ink)' }}>{objective ?? '—'}</strong>
            {objective != null && monthSales != null && <> · {intFr(monthSales)} vente{monthSales > 1 ? 's' : ''} déclarée{monthSales > 1 ? 's' : ''}</>}
          </span>
        </div>
        {(canEdit || readOnly) && <button type="button" className="an-objective-edit" onClick={onEditObjectives} {...(readOnly ? READ_ONLY_PROPS : {})}>Objectifs</button>}
      </div>
      {objective != null && monthSales != null && objective > 0 && (
        <Share part={Math.min(monthSales, objective)} total={objective} label="de l’objectif atteint" tone={monthSales >= objective ? 'good' : 'watch'} />
      )}
    </motion.article>
  );
}
