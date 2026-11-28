import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GlobalActivitySummary, LiveCheckinRecord } from '../types/actake';

export interface PublicSupabaseKeyValidation {
  valid: boolean;
  format?: 'jwt' | 'sb_publishable';
  reason?: string;
}

export interface PublicSupabaseClientState {
  configured: boolean;
  active: boolean;
  mode: 'public' | 'disabled';
  reason: string;
}

const PLACEHOLDER_PATTERNS = [
  /^your[-_]/i,
  /^replace[-_]/i,
  /^insert[-_]/i,
  /^changeme$/i,
  /^placeholder/i,
  /^example/i,
  /^<.+>$/,
  /^x{8,}$/i,
];

let cachedPublicClient: SupabaseClient | null | undefined = undefined;
let disabledReason: string | null = null;

function decodeBase64UrlJsonBrowser(segment: string): Record<string, unknown> | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const decoded =
      typeof atob === 'function'
        ? atob(padded)
        : typeof Buffer !== 'undefined'
          ? Buffer.from(padded, 'base64').toString('utf8')
          : '';
    if (!decoded) return null;
    const parsed: unknown = JSON.parse(decoded);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function validateClientPublicSupabaseKey(
  rawKey: string | undefined | null,
  rawUrl?: string | null
): PublicSupabaseKeyValidation {
  if (typeof rawKey !== 'string' || !rawKey.trim()) {
    return { valid: false, reason: 'VITE_SUPABASE_ANON_KEY is not configured.' };
  }
  const trimmed = rawKey.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    /\s/.test(trimmed)
  ) {
    return { valid: false, reason: 'VITE_SUPABASE_ANON_KEY contains quotes or whitespace.' };
  }
  if (PLACEHOLDER_PATTERNS.some((p) => p.test(trimmed))) {
    return { valid: false, reason: 'VITE_SUPABASE_ANON_KEY still has a placeholder value.' };
  }
  // Hard boundary: never allow a privileged service-role key in browser code.
  if (trimmed.startsWith('sb_secret_')) {
    return {
      valid: false,
      reason: 'Refusing to initialize browser client with a secret service-role key.',
    };
  }
  if (trimmed.startsWith('sb_publishable_')) {
    return /^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(trimmed)
      ? { valid: true, format: 'sb_publishable' }
      : { valid: false, reason: 'VITE_SUPABASE_ANON_KEY has an invalid publishable key format.' };
  }
  if (trimmed.startsWith('eyJ')) {
    const parts = trimmed.split('.');
    if (parts.length !== 3) {
      return { valid: false, reason: 'VITE_SUPABASE_ANON_KEY is not a valid JWT.' };
    }
    const payload = decodeBase64UrlJsonBrowser(parts[1]);
    if (!payload) {
      return { valid: false, reason: 'VITE_SUPABASE_ANON_KEY JWT payload could not be decoded.' };
    }
    const role = typeof payload.role === 'string' ? payload.role.trim() : '';
    if (role === 'service_role') {
      return {
        valid: false,
        reason: 'Refusing to initialize browser client with a service_role JWT.',
      };
    }
    if (role !== 'anon') {
      return { valid: false, reason: 'VITE_SUPABASE_ANON_KEY JWT must carry the "anon" role.' };
    }
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) {
      return { valid: false, reason: 'VITE_SUPABASE_ANON_KEY JWT has expired.' };
    }
    if (rawUrl && typeof payload.ref === 'string') {
      try {
        const host = new URL(rawUrl.trim()).hostname.toLowerCase();
        const match = host.match(/^([a-z0-9]{10,40})\.supabase\.(co|in|net)$/);
        if (match?.[1] && match[1] !== payload.ref) {
          return {
            valid: false,
            reason: 'VITE_SUPABASE_ANON_KEY belongs to a different project than VITE_SUPABASE_URL.',
          };
        }
      } catch {
        // URL validation handled separately
      }
    }
    return { valid: true, format: 'jwt' };
  }
  return {
    valid: false,
    reason: 'VITE_SUPABASE_ANON_KEY is not a recognized Supabase anon or publishable key.',
  };
}

export function isPublicSupabaseAuthError(err: unknown): boolean {
  if (!err) return false;
  const obj = typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const msg =
    typeof err === 'string'
      ? err
      : typeof obj?.message === 'string'
        ? obj.message
        : err instanceof Error
          ? err.message
          : '';
  const status = typeof obj?.status === 'number' ? obj.status : 0;
  if (status === 401) return true;
  return /unregistered api key|invalid api key|no api key found|jwserror|jwt expired|invalid jwt/i.test(
    msg
  );
}

export function markPublicSupabaseUnavailable(reason: string): void {
  disabledReason = reason;
  cachedPublicClient = null;
}

function readPublicEnv(): { url: string; key: string } {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const url = (env.VITE_SUPABASE_URL || '').trim();
  const key = (env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  return { url, key };
}

export function getPublicSupabaseClient(): SupabaseClient | null {
  if (disabledReason) return null;
  if (cachedPublicClient !== undefined) return cachedPublicClient;

  const { url, key } = readPublicEnv();
  if (!url) {
    disabledReason = 'VITE_SUPABASE_URL is not configured.';
    cachedPublicClient = null;
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    disabledReason = 'VITE_SUPABASE_URL is not a valid URL.';
    cachedPublicClient = null;
    return null;
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost') {
    disabledReason = 'VITE_SUPABASE_URL must use HTTPS.';
    cachedPublicClient = null;
    return null;
  }

  const keyCheck = validateClientPublicSupabaseKey(key, url);
  if (!keyCheck.valid) {
    disabledReason = keyCheck.reason || 'Public Supabase key is invalid.';
    cachedPublicClient = null;
    return null;
  }

  cachedPublicClient = createClient(url.replace(/\/+$/, ''), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedPublicClient;
}

export function getPublicSupabaseClientState(): PublicSupabaseClientState {
  const { url, key } = readPublicEnv();
  const client = getPublicSupabaseClient();
  if (client) {
    return {
      configured: true,
      active: true,
      mode: 'public',
      reason: 'Public Supabase client ready (anon read-safe fallback).',
    };
  }
  return {
    configured: Boolean(url && key),
    active: false,
    mode: 'disabled',
    reason: disabledReason || 'Using server API and local persistence.',
  };
}

/**
 * Best-effort public Supabase fallback for the global activity feed when the backend
 * service-role key is unavailable or returns an error. Never throws.
 */
export async function fetchPublicActivityFallback(): Promise<GlobalActivitySummary | null> {
  const client = getPublicSupabaseClient();
  if (!client) return null;

  try {
    const [poolsRes, checkinsRes] = await Promise.all([
      client
        .from('pools')
        .select('id, title, token_symbol, total_staked, slashed_pot_available, total_successful_checkins')
        .limit(100),
      client
        .from('checkins')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    const authErr = poolsRes.error || checkinsRes.error;
    if (authErr) {
      if (isPublicSupabaseAuthError(authErr)) {
        markPublicSupabaseUnavailable(
          'Public Supabase key rejected by Supabase — continuing in local/API mode.'
        );
      }
      return null;
    }

    const pools = Array.isArray(poolsRes.data) ? poolsRes.data : [];
    const poolMap = new Map(
      pools.map((p: Record<string, unknown>) => [
        String(p.id ?? ''),
        {
          title: String(p.title ?? 'Actake Pool'),
          tokenSymbol: (p.token_symbol === 'SKR' ? 'SKR' : 'USDC') as 'USDC' | 'SKR',
        },
      ])
    );

    const totalUsdcStaked = pools
      .filter((p: Record<string, unknown>) => p.token_symbol !== 'SKR')
      .reduce((acc: number, p: Record<string, unknown>) => acc + Number(p.total_staked ?? 0), 0);
    const totalSkrStaked = pools
      .filter((p: Record<string, unknown>) => p.token_symbol === 'SKR')
      .reduce((acc: number, p: Record<string, unknown>) => acc + Number(p.total_staked ?? 0), 0);
    const slashedDistributedUsd = pools.reduce(
      (acc: number, p: Record<string, unknown>) => acc + Number(p.slashed_pot_available ?? 0),
      0
    );
    const totalVerifiedCheckins = pools.reduce(
      (acc: number, p: Record<string, unknown>) => acc + Number(p.total_successful_checkins ?? 0),
      0
    );

    const recentCheckins: LiveCheckinRecord[] = Array.isArray(checkinsRes.data)
      ? checkinsRes.data.map((r: Record<string, unknown>) => {
          const poolId = String(r.pool_id ?? '');
          const poolMeta = poolMap.get(poolId);
          return {
            id: String(r.id ?? ''),
            poolId,
            poolTitle: poolMeta?.title || 'Actake Pool',
            tokenSymbol: poolMeta?.tokenSymbol || 'USDC',
            userPubkey: String(r.user_pubkey ?? ''),
            memberName: String(r.member_name ?? 'Member'),
            initials: String(r.initials ?? 'AK'),
            dayIndex: Number(r.day_index ?? 1),
            missionType: String(r.mission_type ?? 'photo_proof'),
            targetPrompt: String(r.target_prompt ?? 'Verified proof'),
            verified: Boolean(r.verified),
            confidence: Number(r.confidence ?? 0.9),
            reason: String(r.reason ?? ''),
            proofHash: String(r.proof_hash ?? ''),
            oracleSignature: String(r.oracle_signature ?? ''),
            txSignature: String(r.tx_signature ?? ''),
            status: r.status === 'missed' ? 'missed' : 'verified',
            slashedAmount: r.slashed_amount != null ? Number(r.slashed_amount) : undefined,
            likes: Number(r.likes ?? 0),
            fires: Number(r.fires ?? 0),
            streak: Number(r.streak ?? 1),
            createdAt: String(r.created_at ?? new Date().toISOString()),
          };
        })
      : [];

    return {
      storageMode: 'supabase',
      totalUsdcStaked: Number(totalUsdcStaked.toFixed(2)),
      totalSkrStaked: Number(totalSkrStaked.toFixed(2)),
      activePoolsCount: pools.length,
      slashedDistributedUsd: Number(slashedDistributedUsd.toFixed(2)),
      totalVerifiedCheckins,
      recentCheckins,
    };
  } catch (err) {
    if (isPublicSupabaseAuthError(err)) {
      markPublicSupabaseUnavailable(
        'Public Supabase key rejected — continuing in local/API mode.'
      );
    }
    return null;
  }
}
