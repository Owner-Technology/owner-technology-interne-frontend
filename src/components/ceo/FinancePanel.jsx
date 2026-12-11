import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Banknote, RotateCcw, TrendingUp, Wallet } from 'lucide-react';
import { computeKpis, scopedOpeningDebt, scopedPaidForMonth, scopedPeriodAmounts, scopedPosition } from '../../pages/TrackingSheetFinance/constants.js';
import { recoveryPace, newSalesCash } from '../../utils/dashboardRecovery.js';
import useDashboardData from './useDashboardData.js';
import { keepFinance } from './dashboardCacheShapes.js';
import PeriodSelect, { todayMonth } from './PeriodSelect.jsx';
import { Inscription } from './Ornaments.jsx';
import { euro, euroCents, intFr, nf, Numeral, PaceGauge } from './Figures.jsx';
import Bubble from './Bubble.jsx';
import { useMotionPrefs } from './motion.js';

const Dash = () => <span className="an-placeholder">—</span>;
// Dev 10/12/2026 : chaque bulle écrit le calcul qui mène au chiffre (une ligne de départ, les parts signées, le résultat).
const step = (sign, label, value) => ({ kind: 'part', sign, label, value });
const result = (label, value) => ({ kind: 'total', sign: '=', label, value });
const clients = (n) => `${intFr(n)} client${n > 1 ? 's' : ''}`;
// Combien de clients portent chaque montant de la récupération (part Owner) : les mêmes lignes que computeKpis.
const countOwner = (rows) => {
  const n = (fn) => (rows || []).filter((r) => fn(r) > 0).length;
  return {
    expected: n((r) => scopedPeriodAmounts(r, 'owner').expected),
    paid: n((r) => scopedPaidForMonth(r, 'owner')),
    debt: n((r) => scopedOpeningDebt(r, 'owner')),
    recovered: n((r) => scopedPosition(r, 'owner', 'recovered_prior')),
  };
};

function PanelState({ error, retry, children }) {
  if (error) return <div className="an-error">Données indisponibles <button type="button" onClick={retry}>Réessayer</button></div>;
  return children;
}

// Reçu / attendu d'une jambe de la récupération. Le repère calendaire dit où on
// devrait en être à cette date ; la ligne sous la jauge porte l'écart en euros (ce que
// le rythme aurait déjà rapporté, ou l'avance prise). Dev 10/12/2026 : plus de pastille
// ni de hachures, l'écart se lit en une ligne.
const dayLabel = (period) => {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).format(new Date());
  if (period > today) return null;
  if (period < today) return 'fin de mois';
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' }).format(new Date());
};

function Recovery({ title, Icon, received, expected, receivedLabel, expectedLabel, period, loading, dark }) {
  const pace = recoveryPace(received, expected, period);
  const expectedNow = pace.benchmark != null && expected != null ? (Number(expected) * pace.benchmark) / 100 : null;
  const gap = expectedNow != null && received != null ? Number(received) - expectedNow : null;
  const points = pace.percentage != null && pace.benchmark != null ? pace.percentage - pace.benchmark : null;
  // Le taux (reçu ÷ attendu), puis le rythme : la part du mois écoulée appliquée à l'attendu, et l'écart au reçu.
  const day = dayLabel(period);
  const rows = pace.percentage == null ? [] : [
    { label: receivedLabel, value: euro(received) },
    step('÷', expectedLabel, euro(expected)),
    result(title, `${nf(pace.percentage, 1)} %`),
    ...(pace.benchmark != null ? [
      { label: pace.benchmark >= 100 ? 'Attendu en fin de mois' : `Attendu au ${day} · ${nf(pace.benchmark, 1)} % du mois`, value: euro(expectedNow) },
      { label: 'Écart au rythme', value: `${gap >= 0 ? '+' : '−'}${euro(Math.abs(gap))} · ${points >= 0 ? '+' : '−'}${nf(Math.abs(points), 1)} pts` },
    ] : []),
  ];
  const gapText = gap == null ? null : `${gap >= 0 ? '+' : '−'}${euro(Math.abs(gap))} ${gap >= 0 ? 'd’avance sur le rythme' : 'sous le rythme'}`;
  // Tout le bloc ouvre son détail au clic : la bulle ne recouvre jamais le chiffre qu'elle explique.
  return (
    <Bubble rows={rows} dark={dark} align="start">
    <div className="an-figure an-recovery">
      <span className="an-figure-label"><Icon size={13} strokeWidth={2.2} aria-hidden="true" /> {title}</span>
      <div className="an-recovery-head">
        <span className="an-figure-value an-figure-value--md">{loading ? <Dash /> : <Numeral value={received} format={euro} />}</span>
        <span className="an-recovery-pct">{loading || pace.percentage == null ? '' : `${nf(pace.percentage, 1)} %`}</span>
      </div>
      <span className="an-figure-cap">sur <strong>{loading ? '—' : euro(expected)}</strong> attendus</span>
      <div style={{ marginTop: 14 }}>
          <PaceGauge
            ratio={pace.percentage}
            benchmark={pace.benchmark}
            tone={pace.tone}
            markLabel={dayLabel(period)}
            ariaLabel={gapText || 'Taux non calculable'}
            leftLabel={loading ? null : gapText == null ? 'Taux non calculable' : <><span className={gap < 0 ? 'an-late' : 'an-ahead'}>{`${gap >= 0 ? '+' : '−'}${euro(Math.abs(gap))}`}</span>{gap >= 0 ? ' d’avance sur le rythme' : ' sous le rythme'}</>}
          />
      </div>
    </div>
    </Bubble>
  );
}

// Finance : part Owner uniquement (règle du dev, 27/10/2026 : retour à la lecture d'avant
// le 23/09). La page Finance garde sa propre vision (Globale par défaut) ; ici le CEO lit
// ce qu'Owner attend et reçoit. Les ventes du mois (cash, ARR) sont déjà en part Owner.
export default function FinancePanel({ onOpenFinance, dark }) {
  const [period, setPeriod] = useState(todayMonth);
  const finance = useDashboardData(`/api/v1/finance-periods?period=${period}`, 60000, { keep: keepFinance });
  const sales = useDashboardData(`/api/v1/ceo-dashboard/sales?period=${period}`);
  const k = useMemo(() => (finance.data ? computeKpis(finance.data.periods, 'owner') : null), [finance.data]);
  const who = useMemo(() => (finance.data ? countOwner(finance.data.periods) : null), [finance.data]);
  const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(new Date(`${period}-01T12:00:00Z`));
  const { reduce, item, list } = useMotionPrefs();
  const s = sales.data;
  // Nouveau du mois : les ventes signées du mois, part Owner. Cash = mensualités + contrats annuels ;
  // ARR = mensualités × 12 + contrats annuels. Une vente sans montant ou formule n'entre dans aucun des deux.
  const missingNote = s?.missing_amount_or_plan ? [{ note: `${intFr(s.missing_amount_or_plan)} vente${s.missing_amount_or_plan > 1 ? 's' : ''} sans montant ou formule, hors calcul.` }] : [];
  const cashRows = s ? [
    { label: 'Mensualités', value: euroCents(s.monthly) },
    step('+', 'Contrats annuels', euroCents(s.annual)),
    result('Nouveau cash', euro(newSalesCash(s))),
    ...missingNote,
  ] : [];
  const salesRows = s ? [
    { label: 'Mensualités', value: euroCents(s.monthly) },
    step('×', '12 mois', euroCents(Number(s.monthly) * 12)),
    step('+', 'Contrats annuels', euroCents(s.annual)),
    result('Nouvel ARR', euro(s.annualized)),
    { label: 'Ventes comptées', value: intFr(s.count) },
    ...missingNote,
  ] : [];
  return (
    <section className="an-section" aria-label="Finance">
      <Inscription reduce={reduce} sub="Owner uniquement" right={<PeriodSelect value={period} onChange={setPeriod} label="Mois des indicateurs finance" />}>Finance</Inscription>
      <motion.div className="an-grid an-grid--2" variants={list()} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}>
        <motion.article className="an-panel" variants={item} aria-busy={finance.loading}>
          <div className="an-panel-title"><h3>Récupération<small>reçu / attendu</small></h3></div>
          <PanelState error={finance.error} retry={finance.retry}>
            <div className="an-recov">
              <Recovery title="Du mois" Icon={Wallet} received={k?.receivedTotal} expected={k?.expectedGlobal} period={period} loading={finance.loading} dark={dark}
                receivedLabel={who ? `Reçu de ${clients(who.paid)} pour ${monthName}` : ''} expectedLabel={who ? `Attendu de ${clients(who.expected)}` : ''} />
              <Recovery title="Des antérieurs" Icon={RotateCcw} received={k?.recoveredPrior} expected={k?.openingDebt} period={period} loading={finance.loading} dark={dark}
                receivedLabel={who ? `Recouvré auprès de ${clients(who.recovered)}` : ''} expectedLabel={who ? `Créances de ${clients(who.debt)} au 1er ${monthName}` : ''} />
            </div>
          </PanelState>
          <div className="an-panel-foot">
            <span>Part Owner HT</span>
            <button type="button" className="an-link" onClick={() => onOpenFinance(period)}>Voir dans Finance <ArrowUpRight size={15} aria-hidden="true" /></button>
          </div>
        </motion.article>

        <motion.article className="an-panel" variants={item} aria-busy={sales.loading}>
          <div className="an-panel-title"><h3>Nouveau du mois<small>ventes signées</small></h3></div>
          <PanelState error={sales.error} retry={sales.retry}>
            <div className="an-new">
              <Bubble rows={cashRows} dark={dark} align="start">
                <div className="an-figure">
                  <span className="an-figure-label"><Banknote size={13} strokeWidth={2.2} aria-hidden="true" /> Nouveau cash</span>
                  <span className="an-figure-value an-figure-value--md">{sales.loading ? <Dash /> : euro(newSalesCash(s))}</span>
                  <div className="an-kv"><span>Mensualités</span><strong>{sales.loading ? '—' : euro(s?.monthly)}</strong></div>
                  <div className="an-kv"><span>Annuités</span><strong>{sales.loading ? '—' : euro(s?.annual)}</strong></div>
                </div>
              </Bubble>
              <Bubble rows={salesRows} dark={dark} align="start">
                <div className="an-figure">
                  <span className="an-figure-label"><TrendingUp size={13} strokeWidth={2.2} aria-hidden="true" /> Nouvel ARR</span>
                  <span className="an-figure-value an-figure-value--md an-money">{sales.loading ? <Dash /> : <>{euro(s?.annualized)}<span className="an-unit">/ an</span></>}</span>
                  <div className="an-kv"><span>Mensualités × 12</span><strong>{sales.loading ? '—' : euro(Number(s?.monthly) * 12)}</strong></div>
                  <div className="an-kv"><span>Annuités</span><strong>{sales.loading ? '—' : euro(s?.annual)}</strong></div>
                </div>
              </Bubble>
            </div>
          </PanelState>
          {/* Dev 10/12/2026 : les ventes comptées valent pour les deux chiffres, elles passent au pied, aligné sur celui de Récupération. */}
          <div className="an-panel-foot">
            <span>{s ? `${intFr(s.count)} vente${s.count > 1 ? 's' : ''} comptée${s.count > 1 ? 's' : ''}${s.missing_amount_or_plan ? ` · ${intFr(s.missing_amount_or_plan)} sans montant` : ''}` : '\u00a0'}</span>
          </div>
        </motion.article>
      </motion.div>
    </section>
  );
}
