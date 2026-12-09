// Déclarer (ou modifier) une absence, depuis « Heures et absences ». Une fenêtre = un geste : la personne, la durée, les
// jours sur un calendrier, le type, un commentaire ; le décompte et la reprise se lisent dans le pied, qui reste en place.
// La règle d'enregistrement (périodes Finance, demande exceptionnelle) vient de absences/absenceDraft.js, comme l'ancien
// formulaire du Profil. Une fenêtre avec une saisie ne se ferme pas d'un clic à côté : la croix, Annuler ou Échap.
// Mouvement (dev 08/12/2026 : « refaire le pop-up Déclarer une absence, plus motion design et dans le style épuré ») :
// - la fenêtre monte en fondu (0,3 s) et, à la fermeture, se range vers le bouton qui l'a ouverte (useFoldBack, 0,3 s) ;
// - le pouce Journée | Matin | Après-midi glisse (ressort 520/40) ; changer de mois fait glisser la grille dans le sens
//   de la flèche (0,24 s) ; la plage choisie se pose sous le pointeur ;
// - le nombre de jours glisse d'une valeur à la suivante (0,2 s) ; la recherche d'une personne, la ligne Finance et
//   l'erreur s'ouvrent en hauteur ; réussite : coche qui apparaît dans le bouton, puis la fenêtre se range.
// Mouvement réduit : fondus seuls, la grille change sans glisser.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion as Motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, ShieldCheck, X } from "lucide-react";
import apiClient from "../../services/apiClient";
import { EASE } from "../perfSales/motion.jsx";
import { useFoldBack } from "../../pages/Tickets/ticketMotion.js";
import { Collapse, Segmented } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";
import { PERIODS, TYPES, absenceSpan, countLabel, dateObject, nextDay } from "../absences/absenceDates";
import { useAbsenceDraft } from "../absences/absenceDraft";
import { useDialogKeys } from "../absences/dialogKeys";
import { isHoliday } from "../../utils/frenchHolidays.js";
import { Face } from "./absenceBits.jsx";
import { TYPE_ICON, capital, datesLabel, typeTone } from "./labels.js";
import "./declare.css";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fold = (t) => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function DeclareDialog({ open, initial, people, onClose, onSaved }) {
  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && <Dialog key={initial ? `edit-${initial.id}` : "new"} initial={initial} people={people} onClose={onClose} onSaved={onSaved} />}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  );
}

function Dialog({ initial, people, onClose, onSaved }) {
  const reduce = useReducedMotion();
  const box = useFoldBack(reduce);
  useDialogKeys(box.ref, onClose);
  const me = apiClient.getUser();
  const [userId, setUserId] = useState(initial?.user_id || me?.id);
  const draft = useAbsenceDraft({ userId, initial });
  const { form, policy, span, missing, exceptional, restricted, vacationBlocked, saving, error } = draft;
  const [done, setDone] = useState(false);
  const today = policy?.today || form.start_date;
  // Pendant qu'on choisit le dernier jour, le pied compte la plage survolée.
  const [preview, setPreview] = useState(null);
  const shown = preview ? { ...form, start_date: preview[0], end_date: preview[1] } : form;
  const shownSpan = preview ? absenceSpan(shown, policy?.working_days) : span;

  // Les personnes que l'on peut déclarer (soi d'abord) ; une seule = pas de choix à montrer.
  const [team, setTeam] = useState(null);
  useEffect(() => {
    if (initial) return undefined;
    let alive = true;
    apiClient.get("/api/v1/users/manageable").then((list) => alive && setTeam(list || [])).catch(() => alive && setTeam([]));
    return () => { alive = false; };
  }, [initial]);
  const face = (u) => {
    const seen = people?.get((u?.email || "").toLowerCase());
    return { name: u?.full_name || seen?.full_name || u?.email || "", email: u?.email, avatar_url: seen?.avatar_url || u?.avatar_url };
  };
  const target = initial
    ? { full_name: initial.full_name, email: initial.email, avatar_url: initial.avatar_url }
    : (team || []).find((u) => u.id === userId) || { full_name: me?.full_name, email: me?.email, is_self: true };

  // Ses absences déjà posées, pour les voir sur le calendrier (celle qu'on modifie exceptée).
  const [taken, setTaken] = useState([]);
  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    setTaken([]);
    Promise.all([
      apiClient.get(`/api/v1/users/${userId}/unavailability`).catch(() => []),
      apiClient.get(`/api/v1/users/${userId}/absence-requests`).catch(() => []),
    ]).then(([absences, requests]) => {
      if (!alive) return;
      setTaken([
        ...(absences || []).filter((a) => !initial || a.id !== initial.id).map((a) => ({ ...a, pending: false })),
        ...(requests || []).filter((r) => r.status === "pending").map((r) => ({ ...r, pending: true })),
      ]);
    });
    return () => { alive = false; };
  }, [userId, initial]);

  const submit = async (e) => {
    e?.preventDefault();
    if (missing || saving || done) return;
    const ok = await draft.save(async () => { setDone(true); await sleep(reduce ? 250 : 650); });
    if (ok) onSaved?.();
  };

  const action = initial ? "Enregistrer" : exceptional ? "Envoyer pour validation" : "Déclarer";
  const title = initial ? "Modifier l’absence" : "Déclarer une absence";
  const half = form.period !== "full";

  return (
    <Motion.div className="ab-root dc-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} transition={{ duration: 0.2 }}>
      <Motion.form ref={box.ref} className="dc-dialog fst-root fst-embed" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        initial={box.initial} animate={box.animate} exit={box.exit} onSubmit={submit} noValidate>
        <header className="dc-head">
          <h3>{title}</h3>
          <button type="button" className="dc-x" onClick={onClose} aria-label="Fermer"><X size={17} /></button>
        </header>

        <div className="dc-body">
          <Person target={target} face={face} team={initial ? null : team} userId={userId} onPick={setUserId} />

          <Segmented options={Object.entries(PERIODS).map(([key, label]) => ({ key, label: key === "full" ? "Journée" : label }))}
            value={form.period} onChange={(v) => draft.set("period", v)} label="Durée" />

          <Calendar start={form.start_date} end={form.end_date} single={half} today={today} workingDays={policy?.working_days}
            taken={taken} onPick={draft.setRange} onPreview={setPreview} />

          <div className="dc-types" role="radiogroup" aria-label="Type d’absence">
            {Object.entries(draft.typeOptions).map(([key, label]) => {
              const Icon = TYPE_ICON[key];
              const on = form.absence_type === key;
              return (
                <button key={key} type="button" role="radio" aria-checked={on} className={`dc-type${on ? " fst-tag" : ""}`} data-tone={typeTone(key)}
                  onClick={() => draft.set("absence_type", key)}>
                  {Icon && <Icon size={14} strokeWidth={2} aria-hidden="true" />}{key === "conge" ? TYPES.conge : label}
                </button>
              );
            })}
          </div>

          <Collapse open={restricted}>
            <div className="dc-finance" data-blocked={vacationBlocked || undefined}>
              <ShieldCheck size={16} aria-hidden="true" />
              {vacationBlocked
                ? <span>Pas de congé vacances sur cette période Finance</span>
                : (
                  <label className="dc-check">
                    <input type="checkbox" checked={form.exceptional} onChange={(e) => draft.set("exceptional", e.target.checked)} />
                    <span>Demande exceptionnelle, validée par la direction</span>
                  </label>
                )}
            </div>
          </Collapse>

          <Note value={form.description || ""} required={exceptional} onChange={(v) => draft.set("description", v)} />
        </div>

        <Collapse open={Boolean(error)}>
          <p className="dc-error" role="alert">{error}</p>
        </Collapse>

        <footer className="dc-foot">
          <Count span={shownSpan} half={half} period={form.period} dates={datesLabel(shown, today)} reduce={reduce} />
          <button type="button" className="dc-cancel" onClick={onClose}>Annuler</button>
          <button type="submit" className="dc-go" disabled={Boolean(missing) || saving} data-done={done || undefined}
            title={missing === "motif" ? "Le motif est requis" : missing === "exceptional" ? "Cochez « Demande exceptionnelle »" : undefined}>
            <span className={saving || done ? "is-hidden" : undefined}>{action}</span>
            <span className={saving && !done ? undefined : "is-hidden"}>Enregistrement…</span>
            <span className={done ? undefined : "is-hidden"}>
              <Motion.span className="dc-tick" initial={false} animate={done ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 16 }}><Check size={15} strokeWidth={2.4} /></Motion.span>
              {initial ? "Enregistrée" : exceptional ? "Envoyée" : "Déclarée"}
            </span>
          </button>
        </footer>
      </Motion.form>
    </Motion.div>
  );
}

// La personne concernée. Pour un responsable, un clic déplie la recherche ; le choix la replie.
function Person({ target, face, team, userId, onPick }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const many = (team?.length || 0) > 1;
  const list = useMemo(() => (team || []).filter((u) => !query || fold(u.full_name + " " + u.email).includes(fold(query))), [team, query]);
  const pick = (u) => { onPick(u.id); setOpen(false); setQuery(""); };
  const who = face(target);
  const head = (
    <>
      <Face person={who} size={28} />
      <span className="dc-who-name">{who.name}</span>
      {target.is_self && <small>Moi</small>}
    </>
  );
  if (!many) return <div className="dc-who is-fixed">{head}</div>;
  return (
    <div className="dc-person">
      <button type="button" className="dc-who" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {head}<ChevronDown size={16} className="dc-who-cue" aria-hidden="true" />
      </button>
      <Collapse open={open}>
        <div className="dc-people">
          <label className="dc-search">
            <Search size={15} aria-hidden="true" />
            <input autoFocus value={query} placeholder="Rechercher" aria-label="Rechercher une personne" onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
                if (e.key === "Enter") { e.preventDefault(); if (list[0]) pick(list[0]); }
              }} />
          </label>
          <ul role="listbox" aria-label="Personnes">
            {list.map((u) => (
              <li key={u.id}>
                <button type="button" role="option" aria-selected={u.id === userId} onClick={() => pick(u)}>
                  <Face person={face(u)} size={24} /><span>{u.full_name || u.email}</span>{u.is_self && <small>Moi</small>}
                  {u.id === userId && <Check size={15} aria-hidden="true" />}
                </button>
              </li>
            ))}
            {!list.length && <li className="dc-none">Personne à ce nom</li>}
          </ul>
        </div>
      </Collapse>
    </div>
  );
}

// Le décompte, en grand : il glisse d'une valeur à la suivante.
function Count({ span, half, period, dates, reduce }) {
  const slide = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -10 } };
  const days = span.days;
  // La reprise ne se coupe jamais en fin de ligne : « reprise jeu. 24 déc. » reste d'un bloc.
  const resume = span.resume
    ? dateObject(span.resume).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(/ /g, "\u00a0")
    : null;
  return (
    <div className="dc-count" aria-live="polite">
      <div className="dc-count-big">
        <AnimatePresence mode="popLayout" initial={false}>
          <Motion.b key={days} className="fst-num" {...slide} transition={{ duration: 0.2, ease: EASE }}>
            {days ? Number(days).toLocaleString("fr-FR") : "0"}
          </Motion.b>
        </AnimatePresence>
        <span>{days ? countLabel(days).replace(/^[\d,\s]+/, "") : "jour"}</span>
      </div>
      <small>{days ? `${half ? PERIODS[period] + " · " : ""}${dates}${resume ? ` · reprise\u00a0${resume}` : ""}` : "Aucun jour travaillé sur ces dates"}</small>
    </div>
  );
}

// Commentaire : la zone grandit avec le texte (jusqu'à cinq lignes, puis elle défile).
function Note({ value, required, onChange }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [value]);
  return (
    <label className="dc-note">
      <span>{required ? "Motif" : "Commentaire (facultatif)"}</span>
      <textarea ref={ref} rows={1} maxLength={2000} value={value} required={required} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

const WEEK = ["L", "M", "M", "J", "V", "S", "D"];
const monthOf = (day) => day.slice(0, 7);
const shiftMonth = (month, n) => {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
const weekday = (day) => dateObject(day).getUTCDay() || 7;

// Le calendrier : premier clic = premier jour, second clic = dernier jour (le survol montre la plage) ; en demi-journée,
// un seul clic. Six rangées toujours, pour que la fenêtre ne saute pas d'un mois à l'autre.
function Calendar({ start, end, single, today, workingDays = [1, 2, 3, 4, 5], taken, onPick, onPreview }) {
  const reduce = useReducedMotion();
  const [month, setMonth] = useState(() => monthOf(start));
  const [dir, setDir] = useState(0);
  const [anchor, setAnchor] = useState(null);
  const [hover, setHover] = useState(null);
  const [cursor, setCursor] = useState(start);
  const grid = useRef(null);
  useEffect(() => { setAnchor(null); setHover(null); }, [single]);

  const go = (n) => { setDir(n); setMonth((m) => shiftMonth(m, n)); };
  const first = `${month}-01`;
  const lead = weekday(first) - 1;
  const cells = Array.from({ length: 42 }, (_, i) => nextDay(first, i - lead));
  const [from, to] = anchor && hover ? (hover < anchor ? [hover, anchor] : [anchor, hover]) : [start, end];
  const previewing = Boolean(anchor && hover);
  useEffect(() => { onPreview?.(previewing ? [from, to] : null); }, [previewing, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  const takenOn = (day) => taken.find((t) => t.start_date <= day && t.end_date >= day);

  const pick = (day) => {
    setCursor(day);
    if (single) return onPick(day, day);
    if (!anchor) { setAnchor(day); setHover(null); return onPick(day, day); }
    const [a, b] = day < anchor ? [day, anchor] : [anchor, day];
    setAnchor(null); setHover(null);
    onPick(a, b);
  };
  // Flèches : un jour ou une semaine ; Page préc./suiv. : un mois. Le mois suit le jour visé.
  const move = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const months = { PageUp: -1, PageDown: 1 }[e.key];
    if (!step && !months) return;
    e.preventDefault();
    const next = step ? nextDay(cursor, step) : `${shiftMonth(monthOf(cursor), months)}-${cursor.slice(8)}`.replace(/-(3[01]|29)$/, "-28");
    setCursor(next);
    if (anchor) setHover(next);
    if (monthOf(next) !== month) { setDir(next > cursor ? 1 : -1); setMonth(monthOf(next)); }
    requestAnimationFrame(() => grid.current?.querySelector(`[data-day="${next}"]`)?.focus());
  };
  const label = capital(dateObject(first).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }));
  const slide = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, x: dir * 18 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: dir * -18 } };
  const focusDay = cells.includes(cursor) && monthOf(cursor) === month ? cursor : first;

  return (
    <div className="dc-cal">
      <div className="dc-cal-head">
        <AnimatePresence mode="popLayout" initial={false}>
          <Motion.span key={month} {...slide} transition={{ duration: 0.22, ease: EASE }}>{label}</Motion.span>
        </AnimatePresence>
        <button type="button" className="dc-nav" onClick={() => go(-1)} aria-label="Mois précédent"><ChevronLeft size={16} /></button>
        <button type="button" className="dc-nav" onClick={() => go(1)} aria-label="Mois suivant"><ChevronRight size={16} /></button>
      </div>
      <div className="dc-cal-week" aria-hidden="true">{WEEK.map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="dc-cal-frame" onMouseLeave={() => setHover(null)}>
        <AnimatePresence mode="popLayout" initial={false}>
          <Motion.div key={month} ref={grid} className="dc-cal-grid" role="group" aria-label={label} onKeyDown={move}
            {...slide} transition={{ duration: 0.24, ease: EASE }}>
            {cells.map((day) => {
              if (monthOf(day) !== month) return <span key={day} className="dc-day is-out" aria-hidden="true" />;
              const inside = day >= from && day <= to;
              const edge = day === from && day === to ? "both" : day === from ? "start" : day === to ? "end" : null;
              const holiday = isHoliday(day);
              const off = !workingDays.includes(weekday(day));
              const busy = takenOn(day);
              const name = dateObject(day).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
              return (
                <button key={day} type="button" className="dc-day" data-day={day} tabIndex={day === focusDay ? 0 : -1}
                  data-in={inside || undefined} data-edge={inside ? edge || "mid" : undefined} data-off={off || holiday || undefined}
                  data-holiday={holiday || undefined} data-today={day === today || undefined}
                  aria-pressed={inside} aria-label={`${name}${holiday ? ", férié" : ""}${busy ? `, déjà ${TYPES[busy.absence_type] || "absent"}` : ""}`}
                  title={holiday ? "Férié" : busy ? TYPES[busy.absence_type] || undefined : undefined}
                  onClick={() => pick(day)} onMouseEnter={() => anchor && setHover(day)} onFocus={() => setCursor(day)}>
                  <span>{Number(day.slice(8))}</span>
                  {busy && <i className="fst-tag dc-dot" data-tone={typeTone(busy.absence_type) || "yellow"} data-pending={busy.pending || undefined} />}
                </button>
              );
            })}
          </Motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
