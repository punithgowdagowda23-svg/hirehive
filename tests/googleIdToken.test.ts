import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyGoogleIdToken, makeGoogleKeyFetcher } from '../src/server/googleIdToken.ts';

const CLIENT = 'test-client.apps.googleusercontent.com';
const b64u = (value: ArrayBuffer | Uint8Array | string) =>
  Buffer.from(typeof value === 'string' ? value : new Uint8Array(value as ArrayBuffer)).toString('base64url');
const pair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify']
);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' } as JsonWebKey & { kid: string };
const getKeys = async () => [jwk];
const NOW = 1_800_000_000;

async function sign(
  payload: object,
  header: object = { alg: 'RS256', kid: 'k1', typ: 'JWT' },
  key: CryptoKey = pair.privateKey
) {
  const encodedHeader = b64u(JSON.stringify(header));
  const encodedPayload = b64u(JSON.stringify(payload));
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`)
  );
  return `${encodedHeader}.${encodedPayload}.${b64u(signature)}`;
}

const good = {
  iss: 'https://accounts.google.com',
  aud: CLIENT,
  sub: '123',
  email: 'Asha@Example.com',
  email_verified: true,
  name: 'Asha',
  picture: 'https://lh3.googleusercontent.com/a.png',
  iat: NOW - 10,
  exp: NOW + 3000,
};
const verify = (token: string) => verifyGoogleIdToken(token, { clientId: CLIENT, nowSec: NOW, getKeys });

test('valid token returns identity with lowercased email', async () => {
  const identity = await verify(await sign(good));
  assert.equal(identity?.email, 'asha@example.com');
  assert.equal(identity?.sub, '123');
});

test('tampered payload is rejected', async () => {
  const token = await sign(good);
  const [header, , signature] = token.split('.');
  assert.equal(
    await verify(`${header}.${b64u(JSON.stringify({ ...good, email: 'admin@example.com' }))}.${signature}`),
    null
  );
});

test('wrong audience and issuer are rejected', async () => {
  assert.equal(await verify(await sign({ ...good, aud: 'other' })), null);
  assert.equal(await verify(await sign({ ...good, iss: 'https://evil.com' })), null);
});

test('expired and not-yet-issued tokens are rejected', async () => {
  assert.equal(await verify(await sign({ ...good, exp: NOW - 1 })), null);
  assert.equal(await verify(await sign({ ...good, iat: NOW + 120 })), null);
});

test('unverified email is rejected', async () => {
  assert.equal(await verify(await sign({ ...good, email_verified: false })), null);
});

test('alg none and HS256 are rejected', async () => {
  assert.equal(await verify(await sign(good, { alg: 'none', kid: 'k1' })), null);
  assert.equal(await verify(await sign(good, { alg: 'HS256', kid: 'k1' })), null);
});

test('unknown kid is rejected', async () => {
  assert.equal(await verify(await sign(good, { alg: 'RS256', kid: 'unknown' })), null);
});

test('signature from a different key is rejected', async () => {
  const other = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  assert.equal(await verify(await sign(good, undefined, other.privateKey)), null);
});

test('malformed and oversized tokens are rejected', async () => {
  assert.equal(await verify('abc'), null);
  assert.equal(await verify('a.b.c'), null);
  assert.equal(await verify('x'.repeat(5000)), null);
});

test('key fetcher caches keys according to cache-control', async () => {
  let calls = 0;
  const fetcher = makeGoogleKeyFetcher(async () => {
    calls++;
    return new Response(JSON.stringify({ keys: [jwk] }), {
      headers: { 'cache-control': 'public, max-age=600' },
    });
  });
  await fetcher();
  await fetcher();
  assert.equal(calls, 1);
});
