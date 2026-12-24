import React, { useEffect, useState } from 'react';
import { LOADING_TIPS } from '../data/gameData';

interface LoadingScreenProps {
  onComplete: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(8);
  const [tipIdx, setTipIdx] = useState(() => Math.floor(Math.random() * LOADING_TIPS.length));
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 1250; // Snappy, deterministic load that can never hang
    let rafId = 0;
    let doneTimer = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Smooth ease-out progress curve
      const eased = 1 - Math.pow(1 - t, 2.4);
      setProgress(Math.round(8 + eased * 92));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setFading(true);
        doneTimer = window.setTimeout(onComplete, 260);
      }
    };

    rafId = requestAnimationFrame(step);
    const tipInterval = window.setInterval(() => {
      setTipIdx((prev) => (prev + 1) % LOADING_TIPS.length);
    }, 2800);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(doneTimer);
      window.clearInterval(tipInterval);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(ellipse at 50% 25%, #2a4635 0%, #132019 48%, #0a0e0c 100%)',
      }}
    >
      {/* Atmospheric illustrated ancient temple archway silhouette SVG */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
      >
        <defs>
          <linearGradient id="sunShaft" x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor="#f3c969" stopOpacity="0.42" />
            <stop offset="70%" stopColor="#d4a537" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0a0e0c" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ruinGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b2a21" />
            <stop offset="100%" stopColor="#090d0b" />
          </linearGradient>
        </defs>
        <polygon points="560,0 880,0 1120,900 320,900" fill="url(#sunShaft)" />
        <polygon points="410,0 610,0 770,900 180,900" fill="url(#sunShaft)" opacity="0.55" />
        {/* Stepped pyramid silhouette */}
        <path
          d="M0,900 L0,620 L140,620 L180,540 L260,540 L300,450 L430,450 L470,340 L540,340 L560,260 L880,260 L900,340 L970,340 L1010,450 L1140,450 L1180,540 L1260,540 L1300,620 L1440,620 L1440,900 Z"
          fill="url(#ruinGrad)"
        />
        {/* Inner glowing temple portal */}
        <rect x="645" y="420" width="150" height="270" rx="4" fill="#d4a537" opacity="0.18" />
        <rect x="662" y="440" width="116" height="250" rx="2" fill="#f7d77a" opacity="0.16" />
        {/* Hanging jungle vines */}
        <path d="M180,0 Q205,140 168,280 Q148,360 175,450" stroke="#1f3b28" strokeWidth="6" fill="none" />
        <path d="M1260,0 Q1225,160 1272,300 Q1290,380 1255,470" stroke="#1f3b28" strokeWidth="6" fill="none" />
      </svg>

      <div className="relative z-10 text-xs tracking-[0.28em] text-[#d4a537]/80 uppercase">
        Ancient Temple Expedition
      </div>

      {/* Center bespoke temple crest & title lockup */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-2xl">
        <svg
          width="84"
          height="84"
          viewBox="0 0 84 84"
          className="mb-5 drop-shadow-[0_10px_28px_rgba(212,165,55,0.4)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="crestGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fae08c" />
              <stop offset="50%" stopColor="#d4a537" />
              <stop offset="100%" stopColor="#8a6016" />
            </linearGradient>
          </defs>
          <polygon
            points="42,4 78,24 78,60 42,80 6,60 6,24"
            fill="rgba(14,18,15,0.9)"
            stroke="url(#crestGold)"
            strokeWidth="2.5"
          />
          <polygon
            points="42,14 68,29 68,55 42,70 16,55 16,29"
            fill="none"
            stroke="url(#crestGold)"
            strokeWidth="1"
            opacity="0.55"
          />
          <path d="M24,56 L30,42 L36,42 L39,30 L45,30 L48,42 L54,42 L60,56 Z" fill="url(#crestGold)" />
          <circle cx="42" cy="22" r="4" fill="#fae08c" />
        </svg>

        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[0.12em] text-[#f7e7c1] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
          LEGENDS OF THE
          <span className="block text-[#e7bc55] mt-1">LOST TEMPLE</span>
        </h1>
        <p className="mt-3 text-sm text-[#c7c2b6] max-w-md">
          Real-time 3D jungle ruins, ancient traps, eight atmospheric realms, and endless pursuit.
        </p>
      </div>

      {/* Bottom progress bar & adventure tip */}
      <div className="relative z-10 w-full max-w-lg">
        <div className="flex items-center justify-between text-xs text-[#d6cdb9] mb-2">
          <span>Preparing Temple World</span>
          <span className="font-mono-num text-[#f0c75e] font-semibold">{progress}%</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/60 border border-[#d4a537]/30">
          <div
            className="h-full rounded-full transition-[width] duration-100 ease-out"
            style={{
              width: `${progress}%`,
              background: 'linear-gradient(90deg, #9d6f1b 0%, #e7bc55 65%, #fff0b3 100%)',
            }}
          />
        </div>
        <p className="mt-4 text-center text-xs text-[#b8b3a6] leading-relaxed">
          Tip: {LOADING_TIPS[tipIdx]}
        </p>
      </div>
    </div>
  );
};
