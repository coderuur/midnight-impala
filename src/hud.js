import Gauge from 'svg-gauge';
import './hud.css';
import { RADIO_STATIONS } from './audio.js';

const HEADLIGHT_LABELS = ['KAPALI', 'KISA', 'UZUN'];

/**
 * MIDNIGHT IMPALA '67 — Modüler, Read-Only, Yüksek Performanslı 1967 Analog HUD
 * - Sağ Alt: İki adet svg-gauge kadranı (Hız 0-280 KM/H + Devir 0-8 x1000 RPM)
 *            + Retro Vites (R, N, 1-4) + Hellfire Turbo Barı
 * - Sol Alt: Klasik Delco Radyo + Minimal Durum Çubuğu (Kontak E, Far H, Kamera C) + Sigara/Viski
 * - Saf CSS dinamik efektler: Paranormal Glitch, Kokpit Opaklığı (0.35), Alkol Salınımı
 */
export function createHud(callbacks = {}) {
  const hudRoot = document.getElementById('hud');
  const distanceVal = document.getElementById('distance-val');
  const fpsVal = document.getElementById('fps-val');
  const eventBanner = document.getElementById('event-banner');
  const eventText = document.getElementById('event-text');

  // Sağ Alt: Analog Kadranlar & Turbo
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

  // Sol Alt: Durum Çubuğu + Delco Radyo + Aksiyonlar
  const statusEngine = document.getElementById('status-engine');
  const statusEngineVal = document.getElementById('status-engine-val');
  const statusHeadlight = document.getElementById('status-headlight');
  const statusHeadlightVal = document.getElementById('status-headlight-val');
  const statusCameraVal = document.getElementById('status-camera-val');

  const dialNeedle = document.getElementById('dial-needle');
  const radioStationName = document.getElementById('radio-station-name');
  const radioSignal = document.getElementById('radio-signal');
  const eqBars = document.getElementById('eq-bars');
  const radioBtns = document.querySelectorAll('.radio-btn');
  const btnSmoke = document.getElementById('btn-smoke');
  const btnDrink = document.getElementById('btn-drink');

  // --- SVG-GAUGE KADRANLARI (1967 Klasik Amerikan 270° Yay) ---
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
    max: 80, // 0..80 => 0.0 .. 8.0 x1000 RPM (akıcı hassasiyet için x10)
    dialStartAngle: 135,
    dialEndAngle: 45,
    value: 0,
    showValue: true,
    label: (v) => (v / 10).toFixed(1),
  });

  // --- ETKİLEŞİM DİNLEYİCİLERİ (Mevcut tuş atamalarıyla sıfır çakışma) ---
  radioBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (callbacks.onSelectRadio) callbacks.onSelectRadio(Number(btn.dataset.ch));
      btn.blur();
    });
  });

  if (btnSmoke) {
    btnSmoke.addEventListener('click', () => {
      if (callbacks.onSmoke) callbacks.onSmoke();
      btnSmoke.blur();
    });
  }
  if (btnDrink) {
    btnDrink.addEventListener('click', () => {
      if (callbacks.onDrink) callbacks.onDrink();
      btnDrink.blur();
    });
  }

  // --- DEĞİŞİM ÖNBELLEĞİ (Sadece anlamlı değişiklikte DOM/SVG güncelle -> 60+ FPS!) ---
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
    radioChannel: -99,
    radioInterfered: null,
    paranormalActive: false,
    drunkBucket: -1,
    smokeActive: false,
    cigLabel: ' SİGARA',
    drinkActive: false,
    drinkLabel: ' VİSKİ',
  };

  function show() {
    hudRoot.classList.remove('hidden');
  }

  function hide() {
    hudRoot.classList.add('hidden');
  }

  function showBanner(message) {
    eventText.textContent = message;
    eventBanner.classList.remove('hidden');
  }

  function hideBanner() {
    eventBanner.classList.add('hidden');
  }

  /**
   * Read-only oyun durumunu alır ve yalnızca değişen HUD parçalarını günceller.
   */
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
    const rpmTenths = Math.round(effectiveRpm * 76); // max ~7.6 x1000 RPM
    if (rpmTenths !== prev.rpmTenths) {
      prev.rpmTenths = rpmTenths;
      rpmGauge.setValue(rpmTenths);
      const rpmDeg = -135 + Math.min(1, rpmTenths / 80) * 270;
      rpmNeedle.style.transform = `rotate(${rpmDeg.toFixed(1)}deg)`;
    }

    // 3. Retro Vites Göstergesi (R, N, 1, 2, 3, 4)
    let gearChar = String(state.gear);
    if (!state.engineRunning) gearChar = '—';
    else if (state.speedKmh < 1.5 && state.braking) gearChar = 'R';
    else if (state.speedKmh < 1.5) gearChar = 'N';
    if (gearChar !== prev.gearText) {
      prev.gearText = gearChar;
      gearVal.textContent = gearChar;
      gearWindow.classList.toggle('off', !state.engineRunning);
    }

    // Drift göstergesi
    if (state.isDrifting !== prev.drift) {
      prev.drift = state.isDrifting;
      driftBadge.classList.toggle('active', state.isDrifting);
    }

    // 4. Hellfire Turbo (SHIFT) Barı & Kadran Alev Aydınlatması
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

    // 5. Mesafe & FPS / Grafik etiketi
    const distText = `${(state.distanceMeters / 1000).toFixed(2)} KM`;
    if (distText !== prev.distText) {
      prev.distText = distText;
      distanceVal.textContent = distText;
    }

    const qTag = state.highQuality ? 'BLOOM • ' : '';
    const fpsText = `${qTag}${state.fps} FPS`;
    if (fpsText !== prev.fpsText) {
      prev.fpsText = fpsText;
      fpsVal.textContent = fpsText;
    }

    // 6. Sol Alt Durum Çubuğu: Kontak [E], Far [H], Kamera [C]
    if (state.engineRunning !== prev.engineRunning) {
      prev.engineRunning = state.engineRunning;
      statusEngine.classList.toggle('off', !state.engineRunning);
      statusEngineVal.textContent = state.engineRunning ? 'AÇIK' : 'KAPALI';
    }

    if (state.headlightMode !== prev.headlightMode) {
      prev.headlightMode = state.headlightMode;
      statusHeadlight.classList.toggle('off', state.headlightMode === 0);
      statusHeadlight.classList.toggle('high', state.headlightMode === 2);
      statusHeadlightVal.textContent = HEADLIGHT_LABELS[state.headlightMode] || 'KISA';
    }

    if (state.cameraName !== prev.cameraName) {
      prev.cameraName = state.cameraName;
      statusCameraVal.textContent = state.cameraName;
    }

    // 7. Kokpit (FPS) Kamera Opaklık Uyumu (0.35 kokpitte, 1.0 dış kameralarda)
    if (state.isCockpit !== prev.isCockpit) {
      prev.isCockpit = state.isCockpit;
      hudRoot.classList.toggle('hud-cockpit', state.isCockpit);
    }

    // 8. Delco Radyo Kanalı & Sinyal Durumu
    if (state.radioChannel !== prev.radioChannel) {
      prev.radioChannel = state.radioChannel;
      prev.radioInterfered = null;
      radioBtns.forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.ch) === state.radioChannel);
      });

      if (state.radioChannel === -1) {
        radioStationName.textContent = 'OFF — SADECE V8 VE GECE';
        radioSignal.textContent = '○ KAPALI';
        radioSignal.classList.remove('static');
        eqBars.classList.add('off');
      } else {
        const st = RADIO_STATIONS[state.radioChannel];
        radioStationName.textContent = st.name;
        dialNeedle.style.left = st.needlePos;
        eqBars.classList.remove('off');
      }
    }

    if (state.radioChannel !== -1 && state.radioInterfered !== prev.radioInterfered) {
      prev.radioInterfered = state.radioInterfered;
      if (state.radioInterfered) {
        radioSignal.textContent = '▲ PARAZİT';
        radioSignal.classList.add('static');
      } else {
        radioSignal.textContent = '● SİNYAL GÜÇLÜ';
        radioSignal.classList.remove('static');
      }
    }

    // 9. Paranormal Olay HUD Glitch / Chromatic Aberration Tepkisi (Saf CSS)
    const isParanormal = Boolean(state.paranormalActive || state.radioInterfered);
    if (isParanormal !== prev.paranormalActive) {
      prev.paranormalActive = isParanormal;
      hudRoot.classList.toggle('paranormal-active', isParanormal);
    }

    // 10. Alkol (Viski - G) HUD Bulanıklık & Salınım Tepkisi (Saf CSS değişkenleri)
    const drunkBucket = Math.round(state.drunkLevel * 20); // 0..20 kademeli -> gereksiz style yazımını önler
    if (drunkBucket !== prev.drunkBucket) {
      prev.drunkBucket = drunkBucket;
      const lvl = drunkBucket / 20;
      const active = lvl > 0.04;
      hudRoot.classList.toggle('drunk-active', active);
      hudRoot.style.setProperty('--hud-drunk-blur', active ? `${(lvl * 1.15).toFixed(2)}px` : '0px');
      hudRoot.style.setProperty('--hud-drunk-sway', active ? `${(lvl * 1.35).toFixed(2)}deg` : '0deg');

      const dLabel = lvl > 0.65 ? ' SARHOŞ' : lvl > 0.05 ? ' ÇAKIRKEYİF' : ' VİSKİ';
      if (dLabel !== prev.drinkLabel && btnDrink && btnDrink.lastChild) {
        prev.drinkLabel = dLabel;
        btnDrink.lastChild.textContent = dLabel;
      }
    }

    // 11. Sigara (8 nefes sayacı) / Viski buton aktiflik vurgusu
    const smokeAct = state.handAction === 'smoke';
    if (smokeAct !== prev.smokeActive && btnSmoke) {
      prev.smokeActive = smokeAct;
      btnSmoke.classList.toggle('active', smokeAct);
    }
    if (typeof state.cigPuffsLeft === 'number' && btnSmoke && btnSmoke.lastChild) {
      const cLabel =
        state.cigPuffsLeft > 0
          ? ` SİGARA ${state.cigPuffsLeft}/${state.maxCigPuffs || 8}`
          : ' YENİ YAK';
      if (cLabel !== prev.cigLabel) {
        prev.cigLabel = cLabel;
        btnSmoke.lastChild.textContent = cLabel;
      }
    }
    const drinkAct = state.handAction === 'drink';
    if (drinkAct !== prev.drinkActive && btnDrink) {
      prev.drinkActive = drinkAct;
      btnDrink.classList.toggle('active', drinkAct);
    }
  }

  return {
    show,
    hide,
    showBanner,
    hideBanner,
    update,
  };
}
