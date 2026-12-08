// Statut d'une vente, même icône et même couleur partout (pastilles, en-têtes de groupe, puces, carte) :
// paid = dans la paie du mois, later = paie suivante, waiting = pas encore payée, upcoming = onboarding ou
// échéance à venir, lost = client perdu, unknown = non déclarée ou à rapprocher, alert = changée après la paie.
// Une seule famille dessinée ici (dev 08/12 : « même au niveau des SVG, on peut mieux faire ») : un rond de 14 px,
// plein quand le statut est tranché (payée, perdue, alerte), cerclé quand il attend (horloge, flèche vers le mois
// suivant, pointillés à venir, question). Le signe intérieur prend la couleur de la carte, en clair comme en sombre.
const RING = { fill: "none", stroke: "currentColor", strokeWidth: 1.5 };
const SIGN = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" };
const CUT = { ...SIGN, stroke: "var(--vr-card)", strokeWidth: 1.7 };

const GLYPHS = {
  paid: (
    <>
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="M5.1 8.3l2 2 3.9-4.1" {...CUT} />
    </>
  ),
  later: (
    <>
      <circle cx="8" cy="8" r="6.25" {...RING} />
      <path d="M5.2 8h5.2M8.4 5.9L10.5 8l-2.1 2.1" {...SIGN} />
    </>
  ),
  waiting: (
    <>
      <circle cx="8" cy="8" r="6.25" {...RING} />
      <path d="M8 4.9V8l2.2 1.5" {...SIGN} />
    </>
  ),
  upcoming: (
    <>
      <circle cx="8" cy="8" r="6.25" {...RING} strokeDasharray="2.1 2.3" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" />
    </>
  ),
  lost: (
    <>
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="M5.7 5.7l4.6 4.6M10.3 5.7l-4.6 4.6" {...CUT} />
    </>
  ),
  unknown: (
    <>
      <circle cx="8" cy="8" r="6.25" {...RING} />
      <path d="M6.3 6.5a1.75 1.75 0 1 1 2.5 1.6c-.5.25-.8.6-.8 1.1" {...SIGN} />
      <circle cx="8" cy="11.1" r=".85" fill="currentColor" />
    </>
  ),
  alert: (
    <>
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="M8 4.7v3.9" {...CUT} />
      <circle cx="8" cy="11.1" r=".95" fill="var(--vr-card)" />
    </>
  ),
};

export function StatusIcon({ tone, size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className={`vr-status-icon ${tone}`}>
      {GLYPHS[tone] || GLYPHS.unknown}
    </svg>
  );
}

// Pastille de statut (référence du dev, 27/10) : fond teinté doux, icône et texte de la même couleur.
export function StatusPill({ status }) {
  return (
    <span className={`vr-badge ${status.tone}`} title={status.title}>
      <StatusIcon tone={status.tone} size={13} />
      {status.label}
    </span>
  );
}
