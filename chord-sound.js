// Shared Web Audio Karplus-Strong plucked-string synthesizer for guitar and ukulele
(function () {
  'use strict';

  const MAX_CACHE_ENTRIES = 56;

  // Shared audio graph state (initialized lazily on first user gesture)
  let sharedCtx = null;
  let masterNode = null;
  let limiterNode = null;
  let reverbNode = null;
  let reverbBus = null;
  let dryBus = null;
  let reverbReadyFor = null;
  let activeVoices = [];
  let cachedCount = 0;

  // Instrument body filter chains (guitar dreadnought vs ukulele concert body)
  const instBuses = { g: null, u: null };

  // LRU cache of rendered AudioBuffers keyed by `${sampleRate}|${inst}|${midi}`
  const noteCache = new Map();

  function getAudioContext() {
    if (!sharedCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      sharedCtx = new AC();
    }
    if (sharedCtx.state === 'suspended') {
      try {
        const res = sharedCtx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
    ensureGraph(sharedCtx);
    return sharedCtx;
  }

  function createRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // Build a light, warm room impulse response once (no external files)
  function buildRoomImpulse(ctx) {
    const sr = ctx.sampleRate;
    const dur = 0.62;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = ctx.createBuffer(2, len, sr);
    const preDelay = Math.floor(sr * 0.011);

    // Subtle early reflections (in ms) for realistic small acoustic room sense
    const earlyMs = [12, 19, 27, 36, 48, 63];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      const rng = createRng(ch === 0 ? 0x51a7c3 : 0x9b2d47);
      let lp = 0;
      for (let i = preDelay; i < len; i++) {
        const t = (i - preDelay) / (len - preDelay);
        const env = Math.pow(1 - t, 3.4) * Math.exp(-t * 2.2);
        const white = rng() * 2 - 1;
        // One-pole lowpass so the room tail stays warm and unobtrusive
        lp = lp + (0.28 - 0.14 * t) * (white - lp);
        data[i] = lp * env * 0.52;
      }
      earlyMs.forEach((ms, idx) => {
        const tap = Math.floor(sr * (ms + (ch ? 1.7 : 0)) / 1000);
        if (tap >= 0 && tap < len) {
          const g = (0.34 / (idx + 1.2)) * (idx % 2 === ch ? 1 : 0.72);
          data[tap] += g;
          if (tap + 1 < len) data[tap + 1] += g * 0.45;
        }
      });
    }
    return buf;
  }

  // Create gentle acoustic body-resonance filter chain per instrument
  function buildBodyBus(ctx, inst, destDry, destRev) {
    const input = ctx.createGain();
    input.gain.value = 1;

    if (inst === 'u') {
      // Concert/tenor ukulele: gentle air cavity + woody midrange + soft nylon top
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 135;
      hp.Q.value = 0.7;

      const air = ctx.createBiquadFilter();
      air.type = 'peaking';
      air.frequency.value = 225;
      air.Q.value = 2.0;
      air.gain.value = 2.6;

      const wood = ctx.createBiquadFilter();
      wood.type = 'peaking';
      wood.frequency.value = 485;
      wood.Q.value = 1.6;
      wood.gain.value = 1.9;

      const mellow = ctx.createBiquadFilter();
      mellow.type = 'peaking';
      mellow.frequency.value = 2750;
      mellow.Q.value = 1.1;
      mellow.gain.value = -2.2;

      const top = ctx.createBiquadFilter();
      top.type = 'lowpass';
      top.frequency.value = 4300;
      top.Q.value = 0.6;

      const revSend = ctx.createGain();
      revSend.gain.value = 0.11;

      input.connect(hp);
      hp.connect(air);
      air.connect(wood);
      wood.connect(mellow);
      mellow.connect(top);
      top.connect(destDry);
      top.connect(revSend);
      revSend.connect(destRev);
    } else {
      // Warm steel-string acoustic guitar: dreadnought air/body + gentle presence
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 68;
      hp.Q.value = 0.7;

      const air = ctx.createBiquadFilter();
      air.type = 'peaking';
      air.frequency.value = 108;
      air.Q.value = 2.1;
      air.gain.value = 2.8;

      const body = ctx.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = 235;
      body.Q.value = 1.5;
      body.gain.value = 3.0;

      const scoop = ctx.createBiquadFilter();
      scoop.type = 'peaking';
      scoop.frequency.value = 620;
      scoop.Q.value = 1.2;
      scoop.gain.value = -1.6;

      const shine = ctx.createBiquadFilter();
      shine.type = 'peaking';
      shine.frequency.value = 2400;
      shine.Q.value = 1.0;
      shine.gain.value = -3.0;

      const top = ctx.createBiquadFilter();
      top.type = 'lowpass';
      top.frequency.value = 3500;
      top.Q.value = 0.65;

      const revSend = ctx.createGain();
      revSend.gain.value = 0.13;

      input.connect(hp);
      hp.connect(air);
      air.connect(body);
      body.connect(scoop);
      scoop.connect(shine);
      shine.connect(top);
      top.connect(destDry);
      top.connect(revSend);
      revSend.connect(destRev);
    }

    return input;
  }

  function ensureGraph(ctx) {
    if (masterNode && reverbReadyFor === ctx) return;
    masterNode = ctx.createGain();
    masterNode.gain.value = 0.86;

    limiterNode = ctx.createDynamicsCompressor();
    limiterNode.threshold.value = -9;
    limiterNode.knee.value = 14;
    limiterNode.ratio.value = 7;
    limiterNode.attack.value = 0.004;
    limiterNode.release.value = 0.16;

    dryBus = ctx.createGain();
    dryBus.gain.value = 1;

    reverbBus = ctx.createGain();
    reverbBus.gain.value = 1;

    reverbNode = ctx.createConvolver();
    reverbNode.buffer = buildRoomImpulse(ctx);
    reverbReadyFor = ctx;

    dryBus.connect(masterNode);
    reverbBus.connect(reverbNode);
    reverbNode.connect(masterNode);
    masterNode.connect(limiterNode);
    limiterNode.connect(ctx.destination);

    instBuses.g = buildBodyBus(ctx, 'g', dryBus, reverbBus);
    instBuses.u = buildBodyBus(ctx, 'u', dryBus, reverbBus);
  }

  // Synthesize a single plucked string using fractional-delay Karplus-Strong into an AudioBuffer
  function synthesizeStringSamples(sampleRate, midi, inst) {
    const isUke = inst === 'u';
    const hz = midiToHz(midi);
    const sr = sampleRate;

    // Natural frequency-dependent sustain (low strings ring noticeably longer)
    const normPitch = Math.max(0, Math.min(1, (Math.log2(hz) - Math.log2(82.41)) / (Math.log2(660) - Math.log2(82.41))));
    const rt60 = isUke
      ? (2.05 - normPitch * 0.72) // ukulele nylon: ~1.3s to ~2.05s
      : (4.85 - normPitch * 2.55); // guitar steel: ~2.3s to ~4.85s

    // Render duration bounded for crisp sustain and phone-friendly memory use
    const dur = isUke
      ? Math.max(1.25, Math.min(2.1, rt60 * 0.92))
      : Math.max(1.75, Math.min(3.35, rt60 * 0.78));
    const totalLen = Math.max(128, Math.floor(sr * dur));

    // One-zero damping filter b (higher = darker/faster treble decay)
    const b = isUke
      ? Math.min(0.49, 0.36 + normPitch * 0.1) // warm nylon damping
      : Math.min(0.48, 0.24 + (1 - normPitch) * 0.06 + normPitch * 0.12); // steel brightness with natural warmth

    // Exact fractional-delay tuning: match phase at fundamental frequency w
    const w = (2 * Math.PI * hz) / sr;
    const D = sr / hz;
    const lpReal = (1 - b) + b * Math.cos(w);
    const lpImag = -b * Math.sin(w);
    const lpDelay = -Math.atan2(lpImag, lpReal) / w;
    const lpMag = Math.hypot(lpReal, lpImag);

    const dRem = D - lpDelay;
    let L = Math.floor(dRem - 0.5);
    if (L < 4) L = 4;
    const eta = dRem - L;

    // 1st-order Thiran allpass matching exact phase at w: H_ap(z) = (C + z^-1)/(1 + C z^-1)
    let C = Math.sin((1 - eta) * w * 0.5) / Math.sin((1 + eta) * w * 0.5);
    if (!Number.isFinite(C)) C = 0;
    if (C > 0.85) C = 0.85;
    if (C < -0.85) C = -0.85;

    // Compensate loop filter attenuation at fundamental so RT60 matches target
    const periods = hz * rt60;
    const rho = Math.pow(0.001, 1 / Math.max(1, periods));
    const loopGain = Math.min(0.99945, rho / Math.max(0.5, lpMag));

    // Build seeded, softly filtered excitation burst
    const rng = createRng((midi * 7919) ^ (isUke ? 0x2c1b : 0x6f35));
    const raw = new Float32Array(L);
    // Lower smoothAlpha = warmer/softer excitation (nylon ukulele and rounded guitar pluck)
    const smoothAlpha = isUke
      ? Math.max(0.16, 0.29 - normPitch * 0.09)
      : Math.max(0.20, 0.34 - normPitch * 0.08);

    let exLp = 0;
    for (let i = 0; i < L; i++) {
      // Softly shape noise with a hint of rounded pluck displacement
      const n = rng() * 2 - 1;
      exLp = exLp + smoothAlpha * (n - exLp);
      raw[i] = exLp;
    }
    // Second gentle smoothing pass (softer for nylon ukulele, light rounding for guitar)
    let exLp2 = 0;
    const smoothPass2 = isUke ? 0.42 : 0.55;
    for (let i = 0; i < L; i++) {
      exLp2 = exLp2 + smoothPass2 * (raw[i] - exLp2);
      raw[i] = exLp2;
    }

    // Pick-position comb filter for authentic hollow plucked harmonic balance
    const pickPos = isUke ? 0.24 : 0.155;
    const combDelay = Math.max(2, Math.min(L - 2, Math.round(L * pickPos)));
    const exc = new Float32Array(L);
    let mean = 0;
    for (let i = 0; i < L; i++) {
      const prev = raw[(i - combDelay + L) % L];
      const v = raw[i] - (isUke ? 0.72 : 0.82) * prev;
      exc[i] = v;
      mean += v;
    }
    mean /= L;

    // Remove DC offset and normalize excitation energy for consistent string balance
    let peak = 0;
    for (let i = 0; i < L; i++) {
      const v = exc[i] - mean;
      exc[i] = v;
      const av = Math.abs(v);
      if (av > peak) peak = av;
    }
    const norm = peak > 0.0001 ? 0.9 / peak : 1;
    const ring = new Float32Array(L);
    for (let i = 0; i < L; i++) {
      ring[i] = exc[i] * norm;
    }

    // Render Karplus-Strong delay loop straight into a Float32Array (no DelayNode loop)
    const out = new Float32Array(totalLen);
    const attackSamples = Math.max(8, Math.floor(sr * (isUke ? 0.0032 : 0.0018)));
    const fadeOutSamples = Math.max(64, Math.floor(sr * 0.09));
    const fadeStart = totalLen - fadeOutSamples;

    let idx = 0;
    let lpPrev = 0;
    let apXPrev = 0;
    let apYPrev = 0;

    // Soft pick-attack transient noise burst (short, subtle, woody)
    const pickLen = Math.max(12, Math.floor(sr * (isUke ? 0.0042 : 0.0055)));
    const pickAmp = isUke ? 0.045 : 0.057;
    let pickLp = 0;
    let pickPrev = 0;

    for (let n = 0; n < totalLen; n++) {
      const delayed = ring[idx];
      const lpOut = (1 - b) * delayed + b * lpPrev;
      lpPrev = delayed;

      const scaled = lpOut * loopGain;
      const apOut = C * scaled + apXPrev - C * apYPrev;
      apXPrev = scaled;
      apYPrev = apOut;

      ring[idx] = apOut;
      idx++;
      if (idx >= L) idx = 0;

      let sample = apOut;
      if (n < attackSamples) {
        const t = n / attackSamples;
        sample *= Math.sin(t * Math.PI * 0.5);
      }

      if (n < pickLen) {
        const pWin = Math.sin((n / pickLen) * Math.PI);
        const pn = rng() * 2 - 1;
        pickLp += (isUke ? 0.25 : 0.45) * (pn - pickLp);
        const hpPick = pickLp - pickPrev * 0.72;
        pickPrev = pickLp;
        sample += hpPick * pWin * pWin * pickAmp;
      }

      if (n >= fadeStart) {
        const ft = (totalLen - n) / fadeOutSamples;
        sample *= ft * ft;
      }

      out[n] = sample;
    }

    // Gentle RMS + peak leveling so bass and treble strings sit naturally together
    let sumSq = 0;
    let outPeak = 0;
    for (let i = 0; i < totalLen; i++) {
      const v = out[i];
      sumSq += v * v;
      const av = Math.abs(v);
      if (av > outPeak) outPeak = av;
    }
    const rms = Math.sqrt(sumSq / totalLen);
    // Slightly fuller target for warmer low strings, gentle on high notes
    const targetRms = isUke ? 0.145 : (0.155 - normPitch * 0.025);
    let scale = rms > 0.0005 ? targetRms / rms : 1;
    if (outPeak * scale > 0.92) scale = 0.92 / outPeak;
    if (scale !== 1) {
      for (let i = 0; i < totalLen; i++) out[i] *= scale;
    }

    return out;
  }

  function getCachedNoteBuffer(ctx, midi, inst) {
    const mode = inst === 'u' ? 'u' : 'g';
    const key = `${ctx.sampleRate}|${mode}|${midi}`;
    if (noteCache.has(key)) {
      const hit = noteCache.get(key);
      // Refresh LRU position
      noteCache.delete(key);
      noteCache.set(key, hit);
      return hit;
    }

    const samples = synthesizeStringSamples(ctx.sampleRate, midi, mode);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);

    if (cachedCount >= MAX_CACHE_ENTRIES) {
      const oldestKey = noteCache.keys().next().value;
      if (oldestKey !== undefined) {
        noteCache.delete(oldestKey);
        cachedCount--;
      }
    }
    noteCache.set(key, buffer);
    cachedCount++;
    return buffer;
  }

  function fadeOutVoice(voice, ctx, fadeSec) {
    if (!voice || voice.stopped) return;
    voice.stopped = true;
    const now = ctx.currentTime;
    const g = voice.gain.gain;
    try {
      g.cancelScheduledValues(now);
      const cur = Math.max(0.0001, g.value);
      g.setValueAtTime(cur, now);
      g.linearRampToValueAtTime(0, now + fadeSec);
    } catch (_) {}
    const stopAt = now + fadeSec + 0.02;
    voice.sources.forEach((src) => {
      try {
        src.stop(stopAt);
      } catch (_) {}
    });
  }

  function fadeOutAll(fadeSec) {
    if (!sharedCtx || !activeVoices.length) return;
    const dur = typeof fadeSec === 'number' ? Math.max(0.015, fadeSec) : 0.048;
    const list = activeVoices;
    activeVoices = [];
    list.forEach((v) => fadeOutVoice(v, sharedCtx, dur));
  }

  // Main shared strum API for song chord popup and Learn tab
  function strumChord(midis, opts) {
    const ctx = getAudioContext();
    if (!ctx || !Array.isArray(midis) || !midis.length) return;

    const options = opts || {};
    const inst = options.inst === 'u' ? 'u' : 'g';
    const isUke = inst === 'u';
    const direction = options.direction === 'up' ? 'up' : 'down';
    const isUp = direction === 'up';
    const arpeggiate = !!options.arpeggiate;
    const accent = options.accent !== false;
    const requestedVol = typeof options.volume === 'number' ? options.volume : 1;
    const requestedDur = typeof options.duration === 'number' ? options.duration : 0;

    // Smoothly fade out any previous strum before starting the new one
    fadeOutAll(arpeggiate ? 0.06 : 0.048);

    const ordered = isUp ? midis.slice().reverse() : midis.slice();
    const count = ordered.length;
    const now = ctx.currentTime + 0.008;

    // Voice bus lets the next strum fade this entire chord cleanly in one ramp
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(1, now);
    const bus = instBuses[inst] || instBuses.g;
    voiceGain.connect(bus);

    const voice = { gain: voiceGain, sources: [], stopped: false };
    activeVoices.push(voice);

    // Subtle per-strum direction filter: upstrums are softer/warmer, downstrums brighter/fuller
    const dirFilter = ctx.createBiquadFilter();
    dirFilter.type = 'lowpass';
    if (isUke) {
      dirFilter.frequency.value = isUp ? 3100 : (accent ? 4500 : 3900);
    } else {
      dirFilter.frequency.value = isUp ? 3700 : (accent ? 6400 : 5100);
    }
    dirFilter.Q.value = 0.55;
    dirFilter.connect(voiceGain);

    // Base spacing between strings: ~20-40 ms on strums (faster on upstrums), ~210 ms on arpeggiate
    const baseSpread = arpeggiate
      ? 0.21
      : (isUke
        ? (isUp ? 0.022 : 0.027)
        : (isUp ? 0.024 : 0.032));

    // Conservative per-string gain keeps dense chords open with zero clipping
    const baseGain = Math.min(0.46, (isUke ? 0.96 : 0.92) / Math.sqrt(Math.max(3, count))) *
      (accent ? 1.0 : 0.72) *
      (isUp ? 0.84 : 1.0) *
      requestedVol;

    let runningOffset = 0;
    let maxEnd = now;

    ordered.forEach((midi, i) => {
      if (!Number.isFinite(midi) || midi <= 0) return;

      // Slight random timing jitter (±4 ms on strum, tiny on arpeggio)
      if (i > 0) {
        const accel = arpeggiate ? 1 : (isUp ? 0.96 + i * 0.02 : 1.06 - Math.min(0.18, i * 0.035));
        const jitter = arpeggiate ? (Math.random() - 0.5) * 0.01 : (Math.random() - 0.5) * 0.008;
        runningOffset += Math.max(0.016, baseSpread * accel + jitter);
      }

      const startAt = now + runningOffset;
      const buffer = getCachedNoteBuffer(ctx, Math.round(midi), inst);
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      // Gentle per-string velocity shaping:
      // Downstrums lean slightly into bass/lower strings; upstrums highlight top strings & lighten lowest bass
      const tPos = count > 1 ? i / (count - 1) : 0;
      let shapeGain = 1;
      if (!arpeggiate) {
        if (isUp) {
          shapeGain = i === count - 1 && count >= 5 ? 0.42 : (1.06 - tPos * 0.28);
        } else {
          shapeGain = 1.08 - tPos * 0.2;
        }
      }
      const randVol = 0.92 + Math.random() * 0.16; // ±8% humanization
      const noteVol = Math.max(0.05, baseGain * shapeGain * randVol);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(noteVol, startAt);

      let playDur = buffer.duration;
      if (requestedDur > 0 && requestedDur < buffer.duration) {
        playDur = Math.max(0.12, requestedDur);
        const relStart = startAt + playDur * 0.62;
        nGain.gain.setValueAtTime(noteVol, relStart);
        nGain.gain.exponentialRampToValueAtTime(0.0008, startAt + playDur);
      }

      src.connect(nGain);
      nGain.connect(dirFilter);
      src.start(startAt);
      if (playDur < buffer.duration) {
        src.stop(startAt + playDur + 0.02);
      }
      voice.sources.push(src);

      const endAt = startAt + playDur + 0.04;
      if (endAt > maxEnd) maxEnd = endAt;
    });

    // Clean up finished voice reference automatically
    const cleanupMs = Math.max(100, Math.ceil((maxEnd - ctx.currentTime) * 1000) + 120);
    setTimeout(() => {
      const idx = activeVoices.indexOf(voice);
      if (idx >= 0) activeVoices.splice(idx, 1);
      try {
        dirFilter.disconnect();
        voiceGain.disconnect();
      } catch (_) {}
    }, cleanupMs);
  }

  function playStrumHit(accent, up, opts) {
    const options = opts || {};
    const inst = options.inst === 'u' ? 'u' : 'g';
    const isUke = inst === 'u';
    const midis = isUke
      ? (up ? [64, 67, 71] : [67, 60, 64, 69])
      : (up ? [55, 59, 62, 67] : [43, 47, 50, 55, 59, 67]);
    strumChord(midis, {
      inst,
      direction: up ? 'up' : 'down',
      accent: !!accent,
      duration: accent ? 0.52 : 0.34,
      volume: accent ? 0.85 : 0.66
    });
  }

  window.AChordSound = {
    strumChord,
    playStrumHit,
    stop: fadeOutAll,
    getAudioContext,
    // Internal helper exposed for automated pitch/envelope checks
    _synthesizeStringSamples: synthesizeStringSamples
  };
})();
