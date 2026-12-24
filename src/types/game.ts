export type GameState = 'LOADING' | 'MENU' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';

export type BiomeId =
  | 'jungle_temple'
  | 'subway_rush'
  | 'lost_ruins'
  | 'mountain_bridge'
  | 'lava_temple'
  | 'dark_forest'
  | 'ancient_underground'
  | 'waterfall_valley'
  | 'golden_temple';

export type GameModeId =
  | 'classic'
  | 'coin_rush'
  | 'time_challenge'
  | 'mission_run'
  | 'survival'
  | 'daily_challenge';

export type CharacterCategory =
  | 'Explorer'
  | 'Jungle Hunter'
  | 'Temple Guardian'
  | 'Shadow Runner'
  | 'Desert Explorer'
  | 'Royal Adventurer'
  | 'Cyber Explorer'
  | 'Arctic Explorer'
  | 'Pirate Adventurer'
  | 'Samurai Explorer'
  | 'Knight'
  | 'Scientist'
  | 'Treasure Hunter'
  | 'Mystic'
  | 'Urban Adventurer'
  | 'Legendary Explorer';

export type CharacterRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

export type HeadwearStyle =
  | 'default_hat'
  | 'none'
  | 'pith_helmet'
  | 'ranger_hood'
  | 'boonie_hat'
  | 'bronze_helm'
  | 'jade_horned_helm'
  | 'stealth_cowl'
  | 'cyber_visor'
  | 'cyber_helm'
  | 'desert_turban'
  | 'sun_crown'
  | 'royal_coronet'
  | 'parka_hood'
  | 'ushanka'
  | 'pirate_tricorne'
  | 'pirate_bandana'
  | 'samurai_kasa'
  | 'samurai_kabuto'
  | 'knight_greathelm'
  | 'knight_plumed'
  | 'scientist_glasses'
  | 'aviator_goggles'
  | 'cavalier_hat'
  | 'mystic_hood'
  | 'wizard_hat'
  | 'snapback_cap'
  | 'street_beanie'
  | 'phoenix_crown'
  | 'astral_diadem';

export type AccessoryStyle =
  | 'none'
  | 'map_pack'
  | 'ranger_quiver'
  | 'machete_rig'
  | 'guardian_shield'
  | 'temple_staff'
  | 'twin_daggers'
  | 'grapple_pack'
  | 'desert_pack'
  | 'royal_cape'
  | 'cyber_jetpack'
  | 'holo_wings'
  | 'ice_gear'
  | 'pirate_cutlass'
  | 'twin_katanas'
  | 'knight_shield'
  | 'science_scanner'
  | 'treasure_satchel'
  | 'mystic_orb'
  | 'urban_pack'
  | 'phoenix_wings'
  | 'astral_halo';

export type ArmorOverlayStyle =
  | 'none'
  | 'field_harness'
  | 'camo_wraps'
  | 'bronze_pauldrons'
  | 'stealth_pads'
  | 'desert_scarf'
  | 'royal_mantle'
  | 'cyber_core'
  | 'fur_collar'
  | 'pirate_sash'
  | 'samurai_cuirass'
  | 'knight_plate'
  | 'lab_collar'
  | 'mystic_stole'
  | 'street_headphones'
  | 'legend_mantle';

export type BootOverlayStyle = 'standard' | 'tactical' | 'armored' | 'fur_cuff' | 'neon_trim';

export interface CharacterCustomization {
  headwear?: HeadwearStyle;
  accessory?: AccessoryStyle;
  armorOverlay?: ArmorOverlayStyle;
  jacketColor?: number;
  pantsColor?: number;
  bootsColor?: number;
  accentColor?: number;
}

export type CharacterGender = 'male' | 'female';

export type CharacterArchetypeId =
  | 'atlas_muscular'
  | 'elder_harlan'
  | 'zephyr_sprinter'
  | 'kenji_martial'
  | 'zara_acrobat'
  | 'lily_scout'
  | 'miriam_commander'
  | 'anime_ren'
  | 'comic_nova'
  | 'cartoon_pip';

export type CharacterId =
  | 'explorer'
  | 'female_explorer'
  | 'atlas_titan'
  | 'elder_harlan'
  | 'zephyr_sprint'
  | 'kenji_monk'
  | 'zara_valkyrie'
  | 'lily_swift'
  | 'lady_miriam'
  | 'pixel_ren'
  | 'comic_nova'
  | 'chibi_pip'
  | 'explorer_cartographer'
  | 'jungle_hunter'
  | 'jungle_stalker'
  | 'temple_guardian'
  | 'temple_warden'
  | 'shadow_runner'
  | 'shadow_specter'
  | 'desert_explorer'
  | 'desert_mirage'
  | 'golden_monarch'
  | 'royal_duchess'
  | 'cyber_strider'
  | 'cyber_vanguard'
  | 'arctic_scout'
  | 'arctic_warden'
  | 'pirate_captain'
  | 'pirate_buccaneer'
  | 'samurai_ronin'
  | 'samurai_shogun'
  | 'knight_paladin'
  | 'knight_crusader'
  | 'scientist_field'
  | 'scientist_chrono'
  | 'treasure_raider'
  | 'treasure_baron'
  | 'mystic_oracle'
  | 'mystic_alchemist'
  | 'urban_freerunner'
  | 'urban_street'
  | 'legend_phoenix'
  | 'legend_astral'
  | 'modi_pm'
  | 'modi'
  | 'free_fire';

export type OutfitPattern =
  | 'none'
  | 'leather_stitch'
  | 'tactical_ripstop'
  | 'street_neon'
  | 'shadow_weave'
  | 'crimson_phantom'
  | 'samurai_scale'
  | 'cyber_circuit'
  | 'exo_panel'
  | 'frost_crystal'
  | 'lightning'
  | 'gold_filigree'
  | 'royal_brocade'
  | 'temple_glyph'
  | 'magma_crack'
  | 'mystic_rune'
  | 'prismatic_legend';

export type GauntletStyle =
  | 'none'
  | 'leather_bracer'
  | 'tactical_glove'
  | 'cyber_band'
  | 'assassin_blade'
  | 'armored_gauntlet'
  | 'energy_coil'
  | 'dragon_claw';

export type BeltStyle =
  | 'none'
  | 'expedition_belt'
  | 'tactical_rig'
  | 'royal_sash'
  | 'armored_fauld'
  | 'cyber_belt'
  | 'mystic_cord';

export interface PremiumOutfitDefinition {
  id: string;
  baseThemeId: string;
  gender: CharacterGender;
  name: string;
  subtitle: string;
  description: string;
  rarity: CharacterRarity;
  price: number;
  isDefault?: boolean;
  jacketColor: number;
  pantsColor: number;
  bootsColor: number;
  accentColor: number;
  packColor: number;
  capeColor?: number;
  emissiveColor?: number;
  emissiveIntensity?: number;
  metalness: number;
  roughness: number;
  pattern: OutfitPattern;
  headwear: HeadwearStyle;
  armorOverlay: ArmorOverlayStyle;
  accessory: AccessoryStyle;
  bootStyle: BootOverlayStyle;
  gauntletStyle: GauntletStyle;
  beltStyle: BeltStyle;
  hideHair?: boolean;
  auraColor?: number;
  cardGradient: string;
}

export type PowerUpType =
  | 'magnet'
  | 'shield'
  | 'speed_boost'
  | 'coin_multiplier'
  | 'score_booster'
  | 'jump_boost'
  | 'hover_glider'
  | 'treasure_bonus';

export type UpgradeId =
  | 'magnet_duration'
  | 'shield_duration'
  | 'speed_duration'
  | 'score_multiplier'
  | 'starting_bonus'
  | 'powerup_duration'
  | 'glider_duration';

export type ObstacleType =
  | 'stone_barrier'
  | 'fallen_tree'
  | 'wooden_barricade'
  | 'temple_wall'
  | 'low_arch'
  | 'spikes'
  | 'rolling_boulder'
  | 'fire_trap'
  | 'swinging_blade'
  | 'falling_rock'
  | 'water_hazard';

export type SegmentType =
  | 'straight'
  | 'left_turn'
  | 'right_turn'
  | 'gap'
  | 'bridge'
  | 'tunnel'
  | 'temple'
  | 'water'
  | 'mountain';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type LanguageCode = 'en' | 'es' | 'fr' | 'de';

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  subtitle: string;
  description: string;
  unlockLevel: number;
  unlockCost: number;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  stoneColor: number;
  stoneAccent: number;
  groundColor: number;
  foliageColor: number;
  foliageAlt: number;
  waterColor: number;
  waterEmissive: number;
  torchColor: number;
  ambientNoteFreqs: number[];
  musicTempo: number;
  previewGradient: string;
}

export interface CharacterSkin {
  id: string;
  name: string;
  price: number;
  rare?: boolean;
  dailyRewardDay?: number;
  jacketColor: number;
  pantsColor: number;
  bootsColor?: number;
  accentColor: number;
  skinTone: number;
  hairColor: number;
  packColor: number;
  metalness?: number;
  emissiveColor?: number;
}

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  title: string;
  gender?: CharacterGender;
  archetypeId?: CharacterArchetypeId;
  category: CharacterCategory;
  rarity: CharacterRarity;
  personality: string;
  description: string;
  price: number;
  unlockLevel: number;
  headgear: 'fedora' | 'hood' | 'helm' | 'cowl' | 'scarf' | 'crown';
  headwearStyle: HeadwearStyle;
  accessoryStyle: AccessoryStyle;
  armorOverlay: ArmorOverlayStyle;
  bootStyle: BootOverlayStyle;
  capeColor?: number;
  perkLabel: string;
  skins: CharacterSkin[];
}

export interface GameModeDefinition {
  id: GameModeId;
  name: string;
  tagline: string;
  description: string;
  unlockLevel: number;
  targetDistance?: number;
  targetCoins?: number;
  timeLimitSeconds?: number;
  speedMultiplier: number;
  coinDensityMultiplier: number;
  noRevive?: boolean;
}

export interface PowerUpDefinition {
  type: PowerUpType;
  name: string;
  shortDesc: string;
  baseDuration: number;
  colorHex: string;
  colorNum: number;
  upgradeId?: UpgradeId;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  basePrice: number;
  priceStep: number;
  effectPerLevel: string;
}

export type MissionCategory = 'daily' | 'weekly' | 'permanent';

export type MissionMetric =
  | 'run_distance'
  | 'total_distance'
  | 'run_coins'
  | 'total_coins'
  | 'jumps'
  | 'slides'
  | 'powerups_collected'
  | 'runs_played'
  | 'survive_seconds'
  | 'magnet_coins'
  | 'daily_missions_completed'
  | 'characters_unlocked'
  | 'biomes_unlocked'
  | 'clean_runs'
  | 'high_score';

export interface MissionDefinition {
  id: string;
  category: MissionCategory;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  coinReward: number;
  xpReward: number;
  singleRun?: boolean;
}

export interface MissionProgress {
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export interface AchievementDefinition {
  id: string;
  category: 'Distance' | 'Coins' | 'Survival' | 'Power-Ups' | 'Missions' | 'Collection' | 'Skill';
  name: string;
  description: string;
  metric: MissionMetric;
  target: number;
  coinReward: number;
  xpReward: number;
}

export interface AchievementProgress {
  progress: number;
  unlocked: boolean;
  claimed: boolean;
}

export interface DailyRewardDefinition {
  day: number;
  title: string;
  detail: string;
  coins?: number;
  xp?: number;
  reviveTokens?: number;
  headstartTokens?: number;
  unlockSkin?: { characterId: CharacterId; skinId: string };
}

export interface GameSettings {
  musicVolume: number;
  sfxVolume: number;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  shadowQuality: GraphicsQuality;
  cameraSensitivity: number;
  vibrationEnabled: boolean;
  showFps: boolean;
  showTouchControls: boolean;
  invertHorizontal: boolean;
  language: LanguageCode;
}

export interface LifetimeStats {
  totalDistance: number;
  totalCoins: number;
  totalJumps: number;
  totalSlides: number;
  totalPowerUps: number;
  totalRuns: number;
  totalPlaySeconds: number;
  totalMagnetCoins: number;
  dailyMissionsClaimed: number;
  cleanRuns: number;
}

export type AvatarPresetId =
  | 'sun_explorer'
  | 'jade_guardian'
  | 'shadow_blade'
  | 'royal_crown'
  | 'mystic_flame'
  | 'cyber_visor';

export interface PlayerProfile {
  displayName: string;
  username: string;
  avatarPreset: AvatarPresetId;
  customAvatarImage: string | null;
  afterBannerImage: string | null;
}

export interface SaveData {
  version: number;
  coins: number;
  highScore: number;
  bestDistance: number;
  xp: number;
  level: number;
  reviveTokens: number;
  headstartTokens: number;
  selectedCharacter: CharacterId;
  selectedSkins: Partial<Record<CharacterId, string>>;
  unlockedCharacters: CharacterId[];
  unlockedSkins: string[];
  characterCustomizations: Partial<Record<CharacterId, CharacterCustomization>>;
  unlockedOutfits: string[];
  equippedOutfits: Partial<Record<CharacterId, string>>;
  selectedBiome: BiomeId;
  unlockedBiomes: BiomeId[];
  selectedMode: GameModeId;
  equippedPowerUp: PowerUpType;
  upgrades: Record<UpgradeId, number>;
  missions: Record<string, MissionProgress>;
  dailyResetDate: string;
  weeklyResetKey: string;
  achievements: Record<string, AchievementProgress>;
  dailyLogin: {
    streakDay: number; // 1..7
    lastClaimDate: string;
    claimedDays: number[];
  };
  stats: LifetimeStats;
  settings: GameSettings;
  profile: PlayerProfile;
}

export interface ActivePowerUpState {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface RunStats {
  score: number;
  distance: number;
  coins: number;
  jumps: number;
  slides: number;
  powerUpsCollected: number;
  magnetCoins: number;
  durationSeconds: number;
  speed: number;
  multiplier: number;
  hadCollision: boolean;
  revivesUsed: number;
  modeCompleted: boolean;
  modeObjectiveLabel: string;
  modeObjectiveProgress: number;
  modeTimeRemaining?: number;
  biome: BiomeId;
  mode: GameModeId;
  isNewHighScore: boolean;
  isNewBestDistance: boolean;
  xpEarned: number;
  leveledUp: boolean;
  newLevel: number;
  completedMissionTitles: string[];
  unlockedAchievementNames: string[];
}

export interface HudSnapshot {
  score: number;
  distance: number;
  coins: number;
  multiplier: number;
  speed: number;
  activePowerUps: ActivePowerUpState[];
  equippedPowerUpCooldown: number;
  equippedPowerUpReady: boolean;
  biomeName: string;
  modeLabel: string;
  modeObjectiveText: string;
  modeObjectiveRatio: number;
  modeTimeRemaining?: number;
  trackedMissionTitle: string;
  trackedMissionRatio: number;
  fps: number;
  nearMissText: string;
  speedLinesActive: boolean;
}

export interface GameNotification {
  id: string;
  kind: 'mission' | 'achievement' | 'level' | 'reward' | 'biome';
  title: string;
  subtitle: string;
}
