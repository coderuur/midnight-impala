/**
 * Web Audio API Gerçek 1967 Amerikan V8 Ses Motoru (8 WAV Dosyası Tam Uyarlı)
 * - START_UP.wav: Kontağı çevirince (Başlangıç & E tuşu) anında marş & ateşleme (preloaded!)
 * - SHUT_DOWN.wav: Kontağı kapatınca (E tuşu) gerçek motor durdurma sesi
 * - ENGINE_IDLE.wav + EXHAUST_IDLE.wav: Rölantide derin Amerikan V8 homurtusu
 * - ENGINE_ACCEL.wav + EXHAUST_ACCEL.wav: Gaz (W) ve Turbo (SHIFT) yükünde RPM'e bağlı V8 kükremesi
 * - ENGINE_DECEL.wav + EXHAUST_DECEL.wav: Gazı bırakınca / frende (S) V8 kompresyon & egzoz patırtısı
 * - Kokpit (iç) vs Dış Takip akustiği + 4 Kanallı Klasik Delco Araba Radyosu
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

  // Ön-yüklenen (preloaded) ham WAV tamponları -> butona basınca 0ms gecikmeyle decode & çal!
  const rawBuffers = {};
  let preloadPromise = null;

  const buffers = {};
  let v8Ready = false;
  let engineOn = true;
  let v8MasterFilter = null;
  let v8MasterGain = null;
  let v8LoopGain = null;
  let layers = null;

  // Turbo supercharger ıslığı + Drift + Rüzgar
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

  // Sayfa açılır açılmaz 8 WAV dosyasını arka planda indir (tıklama anında gecikme olmasın!)
  function preload() {
    if (preloadPromise) return preloadPromise;
    preloadPromise = Promise.all(
      Object.entries(V8_FILES).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (res.ok) rawBuffers[key] = await res.arrayBuffer();
        } catch (e) {
          console.warn('WAV preload hatası:', url, e);
        }
      })
    );
    return preloadPromise;
  }

  function createNoiseBuffer(audioCtx) {
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function ensureRunning() {
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function playOneShot(buffer, volume = 0.85, rate = 1.0) {
    if (!ctx || !buffer || !v8MasterFilter) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(v8MasterFilter);
    src.start();
  }

  function createLoopLayer(buffer, loopStart, loopEnd) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = loopStart;
    src.loopEnd = Math.min(loopEnd, buffer.duration - 0.02);

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(gain);
    gain.connect(v8LoopGain);
    src.start(0, loopStart);
    return { src, gain };
  }

  async function setupV8Layers() {
    if (!ctx || v8Ready) return;
    try {
      await preload();
      const entries = await Promise.all(
        Object.entries(V8_FILES).map(async ([key, url]) => {
          let arr = rawBuffers[key];
          if (!arr) {
            const res = await fetch(url);
            arr = await res.arrayBuffer();
          }
          // slice(0) ile orijinal tamponu bozmadan decode et
          const decoded = await ctx.decodeAudioData(arr.slice(0));
          return [key, decoded];
        })
      );
      for (const [k, buf] of entries) buffers[k] = buf;

      // 6 sürekli katmanı başlat (Engine + Exhaust × Idle/Accel/Decel)
      layers = {
        engIdle: createLoopLayer(buffers.engIdle, 0.06, buffers.engIdle.duration - 0.06),
        exhIdle: createLoopLayer(buffers.exhIdle, 0.06, buffers.exhIdle.duration - 0.06),
        engAccel: createLoopLayer(buffers.engAccel, 0.85, 2.50),
        exhAccel: createLoopLayer(buffers.exhAccel, 0.95, 2.90),
        engDecel: createLoopLayer(buffers.engDecel, 1.35, 3.80),
        exhDecel: createLoopLayer(buffers.exhDecel, 1.70, 4.80),
      };

      v8Ready = true;
      // Kontağı çevirir çevirmez gerçek START_UP.wav marşını patlat ve rölantiye bağla!
      triggerIgnition(true);
    } catch (err) {
      console.warn('V8 ses katmanları kurulamadı:', err);
    }
  }

  function triggerIgnition(turnOn) {
    engineOn = turnOn;
    if (!ctx || !v8Ready) return;
    ensureRunning();
    const now = ctx.currentTime;

    if (turnOn) {
      // Gerçek START_UP.wav marş & ateşleme sesi!
      playOneShot(buffers.startup, 0.95, 1.0);
      v8LoopGain.gain.cancelScheduledValues(now);
      v8LoopGain.gain.setValueAtTime(0.001, now);
      v8LoopGain.gain.setValueAtTime(0.001, now + 0.55);
      v8LoopGain.gain.linearRampToValueAtTime(1.0, now + 1.25);
    } else {
      // Gerçek SHUT_DOWN.wav motor stop sesi!
      v8LoopGain.gain.cancelScheduledValues(now);
      v8LoopGain.gain.setTargetAtTime(0.0001, now, 0.06);
      playOneShot(buffers.shutdown, 0.92, 1.0);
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

    // --- 1. GERÇEK V8 ANA VERİ YOLU (Dolgun & Net Miks) ---
    v8MasterFilter = ctx.createBiquadFilter();
    v8MasterFilter.type = 'lowpass';
    v8MasterFilter.frequency.value = 3400;

    v8MasterGain = ctx.createGain();
    v8MasterGain.gain.value = 0.78;

    v8LoopGain = ctx.createGain();
    v8LoopGain.gain.value = 0.001;

    v8LoopGain.connect(v8MasterFilter);
    v8MasterFilter.connect(v8MasterGain);
    v8MasterGain.connect(ctx.destination);

    setupV8Layers();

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
    windGain.gain.value = 0.008;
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

    // --- 3. KLASİK ARABA RADYOSU (V8'i bastırmayan sıcak denge) ---
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 110;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3800;
    radioMasterGain = ctx.createGain();
    radioMasterGain.gain.value = 0.28;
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
    radioStaticGain.gain.value = 0.008;
    staticSrc.connect(staticBand);
    staticBand.connect(radioStaticGain);
    radioStaticGain.connect(ctx.destination);
    staticSrc.start();
  }

  function playNote(freq, duration, type = 'triangle', volume = 0.22, detune = 0) {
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

  function playKick(volume = 0.34) {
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

  function playSnare(volume = 0.14) {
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
      if (s % 4 === 0) playKick(0.32);
      if (s % 4 === 2) playSnare(0.14);
      const bass = [110, 110, 130.8, 146.8, 164.8, 146.8, 130.8, 110, 98, 98, 110, 130.8, 146.8, 130.8, 110, 98];
      playNote(bass[s], 0.28, 'sawtooth', 0.18);
      const lead = [0, 329.6, 0, 392.0, 440, 0, 392.0, 329.6, 0, 293.7, 0, 329.6, 392.0, 0, 329.6, 261.6];
      if (lead[s] > 0) playNote(lead[s], 0.32, 'sawtooth', 0.12, -5);
      if (s % 8 === 0) {
        playNote(220, 1.1, 'triangle', 0.12);
        playNote(261.6, 1.1, 'triangle', 0.09);
      }
    } else if (currentChannel === 1) {
      if (s === 0) {
        playNote(73.4, 2.3, 'sawtooth', 0.18);
        playNote(146.8, 2.3, 'triangle', 0.16);
        playNote(174.6, 2.2, 'triangle', 0.13);
        playNote(220.0, 2.2, 'sine', 0.12);
      } else if (s === 8) {
        playNote(65.4, 2.3, 'sawtooth', 0.18);
        playNote(130.8, 2.3, 'triangle', 0.16);
        playNote(164.8, 2.2, 'triangle', 0.13);
        playNote(196.0, 2.2, 'sine', 0.12);
      }
      const organMelody = [293.7, 0, 0, 349.2, 329.6, 0, 293.7, 0, 261.6, 0, 0, 329.6, 293.7, 0, 220.0, 0];
      if (organMelody[s] > 0) playNote(organMelody[s], 0.72, 'triangle', 0.15, 4);
    } else if (currentChannel === 2) {
      if (s % 4 === 0) playKick(0.24);
      if (s % 4 === 2) playSnare(0.10);
      const arp = [164.8, 246.9, 329.6, 293.7, 246.9, 196.0, 246.9, 329.6, 146.8, 220.0, 293.7, 261.6, 220.0, 164.8, 196.0, 246.9];
      playNote(arp[s], 0.38, 'triangle', 0.20, (Math.random() - 0.5) * 6);
      if (s === 0 || s === 4) playNote(82.4, 0.7, 'sine', 0.22);
      if (s === 8 || s === 12) playNote(73.4, 0.7, 'sine', 0.22);
    } else if (currentChannel === 3) {
      if (Math.random() < 0.35) playNote(520 + Math.random() * 520, 0.16, 'sine', 0.12);
      if (s === 0 || s === 9) playNote(92, 0.9, 'sawtooth', 0.09);
    }
  }

  function setRadioChannel(ch) {
    currentChannel = ch;
    if (!ctx) return;
    ensureRunning();
    const now = ctx.currentTime;
    radioStaticGain.gain.cancelScheduledValues(now);
    radioStaticGain.gain.setValueAtTime(0.11, now);
    radioStaticGain.gain.exponentialRampToValueAtTime(
      ch === -1 ? 0.0001 : ch === 3 ? 0.07 : 0.009,
      now + 0.24
    );
    radioMasterGain.gain.setTargetAtTime(ch === -1 ? 0.0 : 0.28, now, 0.06);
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
      g.gain.linearRampToValueAtTime(0.16, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  function playCapOpen() {
    if (!ctx || !noiseBuffer) return;
    ensureRunning();
    const now = ctx.currentTime;

    // 1) Metalik kapak çevirme sürtünmesi (kısa çıtırtı)
    const twistSrc = ctx.createBufferSource();
    twistSrc.buffer = noiseBuffer;
    const twistFilt = ctx.createBiquadFilter();
    twistFilt.type = 'bandpass';
    twistFilt.frequency.setValueAtTime(2400, now);
    twistFilt.frequency.exponentialRampToValueAtTime(1400, now + 0.14);
    twistFilt.Q.value = 4.5;
    const twistGain = ctx.createGain();
    twistGain.gain.setValueAtTime(0.001, now);
    twistGain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    twistGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    twistSrc.connect(twistFilt);
    twistFilt.connect(twistGain);
    twistGain.connect(ctx.destination);
    twistSrc.start(now);
    twistSrc.stop(now + 0.16);

    // 2) Cam şişe mantar/kapak "POP!" sesi
    const popStart = now + 0.12;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, popStart);
    osc.frequency.exponentialRampToValueAtTime(620, popStart + 0.045);
    osc.frequency.exponentialRampToValueAtTime(180, popStart + 0.095);
    g.gain.setValueAtTime(0.001, popStart);
    g.gain.linearRampToValueAtTime(0.28, popStart + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, popStart + 0.11);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(popStart);
    osc.stop(popStart + 0.12);
  }

  function playCapClose() {
    if (!ctx || !noiseBuffer) return;
    ensureRunning();
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1800, now);
    filt.frequency.exponentialRampToValueAtTime(3200, now + 0.10);
    filt.Q.value = 5.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filt);
    filt.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.12);
  }

  function playRadioClick() {
    if (!ctx || !noiseBuffer) return;
    ensureRunning();
    const now = ctx.currentTime;

    // 1967 Delco mekanik krom tuş basma "KTAK!" sesi
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1950, now);
    filt.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    src.connect(filt);
    filt.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.055);

    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(190, now);
    thump.frequency.exponentialRampToValueAtTime(68, now + 0.035);
    tg.gain.setValueAtTime(0.18, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    thump.connect(tg);
    tg.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.045);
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
      g.gain.setValueAtTime(0.13, now);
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
    const { throttle = 0, brake = 0, isInterior = true } = opts;

    if (currentChannel !== -1 && ctx.state === 'running') {
      seqAccum += dt;
      if (seqAccum >= 0.28) {
        seqAccum -= 0.28;
        playRadioStep();
      }
    }

    if (v8Ready && layers && engineOn) {
      const load = turboActive ? 1.0 : throttle;
      const isCoasting = load <= 0.05 && speedRatio > 0.05;
      const isIdle = speedRatio <= 0.05 && load <= 0.05;

      // Rölanti / Hızlanma (ACCEL) / Kompresyon-Fren (DECEL) pürüzsüz ağırlıkları
      const idleWeight = isIdle ? 1.0 : Math.max(0, 1.0 - speedRatio * 4.5) * (1.0 - load * 0.75);
      const activeWeight = 1.0 - idleWeight;
      const accelWeight = load > 0.05 ? Math.max(0.45, activeWeight) : activeWeight * 0.14;
      const decelWeight = isCoasting || brake > 0 ? Math.min(1.0, activeWeight * (brake > 0 ? 1.15 : 0.92)) : 0.02;

      // Kokpit (iç) vs Dış Takip akustiği
      const engMix = isInterior ? 0.95 : 0.72;
      const exhMix = isInterior ? 0.65 : 1.15;
      v8MasterFilter.frequency.setTargetAtTime(isInterior ? 3200 : 9500, now, 0.1);

      const idleRate = 0.94 + rpm * 0.30;
      const accelRate = 0.66 + rpm * 0.92 + (turboActive ? 0.24 : 0);
      const decelRate = 0.70 + rpm * 0.78;

      layers.engIdle.src.playbackRate.setTargetAtTime(idleRate, now, 0.06);
      layers.exhIdle.src.playbackRate.setTargetAtTime(idleRate, now, 0.06);
      layers.engAccel.src.playbackRate.setTargetAtTime(accelRate, now, 0.045);
      layers.exhAccel.src.playbackRate.setTargetAtTime(accelRate, now, 0.045);
      layers.engDecel.src.playbackRate.setTargetAtTime(decelRate, now, 0.06);
      layers.exhDecel.src.playbackRate.setTargetAtTime(decelRate, now, 0.06);

      const turboBoost = turboActive ? 1.32 : 1.0;
      layers.engIdle.gain.gain.setTargetAtTime(idleWeight * engMix * 0.92, now, 0.07);
      layers.exhIdle.gain.gain.setTargetAtTime(idleWeight * exhMix * 0.92, now, 0.07);
      layers.engAccel.gain.gain.setTargetAtTime(accelWeight * engMix * turboBoost, now, 0.06);
      layers.exhAccel.gain.gain.setTargetAtTime(accelWeight * exhMix * turboBoost, now, 0.06);
      layers.engDecel.gain.gain.setTargetAtTime(decelWeight * engMix * 0.95, now, 0.07);
      layers.exhDecel.gain.gain.setTargetAtTime(decelWeight * exhMix * 1.05, now, 0.07);
    }

    turboOsc.frequency.setTargetAtTime(340 + speedRatio * 480 + (turboActive ? 260 : 0), now, 0.08);
    turboGain.gain.setTargetAtTime(engineOn && turboActive ? 0.05 : 0.0001, now, 0.08);

    if (skidGain) {
      skidGain.gain.setTargetAtTime(isDrifting ? 0.055 : 0.0001, now, 0.08);
    }

    windGain.gain.setTargetAtTime(0.005 + speedRatio * 0.04 + (turboActive ? 0.03 : 0), now, 0.1);
    windFilter.frequency.setTargetAtTime(240 + speedRatio * 680 + (turboActive ? 450 : 0), now, 0.1);

    if (interferenceTimer > 0) {
      interferenceTimer -= dt;
      if (interferenceTimer <= 0) interferenceLevel = 0;
    }

    if (currentChannel !== -1) {
      const baseStatic = currentChannel === 3 ? 0.07 : 0.008;
      const targetStatic = baseStatic + interferenceLevel * 0.11;
      radioStaticGain.gain.setTargetAtTime(targetStatic, now, 0.1);
    }
  }

  return {
    preload,
    init,
    triggerIgnition,
    isEngineOn: () => engineOn,
    update,
    setRadioChannel,
    setRadioInterference,
    triggerParanormalSound,
    playSmokePuff,
    playDrinkGulp,
    playCapOpen,
    playCapClose,
    playRadioClick,
    playHorn,
    getCurrentChannel: () => currentChannel,
    isInterfered: () => interferenceLevel > 0.25,
  };
}
