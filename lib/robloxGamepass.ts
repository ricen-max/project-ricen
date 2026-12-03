import type { GamepassCheckResult } from '../src/types/ricen.ts';

interface RobloxGamepassProductInfo {
  TargetId?: number;
  ProductType?: string;
  Name?: string;
  PriceInRobux?: number | null;
  IsForSale?: boolean;
  Creator?: {
    Id?: number;
    Name?: string;
  };
}

export interface RobloxGamepassVerifyResponse {
  status: number;
  body:
    | { ok: true; result: GamepassCheckResult }
    | { ok: false; error: string };
}

export function calculateGrossFromNetRobux(netRobux: number): number {
  return Math.ceil(netRobux / 0.7);
}

export async function verifyRobloxGamepassLive(
  rawUrlOrId: unknown,
  rawNetRobux: unknown
): Promise<RobloxGamepassVerifyResponse> {
  if (typeof rawUrlOrId !== 'string' || !rawUrlOrId.trim()) {
    return {
      status: 400,
      body: { ok: false, error: 'Masukkan tautan atau ID Gamepass Roblox Anda.' },
    };
  }

  const netRobux = Number(rawNetRobux);
  if (!Number.isFinite(netRobux) || netRobux < 1 || netRobux > 100000) {
    return {
      status: 400,
      body: { ok: false, error: 'Nominal Robux target tidak valid.' },
    };
  }

  const trimmed = rawUrlOrId.trim();
  const idMatch = trimmed.match(/(?:game-pass\/|id=|^)(\d{4,14})(?:\/|$|\?)/i) ?? trimmed.match(/(\d{4,14})/);
  if (!idMatch) {
    return {
      status: 400,
      body: {
        ok: false,
        error:
          'Format tautan tidak valid. Gunakan URL roblox.com/game-pass/ID atau masukkan angka ID Gamepass.',
      },
    };
  }

  const gamepassId = idMatch[1];
  const requiredGrossRobux = calculateGrossFromNetRobux(netRobux);
  const normalizedUrl = `https://www.roblox.com/game-pass/${gamepassId}`;

  try {
    const res = await fetch(
      `https://apis.roblox.com/game-passes/v1/game-passes/${gamepassId}/product-info`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (res.status === 404 || res.status === 400) {
      return {
        status: 404,
        body: {
          ok: false,
          error: `Gamepass #${gamepassId} tidak ditemukan di Roblox. Pastikan ID atau tautan sudah benar.`,
        },
      };
    }

    if (res.status === 429) {
      return {
        status: 429,
        body: {
          ok: false,
          error: 'API Roblox Gamepass sedang sibuk. Silakan coba beberapa detik lagi.',
        },
      };
    }

    if (!res.ok) {
      return {
        status: 502,
        body: {
          ok: false,
          error: `Gagal memeriksa detail Gamepass ke Roblox (HTTP ${res.status}).`,
        },
      };
    }

    const info = (await res.json()) as RobloxGamepassProductInfo;
    const detectedPrice = typeof info.PriceInRobux === 'number' ? info.PriceInRobux : 0;

    if (!info.IsForSale || detectedPrice <= 0) {
      return {
        status: 400,
        body: {
          ok: false,
          error: `Gamepass "${info.Name ?? `#${gamepassId}`}" belum dijual (Off-Sale) atau belum diberi harga. Aktifkan penjualan dan atur harga ke ${requiredGrossRobux} Robux terlebih dahulu.`,
        },
      };
    }

    if (detectedPrice < requiredGrossRobux) {
      return {
        status: 400,
        body: {
          ok: false,
          error: `Harga Gamepass "${info.Name ?? `#${gamepassId}`}" saat ini ${detectedPrice} R$, masih kurang dari ${requiredGrossRobux} R$ (untuk menerima bersih ${netRobux} R$ setelah pajak 30% Roblox).`,
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        result: {
          gamepassUrl: normalizedUrl,
          gamepassId,
          gamepassName: info.Name?.trim() || `Gamepass #${gamepassId}`,
          creatorName: info.Creator?.Name?.trim() || undefined,
          requiredGrossRobux,
          detectedPriceRobux: detectedPrice,
          verified: true,
        },
      },
    };
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      status: isTimeout ? 504 : 502,
      body: {
        ok: false,
        error: isTimeout
          ? 'Koneksi ke server Gamepass Roblox timeout. Silakan coba lagi.'
          : 'Terjadi kesalahan saat memverifikasi Gamepass ke server Roblox.',
      },
    };
  }
}
