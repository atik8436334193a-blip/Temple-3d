import React from 'react';
import {
  Compass,
  Crown,
  Flame,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { AvatarPresetId } from '../types/game';

export interface AvatarPresetMeta {
  id: AvatarPresetId;
  label: string;
  gradient: string;
  ring: string;
  iconColor: string;
}

export const AVATAR_PRESETS: AvatarPresetMeta[] = [
  {
    id: 'sun_explorer',
    label: 'Sun Explorer',
    gradient: 'from-[#f3c75f]/35 via-[#b77d1e]/30 to-[#1f1708]',
    ring: 'border-[#f0c75e]/60',
    iconColor: 'text-[#fae08c]',
  },
  {
    id: 'jade_guardian',
    label: 'Jade Guardian',
    gradient: 'from-[#34d399]/30 via-[#0f766e]/30 to-[#081d18]',
    ring: 'border-[#5eead4]/55',
    iconColor: 'text-[#86efac]',
  },
  {
    id: 'shadow_blade',
    label: 'Shadow Runner',
    gradient: 'from-[#a78bfa]/30 via-[#4c1d95]/30 to-[#130d24]',
    ring: 'border-[#c4b5fd]/55',
    iconColor: 'text-[#ddd6fe]',
  },
  {
    id: 'royal_crown',
    label: 'Royal Monarch',
    gradient: 'from-[#fbbf24]/35 via-[#92400e]/35 to-[#1f1206]',
    ring: 'border-[#fde68a]/65',
    iconColor: 'text-[#fef08a]',
  },
  {
    id: 'mystic_flame',
    label: 'Ember Mystic',
    gradient: 'from-[#fb7185]/35 via-[#9f1239]/30 to-[#200910]',
    ring: 'border-[#fda4af]/55',
    iconColor: 'text-[#fecdd3]',
  },
  {
    id: 'cyber_visor',
    label: 'Astral Strider',
    gradient: 'from-[#38bdf8]/35 via-[#1d4ed8]/30 to-[#081426]',
    ring: 'border-[#7dd3fc]/60',
    iconColor: 'text-[#bae6fd]',
  },
];

function renderPresetIcon(preset: AvatarPresetId, iconClass: string) {
  switch (preset) {
    case 'jade_guardian':
      return <Shield className={iconClass} />;
    case 'shadow_blade':
      return <Swords className={iconClass} />;
    case 'royal_crown':
      return <Crown className={iconClass} />;
    case 'mystic_flame':
      return <Flame className={iconClass} />;
    case 'cyber_visor':
      return <Sparkles className={iconClass} />;
    case 'sun_explorer':
    default:
      return <Compass className={iconClass} />;
  }
}

interface PlayerAvatarProps {
  preset: AvatarPresetId;
  customImage: string | null;
  displayName?: string;
  sizeClass?: string;
  iconClass?: string;
  roundedClass?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  preset,
  customImage,
  displayName = 'Explorer',
  sizeClass = 'h-16 w-16',
  iconClass = 'h-8 w-8',
  roundedClass = 'rounded-2xl',
}) => {
  const meta = AVATAR_PRESETS.find((p) => p.id === preset) || AVATAR_PRESETS[0];

  if (customImage) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border border-[#f0c75e]/60 bg-black/40 shadow-inner ${sizeClass} ${roundedClass}`}
      >
        <img
          src={customImage}
          alt={`${displayName} avatar`}
          className="h-full w-full object-cover object-center"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center border bg-gradient-to-br ${meta.gradient} ${meta.ring} shadow-inner ${sizeClass} ${roundedClass}`}
    >
      {renderPresetIcon(meta.id, `${iconClass} ${meta.iconColor}`)}
    </div>
  );
};
