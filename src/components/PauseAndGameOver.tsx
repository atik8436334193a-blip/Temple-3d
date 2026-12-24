import React from 'react';
import {
  Heart,
  Home,
  Music,
  Play,
  RotateCcw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getModeById, UI_TRANSLATIONS, xpRequiredForLevel } from '../data/gameData';
import { RunStats, SaveData } from '../types/game';

interface PauseModalProps {
  save: SaveData;
  onResume: () => void;
  onRestart: () => void;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
  onOpenMusic?: () => void;
  onOpenSettings: () => void;
  onReturnMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  save,
  onResume,
  onRestart,
  onToggleSfx,
  onToggleMusic,
  onOpenMusic,
  onOpenSettings,
  onReturnMenu,
}) => {
  const t = UI_TRANSLATIONS[save.settings.language] || UI_TRANSLATIONS.en;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
      <div className="temple-panel w-full max-w-md rounded-2xl p-6">
        <div className="text-center">
          <div className="text-xs tracking-[0.2em] uppercase text-[#d4a537]">Lost Temple</div>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#fbf2dc]">{t.paused}</h2>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="temple-gold-btn flex w-full items-center justify-center gap-2.5 rounded-xl py-3.5 text-sm font-display font-bold tracking-[0.08em] uppercase cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{t.resume}</span>
          </button>

          <button
            onClick={onRestart}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white/[0.06] border border-white/10 py-3 text-sm font-semibold text-[#f3ece0] hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-[#d4a537]" />
            <span>{t.restart}</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={onToggleSfx}
              className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                save.settings.sfxEnabled
                  ? 'bg-[#2e6b4e]/25 border-[#47a376]/50 text-[#c9f0db]'
                  : 'bg-white/[0.04] border-white/10 text-[#9c9689]'
              }`}
            >
              {save.settings.sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span>SFX {save.settings.sfxEnabled ? 'On' : 'Off'}</span>
            </button>

            <button
              onClick={onToggleMusic}
              className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                save.settings.musicEnabled
                  ? 'bg-[#2e6b4e]/25 border-[#47a376]/50 text-[#c9f0db]'
                  : 'bg-white/[0.04] border-white/10 text-[#9c9689]'
              }`}
            >
              <Music className="h-4 w-4" />
              <span>Music {save.settings.musicEnabled ? 'On' : 'Off'}</span>
            </button>
          </div>

          {onOpenMusic && (
            <button
              onClick={onOpenMusic}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.04] border border-white/10 py-2.5 text-xs font-semibold text-[#d9d2c3] hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Music className="h-4 w-4 text-[#d4a537]" />
              <span>Music Player</span>
            </button>
          )}

          <button
            onClick={onOpenSettings}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.04] border border-white/10 py-2.5 text-xs font-semibold text-[#d9d2c3] hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4 text-[#d4a537]" />
            <span>{t.settings}</span>
          </button>

          <button
            onClick={onReturnMenu}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-transparent border border-white/10 py-2.5 text-xs font-semibold text-[#b8b1a2] hover:text-[#f3ece0] hover:border-white/25 transition-colors cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>{t.mainMenu}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  save: SaveData;
  run: RunStats;
  onReviveToken: () => void;
  onReviveCoins: () => void;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  save,
  run,
  onReviveToken,
  onReviveCoins,
  onPlayAgain,
  onMainMenu,
}) => {
  const t = UI_TRANSLATIONS[save.settings.language] || UI_TRANSLATIONS.en;
  const modeDef = getModeById(run.mode);
  const canRevive = !modeDef.noRevive && run.revivesUsed < 2;
  const reviveCoinCost = 250 * (run.revivesUsed + 1);
  const xpNeeded = xpRequiredForLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / xpNeeded) * 100));

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4 overflow-y-auto">
      <div className="temple-panel w-full max-w-lg rounded-2xl p-6 my-auto">
        <div className="text-center">
          <div className="text-xs tracking-[0.22em] uppercase text-[#d4a537]">
            {modeDef.name}
            {run.modeCompleted ? ' · Objective Complete' : ''}
          </div>
          <h2 className="mt-1 font-display text-3xl font-bold text-[#fbf2dc]">
            {run.modeCompleted ? 'Expedition Triumph' : t.gameOver}
          </h2>
          {run.isNewHighScore && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#f7dc8c]">
              <Trophy className="h-4 w-4 text-[#f0c75e]" />
              <span>New Personal High Score</span>
            </div>
          )}
        </div>

        {/* Score & Core Telemetry Grid */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatTile label="Final Score" value={run.score.toLocaleString()} accent />
          <StatTile label="Distance" value={`${run.distance.toLocaleString()}m`} />
          <StatTile label="Gold Earned" value={`+${run.coins.toLocaleString()}`} accent />
          <StatTile label="XP Earned" value={`+${run.xpEarned.toLocaleString()}`} />
        </div>

        {/* Best Records & XP Level Progress */}
        <div className="mt-4 rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#f3ece0]">
              Level {save.level} {run.leveledUp ? '· Level Up!' : ''}
            </span>
            <span className="font-mono-num text-[#c7c0b0]">
              {save.xp} / {xpNeeded} XP
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/50">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#b58122] to-[#f7dc8c]"
              style={{ width: `${xpPct}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#a7a194]">
            <span>Best Score: <strong className="font-mono-num text-[#e6dfd0]">{save.highScore.toLocaleString()}</strong></span>
            <span>Best Distance: <strong className="font-mono-num text-[#e6dfd0]">{save.bestDistance.toLocaleString()}m</strong></span>
          </div>
        </div>

        {/* Completed Missions / Achievements Summary */}
        {(run.completedMissionTitles.length > 0 || run.unlockedAchievementNames.length > 0) && (
          <div className="mt-3 rounded-xl bg-[#2e6b4e]/20 border border-[#47a376]/40 p-3 text-xs text-[#d6f5e3]">
            {run.completedMissionTitles.length > 0 && (
              <div>
                Missions Completed: <strong>{run.completedMissionTitles.join(', ')}</strong>
              </div>
            )}
            {run.unlockedAchievementNames.length > 0 && (
              <div className="mt-1">
                Achievements Unlocked: <strong>{run.unlockedAchievementNames.join(', ')}</strong>
              </div>
            )}
          </div>
        )}

        {/* Revive Options */}
        {canRevive && (
          <div className="mt-4 flex flex-wrap gap-2">
            {save.reviveTokens > 0 ? (
              <button
                onClick={onReviveToken}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#2e6b4e] hover:bg-[#387f5d] border border-[#62c997]/40 py-3 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Heart className="h-4 w-4 fill-current" />
                <span>{t.revive} with Token ({save.reviveTokens} left)</span>
              </button>
            ) : (
              <button
                onClick={onReviveCoins}
                disabled={save.coins < reviveCoinCost}
                className={`flex-1 flex items-center justify-center gap-2 rounded-xl border py-3 text-xs sm:text-sm font-semibold transition-colors ${
                  save.coins >= reviveCoinCost
                    ? 'bg-[#2e6b4e] hover:bg-[#387f5d] border-[#62c997]/40 text-white cursor-pointer'
                    : 'bg-white/[0.04] border-white/10 text-[#868176] cursor-not-allowed'
                }`}
              >
                <Heart className="h-4 w-4" />
                <span>{t.revive} ({reviveCoinCost} Gold)</span>
              </button>
            )}
          </div>
        )}

        {/* Primary Play Again & Home Actions */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={onMainMenu}
            className="flex items-center justify-center gap-2 rounded-xl bg-white/[0.06] border border-white/10 py-3.5 text-sm font-semibold text-[#e8e1d1] hover:bg-white/[0.11] transition-colors cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>{t.mainMenu}</span>
          </button>

          <button
            onClick={onPlayAgain}
            className="temple-gold-btn flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-display font-bold tracking-[0.08em] uppercase cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t.playAgain}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const StatTile: React.FC<{ label: string; value: string; accent?: boolean }> = ({
  label,
  value,
  accent,
}) => (
  <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5 text-center">
    <div className="text-[11px] text-[#a59f92]">{label}</div>
    <div
      className={`mt-1 font-mono-num text-base sm:text-lg font-bold ${
        accent ? 'text-[#f7dc8c]' : 'text-[#f3ece0]'
      }`}
    >
      {value}
    </div>
  </div>
);
