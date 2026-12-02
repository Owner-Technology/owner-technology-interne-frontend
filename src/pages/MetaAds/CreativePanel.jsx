// src/pages/MetaAds/CreativePanel.jsx — le détail d'une créa, pour creuser.
//
// S'ouvre au clic sur une créa (onglet Créas ou onglet Campagnes au niveau
// publicité) : le visuel en grand, le score et ses composantes, l'entonnoir
// leads → R1 tenus → R2 tenus → ventes, les coûts, la recommandation, et les
// clients signés rattachés à cette créa. Si la ligne vient du tableau
// Campagnes (sans entonnoir), le panneau va chercher la créa dans le
// leaderboard de la même période. « Voir sur quoi Jev se base » déplie les
// probabilités de tous les choix proposés à Jev et le dossier qu'il a lu.

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import apiClient from '../../services/apiClient.js';
import AdSwitch from '../../components/ceoCockpit/AdSwitch.jsx';
import CreativeThumb from './CreativeThumb.jsx';
import Pict from './icons.jsx';
import { Ring, Funnel, Pill, EASE } from './motion.jsx';
import { fmtInt, fmtEur, fmtEur2, fmtRoas, fmtDay, fmtPct } from './theme.js';
import { fmtProfit, monthLabel, BRACKETS } from './profit.js';

const norm = (v) => String(v || '').trim().toLowerCase();

export const RECO_TONE = {
  observer: 'navy', garder: 'muted', decliner: 'green', hook: 'amber', qualif: 'amber', noshow: 'red', couper: 'red',
  scale: 'green', keep: 'muted', variant: 'green', fix_qualification: 'amber', fix_noshow: 'amber', stop: 'red', wait: 'navy',
  reduce_budget: 'amber', relaunch: 'green', leave_stopped: 'muted', check_tracking: 'amber',
};
const agoLabel = (iso) => {
  if (!iso) return '';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return mins < 1 ? "à l'instant" : mins < 60 ? `il y a ${mins} min` : `il y a ${Math.floor(mins / 60)} h`;
};
export const toneColors = (T, tone) => ({
  green: { color: T.green, bg: T.accentBg },
  navy: { color: T.text, bg: T.track },
  amber: { color: T.amber, bg: T.isDark ? 'rgba(217,163,92,0.16)' : 'rgba(185,138,58,0.12)' },
  red: { color: T.red, bg: T.isDark ? 'rgba(217,123,108,0.16)' : 'rgba(181,84,74,0.10)' },
  muted: { color: T.textMuted, bg: T.surfaceAlt },
}[tone] || { color: T.textMuted, bg: T.surfaceAlt });

export function scoreColor(score, T) {
  if (score == null) return T.textFaint;
  if (score >= 65) return T.green;
  if (score >= 40) return T.primary;
  return T.red;
}

function Block({ T, icon, title, children, sub }) {
  return (
    <section style={{ marginTop: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <Pict name={icon} size={16} color={T.accent} />
        <h4 style={{ margin: 0, fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: T.textMuted }}>{title}</h4>
        {sub && <span style={{ fontSize: 11.5, color: T.textFaint }}>{sub}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ T, label, value, strong }) {
  return (
    <div style={{ padding: '10px 12px', borderRadius: T.radiusSm, background: T.surfaceAlt }}>
      <div style={{ fontSize: 11, color: T.textFaint, fontWeight: 600 }}>{label}</div>
      <div style={{ marginTop: 3, fontSize: 16, fontWeight: 500, color: strong || T.text, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  );
}

const pctLabel = (p) => `${Math.round((p || 0) * 100)} %`;

// Rentabilité d'un montant face à la dépense : « aujourd’hui » = montant collecté, « sur l’année » = contrats signés.
function ProfitStat({ T, label, amount, profit, roas, horizon }) {
  const positive = profit != null && profit >= 0;
  const color = profit == null ? T.textFaint : positive ? T.green : T.red;
  const verdict = profit == null ? 'aucune vente' : positive ? `rentable ${horizon}` : horizon === 'aujourd’hui' ? 'pas encore rentable' : `pas rentable ${horizon}`;
  return (
    <div style={{ padding: '10px 12px', borderRadius: T.radiusSm, background: T.surfaceAlt }}>
      <div style={{ fontSize: 11, color: T.textFaint, fontWeight: 600 }}>{label}</div>
      <div style={{ marginTop: 3, fontSize: 16, fontWeight: 500, color: T.text, fontVariantNumeric: 'tabular-nums' }}>{fmtEur(amount)}</div>
      <div style={{ marginTop: 4, fontSize: 12, fontWeight: 600, color }}>
        {verdict}{profit != null && <span style={{ fontVariantNumeric: 'tabular-nums' }}> · {fmtProfit(profit)} · ROAS {fmtRoas(roas)}</span>}
      </div>
    </div>
  );
}

// Depuis le lancement (ou le début du suivi par créa) : toutes les ventes de ses leads face à toute sa dépense.
function LifetimeBlock({ T, row }) {
  const lt = row.lifetime;
  const ws = row.webinar_session;
  if (!lt && !ws) return null;
  if (!lt) {
    return (
      <Block T={T} icon="roas" title="Depuis le lancement" sub={`session ${ws.session}`}>
        <div style={{ fontSize: 12.5, color: T.textMuted, lineHeight: 1.5, marginBottom: 8 }}>
          Créa webinaire : la landing ne transmet pas la créa, les ventes sont celles de la session que sa campagne a alimentée
          ({fmtInt(ws.session_sales)} vente{ws.session_sales > 1 ? 's' : ''} pour {fmtEur(ws.campaign_spend_eur)} de campagne).
          {ws.campaign_creatives?.length > 0 && (
            <> Campagne {ws.campaign} : {ws.campaign_creatives.map((cr) => `${cr.name} ${fmtEur(cr.spend_eur)}`).join(', ')}
              {ws.other_creatives?.count > 0 && `, ${ws.other_creatives.count} autre${ws.other_creatives.count > 1 ? 's' : ''} créa${ws.other_creatives.count > 1 ? 's' : ''} ${fmtEur(ws.other_creatives.spend_eur)}`}.</>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          <ProfitStat T={T} label="Montant collecté" amount={ws.cash_at_signature_eur} profit={ws.profit_pct_cash} roas={ws.roas_cash} horizon="aujourd’hui" />
          <ProfitStat T={T} label="CA sur l’année" amount={ws.contract_value_eur} profit={ws.profit_pct_contract} roas={ws.roas_contract} horizon="sur l’année" />
        </div>
      </Block>
    );
  }
  const provisional = (lt.recent_spend_pct ?? 0) >= 30;
  return (
    <Block T={T} icon="roas" title="Depuis le lancement" sub={`depuis ${monthLabel(lt.since_month)}${lt.launched_before_tracking ? ' (suivi par créa)' : ''}`}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        <Stat T={T} label="Dépense" value={fmtEur(lt.spend_eur)} />
        <Stat T={T} label="Ventes" value={fmtInt(lt.sales)} strong={lt.sales ? T.green : undefined} />
        <Stat T={T} label="Coût par vente" value={fmtEur(lt.cost_per_sale_eur)} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
        <ProfitStat T={T} label="Montant collecté" amount={lt.cash_at_signature_eur} profit={lt.profit_pct_cash} roas={lt.roas_cash} horizon="aujourd’hui" />
        <ProfitStat T={T} label="CA sur l’année (contrats signés)" amount={lt.contract_value_eur} profit={lt.profit_pct_contract} roas={lt.roas_contract} horizon="sur l’année" />
      </div>
      <div style={{ marginTop: 8, fontSize: 11.5, color: T.textFaint, lineHeight: 1.5 }}>
        {provisional
          ? `${lt.recent_spend_pct} % de cette dépense a moins de ${lt.maturity_days} jours : 90 % des ventes arrivent dans ce délai, le résultat va encore monter.`
          : `L’essentiel de cette dépense a plus de ${lt.maturity_days} jours : le résultat est quasi définitif.`}
        {lt.launched_before_tracking && ' Lancée avant que les leads portent leur créa : le cumul part de ce moment-là.'}
      </div>
    </Block>
  );
}

// Taille des entreprises des leads de la période, et ventes par tranche depuis le lancement.
function CompanySizeBlock({ T, row, reduce }) {
  const size = row.company_size;
  if (!size || !size.leads_with_headcount) return null;
  const max = Math.max(...BRACKETS.map((b) => size.leads_by_headcount[b] || 0), 1);
  const sold = row.lifetime?.sales_by_headcount || {};
  return (
    <Block T={T} icon="audience" title="Taille des entreprises" sub="leads de la période">
      <div style={{ display: 'grid', gap: 6 }}>
        {BRACKETS.map((b, i) => {
          const n = size.leads_by_headcount[b] || 0;
          const big = i >= 3;
          return (
            <div key={b} style={{ display: 'grid', gridTemplateColumns: '92px 1fr 70px', gap: 8, alignItems: 'center', fontSize: 11.5 }}>
              <span style={{ color: big ? T.text : T.textMuted, fontWeight: big ? 600 : 400 }}>{b} salariés</span>
              <div style={{ height: 6, borderRadius: 99, background: T.track, overflow: 'hidden' }}>
                <motion.div initial={reduce ? { scaleX: n / max } : { scaleX: 0 }} animate={{ scaleX: Math.max(0.02, n / max) }}
                  transition={{ duration: 0.6, delay: reduce ? 0 : i * 0.04, ease: EASE }}
                  style={{ height: '100%', transformOrigin: 'left center', background: big ? T.green : T.textFaint, borderRadius: 99 }} />
              </div>
              <span style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                {fmtInt(n)} <span style={{ color: T.textFaint, fontWeight: 500 }}>{fmtPct((n / size.leads_with_headcount) * 100, 0)}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 8, fontSize: 12, color: T.textMuted, lineHeight: 1.5 }}>
        <strong style={{ color: T.text }}>{fmtPct(size.big_leads_pct, 1)}</strong> des leads ont 11 salariés et plus
        {size.account_big_leads_pct != null && <> (compte : {fmtPct(size.account_big_leads_pct, 1)})</>}.
        {Object.keys(sold).length > 0 && <> Ventes depuis le lancement : {Object.entries(sold).map(([b, n]) => `${n} en ${b === 'inconnue' ? 'tranche inconnue' : `${b} salariés`}`).join(', ')}.</>}
      </div>
    </Block>
  );
}

// Le raisonnement de Jev, replié par défaut : probabilités de chaque choix proposé (selon le statut et le type
// de la créa), qualité jugée, puis le dossier transmis, calculé et rédigé côté serveur. Rien n'est généré ici.
function JevBasis({ T, decision, tone, reduce }) {
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState(false);
  const choices = decision.probabilities || [];
  const basis = decision.basis || [];
  if (!choices.length && !basis.length) {
    return <div style={{ marginTop: 12, fontSize: 11.5, color: T.textFaint }}>Le détail du raisonnement sera disponible à la prochaine analyse de Jev.</div>;
  }
  const heading = { fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: T.textFaint };
  const link = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 0', border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, color: T.accent };
  return (
    <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${T.border}` }}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} style={{ ...link, fontSize: 12.5 }}>
        <motion.span animate={{ rotate: open ? 270 : 180 }} transition={{ duration: reduce ? 0 : 0.24, ease: EASE }} style={{ display: 'inline-flex' }}>
          <Pict name="back" size={14} color={T.accent} />
        </motion.span>
        {open ? 'Masquer le raisonnement' : 'Voir sur quoi Jev se base'}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="basis" initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={{ duration: 0.34, ease: EASE }} style={{ overflow: 'hidden' }}>
            <div style={{ display: 'grid', gap: 18, paddingTop: 12 }}>
              {choices.length > 0 && (
                <div>
                  <div style={heading}>Choix proposés à Jev</div>
                  <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                    {choices.map((c, i) => {
                      const kept = c.action === decision.action;
                      return (
                        <div key={c.action} style={{ display: 'grid', gridTemplateColumns: '156px 1fr 40px', gap: 8, alignItems: 'center', fontSize: 11.5 }}>
                          <span title={c.label} style={{ color: kept ? T.text : T.textMuted, fontWeight: kept ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.label}{c.action === decision.overridden_from && <span style={{ color: T.textFaint, fontWeight: 400 }}> · réponse de Jev</span>}
                          </span>
                          <div style={{ height: 6, borderRadius: 99, background: T.track, overflow: 'hidden' }}>
                            <motion.div initial={reduce ? { scaleX: c.p || 0 } : { scaleX: 0 }} animate={{ scaleX: Math.max(0.02, c.p || 0) }}
                              transition={{ duration: 0.6, delay: reduce ? 0 : 0.12 + i * 0.04, ease: EASE }}
                              style={{ height: '100%', transformOrigin: 'left center', background: kept ? tone.color : T.textFaint, borderRadius: 99 }} />
                          </div>
                          <span style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: kept ? T.text : T.textMuted }}>{pctLabel(c.p)}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ marginTop: 8, fontSize: 11.5, color: T.textFaint, lineHeight: 1.5 }}>
                    Probabilités estimées par Jev pour chaque choix.
                    {decision.quality_label && <> Qualité jugée : <strong style={{ color: T.text, fontWeight: 600 }}>{decision.quality_label}</strong>
                      {decision.quality_confidence != null && ` (confiance ${pctLabel(decision.quality_confidence)})`}.</>}
                  </div>
                </div>
              )}
              {basis.map((section) => (
                <div key={section.title}>
                  <div style={heading}>{section.title}</div>
                  <div style={{ marginTop: 6, padding: '2px 12px', borderRadius: T.radiusSm, background: T.surfaceAlt }}>
                    {section.rows.map(([label, value], i) => (
                      <div key={label} style={{ display: 'grid', gridTemplateColumns: '42% minmax(0, 1fr)', gap: 10, padding: '7px 0', borderTop: i ? `1px solid ${T.border}` : 'none', fontSize: 12, lineHeight: 1.45 }}>
                        <span style={{ color: T.textMuted }}>{label}</span>
                        <span style={{ color: T.text, fontVariantNumeric: 'tabular-nums' }}>{value ?? '—'}</span>
                      </div>
                    ))}
                  </div>
                  {section.comments?.length > 0 && (
                    <>
                      <button type="button" onClick={() => setComments((v) => !v)} aria-expanded={comments} style={{ ...link, marginTop: 6, fontSize: 12 }}>
                        {comments ? 'Masquer les commentaires' : `Lire les ${section.comments.length} commentaires transmis à Jev`}
                      </button>
                      {comments && (
                        <div style={{ display: 'grid', gap: 8, marginTop: 6, maxHeight: 420, overflowY: 'auto', paddingRight: 4 }}>
                          {section.comments.map((c, i) => (
                            <div key={i} style={{ paddingLeft: 10, borderLeft: `2px solid ${T.border}`, fontSize: 12, color: T.textMuted, lineHeight: 1.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{c}</div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Les pubs Meta qui portent cette créa, chacune avec son ensemble, son compte et un bouton couper / relancer.
// Rien n'apparaît pour un rôle qui n'a pas la main sur les pubs.
function MetaAdsBlock({ T, name, campaign }) {
  const [ads, setAds] = useState(null);
  useEffect(() => {
    let alive = true;
    setAds(null);
    apiClient.get(`/api/v1/lead-statistics/cockpit/ads/instances?name=${encodeURIComponent(name)}&campaign=${encodeURIComponent(campaign || '')}`)
      .then((r) => { if (alive) setAds(r?.ads || []); })
      .catch(() => { if (alive) setAds([]); });
    return () => { alive = false; };
  }, [name, campaign]);
  if (!ads?.length) return null;
  return (
    <Block T={T} icon="spend" title="Dans Meta" sub={`${ads.length} pub${ads.length > 1 ? 's' : ''}`}>
      <div style={{ display: 'grid', border: `1px solid ${T.border}`, borderRadius: T.radiusSm, overflow: 'hidden' }}>
        {ads.map((a, i) => (
          <div key={a.ad_id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12, alignItems: 'center', padding: '9px 12px', borderTop: i ? `1px solid ${T.border}` : 0 }}>
            <span style={{ minWidth: 0, display: 'grid', gap: 2 }}>
              <span style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.adset_name}</span>
              <span style={{ fontSize: 11, color: T.textFaint, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.account || `Compte ${a.account_id}`}</span>
            </span>
            <AdSwitch id={a.ad_id} status={a.effective_status} name={name} where={[a.adset_name, a.account || `Compte ${a.account_id}`].filter(Boolean).join(' · ')} />
          </div>
        ))}
      </div>
    </Block>
  );
}

export default function CreativePanel({ row, sales, period, T, jev, onClose, enrichment = null }) {
  const reduce = useReducedMotion();
  const [full, setFull] = useState(row);
  const [lookup, setLookup] = useState(false);

  // Ligne sans entonnoir (tableau Campagnes) : on complète depuis le leaderboard.
  useEffect(() => {
    setFull(row);
    if (!row || row.r1_fait != null) return undefined;
    let alive = true;
    setLookup(true);
    apiClient.get(`/api/v1/marketing/meta-ads/leaderboard?since=${period.since}&until=${period.until}`)
      .then((r) => {
        if (!alive) return;
        const hit = (r?.rows || []).find((x) => norm(x.name) === norm(row.name));
        if (hit) setFull({ ...row, ...hit });
      })
      .catch(() => {})
      .finally(() => { if (alive) setLookup(false); });
    return () => { alive = false; };
  }, [row, period]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mine = useMemo(() => (sales?.detail || []).filter((s) => s.attributed_to && norm(s.attributed_to) === norm(row?.name)), [sales, row]);
  if (!row) return null;
  const r = full || row;
  const hasFunnel = r.r1_fait != null;
  const leads = hasFunnel ? Math.max(r.crm_leads || 0, r.leads_meta || 0) : (r.leads ?? r.match ?? 0);
  const active = (r.status || 'active') === 'active';
  const decision = r.jev || null;
  const tone = toneColors(T, decision ? (decision.tone || RECO_TONE[decision.action] || 'muted') : 'muted');
  const subs = !decision && r.subs ? [['Coût par lead', r.subs.cpl], ['Lead → R1 tenu', r.subs.r1], ['R1 → R2', r.subs.r2], ['Closing', r.subs.close], ['Volume', r.subs.vol]] : [];
  const signals = decision ? [
    ['Données suffisantes', decision.signals?.enough_data, true],
    ['Fatigue de la créa', decision.signals?.fatigue, false],
    ['Retours sales négatifs', decision.signals?.sales_feedback_negative, false],
  ] : [];
  const jevStatus = jev?.status;
  const ventesCa = r.ca ?? mine.reduce((s, x) => s + (x.amount || 0), 0);

  return (
    <>
      <motion.div onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
        style={{ position: 'fixed', inset: 0, background: T.scrim || 'rgba(18,27,53,0.34)', zIndex: 80, backdropFilter: T.scrim ? undefined : 'blur(2px)' }} />
      <motion.aside role="dialog" aria-label={`Détail de la créa ${r.name}`}
        initial={reduce ? { x: 0, opacity: 1 } : { x: 56, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { x: 56, opacity: 0 }}
        transition={{ duration: 0.36, ease: EASE }}
        style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(460px, 100vw)', zIndex: 81, background: T.surface, color: T.text,
          boxShadow: T.panelShadow || '-12px 0 40px rgba(18,27,53,0.18)', borderRadius: T.panelRadius, overflowY: 'auto', padding: '18px 22px 32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: T.accent }}>Créa</span>
          <button onClick={onClose} aria-label="Fermer" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: T.radiusSm, border: `1px solid ${T.border}`, background: T.surface, color: T.textMuted, cursor: 'pointer' }}>
            <Pict name="close" size={16} />
          </button>
        </div>

        <div style={{ marginTop: 14 }}>
          <CreativeThumb creative={r.creative} name={r.name} size="fluid" aspect="4 / 3" radius={T.radius} T={T} />
        </div>
        <h3 style={{ margin: '14px 0 4px', fontSize: 19, fontWeight: 500, lineHeight: 1.2 }}>{r.name}</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5, color: T.textMuted }}>
          {r.campaign_name && <span>{r.campaign_name}</span>}
          <Pill T={T} color={active ? T.green : T.textMuted} bg={active ? T.accentBg : T.surfaceAlt}>
            <span style={{ width: 6, height: 6, borderRadius: 99, background: active ? T.green : T.textFaint }} />{active ? 'Active' : 'Inactive'}
          </Pill>
          {r.confidence && <Pill T={T}>confiance {r.confidence}</Pill>}
        </div>

        {enrichment}

        <MetaAdsBlock T={T} name={r.name} campaign={r.campaign_name} />

        {(r.score != null || lookup) && (
          <Block T={T} icon="score" title={decision ? 'Score Jev' : 'Score'} sub={decision ? `décidé par Jev ${agoLabel(decision.decided_at)}` : (r.score_source === 'rules' && jevStatus === 'ready' ? 'score de repli (règles) : créa non analysée par Jev' : '0 à 100, lissé sur la période')}>
            {lookup && r.score == null ? <div style={{ fontSize: 12.5, color: T.textFaint }}>Recherche dans le leaderboard…</div> : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <Ring value={(r.score || 0) / 100} size={72} stroke={6} color={scoreColor(r.score, T)} label={Math.round(r.score || 0)} sub="/ 100" T={T} />
                <div style={{ flex: 1, display: 'grid', gap: 6 }}>
                  {decision && (
                    <div style={{ display: 'grid', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Pill T={T} color={tone.color} bg={tone.bg}>{decision.action_label}</Pill>
                        {decision.confidence != null && <span style={{ fontSize: 11.5, color: T.textMuted }}>confiance {Math.round(decision.confidence * 100)} %</span>}
                      </div>
                      {signals.map(([label, p, positive]) => (
                        <div key={label} title={`Probabilité estimée par Jev : ${Math.round((p || 0) * 100)} % de chances que ce soit vrai`} style={{ display: 'grid', gridTemplateColumns: '132px 1fr 44px', gap: 8, alignItems: 'center', fontSize: 11.5 }}>
                          <span style={{ color: T.textMuted }}>{label}</span>
                          <div style={{ height: 6, borderRadius: 99, background: T.track, overflow: 'hidden' }}>
                            <motion.div initial={reduce ? { scaleX: p || 0 } : { scaleX: 0 }} animate={{ scaleX: Math.max(0.02, p || 0) }} transition={{ duration: 0.7, ease: EASE }}
                              style={{ height: '100%', transformOrigin: 'left center', background: positive ? T.green : ((p || 0) >= 0.5 ? T.amber : T.textFaint), borderRadius: 99 }} />
                          </div>
                          <span style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{Math.round((p || 0) * 100)} %</span>
                        </div>
                      ))}
                      <div style={{ fontSize: 10.5, color: T.textFaint, marginTop: 2 }}>Probabilités estimées par Jev</div>
                    </div>
                  )}
                  {subs.map(([label, v]) => (
                    <div key={label} style={{ display: 'grid', gridTemplateColumns: '92px 1fr 34px', gap: 8, alignItems: 'center', fontSize: 11.5 }}>
                      <span style={{ color: T.textMuted }}>{label}</span>
                      <div style={{ height: 6, borderRadius: 99, background: T.track, overflow: 'hidden' }}>
                        <motion.div initial={reduce ? { scaleX: v } : { scaleX: 0 }} animate={{ scaleX: Math.max(0.02, v || 0) }} transition={{ duration: 0.7, ease: EASE }}
                          style={{ height: '100%', transformOrigin: 'left center', background: T.green, borderRadius: 99 }} />
                      </div>
                      <span style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{Math.round((v || 0) * 100)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Block>
        )}

        <Block T={T} icon="funnel" title="Entonnoir" sub={hasFunnel ? 'leads de la période' : 'leads de la période (détail CRM indisponible)'}>
          {hasFunnel ? (
            <>
              <Funnel T={T} steps={[{ label: 'Leads', value: leads }, { label: 'R1 posés', value: r.r1_pose }, { label: 'R1 tenus', value: r.r1_fait }, { label: 'R2 tenus', value: r.r2_fait }, { label: 'Ventes', value: r.ventes }]} />
              {r.r1_noshow > 0 && <div style={{ marginTop: 8, fontSize: 11.5, color: T.textFaint }}>{fmtInt(r.r1_noshow)} no-show en R1 ({fmtPct((r.r1_noshow / Math.max(1, r.r1_pose)) * 100, 0)} des R1 posés)</div>}
            </>
          ) : (
            <Funnel T={T} steps={[{ label: 'Leads Meta', value: r.leads ?? 0 }, { label: 'Retrouvés CRM', value: r.match ?? 0 }, { label: 'Ventes', value: r.ventes ?? mine.length }]} />
          )}
        </Block>

        <Block T={T} icon="spend" title="Les chiffres">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            <Stat T={T} label="Dépense" value={fmtEur(r.spend)} />
            <Stat T={T} label="Coût par lead" value={fmtEur2(r.cpl)} />
            {hasFunnel ? <Stat T={T} label="Coût par R1 tenu" value={fmtEur2(r.cpr1)} /> : <Stat T={T} label="CPM" value={fmtEur2(r.cpm)} />}
            {r.webinar_session ? (
              <>
                <Stat T={T} label="Ventes de la session" value={fmtInt(r.webinar_session.session_sales)} strong={T.green} />
                <Stat T={T} label="Coût par vente (session)" value={fmtEur(r.webinar_session.cost_per_sale_eur)} />
                <Stat T={T} label="Retour sur dépense (session)" value={fmtRoas(r.webinar_session.roas_contract)} strong={(r.webinar_session.roas_contract ?? 0) >= 1 ? T.green : undefined} />
              </>
            ) : (
              <>
                <Stat T={T} label="Ventes" value={fmtInt(r.ventes ?? mine.length)} strong={T.green} />
                <Stat T={T} label="Coût par vente" value={fmtEur(r.cac ?? (r.ventes ? r.spend / r.ventes : null))} />
                <Stat T={T} label="Retour sur dépense" value={fmtRoas(r.roas ?? (r.spend ? ventesCa / r.spend : null))} strong={(r.roas ?? 0) >= 1 ? T.green : undefined} />
              </>
            )}
          </div>
        </Block>

        <LifetimeBlock T={T} row={r} />
        <CompanySizeBlock T={T} row={r} reduce={reduce} />

        <Block T={T} icon="info" title="Décision Jev" sub={decision ? `${decision.model || 'jev'} · ${agoLabel(decision.decided_at)}` : undefined}>
          {decision ? (
            <>
              <div style={{ padding: '12px 14px', borderRadius: T.radiusSm, background: tone.bg }}>
                <div style={{ fontSize: 15, fontWeight: 650, color: tone.color, letterSpacing: '-0.01em' }}>{decision.action_label}</div>
                {decision.guardrail && <div style={{ marginTop: 4, fontSize: 12.5, color: T.textMuted, lineHeight: 1.45 }}>{decision.guardrail}</div>}
                {decision.alternatives?.length > 0 && (
                  <div style={{ marginTop: 6, fontSize: 12, color: T.textMuted }}>Aussi envisagé : {decision.alternatives.map((a) => `${a.label} (${Math.round(a.p * 100)} %)`).join(' · ')}</div>
                )}
              </div>
              <div style={{ marginTop: 12, fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: T.textFaint }}>Ce que Jev a vu</div>
              <ul style={{ margin: '6px 0 0', paddingLeft: 16, display: 'grid', gap: 4 }}>
                {(decision.facts || []).map((f, i) => <li key={i} style={{ fontSize: 12.5, color: T.textMuted, lineHeight: 1.45 }}>{f}</li>)}
              </ul>
              <JevBasis T={T} decision={decision} tone={tone} reduce={reduce} />
              {jev?.glossary?.length > 0 && (
                <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: T.radiusSm, background: T.surfaceAlt, fontSize: 11.5, color: T.textMuted, lineHeight: 1.5 }}>
                  {jev.glossary.map(([term, def]) => <div key={term}><strong style={{ color: T.text }}>{term}</strong> : {def}</div>)}
                </div>
              )}
            </>
          ) : (
            <div style={{ fontSize: 12.5, color: T.textFaint, lineHeight: 1.5 }}>
              {jevStatus === 'pending' ? 'Jev analyse les créas de cette période, la décision arrive dans quelques secondes.'
                : jevStatus === 'ready' ? 'Créa non analysée par Jev sur cette période (au-delà des 80 créas les plus dépensières, ou sans dépense).'
                  : jevStatus === 'unconfigured' ? 'Jev n’est pas configuré sur le serveur.' : 'Décision Jev indisponible pour le moment.'}
            </div>
          )}
        </Block>

        <Block T={T} icon="sales" title="Ventes signées" sub={`${mine.length} sur la période`}>
          {mine.length === 0 ? <div style={{ fontSize: 12.5, color: T.textFaint }}>Aucune vente déclarée rattachée à cette créa sur la période.</div> : (
            <div style={{ display: 'grid', gap: 6 }}>
              {mine.map((s) => (
                <div key={s.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '2px 10px', padding: '9px 12px', borderRadius: T.radiusSm, background: T.surfaceAlt }}>
                  <span style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.client || '—'} <span style={{ color: T.textFaint, fontWeight: 500 }}>{s.numero_client || ''}</span></span>
                  <span style={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: T.green }}>{fmtEur(s.amount)}</span>
                  <span style={{ fontSize: 11.5, color: T.textFaint }}>{fmtDay(s.date)} · {s.seller || 'vendeur inconnu'}</span>
                </div>
              ))}
            </div>
          )}
        </Block>
      </motion.aside>
    </>
  );
}
