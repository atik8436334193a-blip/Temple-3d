import React, { useRef, useState } from 'react';
import {
  FolderOpen,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { musicPlayer, MusicPlayerState } from '../systems/MusicPlayerManager';

interface MusicPlayerModalProps {
  state: MusicPlayerState;
  isInGameplay?: boolean;
  onClose: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const MusicPlayerModal: React.FC<MusicPlayerModalProps> = ({
  state,
  isInGameplay = false,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lastNonZeroVolume, setLastNonZeroVolume] = useState<number>(
    state.volume > 0 ? state.volume : 0.8
  );

  const currentTrack =
    state.tracks.find((t) => t.id === state.currentTrackId) || null;
  const maxDuration =
    state.duration > 0 ? state.duration : currentTrack?.duration || 0;
  const clampedCurrentTime = Math.min(state.currentTime, maxDuration || state.currentTime);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    // Reset input value after copying File array so selecting the same file again still fires onChange
    e.target.value = '';
    if (selected.length > 0) {
      void musicPlayer.addFiles(selected);
    }
  };

  const handleVolumeMuteToggle = () => {
    if (state.volume > 0) {
      setLastNonZeroVolume(state.volume);
      musicPlayer.setVolume(0);
    } else {
      musicPlayer.setVolume(lastNonZeroVolume > 0 ? lastNonZeroVolume : 0.8);
    }
  };

  const repeatLabel =
    state.repeatMode === 'one'
      ? 'Repeat One'
      : state.repeatMode === 'all'
        ? 'Repeat All'
        : 'Repeat Off';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-3 sm:p-6">
      <div
        className="temple-panel flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Music Player"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d4a537]/20 border border-[#d4a537]/45 text-[#f2c657]">
              <Music className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#fbf2dc] truncate">
                Music Player
              </h2>
              <p className="text-[11px] sm:text-xs text-[#aba496] truncate">
                {isInGameplay
                  ? 'Run paused safely · Music keeps playing when you close'
                  : 'Play music from your device across menu and runs'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[#ded7c8] hover:bg-white/[0.12] hover:text-white transition-colors cursor-pointer"
            aria-label="Close Music Player"
            title="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="temple-scroll flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Error Banner */}
          {state.error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200">
              <span>{state.error}</span>
              <button
                type="button"
                onClick={() => musicPlayer.clearError()}
                className="shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Now Playing & Transport Controls Card */}
          <div className="rounded-2xl bg-white/[0.04] border border-[#d4a537]/25 p-4 space-y-4">
            {/* Track Info */}
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                  state.isPlaying
                    ? 'bg-[#d4a537]/25 border-[#f0c75e]/60 text-[#f7dc8c]'
                    : 'bg-white/[0.05] border-white/10 text-[#9c9689]'
                }`}
              >
                <Music className={`h-6 w-6 ${state.isPlaying ? 'animate-pulse' : ''}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-[0.16em] text-[#d4a537]">
                  {state.isPlaying
                    ? 'Now Playing'
                    : currentTrack
                      ? 'Paused'
                      : 'No Song Selected'}
                </div>
                <div className="mt-0.5 font-display text-base sm:text-lg font-bold text-[#fbf2dc] truncate">
                  {currentTrack ? currentTrack.name : 'Select audio from your device'}
                </div>
                {currentTrack && (
                  <div className="text-[11px] text-[#9e998c] truncate">
                    {currentTrack.fileName}
                  </div>
                )}
              </div>
            </div>

            {/* Seek / Progress Bar */}
            <div>
              <input
                type="range"
                min={0}
                max={maxDuration > 0 ? maxDuration : 1}
                step={0.1}
                value={maxDuration > 0 ? clampedCurrentTime : 0}
                disabled={!currentTrack || maxDuration <= 0}
                onChange={(e) => musicPlayer.seek(parseFloat(e.target.value))}
                aria-label="Music playback progress"
                className="w-full accent-[#e7bc55] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              />
              <div className="mt-1 flex items-center justify-between font-mono-num text-[11px] text-[#c7c0b0]">
                <span>{formatTime(clampedCurrentTime)}</span>
                <span>{formatTime(maxDuration)}</span>
              </div>
            </div>

            {/* Transport Controls: Shuffle, Previous, Play/Pause, Next, Repeat */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => musicPlayer.toggleShuffle()}
                disabled={state.tracks.length === 0}
                aria-label={state.shuffle ? 'Shuffle On' : 'Shuffle Off'}
                title={state.shuffle ? 'Shuffle On' : 'Shuffle Off'}
                className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  state.shuffle
                    ? 'bg-[#d4a537]/25 border-[#e7bc55]/60 text-[#f7dc8c]'
                    : 'bg-white/[0.04] border-white/10 text-[#b8b1a2] hover:bg-white/[0.08] hover:text-[#f3ece0]'
                }`}
              >
                <Shuffle className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => musicPlayer.previous()}
                  disabled={state.tracks.length === 0}
                  aria-label="Previous Song"
                  title="Previous"
                  className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.06] border border-white/10 text-[#f3ece0] hover:bg-white/[0.12] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <SkipBack className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => musicPlayer.togglePlayPause()}
                  disabled={state.tracks.length === 0}
                  aria-label={state.isPlaying ? 'Pause Music' : 'Play Music'}
                  title={state.isPlaying ? 'Pause' : 'Play'}
                  className="temple-gold-btn flex h-12 w-14 items-center justify-center rounded-xl cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:transform-none"
                >
                  {state.isPlaying ? (
                    <Pause className="h-6 w-6 fill-current" />
                  ) : (
                    <Play className="h-6 w-6 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => musicPlayer.next()}
                  disabled={state.tracks.length === 0}
                  aria-label="Next Song"
                  title="Next"
                  className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.06] border border-white/10 text-[#f3ece0] hover:bg-white/[0.12] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <SkipForward className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => musicPlayer.cycleRepeatMode()}
                disabled={state.tracks.length === 0}
                aria-label={repeatLabel}
                title={repeatLabel}
                className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  state.repeatMode !== 'off'
                    ? 'bg-[#d4a537]/25 border-[#e7bc55]/60 text-[#f7dc8c]'
                    : 'bg-white/[0.04] border-white/10 text-[#b8b1a2] hover:bg-white/[0.08] hover:text-[#f3ece0]'
                }`}
              >
                {state.repeatMode === 'one' ? (
                  <Repeat1 className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Repeat / Shuffle Status Badges */}
            <div className="flex items-center justify-between text-[11px] text-[#9e998c]">
              <span>Shuffle: {state.shuffle ? 'On' : 'Off'}</span>
              <span>{repeatLabel}</span>
            </div>

            {/* Volume Control */}
            <div className="flex items-center gap-3 rounded-xl bg-black/25 border border-white/10 px-3 py-2.5">
              <button
                type="button"
                onClick={handleVolumeMuteToggle}
                aria-label={state.volume === 0 ? 'Unmute Music Player' : 'Mute Music Player'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-[#e2dac8] hover:text-[#f2c657] cursor-pointer"
              >
                {state.volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-[#9c9689]" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#f0c75e]" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={state.volume}
                onChange={(e) => musicPlayer.setVolume(parseFloat(e.target.value))}
                aria-label="Music Player Volume"
                className="flex-1 accent-[#e7bc55] cursor-pointer"
              />
              <span className="w-10 text-right font-mono-num text-xs font-semibold text-[#f0c75e]">
                {Math.round(state.volume * 100)}%
              </span>
            </div>
          </div>

          {/* My Music / Device Music Section */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d4a537]">
                  My Music · Device Music ({state.tracks.length})
                </h3>
                <p className="text-[11px] text-[#9e998c]">
                  Supports MP3, M4A, WAV, OGG, AAC, FLAC &amp; WebM
                </p>
              </div>

              <button
                type="button"
                disabled={state.isImporting}
                onClick={() => fileInputRef.current?.click()}
                className="temple-gold-btn flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-display font-bold tracking-[0.06em] uppercase cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                <FolderOpen className="h-4 w-4" />
                <span>{state.isImporting ? 'Loading Audio...' : 'Browse Device Music'}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.flac,.opus,.webm,.weba,application/ogg"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {state.tracks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-6 text-center">
                <Music className="mx-auto h-7 w-7 text-[#d4a537]/75" />
                <div className="mt-2 text-sm font-semibold text-[#ece5d6]">
                  No Device Songs Added Yet
                </div>
                <p className="mt-1 text-xs text-[#9e998c]">
                  Tap &ldquo;Browse Device Music&rdquo; to select MP3 or other audio files from your phone.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {state.tracks.map((track, idx) => {
                  const isCurrent = track.id === state.currentTrackId;
                  const isActivePlaying = isCurrent && state.isPlaying;
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${
                        isCurrent
                          ? 'bg-[#d4a537]/15 border-[#e7bc55]/55'
                          : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isCurrent) {
                            musicPlayer.togglePlayPause();
                          } else {
                            void musicPlayer.selectAndPlayTrack(track.id);
                          }
                        }}
                        className="flex flex-1 min-w-0 items-center gap-3 text-left py-1 cursor-pointer"
                      >
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono-num text-xs font-bold ${
                            isCurrent
                              ? 'bg-[#d4a537] text-[#14110b]'
                              : 'bg-white/[0.06] text-[#c7c0b0]'
                          }`}
                        >
                          {isActivePlaying ? (
                            <Pause className="h-4 w-4 fill-current" />
                          ) : isCurrent ? (
                            <Play className="h-4 w-4 fill-current ml-0.5" />
                          ) : (
                            idx + 1
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-xs sm:text-sm font-semibold truncate ${
                              isCurrent ? 'text-[#fbf2dc]' : 'text-[#e2dac8]'
                            }`}
                          >
                            {track.name}
                          </div>
                          <div className="text-[11px] text-[#9e998c] truncate">
                            {track.duration > 0 ? formatTime(track.duration) : 'Audio Track'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => musicPlayer.removeTrack(track.id)}
                        aria-label={`Remove ${track.name}`}
                        title="Remove from playlist"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#9c9689] hover:bg-red-950/50 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
