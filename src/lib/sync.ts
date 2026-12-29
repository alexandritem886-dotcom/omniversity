const PBKDF2_ITERATIONS = 210_000;
const te = new TextEncoder();
const td = new TextDecoder();

export interface CloudCredentials {
  url: string;
  username: string;
  password: string;
  filename: string;
}

export interface EncryptedEnvelope {
  app: 'omniversity-sync';
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  cipher: 'AES-GCM-256';
  salt: string;
  iv: string;
  data: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', te.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptSnapshot(plainText: string, passphrase: string): Promise<string> {
  if (!passphrase || passphrase.length < 6) throw new Error('Use a sync passphrase of at least 6 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, te.encode(plainText));
  const envelope: EncryptedEnvelope = {
    app: 'omniversity-sync',
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    cipher: 'AES-GCM-256',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipher)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptSnapshot(encrypted: string, passphrase: string): Promise<string> {
  let envelope: EncryptedEnvelope;
  try {
    envelope = JSON.parse(encrypted) as EncryptedEnvelope;
  } catch {
    throw new Error('The cloud file is not a valid Omniversity encrypted snapshot.');
  }
  if (envelope.app !== 'omniversity-sync' || envelope.v !== 1 || !envelope.data || !envelope.salt || !envelope.iv) {
    throw new Error('The cloud file is not a valid Omniversity encrypted snapshot.');
  }
  const iterations = Math.min(Math.max(Number(envelope.iter) || PBKDF2_ITERATIONS, 100_000), 1_000_000);
  try {
    const key = await deriveKey(passphrase, base64ToBytes(envelope.salt), iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ToBytes(envelope.iv) as BufferSource }, key, base64ToBytes(envelope.data) as BufferSource);
    return td.decode(plain);
  } catch {
    throw new Error('Could not decrypt the snapshot. Check your passphrase.');
  }
}

export function cloudFileUrl(creds: Pick<CloudCredentials, 'url' | 'filename'>): string {
  const base = creds.url.trim().replace(/\/+$/, '');
  const file = encodeURIComponent((creds.filename || 'omniversity-sync.enc.json').trim());
  return `${base}/${file}`;
}

export function basicAuthHeader(username: string, password: string): string {
  return `Basic ${bytesToBase64(te.encode(`${username}:${password}`))}`;
}

function validateCredentials(creds: CloudCredentials): void {
  if (!/^https?:\/\//i.test(creds.url.trim())) {
    throw new Error('Enter a full WebDAV folder URL starting with https:// (or http:// on your private network).');
  }
  if (!creds.username.trim() || !creds.password) {
    throw new Error('Enter your WebDAV username and app password.');
  }
}

export async function uploadToCloud(creds: CloudCredentials, encryptedPayload: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  validateCredentials(creds);
  const res = await fetchImpl(cloudFileUrl(creds), {
    method: 'PUT',
    headers: {
      Authorization: basicAuthHeader(creds.username, creds.password),
      'Content-Type': 'application/json;charset=utf-8',
    },
    body: encryptedPayload,
  });
  if (!res.ok) {
    throw new Error(`Cloud upload failed (${res.status}). Check the WebDAV URL, app password and CORS permissions.`);
  }
}

export async function downloadFromCloud(creds: CloudCredentials, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  validateCredentials(creds);
  const res = await fetchImpl(cloudFileUrl(creds), {
    method: 'GET',
    headers: {
      Authorization: basicAuthHeader(creds.username, creds.password),
      Accept: 'application/json, */*',
    },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Cloud download failed (${res.status}). Check the WebDAV URL, app password and CORS permissions.`);
  }
  return res.text();
}
