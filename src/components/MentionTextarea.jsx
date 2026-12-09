// Zone de saisie des commentaires de l'espace commun avec mentions « @ » :
// taper « @ » propose les personnes données (le board : Owner, Opti'Lex, finance ; un message « Sales » : Owner et les
// sales, le sales du client en tête), flèches + Entrée/Tab pour choisir,
// Échap pour fermer. Le texte reste du texte : « @Nom Complet » est ce que le serveur reconnaît.
import { useEffect, useMemo, useRef, useState } from 'react';
import { filterPeople, groupLabel, insertMention, mentionQuery, splitMentions } from '../utils/mentions.js';

const NAVY = '#1c1b19', MUTED = '#8b867e', BORDER = '#e8e4de', SOFT = '#f1eee9', GREEN = '#3e7d5a';

function Initials({ name, src }) {
  const letters = String(name || '?').split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  return src
    ? <img src={src} alt="" width={26} height={26} style={{ width: 26, height: 26, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
    : <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 8, background: SOFT, color: NAVY, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 500, flexShrink: 0 }}>{letters}</span>;
}

export function MentionedText({ text, mentions }) {
  const parts = useMemo(() => splitMentions(text, mentions), [text, mentions]);
  return parts.map((part, index) => part.mention
    ? <span key={index} style={{ background: SOFT, color: NAVY, borderRadius: 6, padding: '0 4px', fontWeight: 500 }}>{part.text}</span>
    : <span key={index}>{part.text}</span>);
}

export default function MentionTextarea({ value, onChange, people = [], onKeyDown, style, ...rest }) {
  const ref = useRef(null);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissedAt, setDismissedAt] = useState(null);
  const query = useMemo(() => mentionQuery(value, caret), [value, caret]);
  const options = useMemo(() => (query && dismissedAt !== query.start ? filterPeople(people, query.query) : []), [query, people, dismissedAt]);
  const open = options.length > 0;
  const queryText = query ? query.query : null;
  useEffect(() => { setActive(0); }, [queryText]);
  // La liste défile : la personne choisie aux flèches reste toujours visible dans la fenêtre.
  const listRef = useRef(null);
  useEffect(() => {
    const list = listRef.current, row = list && list.children[active];
    if (!row) return;
    // Défilement de la liste seule (jamais de la page) : la ligne choisie est ramenée dans la fenêtre.
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
  }, [active, open]);

  const syncCaret = (event) => setCaret(event.target.selectionStart ?? String(event.target.value || '').length);
  const pick = (person) => {
    if (!query || !person) return;
    const next = insertMention(value, query.start, caret, person);
    onChange(next.text);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
      setCaret(next.caret);
    });
  };
  const handleKeyDown = (event) => {
    if (open) {
      if (event.key === 'ArrowDown') { event.preventDefault(); setActive(a => (a + 1) % options.length); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); setActive(a => (a - 1 + options.length) % options.length); return; }
      if ((event.key === 'Enter' && !(event.metaKey || event.ctrlKey)) || event.key === 'Tab') { event.preventDefault(); pick(options[active]); return; }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDismissedAt(query.start); return; }
    }
    onKeyDown?.(event);
  };

  return (
    <div style={{ position: 'relative' }}>
      <textarea ref={ref} value={value} style={style} aria-autocomplete="list" aria-expanded={open}
        onChange={(event) => { onChange(event.target.value); syncCaret(event); }}
        onKeyDown={handleKeyDown} onKeyUp={syncCaret} onClick={syncCaret} onSelect={syncCaret} {...rest} />
      {open && (
        <div role="listbox" aria-label="Mentionner une personne"
          style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 30, marginTop: 4, background: 'var(--o-card)', border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: '0 14px 34px rgba(28,27,25,.10), 0 2px 6px rgba(28,27,25,.04)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '6px 12px', fontSize: 11, color: MUTED, borderBottom: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <span style={{ width: 6, height: 6, borderRadius: 3, background: GREEN, display: 'inline-block' }} />
            Mentionner : la personne sera prévenue par e-mail et dans le CRM
          </div>
          <div ref={listRef} style={{ maxHeight: 248, overflowY: 'auto', overscrollBehavior: 'contain', scrollbarWidth: 'thin', scrollbarColor: `${BORDER} transparent` }}>
          {options.map((person, index) => (
            <button type="button" key={person.id} role="option" aria-selected={index === active}
              onMouseDown={(event) => { event.preventDefault(); pick(person); }} onMouseMove={() => active !== index && setActive(index)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', border: 'none', background: index === active ? SOFT : 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
              <Initials name={person.name} src={person.avatar_url} />
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 500, color: NAVY, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{person.name}
                  {/* Annuaire « Sales » (dev 17/11/2026) : le sales à qui le lead du client est attribué, proposé en tête. */}
                  {person.client_sales && <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 6, background: 'light-dark(#e4f0fd, var(--o-blue-bg-d))', color: 'light-dark(#1b6fd0, var(--o-blue-d))', fontSize: 10.5, fontWeight: 500 }}>Sales du client</span>}
                  {/* Annuaire du sales (dev 17/11/2026) : la personne retenue pour la facturation de l'onboarding du client. */}
                  {person.billing_contact && <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 6, background: 'light-dark(#e4f0fd, var(--o-blue-bg-d))', color: 'light-dark(#1b6fd0, var(--o-blue-d))', fontSize: 10.5, fontWeight: 500 }}>Facturation du client</span>}
                </span>
                <span style={{ fontSize: 11, color: MUTED, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{groupLabel(person.role)} · {person.email}</span>
              </span>
            </button>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}
