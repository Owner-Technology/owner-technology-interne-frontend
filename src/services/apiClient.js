import { clearViewAs, readViewAs, storedPermissions, updateViewAs, writeViewAs } from './viewAs.js';
import { homeRouteFor } from '../navigation/home.js';
import { clearDashboardCache } from './dashboardCache.js';

const API_URL = import.meta.env?.VITE_API_URL || 'https://api.ownertechnology.com';

const TOKEN_KEY = "auth_token";
const REFRESH_KEY = "refresh_token";
const USER_KEY = "auth_user";

// Saisies métier gardées dans ce navigateur, par utilisateur, en attendant leur enregistrement
// (onglet Pilotage setting). Effacées à la déconnexion volontaire ; une session expirée les garde
// pour qu'on les retrouve en se reconnectant.
export const USER_DRAFTS_PREFIX = "ot.drafts.";
export const CANCEL_REASON_CODE = "cancel_reason_required";

async function safeJson(res) {
  const txt = await res.text();
  try { return txt ? JSON.parse(txt) : null; } catch { return { raw: txt }; }
}

class ApiClient {
  constructor() {
    this.baseUrl = API_URL;
    this._refreshPromise = null;
    // Écritures de cet onglet (POST/PATCH/PUT/DELETE) : `writeSeq` avance au début et à la fin de chacune,
    // `pendingWrites` compte celles en cours. Une page qui recharge en tâche de fond s'en sert pour ignorer
    // une lecture qui a chevauché une modification de l'utilisateur (sinon l'ancienne version l'écrase).
    this.writeSeq = 0;
    this.pendingWrites = 0;
    // Annulation d'un RDV (dev 16/10/2026) : le serveur exige la raison (422 `cancel_reason_required`) ; la fenêtre
    // montée à la racine (CancelReasonPrompt) l'enregistre ici et la requête repart avec `cancel_reason`.
    this.cancelReasonPrompt = null;
  }

  // Vue d'un autre compte (services/viewAs.js) : le jeton, l'utilisateur et les permissions de la personne remplacent
  // ceux de la session dans cet onglet seulement.
  getToken() {
    return readViewAs()?.token || localStorage.getItem(TOKEN_KEY);
  }

  getUser() {
    const view = readViewAs();
    if (view) return view.user || null;
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch {
      return null;
    }
  }

  getPermissions() {
    return storedPermissions();
  }

  setPermissions(permissions) {
    if (readViewAs()) updateViewAs({ permissions });
    else localStorage.setItem('permissions', JSON.stringify(permissions));
  }

  // Compte affiché par un admin (null hors vue) : { user, by } pour le bandeau.
  getViewAs() {
    return readViewAs();
  }

  async startViewAs(userId) {
    if (readViewAs()) throw new Error("Revenez d'abord à votre compte.");
    const data = await this.post(`/api/v1/admin/view-as/${encodeURIComponent(userId)}`, {});
    const admin = this.getUser();
    writeViewAs({
      token: data.access_token,
      user: data.user,
      permissions: data.permissions || {},
      by: admin?.full_name || admin?.name || "",
      until: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    });
    window.location.assign(homeRouteFor(data.user?.role));
  }

  endViewAs() {
    clearViewAs();
    window.location.assign(homeRouteFor(this.getUser()?.role));
  }

  hasAccess(pageKey) {
    const permissions = this.getPermissions();
    // Admin a toujours accès à tout
    const user = this.getUser();
    if (user?.role === 'admin') return true;
    // Sinon, vérifier les permissions
    return permissions[pageKey] === true;
  }

  clearAuth() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('permissions');
    // Les derniers chiffres des tableaux de bord gardés pour un affichage immédiat partent avec la session.
    clearDashboardCache();
  }

  clearUserDrafts() {
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(USER_DRAFTS_PREFIX)) localStorage.removeItem(key);
      }
    } catch { /* stockage indisponible : rien à effacer */ }
  }

  _expireSession() {
    this.clearAuth();
    window.location.href = '/login';
    const error = new Error('Session expirée. Veuillez vous reconnecter.');
    error.status = 401;
    throw error;
  }

  // La promesse regroupe les requêtes d'un onglet ; Web Locks sérialise les
  // rotations entre onglets qui partagent les mêmes tokens dans localStorage.
  _refreshAccessToken(failedToken) {
    if (!this._refreshPromise) {
      const refresh = () => this._doRefreshAccessToken(failedToken);
      this._refreshPromise = (globalThis.navigator?.locks?.request
        ? navigator.locks.request('owner-auth-refresh', refresh)
        : Promise.resolve().then(refresh))
        .finally(() => { this._refreshPromise = null; });
    }
    return this._refreshPromise;
  }

  async _doRefreshAccessToken(failedToken) {
    // Vue d'un autre compte expirée : aucun renouvellement, retour au compte de l'admin.
    if (readViewAs()?.token === failedToken) {
      this.endViewAs();
      const error = new Error("Vue d'un autre compte terminée.");
      error.status = 401;
      throw error;
    }
    // Un autre appel/onglet a déjà renouvelé la session pendant le trajet du 401.
    if (this.getToken() && this.getToken() !== failedToken) return;
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (!refreshToken) return this._expireSession();

    const res = await fetch(`${this.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    const data = await safeJson(res);

    // Une déconnexion ou une nouvelle connexion a eu lieu pendant le fetch.
    // Ne jamais restaurer l'ancienne session ni effacer la nouvelle.
    if (localStorage.getItem(REFRESH_KEY) !== refreshToken) {
      if (this.getToken()) return;
      const error = new Error('Session fermée.');
      error.status = 401;
      throw error;
    }
    if (res.status === 401 || res.status === 403) return this._expireSession();
    if (!res.ok) {
      const error = new Error('Connexion momentanément indisponible. Réessayez.');
      error.status = res.status;
      throw error;
    }
    const newToken = data?.access_token || data?.data?.access_token;
    const newRefresh = data?.refresh_token || data?.data?.refresh_token;
    if (!newToken || !newRefresh) {
      throw new Error('Renouvellement de session incomplet. Réessayez.');
    }
    localStorage.setItem(TOKEN_KEY, newToken);
    localStorage.setItem(REFRESH_KEY, newRefresh);
  }

  async _authenticatedFetch(url, options = {}) {
    const token = this.getToken();
    const config = {
      ...options,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers,
      },
    };
    let response = await fetch(url, config);
    if (response.status === 401) {
      await this._refreshAccessToken(token);
      config.headers.Authorization = `Bearer ${this.getToken()}`;
      response = await fetch(url, config);
    }
    return response;
  }

  async request(endpoint, options = {}) {
    const write = (options.method || 'GET').toUpperCase() !== 'GET';
    if (write) { this.pendingWrites += 1; this.writeSeq += 1; }
    try {
      const { cancelReasonAsked: _asked, ...fetchOptions } = options;
      const response = await this._authenticatedFetch(`${this.baseUrl}${endpoint}`, {
        ...fetchOptions,
        headers: { 'Content-Type': 'application/json', ...options.headers },
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        if (error?.code === CANCEL_REASON_CODE && options.body && !options.cancelReasonAsked) {
          return this._retryWithCancelReason(endpoint, options, error);
        }
        console.error('[API] Error:', error);
        const err = new Error(error.detail || 'Erreur API');
        err.status = response.status;
        err.data = error;
        throw err;
      }

      if (response.status === 204) return null;
      return response.json();
    } finally {
      if (write) { this.pendingWrites -= 1; this.writeSeq += 1; }
    }
  }

  // Raison d'annulation demandée à l'utilisateur, puis la même requête renvoyée une seule fois avec `cancel_reason`.
  // Sans fenêtre montée, ou si l'utilisateur renonce, rien n'est enregistré.
  async _retryWithCancelReason(endpoint, options, error) {
    const reason = typeof this.cancelReasonPrompt === 'function'
      ? String((await this.cancelReasonPrompt({ message: error.detail, stages: error.stages || [] })) || '').trim()
      : '';
    if (!reason) {
      const err = new Error('Annulation non enregistrée : la raison est obligatoire.');
      err.status = 422;
      err.data = error;
      err.cancelReasonMissing = true;
      throw err;
    }
    const { cancelReasonAsked: _asked, ...rest } = options;
    return this.request(endpoint, { ...rest, cancelReasonAsked: true, body: JSON.stringify({ ...JSON.parse(options.body), cancel_reason: reason }) });
  }

  // ============ GENERIC HTTP METHODS ============
  async get(endpoint) {
    return this.request(endpoint, { method: 'GET' });
  }

  async post(endpoint, data) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async patch(endpoint, data) {
    return this.request(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async put(endpoint, data) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  }

  // ============ AUTH ============
  async login(email, password) {
    const res = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: String(email).trim().toLowerCase(),
        password: String(password),
      }),
    });

    const payload = await safeJson(res);

    // Si l'API répond une erreur (401/400/500), on remonte un message clair
    if (!res.ok) {
      const msg =
        payload?.detail ||
        payload?.message ||
        payload?.error ||
        `Erreur login (HTTP ${res.status})`;
      throw new Error(msg);
    }

    // ✅ Ici on gère les 2 formats possibles :
    // - backend renvoie direct { access_token, user, permissions }
    // - OU { data: { access_token, user, ... } }
    const data = payload?.data ?? payload;

    const token =
      data?.access_token ||
      data?.token ||
      data?.accessToken ||
      null;

    if (!token) {
      // DEBUG: on veut voir ce que l'API renvoie réellement
      console.error("Login payload unexpected:", payload);
      throw new Error("Réponse login invalide : token manquant.");
    }

    const user = data?.user ?? null;

    // Stockage cohérent
    localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);

    // Stocker le refresh token si présent
    const refreshToken = data?.refresh_token || null;
    if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
    else localStorage.removeItem(REFRESH_KEY);

    // Stocker les permissions si présentes
    if (data.permissions) {
      this.setPermissions(data.permissions);
    }

    return data;
  }

  async getMe() {
    const payload = await this.get('/api/v1/auth/me');

    const data = payload?.data ?? payload;

    // Update stored user with fresh data from backend
    const userData = data?.user ?? data;
    if (userData?.id) {
      if (readViewAs()) updateViewAs({ user: userData });
      else localStorage.setItem(USER_KEY, JSON.stringify(userData));
    }
    // Permissions relues à chaque vérification de session (dev 03/12/2026) : un accès nominatif accordé ou retiré par le
    // serveur se voit sans reconnexion.
    if (userData?.id && userData.permissions && typeof userData.permissions === 'object') {
      this.setPermissions(userData.permissions);
    }

    return data;
  }

  // Une vérification de session par chargement de page (rôle, permissions, accès nominatifs), partagée par les menus.
  refreshSessionOnce() {
    if (!this.getToken()) return Promise.resolve(null);
    if (!this._sessionOnce) this._sessionOnce = this.getMe().catch(() => null);
    return this._sessionOnce;
  }

  async logout() {
    // Dans la vue d'un autre compte, se déconnecter ferme la vue, jamais la session de la personne ni celle de l'admin.
    if (readViewAs()) { this.endViewAs(); return; }
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    // Fermer localement tout de suite, y compris si une rotation est en cours.
    this.clearAuth();
    this.clearUserDrafts();
    window.location.href = '/login';
    if (refreshToken) {
      try {
        await fetch(`${this.baseUrl}/api/v1/auth/logout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
          keepalive: true,
        });
      } catch { /* La session locale est déjà fermée. */ }
    }
  }

  // ============ PASSWORD ============
  async changePassword(currentPassword, newPassword) {
    return this.post('/api/v1/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
    });
  }

  async forgotPassword(email) {
    const res = await fetch(`${this.baseUrl}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: String(email).trim().toLowerCase() }),
    });
    return safeJson(res);
  }

  async resetPassword(token, newPassword) {
    const res = await fetch(`${this.baseUrl}/api/v1/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, new_password: newPassword }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      throw new Error(data?.detail || 'Erreur lors de la réinitialisation');
    }
    return data;
  }

  // ============ LEADS ============
  async getLeads(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request(`/api/v1/leads${query ? `?${query}` : ''}`);
  }

  async getLead(id) {
    return this.request(`/api/v1/leads/${id}`);
  }

  async updateLead(id, data) {
    return this.request(`/api/v1/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async assignLead(id, assignedTo) {
    return this.request(`/api/v1/leads/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ assigned_to: assignedTo }),
    });
  }

  async unassignLead(id) {
    return this.request(`/api/v1/leads/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ assigned_to: null }),
    });
  }

  async forceAssignLead(id, assignedTo) {
    return this.request(`/api/v1/leads/${id}/assign?force=true`, {
      method: 'POST',
      body: JSON.stringify({ assigned_to: assignedTo }),
    });
  }

  async getAssignableUsers() {
    return this.request('/api/v1/users/assignable');
  }

  // Équipes (capitaine + membres, avec avatar_url) — sert au regroupement
  // par équipe de la grille "Équipe Sales".
  async getTeams() {
    return this.request('/api/v1/teams');
  }

  // Vue d'ensemble des setters (rattachements + équipe(s) dérivée(s) + flags)
  // pour le toggle "Setters" de la page Équipe.
  async getSettersOverview() {
    return this.request('/api/v1/users/setters-overview');
  }

  // Enregistrements sales (Meet Recordings) : par sales, nb vidéos + nb
  // transcriptions + liste. Scan Drive via le service account (cache 30 min).
  async getRecordingsOverview(refresh = false, light = false) {
    const params = [];
    if (refresh) params.push('refresh=1');
    if (light) params.push('light=1');
    return this.request(`/api/v1/recordings/overview${params.length ? '?' + params.join('&') : ''}`);
  }

  // URL de streaming vidéo (proxy backend). Le <video> ne peut pas envoyer le
  // header Bearer -> on passe le JWT en query. owner = email du sales propriétaire.
  getRecordingStreamUrl(fileId, owner) {
    const t = encodeURIComponent(this.getToken() || '');
    return `${this.baseUrl}/api/v1/recordings/${encodeURIComponent(fileId)}/stream?owner=${encodeURIComponent(owner)}&token=${t}`;
  }

  async getRecordingTranscription(fileId, owner) {
    return this.request(`/api/v1/recordings/${encodeURIComponent(fileId)}/transcription?owner=${encodeURIComponent(owner)}`);
  }

  // Scorecards (analyses stockées) + analyses globales.
  async getScorecards(owner) {
    return this.request(`/api/v1/recordings/scorecards${owner ? `?owner=${encodeURIComponent(owner)}` : ''}`);
  }
  async getScorecard(id) {
    return this.request(`/api/v1/recordings/scorecards/${encodeURIComponent(id)}`);
  }
  async getRecordingAnalysis(scope, kind, period) {
    const p = period ? `&period=${encodeURIComponent(period)}` : '';
    return this.request(`/api/v1/recordings/analysis?scope=${encodeURIComponent(scope)}&kind=${encodeURIComponent(kind)}${p}`);
  }
  async getAnalysisPeriods(kind) {
    return this.request(`/api/v1/recordings/analysis-periods?kind=${encodeURIComponent(kind)}`);
  }
  // Self-service : bilan du sales CONNECTÉ (scope forcé à l'email du JWT côté backend).
  async getMyAnalysis(kind = "sales_weekly", period) {
    const p = period ? `&period=${encodeURIComponent(period)}` : '';
    return this.request(`/api/v1/recordings/my-analysis?kind=${encodeURIComponent(kind)}${p}`);
  }
  // Self-service : enregistrements Meet du sales CONNECTÉ. L'email scanné est forcé
  // à celui du JWT côté backend, aucun paramètre ne peut élargir le périmètre.
  async getMyRecordings(refresh = false) {
    return this.request(`/api/v1/recordings/my-recordings${refresh ? '?refresh=1' : ''}`);
  }

  // ============ TRACKING ============
  async getMyLeads() {
    return this.request('/api/v1/tracking/my-leads');
  }

  async updateTracking(id, data) {
    return this.request(`/api/v1/tracking/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  // ============ USERS (Admin) ============
  async getUsers() {
    return this.request('/api/v1/users');
  }

  async createUser(data) {
    return this.request('/api/v1/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ============ LEADERBOARD ============
  async getLeaderboardStats(period = 'current_month') {
    return this.request(`/api/v1/leaderboard/stats?period=${period}`);
  }

  // ============ WORKING DAYS ============
  async getWorkingDays() {
    return this.get('/api/v1/users/me/working-days');
  }

  async updateWorkingDays(days) {
    return this.put('/api/v1/users/me/working-days', { working_days: days });
  }

  // ============ EOD STATUS ============
  async getEodStatus() {
    return this.get('/api/v1/eod/status');
  }

  // ============ MONITORING ============
  async getLeadQuality(period = 'current_month') {
    return this.request(`/api/v1/monitoring/lead-quality?period=${period}`);
  }

  async getLeaderboardChart() {
    return this.request('/api/v1/leaderboard/chart');
  }

  // ============ FILE UPLOADS ============
  async uploadFile(endpoint, file, fieldName = 'file', fields = {}) {
    const formData = new FormData();
    formData.append(fieldName, file);
    for (const [key, value] of Object.entries(fields)) if (value != null) formData.append(key, String(value));
    const response = await this._authenticatedFetch(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      body: formData,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      const err = new Error(error.detail || 'Upload failed');
      err.status = response.status;
      throw err;
    }
    return response.json();
  }
}

export const apiClient = new ApiClient();
export default apiClient;
