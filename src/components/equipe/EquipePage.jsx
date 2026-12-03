import React, { memo, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarPlus, CalendarX2, CheckCheck, Headset, Star, TrendingUp, Users } from 'lucide-react';
import { fmtEuro } from '../../pages/SettersStats/settersStats.js';
import {
  absentees, countPeople, fmtDay, groupSales, initialsOf, legibleOnWhite, listSetters, MODE_LABELS, salesSheetPath, setterSheetPath, withSales,
} from './equipeData';
import useEquipeData, { prefetchEquipe } from './useEquipeData';
import SalesLayout from '../salesSpace/SalesLayout';
import { Failed, Seg, SearchField, StateBox, StatStrip } from '../salesSpace/parts';
import './equipe.css';

// ÉQUIPE : qui est dans l'équipe commerciale, ce qu'elle fait ce mois-ci, et un clic pour ouvrir un compte en lecture seule (mode « ghost »).
// Onglet « Équipe Sales / Setters » de l'espace Sales (/ceo/sales-team). Base visuelle des statistiques de Tracking Finance (fond grège chaud, cartes
// blanches fines, étiquettes pastel) ; le cadre (navigation, titre, bilan, cartes, recherche) est celui, commun, de l'espace Sales : components/salesSpace/.
//   · Sales    : une carte par équipe (capitaine en tête, « Sans équipe » en dernier) ; chaque personne = photo, nom, capitaine / rôle / absence, ventes du mois en jauge ;
//   · Setters  : à plat, en tableau (il n'y a plus d'équipes côté setters) : sales suivis, arrivée des leads, RDV posés / honorés / ventes du mois.
// Les chiffres viennent des routes existantes (classements du Suivi des ventes) ; inconnu = « — », jamais 0 inventé. Lecture seule.

const num = (n) => (n == null ? '—' : Number(n).toLocaleString('fr-FR'));
const plural = (n, one, many) => `${num(n)} ${n > 1 ? many : one}`;

function Avatar({ src, name, small }) {
  const [failed, setFailed] = useState(false);
  const cls = `eq-ava${small ? ' is-sm' : ''}`;
  if (src && !failed) {
    const px = small ? 26 : 48;
    return <img className={cls} src={src} alt="" width={px} height={px} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  }
  return <span className={cls} aria-hidden="true">{initialsOf(name)}</span>;
}

// ── Sales ───────────────────────────────────────────────────────────────────────────────────────────────────
const Person = memo(function Person({ m, max }) {
  const pct = m.sales != null && max > 0 ? Math.max(m.sales > 0 ? 4 : 0, Math.round((m.sales / max) * 100)) : 0;
  const body = (
    <>
      <span className="eq-cover" aria-hidden="true" />
      <span className="eq-sticker">
        <Avatar key={m.avatar || m.key} src={m.avatar} name={m.name} />
        {m.isCaptain && <Star className="eq-star" size={16} strokeWidth={1.6} aria-hidden="true" />}
      </span>
      <b className="eq-person-name">{m.name}</b>
      {(m.isCaptain || m.roleLabel || m.until) && (
        <span className="eq-tags">
          {m.isCaptain && <span className="eq-tag is-team">Capitaine</span>}
          {m.roleLabel && <span className="eq-tag">{m.roleLabel}</span>}
          {m.until && <span className="eq-tag is-amber">Absent jusqu’au {fmtDay(m.until)}</span>}
        </span>
      )}
      <span className="eq-meter">
        <span className="eq-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
        <span className="eq-person-n">{m.sales == null ? '—' : plural(m.sales, 'vente', 'ventes')}</span>
      </span>
      {m.email && <ArrowUpRight className="eq-open" size={15} strokeWidth={2} aria-hidden="true" />}
    </>
  );
  const cls = `eq-person${m.until ? ' is-away' : ''}`;
  if (!m.email) return <div className={cls}>{body}</div>;
  return <Link className={cls} to={salesSheetPath(m.email)} title={m.email}>{body}</Link>;
});

const Team = memo(function Team({ group, max }) {
  const style = group.neutral ? undefined : { '--t': group.color, '--tl': legibleOnWhite(group.color) || undefined };
  const titleId = `eq-team-${group.key}`;
  const n = group.members.length;
  return (
    <section className={`sx-card has-tape eq-team${group.neutral ? ' is-none' : ''}`} style={style} aria-labelledby={titleId}>
      <header className="sx-card-head">
        <h2 id={titleId} className="sx-card-title">{group.label}</h2>
        <span className="sx-card-meta">{plural(n, 'personne', 'personnes')}{group.sales != null ? ` · ${plural(group.sales, 'vente', 'ventes')}` : ''}</span>
      </header>
      <ul className="eq-people">
        {group.members.map((m) => <li key={m.key}><Person m={m} max={max} /></li>)}
      </ul>
    </section>
  );
});

// ── Setters ─────────────────────────────────────────────────────────────────────────────────────────────────
const MAX_STACK = 4;
const SetterRow = memo(function SetterRow({ s }) {
  const shown = s.served.slice(0, MAX_STACK);
  const rest = s.served.length - shown.length;
  const name = s.email
    ? <Link className="eq-srow-link" to={setterSheetPath(s.email)} title={s.email}><b>{s.name}</b></Link>
    : <b>{s.name}</b>;
  return (
    <div className="eq-srow">
      <div className="eq-scell eq-scell-who">
        <span className="eq-sticker"><Avatar key={s.avatar || s.key} src={s.avatar} name={s.name} /></span>
        {name}
        {s.email && <ArrowUpRight className="eq-open" size={15} strokeWidth={2} aria-hidden="true" />}
      </div>
      <div className="eq-scell">
        <span className="eq-lab">Sales suivis</span>
        {s.served.length === 0 ? <span className="eq-nil">—</span> : (
          <span className="eq-stack" title={s.served.map((p) => p.name).join(', ')}>
            {shown.map((p) => <Avatar key={p.key} src={p.avatar} name={p.name} small />)}
            {rest > 0 && <span className="eq-ava is-sm is-more">+{rest}</span>}
            <span className="eq-stack-n">{s.served.length}</span>
          </span>
        )}
      </div>
      <div className="eq-scell">
        <span className="eq-lab">Arrivée des leads</span>
        {s.modes.length === 0 ? <span className="eq-nil">—</span> : (
          <span className="eq-tags">{s.modes.map((k) => <span key={k} className={`eq-tag is-${k}`}>{MODE_LABELS[k]}</span>)}</span>
        )}
      </div>
      <div className="eq-scell eq-scell-n"><span className="eq-lab">RDV posés</span><b>{num(s.rdv)}</b></div>
      <div className="eq-scell eq-scell-n"><span className="eq-lab">RDV honorés</span><b>{num(s.qualified)}</b></div>
      <div className="eq-scell eq-scell-n"><span className="eq-lab">Ventes</span><b>{num(s.sales)}</b></div>
    </div>
  );
});

// ── États ───────────────────────────────────────────────────────────────────────────────────────────────────
function Skeleton({ flat }) {
  return (
    <div className={flat ? 'sx-card has-tape' : 'eq-teams'} role="status" aria-label="Chargement">
      {flat
        ? Array.from({ length: 6 }, (_, i) => <i className="sx-skel eq-skel-row" key={i} />)
        : [0, 1].map((p) => (
          <div className="sx-card has-tape" key={p}>
            <i className="sx-skel eq-skel-title" />
            <div className="eq-people">{Array.from({ length: 4 }, (_, i) => <i className="sx-skel eq-skel-person" key={i} />)}</div>
          </div>
        ))}
    </div>
  );
}

const Empty = ({ children }) => <StateBox>{children}</StateBox>;

// Recherche sans casse ni accents.
const norm = (v) => String(v || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

// `view` : « sales » ou « setters » ; `onView` le change ; `onReady` : premier affichage complet (ou échec), attendu par l'espace Sales.
export default function EquipePage({ darkMode = false, view, onView, onReady }) {
  const [search, setSearch] = useState('');
  const sales = useEquipeData('sales', true);
  const perf = useEquipeData('perf', view === 'sales');
  const setters = useEquipeData('setters', view === 'setters');
  const setterPerf = useEquipeData('setterPerf', view === 'setters');

  const base = useMemo(() => (sales.data ? groupSales(sales.data.users, sales.data.teams) : null), [sales.data]);
  const salesIndex = perf.data ? perf.data.index : null;
  const filled = useMemo(() => (base ? withSales(base, salesIndex) : null), [base, salesIndex]);
  const people = useMemo(() => (base ? base.flatMap((g) => g.members) : []), [base]);
  const setterRows = useMemo(
    () => (setters.data ? listSetters(setters.data, { people, teams: sales.data ? sales.data.teams : [], perf: setterPerf.data ? setterPerf.data.index : null }) : null),
    [setters.data, people, sales.data, setterPerf.data],
  );

  const onSales = view === 'sales';
  const current = onSales ? sales : setters;
  const ready = onSales ? !!filled : !!setterRows && !sales.loading;
  const warm = () => prefetchEquipe(onSales ? 'setters' : 'sales');
  const settled = !!current.error || (ready && !(onSales ? perf.loading : setterPerf.loading));
  useEffect(() => { if (settled) onReady?.(); }, [settled]); // eslint-disable-line react-hooks/exhaustive-deps
  const query = norm(search);

  // Chiffres du haut de page.
  let facts;
  if (onSales) {
    const away = base ? absentees(base) : null;
    const teamCount = base ? base.filter((g) => !g.neutral).length : 0;
    facts = [
      { icon: Users, tone: 'blue', label: 'Commerciaux', value: base ? num(countPeople(base)) : '—', note: teamCount > 0 ? plural(teamCount, 'équipe', 'équipes') : null },
      { icon: TrendingUp, tone: 'green', label: 'Ventes du mois', value: salesIndex?.totals ? num(salesIndex.totals.sales) : '—', note: salesIndex?.totals ? fmtEuro(salesIndex.totals.revenue) : null },
      { icon: CalendarX2, tone: 'amber', label: 'Absents aujourd’hui', value: away ? num(away.length) : '—', note: away && away.length > 0 ? away.slice(0, 3).map((m) => m.name.split(' ')[0]).join(', ') + (away.length > 3 ? '…' : '') : null },
    ];
  } else {
    const t = setterPerf.data?.index?.totals;
    facts = [
      { icon: Headset, tone: 'blue', label: 'Setters', value: setterRows ? num(setterRows.length) : '—' },
      { icon: CalendarPlus, tone: 'amber', label: 'RDV posés du mois', value: t ? num(t.rdv) : '—' },
      { icon: CheckCheck, tone: 'green', label: 'RDV honorés', value: t ? num(t.qualified) : '—' },
      { icon: TrendingUp, tone: 'peach', label: 'Ventes', value: t ? num(t.sales) : '—' },
    ];
  }

  // Recherche : un nom (ou le nom d'une équipe, qui garde alors tous ses membres).
  const shownGroups = useMemo(() => {
    if (!filled || !query) return filled ? filled.groups : null;
    return filled.groups
      .map((g) => (norm(g.label).includes(query) ? g : { ...g, members: g.members.filter((m) => norm(m.name).includes(query)) }))
      .filter((g) => g.members.length > 0);
  }, [filled, query]);
  const shownSetters = useMemo(() => (setterRows && query ? setterRows.filter((s) => norm(s.name).includes(query)) : setterRows), [setterRows, query]);

  let body;
  if (current.error) body = <Failed onRetry={current.reload}>Données indisponibles</Failed>;
  else if (!ready) body = <Skeleton flat={!onSales} />;
  else if (onSales) {
    body = shownGroups.length === 0
      ? <Empty>{query ? 'Aucun commercial ne correspond à cette recherche.' : 'Aucun commercial trouvé.'}</Empty>
      : <div className="eq-teams">{shownGroups.map((g) => <Team key={g.key} group={g} max={filled.max} />)}</div>;
  } else {
    body = shownSetters.length === 0
      ? <Empty>{query ? 'Aucun setter ne correspond à cette recherche.' : 'Aucun setter trouvé.'}</Empty>
      : (
        <section className="sx-card has-tape eq-table" aria-label="Setters">
          <div className="eq-thead" aria-hidden="true"><span>Setter</span><span>Sales suivis</span><span>Arrivée des leads</span><span>RDV posés</span><span>RDV honorés</span><span>Ventes</span></div>
          {shownSetters.map((s) => <SetterRow key={s.key} s={s} />)}
        </section>
      );
  }

  const views = [{ id: 'sales', label: 'Sales', icon: Users }, { id: 'setters', label: 'Setters', icon: Headset }];
  return (
    <SalesLayout
      current="sales_team"
      title="Équipe Sales / Setters"
      actions={<Seg options={views} value={view} onChange={onView} label="Vue de l'équipe" onWarm={warm} />}
      darkMode={darkMode}
    >
      <div className={`eq-root${darkMode ? ' is-dark' : ''}`}>
        <StatStrip items={facts} label="Bilan du mois" />
        <div className="sx-toolbar">
          <SearchField value={search} onChange={setSearch} placeholder={onSales ? 'Rechercher un commercial…' : 'Rechercher un setter…'} label="Rechercher dans l'équipe" />
        </div>
        <div aria-busy={!ready && !current.error}>{body}</div>
      </div>
    </SalesLayout>
  );
}
