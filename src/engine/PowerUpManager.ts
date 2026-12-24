import * as THREE from 'three';
import { getPowerUpByType, POWER_UPS } from '../data/gameData';
import { ActivePowerUpState, PowerUpType, SaveData } from '../types/game';
import { LANE_POSITIONS } from './PlayerController';

interface WorldPowerUp {
  type: PowerUpType;
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  active: boolean;
}

/**
 * Manages 3D composite power-up pickups in the world, active timed buffs,
 * upgrade-scaled durations, and equipped manual double-tap activation.
 */
export class PowerUpManager {
  public readonly group = new THREE.Group();
  private readonly worldPickups: WorldPowerUp[] = [];
  private readonly activeMap = new Map<PowerUpType, { remaining: number; duration: number }>();
  private equippedCooldown = 0;
  private readonly equippedCooldownMax = 24;
  private animTime = 0;

  public reset(save: SaveData): void {
    for (const p of this.worldPickups) {
      this.group.remove(p.group);
      this.disposePickup(p);
    }
    this.worldPickups.length = 0;
    this.activeMap.clear();
    this.equippedCooldown = 0;

    // Starting Bonus upgrade grants initial shield at start of run!
    const startBonusLvl = save.upgrades.starting_bonus || 0;
    if (startBonusLvl > 0) {
      this.activate('shield', save, 4 + startBonusLvl * 2);
    }
  }

  public spawnRandomPickup(z: number, safeLane: number): void {
    const def = POWER_UPS[Math.floor(Math.random() * POWER_UPS.length)];
    const x = LANE_POSITIONS[safeLane];
    const y = 1.25;

    const container = new THREE.Group();
    container.position.set(x, y, z);

    const coreMat = new THREE.MeshStandardMaterial({
      color: def.colorNum,
      emissive: def.colorNum,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.78,
    });

    let coreGeo: THREE.BufferGeometry;
    switch (def.type) {
      case 'magnet':
        coreGeo = new THREE.TorusGeometry(0.32, 0.11, 10, 18, Math.PI * 1.35);
        break;
      case 'shield':
        coreGeo = new THREE.OctahedronGeometry(0.42, 0);
        break;
      case 'speed_boost':
        coreGeo = new THREE.ConeGeometry(0.32, 0.72, 6);
        break;
      case 'hover_glider':
        coreGeo = new THREE.BoxGeometry(0.85, 0.12, 0.45);
        break;
      case 'treasure_bonus':
        coreGeo = new THREE.BoxGeometry(0.58, 0.46, 0.46);
        break;
      default:
        coreGeo = new THREE.IcosahedronGeometry(0.38, 0);
        break;
    }

    const core = new THREE.Mesh(coreGeo, coreMat);
    core.castShadow = true;
    container.add(core);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({
        color: def.colorNum,
        transparent: true,
        opacity: 0.78,
      })
    );
    container.add(ring);

    // Floating brass pedestal accent below
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0xd9a738, roughness: 0.3, metalness: 0.85 })
    );
    plinth.position.y = -0.58;
    container.add(plinth);

    this.group.add(container);
    this.worldPickups.push({
      type: def.type,
      group: container,
      core,
      ring,
      x,
      y,
      z,
      active: true,
    });
  }

  public computeDuration(type: PowerUpType, save: SaveData): number {
    const def = getPowerUpByType(type);
    if (def.baseDuration <= 0) return 0;
    let bonus = 0;
    if (type === 'magnet') bonus = (save.upgrades.magnet_duration || 1) * 2.5;
    else if (type === 'shield') {
      bonus = (save.upgrades.shield_duration || 1) * 3.0 + (save.selectedCharacter === 'temple_guardian' ? 2 : 0);
    } else if (type === 'speed_boost') bonus = (save.upgrades.speed_duration || 1) * 1.2;
    else if (type === 'hover_glider') bonus = (save.upgrades.glider_duration || 1) * 1.8;
    else bonus = (save.upgrades.powerup_duration || 1) * 2.0;
    return def.baseDuration + bonus;
  }

  public activate(type: PowerUpType, save: SaveData, overrideDuration?: number): {
    instantCoins: number;
    instantScore: number;
  } {
    if (type === 'treasure_bonus') {
      return { instantCoins: 75, instantScore: 500 };
    }
    const dur = overrideDuration ?? this.computeDuration(type, save);
    this.activeMap.set(type, { remaining: dur, duration: dur });
    return { instantCoins: 0, instantScore: 0 };
  }

  public triggerEquippedPowerUp(save: SaveData): boolean {
    if (this.equippedCooldown > 0) return false;
    this.activate(save.equippedPowerUp, save);
    this.equippedCooldown = this.equippedCooldownMax;
    return true;
  }

  public has(type: PowerUpType): boolean {
    const entry = this.activeMap.get(type);
    return !!entry && entry.remaining > 0;
  }

  public consumeShield(): boolean {
    if (this.has('shield')) {
      this.activeMap.delete('shield');
      return true;
    }
    return false;
  }

  public getActiveStates(): ActivePowerUpState[] {
    const list: ActivePowerUpState[] = [];
    this.activeMap.forEach((v, k) => {
      if (v.remaining > 0) {
        list.push({ type: k, remaining: v.remaining, duration: v.duration });
      }
    });
    return list;
  }

  public getEquippedCooldown(): { remaining: number; ready: boolean } {
    return {
      remaining: Math.max(0, this.equippedCooldown),
      ready: this.equippedCooldown <= 0,
    };
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    save: SaveData,
    onCollect: (type: PowerUpType, x: number, y: number, z: number, instantCoins: number, instantScore: number) => void
  ): void {
    this.animTime += dt;
    if (this.equippedCooldown > 0) {
      this.equippedCooldown = Math.max(0, this.equippedCooldown - dt);
    }

    // Tick active timers
    for (const [key, val] of this.activeMap.entries()) {
      val.remaining -= dt;
      if (val.remaining <= 0) {
        this.activeMap.delete(key);
      }
    }

    // Animate & collide world pickups
    for (let i = this.worldPickups.length - 1; i >= 0; i--) {
      const p = this.worldPickups[i];
      if (!p.active) continue;

      if (p.z > playerZ + 12) {
        this.group.remove(p.group);
        this.disposePickup(p);
        this.worldPickups.splice(i, 1);
        continue;
      }

      p.core.rotation.y += dt * 2.4;
      p.core.rotation.x = Math.sin(this.animTime * 2.5 + i) * 0.28;
      p.ring.rotation.x = this.animTime * 2.0 + i;
      p.ring.rotation.y = this.animTime * 1.4;
      p.group.position.y = p.y + Math.sin(this.animTime * 3.5 + i) * 0.2;

      const dx = playerX - p.x;
      const dy = playerY + 1.0 - p.group.position.y;
      const dz = playerZ - p.z;
      if (dx * dx + dy * dy + dz * dz < 1.55 * 1.55) {
        const res = this.activate(p.type, save);
        onCollect(p.type, p.x, p.group.position.y, p.z, res.instantCoins, res.instantScore);
        this.group.remove(p.group);
        this.disposePickup(p);
        this.worldPickups.splice(i, 1);
      }
    }
  }

  private disposePickup(p: WorldPowerUp): void {
    p.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
    });
  }

  public dispose(): void {
    for (const p of this.worldPickups) {
      this.group.remove(p.group);
      this.disposePickup(p);
    }
    this.worldPickups.length = 0;
  }
}
