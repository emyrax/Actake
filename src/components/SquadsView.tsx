import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Crown,
  Dumbbell,
  Flame,
  Footprints,
  Info,
  Link2,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  LiveCheckinRecord,
  SquadFeedItem,
  SquadMemberStanding,
  SquadPool,
  TokenType,
} from '../types/actake';
import { GeoHuntRecord } from '../types/geodrops';
import {
  ACCOUNTABILITY_TRACKS,
  type StepStakePool,
} from '../features/accountability-pools/types';
import {
  buildHuntUrl,
  buildSquadLobbyUrl,
  buildTrackPoolUrl,
} from '../solana/actakeEscrow';
import { calculateDailyPayoutBreakdown } from '../utils/stakePayouts';
import { MascotDisplay } from './MascotDisplay';
import { EmptyState } from './UiPrimitives';

export interface ExploreHabitPreset {
  categoryId: string;
  amount: number;
  token: TokenType;
  alarmHour: number;
  alarmMinute: number;
  motivationNote: string;
  totalDays?: number;
  visibility?: 'solo' | 'community';
}

interface SquadsViewProps {
  squads: SquadPool[];
  walletPubkey?: string;
  exploreRefreshKey?: number;
  pinnedListingId?: string | null;
  onToggleReaction: (squadId: string, feedId: string, kind: 'like' | 'fire') => void;
  onOpenCreateCommunity: () => void;
  onOpenSquadLobby: (poolId: string) => void;
  onOpenTrackPool?: (poolId: string) => void;
  onOpenHunt?: (huntId: string) => void;
  onNotify?: (tone: 'success' | 'info' | 'error', title: string, detail?: string) => void;
  onSelectTemplateToStake: (preset: ExploreHabitPreset) => void;
}

type ExploreSection = 'all' | 'habits' | 'tracks' | 'hunts' | 'feed' | 'templates';
type TokenFilter = 'all' | 'USDC' | 'SKR';
type WalletScopeFilter = 'all' | 'created' | 'joined';
type LeaderboardFilter = 'all' | 'verified' | 'active' | 'slashed';
type PoolRightView = 'leaderboard' | 'feed';

interface HabitPack {
  id: string;
  group: 'Recommended' | 'Trending' | 'Template';
  title: string;
  subtitle: string;
  membersLabel: string;
  preset: ExploreHabitPreset;
}

interface ExploreApiHabitPool {
  id: string;
  title: string;
  creatorPubkey?: string;
  creatorWallet?: string;
  participantWallets?: string[];
  categoryId?: string;
  tokenSymbol: TokenType;
  stakeAmount: number;
  totalDays: number;
  alarmHour: number;
  alarmMinute: number;
  totalStaked: number;
  participantCount: number;
  slashedPotAvailable: number;
  environmentHint?: string;
  createdAt?: string;
  isStarter?: boolean;
}

type ExploreTrackPool = StepStakePool & {
  creatorWallet?: string;
  participantWallets?: string[];
  isStarter?: boolean;
};
type ExploreGeoHunt = GeoHuntRecord & { isStarter?: boolean };

interface ExplorePublicResponse {
  syncedAt?: string;
  habitPools?: ExploreApiHabitPool[];
  trackPools?: ExploreTrackPool[];
  hunts?: ExploreGeoHunt[];
  liveFeed?: LiveCheckinRecord[];
}

interface HydratedPoolDetail {
  members: SquadMemberStanding[];
  feed: SquadFeedItem[];
}

interface UnifiedExploreItem {
  key: string;
  kind: 'habit' | 'track' | 'hunt';
  isStarter: boolean;
  createdAtMs: number;
  habit?: SquadPool & { isStarter?: boolean; createdAtMs?: number };
  track?: ExploreTrackPool;
  hunt?: ExploreGeoHunt;
}

const LEGACY_DEMO_HABIT_IDS = new Set([
  'squad-7am-club',
  'squad-skr-builders',
  'squad-5am-founders',
  'squad-midnight-gym',
]);

const EXPLORE_HABIT_PACKS: HabitPack[] = [
  {
    id: 'pack-sunrise-wake',
    group: 'Trending',
    title: '6:00 AM Sunrise Routine',
    subtitle: 'Beat the snooze button with a randomized morning household proof',
    membersLabel: 'Morning preset',
    preset: {
      categoryId: 'morning_wakeup',
      amount: 10,
      token: 'USDC',
      alarmHour: 6,
      alarmMinute: 0,
      motivationNote: 'Win the first hour of the day before checking social feeds.',
    },
  },
  {
    id: 'pack-gym-pushups',
    group: 'Trending',
    title: 'Daily Gym & Push-Ups Pack',
    subtitle: 'Random mix of push-ups, squats, or gym gear verified live on camera',
    membersLabel: '0% SKR fee',
    preset: {
      categoryId: 'gym_fitness',
      amount: 15,
      token: 'SKR',
      alarmHour: 7,
      alarmMinute: 30,
      motivationNote: 'No skipped sessions—0% fee SKR accountability.',
    },
  },
  {
    id: 'pack-hydration',
    group: 'Recommended',
    title: 'Drink More Water Morning',
    subtitle: 'Start every morning hydrated with a live kitchen or water bottle check-in',
    membersLabel: 'Hydration preset',
    preset: {
      categoryId: 'hydration_kitchen',
      amount: 10,
      token: 'USDC',
      alarmHour: 8,
      alarmMinute: 0,
      motivationNote: 'Full glass of water before my first coffee.',
    },
  },
  {
    id: 'pack-study-sprint',
    group: 'Recommended',
    title: 'Deep Study & Reading Hour',
    subtitle: 'Open physical book, desk notes, or study workspace verified daily',
    membersLabel: 'Study preset',
    preset: {
      categoryId: 'reading_study',
      amount: 15,
      token: 'USDC',
      alarmHour: 19,
      alarmMinute: 0,
      motivationNote: 'Read 20 pages or complete one focused study block daily.',
    },
  },
  {
    id: 'pack-touch-grass',
    group: 'Template',
    title: 'Touch Grass Sunlight Walk',
    subtitle: 'Step outside into real daylight and capture living greenery or sidewalk gear',
    membersLabel: 'Outdoor preset',
    preset: {
      categoryId: 'outdoors_grass',
      amount: 5,
      token: 'USDC',
      alarmHour: 16,
      alarmMinute: 30,
      motivationNote: 'Get 15 minutes of outdoor sunlight away from screens.',
    },
  },
  {
    id: 'pack-make-bed',
    group: 'Template',
    title: 'Make Bed Immediately',
    subtitle: 'Quick bedroom momentum check within 15 minutes of waking up',
    membersLabel: '0% SKR fee',
    preset: {
      categoryId: 'make_bed',
      amount: 5,
      token: 'SKR',
      alarmHour: 7,
      alarmMinute: 0,
      motivationNote: 'Small daily wins build unstoppable consistency.',
    },
  },
];

interface EnrichedPoolMeta {
  categoryLabel: string;
  description: string;
  verificationRule: string;
  durationDays: number;
  slashRule: string;
  members: SquadMemberStanding[];
}

const STATUS_RANK_WEIGHT: Record<SquadMemberStanding['status'], number> = {
  verified: 0,
  active: 1,
  slashed: 2,
};

function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function shortenWalletTag(addr?: string | null): string {
  const clean = (addr || '').trim();
  if (!clean) return 'Unknown';
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
}

function formatShortTimeAgo(iso?: string): string {
  const ts = parseTimestampMs(iso);
  if (!ts) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function makeInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'AC';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function rankMembersByStatus(members: SquadMemberStanding[]): SquadMemberStanding[] {
  return [...members].sort((a, b) => {
    const statusDiff = STATUS_RANK_WEIGHT[a.status] - STATUS_RANK_WEIGHT[b.status];
    if (statusDiff !== 0) return statusDiff;
    if (b.checkinsCompleted !== a.checkinsCompleted) {
      return b.checkinsCompleted - a.checkinsCompleted;
    }
    if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
    return (b.likes || 0) + (b.fires || 0) - ((a.likes || 0) + (a.fires || 0));
  });
}

function resolvePoolMeta(
  squad: SquadPool,
  hydrated?: HydratedPoolDetail | null
): EnrichedPoolMeta {
  const durationDays = squad.durationDays ?? 7;
  const categoryLabel = squad.categoryLabel || `Community Pool · ${durationDays}-Day Cycle`;
  const description =
    squad.description ||
    `Daily accountability pool requiring every member to stake $${squad.stakeAmount} ${squad.token} and verify live camera proof before ${squad.alarmTimeLabel}. Members who beat the daily cutoff keep 100% of their stake and split the slashed bonus pot from anyone who misses.`;
  const verificationRule =
    squad.verificationRule ||
    `15-min live AI camera check-in window before ${squad.alarmTimeLabel} · Randomized object or action prompt with Ed25519 oracle attestation.`;
  const slashRule =
    squad.token === 'SKR'
      ? 'Verified members reclaim 100% principal + pro-rata share of slashed stakes (0% SKR protocol fee).'
      : 'Verified members reclaim 100% principal + pro-rata share of slashed stakes (1.5% USDC protocol fee).';

  let rawMembers: SquadMemberStanding[] = [];
  if (hydrated && hydrated.members.length > 0) {
    rawMembers = hydrated.members;
  } else if (squad.members && squad.members.length > 0) {
    rawMembers = squad.members;
  } else {
    rawMembers = squad.feed.map((f, index) => ({
      id: `derived-${f.id}`,
      memberName: f.memberName,
      initials: f.initials,
      status: f.status === 'missed' ? 'slashed' : 'verified',
      checkinsCompleted:
        f.status === 'missed'
          ? Math.max(1, Math.floor(durationDays / 3))
          : Math.min(durationDays, Math.max(1, durationDays - index)),
      totalDays: durationDays,
      streakDays: f.streak,
      stakedAmount: squad.stakeAmount,
      lastProofLabel:
        f.status === 'missed'
          ? `Missed deadline · ${f.itemVerified}`
          : `${f.itemVerified} · ${f.timeLabel}`,
      slashedAmount: f.status === 'missed' ? (f.slashedAmount ?? squad.stakeAmount) : undefined,
      likes: f.likes,
      fires: f.fires,
    }));
  }

  return {
    categoryLabel,
    description,
    verificationRule,
    durationDays,
    slashRule,
    members: rankMembersByStatus(rawMembers),
  };
}

export const SquadsView: React.FC<SquadsViewProps> = ({
  squads,
  walletPubkey,
  exploreRefreshKey = 0,
  pinnedListingId = null,
  onToggleReaction,
  onOpenCreateCommunity,
  onOpenSquadLobby,
  onOpenTrackPool,
  onOpenHunt,
  onNotify,
  onSelectTemplateToStake,
}) => {
  // Unified "All Live" tab comes first per product design
  const [section, setSection] = useState<ExploreSection>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [tokenFilter, setTokenFilter] = useState<TokenFilter>('all');
  const [walletScope, setWalletScope] = useState<WalletScopeFilter>('all');
  const [feedSort, setFeedSort] = useState<'recent' | 'popular'>('recent');
  const [openedPoolId, setOpenedPoolId] = useState<string | null>(null);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [leaderboardFilter, setLeaderboardFilter] = useState<LeaderboardFilter>('all');
  const [poolRightView, setPoolRightView] = useState<PoolRightView>('leaderboard');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [joiningHuntId, setJoiningHuntId] = useState<string | null>(null);

  // Unified synced public Explore catalog state
  const [serverPools, setServerPools] = useState<
    Array<SquadPool & { isStarter?: boolean; createdAtMs?: number }>
  >([]);
  const [publicTrackPools, setPublicTrackPools] = useState<ExploreTrackPool[]>([]);
  const [exploreHunts, setExploreHunts] = useState<ExploreGeoHunt[]>([]);
  const [serverLiveFeed, setServerLiveFeed] = useState<LiveCheckinRecord[]>([]);
  const [reactedServerIds, setReactedServerIds] = useState<Record<string, boolean>>({});
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hydratedDetail, setHydratedDetail] = useState<Record<string, HydratedPoolDetail>>({});
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchExploreCatalog = useCallback(async (silent = false) => {
    if (!silent) {
      setRefreshing(true);
    }
    try {
      const resp = await fetch('/api/explore/public', { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as ExplorePublicResponse;

      if (Array.isArray(data.habitPools)) {
        const mapped: Array<SquadPool & { isStarter?: boolean; createdAtMs?: number }> =
          data.habitPools.map((p) => {
            const period = p.alarmHour >= 12 ? 'PM' : 'AM';
            const h12 = p.alarmHour % 12 === 0 ? 12 : p.alarmHour % 12;
            const timeLabel = `${String(h12).padStart(2, '0')}:${String(p.alarmMinute).padStart(2, '0')} ${period}`;
            const lobbyUrl = buildSquadLobbyUrl(p.id);
            const creator = (p.creatorWallet || p.creatorPubkey || '').trim();
            const participantWallets = Array.from(
              new Set([creator, ...(Array.isArray(p.participantWallets) ? p.participantWallets : [])].filter(Boolean))
            );
            return {
              id: p.id,
              name: p.title,
              creatorPubkey: creator || undefined,
              participantWallets,
              categoryLabel: `Community Pool · ${p.totalDays || 7}-Day Cycle`,
              description:
                p.environmentHint ||
                `Live accountability pool staking $${p.stakeAmount} ${p.tokenSymbol} before ${timeLabel} daily.`,
              durationDays: p.totalDays || 7,
              alarmTimeLabel: timeLabel,
              alarmHour: p.alarmHour,
              alarmMinute: p.alarmMinute,
              stakeAmount: p.stakeAmount,
              token: p.tokenSymbol === 'SKR' ? 'SKR' : 'USDC',
              memberCount: Math.max(1, p.participantCount || participantWallets.length || 1),
              checkedInPct: 92,
              totalPot: Math.max(p.stakeAmount, p.totalStaked || p.stakeAmount),
              slashedPot: p.slashedPotAvailable || 0,
              blinkUrl: lobbyUrl,
              lobbyUrl,
              feed: [],
              isStarter: Boolean(p.isStarter),
              createdAtMs: parseTimestampMs(p.createdAt),
            };
          });
        setServerPools(mapped);
      }

      if (Array.isArray(data.trackPools)) {
        setPublicTrackPools(
          data.trackPools
            .filter((p) => p.visibility === 'community')
            .map((p) => {
              const creator = (p.creatorWallet || p.creatorPubkey || '').trim();
              const participantWallets = Array.from(
                new Set([
                  creator,
                  ...(Array.isArray(p.participantWallets) ? p.participantWallets : []),
                  ...(Array.isArray(p.participants)
                    ? p.participants.map((part) => part.walletPubkey)
                    : []),
                ].filter(Boolean))
              );
              return {
                ...p,
                creatorWallet: creator,
                participantWallets,
              };
            })
        );
      }

      if (Array.isArray(data.hunts)) {
        setExploreHunts(
          data.hunts
            .filter((h) => h.isPublic)
            .map((h) => {
              const creator = (h.creatorWallet || '').trim();
              const participantWallets = Array.from(
                new Set([
                  creator,
                  ...(Array.isArray(h.participantWallets) ? h.participantWallets : []),
                  ...(Array.isArray(h.participants) ? h.participants : []),
                ].filter(Boolean))
              );
              return {
                ...h,
                creatorWallet: creator,
                participants: participantWallets,
                participantWallets,
              };
            })
        );
      }

      if (Array.isArray(data.liveFeed)) {
        setServerLiveFeed(data.liveFeed);
      }
    } catch {
      // Fallback smoothly to any already loaded or local state without crashing UI
    } finally {
      setCatalogLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load + instant re-sync when user creates a public listing anywhere in app
  useEffect(() => {
    void fetchExploreCatalog(false);
  }, [fetchExploreCatalog, exploreRefreshKey]);

  // When a newly created listing is pinned, surface it immediately at top of All Live
  useEffect(() => {
    if (!pinnedListingId) return;
    setSection('all');
    setSearchQuery('');
    setTokenFilter('all');
    setWalletScope('all');
    setOpenedPoolId(null);
  }, [pinnedListingId]);

  // Live 15s background polling & window focus refresh
  useEffect(() => {
    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchExploreCatalog(true);
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchExploreCatalog(true);
      }
    }, 15_000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
      window.clearInterval(intervalId);
    };
  }, [fetchExploreCatalog]);

  // Hydrate full live participants & check-ins when a user opens an inline pool detail view
  useEffect(() => {
    setAboutExpanded(false);
    if (!openedPoolId) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });

    let cancelled = false;
    setLoadingDetail(true);
    fetch(`/api/pools/${encodeURIComponent(openedPoolId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            pool?: { totalDays?: number; stakeAmount?: number };
            participants?: Array<{
              id: string;
              userPubkey: string;
              displayName: string;
              stakedAmount: number;
              checkinsCompleted: number;
              streakDays: number;
              isSlashed: boolean;
            }>;
            checkins?: LiveCheckinRecord[];
          } | null
        ) => {
          if (cancelled || !data) return;
          const totalDays = data.pool?.totalDays || 7;
          const mappedMembers: SquadMemberStanding[] = (data.participants || []).map((p) => {
            const walletHint =
              p.userPubkey.length > 8
                ? `${p.userPubkey.slice(0, 4)}...${p.userPubkey.slice(-4)}`
                : p.userPubkey;
            return {
              id: p.id,
              memberName: p.displayName || walletHint,
              initials: makeInitials(p.displayName || walletHint),
              walletHint,
              status: p.isSlashed ? 'slashed' : p.checkinsCompleted > 0 ? 'verified' : 'active',
              checkinsCompleted: p.checkinsCompleted,
              totalDays,
              streakDays: p.streakDays,
              stakedAmount: p.stakedAmount,
              lastProofLabel: p.isSlashed
                ? 'Missed cutoff · Stake slashed to winners pot'
                : p.checkinsCompleted > 0
                  ? `${p.checkinsCompleted} verified check-in${p.checkinsCompleted === 1 ? '' : 's'}`
                  : 'Staked · Awaiting next check-in window',
              slashedAmount: p.isSlashed ? p.stakedAmount : undefined,
            };
          });
          const mappedFeed: SquadFeedItem[] = (data.checkins || []).map((c) => ({
            id: c.id,
            memberName: c.memberName,
            initials: c.initials,
            timeLabel: formatShortTimeAgo(c.createdAt),
            streak: c.streak,
            itemVerified: c.targetPrompt,
            status: c.status,
            slashedAmount: c.slashedAmount,
            likes: c.likes,
            fires: c.fires,
          }));
          setHydratedDetail((prev) => ({
            ...prev,
            [openedPoolId]: { members: mappedMembers, feed: mappedFeed },
          }));
        }
      )
      .catch(() => {
        // Keep local fallback metadata
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [openedPoolId]);

  // Merge authoritative live server pools + locally synced user pools (never legacy demo IDs), newest first
  const mergedSquads = useMemo(() => {
    const cleanWallet = (walletPubkey || '').trim();
    const byId = new Map<string, SquadPool & { isStarter?: boolean; createdAtMs?: number }>();
    for (const sp of serverPools) {
      if (LEGACY_DEMO_HABIT_IDS.has(sp.id)) continue;
      byId.set(sp.id, { ...sp, isStarter: false });
    }
    for (const s of squads) {
      if (LEGACY_DEMO_HABIT_IDS.has(s.id)) continue;
      const existing = byId.get(s.id);
      if (existing) {
        const mergedWallets = Array.from(
          new Set([
            ...(existing.participantWallets || []),
            ...(s.participantWallets || []),
            ...(existing.creatorPubkey ? [existing.creatorPubkey] : []),
            ...(s.creatorPubkey ? [s.creatorPubkey] : []),
          ].filter(Boolean))
        );
        byId.set(s.id, {
          ...existing,
          creatorPubkey: existing.creatorPubkey || s.creatorPubkey,
          participantWallets: mergedWallets,
          feed: existing.feed.length > 0 ? existing.feed : s.feed,
        });
      } else {
        const canonicalUrl = buildSquadLobbyUrl(s.id);
        const creator = s.creatorPubkey || cleanWallet || undefined;
        const participantWallets = Array.from(
          new Set([
            ...(s.participantWallets || []),
            ...(creator ? [creator] : []),
          ].filter(Boolean))
        );
        byId.set(s.id, {
          ...s,
          creatorPubkey: creator,
          participantWallets,
          blinkUrl: canonicalUrl,
          lobbyUrl: canonicalUrl,
          isStarter: false,
          createdAtMs: Date.now(),
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      if (pinnedListingId) {
        if (a.id === pinnedListingId && b.id !== pinnedListingId) return -1;
        if (b.id === pinnedListingId && a.id !== pinnedListingId) return 1;
      }
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });
  }, [squads, serverPools, walletPubkey, pinnedListingId]);

  const q = searchQuery.trim().toLowerCase();
  const cleanViewerWallet = (walletPubkey || '').trim();

  const matchesWalletOwnership = useCallback(
    (creator?: string | null, participants?: string[]) => {
      if (walletScope === 'all') return true;
      if (!cleanViewerWallet) return false;
      const cleanCreator = (creator || '').trim();
      const walletList = participants || [];
      if (walletScope === 'created') {
        return cleanCreator === cleanViewerWallet;
      }
      return cleanCreator === cleanViewerWallet || walletList.includes(cleanViewerWallet);
    },
    [walletScope, cleanViewerWallet]
  );

  const filteredHabitPools = useMemo(() => {
    return mergedSquads.filter((s) => {
      if (tokenFilter !== 'all' && s.token !== tokenFilter) return false;
      if (!matchesWalletOwnership(s.creatorPubkey, s.participantWallets)) return false;
      if (!q) return true;
      const meta = resolvePoolMeta(s);
      return (
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.token.toLowerCase().includes(q) ||
        s.alarmTimeLabel.toLowerCase().includes(q) ||
        meta.description.toLowerCase().includes(q) ||
        meta.categoryLabel.toLowerCase().includes(q) ||
        (s.creatorPubkey?.toLowerCase().includes(q) ?? false) ||
        (s.participantWallets?.some((w) => w.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [mergedSquads, q, tokenFilter, matchesWalletOwnership]);

  const filteredPublicTrackPools = useMemo(() => {
    return [...publicTrackPools]
      .filter((p) => {
        if (tokenFilter !== 'all' && p.tokenSymbol !== tokenFilter) return false;
        const wallets =
          p.participantWallets || p.participants.map((part) => part.walletPubkey);
        if (!matchesWalletOwnership(p.creatorWallet || p.creatorPubkey, wallets)) return false;
        if (!q) return true;
        const meta = ACCOUNTABILITY_TRACKS[p.category];
        return (
          p.title.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          p.tokenSymbol.toLowerCase().includes(q) ||
          meta.label.toLowerCase().includes(q) ||
          meta.shortLabel.toLowerCase().includes(q) ||
          (p.creatorPubkey?.toLowerCase().includes(q) ?? false) ||
          wallets.some((w) => w.toLowerCase().includes(q)) ||
          (p.gymLocationName?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (pinnedListingId) {
          if (a.id === pinnedListingId && b.id !== pinnedListingId) return -1;
          if (b.id === pinnedListingId && a.id !== pinnedListingId) return 1;
        }
        return parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
      });
  }, [publicTrackPools, q, tokenFilter, matchesWalletOwnership, pinnedListingId]);

  const filteredExploreHunts = useMemo(() => {
    return [...exploreHunts]
      .filter((h) => {
        if (tokenFilter !== 'all' && h.tokenSymbol !== tokenFilter) return false;
        const wallets = h.participantWallets || h.participants || [];
        if (!matchesWalletOwnership(h.creatorWallet, wallets)) return false;
        if (!q) return true;
        return (
          h.title.toLowerCase().includes(q) ||
          h.id.toLowerCase().includes(q) ||
          h.landmarkName.toLowerCase().includes(q) ||
          h.loreHint.toLowerCase().includes(q) ||
          h.tokenSymbol.toLowerCase().includes(q) ||
          h.creatorWallet.toLowerCase().includes(q) ||
          wallets.some((w) => w.toLowerCase().includes(q)) ||
          (h.arAsset?.brandName?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (pinnedListingId) {
          if (a.id === pinnedListingId && b.id !== pinnedListingId) return -1;
          if (b.id === pinnedListingId && a.id !== pinnedListingId) return 1;
        }
        return parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
      });
  }, [exploreHunts, q, tokenFilter, matchesWalletOwnership, pinnedListingId]);

  const filteredPacks = useMemo(() => {
    return EXPLORE_HABIT_PACKS.filter((p) => {
      if (tokenFilter !== 'all' && p.preset.token !== tokenFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q)
      );
    });
  }, [q, tokenFilter]);

  // Unified "All Live" items: 100% real user-created public listings, pinned first then newest first
  const unifiedLiveItems = useMemo<UnifiedExploreItem[]>(() => {
    const items: UnifiedExploreItem[] = [
      ...filteredHabitPools.map((habit) => ({
        key: `habit:${habit.id}`,
        kind: 'habit' as const,
        isStarter: false,
        createdAtMs: habit.createdAtMs || 0,
        habit,
      })),
      ...filteredPublicTrackPools.map((track) => ({
        key: `track:${track.id}`,
        kind: 'track' as const,
        isStarter: false,
        createdAtMs: parseTimestampMs(track.createdAt),
        track,
      })),
      ...filteredExploreHunts.map((hunt) => ({
        key: `hunt:${hunt.id}`,
        kind: 'hunt' as const,
        isStarter: false,
        createdAtMs: parseTimestampMs(hunt.createdAt),
        hunt,
      })),
    ];

    return items.sort((a, b) => {
      if (pinnedListingId) {
        const aId = a.habit?.id || a.track?.id || a.hunt?.id;
        const bId = b.habit?.id || b.track?.id || b.hunt?.id;
        if (aId === pinnedListingId && bId !== pinnedListingId) return -1;
        if (bId === pinnedListingId && aId !== pinnedListingId) return 1;
      }
      return b.createdAtMs - a.createdAtMs;
    });
  }, [filteredHabitPools, filteredPublicTrackPools, filteredExploreHunts, pinnedListingId]);

  // Merge live server check-ins + local squad feed items (deduped by id)
  const allFeedEntries = useMemo(() => {
    const byId = new Map<
      string,
      SquadFeedItem & {
        squadId: string;
        squadName: string;
        stakeAmount: number;
        token: TokenType;
        source: 'server' | 'local';
        createdAtMs: number;
      }
    >();

    for (const item of serverLiveFeed) {
      byId.set(item.id, {
        id: item.id,
        memberName: item.memberName,
        initials: item.initials || makeInitials(item.memberName),
        timeLabel: formatShortTimeAgo(item.createdAt),
        streak: item.streak,
        itemVerified: item.targetPrompt,
        status: item.status,
        slashedAmount: item.slashedAmount,
        likes: item.likes,
        fires: item.fires,
        userLiked: Boolean(reactedServerIds[`${item.id}:like`]),
        userFired: Boolean(reactedServerIds[`${item.id}:fire`]),
        squadId: item.poolId,
        squadName: item.poolTitle || 'Community Pool',
        stakeAmount: item.slashedAmount || 10,
        token: item.tokenSymbol === 'SKR' ? 'SKR' : 'USDC',
        source: 'server',
        createdAtMs: parseTimestampMs(item.createdAt),
      });
    }

    for (const sq of squads) {
      for (const item of sq.feed) {
        if (!byId.has(item.id)) {
          byId.set(item.id, {
            ...item,
            squadId: sq.id,
            squadName: sq.name,
            stakeAmount: sq.stakeAmount,
            token: sq.token,
            source: 'local',
            createdAtMs: 0,
          });
        }
      }
    }

    const combined = Array.from(byId.values()).filter((f) => {
      if (tokenFilter !== 'all' && f.token !== tokenFilter) return false;
      if (!q) return true;
      return (
        f.memberName.toLowerCase().includes(q) ||
        f.itemVerified.toLowerCase().includes(q) ||
        f.squadName.toLowerCase().includes(q)
      );
    });

    if (feedSort === 'popular') {
      return [...combined].sort((a, b) => b.likes + b.fires - (a.likes + a.fires));
    }
    return [...combined].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [serverLiveFeed, squads, q, tokenFilter, feedSort, reactedServerIds]);

  const activeSquad = useMemo(
    () => (openedPoolId ? mergedSquads.find((s) => s.id === openedPoolId) || null : null),
    [mergedSquads, openedPoolId]
  );

  const activeHydrated = openedPoolId ? hydratedDetail[openedPoolId] || null : null;

  const activePoolMeta = useMemo(
    () => (activeSquad ? resolvePoolMeta(activeSquad, activeHydrated) : null),
    [activeSquad, activeHydrated]
  );

  const activeDetailFeed = useMemo(() => {
    if (activeHydrated && activeHydrated.feed.length > 0) return activeHydrated.feed;
    return activeSquad?.feed || [];
  }, [activeHydrated, activeSquad]);

  const rankedMembers = activePoolMeta?.members || [];
  const verifiedMemberCount = rankedMembers.filter((m) => m.status === 'verified').length;
  const activeMemberCount = rankedMembers.filter((m) => m.status === 'active').length;
  const slashedMemberCount = rankedMembers.filter((m) => m.status === 'slashed').length;
  const estBonusPerWinner =
    activeSquad && verifiedMemberCount + activeMemberCount > 0
      ? activeSquad.slashedPot / Math.max(1, verifiedMemberCount + activeMemberCount)
      : 0;

  const filteredLeaderboardMembers = useMemo(() => {
    if (leaderboardFilter === 'all') return rankedMembers;
    return rankedMembers.filter((m) => m.status === leaderboardFilter);
  }, [rankedMembers, leaderboardFilter]);

  const shareOrCopy = async (key: string, title: string, text: string, url: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url });
        return;
      }
    } catch {
      // fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyBlink = (squad: SquadPool) =>
    shareOrCopy(
      squad.id,
      `Join ${squad.name} on Actake`,
      `Stake $${squad.stakeAmount} ${squad.token} for ${squad.alarmTimeLabel} daily wake-up proof:`,
      buildSquadLobbyUrl(squad.id)
    );

  const handleCopyTrackPoolLink = (tp: StepStakePool) =>
    shareOrCopy(
      `track:${tp.id}`,
      `Join ${tp.title} on Actake`,
      `Stake $${tp.stakeAmount} ${tp.tokenSymbol} in this public Track Pool:`,
      buildTrackPoolUrl(tp.id)
    );

  const handleCopyHuntLink = (hunt: GeoHuntRecord) =>
    shareOrCopy(
      `hunt:${hunt.id}`,
      `Join ${hunt.title} GeoDrop on Actake`,
      `Find the ${hunt.rewardPerChest} ${hunt.tokenSymbol} AR drop near ${hunt.landmarkName}:`,
      buildHuntUrl(hunt.id)
    );

  const handleDirectJoinAndHunt = async (hunt: ExploreGeoHunt) => {
    const alreadyJoined = Boolean(walletPubkey && hunt.participants.includes(walletPubkey));
    if (!walletPubkey || alreadyJoined) {
      onOpenHunt?.(hunt.id);
      return;
    }

    setJoiningHuntId(hunt.id);
    try {
      const resp = await fetch(`/api/hunts/${encodeURIComponent(hunt.id)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletPubkey }),
      });
      const data = (await resp.json()) as { hunt?: GeoHuntRecord; error?: string };
      if (resp.ok && data.hunt) {
        setExploreHunts((prev) =>
          prev.map((item) =>
            item.id === data.hunt!.id ? { ...data.hunt!, isStarter: item.isStarter } : item
          )
        );
        onNotify?.(
          'success',
          `Joined ${hunt.title}`,
          'Opening live GPS radar & AR hunting viewport.'
        );
      }
      onOpenHunt?.(hunt.id);
    } catch {
      // Still open the hunt so user can retry or inspect on map
      onOpenHunt?.(hunt.id);
    } finally {
      setJoiningHuntId(null);
    }
  };

  const handleFeedReaction = async (
    item: (typeof allFeedEntries)[number],
    kind: 'like' | 'fire'
  ) => {
    if (item.source === 'local') {
      onToggleReaction(item.squadId, item.id, kind);
      return;
    }
    const key = `${item.id}:${kind}`;
    if (reactedServerIds[key]) return;
    setReactedServerIds((prev) => ({ ...prev, [key]: true }));
    setServerLiveFeed((prev) =>
      prev.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              likes: kind === 'like' ? entry.likes + 1 : entry.likes,
              fires: kind === 'fire' ? entry.fires + 1 : entry.fires,
            }
          : entry
      )
    );
    try {
      const resp = await fetch(`/api/checkins/${encodeURIComponent(item.id)}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      if (resp.ok) {
        const counts = (await resp.json()) as { likes?: number; fires?: number };
        setServerLiveFeed((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  likes: counts.likes ?? entry.likes,
                  fires: counts.fires ?? entry.fires,
                }
              : entry
          )
        );
      }
    } catch {
      // optimistic increment stays cleanly
    }
  };

  const renderWalletIdentityRow = (
    listingId: string,
    creatorWallet?: string | null,
    participantWallets?: string[]
  ) => {
    const cleanCreator = (creatorWallet || '').trim();
    const isCreator = Boolean(cleanViewerWallet && cleanCreator && cleanCreator === cleanViewerWallet);
    const isJoined =
      isCreator ||
      Boolean(cleanViewerWallet && participantWallets?.includes(cleanViewerWallet));
    const isPinned = Boolean(pinnedListingId && listingId === pinnedListingId);

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <span
          title={cleanCreator || listingId}
          className={`font-mono font-semibold inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
            isCreator
              ? 'bg-[#FFF3EC] border-[#F6C8AF] text-[#C84D16]'
              : 'bg-[#F8F3EF] border-[#EAE0D8] text-[#5B5551]'
          }`}
        >
          <span>{isCreator ? 'Created by You' : 'Creator'}</span>
          {cleanCreator && (
            <>
              <span className="opacity-70">·</span>
              <span>{shortenWalletTag(cleanCreator)}</span>
            </>
          )}
        </span>

        {isPinned ? (
          <span className="px-2 py-0.5 rounded-full bg-[#F16A2E] text-white font-bold">
            Just Published
          </span>
        ) : isJoined && !isCreator ? (
          <span className="px-2 py-0.5 rounded-full bg-[#EEF9F1] border border-[#BBF7D0] text-[#15803D] font-bold">
            Joined
          </span>
        ) : null}
      </div>
    );
  };

  const renderHabitCard = (sq: SquadPool & { isStarter?: boolean }) => {
    const sqMeta = resolvePoolMeta(sq);
    const dailySplit = calculateDailyPayoutBreakdown({
      totalStake: sq.stakeAmount,
      totalDays: sqMeta.durationDays,
      token: sq.token,
      visibility: 'community',
    });
    const isPinned = Boolean(pinnedListingId && sq.id === pinnedListingId);
    return (
      <div
        key={`habit-${sq.id}`}
        className={`actake-card p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-[#F16A2E]/65 hover:shadow-[0_14px_32px_rgba(241,106,46,0.08)] transition-all ${
          isPinned ? 'ring-2 ring-[#F16A2E]/60 border-[#F16A2E]/60' : ''
        }`}
      >
        <div className="space-y-3">
          {renderWalletIdentityRow(sq.id, sq.creatorPubkey, sq.participantWallets)}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="text-[#F16A2E]">Habit Stake</span>
                <span className="text-[#C8B9AF]">·</span>
                <span className="text-[#6B6663]">
                  {sqMeta.durationDays === 1 ? '1-Day' : `${sqMeta.durationDays}d`} ·{' '}
                  {sq.alarmTimeLabel}
                </span>
              </div>
              <h3 className="font-display text-lg font-extrabold text-[#111114] mt-1 leading-snug">
                {sq.name}
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 bg-[#FFF0E6] text-[#D95319]">
              Live · {sq.memberCount} joined
            </span>
          </div>

          <p className="text-xs text-[#6B6663] leading-relaxed line-clamp-2">
            {sqMeta.description}
          </p>

          <div className="grid grid-cols-2 gap-2 pt-0.5 tabular-nums">
            <div className="rounded-xl bg-[#FFF8F4] border border-[#F2E3DA] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#877F7A]">Buy-In</div>
              <div className="text-xs font-extrabold text-[#111114] mt-0.5 font-mono">
                ${sq.stakeAmount} {sq.token}
              </div>
              <div className="text-[10px] font-mono text-[#16A34A] font-semibold mt-0.5">
                ${dailySplit.baseDailyPrincipal.toFixed(2)}/day
              </div>
            </div>
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#991B1B]">Pool Pot</div>
              <div className="text-xs font-extrabold text-[#DC2626] mt-0.5 font-mono">
                ${sq.totalPot} · +${sq.slashedPot}
              </div>
              <div className="text-[10px] text-[#991B1B] mt-0.5 inline-flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>{sq.memberCount} staked</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#F4ECE7] flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSquadLobby(sq.id)}
            className="flex-1 min-h-[42px] px-4 rounded-full bg-[#111114] hover:bg-[#F16A2E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>Join &amp; Stake</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenedPoolId(sq.id);
              setLeaderboardFilter('all');
              setPoolRightView('leaderboard');
            }}
            className="min-h-[42px] px-3.5 rounded-full bg-[#FFF8F4] border border-[#EFE2D9] hover:border-[#111114] text-[#111114] text-xs font-bold transition-colors whitespace-nowrap"
          >
            Details
          </button>
          <button
            type="button"
            onClick={() => void handleCopyBlink(sq)}
            aria-label={copiedId === sq.id ? 'Pool link copied' : 'Share pool link'}
            title={buildSquadLobbyUrl(sq.id)}
            className="w-10 h-10 rounded-full bg-white border border-[#EFE2D9] hover:border-[#F16A2E] text-[#111114] flex items-center justify-center shrink-0 transition-colors"
          >
            {copiedId === sq.id ? (
              <Check className="w-4 h-4 text-[#16A34A]" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    );
  };

  const renderTrackPoolCard = (tp: ExploreTrackPool) => {
    const meta = ACCOUNTABILITY_TRACKS[tp.category];
    const TrackIcon =
      tp.category === 0 ? Footprints : tp.category === 1 ? Dumbbell : BookOpen;
    const isPinned = Boolean(pinnedListingId && tp.id === pinnedListingId);
    const trackWallets =
      tp.participantWallets || tp.participants.map((part) => part.walletPubkey);
    return (
      <div
        key={`track-${tp.id}`}
        className={`actake-card p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-[#F16A2E]/65 hover:shadow-[0_14px_32px_rgba(241,106,46,0.08)] transition-all ${
          isPinned ? 'ring-2 ring-[#F16A2E]/60 border-[#F16A2E]/60' : ''
        }`}
      >
        <div className="space-y-3">
          {renderWalletIdentityRow(tp.id, tp.creatorWallet || tp.creatorPubkey, trackWallets)}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#F16A2E] inline-flex items-center gap-1.5">
                <TrackIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {meta.shortLabel} Track Pool · {tp.durationDays === 1 ? 'Once' : `${tp.durationDays}d`}
                </span>
              </div>
              <h3 className="font-display text-lg font-extrabold text-[#111114] mt-1 leading-snug">
                {tp.title}
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 bg-[#FFF0E6] text-[#D95319]">
              Live · {tp.totalParticipants} joined
            </span>
          </div>

          <p className="text-xs text-[#6B6663] leading-relaxed">
            Daily target:{' '}
            <strong className="text-[#111114] font-mono">
              {tp.targetMetric.toLocaleString()} {meta.unitShort}
            </strong>
            {tp.gymLocationName ? ` · ${tp.gymLocationName}` : ''}
          </p>

          <div className="grid grid-cols-2 gap-2 pt-0.5 tabular-nums">
            <div className="rounded-xl bg-[#FFF8F4] border border-[#F2E3DA] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#877F7A]">Buy-In</div>
              <div className="text-xs font-extrabold text-[#111114] mt-0.5 font-mono">
                ${tp.stakeAmount} {tp.tokenSymbol}
              </div>
              <div className="text-[10px] font-mono text-[#16A34A] font-semibold mt-0.5">
                ${tp.dailyPrincipal.toFixed(2)}/day
              </div>
            </div>
            <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#166534]">Bonus Pot</div>
              <div className="text-xs font-extrabold text-[#16A34A] mt-0.5 font-mono">
                +${tp.forfeitedVaultBalance.toFixed(2)} {tp.tokenSymbol}
              </div>
              <div className="text-[10px] text-[#166534] mt-0.5 inline-flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>
                  {tp.activeParticipants}/{tp.totalParticipants} active
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#F4ECE7] flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenTrackPool?.(tp.id)}
            className="flex-1 min-h-[42px] px-4 rounded-full bg-[#111114] hover:bg-[#F16A2E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>Join Track Pool</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleCopyTrackPoolLink(tp)}
            aria-label={copiedId === `track:${tp.id}` ? 'Track pool link copied' : 'Share track pool link'}
            title={buildTrackPoolUrl(tp.id)}
            className="w-10 h-10 rounded-full bg-white border border-[#EFE2D9] hover:border-[#F16A2E] text-[#111114] flex items-center justify-center shrink-0 transition-colors"
          >
            {copiedId === `track:${tp.id}` ? (
              <Check className="w-4 h-4 text-[#16A34A]" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    );
  };

  const renderHuntCard = (hunt: ExploreGeoHunt) => {
    const participantWallets = hunt.participantWallets || hunt.participants || [];
    const alreadyJoined = Boolean(
      cleanViewerWallet &&
        (hunt.creatorWallet === cleanViewerWallet || participantWallets.includes(cleanViewerWallet))
    );
    const isJoining = joiningHuntId === hunt.id;
    const isDepleted = hunt.claimsRemaining <= 0;
    const isPinned = Boolean(pinnedListingId && hunt.id === pinnedListingId);

    return (
      <div
        key={`hunt-${hunt.id}`}
        className={`actake-card p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-[#F16A2E]/65 hover:shadow-[0_14px_32px_rgba(241,106,46,0.08)] transition-all ${
          isPinned ? 'ring-2 ring-[#F16A2E]/60 border-[#F16A2E]/60' : ''
        }`}
      >
        <div className="space-y-3">
          {renderWalletIdentityRow(hunt.id, hunt.creatorWallet, participantWallets)}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#F16A2E] inline-flex items-center gap-1.5 max-w-full">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">AR Hunt · {hunt.landmarkName}</span>
              </div>
              <h3 className="font-display text-lg font-extrabold text-[#111114] mt-1 leading-snug">
                {hunt.title}
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 bg-[#FFF0E6] text-[#D95319]">
              Live · {participantWallets.length}{' '}
              {participantWallets.length === 1 ? 'hunter' : 'hunters'}
            </span>
          </div>

          <p className="text-xs text-[#6B6663] leading-relaxed line-clamp-2">
            {hunt.loreHint}
          </p>

          <div className="grid grid-cols-2 gap-2 pt-0.5 tabular-nums">
            <div className="rounded-xl bg-[#FFF8F4] border border-[#F2E3DA] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#877F7A]">Reward / Chest</div>
              <div className="text-xs font-extrabold text-[#111114] mt-0.5 font-mono">
                {hunt.tokenSymbol === 'USDC' ? '$' : ''}
                {hunt.rewardPerChest} {hunt.tokenSymbol}
              </div>
              <div className="text-[10px] text-[#6B6663] mt-0.5">
                {hunt.radiusMeters}m AR geofence
              </div>
            </div>
            <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-2">
              <div className="text-[10px] font-semibold text-[#166534]">Chests Left</div>
              <div className="text-xs font-extrabold text-[#16A34A] mt-0.5 font-mono">
                {hunt.claimsRemaining}/{hunt.totalChests} open
              </div>
              <div className="text-[10px] text-[#166534] mt-0.5 inline-flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>{hunt.participants.length} hunters</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#F4ECE7] flex items-center gap-2">
          <button
            type="button"
            disabled={isJoining}
            onClick={() => void handleDirectJoinAndHunt(hunt)}
            className="flex-1 min-h-[42px] px-4 rounded-full bg-[#F16A2E] hover:bg-[#DC5A20] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {isJoining ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Compass className="w-3.5 h-3.5" />
            )}
            <span>
              {isDepleted
                ? 'Inspect Hunt Map'
                : alreadyJoined
                  ? 'Continue Hunting'
                  : 'Join & Start Hunting'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyHuntLink(hunt)}
            aria-label={copiedId === `hunt:${hunt.id}` ? 'Hunt link copied' : 'Share hunt link'}
            title={buildHuntUrl(hunt.id)}
            className="w-10 h-10 rounded-full bg-white border border-[#EFE2D9] hover:border-[#F16A2E] text-[#111114] flex items-center justify-center shrink-0 transition-colors"
          >
            {copiedId === `hunt:${hunt.id}` ? (
              <Check className="w-4 h-4 text-[#16A34A]" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    );
  };

  const renderUnifiedCard = (item: UnifiedExploreItem) => {
    if (item.kind === 'habit' && item.habit) return renderHabitCard(item.habit);
    if (item.kind === 'track' && item.track) return renderTrackPoolCard(item.track);
    if (item.kind === 'hunt' && item.hunt) return renderHuntCard(item.hunt);
    return null;
  };

  // DEDICATED FULL-SCREEN POOL DETAIL SCREEN (opens when user clicks Details on a habit pool)
  if (activeSquad && activePoolMeta) {
    return (
      <div className="space-y-6 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setOpenedPoolId(null)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-white border border-[#EFE2D9] text-xs font-bold text-[#111114] hover:bg-[#FFF9F5] inline-flex items-center gap-2 transition-colors shadow-[0_4px_14px_rgba(24,20,18,0.04)]"
          >
            <ArrowLeft className="w-4 h-4 text-[#F16A2E]" />
            <span>Back to Explore</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyBlink(activeSquad)}
              aria-label={copiedId === activeSquad.id ? 'Pool link copied' : 'Copy & share pool app link'}
              title={buildSquadLobbyUrl(activeSquad.id)}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-[#EFE2D9] hover:border-[#F16A2E]/60 hover:bg-[#FFF9F5] text-[#111114] text-xs font-semibold inline-flex items-center gap-2 transition-colors shadow-[0_4px_14px_rgba(24,20,18,0.04)] shrink-0"
            >
              {copiedId === activeSquad.id ? (
                <>
                  <Check className="w-4 h-4 text-[#16A34A]" />
                  <span className="text-[#16A34A]">Copied Link</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-[#F16A2E]" />
                  <span className="font-mono text-[11px] max-w-[170px] truncate">
                    {buildSquadLobbyUrl(activeSquad.id).replace(/^https?:\/\//, '')}
                  </span>
                  <Share2 className="w-3.5 h-3.5 text-[#6B6663]" />
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenSquadLobby(activeSquad.id)}
              className="min-h-[44px] px-4 py-2 rounded-full bg-[#F16A2E] hover:bg-[#DC5A20] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <span>Join &amp; Stake</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <section className="relative overflow-hidden rounded-[28px] bg-[#141416] text-white p-6 sm:p-7 shadow-[0_14px_34px_rgba(17,17,20,0.18)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full actake-orb-glow opacity-30 blur-2xl"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <MascotDisplay
                variant="obsidian"
                size="md"
                floating
                alt={`${activeSquad.name} Mascot`}
              />
              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-bold text-[#F16A2E]">
                  {activePoolMeta.categoryLabel} · Daily {activeSquad.alarmTimeLabel} Cutoff
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  {activeSquad.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm tabular-nums text-white/85">
                  <span className="font-bold text-[#4ADE80]">
                    ${activeSquad.totalPot.toFixed(0)} {activeSquad.token} Pot
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    ${activeSquad.stakeAmount} {activeSquad.token} Entry
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#FCA5A5]">
                    +${activeSquad.slashedPot.toFixed(0)} Slashed Bonus
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeSquad.memberCount} Members</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 self-start lg:self-center">
              <span className="px-3.5 py-1.5 rounded-full bg-[#16A34A]/20 border border-[#16A34A]/35 text-[#4ADE80] font-mono text-xs font-extrabold tabular-nums">
                {activeSquad.checkedInPct}% verified today
              </span>
            </div>
          </div>
        </section>

        <section className="actake-card overflow-hidden">
          <button
            type="button"
            aria-expanded={aboutExpanded}
            onClick={() => setAboutExpanded((prev) => !prev)}
            className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FFF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-2xl bg-[#FFF2EA] text-[#F16A2E] flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-extrabold text-[#111114]">
                  What This Pool Is About
                </div>
                <p className="text-xs text-[#6B6663] truncate">
                  {aboutExpanded
                    ? 'Pool rules, verification window & payout breakdown'
                    : 'Tap to read pool rules, daily cutoff & slashing split'}
                </p>
              </div>
            </div>

            <span className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#FFF4EE] text-[#F16A2E] text-xs font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              <span>{aboutExpanded ? 'Collapse' : 'Read more'}</span>
              {aboutExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>

          {aboutExpanded && (
            <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-[#F4ECE7] space-y-5">
              <p className="text-xs sm:text-sm text-[#4F4A47] leading-relaxed">
                {activePoolMeta.description}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-[#FFF8F4] border border-[#F2E3DA] p-4 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#F16A2E] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#111114] mb-0.5">Daily Cutoff &amp; Proof</div>
                    <p className="text-[#6B6663] leading-relaxed">
                      {activePoolMeta.verificationRule}
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl bg-[#FFF8F4] border border-[#F2E3DA] p-4 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#111114] mb-0.5">Payout &amp; Slashing</div>
                    <p className="text-[#6B6663] leading-relaxed">{activePoolMeta.slashRule}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="actake-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#F4ECE7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#F16A2E] inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Ranked by Member Status &amp; Consistency</span>
                </div>
                <h2 className="font-display text-lg font-extrabold text-[#111114] mt-0.5">
                  {activeSquad.name} Leaderboard
                </h2>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-full bg-[#FFF8F4] border border-[#EFE2D9]">
                <button
                  type="button"
                  onClick={() => setPoolRightView('leaderboard')}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-colors ${
                    poolRightView === 'leaderboard'
                      ? 'bg-[#111114] text-white'
                      : 'text-[#6B6663] hover:text-[#111114]'
                  }`}
                >
                  Leaderboard ({rankedMembers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPoolRightView('feed')}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-colors ${
                    poolRightView === 'feed'
                      ? 'bg-[#111114] text-white'
                      : 'text-[#6B6663] hover:text-[#111114]'
                  }`}
                >
                  Live Proofs ({activeDetailFeed.length})
                </button>
              </div>
            </div>

            {poolRightView === 'leaderboard' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${rankedMembers.length})` },
                      { id: 'verified', label: `Verified (${verifiedMemberCount})` },
                      { id: 'active', label: `Active (${activeMemberCount})` },
                      { id: 'slashed', label: `Slashed (${slashedMemberCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLeaderboardFilter(f.id)}
                      className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-bold transition-colors border ${
                        leaderboardFilter === f.id
                          ? 'bg-[#111114] border-[#111114] text-white'
                          : 'bg-white border-[#EFE2D9] text-[#6B6663] hover:text-[#111114]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {loadingDetail && (
                  <span className="text-[11px] text-[#877F7A] inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Syncing members...</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {poolRightView === 'leaderboard' ? (
            filteredLeaderboardMembers.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs font-semibold text-[#6B6663]">
                  {rankedMembers.length === 0
                    ? 'Be the first member to stake and claim the #1 spot in this pool.'
                    : `No members currently in the “${leaderboardFilter}” status group.`}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    rankedMembers.length === 0
                      ? onOpenSquadLobby(activeSquad.id)
                      : setLeaderboardFilter('all')
                  }
                  className="min-h-[38px] px-4 rounded-full bg-[#FFF4EE] text-xs font-bold text-[#F16A2E] hover:bg-[#FFE5D6] transition-colors"
                >
                  {rankedMembers.length === 0 ? 'Join & Stake Now' : 'Show Full Leaderboard'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F6EFEA]">
                {filteredLeaderboardMembers.map((member) => {
                  const globalRank =
                    rankedMembers.findIndex((m) => m.id === member.id) + 1;
                  const completionPct = Math.min(
                    100,
                    Math.round((member.checkinsCompleted / Math.max(1, member.totalDays)) * 100)
                  );
                  const isTopWinner = member.status !== 'slashed' && globalRank <= 3;

                  return (
                    <div
                      key={member.id}
                      className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition-colors ${
                        member.status === 'slashed'
                          ? 'bg-[#FEF2F2]/45'
                          : globalRank === 1
                            ? 'bg-[#FFFBEB]/55'
                            : ''
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 font-mono text-xs font-extrabold tabular-nums ${
                            member.status === 'slashed'
                              ? 'bg-[#FEE2E2] text-[#DC2626]'
                              : globalRank === 1
                                ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
                                : globalRank === 2
                                  ? 'bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]'
                                  : globalRank === 3
                                    ? 'bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA]'
                                    : 'bg-[#FFF8F4] text-[#6B6663] border border-[#F2E3DA]'
                          }`}
                        >
                          {member.status !== 'slashed' && globalRank === 1 ? (
                            <Crown className="w-4 h-4" />
                          ) : isTopWinner ? (
                            <Award className="w-4 h-4" />
                          ) : (
                            `#${globalRank}`
                          )}
                        </div>

                        <div
                          className={`w-10 h-10 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                            member.status === 'verified'
                              ? 'bg-[#111114] text-white'
                              : member.status === 'active'
                                ? 'bg-[#FFF2EA] text-[#F16A2E] border border-[#F16A2E]/25'
                                : 'bg-[#FEE2E2] text-[#991B1B]'
                          }`}
                        >
                          {member.initials}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-[#111114] truncate">
                              {member.memberName}
                            </span>
                            {member.walletHint && (
                              <span className="text-[11px] font-mono text-[#877F7A]">
                                {member.walletHint}
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                member.status === 'verified'
                                  ? 'bg-[#ECFDF5] text-[#15803D]'
                                  : member.status === 'active'
                                    ? 'bg-[#FFF7ED] text-[#C2410C]'
                                    : 'bg-[#FEE2E2] text-[#DC2626]'
                              }`}
                            >
                              {member.status === 'verified' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : member.status === 'active' ? (
                                <Clock className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3 h-3" />
                              )}
                              <span>
                                {member.status === 'verified'
                                  ? 'Verified'
                                  : member.status === 'active'
                                    ? 'Active'
                                    : 'Slashed'}
                              </span>
                            </span>
                          </div>

                          <div
                            className={`text-xs truncate ${
                              member.status === 'slashed'
                                ? 'text-[#B91C1C] font-medium'
                                : 'text-[#6B6663]'
                            }`}
                          >
                            {member.lastProofLabel}
                          </div>

                          <div className="flex items-center gap-2 pt-0.5 max-w-[220px]">
                            <div className="h-1.5 flex-1 rounded-full bg-[#F3E7DF] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  member.status === 'slashed'
                                    ? 'bg-[#EF4444]'
                                    : member.status === 'verified'
                                      ? 'bg-[#16A34A]'
                                      : 'bg-[#F16A2E]'
                                }`}
                                style={{ width: `${completionPct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono font-bold text-[#6B6663] tabular-nums shrink-0">
                              {member.checkinsCompleted}/{member.totalDays}d
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 pl-12 sm:pl-0 shrink-0 tabular-nums">
                        {member.status === 'slashed' ? (
                          <>
                            <div className="text-xs font-extrabold text-[#DC2626]">
                              -${(member.slashedAmount ?? member.stakedAmount).toFixed(2)}{' '}
                              {activeSquad.token}
                            </div>
                            <div className="text-[11px] font-semibold text-[#991B1B]">
                              Forfeited to pot
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-xs font-extrabold text-[#16A34A]">
                              +${estBonusPerWinner.toFixed(2)} est. split
                            </div>
                            <div className="text-[11px] font-semibold text-[#F16A2E] inline-flex items-center gap-1">
                              <Flame className="w-3 h-3" />
                              <span>{member.streakDays}d streak</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : activeDetailFeed.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-xs font-semibold text-[#6B6663]">
                No live camera check-ins recorded for this pool yet.
              </p>
              <button
                type="button"
                onClick={() => onOpenSquadLobby(activeSquad.id)}
                className="min-h-[38px] px-4 rounded-full bg-[#FFF4EE] text-xs font-bold text-[#F16A2E] hover:bg-[#FFE5D6] transition-colors"
              >
                Join &amp; Submit First Proof
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F6EFEA]">
              {activeDetailFeed.map((item) => (
                <div key={item.id} className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                          item.status === 'verified'
                            ? 'bg-[#111114] text-white'
                            : 'bg-[#FEE2E2] text-[#991B1B]'
                        }`}
                      >
                        {item.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#111114] flex flex-wrap items-center gap-1.5">
                          <span>{item.memberName}</span>
                          <span className="text-[#A09A96] font-normal">·</span>
                          <span className="text-xs font-mono text-[#6B6663] tabular-nums">
                            {item.timeLabel}
                          </span>
                        </div>
                        <div
                          className={`text-xs mt-0.5 ${
                            item.status === 'missed'
                              ? 'text-[#DC2626] font-semibold'
                              : 'text-[#6B6663]'
                          }`}
                        >
                          {item.status === 'missed'
                            ? `Missed deadline · -$${(item.slashedAmount ?? activeSquad.stakeAmount).toFixed(2)} slashed to pool`
                            : item.itemVerified}
                        </div>
                      </div>
                    </div>
                    {item.status === 'verified' ? (
                      <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Explore Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <MascotDisplay
            variant="medallion"
            size="md"
            floating
            alt="Actake Community Mascot"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F16A2E]">
              Live Public Stakes, Track Pools &amp; AR GeoDrops
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111114] tracking-tight">
              Explore Everything
            </h1>
            <p className="text-sm text-[#6B6663] mt-0.5">
              Join public habit stakes, step &amp; gym track pools, and real-world AR hunts published by the community.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void fetchExploreCatalog(false)}
            aria-label="Refresh public Explore listings"
            title="Refresh live listings"
            className="w-11 h-11 rounded-full bg-white border border-[#EFE2D9] hover:border-[#111114] text-[#111114] flex items-center justify-center transition-colors shadow-[0_4px_14px_rgba(24,20,18,0.04)]"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#F16A2E]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenCreateCommunity}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#111114] hover:bg-[#F16A2E] text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Public Pool</span>
          </button>
        </div>
      </div>

      {/* Search + Wallet Scope + Token Filter + Unified Category Tabs (All Live First) */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#877F7A] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search stakes, track pools, AR hunts, or wallet..."
              aria-label="Search public stakes, track pools, AR hunts, or creator wallet"
              className="w-full min-h-[44px] pl-11 pr-10 rounded-full bg-white border border-[#EFE2D9] text-sm text-[#111114] placeholder:text-[#9A938E] shadow-[0_4px_14px_rgba(24,20,18,0.04)] focus:outline-none focus:border-[#F16A2E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-8 h-8 rounded-full hover:bg-[#FFF4EE] flex items-center justify-center text-[#877F7A] hover:text-[#111114] absolute right-1.5 top-1/2 -translate-y-1/2 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <div
              role="group"
              aria-label="Filter by your wallet ownership"
              className="inline-flex items-center p-1 rounded-full bg-white border border-[#EFE2D9] shadow-[0_4px_14px_rgba(24,20,18,0.04)]"
            >
              {(
                [
                  { id: 'all', label: 'Everyone' },
                  { id: 'created', label: 'Created' },
                  { id: 'joined', label: 'Joined' },
                ] as const
              ).map((scopeOpt) => (
                <button
                  key={scopeOpt.id}
                  type="button"
                  onClick={() => setWalletScope(scopeOpt.id)}
                  className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                    walletScope === scopeOpt.id
                      ? 'bg-[#F16A2E] text-white'
                      : 'text-[#6B6663] hover:text-[#111114]'
                  }`}
                >
                  {scopeOpt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center p-1 rounded-full bg-white border border-[#EFE2D9] shadow-[0_4px_14px_rgba(24,20,18,0.04)]">
              {(['all', 'USDC', 'SKR'] as const).map((tk) => (
                <button
                  key={tk}
                  type="button"
                  onClick={() => setTokenFilter(tk)}
                  className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                    tokenFilter === tk
                      ? 'bg-[#111114] text-white'
                      : 'text-[#6B6663] hover:text-[#111114]'
                  }`}
                >
                  {tk === 'all' ? 'All Tokens' : tk}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="inline-flex items-center p-1 rounded-full bg-white border border-[#EFE2D9] shadow-[0_4px_14px_rgba(24,20,18,0.04)] overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: `All Live (${unifiedLiveItems.length})` },
              { id: 'habits', label: `Habit Stakes (${filteredHabitPools.length})` },
              { id: 'tracks', label: `Track Pools (${filteredPublicTrackPools.length})` },
              { id: 'hunts', label: `AR Hunts (${filteredExploreHunts.length})` },
              { id: 'feed', label: `Social Feed (${allFeedEntries.length})` },
              { id: 'templates', label: `Templates (${filteredPacks.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                section === tab.id
                  ? 'bg-[#F16A2E] text-white'
                  : 'text-[#6B6663] hover:text-[#111114]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1 (DEFAULT): ALL LIVE — 100% REAL ON-CHAIN VERIFIED PUBLIC LISTINGS */}
      {section === 'all' &&
        (catalogLoading && unifiedLiveItems.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="actake-card p-6 space-y-4">
                <div className="h-4 w-32 rounded-lg actake-skeleton" />
                <div className="h-6 w-3/4 rounded-lg actake-skeleton" />
                <div className="h-12 w-full rounded-xl actake-skeleton" />
                <div className="h-11 w-full rounded-full actake-skeleton" />
              </div>
            ))}
          </div>
        ) : unifiedLiveItems.length === 0 ? (
          <EmptyState
            showMascot
            title={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'No Matching Live Listings'
                : 'No Live Public Pools Yet'
            }
            description={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'No public stakes, track pools, or AR hunts match your current search or filters.'
                : 'Every listing here is real and verified on Solana Devnet. Publish the first Public Habit Stake, Track Pool, or AR GeoDrop Hunt so anyone can discover and join it.'
            }
            ctaLabel={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'Reset Filters'
                : 'Create Public Pool'
            }
            onCta={() => {
              if (q || tokenFilter !== 'all' || walletScope !== 'all') {
                setSearchQuery('');
                setTokenFilter('all');
                setWalletScope('all');
              } else {
                onOpenCreateCommunity();
              }
            }}
          />
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#111114] inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F16A2E]" />
                <span>Live Verified Community Listings ({unifiedLiveItems.length})</span>
              </h2>
              <span className="text-xs text-[#6B6663]">Wallet-bound · Newest first</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {unifiedLiveItems.map((item) => renderUnifiedCard(item))}
            </div>
          </div>
        ))}

      {/* TAB 2: PUBLIC HABIT STAKES */}
      {section === 'habits' &&
        (filteredHabitPools.length === 0 ? (
          <EmptyState
            showMascot
            title="No Matching Habit Stakes"
            description={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'No public habit stakes match your filters.'
                : 'Publish a Public Habit Stake and invite others to stake alongside you.'
            }
            ctaLabel={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'Reset Filters'
                : 'Create Public Pool'
            }
            onCta={() => {
              if (q || tokenFilter !== 'all' || walletScope !== 'all') {
                setSearchQuery('');
                setTokenFilter('all');
                setWalletScope('all');
              } else {
                onOpenCreateCommunity();
              }
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredHabitPools.map((sq) => renderHabitCard(sq))}
          </div>
        ))}

      {/* TAB 3: PUBLIC TRACK POOLS (STEPS / GYM / STUDY) */}
      {section === 'tracks' &&
        (filteredPublicTrackPools.length === 0 ? (
          <EmptyState
            showMascot
            title="No Matching Track Pools"
            description={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'No public Steps, Gym, or Study Track Pools match your filters.'
                : 'Create a Public Track Pool from the Create tab to make it joinable here.'
            }
            ctaLabel={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'Reset Filters'
                : 'Create Public Pool'
            }
            onCta={() => {
              if (q || tokenFilter !== 'all' || walletScope !== 'all') {
                setSearchQuery('');
                setTokenFilter('all');
                setWalletScope('all');
              } else {
                onOpenCreateCommunity();
              }
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPublicTrackPools.map((tp) => renderTrackPoolCard(tp))}
          </div>
        ))}

      {/* TAB 4: PUBLIC AR GEODROPS HUNTS */}
      {section === 'hunts' &&
        (catalogLoading && exploreHunts.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="actake-card p-6 space-y-4">
                <div className="h-4 w-32 rounded-lg actake-skeleton" />
                <div className="h-6 w-3/4 rounded-lg actake-skeleton" />
                <div className="h-12 w-full rounded-xl actake-skeleton" />
                <div className="h-11 w-full rounded-full actake-skeleton" />
              </div>
            ))}
          </div>
        ) : filteredExploreHunts.length === 0 ? (
          <EmptyState
            icon={<MapPin className="w-5 h-5" />}
            title="No Matching AR GeoDrops"
            description={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'No public AR hunts match your filters.'
                : 'No public GeoDrops hunts are live right now. Drop the first AR chest on the Hunts tab.'
            }
            ctaLabel={
              q || tokenFilter !== 'all' || walletScope !== 'all'
                ? 'Reset Filters'
                : 'Open Hunts Directory'
            }
            onCta={() => {
              if (q || tokenFilter !== 'all' || walletScope !== 'all') {
                setSearchQuery('');
                setTokenFilter('all');
                setWalletScope('all');
              } else {
                onOpenHunt?.('');
              }
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredExploreHunts.map((hunt) => renderHuntCard(hunt))}
          </div>
        ))}

      {/* TAB 5: LIVE COMMUNITY SOCIAL FEED */}
      {section === 'feed' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFeedSort('recent')}
              className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors border ${
                feedSort === 'recent'
                  ? 'bg-[#111114] border-[#111114] text-white'
                  : 'bg-white border-[#EFE2D9] text-[#6B6663] hover:text-[#111114]'
              }`}
            >
              Recent Proofs
            </button>
            <button
              type="button"
              onClick={() => setFeedSort('popular')}
              className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors border ${
                feedSort === 'popular'
                  ? 'bg-[#111114] border-[#111114] text-white'
                  : 'bg-white border-[#EFE2D9] text-[#6B6663] hover:text-[#111114]'
              }`}
            >
              Popular
            </button>
          </div>

          {allFeedEntries.length === 0 ? (
            <EmptyState
              icon={<Flame className="w-5 h-5" />}
              title="No Community Proofs Found"
              description={
                q || tokenFilter !== 'all'
                  ? 'No verified check-ins match your current filters.'
                  : 'Live community check-ins appear here as soon as members beat their alarms.'
              }
              ctaLabel={q || tokenFilter !== 'all' ? 'Reset Filters' : 'Browse Live Pools'}
              onCta={() => {
                if (q || tokenFilter !== 'all') {
                  setSearchQuery('');
                  setTokenFilter('all');
                } else {
                  setSection('all');
                }
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allFeedEntries.map((item) => (
                <div key={`${item.squadId}-${item.id}`} className="actake-card p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                          item.status === 'verified'
                            ? 'bg-[#111114] text-white'
                            : 'bg-[#FEE2E2] text-[#991B1B]'
                        }`}
                      >
                        {item.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#111114] truncate">
                          {item.memberName}
                        </div>
                        <div className="text-xs text-[#6B6663] truncate">
                          {item.squadName} · {item.timeLabel}
                        </div>
                      </div>
                    </div>
                    {item.status === 'verified' ? (
                      <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#FFF8F4] border border-[#F4E6DD] p-3.5 text-xs text-[#111114]">
                    {item.status === 'missed'
                      ? `Missed deadline · -$${(item.slashedAmount ?? item.stakeAmount).toFixed(2)} ${item.token} slashed`
                      : `${item.itemVerified} · ${item.streak} day streak verified`}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenSquadLobby(item.squadId)}
                      className="min-h-[38px] text-xs font-bold text-[#F16A2E] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Join Pool</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    {item.status === 'verified' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleFeedReaction(item, 'like')}
                          className={`min-h-[38px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums ${
                            item.userLiked
                              ? 'bg-[#FFF0E6] text-[#F16A2E]'
                              : 'bg-[#FFF8F4] text-[#6B6663]'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>{item.likes}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleFeedReaction(item, 'fire')}
                          className={`min-h-[38px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums ${
                            item.userFired
                              ? 'bg-[#FFF0E6] text-[#F16A2E]'
                              : 'bg-[#FFF8F4] text-[#6B6663]'
                          }`}
                        >
                          <Flame className="w-3.5 h-3.5" />
                          <span>{item.fires}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: HABIT TEMPLATES */}
      {section === 'templates' &&
        (filteredPacks.length === 0 ? (
          <EmptyState
            icon={<Compass className="w-5 h-5" />}
            title="No Matching Habit Templates"
            description="No starter templates match your filters. Reset filters to browse all routines."
            ctaLabel="Reset Filters"
            onCta={() => {
              setSearchQuery('');
              setTokenFilter('all');
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPacks.map((pack) => (
              <div
                key={pack.id}
                className="actake-card p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#F16A2E] inline-flex items-center gap-1">
                      {pack.group === 'Trending' ? (
                        <Flame className="w-3.5 h-3.5" />
                      ) : pack.group === 'Recommended' ? (
                        <Sparkles className="w-3.5 h-3.5" />
                      ) : (
                        <Compass className="w-3.5 h-3.5" />
                      )}
                      {pack.group}
                    </span>
                    <span className="text-[#6B6663] tabular-nums">{pack.membersLabel}</span>
                  </div>

                  <h3 className="font-display text-lg font-extrabold text-[#111114]">
                    {pack.title}
                  </h3>
                  <p className="text-xs text-[#6B6663] leading-relaxed">{pack.subtitle}</p>
                </div>

                <div className="pt-3 border-t border-[#F4ECE7] flex items-center justify-between gap-3">
                  <div className="text-xs font-mono font-bold text-[#111114] tabular-nums">
                    ${pack.preset.amount} {pack.preset.token}
                    <span className="text-[#877F7A] font-sans font-normal">
                      {' '}
                      · {String(pack.preset.alarmHour).padStart(2, '0')}:
                      {String(pack.preset.alarmMinute).padStart(2, '0')}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTemplateToStake(pack.preset)}
                    className="min-h-[42px] px-4 py-1.5 rounded-full bg-[#111114] hover:bg-[#F16A2E] text-white text-xs font-bold transition-colors whitespace-nowrap"
                  >
                    Stake &amp; Join
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
};
