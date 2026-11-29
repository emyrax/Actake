import {
  AlarmSettings,
  GeoHuntZone,
  HabitCategory,
  HistoryEntry,
  SquadPool,
  StakeCommitment,
} from '../types/actake';

export const BUILTIN_CATEGORIES: HabitCategory[] = [
  {
    id: 'morning_wakeup',
    name: 'Morning Wakeup',
    subtitle: 'Random morning item (mug, sink, window, slippers…)',
    environmentHint:
      'Relatable everyday morning items like a coffee mug, glass of water, bathroom sink, towel, opened curtains, slippers, hairbrush, keys, or breakfast bowl',
    iconKey: 'toothbrush',
  },
  {
    id: 'gym_fitness',
    name: 'Gym & Fitness',
    subtitle: 'Random workout move or gym gear (push-ups, squats, shoes…)',
    environmentHint:
      'Gym equipment, dumbbells, running shoes, workout water bottle, yoga mat, gym bag, or live bodyweight moves like push-ups, squats, or plank',
    iconKey: 'dumbbell',
  },
  {
    id: 'make_bed',
    name: 'Photo of Bed',
    subtitle: 'Neatly made bed pillows & folded blanket',
    environmentHint: 'Bedroom with neatly arranged bed pillows and straightened duvet',
    iconKey: 'bed',
  },
  {
    id: 'reading_study',
    name: 'Study Session',
    subtitle: 'Physical book, notebook, or desk lamp',
    environmentHint: 'Study desk with open physical book, notebook, or pen',
    iconKey: 'book',
  },
  {
    id: 'outdoors_grass',
    name: 'Touch Grass',
    subtitle: 'Outdoor greenery, foliage, or walking gear',
    environmentHint: 'Outdoor green grass, tree leaves, sunlit sidewalk, or keys',
    iconKey: 'grass',
  },
  {
    id: 'hydration_kitchen',
    name: 'Hydration & Kitchen',
    subtitle: 'Water bottle, ceramic mug, or kitchen utensil',
    environmentHint: 'Kitchen counter with water glass, bottle, coffee mug, or spoon',
    iconKey: 'kitchen',
  },
  {
    id: 'push_ups',
    name: 'Push-Ups Set',
    subtitle: 'Floor plank or workout mat live proof',
    environmentHint: 'Exercise mat, athletic floor space, or workout gear in clear room lighting',
    iconKey: 'dumbbell',
  },
  {
    id: 'squats',
    name: 'Morning Squats',
    subtitle: 'Active stance or training shoes live proof',
    environmentHint: 'Open workout floor area, running sneakers, or home fitness space',
    iconKey: 'dumbbell',
  },
];

export const DEFAULT_GEO_HUNTS: GeoHuntZone[] = [
  {
    id: 'hunt-stadium-run',
    title: '6:30 AM Stadium Run',
    category: 'Running',
    alarmTimeLabel: '06:30 AM',
    poolUsd: 250,
    targetLatOffset: 0.0009,
    targetLngOffset: 0.0007,
    radiusMeters: 150,
    participantCount: 42,
    targetItemHint: 'Running Shoe or Sneaker',
  },
  {
    id: 'hunt-campus-quad',
    title: '7:00 AM Campus Dawn Loop',
    category: 'Campus Hunt',
    alarmTimeLabel: '07:00 AM',
    poolUsd: 185,
    targetLatOffset: -0.0006,
    targetLngOffset: 0.0008,
    radiusMeters: 140,
    participantCount: 28,
    targetItemHint: 'Water Bottle',
  },
  {
    id: 'hunt-iron-club',
    title: '6:00 AM Iron Club Check-in',
    category: 'Gym Check-in',
    alarmTimeLabel: '06:00 AM',
    poolUsd: 320,
    targetLatOffset: 0.0005,
    targetLngOffset: -0.0009,
    radiusMeters: 120,
    participantCount: 54,
    targetItemHint: 'Dumbbell or Water Jug',
  },
];

export interface PersistedUserData {
  schemaVersion?: number;
  username?: string;
  stakes: StakeCommitment[];
  customCategories: HabitCategory[];
  recentVerifiedItems: string[];
  history: HistoryEntry[];
  squads: SquadPool[];
  alarmSettings: AlarmSettings;
  streakDays: number;
  actPoints: number;
  earnedUsdcBalance: number;
  earnedSkrBalance: number;
}

const CURRENT_USER_DATA_SCHEMA = 3;
const LEGACY_SEED_STAKE_IDS = new Set(['stake-seed-morning', 'stake-seed-gym']);
const LEGACY_SEED_HISTORY_IDS = new Set(['hist-1', 'hist-2', 'hist-3']);
const LEGACY_SEED_SQUAD_IDS = new Set(['squad-7am-club', 'squad-skr-builders']);
const LEGACY_SEED_RECENT_ITEMS = ['Coffee Mug', 'Keys or Keychain'];

function getStorageKey(publicKey: string): string {
  return `actake_store_v1_${publicKey}`;
}

export function createSeedUserData(_publicKey: string): PersistedUserData {
  return {
    schemaVersion: CURRENT_USER_DATA_SCHEMA,
    stakes: [],
    customCategories: [],
    recentVerifiedItems: [],
    history: [],
    squads: [],
    alarmSettings: {
      selectedSound: 'siren',
      strictMode: true,
      volume: 0.85,
    },
    streakDays: 0,
    actPoints: 0,
    earnedUsdcBalance: 0,
    earnedSkrBalance: 0,
  };
}

function migrateLegacySeedUserData(raw: PersistedUserData): PersistedUserData {
  if ((raw.schemaVersion ?? 1) >= CURRENT_USER_DATA_SCHEMA) {
    return raw;
  }

  const realStakes = Array.isArray(raw.stakes)
    ? raw.stakes.filter((s) => !LEGACY_SEED_STAKE_IDS.has(s.id))
    : [];
  const realHistory = Array.isArray(raw.history)
    ? raw.history.filter((h) => !LEGACY_SEED_HISTORY_IDS.has(h.id))
    : [];
  const realSquads = Array.isArray(raw.squads)
    ? raw.squads.filter((sq) => !LEGACY_SEED_SQUAD_IDS.has(sq.id))
    : [];

  const hadOnlySeedRecentItems =
    Array.isArray(raw.recentVerifiedItems) &&
    raw.recentVerifiedItems.length === LEGACY_SEED_RECENT_ITEMS.length &&
    raw.recentVerifiedItems.every((item, idx) => item === LEGACY_SEED_RECENT_ITEMS[idx]);

  const cleanedRecentItems =
    realHistory.length === 0 && hadOnlySeedRecentItems
      ? []
      : Array.isArray(raw.recentVerifiedItems)
        ? raw.recentVerifiedItems
        : [];

  const rawUsdc = Number.isFinite(raw.earnedUsdcBalance) ? raw.earnedUsdcBalance : 0;
  const rawSkr = Number.isFinite(raw.earnedSkrBalance) ? raw.earnedSkrBalance : 0;
  const rawStreak = Number.isFinite(raw.streakDays) ? raw.streakDays : 0;
  const rawPoints = Number.isFinite(raw.actPoints) ? raw.actPoints : 0;

  const cleanedUsdc =
    realHistory.length === 0
      ? 0
      : rawUsdc >= 142.5
        ? Math.max(0, Number((rawUsdc - 142.5).toFixed(2)))
        : rawUsdc;

  const cleanedSkr =
    realHistory.length === 0
      ? 0
      : rawSkr >= 65
        ? Math.max(0, Number((rawSkr - 65).toFixed(2)))
        : rawSkr;

  const cleanedStreak =
    realHistory.length === 0
      ? 0
      : rawStreak >= 43
        ? Math.max(0, rawStreak - 43)
        : rawStreak;

  const cleanedPoints =
    realHistory.length === 0
      ? 0
      : rawPoints >= 1840
        ? Math.max(0, rawPoints - 1840)
        : rawPoints;

  return {
    ...raw,
    schemaVersion: CURRENT_USER_DATA_SCHEMA,
    stakes: realStakes,
    history: realHistory,
    squads: realSquads,
    recentVerifiedItems: cleanedRecentItems,
    earnedUsdcBalance: cleanedUsdc,
    earnedSkrBalance: cleanedSkr,
    streakDays: cleanedStreak,
    actPoints: cleanedPoints,
  };
}

export function loadUserData(publicKey: string): PersistedUserData {
  try {
    const raw = localStorage.getItem(getStorageKey(publicKey));
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedUserData;
      const migrated = migrateLegacySeedUserData(parsed);
      if ((parsed.schemaVersion ?? 1) < CURRENT_USER_DATA_SCHEMA) {
        saveUserData(publicKey, migrated);
      }
      return migrated;
    }
  } catch {
    // fallback to clean initial state
  }
  const seed = createSeedUserData(publicKey);
  saveUserData(publicKey, seed);
  return seed;
}

export function saveUserData(publicKey: string, data: PersistedUserData): void {
  try {
    localStorage.setItem(
      getStorageKey(publicKey),
      JSON.stringify({
        ...data,
        schemaVersion: CURRENT_USER_DATA_SCHEMA,
      })
    );
  } catch {
    // ignore quota errors
  }
}
