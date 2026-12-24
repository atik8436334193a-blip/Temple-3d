import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Loader2,
  Lock,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  getCharacterById,
  getDefaultOutfitIdForGender,
  getOutfitsForGender,
} from '../data/gameData';
import {
  CharacterGender,
  CharacterId,
  CharacterRarity,
  PremiumOutfitDefinition,
  SaveData,
} from '../types/game';
import { CharacterPreviewCanvas } from './CharacterPreviewCanvas';
import { CharacterActionOutcome } from './CharactersCollectionModal';

interface OutfitWardrobeModalProps {
  save: SaveData;
  onClose: () => void;
  onSelectCharacter: (id: CharacterId) => void;
  onUnlockOutfit: (charId: CharacterId, outfitId: string) => CharacterActionOutcome;
  onEquipOutfit: (charId: CharacterId, outfitId: string) => CharacterActionOutcome;
}

const RARITY_STYLES: Record<
  CharacterRarity,
  { badge: string; cardBorder: string; glow: string }
> = {
  Common: {
    badge: 'bg-stone-700/65 text-stone-200 border-stone-500/45',
    cardBorder: 'border-white/12',
    glow: '',
  },
  Uncommon: {
    badge: 'bg-emerald-900/65 text-emerald-200 border-emerald-500/45',
    cardBorder: 'border-emerald-500/30',
    glow: '',
  },
  Rare: {
    badge: 'bg-sky-900/65 text-sky-200 border-sky-400/45',
    cardBorder: 'border-sky-400/35',
    glow: '',
  },
  Epic: {
    badge: 'bg-purple-900/70 text-purple-200 border-purple-400/50',
    cardBorder: 'border-purple-400/40',
    glow: 'shadow-[0_0_16px_rgba(168,85,247,0.16)]',
  },
  Legendary: {
    badge: 'bg-amber-900/75 text-[#fde28a] border-[#f5c84c]/70',
    cardBorder: 'border-[#f2c657]/55',
    glow: 'shadow-[0_0_20px_rgba(242,198,87,0.22)]',
  },
};

type FeedbackState =
  | { type: 'idle' }
  | { type: 'loading'; message: string }
  | { type: 'success'; message: string }
  | { type: 'error'; message: string };

export const OutfitWardrobeModal: React.FC<OutfitWardrobeModalProps> = ({
  save,
  onClose,
  onSelectCharacter,
  onUnlockOutfit,
  onEquipOutfit,
}) => {
  const initialCharDef = getCharacterById(save.selectedCharacter);
  const [activeGender, setActiveGender] = useState<CharacterGender>(
    initialCharDef.gender || 'male'
  );

  // Target character for the selected gender tab:
  // If user is on the matching gender of their currently selected character, customize that character;
  // otherwise seamlessly switch between Kai Mercer (Male Explorer) and Karma Lee (Female Explorer).
  const targetCharId: CharacterId = useMemo(() => {
    const curDef = getCharacterById(save.selectedCharacter);
    if ((curDef.gender || 'male') === activeGender) {
      return save.selectedCharacter;
    }
    return activeGender === 'female' ? 'female_explorer' : 'explorer';
  }, [activeGender, save.selectedCharacter]);

  const targetCharDef = useMemo(() => getCharacterById(targetCharId), [targetCharId]);
  const outfits = useMemo(() => getOutfitsForGender(activeGender), [activeGender]);

  const equippedOutfitIdForTarget =
    save.equippedOutfits?.[targetCharId] || getDefaultOutfitIdForGender(activeGender);

  const [selectedOutfitId, setSelectedOutfitId] = useState<string>(equippedOutfitIdForTarget);
  const [rarityFilter, setRarityFilter] = useState<CharacterRarity | 'All' | 'Owned'>('All');
  const [feedback, setFeedback] = useState<FeedbackState>({ type: 'idle' });
  const busyRef = useRef(false);

  // Keep selectedOutfitId valid when switching between Male & Female collections
  useEffect(() => {
    const nextEquipped =
      save.equippedOutfits?.[targetCharId] || getDefaultOutfitIdForGender(activeGender);
    setSelectedOutfitId(nextEquipped);
    setFeedback({ type: 'idle' });
  }, [activeGender, targetCharId, save.equippedOutfits]);

  const activeOutfit: PremiumOutfitDefinition = useMemo(() => {
    return outfits.find((o) => o.id === selectedOutfitId) || outfits[0];
  }, [outfits, selectedOutfitId]);

  const activeIndex = useMemo(() => {
    const idx = outfits.findIndex((o) => o.id === activeOutfit.id);
    return idx >= 0 ? idx : 0;
  }, [outfits, activeOutfit.id]);

  const isOutfitOwned = useMemo(() => {
    return Boolean(
      activeOutfit.isDefault || (save.unlockedOutfits || []).includes(activeOutfit.id)
    );
  }, [activeOutfit, save.unlockedOutfits]);

  const isOutfitEquipped =
    save.selectedCharacter === targetCharId && equippedOutfitIdForTarget === activeOutfit.id;

  const unlockedCountForGender = useMemo(() => {
    return outfits.filter(
      (o) => o.isDefault || (save.unlockedOutfits || []).includes(o.id)
    ).length;
  }, [outfits, save.unlockedOutfits]);

  const filteredOutfits = useMemo(() => {
    return outfits.filter((o) => {
      if (rarityFilter === 'All') return true;
      if (rarityFilter === 'Owned') {
        return Boolean(o.isDefault || (save.unlockedOutfits || []).includes(o.id));
      }
      return o.rarity === rarityFilter;
    });
  }, [outfits, rarityFilter, save.unlockedOutfits]);

  const handlePrevOutfit = () => {
    const nextIdx = (activeIndex - 1 + outfits.length) % outfits.length;
    setSelectedOutfitId(outfits[nextIdx].id);
    setFeedback({ type: 'idle' });
  };

  const handleNextOutfit = () => {
    const nextIdx = (activeIndex + 1) % outfits.length;
    setSelectedOutfitId(outfits[nextIdx].id);
    setFeedback({ type: 'idle' });
  };

  // Keyboard arrow navigation & Escape close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setSelectedOutfitId((prev) => {
          const idx = outfits.findIndex((o) => o.id === prev);
          const nextIdx = (idx <= 0 ? outfits.length - 1 : idx - 1);
          return outfits[nextIdx].id;
        });
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setSelectedOutfitId((prev) => {
          const idx = outfits.findIndex((o) => o.id === prev);
          const nextIdx = (idx < 0 ? 0 : (idx + 1) % outfits.length);
          return outfits[nextIdx].id;
        });
      } else if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [outfits, onClose]);

  const handleSwitchGender = (gender: CharacterGender) => {
    setActiveGender(gender);
    setRarityFilter('All');
    setFeedback({ type: 'idle' });
    const nextChar: CharacterId = gender === 'female' ? 'female_explorer' : 'explorer';
    if ((getCharacterById(save.selectedCharacter).gender || 'male') !== gender) {
      onSelectCharacter(nextChar);
    }
  };

  const handleUnlockClick = () => {
    if (busyRef.current) return;
    if (isOutfitOwned) {
      handleEquipClick();
      return;
    }

    busyRef.current = true;
    setFeedback({ type: 'loading', message: `Unlocking ${activeOutfit.name}...` });

    window.setTimeout(() => {
      if (save.selectedCharacter !== targetCharId) {
        onSelectCharacter(targetCharId);
      }
      const res = onUnlockOutfit(targetCharId, activeOutfit.id);
      busyRef.current = false;
      if (res.ok) {
        setFeedback({
          type: 'success',
          message: `${activeOutfit.name} unlocked and equipped on ${targetCharDef.name}!`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: res.error || 'Could not unlock this outfit.',
        });
      }
    }, 150);
  };

  const handleEquipClick = () => {
    if (!isOutfitOwned) {
      setFeedback({
        type: 'error',
        message: `Unlock ${activeOutfit.name} first before equipping.`,
      });
      return;
    }
    if (save.selectedCharacter !== targetCharId) {
      onSelectCharacter(targetCharId);
    }
    const res = onEquipOutfit(targetCharId, activeOutfit.id);
    if (res.ok) {
      setFeedback({
        type: 'success',
        message: `${activeOutfit.name} equipped — live 3D explorer updated!`,
      });
    } else if (res.error) {
      setFeedback({ type: 'error', message: res.error });
    }
  };

  const rStyle = RARITY_STYLES[activeOutfit.rarity];
  const savedSkinId = save.selectedSkins[targetCharId] || targetCharDef.skins[0]?.id || '';
  const affordable = save.coins >= activeOutfit.price;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-2 sm:p-4 lg:p-5">
      <div className="temple-panel flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#d4a537]/40">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 sm:px-5 py-3.5 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-lg sm:text-2xl font-bold text-[#fbf2dc] flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#f2c657]" />
                Dress Up &amp; Outfits
              </h2>
              <span className="rounded-md bg-[#d4a537]/15 border border-[#d4a537]/35 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#f7dc8c]">
                {unlockedCountForGender} / {outfits.length} Unlocked
              </span>
            </div>
            <p className="text-xs text-[#aba496]">
              Real 3D armor, glowing cyber suits, assassin cloaks, and legendary regalia tailored for both Male &amp; Female explorers.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-lg bg-black/45 border border-[#d4a537]/35 px-3 py-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded-full bg-gradient-to-br from-[#fff0a8] via-[#e2ae38] to-[#916314]" />
              <span className="font-mono-num text-sm font-bold text-[#f7dc8c]">
                {save.coins.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[#ded7c8] hover:bg-white/[0.14] hover:text-white cursor-pointer"
              aria-label="Close Dress Up Wardrobe"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Character Gender Switcher + Rarity Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-black/30 px-4 sm:px-5 py-2.5 shrink-0">
          {/* Male vs Female Explorer Toggle */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSwitchGender('male')}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                activeGender === 'male'
                  ? 'bg-[#d4a537] border-[#f7dc8c] text-[#14110b] shadow-sm'
                  : 'bg-white/[0.05] border-white/12 text-[#ded7c8] hover:bg-white/[0.11]'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Male Explorer</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  activeGender === 'male' ? 'bg-black/20 text-[#14110b]' : 'bg-white/10 text-[#b8b1a3]'
                }`}
              >
                {activeGender === 'male' ? targetCharDef.name.split(' ')[0] : 'Kai'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchGender('female')}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                activeGender === 'female'
                  ? 'bg-[#d4a537] border-[#f7dc8c] text-[#14110b] shadow-sm'
                  : 'bg-white/[0.05] border-white/12 text-[#ded7c8] hover:bg-white/[0.11]'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Female Explorer</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  activeGender === 'female' ? 'bg-black/20 text-[#14110b]' : 'bg-white/10 text-[#b8b1a3]'
                }`}
              >
                Karma
              </span>
            </button>
          </div>

          {/* Rarity & Ownership Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Owned', 'Rare', 'Epic', 'Legendary'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setRarityFilter(f)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                  rarityFilter === f
                    ? 'bg-[#d4a537]/25 border-[#f2c657] text-[#fbf2dc]'
                    : 'bg-white/[0.04] border-white/10 text-[#b5ae9f] hover:bg-white/[0.1]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Main Split Content: Left Live 3D Showcase + Right Scrollable 17-Outfit Collection */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Live 3D Character Wardrobe Stage & Actions */}
          <div className="lg:col-span-5 temple-scroll overflow-y-auto p-3.5 sm:p-4 bg-black/30 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col gap-3">
            {/* 3D Preview with Prev / Next Carousel Buttons */}
            <div className="relative">
              <CharacterPreviewCanvas
                characterId={targetCharId}
                skinId={savedSkinId}
                outfitId={activeOutfit.id}
                isLocked={!isOutfitOwned}
                isEquipped={isOutfitEquipped}
                heightClassName="h-64 sm:h-80"
              />

              <button
                type="button"
                onClick={handlePrevOutfit}
                aria-label="Previous Outfit"
                title="Previous Outfit (Left Arrow)"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-[#d4a537]/45 bg-black/75 text-[#f7dc8c] hover:bg-[#d4a537] hover:text-[#14110b] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={handleNextOutfit}
                aria-label="Next Outfit"
                title="Next Outfit (Right Arrow)"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-[#d4a537]/45 bg-black/75 text-[#f7dc8c] hover:bg-[#d4a537] hover:text-[#14110b] transition-colors cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Active Outfit Identity & Details */}
            <div
              className={`rounded-xl border p-3.5 bg-white/[0.03] ${rStyle.cardBorder} ${rStyle.glow}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d4a537]">
                  {activeIndex + 1} / {outfits.length} · {activeOutfit.subtitle}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${rStyle.badge}`}
                >
                  {activeOutfit.rarity === 'Legendary' && <Crown className="h-3 w-3" />}
                  {activeOutfit.rarity}
                </span>
              </div>

              <h3 className="mt-1 font-display text-xl font-bold text-[#fbf2dc]">
                {activeOutfit.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#cfc8b8]">
                {activeOutfit.description}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-[#aba496]">
                <span className="rounded bg-black/45 border border-white/10 px-2 py-0.5">
                  Model: <strong className="text-[#f3ece0]">{targetCharDef.name}</strong>
                </span>
                <span className="rounded bg-black/45 border border-white/10 px-2 py-0.5">
                  Collection:{' '}
                  <strong className="text-[#f3ece0]">
                    {activeGender === 'female' ? 'Female Tailored' : 'Male Tailored'}
                  </strong>
                </span>
              </div>
            </div>

            {/* Feedback Banner */}
            {feedback.type !== 'idle' && (
              <div
                className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                  feedback.type === 'error'
                    ? 'border-red-400/45 bg-red-950/55 text-red-200'
                    : feedback.type === 'success'
                      ? 'border-emerald-400/45 bg-emerald-950/55 text-emerald-200'
                      : 'border-[#d4a537]/45 bg-[#2a2212]/80 text-[#f7dc8c]'
                }`}
              >
                {feedback.type === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                ) : feedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                ) : (
                  <Loader2 className="h-4 w-4 shrink-0 mt-0.5 animate-spin text-[#f2c657]" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {/* Primary Unlock / Equip CTA + Prev/Next Bar */}
            <div className="flex flex-col gap-2">
              {isOutfitOwned ? (
                <button
                  type="button"
                  onClick={handleEquipClick}
                  disabled={isOutfitEquipped}
                  className={`w-full rounded-xl py-3 text-sm font-display font-bold tracking-[0.08em] uppercase transition-colors flex items-center justify-center gap-2 ${
                    isOutfitEquipped
                      ? 'bg-[#2e6b4e]/45 border border-[#56c491]/55 text-[#b7f7d8] cursor-default'
                      : 'temple-gold-btn cursor-pointer'
                  }`}
                >
                  {isOutfitEquipped ? (
                    <>
                      <Check className="h-4 w-4" />
                      Equipped in Temple
                    </>
                  ) : (
                    `Equip on ${targetCharDef.name.split(' ')[0]}`
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleUnlockClick}
                  disabled={feedback.type === 'loading'}
                  className={`w-full rounded-xl py-3 text-sm font-display font-bold tracking-[0.08em] uppercase transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                    affordable
                      ? 'temple-gold-btn'
                      : 'bg-white/[0.08] border border-[#d4a537]/40 text-[#f2c657] hover:bg-white/[0.14]'
                  }`}
                >
                  {feedback.type === 'loading' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Unlocking...
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      Unlock for {activeOutfit.price.toLocaleString()} Gold
                    </>
                  )}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePrevOutfit}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] py-2 text-xs font-semibold text-[#e6dfd0] hover:bg-white/[0.12] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous Outfit
                </button>
                <button
                  type="button"
                  onClick={handleNextOutfit}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] py-2 text-xs font-semibold text-[#e6dfd0] hover:bg-white/[0.12] cursor-pointer"
                >
                  Next Outfit
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Right: Scrollable Outfit Collection Grid */}
          <div className="lg:col-span-7 temple-scroll overflow-y-auto p-3.5 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#e7bc55]">
                {activeGender === 'female' ? 'Female Explorer Collection' : 'Male Explorer Collection'} ({filteredOutfits.length})
              </h3>
              <span className="text-[11px] text-[#aba496]">
                Click any outfit to preview in real 3D
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredOutfits.map((outfit) => {
                const owned = Boolean(
                  outfit.isDefault || (save.unlockedOutfits || []).includes(outfit.id)
                );
                const equipped =
                  save.selectedCharacter === targetCharId &&
                  equippedOutfitIdForTarget === outfit.id;
                const selected = activeOutfit.id === outfit.id;
                const cardStyle = RARITY_STYLES[outfit.rarity];
                const canBuy = save.coins >= outfit.price;

                return (
                  <button
                    key={outfit.id}
                    type="button"
                    onClick={() => {
                      setSelectedOutfitId(outfit.id);
                      setFeedback({ type: 'idle' });
                    }}
                    className={`group text-left rounded-xl p-3 border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#d4a537]/18 border-[#f5c84c] ring-1 ring-[#f5c84c]/50'
                        : `bg-white/[0.03] ${cardStyle.cardBorder} ${cardStyle.glow} hover:bg-white/[0.07]`
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="h-10 w-10 rounded-lg border border-white/25 shrink-0 flex items-center justify-center shadow-inner"
                          style={{ background: outfit.cardGradient }}
                        >
                          {outfit.rarity === 'Legendary' ? (
                            <Crown className="h-4 w-4 text-[#fff4c2] drop-shadow" />
                          ) : (
                            <Sparkles className="h-4 w-4 text-white/90 drop-shadow" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-sm font-bold text-[#fbf2dc] truncate">
                            {outfit.name}
                          </div>
                          <div className="text-[11px] text-[#d4a537] truncate">
                            {outfit.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {equipped ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#2e6b4e]/60 border border-[#56c491]/55 px-1.5 py-0.5 text-[10px] font-bold text-[#9cf2c8]">
                            <Check className="h-3 w-3" /> Equipped
                          </span>
                        ) : owned ? (
                          <span className="rounded bg-white/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#e6dfd0]">
                            Owned
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-num text-[11px] font-bold ${
                              canBuy
                                ? 'bg-[#d4a537]/22 text-[#fae08c]'
                                : 'bg-black/45 text-[#b5ae9f]'
                            }`}
                          >
                            <Lock className="h-3 w-3" />
                            {outfit.price.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${cardStyle.badge}`}
                      >
                        {outfit.rarity}
                      </span>
                      {selected && (
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#f7dc8c]">
                          Previewing
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-[11px] leading-snug text-[#b8b1a3] line-clamp-2">
                      {outfit.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
