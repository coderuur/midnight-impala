/**
 * Web Audio API Prosedürel Ses Motoru:
 * - 1967 Impala V8 Motor Homurtusu + Hellfire Turbo Supercharger Islığı + Gece Rüzgarı
 * - 4 Kanallı Net & Melodik Karanlık / Blues / Outlaw Country / Statik Araba Radyosu
 * - Paranormal Olay Sesleri + Korna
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

  // Turbo supercharger düğümleri
  let turboOsc = null;
  let turboGain = null;

  // Drift lastik kayma sesi düğümleri
  let skidGain = null;

  // Rüzgar düğümleri
  let windGain = null;
  let windFilter = null;

  // Radyo düğümleri
  let radioMasterGain = null;
  let radioStaticGain = null;
  let radioBus = null;
  let currentChannel = 0; // -1 = OFF, 0..3 = istasyonlar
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

    // --- 1. V8 MOTOR SESİ (Dengeli, radyoyu bastırmaz) ---
    engineOsc1 = ctx.createOscillator();
    engineOsc2 = ctx.createOscillator();
    engineOsc1.type = 'sawtooth';
    engineOsc2.type = 'triangle';
    engineOsc1.frequency.value = 38;
    engineOsc2.frequency.value = 76;

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 165;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.055;

    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);

    engineOsc1.start();
    engineOsc2.start();

    // --- 1B. HELLFIRE TURBO SUPERCHARGER ISLIĞI ---
    turboOsc = ctx.createOscillator();
    turboOsc.type = 'sawtooth';
    turboOsc.frequency.value = 280;
    const turboFilter = ctx.createBiquadFilter();
    turboFilter.type = 'bandpass';
    turboFilter.frequency.value = 820;
    turboFilter.Q.value = 2.2;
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
    windGain.gain.value = 0.012;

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

    // --- 3. KLASİK ARABA RADYOSU (Sıcak, net ve güçlü hoparlör EQ) ---
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 110;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3900;

    radioMasterGain = ctx.createGain();
    radioMasterGain.gain.value = 0.58;

    hp.connect(lp);
    lp.connect(radioMasterGain);
    radioMasterGain.connect(ctx.destination);
    radioBus = hp;

    // Radyo statik katmanı
    const staticSrc = ctx.createBufferSource();
    staticSrc.buffer = noiseBuffer;
    staticSrc.loop = true;

    const staticBand = ctx.createBiquadFilter();
    staticBand.type = 'bandpass';
    staticBand.frequency.value = 2100;
    staticBand.Q.value = 1.0;

    radioStaticGain = ctx.createGain();
    radioStaticGain.gain.value = 0.012;

    staticSrc.connect(staticBand);
    staticBand.connect(radioStaticGain);
    radioStaticGain.connect(ctx.destination);
    staticSrc.start();
  }

  function playNote(freq, duration, type = 'triangle', volume = 0.25, detune = 0) {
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

  function playKick(volume = 0.38) {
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

  function playSnare(volume = 0.18) {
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
      // 66.6 FM — MIDNIGHT BLUES (Ritmik karanlık blues-rock)
      if (s % 4 === 0) playKick(0.36);
      if (s % 4 === 2) playSnare(0.16);

      const bass = [110, 110, 130.8, 146.8, 164.8, 146.8, 130.8, 110, 98, 98, 110, 130.8, 146.8, 130.8, 110, 98];
      playNote(bass[s], 0.28, 'sawtooth', 0.22);

      // Blues gitar riffi
      const lead = [0, 329.6, 0, 392.0, 440, 0, 392.0, 329.6, 0, 293.7, 0, 329.6, 392.0, 0, 329.6, 261.6];
      if (lead[s] > 0) {
        playNote(lead[s], 0.32, 'sawtooth', 0.14, -5);
      }
      if (s % 8 === 0) {
        playNote(220, 1.1, 'triangle', 0.14);
        playNote(261.6, 1.1, 'triangle', 0.11);
      }
    } else if (currentChannel === 1) {
      // 88.9 FM — CATHEDRAL DRONE (Zengin karanlık kilise orgu)
      if (s === 0) {
        playNote(73.4, 2.3, 'sawtooth', 0.22);  // D2
        playNote(146.8, 2.3, 'triangle', 0.20); // D3
        playNote(174.6, 2.2, 'triangle', 0.16); // F3
        playNote(220.0, 2.2, 'sine', 0.14);     // A3
      } else if (s === 8) {
        playNote(65.4, 2.3, 'sawtooth', 0.22);  // C2
        playNote(130.8, 2.3, 'triangle', 0.20); // C3
        playNote(164.8, 2.2, 'triangle', 0.16); // E3
        playNote(196.0, 2.2, 'sine', 0.14);     // G3
      }
      const organMelody = [293.7, 0, 0, 349.2, 329.6, 0, 293.7, 0, 261.6, 0, 0, 329.6, 293.7, 0, 220.0, 0];
      if (organMelody[s] > 0) {
        playNote(organMelody[s], 0.72, 'triangle', 0.17, 4);
      }
    } else if (currentChannel === 2) {
      // 101.3 FM — OUTLAW COUNTRY NOIR (Western gitar arpeji + kovboy ritmi)
      if (s % 4 === 0) playKick(0.28);
      if (s % 4 === 2) playSnare(0.12);

      const arp = [164.8, 246.9, 329.6, 293.7, 246.9, 196.0, 246.9, 329.6, 146.8, 220.0, 293.7, 261.6, 220.0, 164.8, 196.0, 246.9];
      playNote(arp[s], 0.38, 'triangle', 0.24, (Math.random() - 0.5) * 6);
      if (s === 0 || s === 4) playNote(82.4, 0.7, 'sine', 0.26);
      if (s === 8 || s === 12) playNote(73.4, 0.7, 'sine', 0.26);
    } else if (currentChannel === 3) {
      // 108.0 FM — ÖLÜ FREKANS (Statik + tekinsiz mors ve hayalet sinyalleri)
      if (Math.random() < 0.35) {
        playNote(520 + Math.random() * 520, 0.16, 'sine', 0.14);
      }
      if (s === 0 || s === 9) {
        playNote(92, 0.9, 'sawtooth', 0.11);
      }
    }
  }

  function setRadioChannel(ch) {
    currentChannel = ch;
    if (!ctx) return;
    ensureRunning();

    const now = ctx.currentTime;
    radioStaticGain.gain.cancelScheduledValues(now);
    radioStaticGain.gain.setValueAtTime(0.14, now);
    radioStaticGain.gain.exponentialRampToValueAtTime(
      ch === -1 ? 0.0001 : ch === 3 ? 0.085 : 0.014,
      now + 0.24
    );

    radioMasterGain.gain.setTargetAtTime(ch === -1 ? 0.0 : 0.58, now, 0.06);
    // Kanal seçildiği anda anında ilk notayı çalsın (gecikme hissi olmasın)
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
    // Sigara nefes çekme çıtırtısı + duman üfleme nefesi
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
    // 2 ardışık şişe yudum / lıkırtı sesi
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

  function update(dt, speedRatio, turboActive = false, rpm = null, isDrifting = false) {
    if (!ctx || !started) return;
    const now = ctx.currentTime;

    // Frame-senkron radyo sıralayıcısı (her 0.28s bir adım — daha akıcı tempo!)
    if (currentChannel !== -1 && ctx.state === 'running') {
      seqAccum += dt;
      if (seqAccum >= 0.28) {
        seqAccum -= 0.28;
        playRadioStep();
      }
    }

    // V8 Motor devri (4 vitesli şanzıman RPM'inden beslenir!)
    const effectiveRpm = rpm !== null ? rpm : speedRatio;
    const turboBoostFreq = turboActive ? 26 : 0;
    const baseFreq = 32 + effectiveRpm * 82 + turboBoostFreq;
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.05);
    engineFilter.frequency.setTargetAtTime(140 + effectiveRpm * 340 + (turboActive ? 240 : 0), now, 0.07);
    engineGain.gain.setTargetAtTime(0.045 + effectiveRpm * 0.048 + (turboActive ? 0.042 : 0), now, 0.07);

    // Turbo supercharger ıslığı
    turboOsc.frequency.setTargetAtTime(340 + speedRatio * 480 + (turboActive ? 260 : 0), now, 0.08);
    turboGain.gain.setTargetAtTime(turboActive ? 0.065 : 0.0001, now, 0.08);

    // Drift lastik kayma sesi
    if (skidGain) {
      skidGain.gain.setTargetAtTime(isDrifting ? 0.055 : 0.0001, now, 0.08);
    }

    // Rüzgar sesi
    windGain.gain.setTargetAtTime(0.008 + speedRatio * 0.05 + (turboActive ? 0.04 : 0), now, 0.1);
    windFilter.frequency.setTargetAtTime(240 + speedRatio * 680 + (turboActive ? 450 : 0), now, 0.1);

    // Radyo parazit zamanlayıcısı
    if (interferenceTimer > 0) {
      interferenceTimer -= dt;
      if (interferenceTimer <= 0) {
        interferenceLevel = 0;
      }
    }

    if (currentChannel !== -1) {
      const baseStatic = currentChannel === 3 ? 0.08 : 0.012;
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
