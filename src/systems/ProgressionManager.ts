import {
  ACHIEVEMENTS,
  BIOMES,
  CHARACTERS,
  DAILY_REWARDS,
  getOutfitById,
  MISSIONS,
  UPGRADES,
  xpRequiredForLevel,
} from '../data/gameData';
import {
  BiomeId,
  CharacterCustomization,
  CharacterId,
  GameNotification,
  MissionMetric,
  RunStats,
  SaveData,
  UpgradeId,
} from '../types/game';
import { getTodayDateKey, SaveManager } from './SaveManager';

export interface RunPostProcessResult {
  save: SaveData;
  runSummary: RunStats;
  notifications: GameNotification[];
}

export interface StoreActionResult {
  save: SaveData;
  ok: boolean;
  error?: string;
  alreadyOwned?: boolean;
}

function getMetricValue(
  metric: MissionMetric,
  save: SaveData,
  runDelta?: {
    distance: number;
    coins: number;
    jumps: number;
    slides: number;
    powerUps: number;
    seconds: number;
    magnetCoins: number;
    cleanRun: boolean;
  },
  isCumulativePeriod?: boolean
): number {
  switch (metric) {
    case 'run_distance':
      return runDelta ? runDelta.distance : save.bestDistance;
    case 'run_coins':
      return runDelta ? runDelta.coins : 0;
    case 'total_distance':
      return isCumulativePeriod ? (runDelta ? runDelta.distance : 0) : save.stats.totalDistance;
    case 'total_coins':
      return isCumulativePeriod ? (runDelta ? runDelta.coins : 0) : save.stats.totalCoins;
    case 'jumps':
      return isCumulativePeriod ? (runDelta ? runDelta.jumps : 0) : save.stats.totalJumps;
    case 'slides':
      return isCumulativePeriod ? (runDelta ? runDelta.slides : 0) : save.stats.totalSlides;
    case 'powerups_collected':
      return isCumulativePeriod ? (runDelta ? runDelta.powerUps : 0) : save.stats.totalPowerUps;
    case 'runs_played':
      return isCumulativePeriod ? (runDelta ? 1 : 0) : save.stats.totalRuns;
    case 'survive_seconds':
      return isCumulativePeriod ? (runDelta ? runDelta.seconds : 0) : save.stats.totalPlaySeconds;
    case 'magnet_coins':
      return isCumulativePeriod ? (runDelta ? runDelta.magnetCoins : 0) : save.stats.totalMagnetCoins;
    case 'daily_missions_completed':
      return save.stats.dailyMissionsClaimed;
    case 'characters_unlocked':
      return save.unlockedCharacters.length;
    case 'biomes_unlocked':
      return save.unlockedBiomes.length;
    case 'clean_runs':
      return save.stats.cleanRuns;
    case 'high_score':
      return save.highScore;
  }
}

export function grantXpAndLevelUp(save: SaveData, xpGain: number): {
  save: SaveData;
  leveledUp: boolean;
  newLevel: number;
  levelBonusCoins: number;
} {
  let xp = save.xp + Math.max(0, Math.floor(xpGain));
  let level = save.level;
  let leveledUp = false;
  let levelBonusCoins = 0;

  while (xp >= xpRequiredForLevel(level)) {
    xp -= xpRequiredForLevel(level);
    level += 1;
    leveledUp = true;
    levelBonusCoins += 250 + level * 100;
  }

  return {
    save: {
      ...save,
      xp,
      level,
      coins: save.coins + levelBonusCoins,
    },
    leveledUp,
    newLevel: level,
    levelBonusCoins,
  };
}

export class ProgressionManager {
  static applyRunResults(prevSave: SaveData, rawRun: RunStats): RunPostProcessResult {
    const notifications: GameNotification[] = [];
    const save: SaveData = structuredClone(prevSave);

    const charMultiplier =
      save.selectedCharacter === 'golden_monarch' ||
      save.selectedCharacter === 'legend_phoenix' ||
      save.selectedCharacter === 'legend_astral'
        ? 1.2
        : save.selectedCharacter === 'desert_explorer' ||
            save.selectedCharacter === 'treasure_raider' ||
            save.selectedCharacter === 'treasure_baron' ||
            save.selectedCharacter === 'pirate_captain'
          ? 1.12
          : 1.0;
    const bonusModeCoins = rawRun.modeCompleted ? 500 : 0;
    const earnedCoins = Math.floor((rawRun.coins + bonusModeCoins) * charMultiplier);
    const earnedXp = Math.floor((rawRun.distance * 0.28 + rawRun.coins * 0.65 + (rawRun.modeCompleted ? 250 : 0)) * charMultiplier);

    const isNewHighScore = rawRun.score > save.highScore;
    const isNewBestDistance = rawRun.distance > save.bestDistance;

    save.coins += earnedCoins;
    if (isNewHighScore) save.highScore = rawRun.score;
    if (isNewBestDistance) save.bestDistance = rawRun.distance;

    const cleanRunAchieved = !rawRun.hadCollision && rawRun.distance >= 500;
    save.stats.totalDistance += Math.floor(rawRun.distance);
    save.stats.totalCoins += earnedCoins;
    save.stats.totalJumps += rawRun.jumps;
    save.stats.totalSlides += rawRun.slides;
    save.stats.totalPowerUps += rawRun.powerUpsCollected;
    save.stats.totalRuns += 1;
    save.stats.totalPlaySeconds += Math.floor(rawRun.durationSeconds);
    save.stats.totalMagnetCoins += rawRun.magnetCoins;
    if (cleanRunAchieved) save.stats.cleanRuns += 1;

    const runDelta = {
      distance: Math.floor(rawRun.distance),
      coins: earnedCoins,
      jumps: rawRun.jumps,
      slides: rawRun.slides,
      powerUps: rawRun.powerUpsCollected,
      seconds: Math.floor(rawRun.durationSeconds),
      magnetCoins: rawRun.magnetCoins,
      cleanRun: cleanRunAchieved,
    };

    // Update Missions
    const completedMissionTitles: string[] = [];
    for (const def of MISSIONS) {
      const current = save.missions[def.id] || { progress: 0, completed: false, claimed: false };
      if (current.completed) continue;

      if (def.category === 'daily' || def.category === 'weekly') {
        if (def.metric === 'daily_missions_completed') {
          current.progress = save.stats.dailyMissionsClaimed;
        } else {
          current.progress += getMetricValue(def.metric, save, runDelta, true);
        }
      } else {
        current.progress = getMetricValue(def.metric, save, runDelta, false);
      }

      if (current.progress >= def.target) {
        current.progress = def.target;
        current.completed = true;
        completedMissionTitles.push(def.title);
        notifications.push({
          id: `mission_${def.id}_${Date.now()}`,
          kind: 'mission',
          title: 'Mission Complete',
          subtitle: `${def.title} · Claim ${def.coinReward} Gold`,
        });
      }
      save.missions[def.id] = current;
    }

    // Update Achievements
    const unlockedAchievementNames: string[] = [];
    for (const ach of ACHIEVEMENTS) {
      const current = save.achievements[ach.id] || { progress: 0, unlocked: false, claimed: false };
      if (current.unlocked) continue;
      const val = getMetricValue(ach.metric, save, runDelta, false);
      current.progress = Math.max(current.progress, val);
      if (current.progress >= ach.target) {
        current.progress = ach.target;
        current.unlocked = true;
        unlockedAchievementNames.push(ach.name);
        notifications.push({
          id: `ach_${ach.id}_${Date.now()}`,
          kind: 'achievement',
          title: 'Achievement Unlocked',
          subtitle: `${ach.name} (+${ach.coinReward} Gold ready)`,
        });
      }
      save.achievements[ach.id] = current;
    }

    // Level & XP
    const xpResult = grantXpAndLevelUp(save, earnedXp);
    const finalSave = xpResult.save;
    if (xpResult.leveledUp) {
      notifications.push({
        id: `lvl_${xpResult.newLevel}_${Date.now()}`,
        kind: 'level',
        title: `Level ${xpResult.newLevel} Reached`,
        subtitle: `Bonus +${xpResult.levelBonusCoins} Gold unlocked`,
      });
    }

    SaveManager.save(finalSave);

    return {
      save: finalSave,
      runSummary: {
        ...rawRun,
        coins: earnedCoins,
        isNewHighScore,
        isNewBestDistance,
        xpEarned: earnedXp,
        leveledUp: xpResult.leveledUp,
        newLevel: xpResult.newLevel,
        completedMissionTitles,
        unlockedAchievementNames,
      },
      notifications,
    };
  }
}

export class MissionManager {
  static claimMission(prevSave: SaveData, missionId: string): { save: SaveData; claimed: boolean } {
    const def = MISSIONS.find((m) => m.id === missionId);
    if (!def) return { save: prevSave, claimed: false };
    const prog = prevSave.missions[missionId];
    if (!prog || !prog.completed || prog.claimed) return { save: prevSave, claimed: false };

    let next: SaveData = structuredClone(prevSave);
    next.missions[missionId].claimed = true;
    next.coins += def.coinReward;
    if (def.category === 'daily') {
      next.stats.dailyMissionsClaimed += 1;
      // Refresh weekly daily-mission tracker
      const weeklyDaily = next.missions['weekly_dailies_5'];
      if (weeklyDaily && !weeklyDaily.completed) {
        weeklyDaily.progress = Math.min(5, weeklyDaily.progress + 1);
        if (weeklyDaily.progress >= 5) weeklyDaily.completed = true;
      }
      const achHero = next.achievements['ach_mission_hero'];
      if (achHero && !achHero.unlocked) {
        achHero.progress = next.stats.dailyMissionsClaimed;
        if (achHero.progress >= 10) achHero.unlocked = true;
      }
    }
    const xpRes = grantXpAndLevelUp(next, def.xpReward);
    next = xpRes.save;
    SaveManager.save(next);
    return { save: next, claimed: true };
  }

  static getClaimableCount(save: SaveData): number {
    return MISSIONS.filter((m) => {
      const p = save.missions[m.id];
      return p && p.completed && !p.claimed;
    }).length;
  }
}

export class AchievementManager {
  static claimAchievement(prevSave: SaveData, achievementId: string): { save: SaveData; claimed: boolean } {
    const def = ACHIEVEMENTS.find((a) => a.id === achievementId);
    if (!def) return { save: prevSave, claimed: false };
    const prog = prevSave.achievements[achievementId];
    if (!prog || !prog.unlocked || prog.claimed) return { save: prevSave, claimed: false };

    let next: SaveData = structuredClone(prevSave);
    next.achievements[achievementId].claimed = true;
    next.coins += def.coinReward;
    const xpRes = grantXpAndLevelUp(next, def.xpReward);
    next = xpRes.save;
    SaveManager.save(next);
    return { save: next, claimed: true };
  }

  static getClaimableCount(save: SaveData): number {
    return ACHIEVEMENTS.filter((a) => {
      const p = save.achievements[a.id];
      return p && p.unlocked && !p.claimed;
    }).length;
  }
}

export class DailyRewardManager {
  static canClaimToday(save: SaveData): boolean {
    const today = getTodayDateKey();
    return save.dailyLogin.lastClaimDate !== today;
  }

  static claimToday(prevSave: SaveData): {
    save: SaveData;
    claimedDay: number | null;
    rewardTitle: string;
  } {
    if (!DailyRewardManager.canClaimToday(prevSave)) {
      return { save: prevSave, claimedDay: null, rewardTitle: '' };
    }

    const today = getTodayDateKey();
    let next: SaveData = structuredClone(prevSave);
    const dayNumber = Math.max(1, Math.min(7, next.dailyLogin.streakDay));
    const reward = DAILY_REWARDS.find((r) => r.day === dayNumber) || DAILY_REWARDS[0];

    if (reward.coins) next.coins += reward.coins;
    if (reward.reviveTokens) next.reviveTokens += reward.reviveTokens;
    if (reward.headstartTokens) next.headstartTokens += reward.headstartTokens;
    if (reward.unlockSkin && !next.unlockedSkins.includes(reward.unlockSkin.skinId)) {
      next.unlockedSkins.push(reward.unlockSkin.skinId);
      next.selectedSkins[reward.unlockSkin.characterId] = reward.unlockSkin.skinId;
    }
    if (reward.xp) {
      next = grantXpAndLevelUp(next, reward.xp).save;
    }

    if (!next.dailyLogin.claimedDays.includes(dayNumber)) {
      next.dailyLogin.claimedDays.push(dayNumber);
    }
    next.dailyLogin.lastClaimDate = today;
    next.dailyLogin.streakDay = dayNumber >= 7 ? 1 : dayNumber + 1;
    if (dayNumber >= 7) {
      next.dailyLogin.claimedDays = [1, 2, 3, 4, 5, 6, 7];
    }

    SaveManager.save(next);
    return { save: next, claimedDay: dayNumber, rewardTitle: reward.detail };
  }
}

export class StoreManager {
  static getUpgradePrice(upgradeId: UpgradeId, currentLevel: number): number {
    const def = UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return 99999;
    return def.basePrice + currentLevel * def.priceStep;
  }

  static buyUpgrade(prevSave: SaveData, upgradeId: UpgradeId): { save: SaveData; ok: boolean } {
    const def = UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return { save: prevSave, ok: false };
    const lvl = prevSave.upgrades[upgradeId] || 0;
    if (lvl >= def.maxLevel) return { save: prevSave, ok: false };
    const price = StoreManager.getUpgradePrice(upgradeId, lvl);
    if (prevSave.coins < price) return { save: prevSave, ok: false };

    const next: SaveData = structuredClone(prevSave);
    next.coins -= price;
    next.upgrades[upgradeId] = lvl + 1;
    SaveManager.save(next);
    return { save: next, ok: true };
  }

  static buyReviveToken(prevSave: SaveData): { save: SaveData; ok: boolean } {
    const price = 300;
    if (prevSave.coins < price) return { save: prevSave, ok: false };
    const next: SaveData = structuredClone(prevSave);
    next.coins -= price;
    next.reviveTokens += 1;
    SaveManager.save(next);
    return { save: next, ok: true };
  }

  static buyHeadstartToken(prevSave: SaveData): { save: SaveData; ok: boolean } {
    const price = 250;
    if (prevSave.coins < price) return { save: prevSave, ok: false };
    const next: SaveData = structuredClone(prevSave);
    next.coins -= price;
    next.headstartTokens += 1;
    SaveManager.save(next);
    return { save: next, ok: true };
  }

  static unlockCharacter(
    prevSave: SaveData,
    charId: CharacterId,
    autoEquip = false
  ): StoreActionResult {
    const def = CHARACTERS.find((c) => c.id === charId);
    if (!def) {
      return { save: prevSave, ok: false, error: 'Character not found.' };
    }
    if (prevSave.unlockedCharacters.includes(charId)) {
      return { save: prevSave, ok: true, alreadyOwned: true };
    }
    const cost = Math.max(0, Math.floor(def.price));
    if (prevSave.coins < cost) {
      const shortage = cost - prevSave.coins;
      return {
        save: prevSave,
        ok: false,
        error: `Not enough Gold — need ${shortage.toLocaleString()} more Gold to unlock ${def.name}.`,
      };
    }

    const next: SaveData = structuredClone(prevSave);
    next.coins = Math.max(0, next.coins - cost);
    if (!next.unlockedCharacters.includes(charId)) {
      next.unlockedCharacters.push(charId);
    }
    const defaultSkinId = def.skins[0]?.id;
    if (defaultSkinId) {
      if (!next.unlockedSkins.includes(defaultSkinId)) {
        next.unlockedSkins.push(defaultSkinId);
      }
      if (!next.selectedSkins[charId]) {
        next.selectedSkins[charId] = defaultSkinId;
      }
    }
    if (autoEquip) {
      next.selectedCharacter = charId;
    }

    // Update permanent collection mission & achievement
    const permChar = next.missions['perm_chars_3'];
    if (permChar && !permChar.completed) {
      permChar.progress = next.unlockedCharacters.length;
      if (permChar.progress >= 3) permChar.completed = true;
    }
    const achCol = next.achievements['ach_collector'];
    if (achCol && !achCol.unlocked) {
      achCol.progress = next.unlockedCharacters.length;
      if (achCol.progress >= 4) achCol.unlocked = true;
    }

    SaveManager.save(next);
    return { save: next, ok: true };
  }

  static unlockSkin(
    prevSave: SaveData,
    charId: CharacterId,
    skinId: string
  ): StoreActionResult {
    const charDef = CHARACTERS.find((c) => c.id === charId);
    const skin = charDef?.skins.find((s) => s.id === skinId);
    if (!charDef || !skin) {
      return { save: prevSave, ok: false, error: 'Outfit skin not found.' };
    }
    if (skin.dailyRewardDay) {
      return {
        save: prevSave,
        ok: false,
        error: `Unlocked exclusively on Day ${skin.dailyRewardDay} of Daily Login Rewards.`,
      };
    }
    if (!prevSave.unlockedCharacters.includes(charId)) {
      return {
        save: prevSave,
        ok: false,
        error: `Unlock ${charDef.name} first before purchasing outfits.`,
      };
    }
    if (prevSave.unlockedSkins.includes(skinId)) {
      return { save: prevSave, ok: true, alreadyOwned: true };
    }
    const cost = Math.max(0, Math.floor(skin.price));
    if (prevSave.coins < cost) {
      const shortage = cost - prevSave.coins;
      return {
        save: prevSave,
        ok: false,
        error: `Not enough Gold — need ${shortage.toLocaleString()} more Gold for ${skin.name}.`,
      };
    }

    const next: SaveData = structuredClone(prevSave);
    next.coins = Math.max(0, next.coins - cost);
    if (!next.unlockedSkins.includes(skinId)) {
      next.unlockedSkins.push(skinId);
    }
    next.selectedSkins[charId] = skinId;
    SaveManager.save(next);
    return { save: next, ok: true };
  }

  static updateCustomization(
    prevSave: SaveData,
    charId: CharacterId,
    patch: Partial<CharacterCustomization>
  ): SaveData {
    const next: SaveData = structuredClone(prevSave);
    const prevCustom = next.characterCustomizations[charId] || {};
    const merged: CharacterCustomization = { ...prevCustom, ...patch };
    // Strip undefined keys cleanly so untouched defaults remain clean
    for (const k of Object.keys(merged) as (keyof CharacterCustomization)[]) {
      if (merged[k] === undefined) {
        delete merged[k];
      }
    }
    if (Object.keys(merged).length === 0) {
      delete next.characterCustomizations[charId];
    } else {
      next.characterCustomizations[charId] = merged;
    }
    SaveManager.save(next);
    return next;
  }

  static resetCustomization(prevSave: SaveData, charId: CharacterId): SaveData {
    const next: SaveData = structuredClone(prevSave);
    delete next.characterCustomizations[charId];
    SaveManager.save(next);
    return next;
  }

  static unlockOutfit(
    prevSave: SaveData,
    charId: CharacterId,
    outfitId: string
  ): StoreActionResult {
    const outfit = getOutfitById(outfitId);
    if (!outfit) {
      return { save: prevSave, ok: false, error: 'Outfit not found.' };
    }
    const alreadyUnlocked =
      outfit.isDefault || (prevSave.unlockedOutfits || []).includes(outfitId);
    if (alreadyUnlocked) {
      return { save: prevSave, ok: true, alreadyOwned: true };
    }
    const cost = Math.max(0, Math.floor(outfit.price));
    if (prevSave.coins < cost) {
      const shortage = cost - prevSave.coins;
      return {
        save: prevSave,
        ok: false,
        error: `Not enough Gold — need ${shortage.toLocaleString()} more Gold for ${outfit.name}.`,
      };
    }

    const next: SaveData = structuredClone(prevSave);
    next.coins = Math.max(0, next.coins - cost);
    if (!Array.isArray(next.unlockedOutfits)) {
      next.unlockedOutfits = [];
    }
    if (!next.unlockedOutfits.includes(outfitId)) {
      next.unlockedOutfits.push(outfitId);
    }
    if (!next.equippedOutfits) {
      next.equippedOutfits = {};
    }
    next.equippedOutfits[charId] = outfitId;
    SaveManager.save(next);
    return { save: next, ok: true };
  }

  static equipOutfit(
    prevSave: SaveData,
    charId: CharacterId,
    outfitId: string
  ): StoreActionResult {
    const outfit = getOutfitById(outfitId);
    if (!outfit) {
      return { save: prevSave, ok: false, error: 'Outfit not found.' };
    }
    const isUnlocked =
      outfit.isDefault || (prevSave.unlockedOutfits || []).includes(outfitId);
    if (!isUnlocked) {
      return {
        save: prevSave,
        ok: false,
        error: `Unlock ${outfit.name} first before equipping.`,
      };
    }
    const next: SaveData = structuredClone(prevSave);
    if (!next.equippedOutfits) {
      next.equippedOutfits = {};
    }
    if (outfit.isDefault) {
      delete next.equippedOutfits[charId];
    } else {
      next.equippedOutfits[charId] = outfitId;
    }
    SaveManager.save(next);
    return { save: next, ok: true };
  }

  static unlockBiome(prevSave: SaveData, biomeId: BiomeId): { save: SaveData; ok: boolean } {
    const def = BIOMES.find((b) => b.id === biomeId);
    if (!def) return { save: prevSave, ok: false };
    if (prevSave.unlockedBiomes.includes(biomeId)) return { save: prevSave, ok: true };
    if (prevSave.coins < def.unlockCost) return { save: prevSave, ok: false };

    const next: SaveData = structuredClone(prevSave);
    next.coins -= def.unlockCost;
    next.unlockedBiomes.push(biomeId);
    next.selectedBiome = biomeId;

    const permBiome = next.missions['perm_biomes_5'];
    if (permBiome && !permBiome.completed) {
      permBiome.progress = next.unlockedBiomes.length;
      if (permBiome.progress >= 5) permBiome.completed = true;
    }

    SaveManager.save(next);
    return { save: next, ok: true };
  }
}
