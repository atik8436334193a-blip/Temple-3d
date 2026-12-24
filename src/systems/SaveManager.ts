import {
  ACHIEVEMENTS,
  ALL_PREMIUM_OUTFITS,
  CHARACTERS,
  getDefaultOutfitIdForGender,
  MISSIONS,
} from '../data/gameData';
import {
  AchievementProgress,
  AvatarPresetId,
  CharacterId,
  MissionProgress,
  PlayerProfile,
  SaveData,
} from '../types/game';

const VALID_AVATAR_PRESETS = new Set<AvatarPresetId>([
  'sun_explorer',
  'jade_guardian',
  'shadow_blade',
  'royal_crown',
  'mystic_flame',
  'cyber_visor',
]);

const STORAGE_KEY = 'legends_lost_temple_save_v1';

export function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getWeekKey(): string {
  const d = new Date();
  const start = new Date(d.getFullYear(), 0, 1);
  const diffDays = Math.floor((d.getTime() - start.getTime()) / 86400000);
  const week = Math.ceil((diffDays + start.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

function buildDefaultSelectedSkins(): Partial<Record<CharacterId, string>> {
  const map: Partial<Record<CharacterId, string>> = {};
  for (const c of CHARACTERS) {
    if (c.skins[0]) {
      map[c.id] = c.skins[0].id;
    }
  }
  return map;
}

const FREE_DEFAULT_CHARACTER_IDS: CharacterId[] = [
  'explorer',
  'female_explorer',
  'atlas_titan',
  'elder_harlan',
  'zephyr_sprint',
  'kenji_monk',
  'zara_valkyrie',
  'lily_swift',
  'lady_miriam',
  'pixel_ren',
  'comic_nova',
  'chibi_pip',
  'modi_pm',
  'modi',
  'free_fire',
];

function buildDefaultUnlockedSkins(): string[] {
  const freeSkins: string[] = [];
  for (const c of CHARACTERS) {
    for (let i = 0; i < c.skins.length; i++) {
      const s = c.skins[i];
      if (i === 0 || (s.price === 0 && !s.dailyRewardDay)) {
        freeSkins.push(s.id);
      }
    }
  }
  return Array.from(new Set(freeSkins));
}

export function createDefaultSave(): SaveData {
  const missions: Record<string, MissionProgress> = {};
  for (const m of MISSIONS) {
    missions[m.id] = { progress: 0, completed: false, claimed: false };
  }
  const achievements: Record<string, AchievementProgress> = {};
  for (const a of ACHIEVEMENTS) {
    achievements[a.id] = { progress: 0, unlocked: false, claimed: false };
  }

  return {
    version: 1,
    coins: 500, // Starter expedition pouch so players can test upgrades/character unlocks right away
    highScore: 0,
    bestDistance: 0,
    xp: 0,
    level: 1,
    reviveTokens: 2,
    headstartTokens: 1,
    selectedCharacter: 'explorer',
    selectedSkins: buildDefaultSelectedSkins(),
    unlockedCharacters: [...FREE_DEFAULT_CHARACTER_IDS],
    unlockedSkins: buildDefaultUnlockedSkins(),
    characterCustomizations: {},
    unlockedOutfits: [
      getDefaultOutfitIdForGender('male'),
      getDefaultOutfitIdForGender('female'),
    ],
    equippedOutfits: {},
    selectedBiome: 'jungle_temple',
    unlockedBiomes: ['jungle_temple', 'subway_rush', 'lost_ruins'],
    selectedMode: 'classic',
    equippedPowerUp: 'shield',
    upgrades: {
      magnet_duration: 1,
      shield_duration: 1,
      speed_duration: 1,
      score_multiplier: 1,
      starting_bonus: 0,
      powerup_duration: 1,
      glider_duration: 1,
    },
    missions,
    dailyResetDate: getTodayDateKey(),
    weeklyResetKey: getWeekKey(),
    achievements,
    dailyLogin: {
      streakDay: 1,
      lastClaimDate: '',
      claimedDays: [],
    },
    stats: {
      totalDistance: 0,
      totalCoins: 0,
      totalJumps: 0,
      totalSlides: 0,
      totalPowerUps: 0,
      totalRuns: 0,
      totalPlaySeconds: 0,
      totalMagnetCoins: 0,
      dailyMissionsClaimed: 0,
      cleanRuns: 0,
    },
    settings: {
      musicVolume: 0.45,
      sfxVolume: 0.72,
      musicEnabled: true,
      sfxEnabled: true,
      graphicsQuality: 'high',
      shadowQuality: 'medium',
      cameraSensitivity: 1.0,
      vibrationEnabled: true,
      showFps: false,
      showTouchControls: false,
      invertHorizontal: false,
      language: 'en',
    },
    profile: {
      displayName: 'Temple Explorer',
      username: 'explorer_01',
      avatarPreset: 'sun_explorer',
      customAvatarImage: null,
      afterBannerImage: null,
    },
  };
}

export class SaveManager {
  static load(): SaveData {
    const fallback = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object') return fallback;

      const validCharIds = new Set<CharacterId>(CHARACTERS.map((c) => c.id));
      const validOutfitIds = new Set<string>(ALL_PREMIUM_OUTFITS.map((o) => o.id));

      const merged: SaveData = {
        ...fallback,
        ...parsed,
        coins: Math.max(0, Math.floor(Number(parsed.coins ?? fallback.coins) || 0)),
        selectedSkins: { ...fallback.selectedSkins, ...(parsed.selectedSkins || {}) },
        characterCustomizations: { ...(parsed.characterCustomizations || {}) },
        equippedOutfits: { ...(parsed.equippedOutfits || {}) },
        upgrades: { ...fallback.upgrades, ...(parsed.upgrades || {}) },
        stats: { ...fallback.stats, ...(parsed.stats || {}) },
        settings: { ...fallback.settings, ...(parsed.settings || {}) },
        dailyLogin: { ...fallback.dailyLogin, ...(parsed.dailyLogin || {}) },
        missions: { ...fallback.missions, ...(parsed.missions || {}) },
        achievements: { ...fallback.achievements, ...(parsed.achievements || {}) },
        profile: sanitizeProfile(parsed.profile, fallback.profile),
      };

      // Validate and deduplicate unlocked characters; keep all free characters unlocked
      const rawUnlockedChars = Array.isArray(parsed.unlockedCharacters)
        ? parsed.unlockedCharacters.filter((id): id is CharacterId => validCharIds.has(id))
        : [];
      merged.unlockedCharacters = Array.from(
        new Set<CharacterId>([...FREE_DEFAULT_CHARACTER_IDS, ...rawUnlockedChars])
      );

      if (!validCharIds.has(merged.selectedCharacter) || !merged.unlockedCharacters.includes(merged.selectedCharacter)) {
        merged.selectedCharacter = 'explorer';
      }

      if (!Array.isArray(merged.unlockedBiomes) || merged.unlockedBiomes.length === 0) {
        merged.unlockedBiomes = ['jungle_temple', 'subway_rush', 'lost_ruins'];
      } else if (!merged.unlockedBiomes.includes('subway_rush')) {
        merged.unlockedBiomes = [...merged.unlockedBiomes, 'subway_rush'];
      }

      // Always keep every character's base default skin unlocked + preserve any earned/purchased skins
      const savedSkins = Array.isArray(parsed.unlockedSkins) ? parsed.unlockedSkins : [];
      merged.unlockedSkins = Array.from(new Set([...fallback.unlockedSkins, ...savedSkins]));

      // Validate & deduplicate unlocked premium outfits (always keep default free male & female outfits)
      const savedOutfits = Array.isArray(parsed.unlockedOutfits)
        ? parsed.unlockedOutfits.filter((id): id is string => validOutfitIds.has(id))
        : [];
      merged.unlockedOutfits = Array.from(new Set([...fallback.unlockedOutfits, ...savedOutfits]));

      // Strip invalid outfit IDs from equippedOutfits
      const cleanEquippedOutfits: Partial<Record<CharacterId, string>> = {};
      for (const [k, v] of Object.entries(merged.equippedOutfits || {})) {
        const cid = k as CharacterId;
        if (validCharIds.has(cid) && typeof v === 'string' && validOutfitIds.has(v)) {
          cleanEquippedOutfits[cid] = v;
        }
      }
      merged.equippedOutfits = cleanEquippedOutfits;

      // Check daily & weekly mission resets
      const today = getTodayDateKey();
      if (merged.dailyResetDate !== today) {
        merged.dailyResetDate = today;
        for (const m of MISSIONS) {
          if (m.category === 'daily') {
            merged.missions[m.id] = { progress: 0, completed: false, claimed: false };
          }
        }
      }
      const week = getWeekKey();
      if (merged.weeklyResetKey !== week) {
        merged.weeklyResetKey = week;
        for (const m of MISSIONS) {
          if (m.category === 'weekly') {
            merged.missions[m.id] = { progress: 0, completed: false, claimed: false };
          }
        }
      }

      return merged;
    } catch {
      return fallback;
    }
  }

  static save(data: SaveData): boolean {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      // Ignore quota / private browsing errors cleanly
      return false;
    }
  }

  static reset(): SaveData {
    const fresh = createDefaultSave();
    SaveManager.save(fresh);
    return fresh;
  }
}

function sanitizeProfile(
  raw: Partial<PlayerProfile> | undefined,
  fallback: PlayerProfile
): PlayerProfile {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const displayName =
    typeof raw.displayName === 'string' && raw.displayName.trim().length > 0
      ? raw.displayName.trim().slice(0, 28)
      : fallback.displayName;
  const username =
    typeof raw.username === 'string' && raw.username.trim().length > 0
      ? raw.username.trim().replace(/^@+/, '').slice(0, 24)
      : fallback.username;
  const avatarPreset =
    raw.avatarPreset && VALID_AVATAR_PRESETS.has(raw.avatarPreset)
      ? raw.avatarPreset
      : fallback.avatarPreset;
  const customAvatarImage =
    typeof raw.customAvatarImage === 'string' && raw.customAvatarImage.startsWith('data:image/')
      ? raw.customAvatarImage
      : null;
  const afterBannerImage =
    typeof raw.afterBannerImage === 'string' && raw.afterBannerImage.startsWith('data:image/')
      ? raw.afterBannerImage
      : null;

  return {
    displayName,
    username,
    avatarPreset,
    customAvatarImage,
    afterBannerImage,
  };
}
