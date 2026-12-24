import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Lock,
  Palette,
  RotateCcw,
  Search,
  Shirt,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  ARMOR_OVERLAY_OPTIONS,
  BOOTS_COLOR_SWATCHES,
  CHARACTER_CATEGORIES,
  CHARACTER_RARITIES,
  CHARACTERS,
  HEADWEAR_OPTIONS,
  JACKET_COLOR_SWATCHES,
  PANTS_COLOR_SWATCHES,
} from '../data/gameData';
import {
  CharacterCategory,
  CharacterCustomization,
  CharacterId,
  CharacterRarity,
  SaveData,
} from '../types/game';
import { CharacterPreviewCanvas } from './CharacterPreviewCanvas';

export interface CharacterActionOutcome {
  ok: boolean;
  error?: string;
  alreadyOwned?: boolean;
}

interface CharactersCollectionModalProps {
  save: SaveData;
  onClose: () => void;
  onSelectCharacter: (id: CharacterId) => void;
  onUnlockCharacter: (id: CharacterId) => CharacterActionOutcome;
  onSelectSkin: (charId: CharacterId, skinId: string) => void;
  onUnlockSkin: (charId: CharacterId, skinId: string) => CharacterActionOutcome;
  onUpdateCustomization: (charId: CharacterId, patch: Partial<CharacterCustomization>) => void;
  onResetCustomization: (charId: CharacterId) => void;
}

const RARITY_STYLES: Record<
  CharacterRarity,
  { badge: string; border: string; dot: string }
> = {
  Common: {
    badge: 'bg-stone-700/60 text-stone-200 border-stone-500/40',
    border: 'border-white/12',
    dot: '#a8a29e',
  },
  Uncommon: {
    badge: 'bg-emerald-900/65 text-emerald-200 border-emerald-500/45',
    border: 'border-emerald-500/25',
    dot: '#34d399',
  },
  Rare: {
    badge: 'bg-sky-900/65 text-sky-200 border-sky-400/45',
    border: 'border-sky-400/30',
    dot: '#38bdf8',
  },
  Epic: {
    badge: 'bg-purple-900/65 text-purple-200 border-purple-400/45',
    border: 'border-purple-400/35',
    dot: '#c084fc',
  },
  Legendary: {
    badge: 'bg-amber-900/70 text-[#fde28a] border-[#f2c657]/60',
    border: 'border-[#e7bc55]/45',
    dot: '#f5c249',
  },
};

type FeedbackState =
  | { type: 'idle' }
  | { type: 'loading'; message: string }
  | { type: 'success'; message: string }
  | { type: 'error'; message: string };

export const CharactersCollectionModal: React.FC<CharactersCollectionModalProps> = ({
  save,
  onClose,
  onSelectCharacter,
  onUnlockCharacter,
  onSelectSkin,
  onUnlockSkin,
  onUpdateCustomization,
  onResetCustomization,
}) => {
  const [inspectId, setInspectId] = useState<CharacterId>(save.selectedCharacter);
  const [categoryFilter, setCategoryFilter] = useState<CharacterCategory | 'All'>('All');
  const [rarityFilter, setRarityFilter] = useState<CharacterRarity | 'All'>('All');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'owned' | 'locked'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectorTab, setInspectorTab] = useState<'skins' | 'customize'>('skins');
  const [previewSkinId, setPreviewSkinId] = useState<string | null>(null);
  const [lockedPreviewCustom, setLockedPreviewCustom] = useState<CharacterCustomization>({});
  const [feedback, setFeedback] = useState<FeedbackState>({ type: 'idle' });
  const [justUnlockedCharId, setJustUnlockedCharId] = useState<CharacterId | null>(null);
  const unlockBusyRef = useRef(false);
  const unlockFxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (unlockFxTimerRef.current !== null) {
        window.clearTimeout(unlockFxTimerRef.current);
      }
    };
  }, []);

  const inspected = useMemo(
    () => CHARACTERS.find((c) => c.id === inspectId) || CHARACTERS[0],
    [inspectId]
  );

  const isOwned = save.unlockedCharacters.includes(inspected.id);
  const isEquipped = save.selectedCharacter === inspected.id;

  const savedSkinId = save.selectedSkins[inspected.id] || inspected.skins[0]?.id || '';
  const activePreviewSkinId =
    previewSkinId && inspected.skins.some((s) => s.id === previewSkinId)
      ? previewSkinId
      : savedSkinId;

  const activeSkinDef =
    inspected.skins.find((s) => s.id === activePreviewSkinId) || inspected.skins[0];

  const effectiveCustomization: CharacterCustomization | undefined = isOwned
    ? save.characterCustomizations?.[inspected.id]
    : Object.keys(lockedPreviewCustom).length > 0
      ? lockedPreviewCustom
      : undefined;

  const filteredCharacters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CHARACTERS.filter((c) => {
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (rarityFilter !== 'All' && c.rarity !== rarityFilter) return false;
      const owned = save.unlockedCharacters.includes(c.id);
      if (ownershipFilter === 'owned' && !owned) return false;
      if (ownershipFilter === 'locked' && owned) return false;
      if (q) {
        const hay = `${c.name} ${c.title} ${c.category} ${c.rarity} ${c.perkLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, rarityFilter, ownershipFilter, searchQuery, save.unlockedCharacters]);

  const handleSelectInspect = (id: CharacterId) => {
    setInspectId(id);
    setPreviewSkinId(null);
    setLockedPreviewCustom({});
    setFeedback({ type: 'idle' });
  };

  const handleUnlockClick = () => {
    if (unlockBusyRef.current) return;
    if (isOwned) {
      setFeedback({ type: 'success', message: `${inspected.name} is already unlocked.` });
      return;
    }

    const targetId = inspected.id;
    const targetName = inspected.name;
    unlockBusyRef.current = true;
    setFeedback({ type: 'loading', message: `Unlocking ${targetName}...` });

    // Brief micro-delay gives clear visual loading feedback & prevents accidental double taps
    window.setTimeout(() => {
      const result = onUnlockCharacter(targetId);
      unlockBusyRef.current = false;
      if (result.ok) {
        setLockedPreviewCustom({});
        if (!result.alreadyOwned) {
          setJustUnlockedCharId(targetId);
          if (unlockFxTimerRef.current !== null) {
            window.clearTimeout(unlockFxTimerRef.current);
          }
          unlockFxTimerRef.current = window.setTimeout(() => {
            setJustUnlockedCharId(null);
            unlockFxTimerRef.current = null;
          }, 1600);
        }
        setFeedback({
          type: 'success',
          message: result.alreadyOwned
            ? `${targetName} is already in your collection.`
            : `${targetName} unlocked! Click Equip Explorer to play in the temple.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: result.error || 'Could not unlock this explorer.',
        });
      }
    }, 160);
  };

  const handleEquipClick = () => {
    if (!isOwned) {
      setFeedback({
        type: 'error',
        message: `Unlock ${inspected.name} first before equipping.`,
      });
      return;
    }
    if (isEquipped) return;
    onSelectCharacter(inspected.id);
    setFeedback({
      type: 'success',
      message: `${inspected.name} is now equipped and active in the 3D temple!`,
    });
  };

  const handleSkinAction = (skinId: string, skinName: string) => {
    const skinOwned = save.unlockedSkins.includes(skinId);
    setPreviewSkinId(skinId);

    if (skinOwned) {
      if (!isOwned) {
        setFeedback({
          type: 'error',
          message: `Unlock ${inspected.name} first to equip ${skinName}.`,
        });
        return;
      }
      onSelectSkin(inspected.id, skinId);
      setFeedback({
        type: 'success',
        message: `${skinName} equipped on ${inspected.name}.`,
      });
      return;
    }

    if (unlockBusyRef.current) return;
    unlockBusyRef.current = true;
    setFeedback({ type: 'loading', message: `Unlocking ${skinName}...` });

    window.setTimeout(() => {
      const res = onUnlockSkin(inspected.id, skinId);
      unlockBusyRef.current = false;
      if (res.ok) {
        setFeedback({
          type: 'success',
          message: `${skinName} unlocked and equipped!`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: res.error || `Could not purchase ${skinName}.`,
        });
      }
    }, 140);
  };

  const handleCustomChange = (patch: Partial<CharacterCustomization>) => {
    if (isOwned) {
      onUpdateCustomization(inspected.id, patch);
      setFeedback({
        type: 'success',
        message: isEquipped
          ? 'Outfit customized — live temple explorer updated!'
          : `Outfit saved for ${inspected.name}.`,
      });
    } else {
      setLockedPreviewCustom((prev) => ({ ...prev, ...patch }));
      setFeedback({ type: 'idle' });
    }
  };

  const handleResetCustom = () => {
    if (isOwned) {
      onResetCustomization(inspected.id);
      setFeedback({
        type: 'success',
        message: `${inspected.name}'s outfit reset to default gear.`,
      });
    } else {
      setLockedPreviewCustom({});
    }
  };

  const currentHeadwear = effectiveCustomization?.headwear ?? inspected.headwearStyle;
  const currentArmor = effectiveCustomization?.armorOverlay ?? inspected.armorOverlay;
  const currentAccessory = effectiveCustomization?.accessory ?? inspected.accessoryStyle;
  const currentJacketColor = effectiveCustomization?.jacketColor ?? activeSkinDef.jacketColor;
  const currentPantsColor = effectiveCustomization?.pantsColor ?? activeSkinDef.pantsColor;
  const currentBootsColor =
    effectiveCustomization?.bootsColor ?? activeSkinDef.bootsColor ?? 0x2e1f15;

  const hasAnyCustom = Boolean(
    effectiveCustomization && Object.keys(effectiveCustomization).length > 0
  );

  const rarityStyle = RARITY_STYLES[inspected.rarity];
  const ownedCount = save.unlockedCharacters.length;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 p-2 sm:p-4 lg:p-5">
      <div className="temple-panel flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 sm:px-5 py-3.5 shrink-0">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-lg sm:text-2xl font-bold text-[#fbf2dc]">
                Explorers &amp; Outfits
              </h2>
              <span className="rounded-md bg-[#d4a537]/15 border border-[#d4a537]/35 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#f7dc8c]">
                {ownedCount} / {CHARACTERS.length} Unlocked
              </span>
            </div>
            <p className="text-xs text-[#aba496]">
              Switch between Male &amp; Female Explorers, inspect {CHARACTERS.length} adventurers across 16 classes, and customize 3D gear.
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
              aria-label="Close Explorers Collection"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Filter Bar: Categories + Rarity + Ownership + Search */}
        <div className="border-b border-white/10 bg-black/25 px-4 sm:px-5 py-2.5 shrink-0 space-y-2">
          {/* Category scroll strip */}
          <div className="temple-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('All')}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                categoryFilter === 'All'
                  ? 'bg-[#d4a537] text-[#14110b]'
                  : 'bg-white/[0.05] text-[#d4cdbe] hover:bg-white/[0.12]'
              }`}
            >
              All ({CHARACTERS.length})
            </button>
            {CHARACTER_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#d4a537] text-[#14110b]'
                    : 'bg-white/[0.05] text-[#cfc8b8] hover:bg-white/[0.12]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Second filter row: Rarity, Ownership, Search */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', ...CHARACTER_RARITIES] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRarityFilter(r)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                    rarityFilter === r
                      ? 'bg-[#d4a537]/25 border-[#e7bc55] text-[#fbf2dc]'
                      : 'bg-white/[0.03] border-white/10 text-[#b5ae9f] hover:bg-white/[0.08]'
                  }`}
                >
                  {r}
                </button>
              ))}

              <span className="mx-1 h-4 w-px bg-white/15 hidden sm:inline-block" />

              {(
                [
                  ['all', 'All'],
                  ['owned', 'Owned'],
                  ['locked', 'Locked'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOwnershipFilter(k)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    ownershipFilter === k
                      ? 'bg-white/20 text-white'
                      : 'bg-white/[0.04] text-[#a59f92] hover:bg-white/[0.1]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9a9487]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search explorer or class..."
                className="w-full rounded-lg border border-white/12 bg-black/45 pl-8 pr-3 py-1 text-xs text-[#fbf2dc] placeholder-[#8c867a] focus:border-[#d4a537]/60 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Main Split Content: Left Scrollable Character Grid + Right 3D Preview & Inspector */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Featured Male / Female Switcher + Character Cards Collection */}
          <div className="lg:col-span-7 temple-scroll overflow-y-auto p-3.5 sm:p-4 border-b lg:border-b-0 lg:border-r border-white/10">
            {/* Quick Male vs Female Explorer Switcher */}
            <div className="mb-3 rounded-xl border border-[#d4a537]/30 bg-[#d4a537]/[0.07] p-2.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2c657]">
                  Lead Explorers · Quick Switch
                </span>
                <span className="text-[10px] text-[#bdb6a7]">
                  Separate Male &amp; Female 3D Models
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['explorer', 'female_explorer'] as const).map((heroId) => {
                  const hero = CHARACTERS.find((c) => c.id === heroId);
                  if (!hero) return null;
                  const isActiveHero = save.selectedCharacter === heroId;
                  const isInspectedHero = inspectId === heroId;
                  return (
                    <button
                      key={heroId}
                      type="button"
                      onClick={() => {
                        handleSelectInspect(heroId);
                        if (!isActiveHero) {
                          onSelectCharacter(heroId);
                          setFeedback({
                            type: 'success',
                            message: `${hero.name} selected and active in the 3D temple!`,
                          });
                        }
                      }}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        isActiveHero
                          ? 'bg-[#d4a537]/22 border-[#f2c657] text-[#fbf2dc]'
                          : isInspectedHero
                            ? 'bg-white/[0.1] border-white/30 text-[#fbf2dc]'
                            : 'bg-black/35 border-white/10 text-[#d9d2c3] hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-display font-bold truncate">
                          {heroId === 'female_explorer' ? 'Female Explorer' : 'Male Explorer'}
                        </div>
                        <div className="text-[10px] text-[#c7c0b2] truncate">{hero.name}</div>
                      </div>
                      {isActiveHero ? (
                        <span className="shrink-0 rounded bg-[#2e6b4e]/60 border border-[#56c491]/50 px-1.5 py-0.5 text-[10px] font-bold text-[#9cf2c8]">
                          Active
                        </span>
                      ) : (
                        <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#f7dc8c]">
                          Switch
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredCharacters.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <p className="text-sm font-semibold text-[#e6dfd0]">No explorers match those filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('All');
                    setRarityFilter('All');
                    setOwnershipFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-3 rounded-lg bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#f7dc8c] hover:bg-white/15 cursor-pointer"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredCharacters.map((char) => {
                  const owned = save.unlockedCharacters.includes(char.id);
                  const equipped = save.selectedCharacter === char.id;
                  const inspecting = inspectId === char.id;
                  const rStyle = RARITY_STYLES[char.rarity];
                  const baseSkin = char.skins[0];
                  const jacketHex = `#${baseSkin.jacketColor.toString(16).padStart(6, '0')}`;
                  const accentHex = `#${baseSkin.accentColor.toString(16).padStart(6, '0')}`;
                  const affordable = save.coins >= char.price;
                  const isJustUnlocked = justUnlockedCharId === char.id;

                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => handleSelectInspect(char.id)}
                      className={`group relative overflow-hidden text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        isJustUnlocked
                          ? 'bg-[#d4a537]/22 border-[#f7dc8c] unlock-card-bloom'
                          : inspecting
                            ? 'bg-[#d4a537]/16 border-[#f2c657]'
                            : `bg-white/[0.03] ${rStyle.border} hover:bg-white/[0.07]`
                      }`}
                    >
                      {isJustUnlocked && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl"
                        >
                          {/* Subtle warm radial light bloom */}
                          <div
                            className="unlock-bloom-glow absolute -inset-2 rounded-xl"
                            style={{
                              background:
                                'radial-gradient(circle at 65% 30%, rgba(255, 240, 178, 0.34) 0%, rgba(212, 165, 55, 0.14) 48%, rgba(212, 165, 55, 0) 78%)',
                            }}
                          />
                          {/* Diagonal golden sheen sweep */}
                          <div
                            className="unlock-sheen-sweep absolute inset-y-0 w-1/2"
                            style={{
                              background:
                                'linear-gradient(90deg, rgba(255,244,200,0) 0%, rgba(255,244,200,0.28) 50%, rgba(255,244,200,0) 100%)',
                            }}
                          />
                          {/* Subtle rising sparkle motes */}
                          <Sparkles
                            className="unlock-sparkle-mote absolute top-2 right-14 h-3.5 w-3.5 text-[#fff0a8] drop-shadow-[0_0_6px_rgba(247,220,140,0.9)]"
                            style={{ animationDelay: '0ms' }}
                          />
                          <Sparkles
                            className="unlock-sparkle-mote absolute top-7 right-4 h-3 w-3 text-[#f7dc8c] drop-shadow-[0_0_5px_rgba(231,188,85,0.85)]"
                            style={{ animationDelay: '120ms' }}
                          />
                          <Sparkles
                            className="unlock-sparkle-mote absolute bottom-3 left-11 h-2.5 w-2.5 text-[#9cf2c8] drop-shadow-[0_0_5px_rgba(86,196,145,0.85)]"
                            style={{ animationDelay: '220ms' }}
                          />
                        </div>
                      )}

                      <div className="relative z-[1] flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="h-9 w-9 rounded-lg border border-white/20 shrink-0 flex items-center justify-center text-xs font-display font-bold text-white shadow-inner"
                            style={{
                              background: `linear-gradient(135deg, ${jacketHex} 52%, ${accentHex} 100%)`,
                            }}
                          >
                            {char.name
                              .split(' ')
                              .map((p) => p[0])
                              .slice(0, 2)
                              .join('')}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-[#fbf2dc] truncate">
                              {char.name}
                            </div>
                            <div className="text-[11px] text-[#d4a537] truncate">{char.category}</div>
                          </div>
                        </div>

                        <div className="shrink-0 flex flex-col items-end gap-1">
                          {equipped ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#2e6b4e]/55 border border-[#56c491]/50 px-1.5 py-0.5 text-[10px] font-bold text-[#9cf2c8]">
                              <Check className="h-3 w-3" /> Equipped
                            </span>
                          ) : owned ? (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                isJustUnlocked
                                  ? 'unlock-badge-pop bg-[#2e6b4e]/60 border border-[#56c491]/60 text-[#b7f7d8]'
                                  : 'bg-white/10 text-[#e6dfd0]'
                              }`}
                            >
                              Owned
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-num text-[11px] font-bold ${
                                affordable
                                  ? 'bg-[#d4a537]/20 text-[#fae08c]'
                                  : 'bg-black/45 text-[#b5ae9f]'
                              }`}
                            >
                              <Lock className="h-3 w-3" />
                              {char.price.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="relative z-[1] mt-2 flex items-center justify-between gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${rStyle.badge}`}
                        >
                          {char.rarity}
                        </span>
                        <span className="text-[10px] font-medium text-[#92d6b4] truncate">
                          {char.perkLabel}
                        </span>
                      </div>

                      <p className="relative z-[1] mt-1.5 text-[11px] leading-snug text-[#b8b1a3] line-clamp-2">
                        {char.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Live 3D Preview + Actions + Outfits & Gear Customizer */}
          <div className="lg:col-span-5 temple-scroll overflow-y-auto p-3.5 sm:p-4 bg-black/30 flex flex-col gap-3.5">
            {/* Live Interactive 3D Preview */}
            <CharacterPreviewCanvas
              characterId={inspected.id}
              skinId={activePreviewSkinId}
              customization={effectiveCustomization}
              outfitId={save.equippedOutfits?.[inspected.id]}
              isLocked={!isOwned}
              isEquipped={isEquipped}
            />

            {/* Character Identity & Lore */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d4a537]">
                  {inspected.category} · {inspected.title}
                </span>
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${rarityStyle.badge}`}
                >
                  {inspected.rarity}
                </span>
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-[#fbf2dc]">
                {inspected.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#cfc8b8]">{inspected.description}</p>
              <p className="mt-1 text-[11px] italic text-[#aba496]">“{inspected.personality}”</p>
              <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#8de0b6]">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>Expedition Perk: {inspected.perkLabel}</span>
              </div>
            </div>

            {/* Inline Status Banner (Loading / Success / Error) */}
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

            {/* Primary Unlock / Equip CTA */}
            <div>
              {isOwned ? (
                <button
                  type="button"
                  onClick={handleEquipClick}
                  disabled={isEquipped}
                  className={`w-full rounded-xl py-2.5 text-sm font-display font-bold tracking-[0.08em] uppercase transition-colors ${
                    isEquipped
                      ? 'bg-[#2e6b4e]/40 border border-[#56c491]/50 text-[#b7f7d8] cursor-default'
                      : 'temple-gold-btn cursor-pointer'
                  }`}
                >
                  {isEquipped ? 'Equipped in Temple' : `Equip ${inspected.name}`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleUnlockClick}
                  disabled={feedback.type === 'loading'}
                  className={`w-full rounded-xl py-2.5 text-sm font-display font-bold tracking-[0.08em] uppercase transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                    save.coins >= inspected.price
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
                      Unlock for {inspected.price.toLocaleString()} Gold
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Sub-tabs: Outfits & Skins vs Customize Gear */}
            <div className="border-t border-white/10 pt-3">
              <div className="flex items-center gap-1.5 mb-3">
                <button
                  type="button"
                  onClick={() => setInspectorTab('skins')}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
                    inspectorTab === 'skins'
                      ? 'bg-[#d4a537] text-[#14110b]'
                      : 'bg-white/[0.06] text-[#d9d2c3] hover:bg-white/[0.12]'
                  }`}
                >
                  <Shirt className="h-3.5 w-3.5" />
                  Outfits &amp; Skins ({inspected.skins.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('customize')}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
                    inspectorTab === 'customize'
                      ? 'bg-[#d4a537] text-[#14110b]'
                      : 'bg-white/[0.06] text-[#d9d2c3] hover:bg-white/[0.12]'
                  }`}
                >
                  <Palette className="h-3.5 w-3.5" />
                  Customize Gear
                </button>
              </div>

              {inspectorTab === 'skins' && (
                <div className="flex flex-col gap-2">
                  {inspected.skins.map((skin) => {
                    const skinOwned = save.unlockedSkins.includes(skin.id);
                    const skinEquipped = savedSkinId === skin.id && isOwned;
                    const skinPreviewed = activePreviewSkinId === skin.id;
                    const swatch = `#${skin.jacketColor.toString(16).padStart(6, '0')}`;
                    const accent = `#${skin.accentColor.toString(16).padStart(6, '0')}`;

                    return (
                      <div
                        key={skin.id}
                        onClick={() => setPreviewSkinId(skin.id)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${
                          skinPreviewed
                            ? 'bg-[#d4a537]/16 border-[#e7bc55]/75'
                            : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-6 w-6 rounded-md border border-white/25 shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${swatch} 55%, ${accent} 100%)`,
                            }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#f3ece0] truncate">
                              {skin.name}
                            </div>
                            <div className="text-[10px] text-[#a59f92]">
                              {skin.dailyRewardDay
                                ? `Day ${skin.dailyRewardDay} Daily Login Reward`
                                : skinOwned
                                  ? 'Unlocked'
                                  : `${skin.price.toLocaleString()} Gold`}
                            </div>
                          </div>
                        </div>

                        {skinOwned ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSkinAction(skin.id, skin.name);
                            }}
                            disabled={skinEquipped}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                              skinEquipped
                                ? 'bg-[#2e6b4e]/45 text-[#9cf2c8] cursor-default'
                                : 'bg-white/12 text-white hover:bg-white/22 cursor-pointer'
                            }`}
                          >
                            {skinEquipped ? 'Equipped' : isOwned ? 'Equip' : 'Preview'}
                          </button>
                        ) : skin.dailyRewardDay ? (
                          <span className="text-[11px] font-semibold text-[#f0c75e] whitespace-nowrap">
                            Day {skin.dailyRewardDay}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSkinAction(skin.id, skin.name);
                            }}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                              isOwned && save.coins >= skin.price
                                ? 'temple-gold-btn'
                                : 'bg-white/10 text-[#f2c657] hover:bg-white/18'
                            }`}
                          >
                            Buy {skin.price.toLocaleString()}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {inspectorTab === 'customize' && (
                <div className="space-y-3">
                  {!isOwned && (
                    <div className="rounded-lg border border-[#d4a537]/30 bg-[#d4a537]/10 px-2.5 py-1.5 text-[11px] text-[#f7dc8c]">
                      Previewing custom gear on locked explorer — unlock to save permanently.
                    </div>
                  )}

                  {/* Headwear selector */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#e6dfd0] mb-1">
                      Headwear
                    </label>
                    <select
                      value={currentHeadwear}
                      onChange={(e) =>
                        handleCustomChange({
                          headwear: e.target.value as CharacterCustomization['headwear'],
                        })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#161a16] px-2.5 py-1.5 text-xs text-[#fbf2dc] focus:border-[#d4a537] focus:outline-none cursor-pointer"
                    >
                      {HEADWEAR_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Armor / Outfit Overlay selector */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#e6dfd0] mb-1">
                      Outfit &amp; Armor Gear
                    </label>
                    <select
                      value={currentArmor}
                      onChange={(e) =>
                        handleCustomChange({
                          armorOverlay: e.target.value as CharacterCustomization['armorOverlay'],
                        })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#161a16] px-2.5 py-1.5 text-xs text-[#fbf2dc] focus:border-[#d4a537] focus:outline-none cursor-pointer"
                    >
                      {ARMOR_OVERLAY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Back Accessory selector */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#e6dfd0] mb-1">
                      Back Accessory
                    </label>
                    <select
                      value={currentAccessory}
                      onChange={(e) =>
                        handleCustomChange({
                          accessory: e.target.value as CharacterCustomization['accessory'],
                        })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#161a16] px-2.5 py-1.5 text-xs text-[#fbf2dc] focus:border-[#d4a537] focus:outline-none cursor-pointer"
                    >
                      {ACCESSORY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Jacket Color Swatches */}
                  <div>
                    <div className="text-[11px] font-semibold text-[#e6dfd0] mb-1.5">
                      Jacket Color
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {JACKET_COLOR_SWATCHES.map((sw) => {
                        const selected = currentJacketColor === sw.id;
                        return (
                          <button
                            key={sw.id}
                            type="button"
                            title={sw.label}
                            onClick={() => handleCustomChange({ jacketColor: sw.id })}
                            className={`h-6 w-6 rounded-md border-2 transition-transform cursor-pointer ${
                              selected
                                ? 'border-[#f7dc8c] scale-110'
                                : 'border-white/20 hover:scale-105'
                            }`}
                            style={{ backgroundColor: sw.swatchHex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Pants Color Swatches */}
                  <div>
                    <div className="text-[11px] font-semibold text-[#e6dfd0] mb-1.5">
                      Pants Color
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {PANTS_COLOR_SWATCHES.map((sw) => {
                        const selected = currentPantsColor === sw.id;
                        return (
                          <button
                            key={sw.id}
                            type="button"
                            title={sw.label}
                            onClick={() => handleCustomChange({ pantsColor: sw.id })}
                            className={`h-6 w-6 rounded-md border-2 transition-transform cursor-pointer ${
                              selected
                                ? 'border-[#f7dc8c] scale-110'
                                : 'border-white/20 hover:scale-105'
                            }`}
                            style={{ backgroundColor: sw.swatchHex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Boots Color Swatches */}
                  <div>
                    <div className="text-[11px] font-semibold text-[#e6dfd0] mb-1.5">
                      Boots Color
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {BOOTS_COLOR_SWATCHES.map((sw) => {
                        const selected = currentBootsColor === sw.id;
                        return (
                          <button
                            key={sw.id}
                            type="button"
                            title={sw.label}
                            onClick={() => handleCustomChange({ bootsColor: sw.id })}
                            className={`h-6 w-6 rounded-md border-2 transition-transform cursor-pointer ${
                              selected
                                ? 'border-[#f7dc8c] scale-110'
                                : 'border-white/20 hover:scale-105'
                            }`}
                            style={{ backgroundColor: sw.swatchHex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Reset Customization */}
                  {hasAnyCustom && (
                    <button
                      type="button"
                      onClick={handleResetCustom}
                      className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] py-1.5 text-xs font-semibold text-[#ded7c8] hover:bg-white/[0.12] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset to Default Gear
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
