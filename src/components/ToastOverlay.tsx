import React from 'react';
import { Award, Compass, Sparkles, Target, Trophy } from 'lucide-react';
import { GameNotification } from '../types/game';

interface ToastOverlayProps {
  notifications: GameNotification[];
}

export const ToastOverlay: React.FC<ToastOverlayProps> = ({ notifications }) => {
  if (notifications.length === 0) return null;

  return (
    <div className="pointer-events-none fixed top-16 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-2 w-full max-w-sm px-4">
      {notifications.map((n) => (
        <div
          key={n.id}
          className="temple-panel flex w-full items-center gap-3 rounded-xl px-4 py-2.5 border-[#e7bc55]/50"
        >
          <div className="text-[#f0c75e] shrink-0">
            {n.kind === 'mission' && <Target className="h-5 w-5" />}
            {n.kind === 'achievement' && <Award className="h-5 w-5" />}
            {n.kind === 'level' && <Trophy className="h-5 w-5" />}
            {n.kind === 'biome' && <Compass className="h-5 w-5" />}
            {n.kind === 'reward' && <Sparkles className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#fae091] truncate">{n.title}</div>
            <div className="text-xs text-[#dbd4c5] truncate">{n.subtitle}</div>
          </div>
        </div>
      ))}
    </div>
  );
};
