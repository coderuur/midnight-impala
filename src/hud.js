import Gauge from 'svg-gauge';
import './hud.css';
import { RADIO_STATIONS } from './audio.js';

const HEADLIGHT_LABELS = ['Kapalı', 'Kısa', 'Uzun'];

/**
 * MIDNIGHT IMPALA '67 — Modüler, Read-Only, Tam Saydam 1967 Impala SS HUD
 * - Sağ Alt: 1967 Chevrolet Impala SS ikiz krom kadranlar (Hız 0-280 + RPM) + Vites + Hellfire Turbo
 * - En Sol Alt: Arka plansız, ufak kısayol satırları
 * - Üst Orta: Korkunç paranormal olay pop-up'ı (.scary / .cold)
 * - Saf CSS dinamik efektler: Paranormal Glitch, Kokpit Opaklığı (0.35), Alkol Salınımı
 */
export function createHud() {
  const hudRoot = document.getElementById('hud');
  const distanceVal = document.getElementById('distance-val');
  const fpsVal = document.getElementById('fps-val');
  const eventBanner = document.getElementById('event-banner');
  const eventText = document.getElementById('event-text');
  const radioTooltip = document.getElementById('radio-tooltip');

  // Sağ Alt: 1967 Impala SS Analog Kadranlar & Turbo
  const gaugePanel = document.getElementById('gauge-cluster-panel');
  const speedGaugeEl = document.getElementById('gauge-speed');
  const rpmGaugeEl = document.getElementById('gauge-rpm');
  const speedNeedle = document.getElementById('needle-speed');
  const rpmNeedle = document.getElementById('needle-rpm');
  const gearWindow = document.getElementById('gear-window');
  const gearVal = document.getElementById('gear-val');
  const driftBadge = document.getElementById('drift-badge');
  const turboFill = document.getElementById('turbo-fill');
  const turboPct = document.getElementById('turbo-pct');

  // En Sol Alt: Ufak Saydam Kısayol Etiketleri
  const scCamera = document.getElementById('sc-camera');
  const scHeadlight = document.getElementById('sc-headlight');
  const scEngine = document.getElementById('sc-engine');
  const scCig = document.getElementById('sc-cig');
  const scDrink = document.getElementById('sc-drink');
  const scRadio = document.getElementById('sc-radio');

  // --- SVG-GAUGE KADRANLARI (1967 Impala SS 270° Yay) ---
  const speedGauge = Gauge(speedGaugeEl, {
    min: 0,
    max: 280,
    dialStartAngle: 135,
    dialEndAngle: 45,
    value: 0,
    showValue: true,
    label: (v) => String(Math.round(v)),
  });

  const rpmGauge = Gauge(rpmGaugeEl, {
    min: 0,
    max: 80,
    dialStartAngle: 135,
    dialEndAngle: 45,
    value: 0,
    showValue: true,
    label: (v) => (v / 10).toFixed(1),
  });

  // --- DEĞİŞİM ÖNBELLEĞİ (Sadece anlamlı değişiklikte DOM/SVG güncelle -> 150+ FPS!) ---
  const prev = {
    speed: -1,
    rpmTenths: -1,
    gearText: '',
    drift: false,
    turboPct: -1,
    turboActive: false,
    distText: '',
    fpsText: '',
    cameraName: '',
    isCockpit: null,
    headlightMode: -1,
    engineRunning: null,
    radioText: '',
    paranormalActive: false,
    drunkBucket: -1,
    cigLabel: '',
    drinkLabel: '',
  };

  function show() {
    hudRoot.classList.remove('hidden');
  }

  function hide() {
    hudRoot.classList.add('hidden');
    setRadioTooltip(null);
  }

  function showBanner(message, opts = {}) {
    eventText.textContent = message;
    eventBanner.classList.toggle('scary', Boolean(opts.scary));
    eventBanner.classList.toggle('cold', Boolean(opts.scary && opts.tone === 'cold'));
    eventBanner.classList.remove('hidden');
  }

  function hideBanner() {
    eventBanner.classList.add('hidden');
    eventBanner.classList.remove('scary', 'cold');
  }

  function setRadioTooltip(label, x = 0, y = 0) {
    if (!radioTooltip) return;
    if (!label) {
      radioTooltip.classList.add('hidden');
      return;
    }
    radioTooltip.textContent = label;
    radioTooltip.style.left = `${x}px`;
    radioTooltip.style.top = `${y}px`;
    radioTooltip.classList.remove('hidden');
  }

  function update(state) {
    // 1. Hız Kadranı (0 - 280 KM/H) + Analog İbre
    const speedRounded = Math.round(state.speedKmh);
    if (speedRounded !== prev.speed) {
      prev.speed = speedRounded;
      speedGauge.setValue(speedRounded);
      const speedDeg = -135 + Math.min(1, speedRounded / 280) * 270;
      speedNeedle.style.transform = `rotate(${speedDeg.toFixed(1)}deg)`;
    }

    // 2. Devir Kadranı (0.0 - 8.0 x1000 RPM) + Analog İbre
    const effectiveRpm = state.engineRunning ? state.rpm : 0;
    const rpmTenths = Math.round(effectiveRpm * 76);
    if (rpmTenths !== prev.rpmTenths) {
      prev.rpmTenths = rpmTenths;
      rpmGauge.setValue(rpmTenths);
      const rpmDeg = -135 + Math.min(1, rpmTenths / 80) * 270;
      rpmNeedle.style.transform = `rotate(${rpmDeg.toFixed(1)}deg)`;
    }

    // 3. Vites Göstergesi (R, N, 1, 2, 3, 4)
    let gearChar = String(state.gear);
    if (!state.engineRunning) gearChar = '—';
    else if (state.speedKmh < 1.5 && state.braking) gearChar = 'R';
    else if (state.speedKmh < 1.5) gearChar = 'N';
    if (gearChar !== prev.gearText) {
      prev.gearText = gearChar;
      gearVal.textContent = gearChar;
      gearWindow.classList.toggle('off', !state.engineRunning);
    }

    if (state.isDrifting !== prev.drift) {
      prev.drift = state.isDrifting;
      driftBadge.classList.toggle('active', state.isDrifting);
    }

    // 4. Hellfire Turbo (SHIFT) Barı & Kadran Alev Tepkisi
    const tPct = Math.round(state.turboFuel);
    if (tPct !== prev.turboPct) {
      prev.turboPct = tPct;
      turboFill.style.transform = `scaleX(${(tPct / 100).toFixed(3)})`;
      turboPct.textContent = `${tPct}%`;
    }
    if (state.turboActive !== prev.turboActive) {
      prev.turboActive = state.turboActive;
      gaugePanel.classList.toggle('turbo-active', state.turboActive);
    }

    // 5. Mesafe & FPS
    const distText = `${(state.distanceMeters / 1000).toFixed(2)} km`;
    if (distText !== prev.distText) {
      prev.distText = distText;
      distanceVal.textContent = distText;
    }

    const qTag = state.highQuality ? 'Bloom · ' : '';
    const fpsText = `${qTag}${state.fps} fps`;
    if (fpsText !== prev.fpsText) {
      prev.fpsText = fpsText;
      fpsVal.textContent = fpsText;
    }

    // 6. En Sol Alt Ufak Kısayol Değerleri
    if (state.engineRunning !== prev.engineRunning) {
      prev.engineRunning = state.engineRunning;
      if (scEngine) scEngine.textContent = state.engineRunning ? 'Kontak: Açık' : 'Kontak: Kapalı';
    }

    if (state.headlightMode !== prev.headlightMode) {
      prev.headlightMode = state.headlightMode;
      if (scHeadlight) scHeadlight.textContent = `Far: ${HEADLIGHT_LABELS[state.headlightMode] || 'Kısa'}`;
    }

    if (state.cameraName !== prev.cameraName) {
      prev.cameraName = state.cameraName;
      if (scCamera) scCamera.textContent = state.cameraName;
    }

    const radioShort =
      state.radioChannel === -1
        ? 'Teyp: Kapalı'
        : state.radioInterfered
          ? 'Teyp: Parazit'
          : `Teyp: ${(RADIO_STATIONS[state.radioChannel]?.name || '66.6 FM').split('—')[0].trim()}`;
    if (radioShort !== prev.radioText) {
      prev.radioText = radioShort;
      if (scRadio) scRadio.textContent = radioShort;
    }

    if (typeof state.cigPuffsLeft === 'number') {
      const cLabel =
        state.cigPuffsLeft > 0
          ? `Sigara ${state.cigPuffsLeft}/${state.maxCigPuffs || 8}`
          : 'Yeni sigara yak';
      if (cLabel !== prev.cigLabel) {
        prev.cigLabel = cLabel;
        if (scCig) scCig.textContent = cLabel;
      }
    }

    // 7. Kokpit (FPS) Kamera Opaklık Uyumu (0.35 kokpitte, 1.0 dış kameralarda)
    if (state.isCockpit !== prev.isCockpit) {
      prev.isCockpit = state.isCockpit;
      hudRoot.classList.toggle('hud-cockpit', state.isCockpit);
    }

    // 8. Paranormal Olay HUD Glitch / Chromatic Aberration Tepkisi
    const isParanormal = Boolean(state.paranormalActive || state.radioInterfered);
    if (isParanormal !== prev.paranormalActive) {
      prev.paranormalActive = isParanormal;
      hudRoot.classList.toggle('paranormal-active', isParanormal);
    }

    // 9. Alkol (Viski - G) HUD Bulanıklık & Salınım Tepkisi
    const drunkBucket = Math.round(state.drunkLevel * 20);
    if (drunkBucket !== prev.drunkBucket) {
      prev.drunkBucket = drunkBucket;
      const lvl = drunkBucket / 20;
      const active = lvl > 0.04;
      hudRoot.classList.toggle('drunk-active', active);
      hudRoot.style.setProperty('--hud-drunk-blur', active ? `${(lvl * 1.15).toFixed(2)}px` : '0px');
      hudRoot.style.setProperty('--hud-drunk-sway', active ? `${(lvl * 1.35).toFixed(2)}deg` : '0deg');

      const dLabel = lvl > 0.65 ? 'Sarhoş' : lvl > 0.05 ? 'Çakırkeyif' : 'Viski';
      if (dLabel !== prev.drinkLabel) {
        prev.drinkLabel = dLabel;
        if (scDrink) scDrink.textContent = dLabel;
      }
    }
  }

  return {
    show,
    hide,
    showBanner,
    hideBanner,
    setRadioTooltip,
    update,
  };
}
