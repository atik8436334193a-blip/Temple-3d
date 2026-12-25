import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GameHUD } from './components/GameHUD';
import { LoadingScreen } from './components/LoadingScreen';
import { ActiveModalType, MainMenu } from './components/MainMenu';
import { MusicPlayerModal } from './components/MusicPlayerModal';
import {
  AchievementsModal,
  CharactersModal,
  DailyRewardsModal,
  MissionsModal,
  StoreModal,
  WorldsModesModal,
} from './components/OverlayModals';
import { OutfitWardrobeModal } from './components/OutfitWardrobeModal';
import { GameOverModal, PauseModal } from './components/PauseAndGameOver';
import { ProfileModal } from './components/ProfileModal';
import { SettingsModal } from './components/SettingsModal';
import { ToastOverlay } from './components/ToastOverlay';
import { GameEngine } from './engine/GameEngine';
import { InputAction } from './engine/InputManager';
import { musicPlayer } from './systems/MusicPlayerManager';
import {
  AchievementManager,
  DailyRewardManager,
  MissionManager,
  ProgressionManager,
  StoreManager,
} from './systems/ProgressionManager';
import { SaveManager } from './systems/SaveManager';
import {
  BiomeId,
  CharacterCustomization,
  CharacterId,
  GameModeId,
  GameNotification,
  GameSettings,
  GameState,
  HudSnapshot,
  PlayerProfile,
  PowerUpType,
  RunStats,
  SaveData,
  UpgradeId,
} from './types/game';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  distance: 0,
  coins: 0,
  multiplier: 1,
  speed: 19,
  activePowerUps: [],
  equippedPowerUpCooldown: 0,
  equippedPowerUpReady: true,
  biomeName: 'Ancient Jungle Temple',
  modeLabel: 'Classic Endless Run',
  modeObjectiveText: 'Endless Pursuit',
  modeObjectiveRatio: 0,
  trackedMissionTitle: '',
  trackedMissionRatio: 0,
  fps: 60,
  nearMissText: '',
  speedLinesActive: false,
};

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => SaveManager.load());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [gameState, setGameState] = useState<GameState>('LOADING');
  const gameStateRef = useRef<GameState>('LOADING');
  gameStateRef.current = gameState;

  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const activeModalRef = useRef<ActiveModalType>(null);
  activeModalRef.current = activeModal;

  const [pausedForMusic, setPausedForMusic] = useState(false);
  const pausedForMusicRef = useRef(false);
  pausedForMusicRef.current = pausedForMusic;

  const musicState = useSyncExternalStore(
    musicPlayer.subscribe,
    musicPlayer.getSnapshot
  );
  const currentMusicTrack = musicState.tracks.find(
    (t) => t.id === musicState.currentTrackId
  );

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastRun, setLastRun] = useState<RunStats | null>(null);
  const [notifications, setNotifications] = useState<GameNotification[]>([]);
  const [webglError, setWebglError] = useState<string>('');
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [loadStage, setLoadStage] = useState<string>('Preparing Temple World');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadFading, setLoadFading] = useState<boolean>(false);

  const pushNotifications = useCallback((items: GameNotification[]) => {
    if (items.length === 0) return;
    setNotifications((prev) => [...prev, ...items].slice(-4));
    window.setTimeout(() => {
      const ids = new Set(items.map((x) => x.id));
      setNotifications((prev) => prev.filter((n) => !ids.has(n.id)));
    }, 3600);
  }, []);

  // Hand off seamlessly from the inline HTML splash and surface any early/runtime errors
  useEffect(() => {
    const bootErr = (window as unknown as { __TEMPLE_BOOT_ERROR__?: string }).__TEMPLE_BOOT_ERROR__;
    if (bootErr) {
      setLoadError(bootErr);
    }
    const prevOnError = window.onerror;
    const prevOnRejection = window.onunhandledrejection;

    window.onerror = (message) => {
      const text = String(message || 'Unexpected error occurred.');
      if (gameStateRef.current === 'LOADING') {
        setLoadError(text);
      } else {
        setWebglError(text);
      }
      return false;
    };
    window.onunhandledrejection = (event) => {
      const reason = event?.reason;
      const text =
        reason instanceof Error ? reason.message : String(reason || 'Unexpected async error.');
      if (gameStateRef.current === 'LOADING') {
        setLoadError(text);
      } else {
        setWebglError(text);
      }
    };

    try {
      console.timeEnd('page_start');
      console.timeEnd('loading_start');
    } catch {
      // Ignore missing console timers
    }

    const splash = document.getElementById('initial-splash');
    if (splash) {
      splash.remove();
    }

    return () => {
      window.onerror = prevOnError;
      window.onunhandledrejection = prevOnRejection;
    };
  }, []);

  // Mount isolated WebGL Three.js GameEngine once and wait for real async initialization
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let cancelled = false;
    let fadeTimer = 0;
    let engine: GameEngine | null = null;

    try {
      engine = new GameEngine(host, saveRef.current, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onRunEnded: (rawRun) => {
          const result = ProgressionManager.applyRunResults(saveRef.current, rawRun);
          setSave(result.save);
          setLastRun(result.runSummary);
          setPausedForMusic(false);
          setGameState('GAMEOVER');
          pushNotifications(result.notifications);
        },
        onPauseToggle: () => {
          if (activeModalRef.current === 'music') {
            setActiveModal(null);
            if (pausedForMusicRef.current) {
              setPausedForMusic(false);
              if (gameStateRef.current === 'PLAYING') {
                engineRef.current?.setGameState('PLAYING');
              }
            }
            return;
          }
          if (gameStateRef.current === 'PLAYING') {
            engineRef.current?.setGameState('PAUSED');
            setGameState('PAUSED');
          } else if (gameStateRef.current === 'PAUSED') {
            engineRef.current?.setGameState('PLAYING');
            setGameState('PLAYING');
            setActiveModal(null);
          }
        },
        onBiomeShift: (biomeName) => {
          pushNotifications([
            {
              id: `biome_${Date.now()}`,
              kind: 'biome',
              title: 'New Realm Entered',
              subtitle: biomeName,
            },
          ]);
        },
        onWebglError: (msg) => {
          if (gameStateRef.current === 'LOADING' && msg) {
            setLoadError(msg);
          } else {
            setWebglError(msg);
          }
        },
      });

      engine.audio.setExternalMusicActive(musicPlayer.getSnapshot().isPlaying);
      engineRef.current = engine;

      const createdEngine = engine;
      void createdEngine
        .initialize(saveRef.current, (done, total, label) => {
          if (cancelled) return;
          const pct = total > 0 ? Math.round((done / total) * 100) : 0;
          setLoadProgress(pct);
          setLoadStage(label);
        })
        .then(() => {
          if (cancelled) return;
          setLoadProgress(100);
          setLoadFading(true);
          createdEngine.setGameState('MENU');
          createdEngine.startLoop();
          fadeTimer = window.setTimeout(() => {
            if (!cancelled) {
              setGameState('MENU');
            }
          }, 260);
        })
        .catch((err) => {
          if (cancelled) return;
          const msg = err instanceof Error ? err.message : 'Unable to load temple world.';
          setLoadError(msg);
        });

      return () => {
        cancelled = true;
        window.clearTimeout(fadeTimer);
        createdEngine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'WebGL rendering is unavailable on this browser.';
      setLoadError(msg);
      setWebglError(msg);
    }
  }, [pushNotifications]);

  // Keep procedural biome music paused while user's Music Player song is actively playing
  useEffect(() => {
    engineRef.current?.audio.setExternalMusicActive(musicState.isPlaying);
  }, [musicState.isPlaying]);

  // Keep engine synced with selected character, skins, outfits, customizations, biome, and settings
  useEffect(() => {
    engineRef.current?.applySaveConfig(save);
  }, [
    save.selectedCharacter,
    save.selectedSkins,
    save.equippedOutfits,
    save.characterCustomizations,
    save.selectedBiome,
    save.settings,
  ]);

  const handleStartRun = useCallback((useHeadstart: boolean) => {
    let current = saveRef.current;
    if (useHeadstart && current.headstartTokens > 0) {
      current = { ...current, headstartTokens: current.headstartTokens - 1 };
      setSave(current);
      SaveManager.save(current);
    } else {
      useHeadstart = false;
    }
    setActiveModal(null);
    setPausedForMusic(false);
    setLastRun(null);
    setGameState('PLAYING');
    engineRef.current?.audio.playClick();
    engineRef.current?.startRun(current, useHeadstart);
  }, []);

  const handlePause = useCallback(() => {
    if (gameStateRef.current !== 'PLAYING') return;
    engineRef.current?.audio.playClick();
    setPausedForMusic(false);
    engineRef.current?.setGameState('PAUSED');
    setGameState('PAUSED');
  }, []);

  const handleOpenMusicDuringRun = useCallback(() => {
    if (gameStateRef.current !== 'PLAYING') return;
    engineRef.current?.audio.playClick();
    engineRef.current?.setGameState('PAUSED');
    setPausedForMusic(true);
    setActiveModal('music');
  }, []);

  const handleCloseMusicModal = useCallback(() => {
    engineRef.current?.audio.playClick();
    setActiveModal(null);
    if (pausedForMusicRef.current) {
      setPausedForMusic(false);
      if (gameStateRef.current === 'PLAYING') {
        engineRef.current?.setGameState('PLAYING');
      }
    }
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.audio.playClick();
    setActiveModal(null);
    setPausedForMusic(false);
    engineRef.current?.setGameState('PLAYING');
    setGameState('PLAYING');
  }, []);

  const handleReturnMenu = useCallback(() => {
    engineRef.current?.audio.playClick();
    setActiveModal(null);
    setPausedForMusic(false);
    setLastRun(null);
    setGameState('MENU');
    engineRef.current?.setGameState('MENU');
  }, []);

  const handleReviveToken = useCallback(() => {
    const cur = saveRef.current;
    if (cur.reviveTokens <= 0) return;
    const next = { ...cur, reviveTokens: cur.reviveTokens - 1 };
    setSave(next);
    SaveManager.save(next);
    setLastRun(null);
    setGameState('PLAYING');
    engineRef.current?.reviveRun();
  }, []);

  const handleReviveCoins = useCallback(() => {
    const cur = saveRef.current;
    const revivesUsed = lastRun?.revivesUsed ?? 0;
    const cost = 250 * (revivesUsed + 1);
    if (cur.coins < cost) return;
    const next = { ...cur, coins: cur.coins - cost };
    setSave(next);
    SaveManager.save(next);
    setLastRun(null);
    setGameState('PLAYING');
    engineRef.current?.reviveRun();
  }, [lastRun]);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSave((prev) => {
      const next: SaveData = {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
      SaveManager.save(next);
      return next;
    });
  }, []);

  const handleToggleAudioQuick = useCallback(() => {
    engineRef.current?.audio.unlock();
    const cur = saveRef.current.settings;
    const anyOn = cur.musicEnabled || cur.sfxEnabled;
    updateSettings({ musicEnabled: !anyOn, sfxEnabled: !anyOn });
  }, [updateSettings]);

  const handleUpdateProfile = useCallback((patch: Partial<PlayerProfile>): boolean => {
    const current = saveRef.current;
    const next: SaveData = {
      ...current,
      profile: { ...current.profile, ...patch },
    };
    const saved = SaveManager.save(next);
    if (!saved) return false;
    saveRef.current = next;
    setSave(next);
    return true;
  }, []);

  const handleSelectCharacter = useCallback((id: CharacterId) => {
    engineRef.current?.audio.playClick();
    setSave((prev) => {
      if (!prev.unlockedCharacters.includes(id)) return prev;
      const next = { ...prev, selectedCharacter: id };
      SaveManager.save(next);
      return next;
    });
  }, []);

  const handleUnlockCharacter = useCallback(
    (id: CharacterId) => {
      const res = StoreManager.unlockCharacter(saveRef.current, id, false);
      if (res.ok && !res.alreadyOwned) {
        saveRef.current = res.save;
        engineRef.current?.audio.playFanfare();
        setSave(res.save);
        pushNotifications([
          {
            id: `char_${Date.now()}`,
            kind: 'reward',
            title: 'Explorer Unlocked',
            subtitle: 'Click Equip in Explorers to enter the temple',
          },
        ]);
      }
      return { ok: res.ok, error: res.error, alreadyOwned: res.alreadyOwned };
    },
    [pushNotifications]
  );

  const handleSelectSkin = useCallback((charId: CharacterId, skinId: string) => {
    engineRef.current?.audio.playClick();
    setSave((prev) => {
      if (!prev.unlockedSkins.includes(skinId)) return prev;
      const next: SaveData = {
        ...prev,
        selectedSkins: { ...prev.selectedSkins, [charId]: skinId },
      };
      SaveManager.save(next);
      return next;
    });
  }, []);

  const handleUnlockSkin = useCallback((charId: CharacterId, skinId: string) => {
    const res = StoreManager.unlockSkin(saveRef.current, charId, skinId);
    if (res.ok && !res.alreadyOwned) {
      saveRef.current = res.save;
      engineRef.current?.audio.playFanfare();
      setSave(res.save);
    }
    return { ok: res.ok, error: res.error, alreadyOwned: res.alreadyOwned };
  }, []);

  const handleUpdateCustomization = useCallback(
    (charId: CharacterId, patch: Partial<CharacterCustomization>) => {
      engineRef.current?.audio.playClick();
      const next = StoreManager.updateCustomization(saveRef.current, charId, patch);
      saveRef.current = next;
      setSave(next);
    },
    []
  );

  const handleResetCustomization = useCallback((charId: CharacterId) => {
    engineRef.current?.audio.playClick();
    const next = StoreManager.resetCustomization(saveRef.current, charId);
    saveRef.current = next;
    setSave(next);
  }, []);

  const handleUnlockOutfit = useCallback(
    (charId: CharacterId, outfitId: string) => {
      const res = StoreManager.unlockOutfit(saveRef.current, charId, outfitId);
      if (res.ok && !res.alreadyOwned) {
        saveRef.current = res.save;
        engineRef.current?.audio.playFanfare();
        setSave(res.save);
        pushNotifications([
          {
            id: `outfit_${Date.now()}`,
            kind: 'reward',
            title: 'Premium Outfit Unlocked',
            subtitle: 'Equipped on your active 3D explorer',
          },
        ]);
      }
      return { ok: res.ok, error: res.error, alreadyOwned: res.alreadyOwned };
    },
    [pushNotifications]
  );

  const handleEquipOutfit = useCallback((charId: CharacterId, outfitId: string) => {
    const res = StoreManager.equipOutfit(saveRef.current, charId, outfitId);
    if (res.ok) {
      saveRef.current = res.save;
      engineRef.current?.audio.playClick();
      setSave(res.save);
    }
    return { ok: res.ok, error: res.error, alreadyOwned: res.alreadyOwned };
  }, []);

  const handleSelectBiome = useCallback((id: BiomeId) => {
    engineRef.current?.audio.playClick();
    engineRef.current?.previewBiome(id);
    setSave((prev) => {
      const next = { ...prev, selectedBiome: id };
      SaveManager.save(next);
      return next;
    });
  }, []);

  const handleUnlockBiome = useCallback(
    (id: BiomeId) => {
      const res = StoreManager.unlockBiome(saveRef.current, id);
      if (res.ok) {
        engineRef.current?.audio.playFanfare();
        engineRef.current?.previewBiome(id);
        setSave(res.save);
        pushNotifications([
          {
            id: `unlock_biome_${Date.now()}`,
            kind: 'biome',
            title: 'New Realm Unlocked',
            subtitle: 'Selected as active temple world',
          },
        ]);
      }
    },
    [pushNotifications]
  );

  const handleSelectMode = useCallback((id: GameModeId) => {
    engineRef.current?.audio.playClick();
    setSave((prev) => {
      const next = { ...prev, selectedMode: id };
      SaveManager.save(next);
      return next;
    });
  }, []);

  const handleSelectEquippedPowerUp = useCallback((type: PowerUpType) => {
    engineRef.current?.audio.playClick();
    setSave((prev) => {
      const next = { ...prev, equippedPowerUp: type };
      SaveManager.save(next);
      return next;
    });
  }, []);

  const handleBuyUpgrade = useCallback((id: UpgradeId) => {
    const res = StoreManager.buyUpgrade(saveRef.current, id);
    if (res.ok) {
      engineRef.current?.audio.playPowerUp();
      setSave(res.save);
    }
  }, []);

  const handleBuyRevive = useCallback(() => {
    const res = StoreManager.buyReviveToken(saveRef.current);
    if (res.ok) {
      engineRef.current?.audio.playCoin();
      setSave(res.save);
    }
  }, []);

  const handleBuyHeadstart = useCallback(() => {
    const res = StoreManager.buyHeadstartToken(saveRef.current);
    if (res.ok) {
      engineRef.current?.audio.playCoin();
      setSave(res.save);
    }
  }, []);

  const handleAddCoins = useCallback(
    (amount: number) => {
      const safeAmount = Math.max(1, Math.floor(amount));
      const cur = saveRef.current;
      const next: SaveData = {
        ...cur,
        coins: cur.coins + safeAmount,
      };
      saveRef.current = next;
      SaveManager.save(next);
      setSave(next);
      engineRef.current?.audio.unlock();
      engineRef.current?.audio.playCoin();
      pushNotifications([
        {
          id: `coins_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'reward',
          title: `+${safeAmount.toLocaleString()} Gold Coins Added`,
          subtitle: `New balance: ${next.coins.toLocaleString()} coins`,
        },
      ]);
    },
    [pushNotifications]
  );

  const handleClaimMission = useCallback(
    (id: string) => {
      const res = MissionManager.claimMission(saveRef.current, id);
      if (res.claimed) {
        engineRef.current?.audio.playFanfare();
        setSave(res.save);
        pushNotifications([
          {
            id: `claim_m_${Date.now()}`,
            kind: 'mission',
            title: 'Mission Reward Claimed',
            subtitle: 'Gold and Expedition XP added to your balance',
          },
        ]);
      }
    },
    [pushNotifications]
  );

  const handleClaimAchievement = useCallback(
    (id: string) => {
      const res = AchievementManager.claimAchievement(saveRef.current, id);
      if (res.claimed) {
        engineRef.current?.audio.playFanfare();
        setSave(res.save);
        pushNotifications([
          {
            id: `claim_a_${Date.now()}`,
            kind: 'achievement',
            title: 'Achievement Reward Claimed',
            subtitle: 'Honor recorded in your expedition log',
          },
        ]);
      }
    },
    [pushNotifications]
  );

  const handleClaimDaily = useCallback(() => {
    const res = DailyRewardManager.claimToday(saveRef.current);
    if (res.claimedDay !== null) {
      engineRef.current?.audio.playFanfare();
      setSave(res.save);
      pushNotifications([
        {
          id: `daily_${Date.now()}`,
          kind: 'reward',
          title: `Day ${res.claimedDay} Reward Claimed`,
          subtitle: res.rewardTitle,
        },
      ]);
    }
  }, [pushNotifications]);

  const handleResetSave = useCallback(() => {
    const fresh = SaveManager.reset();
    setSave(fresh);
    setActiveModal(null);
    engineRef.current?.applySaveConfig(fresh);
    pushNotifications([
      {
        id: `reset_${Date.now()}`,
        kind: 'reward',
        title: 'Save Data Reset',
        subtitle: 'Fresh expedition profile created',
      },
    ]);
  }, [pushNotifications]);

  const handleTouchAction = useCallback((action: InputAction) => {
    engineRef.current?.triggerTouchAction(action);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c0f0d]">
      {/* Isolated Full-Bleed Three.js WebGL Viewport (hidden behind overlay until load reaches 100%) */}
      <div
        ref={canvasHostRef}
        className={`absolute inset-0 h-full w-full ${
          gameState === 'LOADING' && !loadFading ? 'invisible pointer-events-none' : 'visible'
        }`}
      />

      {/* Graceful WebGL fallback notice if GPU context fails after loading */}
      {webglError && gameState !== 'LOADING' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d120e] p-6 text-center">
          <div className="temple-panel max-w-md rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-[#f0c75e]">Graphics Context Notice</h2>
            <p className="mt-2 text-sm text-[#d4cdbe]">{webglError}</p>
          </div>
        </div>
      )}

      {/* Loading Screen (opaque gate until every asset, shader compile, and warm-up render complete) */}
      {gameState === 'LOADING' && (
        <LoadingScreen
          progress={loadProgress}
          stageLabel={loadStage}
          error={loadError}
          fading={loadFading}
        />
      )}

      {/* Main Menu over Live 3D Temple & Animated Explorer */}
      {gameState === 'MENU' && (
        <MainMenu
          save={save}
          activeModal={activeModal}
          musicPlaying={musicState.isPlaying}
          currentTrackName={currentMusicTrack?.name}
          onOpenModal={(m) => {
            engineRef.current?.audio.unlock();
            engineRef.current?.audio.playClick();
            setActiveModal(m);
          }}
          onStartRun={handleStartRun}
          onToggleAudio={handleToggleAudioQuick}
          onAddCoins={handleAddCoins}
        />
      )}

      {/* Active Gameplay HUD */}
      {gameState === 'PLAYING' && (
        <GameHUD
          hud={hud}
          save={save}
          musicPlaying={musicState.isPlaying}
          onOpenMusic={handleOpenMusicDuringRun}
          onPause={handlePause}
          onTouchAction={handleTouchAction}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'PAUSED' && activeModal !== 'settings' && activeModal !== 'music' && (
        <PauseModal
          save={save}
          onResume={handleResume}
          onRestart={() => handleStartRun(false)}
          onToggleSfx={() => updateSettings({ sfxEnabled: !save.settings.sfxEnabled })}
          onToggleMusic={() => updateSettings({ musicEnabled: !save.settings.musicEnabled })}
          onOpenMusic={() => setActiveModal('music')}
          onOpenSettings={() => setActiveModal('settings')}
          onReturnMenu={handleReturnMenu}
        />
      )}

      {/* Game Over Screen */}
      {gameState === 'GAMEOVER' && lastRun && (
        <GameOverModal
          save={save}
          run={lastRun}
          onReviveToken={handleReviveToken}
          onReviveCoins={handleReviveCoins}
          onPlayAgain={() => handleStartRun(false)}
          onMainMenu={handleReturnMenu}
        />
      )}

      {/* Interactive Menu Overlays */}
      {activeModal === 'characters' && (
        <CharactersModal
          save={save}
          onClose={() => setActiveModal(null)}
          onSelectCharacter={handleSelectCharacter}
          onUnlockCharacter={handleUnlockCharacter}
          onSelectSkin={handleSelectSkin}
          onUnlockSkin={handleUnlockSkin}
          onUpdateCustomization={handleUpdateCustomization}
          onResetCustomization={handleResetCustomization}
        />
      )}

      {activeModal === 'outfits' && (
        <OutfitWardrobeModal
          save={save}
          onClose={() => setActiveModal(null)}
          onSelectCharacter={handleSelectCharacter}
          onUnlockOutfit={handleUnlockOutfit}
          onEquipOutfit={handleEquipOutfit}
        />
      )}

      {activeModal === 'worlds' && (
        <WorldsModesModal
          save={save}
          onClose={() => setActiveModal(null)}
          onSelectBiome={handleSelectBiome}
          onUnlockBiome={handleUnlockBiome}
          onSelectMode={handleSelectMode}
          onSelectEquippedPowerUp={handleSelectEquippedPowerUp}
        />
      )}

      {activeModal === 'store' && (
        <StoreModal
          save={save}
          onClose={() => setActiveModal(null)}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyRevive={handleBuyRevive}
          onBuyHeadstart={handleBuyHeadstart}
          onAddCoins={handleAddCoins}
        />
      )}

      {activeModal === 'missions' && (
        <MissionsModal
          save={save}
          onClose={() => setActiveModal(null)}
          onClaimMission={handleClaimMission}
        />
      )}

      {activeModal === 'achievements' && (
        <AchievementsModal
          save={save}
          onClose={() => setActiveModal(null)}
          onClaimAchievement={handleClaimAchievement}
        />
      )}

      {activeModal === 'daily' && (
        <DailyRewardsModal
          save={save}
          onClose={() => setActiveModal(null)}
          onClaimToday={handleClaimDaily}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onUpdateSettings={updateSettings}
          onResetSave={handleResetSave}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'music' && (
        <MusicPlayerModal
          state={musicState}
          isInGameplay={pausedForMusic || gameState === 'PAUSED'}
          onClose={handleCloseMusicModal}
        />
      )}

      {activeModal === 'profile' && (
        <ProfileModal
          save={save}
          onUpdateProfile={handleUpdateProfile}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Non-intrusive Reward & Progression Toasts */}
      <ToastOverlay notifications={notifications} />
    </div>
  );
}
