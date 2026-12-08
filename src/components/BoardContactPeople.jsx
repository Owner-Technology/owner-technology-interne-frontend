// Contacts d'un client sur la fiche du board (dev 08/12/2026, demande de l’équipe : « on peut renseigner plusieurs fiches
// de coordonnées par client […] le nom, le prénom, l'email et les téléphones […] basculer entre les deux et mettre qui est
// le contact prioritaire, qui sera la personne qu'on voit par défaut dessus, avec son statut »).
// Le titulaire (la personne transmise par le sales) garde ses lignes d'aujourd'hui ; les personnes ajoutées ont les mêmes
// cinq lignes (Nom, Prénom, Statut, E-mail, Téléphone). La fiche s'ouvre sur le contact prioritaire.
//
// Mouvement (dev 08/12/2026 : « que le slide soit dynamique […] un beau motion design entre les deux […] bien rodé ») :
// - onglet choisi : la pastille blanche glisse jusqu'à lui (ressort 520 / 40) ;
// - les libellés ne bougent pas ; les valeurs partent du côté opposé au clic et les nouvelles arrivent du côté du clic,
//   ligne après ligne (28 ms d'écart), 0,34 s ; l'ancienne valeur s'efface en 0,16 s ;
// - « Rendre prioritaire » : l'onglet remonte en tête en glissant entre les autres, l'étoile se pose, l'étiquette
//   « Prioritaire » remplace le bouton par un léger rebond ;
// - « + Contact » : un onglet vide arrive, les valeurs deviennent des champs par le même glissement.
// Mouvement réduit : simple fondu de 0,15 s, sans déplacement ni rebond.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion as Motion, useReducedMotion } from "framer-motion";
import apiClient from "../services/apiClient";
import { EASE } from "./perfSales/motion.jsx";
import "./BoardContactPeople.css";

const ROLES = ["Gérant(e)", "Cogérant(e)", "Associé(e)", "Assistant(e)", "Comptable", "Secrétaire"];
const HOLDER = "holder";
const keyOf = (p) => (p.is_holder ? HOLDER : String(p.id));
const fullName = (p) => [p.first_name, p.last_name].filter(Boolean).join(" ");
const initials = (p) => (`${(p.first_name || "").trim()[0] || ""}${(p.last_name || "").trim()[0] || ""}` || "?").toUpperCase();
const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const validPhone = (v) => v.replace(/\D/g, "").length >= 8;
const clean = (list) => list.map((v) => String(v || "").trim()).filter(Boolean);

const STAR = (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="m12 2.8 2.75 5.6 6.15.9-4.45 4.33 1.05 6.12L12 16.86 6.5 19.75l1.05-6.12L3.1 9.3l6.15-.9Z" />
  </svg>
);
const PLUS = <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
const PEN = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>;

// Liste servie par le board (`row.contact_people`) : le titulaire existe toujours, même sans ligne en base.
function peopleOf(row) {
  const list = Array.isArray(row?.contact_people) ? row.contact_people : [];
  const holder = list.find((p) => p.is_holder) || { id: null, is_holder: true, role: null, is_priority: false };
  const others = list.filter((p) => !p.is_holder);
  const anyPriority = others.some((p) => p.is_priority);
  return [{ ...holder, is_priority: !anyPriority }, ...others.map((p) => ({ ...p, is_priority: !!p.is_priority }))];
}
// Ordre des onglets : le prioritaire d'abord, puis le titulaire, puis les autres dans leur ordre d'ajout.
const ordered = (people) => [...people.filter((p) => p.is_priority), ...people.filter((p) => !p.is_priority)];

// Une valeur qui glisse : le libellé de la ligne reste en place, seule la valeur change de personne.
function Slide({ k, dir, i, reduce, children }) {
  const variants = reduce ? {
    enter: { opacity: 0 }, center: { opacity: 1, transition: { duration: 0.15 } }, exit: { opacity: 0, transition: { duration: 0.12 } },
  } : {
    enter: (d) => ({ opacity: 0, x: d * 26 }),
    center: { opacity: 1, x: 0, transition: { duration: 0.34, ease: EASE, delay: i * 0.028 } },
    exit: (d) => ({ opacity: 0, x: d * -18, transition: { duration: 0.16, ease: EASE } }),
  };
  return (
    <span className="bcp-slot">
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <Motion.span key={k} className="bcp-slide" custom={dir} variants={variants} initial="enter" animate="center" exit="exit">
          {children}
        </Motion.span>
      </AnimatePresence>
    </span>
  );
}

function RoleChoice({ value, onChange, autoFocus }) {
  const preset = ROLES.includes(value);
  return (
    <span className="bcp-roles">
      {ROLES.map((r) => (
        <Motion.button key={r} type="button" whileTap={{ scale: 0.96 }} className={`bcp-role${value === r ? " is-on" : ""}`}
          aria-pressed={value === r} onClick={() => onChange(value === r ? "" : r)}>{r}</Motion.button>
      ))}
      <input className="bcp-input bcp-input--role" placeholder="Autre statut" value={preset ? "" : value || ""} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)} maxLength={60} aria-label="Autre statut" />
    </span>
  );
}

function MultiInput({ values, onChange, type, placeholder, label }) {
  const list = values.length ? values : [""];
  return (
    <span className="bcp-multi">
      {list.map((v, i) => (
        <span key={i} className="bcp-multi-line">
          <input className="bcp-input" type={type} value={v} placeholder={placeholder} aria-label={i ? `${label} ${i + 1}` : label}
            onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))} />
          {i > 0 && <button type="button" className="bcp-x" aria-label={`Retirer ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}>×</button>}
        </span>
      ))}
      {list.length < 4 && list[list.length - 1].trim() && (
        <button type="button" className="bcp-more" onClick={() => onChange([...list, ""])}>{PLUS}{type === "email" ? "Autre e-mail" : "Autre numéro"}</button>
      )}
    </span>
  );
}

function ValueList({ values }) {
  if (!values.length) return <span className="ob-pv-none">—</span>;
  return (
    <span className="bcp-values">
      {values.map((v) => <span key={v} className="ob-pv-text" title={v}>{v}</span>)}
    </span>
  );
}

/**
 * Lignes « Contact », Nom, Prénom, Statut, E-mail et Téléphone de la section Coordonnées.
 * `Row` : la ligne de propriété du board (libellé, icône, bouton copier). `holder` : les valeurs du titulaire telles
 * qu'affichées aujourd'hui ({ last, first, email, phone } en JSX, et `copy` pour chacune).
 */
// eslint-disable-next-line no-unused-vars -- Row utilisé via JSX (faux positif)
export default function ContactPeople({ row, num, editable, Row, holder, onChanged }) {
  const reduce = useReducedMotion();
  const [people, setPeople] = useState(() => peopleOf(row));
  useEffect(() => { setPeople(peopleOf(row)); }, [row]);
  const tabs = useMemo(() => ordered(people), [people]);
  const [active, setActive] = useState(() => keyOf(ordered(peopleOf(row))[0]));
  const [dir, setDir] = useState(1);
  // Saisie : null, { mode: "new" } ou { mode: "edit", key }. Le brouillon survit tant que la fiche reste ouverte.
  const [form, setForm] = useState(null);
  const [draft, setDraft] = useState(null);
  const [holderRole, setHolderRole] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const firstInput = useRef(null);

  const current = form?.mode === "new" ? null : tabs.find((p) => keyOf(p) === active) || tabs[0];
  const slideKey = form?.mode === "new" ? "new" : form ? `edit-${form.key}` : active;
  const go = (key) => {
    if (key === active && !form) return;
    const from = tabs.findIndex((p) => keyOf(p) === (form?.mode === "new" ? "__new" : active));
    const to = tabs.findIndex((p) => keyOf(p) === key);
    setDir(from === -1 || to >= from ? 1 : -1);
    setForm(null); setError(""); setConfirmRemove(false); setHolderRole(null);
    setActive(key);
  };
  const startNew = () => {
    setDir(1); setError(""); setConfirmRemove(false); setHolderRole(null);
    setDraft({ first_name: "", last_name: "", role: "", emails: [""], phones: [""] });
    setForm({ mode: "new" });
  };
  const startEdit = () => {
    if (!current || current.is_holder) return;
    setDir(1); setError(""); setConfirmRemove(false);
    setDraft({ first_name: current.first_name || "", last_name: current.last_name || "", role: current.role || "",
      emails: (current.emails || []).map((e) => e.value), phones: (current.phones || []).map((p) => p.value) });
    setForm({ mode: "edit", key: keyOf(current) });
  };
  useEffect(() => { if (form) firstInput.current?.focus({ preventScroll: true }); }, [form]);
  // Échap annule la saisie en cours (le brouillon ne part qu'à ce geste ou à « Annuler »).
  useEffect(() => {
    if (!form && holderRole === null) return undefined;
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); setDir(-1); setForm(null); setHolderRole(null); setError(""); } };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [form, holderRole]);
  // Un seul contact : il est prioritaire d'office, ni étoile ni étiquette.
  const several = tabs.length > 1;

  const run = async (fn) => {
    setBusy(true); setError("");
    try { const out = await fn(); onChanged?.(); return out ?? true; }
    catch (e) { setError(e?.message || "La modification n'a pas pu être enregistrée."); return false; }
    finally { setBusy(false); }
  };
  const save = async () => {
    const body = { first_name: draft.first_name.trim(), last_name: draft.last_name.trim(), role: draft.role.trim() || null,
      emails: clean(draft.emails), phones: clean(draft.phones) };
    if (!body.first_name && !body.last_name) return setError("Indiquez au moins un prénom ou un nom.");
    if (body.emails.some((e) => !validEmail(e))) return setError("Un e-mail n'est pas valide.");
    if (body.phones.some((p) => !validPhone(p))) return setError("Un numéro n'est pas valide (8 chiffres au moins).");
    if (form.mode === "new") {
      const out = await run(() => apiClient.post("/api/v1/optilex/contact-people", { numero_client: num, ...body }));
      if (!out?.person) return undefined;
      setPeople((list) => [...list, { ...out.person, is_priority: false }]);
      setDir(1); setForm(null); setActive(String(out.person.id));
      return undefined;
    }
    const id = Number(form.key);
    const out = await run(() => apiClient.patch(`/api/v1/optilex/contact-people/${id}`, body));
    if (!out) return undefined;
    setPeople((list) => list.map((p) => (p.id === id && !p.is_holder ? { ...p, ...(out.person || body),
      emails: (out.person?.emails) || body.emails.map((value) => ({ value })), phones: (out.person?.phones) || body.phones.map((value) => ({ value })) } : p)));
    setDir(-1); setForm(null);
    return undefined;
  };
  const remove = async () => {
    const id = Number(form.key);
    if (!(await run(() => apiClient.delete(`/api/v1/optilex/contact-people/${id}`)))) return;
    const wasPriority = people.find((p) => p.id === id && !p.is_holder)?.is_priority;
    setPeople((list) => {
      const next = list.filter((p) => p.is_holder || p.id !== id);
      return wasPriority ? next.map((p) => (p.is_holder ? { ...p, is_priority: true } : p)) : next;
    });
    setDir(-1); setForm(null); setConfirmRemove(false); setActive(HOLDER);
  };
  const makePriority = async (p) => {
    const before = people;
    setPeople((list) => list.map((x) => ({ ...x, is_priority: keyOf(x) === keyOf(p) })));
    const ok = await run(() => apiClient.put("/api/v1/optilex/contact-people/priority", { numero_client: num, person_id: p.is_holder ? null : p.id }));
    if (!ok) setPeople(before);
  };
  const saveHolderRole = async () => {
    const role = (holderRole || "").trim() || null;
    const out = await run(() => apiClient.put("/api/v1/optilex/contact-people/holder", { numero_client: num, role }));
    if (!out) return;
    setPeople((list) => list.map((p) => (p.is_holder ? { ...p, role } : p)));
    setHolderRole(null);
  };

  const editingFields = !!form;
  const d = draft || {};
  const set = (k) => (v) => setDraft((x) => ({ ...x, [k]: v }));
  const isHolder = !form && current?.is_holder;
  const emails = (current?.emails || []).map((e) => e.value);
  const phones = (current?.phones || []).map((p) => p.value);

  const tabsCell = (
    <span className="bcp-head">
      <LayoutGroup id={`bcp-${num}`}>
        <span className="bcp-tabs" role="tablist" aria-label="Contacts du client">
          {tabs.map((p) => {
            const k = keyOf(p);
            const on = !form && k === active || (form?.mode === "edit" && form.key === k);
            const name = p.is_holder ? (holder.name || "Titulaire").split(" ")[0] : (p.first_name || p.last_name || "Contact");
            return (
              <Motion.button key={k} layout={reduce ? false : "position"} transition={{ type: "spring", stiffness: 520, damping: 40 }}
                type="button" role="tab" aria-selected={on} className={`bcp-tab${on ? " is-on" : ""}`} onClick={() => go(k)}
                title={[p.is_holder ? (holder.fullName || name) : fullName(p), p.role || (p.is_holder ? "Signataire" : ""), p.is_priority ? "contact prioritaire" : ""].filter(Boolean).join(" · ")}>
                {on && <Motion.span layoutId="bcp-pill" className="bcp-pill" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 40 }} />}
                <span className="bcp-tab-in">
                  <span className="bcp-av">{p.is_holder ? initials({ first_name: holder.copyFirst, last_name: holder.copyLast }) : initials(p)}</span>
                  <span className="bcp-tab-name">{name}</span>
                  <AnimatePresence initial={false}>
                    {several && p.is_priority && (
                      <Motion.span className="bcp-star" aria-label="contact prioritaire"
                        initial={reduce ? { opacity: 0 } : { scale: 0.3, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
                        exit={reduce ? { opacity: 0 } : { scale: 0.3, opacity: 0, transition: { duration: 0.14 } }}
                        transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 420, damping: 16 }}>{STAR}</Motion.span>
                    )}
                  </AnimatePresence>
                </span>
              </Motion.button>
            );
          })}
          <AnimatePresence>
            {form?.mode === "new" && (
              <Motion.span key="new" layout className="bcp-tab is-on is-new" initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.14 } }} transition={{ duration: 0.26, ease: EASE }}>
                <Motion.span layoutId="bcp-pill" className="bcp-pill" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 40 }} />
                <span className="bcp-tab-in"><span className="bcp-av is-new">{PLUS}</span><span className="bcp-tab-name">{fullName(d) || "Nouveau contact"}</span></span>
              </Motion.span>
            )}
          </AnimatePresence>
        </span>
      </LayoutGroup>
      {editable && !form && <button type="button" className="bcp-add" onClick={startNew} title="Ajouter un contact" aria-label="Ajouter un contact">{PLUS}</button>}
    </span>
  );

  const lastCell = editingFields
    ? <input ref={firstInput} className="bcp-input" value={d.last_name} onChange={(e) => set("last_name")(e.target.value)} placeholder="Nom" aria-label="Nom" maxLength={80} />
    : isHolder ? holder.last : current?.last_name ? <span className="ob-pv-text" title={current.last_name}>{current.last_name}</span> : <span className="ob-pv-none">—</span>;
  const firstCell = editingFields
    ? <input className="bcp-input" value={d.first_name} onChange={(e) => set("first_name")(e.target.value)} placeholder="Prénom" aria-label="Prénom" maxLength={80} />
    : isHolder ? holder.first : current?.first_name ? <span className="ob-pv-text">{current.first_name}</span> : <span className="ob-pv-none">—</span>;
  const priorityBit = current && !form && several && (current.is_priority
    ? <Motion.span key="tag" className="bcp-prio" initial={reduce ? { opacity: 0 } : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 520, damping: 22 }}>{STAR}Prioritaire</Motion.span>
    : editable && <button type="button" className="bcp-make" disabled={busy} onClick={() => makePriority(current)}>{STAR}Rendre prioritaire</button>);
  const roleCell = editingFields
    ? <RoleChoice value={d.role} onChange={set("role")} />
    : holderRole !== null && isHolder
      ? <span className="bcp-role-edit"><RoleChoice value={holderRole} onChange={setHolderRole} />
          <span className="bcp-actions"><button type="button" className="bcp-cancel" onClick={() => setHolderRole(null)}>Annuler</button>
            <button type="button" className="bcp-save" disabled={busy} onClick={saveHolderRole}>Enregistrer</button></span></span>
      : (
        <span className="bcp-role-line">
          {isHolder && editable
            ? <button type="button" className="bcp-role-btn" onClick={() => setHolderRole(current.role || "")} title="Changer le statut">{current.role || "Signataire"}</button>
            : <span className={current?.role || isHolder ? "ob-pv-text" : "ob-pv-none"}>{current?.role || (isHolder ? "Signataire" : "—")}</span>}
          {priorityBit}
          {editable && current && !current.is_holder && <button type="button" className="bcp-edit" onClick={startEdit}>{PEN}Modifier</button>}
        </span>
      );
  const emailCell = editingFields ? <MultiInput values={d.emails} onChange={set("emails")} type="email" placeholder="adresse@exemple.fr" label="E-mail" />
    : isHolder ? holder.email : <ValueList values={emails} />;
  const phoneCell = editingFields ? <MultiInput values={d.phones} onChange={set("phones")} type="tel" placeholder="06 12 34 56 78" label="Téléphone" />
    : isHolder ? holder.phone : <ValueList values={phones} />;

  const copy = (holderValue, value) => (editingFields ? undefined : isHolder ? holderValue : value);
  const cells = [
    ["contact", "Nom", lastCell, copy(holder.copyLast, current?.last_name), "le nom"],
    ["contact", "Prénom", firstCell, copy(holder.copyFirst, current?.first_name), "le prénom"],
    ["statut", "Statut", roleCell, undefined, ""],
    ["email", "E-mail", emailCell, copy(holder.copyEmail, emails[0]), "l'e-mail"],
    ["phone", "Téléphone", phoneCell, copy(holder.copyPhone, phones[0]), "le téléphone"],
  ];
  return (
    <div className={`bcp${editingFields ? " is-editing" : ""}`}>
      <Row icon="personnes" label="Contact">{tabsCell}</Row>
      {cells.map(([icon, label, cell, copyValue, copyLabel], i) => (
        <Row key={label} icon={icon} label={label} copy={copyValue || undefined} copyLabel={copyLabel} top={editingFields && (label === "Statut" || label === "E-mail" || label === "Téléphone") ? 9 : 0}>
          <Slide k={`${slideKey}-${label}`} dir={dir} i={i} reduce={reduce}>{cell}</Slide>
        </Row>
      ))}
      <AnimatePresence initial={false}>
        {editingFields && (
          <Motion.div className="bcp-foot" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.28, ease: EASE, delay: reduce ? 0 : 0.12 }}>
            {form.mode === "edit" && (confirmRemove
              ? <span className="bcp-confirm">Retirer {fullName(d) || "ce contact"} ?
                  <button type="button" className="bcp-remove is-sure" disabled={busy} onClick={remove}>Retirer</button>
                  <button type="button" className="bcp-cancel" onClick={() => setConfirmRemove(false)}>Garder</button></span>
              : <button type="button" className="bcp-remove" onClick={() => setConfirmRemove(true)}>Retirer ce contact</button>)}
            <span className="bcp-actions">
              <button type="button" className="bcp-cancel" onClick={() => { setDir(-1); setForm(null); setError(""); }}>Annuler</button>
              <Motion.button type="button" whileTap={{ scale: 0.98 }} className="bcp-save" disabled={busy} onClick={save}>
                {form.mode === "new" ? "Ajouter le contact" : "Enregistrer"}
              </Motion.button>
            </span>
          </Motion.div>
        )}
      </AnimatePresence>
      {error && <p className="bcp-error" role="alert">{error}</p>}
    </div>
  );
}
