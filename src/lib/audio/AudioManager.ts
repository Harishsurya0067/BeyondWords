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
const MIN_MUSIC_VOLUME = 0.4;
const FINALE_STAGE_GAIN = 1.0;

export interface AudioSnapshot extends AudioPreferences {
  unlocked: boolean;
  currentStage: MusicStage | null;
  currentTrackLabel: string;
}

type Listener = (snapshot: AudioSnapshot) => void;

interface ActiveMusicTrack {
  audio: HTMLAudioElement;
  mediaSource: MediaElementAudioSourceNode;
  gainNode: GainNode;
  src: string;
}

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

  private activeTrack: ActiveMusicTrack | null = null;
  private currentStage: MusicStage | null = null;
  private desiredStage: MusicStage | null = null;
  private musicTransitionToken = 0;

  private lastSfxTime = new Map<SfxId, number>();
  private activeSfxVoices = new Map<SfxId, AudioBufferSourceNode>();
  private pendingInitialSfx: SfxId | null = null;

  private unlocked = false;
  private prefs: AudioPreferences = { ...DEFAULT_AUDIO_PREFS };
  private customMusicMap: MusicStageMap = {};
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
          muted: false,
          musicPaused: false,
          musicVolume:
            typeof parsed.musicVolume === "number"
              ? Math.min(1, Math.max(MIN_MUSIC_VOLUME, parsed.musicVolume))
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
      !this.activeTrack ||
      this.activeTrack.audio.paused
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
          await this.setMusicStage(this.desiredStage, true);
        }
        if (this.pendingInitialSfx) {
          const sfx = this.pendingInitialSfx;
          this.pendingInitialSfx = null;
          void this.playSfx(sfx);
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
      if (nextSrc !== this.activeTrack?.src) {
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

  private getStageTargetGain(stage: MusicStage): number {
    return stage === "final_surprise" ? FINALE_STAGE_GAIN : 1.0;
  }

  public async setMusicStage(stage: MusicStage, forceSwitch = false): Promise<void> {
    this.desiredStage = stage;
    const targetSrc = this.getStageSrc(stage);
    const targetStageGain = this.getStageTargetGain(stage);

    if (!this.unlocked) {
      this.currentStage = stage;
      this.emit();
      return;
    }

    const ctx = this.initContext();
    if (!ctx || !this.musicBus) return;

    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        // Ignore resume errors
      }
    }

    // If the exact same audio URL is already active, keep it playing seamlessly and adjust stage gain (e.g. 45% decrease on final_surprise)
    if (this.activeTrack && this.activeTrack.src === targetSrc) {
      if (!forceSwitch && this.currentStage === stage && !this.activeTrack.audio.paused) {
        return;
      }
      const now = ctx.currentTime;
      this.activeTrack.gainNode.gain.cancelScheduledValues(now);
      this.activeTrack.gainNode.gain.setValueAtTime(this.activeTrack.gainNode.gain.value, now);
      this.activeTrack.gainNode.gain.linearRampToValueAtTime(
        targetStageGain,
        now + CROSSFADE_SECONDS
      );
      if (this.activeTrack.audio.paused && !this.prefs.musicPaused) {
        void this.activeTrack.audio.play().catch(() => {});
      }
      this.currentStage = stage;
      this.emit();
      return;
    }

    const token = ++this.musicTransitionToken;
    const track = MUSIC_TRACKS[stage];

    const audio = new Audio(targetSrc);
    audio.crossOrigin = "anonymous";
    audio.loop = track.loop;
    audio.preload = "auto";

    const mediaSource = ctx.createMediaElementSource(audio);
    const newGain = ctx.createGain();
    const now = ctx.currentTime;
    newGain.gain.setValueAtTime(0.0001, now);

    mediaSource.connect(newGain);
    newGain.connect(this.musicBus);

    try {
      await audio.play();
    } catch {
      try {
        mediaSource.disconnect();
        newGain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      return;
    }

    // Abort if a newer different-track transition superseded this one while starting
    if (token !== this.musicTransitionToken) {
      try {
        audio.pause();
        audio.src = "";
        mediaSource.disconnect();
        newGain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      return;
    }

    // Crossfade out previous active track
    if (this.activeTrack) {
      const oldTrack = this.activeTrack;
      const fadeNow = ctx.currentTime;
      oldTrack.gainNode.gain.cancelScheduledValues(fadeNow);
      oldTrack.gainNode.gain.setValueAtTime(oldTrack.gainNode.gain.value, fadeNow);
      oldTrack.gainNode.gain.linearRampToValueAtTime(0.0001, fadeNow + CROSSFADE_SECONDS);
      window.setTimeout(() => {
        try {
          oldTrack.audio.pause();
          oldTrack.audio.src = "";
          oldTrack.mediaSource.disconnect();
          oldTrack.gainNode.disconnect();
        } catch {
          // Ignore already stopped nodes
        }
      }, CROSSFADE_SECONDS * 1000 + 120);
    }

    const fadeInNow = ctx.currentTime;
    newGain.gain.cancelScheduledValues(fadeInNow);
    newGain.gain.setValueAtTime(0.0001, fadeInNow);
    newGain.gain.linearRampToValueAtTime(targetStageGain, fadeInNow + CROSSFADE_SECONDS);

    this.activeTrack = {
      audio,
      mediaSource,
      gainNode: newGain,
      src: targetSrc,
    };
    this.currentStage = stage;
    this.emit();
  }

  public async playSfx(id: SfxId): Promise<void> {
    this.ensurePrefsLoaded();
    if (this.prefs.muted || this.prefs.sfxVolume <= 0.001) return;
    if (!this.unlocked) {
      // Queue opening non-cursor SFX so it plays immediately as audio unlocks at start
      if (!SFX_CONFIG[id]?.isCursorSfx && !this.pendingInitialSfx) {
        this.pendingInitialSfx = id;
      }
      return;
    }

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
    if (this.activeTrack) {
      if (this.prefs.musicPaused) {
        this.activeTrack.audio.pause();
      } else {
        void this.activeTrack.audio.play().catch(() => {});
      }
    }
    this.applyBusGains();
    this.savePrefs();
    this.emit();
  }

  public setMusicVolume(v: number): void {
    this.ensurePrefsLoaded();
    this.prefs.musicVolume = Math.min(1, Math.max(MIN_MUSIC_VOLUME, v));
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
    if (this.activeTrack) {
      try {
        this.activeTrack.audio.pause();
        this.activeTrack.audio.src = "";
        this.activeTrack.mediaSource.disconnect();
        this.activeTrack.gainNode.disconnect();
      } catch {
        // Ignore
      }
      this.activeTrack = null;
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
