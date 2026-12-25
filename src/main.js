import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import './style.css';
import { createImpala } from './impala.js';
import { createGothicWorld } from './world.js';
import { createEntitiesManager } from './entities.js';
import { createAudioEngine, RADIO_STATIONS } from './audio.js';
import { createCarPhysics } from './carPhysics.js';
import { CinematicPostShader } from './shaders.js';
import { createHud } from './hud.js';

// =========================================================================
// RENDERER (GÖLGELENDİRME + GECE IBL YANSIMA + HDR POST-PROCESSING)
// =========================================================================
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1.0);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.24;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.06, 340);

// Gece Ortam Yansıma Haritası (IBL) — SADECE Siyah 1967 Impala boyası & kromlara uygulanır (yol/ağaçlar boş yere IBL hesaplamaz -> 2x FPS!)
const nightEnvMap = (function createNightEnvironmentMap() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0c111d);

  const skyStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 12),
    new THREE.MeshBasicMaterial({ color: 0x7694c4, side: THREE.DoubleSide })
  );
  skyStrip.position.set(0, 12, -10);
  skyStrip.rotation.x = Math.PI / 2.6;
  envScene.add(skyStrip);

  [-14, 14].forEach((x) => {
    const lampStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 18),
      new THREE.MeshBasicMaterial({ color: 0xd1914e, side: THREE.DoubleSide })
    );
    lampStrip.position.set(x, 4, 0);
    lampStrip.rotation.y = Math.PI / 2;
    envScene.add(lampStrip);
  });

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
})();

// EffectComposer: İsteğe bağlı (Q tuşu ile açılan) Çeyrek-Çözünürlüklü HDR Bloom + Radial Blur
// Varsayılan mod: ULTRA HIZLI direkt render (60+ FPS garanti!)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth / 4), Math.floor(window.innerHeight / 4)),
  0.48,
  0.42,
  0.65
);
composer.addPass(bloomPass);

const cinematicPass = new ShaderPass(CinematicPostShader);
composer.addPass(cinematicPass);

// Varsayılan: false (Direkt tek-pass WebGL render = maksimum FPS); Q ile Bloom/Post açılır
let highQuality = false;

// =========================================================================
// UI ELEMANLARI & MODÜLER HUD
// =========================================================================
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const paranormalOverlay = document.getElementById('paranormal-overlay');
const turboOverlay = document.getElementById('turbo-overlay');
const drunkOverlay = document.getElementById('drunk-overlay');

startBtn.disabled = true;
startBtn.textContent = 'IMPALA YÜKLENİYOR... 0%';

let modelReady = false;
const world = createGothicWorld(scene);
const physics = createCarPhysics();
const impala = createImpala(
  () => {
    modelReady = true;
    startBtn.disabled = false;
    startBtn.textContent = 'KONTAĞI ÇEVİR';
  },
  (pct) => {
    if (!modelReady) startBtn.textContent = `IMPALA YÜKLENİYOR... ${pct}%`;
  }
);
impala.setEnvMap(nightEnvMap);
impala.root.position.set(physics.state.x, 0, 0);
scene.add(impala.root);

const audio = createAudioEngine();
// Sayfa açılır açılmaz 8 V8 WAV sesini arka planda indir -> KONTAĞI ÇEVİR anında 0ms marş!
audio.preload();

// =========================================================================
// OYUN DURUMU
// =========================================================================
let gameStarted = false;
let engineRunning = true;
let distanceMeters = 0;
let charmAngle = 0;
let charmVel = 0;
let skidSpawnTimer = 0;
let blurSmooth = 0;

let cameraMode = 0;
let cameraJustSwitched = true;
const CAMERA_NAMES = ['KOKPİT', 'DIŞ TAKİP', 'KAPUT', 'SİNEMATİK'];

let headlightMode = 1;
let headlightFlickerTimer = 0;
let shakeIntensity = 0;

const MAX_CIG_PUFFS = 8;
let cigPuffsLeft = MAX_CIG_PUFFS;
let handAction = 'idle';
let handActionTime = 0;
let smokeExhaled = false;
let drinkGulped = false;
let drunkLevel = 0;
let paranormalActive = false;
let statusBannerTimer = null;

function showTransientBanner(message, ms = 1600) {
  if (paranormalActive) return;
  hud.showBanner(message);
  if (statusBannerTimer) clearTimeout(statusBannerTimer);
  statusBannerTimer = setTimeout(() => {
    if (!paranormalActive) hud.hideBanner();
  }, ms);
}

const keys = {};

const hud = createHud({
  onSelectRadio: (ch) => {
    if (gameStarted) selectRadioChannel(ch);
  },
  onSmoke: triggerSmoke,
  onDrink: triggerDrink,
});

// =========================================================================
// PARANORMAL GERİ BİLDİRİMLER
// =========================================================================
const entities = createEntitiesManager(scene, audio, world, {
  onEventStart(message, tone) {
    paranormalActive = true;
    hud.showBanner(message);
    if (tone === 'cold') paranormalOverlay.classList.add('cold');
    else paranormalOverlay.classList.remove('cold');
  },
  onEventEnd() {
    paranormalActive = false;
    hud.hideBanner();
  },
  onParanormalFlash(tone) {
    if (tone === 'cold') paranormalOverlay.classList.add('cold');
    else paranormalOverlay.classList.remove('cold');
    paranormalOverlay.style.opacity = '0.9';
    shakeIntensity = Math.max(shakeIntensity, 0.14);
    setTimeout(() => {
      paranormalOverlay.style.opacity = '0';
    }, 450);
  },
  onHeadlightFlicker(duration) {
    headlightFlickerTimer = Math.max(headlightFlickerTimer, duration);
  },
});

// =========================================================================
// SOL EL SİGARA (F — 8 NEFES) & VİSKİ ŞİŞESİ (G) AKSİYONLARI
// =========================================================================
function triggerSmoke() {
  if (!gameStarted || handAction !== 'idle') return;

  // Sigara bittiyse F'ye basınca paketten yeni 8 nefeslik sigara yak!
  if (cigPuffsLeft <= 0) {
    cigPuffsLeft = MAX_CIG_PUFFS;
    impala.bottleGroup.visible = false;
    impala.setCigaretteProgress(cigPuffsLeft, MAX_CIG_PUFFS);
    audio.playSmokePuff();
    showTransientBanner(`YENİ SİGARA YAKILDI (${cigPuffsLeft}/${MAX_CIG_PUFFS})`, 1400);
    return;
  }

  handAction = 'smoke';
  handActionTime = 0;
  smokeExhaled = false;
  impala.bottleGroup.visible = false;
  impala.setCigaretteProgress(cigPuffsLeft, MAX_CIG_PUFFS);
  audio.playSmokePuff();
}

function triggerDrink() {
  if (!gameStarted || handAction !== 'idle') return;
  handAction = 'drink';
  handActionTime = 0;
  drinkGulped = false;
  impala.cigGroup.visible = false;
  impala.bottleGroup.visible = true;
  impala.setSeatBottleVisible(false);
}

// =========================================================================
// RADYO, FAR & KAMERA KONTROLLERİ
// =========================================================================
function selectRadioChannel(ch) {
  audio.init();
  audio.setRadioChannel(ch);
}

function cycleRadio() {
  const cur = audio.getCurrentChannel();
  const next = cur >= RADIO_STATIONS.length - 1 ? -1 : cur + 1;
  selectRadioChannel(next);
}

function cycleHeadlights() {
  headlightMode = (headlightMode + 1) % 3;
}

function cycleCamera() {
  cameraMode = (cameraMode + 1) % CAMERA_NAMES.length;
  cameraJustSwitched = true;
}

function toggleQuality() {
  highQuality = !highQuality;
  renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio, 1.25) : 1.0);
}

function enterFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) {
    el.requestFullscreen().catch(() => {});
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    enterFullscreen();
  } else if (document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
}

let lastFps = 60;
let fpsFrames = 0;
let fpsAccum = 0;

// Tek bir yeniden kullanılabilir HUD durum nesnesi (sıfır GC baskısı, read-only besleme)
const hudState = {
  speedKmh: 0,
  rpm: 0,
  gear: 1,
  braking: false,
  isDrifting: false,
  turboFuel: 100,
  turboActive: false,
  distanceMeters: 0,
  fps: 60,
  highQuality: false,
  cameraName: 'KOKPİT',
  isCockpit: true,
  headlightMode: 1,
  engineRunning: true,
  radioChannel: 0,
  radioInterfered: false,
  paranormalActive: false,
  drunkLevel: 0,
  handAction: 'idle',
  cigPuffsLeft: MAX_CIG_PUFFS,
  maxCigPuffs: MAX_CIG_PUFFS,
};

// =========================================================================
// KLAVYE & BAŞLATMA OLAYLARI
// =========================================================================
window.addEventListener('keydown', (e) => {
  const code = e.code;
  keys[code] = true;

  if (!gameStarted) {
    if (code === 'Enter' || code === 'Space') startGame();
    return;
  }

  if (code === 'KeyE') {
    engineRunning = !engineRunning;
    audio.triggerIgnition(engineRunning);
    showTransientBanner(engineRunning ? 'V8 ATEŞLENDİ' : 'KONTAK KAPATILDI [E]', 1600);
  }
  if (code === 'KeyF') triggerSmoke();
  if (code === 'KeyG') triggerDrink();
  if (code === 'KeyR') cycleRadio();
  if (code === 'KeyC') cycleCamera();
  if (code === 'KeyQ') toggleQuality();
  if (code === 'KeyM') toggleFullscreen();
  if (code === 'KeyH') cycleHeadlights();
  if (code === 'Space') {
    e.preventDefault();
    audio.playHorn();
  }
  if (code === 'Digit1') selectRadioChannel(0);
  if (code === 'Digit2') selectRadioChannel(1);
  if (code === 'Digit3') selectRadioChannel(2);
  if (code === 'Digit4') selectRadioChannel(3);
  if (code === 'Digit5' || code === 'Digit0') selectRadioChannel(-1);
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

function startGame() {
  if (gameStarted || !modelReady) return;
  gameStarted = true;
  engineRunning = true;
  enterFullscreen();
  audio.init();
  selectRadioChannel(0);
  // Marş (START_UP.wav) ve rölanti (IDLE) duyulsun diye hafif başla; W ile V8 kükreyerek kalkar!
  physics.state.speedMps = 4;
  startScreen.classList.add('fade-out');
  hud.show();
}

startBtn.addEventListener('click', startGame);

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w / 4), Math.floor(h / 4));
});

// =========================================================================
// SOL EL KONUM & ANİMASYON GÜNCELLEME (SIFIR PER-FRAME ALLOCATION)
// =========================================================================
const tempExhalePos = new THREE.Vector3(-0.36, 0.99, -0.05);
const chaseCamTarget = new THREE.Vector3();

function updateHandActions(dt, steerAngle) {
  let tNorm = 0;

  if (handAction === 'smoke') {
    handActionTime += dt;
    const total = 2.25;
    tNorm = Math.min(1, handActionTime / total);

    if (!smokeExhaled && tNorm >= 0.64) {
      smokeExhaled = true;
      impala.spawnSmokePuff(tempExhalePos, 11, true);
      cigPuffsLeft = Math.max(0, cigPuffsLeft - 1);
      impala.setCigaretteProgress(cigPuffsLeft, MAX_CIG_PUFFS);
      if (cigPuffsLeft === 0) {
        showTransientBanner('SİGARA BİTTİ — YENİSİ İÇİN [F]', 2000);
      }
    }
    if (tNorm >= 1) {
      handAction = 'idle';
      tNorm = 0;
      impala.setCigaretteProgress(cigPuffsLeft, MAX_CIG_PUFFS);
    }
  } else if (handAction === 'drink') {
    handActionTime += dt;
    const total = 2.75;
    tNorm = Math.min(1, handActionTime / total);

    const holdingBottle = tNorm >= 0.14 && tNorm <= 0.86;
    impala.bottleGroup.visible = holdingBottle;
    impala.setSeatBottleVisible(!holdingBottle);
    impala.cigGroup.visible = !holdingBottle && cigPuffsLeft > 0;

    if (!drinkGulped && tNorm >= 0.45) {
      drinkGulped = true;
      audio.playDrinkGulp();
      drunkLevel = Math.min(1, drunkLevel + 0.42);
    }
    if (tNorm >= 1) {
      handAction = 'idle';
      tNorm = 0;
      impala.bottleGroup.visible = false;
      impala.setSeatBottleVisible(true);
      impala.setCigaretteProgress(cigPuffsLeft, MAX_CIG_PUFFS);
    }
  }

  impala.updateDriverArms(dt, steerAngle, handAction, tNorm);
}

// =========================================================================
// ANA OYUN DÖNGÜSÜ
// =========================================================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  cinematicPass.uniforms.uTime.value = elapsed;

  if (!gameStarted) {
    impala.setFirstPersonMode(false, false);
    impala.updateGhostRiderFlames(elapsed, false);
    impala.updateWheels(dt, 10, 0);
    impala.updateDriverArms(dt, 0, 'idle', 0);
    world.update(dt, 10, elapsed);
    const angle = elapsed * 0.28;
    camera.position.set(
      physics.state.x + Math.sin(angle) * 5.8,
      1.65 + Math.sin(elapsed * 0.6) * 0.14,
      Math.cos(angle) * 5.8
    );
    camera.lookAt(physics.state.x, 0.88, -0.2);
    if (highQuality) composer.render();
    else renderer.render(scene, camera);
    return;
  }

  // --- 1. ARCADE CAR PHYSICS STEP ---
  const drunkSway = drunkLevel > 0.05 ? Math.sin(elapsed * 1.65) * drunkLevel * 0.62 : 0;
  drunkLevel = Math.max(0, drunkLevel - dt * 0.022);

  const throttleInput = engineRunning && (keys['KeyW'] || keys['ArrowUp']) ? 1 : 0;
  const brakeInput = keys['KeyS'] || keys['ArrowDown'] ? 1 : 0;

  const phys = physics.step(
    dt,
    {
      throttle: throttleInput,
      brake: brakeInput,
      steerRaw: (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0),
      boost: engineRunning && (keys['ShiftLeft'] || keys['ShiftRight']),
      handbrake: Boolean(keys['KeyX']),
    },
    drunkSway
  );

  distanceMeters += phys.speedMps * dt;

  if (phys.isDrifting) {
    skidSpawnTimer += dt;
    if (skidSpawnTimer >= 0.035) {
      skidSpawnTimer = 0;
      world.addSkidMark(phys.x, phys.driftAngle);
    }
  }

  // --- 2. ARABA KONUMU & SÜSPANSİYON ---
  impala.root.position.x = phys.x;
  impala.root.rotation.y = phys.driftAngle;
  impala.bodyGroup.rotation.x = phys.pitch;
  impala.bodyGroup.rotation.z = phys.roll;

  const boostVib = phys.turboActive ? 0.005 : 0;
  const vib =
    (Math.sin(elapsed * 42) * (0.0018 + boostVib) + Math.cos(elapsed * 27) * 0.0014) *
    (0.4 + phys.speedMps / 78);
  impala.bodyGroup.position.y = vib;

  // --- 3. GERÇEK DİREKSİYON (GÖBEK + SİMİT), 4 TEKERLEK, IK GHOST RIDER KOLLARI & ALEVLER ---
  impala.setSteeringAngle(phys.steerAngle * 0.78);
  impala.updateWheels(dt, phys.speedMps, phys.steerAngle);
  updateHandActions(dt, phys.steerAngle);

  const speedRatio = Math.min(1, phys.speedMps / 78);

  const steerEff = Math.min(1, phys.speedMps / 8);
  const charmForce = -charmAngle * 22 - phys.steerAngle * 5.2 * steerEff;
  charmVel += charmForce * dt;
  charmVel *= Math.pow(0.18, dt);
  charmAngle += charmVel * dt;
  impala.charmPivot.rotation.z = charmAngle;

  impala.updateGhostRiderFlames(elapsed, phys.turboActive);
  impala.setDriverHeadYaw(phys.steerAngle * 0.24);

  for (const flame of impala.turboFlames) {
    flame.visible = phys.turboActive;
    if (phys.turboActive) {
      flame.scale.set(1, 1, 0.85 + Math.random() * 0.45);
    }
  }
  impala.turboLight.visible = phys.turboActive;
  impala.turboLight.intensity = phys.turboActive ? 6.5 + Math.random() * 2.5 : 0;

  // --- 4. FARLAR, VOLUMETRİK SHADER HÜZMESİ & PARANORMAL TİTREME ---
  let flickerMult = 1;
  if (headlightFlickerTimer > 0) {
    headlightFlickerTimer -= dt;
    flickerMult = Math.sin(elapsed * 46) > -0.25 ? 0.12 : 1.15;
  }

  const baseIntensity = headlightMode === 2 ? 40 : headlightMode === 1 ? 26 : 0;
  const baseDist = headlightMode === 2 ? 170 : headlightMode === 1 ? 115 : 1;
  impala.headlights.forEach((hl) => {
    hl.intensity = baseIntensity * flickerMult;
    hl.distance = baseDist;
  });
  impala.headlightBeams.forEach((beam) => {
    beam.visible = headlightMode !== 0 && flickerMult > 0.4;
    beam.scale.set(1, headlightMode === 2 ? 1.42 : 1, 1);
  });
  impala.roadFillLight.intensity = (headlightMode === 0 ? 0 : 2.8) * flickerMult;
  impala.setHeadlightEmissive(headlightMode !== 0 && flickerMult >= 0.5);

  // --- 5. DÜNYA, PARANORMAL OLAYLAR & GERÇEK V8 SES MODU ---
  world.update(dt, phys.speedMps, elapsed);
  entities.update(dt, phys.speedMps, phys.x);
  audio.update(dt, speedRatio, phys.turboActive, phys.rpm, phys.isDrifting, {
    throttle: throttleInput,
    brake: brakeInput,
    isInterior: cameraMode === 0,
  });

  // --- 6. KAMERA, DİNAMİK FOV & SIFIR-FPS-KAYIPLI ALKOLLÜLÜK EFEKTİ ---
  const drunkFovWave = drunkLevel > 0.04 ? Math.sin(elapsed * 1.3) * drunkLevel * 3.2 : 0;
  const targetFov = (phys.turboActive ? 83 : 64 + Math.min(1, phys.speedMps / 50) * 5) + drunkFovWave;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }

  const targetBlur = phys.turboActive ? 1.0 : Math.max(0, (phys.speedMps - 45) / 35) * 0.45;
  blurSmooth += (targetBlur - blurSmooth) * Math.min(1, dt * 6);
  cinematicPass.uniforms.uBlurStrength.value = blurSmooth;
  cinematicPass.uniforms.uDrunkAmount.value = drunkLevel;
  bloomPass.strength = phys.turboActive ? 0.78 : 0.52;

  if (shakeIntensity > 0) {
    shakeIntensity = Math.max(0, shakeIntensity - dt * 0.65);
  }
  const turboShake = phys.turboActive ? 0.032 : 0;
  const driftShake = phys.isDrifting ? 0.015 : 0;
  const totalShake = shakeIntensity + turboShake + driftShake;
  const shakeX = (Math.random() - 0.5) * totalShake;
  const shakeY = (Math.random() - 0.5) * totalShake;
  const drunkRoll = drunkLevel > 0.04 ? Math.sin(elapsed * 1.35) * drunkLevel * 0.068 : 0;
  const drunkBobY = drunkLevel > 0.04 ? Math.cos(elapsed * 2.0) * drunkLevel * 0.016 : 0;

  camera.up.set(0, 1, 0);

  if (cameraMode === 0) {
    // 1. ŞAHIS FULL-BODY FPS KOKPİT — Direksiyon simidi, iki kavrayan el ve parmak arası sigara tam kadrajda!
    impala.setFirstPersonMode(true, false);
    camera.position.set(
      phys.x - 0.36 + shakeX * 0.35,
      1.12 + vib + drunkBobY + shakeY * 0.35,
      0.11
    );
    camera.lookAt(phys.x - 0.36 - phys.steerAngle * 0.45, 0.85 + phys.pitch * 3.5, -12);
    camera.rotation.z += drunkRoll + phys.roll * 0.32;
  } else if (cameraMode === 1) {
    impala.setFirstPersonMode(false, false);
    const zPull = phys.turboActive ? 7.2 : 6.4;
    chaseCamTarget.set(phys.x * 0.85 - phys.driftAngle * 2.2 + shakeX, 2.08 + shakeY, zPull);
    if (cameraJustSwitched) {
      camera.position.copy(chaseCamTarget);
    } else {
      camera.position.lerp(chaseCamTarget, Math.min(1, dt * 8));
    }
    camera.lookAt(phys.x, 0.95, -14);
    camera.rotation.z += drunkRoll * 0.55;
  } else if (cameraMode === 2) {
    impala.setFirstPersonMode(false, true);
    camera.position.set(phys.x + shakeX * 0.4, 1.38 + vib + shakeY * 0.4, -0.55);
    camera.lookAt(phys.x - phys.steerAngle * 0.6, 0.95 + phys.pitch * 4, -28);
    camera.rotation.z += phys.roll * 0.25 + drunkRoll * 0.6;
  } else {
    impala.setFirstPersonMode(false, false);
    const cineX = THREE.MathUtils.clamp(phys.x - 1.75, -4.3, 4.3);
    camera.position.set(cineX + shakeX, 1.48 + shakeY, -4.35);
    camera.lookAt(phys.x - 0.25, 0.98, 0.25);
  }
  cameraJustSwitched = false;

  // --- 7. MODÜLER HUD GÜNCELLEMESİ (Read-Only + Önbellekli DOM/SVG -> sıfır FPS kaybı) ---
  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    lastFps = Math.round(fpsFrames / fpsAccum);
    fpsFrames = 0;
    fpsAccum = 0;
  }

  turboOverlay.style.opacity = phys.turboActive ? '0.85' : '0';

  // Hafif alkollülük görsel efekti (0 FPS maliyetli GPU CSS blur + sıcak amber kenar vinyeti + nefes alma)
  if (drunkLevel > 0.04) {
    const pulse = 0.85 + Math.sin(elapsed * 2.1) * 0.15;
    drunkOverlay.style.opacity = String(Math.min(0.92, drunkLevel * 0.95 * pulse));
    const blurPx = (drunkLevel * 1.75 * pulse).toFixed(2);
    const sat = (1 + drunkLevel * 0.35).toFixed(2);
    canvas.style.filter = `blur(${blurPx}px) saturate(${sat})`;
  } else if (canvas.style.filter) {
    drunkOverlay.style.opacity = '0';
    canvas.style.filter = '';
  }

  hudState.speedKmh = phys.speedKmh;
  hudState.rpm = phys.rpm;
  hudState.gear = phys.gear;
  hudState.braking = brakeInput > 0;
  hudState.isDrifting = phys.isDrifting;
  hudState.turboFuel = phys.turboFuel;
  hudState.turboActive = phys.turboActive;
  hudState.distanceMeters = distanceMeters;
  hudState.fps = lastFps;
  hudState.highQuality = highQuality;
  hudState.cameraName = CAMERA_NAMES[cameraMode];
  hudState.isCockpit = cameraMode === 0;
  hudState.headlightMode = headlightMode;
  hudState.engineRunning = engineRunning;
  hudState.radioChannel = audio.getCurrentChannel();
  hudState.radioInterfered = audio.isInterfered();
  hudState.paranormalActive = paranormalActive;
  hudState.drunkLevel = drunkLevel;
  hudState.handAction = handAction;
  hudState.cigPuffsLeft = cigPuffsLeft;
  hudState.maxCigPuffs = MAX_CIG_PUFFS;
  hud.update(hudState);

  if (highQuality) composer.render();
  else renderer.render(scene, camera);
}

animate();
