import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SupabaseClientMode = 'service-role' | 'public' | 'memory';

export interface SupabaseUrlValidationResult {
  valid: boolean;
  url?: string;
  projectRef?: string;
  reason?: string;
}

export interface SupabaseKeyValidationResult {
  valid: boolean;
  format?: 'jwt' | 'sb_secret' | 'sb_publishable';
  role?: string;
  projectRef?: string;
  reason?: string;
}

export interface ServerSupabaseClientResolution {
  client: SupabaseClient | null;
  mode: SupabaseClientMode;
  reason: string;
}

export interface SupabaseModeSummary {
  configured: boolean;
  urlValid: boolean;
  serviceRoleKeyConfigured: boolean;
  serviceRoleKeyValid: boolean;
  serviceRoleReason?: string;
  publicKeyConfigured: boolean;
  publicKeyValid: boolean;
  publicKeyReason?: string;
  activeMode: SupabaseClientMode;
  reason: string;
}

const PLACEHOLDER_PATTERNS = [
  /^your[-_]/i,
  /^replace[-_]/i,
  /^insert[-_]/i,
  /^changeme$/i,
  /^placeholder/i,
  /^example/i,
  /^todo$/i,
  /^none$/i,
  /^null$/i,
  /^undefined$/i,
  /^<.+>$/,
  /^x{8,}$/i,
];

const KEY_REJECTION_COOLDOWN_MS = 5 * 60_000;

interface CachedServerSupabaseState {
  envFingerprint: string;
  urlValidation: SupabaseUrlValidationResult;
  serviceRoleConfigured: boolean;
  serviceRoleValidation: SupabaseKeyValidationResult;
  publicKeyConfigured: boolean;
  publicKeyValidation: SupabaseKeyValidationResult;
  serviceRoleClient: SupabaseClient | null;
  publicClient: SupabaseClient | null;
  serviceRoleRejectedUntil: number;
  serviceRoleRejectionReason: string | null;
  publicKeyRejectedUntil: number;
  publicKeyRejectionReason: string | null;
  loggedFallbackNotice: boolean;
}

let cachedState: CachedServerSupabaseState | null = null;

function isPlaceholderValue(value: string): boolean {
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const jsonText = Buffer.from(padded, 'base64').toString('utf8');
    const parsed: unknown = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractProjectRefFromUrl(url: URL): string | undefined {
  const host = url.hostname.toLowerCase();
  const match = host.match(/^([a-z0-9]{10,40})\.supabase\.(co|in|net)$/);
  return match?.[1];
}

export function validateSupabaseUrl(
  rawUrl: string | undefined | null
): SupabaseUrlValidationResult {
  if (typeof rawUrl !== 'string') {
    return { valid: false, reason: 'SUPABASE_URL is not set.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'SUPABASE_URL is empty.' };
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return {
      valid: false,
      reason: 'SUPABASE_URL contains wrapping quotes. Remove quotes from the environment variable.',
    };
  }
  if (isPlaceholderValue(trimmed)) {
    return { valid: false, reason: 'SUPABASE_URL still contains a placeholder value.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'SUPABASE_URL is not a valid URL.' };
  }

  const isLocalHost =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '::1';

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
    return {
      valid: false,
      reason: 'SUPABASE_URL must use HTTPS (or HTTP only for localhost).',
    };
  }

  return {
    valid: true,
    url: trimmed.replace(/\/+$/, ''),
    projectRef: extractProjectRefFromUrl(parsed),
  };
}

function inspectJwtStructure(
  token: string,
  expectedRole: 'service_role' | 'anon',
  supabaseUrl?: string | null
): SupabaseKeyValidationResult {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => part.length < 4)) {
    return {
      valid: false,
      reason: 'Key does not match a valid 3-segment Supabase JWT.',
    };
  }

  const header = decodeBase64UrlJson(parts[0]);
  const payload = decodeBase64UrlJson(parts[1]);
  if (!header || !payload) {
    return {
      valid: false,
      reason: 'Supabase JWT header or payload could not be decoded.',
    };
  }

  if (typeof header.alg !== 'string' || !header.alg.trim()) {
    return { valid: false, reason: 'Supabase JWT header is missing a signing algorithm.' };
  }

  const role = typeof payload.role === 'string' ? payload.role.trim() : '';
  const ref = typeof payload.ref === 'string' ? payload.ref.trim() : undefined;

  if (expectedRole === 'service_role' && role !== 'service_role') {
    return {
      valid: false,
      format: 'jwt',
      role: role || undefined,
      projectRef: ref,
      reason:
        role === 'anon'
          ? 'SUPABASE_SERVICE_ROLE_KEY contains a public anon key instead of a service_role key.'
          : 'SUPABASE_SERVICE_ROLE_KEY JWT does not carry the required "service_role" claim.',
    };
  }

  if (expectedRole === 'anon') {
    if (role === 'service_role') {
      return {
        valid: false,
        format: 'jwt',
        role,
        projectRef: ref,
        reason: 'Refusing to use a privileged service_role key in public Supabase client mode.',
      };
    }
    if (role !== 'anon') {
      return {
        valid: false,
        format: 'jwt',
        role: role || undefined,
        projectRef: ref,
        reason: 'Public Supabase JWT does not carry the expected "anon" role claim.',
      };
    }
  }

  if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
    if (payload.exp * 1000 < Date.now()) {
      return {
        valid: false,
        format: 'jwt',
        role,
        projectRef: ref,
        reason:
          expectedRole === 'service_role'
            ? 'SUPABASE_SERVICE_ROLE_KEY JWT has expired.'
            : 'Public Supabase anon JWT has expired.',
      };
    }
  }

  if (supabaseUrl && ref) {
    const urlCheck = validateSupabaseUrl(supabaseUrl);
    if (urlCheck.valid && urlCheck.projectRef && urlCheck.projectRef !== ref) {
      return {
        valid: false,
        format: 'jwt',
        role,
        projectRef: ref,
        reason:
          expectedRole === 'service_role'
            ? 'SUPABASE_SERVICE_ROLE_KEY belongs to a different Supabase project than SUPABASE_URL.'
            : 'Public Supabase anon key belongs to a different Supabase project than SUPABASE_URL.',
      };
    }
  }

  return {
    valid: true,
    format: 'jwt',
    role,
    projectRef: ref,
  };
}

/**
 * Validates SUPABASE_SERVICE_ROLE_KEY structurally without ever exposing or logging the raw secret.
 * Accepts valid Supabase `service_role` JWTs and new opaque `sb_secret_...` keys.
 */
export function validateSupabaseServiceRoleKey(
  rawKey: string | undefined | null,
  supabaseUrl?: string | null
): SupabaseKeyValidationResult {
  if (typeof rawKey !== 'string') {
    return { valid: false, reason: 'SUPABASE_SERVICE_ROLE_KEY is not set.' };
  }
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return { valid: false, reason: 'SUPABASE_SERVICE_ROLE_KEY is empty.' };
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return {
      valid: false,
      reason: 'SUPABASE_SERVICE_ROLE_KEY contains wrapping quotes.',
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      reason: 'SUPABASE_SERVICE_ROLE_KEY contains whitespace or line breaks.',
    };
  }
  if (isPlaceholderValue(trimmed)) {
    return {
      valid: false,
      reason: 'SUPABASE_SERVICE_ROLE_KEY still contains a placeholder value.',
    };
  }

  if (trimmed.startsWith('sb_publishable_')) {
    return {
      valid: false,
      format: 'sb_publishable',
      reason:
        'SUPABASE_SERVICE_ROLE_KEY is a publishable public key, not a service-role secret key.',
    };
  }

  if (trimmed.startsWith('sb_secret_')) {
    if (/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(trimmed)) {
      return {
        valid: true,
        format: 'sb_secret',
        role: 'service_role',
      };
    }
    return {
      valid: false,
      format: 'sb_secret',
      reason: 'SUPABASE_SERVICE_ROLE_KEY has an incomplete or malformed sb_secret_ format.',
    };
  }

  if (trimmed.startsWith('eyJ')) {
    return inspectJwtStructure(trimmed, 'service_role', supabaseUrl);
  }

  return {
    valid: false,
    reason:
      'SUPABASE_SERVICE_ROLE_KEY is not a recognized Supabase service_role JWT or sb_secret_ key.',
  };
}

/**
 * Validates a public/anon Supabase key (`anon` JWT or `sb_publishable_...`).
 * Explicitly rejects privileged `service_role` or `sb_secret_` keys.
 */
export function validateSupabasePublicKey(
  rawKey: string | undefined | null,
  supabaseUrl?: string | null
): SupabaseKeyValidationResult {
  if (typeof rawKey !== 'string') {
    return { valid: false, reason: 'Public Supabase anon key is not set.' };
  }
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Public Supabase anon key is empty.' };
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return { valid: false, reason: 'Public Supabase anon key contains wrapping quotes.' };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, reason: 'Public Supabase anon key contains whitespace.' };
  }
  if (isPlaceholderValue(trimmed)) {
    return { valid: false, reason: 'Public Supabase anon key contains a placeholder value.' };
  }

  if (trimmed.startsWith('sb_secret_')) {
    return {
      valid: false,
      format: 'sb_secret',
      reason: 'Refusing to use a secret key in public Supabase client mode.',
    };
  }

  if (trimmed.startsWith('sb_publishable_')) {
    if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(trimmed)) {
      return {
        valid: true,
        format: 'sb_publishable',
        role: 'anon',
      };
    }
    return {
      valid: false,
      format: 'sb_publishable',
      reason: 'Public Supabase publishable key is malformed.',
    };
  }

  if (trimmed.startsWith('eyJ')) {
    return inspectJwtStructure(trimmed, 'anon', supabaseUrl);
  }

  return {
    valid: false,
    reason: 'Public Supabase key is not a valid anon JWT or sb_publishable_ key.',
  };
}

/**
 * Detects Supabase PostgREST / API gateway key rejection errors such as
 * "Unregistered API key", "Invalid API key", or HTTP 401/403 JWT auth failures.
 */
export function isSupabaseAuthKeyError(err: unknown): boolean {
  if (!err) return false;
  const obj = typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const message =
    typeof err === 'string'
      ? err
      : typeof obj?.message === 'string'
        ? obj.message
        : err instanceof Error
          ? err.message
          : '';
  const code = typeof obj?.code === 'string' ? obj.code : '';
  const status = typeof obj?.status === 'number' ? obj.status : 0;

  if (status === 401) return true;
  if (code === 'PGRST301' || code === 'PGRST302') return true;
  return /unregistered api key|invalid api key|no api key found|jwserror|jwt expired|invalid jwt|apikey.*invalid/i.test(
    message
  );
}

function resolveEnvInputs() {
  const url = process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim() || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const publicKey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';
  return { url, serviceRoleKey, publicKey };
}

function buildState(): CachedServerSupabaseState {
  const { url, serviceRoleKey, publicKey } = resolveEnvInputs();
  const envFingerprint = `${url}|${serviceRoleKey.length}|${publicKey.length}`;
  if (cachedState && cachedState.envFingerprint === envFingerprint) {
    return cachedState;
  }

  const urlValidation = validateSupabaseUrl(url);
  const serviceRoleConfigured = serviceRoleKey.length > 0;
  const serviceRoleValidation = validateSupabaseServiceRoleKey(serviceRoleKey, url);
  const publicKeyConfigured = publicKey.length > 0;
  const publicKeyValidation = validateSupabasePublicKey(publicKey, url);

  let serviceRoleClient: SupabaseClient | null = null;
  let publicClient: SupabaseClient | null = null;

  if (urlValidation.valid && urlValidation.url) {
    if (serviceRoleValidation.valid) {
      serviceRoleClient = createClient(urlValidation.url, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
    if (publicKeyValidation.valid) {
      publicClient = createClient(urlValidation.url, publicKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }
  }

  cachedState = {
    envFingerprint,
    urlValidation,
    serviceRoleConfigured,
    serviceRoleValidation,
    publicKeyConfigured,
    publicKeyValidation,
    serviceRoleClient,
    publicClient,
    serviceRoleRejectedUntil: 0,
    serviceRoleRejectionReason: null,
    publicKeyRejectedUntil: 0,
    publicKeyRejectionReason: null,
    loggedFallbackNotice: false,
  };

  if (
    urlValidation.valid &&
    !serviceRoleValidation.valid &&
    !cachedState.loggedFallbackNotice
  ) {
    cachedState.loggedFallbackNotice = true;
    if (publicClient) {
      console.warn(
        `[Actake Supabase] Service-role key unavailable (${serviceRoleValidation.reason || 'invalid'}). Falling back to public Supabase client mode.`
      );
    } else if (serviceRoleConfigured) {
      console.warn(
        `[Actake Supabase] Service-role key failed validation (${serviceRoleValidation.reason || 'invalid'}) and no public anon key is set. Using in-memory fallback.`
      );
    }
  }

  return cachedState;
}

export function resetServerSupabaseCache(): void {
  cachedState = null;
}

/**
 * Records a runtime API key rejection (e.g. "Unregistered API key") for the given mode
 * and immediately downgrades to the next available safe tier ('public' -> 'memory').
 */
export function markSupabaseKeyRejected(
  attemptedMode: 'service-role' | 'public',
  err: unknown
): SupabaseClientMode {
  const state = buildState();
  const rawMessage =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? err.message
        : typeof err === 'object' && err && 'message' in err
          ? String((err as { message?: unknown }).message || 'Unregistered API key')
          : 'Unregistered API key';

  const safeReason = /unregistered api key/i.test(rawMessage)
    ? 'Supabase rejected the API key as unregistered.'
    : /invalid api key/i.test(rawMessage)
      ? 'Supabase rejected the API key as invalid.'
      : 'Supabase rejected the API key during authentication.';

  const until = Date.now() + KEY_REJECTION_COOLDOWN_MS;
  if (attemptedMode === 'service-role') {
    const firstRejection = Date.now() >= state.serviceRoleRejectedUntil;
    state.serviceRoleRejectedUntil = until;
    state.serviceRoleRejectionReason = safeReason;
    if (firstRejection) {
      const nextMode = getServerSupabaseClient().mode;
      console.warn(
        `[Actake Supabase] ${safeReason} Gracefully switching server to ${nextMode} mode.`
      );
    }
  } else {
    const firstRejection = Date.now() >= state.publicKeyRejectedUntil;
    state.publicKeyRejectedUntil = until;
    state.publicKeyRejectionReason = safeReason;
    if (firstRejection) {
      console.warn(
        `[Actake Supabase] Public anon key rejected (${safeReason}). Gracefully switching server to memory mode.`
      );
    }
  }

  return getServerSupabaseClient().mode;
}

/**
 * Resolves the highest-privilege valid Supabase client currently available on the server:
 * 1. 'service-role' (if SUPABASE_SERVICE_ROLE_KEY passes validation and has not been rejected)
 * 2. 'public' (graceful fallback using SUPABASE_ANON_KEY / VITE_SUPABASE_ANON_KEY)
 * 3. 'memory' (safe local fallback when no valid Supabase key is reachable)
 */
export function getServerSupabaseClient(): ServerSupabaseClientResolution {
  const state = buildState();
  const now = Date.now();

  if (!state.urlValidation.valid) {
    return {
      client: null,
      mode: 'memory',
      reason: state.urlValidation.reason || 'SUPABASE_URL is not configured.',
    };
  }

  const serviceRoleRejected = now < state.serviceRoleRejectedUntil;
  if (state.serviceRoleClient && !serviceRoleRejected) {
    return {
      client: state.serviceRoleClient,
      mode: 'service-role',
      reason: 'Connected with validated service-role key.',
    };
  }

  const publicKeyRejected = now < state.publicKeyRejectedUntil;
  if (state.publicClient && !publicKeyRejected) {
    const serviceIssue = serviceRoleRejected
      ? state.serviceRoleRejectionReason || 'Service-role key was rejected by Supabase.'
      : state.serviceRoleValidation.reason || 'Service-role key is not configured.';
    return {
      client: state.publicClient,
      mode: 'public',
      reason: `${serviceIssue} Operating in public Supabase client fallback mode.`,
    };
  }

  const reasons: string[] = [];
  if (serviceRoleRejected && state.serviceRoleRejectionReason) {
    reasons.push(state.serviceRoleRejectionReason);
  } else if (state.serviceRoleValidation.reason) {
    reasons.push(state.serviceRoleValidation.reason);
  }
  if (publicKeyRejected && state.publicKeyRejectionReason) {
    reasons.push(`Public fallback: ${state.publicKeyRejectionReason}`);
  } else if (!state.publicKeyConfigured) {
    reasons.push(
      'Set SUPABASE_ANON_KEY (or VITE_SUPABASE_ANON_KEY) to enable public Supabase fallback mode.'
    );
  } else if (state.publicKeyValidation.reason) {
    reasons.push(`Public fallback: ${state.publicKeyValidation.reason}`);
  }

  return {
    client: null,
    mode: 'memory',
    reason: reasons.join(' '),
  };
}

/**
 * Runs a Supabase query with automatic graceful downgrade on API key errors:
 * if 'service-role' fails with "Unregistered API key", downgrades and retries once
 * with the 'public' Supabase client if configured; otherwise returns null so the
 * caller uses its in-memory fallback without throwing.
 */
export async function executeWithSupabaseFallback<T>(
  operation: (
    client: SupabaseClient,
    mode: 'service-role' | 'public'
  ) => Promise<{ data: T | null; error: { code?: string; message?: string; status?: number } | null }>,
  onNonAuthError?: (
    err: { code?: string; message?: string; status?: number },
    mode: 'service-role' | 'public'
  ) => void
): Promise<{ data: T; mode: 'service-role' | 'public' } | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const resolved = getServerSupabaseClient();
    if (!resolved.client || resolved.mode === 'memory') {
      return null;
    }
    try {
      const { data, error } = await operation(resolved.client, resolved.mode);
      if (error) {
        if (isSupabaseAuthKeyError(error)) {
          const nextMode = markSupabaseKeyRejected(resolved.mode, error);
          if (nextMode === 'public' && resolved.mode === 'service-role') {
            continue; // Retry once immediately on the public Supabase client
          }
          return null;
        }
        onNonAuthError?.(error, resolved.mode);
        return null;
      }
      if (data === null) {
        return null;
      }
      return { data, mode: resolved.mode };
    } catch (err) {
      if (isSupabaseAuthKeyError(err)) {
        const nextMode = markSupabaseKeyRejected(resolved.mode, err);
        if (nextMode === 'public' && resolved.mode === 'service-role') {
          continue;
        }
        return null;
      }
      const msg = err instanceof Error ? err.message : 'Unexpected Supabase client error';
      onNonAuthError?.({ message: msg }, resolved.mode);
      return null;
    }
  }
  return null;
}

export function getSupabaseModeSummary(): SupabaseModeSummary {
  const state = buildState();
  const resolved = getServerSupabaseClient();
  const now = Date.now();
  const serviceRoleRejected = now < state.serviceRoleRejectedUntil;
  const publicKeyRejected = now < state.publicKeyRejectedUntil;

  return {
    configured:
      state.urlValidation.valid &&
      (state.serviceRoleConfigured || state.publicKeyConfigured),
    urlValid: state.urlValidation.valid,
    serviceRoleKeyConfigured: state.serviceRoleConfigured,
    serviceRoleKeyValid: state.serviceRoleValidation.valid && !serviceRoleRejected,
    serviceRoleReason: serviceRoleRejected
      ? state.serviceRoleRejectionReason || undefined
      : state.serviceRoleValidation.reason,
    publicKeyConfigured: state.publicKeyConfigured,
    publicKeyValid: state.publicKeyValidation.valid && !publicKeyRejected,
    publicKeyReason: publicKeyRejected
      ? state.publicKeyRejectionReason || undefined
      : state.publicKeyValidation.reason,
    activeMode: resolved.mode,
    reason: resolved.reason,
  };
}
