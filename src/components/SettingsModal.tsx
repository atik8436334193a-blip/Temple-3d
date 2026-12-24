import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { GameSettings, GraphicsQuality, LanguageCode } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onResetSave,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-3 sm:p-6">
      <div className="temple-panel flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fbf2dc]">Settings</h2>
            <p className="text-xs text-[#aba496]">Audio, graphics performance, camera, and controls save automatically.</p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[#ded7c8] hover:bg-white/[0.12] hover:text-white cursor-pointer"
            aria-label="Close Settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="temple-scroll flex-1 overflow-y-auto p-5 space-y-5">
          {/* Audio Section */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d4a537]">Audio</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-[#f3ece0]">Music Volume</span>
                  <span className="font-mono-num text-[#f0c75e]">
                    {settings.musicEnabled ? `${Math.round(settings.musicVolume * 100)}%` : 'Muted'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) =>
                    onUpdateSettings({
                      musicVolume: parseFloat(e.target.value),
                      musicEnabled: parseFloat(e.target.value) > 0,
                    })
                  }
                  className="w-full accent-[#e7bc55] cursor-pointer"
                />
              </div>

              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-[#f3ece0]">Sound Effects Volume</span>
                  <span className="font-mono-num text-[#f0c75e]">
                    {settings.sfxEnabled ? `${Math.round(settings.sfxVolume * 100)}%` : 'Muted'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) =>
                    onUpdateSettings({
                      sfxVolume: parseFloat(e.target.value),
                      sfxEnabled: parseFloat(e.target.value) > 0,
                    })
                  }
                  className="w-full accent-[#e7bc55] cursor-pointer"
                />
              </div>
            </div>
          </section>

          {/* Graphics & Performance */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d4a537]">Graphics & Performance</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SegmentedRow<GraphicsQuality>
                label="Graphics Quality"
                value={settings.graphicsQuality}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
                onChange={(v) => onUpdateSettings({ graphicsQuality: v })}
              />

              <SegmentedRow<GraphicsQuality>
                label="Shadow Quality"
                value={settings.shadowQuality}
                options={[
                  { value: 'low', label: 'Off' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
                onChange={(v) => onUpdateSettings({ shadowQuality: v })}
              />
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-[#f3ece0]">Camera Sensitivity</span>
                <span className="font-mono-num text-[#f0c75e]">{settings.cameraSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => onUpdateSettings({ cameraSensitivity: parseFloat(e.target.value) })}
                className="w-full accent-[#e7bc55] cursor-pointer"
              />
            </div>
          </section>

          {/* Controls & Gameplay Options */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d4a537]">Controls & Interface</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <ToggleRow
                label="On-Screen Mobile Buttons"
                checked={settings.showTouchControls}
                onToggle={() => onUpdateSettings({ showTouchControls: !settings.showTouchControls })}
              />
              <ToggleRow
                label="Swap Left / Right Controls"
                checked={settings.invertHorizontal}
                onToggle={() => onUpdateSettings({ invertHorizontal: !settings.invertHorizontal })}
              />
              <ToggleRow
                label="Haptic Vibration"
                checked={settings.vibrationEnabled}
                onToggle={() => onUpdateSettings({ vibrationEnabled: !settings.vibrationEnabled })}
              />
              <ToggleRow
                label="Show FPS Counter"
                checked={settings.showFps}
                onToggle={() => onUpdateSettings({ showFps: !settings.showFps })}
              />
            </div>

            <SegmentedRow<LanguageCode>
              label="Language"
              value={settings.language}
              options={[
                { value: 'en', label: 'English' },
                { value: 'es', label: 'Español' },
                { value: 'fr', label: 'Français' },
                { value: 'de', label: 'Deutsch' },
              ]}
              onChange={(v) => onUpdateSettings({ language: v })}
            />
          </section>

          {/* Reset Save Data */}
          <section className="border-t border-white/10 pt-4">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-950/30 px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-950/55 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset All Game Data</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/50 bg-red-950/40 p-3.5">
                <span className="text-xs text-red-200">
                  Erase coins, high scores, characters, and upgrades permanently?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      onResetSave();
                      setConfirmReset(false);
                    }}
                    className="rounded-lg bg-red-600 hover:bg-red-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

function SegmentedRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
      <div className="text-xs font-semibold text-[#f3ece0] mb-2">{label}</div>
      <div className="flex gap-1.5">
        {options.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              value === opt.value
                ? 'bg-[#d4a537] text-[#14110b]'
                : 'bg-white/[0.06] text-[#d4cdbe] hover:bg-white/[0.12]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ label, checked, onToggle }) => (
  <button
    onClick={onToggle}
    className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-white/10 px-3.5 py-3 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
  >
    <span className="text-xs font-semibold text-[#f3ece0]">{label}</span>
    <span
      className={`text-xs font-bold ${checked ? 'text-[#6ee7b7]' : 'text-[#8e887b]'}`}
    >
      {checked ? 'On' : 'Off'}
    </span>
  </button>
);
