"""
Synthesizes warm, emotional, seamless-looping stereo music tracks and
subtle animation/cursor sound effects into public/audio/{music,sfx}/*.wav.
All files can be freely replaced with custom recordings anytime.
"""
import math
import os
import random
import struct
import wave

SAMPLE_RATE = 22050
TWO_PI = 2.0 * math.pi


def ensure_dirs():
    os.makedirs("public/audio/music", exist_ok=True)
    os.makedirs("public/audio/sfx", exist_ok=True)


def write_wav(path: str, left: list[float], right: list[float], sample_rate: int = SAMPLE_RATE):
    n = min(len(left), len(right))
    peak = 0.0001
    for i in range(n):
        al = abs(left[i])
        ar = abs(right[i])
        if al > peak:
            peak = al
        if ar > peak:
            peak = ar
    scale = min(1.0, 0.88 / peak)

    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray(n * 4)
        for i in range(n):
            lv = max(-32767, min(32767, int(left[i] * scale * 32767)))
            rv = max(-32767, min(32767, int(right[i] * scale * 32767)))
            struct.pack_into("<hh", frames, i * 4, lv, rv)
        wf.writeframes(frames)


def apply_loop_crossfade(left: list[float], right: list[float], fade_sec: float = 1.2):
    fade_n = min(int(fade_sec * SAMPLE_RATE), len(left) // 4)
    if fade_n <= 0:
        return
    for i in range(fade_n):
        t = i / fade_n
        # Equal-power crossfade between tail and head for seamless loop
        g_in = math.sin(t * math.pi * 0.5)
        g_out = math.cos(t * math.pi * 0.5)
        tail_idx = len(left) - fade_n + i
        l_head = left[i] * g_in + left[tail_idx] * g_out
        r_head = right[i] * g_in + right[tail_idx] * g_out
        left[i] = l_head
        right[i] = r_head
    del left[-fade_n:]
    del right[-fade_n:]


def add_reverb(left: list[float], right: list[float], wet: float = 0.28):
    n = len(left)
    out_l = left[:]
    out_r = right[:]
    taps = [(1103, 0.42), (1747, 0.31), (2689, 0.22), (3821, 0.14)]
    for delay, gain in taps:
        for i in range(delay, n):
            out_l[i] += right[i - delay] * gain * wet
            out_r[i] += left[i - delay] * gain * wet
    return out_l, out_r


def add_felt_piano_note(
    left: list[float],
    right: list[float],
    start_sec: float,
    freq: float,
    dur_sec: float,
    amp: float = 0.25,
    pan: float = 0.0,
):
    start_i = int(start_sec * SAMPLE_RATE)
    dur_n = int(dur_sec * SAMPLE_RATE)
    n = len(left)
    gl = amp * math.cos((pan + 1.0) * math.pi * 0.25)
    gr = amp * math.sin((pan + 1.0) * math.pi * 0.25)

    attack_n = max(1, int(0.018 * SAMPLE_RATE))
    for j in range(dur_n):
        idx = start_i + j
        if idx >= n:
            break
        t = j / SAMPLE_RATE
        env = (j / attack_n if j < attack_n else 1.0) * math.exp(-t * 2.1)
        # Warm felt piano overtones (softened upper harmonics)
        s = (
            math.sin(TWO_PI * freq * t) * 0.72
            + math.sin(TWO_PI * freq * 2.0 * t) * 0.21 * math.exp(-t * 3.0)
            + math.sin(TWO_PI * freq * 3.0 * t) * 0.06 * math.exp(-t * 4.5)
        )
        val = s * env
        left[idx] += val * gl
        right[idx] += val * gr


def add_pad_chord(
    left: list[float],
    right: list[float],
    start_sec: float,
    freqs: list[float],
    dur_sec: float,
    amp: float = 0.09,
):
    start_i = int(start_sec * SAMPLE_RATE)
    dur_n = int(dur_sec * SAMPLE_RATE)
    n = len(left)
    attack = 1.1
    release = 1.2
    for j in range(dur_n):
        idx = start_i + j
        if idx >= n:
            break
        t = j / SAMPLE_RATE
        env = 1.0
        if t < attack:
            env = math.sin((t / attack) * math.pi * 0.5)
        elif t > dur_sec - release:
            rem = max(0.0, dur_sec - t)
            env = math.sin((rem / release) * math.pi * 0.5)

        l_sum = 0.0
        r_sum = 0.0
        for k, f in enumerate(freqs):
            detune = 1.0 + (0.0022 if k % 2 == 0 else -0.0022)
            l_sum += math.sin(TWO_PI * f * t) + 0.35 * math.sin(TWO_PI * f * detune * t)
            r_sum += math.sin(TWO_PI * f * detune * t) + 0.35 * math.sin(TWO_PI * f * t)
        val_l = (l_sum / len(freqs)) * env * amp
        val_r = (r_sum / len(freqs)) * env * amp
        left[idx] += val_l
        right[idx] += val_r


def add_bell_note(
    left: list[float],
    right: list[float],
    start_sec: float,
    freq: float,
    dur_sec: float,
    amp: float = 0.14,
    pan: float = 0.0,
):
    start_i = int(start_sec * SAMPLE_RATE)
    dur_n = int(dur_sec * SAMPLE_RATE)
    n = len(left)
    gl = amp * math.cos((pan + 1.0) * math.pi * 0.25)
    gr = amp * math.sin((pan + 1.0) * math.pi * 0.25)
    for j in range(dur_n):
        idx = start_i + j
        if idx >= n:
            break
        t = j / SAMPLE_RATE
        env = min(1.0, t / 0.008) * math.exp(-t * 3.4)
        s = (
            math.sin(TWO_PI * freq * t) * 0.78
            + math.sin(TWO_PI * freq * 2.0 * t) * 0.16 * math.exp(-t * 5.0)
            + math.sin(TWO_PI * freq * 3.01 * t) * 0.06 * math.exp(-t * 7.0)
        )
        left[idx] += s * env * gl
        right[idx] += s * env * gr


def make_music_track(
    path: str,
    total_sec: float,
    chords: list[tuple[float, float, list[float]]],
    melody: list[tuple[float, float, float, float]],
    pad_amp: float = 0.09,
    bell_accent: bool = False,
):
    n = int((total_sec + 1.2) * SAMPLE_RATE)
    left = [0.0] * n
    right = [0.0] * n

    for start_s, dur_s, freqs in chords:
        add_pad_chord(left, right, start_s, freqs, dur_s, amp=pad_amp)

    for idx, (start_s, freq, dur_s, amp) in enumerate(melody):
        pan = math.sin(idx * 0.9) * 0.32
        add_felt_piano_note(left, right, start_s, freq, dur_s, amp=amp, pan=pan)
        if bell_accent and idx % 3 == 0:
            add_bell_note(left, right, start_s + 0.02, freq * 2.0, dur_s * 0.7, amp=amp * 0.22, pan=-pan)

    left, right = add_reverb(left, right, wet=0.32)
    apply_loop_crossfade(left, right, fade_sec=1.2)
    write_wav(path, left, right)


def generate_all_music():
    # Notes (Hz) in warm D major / B minor
    D3, E3, Fs3, G3, A3, B3 = 146.83, 164.81, 185.00, 196.00, 220.00, 246.94
    Cs4, D4, E4, Fs4, G4, A4, B4 = 277.18, 293.66, 329.63, 369.99, 392.00, 440.00, 493.88
    Cs5, D5, E5, Fs5, G5, A5 = 554.37, 587.33, 659.25, 739.99, 783.99, 880.00

    # 1. intro-ambient.wav: Dreamy magical Dmaj9 ambient
    make_music_track(
        "public/audio/music/intro-ambient.wav",
        12.0,
        chords=[
            (0.0, 6.5, [D3, A3, E4, Fs4]),
            (6.0, 7.2, [G3, D4, Fs4, A4]),
        ],
        melody=[
            (0.4, A4, 2.8, 0.14),
            (2.2, E5, 3.0, 0.12),
            (4.6, Fs5, 2.6, 0.13),
            (6.8, D5, 3.0, 0.14),
            (9.2, A4, 3.2, 0.12),
        ],
        pad_amp=0.11,
        bell_accent=True,
    )

    # 2. new-year.wav: Soft uplifting cinematic
    make_music_track(
        "public/audio/music/new-year.wav",
        12.0,
        chords=[
            (0.0, 3.6, [D3, A3, Fs4, A4]),
            (3.0, 3.6, [A3, E4, Cs5]),
            (6.0, 3.6, [B3, Fs4, D5]),
            (9.0, 4.2, [G3, D4, B4]),
        ],
        melody=[
            (0.2, Fs4, 2.0, 0.20),
            (1.6, A4, 2.2, 0.22),
            (3.2, E5, 2.4, 0.22),
            (4.8, Cs5, 2.0, 0.19),
            (6.2, D5, 2.6, 0.23),
            (7.8, Fs5, 2.2, 0.20),
            (9.2, D5, 2.6, 0.22),
            (10.6, B4, 2.2, 0.18),
        ],
        pad_amp=0.12,
        bell_accent=True,
    )

    # 3. sorry-piano.wav: Emotional tender piano
    make_music_track(
        "public/audio/music/sorry-piano.wav",
        14.0,
        chords=[
            (0.0, 4.2, [B3, Fs4, A4]),
            (3.5, 4.2, [G3, D4, B4]),
            (7.0, 4.2, [D3, A3, Fs4]),
            (10.5, 4.7, [A3, E4, Cs5]),
        ],
        melody=[
            (0.3, D5, 2.4, 0.24),
            (1.5, Cs5, 2.2, 0.21),
            (2.6, B4, 2.0, 0.22),
            (3.8, B4, 2.5, 0.23),
            (5.1, A4, 2.2, 0.20),
            (6.2, G4, 2.0, 0.19),
            (7.4, Fs4, 2.8, 0.24),
            (9.0, A4, 2.4, 0.21),
            (10.8, E4, 2.6, 0.22),
            (12.2, Cs5, 2.2, 0.18),
        ],
        pad_amp=0.07,
        bell_accent=False,
    )

    # 4. red-panda-transform.wav: Deep emotional cinematic swell
    make_music_track(
        "public/audio/music/red-panda-transform.wav",
        12.0,
        chords=[
            (0.0, 4.8, [G3, D4, A4, B4]),
            (4.0, 4.8, [B3, Fs4, D5]),
            (8.0, 5.2, [D3, A3, Fs4, E5]),
        ],
        melody=[
            (0.3, B4, 2.8, 0.22),
            (2.2, D5, 2.6, 0.24),
            (4.3, Fs5, 2.8, 0.23),
            (6.2, E5, 2.4, 0.21),
            (8.3, D5, 3.0, 0.24),
            (10.1, A4, 2.5, 0.20),
        ],
        pad_amp=0.14,
        bell_accent=True,
    )

    # 5. red-panda.wav: Gentle heartfelt piano
    make_music_track(
        "public/audio/music/red-panda.wav",
        14.0,
        chords=[
            (0.0, 4.2, [G3, D4, Fs4, B4]),
            (3.5, 4.2, [Fs3, D4, A4]),
            (7.0, 4.2, [E3, B3, G4]),
            (10.5, 4.7, [A3, E4, D5]),
        ],
        melody=[
            (0.2, B4, 2.4, 0.22),
            (1.6, A4, 2.2, 0.20),
            (3.7, Fs4, 2.6, 0.23),
            (5.4, D5, 2.4, 0.21),
            (7.2, G4, 2.6, 0.22),
            (8.9, B4, 2.2, 0.20),
            (10.7, A4, 3.0, 0.22),
        ],
        pad_amp=0.06,
        bell_accent=False,
    )

    # 6. questions.wav: Calm intimate emotional piano
    make_music_track(
        "public/audio/music/questions.wav",
        16.0,
        chords=[
            (0.0, 4.8, [D3, A3, Fs4, Cs5]),
            (4.0, 4.8, [B3, Fs4, D5]),
            (8.0, 4.8, [G3, D4, B4]),
            (12.0, 5.2, [A3, E4, Cs5]),
        ],
        melody=[
            (0.4, Fs4, 2.6, 0.21),
            (2.0, A4, 2.4, 0.20),
            (4.3, D5, 2.8, 0.22),
            (6.2, Cs5, 2.4, 0.19),
            (8.3, B4, 2.8, 0.21),
            (10.3, A4, 2.2, 0.19),
            (12.3, E4, 3.0, 0.20),
            (14.1, Fs4, 2.5, 0.18),
        ],
        pad_amp=0.055,
        bell_accent=False,
    )

    # 7. final-surprise.wav: Warm radiant emotional cinematic soundtrack
    make_music_track(
        "public/audio/music/final-surprise.wav",
        14.0,
        chords=[
            (0.0, 4.2, [D3, A3, Fs4, D5]),
            (3.5, 4.2, [A3, E4, Cs5, E5]),
            (7.0, 4.2, [B3, Fs4, D5, Fs5]),
            (10.5, 4.7, [G3, D4, B4, D5]),
        ],
        melody=[
            (0.2, A4, 2.4, 0.22),
            (1.4, D5, 2.5, 0.24),
            (2.6, Fs5, 2.4, 0.24),
            (3.8, E5, 2.6, 0.23),
            (5.4, Cs5, 2.2, 0.20),
            (7.2, D5, 2.8, 0.25),
            (8.8, Fs5, 2.4, 0.23),
            (10.7, G5, 2.5, 0.23),
            (12.2, Fs5, 2.4, 0.22),
        ],
        pad_amp=0.13,
        bell_accent=True,
    )


def make_whoosh(path: str, dur_sec: float, f_start: float, f_end: float, amp: float = 0.28):
    n = int(dur_sec * SAMPLE_RATE)
    left = [0.0] * n
    right = [0.0] * n
    rng = random.Random(42)
    lp_l = 0.0
    lp_r = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        p = i / n
        env = math.sin(p * math.pi) ** 1.6
        cutoff = f_start + (f_end - f_start) * p
        alpha = min(0.95, max(0.02, cutoff / (SAMPLE_RATE * 0.5)))
        nl = rng.uniform(-1.0, 1.0)
        nr = rng.uniform(-1.0, 1.0)
        lp_l = lp_l + alpha * (nl - lp_l)
        lp_r = lp_r + alpha * (nr - lp_r)
        # Subtle pitched air whistle
        tone = math.sin(TWO_PI * (cutoff * 0.45) * t) * 0.12
        left[i] = (lp_l + tone) * env * amp
        right[i] = (lp_r + tone) * env * amp
    left, right = add_reverb(left, right, wet=0.22)
    write_wav(path, left, right)


def make_chime_sequence(
    path: str,
    dur_sec: float,
    notes: list[tuple[float, float, float]],
    reverb_wet: float = 0.34,
):
    n = int(dur_sec * SAMPLE_RATE)
    left = [0.0] * n
    right = [0.0] * n
    for idx, (start_s, freq, amp) in enumerate(notes):
        pan = (idx % 2 * 2 - 1) * 0.22
        add_bell_note(left, right, start_s, freq, dur_sec - start_s, amp=amp, pan=pan)
    left, right = add_reverb(left, right, wet=reverb_wet)
    write_wav(path, left, right)


def generate_all_sfx():
    # floating-words.wav: subtle magical particle sparkle
    make_chime_sequence(
        "public/audio/sfx/floating-words.wav",
        0.9,
        [(0.02, 1174.66, 0.10), (0.14, 1479.98, 0.09), (0.28, 1760.00, 0.08)],
    )

    # word-formation.wav: soft cinematic whoosh
    make_whoosh("public/audio/sfx/word-formation.wav", 1.15, 220.0, 1400.0, amp=0.26)

    # new-year-chime.wav: gentle uplifting chime
    make_chime_sequence(
        "public/audio/sfx/new-year-chime.wav",
        1.5,
        [(0.0, 587.33, 0.18), (0.12, 880.00, 0.18), (0.24, 1174.66, 0.20), (0.38, 1479.98, 0.17)],
    )

    # sorry-transition.wav: tender emotional transition
    make_chime_sequence(
        "public/audio/sfx/sorry-transition.wav",
        1.3,
        [(0.0, 659.25, 0.14), (0.18, 587.33, 0.14), (0.36, 493.88, 0.15)],
    )

    # transformation.wav: deep cinematic transformation sweep + shimmer
    n = int(1.8 * SAMPLE_RATE)
    left = [0.0] * n
    right = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        p = i / n
        env = math.sin(p * math.pi)
        freq = 146.83 * (1.0 + p * 0.5)
        s = math.sin(TWO_PI * freq * t) * 0.18 + math.sin(TWO_PI * freq * 2.0 * t) * 0.09
        left[i] = s * env
        right[i] = s * env
    add_bell_note(left, right, 0.65, 880.0, 1.1, amp=0.14, pan=-0.2)
    add_bell_note(left, right, 0.85, 1174.66, 0.95, amp=0.13, pan=0.2)
    left, right = add_reverb(left, right, wet=0.35)
    write_wav("public/audio/sfx/transformation.wav", left, right)

    # panda-appearance.wav: soft magical chime
    make_chime_sequence(
        "public/audio/sfx/panda-appearance.wav",
        1.4,
        [(0.0, 739.99, 0.16), (0.14, 880.00, 0.17), (0.28, 1174.66, 0.18)],
    )

    # panda-blink.wav: ultra-subtle soft flutter
    make_whoosh("public/audio/sfx/panda-blink.wav", 0.14, 480.0, 920.0, amp=0.07)

    # panda-emote.wav: subtle warm ambient chime
    make_chime_sequence(
        "public/audio/sfx/panda-emote.wav",
        0.55,
        [(0.0, 880.0, 0.11), (0.1, 1174.66, 0.10)],
    )

    # button-yes.wav: gentle positive sound
    make_chime_sequence(
        "public/audio/sfx/button-yes.wav",
        0.65,
        [(0.0, 739.99, 0.22), (0.09, 987.77, 0.24), (0.18, 1479.98, 0.18)],
        reverb_wet=0.25,
    )

    # button-no.wav & cursor-whoosh.wav: cute playful whoosh
    make_whoosh("public/audio/sfx/button-no.wav", 0.24, 520.0, 1650.0, amp=0.20)
    make_whoosh("public/audio/sfx/cursor-whoosh.wav", 0.22, 600.0, 1800.0, amp=0.18)

    # button-hover.wav: soft cute hover sound
    make_chime_sequence("public/audio/sfx/button-hover.wav", 0.22, [(0.0, 1046.5, 0.12)], reverb_wet=0.15)

    # cursor-hover.wav: subtle magical sparkle (red panda hover)
    make_chime_sequence(
        "public/audio/sfx/cursor-hover.wav",
        0.35,
        [(0.0, 1318.51, 0.11), (0.08, 1567.98, 0.10)],
        reverb_wet=0.22,
    )

    # placard-chime.wav: gentle chime on SORRY placard hover
    make_chime_sequence(
        "public/audio/sfx/placard-chime.wav",
        0.65,
        [(0.0, 880.0, 0.14), (0.12, 1174.66, 0.13)],
    )

    # textarea-focus.wav: subtle focus whisper
    make_chime_sequence("public/audio/sfx/textarea-focus.wav", 0.22, [(0.0, 783.99, 0.08)], reverb_wet=0.15)

    # question-transition.wav: soft transition sound
    make_chime_sequence(
        "public/audio/sfx/question-transition.wav",
        0.55,
        [(0.0, 587.33, 0.12), (0.11, 880.00, 0.13)],
    )

    # final-effect.wav: emotional cinematic finale cascade
    make_chime_sequence(
        "public/audio/sfx/final-effect.wav",
        2.1,
        [
            (0.0, 587.33, 0.18),
            (0.12, 739.99, 0.18),
            (0.24, 880.00, 0.19),
            (0.36, 1174.66, 0.20),
            (0.50, 1479.98, 0.18),
            (0.68, 1760.00, 0.14),
        ],
        reverb_wet=0.40,
    )


if __name__ == "__main__":
    ensure_dirs()
    generate_all_music()
    generate_all_sfx()
    print("Generated all music and SFX assets in public/audio/")
