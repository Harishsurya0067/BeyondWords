export type MusicStage =
  | "intro_ambient"
  | "new_year_formation"
  | "sorry_animation"
  | "panda_transformation"
  | "panda_appearance"
  | "questions"
  | "questions_after_23"
  | "final_surprise";

export type SfxId =
  | "floating_words"
  | "word_formation"
  | "new_year_chime"
  | "sorry_transition"
  | "transformation"
  | "panda_appearance"
  | "panda_blink"
  | "panda_emote"
  | "button_yes"
  | "button_no"
  | "button_hover"
  | "cursor_hover"
  | "cursor_whoosh"
  | "placard_chime"
  | "textarea_focus"
  | "question_transition"
  | "final_effect";

export interface MusicTrackConfig {
  id: MusicStage;
  label: string;
  src: string;
  loop: boolean;
}

export type MusicStageMap = Partial<Record<MusicStage, string>>;

export const MUSIC_STAGE_ORDER: Array<{ id: MusicStage; title: string; description: string }> = [
  { id: "intro_ambient", title: "HAPPY NEW YEAR Introduction", description: "Opening floating words" },
  { id: "new_year_formation", title: "HAPPY NEW YEAR Formation", description: "Words assembling in center" },
  { id: "sorry_animation", title: "SORRY Animation", description: "Swirling SORRY words" },
  { id: "panda_transformation", title: "Red Panda Transformation", description: "Words morphing into fur" },
  { id: "panda_appearance", title: "Red Panda Appearance", description: "Red panda holding SORRY sign" },
  { id: "questions", title: "Question Interface (Questions #1–23)", description: "While she answers questions 1 to 23" },
  { id: "questions_after_23", title: "Question Interface (After #23)", description: "Plays automatically from question #24 onwards" },
  { id: "final_surprise", title: "Final Surprise", description: "Closing message & celebration" },
];

export interface SfxConfig {
  src: string;
  volume: number;
  cooldownMs: number;
  isCursorSfx?: boolean;
}

export const MUSIC_TRACKS: Record<MusicStage, MusicTrackConfig> = {
  intro_ambient: {
    id: "intro_ambient",
    label: "Dreamy New Year Ambient",
    src: "/audio/music/intro-ambient.wav",
    loop: true,
  },
  new_year_formation: {
    id: "new_year_formation",
    label: "New Year Cinematic",
    src: "/audio/music/new-year.wav",
    loop: true,
  },
  sorry_animation: {
    id: "sorry_animation",
    label: "Emotional Piano",
    src: "/audio/music/sorry-piano.wav",
    loop: true,
  },
  panda_transformation: {
    id: "panda_transformation",
    label: "Transformation Score",
    src: "/audio/music/red-panda-transform.wav",
    loop: true,
  },
  panda_appearance: {
    id: "panda_appearance",
    label: "Heartfelt Panda Piano",
    src: "/audio/music/red-panda.wav",
    loop: true,
  },
  questions: {
    id: "questions",
    label: "Calm Emotional Piano",
    src: "/audio/music/questions.wav",
    loop: true,
  },
  questions_after_23: {
    id: "questions_after_23",
    label: "Deep Heartfelt Piano",
    src: "/audio/music/questions.wav",
    loop: true,
  },
  final_surprise: {
    id: "final_surprise",
    label: "Final Surprise Soundtrack",
    src: "/audio/music/final-surprise.wav",
    loop: true,
  },
};

export const SFX_CONFIG: Record<SfxId, SfxConfig> = {
  floating_words: {
    src: "/audio/sfx/floating-words.wav",
    volume: 0.42,
    cooldownMs: 1600,
  },
  word_formation: {
    src: "/audio/sfx/word-formation.wav",
    volume: 0.55,
    cooldownMs: 1200,
  },
  new_year_chime: {
    src: "/audio/sfx/new-year-chime.wav",
    volume: 0.62,
    cooldownMs: 1500,
  },
  sorry_transition: {
    src: "/audio/sfx/sorry-transition.wav",
    volume: 0.55,
    cooldownMs: 1500,
  },
  transformation: {
    src: "/audio/sfx/transformation.wav",
    volume: 0.65,
    cooldownMs: 2000,
  },
  panda_appearance: {
    src: "/audio/sfx/panda-appearance.wav",
    volume: 0.62,
    cooldownMs: 1500,
  },
  panda_blink: {
    src: "/audio/sfx/panda-blink.wav",
    volume: 0.25,
    cooldownMs: 3500,
  },
  panda_emote: {
    src: "/audio/sfx/panda-emote.wav",
    volume: 0.36,
    cooldownMs: 2200,
  },
  button_yes: {
    src: "/audio/sfx/button-yes.wav",
    volume: 0.72,
    cooldownMs: 220,
  },
  button_no: {
    src: "/audio/sfx/button-no.wav",
    volume: 0.56,
    cooldownMs: 260,
    isCursorSfx: true,
  },
  button_hover: {
    src: "/audio/sfx/button-hover.wav",
    volume: 0.45,
    cooldownMs: 140,
    isCursorSfx: true,
  },
  cursor_hover: {
    src: "/audio/sfx/cursor-hover.wav",
    volume: 0.42,
    cooldownMs: 320,
    isCursorSfx: true,
  },
  cursor_whoosh: {
    src: "/audio/sfx/cursor-whoosh.wav",
    volume: 0.52,
    cooldownMs: 280,
    isCursorSfx: true,
  },
  placard_chime: {
    src: "/audio/sfx/placard-chime.wav",
    volume: 0.48,
    cooldownMs: 420,
    isCursorSfx: true,
  },
  textarea_focus: {
    src: "/audio/sfx/textarea-focus.wav",
    volume: 0.35,
    cooldownMs: 400,
    isCursorSfx: true,
  },
  question_transition: {
    src: "/audio/sfx/question-transition.wav",
    volume: 0.52,
    cooldownMs: 400,
  },
  final_effect: {
    src: "/audio/sfx/final-effect.wav",
    volume: 0.75,
    cooldownMs: 2000,
  },
};

export interface AudioPreferences {
  muted: boolean;
  musicPaused: boolean;
  musicVolume: number;
  sfxVolume: number;
  cursorSfxEnabled: boolean;
}

export const DEFAULT_AUDIO_PREFS: AudioPreferences = {
  muted: false,
  musicPaused: false,
  musicVolume: 0.48,
  sfxVolume: 0.62,
  cursorSfxEnabled: true,
};
