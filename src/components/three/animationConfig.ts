/**
 * Central Animation Control File for Beyond Words
 * Edit any timing, speed, count, color, or motion intensity here in one place.
 */
export const ANIMATION_CONFIG = {
  // 1. Overall Sequence & Timing (seconds)
  timeline: {
    hnyAppearDuration: 1.5,
    hnyFormDelay: 0.35,
    hnyFormDuration: 3.1,
    hnyHoldDuration: 2.0,

    hnyDissolveDuration: 2.0,
    sunsetTransitionDuration: 2.8,
    sunsetTargetProgress: 0.52,

    sorryAppearDuration: 1.8,
    sorryTextFormDuration: 2.4,
    sorryTextHoldDuration: 1.25,
    sorryTextDisperseDuration: 1.75,
    twilightTransitionDuration: 3.4,

    sorryPandaFormDuration: 2.8,
    sorryPandaHoldDuration: 1.0,
    sorryTintDuration: 1.35,
    pandaRevealDuration: 2.35,
    sorryAbsorbDuration: 2.1,
    pandaFinalHoldDuration: 1.9,

    questionsFramingDuration: 1.15,
    finaleFramingDuration: 1.8,
  },

  // Camera zoom & gentle floating
  camera: {
    introDistance: 7.6,
    pandaDistance: 5.2,
    finaleDistance: 4.9,
    breatheAmpZ: 0.08,
    breatheAmpY: 0.05,
    breatheAmpX: 0.14,
    lerpSpeed: 0.04,
  },

  // 2. Floating "HAPPY NEW YEAR" & "SORRY" Words
  words: {
    hnyCount: 2600,
    sorryCount: 3400,
    hnyMinScale: 0.62,
    hnyScaleRange: 0.92,
    sorryMinScale: 0.58,
    sorryScaleRange: 0.72,
  },

  // 3. Sakura Garden, Falling Petals & Sky Shift
  sakura: {
    blossomCount: 2200,
    petalCount: 48,
    petalBaseSpeedY: 0.22,
    petalSpeedRangeY: 0.24,
    petalSwayAmp: 0.35,
    petalScale: 0.85,
    skyHnyHex: "#90D5FF",
    skySunsetHex: "#F6B5A8",
    skyTwilightHex: "#BDB0E6",
  },

  // 4. 3D Red Panda Expressions & Motion
  panda: {
    gazeFollowSpeed: 2.8,
    breathingSpeed: 1.75,
    breathingIntensity: 0.024,
    sadHeadTiltZ: -0.14,
    happyHeadTiltZ: 0.06,
    sadHeadPitchX: 0.11,
    happyHeadPitchX: -0.02,
    blinkDuration: 0.19,
    blinkMinInterval: 2.6,
    blinkIntervalRange: 2.6,
    doubleBlinkChance: 0.25,
    sadTailSwaySpeed: 1.1,
    happyTailSwaySpeed: 2.2,
    sadTailSwayAmp: 0.08,
    happyTailSwayAmp: 0.18,
  },

  // 5. Final Surprise Sparkles
  sparkles: {
    count: 220,
    baseSpeed: 0.25,
    speedRange: 0.6,
    baseSize: 0.14,
    finaleSize: 0.24,
  },
} as const;
