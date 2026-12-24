import React, { useEffect } from 'react';
import {
  Award,
  Calendar,
  Compass,
  Music,
  Play,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Target,
  User,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  getBiomeById,
  getCharacterById,
  getModeById,
  UI_TRANSLATIONS,
  xpRequiredForLevel,
} from '../data/gameData';
import {
  AchievementManager,
  DailyRewardManager,
  MissionManager,
} from '../systems/ProgressionManager';
import { SaveData } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';

export type ActiveModalType =
  | null
  | 'characters'
  | 'outfits'
  | 'worlds'
  | 'store'
  | 'missions'
  | 'achievements'
  | 'daily'
  | 'settings'
  | 'music'
  | 'profile';

interface MainMenuProps {
  save: SaveData;
  activeModal: ActiveModalType;
  musicPlaying?: boolean;
  currentTrackName?: string;
  onOpenModal: (modal: ActiveModalType) => void;
  onStartRun: (useHeadstart: boolean) => void;
  onToggleAudio: () => void;
  onAddCoins: (amount: number) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  save,
  activeModal,
  musicPlaying = false,
  currentTrackName,
  onOpenModal,
  onStartRun,
  onToggleAudio,
  onAddCoins,
}) => {
  const t = UI_TRANSLATIONS[save.settings.language] || UI_TRANSLATIONS.en;
  const charDef = getCharacterById(save.selectedCharacter);
  const biomeDef = getBiomeById(save.selectedBiome);
  const modeDef = getModeById(save.selectedMode);

  const xpNeeded = xpRequiredForLevel(save.level);
  const xpRatio = Math.min(100, Math.round((save.xp / xpNeeded) * 100));

  const claimableMissions = MissionManager.getClaimableCount(save);
  const claimableAchievements = AchievementManager.getClaimableCount(save);
  const canClaimDaily = DailyRewardManager.canClaimToday(save);
  const audioOn = save.settings.musicEnabled || save.settings.sfxEnabled;

  // Enter or Space starts run when no sub-modal is open
  useEffect(() => {
    if (activeModal !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartRun(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, onStartRun]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Perimeter Status Strip */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
        {/* Player Level & Best Stats */}
        <div className="temple-panel flex items-center gap-4 rounded-xl px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#d4a537]/20 border border-[#d4a537]/50 font-mono-num text-sm font-bold text-[#f2c657]">
              {save.level}
            </div>
            <div>
              <div className="text-xs font-semibold text-[#f3ece0]">
                Level {save.level} Explorer
              </div>
              <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#e7bc55]"
                  style={{ width: `${xpRatio}%` }}
                />
              </div>
            </div>
          </div>

          <div className="hidden sm:block h-7 w-px bg-white/10" />

          <div className="hidden sm:flex items-center gap-4 text-xs text-[#c7c0b2]">
            <div>
              <span className="text-[#959184]">Best Score</span>
              <div className="font-mono-num text-sm font-semibold text-[#f3ece0]">
                {save.highScore.toLocaleString()}
              </div>
            </div>
            <div>
              <span className="text-[#959184]">Best Distance</span>
              <div className="font-mono-num text-sm font-semibold text-[#f3ece0]">
                {save.bestDistance.toLocaleString()}m
              </div>
            </div>
          </div>
        </div>

        {/* Right Gold Balance + Audio & Settings */}
        <div className="flex items-center gap-2.5">
          <div className="temple-panel flex items-center rounded-xl overflow-hidden hover:border-[#f0c75e]/60 transition-colors">
            <button
              onClick={() => onOpenModal('store')}
              className="flex items-center gap-2.5 pl-4 pr-2.5 py-2.5 cursor-pointer"
              title="Open Upgrade Store"
            >
              <span className="inline-block h-4 w-4 rounded-full bg-gradient-to-br from-[#fff0a8] via-[#e2ae38] to-[#916314] border border-[#ffea96]" />
              <span className="font-mono-num text-sm font-bold text-[#f7dc8c]">
                {save.coins.toLocaleString()}
              </span>
            </button>
            <button
              onClick={() => onAddCoins(1000)}
              data-testid="add_coins_button"
              className="flex h-10 w-10 items-center justify-center border-l border-[#d4a537]/25 bg-[#d4a537]/20 text-[#fae08c] hover:bg-[#d4a537]/35 active:bg-[#d4a537]/45 transition-colors cursor-pointer"
              aria-label="Add 1,000 Gold Coins"
              title="Add +1,000 Gold Coins"
            >
              <Plus className="h-4 w-4 stroke-[2.6]" />
            </button>
          </div>

          <button
            onClick={() => onOpenModal('profile')}
            data-testid="home_profile_button"
            className="temple-panel flex h-11 w-11 sm:w-auto sm:px-3 items-center justify-center gap-2 rounded-xl text-[#e2dac8] hover:text-[#f2c657] hover:border-[#f0c75e]/50 transition-colors cursor-pointer"
            aria-label="Player Profile"
            title={`Profile · ${save.profile.displayName}`}
          >
            <PlayerAvatar
              preset={save.profile.avatarPreset}
              customImage={save.profile.customAvatarImage}
              displayName={save.profile.displayName}
              sizeClass="h-6 w-6"
              iconClass="h-3.5 w-3.5"
              roundedClass="rounded-md"
            />
            <span className="hidden sm:inline text-xs font-semibold">Profile</span>
          </button>

          <button
            onClick={() => onOpenModal('music')}
            className="temple-panel flex h-11 w-11 items-center justify-center rounded-xl text-[#e2dac8] hover:text-[#f2c657] hover:border-[#f0c75e]/50 transition-colors cursor-pointer"
            aria-label="Music Player"
            title={
              musicPlaying && currentTrackName
                ? `Music Player · ${currentTrackName}`
                : 'Music Player'
            }
          >
            <Music className={`h-5 w-5 ${musicPlaying ? 'text-[#f2c657]' : ''}`} />
          </button>

          <button
            onClick={onToggleAudio}
            className="temple-panel flex h-11 w-11 items-center justify-center rounded-xl text-[#e2dac8] hover:text-[#f2c657] hover:border-[#f0c75e]/50 transition-colors cursor-pointer"
            aria-label={audioOn ? 'Mute Audio' : 'Unmute Audio'}
            title={audioOn ? 'Mute Audio' : 'Unmute Audio'}
          >
            {audioOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-[#9c9689]" />}
          </button>

          <button
            onClick={() => onOpenModal('settings')}
            className="temple-panel flex h-11 w-11 items-center justify-center rounded-xl text-[#e2dac8] hover:text-[#f2c657] hover:border-[#f0c75e]/50 transition-colors cursor-pointer"
            aria-label={t.settings}
            title={t.settings}
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Upper Sky Title Lockup — keeps the central 3D explorer unobstructed */}
      <div className="pointer-events-none flex flex-col items-center text-center mt-1 mb-auto">
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-[0.14em] text-[#fbf2dc] drop-shadow-[0_4px_22px_rgba(0,0,0,0.9)]">
          LEGENDS OF THE <span className="text-[#f0c75e]">LOST TEMPLE</span>
        </h1>
        <div className="mt-1.5 flex items-center gap-2 text-xs sm:text-sm text-[#e8dfcb]/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          <span>{biomeDef.name}</span>
          <span aria-hidden="true">·</span>
          <span>{modeDef.name}</span>
          <span aria-hidden="true">·</span>
          <span>{charDef.name}</span>
        </div>

        {save.profile.afterBannerImage && (
          <div
            data-testid="home_after_banner"
            className="mt-2.5 w-full max-w-xs sm:max-w-md md:max-w-lg overflow-hidden rounded-xl border border-[#d4a537]/55 bg-[#0e120f]/85 shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
          >
            <img
              src={save.profile.afterBannerImage}
              alt="Player After Banner"
              className="h-14 sm:h-16 md:h-20 max-h-[11vh] min-h-[44px] w-full object-cover object-center"
            />
          </div>
        )}
      </div>

      {/* Unified Bottom Adventure Control Dock */}
      <div className="pointer-events-auto mx-auto w-full max-w-4xl flex flex-col items-center gap-3">
        {/* Primary CTA Row */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => onStartRun(false)}
            className="temple-gold-btn flex items-center gap-3 rounded-xl px-9 py-3.5 text-base sm:text-lg font-display font-bold tracking-[0.1em] uppercase cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>{t.play}</span>
          </button>

          <button
            onClick={() => onOpenModal('outfits')}
            className="temple-panel flex items-center gap-2 rounded-xl border border-[#e7bc55]/60 px-4 py-3.5 text-xs sm:text-sm font-display font-bold tracking-[0.06em] uppercase text-[#fae08c] hover:border-[#f5c84c] hover:bg-[#d4a537]/15 transition-colors cursor-pointer whitespace-nowrap"
            title="Customize 3D Outfits & Armor for Male & Female Explorers"
          >
            <Sparkles className="h-4 w-4 text-[#f2c657]" />
            <span>Dress Up / Outfits</span>
          </button>

          {save.headstartTokens > 0 && (
            <button
              onClick={() => onStartRun(true)}
              className="temple-panel flex items-center gap-2 rounded-xl px-4 py-3.5 text-xs sm:text-sm font-semibold text-[#f7dc8c] hover:border-[#f0c75e]/70 transition-colors cursor-pointer whitespace-nowrap"
              title="Launch with Sun Dash + Shield Headstart"
            >
              <Zap className="h-4 w-4 text-[#f0c75e]" />
              <span>Headstart ({save.headstartTokens})</span>
            </button>
          )}
        </div>

        {/* Navigation Bar */}
        <div className="temple-panel grid w-full grid-cols-3 sm:grid-cols-6 gap-1.5 rounded-2xl p-2">
          <MenuDockButton
            icon={<User className="h-4 w-4" />}
            label={t.characters}
            sub={charDef.name.split(' ')[0]}
            onClick={() => onOpenModal('characters')}
          />
          <MenuDockButton
            icon={<Compass className="h-4 w-4" />}
            label={t.biomes}
            sub={modeDef.name.split(' ')[0]}
            onClick={() => onOpenModal('worlds')}
          />
          <MenuDockButton
            icon={<ShoppingBag className="h-4 w-4" />}
            label={t.store}
            sub="7 Upgrades"
            onClick={() => onOpenModal('store')}
          />
          <MenuDockButton
            icon={<Target className="h-4 w-4" />}
            label={t.missions}
            sub={claimableMissions > 0 ? `${claimableMissions} Ready` : 'Daily & Weekly'}
            highlight={claimableMissions > 0}
            onClick={() => onOpenModal('missions')}
          />
          <MenuDockButton
            icon={<Calendar className="h-4 w-4" />}
            label={t.daily}
            sub={canClaimDaily ? `Day ${save.dailyLogin.streakDay} Ready` : 'Claimed'}
            highlight={canClaimDaily}
            onClick={() => onOpenModal('daily')}
          />
          <MenuDockButton
            icon={<Award className="h-4 w-4" />}
            label={t.achievements}
            sub={claimableAchievements > 0 ? `${claimableAchievements} Ready` : 'Milestones'}
            highlight={claimableAchievements > 0}
            onClick={() => onOpenModal('achievements')}
          />
        </div>

        {/* Single flat control hint line */}
        <div className="text-[11px] sm:text-xs text-[#ded7c7]/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] text-center">
          WASD / Arrows / Swipe Move · Space Jump · S Slide · E / Double-Tap Power-Up · Esc Pause
        </div>
      </div>
    </div>
  );
};

interface MenuDockButtonProps {
  icon: React.ReactNode;
  label: string;
  sub: string;
  highlight?: boolean;
  onClick: () => void;
}

const MenuDockButton: React.FC<MenuDockButtonProps> = ({
  icon,
  label,
  sub,
  highlight,
  onClick,
}) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center justify-center rounded-xl px-2 py-2.5 text-center transition-colors cursor-pointer ${
      highlight
        ? 'bg-[#d4a537]/20 border border-[#e7bc55]/60 text-[#fae091]'
        : 'bg-white/[0.03] border border-transparent text-[#e8e1d1] hover:bg-white/[0.08] hover:border-white/15'
    }`}
  >
    <div className={highlight ? 'text-[#f2c657]' : 'text-[#d4a537]'}>{icon}</div>
    <span className="mt-1 text-xs font-semibold leading-tight whitespace-nowrap truncate max-w-full">
      {label}
    </span>
    <span
      className={`text-[10px] leading-tight whitespace-nowrap truncate max-w-full ${
        highlight ? 'text-[#f7dc8c] font-semibold' : 'text-[#9e998c]'
      }`}
    >
      {sub}
    </span>
  </button>
);
