// AChord Learn tab: chord charts, bite-sized music basics, progressions, scales, and Web Audio reference sound
(function () {
  'use strict';

  const ROOTS = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];
  const CHROM = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const ENHARMONIC = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
  const FLAT_NAMES = { 'A#': 'Bb', 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab' };
  const FLAT_DISPLAY = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'D#', 'A#']);

  const QUAL_DEFS = [
    { key: '', label: 'Major', suffix: '', iv: [0, 4, 7], deg: '1 – 3 – 5', feel: 'Bright, settled, and happy' },
    { key: 'm', label: 'Minor', suffix: 'm', iv: [0, 3, 7], deg: '1 – ♭3 – 5', feel: 'Gentle, reflective, and emotional' },
    { key: '6', label: '6', suffix: '6', iv: [0, 4, 7, 9], deg: '1 – 3 – 5 – 6', feel: 'Warm, nostalgic, and sweet' },
    { key: '7', label: '7', suffix: '7', iv: [0, 4, 7, 10], deg: '1 – 3 – 5 – ♭7', feel: 'Pulls forward to the next chord' },
    { key: '9', label: '9', suffix: '9', iv: [0, 4, 7, 10, 14], deg: '1 – 3 – 5 – ♭7 – 9', feel: 'Rich, soulful, and colorful' },
    { key: 'm6', label: 'm6', suffix: 'm6', iv: [0, 3, 7, 9], deg: '1 – ♭3 – 5 – 6', feel: 'Bittersweet and jazzy' },
    { key: 'm7', label: 'm7', suffix: 'm7', iv: [0, 3, 7, 10], deg: '1 – ♭3 – 5 – ♭7', feel: 'Mellow, smooth, and open' },
    { key: 'maj7', label: 'maj7', suffix: 'maj7', iv: [0, 4, 7, 11], deg: '1 – 3 – 5 – 7', feel: 'Dreamy, peaceful, and warm' },
    { key: 'dim', label: 'dim', suffix: 'dim', iv: [0, 3, 6], deg: '1 – ♭3 – ♭5', feel: 'Tense and dramatic, wants to resolve' },
    { key: 'aug', label: 'aug', suffix: '+', iv: [0, 4, 8], deg: '1 – 3 – ♯5', feel: 'Floating, bright, and unexpected' },
    { key: 'sus4', label: 'sus4', suffix: 'sus4', iv: [0, 5, 7], deg: '1 – 4 – 5', feel: 'Suspended, wants to settle to Major' }
  ];

  const EXTRA_BASICS = [
    { key: 'sus2', label: 'Sus2', suffix: 'sus2', iv: [0, 2, 7], deg: '1 – 2 – 5', feel: 'Airy, modern, and wide open' },
    { key: 'add9', label: 'Add9', suffix: 'add9', iv: [0, 4, 7, 14], deg: '1 – 3 – 5 – 9', feel: 'Ringing and shimmering (very common in worship)' }
  ];

  // Hand-checked guitar voicings (low E -> high E; -1 = muted, 0 = open)
  // barre: { fret, from, to } in string indices 0..5 (0 = low E, 5 = high E)
  const GUITAR_SHAPES = {
    A: { f: [-1, 0, 2, 2, 2, 0] },
    Am: { f: [-1, 0, 2, 2, 1, 0] },
    A6: { f: [-1, 0, 2, 2, 2, 2], barre: { fret: 2, from: 2, to: 5 } },
    A7: { f: [-1, 0, 2, 0, 2, 0] },
    A9: { f: [-1, 0, 2, 4, 2, 3] },
    Am6: { f: [-1, 0, 2, 2, 1, 2] },
    Am7: { f: [-1, 0, 2, 0, 1, 0] },
    Amaj7: { f: [-1, 0, 2, 1, 2, 0] },
    Adim: { f: [-1, 0, 1, 2, 1, -1] },
    Aaug: { f: [-1, 0, 3, 2, 2, 1] },
    Asus4: { f: [-1, 0, 2, 2, 3, 0] },
    Asus2: { f: [-1, 0, 2, 2, 0, 0] },
    Aadd9: { f: [-1, 0, 2, 4, 2, 0] },

    'A#': { f: [-1, 1, 3, 3, 3, 1], barre: { fret: 1, from: 1, to: 5 } },
    'A#m': { f: [-1, 1, 3, 3, 2, 1], barre: { fret: 1, from: 1, to: 5 } },
    'A#6': { f: [-1, 1, 3, 3, 3, 3], barre: { fret: 3, from: 2, to: 5 } },
    'A#7': { f: [-1, 1, 3, 1, 3, 1], barre: { fret: 1, from: 1, to: 5 } },
    'A#9': { f: [-1, 1, 0, 1, 1, 1], barre: { fret: 1, from: 3, to: 5 } },
    'A#m6': { f: [-1, 1, 3, 0, 2, 3] },
    'A#m7': { f: [-1, 1, 3, 1, 2, 1], barre: { fret: 1, from: 1, to: 5 } },
    'A#maj7': { f: [-1, 1, 3, 2, 3, 1], barre: { fret: 1, from: 1, to: 5 } },
    'A#dim': { f: [-1, 1, 2, 3, 2, -1] },
    'A#aug': { f: [-1, 1, 4, 3, 3, 2] },
    'A#sus4': { f: [-1, 1, 3, 3, 4, 1], barre: { fret: 1, from: 1, to: 5 } },

    B: { f: [-1, 2, 4, 4, 4, 2], barre: { fret: 2, from: 1, to: 5 } },
    Bm: { f: [-1, 2, 4, 4, 3, 2], barre: { fret: 2, from: 1, to: 5 } },
    B6: { f: [-1, 2, 4, 4, 4, 4], barre: { fret: 4, from: 2, to: 5 } },
    B7: { f: [-1, 2, 1, 2, 0, 2] },
    B9: { f: [-1, 2, 1, 2, 2, 2], barre: { fret: 2, from: 3, to: 5 } },
    Bm6: { f: [-1, 2, 4, 1, 3, 4] },
    Bm7: { f: [-1, 2, 4, 2, 3, 2], barre: { fret: 2, from: 1, to: 5 } },
    Bmaj7: { f: [-1, 2, 4, 3, 4, 2], barre: { fret: 2, from: 1, to: 5 } },
    Bdim: { f: [-1, 2, 3, 4, 3, -1] },
    Baug: { f: [-1, 2, 1, 0, 0, 3] },
    Bsus4: { f: [-1, 2, 4, 4, 5, 2], barre: { fret: 2, from: 1, to: 5 } },
    Bsus2: { f: [-1, 2, 4, 4, 2, 2], barre: { fret: 2, from: 1, to: 5 } },
    Badd9: { f: [-1, 2, 4, 6, 4, 2], barre: { fret: 2, from: 1, to: 5 } },

    C: { f: [-1, 3, 2, 0, 1, 0] },
    Cm: { f: [-1, 3, 5, 5, 4, 3], barre: { fret: 3, from: 1, to: 5 } },
    C6: { f: [-1, 3, 2, 2, 1, 0] },
    C7: { f: [-1, 3, 2, 3, 1, 0] },
    C9: { f: [-1, 3, 2, 3, 3, 3], barre: { fret: 3, from: 3, to: 5 } },
    Cm6: { f: [-1, 3, 5, 2, 4, 5] },
    Cm7: { f: [-1, 3, 5, 3, 4, 3], barre: { fret: 3, from: 1, to: 5 } },
    Cmaj7: { f: [-1, 3, 2, 0, 0, 0] },
    Cdim: { f: [-1, 3, 4, 5, 4, -1] },
    Caug: { f: [-1, 3, 2, 1, 1, 0] },
    Csus4: { f: [-1, 3, 3, 0, 1, 1], barre: { fret: 1, from: 4, to: 5 } },
    Csus2: { f: [-1, 3, 0, 0, 1, 3] },
    Cadd9: { f: [-1, 3, 2, 0, 3, 0] },

    'C#': { f: [-1, 4, 6, 6, 6, 4], barre: { fret: 4, from: 1, to: 5 } },
    'C#m': { f: [-1, 4, 6, 6, 5, 4], barre: { fret: 4, from: 1, to: 5 } },
    'C#6': { f: [-1, 4, 6, 6, 6, 6], barre: { fret: 6, from: 2, to: 5 } },
    'C#7': { f: [-1, 4, 6, 4, 6, 4], barre: { fret: 4, from: 1, to: 5 } },
    'C#9': { f: [-1, 4, 3, 4, 4, 4], barre: { fret: 4, from: 3, to: 5 } },
    'C#m6': { f: [-1, 4, 6, 3, 5, 6] },
    'C#m7': { f: [-1, 4, 6, 4, 5, 4], barre: { fret: 4, from: 1, to: 5 } },
    'C#maj7': { f: [-1, 4, 6, 5, 6, 4], barre: { fret: 4, from: 1, to: 5 } },
    'C#dim': { f: [-1, 4, 5, 6, 5, -1] },
    'C#aug': { f: [-1, 4, 3, 2, 2, 1] },
    'C#sus4': { f: [-1, 4, 6, 6, 7, 4], barre: { fret: 4, from: 1, to: 5 } },

    D: { f: [-1, -1, 0, 2, 3, 2] },
    Dm: { f: [-1, -1, 0, 2, 3, 1] },
    D6: { f: [-1, -1, 0, 2, 0, 2] },
    D7: { f: [-1, -1, 0, 2, 1, 2] },
    D9: { f: [-1, 5, 4, 5, 5, 5], barre: { fret: 5, from: 3, to: 5 } },
    Dm6: { f: [-1, -1, 0, 2, 0, 1] },
    Dm7: { f: [-1, -1, 0, 2, 1, 1], barre: { fret: 1, from: 4, to: 5 } },
    Dmaj7: { f: [-1, -1, 0, 2, 2, 2], barre: { fret: 2, from: 3, to: 5 } },
    Ddim: { f: [-1, -1, 0, 1, 3, 1] },
    Daug: { f: [-1, -1, 0, 3, 3, 2] },
    Dsus4: { f: [-1, -1, 0, 2, 3, 3] },
    Dsus2: { f: [-1, -1, 0, 2, 3, 0] },
    Dadd9: { f: [-1, -1, 0, 2, 3, 0] },

    'D#': { f: [-1, 6, 8, 8, 8, 6], barre: { fret: 6, from: 1, to: 5 } },
    'D#m': { f: [-1, 6, 8, 8, 7, 6], barre: { fret: 6, from: 1, to: 5 } },
    'D#6': { f: [-1, 6, 8, 8, 8, 8], barre: { fret: 8, from: 2, to: 5 } },
    'D#7': { f: [-1, 6, 8, 6, 8, 6], barre: { fret: 6, from: 1, to: 5 } },
    'D#9': { f: [-1, 6, 5, 6, 6, 6], barre: { fret: 6, from: 3, to: 5 } },
    'D#m6': { f: [-1, 6, 8, 5, 7, 8] },
    'D#m7': { f: [-1, 6, 8, 6, 7, 6], barre: { fret: 6, from: 1, to: 5 } },
    'D#maj7': { f: [-1, 6, 8, 7, 8, 6], barre: { fret: 6, from: 1, to: 5 } },
    'D#dim': { f: [-1, 6, 7, 8, 7, -1] },
    'D#aug': { f: [-1, -1, 1, 0, 0, 3] },
    'D#sus4': { f: [-1, 6, 8, 8, 9, 6], barre: { fret: 6, from: 1, to: 5 } },

    E: { f: [0, 2, 2, 1, 0, 0] },
    Em: { f: [0, 2, 2, 0, 0, 0] },
    E6: { f: [0, 2, 2, 1, 2, 0] },
    E7: { f: [0, 2, 0, 1, 0, 0] },
    E9: { f: [0, 2, 0, 1, 0, 2] },
    Em6: { f: [0, 2, 2, 0, 2, 0] },
    Em7: { f: [0, 2, 0, 0, 0, 0] },
    Emaj7: { f: [0, 2, 1, 1, 0, 0] },
    Edim: { f: [0, 1, 2, 0, -1, -1] },
    Eaug: { f: [0, 3, 2, 1, 1, 0] },
    Esus4: { f: [0, 2, 2, 2, 0, 0] },
    Esus2: { f: [0, 2, 4, 4, 0, 0] },
    Eadd9: { f: [0, 2, 4, 1, 0, 0] },

    F: { f: [1, 3, 3, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
    Fm: { f: [1, 3, 3, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
    F6: { f: [1, 3, 3, 2, 3, 1], barre: { fret: 1, from: 0, to: 5 } },
    F7: { f: [1, 3, 1, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
    F9: { f: [1, 0, 1, 0, 1, 3] },
    Fm6: { f: [1, 3, 0, 1, 1, 1], barre: { fret: 1, from: 3, to: 5 } },
    Fm7: { f: [1, 3, 1, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
    Fmaj7: { f: [-1, -1, 3, 2, 1, 0] },
    Fdim: { f: [1, 2, 3, 1, -1, -1], barre: { fret: 1, from: 0, to: 3 } },
    Faug: { f: [-1, -1, 3, 2, 2, 1] },
    Fsus4: { f: [1, 3, 3, 3, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
    Fsus2: { f: [-1, -1, 3, 0, 1, 1], barre: { fret: 1, from: 4, to: 5 } },
    Fadd9: { f: [-1, -1, 3, 2, 1, 3] },

    'F#': { f: [2, 4, 4, 3, 2, 2], barre: { fret: 2, from: 0, to: 5 } },
    'F#m': { f: [2, 4, 4, 2, 2, 2], barre: { fret: 2, from: 0, to: 5 } },
    'F#6': { f: [2, 4, 4, 3, 4, 2], barre: { fret: 2, from: 0, to: 5 } },
    'F#7': { f: [2, 4, 2, 3, 2, 2], barre: { fret: 2, from: 0, to: 5 } },
    'F#9': { f: [2, 4, 2, 3, 2, 4], barre: { fret: 2, from: 0, to: 5 } },
    'F#m6': { f: [2, 4, 1, 2, 2, 2], barre: { fret: 2, from: 3, to: 5 } },
    'F#m7': { f: [2, 4, 2, 2, 2, 2], barre: { fret: 2, from: 0, to: 5 } },
    'F#maj7': { f: [2, 4, 3, 3, 2, 2], barre: { fret: 2, from: 0, to: 5 } },
    'F#dim': { f: [2, 3, 4, 2, -1, -1], barre: { fret: 2, from: 0, to: 3 } },
    'F#aug': { f: [-1, -1, 4, 3, 3, 2] },
    'F#sus4': { f: [2, 4, 4, 4, 2, 2], barre: { fret: 2, from: 0, to: 5 } },

    G: { f: [3, 2, 0, 0, 0, 3] },
    Gm: { f: [3, 5, 5, 3, 3, 3], barre: { fret: 3, from: 0, to: 5 } },
    G6: { f: [3, 2, 0, 0, 0, 0] },
    G7: { f: [3, 2, 0, 0, 0, 1] },
    G9: { f: [3, 2, 3, 2, 3, 3] },
    Gm6: { f: [3, 5, 2, 3, 3, 3], barre: { fret: 3, from: 3, to: 5 } },
    Gm7: { f: [3, 5, 3, 3, 3, 3], barre: { fret: 3, from: 0, to: 5 } },
    Gmaj7: { f: [3, 2, 0, 0, 0, 2] },
    Gdim: { f: [3, 4, 5, 3, -1, -1], barre: { fret: 3, from: 0, to: 3 } },
    Gaug: { f: [3, 2, 1, 0, 0, 3] },
    Gsus4: { f: [3, 3, 0, 0, 1, 3] },
    Gsus2: { f: [3, 0, 0, 0, 3, 3] },
    Gadd9: { f: [3, 2, 0, 2, 0, 3] },

    'G#': { f: [4, 6, 6, 5, 4, 4], barre: { fret: 4, from: 0, to: 5 } },
    'G#m': { f: [4, 6, 6, 4, 4, 4], barre: { fret: 4, from: 0, to: 5 } },
    'G#6': { f: [4, 6, 6, 5, 6, 4], barre: { fret: 4, from: 0, to: 5 } },
    'G#7': { f: [4, 6, 4, 5, 4, 4], barre: { fret: 4, from: 0, to: 5 } },
    'G#9': { f: [4, 6, 4, 5, 4, 6], barre: { fret: 4, from: 0, to: 5 } },
    'G#m6': { f: [4, 6, 3, 4, 4, 4], barre: { fret: 4, from: 3, to: 5 } },
    'G#m7': { f: [4, 6, 4, 4, 4, 4], barre: { fret: 4, from: 0, to: 5 } },
    'G#maj7': { f: [4, 6, 5, 5, 4, 4], barre: { fret: 4, from: 0, to: 5 } },
    'G#dim': { f: [4, 5, 6, 4, -1, -1], barre: { fret: 4, from: 0, to: 3 } },
    'G#aug': { f: [4, 3, 2, 1, 1, 4] },
    'G#sus4': { f: [4, 6, 6, 6, 4, 4], barre: { fret: 4, from: 0, to: 5 } }
  };

  // Standard ukulele shapes (G4, C4, E4, A4)
  const UKE_SHAPES = {
    A: [2, 1, 0, 0], Am: [2, 0, 0, 0], A6: [2, 4, 2, 4], A7: [0, 1, 0, 0], A9: [0, 1, 0, 2],
    Am6: [2, 4, 2, 3], Am7: [0, 0, 0, 0], Amaj7: [1, 1, 0, 0], Adim: [5, 3, 5, 3], Aaug: [2, 1, 1, 0], Asus4: [2, 2, 0, 0],
    'A#': [3, 2, 1, 1], 'A#m': [3, 1, 1, 1], 'A#6': [0, 2, 1, 1], 'A#7': [1, 2, 1, 1], 'A#9': [1, 2, 1, 3],
    'A#m6': [3, 5, 3, 4], 'A#m7': [1, 1, 1, 1], 'A#maj7': [3, 2, 1, 0], 'A#dim': [3, 1, 0, 1], 'A#aug': [3, 2, 2, 1], 'A#sus4': [3, 3, 1, 1],
    B: [4, 3, 2, 2], Bm: [4, 2, 2, 2], B6: [1, 3, 2, 2], B7: [2, 3, 2, 2], B9: [2, 3, 2, 4],
    Bm6: [1, 2, 2, 2], Bm7: [2, 2, 2, 2], Bmaj7: [3, 3, 2, 2], Bdim: [4, 2, 1, 2], Baug: [0, 3, 3, 2], Bsus4: [4, 4, 2, 2],
    C: [0, 0, 0, 3], Cm: [0, 3, 3, 3], C6: [0, 0, 0, 0], C7: [0, 0, 0, 1], C9: [0, 2, 0, 1],
    Cm6: [2, 3, 3, 3], Cm7: [3, 3, 3, 3], Cmaj7: [0, 0, 0, 2], Cdim: [5, 3, 2, 3], Caug: [1, 0, 0, 3], Csus4: [0, 0, 1, 3],
    'C#': [1, 1, 1, 4], 'C#m': [1, 4, 4, 4], 'C#6': [1, 1, 1, 1], 'C#7': [1, 1, 1, 2], 'C#9': [1, 3, 1, 2],
    'C#m6': [3, 4, 4, 4], 'C#m7': [1, 1, 0, 2], 'C#maj7': [1, 1, 1, 3], 'C#dim': [0, 1, 0, 4], 'C#aug': [2, 1, 1, 0], 'C#sus4': [1, 1, 2, 4],
    D: [2, 2, 2, 0], Dm: [2, 2, 1, 0], D6: [2, 2, 2, 2], D7: [2, 2, 2, 3], D9: [2, 4, 2, 3],
    Dm6: [2, 2, 1, 2], Dm7: [2, 2, 1, 3], Dmaj7: [2, 2, 2, 4], Ddim: [7, 5, 4, 5], Daug: [3, 2, 2, 1], Dsus4: [2, 2, 3, 0],
    'D#': [0, 3, 3, 1], 'D#m': [3, 3, 2, 1], 'D#6': [3, 3, 3, 3], 'D#7': [3, 3, 3, 4], 'D#9': [0, 1, 1, 1],
    'D#m6': [3, 3, 2, 3], 'D#m7': [3, 3, 2, 4], 'D#maj7': [3, 3, 3, 5], 'D#dim': [2, 3, 2, 0], 'D#aug': [0, 3, 3, 2], 'D#sus4': [3, 3, 4, 1],
    E: [4, 4, 4, 2], Em: [0, 4, 3, 2], E6: [4, 4, 4, 4], E7: [1, 2, 0, 2], E9: [1, 2, 2, 2],
    Em6: [0, 1, 0, 2], Em7: [0, 2, 0, 2], Emaj7: [1, 3, 0, 2], Edim: [3, 4, 3, 1], Eaug: [1, 0, 0, 3], Esus4: [2, 4, 0, 2],
    F: [2, 0, 1, 0], Fm: [1, 0, 1, 3], F6: [2, 2, 1, 3], F7: [2, 3, 1, 3], F9: [2, 3, 3, 3],
    Fm6: [1, 2, 1, 3], Fm7: [1, 3, 1, 3], Fmaj7: [2, 4, 1, 3], Fdim: [4, 5, 4, 2], Faug: [2, 1, 1, 0], Fsus4: [3, 0, 1, 1],
    'F#': [3, 1, 2, 1], 'F#m': [2, 1, 2, 0], 'F#6': [3, 3, 2, 4], 'F#7': [3, 4, 2, 4], 'F#9': [3, 4, 4, 4],
    'F#m6': [2, 3, 2, 4], 'F#m7': [2, 4, 2, 4], 'F#maj7': [3, 5, 2, 4], 'F#dim': [2, 0, 2, 0], 'F#aug': [3, 2, 2, 1], 'F#sus4': [4, 1, 2, 2],
    G: [0, 2, 3, 2], Gm: [0, 2, 3, 1], G6: [0, 2, 0, 2], G7: [0, 2, 1, 2], G9: [2, 2, 1, 2],
    Gm6: [0, 2, 0, 1], Gm7: [0, 2, 1, 1], Gmaj7: [0, 2, 2, 2], Gdim: [0, 1, 3, 1], Gaug: [0, 3, 3, 2], Gsus4: [0, 2, 3, 3],
    'G#': [5, 3, 4, 3], 'G#m': [4, 3, 4, 2], 'G#6': [1, 3, 1, 3], 'G#7': [1, 3, 2, 3], 'G#9': [3, 3, 2, 3],
    'G#m6': [1, 3, 1, 2], 'G#m7': [1, 3, 2, 2], 'G#maj7': [1, 3, 3, 3], 'G#dim': [1, 2, 4, 2], 'G#aug': [1, 0, 0, 3], 'G#sus4': [1, 3, 4, 4]
  };

  const PROGRESSIONS = [
    { name: 'I – V – vi – IV', roman: ['I', 'V', 'vi', 'IV'], desc: 'The most popular progression in modern worship and pop songs.' },
    { name: 'I – IV – V – I', roman: ['I', 'IV', 'V', 'I'], desc: 'Classic three-chord pattern found in traditional hymns and folk.' },
    { name: 'vi – IV – I – V', roman: ['vi', 'IV', 'I', 'V'], desc: 'Starts on the minor chord for an emotional verse or bridge.' },
    { name: 'I – vi – IV – V', roman: ['I', 'vi', 'IV', 'V'], desc: 'Smooth, nostalgic feel great for slow hymns and ballads.' },
    { name: 'I – V – IV – V', roman: ['I', 'V', 'IV', 'V'], desc: 'Lively, upbeat groove that keeps verses moving forward.' },
    { name: 'ii – V – I – I', roman: ['ii', 'V', 'I', 'I'], desc: 'Warm turnaround used to lead cleanly back home to the key.' }
  ];

  const SCALE_DEFS = {
    major: { label: 'Major', steps: 'W – W – H – W – W – W – H', iv: [0, 2, 4, 5, 7, 9, 11], desc: 'Bright and familiar — the foundation for keys and chords.' },
    minor: { label: 'Natural Minor', steps: 'W – H – W – W – H – W – W', iv: [0, 2, 3, 5, 7, 8, 10], desc: 'Warm and reflective — shares notes with its relative Major.' },
    majPent: { label: 'Major Pentatonic', steps: '5 notes (no half steps)', iv: [0, 2, 4, 7, 9], desc: 'Simple, singable melodies that almost never clash.' },
    minPent: { label: 'Minor Pentatonic', steps: '5 notes (blues/rock)', iv: [0, 3, 5, 7, 10], desc: 'Expressive go-to scale for guitar solos and fills.' }
  };

  const STRUM_PATTERNS = [
    { name: '4/4 Worship Down-Up', time: '4/4', bpm: 78, slots: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], tip: 'Used in most slow-to-mid modern songs. Keep your wrist relaxed.' },
    { name: '4/4 Simple Quarter', time: '4/4', bpm: 84, slots: ['D', '-', 'D', '-', 'D', '-', 'D', '-'], tip: 'Steady downstrokes — ideal when learning new chord changes.' },
    { name: '3/4 Hymn Waltz', time: '3/4', bpm: 92, slots: ['D', '-', 'D', 'U', 'D', 'U'], tip: 'Try this on Amazing Grace or Silent Night.' },
    { name: '6/8 Slow Ballad', time: '6/8', bpm: 64, slots: ['D', 'd', 'd', 'D', 'd', 'd'], tip: 'Lean slightly on beats 1 and 4 for a gentle rocking sway.' }
  ];

  const CAPO_ROWS = [
    { key: 'Ab / G#', capo: '1', shapes: 'Play G shapes' },
    { key: 'A', capo: '2', shapes: 'Play G shapes' },
    { key: 'Bb / A#', capo: '3', shapes: 'Play G shapes' },
    { key: 'C', capo: '0 (open)', shapes: 'C, F, G, Am' },
    { key: 'D', capo: '2', shapes: 'Play C shapes' },
    { key: 'Eb / D#', capo: '3', shapes: 'Play C shapes' },
    { key: 'E', capo: '2', shapes: 'Play D shapes' },
    { key: 'F', capo: '3', shapes: 'Play D shapes' },
    { key: 'G', capo: '0 (open)', shapes: 'G, C, D, Em' }
  ];

  const SECTIONS = [
    { id: 'charts', title: 'Chord Chart', sub: '12 keys × 11 shapes with sound' },
    { id: 'basics', title: 'Chord Basics', sub: 'Major, minor, 7ths & sus explained' },
    { id: 'progressions', title: 'Progressions', sub: 'Play-along chord loops by key' },
    { id: 'scales', title: 'Scales & Keys', sub: 'Notes, keyboard & chords in key' },
    { id: 'reading', title: 'Rhythm & Reading', sub: 'Charts, strumming & capo guide' },
    { id: 'quiz', title: 'Quiz', sub: 'Chord memory & leaderboard' }
  ];

  const GAME_KEY = 'aechord-learn-game-best';
  const ZOOM_KEY = 'aechord-learn-chart-zoom';
  const ZOOM_MIN = 0.4;
  const ZOOM_MAX = 2.0;
  const ZOOM_STEPS = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
  const GAME_TOTAL = 10;
  const GAME_POOLS = {
    starter: ['C', 'D', 'E', 'F', 'G', 'A', 'Am', 'Dm', 'Em', 'G7', 'C7', 'D7', 'A7', 'E7'],
    majmin: ROOTS.flatMap(r => [r, r + 'm']),
    all: ROOTS.flatMap(r => QUAL_DEFS.map(q => r + q.key))
  };

  function clampZoom(z) {
    const n = Number(z);
    if (!Number.isFinite(n)) return 1;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(n * 100) / 100));
  }

  function loadChartZoom() {
    try {
      const raw = localStorage.getItem(ZOOM_KEY);
      if (raw == null || raw === '') return 1;
      return clampZoom(raw);
    } catch (_) {
      return 1;
    }
  }

  function saveChartZoom(z) {
    try { localStorage.setItem(ZOOM_KEY, String(clampZoom(z))); } catch (_) {}
  }

  function loadGameBest() {
    try {
      const raw = JSON.parse(localStorage.getItem(GAME_KEY) || '{}');
      return { streak: Number(raw.streak) || 0, score: Number(raw.score) || 0 };
    } catch (_) {
      return { streak: 0, score: 0 };
    }
  }

  function saveGameBest(best) {
    try { localStorage.setItem(GAME_KEY, JSON.stringify(best)); } catch (_) {}
  }

  const state = {
    section: 'charts',
    inst: 'g', // g | u | p
    chartRoot: 'ALL', // ALL or root name
    chartZoom: loadChartZoom(),
    selectedChord: 'A',
    basicRoot: 'C',
    progKey: 'G',
    progPlaying: -1,
    progStep: -1,
    scaleRoot: 'C',
    scaleType: 'major',
    scaleActiveMidi: -1,
    strumPlaying: -1,
    strumStep: -1,
    game: {
      mode: 'mixed', // mixed | visual | ear
      level: 'starter', // starter | majmin | all
      phase: 'idle', // idle | playing | summary
      round: 0,
      score: 0,
      streak: 0,
      roundBestStreak: 0,
      target: '',
      promptType: 'visual', // visual | ear
      options: [],
      picked: '',
      missed: [],
      best: loadGameBest(),
      recent: [],
      saveStatus: '', // '' | 'saving' | 'saved' | 'error'
      saveError: '',
      leaderboard: [],
      boardLoading: false,
      boardLoaded: false,
      boardError: ''
    }
  };

  let playTimer = 0;
  let audioCtx = null;

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function normRoot(r) {
    return ENHARMONIC[r] || r;
  }

  function rootIdx(r) {
    return CHROM.indexOf(normRoot(r));
  }

  function midiToHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function getAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (_) {}
    }
    return audioCtx;
  }

  function stopPlayback() {
    if (playTimer) {
      clearTimeout(playTimer);
      clearInterval(playTimer);
      playTimer = 0;
    }
    state.progPlaying = -1;
    state.progStep = -1;
    state.strumPlaying = -1;
    state.strumStep = -1;
    state.scaleActiveMidi = -1;
    if (window.AChordSound) window.AChordSound.stop(0.06);
  }

  function parseChord(name) {
    const clean = String(name || 'C').split('/')[0].trim();
    const m = clean.match(/^([A-G][#b]?)(.*)$/);
    if (!m) return { root: 'C', qual: '' };
    return { root: normRoot(m[1]), qual: m[2] === '+' ? 'aug' : (m[2] || '') };
  }

  function getQualMeta(qual) {
    return QUAL_DEFS.find(q => q.key === qual) || EXTRA_BASICS.find(q => q.key === qual) || QUAL_DEFS[0];
  }

  function getChordNotes(name) {
    const { root, qual } = parseChord(name);
    const ri = rootIdx(root);
    const meta = getQualMeta(qual);
    const useFlat = FLAT_KEYS.has(root) || qual === 'm' || qual === 'm7' || qual === 'm6' || qual === 'dim';
    const names = (useFlat && !root.includes('#')) ? FLAT_DISPLAY : CHROM;
    const pcs = [];
    for (const iv of meta.iv) {
      const pc = (ri + iv) % 12;
      if (!pcs.includes(pc)) pcs.push(pc);
    }
    return { root, qual, meta, pcs, labels: pcs.map(pc => names[pc]) };
  }

  function getGuitarShape(name) {
    const { root, qual } = parseChord(name);
    const key = root + qual;
    if (GUITAR_SHAPES[key]) return GUITAR_SHAPES[key];
    if (typeof window.voicings === 'function') {
      const v = window.voicings(key, 'g');
      if (v && v[0]) return { f: v[0] };
    }
    return { f: [-1, 0, 2, 2, 2, 0] };
  }

  function getUkeShape(name) {
    const { root, qual } = parseChord(name);
    const key = root + qual;
    if (UKE_SHAPES[key]) return UKE_SHAPES[key];
    if (typeof window.voicings === 'function') {
      const v = window.voicings(key, 'u');
      if (v && v[0]) return v[0];
    }
    return [0, 0, 0, 3];
  }

  function getPianoVoicing(name) {
    const { root, qual } = parseChord(name);
    const ri = rootIdx(root);
    const meta = getQualMeta(qual);
    const notes = meta.iv.map(iv => ri + iv);
    const hi = Math.max(...notes);
    if (hi > 23) {
      const shifted = notes.map(n => n >= 12 ? n - 12 : n);
      return { notes: shifted, labels: getChordNotes(name).labels };
    }
    return { notes, labels: getChordNotes(name).labels };
  }

  function getChordMidi(name, inst, sortUke) {
    if (inst === 'u') {
      const tune = [67, 60, 64, 69];
      const f = getUkeShape(name);
      const midis = f.map((fr, i) => fr >= 0 ? tune[i] + fr : -1).filter(n => n > 0);
      return sortUke ? midis.sort((a, b) => a - b) : midis;
    }
    if (inst === 'p') {
      const pv = getPianoVoicing(name);
      return pv.notes.map(n => 48 + n).sort((a, b) => a - b);
    }
    const tune = [40, 45, 50, 55, 59, 64];
    const f = getGuitarShape(name).f;
    return f.map((fr, i) => fr >= 0 ? tune[i] + fr : -1).filter(n => n > 0);
  }

  function pluckTone(ctx, hz, start, dur, vol, mode) {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (mode === 'p') {
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(hz * 2, start);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3400, hz * 5), start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(400, hz * 1.8), start + dur);
    } else {
      osc.type = mode === 'u' ? 'triangle' : 'sawtooth';
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(hz * 2, start);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3200, hz * 6), start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, hz * 1.5), start + dur * 0.85);
    }
    osc.frequency.setValueAtTime(hz, start);

    const mix2 = ctx.createGain();
    mix2.gain.value = mode === 'p' ? 0.22 : 0.14;
    osc.connect(filter);
    osc2.connect(mix2).connect(filter);
    filter.connect(gain).connect(ctx.destination);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + (mode === 'p' ? 0.014 : 0.008));
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

    osc.start(start);
    osc2.start(start);
    osc.stop(start + dur + 0.04);
    osc2.stop(start + dur + 0.04);
  }

  function playChord(name, inst, arpeggiate) {
    const mode = inst || state.inst;
    const midis = getChordMidi(name, mode, !!arpeggiate);
    if (!midis.length) return;
    if (mode !== 'p' && window.AChordSound) {
      window.AChordSound.strumChord(midis, {
        inst: mode === 'u' ? 'u' : 'g',
        arpeggiate: !!arpeggiate,
        direction: 'down'
      });
      return;
    }
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const spread = arpeggiate ? 0.22 : (mode === 'p' ? 0.012 : 0.032);
    const dur = arpeggiate ? 0.95 : (mode === 'p' ? 1.25 : 1.15);
    const vol = Math.min(0.16, 0.42 / Math.max(3, midis.length));
    midis.forEach((m, i) => {
      pluckTone(ctx, midiToHz(m), now + i * spread, dur, vol, mode);
    });
  }

  function playNote(midi, dur = 0.65) {
    const ctx = getAudio();
    if (!ctx) return;
    pluckTone(ctx, midiToHz(midi), ctx.currentTime + 0.008, dur, 0.2, state.inst === 'p' ? 'p' : 'p');
  }

  function playStrumHit(accent, up) {
    if (window.AChordSound) {
      window.AChordSound.playStrumHit(accent, up, { inst: 'g' });
      return;
    }
    const ctx = getAudio();
    if (!ctx) return;
    const midis = up ? [55, 59, 62, 67] : [43, 47, 50, 55, 59, 67];
    const ordered = up ? midis.slice().reverse() : midis;
    const now = ctx.currentTime + 0.006;
    const vol = accent ? 0.085 : 0.052;
    const dur = accent ? 0.36 : 0.22;
    ordered.forEach((m, i) => pluckTone(ctx, midiToHz(m), now + i * 0.014, dur, vol, 'g'));
  }

  // Horizontal fretboard SVG matching AChord Guitar Chart (amber dots + barre bars + O/X right)
  function fretboardSvg(frets, opts) {
    const { barre = null, compact = false, showLabels = true, fingerNums = false } = opts || {};
    const nStr = frets.length;
    const posFrets = frets.filter(x => x > 0);
    const hi = posFrets.length ? Math.max(...posFrets) : 0;
    const lo = posFrets.length ? Math.min(...posFrets) : 1;
    const base = (hi > 4 || lo >= 3) ? lo : 1;
    const nFrets = Math.max(4, hi - base + 1);

    const dy = compact ? 10 : 16;
    const dx = compact ? 14 : 26;
    const x0 = compact ? (base > 1 ? 21 : 7) : (showLabels ? 24 : 12);
    const y0 = compact ? 7 : 18;
    const w = nFrets * dx;
    const h = (nStr - 1) * dy;
    const vw = x0 + w + (compact ? 14 : 24);
    const vh = y0 + h + (compact ? 7 : 16);
    const labels = nStr === 4 ? ['G', 'C', 'E', 'A'] : ['E', 'A', 'D', 'G', 'B', 'E'];

    let s = '';
    for (let r = 0; r < nStr; r++) {
      const y = y0 + r * dy;
      s += `<line x1="${x0}" y1="${y}" x2="${x0 + w}" y2="${y}" class="lc-str"/>`;
    }
    for (let c = 0; c <= nFrets; c++) {
      const x = x0 + c * dx;
      const isNut = c === 0 && base === 1;
      s += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + h}" class="${isNut ? 'lc-nut' : 'lc-fret'}"/>`;
    }
    if (base > 1) {
      s += `<text x="${compact ? x0 - 4 : x0 + dx / 2}" y="${compact ? y0 + 7 : y0 - 6}" font-size="${compact ? 7.6 : 10}" font-weight="${compact ? 500 : 600}" stroke="none" text-anchor="${compact ? 'end' : 'middle'}" class="lc-txt">${base}fr</text>`;
    }
    if (showLabels && !compact) {
      for (let r = 0; r < nStr; r++) {
        const si = nStr - 1 - r;
        const y = y0 + r * dy;
        s += `<text x="${x0 - 11}" y="${y + 3.5}" font-size="9.5" font-weight="500" stroke="none" text-anchor="middle" class="lc-soft">${labels[si]}</text>`;
      }
    }

    // Amber barre bar if present
    let barreCovered = null;
    if (barre && barre.fret >= base && barre.fret <= base + nFrets - 1) {
      const bx = x0 + (barre.fret - base + 0.5) * dx;
      const rTop = nStr - 1 - barre.to;
      const rBot = nStr - 1 - barre.from;
      const by1 = y0 + rTop * dy;
      const by2 = y0 + rBot * dy;
      const bw = compact ? 6.8 : 12.2;
      s += `<rect x="${bx - bw / 2}" y="${by1 - bw / 2}" width="${bw}" height="${(by2 - by1) + bw}" rx="${bw / 2}" stroke="none" class="lc-dot"/>`;
      barreCovered = new Set();
      for (let si = barre.from; si <= barre.to; si++) {
        if (frets[si] === barre.fret) barreCovered.add(si);
      }
      if (fingerNums && !compact) {
        s += `<text x="${bx}" y="${(by1 + by2) / 2 + 3.5}" font-size="9" font-weight="600" stroke="none" text-anchor="middle" class="lc-dot-txt">1</text>`;
      }
    }

    const fMap = (fingerNums && typeof window.fingers === 'function') ? window.fingers(frets) : null;
    for (let r = 0; r < nStr; r++) {
      const si = nStr - 1 - r;
      const v = frets[si];
      const y = y0 + r * dy;
      if (v > 0) {
        if (barreCovered && barreCovered.has(si)) continue;
        const cx = x0 + (v - base + 0.5) * dx;
        const rad = compact ? 3.5 : 6.4;
        s += `<circle cx="${cx}" cy="${y}" r="${rad}" stroke="none" class="lc-dot"/>`;
        if (fMap && fMap[si] && !compact) {
          s += `<text x="${cx}" y="${y + 3.3}" font-size="8.8" font-weight="600" stroke="none" text-anchor="middle" class="lc-dot-txt">${fMap[si]}</text>`;
        }
      } else {
        s += `<text x="${x0 + w + (compact ? 7.5 : 13)}" y="${y + (compact ? 3 : 4)}" font-size="${compact ? 8.5 : 12}" font-weight="${v === 0 ? '500' : '600'}" stroke="none" text-anchor="middle" class="${v === 0 ? 'lc-open' : 'lc-mute'}">${v === 0 ? '○' : '×'}</text>`;
      }
    }
    return `<svg class="lc-svg${compact ? ' is-compact' : ''}" viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}" aria-hidden="true">${s}</svg>`;
  }

  function pianoSvg(notes, opts) {
    const { compact = false, interactive = false, activeMidi = -1, baseMidi = 48 } = opts || {};
    const active = new Set(notes);
    const octaves = 2;
    const wW = compact ? 8.5 : 22;
    const wH = compact ? 34 : 84;
    const bW = compact ? 5.2 : 13.5;
    const bH = compact ? 21 : 51;
    const vw = octaves * 7 * wW + 2;
    const vh = wH + 2;
    const WHITE = [0, 2, 4, 5, 7, 9, 11];
    const BLACK = [[0, 1], [1, 3], [3, 6], [4, 8], [5, 10]];

    let whites = '';
    let blacks = '';
    for (let o = 0; o < octaves; o++) {
      WHITE.forEach((pc, wi) => {
        const rel = o * 12 + pc;
        const midi = baseMidi + rel;
        const x = 1 + (o * 7 + wi) * wW;
        const on = active.has(rel) || activeMidi === midi;
        const isPlay = activeMidi === midi;
        const fill = isPlay ? '#D84A04' : (on ? '#FF9F05' : '#FFFFFF');
        const stroke = on ? '#B86D00' : '#2C2620';
        const attr = interactive ? ` class="lk-key" data-midi="${midi}" tabindex="0" role="button" aria-label="Note ${CHROM[pc]}"` : '';
        whites += `<rect x="${x}" y="1" width="${wW}" height="${wH}" rx="${compact ? 1 : 2}" fill="${fill}" stroke="${stroke}" stroke-width="${compact ? 0.7 : 1}"${attr}/>`;
        if (interactive && !compact && wi === 0) {
          whites += `<text x="${x + wW / 2}" y="${wH - 7}" font-size="9" text-anchor="middle" fill="${on ? '#17130F' : '#6F6A63'}" pointer-events="none">C${o + 3}</text>`;
        }
      });
      BLACK.forEach(([wi, pc]) => {
        const rel = o * 12 + pc;
        const midi = baseMidi + rel;
        const x = 1 + (o * 7 + wi + 1) * wW - bW / 2;
        const on = active.has(rel) || activeMidi === midi;
        const isPlay = activeMidi === midi;
        const fill = isPlay ? '#D84A04' : (on ? '#FF9F05' : '#17130F');
        const stroke = on ? '#B86D00' : '#17130F';
        const attr = interactive ? ` class="lk-key" data-midi="${midi}" tabindex="0" role="button" aria-label="Note ${CHROM[pc]}"` : '';
        blacks += `<rect x="${x}" y="1" width="${bW}" height="${bH}" rx="${compact ? 0.8 : 2}" fill="${fill}" stroke="${stroke}" stroke-width="${compact ? 0.6 : 1}"${attr}/>`;
      });
    }
    return `<svg class="lc-piano${compact ? ' is-compact' : ''}" viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}">${whites}${blacks}</svg>`;
  }

  function renderChordDiagram(name, inst, compact, fingerNums) {
    if (inst === 'p') {
      return pianoSvg(getPianoVoicing(name).notes, { compact });
    }
    if (inst === 'u') {
      return fretboardSvg(getUkeShape(name), { compact, showLabels: !compact, fingerNums });
    }
    const g = getGuitarShape(name);
    return fretboardSvg(g.f, { barre: g.barre || null, compact, showLabels: !compact, fingerNums });
  }

  function buildProgressionChords(key, romanList) {
    const ri = rootIdx(key);
    const scale = [0, 2, 4, 5, 7, 9, 11];
    const map = {
      I: { d: 0, q: '' }, ii: { d: 1, q: 'm' }, iii: { d: 2, q: 'm' },
      IV: { d: 3, q: '' }, V: { d: 4, q: '' }, vi: { d: 5, q: 'm' }, vii: { d: 6, q: 'dim' }
    };
    return romanList.map(r => {
      const m = map[r];
      const pc = (ri + scale[m.d]) % 12;
      const rootName = FLAT_KEYS.has(key) ? FLAT_DISPLAY[pc] : CHROM[pc];
      return { roman: r, chord: rootName + m.q, canonical: CHROM[pc] + m.q };
    });
  }

  function displayChordName(root, qual) {
    const meta = getQualMeta(qual);
    return root + meta.suffix;
  }

  function instBarHtml() {
    return `<div class="lr-seg" role="tablist" aria-label="Instrument">
      <button type="button" data-la="inst" data-v="g" aria-pressed="${state.inst === 'g'}">Guitar</button>
      <button type="button" data-la="inst" data-v="u" aria-pressed="${state.inst === 'u'}">Ukulele</button>
      <button type="button" data-la="inst" data-v="p" aria-pressed="${state.inst === 'p'}">Piano</button>
    </div>`;
  }

  function renderChartsHtml() {
    const sel = getChordNotes(state.selectedChord);
    const dispSel = state.selectedChord.replace(/aug$/, '+');
    const rootsToShow = state.chartRoot === 'ALL' ? ROOTS : [state.chartRoot];

    const rootBtns = ['ALL', ...ROOTS].map(r => {
      const label = r === 'ALL' ? 'All keys' : r;
      return `<button type="button" data-la="chartRoot" data-v="${r}" aria-pressed="${state.chartRoot === r}">${label}</button>`;
    }).join('');

    const legend = state.inst === 'p'
      ? 'Highlighted amber keys show the notes to press.'
      : '○ = open string · × = muted string · Orange bar = barre finger';

    let gridHtml = '';
    if (state.chartRoot === 'ALL') {
      const isPiano = state.inst === 'p';
      const head = `<thead><tr class="lc-head"><th class="lc-root-cell">Key</th>${QUAL_DEFS.map(q => `<th class="lc-q-head">${q.label}</th>`).join('')}</tr></thead>`;
      const rows = rootsToShow.map(r => {
        const alt = FLAT_NAMES[r] ? `<small>${FLAT_NAMES[r]}</small>` : '';
        const cells = QUAL_DEFS.map(q => {
          const canon = r + q.key;
          const disp = displayChordName(r, q.key);
          const active = state.selectedChord === canon ? ' is-active' : '';
          return `<td class="lc-td"><button type="button" class="lc-cell${active}" data-la="pickChord" data-c="${canon}" aria-label="Play ${disp}">
            <span class="lc-name">${disp}</span>
            ${renderChordDiagram(canon, state.inst, true, false)}
          </button></td>`;
        }).join('');
        return `<tr><th class="lc-root-cell" scope="row"><span>${r}</span>${alt}</th>${cells}</tr>`;
      }).join('');
      const pct = Math.round(state.chartZoom * 100);
      gridHtml = `<div class="lc-toolbar">
        <span class="lc-zoom-hint">Pinch or use buttons to zoom</span>
        <div class="lc-zoom-ctrl" role="group" aria-label="Chord chart zoom">
          <button type="button" data-la="chartZoomOut" aria-label="Zoom out"${state.chartZoom <= ZOOM_MIN + 0.001 ? ' disabled' : ''}>&minus;</button>
          <button type="button" class="lc-zoom-val" data-la="chartZoomReset" title="Reset zoom to 100%" aria-label="Reset zoom, currently ${pct}%">${pct}%</button>
          <button type="button" data-la="chartZoomIn" aria-label="Zoom in"${state.chartZoom >= ZOOM_MAX - 0.001 ? ' disabled' : ''}>+</button>
        </div>
      </div>
      <div class="lc-scroll" style="--lc-zoom:${state.chartZoom}"><table class="lc-matrix${isPiano ? ' is-piano' : ''}">${head}<tbody>${rows}</tbody></table></div>`;
    } else {
      const r = state.chartRoot;
      gridHtml = `<div class="lc-cards">${QUAL_DEFS.map(q => {
        const canon = r + q.key;
        const disp = displayChordName(r, q.key);
        const info = getChordNotes(canon);
        const active = state.selectedChord === canon ? ' is-active' : '';
        return `<button type="button" class="lc-big-card${active}" data-la="pickChord" data-c="${canon}" aria-label="Play ${disp}">
          <div class="lc-big-top"><strong>${disp}</strong><span>${q.label}</span></div>
          <div class="lc-big-dia">${renderChordDiagram(canon, state.inst, false, true)}</div>
          <div class="lc-big-notes">${info.labels.join(' – ')}</div>
        </button>`;
      }).join('')}</div>`;
    }

    return `
      <div class="lr-head">
        <div>
          <h2>${state.inst === 'p' ? 'Piano' : (state.inst === 'u' ? 'Ukulele' : 'Guitar')} Chord Chart</h2>
          <p class="lr-sub">${legend}</p>
        </div>
        ${instBarHtml()}
      </div>

      <div class="lr-spotlight">
        <div class="lr-spot-dia">${renderChordDiagram(state.selectedChord, state.inst, false, true)}</div>
        <div class="lr-spot-info">
          <div class="lr-spot-kicker">${sel.meta.label} chord · ${sel.meta.deg}</div>
          <h3>${esc(dispSel)}${FLAT_NAMES[sel.root] ? ` <span class="lr-enh">(${FLAT_NAMES[sel.root]}${sel.meta.suffix})</span>` : ''}</h3>
          <p class="lr-spot-notes">Notes: <strong>${sel.labels.join(' · ')}</strong></p>
          <p class="lr-spot-feel">${sel.meta.feel}</p>
          <div class="lr-actions">
            <button type="button" class="lr-primary" data-la="playSel">Play chord</button>
            <button type="button" data-la="arpSel">Note by note</button>
          </div>
        </div>
      </div>

      <div class="lr-filter-bar" role="group" aria-label="Filter by root note">${rootBtns}</div>
      ${gridHtml}
    `;
  }

  function renderBasicsHtml() {
    const r = state.basicRoot;
    const allBasics = [...QUAL_DEFS.filter(q => ['', 'm', '7', 'maj7', 'm7', 'sus4', 'dim', 'aug'].includes(q.key)), ...EXTRA_BASICS];
    const rootBtns = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map(k =>
      `<button type="button" data-la="basicRoot" data-v="${k}" aria-pressed="${state.basicRoot === k}">${k}</button>`
    ).join('');

    const cards = allBasics.map(q => {
      const canon = r + q.key;
      const disp = r + q.suffix;
      const info = getChordNotes(canon);
      return `<article class="lr-lesson-card">
        <div class="lr-lc-head">
          <div>
            <h3>${esc(disp)} <small>${q.label}</small></h3>
            <div class="lr-meta">Formula: ${q.deg} · Notes: ${info.labels.join(' – ')}</div>
          </div>
          <button type="button" class="lr-play-btn" data-la="playBasic" data-c="${canon}">Play</button>
        </div>
        <div class="lr-lc-body">
          <div class="lr-lc-dia">${renderChordDiagram(canon, state.inst, false, true)}</div>
          <p>${q.feel}.</p>
        </div>
      </article>`;
    }).join('');

    return `
      <div class="lr-head">
        <div>
          <h2>Chord Basics</h2>
          <p class="lr-sub">Every chord starts from a root note. Tap Play on the same root to hear how each quality changes the mood.</p>
        </div>
        ${instBarHtml()}
      </div>
      <div class="lr-rule-strip">
        <div><strong>Major vs. Minor</strong><span>Moving the 3rd note down one half step turns a bright Major chord into a soft Minor chord.</span></div>
        <div><strong>7th chords</strong><span>Adding a 7th note creates warmth (maj7), mellow color (m7), or forward pull (dominant 7).</span></div>
        <div><strong>Sus chords</strong><span>Replacing the 3rd with the 2nd or 4th gives an open sound that rings smoothly over melodies.</span></div>
      </div>
      <div class="lr-filter-bar" role="group" aria-label="Compare chord root">
        <span class="lr-filter-lbl">Root note:</span>${rootBtns}
      </div>
      <div class="lr-basic-grid">${cards}</div>
    `;
  }

  function renderProgressionsHtml() {
    const keyBtns = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map(k =>
      `<button type="button" data-la="progKey" data-v="${k}" aria-pressed="${state.progKey === k}">${k}</button>`
    ).join('');

    const cards = PROGRESSIONS.map((p, pi) => {
      const chords = buildProgressionChords(state.progKey, p.roman);
      const isPlaying = state.progPlaying === pi;
      const chordRow = chords.map((ch, ci) => {
        const hi = isPlaying && state.progStep === ci ? ' is-playing' : '';
        return `<button type="button" class="lr-prog-chord${hi}" data-la="playOne" data-c="${ch.canonical}">
          <span class="lr-roman">${ch.roman}</span>
          <strong>${ch.chord}</strong>
          ${renderChordDiagram(ch.canonical, state.inst, true, false)}
        </button>`;
      }).join('');
      return `<article class="lr-prog-card">
        <div class="lr-lc-head">
          <div>
            <h3>${p.name} <small>in ${state.progKey}</small></h3>
            <p class="lr-prog-desc">${p.desc}</p>
          </div>
          <button type="button" class="${isPlaying ? 'lr-stop-btn' : 'lr-primary'}" data-la="toggleProg" data-pi="${pi}">${isPlaying ? 'Stop' : 'Play loop'}</button>
        </div>
        <div class="lr-prog-row">${chordRow}</div>
      </article>`;
    }).join('');

    return `
      <div class="lr-head">
        <div>
          <h2>Common Chord Progressions</h2>
          <p class="lr-sub">Switch keys to see the matching chords, tap any chord to hear it, or play the full loop.</p>
        </div>
        ${instBarHtml()}
      </div>
      <div class="lr-filter-bar" role="group" aria-label="Choose key">
        <span class="lr-filter-lbl">Key:</span>${keyBtns}
      </div>
      <div class="lr-prog-list">${cards}</div>
    `;
  }

  function renderScalesHtml() {
    const def = SCALE_DEFS[state.scaleType];
    const ri = rootIdx(state.scaleRoot);
    const useFlat = FLAT_KEYS.has(state.scaleRoot);
    const names = useFlat ? FLAT_DISPLAY : CHROM;
    const relNotes = def.iv.map(v => (ri + v) % 12);
    const fullNotes = [...relNotes, relNotes[0] + 12]; // include octave for piano visual
    const scaleMidis = def.iv.map(v => 48 + ri + v).concat([48 + ri + 12]);
    const labels = def.iv.map(v => names[(ri + v) % 12]);

    const rootBtns = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].map(k =>
      `<button type="button" data-la="scaleRoot" data-v="${k}" aria-pressed="${state.scaleRoot === k}">${k}</button>`
    ).join('');
    const typeBtns = Object.entries(SCALE_DEFS).map(([k, v]) =>
      `<button type="button" data-la="scaleType" data-v="${k}" aria-pressed="${state.scaleType === k}">${v.label}</button>`
    ).join('');

    // Diatonic chords in the chosen major/minor key
    const chordQuals = state.scaleType === 'minor' || state.scaleType === 'minPent'
      ? { iv: [0, 2, 3, 5, 7, 8, 10], rom: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'], q: ['m', 'dim', '', 'm', 'm', '', ''] }
      : { iv: [0, 2, 4, 5, 7, 9, 11], rom: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], q: ['', 'm', 'm', '', '', 'm', 'dim'] };

    const diatonicHtml = chordQuals.iv.map((semi, idx) => {
      const pc = (ri + semi) % 12;
      const n = names[pc];
      const canon = CHROM[pc] + chordQuals.q[idx];
      const disp = n + chordQuals.q[idx];
      return `<button type="button" class="lr-dia-chord" data-la="playOne" data-c="${canon}">
        <span>${chordQuals.rom[idx]}</span>
        <strong>${disp}</strong>
      </button>`;
    }).join('');

    return `
      <div class="lr-head">
        <div>
          <h2>Scales &amp; Keys</h2>
          <p class="lr-sub">Tap any piano key to hear a note, or play the full scale to train your ear.</p>
        </div>
        <div class="lr-actions">
          <button type="button" class="lr-primary" data-la="playScale">Play scale</button>
        </div>
      </div>

      <div class="lr-filter-bar" role="group" aria-label="Scale root">
        <span class="lr-filter-lbl">Root:</span>${rootBtns}
      </div>
      <div class="lr-filter-bar" role="group" aria-label="Scale type">
        <span class="lr-filter-lbl">Scale:</span>${typeBtns}
      </div>

      <div class="lr-scale-stage">
        <div class="lr-scale-meta">
          <h3>${state.scaleRoot} ${def.label}</h3>
          <div class="lr-meta">Pattern: ${def.steps}</div>
          <p>${def.desc}</p>
        </div>
        <div class="lr-note-strip">${labels.map((lbl, i) => `<button type="button" class="lr-note-btn" data-la="playMidi" data-m="${scaleMidis[i]}"><small>${i + 1}</small><strong>${lbl}</strong></button>`).join('')}</div>
        <div class="lr-piano-wrap">${pianoSvg(fullNotes.map(n => n % 24), { compact: false, interactive: true, activeMidi: state.scaleActiveMidi, baseMidi: 48 })}</div>
      </div>

      <div class="lr-subhead">
        <h3>Chords that fit in ${state.scaleRoot} ${chordQuals.rom[0] === 'i' ? 'Minor' : 'Major'}</h3>
        <p>Click any chord below to hear how naturally these chords belong together.</p>
      </div>
      <div class="lr-diatonic-row">${diatonicHtml}</div>
    `;
  }

  function renderReadingHtml() {
    const strums = STRUM_PATTERNS.map((st, idx) => {
      const playing = state.strumPlaying === idx;
      const cells = st.slots.map((sym, si) => {
        const hi = playing && state.strumStep === si ? ' is-playing' : '';
        const lbl = sym === '-' ? '·' : (sym === 'D' ? '↓' : (sym === 'd' ? '↓' : '↑'));
        const txt = sym === '-' ? 'rest' : (sym === 'D' ? 'Down' : (sym === 'd' ? 'down' : 'Up'));
        return `<div class="lr-beat${hi}${sym === '-' ? ' is-rest' : ''}${sym === 'D' ? ' is-acc' : ''}"><strong>${lbl}</strong><span>${txt}</span></div>`;
      }).join('');
      return `<article class="lr-strum-card">
        <div class="lr-lc-head">
          <div>
            <h3>${st.name} <small>${st.time} · ${st.bpm} BPM</small></h3>
            <p class="lr-prog-desc">${st.tip}</p>
          </div>
          <button type="button" class="${playing ? 'lr-stop-btn' : 'lr-primary'}" data-la="toggleStrum" data-si="${idx}">${playing ? 'Stop' : 'Play beat'}</button>
        </div>
        <div class="lr-beat-row">${cells}</div>
      </article>`;
    }).join('');

    const capoRows = CAPO_ROWS.map(r =>
      `<tr><td><strong>${r.key}</strong></td><td>Fret ${r.capo}</td><td>${r.shapes}</td></tr>`
    ).join('');

    return `
      <div class="lr-head">
        <div>
          <h2>Rhythm &amp; Reading Charts</h2>
          <p class="lr-sub">Quick reference for reading guitar diagrams, basic strumming patterns, and using a capo.</p>
        </div>
      </div>

      <section class="lr-guide-box">
        <div class="lr-guide-dia">
          ${fretboardSvg([1, 3, 3, 2, 1, 1], { barre: { fret: 1, from: 0, to: 5 }, compact: false, showLabels: true, fingerNums: true })}
          <div class="lr-meta" style="margin-top:8px">Example: F Major barre chord</div>
        </div>
        <div class="lr-guide-list">
          <h3>How to read a horizontal chord chart</h3>
          <dl>
            <dt>Left thick bar (nut)</dt><dd>The top end of the guitar neck (fret 0). When a shape starts higher up, a label like <strong>3fr</strong> or <strong>4fr</strong> marks the starting fret.</dd>
            <dt>6 horizontal lines</dt><dd>Strings from thinnest high <strong>E</strong> (top) down to thickest low <strong>E</strong> (bottom).</dd>
            <dt>Amber dots &amp; numbers</dt><dd>Where to press. Numbers mean fingers: 1 index, 2 middle, 3 ring, 4 pinky.</dd>
            <dt>Orange vertical bar</dt><dd>A barre — press all covered strings flat with one index finger.</dd>
            <dt>○ and × on the right</dt><dd><strong>○</strong> means strum that string open. <strong>×</strong> means mute or skip that string.</dd>
          </dl>
        </div>
      </section>

      <div class="lr-subhead">
        <h3>Essential strumming patterns</h3>
        <p>Start slowly and keep your strumming hand moving up and down steadily with the beat.</p>
      </div>
      <div class="lr-strum-list">${strums}</div>

      <div class="lr-subhead">
        <h3>Quick Capo Cheat Sheet</h3>
        <p>Want to avoid tricky barre chords? Put a capo on the fret below and play easy open shapes.</p>
      </div>
      <div class="lr-table-wrap">
        <table class="lr-table">
          <thead><tr><th>Song Key</th><th>Capo</th><th>Easy Shapes</th></tr></thead>
          <tbody>${capoRows}</tbody>
        </table>
      </div>
    `;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function prettyChord(name) {
    return String(name || '').replace(/aug$/, '+');
  }

  function buildGameOptions(target, pool) {
    const t = parseChord(target);
    const sameRoot = pool.filter(c => c !== target && parseChord(c).root === t.root);
    const sameQual = pool.filter(c => c !== target && parseChord(c).qual === t.qual && parseChord(c).root !== t.root);
    const rest = pool.filter(c => c !== target && !sameRoot.includes(c) && !sameQual.includes(c));
    const picks = [target];
    for (const bucket of [shuffle(sameRoot), shuffle(sameQual), shuffle(rest)]) {
      for (const item of bucket) {
        if (picks.length >= 4) break;
        if (!picks.includes(item)) picks.push(item);
      }
      if (picks.length >= 4) break;
    }
    return shuffle(picks);
  }

  function nextGameQuestion(playNow) {
    const g = state.game;
    const pool = GAME_POOLS[g.level] || GAME_POOLS.starter;
    const candidates = pool.filter(c => !g.recent.includes(c));
    const pickFrom = candidates.length ? candidates : pool;
    const target = pickFrom[Math.floor(Math.random() * pickFrom.length)];
    g.target = target;
    g.recent = [...g.recent.slice(-4), target];
    g.options = buildGameOptions(target, pool);
    g.picked = '';
    g.promptType = g.mode === 'mixed'
      ? (g.round % 2 === 0 ? 'visual' : 'ear')
      : g.mode;
    if (playNow && g.promptType === 'ear') {
      playChord(target, state.inst, false);
    }
  }

  function startGame() {
    stopPlayback();
    const g = state.game;
    g.phase = 'playing';
    g.round = 1;
    g.score = 0;
    g.streak = 0;
    g.roundBestStreak = 0;
    g.missed = [];
    g.recent = [];
    g.saveStatus = '';
    g.saveError = '';
    nextGameQuestion(true);
  }

  function getCloudState() {
    return (window.aeCloud && typeof window.aeCloud.getState === 'function')
      ? window.aeCloud.getState()
      : null;
  }

  async function loadLeaderboard(ctx, force) {
    const g = state.game;
    if (!window.aeCloud || typeof window.aeCloud.loadQuizLeaderboard !== 'function') return;
    if (g.boardLoading) return;
    if (g.boardLoaded && !force) return;
    g.boardLoading = true;
    g.boardError = '';
    rerender(ctx);
    try {
      const rows = await window.aeCloud.loadQuizLeaderboard();
      g.leaderboard = Array.isArray(rows) ? rows : [];
      g.boardLoaded = true;
    } catch (err) {
      g.boardError = 'Could not load leaderboard right now.';
      console.warn('Quiz leaderboard error:', err);
    } finally {
      g.boardLoading = false;
      if (state.section === 'quiz') rerender(ctx);
    }
  }

  async function saveRoundScore(ctx) {
    const g = state.game;
    const cs = getCloudState();
    if (!cs || !cs.user || !cs.isVerified) return;
    if (!window.aeCloud || typeof window.aeCloud.saveQuizScore !== 'function') return;
    if (g.saveStatus === 'saving' || g.saveStatus === 'saved') return;
    g.saveStatus = 'saving';
    g.saveError = '';
    rerender(ctx);
    try {
      const rows = await window.aeCloud.saveQuizScore({
        roundScore: g.score,
        roundStreak: g.roundBestStreak,
        mode: g.mode,
        level: g.level,
        inst: state.inst
      });
      if (Array.isArray(rows)) {
        g.leaderboard = rows;
        g.boardLoaded = true;
      }
      g.saveStatus = 'saved';
    } catch (err) {
      g.saveStatus = 'error';
      g.saveError = 'Could not save score online. Check your connection and try again.';
      console.warn('Quiz score save error:', err);
    }
    if (state.section === 'quiz') rerender(ctx);
  }

  function finishQuizRound(ctx) {
    const g = state.game;
    g.phase = 'summary';
    g.saveStatus = '';
    g.saveError = '';
    const cs = getCloudState();
    if (cs && cs.user && cs.isVerified) {
      saveRoundScore(ctx);
    } else if (!g.boardLoaded) {
      loadLeaderboard(ctx, false);
    }
  }

  function renderLeaderboardHtml() {
    const g = state.game;
    const cs = getCloudState();
    const user = cs && cs.user ? cs.user : null;
    const verified = Boolean(cs && cs.isVerified);
    const hasCloud = Boolean(window.aeCloud && typeof window.aeCloud.loadQuizLeaderboard === 'function');

    let ctaHtml = '';
    if (hasCloud && !user) {
      ctaHtml = `<div class="lg-auth-bar">
        <span>Sign in to save your score and compete on the leaderboard.</span>
        <button type="button" class="lr-primary" data-la="quizSignIn">Sign in</button>
      </div>`;
    } else if (hasCloud && user && !verified) {
      ctaHtml = `<div class="lg-auth-bar">
        <span>Verify your email to record your score on the leaderboard.</span>
        <button type="button" data-la="quizSignIn">Open account</button>
      </div>`;
    }

    let bodyHtml = '';
    if (g.boardLoading && !g.leaderboard.length) {
      bodyHtml = `<div class="lg-board-empty">Loading leaderboard…</div>`;
    } else if (g.boardError && !g.leaderboard.length) {
      bodyHtml = `<div class="lg-board-empty">${esc(g.boardError)}</div>`;
    } else if (!g.leaderboard.length) {
      bodyHtml = `<div class="lg-board-empty">No scores recorded yet. Finish a round while signed in to take the #1 spot!</div>`;
    } else {
      const myUid = user ? user.uid : '';
      const rows = g.leaderboard.map((row, idx) => {
        const isMe = myUid && row.uid === myUid;
        return `<tr class="${isMe ? 'is-me' : ''}">
          <td class="lg-rank">${idx + 1}</td>
          <td class="lg-player">${esc(row.displayName)}${isMe ? ' <span class="lg-you">You</span>' : ''}</td>
          <td class="lg-num"><strong>${row.bestScore}</strong>/10</td>
          <td class="lg-num">${row.bestStreak}</td>
          <td class="lg-num">${row.totalCorrect}</td>
          <td class="lg-num lg-hide-sm">${row.roundsPlayed}</td>
        </tr>`;
      }).join('');
      bodyHtml = `<div class="lr-table-wrap">
        <table class="lr-table lg-board-table">
          <thead><tr><th>#</th><th>Player</th><th class="lg-num">Best</th><th class="lg-num">Streak</th><th class="lg-num">Total</th><th class="lg-num lg-hide-sm">Rounds</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
    }

    return `<section class="lg-board">
      <div class="lg-board-head">
        <div>
          <h3>Leaderboard</h3>
          <p class="lr-sub">Top players ranked by best round, streak, and total correct chords.</p>
        </div>
        ${hasCloud ? `<button type="button" data-la="quizRefreshBoard"${g.boardLoading ? ' disabled' : ''}>${g.boardLoading ? 'Refreshing…' : 'Refresh'}</button>` : ''}
      </div>
      ${ctaHtml}
      ${bodyHtml}
    </section>`;
  }

  function renderGameHtml() {
    const g = state.game;
    const cs = getCloudState();
    const user = cs && cs.user ? cs.user : null;
    const verified = Boolean(cs && cs.isVerified);
    const modeBtns = [
      { id: 'mixed', label: 'Mixed' },
      { id: 'visual', label: 'Visual' },
      { id: 'ear', label: 'Ear (Sound)' }
    ].map(m => `<button type="button" data-la="gameMode" data-v="${m.id}" aria-pressed="${g.mode === m.id}">${m.label}</button>`).join('');

    const lvlBtns = [
      { id: 'starter', label: 'Starter (14)' },
      { id: 'majmin', label: 'Major & Minor (24)' },
      { id: 'all', label: 'All Shapes (132)' }
    ].map(l => `<button type="button" data-la="gameLevel" data-v="${l.id}" aria-pressed="${g.level === l.id}">${l.label}</button>`).join('');

    const bestLine = `<div class="lg-stats">
      <div><span>Score</span><strong>${g.phase === 'idle' ? '0' : g.score}<small>/${GAME_TOTAL}</small></strong></div>
      <div><span>Streak</span><strong>${g.streak}</strong></div>
      <div><span>Best streak</span><strong>${g.best.streak}</strong></div>
      <div><span>High score</span><strong>${g.best.score}<small>/${GAME_TOTAL}</small></strong></div>
    </div>`;

    if (g.phase === 'idle') {
      return `
        <div class="lr-head">
          <div>
            <h2>Quiz</h2>
            <p class="lr-sub">Spot chords by diagram, train your ear by sound, or mix both in a quick ${GAME_TOTAL}-chord round.</p>
          </div>
          ${instBarHtml()}
        </div>
        ${bestLine}
        <div class="lg-setup">
          <div class="lg-setup-row">
            <span class="lr-filter-lbl">Challenge</span>
            <div class="lr-filter-bar">${modeBtns}</div>
          </div>
          <div class="lg-setup-row">
            <span class="lr-filter-lbl">Chord pool</span>
            <div class="lr-filter-bar">${lvlBtns}</div>
          </div>
          <div class="lg-start-wrap">
            <button type="button" class="lr-primary lg-start-btn" data-la="gameStart">Start ${GAME_TOTAL}-chord quiz</button>
            <p class="lg-hint">Tip: Use keys <strong>1–4</strong> to answer, <strong>R</strong> to replay sound, and <strong>Enter</strong> for next chord.</p>
          </div>
        </div>
        ${renderLeaderboardHtml()}
      `;
    }

    if (g.phase === 'summary') {
      const pct = Math.round((g.score / GAME_TOTAL) * 100);
      const uniqueMissed = [...new Set(g.missed)];
      const reviewHtml = uniqueMissed.length
        ? `<div class="lr-subhead">
            <h3>Practice the chords you missed</h3>
            <p>Tap any card below to hear it and lock the shape into memory.</p>
          </div>
          <div class="lc-cards">${uniqueMissed.map(c => {
            const info = getChordNotes(c);
            return `<button type="button" class="lc-big-card" data-la="playOne" data-c="${c}">
              <div class="lc-big-top"><strong>${esc(prettyChord(c))}</strong><span>${info.meta.label}</span></div>
              <div class="lc-big-dia">${renderChordDiagram(c, state.inst, false, true)}</div>
              <div class="lc-big-notes">${info.labels.join(' – ')}</div>
            </button>`;
          }).join('')}</div>`
        : `<div class="lg-perfect"><strong>Clean sweep!</strong> You matched all ${GAME_TOTAL} chords. Try a harder pool or switch to Ear mode.</div>`;

      let saveNoteHtml = '';
      if (user && verified) {
        if (g.saveStatus === 'saving') {
          saveNoteHtml = `<div class="lg-save-note">Saving your score to the leaderboard…</div>`;
        } else if (g.saveStatus === 'saved') {
          saveNoteHtml = `<div class="lg-save-note is-ok">Score saved to the leaderboard!</div>`;
        } else if (g.saveStatus === 'error') {
          saveNoteHtml = `<div class="lg-save-note is-err">${esc(g.saveError)} <button type="button" data-la="quizRetrySave">Retry</button></div>`;
        }
      } else if (window.aeCloud && !user) {
        saveNoteHtml = `<div class="lg-save-note">Want to record this score and compete? <button type="button" data-la="quizSignIn">Sign in</button></div>`;
      }

      return `
        <div class="lr-head">
          <div>
            <h2>Quiz Complete</h2>
            <p class="lr-sub">${pct >= 90 ? 'Sharp ears and eyes!' : pct >= 60 ? 'Solid progress — replay any tricky chords below.' : 'Good warm-up! Review the shapes below and run another round.'}</p>
          </div>
          ${instBarHtml()}
        </div>
        <div class="lg-summary">
          <div class="lg-score-big">${g.score}<span>/${GAME_TOTAL}</span></div>
          <div class="lg-score-meta">${pct}% accuracy · Round streak ${g.roundBestStreak} · Best streak ${g.best.streak}</div>
          ${saveNoteHtml}
          <div class="lr-actions" style="justify-content:center;margin-top:16px">
            <button type="button" class="lr-primary" data-la="gameStart">Play again</button>
            <button type="button" data-la="gameSetup">Change mode</button>
          </div>
        </div>
        ${reviewHtml}
        ${renderLeaderboardHtml()}
      `;
    }

    // Active question phase
    const answered = !!g.picked;
    const isRight = answered && g.picked === g.target;
    const showDia = g.promptType === 'visual' || answered;
    const targetInfo = getChordNotes(g.target);
    const pctDone = Math.round(((g.round - (answered ? 0 : 1)) / GAME_TOTAL) * 100);

    const promptBody = showDia
      ? `<div class="lg-dia${state.inst === 'p' ? ' is-piano' : ''}">${renderChordDiagram(g.target, state.inst, false, answered)}</div>`
      : `<button type="button" class="lg-ear-pad" data-la="gameReplay" aria-label="Play mystery chord again">
          <svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
          </svg>
          <strong>Listen to the chord</strong>
          <span>Tap to replay</span>
        </button>`;

    const optsHtml = g.options.map((opt, idx) => {
      let cls = 'lg-opt';
      if (answered) {
        if (opt === g.target) cls += ' is-correct';
        else if (opt === g.picked) cls += ' is-wrong';
        else cls += ' is-dim';
      }
      const meta = getChordNotes(opt).meta;
      return `<button type="button" class="${cls}" data-la="gameAnswer" data-c="${opt}"${answered ? ' disabled' : ''}>
        <span class="lg-opt-key">${idx + 1}</span>
        <strong>${esc(prettyChord(opt))}</strong>
        <small>${meta.label}</small>
      </button>`;
    }).join('');

    const feedbackHtml = answered
      ? `<div class="lg-feedback ${isRight ? 'is-ok' : 'is-no'}">
          <div>
            <strong>${isRight ? 'Correct!' : `That was ${esc(prettyChord(g.target))}`}</strong>
            <span>${targetInfo.meta.label} · Notes: ${targetInfo.labels.join(' · ')}</span>
          </div>
          <button type="button" class="lr-primary" data-la="gameNext">${g.round >= GAME_TOTAL ? 'See results' : 'Next chord'}</button>
        </div>`
      : '';

    return `
      <div class="lr-head">
        <div>
          <h2>Quiz</h2>
          <p class="lr-sub">${g.promptType === 'visual' ? 'Which chord matches this diagram?' : 'Listen closely — which chord is playing?'}</p>
        </div>
        <div class="lr-actions">
          ${instBarHtml()}
          <button type="button" data-la="gameSetup">Options</button>
        </div>
      </div>
      ${bestLine}
      <div class="lg-progress"><div class="lg-progress-bar" style="width:${pctDone}%"></div></div>
      <div class="lg-stage">
        <div class="lg-stage-top">
          <span class="lg-tag">${g.promptType === 'visual' ? 'Visual clue' : 'Ear clue'}</span>
          <span class="lg-round">Chord ${g.round} of ${GAME_TOTAL}</span>
        </div>
        <div class="lg-prompt">${promptBody}</div>
        <div class="lr-actions" style="justify-content:center;margin-top:6px">
          <button type="button" data-la="gameReplay">${g.promptType === 'visual' && !answered ? 'Play hint' : 'Replay sound'}</button>
          <button type="button" data-la="gameArp">Note by note</button>
        </div>
      </div>
      <div class="lg-options">${optsHtml}</div>
      ${feedbackHtml}
    `;
  }

  function renderBody() {
    if (state.section === 'quiz') return renderGameHtml();
    if (state.section === 'basics') return renderBasicsHtml();
    if (state.section === 'progressions') return renderProgressionsHtml();
    if (state.section === 'scales') return renderScalesHtml();
    if (state.section === 'reading') return renderReadingHtml();
    return renderChartsHtml();
  }

  function renderNavHtml(compact) {
    return `<div class="lr-nav${compact ? ' is-mobile' : ''}" role="tablist" aria-label="Learn topics">${SECTIONS.map(sec =>
      `<button type="button" class="lr-nav-btn" data-la="section" data-s="${sec.id}" aria-pressed="${state.section === sec.id}">
        <strong>${sec.title}</strong>${compact ? '' : `<small>${sec.sub}</small>`}
      </button>`
    ).join('')}</div>`;
  }

  const boundGestureContainers = new WeakSet();
  let lastPinchEnd = 0;

  function getScrollParent(el) {
    let cur = el && el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const ov = getComputedStyle(cur).overflowY;
      if ((ov === 'auto' || ov === 'scroll') && cur.scrollHeight > cur.clientHeight + 1) return cur;
      cur = cur.parentElement;
    }
    return window;
  }

  function updateZoomUi(scroller, z) {
    const pct = Math.round(z * 100);
    const root = scroller.parentElement || document;
    const valBtn = root.querySelector('[data-la="chartZoomReset"]');
    const outBtn = root.querySelector('[data-la="chartZoomOut"]');
    const inBtn = root.querySelector('[data-la="chartZoomIn"]');
    if (valBtn) {
      valBtn.textContent = pct + '%';
      valBtn.setAttribute('aria-label', 'Reset zoom, currently ' + pct + '%');
    }
    if (outBtn) outBtn.disabled = z <= ZOOM_MIN + 0.001;
    if (inBtn) inBtn.disabled = z >= ZOOM_MAX - 0.001;
  }

  function applyChartZoom(scroller, rawNext, anchorX, anchorY) {
    const next = clampZoom(rawNext);
    const prev = state.chartZoom;
    if (!scroller) {
      state.chartZoom = next;
      saveChartZoom(next);
      return;
    }
    if (Math.abs(next - prev) < 0.001) {
      updateZoomUi(scroller, next);
      return;
    }
    const oldRect = scroller.getBoundingClientRect();
    const oldSW = scroller.scrollWidth || 1;
    const useX = Number.isFinite(anchorX) ? anchorX : (oldRect.left + oldRect.width / 2);
    const useY = Number.isFinite(anchorY) ? anchorY : (oldRect.top + Math.min(oldRect.height, window.innerHeight) / 2);
    const fracX = (useX - oldRect.left + scroller.scrollLeft) / oldSW;
    const fracY = oldRect.height > 0 ? (useY - oldRect.top) / oldRect.height : 0;

    state.chartZoom = next;
    scroller.style.setProperty('--lc-zoom', String(next));

    const newRect = scroller.getBoundingClientRect();
    const newSW = scroller.scrollWidth || 1;
    if (Number.isFinite(fracX)) {
      scroller.scrollLeft = Math.max(0, fracX * newSW - (useX - newRect.left));
    }
    if (Number.isFinite(anchorY) && newRect.height > 0) {
      const targetTop = newRect.top + fracY * newRect.height;
      const dy = targetTop - useY;
      if (Math.abs(dy) > 0.5) {
        const sp = getScrollParent(scroller);
        if (sp === window) window.scrollBy(0, dy);
        else sp.scrollTop += dy;
      }
    }
    updateZoomUi(scroller, next);
  }

  function stepZoom(dir, ctx) {
    const cur = state.chartZoom;
    let next = cur;
    if (dir > 0) {
      next = ZOOM_STEPS.find(v => v > cur + 0.005) ?? ZOOM_MAX;
    } else if (dir < 0) {
      for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) {
        if (ZOOM_STEPS[i] < cur - 0.005) { next = ZOOM_STEPS[i]; break; }
      }
    } else {
      next = 1;
    }
    const container = ctx.isDesk ? ctx.paneEl : ctx.listEl;
    const scroller = container ? container.querySelector('.lc-scroll') : null;
    applyChartZoom(scroller, next, undefined, undefined);
    saveChartZoom(state.chartZoom);
  }

  function bindChartGestures(ctx) {
    const container = ctx.isDesk ? ctx.paneEl : ctx.listEl;
    if (!container || boundGestureContainers.has(container)) return;
    boundGestureContainers.add(container);

    let pinch = null;
    const dist = (t) => Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY);

    container.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 2) return;
      const scroller = e.target.closest('.lc-scroll');
      if (!scroller) return;
      const d = dist(e.touches);
      if (d < 8) return;
      pinch = { scroller, startDist: d, startZoom: state.chartZoom };
    }, { passive: true });

    container.addEventListener('touchmove', (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const d = dist(e.touches);
      const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      applyChartZoom(pinch.scroller, pinch.startZoom * (d / pinch.startDist), mx, my);
    }, { passive: false });

    const endPinch = (e) => {
      if (!pinch) return;
      if (e.touches && e.touches.length >= 2) return;
      pinch = null;
      lastPinchEnd = Date.now();
      saveChartZoom(state.chartZoom);
    };
    container.addEventListener('touchend', endPinch, { passive: true });
    container.addEventListener('touchcancel', endPinch, { passive: true });

    let wheelSaveTimer = 0;
    container.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const scroller = e.target.closest('.lc-scroll');
      if (!scroller) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0025);
      applyChartZoom(scroller, state.chartZoom * factor, e.clientX, e.clientY);
      clearTimeout(wheelSaveTimer);
      wheelSaveTimer = setTimeout(() => saveChartZoom(state.chartZoom), 180);
    }, { passive: false });
  }

  function rerender(ctx) {
    const target = ctx.isDesk ? ctx.paneEl : ctx.listEl;
    const prevScroller = (state.section === 'charts' && state.chartRoot === 'ALL' && target) ? target.querySelector('.lc-scroll') : null;
    const savedScrollLeft = prevScroller ? prevScroller.scrollLeft : 0;

    if (ctx.isDesk) {
      if (ctx.listEl) ctx.listEl.innerHTML = renderNavHtml(false);
      if (ctx.paneEl) ctx.paneEl.innerHTML = `<div class="lr-desk-inner">${renderBody()}</div>`;
    } else if (ctx.listEl) {
      ctx.listEl.innerHTML = `<div class="lr-mob-wrap">${renderNavHtml(true)}${renderBody()}</div>`;
    }
    bindChartGestures(ctx);
    if (savedScrollLeft > 0 && target) {
      const nextScroller = target.querySelector('.lc-scroll');
      if (nextScroller) nextScroller.scrollLeft = savedScrollLeft;
    }
    if (state.section === 'quiz' && !state.game.boardLoaded && !state.game.boardLoading && window.aeCloud && typeof window.aeCloud.loadQuizLeaderboard === 'function') {
      loadLeaderboard(ctx, false);
    }
  }

  function startProgression(pi, ctx) {
    stopPlayback();
    const p = PROGRESSIONS[pi];
    if (!p) return;
    const chords = buildProgressionChords(state.progKey, p.roman);
    state.progPlaying = pi;
    state.progStep = 0;
    const tick = () => {
      if (state.progPlaying !== pi) return;
      const ch = chords[state.progStep];
      playChord(ch.canonical, state.inst, false);
      rerender(ctx);
      state.progStep = (state.progStep + 1) % chords.length;
    };
    tick();
    playTimer = setInterval(tick, 1450);
  }

  function startStrum(si, ctx) {
    stopPlayback();
    const st = STRUM_PATTERNS[si];
    if (!st) return;
    state.strumPlaying = si;
    state.strumStep = 0;
    const stepMs = st.time === '6/8' ? Math.round(60000 / st.bpm / 3) : Math.round(60000 / st.bpm / 2);
    const tick = () => {
      if (state.strumPlaying !== si) return;
      const sym = st.slots[state.strumStep];
      if (sym === 'D') playStrumHit(true, false);
      else if (sym === 'd') playStrumHit(false, false);
      else if (sym === 'U' || sym === 'u') playStrumHit(false, true);
      rerender(ctx);
      state.strumStep = (state.strumStep + 1) % st.slots.length;
    };
    tick();
    playTimer = setInterval(tick, stepMs);
  }

  function playCurrentScale(ctx) {
    stopPlayback();
    const def = SCALE_DEFS[state.scaleType];
    const ri = rootIdx(state.scaleRoot);
    const midis = [...def.iv.map(v => 48 + ri + v), 48 + ri + 12];
    let step = 0;
    const go = () => {
      if (step >= midis.length) {
        state.scaleActiveMidi = -1;
        playTimer = 0;
        rerender(ctx);
        return;
      }
      const m = midis[step++];
      state.scaleActiveMidi = m;
      playNote(m, 0.55);
      rerender(ctx);
      playTimer = setTimeout(go, 390);
    };
    go();
  }

  function handleAction(e, ctx) {
    const keyEl = e.target.closest('.lk-key[data-midi]');
    if (keyEl) {
      const midi = Number(keyEl.dataset.midi);
      stopPlayback();
      state.scaleActiveMidi = midi;
      playNote(midi, 0.7);
      rerender(ctx);
      setTimeout(() => {
        if (state.scaleActiveMidi === midi) {
          state.scaleActiveMidi = -1;
          rerender(ctx);
        }
      }, 320);
      return true;
    }

    const b = e.target.closest('[data-la]');
    if (!b) return false;
    const act = b.dataset.la;

    if (act === 'section') {
      stopPlayback();
      state.section = b.dataset.s || 'charts';
      rerender(ctx);
      if (ctx.isDesk && ctx.paneEl) ctx.paneEl.parentElement.scrollTop = 0;
      return true;
    }
    if (act === 'inst') {
      state.inst = b.dataset.v || 'g';
      if (state.section === 'charts' || state.section === 'basics') playChord(state.selectedChord, state.inst, false);
      else if (state.section === 'quiz' && state.game.phase === 'playing' && state.game.target) playChord(state.game.target, state.inst, false);
      rerender(ctx);
      return true;
    }
    if (act === 'quizSignIn') {
      if (typeof ctx.onSignIn === 'function') ctx.onSignIn();
      return true;
    }
    if (act === 'quizRefreshBoard') {
      loadLeaderboard(ctx, true);
      return true;
    }
    if (act === 'quizRetrySave') {
      state.game.saveStatus = '';
      saveRoundScore(ctx);
      return true;
    }
    if (act === 'gameMode') {
      state.game.mode = b.dataset.v || 'mixed';
      rerender(ctx);
      return true;
    }
    if (act === 'gameLevel') {
      state.game.level = b.dataset.v || 'starter';
      rerender(ctx);
      return true;
    }
    if (act === 'gameStart') {
      startGame();
      rerender(ctx);
      return true;
    }
    if (act === 'gameSetup') {
      stopPlayback();
      state.game.phase = 'idle';
      rerender(ctx);
      return true;
    }
    if (act === 'gameReplay') {
      if (state.game.target) playChord(state.game.target, state.inst, false);
      return true;
    }
    if (act === 'gameArp') {
      if (state.game.target) playChord(state.game.target, state.inst, true);
      return true;
    }
    if (act === 'gameAnswer') {
      const g = state.game;
      if (g.phase !== 'playing' || g.picked) return true;
      const choice = b.dataset.c || '';
      g.picked = choice;
      if (choice === g.target) {
        g.score += 1;
        g.streak += 1;
        if (g.streak > g.roundBestStreak) g.roundBestStreak = g.streak;
        if (g.streak > g.best.streak) g.best.streak = g.streak;
        if (g.score > g.best.score) g.best.score = g.score;
        saveGameBest(g.best);
      } else {
        g.streak = 0;
        g.missed.push(g.target);
      }
      playChord(g.target, state.inst, false);
      rerender(ctx);
      return true;
    }
    if (act === 'gameNext') {
      const g = state.game;
      if (g.phase !== 'playing' || !g.picked) return true;
      if (g.round >= GAME_TOTAL) {
        finishQuizRound(ctx);
      } else {
        g.round += 1;
        nextGameQuestion(true);
      }
      rerender(ctx);
      return true;
    }
    if (act === 'chartRoot') {
      state.chartRoot = b.dataset.v || 'ALL';
      if (state.chartRoot !== 'ALL') {
        state.selectedChord = state.chartRoot;
        playChord(state.selectedChord, state.inst, false);
      }
      rerender(ctx);
      return true;
    }
    if (act === 'chartZoomIn') {
      stepZoom(1, ctx);
      return true;
    }
    if (act === 'chartZoomOut') {
      stepZoom(-1, ctx);
      return true;
    }
    if (act === 'chartZoomReset') {
      stepZoom(0, ctx);
      return true;
    }
    if (act === 'pickChord') {
      if (Date.now() - lastPinchEnd < 160) return true;
      state.selectedChord = b.dataset.c || 'A';
      playChord(state.selectedChord, state.inst, false);
      rerender(ctx);
      return true;
    }
    if (act === 'playSel') {
      playChord(state.selectedChord, state.inst, false);
      return true;
    }
    if (act === 'arpSel') {
      playChord(state.selectedChord, state.inst, true);
      return true;
    }
    if (act === 'basicRoot') {
      state.basicRoot = b.dataset.v || 'C';
      playChord(state.basicRoot, state.inst, false);
      rerender(ctx);
      return true;
    }
    if (act === 'playBasic' || act === 'playOne') {
      playChord(b.dataset.c || 'C', state.inst, false);
      return true;
    }
    if (act === 'progKey') {
      stopPlayback();
      state.progKey = b.dataset.v || 'G';
      rerender(ctx);
      return true;
    }
    if (act === 'toggleProg') {
      const pi = Number(b.dataset.pi);
      if (state.progPlaying === pi) { stopPlayback(); rerender(ctx); }
      else startProgression(pi, ctx);
      return true;
    }
    if (act === 'scaleRoot') {
      stopPlayback();
      state.scaleRoot = b.dataset.v || 'C';
      rerender(ctx);
      return true;
    }
    if (act === 'scaleType') {
      stopPlayback();
      state.scaleType = b.dataset.v || 'major';
      rerender(ctx);
      return true;
    }
    if (act === 'playScale') {
      playCurrentScale(ctx);
      return true;
    }
    if (act === 'playMidi') {
      const midi = Number(b.dataset.m);
      stopPlayback();
      state.scaleActiveMidi = midi;
      playNote(midi, 0.7);
      rerender(ctx);
      setTimeout(() => {
        if (state.scaleActiveMidi === midi) {
          state.scaleActiveMidi = -1;
          rerender(ctx);
        }
      }, 320);
      return true;
    }
    if (act === 'toggleStrum') {
      const si = Number(b.dataset.si);
      if (state.strumPlaying === si) { stopPlayback(); rerender(ctx); }
      else startStrum(si, ctx);
      return true;
    }
    return false;
  }

  function handleKey(e, ctx) {
    if (state.section !== 'quiz' || state.game.phase !== 'playing') return false;
    const g = state.game;
    if (/^[1-4]$/.test(e.key) && !g.picked) {
      const opt = g.options[Number(e.key) - 1];
      if (!opt) return false;
      e.preventDefault();
      g.picked = opt;
      if (opt === g.target) {
        g.score += 1;
        g.streak += 1;
        if (g.streak > g.roundBestStreak) g.roundBestStreak = g.streak;
        if (g.streak > g.best.streak) g.best.streak = g.streak;
        if (g.score > g.best.score) g.best.score = g.score;
        saveGameBest(g.best);
      } else {
        g.streak = 0;
        g.missed.push(g.target);
      }
      playChord(g.target, state.inst, false);
      rerender(ctx);
      return true;
    }
    if ((e.key === 'r' || e.key === 'R') && g.target) {
      e.preventDefault();
      playChord(g.target, state.inst, false);
      return true;
    }
    if ((e.key === 'Enter' || e.key === ' ') && g.picked) {
      e.preventDefault();
      if (g.round >= GAME_TOTAL) finishQuizRound(ctx);
      else { g.round += 1; nextGameQuestion(true); }
      rerender(ctx);
      return true;
    }
    return false;
  }

  window.AChordLearn = {
    state,
    render: rerender,
    handleClick: handleAction,
    handleKey,
    stop: stopPlayback,
    // Expose shape map for verification tests
    _guitarShapes: GUITAR_SHAPES,
    _ukeShapes: UKE_SHAPES
  };
})();
