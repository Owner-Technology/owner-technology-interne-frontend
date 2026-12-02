import { memo, useDeferredValue, useMemo, useState } from 'react';
import { ArrowUpRight, ChartNoAxesCombined, FileText, FolderOpen, LayoutGrid, LoaderCircle, Phone, RefreshCw, Share2, Star, TriangleAlert, Users, Video } from 'lucide-react';
import { callsOf, fmtN, groupTeams, salesName, sharedCount, teamOf, totalsOf } from './recordingsData';
import { Avatar, Skeleton } from './parts';
import { Chip, Failed, SearchField, StateBox, StatStrip } from '../salesSpace/parts';

// L'onglet « Équipes » : le bilan des enregistrements, la recherche, puis une feuille par équipe avec une carte par sales (4 compteurs cliquables + partagés).
// Chaque compteur ouvre la fiche du sales sur l'onglet correspondant ; le nom ouvre la fiche (Analyses s'il y en a, sinon Notes & transcriptions, comme avant).

// Un chiffre : ombre de chargement tant qu'il est inconnu ET en cours de lecture, « — » s'il reste inconnu après, jamais 0 inventé.
function Value({ value, pending }) {
  if (value == null && pending) return <i className="rc-skel rc-skel-n" role="status" aria-label="Chargement" />;
  return fmtN(value);
}

const COUNTERS = [
  { key: 'calls', icon: Phone, tone: 'green', label: 'Appels' },
  { key: 'videos', icon: Video, tone: 'peach', label: 'Vidéos' },
  { key: 'transcriptions', icon: FileText, tone: 'amber', label: 'Documents' },
  { key: 'analyses', icon: ChartNoAxesCombined, tone: 'blue', label: 'Analyses' },
];

const Person = memo(function Person({ s, avatar, captain, calls, videosLoading, onSelect }) {
  const name = salesName(s);
  const shared = sharedCount(s);
  const values = {
    calls: callsOf(s, calls),
    videos: { value: s.nb_videos ?? null, pending: videosLoading },
    transcriptions: { value: s.nb_transcriptions ?? null, pending: videosLoading },
    analyses: { value: s.nb_scored ?? null, pending: videosLoading },
  };
  return (
    <article className="rc-person">
      <span className="rc-cover" aria-hidden="true" />
      <button type="button" className="rc-open" onClick={() => onSelect(s.email, s.nb_scored ? 'analyses' : 'transcriptions')} title={s.email}>
        <span className="rc-sticker">
          <Avatar key={avatar || s.email} src={avatar} name={name} />
          {captain && <Star className="rc-star" size={14} strokeWidth={1.6} aria-hidden="true" />}
        </span>
        <b>{name}{captain && <i className="rc-sr"> (capitaine)</i>}</b>
      </button>
      <ArrowUpRight className="rc-arrow" size={15} strokeWidth={2} aria-hidden="true" />
      <div className="rc-counts">
        {COUNTERS.map(({ key, icon, tone, label }) => {
          const Glyph = icon;
          const { value, pending } = values[key];
          return (
            <button type="button" key={key} className={`rc-count${value === 0 ? ' is-zero' : ''}`} onClick={() => onSelect(s.email, key)}>
              <Chip icon={Glyph} tone={tone} size={14} />
              <span className="rc-count-t"><b><Value value={value} pending={pending} /></b><span>{label}<i className="rc-sr"> de {name}</i></span></span>
            </button>
          );
        })}
      </div>
      {(shared > 0 || s.error) && (
        <div className="rc-person-foot">
          {shared > 0 && (
            <button type="button" className="rc-shared" onClick={() => onSelect(s.email, 'shared')}>
              <Share2 size={14} aria-hidden="true" />{fmtN(shared)} document{shared > 1 ? 's' : ''} partagé{shared > 1 ? 's' : ''}<ArrowUpRight size={13} aria-hidden="true" />
            </button>
          )}
          {s.error && <span className="rc-tag is-amber"><TriangleAlert size={12} aria-hidden="true" />Accès aux fichiers à rétablir</span>}
        </div>
      )}
    </article>
  );
});

const Team = memo(function Team({ group, avatars, calls, videosLoading, onSelect }) {
  const titleId = `rc-team-${group.key.replace(/\W+/g, '-')}`;
  const n = group.members.length;
  return (
    <section className={`sx-card has-tape rc-team${group.tone ? ` rc-tone-${group.tone}` : ''}`} aria-labelledby={titleId}>
      <header className="sx-card-head">
        <h2 id={titleId} className="sx-card-title">{group.label}</h2>
        <span className="sx-card-meta">{fmtN(n)} sales</span>
      </header>
      <ul className="rc-people">
        {group.members.map((s) => (
          <li key={s.email}><Person s={s} avatar={avatars[String(s.email || '').toLowerCase()]} captain={group.captains.has(s.email)} calls={calls} videosLoading={videosLoading} onSelect={onSelect} /></li>
        ))}
      </ul>
    </section>
  );
});

export default function RecordingsBoard({ data, loading, videosLoading, error, onRefresh, refreshing, onSelectSales, avatars = {}, calls, captains }) {
  const [search, setSearch] = useState('');
  const [team, setTeam] = useState('');
  const query = useDeferredValue(search);
  const sales = data?.sales;
  const { teams, tones, groups } = useMemo(() => groupTeams(sales, { query, team, captains }), [sales, query, team, captains]);
  const counts = useMemo(() => {
    const m = {};
    for (const s of sales || []) { const k = teamOf(s); m[k] = (m[k] || 0) + 1; }
    return m;
  }, [sales]);
  const t = totalsOf(data, calls);
  const busy = refreshing || videosLoading;
  // « Les fichiers n'ont pas tous pu être actualisés » (un scan Drive a échoué pour un compte) : pas de bandeau ni d'étiquette, les fichiers déjà connus restent affichés
  // et le serveur retente seul ; un message affiché à chaque visite donnait l'impression d'une erreur permanente. Le bandeau ne reste que pour les vraies pannes
  // (lecture impossible, actualisation interrompue) ; « Accès aux fichiers à rétablir » (compte sans accès) reste sur la carte, comme avant.
  const showError = !!error && !/pas tous pu/.test(error);
  const pendingFiles = loading || videosLoading;

  let body;
  if (!data && loading) body = <Skeleton />;
  else if (!groups.length && !error) {
    body = (
      <StateBox><FolderOpen size={22} aria-hidden="true" /><span>{(sales || []).length ? 'Aucun sales ne correspond à cette recherche.' : 'Aucun sales à afficher pour le moment.'}</span></StateBox>
    );
  } else {
    body = (
      <div className="rc-teams">
        {groups.map((g) => <Team key={g.key} group={g} avatars={avatars} calls={calls} videosLoading={videosLoading} onSelect={onSelectSales} />)}
      </div>
    );
  }

  return (
    <>
      <StatStrip label="Bilan des enregistrements" items={[
        { icon: Users, tone: 'blue', label: 'Sales actifs', value: <Value value={t.sales} pending={loading && !data} /> },
        { icon: Phone, tone: 'green', label: 'Appels ce mois-ci', value: <Value value={t.calls} pending={!!calls?.loading} /> },
        { icon: ChartNoAxesCombined, tone: 'amber', label: 'Analyses', value: <Value value={t.scored} pending={loading && !data} /> },
        { icon: Video, tone: 'peach', label: 'Vidéos', value: <Value value={t.videos} pending={pendingFiles} /> },
        { icon: FileText, tone: 'terra', label: 'Notes & transcriptions', value: <Value value={t.docs} pending={pendingFiles} /> },
      ]} />

      <div className="sx-toolbar">
        <SearchField value={search} onChange={setSearch} placeholder="Rechercher un sales…" label="Rechercher un sales" />
        <button type="button" className="sx-btn rc-refresh" disabled={busy} onClick={() => onRefresh?.()}>
          {busy ? <LoaderCircle size={16} className="sx-spin" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
          {busy ? 'Actualisation…' : 'Actualiser'}
        </button>
        {teams.length > 1 && (
          <div className="sx-pills" role="group" aria-label="Filtrer par équipe">
            <button type="button" className="sx-pill" aria-pressed={!team} onClick={() => setTeam('')}>
              <LayoutGrid size={15} strokeWidth={2} aria-hidden="true" />Toutes les équipes<small>{fmtN((sales || []).length)}</small>
            </button>
            {teams.map((name) => (
              <button type="button" key={name} className={`sx-pill${tones[name] ? ` rc-tone-${tones[name]}` : ''}`} aria-pressed={team === name} onClick={() => setTeam(team === name ? '' : name)}>
                <i className="sx-pill-dot" aria-hidden="true" />{name}<small>{fmtN(counts[name] || 0)}</small>
              </button>
            ))}
          </div>
        )}
      </div>

      {showError && (data
        // Des données sont là (liste légère ou fichiers déjà connus) : simple avertissement, avec la vraie phrase de la page.
        ? (
          <div className="sx-state is-warn" role="alert">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>{/^(Les fichiers|L[’']actualisation)/.test(error) ? error : 'Les enregistrements n’ont pas pu être actualisés.'}{data.light ? '' : ' Les fichiers déjà connus restent affichés.'}</span>
            <button type="button" className="sx-btn is-sm" onClick={() => onRefresh?.()}>Réessayer</button>
          </div>
        )
        : <Failed onRetry={() => onRefresh?.()}>Les enregistrements n’ont pas pu être chargés.</Failed>)}
      <div aria-busy={!data && loading}>{body}</div>
    </>
  );
}
