/**
 * Web Audio API Prosedürel Ses Motoru:
 * - 1967 Impala V8 Motor Homurtusu + Gece Rüzgarı
 * - 4 Kanallı Gotik / Blues / Outlaw Country / Statik Araba Radyosu
 * - Paranormal Olay Sesleri (Kilise Çanı, Fısıltı, Kuzgunlar, Şok) + Korna & Çarpışma
 */
export const RADIO_STATIONS = [
  { freq: '66.6', name: '66.6 FM — MIDNIGHT BLUES', needlePos: '13%' },
  { freq: '88.9', name: '88.9 FM — CATHEDRAL DRONE', needlePos: '38%' },
  { freq: '101.3', name: '101.3 FM — OUTLAW COUNTRY NOIR', needlePos: '64%' },
  { freq: '108.0', name: '108.0 FM — ÖLÜ FREKANS (STATİK)', needlePos: '88%' },
];

export function createAudioEngine() {
  let ctx = null;
  let started = false;

  // Motor düğümleri
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;

  // Rüzgar düğümleri
  let windGain = null;
  let windFilter = null;

  // Radyo düğümleri
  let radioMasterGain = null;
  let radioStaticGain = null;
  let radioFilter = null;
  let currentChannel = 0; // -1 = OFF, 0..3 = istasyonlar
  let interferenceLevel = 0;
  let interferenceTimer = 0;
  let stepIndex = 0;
  let seqInterval = null;

  // Beyaz gürültü tamponu (statik, rüzgar, çarpışma için)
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

  function init() {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
    noiseBuffer = createNoiseBuffer(ctx);
    started = true;

    // --- 1. V8 MOTOR SESİ ---
    engineOsc1 = ctx.createOscillator();
    engineOsc2 = ctx.createOscillator();
    engineOsc1.type = 'sawtooth';
    engineOsc2.type = 'triangle';
    engineOsc1.frequency.value = 38;
    engineOsc2.frequency.value = 76;

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 170;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.09;

    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);

    engineOsc1.start();
    engineOsc2.start();

    // --- 2. GECE RÜZGARI ---
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 0.9;

    windGain = ctx.createGain();
    windGain.gain.value = 0.015;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    windSrc.start();

    // --- 3. KLASİK ARABA RADYOSU (AM/FM BANDPASS FİLTRELİ) ---
    radioFilter = ctx.createBiquadFilter();
    radioFilter.type = 'bandpass';
    radioFilter.frequency.value = 1250;
    radioFilter.Q.value = 0.65;

    radioMasterGain = ctx.createGain();
    radioMasterGain.gain.value = 0.22;

    radioFilter.connect(radioMasterGain);
    radioMasterGain.connect(ctx.destination);

    // Radyo statik katmanı
    const staticSrc = ctx.createBufferSource();
    staticSrc.buffer = noiseBuffer;
    staticSrc.loop = true;

    const staticBand = ctx.createBiquadFilter();
    staticBand.type = 'bandpass';
    staticBand.frequency.value = 2200;
    staticBand.Q.value = 1.1;

    radioStaticGain = ctx.createGain();
    radioStaticGain.gain.value = 0.012;

    staticSrc.connect(staticBand);
    staticBand.connect(radioStaticGain);
    radioStaticGain.connect(ctx.destination);
    staticSrc.start();

    // Prosedürel müzik sıralayıcısı (her 360ms bir adım)
    seqInterval = setInterval(playRadioStep, 360);
  }

  function playNote(freq, duration, type = 'triangle', volume = 0.22, detune = 0) {
    if (!ctx || !radioFilter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.detune.setValueAtTime(detune, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(volume, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(g);
    g.connect(radioFilter);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  function playRadioStep() {
    if (!ctx || currentChannel === -1) return;
    // Paranormal parazit çok yüksekse müzik kesilir
    if (interferenceLevel > 0.7 && Math.random() < 0.6) return;

    const s = stepIndex % 16;
    stepIndex++;

    if (currentChannel === 0) {
      // 66.6 FM — MIDNIGHT BLUES (Karanlık A minör blues yürüyüşü)
      const bassLine = [110, 0, 130.8, 146.8, 164.8, 0, 146.8, 130.8, 110, 0, 98, 110, 146.8, 0, 130.8, 98];
      const f = bassLine[s];
      if (f > 0) playNote(f, 0.34, 'sawtooth', 0.16);
      if (s % 4 === 0) {
        // Koyu org akoru
        playNote(220, 1.1, 'triangle', 0.09);
        playNote(261.6, 1.1, 'triangle', 0.08);
        playNote(329.6, 1.1, 'triangle', 0.07);
      }
      if (s === 6 || s === 14) {
        // Blues gitar tınısı
        playNote(440, 0.45, 'sawtooth', 0.07, -6);
      }
    } else if (currentChannel === 1) {
      // 88.9 FM — CATHEDRAL DRONE (Gotik kilise orgu & karanlık atmosfer)
      if (s === 0) {
        playNote(73.4, 2.8, 'sawtooth', 0.14); // D2
        playNote(146.8, 2.8, 'triangle', 0.11); // D3
        playNote(174.6, 2.6, 'sine', 0.09); // F3
      } else if (s === 8) {
        playNote(65.4, 2.8, 'sawtooth', 0.14); // C2
        playNote(130.8, 2.8, 'triangle', 0.11);
        playNote(164.8, 2.6, 'sine', 0.09);
      }
      if (s === 4 || s === 12) {
        playNote(293.7, 1.4, 'sine', 0.06, 5);
      }
    } else if (currentChannel === 2) {
      // 101.3 FM — OUTLAW COUNTRY NOIR (Kovboy akustik/twang arpejleri)
      const arp = [164.8, 246.9, 329.6, 293.7, 246.9, 196.0, 246.9, 0, 146.8, 220.0, 293.7, 261.6, 220.0, 164.8, 196.0, 0];
      const f = arp[s];
      if (f > 0) playNote(f, 0.55, 'triangle', 0.14, (Math.random() - 0.5) * 8);
      if (s === 0 || s === 8) {
        playNote(f / 2, 0.9, 'sine', 0.18);
      }
    } else if (currentChannel === 3) {
      // 108.0 FM — ÖLÜ FREKANS (Statik + tekinsiz mors / hayalet tonları)
      if (Math.random() < 0.24) {
        playNote(580 + Math.random() * 420, 0.18, 'sine', 0.06);
      }
    }
  }

  function setRadioChannel(ch) {
    currentChannel = ch;
    if (!ctx) return;

    // Kanal geçişinde kısa statik çıtırtısı
    const now = ctx.currentTime;
    radioStaticGain.gain.cancelScheduledValues(now);
    radioStaticGain.gain.setValueAtTime(0.11, now);
    radioStaticGain.gain.exponentialRampToValueAtTime(
      ch === -1 ? 0.0001 : ch === 3 ? 0.065 : 0.012,
      now + 0.28
    );

    radioMasterGain.gain.setTargetAtTime(ch === -1 ? 0.0 : 0.22, now, 0.08);
  }

  function setRadioInterference(level, durationSec) {
    interferenceLevel = Math.max(interferenceLevel, level);
    interferenceTimer = Math.max(interferenceTimer, durationSec);
  }

  function triggerParanormalSound(kind) {
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'bell') {
      // Derin gotik kilise çanı
      [146.8, 293.6, 441.2, 622.2].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.16 / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 4.2);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 4.3);
      });
    } else if (kind === 'whisper') {
      // Ürpertici filtrelenmiş rüzgar/fısıltı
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
      g.gain.linearRampToValueAtTime(0.18, now + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 2.5);
      src.connect(filt);
      filt.connect(g);
      g.connect(ctx.destination);
      src.start(now);
      src.stop(now + 2.6);
    } else if (kind === 'crows') {
      // 3 ardışık kuzgun gaklaması
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.28 + Math.random() * 0.08;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(760 + i * 50, t);
        osc.frequency.exponentialRampToValueAtTime(340, t + 0.2);
        g.gain.setValueAtTime(0.09, t);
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
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    }
  }

  function playHorn() {
    if (!ctx) return;
    const now = ctx.currentTime;
    // Klasik 1967 Amerikan çift tonlu korna
    [320, 405].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1100;
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(filt);
      filt.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  function playPassByWhoosh() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(700, now);
    filt.frequency.exponentialRampToValueAtTime(160, now + 0.55);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    src.connect(filt);
    filt.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.6);
  }

  function playCrash() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1200, now);
    filt.frequency.exponentialRampToValueAtTime(140, now + 0.65);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    src.connect(filt);
    filt.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.72);
  }

  function update(dt, speedRatio) {
    if (!ctx || !started) return;
    const now = ctx.currentTime;

    // V8 Motor devri (speedRatio: 0..1)
    const baseFreq = 34 + speedRatio * 74;
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.08);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.08);
    engineFilter.frequency.setTargetAtTime(145 + speedRatio * 340, now, 0.1);
    engineGain.gain.setTargetAtTime(0.075 + speedRatio * 0.07, now, 0.1);

    // Rüzgar sesi
    windGain.gain.setTargetAtTime(0.01 + speedRatio * 0.065, now, 0.12);
    windFilter.frequency.setTargetAtTime(240 + speedRatio * 680, now, 0.12);

    // Radyo parazit zamanlayıcısı
    if (interferenceTimer > 0) {
      interferenceTimer -= dt;
      if (interferenceTimer <= 0) {
        interferenceLevel = 0;
      }
    }

    if (currentChannel !== -1) {
      const baseStatic = currentChannel === 3 ? 0.06 : 0.01;
      const targetStatic = baseStatic + interferenceLevel * 0.11;
      radioStaticGain.gain.setTargetAtTime(targetStatic, now, 0.1);
    }
  }

  return {
    init,
    update,
    setRadioChannel,
    setRadioInterference,
    triggerParanormalSound,
    playHorn,
    playPassByWhoosh,
    playCrash,
    getCurrentChannel: () => currentChannel,
    isInterfered: () => interferenceLevel > 0.25,
  };
}
