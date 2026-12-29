import { describe, expect, it, vi } from 'vitest';
import {
  basicAuthHeader,
  cloudFileUrl,
  decryptSnapshot,
  downloadFromCloud,
  encryptSnapshot,
  uploadToCloud,
  type CloudCredentials,
} from './sync';

const creds: CloudCredentials = {
  url: 'https://dav.example.com/remote.php/dav/files/scholar/omniversity/',
  username: 'scholar',
  password: 'app-password-123',
  filename: 'omniversity-sync.enc.json',
};

describe('snapshot encryption', () => {
  it('round-trips text through AES-GCM with PBKDF2', async () => {
    const plain = JSON.stringify({ hello: 'world', notes: 'private ✓', n: 42 });
    const encrypted = await encryptSnapshot(plain, 'correct horse battery staple');
    const envelope = JSON.parse(encrypted);
    expect(envelope.app).toBe('omniversity-sync');
    expect(envelope.v).toBe(1);
    expect(envelope.kdf).toBe('PBKDF2-SHA256');
    expect(envelope.cipher).toBe('AES-GCM-256');
    expect(envelope.iter).toBe(210_000);
    expect(encrypted).not.toContain('private ✓');
    expect(encrypted).not.toContain('hello');
    await expect(decryptSnapshot(encrypted, 'correct horse battery staple')).resolves.toBe(plain);
  });

  it('produces different ciphertext each time (random salt and iv)', async () => {
    const a = await encryptSnapshot('same text', 'passphrase-1');
    const b = await encryptSnapshot('same text', 'passphrase-1');
    expect(a).not.toBe(b);
    expect(JSON.parse(a).salt).not.toBe(JSON.parse(b).salt);
  });

  it('rejects short passphrases', async () => {
    await expect(encryptSnapshot('data', 'short')).rejects.toThrow(/at least 6/);
    await expect(encryptSnapshot('data', '')).rejects.toThrow(/at least 6/);
  });

  it('fails cleanly with the wrong passphrase or tampered ciphertext', async () => {
    const encrypted = await encryptSnapshot('secret data', 'right-passphrase');
    await expect(decryptSnapshot(encrypted, 'wrong-passphrase')).rejects.toThrow(/Could not decrypt/);

    const env = JSON.parse(encrypted);
    const bytes = Uint8Array.from(atob(env.data), (c) => c.charCodeAt(0));
    bytes[0] ^= 0xff;
    let tampered = '';
    for (const b of bytes) tampered += String.fromCharCode(b);
    env.data = btoa(tampered);
    await expect(decryptSnapshot(JSON.stringify(env), 'right-passphrase')).rejects.toThrow(/Could not decrypt/);
  });

  it('rejects malformed envelopes', async () => {
    await expect(decryptSnapshot('garbage', 'passphrase')).rejects.toThrow(/not a valid Omniversity encrypted snapshot/);
    await expect(decryptSnapshot('{"app":"other","v":1,"data":"x","salt":"y","iv":"z"}', 'passphrase')).rejects.toThrow(/not a valid/);
    await expect(decryptSnapshot('{"app":"omniversity-sync","v":1}', 'passphrase')).rejects.toThrow(/not a valid/);
  });
});

describe('WebDAV helpers', () => {
  it('builds the file URL and trims trailing slashes', () => {
    expect(cloudFileUrl(creds)).toBe('https://dav.example.com/remote.php/dav/files/scholar/omniversity/omniversity-sync.enc.json');
    expect(cloudFileUrl({ url: 'https://dav.example.com/omni///', filename: 'my file.json' })).toBe('https://dav.example.com/omni/my%20file.json');
    expect(cloudFileUrl({ url: 'https://dav.example.com/omni', filename: '' })).toBe('https://dav.example.com/omni/omniversity-sync.enc.json');
  });

  it('creates a Basic auth header', () => {
    expect(basicAuthHeader('scholar', 'pw')).toBe(`Basic ${btoa('scholar:pw')}`);
  });

  it('uploads an encrypted snapshot with PUT and auth headers', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 201 }));
    await uploadToCloud(creds, '{"cipher":"x"}', fetchMock as unknown as typeof fetch);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(cloudFileUrl(creds));
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>).Authorization).toBe(basicAuthHeader(creds.username, creds.password));
    expect(init.body).toBe('{"cipher":"x"}');
  });

  it('returns null for a missing remote file and the text otherwise', async () => {
    const notFound = vi.fn(async () => new Response('missing', { status: 404 }));
    await expect(downloadFromCloud(creds, notFound as unknown as typeof fetch)).resolves.toBeNull();

    const ok = vi.fn(async () => new Response('{"app":"omniversity-sync"}', { status: 200 }));
    await expect(downloadFromCloud(creds, ok as unknown as typeof fetch)).resolves.toBe('{"app":"omniversity-sync"}');
    const [, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('GET');
    expect(init.cache).toBe('no-store');
  });

  it('surfaces HTTP errors and validates credentials', async () => {
    const failing = vi.fn(async () => new Response('nope', { status: 401 }));
    await expect(uploadToCloud(creds, 'x', failing as unknown as typeof fetch)).rejects.toThrow(/Cloud upload failed \(401\)/);
    await expect(downloadFromCloud(creds, failing as unknown as typeof fetch)).rejects.toThrow(/Cloud download failed \(401\)/);

    failing.mockClear();
    await expect(uploadToCloud({ ...creds, url: 'ftp://bad' }, 'x', failing as unknown as typeof fetch)).rejects.toThrow(/WebDAV folder URL/);
    await expect(uploadToCloud({ ...creds, password: '' }, 'x', failing as unknown as typeof fetch)).rejects.toThrow(/username and app password/);
    expect(failing).not.toHaveBeenCalled();
  });

  it('encrypts a backup and restores it through a mocked WebDAV round-trip', async () => {
    const plain = JSON.stringify({ app: 'omniversity', version: 1, data: { units: [] } });
    const encrypted = await encryptSnapshot(plain, 'sync-passphrase');
    const store = new Map<string, string>();
    const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'PUT') {
        store.set(url, String(init.body));
        return new Response(null, { status: 201 });
      }
      const body = store.get(url);
      return body === undefined ? new Response('', { status: 404 }) : new Response(body, { status: 200 });
    });
    await uploadToCloud(creds, encrypted, fakeFetch as unknown as typeof fetch);
    const downloaded = await downloadFromCloud(creds, fakeFetch as unknown as typeof fetch);
    expect(downloaded).toBe(encrypted);
    await expect(decryptSnapshot(downloaded!, 'sync-passphrase')).resolves.toBe(plain);
  });
});
