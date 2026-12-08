// Partager un mail en commentaire « Interne » d'un client (dev 08/12/2026 : « depuis l'email, le mettre dans l'interne, en
// commentaire, et taguer les personnes pour qu'ils checkent cet email. Les autres personnes pourront voir uniquement cet
// email »). Le client est déjà choisi quand l'expéditeur est sur le board, sinon on le cherche ; un mot, des @ ; le serveur
// relit le mail dans la boîte et le publie en .eml dans le fil interne, qui prévient les personnes taguées.
// Mouvement (dev 08/12/2026) : le bloc s'ouvre en hauteur sous les gestes (260 ms) ; une fois partagé, la saisie fond et
// laisse la coche avec le lien vers le fil. Mouvement réduit : fondus seuls.
import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion, useReducedMotion } from 'framer-motion';
import { Check, Search } from 'lucide-react';
import MentionTextarea from '../../components/MentionTextarea';
import { useMentionDirectories } from '../../components/clientComments/CommentAudience.jsx';
import { Tag } from '../TrackingSheetFinance/components/PageKit.jsx';
import { mentionedIds } from '../../utils/mentions.js';
import { isOutOfOnboarding } from '../../utils/boardClientState.js';
import { EASE } from '../Tickets/ticketMotion.js';
import { clientLabel, clientPath, mailApi, mailError } from './mailModel.js';

export default function MailShare({ open, id, client: known }) {
  const reduce = useReducedMotion();
  // Masqué seulement pendant le mouvement : ouvert, la liste des mentions déborde sans être rognée.
  const [moving, setMoving] = useState(false);
  return (
    <AnimatePresence initial={false}>
      {open && (
        <Motion.div key="share" className="ml-share-wrap" style={{ overflow: moving ? 'hidden' : 'visible' }}
          initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={reduce ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0, transition: { duration: 0.2, ease: EASE } }}
          transition={{ duration: 0.26, ease: EASE }}
          onAnimationStart={() => setMoving(true)} onAnimationComplete={() => setMoving(false)}>
          <ShareForm id={id} known={known} />
        </Motion.div>
      )}
    </AnimatePresence>
  );
}

function ShareForm({ id, known }) {
  const navigate = useNavigate();
  const fieldId = useId();
  const [client, setClient] = useState(known ? { numero_client: known, societe: '' } : null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const people = useMentionDirectories(client?.numero_client, !!client).internal;

  const share = async () => {
    if (!client || busy) return;
    setBusy(true); setError('');
    try {
      const comment = await mailApi.share(id, { numero_client: client.numero_client, body: draft.trim(), mentions: mentionedIds(draft, people) });
      setDone({ numero: client.numero_client, comment: comment?.id });
    } catch (err) {
      setError(err?.status === 422 || err?.status === 403 ? (err.message || mailError(err).text) : 'Le partage n’a pas abouti. Réessayez.');
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <Motion.div className="ml-share is-done" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
        <span className="ml-share-check"><Check size={15} strokeWidth={2.2} /></span>
        <span>Partagé dans l’interne · {clientLabel(done.numero)}</span>
        <button type="button" className="ml-link ml-share-open"
          onClick={() => navigate(`${clientPath(done.numero)}&focus=comments${done.comment ? `&comment=${done.comment}` : ''}`)}>Voir le fil</button>
      </Motion.div>
    );
  }
  return (
    <div className="ml-share">
      <div className="ml-share-client">
        {client ? (
          <>
            <Tag tone="blue">{clientLabel(client.numero_client)}</Tag>
            {client.societe && <span className="ml-share-co">{client.societe}</span>}
            <button type="button" className="ml-link ml-share-change" onClick={() => setClient(null)}>Changer</button>
          </>
        ) : <ClientSearch onPick={setClient} />}
      </div>
      <MentionTextarea id={fieldId} value={draft} onChange={setDraft} people={people} rows={3} className="ml-share-ta"
        aria-label="Message pour l'équipe" placeholder="Un mot pour l’équipe, @ pour taguer…"
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); share(); } }} />
      <div className="ml-share-bar">
        {error && <span className="ml-error" role="alert">{error}</span>}
        <button type="button" className="fst-btn is-dark is-small" onClick={share} disabled={!client || busy}>
          {busy ? 'Partage…' : 'Partager en interne'}
        </button>
      </div>
    </div>
  );
}

// Expéditeur hors board : on cherche le client comme on tague une personne (dev 09/12/2026 : « le tag ne fonctionne
// pas pareil pour les clients ») : suggestions dès la première lettre, par numéro, société, gérant ou e-mail, classées
// par le serveur (client_search) ; flèches pour choisir, Entrée pour prendre. La liste précédente reste affichée pendant
// la frappe : rien ne clignote.
function ClientSearch({ onPick }) {
  const listId = useId();
  const [q, setQ] = useState('');
  const [found, setFound] = useState({ q: '', clients: [] });
  const [active, setActive] = useState(0);
  const term = q.trim();
  useEffect(() => {
    if (!term) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      mailApi.clients(term).then((r) => { if (alive) { setFound({ q: term, clients: r.clients || [] }); setActive(0); } })
        .catch(() => { if (alive) setFound({ q: term, clients: [] }); });
    }, 90);
    return () => { alive = false; clearTimeout(timer); };
  }, [term]);
  const list = term ? found.clients : [];
  const settled = term && found.q === term;
  const onKeyDown = (e) => {
    if (!list.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onPick(list[Math.min(active, list.length - 1)]);
    }
  };
  return (
    <div className="ml-share-search">
      <label className="ml-share-field">
        <Search size={15} aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKeyDown} autoFocus
          placeholder="Client : numéro, société, gérant ou e-mail" aria-label="Chercher le client"
          role="combobox" aria-expanded={list.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={list.length ? `${listId}-${Math.min(active, list.length - 1)}` : undefined} />
      </label>
      {list.length > 0 && (
        <div className="ml-share-results" role="listbox" id={listId} aria-label="Clients">
          {list.map((c, i) => (
            <button key={c.numero_client} id={`${listId}-${i}`} type="button" role="option" tabIndex={-1}
              aria-selected={i === Math.min(active, list.length - 1)} onMouseEnter={() => setActive(i)} onClick={() => onPick(c)}>
              <Tag tone="blue">{clientLabel(c.numero_client)}</Tag>
              <span className="ml-share-co-name">{c.societe || '–'}</span>
              {c.contact && <span className="ml-share-who">{c.contact}</span>}
              {isOutOfOnboarding(c.etat) && <span className="ml-share-left">{c.etat}</span>}
            </button>
          ))}
        </div>
      )}
      {settled && !list.length && <p className="ml-share-none">Aucun client pour « {term} ».</p>}
    </div>
  );
}
