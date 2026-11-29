import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import type {
  AccountabilityTrackCategory,
  CreateStepStakePoolInput,
  StepStakeCheckinReceipt,
  StepStakeDailyClaimReceipt,
  StepStakeParticipant,
  StepStakePayoutStatus,
  StepStakePool,
  StepStakeVisibility,
} from '../features/accountability-pools/types.ts';
import { calculateDailyPayoutBreakdown } from '../utils/stakePayouts.ts';
import {
  getServerSupabaseClient,
  isSupabaseAuthKeyError,
  markSupabaseKeyRejected,
} from './supabaseClient.ts';
import { loadDiskSection, saveDiskSection } from './sharedDiskPersistence.ts';

const USDC_DEVNET_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const SKR_DEVNET_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3';

export const STARTER_STEP_STAKE_IDS = new Set<string>([
  'step-stake-seeker-10k',
  'step-stake-iron-gym-45',
  'step-stake-deep-study-90',
]);

export function isStarterStepStakeId(id: string): boolean {
  return STARTER_STEP_STAKE_IDS.has(id);
}

const memoryStepStakePools = new Map<string, StepStakePool>();
let stepStakeSchemaMissingUntil = 0;

function isStepStakeMissingSchemaError(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table|schema cache|does not exist/i.test(msg)
  );
}

function getStepStakeSupabase(): {
  client: SupabaseClient | null;
  mode: 'service-role' | 'public' | 'memory';
} {
  if (Date.now() < stepStakeSchemaMissingUntil) {
    return { client: null, mode: 'memory' };
  }
  const resolved = getServerSupabaseClient();
  return { client: resolved.client, mode: resolved.mode };
}

function handleStepStakeSupabaseError(
  err: unknown,
  attemptedMode: 'service-role' | 'public'
): void {
  if (isSupabaseAuthKeyError(err)) {
    markSupabaseKeyRejected(attemptedMode, err);
    return;
  }
  if (isStepStakeMissingSchemaError(err as { code?: string; message?: string })) {
    stepStakeSchemaMissingUntil = Date.now() + 30_000;
  }
}

interface SupabaseStepStakeRow {
  id: string;
  pool_numeric_id: number | string;
  pool_pda: string;
  vault_pda: string;
  title: string;
  visibility: string;
  creator_pubkey: string;
  category: number;
  token_symbol: string;
  mint: string;
  stake_amount: number | string;
  daily_principal: number | string;
  target_metric: number;
  duration_days: number;
  start_timestamp_sec: number | string;
  skr_multiplier_bps: number;
  gym_location_name?: string | null;
  gym_lat?: number | null;
  gym_lng?: number | null;
  gym_radius_meters?: number | null;
  total_participants: number;
  active_participants: number;
  forfeited_vault_balance: number | string;
  create_tx_signature: string;
  onchain_mode: string;
  participants: StepStakeParticipant[] | null;
  checkins: StepStakeCheckinReceipt[] | null;
  created_at: string;
}

function mapRowToStepStakePool(row: SupabaseStepStakeRow): StepStakePool {
  const categoryNum = Number(row.category);
  const category: AccountabilityTrackCategory =
    categoryNum === 1 ? 1 : categoryNum === 2 ? 2 : 0;
  const visibility: StepStakeVisibility =
    row.visibility === 'community' ? 'community' : 'solo';
  const tokenSymbol = row.token_symbol === 'SKR' ? 'SKR' : 'USDC';
  const stakeAmount = Number(row.stake_amount ?? 10);
  const durationDays = Math.max(1, Number(row.duration_days ?? 7));
  const dailyPrincipal =
    Number(row.daily_principal) > 0
      ? Number(row.daily_principal)
      : calculateDailyPayoutBreakdown({
          totalStake: stakeAmount,
          totalDays: durationDays,
          token: tokenSymbol,
          visibility,
        }).baseDailyPrincipal;

  const participants = Array.isArray(row.participants) ? row.participants : [];
  const checkins = Array.isArray(row.checkins) ? row.checkins : [];

  return {
    id: String(row.id),
    poolNumericId: Number(row.pool_numeric_id ?? 1),
    poolPda: String(row.pool_pda ?? ''),
    vaultPda: String(row.vault_pda ?? ''),
    title: String(row.title ?? 'Track Pool'),
    visibility,
    creatorPubkey: String(row.creator_pubkey ?? ''),
    category,
    tokenSymbol,
    mint: String(row.mint ?? (tokenSymbol === 'SKR' ? SKR_DEVNET_MINT : USDC_DEVNET_MINT)),
    stakeAmount,
    dailyPrincipal,
    targetMetric: Math.max(1, Number(row.target_metric ?? 1)),
    durationDays,
    startTimestampSec: Number(row.start_timestamp_sec ?? Math.floor(Date.now() / 1000)),
    skrMultiplierBps: Number(row.skr_multiplier_bps ?? 10000),
    gymLocationName: row.gym_location_name ?? null,
    gymLat: typeof row.gym_lat === 'number' ? row.gym_lat : null,
    gymLng: typeof row.gym_lng === 'number' ? row.gym_lng : null,
    gymRadiusMeters: typeof row.gym_radius_meters === 'number' ? row.gym_radius_meters : undefined,
    totalParticipants: Number(row.total_participants ?? participants.length),
    activeParticipants: Number(row.active_participants ?? participants.length),
    forfeitedVaultBalance: Number(row.forfeited_vault_balance ?? 0),
    createTxSignature: String(row.create_tx_signature ?? ''),
    onchainMode: row.onchain_mode === 'anchor-cpi' ? 'anchor-cpi' : 'devnet-spl-memo',
    participants,
    checkins,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function serializeStepStakePoolRow(pool: StepStakePool): SupabaseStepStakeRow {
  return {
    id: pool.id,
    pool_numeric_id: pool.poolNumericId,
    pool_pda: pool.poolPda,
    vault_pda: pool.vaultPda,
    title: pool.title,
    visibility: pool.visibility,
    creator_pubkey: pool.creatorPubkey,
    category: pool.category,
    token_symbol: pool.tokenSymbol,
    mint: pool.mint,
    stake_amount: pool.stakeAmount,
    daily_principal: pool.dailyPrincipal,
    target_metric: pool.targetMetric,
    duration_days: pool.durationDays,
    start_timestamp_sec: pool.startTimestampSec,
    skr_multiplier_bps: pool.skrMultiplierBps,
    gym_location_name: pool.gymLocationName ?? null,
    gym_lat: pool.gymLat ?? null,
    gym_lng: pool.gymLng ?? null,
    gym_radius_meters: pool.gymRadiusMeters ?? null,
    total_participants: pool.totalParticipants,
    active_participants: pool.activeParticipants,
    forfeited_vault_balance: pool.forfeitedVaultBalance,
    create_tx_signature: pool.createTxSignature,
    onchain_mode: pool.onchainMode,
    participants: pool.participants,
    checkins: pool.checkins,
    created_at: pool.createdAt,
  };
}

let stepStakeDiskHydrated = false;

function persistStepStakeDiskSnapshot(): void {
  saveDiskSection<StepStakePool[]>('step-stake', Array.from(memoryStepStakePools.values()));
}

async function persistStepStakePool(pool: StepStakePool): Promise<'supabase' | 'memory'> {
  // Always keep participant counts strictly synchronized with unique validated participants
  pool.totalParticipants = pool.participants.length;
  pool.activeParticipants = pool.participants.filter((p) => !p.isEliminated).length;

  memoryStepStakePools.set(pool.id, pool);
  persistStepStakeDiskSnapshot();

  const { client: sb, mode } = getStepStakeSupabase();
  if (!sb || mode === 'memory') return 'memory';
  try {
    const { error } = await sb
      .from('step_stake_pools')
      .upsert(serializeStepStakePoolRow(pool), { onConflict: 'id' });
    if (error) {
      handleStepStakeSupabaseError(error, mode);
      return 'memory';
    }
    return 'supabase';
  } catch (err) {
    handleStepStakeSupabaseError(err, mode);
    return 'memory';
  }
}

function sortStepStakePoolsUserFirst(pools: StepStakePool[]): StepStakePool[] {
  return [...pools].sort((a, b) => {
    const aStarter = isStarterStepStakeId(a.id) ? 1 : 0;
    const bStarter = isStarterStepStakeId(b.id) ? 1 : 0;
    if (aStarter !== bStarter) return aStarter - bStarter;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

function shortenPk(pk: string): string {
  return pk.length > 12 ? `${pk.slice(0, 4)}...${pk.slice(-4)}` : pk;
}

function makeInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (cleaned.slice(0, 2) || 'AC').toUpperCase();
}

function seedStarterStepStakePools(): void {
  if (stepStakeDiskHydrated) return;
  stepStakeDiskHydrated = true;

  const saved = loadDiskSection<StepStakePool[]>('step-stake', []);
  if (!Array.isArray(saved)) return;
  for (const pool of saved) {
    if (pool?.id && !STARTER_STEP_STAKE_IDS.has(pool.id)) {
      memoryStepStakePools.set(pool.id, pool);
    }
  }
}

export async function listStepStakePools(options?: {
  category?: AccountabilityTrackCategory;
  viewerPubkey?: string | null;
  visibility?: 'all' | StepStakeVisibility;
}): Promise<StepStakePool[]> {
  seedStarterStepStakePools();
  const viewer = (options?.viewerPubkey || '').trim();
  const visFilter = options?.visibility || 'all';

  const merged = new Map<string, StepStakePool>();

  const { client: sb, mode } = getStepStakeSupabase();
  if (sb && mode !== 'memory') {
    try {
      let query = sb
        .from('step_stake_pools')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(80);
      if (visFilter === 'community') {
        query = query.eq('visibility', 'community');
      } else if (visFilter === 'solo') {
        if (!viewer) return [];
        query = query.eq('visibility', 'solo').eq('creator_pubkey', viewer);
      }
      const { data, error } = await query;
      if (error) {
        handleStepStakeSupabaseError(error, mode);
      } else if (Array.isArray(data)) {
        for (const row of data as SupabaseStepStakeRow[]) {
          const mapped = mapRowToStepStakePool(row);
          merged.set(mapped.id, mapped);
          memoryStepStakePools.set(mapped.id, mapped);
        }
      }
    } catch (err) {
      handleStepStakeSupabaseError(err, mode);
    }
  }

  for (const mem of memoryStepStakePools.values()) {
    if (!merged.has(mem.id)) {
      merged.set(mem.id, mem);
    }
  }

  const all = sortStepStakePoolsUserFirst(Array.from(merged.values()));
  return all.filter((p) => {
    // Enforce strict Solo privacy: private solo pools are ONLY visible to their creator
    if (p.visibility === 'solo') {
      if (!viewer || p.creatorPubkey !== viewer) return false;
    }
    if (visFilter !== 'all' && p.visibility !== visFilter) return false;
    if (
      options?.category === 0 ||
      options?.category === 1 ||
      options?.category === 2
    ) {
      return p.category === options.category;
    }
    return true;
  });
}

export async function getStepStakePoolById(poolId: string): Promise<StepStakePool | null> {
  seedStarterStepStakePools();
  const { client: sb, mode } = getStepStakeSupabase();
  if (sb && mode !== 'memory') {
    try {
      const { data, error } = await sb
        .from('step_stake_pools')
        .select('*')
        .eq('id', poolId)
        .maybeSingle();
      if (error) {
        handleStepStakeSupabaseError(error, mode);
      } else if (data) {
        const mapped = mapRowToStepStakePool(data as SupabaseStepStakeRow);
        memoryStepStakePools.set(mapped.id, mapped);
        return mapped;
      }
    } catch (err) {
      handleStepStakeSupabaseError(err, mode);
    }
  }
  return memoryStepStakePools.get(poolId) || null;
}

export async function findStepStakePoolByCreateTx(
  createTxSignature: string,
  creatorPubkey?: string
): Promise<StepStakePool | null> {
  seedStarterStepStakePools();
  const cleanSig = createTxSignature.trim();
  const cleanCreator = (creatorPubkey || '').trim();
  if (!cleanSig) return null;

  for (const pool of memoryStepStakePools.values()) {
    if (
      pool.createTxSignature === cleanSig &&
      (!cleanCreator || pool.creatorPubkey === cleanCreator)
    ) {
      return pool;
    }
  }

  const { client: sb, mode } = getStepStakeSupabase();
  if (sb && mode !== 'memory') {
    try {
      let query = sb
        .from('step_stake_pools')
        .select('*')
        .eq('create_tx_signature', cleanSig)
        .limit(1);
      if (cleanCreator) {
        query = query.eq('creator_pubkey', cleanCreator);
      }
      const { data, error } = await query;
      if (error) {
        handleStepStakeSupabaseError(error, mode);
      } else if (Array.isArray(data) && data.length > 0) {
        const mapped = mapRowToStepStakePool(data[0] as SupabaseStepStakeRow);
        memoryStepStakePools.set(mapped.id, mapped);
        return mapped;
      }
    } catch (err) {
      handleStepStakeSupabaseError(err, mode);
    }
  }

  return null;
}

export async function createStepStakePoolRecord(
  input: CreateStepStakePoolInput & {
    creatorDisplayName?: string;
    autoJoinCreator?: boolean;
    creatorSessionDelegate?: string | null;
  }
): Promise<StepStakePool> {
  seedStarterStepStakePools();
  const id = `step-stake-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const nowIso = new Date().toISOString();
  const mint = input.tokenSymbol === 'SKR' ? SKR_DEVNET_MINT : USDC_DEVNET_MINT;
  const displayName = (input.creatorDisplayName || '').trim() || shortenPk(input.creatorPubkey);
  const visibility: StepStakeVisibility = input.visibility === 'community' ? 'community' : 'solo';
  const durationDays = Math.max(1, Math.min(365, Math.round(input.durationDays)));
  const stakeAmount = Number(input.stakeAmount.toFixed(2));
  const dailyBreakdown = calculateDailyPayoutBreakdown({
    totalStake: stakeAmount,
    totalDays: durationDays,
    token: input.tokenSymbol,
    visibility,
  });

  const initialParticipants: StepStakeParticipant[] = input.autoJoinCreator
    ? [
        {
          walletPubkey: input.creatorPubkey,
          displayName,
          initials: makeInitials(displayName),
          daysCompleted: 0,
          lastCheckinDay: 0,
          isEliminated: false,
          hasClaimed: false,
          latestProofHash: null,
          stakeTxSignature: input.createTxSignature,
          claimedPrincipalTotal: 0,
          claimedDays: [],
          sessionDelegatePubkey: input.creatorSessionDelegate || null,
          joinedAt: nowIso,
        },
      ]
    : [];

  const pool: StepStakePool = {
    id,
    poolNumericId: input.poolNumericId,
    poolPda: input.poolPda,
    vaultPda: input.vaultPda,
    title: input.title.trim(),
    visibility,
    creatorPubkey: input.creatorPubkey,
    category: input.category,
    tokenSymbol: input.tokenSymbol,
    mint,
    stakeAmount,
    dailyPrincipal: dailyBreakdown.baseDailyPrincipal,
    targetMetric: Math.round(input.targetMetric),
    durationDays,
    startTimestampSec: nowSec,
    skrMultiplierBps: input.skrMultiplierBps,
    gymLocationName: input.gymLocationName?.trim() || null,
    gymLat: typeof input.gymLat === 'number' && Number.isFinite(input.gymLat) ? input.gymLat : null,
    gymLng: typeof input.gymLng === 'number' && Number.isFinite(input.gymLng) ? input.gymLng : null,
    gymRadiusMeters: input.category === 1 ? 150 : undefined,
    totalParticipants: initialParticipants.length,
    activeParticipants: initialParticipants.length,
    forfeitedVaultBalance: 0,
    createTxSignature: input.createTxSignature,
    onchainMode: input.onchainMode,
    participants: initialParticipants,
    checkins: [],
    createdAt: nowIso,
  };

  await persistStepStakePool(pool);
  return pool;
}

export async function joinStepStakePoolRecord(params: {
  poolId: string;
  walletPubkey: string;
  displayName?: string;
  stakeTxSignature: string;
  sessionDelegatePubkey?: string | null;
}): Promise<StepStakePool | null> {
  const pool = await getStepStakePoolById(params.poolId);
  if (!pool) return null;

  if (pool.visibility === 'solo' && params.walletPubkey !== pool.creatorPubkey) {
    throw new Error('This is a private Solo Track Pool. Only the creator can participate.');
  }

  const existing = pool.participants.find((p) => p.walletPubkey === params.walletPubkey);
  if (existing) {
    if (params.sessionDelegatePubkey) {
      existing.sessionDelegatePubkey = params.sessionDelegatePubkey;
      await persistStepStakePool(pool);
    }
    return pool;
  }

  const label = (params.displayName || '').trim() || shortenPk(params.walletPubkey);
  const participant: StepStakeParticipant = {
    walletPubkey: params.walletPubkey,
    displayName: label,
    initials: makeInitials(label),
    daysCompleted: 0,
    lastCheckinDay: 0,
    isEliminated: false,
    hasClaimed: false,
    latestProofHash: null,
    stakeTxSignature: params.stakeTxSignature,
    claimedPrincipalTotal: 0,
    claimedDays: [],
    sessionDelegatePubkey: params.sessionDelegatePubkey || null,
    joinedAt: new Date().toISOString(),
  };

  pool.participants.push(participant);
  pool.totalParticipants += 1;
  pool.activeParticipants += 1;
  await persistStepStakePool(pool);
  return pool;
}

export async function recordStepStakeDailyCheckin(params: {
  poolId: string;
  walletPubkey: string;
  dayIndex: number;
  metricAchieved: number;
  proofHash: string;
  txSignature: string;
  onchainMode: 'anchor-cpi' | 'devnet-spl-memo';
  signedBySessionDelegate?: boolean;
}): Promise<{ pool: StepStakePool; receipt: StepStakeCheckinReceipt }> {
  const pool = await getStepStakePoolById(params.poolId);
  if (!pool) {
    throw new Error('Accountability pool not found.');
  }
  const participant = pool.participants.find((p) => p.walletPubkey === params.walletPubkey);
  if (!participant) {
    throw new Error('Join and stake in this pool before submitting daily proofs.');
  }
  if (participant.isEliminated) {
    throw new Error('Eliminated participants cannot submit further check-ins.');
  }
  if (params.dayIndex < 1 || params.dayIndex > pool.durationDays) {
    throw new Error(`Day index must be between 1 and ${pool.durationDays}.`);
  }
  if (participant.lastCheckinDay !== params.dayIndex - 1) {
    throw new Error(
      `Expected sequential Day ${participant.lastCheckinDay + 1} check-in (received Day ${params.dayIndex}).`
    );
  }
  if (params.metricAchieved < pool.targetMetric) {
    throw new Error(
      `Achieved metric (${params.metricAchieved}) is below required target (${pool.targetMetric}).`
    );
  }

  participant.daysCompleted += 1;
  participant.lastCheckinDay = params.dayIndex;
  participant.latestProofHash = params.proofHash;

  const receipt: StepStakeCheckinReceipt = {
    id: `ss-chk-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    poolId: pool.id,
    userPubkey: participant.walletPubkey,
    displayName: participant.displayName,
    dayIndex: params.dayIndex,
    metricAchieved: Math.round(params.metricAchieved),
    proofHash: params.proofHash,
    txSignature: params.txSignature,
    onchainMode: params.onchainMode,
    verifiedAt: new Date().toISOString(),
    signedBySessionDelegate: Boolean(params.signedBySessionDelegate),
  };

  pool.checkins.unshift(receipt);
  await persistStepStakePool(pool);
  return { pool, receipt };
}

export async function markStepStakeQuitterSlashed(params: {
  poolId: string;
  targetWalletPubkey: string;
  dayIndex: number;
  slashTxSignature: string;
}): Promise<StepStakePool> {
  const pool = await getStepStakePoolById(params.poolId);
  if (!pool) {
    throw new Error('Accountability pool not found.');
  }
  const participant = pool.participants.find((p) => p.walletPubkey === params.targetWalletPubkey);
  if (!participant) {
    throw new Error('Participant not found in this pool.');
  }
  if (participant.isEliminated) {
    throw new Error('Participant is already slashed.');
  }
  if (participant.lastCheckinDay >= params.dayIndex) {
    throw new Error(`Participant already verified Day ${params.dayIndex}.`);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const dayDeadline = pool.startTimestampSec + params.dayIndex * 86_400;
  if (nowSec <= dayDeadline) {
    throw new Error(`Day ${params.dayIndex} deadline has not passed yet.`);
  }

  participant.isEliminated = true;
  participant.slashTxSignature = params.slashTxSignature;
  pool.activeParticipants = Math.max(0, pool.activeParticipants - 1);
  pool.forfeitedVaultBalance = Number((pool.forfeitedVaultBalance + pool.stakeAmount).toFixed(2));
  await persistStepStakePool(pool);
  return pool;
}

export async function computeStepStakeClaimQuote(params: {
  poolId: string;
  walletPubkey: string;
  requestedDayIndex?: number;
}): Promise<{
  pool: StepStakePool;
  participant: StepStakeParticipant;
  dayIndex: number;
  principalAmount: number;
  bonusShare: number;
  payout: number;
  isFinalDay: boolean;
}> {
  const pool = await getStepStakePoolById(params.poolId);
  if (!pool) {
    throw new Error('Accountability pool not found.');
  }
  const participant = pool.participants.find((p) => p.walletPubkey === params.walletPubkey);
  if (!participant) {
    throw new Error('You are not a participant in this pool.');
  }
  if (participant.isEliminated) {
    throw new Error('Slashed participants cannot claim rewards.');
  }

  const claimedDays = participant.claimedDays || [];
  const claimedSet = new Set(claimedDays.map((c) => c.dayIndex));
  if (participant.hasClaimed || claimedSet.size >= pool.durationDays) {
    throw new Error('All daily payouts for this pool have already been claimed.');
  }

  // Determine which verified day is being claimed (either requested or next unclaimed verified day)
  let targetDay: number | null = null;
  if (
    typeof params.requestedDayIndex === 'number' &&
    Number.isInteger(params.requestedDayIndex) &&
    params.requestedDayIndex >= 1 &&
    params.requestedDayIndex <= pool.durationDays
  ) {
    targetDay = params.requestedDayIndex;
  } else {
    for (let d = 1; d <= participant.lastCheckinDay; d++) {
      if (!claimedSet.has(d)) {
        targetDay = d;
        break;
      }
    }
  }

  if (targetDay === null) {
    throw new Error(
      participant.lastCheckinDay === 0
        ? 'Complete and verify your Day 1 proof on-chain before claiming.'
        : `All ${participant.lastCheckinDay} verified day(s) have already been claimed. Complete Day ${Math.min(pool.durationDays, participant.lastCheckinDay + 1)} to unlock the next payout.`
    );
  }

  if (targetDay > participant.lastCheckinDay) {
    throw new Error(`Verify Day ${targetDay} proof on-chain before claiming Day ${targetDay}.`);
  }
  if (claimedSet.has(targetDay)) {
    throw new Error(`Day ${targetDay} payout has already been claimed.`);
  }

  const breakdown = calculateDailyPayoutBreakdown({
    totalStake: pool.stakeAmount,
    totalDays: pool.durationDays,
    token: pool.tokenSymbol,
    visibility: pool.visibility,
    dayIndex: targetDay,
  });

  const isFinalDay = targetDay === pool.durationDays;
  const survivors = Math.max(1, pool.activeParticipants);
  const baseBonus = isFinalDay && pool.forfeitedVaultBalance > 0 ? pool.forfeitedVaultBalance / survivors : 0;
  const weightedBonus = Number(((baseBonus * pool.skrMultiplierBps) / 10_000).toFixed(2));
  const principalAmount = breakdown.principalForDay;
  const payout = Number((principalAmount + weightedBonus).toFixed(2));

  return {
    pool,
    participant,
    dayIndex: targetDay,
    principalAmount,
    bonusShare: weightedBonus,
    payout,
    isFinalDay,
  };
}

export async function settleAndClaimStepStakeRecord(params: {
  poolId: string;
  walletPubkey: string;
  claimTxSignature: string;
  claimSolscanUrl: string;
  dayIndex?: number;
  payoutTxSignature?: string | null;
  payoutSolscanUrl?: string | null;
  payoutStatus: StepStakePayoutStatus;
  payoutDetail?: string;
}): Promise<{
  pool: StepStakePool;
  dayIndex: number;
  principalAmount: number;
  bonusShare: number;
  payout: number;
  isFinalDay: boolean;
  claimReceipt: StepStakeDailyClaimReceipt;
}> {
  const quote = await computeStepStakeClaimQuote({
    poolId: params.poolId,
    walletPubkey: params.walletPubkey,
    requestedDayIndex: params.dayIndex,
  });

  const { pool, participant, dayIndex, principalAmount, bonusShare, payout, isFinalDay } = quote;

  const receipt: StepStakeDailyClaimReceipt = {
    dayIndex,
    principalAmount,
    bonusAmount: bonusShare,
    totalPayout: payout,
    claimTxSignature: params.claimTxSignature,
    claimSolscanUrl: params.claimSolscanUrl,
    payoutTxSignature: params.payoutTxSignature ?? null,
    payoutSolscanUrl: params.payoutSolscanUrl ?? null,
    payoutStatus: params.payoutStatus,
    payoutDetail: params.payoutDetail,
    claimedAt: new Date().toISOString(),
  };

  if (!Array.isArray(participant.claimedDays)) {
    participant.claimedDays = [];
  }
  participant.claimedDays.push(receipt);
  participant.claimedPrincipalTotal = Number(
    ((participant.claimedPrincipalTotal ?? 0) + principalAmount).toFixed(2)
  );
  participant.claimedPayout = Number(
    ((participant.claimedPayout ?? 0) + payout).toFixed(2)
  );
  participant.claimTxSignature = params.claimTxSignature;
  participant.payoutTxSignature = params.payoutTxSignature ?? participant.payoutTxSignature ?? null;
  participant.payoutStatus = params.payoutStatus;
  if (participant.claimedDays.length >= pool.durationDays) {
    participant.hasClaimed = true;
  }

  await persistStepStakePool(pool);

  return {
    pool,
    dayIndex,
    principalAmount,
    bonusShare,
    payout,
    isFinalDay,
    claimReceipt: receipt,
  };
}
