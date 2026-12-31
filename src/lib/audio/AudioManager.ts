"use client";

import {
  DEFAULT_AUDIO_PREFS,
  MUSIC_TRACKS,
  SFX_CONFIG,
  type AudioPreferences,
  type MusicStage,
  type MusicStageMap,
  type SfxId,
} from "./audioConfig";

const STORAGE_KEY = "apology_audio_prefs_v1";
const CROSSFADE_SECONDS = 1.65;

export interface AudioSnapshot extends AudioPreferences {
  unlocked: boolean;
  currentStage: MusicStage | null;
  currentTrackLabel: string;
}

type Listener = (snapshot: AudioSnapshot) => void;

class AudioManagerImpl {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicAnalyser: AnalyserNode | null = null;
  private sfxBus: GainNode | null = null;
  private bassAvg = 0;

  private bufferCache = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();
  private missingPaths = new Set<string>();

  private activeMusicSource: AudioBufferSourceNode | null = null;
  private activeMusicGain: GainNode | null = null;
  private currentStage: MusicStage | null = null;
  private desiredStage: MusicStage | null = null;
  private musicTransitionToken = 0;

  private lastSfxTime = new Map<SfxId, number>();
  private activeSfxVoices = new Map<SfxId, AudioBufferSourceNode>();

  private unlocked = false;
  private prefs: AudioPreferences = { ...DEFAULT_AUDIO_PREFS };
  private customMusicMap: MusicStageMap = {};
  private activeMusicSrc: string | null = null;
  private listeners = new Set<Listener>();
  private prefsLoaded = false;

  private ensurePrefsLoaded() {
    if (this.prefsLoaded || typeof window === "undefined") return;
    this.prefsLoaded = true;
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioPreferences>;
        this.prefs = {
          muted: Boolean(parsed.muted),
          musicPaused: Boolean(parsed.musicPaused),
          musicVolume:
            typeof parsed.musicVolume === "number"
              ? Math.min(1, Math.max(0, parsed.musicVolume))
              : DEFAULT_AUDIO_PREFS.musicVolume,
          sfxVolume:
            typeof parsed.sfxVolume === "number"
              ? Math.min(1, Math.max(0, parsed.sfxVolume))
              : DEFAULT_AUDIO_PREFS.sfxVolume,
          cursorSfxEnabled:
            typeof parsed.cursorSfxEnabled === "boolean"
              ? parsed.cursorSfxEnabled
              : DEFAULT_AUDIO_PREFS.cursorSfxEnabled,
        };
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private savePrefs() {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {
      // Ignore storage quota errors
    }
  }

  private initContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    this.ensurePrefsLoaded();
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.musicAnalyser = this.ctx.createAnalyser();
      this.musicAnalyser.fftSize = 256;
      this.musicAnalyser.smoothingTimeConstant = 0.78;
      this.sfxBus = this.ctx.createGain();

      this.musicBus.connect(this.musicAnalyser);
      this.musicAnalyser.connect(this.masterGain);
      this.sfxBus.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyBusGains();
    }
    return this.ctx;
  }

  private applyBusGains() {
    if (!this.ctx || !this.masterGain || !this.musicBus || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.prefs.muted ? 0 : 1;
    const musicTarget = this.prefs.musicPaused ? 0 : this.prefs.musicVolume;
    const sfxTarget = this.prefs.sfxVolume;

    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
    this.musicBus.gain.setTargetAtTime(musicTarget, now, 0.08);
    this.sfxBus.gain.setTargetAtTime(sfxTarget, now, 0.04);
  }

  public getMusicAnalyser(): AnalyserNode | null {
    return this.musicAnalyser;
  }

  public getBeatMetrics(freqData: Uint8Array<ArrayBuffer>, timeData: Uint8Array<ArrayBuffer>): {
    bass: number;
    mid: number;
    beat: number;
    active: boolean;
  } {
    if (
      !this.musicAnalyser ||
      !this.unlocked ||
      this.prefs.muted ||
      this.prefs.musicPaused ||
      !this.activeMusicSource
    ) {
      this.bassAvg *= 0.9;
      return { bass: 0, mid: 0, beat: 0, active: false };
    }

    this.musicAnalyser.getByteFrequencyData(freqData);
    this.musicAnalyser.getByteTimeDomainData(timeData);

    // Low-end bass bins (approx 0-500 Hz)
    let bassSum = 0;
    const bassBins = Math.min(8, freqData.length);
    for (let i = 0; i < bassBins; i++) {
      bassSum += freqData[i];
    }
    const bass = bassBins > 0 ? bassSum / (bassBins * 255) : 0;

    // Mid-range melodic bins
    let midSum = 0;
    const midStart = bassBins;
    const midEnd = Math.min(36, freqData.length);
    for (let i = midStart; i < midEnd; i++) {
      midSum += freqData[i];
    }
    const mid = midEnd > midStart ? midSum / ((midEnd - midStart) * 255) : 0;

    // Rolling bass average to detect beat transients/punches
    this.bassAvg = this.bassAvg * 0.92 + bass * 0.08;
    const excess = Math.max(0, bass - this.bassAvg * 1.08);
    const beat = Math.min(1, excess * 4.5 + bass * 0.35);

    return { bass, mid, beat, active: true };
  }

  public getSnapshot(): AudioSnapshot {
    this.ensurePrefsLoaded();
    const track = this.currentStage ? MUSIC_TRACKS[this.currentStage] : null;
    return {
      ...this.prefs,
      unlocked: this.unlocked,
      currentStage: this.currentStage,
      currentTrackLabel: track ? track.label : "Waiting to begin",
    };
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  private async loadBuffer(src: string): Promise<AudioBuffer | null> {
    if (this.missingPaths.has(src)) return null;
    const cached = this.bufferCache.get(src);
    if (cached) return cached;

    const existingPromise = this.loadingPromises.get(src);
    if (existingPromise) return existingPromise;

    const ctx = this.initContext();
    if (!ctx) return null;

    const p = fetch(src)
      .then(async (res) => {
        if (!res.ok) {
          this.missingPaths.add(src);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf);
        this.bufferCache.set(src, decoded);
        return decoded;
      })
      .catch(() => {
        this.missingPaths.add(src);
        return null;
      })
      .finally(() => {
        this.loadingPromises.delete(src);
      });

    this.loadingPromises.set(src, p);
    return p;
  }

  public preloadSfx(): void {
    if (typeof window === "undefined") return;
    Object.values(SFX_CONFIG).forEach((cfg) => {
      void this.loadBuffer(cfg.src);
    });
  }

  public async unlock(): Promise<boolean> {
    const ctx = this.initContext();
    if (!ctx) return false;

    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      this.unlocked = ctx.state === "running";
      if (this.unlocked) {
        this.preloadSfx();
        if (this.desiredStage) {
          await this.setMusicStage(this.desiredStage);
        }
      }
      this.emit();
      return this.unlocked;
    } catch {
      return false;
    }
  }

  public setCustomMusicMap(map: MusicStageMap | null | undefined): void {
    if (!map) return;
    this.customMusicMap = { ...map };
    // If a stage is currently playing and its mapped URL changed, crossfade to the new song
    if (this.currentStage && this.unlocked) {
      const nextSrc = this.getStageSrc(this.currentStage);
      if (nextSrc !== this.activeMusicSrc) {
        void this.setMusicStage(this.currentStage, true);
      }
    }
  }

  private getStageSrc(stage: MusicStage): string {
    const custom = this.customMusicMap[stage];
    if (custom && typeof custom === "string" && custom.startsWith("/")) {
      return custom;
    }
    return MUSIC_TRACKS[stage].src;
  }

  public async setMusicStage(stage: MusicStage, forceSwitch = false): Promise<void> {
    this.desiredStage = stage;
    const targetSrc = this.getStageSrc(stage);

    // Never restart if already playing this exact stage & track URL
    if (!forceSwitch && this.currentStage === stage && this.activeMusicSource && this.activeMusicSrc === targetSrc) {
      return;
    }

    if (!this.unlocked) {
      this.currentStage = stage;
      this.emit();
      return;
    }

    const ctx = this.initContext();
    if (!ctx || !this.musicBus) return;

    const token = ++this.musicTransitionToken;
    const track = MUSIC_TRACKS[stage];
    const buffer = await this.loadBuffer(targetSrc);

    // Abort if a newer stage transition started while loading
    if (token !== this.musicTransitionToken || !buffer) return;

    const now = ctx.currentTime;

    // If the exact same audio URL is already playing across two consecutive stages, keep it playing seamlessly!
    if (this.activeMusicSource && this.activeMusicSrc === targetSrc) {
      this.currentStage = stage;
      this.emit();
      return;
    }

    // Crossfade out any currently playing music track cleanly
    if (this.activeMusicGain && this.activeMusicSource) {
      const oldGain = this.activeMusicGain;
      const oldSource = this.activeMusicSource;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + CROSSFADE_SECONDS);
      window.setTimeout(() => {
        try {
          oldSource.stop();
          oldSource.disconnect();
          oldGain.disconnect();
        } catch {
          // Ignore already stopped nodes
        }
      }, CROSSFADE_SECONDS * 1000 + 120);
    }

    // Start new track with smooth fade-in
    const newSource = ctx.createBufferSource();
    newSource.buffer = buffer;
    newSource.loop = track.loop;

    const newGain = ctx.createGain();
    newGain.gain.setValueAtTime(0.0001, now);
    newGain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SECONDS);

    newSource.connect(newGain);
    newGain.connect(this.musicBus);
    newSource.start(now);

    this.activeMusicSource = newSource;
    this.activeMusicGain = newGain;
    this.activeMusicSrc = targetSrc;
    this.currentStage = stage;
    this.emit();
  }

  public async playSfx(id: SfxId): Promise<void> {
    this.ensurePrefsLoaded();
    if (!this.unlocked || this.prefs.muted) return;

    const cfg = SFX_CONFIG[id];
    if (!cfg) return;
    if (cfg.isCursorSfx && !this.prefs.cursorSfxEnabled) return;

    const nowMs = performance.now();
    const lastMs = this.lastSfxTime.get(id) ?? 0;
    if (nowMs - lastMs < cfg.cooldownMs) return;
    this.lastSfxTime.set(id, nowMs);

    const ctx = this.initContext();
    if (!ctx || !this.sfxBus || ctx.state !== "running") return;

    const buffer = await this.loadBuffer(cfg.src);
    if (!buffer) return;

    // Avoid overlapping identical SFX voices
    const prevVoice = this.activeSfxVoices.get(id);
    if (prevVoice) {
      try {
        prevVoice.stop();
        prevVoice.disconnect();
      } catch {
        // Ignore stopped voice
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = cfg.volume;

    src.connect(gain);
    gain.connect(this.sfxBus);
    src.onended = () => {
      if (this.activeSfxVoices.get(id) === src) {
        this.activeSfxVoices.delete(id);
      }
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };

    this.activeSfxVoices.set(id, src);
    src.start(ctx.currentTime);
  }

  public toggleMute(): void {
    this.ensurePrefsLoaded();
    this.prefs.muted = !this.prefs.muted;
    this.applyBusGains();
    this.savePrefs();
    this.emit();
  }

  public toggleMusic(): void {
    this.ensurePrefsLoaded();
    this.prefs.musicPaused = !this.prefs.musicPaused;
    this.applyBusGains();
    this.savePrefs();
    this.emit();
  }

  public setMusicVolume(v: number): void {
    this.ensurePrefsLoaded();
    this.prefs.musicVolume = Math.min(1, Math.max(0, v));
    this.applyBusGains();
    this.savePrefs();
    this.emit();
  }

  public setSfxVolume(v: number): void {
    this.ensurePrefsLoaded();
    this.prefs.sfxVolume = Math.min(1, Math.max(0, v));
    this.applyBusGains();
    this.savePrefs();
    this.emit();
  }

  public toggleCursorSfx(): void {
    this.ensurePrefsLoaded();
    this.prefs.cursorSfxEnabled = !this.prefs.cursorSfxEnabled;
    this.savePrefs();
    this.emit();
  }

  public dispose(): void {
    try {
      this.activeMusicSource?.stop();
    } catch {
      // Ignore
    }
    this.activeSfxVoices.forEach((v) => {
      try {
        v.stop();
      } catch {
        // Ignore
      }
    });
    this.activeSfxVoices.clear();
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}

export const audioManager = new AudioManagerImpl();
