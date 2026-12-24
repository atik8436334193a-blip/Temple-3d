import React, { useEffect, useState } from 'react';
import {
  Check,
  Gift,
  Heart,
  Lock,
  Plus,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  BIOMES,
  DAILY_REWARDS,
  GAME_MODES,
  MISSIONS,
  POWER_UPS,
  UPGRADES,
} from '../data/gameData';
import { DailyRewardManager, StoreManager } from '../systems/ProgressionManager';
import {
  BiomeId,
  GameModeId,
  MissionCategory,
  PowerUpType,
  SaveData,
  UpgradeId,
} from '../types/game';
export { CharactersCollectionModal as CharactersModal } from './CharactersCollectionModal';

interface ModalShellProps {
  title: string;
  subtitle: string;
  coins: number;
  onAddCoins?: (amount: number) => void;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  coins,
  onAddCoins,
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 p-3 sm:p-6">
    <div className="temple-panel flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fbf2dc]">{title}</h2>
          <p className="text-xs text-[#aba496]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center overflow-hidden rounded-lg bg-black/40 border border-[#d4a537]/30">
            <div className="flex items-center gap-2 px-3 py-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded-full bg-gradient-to-br from-[#fff0a8] via-[#e2ae38] to-[#916314]" />
              <span className="font-mono-num text-sm font-bold text-[#f7dc8c]">
                {coins.toLocaleString()}
              </span>
            </div>
            {onAddCoins && (
              <button
                onClick={() => onAddCoins(1000)}
                data-testid="modal_add_coins_button"
                className="flex h-8 w-8 items-center justify-center border-l border-[#d4a537]/30 bg-[#d4a537]/20 text-[#fae08c] hover:bg-[#d4a537]/35 transition-colors cursor-pointer"
                aria-label="Add 1,000 Gold Coins"
                title="Add +1,000 Gold Coins"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[#ded7c8] hover:bg-white/[0.12] hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="temple-scroll flex-1 overflow-y-auto p-5">{children}</div>
    </div>
  </div>
);

/* CharactersModal is exported from ./CharactersCollectionModal above */

/* ========================= WORLDS (8 BIOMES) & 6 GAME MODES ========================= */
export const WorldsModesModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onSelectBiome: (id: BiomeId) => void;
  onUnlockBiome: (id: BiomeId) => void;
  onSelectMode: (id: GameModeId) => void;
  onSelectEquippedPowerUp: (type: PowerUpType) => void;
}> = ({
  save,
  onClose,
  onSelectBiome,
  onUnlockBiome,
  onSelectMode,
  onSelectEquippedPowerUp,
}) => {
  const [tab, setTab] = useState<'biomes' | 'modes' | 'loadout'>('biomes');

  return (
    <ModalShell
      title="Worlds, Game Modes & Loadout"
      subtitle="Explore 8 atmospheric biomes, 6 unique gameplay modes, and choose your double-tap relic."
      coins={save.coins}
      onClose={onClose}
    >
      <div className="flex items-center gap-2 mb-5">
        {(
          [
            ['biomes', '8 Ancient Biomes'],
            ['modes', '6 Game Modes'],
            ['loadout', 'Equipped Power-Up'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === k
                ? 'bg-[#d4a537] text-[#14110b]'
                : 'bg-white/[0.06] text-[#d9d2c3] hover:bg-white/[0.11]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'biomes' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {BIOMES.map((biome) => {
            const owned = save.unlockedBiomes.includes(biome.id) || save.level >= biome.unlockLevel + 4;
            const selected = save.selectedBiome === biome.id;
            return (
              <div
                key={biome.id}
                className={`overflow-hidden rounded-xl border transition-colors ${
                  selected
                    ? 'border-[#e7bc55] bg-[#d4a537]/12'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="h-16 w-full relative" style={{ background: biome.previewGradient }}>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0e120f] via-transparent to-transparent" />
                  <div className="absolute bottom-2 left-3.5 right-3.5 flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-[#fbf4e4]">
                      {biome.name}
                    </span>
                    <span className="text-[11px] text-[#e6dfd0]">
                      {selected ? 'Active' : owned ? 'Unlocked' : `Lv.${biome.unlockLevel} · ${biome.unlockCost}g`}
                    </span>
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#d4a537]">{biome.subtitle}</div>
                  <p className="mt-1 text-xs text-[#bbb4a6] leading-relaxed">{biome.description}</p>
                  <div className="mt-3 flex justify-end">
                    {owned ? (
                      <button
                        onClick={() => onSelectBiome(biome.id)}
                        disabled={selected}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                          selected
                            ? 'bg-[#2e6b4e]/40 text-[#a5f5cd]'
                            : 'bg-white/10 text-white hover:bg-white/20 cursor-pointer'
                        }`}
                      >
                        {selected ? 'Selected' : 'Travel Here'}
                      </button>
                    ) : (
                      <button
                        onClick={() => onUnlockBiome(biome.id)}
                        disabled={save.coins < biome.unlockCost}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                          save.coins >= biome.unlockCost
                            ? 'temple-gold-btn cursor-pointer'
                            : 'bg-white/5 text-[#7f7a70] cursor-not-allowed'
                        }`}
                      >
                        Unlock ({biome.unlockCost.toLocaleString()} Gold)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'modes' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {GAME_MODES.map((mode) => {
            const unlocked = save.level >= mode.unlockLevel;
            const selected = save.selectedMode === mode.id;
            return (
              <button
                key={mode.id}
                onClick={() => unlocked && onSelectMode(mode.id)}
                disabled={!unlocked}
                className={`text-left rounded-xl border p-4 transition-colors ${
                  selected
                    ? 'border-[#e7bc55] bg-[#d4a537]/15'
                    : unlocked
                      ? 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] cursor-pointer'
                      : 'border-white/5 bg-white/[0.02] opacity-65 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-base font-bold text-[#fbf2dc]">{mode.name}</div>
                  {selected ? (
                    <span className="text-xs font-semibold text-[#7ae8b8]">Selected</span>
                  ) : !unlocked ? (
                    <span className="flex items-center gap-1 text-xs text-[#f0c75e]">
                      <Lock className="h-3.5 w-3.5" /> Level {mode.unlockLevel}
                    </span>
                  ) : (
                    <span className="text-xs text-[#aba496]">Available</span>
                  )}
                </div>
                <div className="mt-1 text-xs text-[#d4a537]">{mode.tagline}</div>
                <p className="mt-2 text-xs text-[#c2bbb0] leading-relaxed">{mode.description}</p>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'loadout' && (
        <div>
          <p className="text-xs text-[#bdb6a8] mb-3.5">
            Choose which ancient relic activates when you double-tap or press <strong className="text-[#f2c657]">E</strong> during a run.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {POWER_UPS.filter((p) => p.type !== 'treasure_bonus').map((p) => {
              const active = save.equippedPowerUp === p.type;
              return (
                <button
                  key={p.type}
                  onClick={() => onSelectEquippedPowerUp(p.type)}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#e7bc55] bg-[#d4a537]/15'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-4 w-4 rounded-sm shrink-0"
                      style={{ backgroundColor: p.colorHex }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#f3ece0]">{p.name}</div>
                      <div className="text-xs text-[#b5ae9f]">{p.shortDesc}</div>
                    </div>
                  </div>
                  {active && <Check className="h-4 w-4 text-[#f2c657] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </ModalShell>
  );
};

/* ========================= UPGRADE STORE ========================= */
export const StoreModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onBuyRevive: () => void;
  onBuyHeadstart: () => void;
  onAddCoins: (amount: number) => void;
}> = ({ save, onClose, onBuyUpgrade, onBuyRevive, onBuyHeadstart, onAddCoins }) => (
  <ModalShell
    title="Temple Upgrade Store"
    subtitle="Add free gold coins or spend coins on permanent relic upgrades and expedition supplies."
    coins={save.coins}
    onAddCoins={onAddCoins}
    onClose={onClose}
  >
    {/* Free Gold Coins Pack Row */}
    <div className="mb-5 rounded-xl bg-gradient-to-r from-[#d4a537]/18 via-[#b8861e]/12 to-[#d4a537]/18 border border-[#e7bc55]/45 p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#fff0a8] via-[#e2ae38] to-[#916314] border border-[#ffea96] shadow-[0_0_16px_rgba(242,198,87,0.45)]">
            <Plus className="h-5 w-5 text-[#2b1c04] stroke-[3]" />
          </span>
          <div>
            <div className="text-sm font-bold text-[#fbf2dc]">Add Gold Coins</div>
            <div className="text-xs text-[#d6cbb2]">Instantly add bonus coins to your expedition pouch.</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[1000, 5000, 10000].map((amount) => (
            <button
              key={amount}
              onClick={() => onAddCoins(amount)}
              data-testid={`store_add_coins_${amount}`}
              className="temple-gold-btn rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              +{amount.toLocaleString()} Gold
            </button>
          ))}
        </div>
      </div>
    </div>

    {/* Consumables row */}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
      <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] border border-white/10 p-4">
        <div className="flex items-center gap-3">
          <Heart className="h-6 w-6 text-[#58d69a] shrink-0" />
          <div>
            <div className="text-sm font-semibold text-[#fbf2dc]">
              Revive Token <span className="font-mono-num text-xs text-[#a59f92]">({save.reviveTokens} owned)</span>
            </div>
            <div className="text-xs text-[#b5ae9f]">Continue running immediately after a fall or impact.</div>
          </div>
        </div>
        <button
          onClick={onBuyRevive}
          disabled={save.coins < 300}
          className={`rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap ${
            save.coins >= 300 ? 'temple-gold-btn cursor-pointer' : 'bg-white/5 text-[#7c776d] cursor-not-allowed'
          }`}
        >
          300 Gold
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] border border-white/10 p-4">
        <div className="flex items-center gap-3">
          <Zap className="h-6 w-6 text-[#f2c657] shrink-0" />
          <div>
            <div className="text-sm font-semibold text-[#fbf2dc]">
              Headstart Pack <span className="font-mono-num text-xs text-[#a59f92]">({save.headstartTokens} owned)</span>
            </div>
            <div className="text-xs text-[#b5ae9f]">Launch a run with Sun Dash boost + Relic Shield active.</div>
          </div>
        </div>
        <button
          onClick={onBuyHeadstart}
          disabled={save.coins < 250}
          className={`rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap ${
            save.coins >= 250 ? 'temple-gold-btn cursor-pointer' : 'bg-white/5 text-[#7c776d] cursor-not-allowed'
          }`}
        >
          250 Gold
        </button>
      </div>
    </div>

    {/* 7 Permanent Upgrades */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {UPGRADES.map((u) => {
        const lvl = save.upgrades[u.id] || 0;
        const maxed = lvl >= u.maxLevel;
        const price = StoreManager.getUpgradePrice(u.id, lvl);
        const canAfford = save.coins >= price;

        return (
          <div
            key={u.id}
            className="flex flex-col justify-between rounded-xl bg-white/[0.03] border border-white/10 p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#fbf2dc]">{u.name}</span>
                <span className="font-mono-num text-xs text-[#d4a537]">
                  Lv. {lvl} / {u.maxLevel}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#b8b1a3]">{u.description}</p>
              <div className="mt-1.5 text-[11px] text-[#8de0b6]">{u.effectPerLevel}</div>

              {/* Level pip bars */}
              <div className="mt-3 flex gap-1.5">
                {Array.from({ length: u.maxLevel }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-1.5 flex-1 rounded-full ${
                      i < lvl ? 'bg-[#e7bc55]' : 'bg-white/12'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              {maxed ? (
                <span className="text-xs font-semibold text-[#7ae8b8]">Max Level Reached</span>
              ) : (
                <button
                  onClick={() => onBuyUpgrade(u.id)}
                  disabled={!canAfford}
                  className={`rounded-lg px-4 py-2 text-xs font-bold ${
                    canAfford ? 'temple-gold-btn cursor-pointer' : 'bg-white/5 text-[#7d786e] cursor-not-allowed'
                  }`}
                >
                  Upgrade · {price.toLocaleString()} Gold
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  </ModalShell>
);

/* ========================= MISSIONS ========================= */
export const MissionsModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onClaimMission: (id: string) => void;
}> = ({ save, onClose, onClaimMission }) => {
  const [cat, setCat] = useState<MissionCategory>('daily');
  const [countdown, setCountdown] = useState('');

  useEffect(() => {
    const updateTimer = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
      const diff = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      setCountdown(`${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, []);

  const list = MISSIONS.filter((m) => m.category === cat);

  return (
    <ModalShell
      title="Expedition Missions"
      subtitle={`Track live gameplay milestones and claim gold & XP · Daily refresh in ${countdown}`}
      coins={save.coins}
      onClose={onClose}
    >
      <div className="flex items-center gap-2 mb-5">
        {(
          [
            ['daily', 'Daily Missions'],
            ['weekly', 'Weekly Missions'],
            ['permanent', 'Permanent Milestones'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setCat(k)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              cat === k
                ? 'bg-[#d4a537] text-[#14110b]'
                : 'bg-white/[0.06] text-[#d9d2c3] hover:bg-white/[0.11]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {list.map((m) => {
          const p = save.missions[m.id] || { progress: 0, completed: false, claimed: false };
          const pct = Math.min(100, Math.round((p.progress / m.target) * 100));
          return (
            <div
              key={m.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-white/10 p-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#fbf2dc]">{m.title}</span>
                  <span className="font-mono-num text-xs text-[#cfc8b8]">
                    {Math.min(m.target, p.progress).toLocaleString()} / {m.target.toLocaleString()}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#b5ae9f]">{m.description}</p>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-black/50">
                  <div
                    className={`h-full rounded-full ${
                      p.completed ? 'bg-[#4dc28a]' : 'bg-[#e7bc55]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2 text-[11px] text-[#f0c75e]">
                  Reward: {m.coinReward.toLocaleString()} Gold · {m.xpReward} XP
                </div>
              </div>

              <div className="shrink-0">
                {p.claimed ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7ae8b8]">
                    <Check className="h-4 w-4" /> Claimed
                  </span>
                ) : p.completed ? (
                  <button
                    onClick={() => onClaimMission(m.id)}
                    className="temple-gold-btn rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    Claim Reward
                  </button>
                ) : (
                  <span className="font-mono-num text-xs text-[#918b7e]">{pct}%</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
};

/* ========================= ACHIEVEMENTS ========================= */
export const AchievementsModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onClaimAchievement: (id: string) => void;
}> = ({ save, onClose, onClaimAchievement }) => (
  <ModalShell
    title="Temple Achievements"
    subtitle="Permanent explorer honors earned across all runs."
    coins={save.coins}
    onClose={onClose}
  >
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {ACHIEVEMENTS.map((a) => {
        const p = save.achievements[a.id] || { progress: 0, unlocked: false, claimed: false };
        const pct = Math.min(100, Math.round((p.progress / a.target) * 100));
        return (
          <div
            key={a.id}
            className={`rounded-xl border p-4 flex flex-col justify-between ${
              p.unlocked
                ? 'bg-[#2e6b4e]/14 border-[#4dc28a]/40'
                : 'bg-white/[0.03] border-white/10'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#d4a537]">
                <span>{a.category}</span>
                <span className="font-mono-num">
                  {Math.min(a.target, p.progress).toLocaleString()} / {a.target.toLocaleString()}
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-[#fbf2dc]">{a.name}</div>
              <p className="mt-1 text-xs text-[#b8b1a3]">{a.description}</p>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/50">
                <div
                  className={`h-full rounded-full ${p.unlocked ? 'bg-[#4dc28a]' : 'bg-[#e7bc55]'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] text-[#f0c75e]">
                +{a.coinReward} Gold · +{a.xpReward} XP
              </span>
              {p.claimed ? (
                <span className="text-xs font-semibold text-[#7ae8b8]">Claimed</span>
              ) : p.unlocked ? (
                <button
                  onClick={() => onClaimAchievement(a.id)}
                  className="temple-gold-btn rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Claim
                </button>
              ) : (
                <span className="text-xs text-[#8f897c]">Locked</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  </ModalShell>
);

/* ========================= 7-DAY DAILY LOGIN REWARDS ========================= */
export const DailyRewardsModal: React.FC<{
  save: SaveData;
  onClose: () => void;
  onClaimToday: () => void;
}> = ({ save, onClose, onClaimToday }) => {
  const canClaim = DailyRewardManager.canClaimToday(save);
  const currentDay = save.dailyLogin.streakDay;

  return (
    <ModalShell
      title="7-Day Expedition Rewards"
      subtitle="Return daily to claim gold, XP, relic tokens, and the rare Golden Relic Hunter skin on Day 7."
      coins={save.coins}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {DAILY_REWARDS.map((r) => {
          const isDay7 = r.day === 7;
          const claimed = save.dailyLogin.claimedDays.includes(r.day) && !(r.day === currentDay && canClaim);
          const isToday = r.day === currentDay && canClaim;

          return (
            <div
              key={r.day}
              className={`rounded-xl border p-4 flex flex-col justify-between ${
                isDay7 ? 'col-span-2' : ''
              } ${
                isToday
                  ? 'border-[#f2c657] bg-[#d4a537]/18'
                  : claimed
                    ? 'border-[#4dc28a]/40 bg-[#2e6b4e]/14'
                    : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-[#f7dc8c]">{r.title}</span>
                {isDay7 ? (
                  <Sparkles className="h-4 w-4 text-[#f2c657]" />
                ) : (
                  <Gift className="h-4 w-4 text-[#d4a537]" />
                )}
              </div>
              <div className="my-3 text-sm font-semibold text-[#fbf2dc]">{r.detail}</div>
              <div className="text-xs">
                {claimed ? (
                  <span className="text-[#7ae8b8] font-semibold">Claimed</span>
                ) : isToday ? (
                  <span className="text-[#fae08c] font-semibold">Available Today</span>
                ) : (
                  <span className="text-[#928c7f]">Upcoming</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 border-t border-white/10 pt-4">
        <div className="text-xs text-[#b8b1a3]">
          {canClaim
            ? `Day ${currentDay} reward is ready to collect.`
            : 'Today’s reward has been claimed. Come back tomorrow for the next day!'}
        </div>
        <button
          onClick={onClaimToday}
          disabled={!canClaim}
          className={`rounded-xl px-6 py-3 text-sm font-display font-bold tracking-[0.08em] uppercase ${
            canClaim ? 'temple-gold-btn cursor-pointer' : 'bg-white/5 text-[#807a6f] cursor-not-allowed'
          }`}
        >
          {canClaim ? `Claim Day ${currentDay}` : 'Claimed Today'}
        </button>
      </div>
    </ModalShell>
  );
};
