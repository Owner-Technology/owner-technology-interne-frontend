import test from 'node:test';
import assert from 'node:assert/strict';
import apiClient from './apiClient.js';
import { readViewAs, storedPermissions } from './viewAs.js';
import { hasAdsManagementGrant } from '../utils/sidebarPermissions.js';

const store = (entries = []) => {
  const values = new Map(entries);
  return {
    values,
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, String(v)),
    removeItem: (k) => values.delete(k),
    get length() { return values.size; },
    key: (i) => [...values.keys()][i] ?? null,
  };
};

function setup(t) {
  const admin = { id: 'admin-1', role: 'admin', full_name: 'Admin Test' };
  const local = store([['auth_token', 'admin-token'], ['refresh_token', 'admin-refresh'], ['auth_user', JSON.stringify(admin)], ['permissions', '{}']]);
  const session = store();
  const window = { location: { href: '/', assign(to) { this.href = to; } } };
  const calls = [];
  const fetch = async (url, options = {}) => {
    calls.push({ url, auth: options.headers?.Authorization, method: options.method || 'GET' });
    if (url.endsWith('/admin/view-as/u-2')) {
      return new Response(JSON.stringify({ access_token: 'view-token', expires_in: 3600,
        user: { id: 'u-2', role: 'head_of_sales_manager', full_name: 'Personne Test' }, permissions: { ads_management: true } }), { status: 200 });
    }
    if (url.endsWith('/auth/refresh')) return new Response('{}', { status: 500 });
    return new Response('{}', { status: options.headers?.Authorization === 'Bearer view-token' ? 401 : 200 });
  };
  for (const [key, value] of Object.entries({ localStorage: local, sessionStorage: session, window, fetch })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  return { local, session, window, calls };
}

test("la vue d'un autre compte remplace la session dans l'onglet seulement", async (t) => {
  const { local, window, calls } = setup(t);
  await apiClient.startViewAs('u-2');
  assert.equal(calls[0].auth, 'Bearer admin-token');
  assert.equal(window.location.href, '/');                          // accueil du rôle de la personne
  assert.equal(apiClient.getToken(), 'view-token');
  assert.equal(apiClient.getUser().full_name, 'Personne Test');
  assert.equal(hasAdsManagementGrant(), true);                      // menu et Paramètres : ses permissions
  assert.deepEqual(storedPermissions(), { ads_management: true });
  apiClient.setPermissions({ leaderboard: true });
  assert.equal(local.getItem('permissions'), '{}');                 // la session de l'admin n'est pas touchée
  assert.equal(local.getItem('auth_token'), 'admin-token');
  await assert.rejects(() => apiClient.startViewAs('u-2'));         // pas de vue dans une vue
});

test('revenir, se déconnecter ou expirer ferme la vue sans toucher la session', async (t) => {
  const { local, window } = setup(t);
  await apiClient.startViewAs('u-2');
  await apiClient.logout();
  assert.equal(readViewAs(), null);
  assert.equal(local.getItem('refresh_token'), 'admin-refresh');
  assert.equal(window.location.href, '/');
  assert.equal(apiClient.getUser().role, 'admin');

  await apiClient.startViewAs('u-2');
  await assert.rejects(() => apiClient.get('/api/v1/x'));          // 401 du jeton de vue : pas de renouvellement
  assert.equal(readViewAs(), null);
  assert.equal(apiClient.getToken(), 'admin-token');
});
