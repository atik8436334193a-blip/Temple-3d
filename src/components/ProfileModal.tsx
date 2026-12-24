import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  Coins,
  Compass,
  Footprints,
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS, BIOMES, CHARACTERS, xpRequiredForLevel } from '../data/gameData';
import { AvatarPresetId, PlayerProfile, SaveData } from '../types/game';
import { processUploadedImageFile } from '../utils/imageUpload';
import { AVATAR_PRESETS, PlayerAvatar } from './PlayerAvatar';

interface ProfileModalProps {
  save: SaveData;
  onUpdateProfile: (patch: Partial<PlayerProfile>) => boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  save,
  onUpdateProfile,
  onClose,
}) => {
  const profile = save.profile;
  const xpNeeded = xpRequiredForLevel(save.level);
  const xpRatio = Math.min(100, Math.round((save.xp / xpNeeded) * 100));

  // Profile Edit State
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftUsername, setDraftUsername] = useState(profile.username);
  const [draftAvatarPreset, setDraftAvatarPreset] = useState<AvatarPresetId>(
    profile.avatarPreset
  );
  const [draftCustomAvatar, setDraftCustomAvatar] = useState<string | null>(
    profile.customAvatarImage
  );
  const [profileFeedback, setProfileFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // After Banner Upload & Preview State
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBanner, setPendingBanner] = useState<string | null>(null);
  const [pendingBannerName, setPendingBannerName] = useState<string>('');
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [bannerFeedback, setBannerFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraftName(profile.displayName);
      setDraftUsername(profile.username);
      setDraftAvatarPreset(profile.avatarPreset);
      setDraftCustomAvatar(profile.customAvatarImage);
    }
  }, [
    isEditing,
    profile.displayName,
    profile.username,
    profile.avatarPreset,
    profile.customAvatarImage,
  ]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draftName.trim().slice(0, 28);
    const cleanedUser = draftUsername
      .trim()
      .replace(/^@+/, '')
      .replace(/\s+/g, '_')
      .slice(0, 24);

    if (!cleanedName) {
      setProfileFeedback({
        kind: 'error',
        text: 'Please enter a player name before saving.',
      });
      return;
    }
    if (!cleanedUser) {
      setProfileFeedback({
        kind: 'error',
        text: 'Please enter a valid username.',
      });
      return;
    }

    const ok = onUpdateProfile({
      displayName: cleanedName,
      username: cleanedUser,
      avatarPreset: draftAvatarPreset,
      customAvatarImage: draftCustomAvatar,
    });

    if (!ok) {
      setProfileFeedback({
        kind: 'error',
        text: 'Storage limit reached. Try using a preset emblem or smaller avatar photo.',
      });
      return;
    }

    setDraftName(cleanedName);
    setDraftUsername(cleanedUser);
    setIsEditing(false);
    setProfileFeedback({
      kind: 'success',
      text: 'Profile saved.',
    });
  };

  const handleCancelEdit = () => {
    setDraftName(profile.displayName);
    setDraftUsername(profile.username);
    setDraftAvatarPreset(profile.avatarPreset);
    setDraftCustomAvatar(profile.customAvatarImage);
    setProfileFeedback(null);
    setIsEditing(false);
  };

  const handleAvatarFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingAvatar(true);
    setProfileFeedback(null);
    const res = await processUploadedImageFile(file, {
      maxWidth: 320,
      maxHeight: 320,
      quality: 0.85,
    });
    setUploadingAvatar(false);

    if (!res.ok) {
      setProfileFeedback({ kind: 'error', text: res.error });
      return;
    }

    setDraftCustomAvatar(res.dataUrl);
  };

  const handleBannerFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingBanner(true);
    setBannerFeedback(null);

    const res = await processUploadedImageFile(file, {
      maxWidth: 1200,
      maxHeight: 420,
      quality: 0.85,
    });
    setUploadingBanner(false);

    if (!res.ok) {
      setBannerFeedback({ kind: 'error', text: res.error });
      return;
    }

    setPendingBanner(res.dataUrl);
    setPendingBannerName(file.name || 'Selected Banner');
  };

  const handleApplyBanner = () => {
    if (!pendingBanner) return;
    const ok = onUpdateProfile({ afterBannerImage: pendingBanner });
    if (!ok) {
      setBannerFeedback({
        kind: 'error',
        text: 'Could not save banner due to device storage limits. Please choose a smaller image.',
      });
      return;
    }
    setPendingBanner(null);
    setPendingBannerName('');
    setBannerFeedback({
      kind: 'success',
      text: 'After Banner applied and saved to your Home Screen.',
    });
  };

  const handleRemoveBanner = () => {
    onUpdateProfile({ afterBannerImage: null });
    setPendingBanner(null);
    setPendingBannerName('');
    setBannerFeedback({
      kind: 'success',
      text: 'After Banner removed. Home Screen restored to default.',
    });
  };

  const unlockedAchievementCount = Object.values(save.achievements).filter(
    (a) => a.unlocked
  ).length;

  const previewSource = pendingBanner || profile.afterBannerImage;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-3 sm:p-6">
      <div
        className="temple-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Player Profile"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d4a537]/20 border border-[#d4a537]/45 text-[#f2c657]">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#fbf2dc] truncate">
                Explorer Profile
              </h2>
              <p className="text-[11px] sm:text-xs text-[#aba496] truncate">
                Customize your identity, track career stats, and set your Home Screen After Banner
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-testid="profile_close_button"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[#ded7c8] hover:bg-white/[0.12] hover:text-white transition-colors cursor-pointer"
            aria-label="Close Profile"
            title="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="temple-scroll flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Profile Identity & Level Card */}
          <section className="rounded-2xl bg-white/[0.04] border border-[#d4a537]/30 p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <PlayerAvatar
                  preset={isEditing ? draftAvatarPreset : profile.avatarPreset}
                  customImage={isEditing ? draftCustomAvatar : profile.customAvatarImage}
                  displayName={isEditing ? draftName : profile.displayName}
                  sizeClass="h-16 w-16 sm:h-18 sm:w-18"
                  iconClass="h-8 w-8"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg sm:text-xl font-bold text-[#fbf2dc] truncate max-w-[220px] sm:max-w-xs">
                      {profile.displayName}
                    </h3>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#d4a537]/20 border border-[#d4a537]/50 px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#f7dc8c]">
                      Lv. {save.level}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono-num text-xs text-[#c7c0b0] truncate">
                    @{profile.username}
                  </div>
                  <div className="mt-2 flex items-center gap-2.5">
                    <div className="h-2 w-32 sm:w-44 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#d4a537] to-[#f7dc8c]"
                        style={{ width: `${xpRatio}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[11px] text-[#aba496]">
                      {save.xp.toLocaleString()} / {xpNeeded.toLocaleString()} XP
                    </span>
                  </div>
                </div>
              </div>

              {!isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileFeedback(null);
                    setIsEditing(true);
                  }}
                  data-testid="edit_profile_button"
                  className="flex items-center gap-1.5 rounded-xl bg-white/[0.07] border border-[#d4a537]/40 px-3.5 py-2 text-xs font-semibold text-[#f7dc8c] hover:bg-[#d4a537]/20 transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Profile</span>
                </button>
              )}
            </div>

            {profileFeedback && (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                  profileFeedback.kind === 'error'
                    ? 'border-red-500/40 bg-red-950/35 text-red-200'
                    : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                }`}
              >
                <span>{profileFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setProfileFeedback(null)}
                  className="text-[11px] font-semibold opacity-80 hover:opacity-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Inline Profile Editor */}
            {isEditing && (
              <form
                onSubmit={handleSaveProfile}
                className="space-y-4 border-t border-white/10 pt-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d4a537]">
                      Player Name
                    </span>
                    <input
                      type="text"
                      maxLength={28}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="Enter player name"
                      data-testid="profile_name_input"
                      className="w-full rounded-xl bg-black/40 border border-white/15 px-3 py-2.5 text-sm text-[#fbf2dc] placeholder:text-[#7e786d] focus:border-[#f0c75e] focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d4a537]">
                      Username
                    </span>
                    <div className="flex items-center rounded-xl bg-black/40 border border-white/15 focus-within:border-[#f0c75e] px-3">
                      <span className="text-sm text-[#9e998c] select-none">@</span>
                      <input
                        type="text"
                        maxLength={24}
                        value={draftUsername}
                        onChange={(e) =>
                          setDraftUsername(e.target.value.replace(/^@+/, ''))
                        }
                        placeholder="explorer_01"
                        data-testid="profile_username_input"
                        className="w-full bg-transparent py-2.5 pl-1 text-sm text-[#fbf2dc] placeholder:text-[#7e786d] focus:outline-none"
                      />
                    </div>
                  </label>
                </div>

                {/* Avatar Selection */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d4a537]">
                      Profile Picture / Crest
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => avatarInputRef.current?.click()}
                        data-testid="upload_avatar_button"
                        className="flex items-center gap-1.5 rounded-lg bg-white/[0.07] border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#f3ece0] hover:bg-white/[0.14] cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#f0c75e]" />
                        <span>{uploadingAvatar ? 'Loading...' : 'Upload Photo'}</span>
                      </button>
                      {draftCustomAvatar && (
                        <button
                          type="button"
                          onClick={() => setDraftCustomAvatar(null)}
                          className="flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-[#ded7c8] hover:bg-white/[0.12] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Use Crest</span>
                        </button>
                      )}
                    </div>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                      onChange={(e) => void handleAvatarFileSelected(e)}
                      className="hidden"
                    />
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {AVATAR_PRESETS.map((preset) => {
                      const active = !draftCustomAvatar && draftAvatarPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setDraftCustomAvatar(null);
                            setDraftAvatarPreset(preset.id);
                          }}
                          className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#d4a537]/20 border-[#f0c75e] text-[#fbf2dc]'
                              : 'bg-black/25 border-white/10 text-[#b8b1a2] hover:bg-white/[0.06]'
                          }`}
                        >
                          <PlayerAvatar
                            preset={preset.id}
                            customImage={null}
                            sizeClass="h-9 w-9"
                            iconClass="h-4.5 w-4.5"
                            roundedClass="rounded-lg"
                          />
                          <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
                            {preset.label.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="rounded-xl bg-white/[0.08] px-4 py-2 text-xs font-semibold text-[#e2dac8] hover:bg-white/[0.14] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="save_profile_button"
                    className="temple-gold-btn flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-display font-bold uppercase tracking-[0.06em] cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    <span>Save Profile</span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Expedition Game Statistics */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d4a537]">
              Expedition Statistics
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <StatCard
                icon={<Trophy className="h-4 w-4 text-[#f2c657]" />}
                label="Best Score"
                value={save.highScore.toLocaleString()}
              />
              <StatCard
                icon={<Compass className="h-4 w-4 text-[#f2c657]" />}
                label="Best Distance"
                value={`${save.bestDistance.toLocaleString()}m`}
              />
              <StatCard
                icon={<Footprints className="h-4 w-4 text-[#f2c657]" />}
                label="Total Runs"
                value={save.stats.totalRuns.toLocaleString()}
              />
              <StatCard
                icon={<Sparkles className="h-4 w-4 text-[#f2c657]" />}
                label="Total Distance"
                value={`${Math.floor(save.stats.totalDistance).toLocaleString()}m`}
              />
              <StatCard
                icon={<Coins className="h-4 w-4 text-[#f2c657]" />}
                label="Total Coins"
                value={save.stats.totalCoins.toLocaleString()}
              />
              <StatCard
                icon={<ShieldCheck className="h-4 w-4 text-[#f2c657]" />}
                label="Clean Runs"
                value={save.stats.cleanRuns.toLocaleString()}
              />
              <StatCard
                icon={<User className="h-4 w-4 text-[#f2c657]" />}
                label="Explorers"
                value={`${save.unlockedCharacters.length} / ${CHARACTERS.length}`}
              />
              <StatCard
                icon={<Compass className="h-4 w-4 text-[#f2c657]" />}
                label="Realms Unlocked"
                value={`${save.unlockedBiomes.length} / ${BIOMES.length}`}
              />
              <StatCard
                icon={<Award className="h-4 w-4 text-[#f2c657]" />}
                label="Achievements"
                value={`${unlockedAchievementCount} / ${ACHIEVEMENTS.length}`}
              />
            </div>
          </section>

          {/* After Banner Upload & Preview Section */}
          <section className="rounded-2xl bg-white/[0.04] border border-[#d4a537]/30 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d4a537]">
                  After Banner · Home Screen Display
                </h3>
                <p className="mt-0.5 text-[11px] text-[#9e998c]">
                  Upload a JPG, JPEG, or PNG banner image to display on your Home Screen.
                </p>
              </div>

              <button
                type="button"
                disabled={uploadingBanner}
                onClick={() => bannerInputRef.current?.click()}
                data-testid="upload_banner_button"
                className="temple-gold-btn flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-display font-bold tracking-[0.06em] uppercase cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                <Upload className="h-4 w-4" />
                <span>
                  {uploadingBanner
                    ? 'Loading Image...'
                    : previewSource
                      ? 'Change Banner'
                      : 'Upload Banner'}
                </span>
              </button>

              <input
                ref={bannerInputRef}
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                onChange={(e) => void handleBannerFileSelected(e)}
                className="hidden"
              />
            </div>

            {bannerFeedback && (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                  bannerFeedback.kind === 'error'
                    ? 'border-red-500/40 bg-red-950/35 text-red-200'
                    : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                }`}
              >
                <span>{bannerFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setBannerFeedback(null)}
                  className="text-[11px] font-semibold opacity-80 hover:opacity-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {previewSource ? (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-xl border border-[#d4a537]/50 bg-black/45">
                  <div className="aspect-[16/5] min-h-[96px] w-full overflow-hidden">
                    <img
                      src={previewSource}
                      alt="After Banner preview"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-black/55 px-3 py-1.5 text-[11px]">
                    <span
                      className={`font-semibold ${
                        pendingBanner ? 'text-[#fde68a]' : 'text-emerald-300'
                      }`}
                    >
                      {pendingBanner
                        ? `Preview (${pendingBannerName || 'Not Applied Yet'})`
                        : 'Active on Home Screen'}
                    </span>
                    <span className="text-[#9e998c]">JPG / JPEG / PNG</span>
                  </div>
                </div>

                {/* Banner Action Controls: Apply, Change, Remove */}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {pendingBanner && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingBanner(null);
                          setPendingBannerName('');
                        }}
                        className="rounded-xl bg-white/[0.08] px-3.5 py-2 text-xs font-semibold text-[#ded7c8] hover:bg-white/[0.14] cursor-pointer"
                      >
                        Cancel Preview
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyBanner}
                        data-testid="apply_banner_button"
                        className="temple-gold-btn flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-display font-bold uppercase tracking-[0.06em] cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                        <span>Apply Banner</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={uploadingBanner}
                    onClick={() => bannerInputRef.current?.click()}
                    data-testid="change_banner_button"
                    className="flex items-center gap-1.5 rounded-xl bg-white/[0.07] border border-white/15 px-3.5 py-2 text-xs font-semibold text-[#f3ece0] hover:bg-white/[0.14] cursor-pointer disabled:opacity-50"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[#f0c75e]" />
                    <span>Change</span>
                  </button>

                  {profile.afterBannerImage && (
                    <button
                      type="button"
                      onClick={handleRemoveBanner}
                      data-testid="remove_banner_button"
                      className="flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-950/35 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-5 text-center">
                <ImageIcon className="mx-auto h-7 w-7 text-[#d4a537]/75" />
                <div className="mt-2 text-sm font-semibold text-[#ece5d6]">
                  No After Banner Selected
                </div>
                <p className="mt-1 text-xs text-[#9e998c]">
                  Tap &ldquo;Upload Banner&rdquo; to pick a JPG, JPEG, or PNG image from your gallery, preview it, and apply it to the Home Screen.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
}> = ({ icon, label, value }) => (
  <div className="rounded-xl bg-white/[0.03] border border-white/10 px-3.5 py-2.5">
    <div className="flex items-center gap-1.5 text-[11px] text-[#9e998c]">
      {icon}
      <span className="truncate">{label}</span>
    </div>
    <div className="mt-1 font-mono-num text-sm sm:text-base font-bold text-[#fbf2dc] truncate">
      {value}
    </div>
  </div>
);
