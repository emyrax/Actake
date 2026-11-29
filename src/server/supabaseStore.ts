import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import {
  getServerSupabaseClient,
  getSupabaseModeSummary,
  isSupabaseAuthKeyError,
  markSupabaseKeyRejected,
  type SupabaseClientMode,
} from './supabaseClient.ts';
import { loadDiskSection, saveDiskSection } from './sharedDiskPersistence.ts';

export type PoolTokenSymbol = 'USDC' | 'SKR';

export interface StoredPool {
  id: string;
  poolPubkey: string;
  poolNumericId: number;
  creatorPubkey: string;
  title: string;
  categoryId: string;
  environmentHint: string;
  tokenSymbol: PoolTokenSymbol;
  mint: string;
  poolType: 0 | 1 | 2; // 0 = Solo Alarm, 1 = Friend Squad, 2 = GPS Geo-Hunt
  stakeAmount: number;
  totalDays: number;
  alarmHour: number;
  alarmMinute: number;
  dailyWindowDurationSec: number;
  targetLat: number | null;
  targetLng: number | null;
  radiusMeters: number;
  totalStaked: number;
  participantCount: number;
  totalSuccessfulCheckins: number;
  slashedPotAvailable: number;
  isSettled: boolean;
  createdAt: string;
}

export interface StoredParticipant {
  id: string;
  poolId: string;
  userPubkey: string;
  displayName: string;
  stakedAmount: number;
  checkinsCompleted: number;
  checkinBitmap: number;
  streakDays: number;
  isSlashed: boolean;
  hasClaimed: boolean;
  joinedTxSignature: string;
  joinedAt: string;
}

export interface StoredCheckin {
  id: string;
  poolId: string;
  poolTitle?: string;
  tokenSymbol?: PoolTokenSymbol;
  userPubkey: string;
  memberName: string;
  initials: string;
  dayIndex: number;
  missionType: string;
  targetPrompt: string;
  verified: boolean;
  confidence: number;
  reason: string;
  proofHash: string;
  oracleSignature: string;
  txSignature: string;
  status: 'verified' | 'missed';
  slashedAmount?: number;
  likes: number;
  fires: number;
  streak: number;
  createdAt: string;
}

export interface GlobalActivitySummary {
  storageMode: 'supabase' | 'memory';
  totalUsdcStaked: number;
  totalSkrStaked: number;
  activePoolsCount: number;
  slashedDistributedUsd: number;
  totalVerifiedCheckins: number;
  recentCheckins: StoredCheckin[];
}

export type TreasuryEntryType = 'protocol_fee' | 'solo_slash' | 'zero_winner_slash';

export interface StoredTreasuryLedgerEntry {
  id: string;
  poolId: string;
  poolTitle: string;
  userPubkey: string;
  entryType: TreasuryEntryType;
  tokenSymbol: PoolTokenSymbol;
  amount: number;
  escrowWallet: string;
  treasuryWallet: string;
  status: 'accrued' | 'swept';
  txSignature: string;
  oracleSignature: string;
  createdAt: string;
}

export interface TreasuryConfigInput {
  escrowWallet: string | null;
  treasuryWallet: string | null;
  escrowConfigured: boolean;
  treasuryConfigured: boolean;
  pollarSafeForRealDeposits: boolean;
  usdcProtocolFeePct: number;
  skrProtocolFeePct: number;
  soloSlashRouting: '50_owner_50_treasury';
}

const USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const SKR_MINT = 'SKR1111111111111111111111111111111111111111';

let supabaseSchemaMissingUntil = 0;
let loggedSchemaNotice = false;
let lastUsedClientMode: 'service-role' | 'public' = 'service-role';

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table|schema cache|does not exist/i.test(msg)
  );
}

function handleSupabaseQueryError(
  context: string,
  err: { code?: string; message?: string; status?: number } | null | undefined,
  attemptedMode: 'service-role' | 'public' = lastUsedClientMode
): void {
  if (isSupabaseAuthKeyError(err)) {
    markSupabaseKeyRejected(attemptedMode, err);
    return;
  }
  if (isMissingSchemaError(err)) {
    // Back off Supabase table queries for 30s so the app runs cleanly on memory fallback
    // until the user executes supabase/schema.sql in their Supabase SQL Editor.
    supabaseSchemaMissingUntil = Date.now() + 30_000;
    if (!loggedSchemaNotice) {
      loggedSchemaNotice = true;
      console.info(
        'Actake Supabase connected — run supabase/schema.sql in your Supabase SQL Editor to enable PostgreSQL persistence (using memory fallback in the meantime).'
      );
    }
    return;
  }
  console.warn(`Supabase ${context} fallback:`, err?.message || 'unknown error');
}

function getSupabase(options?: { bypassSchemaBackoff?: boolean }): SupabaseClient | null {
  const resolved = getServerSupabaseClient();
  if (!resolved.client || resolved.mode === 'memory') return null;
  if (!options?.bypassSchemaBackoff && Date.now() < supabaseSchemaMissingUntil) {
    return null;
  }
  lastUsedClientMode = resolved.mode;
  return resolved.client;
}

export function getSupabaseClientMode(): SupabaseClientMode {
  return getServerSupabaseClient().mode;
}

export function isSupabaseActive(): boolean {
  return getSupabase() !== null;
}

// Shared server-side fallback store backed by `.actake-data/pools.json`
// so real user-created pools, participants, and check-ins persist across restarts
// even before supabase/schema.sql tables are created (zero fake demo pools).
const memoryPools = new Map<string, StoredPool>();
const memoryParticipants = new Map<string, StoredParticipant[]>();
const memoryCheckins: StoredCheckin[] = [];
const memoryTreasuryLedger: StoredTreasuryLedgerEntry[] = [];

interface DiskPoolsSnapshot {
  pools: StoredPool[];
  participants: Record<string, StoredParticipant[]>;
  checkins: StoredCheckin[];
  treasuryLedger: StoredTreasuryLedgerEntry[];
}

const LEGACY_DEMO_POOL_IDS = new Set<string>([
  'squad-7am-club',
  'squad-skr-builders',
  'hunt-stadium-run',
]);

let diskPoolsHydrated = false;

function persistPoolsToDisk(): void {
  const participantsRecord: Record<string, StoredParticipant[]> = {};
  for (const [poolId, list] of memoryParticipants.entries()) {
    participantsRecord[poolId] = list;
  }
  saveDiskSection<DiskPoolsSnapshot>('pools', {
    pools: Array.from(memoryPools.values()),
    participants: participantsRecord,
    checkins: memoryCheckins.slice(0, 200),
    treasuryLedger: memoryTreasuryLedger.slice(0, 200),
  });
}

function seedMemoryStore(): void {
  if (diskPoolsHydrated) return;
  diskPoolsHydrated = true;

  const saved = loadDiskSection<DiskPoolsSnapshot | null>('pools', null);
  if (!saved) return;

  if (Array.isArray(saved.pools)) {
    for (const p of saved.pools) {
      if (p?.id && !LEGACY_DEMO_POOL_IDS.has(p.id)) {
        memoryPools.set(p.id, p);
      }
    }
  }
  if (saved.participants && typeof saved.participants === 'object') {
    for (const [poolId, list] of Object.entries(saved.participants)) {
      if (!LEGACY_DEMO_POOL_IDS.has(poolId) && Array.isArray(list)) {
        memoryParticipants.set(poolId, list);
      }
    }
  }
  if (Array.isArray(saved.checkins)) {
    for (const c of saved.checkins) {
      if (c?.id && !LEGACY_DEMO_POOL_IDS.has(c.poolId)) {
        memoryCheckins.push(c);
      }
    }
  }
  if (Array.isArray(saved.treasuryLedger)) {
    for (const entry of saved.treasuryLedger) {
      if (entry?.id) {
        memoryTreasuryLedger.push(entry);
      }
    }
  }
}

seedMemoryStore();

function mapPoolRow(row: Record<string, unknown>): StoredPool {
  return {
    id: String(row.id),
    poolPubkey: String(row.pool_pubkey),
    poolNumericId: Number(row.pool_numeric_id ?? 1),
    creatorPubkey: String(row.creator_pubkey),
    title: String(row.title),
    categoryId: String(row.category_id ?? 'morning_wakeup'),
    environmentHint: String(row.environment_hint ?? ''),
    tokenSymbol: row.token_symbol === 'SKR' ? 'SKR' : 'USDC',
    mint: String(row.mint ?? USDC_MINT),
    poolType: (Number(row.pool_type ?? 1) as 0 | 1 | 2),
    stakeAmount: Number(row.stake_amount ?? 10),
    totalDays: Number(row.total_days ?? 7),
    alarmHour: Number(row.alarm_hour ?? 7),
    alarmMinute: Number(row.alarm_minute ?? 0),
    dailyWindowDurationSec: Number(row.daily_window_duration_sec ?? 900),
    targetLat: row.target_lat !== null && row.target_lat !== undefined ? Number(row.target_lat) : null,
    targetLng: row.target_lng !== null && row.target_lng !== undefined ? Number(row.target_lng) : null,
    radiusMeters: Number(row.radius_meters ?? 150),
    totalStaked: Number(row.total_staked ?? 0),
    participantCount: Number(row.participant_count ?? 1),
    totalSuccessfulCheckins: Number(row.total_successful_checkins ?? 0),
    slashedPotAvailable: Number(row.slashed_pot_available ?? 0),
    isSettled: Boolean(row.is_settled),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapParticipantRow(row: Record<string, unknown>): StoredParticipant {
  return {
    id: String(row.id),
    poolId: String(row.pool_id),
    userPubkey: String(row.user_pubkey),
    displayName: String(row.display_name ?? 'Member'),
    stakedAmount: Number(row.staked_amount ?? 10),
    checkinsCompleted: Number(row.checkins_completed ?? 0),
    checkinBitmap: Number(row.checkin_bitmap ?? 0),
    streakDays: Number(row.streak_days ?? 1),
    isSlashed: Boolean(row.is_slashed),
    hasClaimed: Boolean(row.has_claimed),
    joinedTxSignature: String(row.joined_tx_signature ?? ''),
    joinedAt: String(row.joined_at ?? new Date().toISOString()),
  };
}

function mapCheckinRow(row: Record<string, unknown>): StoredCheckin {
  return {
    id: String(row.id),
    poolId: String(row.pool_id),
    userPubkey: String(row.user_pubkey),
    memberName: String(row.member_name ?? 'Member'),
    initials: String(row.initials ?? 'MB'),
    dayIndex: Number(row.day_index ?? 0),
    missionType: String(row.mission_type ?? 'ITEM_SNAP'),
    targetPrompt: String(row.target_prompt ?? ''),
    verified: Boolean(row.verified),
    confidence: Number(row.confidence ?? 0),
    reason: String(row.reason ?? ''),
    proofHash: String(row.proof_hash ?? ''),
    oracleSignature: String(row.oracle_signature ?? ''),
    txSignature: String(row.tx_signature ?? ''),
    status: row.status === 'missed' ? 'missed' : 'verified',
    slashedAmount:
      row.slashed_amount !== null && row.slashed_amount !== undefined
        ? Number(row.slashed_amount)
        : undefined,
    likes: Number(row.likes ?? 0),
    fires: Number(row.fires ?? 0),
    streak: Number(row.streak ?? 1),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export const STARTER_POOL_IDS = new Set<string>([
  'squad-7am-club',
  'squad-skr-builders',
  'hunt-stadium-run',
]);

export function isStarterPoolId(id: string): boolean {
  return STARTER_POOL_IDS.has(id);
}

function sortPoolsUserFirst(pools: StoredPool[]): StoredPool[] {
  return [...pools].sort((a, b) => {
    const aStarter = isStarterPoolId(a.id) ? 1 : 0;
    const bStarter = isStarterPoolId(b.id) ? 1 : 0;
    if (aStarter !== bStarter) return aStarter - bStarter;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export async function listPools(poolType?: number): Promise<StoredPool[]> {
  const sb = getSupabase();
  if (sb) {
    try {
      let query = sb.from('pools').select('*').order('created_at', { ascending: false }).limit(80);
      if (poolType === 0 || poolType === 1 || poolType === 2) {
        query = query.eq('pool_type', poolType);
      }
      const { data, error } = await query;
      if (!error && data) {
        const merged = new Map<string, StoredPool>();
        for (const row of data) {
          const mapped = mapPoolRow(row as Record<string, unknown>);
          merged.set(mapped.id, mapped);
        }
        // Blend in starter pools & any in-process memory pools not yet in Supabase
        for (const mem of memoryPools.values()) {
          if (
            (poolType === 0 || poolType === 1 || poolType === 2) &&
            mem.poolType !== poolType
          ) {
            continue;
          }
          if (!merged.has(mem.id)) {
            merged.set(mem.id, mem);
          }
        }
        return sortPoolsUserFirst(Array.from(merged.values()));
      }
      handleSupabaseQueryError('listPools', error);
    } catch (err) {
      console.warn('Supabase listPools exception:', err instanceof Error ? err.message : err);
    }
  }

  const all = sortPoolsUserFirst(Array.from(memoryPools.values()));
  if (poolType === 0 || poolType === 1 || poolType === 2) {
    return all.filter((p) => p.poolType === poolType);
  }
  return all;
}

export async function getPoolById(poolId: string): Promise<StoredPool | null> {
  const sb = getSupabase();
  if (sb) {
    try {
      const { data, error } = await sb.from('pools').select('*').eq('id', poolId).maybeSingle();
      if (!error && data) {
        return mapPoolRow(data as Record<string, unknown>);
      }
      if (error) handleSupabaseQueryError('getPoolById', error);
    } catch (err) {
      console.warn('Supabase getPoolById exception:', err instanceof Error ? err.message : err);
    }
  }

  return memoryPools.get(poolId) || null;
}

export async function createPoolRecord(input: {
  id?: string;
  poolPubkey: string;
  creatorPubkey: string;
  creatorName?: string;
  title: string;
  categoryId?: string;
  environmentHint?: string;
  tokenSymbol: PoolTokenSymbol;
  poolType: 0 | 1 | 2;
  stakeAmount: number;
  totalDays?: number;
  alarmHour: number;
  alarmMinute: number;
  targetLat?: number | null;
  targetLng?: number | null;
  radiusMeters?: number;
  joinedTxSignature: string;
}): Promise<StoredPool> {
  const slug = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 28);
  const id = input.id || `${slug || 'pool'}-${Date.now().toString(36)}`;
  const numericId = Math.floor(Date.now() % 1_000_000_000);
  const mint = input.tokenSymbol === 'SKR' ? SKR_MINT : USDC_MINT;
  const nowIso = new Date().toISOString();

  const pool: StoredPool = {
    id,
    poolPubkey: input.poolPubkey,
    poolNumericId: numericId,
    creatorPubkey: input.creatorPubkey,
    title: input.title,
    categoryId: input.categoryId || 'morning_wakeup',
    environmentHint:
      input.environmentHint || 'Everyday household object in natural room lighting',
    tokenSymbol: input.tokenSymbol,
    mint,
    poolType: input.poolType,
    stakeAmount: input.stakeAmount,
    totalDays: input.totalDays ?? 7,
    alarmHour: input.alarmHour,
    alarmMinute: input.alarmMinute,
    dailyWindowDurationSec: 900,
    targetLat: input.targetLat ?? null,
    targetLng: input.targetLng ?? null,
    radiusMeters: input.radiusMeters ?? 150,
    totalStaked: input.stakeAmount,
    participantCount: 1,
    totalSuccessfulCheckins: 0,
    slashedPotAvailable: 0,
    isSettled: false,
    createdAt: nowIso,
  };

  const displayName =
    input.creatorName?.trim() || `${input.creatorPubkey.slice(0, 4)}...${input.creatorPubkey.slice(-4)}`;

  const initialParticipant: StoredParticipant = {
    id: crypto.randomUUID(),
    poolId: pool.id,
    userPubkey: input.creatorPubkey,
    displayName,
    stakedAmount: pool.stakeAmount,
    checkinsCompleted: 0,
    checkinBitmap: 0,
    streakDays: 1,
    isSlashed: false,
    hasClaimed: false,
    joinedTxSignature: input.joinedTxSignature,
    joinedAt: nowIso,
  };

  memoryPools.set(pool.id, pool);
  memoryParticipants.set(pool.id, [initialParticipant]);
  persistPoolsToDisk();

  const sb = getSupabase();
  if (sb) {
    try {
      const { error: poolErr } = await sb.from('pools').insert({
        id: pool.id,
        pool_pubkey: pool.poolPubkey,
        pool_numeric_id: pool.poolNumericId,
        creator_pubkey: pool.creatorPubkey,
        title: pool.title,
        category_id: pool.categoryId,
        environment_hint: pool.environmentHint,
        token_symbol: pool.tokenSymbol,
        mint: pool.mint,
        pool_type: pool.poolType,
        stake_amount: pool.stakeAmount,
        total_days: pool.totalDays,
        alarm_hour: pool.alarmHour,
        alarm_minute: pool.alarmMinute,
        daily_window_duration_sec: pool.dailyWindowDurationSec,
        target_lat: pool.targetLat,
        target_lng: pool.targetLng,
        radius_meters: pool.radiusMeters,
        total_staked: pool.totalStaked,
        participant_count: pool.participantCount,
        total_successful_checkins: 0,
        slashed_pot_available: 0,
        is_settled: false,
      });
      if (!poolErr) {
        await sb.from('participants').upsert(
          {
            pool_id: pool.id,
            user_pubkey: input.creatorPubkey,
            display_name: displayName,
            staked_amount: pool.stakeAmount,
            checkins_completed: 0,
            checkin_bitmap: 0,
            streak_days: 1,
            joined_tx_signature: input.joinedTxSignature,
          },
          { onConflict: 'pool_id,user_pubkey' }
        );
        return pool;
      }
      handleSupabaseQueryError('createPoolRecord', poolErr);
    } catch (err) {
      console.warn('Supabase createPoolRecord exception:', err instanceof Error ? err.message : err);
    }
  }

  return pool;
}

export async function joinPoolRecord(
  poolId: string,
  input: {
    userPubkey: string;
    displayName?: string;
    joinedTxSignature: string;
  }
): Promise<{ pool: StoredPool; participant: StoredParticipant } | null> {
  const pool = await getPoolById(poolId);
  if (!pool) return null;

  const displayName =
    input.displayName?.trim() || `${input.userPubkey.slice(0, 4)}...${input.userPubkey.slice(-4)}`;
  const nowIso = new Date().toISOString();

  const sb = getSupabase();
  if (sb) {
    try {
      const { data: existing } = await sb
        .from('participants')
        .select('*')
        .eq('pool_id', poolId)
        .eq('user_pubkey', input.userPubkey)
        .maybeSingle();

      if (existing) {
        return {
          pool,
          participant: mapParticipantRow(existing as Record<string, unknown>),
        };
      }

      const { data: inserted, error: insertErr } = await sb
        .from('participants')
        .insert({
          pool_id: poolId,
          user_pubkey: input.userPubkey,
          display_name: displayName,
          staked_amount: pool.stakeAmount,
          checkins_completed: 0,
          checkin_bitmap: 0,
          streak_days: 1,
          joined_tx_signature: input.joinedTxSignature,
        })
        .select()
        .single();

      if (!insertErr && inserted) {
        const { count } = await sb
          .from('participants')
          .select('id', { count: 'exact', head: true })
          .eq('pool_id', poolId);
        const nextCount = typeof count === 'number' && count > 0 ? count : pool.participantCount + 1;
        const nextTotal = Number((nextCount * pool.stakeAmount).toFixed(2));
        await sb
          .from('pools')
          .update({ total_staked: nextTotal, participant_count: nextCount })
          .eq('id', poolId);
        const mappedParticipant = mapParticipantRow(inserted as Record<string, unknown>);
        const updatedPool = { ...pool, totalStaked: nextTotal, participantCount: nextCount };
        const memList = memoryParticipants.get(poolId) || [];
        if (!memList.some((p) => p.userPubkey === input.userPubkey)) {
          memList.unshift(mappedParticipant);
          memoryParticipants.set(poolId, memList);
        }
        memoryPools.set(poolId, updatedPool);
        persistPoolsToDisk();
        return {
          pool: updatedPool,
          participant: mappedParticipant,
        };
      }
      handleSupabaseQueryError('joinPoolRecord', insertErr);
    } catch (err) {
      console.warn('Supabase joinPoolRecord exception:', err instanceof Error ? err.message : err);
    }
  }

  const list = memoryParticipants.get(poolId) || [];
  const existingMem = list.find((p) => p.userPubkey === input.userPubkey);
  if (existingMem) {
    return { pool, participant: existingMem };
  }

  const participant: StoredParticipant = {
    id: crypto.randomUUID(),
    poolId,
    userPubkey: input.userPubkey,
    displayName,
    stakedAmount: pool.stakeAmount,
    checkinsCompleted: 0,
    checkinBitmap: 0,
    streakDays: 1,
    isSlashed: false,
    hasClaimed: false,
    joinedTxSignature: input.joinedTxSignature,
    joinedAt: nowIso,
  };
  list.unshift(participant);
  memoryParticipants.set(poolId, list);

  const nextCount = Math.max(list.length, pool.participantCount + 1);
  const updatedPool: StoredPool = {
    ...pool,
    totalStaked: Number((nextCount * pool.stakeAmount).toFixed(2)),
    participantCount: nextCount,
  };
  memoryPools.set(poolId, updatedPool);
  persistPoolsToDisk();

  return { pool: updatedPool, participant };
}

export async function getSquadFeedAndLeaderboard(poolId: string): Promise<{
  pool: StoredPool | null;
  participants: StoredParticipant[];
  checkins: StoredCheckin[];
}> {
  const pool = await getPoolById(poolId);
  if (!pool) {
    return { pool: null, participants: [], checkins: [] };
  }

  const sb = getSupabase();
  if (sb) {
    try {
      const [partRes, checkRes] = await Promise.all([
        sb
          .from('participants')
          .select('*')
          .eq('pool_id', poolId)
          .order('checkins_completed', { ascending: false }),
        sb
          .from('checkins')
          .select('*')
          .eq('pool_id', poolId)
          .order('created_at', { ascending: false })
          .limit(30),
      ]);
      if (!partRes.error && !checkRes.error) {
        return {
          pool,
          participants: (partRes.data || []).map((r) =>
            mapParticipantRow(r as Record<string, unknown>)
          ),
          checkins: (checkRes.data || []).map((r) => ({
            ...mapCheckinRow(r as Record<string, unknown>),
            poolTitle: pool.title,
            tokenSymbol: pool.tokenSymbol,
          })),
        };
      }
      if (partRes.error || checkRes.error) {
        handleSupabaseQueryError('getSquadFeedAndLeaderboard', partRes.error || checkRes.error);
      }
    } catch (err) {
      console.warn(
        'Supabase getSquadFeedAndLeaderboard exception:',
        err instanceof Error ? err.message : err
      );
    }
  }

  const participants = [...(memoryParticipants.get(poolId) || [])].sort((a, b) => {
    // Status-based leaderboard: active/verified members always rank ahead of slashed members
    if (a.isSlashed !== b.isSlashed) return a.isSlashed ? 1 : -1;
    if (b.checkinsCompleted !== a.checkinsCompleted) {
      return b.checkinsCompleted - a.checkinsCompleted;
    }
    if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
    return b.stakedAmount - a.stakedAmount;
  });
  const checkins = memoryCheckins
    .filter((c) => c.poolId === poolId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return { pool, participants, checkins };
}

export async function recordVerifiedCheckin(input: {
  poolId: string;
  userPubkey: string;
  memberName?: string;
  dayIndex: number;
  missionType: string;
  targetPrompt: string;
  confidence: number;
  reason: string;
  proofHash: string;
  oracleSignature: string;
  txSignature?: string;
}): Promise<StoredCheckin> {
  const cleanName =
    input.memberName?.trim() || `${input.userPubkey.slice(0, 4)}...${input.userPubkey.slice(-4)}`;
  const initials = cleanName
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'AC';

  const pool = await getPoolById(input.poolId);
  const nowIso = new Date().toISOString();

  const checkin: StoredCheckin = {
    id: crypto.randomUUID(),
    poolId: pool ? pool.id : input.poolId,
    poolTitle: pool?.title || 'Actake Pool',
    tokenSymbol: pool?.tokenSymbol || 'USDC',
    userPubkey: input.userPubkey,
    memberName: cleanName,
    initials,
    dayIndex: input.dayIndex,
    missionType: input.missionType,
    targetPrompt: input.targetPrompt,
    verified: true,
    confidence: input.confidence,
    reason: input.reason,
    proofHash: input.proofHash,
    oracleSignature: input.oracleSignature,
    txSignature: input.txSignature || '',
    status: 'verified',
    likes: 1,
    fires: 1,
    streak: 1,
    createdAt: nowIso,
  };

  const sb = getSupabase();
  if (sb && pool) {
    try {
      const { data, error } = await sb
        .from('checkins')
        .insert({
          pool_id: pool.id,
          user_pubkey: checkin.userPubkey,
          member_name: checkin.memberName,
          initials: checkin.initials,
          day_index: checkin.dayIndex,
          mission_type: checkin.missionType,
          target_prompt: checkin.targetPrompt,
          verified: true,
          confidence: checkin.confidence,
          reason: checkin.reason,
          proof_hash: checkin.proofHash,
          oracle_signature: checkin.oracleSignature,
          tx_signature: checkin.txSignature,
          status: 'verified',
          likes: 1,
          fires: 1,
          streak: 1,
        })
        .select()
        .single();

      if (!error && data) {
        await sb
          .from('pools')
          .update({ total_successful_checkins: pool.totalSuccessfulCheckins + 1 })
          .eq('id', pool.id);
        return {
          ...mapCheckinRow(data as Record<string, unknown>),
          poolTitle: pool.title,
          tokenSymbol: pool.tokenSymbol,
        };
      }
      handleSupabaseQueryError('recordVerifiedCheckin', error);
    } catch (err) {
      console.warn(
        'Supabase recordVerifiedCheckin exception:',
        err instanceof Error ? err.message : err
      );
    }
  }

  memoryCheckins.unshift(checkin);
  if (pool) {
    memoryPools.set(pool.id, {
      ...pool,
      totalSuccessfulCheckins: pool.totalSuccessfulCheckins + 1,
    });
  }
  persistPoolsToDisk();
  return checkin;
}

export async function reactToCheckin(
  checkinId: string,
  kind: 'like' | 'fire'
): Promise<{ likes: number; fires: number } | null> {
  const sb = getSupabase();
  if (sb) {
    try {
      const { data: row } = await sb
        .from('checkins')
        .select('likes, fires')
        .eq('id', checkinId)
        .maybeSingle();

      if (row) {
        const nextLikes = Number(row.likes ?? 0) + (kind === 'like' ? 1 : 0);
        const nextFires = Number(row.fires ?? 0) + (kind === 'fire' ? 1 : 0);
        await sb
          .from('checkins')
          .update({ likes: nextLikes, fires: nextFires })
          .eq('id', checkinId);
        return { likes: nextLikes, fires: nextFires };
      }
    } catch (err) {
      console.error('Supabase reactToCheckin exception:', err);
    }
  }

  const found = memoryCheckins.find((c) => c.id === checkinId);
  if (!found) return null;
  if (kind === 'like') found.likes += 1;
  else found.fires += 1;
  persistPoolsToDisk();
  return { likes: found.likes, fires: found.fires };
}

export async function getLiveGlobalActivity(): Promise<GlobalActivitySummary> {
  const pools = await listPools();
  let recentCheckins: StoredCheckin[] = [];
  let usedSupabase = false;

  const sb = getSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('checkins')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(12);
      if (!error && data) {
        usedSupabase = true;
        const poolMap = new Map(pools.map((p) => [p.id, p]));
        recentCheckins = data.map((r) => {
          const mapped = mapCheckinRow(r as Record<string, unknown>);
          const pool = poolMap.get(mapped.poolId);
          return {
            ...mapped,
            poolTitle: pool?.title || 'Actake Pool',
            tokenSymbol: pool?.tokenSymbol || 'USDC',
          };
        });
      } else if (error) {
        handleSupabaseQueryError('getLiveGlobalActivity', error);
      }
    } catch (err) {
      console.warn(
        'Supabase getLiveGlobalActivity exception:',
        err instanceof Error ? err.message : err
      );
    }
  }

  if (!usedSupabase) {
    recentCheckins = [...memoryCheckins]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 12);
  }

  const totalUsdcStaked = pools
    .filter((p) => p.tokenSymbol === 'USDC')
    .reduce((acc, p) => acc + p.totalStaked, 0);
  const totalSkrStaked = pools
    .filter((p) => p.tokenSymbol === 'SKR')
    .reduce((acc, p) => acc + p.totalStaked, 0);
  const slashedDistributedUsd = pools.reduce((acc, p) => acc + p.slashedPotAvailable, 0);
  const totalVerifiedCheckins = pools.reduce((acc, p) => acc + p.totalSuccessfulCheckins, 0);

  return {
    storageMode: usedSupabase ? 'supabase' : 'memory',
    totalUsdcStaked: Number(totalUsdcStaked.toFixed(2)),
    totalSkrStaked: Number(totalSkrStaked.toFixed(2)),
    activePoolsCount: pools.length,
    slashedDistributedUsd: Number(slashedDistributedUsd.toFixed(2)),
    totalVerifiedCheckins,
    recentCheckins,
  };
}

export interface StoredSettlement {
  id: string;
  poolId: string;
  userPubkey: string;
  tokenSymbol: PoolTokenSymbol;
  principalAmount: number;
  slashedBonus: number;
  protocolFee: number;
  totalPayout: number;
  txSignature: string;
  onchainConfirmed: boolean;
  oracleSignature: string;
  settledAt: string;
}

const memorySettlements: StoredSettlement[] = [];

export async function checkSupabaseHealth(): Promise<{
  configured: boolean;
  reachable: boolean;
  mode: 'postgresql' | 'public-fallback' | 'memory-fallback';
  clientMode: SupabaseClientMode;
  detail?: string;
}> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const resolved = getServerSupabaseClient();
    const summary = getSupabaseModeSummary();

    if (!resolved.client || resolved.mode === 'memory') {
      return {
        configured: summary.configured,
        reachable: false,
        mode: 'memory-fallback',
        clientMode: 'memory',
        detail: resolved.reason,
      };
    }

    lastUsedClientMode = resolved.mode;

    try {
      const { error } = await resolved.client.from('pools').select('id').limit(1);
      if (error) {
        if (isSupabaseAuthKeyError(error)) {
          const nextMode = markSupabaseKeyRejected(resolved.mode, error);
          if (nextMode === 'public' && resolved.mode === 'service-role') {
            continue; // Immediately verify the public Supabase client fallback
          }
          const updated = getServerSupabaseClient();
          return {
            configured: summary.configured,
            reachable: false,
            mode: 'memory-fallback',
            clientMode: updated.mode,
            detail: updated.reason,
          };
        }

        if (isMissingSchemaError(error)) {
          supabaseSchemaMissingUntil = Date.now() + 30_000;
          return {
            configured: true,
            reachable: false,
            mode: 'memory-fallback',
            clientMode: resolved.mode,
            detail:
              'Supabase is connected, but tables have not been created yet. Run supabase/schema.sql in your Supabase SQL Editor.',
          };
        }

        return {
          configured: true,
          reachable: false,
          mode: 'memory-fallback',
          clientMode: resolved.mode,
          detail: `Connected to Supabase (${resolved.mode}), but schema check returned: ${error.message}`,
        };
      }

      // Schema exists and key succeeded! Clear any backoff.
      supabaseSchemaMissingUntil = 0;
      if (resolved.mode === 'public') {
        return {
          configured: true,
          reachable: true,
          mode: 'public-fallback',
          clientMode: 'public',
          detail: resolved.reason,
        };
      }
      return {
        configured: true,
        reachable: true,
        mode: 'postgresql',
        clientMode: 'service-role',
      };
    } catch (err) {
      if (isSupabaseAuthKeyError(err)) {
        const nextMode = markSupabaseKeyRejected(resolved.mode, err);
        if (nextMode === 'public' && resolved.mode === 'service-role') {
          continue;
        }
        const updated = getServerSupabaseClient();
        return {
          configured: summary.configured,
          reachable: false,
          mode: 'memory-fallback',
          clientMode: updated.mode,
          detail: updated.reason,
        };
      }
      return {
        configured: summary.configured,
        reachable: false,
        mode: 'memory-fallback',
        clientMode: resolved.mode,
        detail: err instanceof Error ? err.message : 'Unable to reach Supabase host.',
      };
    }
  }

  const finalResolution = getServerSupabaseClient();
  return {
    configured: getSupabaseModeSummary().configured,
    reachable: false,
    mode: 'memory-fallback',
    clientMode: finalResolution.mode,
    detail: finalResolution.reason,
  };
}

export async function computePoolSettlementQuote(params: {
  poolId: string;
  userPubkey: string;
  fallbackPrincipal?: number;
  fallbackToken?: PoolTokenSymbol;
  totalDays?: number;
  dayIndex?: number;
}): Promise<{
  poolId: string;
  poolTitle: string;
  poolPubkey: string;
  tokenSymbol: PoolTokenSymbol;
  totalDays: number;
  dayIndex: number;
  principalAmount: number;
  grossSlashedShare: number;
  protocolFeePct: number;
  protocolFee: number;
  netSlashedBonus: number;
  totalPayout: number;
  winnersCount: number;
  slashedPotAvailable: number;
}> {
  const pool = await getPoolById(params.poolId);
  const tokenSymbol: PoolTokenSymbol = pool?.tokenSymbol || params.fallbackToken || 'USDC';
  const totalPrincipal = Number(
    (pool?.stakeAmount ?? params.fallbackPrincipal ?? 10).toFixed(2)
  );
  const effectiveTotalDays = Math.max(
    1,
    Math.min(365, Math.round(params.totalDays ?? pool?.totalDays ?? 1))
  );
  const effectiveDayIndex = Math.max(
    1,
    Math.min(effectiveTotalDays, Math.round(params.dayIndex ?? 1))
  );
  const baseDailyPrincipal = Math.floor((totalPrincipal / effectiveTotalDays) * 100) / 100;
  const finalDayPrincipal = Number(
    (totalPrincipal - baseDailyPrincipal * (effectiveTotalDays - 1)).toFixed(2)
  );
  const principalAmount =
    effectiveDayIndex >= effectiveTotalDays ? finalDayPrincipal : baseDailyPrincipal;

  const protocolFeePct = tokenSymbol === 'SKR' ? 0 : 1.5;

  let winnersCount = 1;
  let slashedPotAvailable = 0;

  if (pool) {
    const { participants } = await getSquadFeedAndLeaderboard(pool.id);
    const verifiedWinners = participants.filter((p) => !p.isSlashed && p.checkinsCompleted > 0).length;
    winnersCount = Math.max(1, verifiedWinners || Math.max(1, Math.round(pool.participantCount * 0.7)));
    slashedPotAvailable =
      pool.slashedPotAvailable > 0
        ? pool.slashedPotAvailable
        : Number((totalPrincipal * (tokenSymbol === 'SKR' ? 0.24 : 0.18) * winnersCount).toFixed(2));
  } else {
    slashedPotAvailable = Number(
      (totalPrincipal * (tokenSymbol === 'SKR' ? 0.24 : 0.18)).toFixed(2)
    );
  }

  const grossSlashedShare = Number(
    (slashedPotAvailable / winnersCount / effectiveTotalDays).toFixed(2)
  );
  const protocolFee = Number(
    (((principalAmount + grossSlashedShare) * protocolFeePct) / 100).toFixed(2)
  );
  const netSlashedBonus = Number(Math.max(0, grossSlashedShare).toFixed(2));
  const totalPayout = Number(
    Math.max(0, principalAmount + netSlashedBonus - protocolFee).toFixed(2)
  );

  return {
    poolId: pool?.id || params.poolId,
    poolTitle: pool?.title || 'Actake Commitment Pool',
    poolPubkey: pool?.poolPubkey || 'ACTKescrow111111111111111111111111111111111',
    tokenSymbol,
    totalDays: effectiveTotalDays,
    dayIndex: effectiveDayIndex,
    principalAmount,
    grossSlashedShare,
    protocolFeePct,
    protocolFee,
    netSlashedBonus,
    totalPayout,
    winnersCount,
    slashedPotAvailable: Number(slashedPotAvailable.toFixed(2)),
  };
}

export async function recordPoolSettlement(input: {
  poolId: string;
  userPubkey: string;
  tokenSymbol: PoolTokenSymbol;
  principalAmount: number;
  slashedBonus: number;
  protocolFee: number;
  totalPayout: number;
  txSignature: string;
  onchainConfirmed: boolean;
  oracleSignature: string;
  escrowWallet?: string | null;
  treasuryWallet?: string | null;
}): Promise<StoredSettlement> {
  const nowIso = new Date().toISOString();
  const record: StoredSettlement = {
    id: crypto.randomUUID(),
    poolId: input.poolId,
    userPubkey: input.userPubkey,
    tokenSymbol: input.tokenSymbol,
    principalAmount: input.principalAmount,
    slashedBonus: input.slashedBonus,
    protocolFee: input.protocolFee,
    totalPayout: input.totalPayout,
    txSignature: input.txSignature,
    onchainConfirmed: input.onchainConfirmed,
    oracleSignature: input.oracleSignature,
    settledAt: nowIso,
  };

  const pool = await getPoolById(input.poolId);
  const sb = getSupabase();
  if (sb) {
    try {
      if (pool) {
        const { error: settleErr } = await sb.from('settlements').insert({
          pool_id: pool.id,
          user_pubkey: input.userPubkey,
          token_symbol: input.tokenSymbol,
          principal_amount: input.principalAmount,
          slashed_bonus: input.slashedBonus,
          protocol_fee: input.protocolFee,
          total_payout: input.totalPayout,
          tx_signature: input.txSignature,
          onchain_confirmed: input.onchainConfirmed,
          oracle_signature: input.oracleSignature,
        });
        if (settleErr) {
          handleSupabaseQueryError('recordPoolSettlement', settleErr);
        } else {
          const { error: partErr } = await sb
            .from('participants')
            .update({ has_claimed: true })
            .eq('pool_id', pool.id)
            .eq('user_pubkey', input.userPubkey);
          if (partErr) {
            handleSupabaseQueryError('recordPoolSettlement.participant', partErr);
          }
        }
      }
    } catch (err) {
      handleSupabaseQueryError(
        'recordPoolSettlement',
        err instanceof Error ? { message: err.message } : { message: String(err) }
      );
    }
  }

  memorySettlements.unshift(record);
  const memParts = memoryParticipants.get(input.poolId);
  if (memParts) {
    const found = memParts.find((p) => p.userPubkey === input.userPubkey);
    if (found) found.hasClaimed = true;
  }

  if (input.protocolFee > 0) {
    await recordTreasuryLedgerEntry({
      poolId: input.poolId,
      poolTitle: pool?.title || 'Actake Commitment Pool',
      userPubkey: input.userPubkey,
      entryType: 'protocol_fee',
      tokenSymbol: input.tokenSymbol,
      amount: input.protocolFee,
      escrowWallet: input.escrowWallet || pool?.poolPubkey || '',
      treasuryWallet: input.treasuryWallet || '',
      status: input.onchainConfirmed && Boolean(input.treasuryWallet) ? 'swept' : 'accrued',
      txSignature: input.txSignature,
      oracleSignature: input.oracleSignature,
    });
  }

  return record;
}

function mapTreasuryLedgerRow(row: Record<string, unknown>): StoredTreasuryLedgerEntry {
  const rawType = String(row.entry_type || 'protocol_fee');
  const entryType: TreasuryEntryType =
    rawType === 'solo_slash' || rawType === 'zero_winner_slash' ? rawType : 'protocol_fee';
  return {
    id: String(row.id),
    poolId: String(row.pool_id),
    poolTitle: String(row.pool_title || 'Actake Commitment Pool'),
    userPubkey: String(row.user_pubkey),
    entryType,
    tokenSymbol: String(row.token_symbol) === 'SKR' ? 'SKR' : 'USDC',
    amount: Number(row.amount || 0),
    escrowWallet: String(row.escrow_wallet || ''),
    treasuryWallet: String(row.treasury_wallet || ''),
    status: String(row.status) === 'swept' ? 'swept' : 'accrued',
    txSignature: String(row.tx_signature || ''),
    oracleSignature: String(row.oracle_signature || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function recordTreasuryLedgerEntry(input: {
  poolId: string;
  poolTitle: string;
  userPubkey: string;
  entryType: TreasuryEntryType;
  tokenSymbol: PoolTokenSymbol;
  amount: number;
  escrowWallet: string;
  treasuryWallet: string;
  status: 'accrued' | 'swept';
  txSignature: string;
  oracleSignature: string;
}): Promise<{ entry: StoredTreasuryLedgerEntry; duplicate: boolean }> {
  const safeAmount = Number(Math.max(0, input.amount).toFixed(2));
  const existingMem = memoryTreasuryLedger.find(
    (e) =>
      e.poolId === input.poolId &&
      e.userPubkey === input.userPubkey &&
      e.entryType === input.entryType
  );
  if (existingMem) {
    return { entry: existingMem, duplicate: true };
  }

  const nowIso = new Date().toISOString();
  const fallbackRecord: StoredTreasuryLedgerEntry = {
    id: crypto.randomUUID(),
    poolId: input.poolId,
    poolTitle: input.poolTitle,
    userPubkey: input.userPubkey,
    entryType: input.entryType,
    tokenSymbol: input.tokenSymbol,
    amount: safeAmount,
    escrowWallet: input.escrowWallet,
    treasuryWallet: input.treasuryWallet,
    status: input.status,
    txSignature: input.txSignature,
    oracleSignature: input.oracleSignature,
    createdAt: nowIso,
  };

  const sb = getSupabase();
  if (sb && safeAmount > 0) {
    try {
      const { data: existingRow } = await sb
        .from('treasury_ledger')
        .select('*')
        .eq('pool_id', input.poolId)
        .eq('user_pubkey', input.userPubkey)
        .eq('entry_type', input.entryType)
        .maybeSingle();

      if (existingRow) {
        const mapped = mapTreasuryLedgerRow(existingRow as Record<string, unknown>);
        memoryTreasuryLedger.unshift(mapped);
        return { entry: mapped, duplicate: true };
      }

      const { data: inserted, error: insertErr } = await sb
        .from('treasury_ledger')
        .insert({
          pool_id: input.poolId,
          pool_title: input.poolTitle,
          user_pubkey: input.userPubkey,
          entry_type: input.entryType,
          token_symbol: input.tokenSymbol,
          amount: safeAmount,
          escrow_wallet: input.escrowWallet,
          treasury_wallet: input.treasuryWallet,
          status: input.status,
          tx_signature: input.txSignature,
          oracle_signature: input.oracleSignature,
        })
        .select()
        .single();

      if (!insertErr && inserted) {
        const mapped = mapTreasuryLedgerRow(inserted as Record<string, unknown>);
        memoryTreasuryLedger.unshift(mapped);
        return { entry: mapped, duplicate: false };
      }
      if (insertErr) {
        handleSupabaseQueryError('recordTreasuryLedgerEntry', insertErr);
      }
    } catch (err) {
      console.warn(
        'Supabase recordTreasuryLedgerEntry fallback:',
        err instanceof Error ? err.message : err
      );
    }
  }

  memoryTreasuryLedger.unshift(fallbackRecord);
  return { entry: fallbackRecord, duplicate: false };
}

/**
 * Records a missed personal (solo) commitment slash matching the Anchor smart contract:
 * - If totalDays === 1 ("Once"): 50% goes to Actake Fee Treasury and 50% returns to the owner.
 * - If totalDays > 1 (Multi-day recurring): ONLY that missed day's claimable daily ratio
 *   goes to Actake Fee Treasury, keeping all remaining days' principal safe in escrow.
 */
export async function recordPersonalSlash(input: {
  poolId: string;
  poolTitle?: string;
  userPubkey: string;
  stakeAmount: number;
  totalDays?: number;
  dayIndex?: number;
  tokenSymbol: PoolTokenSymbol;
  escrowWallet: string;
  treasuryWallet: string;
  txSignature: string;
  onchainConfirmed: boolean;
  oracleSignature: string;
}): Promise<{
  entry: StoredTreasuryLedgerEntry;
  alreadySlashed: boolean;
  treasuryAmount: number;
  ownerRefundAmount: number;
  totalDays: number;
  dayIndex: number;
  slashRule: 'once_50_50' | 'multi_day_daily_ratio';
}> {
  const pool = await getPoolById(input.poolId);
  const title = input.poolTitle?.trim() || pool?.title || 'Personal Accountability Stake';
  const fullStakeAmount = Number((pool?.stakeAmount ?? input.stakeAmount).toFixed(2));
  const totalDays = Math.max(
    1,
    Math.min(365, Math.round(input.totalDays ?? pool?.totalDays ?? 1))
  );
  const dayIndex = Math.max(1, Math.min(totalDays, Math.round(input.dayIndex ?? 1)));

  let treasuryAmount: number;
  let ownerRefundAmount: number;
  let slashRule: 'once_50_50' | 'multi_day_daily_ratio';

  if (totalDays === 1) {
    treasuryAmount = Number((fullStakeAmount * 0.5).toFixed(2));
    ownerRefundAmount = Number((fullStakeAmount - treasuryAmount).toFixed(2));
    slashRule = 'once_50_50';
  } else {
    const baseDaily = Math.floor((fullStakeAmount / totalDays) * 100) / 100;
    const isFinalDay = dayIndex === totalDays;
    treasuryAmount = isFinalDay
      ? Number((fullStakeAmount - baseDaily * (totalDays - 1)).toFixed(2))
      : Number(baseDaily.toFixed(2));
    ownerRefundAmount = 0;
    slashRule = 'multi_day_daily_ratio';
  }

  const tokenSymbol: PoolTokenSymbol = pool?.tokenSymbol || input.tokenSymbol;
  const ledgerPoolKey = totalDays > 1 ? `${input.poolId}:day:${dayIndex}` : input.poolId;

  const { entry, duplicate } = await recordTreasuryLedgerEntry({
    poolId: ledgerPoolKey,
    poolTitle: totalDays > 1 ? `${title} (Missed Day ${dayIndex}/${totalDays})` : title,
    userPubkey: input.userPubkey,
    entryType: 'solo_slash',
    tokenSymbol,
    amount: treasuryAmount,
    escrowWallet: input.escrowWallet || pool?.poolPubkey || '',
    treasuryWallet: input.treasuryWallet,
    status: input.onchainConfirmed && Boolean(input.treasuryWallet) ? 'swept' : 'accrued',
    txSignature: input.txSignature,
    oracleSignature: input.oracleSignature,
  });

  if (duplicate) {
    return {
      entry,
      alreadySlashed: true,
      treasuryAmount,
      ownerRefundAmount,
      totalDays,
      dayIndex,
      slashRule,
    };
  }

  const sb = getSupabase();
  if (sb && pool) {
    try {
      await sb
        .from('participants')
        .update({ is_slashed: totalDays === 1, streak_days: 0 })
        .eq('pool_id', pool.id)
        .eq('user_pubkey', input.userPubkey);
      await sb
        .from('pools')
        .update({
          slashed_pot_available: Number((pool.slashedPotAvailable + treasuryAmount).toFixed(2)),
          is_settled: pool.poolType === 0 && totalDays === 1 ? true : pool.isSettled,
        })
        .eq('id', pool.id);
    } catch (err) {
      console.warn('Supabase recordPersonalSlash note:', err instanceof Error ? err.message : err);
    }
  }

  const memParts = memoryParticipants.get(input.poolId);
  if (memParts) {
    const found = memParts.find((p) => p.userPubkey === input.userPubkey);
    if (found) {
      if (totalDays === 1) found.isSlashed = true;
      found.streakDays = 0;
    }
  }
  const memPool = memoryPools.get(input.poolId);
  if (memPool) {
    memPool.slashedPotAvailable = Number((memPool.slashedPotAvailable + treasuryAmount).toFixed(2));
    if (memPool.poolType === 0 && totalDays === 1) memPool.isSettled = true;
  }
  persistPoolsToDisk();

  return {
    entry,
    alreadySlashed: false,
    treasuryAmount,
    ownerRefundAmount,
    totalDays,
    dayIndex,
    slashRule,
  };
}

export async function getTreasurySummary(config: TreasuryConfigInput): Promise<{
  storageMode: 'supabase' | 'memory';
  config: TreasuryConfigInput;
  totals: {
    activeEscrowUsdc: number;
    activeEscrowSkr: number;
    protocolFeesUsdc: number;
    protocolFeesSkr: number;
    soloSlashedUsdc: number;
    soloSlashedSkr: number;
    totalTreasuryUsdc: number;
    totalTreasurySkr: number;
  };
  recentEntries: StoredTreasuryLedgerEntry[];
}> {
  seedMemoryStore();
  const pools = await listPools();

  let entries: StoredTreasuryLedgerEntry[] = memoryTreasuryLedger.slice(0, 25);
  let storageMode: 'supabase' | 'memory' = 'memory';

  const sb = getSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('treasury_ledger')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && data) {
        storageMode = 'supabase';
        entries = data.map((row) => mapTreasuryLedgerRow(row as Record<string, unknown>));
      } else if (error) {
        handleSupabaseQueryError('getTreasurySummary', error);
      }
    } catch (err) {
      console.warn('Supabase getTreasurySummary fallback:', err instanceof Error ? err.message : err);
    }
  }

  const activeEscrowUsdc = Number(
    pools
      .filter((p) => !p.isSettled && p.tokenSymbol === 'USDC')
      .reduce((acc, p) => acc + p.totalStaked, 0)
      .toFixed(2)
  );
  const activeEscrowSkr = Number(
    pools
      .filter((p) => !p.isSettled && p.tokenSymbol === 'SKR')
      .reduce((acc, p) => acc + p.totalStaked, 0)
      .toFixed(2)
  );

  let protocolFeesUsdc = 0;
  let protocolFeesSkr = 0;
  let soloSlashedUsdc = 0;
  let soloSlashedSkr = 0;

  for (const e of entries) {
    if (e.entryType === 'protocol_fee') {
      if (e.tokenSymbol === 'USDC') protocolFeesUsdc += e.amount;
      else protocolFeesSkr += e.amount;
    } else {
      if (e.tokenSymbol === 'USDC') soloSlashedUsdc += e.amount;
      else soloSlashedSkr += e.amount;
    }
  }

  return {
    storageMode,
    config,
    totals: {
      activeEscrowUsdc,
      activeEscrowSkr,
      protocolFeesUsdc: Number(protocolFeesUsdc.toFixed(2)),
      protocolFeesSkr: Number(protocolFeesSkr.toFixed(2)),
      soloSlashedUsdc: Number(soloSlashedUsdc.toFixed(2)),
      soloSlashedSkr: Number(soloSlashedSkr.toFixed(2)),
      totalTreasuryUsdc: Number((protocolFeesUsdc + soloSlashedUsdc).toFixed(2)),
      totalTreasurySkr: Number((protocolFeesSkr + soloSlashedSkr).toFixed(2)),
    },
    recentEntries: entries.slice(0, 15),
  };
}

export async function getAllContestantPoolRecords(): Promise<{
  storageMode: 'supabase' | 'memory';
  pools: StoredPool[];
  participants: StoredParticipant[];
  checkins: StoredCheckin[];
  settlements: StoredSettlement[];
}> {
  const pools = await listPools();
  const poolMap = new Map(pools.map((p) => [p.id, p]));
  const sb = getSupabase();

  if (sb) {
    try {
      const [partRes, checkRes, settleRes] = await Promise.all([
        sb.from('participants').select('*').limit(1000),
        sb.from('checkins').select('*').order('created_at', { ascending: false }).limit(500),
        sb.from('settlements').select('*').order('settled_at', { ascending: false }).limit(500),
      ]);

      if (!partRes.error && !checkRes.error) {
        const participants = (partRes.data || []).map((r) =>
          mapParticipantRow(r as Record<string, unknown>)
        );
        const checkins = (checkRes.data || []).map((r) => {
          const mapped = mapCheckinRow(r as Record<string, unknown>);
          const pool = poolMap.get(mapped.poolId);
          return {
            ...mapped,
            poolTitle: pool?.title || 'Actake Pool',
            tokenSymbol: pool?.tokenSymbol || 'USDC',
          };
        });
        const settlements: StoredSettlement[] = !settleRes.error && Array.isArray(settleRes.data)
          ? settleRes.data.map((r) => {
              const row = r as Record<string, unknown>;
              return {
                id: String(row.id ?? ''),
                poolId: String(row.pool_id ?? ''),
                userPubkey: String(row.user_pubkey ?? ''),
                tokenSymbol: (row.token_symbol === 'SKR' ? 'SKR' : 'USDC') as PoolTokenSymbol,
                principalAmount: Number(row.principal_amount ?? 0),
                slashedBonus: Number(row.slashed_bonus ?? 0),
                protocolFee: Number(row.protocol_fee ?? 0),
                totalPayout: Number(row.total_payout ?? 0),
                txSignature: String(row.tx_signature ?? ''),
                onchainConfirmed: Boolean(row.onchain_confirmed),
                oracleSignature: String(row.oracle_signature ?? ''),
                settledAt: String(row.settled_at ?? new Date().toISOString()),
              };
            })
          : [];
        return {
          storageMode: 'supabase',
          pools,
          participants,
          checkins,
          settlements,
        };
      }
      if (partRes.error || checkRes.error) {
        handleSupabaseQueryError('getAllContestantPoolRecords', partRes.error || checkRes.error);
      }
    } catch (err) {
      handleSupabaseQueryError(
        'getAllContestantPoolRecords',
        err instanceof Error ? { message: err.message } : { message: String(err) }
      );
    }
  }

  const allMemoryParticipants: StoredParticipant[] = [];
  for (const list of memoryParticipants.values()) {
    allMemoryParticipants.push(...list);
  }
  return {
    storageMode: 'memory',
    pools,
    participants: allMemoryParticipants,
    checkins: [...memoryCheckins].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    ),
    settlements: [...memorySettlements].sort(
      (a, b) => Date.parse(b.settledAt) - Date.parse(a.settledAt)
    ),
  };
}

export async function listPoolsForMember(memberPubkey: string): Promise<StoredPool[]> {
  const cleanPubkey = memberPubkey.trim();
  if (!cleanPubkey) return [];

  const allPools = (await listPools()).filter((p) => !isStarterPoolId(p.id));
  const poolById = new Map(allPools.map((p) => [p.id, p]));
  const matchedPoolIds = new Set<string>();

  for (const pool of allPools) {
    if (pool.creatorPubkey === cleanPubkey) {
      matchedPoolIds.add(pool.id);
    }
  }

  const sb = getSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('participants')
        .select('pool_id, is_slashed')
        .eq('user_pubkey', cleanPubkey)
        .limit(200);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const rec = row as Record<string, unknown>;
          const pid = String(rec.pool_id ?? '');
          const slashed = Boolean(rec.is_slashed);
          if (pid && !slashed && poolById.has(pid)) {
            matchedPoolIds.add(pid);
          }
        }
      } else if (error) {
        handleSupabaseQueryError('listPoolsForMember', error);
      }
    } catch (err) {
      handleSupabaseQueryError(
        'listPoolsForMember',
        err instanceof Error ? { message: err.message } : { message: String(err) }
      );
    }
  }

  for (const [poolId, list] of memoryParticipants.entries()) {
    if (
      poolById.has(poolId) &&
      list.some((p) => p.userPubkey === cleanPubkey && !p.isSlashed)
    ) {
      matchedPoolIds.add(poolId);
    }
  }

  return Array.from(matchedPoolIds)
    .map((id) => poolById.get(id))
    .filter((p): p is StoredPool => Boolean(p));
}

export async function findPoolByJoinTx(
  joinedTxSignature: string,
  creatorPubkey?: string
): Promise<StoredPool | null> {
  const cleanSig = joinedTxSignature.trim();
  const cleanCreator = (creatorPubkey || '').trim();
  if (!cleanSig) return null;

  for (const [poolId, participants] of memoryParticipants.entries()) {
    const matched = participants.some(
      (p) =>
        p.joinedTxSignature === cleanSig &&
        (!cleanCreator || p.userPubkey === cleanCreator)
    );
    if (matched) {
      const pool = memoryPools.get(poolId);
      if (pool && (!cleanCreator || pool.creatorPubkey === cleanCreator)) {
        return pool;
      }
    }
  }

  const sb = getSupabase();
  if (sb) {
    try {
      let query = sb
        .from('participants')
        .select('pool_id, user_pubkey')
        .eq('joined_tx_signature', cleanSig)
        .limit(1);
      if (cleanCreator) {
        query = query.eq('user_pubkey', cleanCreator);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        const pid = String((data[0] as Record<string, unknown>).pool_id ?? '');
        if (pid) {
          const pool = await getPoolById(pid);
          if (pool && (!cleanCreator || pool.creatorPubkey === cleanCreator)) {
            return pool;
          }
        }
      } else if (error) {
        handleSupabaseQueryError('findPoolByJoinTx', error);
      }
    } catch (err) {
      handleSupabaseQueryError(
        'findPoolByJoinTx',
        err instanceof Error ? { message: err.message } : { message: String(err) }
      );
    }
  }

  return null;
}

export async function getParticipantWalletsByPoolIds(
  pools: StoredPool[]
): Promise<Map<string, string[]>> {
  const walletSets = new Map<string, Set<string>>();
  const poolIds: string[] = [];

  for (const pool of pools) {
    poolIds.push(pool.id);
    const set = new Set<string>();
    if (pool.creatorPubkey?.trim()) {
      set.add(pool.creatorPubkey.trim());
    }
    const memList = memoryParticipants.get(pool.id) || [];
    for (const part of memList) {
      if (part.userPubkey?.trim()) {
        set.add(part.userPubkey.trim());
      }
    }
    walletSets.set(pool.id, set);
  }

  if (poolIds.length > 0) {
    const sb = getSupabase();
    if (sb) {
      try {
        const { data, error } = await sb
          .from('participants')
          .select('pool_id, user_pubkey')
          .in('pool_id', poolIds)
          .limit(500);
        if (!error && Array.isArray(data)) {
          for (const row of data) {
            const rec = row as Record<string, unknown>;
            const pid = String(rec.pool_id ?? '');
            const pubkey = String(rec.user_pubkey ?? '').trim();
            if (pid && pubkey) {
              const set = walletSets.get(pid);
              if (set) set.add(pubkey);
            }
          }
        } else if (error) {
          handleSupabaseQueryError('getParticipantWalletsByPoolIds', error);
        }
      } catch (err) {
        handleSupabaseQueryError(
          'getParticipantWalletsByPoolIds',
          err instanceof Error ? { message: err.message } : { message: String(err) }
        );
      }
    }
  }

  const result = new Map<string, string[]>();
  for (const [poolId, set] of walletSets.entries()) {
    result.set(poolId, Array.from(set));
  }
  return result;
}



