import type { RobloxUsernameCheck } from '../src/types/ricen.ts';

export const DEFAULT_ROBLOX_GROUP_ID = '35482017';
export const DEFAULT_ROBLOX_GROUP_NAME = 'The Party Never Ends Studios';

interface RobloxUserApiItem {
  requestedUsername?: string;
  id: number;
  name: string;
  displayName: string;
}

interface RobloxOpenCloudMembership {
  path?: string;
  createTime?: string;
  updateTime?: string;
  user?: string;
  role?: string;
}

interface RobloxUserGroupRoleItem {
  group?: {
    id: number;
    name?: string;
  };
  role?: {
    id: number;
    name?: string;
    rank?: number;
  };
}

export interface RobloxCheckResponse {
  status: number;
  body:
    | { ok: true; result: RobloxUsernameCheck }
    | { ok: false; error: string };
}

function formatVerifiedTime(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export async function verifyRobloxUsernameAndGroup(
  rawUsername: unknown
): Promise<RobloxCheckResponse> {
  if (typeof rawUsername !== 'string') {
    return {
      status: 400,
      body: { ok: false, error: 'Parameter username wajib diisi.' },
    };
  }

  const cleanUsername = rawUsername.trim().replace(/^@/, '');
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
    return {
      status: 400,
      body: {
        ok: false,
        error: 'Username Roblox harus 3–20 karakter (huruf, angka, atau underscore).',
      },
    };
  }

  const configuredGroupId = (process.env.ROBLOX_GROUP_ID ?? DEFAULT_ROBLOX_GROUP_ID).trim();
  const groupId = /^\d+$/.test(configuredGroupId)
    ? configuredGroupId
    : DEFAULT_ROBLOX_GROUP_ID;

  try {
    // 1. Resolve username -> Roblox User ID via official Users API
    const userRes = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        usernames: [cleanUsername],
        excludeBannedUsers: false,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (userRes.status === 429) {
      return {
        status: 429,
        body: {
          ok: false,
          error: 'Layanan Roblox sedang sibuk (rate limit). Silakan coba beberapa saat lagi.',
        },
      };
    }

    if (!userRes.ok) {
      return {
        status: 502,
        body: {
          ok: false,
          error: `Gagal menghubungi API Roblox Users (HTTP ${userRes.status}).`,
        },
      };
    }

    const userJson = (await userRes.json()) as { data?: RobloxUserApiItem[] };
    const matchedUser = userJson.data?.[0];

    if (!matchedUser || !matchedUser.id) {
      return {
        status: 404,
        body: {
          ok: false,
          error: `Username Roblox "@${cleanUsername}" tidak ditemukan.`,
        },
      };
    }

    let groupName = DEFAULT_ROBLOX_GROUP_NAME;
    let isGroupMember = false;
    let joinedGroupDays: number | null = 0;
    let groupEligible = false;
    let groupRoleName: string | undefined;
    let verificationMode: 'open_cloud' | 'public_api' = 'public_api';
    let avatarUrl: string | undefined;

    // Best-effort avatar headshot thumbnail lookup
    try {
      const thumbRes = await fetch(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${matchedUser.id}&size=150x150&format=Png&isCircular=false`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (thumbRes.ok) {
        const thumbJson = (await thumbRes.json()) as {
          data?: Array<{ imageUrl?: string; state?: string }>;
        };
        const candidate = thumbJson.data?.[0]?.imageUrl;
        if (typeof candidate === 'string' && candidate.startsWith('https://')) {
          avatarUrl = candidate;
        }
      }
    } catch {
      // ignore avatar fetch timeout and keep fallback initials
    }

    // Best-effort group name lookup
    try {
      const grpRes = await fetch(`https://groups.roblox.com/v1/groups/${groupId}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      if (grpRes.ok) {
        const grpJson = (await grpRes.json()) as { name?: string };
        if (grpJson.name) groupName = grpJson.name;
      }
    } catch {
      // keep default group name
    }

    // 2A. Open Cloud v2 membership check (gives exact createTime for 14-day rule)
    const openCloudKey = process.env.ROBLOX_OPEN_CLOUD_API_KEY?.trim();
    let cloudChecked = false;

    if (openCloudKey) {
      try {
        const filterExpr = encodeURIComponent(`user=='users/${matchedUser.id}'`);
        const cloudUrl = `https://apis.roblox.com/cloud/v2/groups/${groupId}/memberships?maxPageSize=10&filter=${filterExpr}`;
        const cloudRes = await fetch(cloudUrl, {
          headers: {
            'x-api-key': openCloudKey,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        });

        if (cloudRes.ok) {
          const cloudJson = (await cloudRes.json()) as {
            groupMemberships?: RobloxOpenCloudMembership[];
          };
          const expectedUserPath = `users/${matchedUser.id}`;
          const membership = cloudJson.groupMemberships?.find(
            (m) => !m.user || m.user === expectedUserPath
          );
          cloudChecked = true;
          verificationMode = 'open_cloud';

          if (membership) {
            isGroupMember = true;
            if (membership.createTime) {
              const joinedMs = Date.parse(membership.createTime);
              if (!Number.isNaN(joinedMs)) {
                joinedGroupDays = Math.max(
                  0,
                  Math.floor((Date.now() - joinedMs) / 86_400_000)
                );
                groupEligible = joinedGroupDays >= 14;
              } else {
                joinedGroupDays = null;
                groupEligible = false;
              }
            } else {
              joinedGroupDays = null;
              groupEligible = false;
            }
          } else {
            isGroupMember = false;
            joinedGroupDays = 0;
            groupEligible = false;
          }
        }
      } catch {
        // fall through to public API membership check
      }
    }

    // 2B. Public Groups v1 API fallback (verifies membership + role, without join date)
    if (!cloudChecked) {
      const rolesRes = await fetch(
        `https://groups.roblox.com/v1/users/${matchedUser.id}/groups/roles`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        }
      );

      if (rolesRes.status === 429) {
        return {
          status: 429,
          body: {
            ok: false,
            error: 'Layanan pengecekan grup Roblox sedang sibuk. Coba lagi sebentar.',
          },
        };
      }

      if (!rolesRes.ok) {
        return {
          status: 502,
          body: {
            ok: false,
            error: `Gagal memeriksa keanggotaan grup Roblox (HTTP ${rolesRes.status}).`,
          },
        };
      }

      const rolesJson = (await rolesRes.json()) as { data?: RobloxUserGroupRoleItem[] };
      const membership = rolesJson.data?.find(
        (item) => String(item.group?.id ?? '') === groupId
      );

      verificationMode = 'public_api';
      if (membership) {
        isGroupMember = true;
        if (membership.group?.name) {
          groupName = membership.group.name;
        }
        groupRoleName = membership.role?.name;
        // Public v1 API does not return join timestamp (createTime)
        joinedGroupDays = null;
        groupEligible = false;
      } else {
        isGroupMember = false;
        joinedGroupDays = 0;
        groupEligible = false;
      }
    }

    return {
      status: 200,
      body: {
        ok: true,
        result: {
          username: matchedUser.name,
          robloxUserId: matchedUser.id,
          displayName: matchedUser.displayName || matchedUser.name,
          avatarUrl,
          isGroupMember,
          joinedGroupDays,
          groupEligible,
          groupId,
          groupName,
          groupRoleName,
          verificationMode,
          verifiedAt: formatVerifiedTime(),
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
          ? 'Koneksi ke server Roblox timeout. Silakan coba lagi.'
          : 'Terjadi kesalahan saat menghubungi server Roblox.',
      },
    };
  }
}
