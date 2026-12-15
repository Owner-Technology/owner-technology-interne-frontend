// Icône et action d'une notification (sortis de SidebarNotifications.jsx le 07/12/2026) : partagés par la liste du menu
// et l'île des notifications (NotificationIsland), pour que les deux disent la même chose.
import { AtSign, Bell, FileText, Mail, MessageSquare, ShieldAlert, TrendingDown, User } from "lucide-react";
import apiClient from "../../../services/apiClient";
import { CLIENT_NOTIFICATION_TYPES, notificationTarget } from "../../../utils/notificationPresentation.js";

export const glyphOf = (n) => (n.type === "owner_rating_regression" ? TrendingDown : n.type === "sheet_invitation" ? Mail
  : (n.type === "board_mention" || n.type === "finance_note_mention") ? AtSign : n.type === "optilex_contract_alert" ? ShieldAlert : Bell);
// Le bouton dit où mène la notification (le board est celui du rôle de la personne connectée) : une mention mène
// au commentaire exact, une météo à son échange (dev 16/11/2026 : « c'est le commentaire qui va intéresser »).
export const actionOf = (n) => {
  const target = notificationTarget(n, apiClient.getUser()?.role);
  if (!target) return null;
  if (n.type === "board_mention" || n.type === "finance_note_mention") return { target, label: "Voir le commentaire", Icon: MessageSquare };
  if (n.type === "owner_rating_regression") return { target, label: "Voir la météo", Icon: TrendingDown };
  if (CLIENT_NOTIFICATION_TYPES.includes(n.type)) return { target, label: "Voir le client", Icon: User };
  if (n.type === "pool_lead") return { target, label: "Voir le pool", Icon: FileText };
  if (n.type === "absence_declared") return { target, label: "Voir les indisponibilités", Icon: FileText };
  if (n.type === "perf_alert") return { target, label: "Voir les KPI", Icon: TrendingDown };
  if (n.type === "ticket") return { target, label: "Voir le ticket", Icon: FileText };
  return { target, label: "Ouvrir", Icon: FileText };
};
