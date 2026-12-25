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
import { createMenuSystem } from './menu.js';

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
// UI ELEMANLARI, MODÜLER HUD & KLASİK MENÜ SİSTEMİ
// =========================================================================
const paranormalOverlay = document.getElementById('paranormal-overlay');
const turboOverlay = document.getElementById('turbo-overlay');
const drunkOverlay = document.getElementById('drunk-overlay');

let modelReady = false;
// Oyun durum makinesi: 'menu' | 'transition_in' | 'playing' | 'paused' | 'transition_out'
let gameState = 'menu';

const world = createGothicWorld(scene);
const physics = createCarPhysics();

const menu = createMenuSystem({
  onStartNew: () => beginDriveTransition(null),
  onLoadSave: (saveData) => beginDriveTransition(saveData),
  onResume: resumeFromPause,
  onReturnToMain: returnToMainMenu,
  onToggleQuality: toggleQuality,
  onToggleFullscreen: toggleFullscreen,
  getSnapshot: getCurrentRunSnapshot,
});

const impala = createImpala(
  () => {
    modelReady = true;
    menu.setModelReady();
  },
  (pct) => {
    if (!modelReady) menu.setLoadingProgress(pct);
  }
);
impala.setEnvMap(nightEnvMap);
impala.root.position.set(physics.state.x, 0, 0);
scene.add(impala.root);

const audio = createAudioEngine();
// Sayfa açılır açılmaz 8 V8 WAV sesini arka planda indir -> BAŞLA anında 0ms marş!
audio.preload();

// =========================================================================
// OYUN DURUMU & SİNEMATİK KAMERA GEÇİŞ DEĞİŞKENLERİ
// =========================================================================
let engineRunning = true;
let distanceMeters = 0;
let charmAngle = 0;
let charmVel = 0;
let skidSpawnTimer = 0;
let blurSmooth = 0;

let cameraMode = 0;
let cameraJustSwitched = true;
const CAMERA_NAMES = ['Kokpit', 'Dış takip', 'Kaput', 'Sinematik'];

let headlightMode = 1;
let headlightFlickerTimer = 0;
let shakeIntensity = 0;
const lastParanormalFx = {
  steerPull: 0,
  speedDrag: 0,
  speedBoost: 0,
  engineStall: false,
  suspendBounce: 0,
  shake: 0,
};

// Sinematik geçiş zamanlayıcı & Bezier noktaları (sıfır per-frame allocation!)
let transitionTime = 0;
const TRANSITION_IN_DUR = 1.85;
const TRANSITION_OUT_DUR = 1.15;
const transStartPos = new THREE.Vector3();
const transMidPos = new THREE.Vector3();
const transEndPos = new THREE.Vector3();
const transStartLook = new THREE.Vector3();
const transMidLook = new THREE.Vector3();
const transEndLook = new THREE.Vector3();
const tmpCamPos = new THREE.Vector3();
const tmpCamLook = new THREE.Vector3();
const showroomPos = new THREE.Vector3();
const showroomLook = new THREE.Vector3();

function smootherstep(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function quadBezier(out, p0, p1, p2, s) {
  const inv = 1 - s;
  out.x = inv * inv * p0.x + 2 * inv * s * p1.x + s * s * p2.x;
  out.y = inv * inv * p0.y + 2 * inv * s * p1.y + s * s * p2.y;
  out.z = inv * inv * p0.z + 2 * inv * s * p1.z + s * s * p2.z;
  return out;
}

function computeShowroomCamera(elapsed) {
  const cx = physics.state.x;
  // Ön-sol 3/4 açı: Kamera +Z'ye baktığı için +X ekran SOLU, -X ekran SAĞIDIR!
  // lookAt.x = cx + 1.45 -> Siyah 1967 Impala + Alevli Ghost Rider ekranın SAĞ %68'inde, sol menüden %100 temiz!
  showroomPos.set(
    cx - 2.35 + Math.sin(elapsed * 0.20) * 0.42,
    1.38 + Math.sin(elapsed * 0.42) * 0.04,
    -4.95 + Math.cos(elapsed * 0.20) * 0.30
  );
  showroomLook.set(cx + 1.45, 0.86, -0.10);
}

function getCurrentRunSnapshot() {
  return {
    distanceMeters,
    speedKmh: physics.state.speedKmh,
    carX: physics.state.x,
    radioChannel: audio.getCurrentChannel(),
    headlightMode,
    cameraMode,
    cigPuffsLeft,
    engineRunning,
  };
}

const MAX_CIG_PUFFS = 8;
let cigPuffsLeft = MAX_CIG_PUFFS;
let handAction = 'idle';
let handActionTime = 0;
let smokeExhaled = false;
let drinkCapOpened = false;
let drinkGulp1 = false;
let drinkGulp2 = false;
let drinkCapClosed = false;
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

const hud = createHud();

// =========================================================================
// FPS KOKPİT 3D TEYP TIKLAMA & HOVER RAYCASTER (Sadece FPS modunda aktif!)
// =========================================================================
const radioRaycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let lastActiveRadioChannel = 0;

function pickDashboardRadio(clientX, clientY) {
  if (gameState !== 'playing' || cameraMode !== 0 || !impala.radioInteractables.length) return null;
  pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
  pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
  radioRaycaster.setFromCamera(pointerNdc, camera);
  const hits = radioRaycaster.intersectObjects(impala.radioInteractables, false);
  return hits.length > 0 ? hits[0].object : null;
}

canvas.addEventListener('pointermove', (e) => {
  const hit = pickDashboardRadio(e.clientX, e.clientY);
  impala.setRadioHover(hit);
  if (hit) {
    canvas.style.cursor = 'pointer';
    hud.setRadioTooltip(hit.userData.radioLabel || 'Delco Teyp', e.clientX, e.clientY);
  } else {
    if (canvas.style.cursor) canvas.style.cursor = '';
    hud.setRadioTooltip(null);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const hit = pickDashboardRadio(e.clientX, e.clientY);
  if (!hit) return;

  audio.init();
  audio.playRadioClick();

  if (typeof hit.userData.radioChannel === 'number') {
    const ch = hit.userData.radioChannel;
    if (ch !== -1) lastActiveRadioChannel = ch;
    selectRadioChannel(ch);
  } else if (hit.userData.radioAction === 'cycle') {
    cycleRadio();
  } else if (hit.userData.radioAction === 'toggle') {
    if (audio.getCurrentChannel() === -1) {
      selectRadioChannel(lastActiveRadioChannel);
    } else {
      selectRadioChannel(-1);
    }
  }
});

// =========================================================================
// PARANORMAL GERİ BİLDİRİMLER
// =========================================================================
const entities = createEntitiesManager(scene, audio, world, {
  onEventStart(message, tone) {
    paranormalActive = true;
    hud.showBanner(message, { scary: true, tone });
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
  if (gameState !== 'playing' || handAction !== 'idle') return;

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
  if (gameState !== 'playing' || handAction !== 'idle') return;
  handAction = 'drink';
  handActionTime = 0;
  drinkCapOpened = false;
  drinkGulp1 = false;
  drinkGulp2 = false;
  drinkCapClosed = false;
  impala.cigGroup.visible = false;
  impala.bottleGroup.visible = true;
  impala.setSeatBottleVisible(false);
}

// =========================================================================
// RADYO, FAR & KAMERA KONTROLLERİ
// =========================================================================
function selectRadioChannel(ch) {
  audio.init();
  if (ch !== -1) lastActiveRadioChannel = ch;
  audio.setRadioChannel(ch);
}

function cycleRadio() {
  const cur = audio.getCurrentChannel();
  const next = cur >= RADIO_STATIONS.length - 1 ? -1 : cur + 1;
  audio.playRadioClick();
  selectRadioChannel(next);
}

function cycleHeadlights() {
  headlightMode = (headlightMode + 1) % 3;
}

function cycleCamera() {
  cameraMode = (cameraMode + 1) % CAMERA_NAMES.length;
  cameraJustSwitched = true;
  if (cameraMode !== 0) {
    impala.setRadioHover(null);
    hud.setRadioTooltip(null);
    if (canvas.style.cursor) canvas.style.cursor = '';
  }
}

function toggleQuality() {
  highQuality = !highQuality;
  renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio, 1.25) : 1.0);
  menu.setQualityLabel(highQuality);
}

function isAlreadyFullscreen() {
  return (
    Boolean(document.fullscreenElement) ||
    (window.innerHeight >= screen.height - 10 && window.innerWidth >= screen.width - 10)
  );
}

function enterFullscreen() {
  if (isAlreadyFullscreen()) return;
  const el = document.documentElement;
  if (el.requestFullscreen) {
    el.requestFullscreen().catch(() => {});
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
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
// KLAVYE, SİNEMATİK GEÇİŞLER & ARA MENÜ (ESC) YÖNETİMİ
// =========================================================================
function clearMovementKeys() {
  for (const k of Object.keys(keys)) keys[k] = false;
}

function beginDriveTransition(saveData) {
  if (!modelReady || (gameState !== 'menu' && gameState !== 'paused')) return;

  // Yeni sürüş veya kayıtlı oyun yükle
  if (saveData) {
    distanceMeters = saveData.distanceMeters || 0;
    physics.state.x = THREE.MathUtils.clamp(saveData.carX ?? 2.55, -4.0, 4.0);
    headlightMode = saveData.headlightMode ?? 1;
    cameraMode = saveData.cameraMode ?? 0;
    cigPuffsLeft = saveData.cigPuffsLeft ?? MAX_CIG_PUFFS;
    engineRunning = saveData.engineRunning ?? true;
    selectRadioChannel(saveData.radioChannel ?? 0);
  } else {
    distanceMeters = 0;
    physics.state.x = 2.55;
    physics.state.lateralVel = 0;
    physics.state.steerAngle = 0;
    physics.state.driftAngle = 0;
    physics.state.turboFuel = 100;
    headlightMode = 1;
    cameraMode = 0;
    cigPuffsLeft = MAX_CIG_PUFFS;
    engineRunning = true;
    drunkLevel = 0;
    selectRadioChannel(0);
  }

  handAction = 'idle';
  impala.bottleGroup.visible = false;
  impala.setSeatBottleVisible(true);
  impala.setCigaretteProgress(cigPuffsLeft, MAX_CIG_PUFFS);
  impala.root.position.x = physics.state.x;
  impala.root.rotation.y = 0;
  physics.state.speedMps = 4;

  // Tam ekranı tetikle & V8 marşını ateşle!
  enterFullscreen();
  audio.init();
  audio.triggerIgnition(true);

  // Sinematik kamera geçiş noktalarını hazırla (Showroom -> Sürücü Penceresi -> Kokpit Gözü)
  const cx = physics.state.x;
  transStartPos.copy(camera.position);
  transMidPos.set(cx - 2.15, 1.36, -0.95);
  transEndPos.set(cx - 0.36, 1.12, 0.11);

  transStartLook.copy(showroomLook);
  transMidLook.set(cx - 0.36, 0.88, -0.32);
  transEndLook.set(cx - 0.36, 0.85, -12);

  transitionTime = 0;
  gameState = 'transition_in';
  menu.hideAllMenus(true); // sinematik siyah şeritler geçiş bitene kadar kalsın
}

function openPauseMenu() {
  if (gameState !== 'playing') return;
  gameState = 'paused';
  clearMovementKeys();
  impala.setRadioHover(null);
  hud.setRadioTooltip(null);
  if (canvas.style.cursor) canvas.style.cursor = '';
  menu.autoSave(getCurrentRunSnapshot());
  menu.showPauseMenu(getCurrentRunSnapshot());
}

function resumeFromPause() {
  if (gameState !== 'paused') return;
  gameState = 'playing';
  menu.hideAllMenus(false);
}

function returnToMainMenu() {
  if (gameState !== 'paused' && gameState !== 'playing') return;
  clearMovementKeys();
  hud.hide();
  menu.hideAllMenus(true);
  audio.triggerIgnition(false);
  audio.setRadioChannel(-1);
  turboOverlay.style.opacity = '0';
  drunkOverlay.style.opacity = '0';
  canvas.style.filter = '';

  const cx = physics.state.x;
  transStartPos.copy(camera.position);
  transMidPos.set(cx - 2.15, 1.38, -1.1);
  computeShowroomCamera(clock.elapsedTime);
  transEndPos.copy(showroomPos);

  transStartLook.set(cx - 0.36, 0.86, -8);
  transMidLook.set(cx - 0.45, 0.88, -0.3);
  transEndLook.copy(showroomLook);

  transitionTime = 0;
  gameState = 'transition_out';
}

window.addEventListener('keydown', (e) => {
  const code = e.code;

  // Menü / Ara Menü aktifken klavyeyi menüye yönlendir
  if (gameState === 'menu' || gameState === 'paused') {
    if (menu.handleKeyDown(code)) {
      e.preventDefault();
      return;
    }
    if (code === 'KeyM') toggleFullscreen();
    return;
  }

  // Sinematik geçiş sırasında tuşları beklet
  if (gameState === 'transition_in' || gameState === 'transition_out') {
    return;
  }

  if (code === 'Escape' || code === 'KeyP') {
    e.preventDefault();
    openPauseMenu();
    return;
  }

  keys[code] = true;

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
  if (code === 'Digit1') { audio.playRadioClick(); selectRadioChannel(0); }
  if (code === 'Digit2') { audio.playRadioClick(); selectRadioChannel(1); }
  if (code === 'Digit3') { audio.playRadioClick(); selectRadioChannel(2); }
  if (code === 'Digit4') { audio.playRadioClick(); selectRadioChannel(3); }
  if (code === 'Digit5' || code === 'Digit0') { audio.playRadioClick(); selectRadioChannel(-1); }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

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
    // 5.6 saniyelik uzun, detaylı içme + kapak açma/kapatma animasyonu!
    const total = 5.6;
    tNorm = Math.min(1, handActionTime / total);

    const holdingBottle = tNorm >= 0.11 && tNorm <= 0.94;
    impala.bottleGroup.visible = holdingBottle;
    impala.setSeatBottleVisible(!holdingBottle);
    impala.cigGroup.visible = !holdingBottle && cigPuffsLeft > 0;

    if (!drinkCapOpened && tNorm >= 0.36) {
      drinkCapOpened = true;
      audio.playCapOpen();
    }
    if (!drinkGulp1 && tNorm >= 0.52) {
      drinkGulp1 = true;
      audio.playDrinkGulp();
      drunkLevel = Math.min(1, drunkLevel + 0.24);
    }
    if (!drinkGulp2 && tNorm >= 0.62) {
      drinkGulp2 = true;
      audio.playDrinkGulp();
      drunkLevel = Math.min(1, drunkLevel + 0.22);
    }
    if (!drinkCapClosed && tNorm >= 0.80) {
      drinkCapClosed = true;
      audio.playCapClose();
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

  if (gameState === 'menu') {
    // CANLI 3D SHOWROOM: Siyah 1967 Impala + Alevli Ghost Rider sağ tarafta gece yolunda süzülür!
    impala.setFirstPersonMode(false, false);
    impala.setSteeringAngle(0);
    impala.updateGhostRiderFlames(elapsed, false);
    impala.updateWheels(dt, 9, 0);
    impala.updateDriverArms(dt, 0, 'idle', 0);
    impala.headlights.forEach((hl) => { hl.intensity = 28; hl.distance = 120; });
    impala.headlightBeams.forEach((beam) => { beam.visible = true; beam.scale.set(1, 1, 1); });
    impala.setHeadlightEmissive(true);
    impala.updateCockpitInstruments(dt, {
      speedKmh: 32,
      rpm: 0.25,
      turboFuel: 100,
      turboActive: false,
      engineRunning: true,
      throttle: 0,
      brake: 0,
      gear: 1,
      flickerMult: 1,
    });
    impala.updateDashboardRadio(dt, 0, false, true);
    world.update(dt, 9, elapsed);

    computeShowroomCamera(elapsed);
    camera.fov = 48;
    camera.updateProjectionMatrix();
    camera.position.copy(showroomPos);
    camera.lookAt(showroomLook);

    if (highQuality) composer.render();
    else renderer.render(scene, camera);
    return;
  }

  if (gameState === 'transition_in') {
    // SİNEMATİK KOKPİT GEÇİŞİ: Showroom'dan sürücü penceresi çevresinden kokpit içine akıcı uçuş!
    transitionTime += dt;
    const rawT = Math.min(1, transitionTime / TRANSITION_IN_DUR);
    const s = smootherstep(rawT);

    const enteringCockpit = s >= 0.72;
    impala.setFirstPersonMode(enteringCockpit, false);
    impala.setSteeringAngle(0);
    impala.updateGhostRiderFlames(elapsed, false);
    impala.updateWheels(dt, 9 - s * 4, 0);
    impala.updateDriverArms(dt, 0, 'idle', 0);
    world.update(dt, 9 - s * 4, elapsed);
    audio.update(dt, 0.08, false, 0.22, false, { throttle: 0, brake: 0, isInterior: enteringCockpit });

    quadBezier(tmpCamPos, transStartPos, transMidPos, transEndPos, s);
    quadBezier(tmpCamLook, transStartLook, transMidLook, transEndLook, s);
    camera.fov = THREE.MathUtils.lerp(48, 64, s);
    camera.updateProjectionMatrix();
    camera.position.copy(tmpCamPos);
    camera.lookAt(tmpCamLook);

    if (rawT >= 0.74) menu.setCinemaBars(false);

    if (rawT >= 1) {
      gameState = 'playing';
      cameraJustSwitched = true;
      hud.show();
    }

    if (highQuality) composer.render();
    else renderer.render(scene, camera);
    return;
  }

  if (gameState === 'transition_out') {
    // ANA MENÜYE DÖNÜŞ GEÇİŞİ: Kokpitten akıcı biçimde dış 3/4 showroom açısına çıkış!
    transitionTime += dt;
    const rawT = Math.min(1, transitionTime / TRANSITION_OUT_DUR);
    const s = smootherstep(rawT);

    impala.setFirstPersonMode(s < 0.25, false);
    impala.updateGhostRiderFlames(elapsed, false);
    impala.updateWheels(dt, 8, 0);
    impala.updateDriverArms(dt, 0, 'idle', 0);
    world.update(dt, 8, elapsed);

    quadBezier(tmpCamPos, transStartPos, transMidPos, transEndPos, s);
    quadBezier(tmpCamLook, transStartLook, transMidLook, transEndLook, s);
    camera.fov = THREE.MathUtils.lerp(64, 48, s);
    camera.updateProjectionMatrix();
    camera.position.copy(tmpCamPos);
    camera.lookAt(tmpCamLook);

    if (rawT >= 1) {
      gameState = 'menu';
      menu.showMainMenu();
    }

    if (highQuality) composer.render();
    else renderer.render(scene, camera);
    return;
  }

  if (gameState === 'paused') {
    // DURAKLATILDI (ESC Ara Menü): Fizik ve olaylar donar, alevler hafifçe nefes alır!
    impala.updateGhostRiderFlames(elapsed, false);
    if (highQuality) composer.render();
    else renderer.render(scene, camera);
    return;
  }

  // --- 1. ARCADE CAR PHYSICS STEP + PARANORMAL SÜRÜŞ ETKİLERİ ---
  const drunkSway = drunkLevel > 0.05 ? Math.sin(elapsed * 1.65) * drunkLevel * 0.62 : 0;
  drunkLevel = Math.max(0, drunkLevel - dt * 0.022);

  // Önceki karedeki paranormal olay sürüş etkilerini uygula (EMP motor kesintisi, direksiyon çekişi, sis frenlemesi, ateş fırlaması)
  const effectiveEngineOn = engineRunning && !lastParanormalFx.engineStall;
  const throttleInput = effectiveEngineOn && (keys['KeyW'] || keys['ArrowUp']) ? 1 : 0;
  const brakeInput = keys['KeyS'] || keys['ArrowDown'] ? 1 : 0;
  const combinedSway = drunkSway + lastParanormalFx.steerPull;

  const phys = physics.step(
    dt,
    {
      throttle: throttleInput,
      brake: brakeInput,
      steerRaw: (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0),
      boost: effectiveEngineOn && (keys['ShiftLeft'] || keys['ShiftRight']),
      handbrake: Boolean(keys['KeyX']),
    },
    combinedSway
  );

  // Paranormal hız frenlemesi / cehennem yarığı ani fırlaması
  if (lastParanormalFx.speedDrag > 0) {
    phys.speedMps = Math.max(6, phys.speedMps * (1 - lastParanormalFx.speedDrag * dt * 1.15));
    phys.speedKmh = phys.speedMps * 3.6;
  }
  if (lastParanormalFx.speedBoost > 0) {
    phys.speedMps = Math.min(78, phys.speedMps + lastParanormalFx.speedBoost * 24 * dt);
    phys.speedKmh = phys.speedMps * 3.6;
  }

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
  impala.bodyGroup.rotation.x = phys.pitch + lastParanormalFx.suspendBounce * 0.5;
  impala.bodyGroup.rotation.z = phys.roll + lastParanormalFx.suspendBounce;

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

  // --- 4. FARLAR, VOLUMETRİK SHADER HÜZMESİ & PARANORMAL EMP/TİTREME ---
  let flickerMult = 1;
  if (lastParanormalFx.engineStall) {
    flickerMult = Math.sin(elapsed * 58) > 0.72 ? 0.35 : 0.0;
  } else if (headlightFlickerTimer > 0) {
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

  // Canlı 3D Kokpit Göstergeleri & 3D Teyp (EMP kesintisinde göstergeler & teyp düşer!)
  impala.updateCockpitInstruments(dt, {
    speedKmh: phys.speedKmh,
    rpm: phys.rpm,
    turboFuel: phys.turboFuel,
    turboActive: phys.turboActive,
    engineRunning: effectiveEngineOn,
    throttle: throttleInput,
    brake: brakeInput,
    gear: phys.gear,
    flickerMult,
  });
  impala.updateDashboardRadio(dt, audio.getCurrentChannel(), audio.isInterfered(), effectiveEngineOn);

  // --- 5. DÜNYA, 11 PARANORMAL OLAY (SÜRÜŞ ETKİLİ) & GERÇEK V8 SES MODU ---
  world.update(dt, phys.speedMps, elapsed);
  const pFx = entities.update(dt, phys.speedMps, phys.x);
  lastParanormalFx.steerPull = pFx.steerPull;
  lastParanormalFx.speedDrag = pFx.speedDrag;
  lastParanormalFx.speedBoost = pFx.speedBoost;
  lastParanormalFx.engineStall = pFx.engineStall;
  lastParanormalFx.suspendBounce = pFx.suspendBounce;
  lastParanormalFx.shake = pFx.shake;
  if (pFx.shake > 0) shakeIntensity = Math.max(shakeIntensity, pFx.shake);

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
  hudState.engineRunning = effectiveEngineOn;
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
