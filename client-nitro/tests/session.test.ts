import { test } from 'bun:test';
import assert from 'node:assert/strict';
import loadModule from './helpers/load-module';

function setup({ token = 'jwt', response, throws = false }: { token?: string | null; response?: { status: number; ok: boolean; body?: unknown }; throws?: boolean } = {}) {
  let cleared = false;
  const session = loadModule('src/lib/session.ts', { './api': {
    getAuthToken: async () => token,
    clearAuthToken: async () => { cleared = true; },
    apiFetch: async () => {
      if (throws) throw new TypeError('Network request failed');
      return { status: response!.status, ok: response!.ok, json: async () => response!.body };
    },
  } });
  return { session, cleared: () => cleared };
}
const me = (user: object) => ({ status: 200, ok: true, body: { user, currentTermsVersion: 'v2' } });

test('no saved token goes to the welcome screen', async () => {
  assert.equal(await setup({ token: null }).session.resolveSignedInRoute(), '/auth/welcome/welcome');
});
test('an onboarded user who accepted the current Terms goes home', async () => {
  assert.equal(await setup({ response: me({ termsVersion: 'v2', year: 'Junior' }) }).session.resolveSignedInRoute(), '/tabs/home');
});
test('outdated Terms come before onboarding', async () => {
  assert.equal(await setup({ response: me({ termsVersion: 'v1', year: null }) }).session.resolveSignedInRoute(), '/auth/terms');
  assert.equal(await setup({ response: me({ termsVersion: 'v2', year: null }) }).session.resolveSignedInRoute(), '/auth/questionnaire/step1');
});
test('a rejected token is cleared; an unreachable server keeps it', async () => {
  const rejected = setup({ response: { status: 401, ok: false } });
  assert.equal(await rejected.session.resolveSignedInRoute(), '/auth/welcome/welcome');
  assert.equal(rejected.cleared(), true);
  const offline = setup({ throws: true });
  assert.equal(await offline.session.resolveSignedInRoute(), '/auth/welcome/welcome');
  assert.equal(offline.cleared(), false);
});
