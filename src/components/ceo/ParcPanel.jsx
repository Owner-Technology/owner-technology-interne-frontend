import { motion } from 'framer-motion';
import { CalendarClock, Clock, UserRoundX, RotateCcw, Users, TrendingUp, Cloud, BadgeEuro, Hourglass } from 'lucide-react';
import { meteoBandOf } from '../../utils/meteoBands.js';
import { MONTH_LABELS_FR, monthsAndDays, periodEndISO, periodLabelOf } from '../../utils/ceoDashboardStats.js';
import { euro, intFr, Numeral, Spark } from './Figures.jsx';
import { Orbits, CornerTicks } from './Ornaments.jsx';
import { MeteoShowcase } from './Meteo.jsx';
import Bubble from './Bubble.jsx';
import PeriodSelect from './PeriodSelect.jsx';
import { useMotionPrefs } from './motion.js';

// Bleu clair Owner : courbes et météo sur le panneau lapis.
const LAPIS_ACCENT = 'var(--an-lapis-accent)';   // suit le mode : blanc chaud en clair, bleuté en sombre (antique.css)

// Formulation de la moyenne météo. On n'affirme ("Clients satisfaits") que loin
// des frontières de bande ; près d'une frontière on nuance ("Plutôt satisfaits").
const meteoWording = (avg) => {
  if (avg >= 4.3) return 'Clients satisfaits';
  if (avg >= 3.6) return 'Plutôt satisfaits';
  if (avg >= 2.6) return 'Clients mécontents';
  if (avg >= 2.0) return 'Plutôt critiques';
  return 'Situation critique';
};

const Dash = () => <span className="an-placeholder">—</span>;
// Taux de résiliation au centième, comme la feuille de la Finance (6,91 %).
const pctFr = (rate) => (rate == null ? '—' : `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate * 100)}\u00a0%`);
const durationFr = (days) => { const d = monthsAndDays(days); return d ? `${d.months} mois ${d.days} j` : '—'; };
// « 30 novembre », « 1er décembre » : un jour d'une date ISO.
const dayFr = (iso) => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${MONTH_LABELS_FR[Number(iso.slice(5, 7)) - 1].toLowerCase()}`;
// Dev 10/12/2026 : chaque bulle écrit le calcul qui mène au chiffre, à l'unité près (« comment on arrive à 806 ») :
// une ligne de départ, les parts signées (+ − × ÷), le résultat après « = ».
const step = (sign, label, value) => ({ kind: 'part', sign, label, value });
const result = (label, value) => ({ kind: 'total', sign: '=', label, value });
// Heure-mur d'un RDV du CRM, au format des séquences : « 29 octobre à 14 h », « 1er novembre à 9 h 30 ».
const rdvFr = (wall) => {
  const day = Number(wall.slice(8, 10));
  const hm = /T(\d{2}):(\d{2})/.exec(wall);
  const time = hm ? ` à ${Number(hm[1])} h${hm[2] !== '00' ? ` ${hm[2]}` : ''}` : '';
  return `${day === 1 ? '1er' : day} ${MONTH_LABELS_FR[Number(wall.slice(5, 7)) - 1].toLowerCase()}${time}`;
};

// Une colonne de sorties : les actées (cumul ↔ mois en cours), leur trajectoire sur
// 12 mois, la part Owner HT perdue sur les MÊMES dossiers, et ce qui est en cours.
function ExitColumn({ Icon, name, count, thisMonth, series, detail, selfCount, arr, arrFailed, pending, pendingLabel, stats }) {
  const loading = !stats;
  const p = stats?.periodLabel;
  // Bulle : la courbe (12 derniers mois), ce qui la précède ou la suit, ce qui n'a pas de date d'effet ;
  // en « Tout », les quatre font le total. Pour un mois choisi, les sorties de ce mois.
  const self = selfCount != null ? [{ label: p ? `Self-résiliations en ${p}, à part` : 'Self-résiliations, à part', value: intFr(selfCount) }] : [];
  const figureRows = !detail ? [] : p ? [
    result(`${name} en ${p}`, intFr(count)),
    ...self,
  ] : [
    step('', 'Sur les 12 derniers mois', intFr(detail.last12)),
    ...(detail.older ? [step('+', 'Avant', intFr(detail.older))] : []),
    ...(detail.later ? [step('+', 'Effet à venir', intFr(detail.later))] : []),
    ...(detail.undated ? [step('+', 'Sans date d’effet', intFr(detail.undated))] : []),
    result(name, intFr(count)),
    { label: `Dont ${stats.currentMonthLabel}`, value: intFr(thisMonth) },
    ...self,
  ];
  const monthLabels = stats?.seriesMonths?.map((k) => periodLabelOf(k));
  // Dev 10/12/2026 : plus de chiffre qui bascule seul (cumul ↔ mois en cours) ; le cumul reste, le mois
  // en cours et la part Owner sont dans la bulle.
  const missing = (n) => (n > 0 ? ` · ${n} sans montant` : '');
  const arrRows = arr ? [
    { label: name, value: intFr(arr.known + arr.missing) },
    ...(arr.missing ? [step('−', 'Sans montant connu', intFr(arr.missing))] : []),
    step('=', `${name} chiffrés`, intFr(arr.known)),
    result('Somme de leurs ARR', euro(arr.total)),
    ...(!p ? [{ label: `Dont ${stats.currentMonthLabel}`, value: `${euro(arr.thisMonth.total)}${missing(arr.thisMonth.missing)}` }] : []),
    { note: 'Part Owner HT annualisée, montants de la Finance.' },
  ] : [];
  return (
    <div className="an-exit">
      <Bubble rows={figureRows} dark align="start">
        <div className="an-figure">
          <span className="an-figure-label"><Icon size={13} strokeWidth={2.2} aria-hidden="true" /> {name}</span>
          <span className="an-figure-value an-figure-value--lg">{loading ? <Dash /> : <Numeral value={count} />}</span>
        </div>
      </Bubble>
      {stats && <Spark values={series} labels={monthLabels} format={intFr} color={LAPIS_ACCENT} height={46} />}
      <div className="an-exit-arr">
        {arrFailed ? (
          <>
            <span className="an-figure-label"><BadgeEuro size={13} strokeWidth={2.2} aria-hidden="true" /> ARR perdu</span>
            <span className="an-figure-cap">Montants de la Finance indisponibles</span>
          </>
        ) : (
          <Bubble rows={arrRows} dark align="start">
            <div className="an-figure">
              <span className="an-figure-label"><BadgeEuro size={13} strokeWidth={2.2} aria-hidden="true" /> ARR perdu</span>
              <span className="an-figure-value an-figure-value--md">{arr ? <Numeral value={arr.total} format={euro} /> : <Dash />}</span>
              {arr?.missing > 0 && <span className="an-figure-cap">{intFr(arr.missing)} sans montant</span>}
            </div>
          </Bubble>
        )}
      </div>
      <div className="an-exit-pending">
        <span>{pendingLabel}</span>
        <strong>{loading ? <Dash /> : <Numeral value={pending} />}</strong>
      </div>
    </div>
  );
}

// Le parc clients : stock (actifs, total), sorties (résiliés, rétractés, ARR perdu,
// en cours), santé (météo, rendez-vous à venir). Tout vient du board Owner/Opti'Lex.
export default function ParcPanel({ stats, period, setPeriod, periodOptions, ownerArrFailed }) {
  const { reduce, item } = useMotionPrefs();
  const p = stats?.periodLabel;
  const loading = !stats;
  const meteoRounded = stats?.meteoAvg != null ? Math.round(stats.meteoAvg) : null;
  const band = meteoRounded != null ? meteoBandOf(meteoRounded) : null;
  // Clients actifs : tous les signés, moins ceux qui ne le sont pas (ou plus), état par état.
  const path = stats?.actifsPath;
  const still = path && path.leaving != null ? [
    path.leaving ? `${intFr(path.leaving)} en cours de départ` : null,
    path.waitingOptilex ? `${intFr(path.waitingOptilex)} en attente Opti’Lex` : null,
  ].filter(Boolean) : [];
  const actifsRows = stats ? [
    { label: p ? `Signés au plus tard fin ${p}` : 'Clients signés depuis le début', value: intFr(stats.total) },
    ...path.removed.map((g) => step('−', g.label, intFr(g.count))),
    result('Clients actifs', intFr(stats.actifs)),
    ...(still.length ? [{ note: `Dont ${still.join(' et ')}.` }] : []),
  ] : [];
  const totalRows = stats ? [
    ...stats.totalPath.map((g, i) => step(i ? '+' : '', g.label ? `Signés en ${g.label}` : 'Sans date de signature', intFr(g.count))),
    result('Total clients', intFr(stats.total)),
  ] : [];
  const sharePct = stats?.total ? `${intFr(Math.round((stats.actifs / stats.total) * 100))} %` : null;
  const shareRows = sharePct ? [
    { label: 'Clients actifs', value: intFr(stats.actifs) },
    step('÷', 'Total clients', intFr(stats.total)),
    result('Part active', sharePct),
  ] : [];
  // Rétention : durée de vie moyenne (LTV) et taux de résiliation, définitions de la Finance.
  const life = stats?.lifetime;
  const lifeParts = life ? monthsAndDays(life.averageDays) : null;
  const asOfToday = stats?.retentionAsOf === new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const outside = life ? (life.unmeasured || 0) + (life.incoherent || 0) : 0;
  const lifeRows = life?.measured ? [
    { label: asOfToday ? 'Encore clients, jusqu’à aujourd’hui' : `Encore clients, jusqu’au ${dayFr(stats.retentionAsOf)}`, value: intFr(life.open) },
    step('+', 'Partis, jusqu’à leur sortie', intFr(life.closed)),
    step('=', 'Clients mesurés', intFr(life.measured)),
    result(`${intFr(life.totalDays)} j ÷ ${intFr(life.measured)}`, durationFr(life.averageDays)),
    { note: `Depuis la signature Owner. Rétractés exclus${outside ? `, ${intFr(outside)} sans date hors calcul` : ''}.` },
  ] : [];
  // RDV onboarding à venir : les mêmes RDV que le compteur, par échéance, et le prochain.
  const ob = stats?.onboardingDetail;
  const onboardingRows = ob ? [
    step('', 'En retard, pas encore cochés', intFr(ob.overdue)),
    step('+', 'Aujourd’hui', intFr(ob.today)),
    step('+', 'Dans les 7 jours', intFr(ob.week)),
    step('+', 'Plus tard', intFr(ob.later)),
    result('RDV à venir', intFr(stats.onboarding)),
    ...(ob.next ? [{ label: 'Prochain', value: rdvFr(ob.next) }] : []),
  ] : [];
  const month = stats?.resiliationMonth;
  const previous = stats?.resiliationPreviousMonth;
  const monthLabel = month ? periodLabelOf(month.key) : null;
  const monthRows = month ? [
    { label: `Résiliations en ${monthLabel}`, value: intFr(month.count) },
    step('÷', `Clients en cours au ${dayFr(periodEndISO(previous.key))}`, intFr(month.base)),
    result('Résiliation du mois', pctFr(month.rate)),
    { label: `${periodLabelOf(previous.key).replace(/^./, (c) => c.toUpperCase())}`, value: `${intFr(previous.count)} ÷ ${intFr(previous.base)} = ${pctFr(previous.rate)}` },
    { note: 'Self-résiliations comprises, comme la Finance.' },
  ] : [];
  // Les clients en cours de la Finance ne sont pas les clients actifs : l'écart, état par état (pause…).
  const global = stats?.resiliationGlobal;
  const gap = stats?.inCourseGap;
  const inCourseFrom = gap ? [
    `${intFr(stats.actifs)} actifs`,
    ...gap.added.map((g) => `+ ${intFr(g.count)} ${g.label === 'Pause' ? 'en pause' : g.label.toLowerCase()}`),
    ...gap.removed.map((g) => `− ${intFr(g.count)} ${g.label.toLowerCase()}`),
  ].join(' ') : null;
  const globalRows = global ? [
    { label: 'Résiliés', value: intFr(global.count - global.self) },
    step('+', 'Self-résiliés', intFr(global.self)),
    step('=', 'Résiliations depuis le début', intFr(global.count)),
    step('÷', 'Clients en cours', intFr(global.base)),
    result('Résiliation globale', pctFr(global.rate)),
    ...(inCourseFrom && (gap.added.length || gap.removed.length) ? [{ note: `Clients en cours : ${inCourseFrom}.${global.undated ? ` ${intFr(global.undated)} résiliations sans date, hors calcul.` : ''}` }] : []),
  ] : [];
  return (
    <motion.section
      className="an-panel an-panel--lapis"
      variants={item}
      aria-label="Le parc clients"
    >
      <Orbits reduce={reduce} />
      <CornerTicks />
      <div className="an-parc-head">
        <h3>
          Le parc clients
          {p && <small>Fin {p} · onboarding et météo restent à date</small>}
        </h3>
        <PeriodSelect value={period} onChange={setPeriod} options={periodOptions} label="Période des états clients" />
      </div>

      <div className="an-parc">
        {/* ── Stock ── */}
        <div className="an-stock">
          <p className="an-parc-zone-title">Stock</p>
          <Bubble rows={actifsRows} dark align="start">
            <div className="an-figure">
              <span className="an-figure-label"><TrendingUp size={13} strokeWidth={2.2} aria-hidden="true" /> Clients actifs</span>
              <span className="an-figure-value an-figure-value--xl">{loading ? <Dash /> : <Numeral value={stats.actifs} />}</span>
            </div>
          </Bubble>
          <div className="an-stock-sub">
            <Bubble rows={totalRows} dark align="start">
              <div className="an-figure">
                <span className="an-figure-label"><Users size={13} strokeWidth={2.2} aria-hidden="true" /> Total clients</span>
                <span className="an-figure-value an-figure-value--md">{loading ? <Dash /> : <Numeral value={stats.total} delay={0.07} />}</span>
              </div>
            </Bubble>
            <Bubble rows={shareRows} dark align="start">
              <div className="an-figure">
                <span className="an-figure-label">Part active</span>
                <span className="an-figure-value an-figure-value--md">{loading || !stats.total ? <Dash /> : <Numeral value={Math.round((stats.actifs / stats.total) * 100)} format={(v) => `${intFr(v)} %`} delay={0.14} />}</span>
              </div>
            </Bubble>
          </div>
          <Bubble rows={lifeRows} dark align="start">
            <div className="an-figure an-lifetime">
              <span className="an-figure-label"><Hourglass size={13} strokeWidth={2.2} aria-hidden="true" /> Durée de vie moyenne</span>
              <span className="an-figure-value an-figure-value--md">
                {loading || !lifeParts ? <Dash /> : <><Numeral value={lifeParts.months} unit="mois" delay={0.21} /><Numeral value={lifeParts.days} unit="j" delay={0.28} /></>}
              </span>
            </div>
          </Bubble>
        </div>

        {/* ── Sorties ── */}
        <div>
          <p className="an-parc-zone-title">Sorties</p>
          <div className="an-exits">
            <ExitColumn Icon={UserRoundX} name="Résiliés" stats={stats}
              count={stats?.resilies} thisMonth={stats?.resiliesThisMonth} series={stats?.resiliesSeries}
              detail={stats?.resiliesDetail} selfCount={stats?.selfResilies}
              arr={stats?.arrResilies} arrFailed={ownerArrFailed}
              pending={stats?.pendingResiliation} pendingLabel="En cours de résiliation" />
            <ExitColumn Icon={RotateCcw} name="Rétractés" stats={stats}
              count={stats?.retractes} thisMonth={stats?.retractesThisMonth} series={stats?.retractesSeries}
              detail={stats?.retractesDetail}
              arr={stats?.arrRetractes} arrFailed={ownerArrFailed}
              pending={stats?.pendingRetraction} pendingLabel="En cours de rétractation" />
          </div>
        </div>

        {/* ── Santé ── */}
        <div className="an-health">
          <p className="an-parc-zone-title">Santé</p>
          <Bubble dark rows={stats?.meteoRated ? [
            ...stats.meteoNotes.filter((n) => n.count).map((n, i) => step(i ? '+' : '', `${intFr(n.count)} note${n.count > 1 ? 's' : ''} de ${n.note}`, intFr(n.note * n.count))),
            step('=', 'Points', intFr(stats.meteoSum)),
            step('÷', 'Clients notés', intFr(stats.meteoRated)),
            result('Météo client', stats.meteoAvg.toFixed(1).replace('.', ',')),
            ...(stats.meteoSigned > stats.meteoRated ? [{ label: 'Actifs sans note', value: intFr(stats.meteoSigned - stats.meteoRated) }] : []),
          ] : []}>
            <div className="an-meteo">
              <MeteoShowcase realScore={meteoRounded} size={56} color={LAPIS_ACCENT} />
              <div className="an-figure">
                <span className="an-figure-label"><Cloud size={13} strokeWidth={2.2} aria-hidden="true" /> Météo client</span>
                <span className="an-figure-value an-figure-value--md">
                  {loading ? <Dash /> : stats.meteoAvg != null ? <>{stats.meteoAvg.toFixed(1).replace('.', ',')}<span className="an-unit">/5</span></> : '—'}
                </span>
                <span className="an-figure-cap">{band ? meteoWording(stats.meteoAvg) : 'Aucune note posée'}</span>
              </div>
            </div>
          </Bubble>
          <div className="an-rdv">
            {/* Un seul rendez-vous suivi : l'onboarding Owner. Les « RDV intégration » (rdv_lancement,
                ancien parcours) n'existent plus ; leur compteur n'était qu'une accumulation jamais clôturée. */}
            {[
              ['onboarding', 'RDV onboarding à venir', CalendarClock, stats?.onboarding, stats?.onboardingOverdue],
            ].map(([key, label, Icon, upcoming, overdue]) => (
              <Bubble key={key} rows={onboardingRows} dark>
                <div className="an-rdv-row">
                  <span className="an-rdv-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.9} /></span>
                  <div className="an-rdv-copy">
                    <span className="an-cue">{label}</span>
                    {!loading && overdue > 0 && <small><span className="an-rdv-late"><Clock size={11} strokeWidth={2.4} aria-hidden="true" />{intFr(overdue)} en retard</span></small>}
                  </div>
                  <span className="an-rdv-value">{loading ? <Dash /> : <Numeral value={upcoming} />}</span>
                </div>
              </Bubble>
            ))}
          </div>
          <div className="an-rdv">
            {[
              ['month', 'Résiliation du mois', month && `${periodLabelOf(previous.key).split(' ')[0]} : ${pctFr(previous.rate)}`, month?.rate, monthRows],
              ['global', 'Résiliation globale', null, global?.rate, globalRows],
            ].map(([key, label, sub, rate, rows]) => (
              <Bubble key={key} rows={rows} dark>
                <div className="an-rdv-row">
                  <span className="an-rdv-icon" aria-hidden="true"><UserRoundX size={17} strokeWidth={1.9} /></span>
                  <div className="an-rdv-copy">
                    <span className="an-cue">{label}</span>
                    {!loading && sub && <small>{sub}</small>}
                  </div>
                  <span className="an-rdv-value an-rdv-value--rate">{loading || rate == null ? <Dash /> : <Numeral value={rate} format={pctFr} />}</span>
                </div>
              </Bubble>
            ))}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
