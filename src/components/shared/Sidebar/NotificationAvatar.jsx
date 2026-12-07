// Qui est derrière la notification (dev 07/12/2026 : « avoir la photo de profil de celui qui notifie »).
// Le serveur donne l'auteur (`actor` : nom, photo) quand la notification vient d'une personne ; sa photo prend la place
// de l'icône, et l'icône du type se range en pastille dans le coin. Sans photo : ses initiales. Notification du système
// (pool, alerte, météo sans auteur) : l'icône seule, comme avant. Le front ne connaît aucun nom : tout vient du serveur.
import { useState } from "react";
import apiClient from "../../../services/apiClient";
import { glyphOf } from "./notificationActions.js";
import "./NotificationAvatar.css";

const initialsOf = (name) => String(name || "").trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("");
// Adresse absolue telle quelle ; adresse relative : servie par l'API (même règle que les autres avatars du CRM).
const srcOf = (url) => (!url ? "" : /^(https?:|data:|blob:)/.test(url) ? url : `${apiClient.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`);

export default function NotificationAvatar({ n, className = "sb-notif-ic" }) {
  const Glyph = glyphOf(n);
  const actor = n.actor && (n.actor.name || n.actor.avatar_url) ? n.actor : null;
  const [broken, setBroken] = useState(false);
  if (!actor) return <span className={className}><Glyph size={16} strokeWidth={1.9} aria-hidden="true" /></span>;
  const src = broken ? "" : srcOf(actor.avatar_url);
  return (
    <span className={`${className} ntf-person`} title={actor.name || undefined}>
      {src
        ? <img src={src} alt="" width="32" height="32" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : <span className="ntf-initials" aria-hidden="true">{initialsOf(actor.name) || "?"}</span>}
      <span className="ntf-kind" aria-hidden="true"><Glyph size={10} strokeWidth={2.2} /></span>
    </span>
  );
}
