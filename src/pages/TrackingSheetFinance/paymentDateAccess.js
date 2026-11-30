import { canEditAmounts } from './constants.js';

// The server owns individual grants. Keep them in memory and bound to the
// authenticated account; a previous account's response must never unlock dates.
export function paymentDateIdentity(user) {
  return user?.id && user?.role ? `${user.id}:${user.role}` : null;
}

// Role as the Finance page judges it: the server may grant an account the
// finance direction on this page only (`finance_role` of /access). Bound to the
// account like the date grant, and never widened beyond `finance_director`.
export function financeRole(user, access) {
  if (user?.role === 'finance_team' && paymentDateIdentity(user)
    && access?.identity === paymentDateIdentity(user) && access.role === 'finance_director') {
    return 'finance_director';
  }
  return user?.role;
}

// Saisie des paiements (encaissements, dates de paiement, ventilation) : le serveur peut la retirer à un compte qui
// garde le reste de ses droits de direction (`can_enter_payments` de /access). Tant que la réponse n'est pas arrivée
// (ou si elle échoue), l'écran ne ferme rien : seul le serveur refuse.
export function canEnterPayments(user, access) {
  const identity = paymentDateIdentity(user);
  return !(identity && access?.identity === identity && access.paymentEntry === false);
}

export function canEditPaymentDates(user, access) {
  if (!canEnterPayments(user, access)) return false;
  return canEditAmounts(financeRole(user, access)) || Boolean(
    user?.role === 'finance_team' && paymentDateIdentity(user)
    && access?.identity === paymentDateIdentity(user) && access.allowed === true,
  );
}

export async function loadPaymentDateAccess(client) {
  const identity = paymentDateIdentity(client.getUser());
  if (!identity) return null;
  try {
    const data = await client.request('/api/v1/finance-periods/access', { method: 'GET', cache: 'no-store' });
    if (identity !== paymentDateIdentity(client.getUser())) return null;
    return { identity, allowed: data?.can_edit_payment_dates === true,
      paymentEntry: data?.can_enter_payments !== false,
      role: typeof data?.finance_role === 'string' ? data.finance_role : null };
  } catch {
    return { identity, allowed: false, paymentEntry: true, role: null };
  }
}
