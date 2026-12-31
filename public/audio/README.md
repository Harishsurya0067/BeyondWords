# Cinematic Audio Assets

All background music tracks (`music/*.wav`) and sound effects (`sfx/*.wav`) are pre-generated, seamless-looping stereo audio files ready for immediate playback with zero 404 errors.

To replace any track or sound effect with your own custom `.mp3` or `.wav`:
1. Drop your file into `public/audio/music/` or `public/audio/sfx/`.
2. Update the `src` path in `src/lib/audio/audioConfig.ts` if the filename/extension changed.
