/**
 * Web Audio API Gerçek 1967 Amerikan V8 Ses Motoru (Sound_MOD: musclecar_3_us_v8)
 * - START_UP.wav: Kontağı çevirince gerçek V8 marş & ateşleme sesi
 * - ENGINE_IDLE / EXHAUST_IDLE + ENGINE_ACCEL / EXHAUST_ACCEL + ENGINE_DECEL / EXHAUST_DECEL
 * - 4 vitesli RPM'e bağlı akıllı crossfade & pitch modülasyonu + Kokpit/Dış kamera akustiği
 * - 4 Kanallı Klasik Delco Araba Radyosu + Paranormal Ses Efektleri + Sigara/Viski/Korna
 */
export const RADIO_STATIONS = [
  { freq: '66.6', name: '66.6 FM — MIDNIGHT BLUES', needlePos: '13%' },
  { freq: '88.9', name: '88.9 FM — CATHEDRAL DRONE', needlePos: '38%' },
  { freq: '101.3', name: '101.3 FM — OUTLAW COUNTRY NOIR', needlePos: '64%' },
  { freq: '108.0', name: '108.0 FM — ÖLÜ FREKANS (STATİK)', needlePos: '88%' },
];

const V8_FILES = {
  startup: './sounds/v8/START_UP.wav',
  shutdown: './sounds/v8/SHUT_DOWN.wav',
  engIdle: './sounds/v8/ENGINE_IDLE.wav',
  exhIdle: './sounds/v8/EXHAUST_IDLE.wav',
  engAccel: './sounds/v8/ENGINE_ACCEL.wav',
  exhAccel: './sounds/v8/EXHAUST_ACCEL.wav',
  engDecel: './sounds/v8/ENGINE_DECEL.wav',
  exhDecel: './sounds/v8/EXHAUST_DECEL.wav',
};

export function createAudioEngine() {
  let ctx = null;
  let started = false;

  // Gerçek V8 Ses Modu Düğümleri
  const buffers = {};
  let v8Ready = false;
  let v8MasterFilter = null;
  let v8MasterGain = null;
  let layers = null; // { engIdle, exhIdle, engAccel, exhAccel, engDecel, exhDecel }

  // Turbo supercharger ıslığı + Drift lastik kayma + Rüzgar
  let turboOsc = null;
  let turboGain = null;
  let skidGain = null;
  let windGain = null;
  let windFilter = null;

  // Radyo düğümleri
  let radioMasterGain = null;
  let radioStaticGain = null;
  let radioBus = null;
  let currentChannel = 0;
  let interferenceLevel = 0;
  let interferenceTimer = 0;
  let stepIndex = 0;
  let seqAccum = 0;

  let noiseBuffer = null;

  function createNoiseBuffer(audioCtx) {
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureRunning() {
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function createLoopLayer(buffer, loopStart, loopEnd, initialGain = 0.0001) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = loopStart;
    src.loopEnd = Math.min(loopEnd, buffer.duration - 0.02);

    const gain = ctx.createGain();
    gain.gain.value = initialGain;

    src.connect(gain);
    gain.connect(v8MasterFilter);
    src.start(0, loopStart);
    return { src, gain };
  }

  async function loadV8Samples() {
    if (!ctx || v8Ready) return;
    try {
      const entries = await Promise.all(
        Object.entries(V8_FILES).map(async ([key, url]) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          return [key, decoded];
        })
      );
      for (const [k, buf] of entries) buffers[k] = buf;

      // 1. Önce gerçek 1967 Amerikan V8 marş & ateşleme sesini (START_UP.wav) patlat!
      if (buffers.startup) {
        const startSrc = ctx.createBufferSource();
        startSrc.buffer = buffers.startup;
        const startGain = ctx.createGain();
        startGain.gain.value = 0.58;
        startSrc.connect(startGain);
        startGain.connect(v8MasterFilter);
        startSrc.start();
      }

      // 2. 6 katmanlı sürekli V8 ses havuzunu başlat (Engine + Exhaust × Idle/Accel/Decel)
      // Accel & Decel kayıtlarının en zengin/temiz orta gövde dilimlerini dikişsiz loop penceresine alıyoruz
      layers = {
        engIdle: createLoopLayer(buffers.engIdle, 0.08, buffers.engIdle.duration - 0.08, 0.001),
        exhIdle: createLoopLayer(buffers.exhIdle, 0.08, buffers.exhIdle.duration - 0.08, 0.001),
        engAccel: createLoopLayer(buffers.engAccel, 0.95, 2.35, 0.001),
        exhAccel: createLoopLayer(buffers.exhAccel, 1.05, 2.75, 0.001),
        engDecel: createLoopLayer(buffers.engDecel, 1.40, 3.60, 0.001),
        exhDecel: createLoopLayer(buffers.exhDecel, 1.80, 4.40, 0.001),
      };

      // Marş sesinin ardından 0.8s içinde ana motor katmanını yumuşakça yükselt
      const now = ctx.currentTime;
      v8MasterGain.gain.cancelScheduledValues(now);
      v8MasterGain.gain.setValueAtTime(0.05, now);
      v8MasterGain.gain.linearRampToValueAtTime(0.46, now + 0.95);

      v8Ready = true;
    } catch (err) {
      console.warn('Sound_MOD WAV yüklenemedi:', err);
    }
  }

  function init() {
    if (started) {
      ensureRunning();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
    ensureRunning();
    noiseBuffer = createNoiseBuffer(ctx);
    started = true;

    // --- 1. GERÇEK V8 SES MODU ANA VERİ YOLU (Kokpit/Dış kamera EQ filtreli) ---
    v8MasterFilter = ctx.createBiquadFilter();
    v8MasterFilter.type = 'lowpass';
    v8MasterFilter.frequency.value = 2600;

    v8MasterGain = ctx.createGain();
    v8MasterGain.gain.value = 0.46;

    v8MasterFilter.connect(v8MasterGain);
    v8MasterGain.connect(ctx.destination);

    // Gerçek WAV dosyalarını paralel indir & başlat
    loadV8Samples();

    // --- 1B. HELLFIRE TURBO SUPERCHARGER ISLIĞI ---
    turboOsc = ctx.createOscillator();
    turboOsc.type = 'sawtooth';
    turboOsc.frequency.value = 280;
    const turboFilter = ctx.createBiquadFilter();
    turboFilter.type = 'bandpass';
    turboFilter.frequency.value = 840;
    turboFilter.Q.value = 2.4;
    turboGain = ctx.createGain();
    turboGain.gain.value = 0.0001;
    turboOsc.connect(turboFilter);
    turboFilter.connect(turboGain);
    turboGain.connect(ctx.destination);
    turboOsc.start();

    // --- 2. GECE RÜZGARI ---
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 0.9;
    windGain = ctx.createGain();
    windGain.gain.value = 0.01;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    windSrc.start();

    // --- 2B. DRİFT LASTİK KAYMA SESİ ---
    const skidSrc = ctx.createBufferSource();
    skidSrc.buffer = noiseBuffer;
    skidSrc.loop = true;
    const skidBand = ctx.createBiquadFilter();
    skidBand.type = 'bandpass';
    skidBand.frequency.value = 1480;
    skidBand.Q.value = 4.2;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0.0001;
    skidSrc.connect(skidBand);
    skidBand.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSrc.start();

    // --- 3. KLASİK ARABA RADYOSU ---
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 110;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3900;
    radioMasterGain = ctx.createGain();
    radioMasterGain.gain.value = 0.45;
    hp.connect(lp);
    lp.connect(radioMasterGain);
    radioMasterGain.connect(ctx.destination);
    radioBus = hp;

    const staticSrc = ctx.createBufferSource();
    staticSrc.buffer = noiseBuffer;
    staticSrc.loop = true;
    const staticBand = ctx.createBiquadFilter();
    staticBand.type = 'bandpass';
    staticBand.frequency.value = 2100;
    staticBand.Q.value = 1.0;
    radioStaticGain = ctx.createGain();
    radioStaticGain.gain.value = 0.01;
    staticSrc.connect(staticBand);
    staticBand.connect(radioStaticGain);
    radioStaticGain.connect(ctx.destination);
    staticSrc.start();
  }

  function playNote(freq, duration, type = 'triangle', volume = 0.24, detune = 0) {
    if (!ctx || !radioBus || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detune !== 0) osc.detune.setValueAtTime(detune, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(radioBus);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  function playKick(volume = 0.36) {
    if (!ctx || !radioBus || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(radioBus);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  function playSnare(volume = 0.16) {
    if (!ctx || !radioBus || !noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(filt);
    filt.connect(g);
    g.connect(radioBus);
    src.start(now);
    src.stop(now + 0.14);
  }

  function playRadioStep() {
    if (!ctx || currentChannel === -1 || ctx.state !== 'running') return;
    if (interferenceLevel > 0.72 && Math.random() < 0.55) return;

    const s = stepIndex % 16;
    stepIndex++;

    if (currentChannel === 0) {
      if (s % 4 === 0) playKick(0.34);
      if (s % 4 === 2) playSnare(0.15);
      const bass = [110, 110, 130.8, 146.8, 164.8, 146.8, 130.8, 110, 98, 98, 110, 130.8, 146.8, 130.8, 110, 98];
      playNote(bass[s], 0.28, 'sawtooth', 0.20);
      const lead = [0, 329.6, 0, 392.0, 440, 0, 392.0, 329.6, 0, 293.7, 0, 329.6, 392.0, 0, 329.6, 261.6];
      if (lead[s] > 0) playNote(lead[s], 0.32, 'sawtooth', 0.13, -5);
      if (s % 8 === 0) {
        playNote(220, 1.1, 'triangle', 0.13);
        playNote(261.6, 1.1, 'triangle', 0.10);
      }
    } else if (currentChannel === 1) {
      if (s === 0) {
        playNote(73.4, 2.3, 'sawtooth', 0.20);
        playNote(146.8, 2.3, 'triangle', 0.18);
        playNote(174.6, 2.2, 'triangle', 0.15);
        playNote(220.0, 2.2, 'sine', 0.13);
      } else if (s === 8) {
        playNote(65.4, 2.3, 'sawtooth', 0.20);
        playNote(130.8, 2.3, 'triangle', 0.18);
        playNote(164.8, 2.2, 'triangle', 0.15);
        playNote(196.0, 2.2, 'sine', 0.13);
      }
      const organMelody = [293.7, 0, 0, 349.2, 329.6, 0, 293.7, 0, 261.6, 0, 0, 329.6, 293.7, 0, 220.0, 0];
      if (organMelody[s] > 0) playNote(organMelody[s], 0.72, 'triangle', 0.16, 4);
    } else if (currentChannel === 2) {
      if (s % 4 === 0) playKick(0.26);
      if (s % 4 === 2) playSnare(0.11);
      const arp = [164.8, 246.9, 329.6, 293.7, 246.9, 196.0, 246.9, 329.6, 146.8, 220.0, 293.7, 261.6, 220.0, 164.8, 196.0, 246.9];
      playNote(arp[s], 0.38, 'triangle', 0.22, (Math.random() - 0.5) * 6);
      if (s === 0 || s === 4) playNote(82.4, 0.7, 'sine', 0.24);
      if (s === 8 || s === 12) playNote(73.4, 0.7, 'sine', 0.24);
    } else if (currentChannel === 3) {
      if (Math.random() < 0.35) playNote(520 + Math.random() * 520, 0.16, 'sine', 0.13);
      if (s === 0 || s === 9) playNote(92, 0.9, 'sawtooth', 0.10);
    }
  }

  function setRadioChannel(ch) {
    currentChannel = ch;
    if (!ctx) return;
    ensureRunning();

    const now = ctx.currentTime;
    radioStaticGain.gain.cancelScheduledValues(now);
    radioStaticGain.gain.setValueAtTime(0.13, now);
    radioStaticGain.gain.exponentialRampToValueAtTime(
      ch === -1 ? 0.0001 : ch === 3 ? 0.08 : 0.012,
      now + 0.24
    );

    radioMasterGain.gain.setTargetAtTime(ch === -1 ? 0.0 : 0.45, now, 0.06);
    if (ch !== -1) {
      seqAccum = 0;
      playRadioStep();
    }
  }

  function setRadioInterference(level, durationSec) {
    interferenceLevel = Math.max(interferenceLevel, level);
    interferenceTimer = Math.max(interferenceTimer, durationSec);
  }

  function triggerParanormalSound(kind) {
    if (!ctx) return;
    ensureRunning();
    const now = ctx.currentTime;

    if (kind === 'bell') {
      [146.8, 293.6, 441.2, 622.2].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.18 / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 4.2);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 4.3);
      });
    } else if (kind === 'whisper') {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(900, now);
      filt.frequency.exponentialRampToValueAtTime(2400, now + 1.2);
      filt.frequency.exponentialRampToValueAtTime(600, now + 2.4);
      filt.Q.value = 5.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.2, now + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 2.5);
      src.connect(filt);
      filt.connect(g);
      g.connect(ctx.destination);
      src.start(now);
      src.stop(now + 2.6);
    } else if (kind === 'crows') {
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.28 + Math.random() * 0.08;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(760 + i * 50, t);
        osc.frequency.exponentialRampToValueAtTime(340, t + 0.2);
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      }
    } else if (kind === 'screech' || kind === 'ghostCar') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'screech' ? 680 : 190, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'screech' ? 120 : 65, now + 1.1);
      g.gain.setValueAtTime(0.17, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    }
  }

  function playSmokePuff() {
    if (!ctx || !noiseBuffer) return;
    ensureRunning();
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1600, now);
    filt.frequency.exponentialRampToValueAtTime(650, now + 1.1);
    filt.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    src.connect(filt);
    filt.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 1.2);
  }

  function playDrinkGulp() {
    if (!ctx) return;
    ensureRunning();
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.28;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(490, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.19);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  function playHorn() {
    if (!ctx) return;
    ensureRunning();
    const now = ctx.currentTime;
    [320, 405].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1100;
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(filt);
      filt.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  function update(dt, speedRatio, turboActive = false, rpm = 0.25, isDrifting = false, opts = {}) {
    if (!ctx || !started) return;
    const now = ctx.currentTime;
    const { throttle = 0, isInterior = true } = opts;

    // Radyo sıralayıcısı
    if (currentChannel !== -1 && ctx.state === 'running') {
      seqAccum += dt;
      if (seqAccum >= 0.28) {
        seqAccum -= 0.28;
        playRadioStep();
      }
    }

    // --- GERÇEK V8 SES MODU KATMAN KARIŞIMI (IDLE / ACCEL / DECEL + ENGINE/EXHAUST) ---
    if (v8Ready && layers) {
      const load = turboActive ? 1.0 : throttle;
      const idleWeight = Math.max(0, 1.0 - speedRatio * 3.8) * (1.0 - load * 0.65);
      const activeWeight = 1.0 - idleWeight;
      const accelWeight = activeWeight * (load > 0.05 ? 0.92 : 0.22);
      const decelWeight = activeWeight * (load <= 0.05 && speedRatio > 0.06 ? 0.85 : 0.06);

      // Kokpitte motor sesi önde + sıcak kabin filtresi; dış kamerada egzoz gümbür gümbür!
      const engMix = isInterior ? 0.92 : 0.68;
      const exhMix = isInterior ? 0.58 : 1.05;
      v8MasterFilter.frequency.setTargetAtTime(isInterior ? 2400 : 8800, now, 0.12);

      // RPM'e bağlı doğal pitch (playbackRate) modülasyonu
      const idleRate = 0.92 + rpm * 0.35;
      const accelRate = 0.68 + rpm * 0.88 + (turboActive ? 0.22 : 0);
      const decelRate = 0.72 + rpm * 0.72;

      layers.engIdle.src.playbackRate.setTargetAtTime(idleRate, now, 0.06);
      layers.exhIdle.src.playbackRate.setTargetAtTime(idleRate, now, 0.06);
      layers.engAccel.src.playbackRate.setTargetAtTime(accelRate, now, 0.05);
      layers.exhAccel.src.playbackRate.setTargetAtTime(accelRate, now, 0.05);
      layers.engDecel.src.playbackRate.setTargetAtTime(decelRate, now, 0.06);
      layers.exhDecel.src.playbackRate.setTargetAtTime(decelRate, now, 0.06);

      const turboBoost = turboActive ? 1.28 : 1.0;
      layers.engIdle.gain.gain.setTargetAtTime(idleWeight * engMix * 0.85, now, 0.08);
      layers.exhIdle.gain.gain.setTargetAtTime(idleWeight * exhMix * 0.85, now, 0.08);
      layers.engAccel.gain.gain.setTargetAtTime(accelWeight * engMix * turboBoost, now, 0.07);
      layers.exhAccel.gain.gain.setTargetAtTime(accelWeight * exhMix * turboBoost, now, 0.07);
      layers.engDecel.gain.gain.setTargetAtTime(decelWeight * engMix * 0.9, now, 0.09);
      layers.exhDecel.gain.gain.setTargetAtTime(decelWeight * exhMix * 0.95, now, 0.09);
    }

    // Turbo supercharger ıslığı
    turboOsc.frequency.setTargetAtTime(340 + speedRatio * 480 + (turboActive ? 260 : 0), now, 0.08);
    turboGain.gain.setTargetAtTime(turboActive ? 0.055 : 0.0001, now, 0.08);

    // Drift lastik kayma sesi
    if (skidGain) {
      skidGain.gain.setTargetAtTime(isDrifting ? 0.055 : 0.0001, now, 0.08);
    }

    // Rüzgar sesi
    windGain.gain.setTargetAtTime(0.006 + speedRatio * 0.045 + (turboActive ? 0.035 : 0), now, 0.1);
    windFilter.frequency.setTargetAtTime(240 + speedRatio * 680 + (turboActive ? 450 : 0), now, 0.1);

    // Radyo parazit zamanlayıcısı
    if (interferenceTimer > 0) {
      interferenceTimer -= dt;
      if (interferenceTimer <= 0) interferenceLevel = 0;
    }

    if (currentChannel !== -1) {
      const baseStatic = currentChannel === 3 ? 0.075 : 0.01;
      const targetStatic = baseStatic + interferenceLevel * 0.12;
      radioStaticGain.gain.setTargetAtTime(targetStatic, now, 0.1);
    }
  }

  return {
    init,
    update,
    setRadioChannel,
    setRadioInterference,
    triggerParanormalSound,
    playSmokePuff,
    playDrinkGulp,
    playHorn,
    getCurrentChannel: () => currentChannel,
    isInterfered: () => interferenceLevel > 0.25,
  };
}
