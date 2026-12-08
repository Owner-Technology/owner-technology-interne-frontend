// Onglet « Équipe tech » de la page Tickets (dev 08/12/2026, direction : meta.can_see_all) : une carte par dev avec ses
// tickets en cours, en retard, livrés et ses heures (GET /api/v1/tickets/stats) ; un clic ouvre la liste filtrée sur lui.
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, CircleAlert, CircleCheck, Hourglass, RefreshCw, Inbox } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { Empty, Stat, Stats } from '../TrackingSheetFinance/components/PageKit.jsx';
import { hoursLabel } from './ticketsModel.js';

const count = (n) => String(Number(n) || 0);
const hours = (n) => (Number(n) ? hoursLabel(n) : '0 h');

export default function TeamTab({ onPick, face }) {
  const [state, setState] = useState({ data: null, error: '' });
  const load = useCallback(async () => {
    try { setState({ data: await apiClient.get('/api/v1/tickets/stats'), error: '' }); }
    catch (e) { setState((prev) => ({ ...prev, error: e?.message || 'Chiffres indisponibles.' })); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(timer);
  }, [load]);

  if (state.error && !state.data) return <Empty boxed>{state.error}</Empty>;
  if (!state.data) {
    return (
      <div className="tk-team" aria-busy="true" aria-label="Chargement de l’équipe">
        {[0, 1].map((i) => (
          <div key={i} className="tk-team-card is-skel-row" aria-hidden="true">
            <span className="tk-team-head"><span className="tk-skel is-face" /><span className="tk-skel is-line" style={{ width: 140 }} /></span>
            <span className="tk-skel-row">{[0, 1, 2, 3].map((j) => <span key={j} className="tk-skel is-block" style={{ flex: 1, height: 78, margin: 0 }} />)}</span>
          </div>
        ))}
      </div>
    );
  }
  const devs = state.data.devs || [];
  return (
    <div className="tk-team">
      {devs.map((d) => (
        <button key={d.id} type="button" className="tk-team-card" onClick={() => onPick({ assignee: String(d.id) })}>
          <span className="tk-team-head">
            {face(d)}
            <span className="tk-team-name">{d.name}</span>
            <ArrowUpRight size={15} className="tk-team-go" aria-hidden="true" />
          </span>
          <Stats>
            <Stat label="En cours" text={count(d.open)} Icon={RefreshCw} />
            <Stat label="En retard" text={count(d.late)} Icon={CircleAlert} tone={Number(d.late) > 0 ? 'red' : undefined} />
            <Stat label="Livrés ce mois" text={count(d.delivered_month)} note={`${count(d.delivered)} au total`} Icon={CircleCheck} />
            <Stat label="Heures ce mois" text={hours(d.spent_hours_month)} note={`${hours(d.spent_hours)} au total`} Icon={Hourglass} />
          </Stats>
        </button>
      ))}
      <button type="button" className="tk-team-card is-unassigned" onClick={() => onPick({ assignee: 'none', status: 'open' })}>
        <span className="tk-team-head">
          <span className="tk-face is-md tk-face-empty"><Inbox size={16} /></span>
          <span className="tk-team-name">Pas encore pris</span>
          <ArrowUpRight size={15} className="tk-team-go" aria-hidden="true" />
        </span>
        <Stats><Stat label="Tickets" text={count(state.data.unassigned)} Icon={Inbox} /></Stats>
      </button>
      {!devs.length && <Empty boxed>Aucun dev.</Empty>}
    </div>
  );
}
