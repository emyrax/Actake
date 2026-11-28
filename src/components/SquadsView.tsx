import React, { useEffect, useMemo, useState } from 'react';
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
  Globe,
  Info,
  Link2,
  MapPin,
  Plus,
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
import { SquadMemberStanding, SquadPool, TokenType } from '../types/actake';
import { GeoHuntRecord } from '../types/geodrops';
import {
  ACCOUNTABILITY_TRACKS,
  type StepStakePool,
} from '../features/accountability-pools/types';
import { buildHuntUrl, buildSquadBlinkUrl, buildSquadLobbyUrl } from '../solana/actakeEscrow';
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
  onToggleReaction: (squadId: string, feedId: string, kind: 'like' | 'fire') => void;
  onOpenCreateCommunity: () => void;
  onOpenSquadLobby: (poolId: string) => void;
  onOpenTrackPool?: (poolId: string) => void;
  onOpenHunt?: (huntId: string) => void;
  onSelectTemplateToStake: (preset: ExploreHabitPreset) => void;
}

type ExploreSection = 'templates' | 'feed' | 'hunts' | 'community';
type LeaderboardFilter = 'all' | 'verified' | 'active' | 'slashed';
type PoolRightView = 'leaderboard' | 'feed';
type PoolKindFilter = 'all' | 'habit' | 'track';

interface HabitPack {
  id: string;
  group: 'Recommended' | 'Trending' | 'Template';
  title: string;
  subtitle: string;
  membersLabel: string;
  preset: ExploreHabitPreset;
}

const EXPLORE_HABIT_PACKS: HabitPack[] = [
  {
    id: 'pack-sunrise-wake',
    group: 'Trending',
    title: '6:00 AM Sunrise Routine',
    subtitle: 'Beat the snooze button with a randomized morning household proof',
    membersLabel: '1,312 staked',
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
    membersLabel: '842 staked',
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
    membersLabel: '620 staked',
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
    membersLabel: '495 staked',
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
    membersLabel: '389 staked',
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
    membersLabel: '518 staked',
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

const KNOWN_POOL_DEFAULTS: Record<string, Partial<EnrichedPoolMeta>> = {
  'squad-7am-club': {
    categoryLabel: 'Morning Routine · 7-Day Sprint',
    description:
      'Built for students and early risers who want to kill the snooze button for good. Beat the 7:00 AM daily cutoff by scanning a randomized morning household item on live camera—anyone who sleeps through forfeits their $10 USDC stake directly into the winners’ bonus pot.',
    verificationRule:
      '15-min live AI camera window before 07:00 AM · Randomized morning item (mug, toothbrush, sink, window) · Live depth anti-cheat.',
    durationDays: 7,
    members: [
      {
        id: 'mem-sarah',
        memberName: 'Sarah',
        initials: 'SA',
        walletHint: 'Sara...9uE7',
        status: 'verified',
        checkinsCompleted: 7,
        totalDays: 7,
        streakDays: 32,
        stakedAmount: 10,
        lastProofLabel: 'Gym Dumbbell · 06:12 AM',
        likes: 11,
        fires: 7,
      },
      {
        id: 'mem-alex',
        memberName: 'Alex',
        initials: 'AL',
        walletHint: 'Alex...Club',
        status: 'verified',
        checkinsCompleted: 6,
        totalDays: 7,
        streakDays: 14,
        stakedAmount: 10,
        lastProofLabel: 'Toothbrush Scanned · 05:58 AM',
        likes: 8,
        fires: 5,
      },
      {
        id: 'mem-priya',
        memberName: 'Priya',
        initials: 'PR',
        walletHint: 'Priy...4mK2',
        status: 'verified',
        checkinsCompleted: 6,
        totalDays: 7,
        streakDays: 11,
        stakedAmount: 10,
        lastProofLabel: 'Coffee Mug Verified · 06:24 AM',
        likes: 6,
        fires: 4,
      },
      {
        id: 'mem-devon',
        memberName: 'Devon',
        initials: 'DE',
        walletHint: 'Devo...8vP1',
        status: 'active',
        checkinsCompleted: 5,
        totalDays: 7,
        streakDays: 5,
        stakedAmount: 10,
        lastProofLabel: 'Awaiting today’s 07:00 AM check-in',
      },
      {
        id: 'mem-marcus',
        memberName: 'Marcus',
        initials: 'MA',
        walletHint: 'Marc...5dF1',
        status: 'slashed',
        checkinsCompleted: 3,
        totalDays: 7,
        streakDays: 0,
        stakedAmount: 10,
        lastProofLabel: 'Missed deadline · No photo submitted',
        slashedAmount: 10,
      },
      {
        id: 'mem-kyle',
        memberName: 'Kyle',
        initials: 'KY',
        walletHint: 'Kyle...2rT9',
        status: 'slashed',
        checkinsCompleted: 2,
        totalDays: 7,
        streakDays: 0,
        stakedAmount: 10,
        lastProofLabel: 'Missed deadline · Snoozed past 07:00 AM',
        slashedAmount: 10,
      },
    ],
  },
  'squad-skr-builders': {
    categoryLabel: 'Builders & Fitness · 14-Day Cycle',
    description:
      'High-conviction 6:00 AM accountability pool for Solana founders, engineers, and athletes staking $25 SKR at 0% protocol fee. Check in daily with a live workout or desk-ready camera proof to keep your principal and split every missed builder’s slashed SKR stake.',
    verificationRule:
      '15-min live AI camera window before 06:00 AM · Workout gear, coffee mug, or open study desk · 0% protocol fee on SKR.',
    durationDays: 14,
    members: [
      {
        id: 'mem-nina',
        memberName: 'Nina',
        initials: 'NI',
        walletHint: 'Nina...5tH2',
        status: 'verified',
        checkinsCompleted: 13,
        totalDays: 14,
        streakDays: 21,
        stakedAmount: 25,
        lastProofLabel: 'Coffee Mug Verified · 05:54 AM',
        likes: 6,
        fires: 9,
      },
      {
        id: 'mem-tomas',
        memberName: 'Tomas',
        initials: 'TO',
        walletHint: 'Toma...8kL4',
        status: 'verified',
        checkinsCompleted: 12,
        totalDays: 14,
        streakDays: 18,
        stakedAmount: 25,
        lastProofLabel: 'Kettlebell & Mat · 05:49 AM',
        likes: 5,
        fires: 7,
      },
      {
        id: 'mem-hana',
        memberName: 'Hana',
        initials: 'HA',
        walletHint: 'Hana...3xW9',
        status: 'verified',
        checkinsCompleted: 11,
        totalDays: 14,
        streakDays: 12,
        stakedAmount: 25,
        lastProofLabel: 'Notebook & Lamp · 05:57 AM',
        likes: 4,
        fires: 5,
      },
      {
        id: 'mem-omar',
        memberName: 'Omar',
        initials: 'OM',
        walletHint: 'Omar...7qR2',
        status: 'active',
        checkinsCompleted: 10,
        totalDays: 14,
        streakDays: 10,
        stakedAmount: 25,
        lastProofLabel: 'Locked in · Next check-in 06:00 AM',
      },
      {
        id: 'mem-jules',
        memberName: 'Jules',
        initials: 'JU',
        walletHint: 'Jule...1nV8',
        status: 'slashed',
        checkinsCompleted: 6,
        totalDays: 14,
        streakDays: 0,
        stakedAmount: 25,
        lastProofLabel: 'Missed 06:00 AM deadline · Slashed to pool',
        slashedAmount: 25,
      },
    ],
  },
};

const STATUS_RANK_WEIGHT: Record<SquadMemberStanding['status'], number> = {
  verified: 0,
  active: 1,
  slashed: 2,
};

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

function resolvePoolMeta(squad: SquadPool): EnrichedPoolMeta {
  const known = KNOWN_POOL_DEFAULTS[squad.id];
  const durationDays = squad.durationDays ?? known?.durationDays ?? 7;
  const categoryLabel =
    squad.categoryLabel || known?.categoryLabel || `Community Pool · ${durationDays}-Day Cycle`;
  const description =
    squad.description ||
    known?.description ||
    `Daily accountability pool requiring every member to stake $${squad.stakeAmount} ${squad.token} and verify live camera proof before ${squad.alarmTimeLabel}. Members who beat the daily cutoff keep 100% of their stake and split the slashed bonus pot from anyone who misses.`;
  const verificationRule =
    squad.verificationRule ||
    known?.verificationRule ||
    `15-min live AI camera check-in window before ${squad.alarmTimeLabel} · Randomized object or action prompt with Ed25519 oracle attestation.`;
  const slashRule =
    squad.token === 'SKR'
      ? 'Verified members reclaim 100% principal + pro-rata share of slashed stakes (0% SKR protocol fee).'
      : 'Verified members reclaim 100% principal + pro-rata share of slashed stakes (1.5% USDC protocol fee).';

  let rawMembers: SquadMemberStanding[] = [];
  if (squad.members && squad.members.length > 0) {
    rawMembers = squad.members;
  } else if (known?.members && known.members.length > 0) {
    rawMembers = known.members;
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
  onToggleReaction,
  onOpenCreateCommunity,
  onOpenSquadLobby,
  onOpenTrackPool,
  onOpenHunt,
  onSelectTemplateToStake,
}) => {
  // Templates tab comes first as the default Explore landing tab; Pools is the last tab
  const [section, setSection] = useState<ExploreSection>('templates');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedSort, setFeedSort] = useState<'recent' | 'popular'>('recent');
  const [openedPoolId, setOpenedPoolId] = useState<string | null>(null);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [leaderboardFilter, setLeaderboardFilter] = useState<LeaderboardFilter>('all');
  const [poolRightView, setPoolRightView] = useState<PoolRightView>('leaderboard');
  const [poolKindFilter, setPoolKindFilter] = useState<PoolKindFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Synced live server pools, public Track Pools & public GeoDrops AR Hunts so everyone can explore everything
  const [serverPools, setServerPools] = useState<SquadPool[]>([]);
  const [publicTrackPools, setPublicTrackPools] = useState<StepStakePool[]>([]);
  const [exploreHunts, setExploreHunts] = useState<GeoHuntRecord[]>([]);
  const [huntsLoading, setHuntsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/pools?type=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { pools?: Array<{
        id: string;
        title: string;
        tokenSymbol: TokenType;
        stakeAmount: number;
        totalDays: number;
        alarmHour: number;
        alarmMinute: number;
        totalStaked: number;
        participantCount: number;
        slashedPotAvailable: number;
        environmentHint?: string;
      }> } | null) => {
        if (cancelled || !data || !Array.isArray(data.pools)) return;
        const mapped: SquadPool[] = data.pools.map((p) => {
          const period = p.alarmHour >= 12 ? 'PM' : 'AM';
          const h12 = p.alarmHour % 12 === 0 ? 12 : p.alarmHour % 12;
          const timeLabel = `${String(h12).padStart(2, '0')}:${String(p.alarmMinute).padStart(2, '0')} ${period}`;
          const lobbyUrl = buildSquadLobbyUrl(p.id);
          return {
            id: p.id,
            name: p.title,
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
            memberCount: Math.max(1, p.participantCount || 1),
            checkedInPct: 92,
            totalPot: Math.max(p.stakeAmount, p.totalStaked || p.stakeAmount),
            slashedPot: p.slashedPotAvailable || 0,
            blinkUrl: lobbyUrl,
            lobbyUrl,
            feed: [],
          };
        });
        setServerPools(mapped);
      })
      .catch(() => {
        // fallback to local squads seamlessly
      });

    fetch('/api/hunts')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { hunts?: GeoHuntRecord[] } | null) => {
        if (cancelled) return;
        if (data && Array.isArray(data.hunts)) {
          setExploreHunts(data.hunts);
        }
        setHuntsLoading(false);
      })
      .catch(() => {
        if (!cancelled) setHuntsLoading(false);
      });

    fetch('/api/step-stake/pools?visibility=community')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { pools?: StepStakePool[] } | null) => {
        if (cancelled) return;
        if (data && Array.isArray(data.pools)) {
          setPublicTrackPools(data.pools.filter((p) => p.visibility === 'community'));
        }
      })
      .catch(() => {
        // leave empty if unavailable
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Merge local squads + live server pools (preserving rich local metadata while surfacing remote pools)
  const mergedSquads = useMemo(() => {
    const byId = new Map<string, SquadPool>();
    for (const s of squads) {
      const canonicalUrl = buildSquadLobbyUrl(s.id);
      byId.set(s.id, { ...s, blinkUrl: canonicalUrl, lobbyUrl: canonicalUrl });
    }
    for (const sp of serverPools) {
      const existing = byId.get(sp.id);
      if (existing) {
        byId.set(sp.id, {
          ...existing,
          memberCount: Math.max(existing.memberCount, sp.memberCount),
          totalPot: Math.max(existing.totalPot, sp.totalPot),
          slashedPot: Math.max(existing.slashedPot, sp.slashedPot),
          blinkUrl: buildSquadLobbyUrl(sp.id),
          lobbyUrl: buildSquadLobbyUrl(sp.id),
        });
      } else {
        byId.set(sp.id, sp);
      }
    }
    return Array.from(byId.values());
  }, [squads, serverPools]);

  useEffect(() => {
    setAboutExpanded(false);
    if (openedPoolId) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [openedPoolId]);

  const q = searchQuery.trim().toLowerCase();

  const filteredSquads = useMemo(() => {
    if (!q) return mergedSquads;
    return mergedSquads.filter((s) => {
      const meta = resolvePoolMeta(s);
      return (
        s.name.toLowerCase().includes(q) ||
        s.token.toLowerCase().includes(q) ||
        s.alarmTimeLabel.toLowerCase().includes(q) ||
        meta.description.toLowerCase().includes(q) ||
        meta.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [mergedSquads, q]);

  const filteredPublicTrackPools = useMemo(() => {
    if (!q) return publicTrackPools;
    return publicTrackPools.filter((p) => {
      const meta = ACCOUNTABILITY_TRACKS[p.category];
      return (
        p.title.toLowerCase().includes(q) ||
        p.tokenSymbol.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        meta.shortLabel.toLowerCase().includes(q) ||
        (p.gymLocationName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [publicTrackPools, q]);

  const filteredExploreHunts = useMemo(() => {
    if (!q) return exploreHunts;
    return exploreHunts.filter(
      (h) =>
        h.title.toLowerCase().includes(q) ||
        h.landmarkName.toLowerCase().includes(q) ||
        h.loreHint.toLowerCase().includes(q) ||
        h.tokenSymbol.toLowerCase().includes(q) ||
        (h.arAsset?.brandName?.toLowerCase().includes(q) ?? false)
    );
  }, [exploreHunts, q]);

  const filteredPacks = useMemo(() => {
    if (!q) return EXPLORE_HABIT_PACKS;
    return EXPLORE_HABIT_PACKS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q)
    );
  }, [q]);

  const activeSquad = useMemo(
    () => (openedPoolId ? mergedSquads.find((s) => s.id === openedPoolId) || null : null),
    [mergedSquads, openedPoolId]
  );

  const activePoolMeta = useMemo(
    () => (activeSquad ? resolvePoolMeta(activeSquad) : null),
    [activeSquad]
  );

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

  const allFeedEntries = useMemo(() => {
    const combined = squads.flatMap((sq) =>
      sq.feed.map((item) => ({
        ...item,
        squadId: sq.id,
        squadName: sq.name,
        stakeAmount: sq.stakeAmount,
        token: sq.token,
      }))
    );
    const matches = q
      ? combined.filter(
          (f) =>
            f.memberName.toLowerCase().includes(q) ||
            f.itemVerified.toLowerCase().includes(q) ||
            f.squadName.toLowerCase().includes(q)
        )
      : combined;
    if (feedSort === 'popular') {
      return [...matches].sort((a, b) => b.likes + b.fires - (a.likes + a.fires));
    }
    return matches;
  }, [squads, q, feedSort]);

  const handleCopyBlink = async (squad: SquadPool) => {
    const shareUrl = buildSquadLobbyUrl(squad.id);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Join ${squad.name} on Actake`,
          text: `Stake $${squad.stakeAmount} ${squad.token} for ${squad.alarmTimeLabel} daily wake-up proof:`,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(squad.id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // ignore
    }
  };

  const handleCopyHuntLink = async (hunt: GeoHuntRecord) => {
    const shareUrl = buildHuntUrl(hunt.id);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Join ${hunt.title} GeoDrop on Actake`,
          text: `Find the ${hunt.rewardPerChest} ${hunt.tokenSymbol} AR drop near ${hunt.landmarkName}:`,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(`hunt:${hunt.id}`);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // ignore
    }
  };

  // DEDICATED FULL-SCREEN POOL DETAIL SCREEN (opens when user clicks any pool)
  if (activeSquad && activePoolMeta) {
    return (
      <div className="space-y-6 pb-10">
        {/* Top Back Navigation & Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setOpenedPoolId(null)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-white border border-[#EFE2D9] text-xs font-bold text-[#111114] hover:bg-[#FFF9F5] inline-flex items-center gap-2 transition-colors shadow-[0_4px_14px_rgba(24,20,18,0.04)]"
          >
            <ArrowLeft className="w-4 h-4 text-[#F16A2E]" />
            <span>Back to Pools</span>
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
                  <span className="text-[#16A34A]">Copied App Link</span>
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
              <span>Join &amp; Check In</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dedicated Pool Hero Banner */}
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

        {/* 1st Component: Collapsible "About This Pool" (collapsed by default) */}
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
              {aboutExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center tabular-nums">
                <div className="rounded-2xl bg-[#FFF8F4] border border-[#F2E3DA] p-3.5">
                  <div className="text-[11px] font-semibold text-[#6B6663]">Total Pool Pot</div>
                  <div className="font-display text-lg font-extrabold text-[#111114] mt-0.5">
                    ${activeSquad.totalPot.toFixed(0)} {activeSquad.token}
                  </div>
                  <div className="text-[11px] text-[#877F7A]">
                    ${activeSquad.stakeAmount} entry · {activeSquad.memberCount} members
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5">
                  <div className="text-[11px] font-semibold text-[#991B1B]">
                    Slashed Bonus Pot
                  </div>
                  <div className="font-display text-lg font-extrabold text-[#DC2626] mt-0.5">
                    +${activeSquad.slashedPot.toFixed(0)} {activeSquad.token}
                  </div>
                  <div className="text-[11px] text-[#B91C1C]">
                    Est. +${estBonusPerWinner.toFixed(2)} / winner
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FFF8F4] border border-[#F2E3DA] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#6B6663]">Today’s Completion</span>
                    <span className="font-bold text-[#16A34A]">{activeSquad.checkedInPct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F7ECE6] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#16A34A] transition-all"
                      style={{ width: `${activeSquad.checkedInPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#877F7A]">
                    {activePoolMeta.durationDays}-day challenge cycle
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 2nd Component: Status-Ranked Pool Leaderboard + Live Proof Feed Toggle */}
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
                    Live Proofs ({activeSquad.feed.length})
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
                  <span className="text-[11px] text-[#877F7A]">
                    Verified → Active → Slashed
                  </span>
                </div>
              )}
            </div>

            {poolRightView === 'leaderboard' ? (
              filteredLeaderboardMembers.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-xs font-semibold text-[#6B6663]">
                    No members currently in the “{leaderboardFilter}” status group.
                  </p>
                  <button
                    type="button"
                    onClick={() => setLeaderboardFilter('all')}
                    className="min-h-[38px] px-4 rounded-full bg-[#FFF4EE] text-xs font-bold text-[#F16A2E] hover:bg-[#FFE5D6] transition-colors"
                  >
                    Show Full Leaderboard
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
                            title={`Rank #${globalRank}`}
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
            ) : (
              <div className="divide-y divide-[#F6EFEA]">
                {activeSquad.feed.map((item) => (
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
                            {item.status === 'verified' && item.streak > 0 && (
                              <>
                                <span className="text-[#A09A96] font-normal">·</span>
                                <span className="text-xs font-semibold text-[#F16A2E] tabular-nums">
                                  {item.streak}d streak
                                </span>
                              </>
                            )}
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

                      <div className="shrink-0">
                        {item.status === 'verified' ? (
                          <CheckCircle2 className="w-6 h-6 text-[#16A34A]" />
                        ) : (
                          <XCircle className="w-6 h-6 text-[#DC2626]" />
                        )}
                      </div>
                    </div>

                    {item.status === 'verified' && (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleReaction(activeSquad.id, item.id, 'like')}
                          className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors tabular-nums ${
                            item.userLiked
                              ? 'bg-[#FFF0E6] text-[#F16A2E]'
                              : 'bg-[#FFF8F4] text-[#6B6663] hover:text-[#111114]'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>{item.likes}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleReaction(activeSquad.id, item.id, 'fire')}
                          className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors tabular-nums ${
                            item.userFired
                              ? 'bg-[#FFF0E6] text-[#F16A2E]'
                              : 'bg-[#FFF8F4] text-[#6B6663] hover:text-[#111114]'
                          }`}
                        >
                          <Flame className="w-3.5 h-3.5" />
                          <span>{item.fires}</span>
                        </button>
                      </div>
                    )}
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
      {/* Explore & Community Header */}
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
              Explore Habits, Hunts, Feeds &amp; Pools
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111114] tracking-tight">
              Explore Everything
            </h1>
            <p className="text-sm text-[#6B6663] mt-0.5">
              Browse habit templates, live AR GeoDrops hunts, community proofs, and synced stake pools.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCreateCommunity}
          className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#111114] hover:bg-[#F16A2E] text-white text-xs font-bold inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Create Community Pool</span>
        </button>
      </div>

      {/* Search Bar with Clear Action + Unified Explore Tabs (Templates -> Social Feed -> AR Hunts -> Pools) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#877F7A] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates, AR hunts, landmarks, or pools..."
            aria-label="Search templates, AR hunts, landmarks, or pools"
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

        <div className="inline-flex items-center p-1 rounded-full bg-white border border-[#EFE2D9] shadow-[0_4px_14px_rgba(24,20,18,0.04)] self-start overflow-x-auto max-w-full">
          {(
            [
              { id: 'templates', label: `Templates (${filteredPacks.length})` },
              { id: 'feed', label: 'Social Feed' },
              { id: 'hunts', label: `AR Hunts (${filteredExploreHunts.length})` },
              {
                id: 'community',
                label: `Pools (${filteredSquads.length + filteredPublicTrackPools.length})`,
              },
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

      {/* SECTION 1 (FIRST TAB): TEMPLATES, RECOMMENDED & TRENDING HABITS */}
      {section === 'templates' &&
        (filteredPacks.length === 0 ? (
          <EmptyState
            icon={<Compass className="w-5 h-5" />}
            title="No Matching Habit Templates"
            description={`No starter templates match “${searchQuery}”. Clear the search box to browse all routines.`}
            ctaLabel="Clear Search"
            onCta={() => setSearchQuery('')}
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

      {/* SECTION 2: COMMUNITY SOCIAL FEED */}
      {section === 'feed' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFeedSort('recent')}
              className={`min-h-[42px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors border ${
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
              className={`min-h-[42px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors border ${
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
                q
                  ? `No verified check-ins match “${searchQuery}”.`
                  : 'Check-ins from your squads will appear here as soon as members beat their alarms.'
              }
              ctaLabel={q ? 'Clear Search' : 'Browse Community Pools'}
              onCta={() => (q ? setSearchQuery('') : setSection('community'))}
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
                      <span>View Pool Leaderboard</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    {item.status === 'verified' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleReaction(item.squadId, item.id, 'like')}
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
                          onClick={() => onToggleReaction(item.squadId, item.id, 'fire')}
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

      {/* SECTION 3: SYNCED GEODROPS AR HUNTS DIRECTORY */}
      {section === 'hunts' &&
        (huntsLoading && exploreHunts.length === 0 ? (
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
              q
                ? `No public AR hunts match “${searchQuery}”. Clear the search box to view all active drops.`
                : 'No public GeoDrops hunts are live right now. Head to the Hunts tab to drop the first one.'
            }
            ctaLabel={q ? 'Clear Search' : 'Open Hunts Directory'}
            onCta={() => (q ? setSearchQuery('') : onOpenHunt?.(''))}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredExploreHunts.map((hunt) => (
              <div
                key={hunt.id}
                className="actake-card p-6 flex flex-col justify-between gap-4 hover:border-[#F16A2E]/65 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F16A2E] inline-flex items-center gap-1.5 max-w-full">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{hunt.landmarkName}</span>
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-[#111114] mt-0.5 leading-snug">
                        {hunt.title}
                      </h3>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-display text-xl font-extrabold text-[#111114]">
                        {hunt.tokenSymbol === 'USDC' ? '$' : ''}
                        {hunt.rewardPerChest}
                        <span className="text-[11px] font-mono text-[#6B6663] ml-0.5">
                          {hunt.tokenSymbol}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6B6663]">per drop</div>
                    </div>
                  </div>

                  <p className="text-xs text-[#6B6663] leading-relaxed line-clamp-3">
                    {hunt.loreHint}
                  </p>

                  <div className="pt-2 border-t border-[#F4ECE7] flex items-center justify-between text-[11px] text-[#6B6663] tabular-nums">
                    <span className="font-mono font-semibold text-[#111114]">
                      {hunt.claimsRemaining}/{hunt.totalChests} left · {hunt.radiusMeters}m zone
                    </span>
                    <span>{hunt.participants.length} joined</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenHunt?.(hunt.id)}
                    className="flex-1 min-h-[44px] px-4 rounded-full bg-[#F16A2E] hover:bg-[#DC5A20] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Open Hunt Map</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyHuntLink(hunt)}
                    aria-label={copiedId === `hunt:${hunt.id}` ? 'Hunt link copied' : 'Share hunt app link'}
                    title={buildHuntUrl(hunt.id)}
                    className="w-11 h-11 rounded-full bg-white border border-[#EFE2D9] hover:border-[#F16A2E] text-[#111114] flex items-center justify-center shrink-0 transition-colors"
                  >
                    {copiedId === `hunt:${hunt.id}` ? (
                      <Check className="w-4 h-4 text-[#16A34A]" />
                    ) : (
                      <Share2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* SECTION 4 (LAST TAB): SCALABLE COMMUNITY POOLS DIRECTORY — PUBLIC HABIT STAKES + PUBLIC TRACK POOLS */}
      {section === 'community' && (
        <div className="space-y-5">
          {/* Sub-filter chips: All | Habit Stakes | Track Pools */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-full bg-white border border-[#EFE2D9] shadow-[0_4px_14px_rgba(24,20,18,0.04)]">
              {(
                [
                  {
                    id: 'all',
                    label: `All (${filteredSquads.length + filteredPublicTrackPools.length})`,
                  },
                  { id: 'habit', label: `Habit Stakes (${filteredSquads.length})` },
                  { id: 'track', label: `Track Pools (${filteredPublicTrackPools.length})` },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setPoolKindFilter(chip.id)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                    poolKindFilter === chip.id
                      ? 'bg-[#111114] text-white'
                      : 'text-[#6B6663] hover:text-[#111114]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {(poolKindFilter === 'all' &&
            filteredSquads.length === 0 &&
            filteredPublicTrackPools.length === 0) ||
          (poolKindFilter === 'habit' && filteredSquads.length === 0) ||
          (poolKindFilter === 'track' && filteredPublicTrackPools.length === 0) ? (
            <EmptyState
              showMascot
              title="No Matching Public Pools"
              description={
                q
                  ? `No public pools match “${searchQuery}”. Clear your search or launch a custom pool.`
                  : 'Launch a Public Habit Stake or Public Track Pool and invite friends on Solana.'
              }
              ctaLabel={q ? 'Clear Search' : 'Create Community Pool'}
              onCta={() => (q ? setSearchQuery('') : onOpenCreateCommunity())}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* Public Track Pools (Steps, Gym, Study) */}
              {(poolKindFilter === 'all' || poolKindFilter === 'track') &&
                filteredPublicTrackPools.map((tp) => {
                  const meta = ACCOUNTABILITY_TRACKS[tp.category];
                  const TrackIcon =
                    tp.category === 0 ? Footprints : tp.category === 1 ? Dumbbell : BookOpen;
                  return (
                    <button
                      key={`track-${tp.id}`}
                      type="button"
                      onClick={() => onOpenTrackPool?.(tp.id)}
                      className="actake-card group text-left p-6 flex flex-col justify-between gap-4 hover:border-[#F16A2E]/65 hover:shadow-[0_14px_32px_rgba(241,106,46,0.1)] transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[#F16A2E] inline-flex items-center gap-1.5">
                              <TrackIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Public {meta.shortLabel} Track ·{' '}
                                {tp.durationDays === 1 ? 'Once' : `${tp.durationDays}d`}
                              </span>
                            </div>
                            <h3 className="font-display text-lg font-extrabold text-[#111114] group-hover:text-[#F16A2E] transition-colors mt-0.5">
                              {tp.title}
                            </h3>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-[#FFF3EC] text-[#F16A2E] text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
                            <Globe className="w-3 h-3" />
                            <span>Public</span>
                          </span>
                        </div>

                        <p className="text-xs text-[#6B6663] leading-relaxed">
                          Daily target:{' '}
                          <strong className="text-[#111114] font-mono">
                            {tp.targetMetric.toLocaleString()} {meta.unitShort}
                          </strong>
                          {tp.gymLocationName ? ` · ${tp.gymLocationName}` : ''}
                        </p>

                        <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
                          <div className="rounded-xl bg-[#FFF8F4] border border-[#F2E3DA] px-3 py-2">
                            <div className="text-[10px] font-semibold text-[#877F7A]">
                              Buy-In · {tp.durationDays === 1 ? 'Once' : `${tp.durationDays}d`}
                            </div>
                            <div className="text-xs font-extrabold text-[#111114] mt-0.5 font-mono">
                              ${tp.stakeAmount} {tp.tokenSymbol}
                            </div>
                            <div className="text-[10px] font-mono text-[#16A34A] font-semibold mt-0.5">
                              ${tp.dailyPrincipal.toFixed(2)}/day unlock
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-2">
                            <div className="text-[10px] font-semibold text-[#166534]">
                              Forfeited Bonus Pot
                            </div>
                            <div className="text-xs font-extrabold text-[#16A34A] mt-0.5 font-mono">
                              +${tp.forfeitedVaultBalance.toFixed(2)} {tp.tokenSymbol}
                            </div>
                            <div className="text-[10px] text-[#166534] mt-0.5">
                              {tp.activeParticipants}/{tp.totalParticipants} survivors
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#F4ECE7] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#6B6663] font-medium tabular-nums inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#877F7A]" />
                          <span>{tp.totalParticipants} staked</span>
                        </span>
                        <span className="font-bold text-[#111114] group-hover:text-[#F16A2E] inline-flex items-center gap-1 transition-colors">
                          <span>Open &amp; Join Track Pool</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}

              {/* Public Habit Stake Pools */}
              {(poolKindFilter === 'all' || poolKindFilter === 'habit') &&
                filteredSquads.map((sq) => {
                  const sqMeta = resolvePoolMeta(sq);
                  const verifiedCount = sqMeta.members.filter((m) => m.status === 'verified').length;
                  const slashedCount = sqMeta.members.filter((m) => m.status === 'slashed').length;
                  const dailySplit = calculateDailyPayoutBreakdown({
                    totalStake: sq.stakeAmount,
                    totalDays: sqMeta.durationDays,
                    token: sq.token,
                    visibility: 'community',
                  });
                  return (
                    <button
                      key={sq.id}
                      type="button"
                      onClick={() => {
                        setOpenedPoolId(sq.id);
                        setLeaderboardFilter('all');
                        setPoolRightView('leaderboard');
                      }}
                      className="actake-card group text-left p-6 flex flex-col justify-between gap-4 hover:border-[#F16A2E]/65 hover:shadow-[0_14px_32px_rgba(241,106,46,0.1)] transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[#F16A2E]">
                              {sqMeta.categoryLabel}
                            </div>
                            <h3 className="font-display text-lg font-extrabold text-[#111114] group-hover:text-[#F16A2E] transition-colors mt-0.5">
                              {sq.name}
                            </h3>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#16A34A] text-[11px] font-bold tabular-nums shrink-0">
                            {sq.checkedInPct}% on time
                          </span>
                        </div>

                        <p className="text-xs text-[#6B6663] leading-relaxed line-clamp-3">
                          {sqMeta.description}
                        </p>

                        <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
                          <div className="rounded-xl bg-[#FFF8F4] border border-[#F2E3DA] px-3 py-2">
                            <div className="text-[10px] font-semibold text-[#877F7A]">
                              Buy-In · {sqMeta.durationDays === 1 ? 'Once' : `${sqMeta.durationDays}d`}
                            </div>
                            <div className="text-xs font-extrabold text-[#111114] mt-0.5 font-mono">
                              ${sq.stakeAmount} {sq.token}
                            </div>
                            <div className="text-[10px] font-mono text-[#16A34A] font-semibold mt-0.5">
                              ${dailySplit.baseDailyPrincipal.toFixed(2)}/day unlock
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2">
                            <div className="text-[10px] font-semibold text-[#991B1B]">
                              Pot · Slashed Bonus
                            </div>
                            <div className="text-xs font-extrabold text-[#DC2626] mt-0.5 font-mono">
                              ${sq.totalPot} · +${sq.slashedPot}
                            </div>
                            <div className="text-[10px] text-[#991B1B] mt-0.5">
                              {sq.token} pool
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-[#6B6663] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-[#F16A2E]" />
                              <span>Daily {sq.alarmTimeLabel}</span>
                            </span>
                            <span>
                              {verifiedCount} verified · {slashedCount} slashed
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#F7ECE6] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#16A34A]"
                              style={{ width: `${sq.checkedInPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#F4ECE7] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#6B6663] font-medium tabular-nums inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#877F7A]" />
                          <span>{sq.memberCount} members</span>
                        </span>
                        <span className="font-bold text-[#111114] group-hover:text-[#F16A2E] inline-flex items-center gap-1 transition-colors">
                          <span>View &amp; Join</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
