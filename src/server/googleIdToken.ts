const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const MAX_TOKEN_LENGTH = 4096;

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture: string;
}

export type GoogleKeyFetcher = (forceRefresh?: boolean) => Promise<JsonWebKey[]>;

interface GoogleIdTokenOptions {
  clientId: string;
  nowSec?: number;
  getKeys: GoogleKeyFetcher;
}

function decodeBase64Url(value: string): Uint8Array | null {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

function decodeJsonSegment(value: string): Record<string, unknown> | null {
  const bytes = decodeBase64Url(value);
  if (!bytes) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function isGoogleSigningKey(key: JsonWebKey): boolean {
  const metadata = key as JsonWebKey & { kid?: unknown; alg?: unknown; use?: unknown };
  return key.kty === 'RSA'
    && typeof metadata.kid === 'string'
    && (!metadata.alg || metadata.alg === 'RS256')
    && (!metadata.use || metadata.use === 'sig');
}

export function makeGoogleKeyFetcher(fetcher: typeof fetch = fetch): GoogleKeyFetcher {
  let cachedKeys: JsonWebKey[] = [];
  let expiresAt = 0;

  return async (forceRefresh = false) => {
    if (!forceRefresh && cachedKeys.length > 0 && Date.now() < expiresAt) return cachedKeys;

    const response = await fetcher(GOOGLE_CERTS_URL, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Google signing-key request failed with status ${response.status}.`);
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { keys?: unknown }).keys)) {
      throw new Error('Google returned an invalid signing-key response.');
    }

    const keys = (payload as { keys: unknown[] }).keys.filter(
      (key): key is JsonWebKey => Boolean(key && typeof key === 'object' && isGoogleSigningKey(key as JsonWebKey))
    );
    if (keys.length === 0) throw new Error('Google returned no supported signing keys.');

    const cacheControl = response.headers.get('cache-control') || '';
    const maxAge = cacheControl.match(/(?:^|,)\s*max-age=(\d+)/i);
    const cacheSeconds = Math.min(86_400, Math.max(0, maxAge ? Number(maxAge[1]) : 300));
    cachedKeys = keys;
    expiresAt = Date.now() + cacheSeconds * 1000;
    return cachedKeys;
  };
}

export async function verifyGoogleIdToken(
  token: string,
  options: GoogleIdTokenOptions
): Promise<GoogleIdentity | null> {
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) return null;

  const header = decodeJsonSegment(parts[0]);
  const claims = decodeJsonSegment(parts[1]);
  const signature = decodeBase64Url(parts[2]);
  if (!header || !claims || !signature || header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

  const clientId = options.clientId.trim();
  const audience = claims.aud;
  const audienceMatches = typeof audience === 'string'
    ? audience === clientId
    : Array.isArray(audience) && audience.includes(clientId);
  const authorizedPartyMatches = claims.azp === undefined || claims.azp === clientId;
  const issuerMatches = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const expiry = claims.exp;
  const issuedAt = claims.iat;
  const notBefore = claims.nbf;
  if (
    !clientId
    || !audienceMatches
    || !authorizedPartyMatches
    || !issuerMatches
    || typeof expiry !== 'number'
    || !Number.isFinite(expiry)
    || expiry <= nowSec
    || typeof issuedAt !== 'number'
    || !Number.isFinite(issuedAt)
    || issuedAt > nowSec + 60
    || (typeof notBefore === 'number' && notBefore > nowSec + 60)
    || claims.email_verified !== true && claims.email_verified !== 'true'
    || typeof claims.sub !== 'string'
    || claims.sub.length === 0
    || claims.sub.length > 255
    || typeof claims.email !== 'string'
    || claims.email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email)
  ) {
    return null;
  }

  let keys = await options.getKeys();
  let key = keys.find((candidate) => (candidate as JsonWebKey & { kid?: string }).kid === header.kid);
  if (!key) {
    keys = await options.getKeys(true);
    key = keys.find((candidate) => (candidate as JsonWebKey & { kid?: string }).kid === header.kid);
  }
  if (!key) return null;

  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk',
      key,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signatureBuffer = new ArrayBuffer(signature.byteLength);
    new Uint8Array(signatureBuffer).set(signature);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      signatureBuffer,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!valid) return null;
  } catch {
    return null;
  }

  return {
    sub: claims.sub,
    email: claims.email.trim().toLowerCase(),
    name: typeof claims.name === 'string' ? claims.name.trim().slice(0, 80) : '',
    picture: typeof claims.picture === 'string' ? claims.picture.slice(0, 2048) : '',
  };
}
