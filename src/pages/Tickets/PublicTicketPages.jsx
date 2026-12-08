// Pages publiques des tickets (dev 08/12/2026), sans connexion ni menu :
//   - /tickets/invite/:code : un invité (prénom, nom, e-mail) dépose un signalement par le lien qu'on lui a envoyé, avec ses
//     pièces jointes ; le serveur lui envoie par e-mail son lien de suivi, que la page montre aussi ;
//   - /tickets/suivi/:token : l'invité suit sa demande (statut, frise) et y répond.
// Le serveur refuse un lien révoqué ou inconnu (404). Style Owner : toile grège, carte blanche.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import { Empty } from '../TrackingSheetFinance/components/PageKit.jsx';
import OwnerMark from '../../components/shared/Sidebar/OwnerMark.jsx';
import { TicketFormBody } from './TicketForm.jsx';
import { TicketView } from './TicketSheet.jsx';
import { publicTickets } from './publicApi.js';
import '../TrackingSheetFinance/statistics/statistics.css';
import '../../components/automationBoard/automation.css';
import './tickets.css';

function Shell({ title, children }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="tk-public">
        <div className="tk-public-card fst-root fst-embed">
          <header className="tk-public-head"><OwnerMark size={26} />{title && <h1 className="tk-form-title">{title}</h1>}</header>
          {children}
        </div>
      </div>
    </MotionConfig>
  );
}

const Loading = () => <div className="tk-public-pad"><div className="tk-skel" /><div className="tk-skel is-short" /></div>;
const followUrl = (token) => `${window.location.origin}/tickets/suivi/${encodeURIComponent(token)}`;

export function TicketInvitePage() {
  const { code } = useParams();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    publicTickets.invite(code).then(setInvite)
      .catch((e) => setError(e.status === 404 ? 'Ce lien n’est plus valable.' : (e.message || 'Page indisponible.')));
  }, [code]);

  if (error) return <Shell><div className="tk-public-pad"><Empty boxed>{error}</Empty></div></Shell>;
  if (!invite) return <Shell><Loading /></Shell>;
  if (done) {
    const url = followUrl(done.follow_token);
    return (
      <Shell title={`Demande ${done.ref} enregistrée`}>
        <div className="tk-done">
          <p className="tk-done-text">Lien de suivi envoyé à <b>{done.email}</b></p>
          {done.failed?.length > 0 && <p className="tk-error" role="alert">Non envoyé : {done.failed.join(', ')}. Ajoutez-le depuis le suivi.</p>}
          <code className="tk-invite-url">{url}</code>
          <div className="tk-done-actions">
            <button type="button" className="fst-btn" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* copie refusée */ } }}>
              {copied ? <><Check size={14} />Copié</> : <><Copy size={14} />Copier</>}
            </button>
            <Link className="fst-btn is-dark" to={`/tickets/suivi/${encodeURIComponent(done.follow_token)}`}>Suivre ma demande</Link>
          </div>
        </div>
      </Shell>
    );
  }
  return (
    <Shell title={invite.form?.title || 'Signalement'}>
      <TicketFormBody kind="signalement" form={invite.form || { questions: [] }} applications={invite.applications || []} guest
        onSubmit={(payload) => { const { kind: _kind, ...rest } = payload; return publicTickets.submit(code, rest); }}
        onUpload={(result, file) => publicTickets.upload(result.follow_token, file)}
        onDone={(result, { payload, failed }) => setDone({ ...result, email: result?.email || payload.email, failed })} />
    </Shell>
  );
}

export function TicketFollowPage() {
  const { token } = useParams();
  const getBlob = useCallback((id) => publicTickets.blob(token, id), [token]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setData(await publicTickets.follow(token)); setError(''); }
    catch (e) { setError(e.status === 404 ? 'Ce lien de suivi n’est pas valable.' : (e.message || 'Page indisponible.')); }
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(timer);
  }, [load]);

  if (error) return <Shell><div className="tk-public-pad"><Empty boxed>{error}</Empty></div></Shell>;
  if (!data) return <Shell><Loading /></Shell>;
  return (
    <Shell>
      <div className="tk-public-ticket">
        <TicketView ticket={data.ticket || {}} form={data.form} timeline={data.timeline} files={data.files} getBlob={getBlob} meta={null} guestView
          onSend={async (text, files = []) => {
            try {
              if (text) await publicTickets.reply(token, text);
              for (const file of files) await publicTickets.upload(token, file);
            } finally { await load(); }
          }} />
      </div>
    </Shell>
  );
}
