import fs from 'node:fs';
import path from 'node:path';

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
}

let cachedWebApiKey: string | null = null;

function getFirebaseWebApiKey(): string {
  if (cachedWebApiKey !== null) return cachedWebApiKey;
  if (process.env.FIREBASE_WEB_API_KEY?.trim()) {
    cachedWebApiKey = process.env.FIREBASE_WEB_API_KEY.trim();
    return cachedWebApiKey;
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    cachedWebApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    cachedWebApiKey = '';
  }
  return cachedWebApiKey;
}

export async function verifyFirebaseBearerToken(
  authHeader: string | string[] | undefined
): Promise<{ ok: true; user: VerifiedFirebaseCaller } | { ok: false; status: number; error: string }> {
  const headerStr = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!headerStr || !headerStr.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Sesi login diperlukan (Bearer token tidak ditemukan).',
    };
  }

  const idToken = headerStr.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return {
      ok: false,
      status: 401,
      error: 'Token autentikasi tidak valid.',
    };
  }

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      error: 'Konfigurasi Firebase Web API key tidak ditemukan di server.',
    };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(6000),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Token sesi sudah kedaluwarsa atau tidak valid. Silakan login ulang.',
      };
    }

    const json = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };
    const fbUser = json.users?.[0];
    if (!fbUser?.localId) {
      return {
        ok: false,
        status: 401,
        error: 'Akun Firebase tidak ditemukan.',
      };
    }

    return {
      ok: true,
      user: {
        uid: fbUser.localId,
        email: (fbUser.email ?? '').toLowerCase(),
        emailVerified: Boolean(fbUser.emailVerified),
      },
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Gagal memverifikasi sesi Firebase ke server autentikasi.',
    };
  }
}
