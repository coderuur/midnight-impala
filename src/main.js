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
// UI ELEMANLARI
// =========================================================================
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const speedCluster = document.querySelector('.speed-cluster');
const speedVal = document.getElementById('speed-val');
const gearVal = document.getElementById('gear-val');
const driftBadge = document.getElementById('drift-badge');
const distanceVal = document.getElementById('distance-val');
const cameraVal = document.getElementById('camera-val');
const headlightVal = document.getElementById('headlight-val');
const turboFill = document.getElementById('turbo-fill');
const turboPct = document.getElementById('turbo-pct');
const eventBanner = document.getElementById('event-banner');
const eventText = document.getElementById('event-text');
const paranormalOverlay = document.getElementById('paranormal-overlay');
const turboOverlay = document.getElementById('turbo-overlay');
const drunkOverlay = document.getElementById('drunk-overlay');
const dialNeedle = document.getElementById('dial-needle');
const radioStationName = document.getElementById('radio-station-name');
const radioSignal = document.getElementById('radio-signal');
const eqBars = document.getElementById('eq-bars');
const radioBtns = document.querySelectorAll('.radio-btn');
const btnSmoke = document.getElementById('btn-smoke');
const btnDrink = document.getElementById('btn-drink');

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

// =========================================================================
// OYUN DURUMU
// =========================================================================
let gameStarted = false;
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

let handAction = 'idle';
let handActionTime = 0;
let smokeExhaled = false;
let drinkGulped = false;
let idleSmokeTimer = 0;
let drunkLevel = 0;

const keys = {};

// =========================================================================
// PARANORMAL GERİ BİLDİRİMLER
// =========================================================================
const entities = createEntitiesManager(scene, audio, world, {
  onEventStart(message, tone) {
    eventText.textContent = message;
    eventBanner.classList.remove('hidden');
    if (tone === 'cold') paranormalOverlay.classList.add('cold');
    else paranormalOverlay.classList.remove('cold');
  },
  onEventEnd() {
    eventBanner.classList.add('hidden');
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
// SOL EL SİGARA (F) & VİSKİ ŞİŞESİ (G) AKSİYONLARI
// =========================================================================
function triggerSmoke() {
  if (!gameStarted || handAction !== 'idle') return;
  handAction = 'smoke';
  handActionTime = 0;
  smokeExhaled = false;
  impala.cigGroup.visible = true;
  impala.bottleGroup.visible = false;
  btnSmoke.classList.add('active');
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
  btnDrink.classList.add('active');
}

btnSmoke.addEventListener('click', () => { triggerSmoke(); btnSmoke.blur(); });
btnDrink.addEventListener('click', () => { triggerDrink(); btnDrink.blur(); });

// =========================================================================
// RADYO, FAR & KAMERA KONTROLLERİ
// =========================================================================
function selectRadioChannel(ch) {
  audio.init();
  audio.setRadioChannel(ch);

  radioBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.ch) === ch);
  });

  if (ch === -1) {
    radioStationName.textContent = 'RADYO KAPALI — SADECE V8 VE GECE';
    radioSignal.textContent = '○ KAPALI';
    radioSignal.classList.remove('static');
    eqBars.classList.add('off');
  } else {
    const st = RADIO_STATIONS[ch];
    radioStationName.textContent = st.name;
    dialNeedle.style.left = st.needlePos;
    eqBars.classList.remove('off');
  }
}

radioBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!gameStarted) return;
    selectRadioChannel(Number(btn.dataset.ch));
    btn.blur();
  });
});

function cycleRadio() {
  const cur = audio.getCurrentChannel();
  const next = cur >= RADIO_STATIONS.length - 1 ? -1 : cur + 1;
  selectRadioChannel(next);
}

function cycleHeadlights() {
  headlightMode = (headlightMode + 1) % 3;
  const labels = ['FAR: KAPALI [H]', 'FAR: KISA [H]', 'FAR: UZUN [H]'];
  headlightVal.textContent = labels[headlightMode];
}

function cycleCamera() {
  cameraMode = (cameraMode + 1) % CAMERA_NAMES.length;
  cameraJustSwitched = true;
  updateCameraHud();
}

function toggleQuality() {
  highQuality = !highQuality;
  renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio, 1.25) : 1.0);
  updateCameraHud();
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
let lastSpeedText = '';
let lastGearText = '';
let lastDistText = '';
let lastTurboPct = -1;

function updateCameraHud() {
  const qTag = highQuality ? ' • BLOOM' : '';
  cameraVal.textContent = `${CAMERA_NAMES[cameraMode]}${qTag} • ${lastFps} FPS`;
}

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
  enterFullscreen();
  audio.init();
  selectRadioChannel(0);
  physics.state.speedMps = 20;
  startScreen.classList.add('fade-out');
  hud.classList.remove('hidden');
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
const restLocalPos = new THREE.Vector3();
const smokeTargetPos = new THREE.Vector3(-0.37, 0.96, -0.02);
const drinkTargetPos = new THREE.Vector3(-0.39, 0.92, -0.08);
const tempTipPos = new THREE.Vector3();
const tempExhalePos = new THREE.Vector3(-0.36, 0.99, -0.02);
const chaseCamTarget = new THREE.Vector3();

function updateLeftHandAndSmoke(dt) {
  const wheelRot = impala.steeringWheelGroup.rotation.z;
  const tilt = impala.steerTiltX;
  const rx = -0.185;
  const ry = 0.070;
  const cosR = Math.cos(wheelRot);
  const sinR = Math.sin(wheelRot);
  const rotX = rx * cosR - ry * sinR;
  const rotY = rx * sinR + ry * cosR;

  restLocalPos.set(
    impala.steerCenter.x + rotX,
    impala.steerCenter.y + rotY * Math.cos(tilt),
    impala.steerCenter.z + 0.02 - rotY * Math.sin(tilt)
  );

  if (handAction === 'idle') {
    impala.leftHandRig.position.copy(restLocalPos);
    impala.leftHandRig.rotation.set(tilt, 0, wheelRot - 0.45);
    impala.cigEmberMat.color.setHex(0xff5212);
    impala.cigLight.intensity = 0.4;

    idleSmokeTimer += dt;
    if (idleSmokeTimer > 0.36) {
      idleSmokeTimer = 0;
      tempTipPos.set(restLocalPos.x + 0.05, restLocalPos.y + 0.055, restLocalPos.z - 0.04);
      impala.spawnSmokePuff(tempTipPos, 1, false);
    }
  } else if (handAction === 'smoke') {
    handActionTime += dt;
    const total = 1.9;
    const t = Math.min(1, handActionTime / total);

    let blend = 0;
    if (t < 0.35) blend = t / 0.35;
    else if (t < 0.65) blend = 1;
    else blend = 1 - (t - 0.65) / 0.35;
    const smooth = blend * blend * (3 - 2 * blend);

    impala.leftHandRig.position.lerpVectors(restLocalPos, smokeTargetPos, smooth);
    impala.leftHandRig.rotation.set(
      THREE.MathUtils.lerp(tilt, 0.40, smooth),
      THREE.MathUtils.lerp(0, 0.48, smooth),
      THREE.MathUtils.lerp(wheelRot - 0.45, -0.15, smooth)
    );

    const inhaling = t >= 0.3 && t <= 0.65;
    impala.cigEmberMat.color.setHex(inhaling ? 0xffb030 : 0xff5212);
    impala.cigLight.intensity = inhaling ? 1.5 : 0.4;

    if (!smokeExhaled && t >= 0.65) {
      smokeExhaled = true;
      impala.spawnSmokePuff(tempExhalePos, 8, true);
    }

    if (t >= 1) {
      handAction = 'idle';
      btnSmoke.classList.remove('active');
    }
  } else if (handAction === 'drink') {
    handActionTime += dt;
    const total = 2.15;
    const t = Math.min(1, handActionTime / total);

    let blend = 0;
    if (t < 0.30) blend = t / 0.30;
    else if (t < 0.72) blend = 1;
    else blend = 1 - (t - 0.72) / 0.28;
    const smooth = blend * blend * (3 - 2 * blend);

    impala.leftHandRig.position.lerpVectors(restLocalPos, drinkTargetPos, smooth);
    const tiltDrink = t >= 0.30 && t <= 0.72 ? Math.sin(((t - 0.30) / 0.42) * Math.PI) * 0.95 : 0;
    impala.leftHandRig.rotation.set(
      THREE.MathUtils.lerp(tilt, 0.35, smooth) + tiltDrink,
      THREE.MathUtils.lerp(0, 0.28, smooth),
      THREE.MathUtils.lerp(wheelRot - 0.45, -0.25, smooth)
    );

    if (!drinkGulped && t >= 0.35) {
      drinkGulped = true;
      audio.playDrinkGulp();
      drunkLevel = Math.min(1, drunkLevel + 0.32);
    }

    if (t >= 1) {
      handAction = 'idle';
      impala.bottleGroup.visible = false;
      impala.setSeatBottleVisible(true);
      impala.cigGroup.visible = true;
      btnDrink.classList.remove('active');
    }
  }

  impala.updateSmoke(dt);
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
    impala.driverGroup.visible = true;
    impala.setCockpitHandsVisible(false);
    impala.updateGhostRiderFlames(elapsed, false);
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
  const drunkSway = drunkLevel > 0.15 ? Math.sin(elapsed * 1.9) * drunkLevel * 0.45 : 0;
  drunkLevel = Math.max(0, drunkLevel - dt * 0.025);

  const phys = physics.step(
    dt,
    {
      throttle: keys['KeyW'] || keys['ArrowUp'] ? 1 : 0,
      brake: keys['KeyS'] || keys['ArrowDown'] ? 1 : 0,
      steerRaw: (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0),
      boost: keys['ShiftLeft'] || keys['ShiftRight'],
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

  // --- 3. GERÇEK DİREKSİYON, SOL EL & GHOST RIDER ALEVLERİ ---
  impala.setSteeringAngle(phys.steerAngle * 0.78);
  updateLeftHandAndSmoke(dt);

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
    throttle: keys['KeyW'] || keys['ArrowUp'] ? 1 : 0,
    isInterior: cameraMode === 0,
  });

  // --- 6. KAMERA (GERÇEK 1967 IMPALA GLB ÖLÇÜLERİNE HİZALI!) ---
  const targetFov = phys.turboActive ? 83 : 64 + Math.min(1, phys.speedMps / 50) * 5;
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
  const drunkRoll = drunkLevel > 0.15 ? Math.sin(elapsed * 1.4) * drunkLevel * 0.045 : 0;

  camera.up.set(0, 1, 0);

  if (cameraMode === 0) {
    // 1. ŞAHIS FPS KOKPİT — Direksiyon, Ghost Rider kolları, sol elde yanan sigara ve göğüste sigara paketi net kadrajda!
    impala.driverGroup.visible = false;
    impala.setCockpitHandsVisible(true);
    camera.position.set(
      phys.x - 0.36 + shakeX * 0.35,
      1.06 + vib + shakeY * 0.35,
      0.24
    );
    camera.lookAt(phys.x - 0.36 - phys.steerAngle * 0.48, 0.84 + phys.pitch * 3.5, -14);
    camera.rotation.z += drunkRoll + phys.roll * 0.32;
  } else if (cameraMode === 1) {
    // 3. ŞAHIS DIŞ TAKİP — Kamera geçişinde anında snap (arabanın içinden geçmez!), 4 kol yok!
    impala.driverGroup.visible = true;
    impala.setCockpitHandsVisible(false);
    const zPull = phys.turboActive ? 7.2 : 6.4;
    chaseCamTarget.set(phys.x * 0.85 - phys.driftAngle * 2.2 + shakeX, 2.08 + shakeY, zPull);
    if (cameraJustSwitched) {
      camera.position.copy(chaseCamTarget);
    } else {
      camera.position.lerp(chaseCamTarget, Math.min(1, dt * 8));
    }
    camera.lookAt(phys.x, 0.95, -14);
  } else if (cameraMode === 2) {
    // KAPUT KAMERASI — Siyah 1967 Impala kaputunun hemen üstünden ileriye temiz bakış
    impala.driverGroup.visible = false;
    impala.setCockpitHandsVisible(false);
    camera.position.set(phys.x + shakeX * 0.4, 1.38 + vib + shakeY * 0.4, -0.55);
    camera.lookAt(phys.x - phys.steerAngle * 0.6, 0.95 + phys.pitch * 4, -28);
    camera.rotation.z += phys.roll * 0.25;
  } else {
    // SİNEMATİK ÖN/YAN — Yol sınırlarına kelepçelenmiş, far hüzmelerinin dışında Ghost Rider bakışı
    impala.driverGroup.visible = true;
    impala.setCockpitHandsVisible(false);
    const cineX = THREE.MathUtils.clamp(phys.x - 1.75, -4.3, 4.3);
    camera.position.set(cineX + shakeX, 1.48 + shakeY, -4.35);
    camera.lookAt(phys.x - 0.25, 0.98, 0.25);
  }
  cameraJustSwitched = false;

  // --- 7. HUD GÜNCELLEMESİ (Sadece değer değiştiğinde DOM yaz -> sıfır thrashing) ---
  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    lastFps = Math.round(fpsFrames / fpsAccum);
    fpsFrames = 0;
    fpsAccum = 0;
    updateCameraHud();
  }

  const spTxt = String(Math.round(phys.speedKmh));
  if (spTxt !== lastSpeedText) { lastSpeedText = spTxt; speedVal.textContent = spTxt; }

  const gTxt = `G${phys.gear}`;
  if (gTxt !== lastGearText) { lastGearText = gTxt; gearVal.textContent = gTxt; }

  driftBadge.classList.toggle('active', phys.isDrifting);

  const dTxt = `${(distanceMeters / 1000).toFixed(2)} KM`;
  if (dTxt !== lastDistText) { lastDistText = dTxt; distanceVal.textContent = dTxt; }

  const tPct = Math.round(phys.turboFuel);
  if (tPct !== lastTurboPct) {
    lastTurboPct = tPct;
    turboFill.style.width = `${tPct}%`;
    turboPct.textContent = `${tPct}%`;
  }
  speedCluster.classList.toggle('boosting', phys.turboActive);
  turboOverlay.style.opacity = phys.turboActive ? '0.85' : '0';
  drunkOverlay.style.opacity = drunkLevel > 0.12 ? String((drunkLevel - 0.12) * 0.72) : '0';

  if (audio.getCurrentChannel() !== -1) {
    if (audio.isInterfered()) {
      radioSignal.textContent = '▲ PARAZİT';
      radioSignal.classList.add('static');
    } else {
      radioSignal.textContent = '● SİNYAL GÜÇLÜ';
      radioSignal.classList.remove('static');
    }
  }

  if (highQuality) composer.render();
  else renderer.render(scene, camera);
}

animate();
