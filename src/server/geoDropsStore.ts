import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import type {
  CreateGeoHuntPayload,
  GeoCoordinate,
  GeoDropArAsset,
  GeoDropRadiusMeters,
  GeoDropTokenSymbol,
  GeoHuntRecord,
} from '../types/geodrops.ts';
import {
  getServerSupabaseClient,
  isSupabaseAuthKeyError,
  markSupabaseKeyRejected,
} from './supabaseClient.ts';
import { loadDiskSection, saveDiskSection } from './sharedDiskPersistence.ts';

let geoDropsSchemaMissingUntil = 0;

function isGeoDropsMissingSchemaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const obj = err as { code?: string; message?: string };
  const code = String(obj.code || '');
  const msg = String(obj.message || '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table|schema cache|does not exist/i.test(msg)
  );
}

function getGeoDropsSupabase(): {
  client: SupabaseClient | null;
  mode: 'service-role' | 'public' | 'memory';
} {
  if (Date.now() < geoDropsSchemaMissingUntil) {
    return { client: null, mode: 'memory' };
  }
  const resolved = getServerSupabaseClient();
  return { client: resolved.client, mode: resolved.mode };
}

function handleGeoDropsSupabaseError(
  err: unknown,
  attemptedMode: 'service-role' | 'public'
): void {
  if (isSupabaseAuthKeyError(err)) {
    markSupabaseKeyRejected(attemptedMode, err);
    return;
  }
  if (isGeoDropsMissingSchemaError(err)) {
    geoDropsSchemaMissingUntil = Date.now() + 30_000;
  }
}

function normalizeHuntWallets(hunt: GeoHuntRecord): GeoHuntRecord {
  const creator = (hunt.creatorWallet || '').trim();
  const baseParticipants = Array.isArray(hunt.participants) ? hunt.participants : [];
  const mergedParticipants = Array.from(
    new Set([creator, ...baseParticipants].map((w) => String(w || '').trim()).filter(Boolean))
  );
  const cleanedClaimed = Array.from(
    new Set((Array.isArray(hunt.claimedBy) ? hunt.claimedBy : []).map((w) => String(w || '').trim()).filter(Boolean))
  );
  return {
    ...hunt,
    creatorWallet: creator,
    participants: mergedParticipants,
    participantWallets: mergedParticipants,
    claimedBy: cleanedClaimed,
  };
}

const SEED_ESCROW =
  process.env.ACTAKE_ESCROW_WALLET?.trim() ||
  process.env.VITE_ACTAKE_ESCROW_WALLET?.trim() ||
  '11111111111111111111111111111111';

const memoryHunts = new Map<string, GeoHuntRecord>();

export interface GeoHuntClaimRecord {
  id: string;
  huntId: string;
  huntTitle: string;
  landmarkName: string;
  hunterPubkey: string;
  rewardAmount: number;
  tokenSymbol: GeoDropTokenSymbol;
  claimTxSignature: string;
  claimedAt: string;
  arAssetKind: string;
}

const memoryHuntClaims: GeoHuntClaimRecord[] = [];

interface StoredGlbBinary {
  id: string;
  fileName: string;
  buffer: Buffer;
  sizeBytes: number;
  createdAt: number;
}

const MAX_STORED_GLBS = 24;
const glbAssetStore = new Map<string, StoredGlbBinary>();

export function storeGeoDropGlbAsset(params: {
  fileName: string;
  buffer: Buffer;
}): {
  assetId: string;
  modelAssetUrl: string;
  fileName: string;
  sizeBytes: number;
} {
  // Evict oldest entry if cache is at capacity
  if (glbAssetStore.size >= MAX_STORED_GLBS) {
    const oldestKey = glbAssetStore.keys().next().value;
    if (oldestKey) {
      glbAssetStore.delete(oldestKey);
    }
  }
  const assetId = crypto.randomBytes(12).toString('hex');
  const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'brand-model.glb';
  glbAssetStore.set(assetId, {
    id: assetId,
    fileName: safeName,
    buffer: params.buffer,
    sizeBytes: params.buffer.length,
    createdAt: Date.now(),
  });

  return {
    assetId,
    modelAssetUrl: `/api/hunts/assets/${assetId}`,
    fileName: safeName,
    sizeBytes: params.buffer.length,
  };
}

export function getGeoDropGlbAsset(assetId: string): StoredGlbBinary | null {
  if (!/^[a-f0-9]{24}$/.test(assetId)) return null;
  return glbAssetStore.get(assetId) || null;
}

interface DiskGeoHuntsSnapshot {
  hunts: GeoHuntRecord[];
  claims: GeoHuntClaimRecord[];
}

const LEGACY_DEMO_HUNT_IDS = new Set<string>([
  'geodrop-ferry-plaza',
  'geodrop-campus-quad',
  'geodrop-shoreditch-courtyard',
]);

let geoHuntsDiskHydrated = false;

function persistGeoHuntsToDisk(): void {
  saveDiskSection<DiskGeoHuntsSnapshot>('geo-hunts', {
    hunts: Array.from(memoryHunts.values()),
    claims: memoryHuntClaims.slice(0, 300),
  });
}

function seedInitialGeoHunts(): void {
  if (geoHuntsDiskHydrated) return;
  geoHuntsDiskHydrated = true;

  const saved = loadDiskSection<DiskGeoHuntsSnapshot | null>('geo-hunts', null);
  if (!saved) return;

  if (Array.isArray(saved.hunts)) {
    for (const h of saved.hunts) {
      if (h?.id && !LEGACY_DEMO_HUNT_IDS.has(h.id)) {
        memoryHunts.set(h.id, normalizeHuntWallets(h));
      }
    }
  }
  if (Array.isArray(saved.claims)) {
    for (const c of saved.claims) {
      if (c?.id && !LEGACY_DEMO_HUNT_IDS.has(c.huntId)) {
        memoryHuntClaims.push(c);
      }
    }
  }
}

seedInitialGeoHunts();

function normalizePolygon(raw: unknown): GeoCoordinate[] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const cleaned: GeoCoordinate[] = [];
  for (const pt of raw.slice(0, 20)) {
    if (
      pt &&
      typeof pt === 'object' &&
      typeof (pt as GeoCoordinate).lat === 'number' &&
      typeof (pt as GeoCoordinate).lng === 'number' &&
      Number.isFinite((pt as GeoCoordinate).lat) &&
      Number.isFinite((pt as GeoCoordinate).lng) &&
      (pt as GeoCoordinate).lat >= -90 &&
      (pt as GeoCoordinate).lat <= 90 &&
      (pt as GeoCoordinate).lng >= -180 &&
      (pt as GeoCoordinate).lng <= 180
    ) {
      cleaned.push({
        lat: Number((pt as GeoCoordinate).lat.toFixed(6)),
        lng: Number((pt as GeoCoordinate).lng.toFixed(6)),
      });
    }
  }
  return cleaned.length >= 3 ? cleaned : null;
}

interface SupabaseGeoHuntRow {
  id: string;
  title: string;
  landmark_name: string;
  lore_hint: string;
  creator_wallet: string;
  hunt_escrow_pubkey: string;
  funding_tx_signature: string;
  token_symbol: GeoDropTokenSymbol;
  total_pool_amount: number | string;
  total_chests: number;
  claims_remaining: number;
  reward_per_chest: number | string;
  target_lat: number;
  target_lng: number;
  radius_meters: GeoDropRadiusMeters;
  geofence_polygon: GeoCoordinate[] | null;
  ar_asset?: GeoDropArAsset | null;
  is_public: boolean;
  created_at: string;
}

interface SupabaseParticipantRow {
  hunt_id: string;
  wallet_pubkey: string;
  has_claimed: boolean;
}

function hydrateRow(
  row: SupabaseGeoHuntRow,
  participantRows: SupabaseParticipantRow[]
): GeoHuntRecord {
  const matching = participantRows.filter((p) => p.hunt_id === row.id);
  const creatorWallet = String(row.creator_wallet || '').trim();
  const participants = Array.from(
    new Set(
      [creatorWallet, ...matching.map((p) => String(p.wallet_pubkey || '').trim())].filter(Boolean)
    )
  );
  const claimedBy = Array.from(
    new Set(matching.filter((p) => p.has_claimed).map((p) => String(p.wallet_pubkey || '').trim()).filter(Boolean))
  );
  return {
    id: row.id,
    title: row.title,
    landmarkName: row.landmark_name,
    loreHint: row.lore_hint || '',
    creatorWallet,
    huntEscrowPubkey: row.hunt_escrow_pubkey,
    fundingTxSignature: row.funding_tx_signature || '',
    tokenSymbol: row.token_symbol === 'SKR' ? 'SKR' : 'USDC',
    totalPoolAmount: Number(row.total_pool_amount),
    totalChests: Number(row.total_chests),
    claimsRemaining: Number(row.claims_remaining),
    rewardPerChest: Number(row.reward_per_chest),
    targetLat: Number(row.target_lat),
    targetLng: Number(row.target_lng),
    radiusMeters:
      row.radius_meters === 15 || row.radius_meters === 50 ? row.radius_meters : 25,
    geofencePolygon: normalizePolygon(row.geofence_polygon),
    arAsset: row.ar_asset ?? null,
    isPublic: Boolean(row.is_public),
    participants,
    participantWallets: participants,
    claimedBy,
    createdAt: row.created_at,
  };
}

export const STARTER_GEO_HUNT_IDS = new Set<string>([
  'geodrop-ferry-plaza',
  'geodrop-campus-quad',
  'geodrop-shoreditch-courtyard',
]);

export function isStarterGeoHuntId(id: string): boolean {
  return STARTER_GEO_HUNT_IDS.has(id);
}

function sortPublicHuntsUserFirst(hunts: GeoHuntRecord[]): GeoHuntRecord[] {
  return [...hunts].sort((a, b) => {
    const aStarter = isStarterGeoHuntId(a.id) ? 1 : 0;
    const bStarter = isStarterGeoHuntId(b.id) ? 1 : 0;
    if (aStarter !== bStarter) return aStarter - bStarter;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function filterHuntsByWalletScope(
  hunts: GeoHuntRecord[],
  options?: { wallet?: string | null; scope?: 'all' | 'created' | 'joined' }
): GeoHuntRecord[] {
  const wallet = (options?.wallet || '').trim();
  const scope = options?.scope || 'all';
  if (!wallet || scope === 'all') return hunts;
  if (scope === 'created') {
    return hunts.filter((h) => h.creatorWallet === wallet);
  }
  return hunts.filter(
    (h) => h.creatorWallet === wallet || h.participants.includes(wallet)
  );
}

export async function findGeoHuntByFundingTx(
  fundingTxSignature: string
): Promise<GeoHuntRecord | null> {
  seedInitialGeoHunts();
  const cleanSig = fundingTxSignature.trim();
  if (!cleanSig) return null;

  for (const hunt of memoryHunts.values()) {
    if (hunt.fundingTxSignature === cleanSig) {
      return normalizeHuntWallets(hunt);
    }
  }

  const { client: sb, mode } = getGeoDropsSupabase();
  if (sb && mode !== 'memory') {
    try {
      const { data: row, error } = await sb
        .from('geo_hunts')
        .select('*')
        .eq('funding_tx_signature', cleanSig)
        .maybeSingle();
      if (error) {
        handleGeoDropsSupabaseError(error, mode);
      } else if (row) {
        const { data: pRows } = await sb
          .from('hunt_participants')
          .select('hunt_id, wallet_pubkey, has_claimed')
          .eq('hunt_id', (row as SupabaseGeoHuntRow).id);
        const hydrated = hydrateRow(
          row as SupabaseGeoHuntRow,
          Array.isArray(pRows) ? (pRows as SupabaseParticipantRow[]) : []
        );
        memoryHunts.set(hydrated.id, hydrated);
        return hydrated;
      }
    } catch (err) {
      handleGeoDropsSupabaseError(err, mode);
    }
  }

  return null;
}

export async function listPublicGeoHunts(options?: {
  wallet?: string | null;
  scope?: 'all' | 'created' | 'joined';
}): Promise<{
  storageMode: 'supabase' | 'memory';
  hunts: GeoHuntRecord[];
}> {
  seedInitialGeoHunts();
  const { client: sb, mode } = getGeoDropsSupabase();
  if (sb && mode !== 'memory') {
    try {
      const { data: huntRows, error } = await sb
        .from('geo_hunts')
        .select('*')
        .eq('is_public', true)
        .order('created_at', { ascending: false })
        .limit(80);

      if (error) {
        handleGeoDropsSupabaseError(error, mode);
      } else if (Array.isArray(huntRows)) {
        const huntIds = huntRows.map((h) => h.id);
        let participantRows: SupabaseParticipantRow[] = [];
        if (huntIds.length > 0) {
          const { data: pRows, error: pErr } = await sb
            .from('hunt_participants')
            .select('hunt_id, wallet_pubkey, has_claimed')
            .in('hunt_id', huntIds);
          if (pErr) {
            handleGeoDropsSupabaseError(pErr, mode);
          } else if (Array.isArray(pRows)) {
            participantRows = pRows as SupabaseParticipantRow[];
          }
        }
        const hydrated = (huntRows as SupabaseGeoHuntRow[]).map((row) =>
          hydrateRow(row, participantRows)
        );
        // Merge Supabase records + any local memory records (deduped by id, Supabase authoritative)
        const merged = new Map<string, GeoHuntRecord>();
        for (const h of hydrated) {
          merged.set(h.id, h);
        }
        for (const mem of memoryHunts.values()) {
          if (mem.isPublic && !merged.has(mem.id)) {
            merged.set(mem.id, normalizeHuntWallets(mem));
          }
        }
        return {
          storageMode: 'supabase',
          hunts: filterHuntsByWalletScope(
            sortPublicHuntsUserFirst(Array.from(merged.values())),
            options
          ),
        };
      }
    } catch (err) {
      handleGeoDropsSupabaseError(err, mode);
      // Fall back cleanly to memory/disk store if geo_hunts table hasn't been migrated yet
    }
  }

  const hunts = filterHuntsByWalletScope(
    sortPublicHuntsUserFirst(
      Array.from(memoryHunts.values())
        .filter((h) => h.isPublic)
        .map((h) => normalizeHuntWallets(h))
    ),
    options
  );

  return { storageMode: 'memory', hunts };
}

export async function getGeoHuntById(id: string): Promise<GeoHuntRecord | null> {
  const { client: sb, mode } = getGeoDropsSupabase();
  if (sb && mode !== 'memory') {
    try {
      const { data: row, error } = await sb
        .from('geo_hunts')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) {
        handleGeoDropsSupabaseError(error, mode);
      } else if (row) {
        const { data: pRows, error: pErr } = await sb
          .from('hunt_participants')
          .select('hunt_id, wallet_pubkey, has_claimed')
          .eq('hunt_id', id);
        if (pErr) {
          handleGeoDropsSupabaseError(pErr, mode);
        }
        return hydrateRow(
          row as SupabaseGeoHuntRow,
          Array.isArray(pRows) ? (pRows as SupabaseParticipantRow[]) : []
        );
      }
    } catch (err) {
      handleGeoDropsSupabaseError(err, mode);
      // fall through to memory store
    }
  }

  seedInitialGeoHunts();
  return memoryHunts.get(id) || null;
}

export async function createGeoHunt(input: CreateGeoHuntPayload): Promise<{
  storageMode: 'supabase' | 'memory';
  hunt: GeoHuntRecord;
}> {
  const id = `geodrop-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const rewardPerChest = Number((input.totalPoolAmount / input.totalChests).toFixed(4));
  const polygon = normalizePolygon(input.geofencePolygon);
  const createdAt = new Date().toISOString();

  const creator = input.creatorWallet.trim();
  const record: GeoHuntRecord = normalizeHuntWallets({
    id,
    title: input.title.trim(),
    landmarkName: input.landmarkName.trim(),
    loreHint: input.loreHint.trim(),
    creatorWallet: creator,
    huntEscrowPubkey: input.huntEscrowPubkey.trim(),
    fundingTxSignature: input.fundingTxSignature.trim(),
    tokenSymbol: input.tokenSymbol,
    totalPoolAmount: Number(input.totalPoolAmount.toFixed(2)),
    totalChests: input.totalChests,
    claimsRemaining: input.totalChests,
    rewardPerChest,
    targetLat: Number(input.targetLat.toFixed(6)),
    targetLng: Number(input.targetLng.toFixed(6)),
    radiusMeters: input.radiusMeters,
    geofencePolygon: polygon,
    arAsset: input.arAsset ?? null,
    isPublic: input.isPublic !== false,
    participants: [creator],
    participantWallets: [creator],
    claimedBy: [],
    createdAt,
  });

  memoryHunts.set(record.id, record);
  persistGeoHuntsToDisk();

  const { client: sb, mode } = getGeoDropsSupabase();
  if (sb && mode !== 'memory') {
    try {
      const { error } = await sb.from('geo_hunts').insert({
        id: record.id,
        title: record.title,
        landmark_name: record.landmarkName,
        lore_hint: record.loreHint,
        creator_wallet: record.creatorWallet,
        hunt_escrow_pubkey: record.huntEscrowPubkey,
        funding_tx_signature: record.fundingTxSignature,
        token_symbol: record.tokenSymbol,
        total_pool_amount: record.totalPoolAmount,
        total_chests: record.totalChests,
        claims_remaining: record.claimsRemaining,
        reward_per_chest: record.rewardPerChest,
        target_lat: record.targetLat,
        target_lng: record.targetLng,
        radius_meters: record.radiusMeters,
        geofence_polygon: record.geofencePolygon,
        ar_asset: record.arAsset,
        is_public: record.isPublic,
        created_at: record.createdAt,
      });
      if (error) {
        handleGeoDropsSupabaseError(error, mode);
      } else {
        const { error: upsertErr } = await sb.from('hunt_participants').upsert(
          {
            hunt_id: record.id,
            wallet_pubkey: record.creatorWallet,
            has_claimed: false,
          },
          { onConflict: 'hunt_id,wallet_pubkey' }
        );
        if (upsertErr) {
          handleGeoDropsSupabaseError(upsertErr, mode);
        }
        return { storageMode: 'supabase', hunt: record };
      }
    } catch (err) {
      handleGeoDropsSupabaseError(err, mode);
      // Keep memory record
    }
  }

  return { storageMode: 'memory', hunt: record };
}

export async function joinGeoHunt(
  huntId: string,
  walletPubkey: string
): Promise<GeoHuntRecord | null> {
  const existing = await getGeoHuntById(huntId);
  if (!existing) return null;

  const updatedParticipants = existing.participants.includes(walletPubkey)
    ? existing.participants
    : [...existing.participants, walletPubkey];

  const updated: GeoHuntRecord = normalizeHuntWallets({
    ...existing,
    participants: updatedParticipants,
  });

  memoryHunts.set(huntId, updated);
  persistGeoHuntsToDisk();

  const { client: sb, mode } = getGeoDropsSupabase();
  if (sb && mode !== 'memory') {
    try {
      const { error } = await sb.from('hunt_participants').upsert(
        {
          hunt_id: huntId,
          wallet_pubkey: walletPubkey,
        },
        { onConflict: 'hunt_id,wallet_pubkey', ignoreDuplicates: true }
      );
      if (error) {
        handleGeoDropsSupabaseError(error, mode);
      }
    } catch (err) {
      handleGeoDropsSupabaseError(err, mode);
      // memory fallback already updated
    }
  }

  return updated;
}

export async function recordGeoHuntClaim(params: {
  huntId: string;
  hunterPubkey: string;
  claimTxSignature: string;
  oracleSignature: string;
}): Promise<{ hunt: GeoHuntRecord; alreadyClaimed: boolean } | null> {
  const existing = await getGeoHuntById(params.huntId);
  if (!existing) return null;

  if (existing.claimedBy.includes(params.hunterPubkey)) {
    return { hunt: existing, alreadyClaimed: true };
  }
  if (existing.claimsRemaining <= 0) {
    throw new Error('All chests in this GeoDrop hunt have already been claimed.');
  }

  const nextRemaining = Math.max(0, existing.claimsRemaining - 1);
  const nextParticipants = existing.participants.includes(params.hunterPubkey)
    ? existing.participants
    : [...existing.participants, params.hunterPubkey];
  const nextClaimedBy = [...existing.claimedBy, params.hunterPubkey];

  const updated: GeoHuntRecord = {
    ...existing,
    claimsRemaining: nextRemaining,
    participants: nextParticipants,
    claimedBy: nextClaimedBy,
  };

  memoryHunts.set(params.huntId, updated);
  const claimedAtIso = new Date().toISOString();
  memoryHuntClaims.unshift({
    id: `hunt-claim-${params.huntId}-${params.hunterPubkey.slice(0, 8)}-${Date.now()}`,
    huntId: updated.id,
    huntTitle: updated.title,
    landmarkName: updated.landmarkName,
    hunterPubkey: params.hunterPubkey,
    rewardAmount: updated.rewardPerChest,
    tokenSymbol: updated.tokenSymbol,
    claimTxSignature: params.claimTxSignature,
    claimedAt: claimedAtIso,
    arAssetKind: updated.arAsset?.kind || 'chest',
  });
  persistGeoHuntsToDisk();

  const { client: sb, mode } = getGeoDropsSupabase();
  if (sb && mode !== 'memory') {
    try {
      const { error: upsertErr } = await sb.from('hunt_participants').upsert(
        {
          hunt_id: params.huntId,
          wallet_pubkey: params.hunterPubkey,
          has_claimed: true,
          claim_tx_signature: params.claimTxSignature,
          oracle_signature: params.oracleSignature,
          claimed_at: claimedAtIso,
        },
        { onConflict: 'hunt_id,wallet_pubkey' }
      );
      if (upsertErr) {
        handleGeoDropsSupabaseError(upsertErr, mode);
      } else {
        const { error: updateErr } = await sb
          .from('geo_hunts')
          .update({ claims_remaining: nextRemaining })
          .eq('id', params.huntId);
        if (updateErr) {
          handleGeoDropsSupabaseError(updateErr, mode);
        }
      }
    } catch (err) {
      handleGeoDropsSupabaseError(err, mode);
      // memory state already updated
    }
  }

  return { hunt: updated, alreadyClaimed: false };
}

export async function listGeoHuntClaims(walletPubkey?: string): Promise<GeoHuntClaimRecord[]> {
  const normalizedWallet = walletPubkey?.trim() || null;
  const { client: sb, mode } = getGeoDropsSupabase();
  if (sb && mode !== 'memory') {
    try {
      let query = sb
        .from('hunt_participants')
        .select('hunt_id, wallet_pubkey, has_claimed, claim_tx_signature, claimed_at, joined_at')
        .eq('has_claimed', true)
        .order('claimed_at', { ascending: false })
        .limit(500);
      if (normalizedWallet) {
        query = query.eq('wallet_pubkey', normalizedWallet);
      }
      const { data: claimRows, error } = await query;
      if (error) {
        handleGeoDropsSupabaseError(error, mode);
      } else if (Array.isArray(claimRows)) {
        const { hunts } = await listPublicGeoHunts();
        const huntMap = new Map(hunts.map((h) => [h.id, h]));
        const mapped: GeoHuntClaimRecord[] = [];
        for (const row of claimRows as Array<Record<string, unknown>>) {
          const huntId = String(row.hunt_id ?? '');
          const hunterPubkey = String(row.wallet_pubkey ?? '');
          if (!huntId || !hunterPubkey) continue;
          const hunt = huntMap.get(huntId);
          mapped.push({
            id: `sb-hunt-claim-${huntId}-${hunterPubkey.slice(0, 10)}`,
            huntId,
            huntTitle: hunt?.title || 'AR GeoDrop Hunt',
            landmarkName: hunt?.landmarkName || 'GeoDrop Landmark',
            hunterPubkey,
            rewardAmount: hunt?.rewardPerChest ?? 0,
            tokenSymbol: hunt?.tokenSymbol || 'USDC',
            claimTxSignature:
              String(row.claim_tx_signature ?? '').trim() || `geodrop-${huntId}-${hunterPubkey.slice(0, 8)}`,
            claimedAt: String(row.claimed_at ?? row.joined_at ?? new Date().toISOString()),
            arAssetKind: hunt?.arAsset?.kind || 'chest',
          });
        }
        return mapped;
      }
    } catch (err) {
      handleGeoDropsSupabaseError(err, mode);
      // fall through to memory store
    }
  }

  seedInitialGeoHunts();
  const filtered = normalizedWallet
    ? memoryHuntClaims.filter((c) => c.hunterPubkey === normalizedWallet)
    : memoryHuntClaims;
  return [...filtered].sort((a, b) => Date.parse(b.claimedAt) - Date.parse(a.claimedAt));
}
