import { getBiomeById } from '../data/gameData';
import { BiomeId, GameSettings } from '../types/game';

/**
 * 100% Procedural Web Audio API synthesizer for biome-adaptive temple adventure music
 * and weight-scaled gameplay SFX. Zero external audio dependencies, never fails or throws.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private stepIndex = 0;
  private currentBiome: BiomeId = 'jungle_temple';
  private isMusicPlaying = false;
  private coinCombo = 0;
  private lastCoinTime = 0;

  private musicVolume = 0.45;
  private sfxVolume = 0.72;
  private musicEnabled = true;
  private sfxEnabled = true;
  private externalMusicActive = false;

  public setExternalMusicActive(active: boolean): void {
    this.externalMusicActive = active;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        !this.externalMusicActive && this.musicEnabled ? this.musicVolume * 0.35 : 0,
        this.ctx.currentTime,
        0.06
      );
    }
  }

  public applySettings(settings: GameSettings): void {
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
    this.musicEnabled = settings.musicEnabled;
    this.sfxEnabled = settings.sfxEnabled;

    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        !this.externalMusicActive && this.musicEnabled ? this.musicVolume * 0.35 : 0,
        this.ctx.currentTime,
        0.06
      );
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(
        this.sfxEnabled ? this.sfxVolume * 0.65 : 0,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.gain.value =
          !this.externalMusicActive && this.musicEnabled ? this.musicVolume * 0.35 : 0;
        this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume * 0.65 : 0;
        this.musicGain.connect(this.ctx.destination);
        this.sfxGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // Audio unavailable in restricted sandbox
    }
  }

  public setBiome(biome: BiomeId): void {
    if (this.currentBiome === biome) return;
    this.currentBiome = biome;
    if (this.isMusicPlaying) {
      this.stopMusic();
      this.startMusic(biome);
    }
  }

  public startMusic(biome?: BiomeId): void {
    if (biome) this.currentBiome = biome;
    this.unlock();
    if (!this.ctx || !this.musicGain) return;
    if (this.isMusicPlaying) return;
    this.isMusicPlaying = true;
    this.stepIndex = 0;

    const biomeDef = getBiomeById(this.currentBiome);
    const stepMs = Math.round((60 / biomeDef.musicTempo / 2) * 1000);

    const playStep = () => {
      if (
        !this.isMusicPlaying ||
        !this.ctx ||
        !this.musicGain ||
        !this.musicEnabled ||
        this.externalMusicActive
      ) {
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const step = this.stepIndex % 16;
      const notes = biomeDef.ambientNoteFreqs;

      // Tribal hand drum / djembe rhythm
      if (step === 0 || step === 6 || step === 8 || step === 14) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const baseFreq = step === 0 || step === 8 ? 92 : 138;
        osc.frequency.setValueAtTime(baseFreq * 1.45, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.14);
        gain.gain.setValueAtTime(step === 0 ? 0.42 : 0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.18);
      }

      // Shaker pulse
      if (step % 2 === 1) {
        this.playNoiseHit(this.musicGain, 0.045, 3600, 0.055);
      }

      // Marimba / wooden temple melody
      if (step === 0 || step === 3 || step === 5 || step === 8 || step === 10 || step === 12 || step === 15) {
        const noteIdx = (step * 3 + Math.floor(this.stepIndex / 16)) % notes.length;
        const freq = notes[noteIdx];
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.3);
      }

      // Deep temple drone on downbeats
      if (step === 0) {
        const drone = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        drone.type = 'triangle';
        drone.frequency.setValueAtTime(notes[0] * 0.5, now);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.002, now + 0.9);
        drone.connect(gain);
        gain.connect(this.musicGain);
        drone.start(now);
        drone.stop(now + 0.92);
      }

      this.stepIndex += 1;
    };

    this.musicTimer = window.setInterval(playStep, stepMs);
  }

  public stopMusic(): void {
    this.isMusicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playNoiseHit(dest: GainNode, duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx) return;
    const bufferSize = Math.max(256, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.25,
    delay = 0
  ): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playFootstep(onWater = false): void {
    if (!this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    if (onWater) {
      this.playNoiseHit(this.sfxGain, 0.08, 1200, 0.14);
    } else {
      this.playNoiseHit(this.sfxGain, 0.045, 420 + Math.random() * 140, 0.09);
    }
  }

  public playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinTime < 420) {
      this.coinCombo = Math.min(10, this.coinCombo + 1);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinTime = now;
    const pitch = 780 + this.coinCombo * 48;
    this.tone(pitch, pitch * 1.32, 0.11, 'sine', 0.2);
    this.tone(pitch * 1.5, pitch * 1.5, 0.09, 'triangle', 0.12, 0.04);
  }

  public playJump(isDouble = false): void {
    this.tone(isDouble ? 340 : 210, isDouble ? 680 : 480, 0.16, 'triangle', 0.24);
  }

  public playSlide(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    this.playNoiseHit(this.sfxGain, 0.22, 750, 0.2);
    this.tone(240, 110, 0.18, 'sine', 0.14);
  }

  public playLaneSwitch(): void {
    this.tone(280, 380, 0.06, 'sine', 0.11);
  }

  public playPowerUp(): void {
    this.tone(440, 554.37, 0.12, 'triangle', 0.24, 0);
    this.tone(554.37, 659.25, 0.14, 'triangle', 0.24, 0.08);
    this.tone(659.25, 880, 0.22, 'sine', 0.26, 0.16);
  }

  public playShieldBreak(): void {
    this.tone(520, 140, 0.28, 'sawtooth', 0.24);
    this.tone(880, 320, 0.2, 'triangle', 0.18, 0.04);
  }

  public playCollision(impactType: 'heavy' | 'trip' | 'void' = 'heavy'): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (impactType === 'trip') {
      this.tone(195, 58, 0.22, 'sawtooth', 0.26);
      this.tone(110, 42, 0.26, 'triangle', 0.28, 0.03);
      if (this.ctx && this.sfxGain && this.ctx.state === 'running') {
        this.playNoiseHit(this.sfxGain, 0.16, 620, 0.26);
      }
      return;
    }
    if (impactType === 'void') {
      this.tone(360, 82, 0.48, 'sine', 0.26);
      return;
    }
    // Heavy obstacle body smash + stone crunch
    this.tone(145, 34, 0.34, 'sawtooth', 0.34);
    this.tone(92, 30, 0.38, 'triangle', 0.38);
    this.tone(420, 115, 0.11, 'triangle', 0.18);
    if (this.ctx && this.sfxGain && this.ctx.state === 'running') {
      this.playNoiseHit(this.sfxGain, 0.28, 340, 0.36);
    }
  }

  public playGroundThud(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    this.tone(96, 30, 0.24, 'triangle', 0.34);
    this.tone(62, 26, 0.22, 'sine', 0.3);
    if (this.ctx && this.sfxGain && this.ctx.state === 'running') {
      this.playNoiseHit(this.sfxGain, 0.18, 250, 0.24);
    }
  }

  public playFunnyHindiDeathVoice(): void {
    if (!this.sfxEnabled) return;
    this.unlock();

    let usedHindiTts = false;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
        const synth = window.speechSynthesis;
        const voices = synth.getVoices ? synth.getVoices() : [];
        const hindiVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('hi'));

        if (hindiVoice) {
          synth.cancel();
          const lines = [
            'अरे बाप रे! मेरी कमर टूट गई!',
            'अरे मम्मी रे! पत्थर आ गया!',
            'हे भगवान, उठा ले रे बाबा!',
            'ओ तेरी की! गई भैंस पानी में!',
            'अरे यार, रास्ता तो देख लेता!',
          ];
          const chosen = lines[Math.floor(Math.random() * lines.length)];
          const utter = new SpeechSynthesisUtterance(chosen);
          utter.voice = hindiVoice;
          utter.lang = hindiVoice.lang || 'hi-IN';
          utter.pitch = 1.14;
          utter.rate = 1.06;
          utter.volume = Math.min(1, Math.max(0.25, this.sfxVolume));
          synth.speak(utter);
          usedHindiTts = true;
        }
      }
    } catch {
      usedHindiTts = false;
    }

    // Guaranteed offline funny cartoon/vocal reaction (full formant "Arey-yaar-ooof!" when no hi-IN TTS voice exists,
    // or a quick comic stumble accent right on impact when Hindi TTS speaks)
    if (usedHindiTts) {
      this.playFormantSyllable(330, 440, 270, 0.12, 740, 1280, 0.14, 0.06);
    } else {
      // Multi-syllable funny expressive "Aa-rey... baa-p rey... ooof!" vocal gag
      this.playFormantSyllable(320, 470, 390, 0.15, 760, 1220, 0.24, 0.08);
      this.playFormantSyllable(390, 520, 310, 0.22, 680, 1480, 0.26, 0.24);
      this.playFormantSyllable(260, 285, 145, 0.28, 540, 1020, 0.28, 0.5);
      // Tiny comedic spring/boing wobble on ground flop
      this.tone(185, 310, 0.12, 'triangle', 0.14, 0.78);
      this.tone(240, 120, 0.18, 'sine', 0.16, 0.88);
    }
  }

  private playFormantSyllable(
    fStart: number,
    fPeak: number,
    fEnd: number,
    duration: number,
    formant1: number,
    formant2: number,
    volume: number,
    delay: number
  ): void {
    if (!this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.linearRampToValueAtTime(fPeak, now + duration * 0.35);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), now + duration);

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(formant1, now);
    f1.Q.value = 4.5;

    const f2 = this.ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(formant2, now);
    f2.Q.value = 5.5;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.025);
    env.gain.setValueAtTime(volume * 0.85, now + duration * 0.65);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public stopDeathVoice(): void {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore if SpeechSynthesis unavailable
    }
  }

  public playGameOver(): void {
    this.tone(293.66, 261.63, 0.28, 'triangle', 0.25, 0);
    this.tone(246.94, 220, 0.32, 'triangle', 0.25, 0.22);
    this.tone(196, 146.83, 0.55, 'sawtooth', 0.22, 0.46);
  }

  public playClick(): void {
    this.tone(520, 620, 0.045, 'triangle', 0.13);
  }

  public playFanfare(): void {
    this.tone(523.25, 523.25, 0.12, 'triangle', 0.22, 0);
    this.tone(659.25, 659.25, 0.12, 'triangle', 0.22, 0.1);
    this.tone(783.99, 783.99, 0.14, 'triangle', 0.24, 0.2);
    this.tone(1046.5, 1046.5, 0.32, 'sine', 0.26, 0.32);
  }

  public dispose(): void {
    this.stopMusic();
    this.stopDeathVoice();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
