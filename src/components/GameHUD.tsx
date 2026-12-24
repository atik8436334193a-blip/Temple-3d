import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Music,
  Pause,
  Zap,
} from 'lucide-react';
import { getPowerUpByType } from '../data/gameData';
import { InputAction } from '../engine/InputManager';
import { HudSnapshot, SaveData } from '../types/game';

interface GameHUDProps {
  hud: HudSnapshot;
  save: SaveData;
  musicPlaying?: boolean;
  onOpenMusic?: () => void;
  onPause: () => void;
  onTouchAction: (action: InputAction) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  save,
  musicPlaying = false,
  onOpenMusic,
  onPause,
  onTouchAction,
}) => {
  const equippedDef = getPowerUpByType(save.equippedPowerUp);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Speed Lines Visual Effect at high velocity / Sun Dash */}
      {hud.speedLinesActive && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="speed-line absolute left-3 top-1/4 h-40 w-0.5 bg-gradient-to-b from-transparent via-[#f7dc8c]/65 to-transparent" />
          <div className="speed-line absolute right-3 top-1/3 h-44 w-0.5 bg-gradient-to-b from-transparent via-[#f7dc8c]/65 to-transparent" />
          <div className="speed-line absolute left-9 bottom-1/4 h-36 w-0.5 bg-gradient-to-b from-transparent via-[#ff9d3b]/55 to-transparent" />
          <div className="speed-line absolute right-9 bottom-1/3 h-36 w-0.5 bg-gradient-to-b from-transparent via-[#ff9d3b]/55 to-transparent" />
        </div>
      )}

      {/* Top Perimeter HUD */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Score, Distance, Multiplier */}
        <div className="temple-panel-subtle rounded-xl px-3.5 py-2.5 min-w-[148px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-mono-num text-xl sm:text-2xl font-bold text-[#fbf4e4] leading-none">
              {hud.score.toLocaleString()}
            </span>
            <span className="font-mono-num text-xs font-semibold text-[#f0c75e]">
              {hud.multiplier.toFixed(1).replace(/\.0$/, '')}x
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-[#c7c0b0]">
            <span className="font-mono-num font-semibold text-[#f0e7d5]">
              {hud.distance.toLocaleString()}m
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[135px]">{hud.biomeName}</span>
          </div>
          {/* Subtle Mission Progress Bar */}
          <div className="mt-2">
            <div className="text-[10px] text-[#afa898] truncate max-w-[190px]">
              {hud.trackedMissionTitle}
            </div>
            <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#44a876]"
                style={{ width: `${Math.round(hud.trackedMissionRatio * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Top-Center: Mode Objective or Time Challenge Countdown */}
        <div className="hidden md:flex flex-col items-center">
          <div className="temple-panel-subtle rounded-xl px-4 py-2 text-center">
            <div className="text-[11px] font-medium text-[#d4a537]">
              {hud.modeLabel}
              {hud.modeTimeRemaining !== undefined && (
                <span className="ml-2 font-mono-num text-sm font-bold text-[#ffdf7a]">
                  {Math.ceil(hud.modeTimeRemaining)}s
                </span>
              )}
            </div>
            <div className="mt-0.5 font-mono-num text-xs text-[#ece5d6]">
              {hud.modeObjectiveText}
            </div>
            {hud.modeObjectiveRatio > 0 && (
              <div className="mt-1 h-1 w-44 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#e7bc55]"
                  style={{ width: `${Math.round(hud.modeObjectiveRatio * 100)}%` }}
                />
              </div>
            )}
          </div>

          {hud.nearMissText && (
            <div className="mt-2 font-display text-xs sm:text-sm font-bold tracking-[0.14em] text-[#fae08c] drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              {hud.nearMissText}
            </div>
          )}
        </div>

        {/* Top-Right: Coins + FPS + Pause Button */}
        <div className="pointer-events-auto flex items-center gap-2">
          {save.settings.showFps && (
            <div className="temple-panel-subtle rounded-lg px-2.5 py-2 font-mono-num text-xs text-[#9ed9b6]">
              {hud.fps} FPS
            </div>
          )}

          <div className="temple-panel-subtle flex items-center gap-2 rounded-xl px-3.5 py-2.5">
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-gradient-to-br from-[#fff0a8] via-[#e2ae38] to-[#916314]" />
            <span className="font-mono-num text-base font-bold text-[#f7dc8c]">
              {hud.coins.toLocaleString()}
            </span>
          </div>

          {onOpenMusic && (
            <button
              onClick={onOpenMusic}
              className="temple-panel-subtle flex h-11 w-11 items-center justify-center rounded-xl text-[#f3ece0] hover:border-[#f0c75e]/60 hover:text-[#f0c75e] transition-colors cursor-pointer"
              aria-label="Music Player"
              title="Music Player"
            >
              <Music className={`h-5 w-5 ${musicPlaying ? 'text-[#f0c75e]' : ''}`} />
            </button>
          )}

          <button
            onClick={onPause}
            className="temple-panel-subtle flex h-11 w-11 items-center justify-center rounded-xl text-[#f3ece0] hover:border-[#f0c75e]/60 hover:text-[#f0c75e] transition-colors cursor-pointer"
            aria-label="Pause Game"
          >
            <Pause className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Mobile near-miss callout */}
      {hud.nearMissText && (
        <div className="md:hidden text-center font-display text-xs font-bold tracking-[0.14em] text-[#fae08c] drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
          {hud.nearMissText}
        </div>
      )}

      {/* Bottom Perimeter: Active Power-ups & Optional On-Screen Touch Controls */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left: Active Buff Timers + Equipped Power-Up Trigger */}
        <div className="flex flex-col gap-2">
          {hud.activePowerUps.map((p) => {
            const def = getPowerUpByType(p.type);
            const pct = Math.max(0, Math.min(100, (p.remaining / Math.max(0.1, p.duration)) * 100));
            return (
              <div
                key={p.type}
                className="temple-panel-subtle flex items-center gap-2.5 rounded-xl px-3 py-1.5 w-48"
              >
                <span
                  className="h-3 w-3 rounded-sm shrink-0"
                  style={{ backgroundColor: def.colorHex }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#f3ece0] truncate">{def.name}</span>
                    <span className="font-mono-num text-[#d8d0c0]">{p.remaining.toFixed(1)}s</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: def.colorHex }}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          <button
            onClick={() => onTouchAction('powerup')}
            disabled={!hud.equippedPowerUpReady}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
              hud.equippedPowerUpReady
                ? 'temple-panel border-[#e7bc55]/60 text-[#fae08c] cursor-pointer hover:border-[#fae08c]'
                : 'temple-panel-subtle text-[#8f8a7f] opacity-75 cursor-default'
            }`}
          >
            <Zap className="h-4 w-4 shrink-0" />
            <div className="leading-tight">
              <div className="text-xs font-semibold whitespace-nowrap">{equippedDef.name}</div>
              <div className="font-mono-num text-[10px]">
                {hud.equippedPowerUpReady ? 'Press E / Double-Tap' : `Ready in ${hud.equippedPowerUpCooldown}s`}
              </div>
            </div>
          </button>
        </div>

        {/* Optional On-Screen Touch Controls for Mobile Players */}
        {save.settings.showTouchControls && (
          <div className="pointer-events-auto grid grid-cols-3 gap-1.5">
            <div />
            <TouchPadBtn icon={<ArrowUp className="h-5 w-5" />} label="Jump" onPress={() => onTouchAction('jump')} />
            <div />
            <TouchPadBtn icon={<ArrowLeft className="h-5 w-5" />} label="Left" onPress={() => onTouchAction('left')} />
            <TouchPadBtn icon={<ArrowDown className="h-5 w-5" />} label="Slide" onPress={() => onTouchAction('slide')} />
            <TouchPadBtn icon={<ArrowRight className="h-5 w-5" />} label="Right" onPress={() => onTouchAction('right')} />
          </div>
        )}
      </div>
    </div>
  );
};

const TouchPadBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}> = ({ icon, label, onPress }) => (
  <button
    type="button"
    aria-label={label}
    onPointerDown={(e) => {
      e.preventDefault();
      onPress();
    }}
    className="temple-panel flex h-12 w-12 items-center justify-center rounded-xl text-[#f3ece0] active:bg-[#d4a537]/30 cursor-pointer"
  >
    {icon}
  </button>
);
