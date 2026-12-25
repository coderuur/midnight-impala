import * as THREE from 'three';
import './style.css';
import { createImpala } from './impala.js';
import { createGothicWorld } from './world.js';
import { createEntitiesManager } from './entities.js';
import { createAudioEngine, RADIO_STATIONS } from './audio.js';

// =========================================================================
// RENDERER & SAHNE KURULUMU
// =========================================================================
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.08, 320);

const world = createGothicWorld(scene);
const impala = createImpala();
impala.root.position.set(2.55, 0, 0);
scene.add(impala.root);

const audio = createAudioEngine();

// =========================================================================
// UI ELEMANLARI
// =========================================================================
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const speedCluster = document.querySelector('.speed-cluster');
const speedVal = document.getElementById('speed-val');
const distanceVal = document.getElementById('distance-val');
const cameraVal = document.getElementById('camera-val');
const headlightVal = document.getElementById('headlight-val');
const turboFill = document.getElementById('turbo-fill');
const turboPct = document.getElementById('turbo-pct');
const eventBanner = document.getElementById('event-banner');
const eventText = document.getElementById('event-text');
const paranormalOverlay = document.getElementById('paranormal-overlay');
const turboOverlay = document.getElementById('turbo-overlay');
const dialNeedle = document.getElementById('dial-needle');
const radioStationName = document.getElementById('radio-station-name');
const radioSignal = document.getElementById('radio-signal');
const eqBars = document.getElementById('eq-bars');
const radioBtns = document.querySelectorAll('.radio-btn');

// =========================================================================
// OYUN DURUMU
// =========================================================================
let gameStarted = false;
let speedMps = 0;
const BASE_MAX_SPEED = 45;   // ~162 km/h
const TURBO_MAX_SPEED = 76;  // ~274 km/h
let turboFuel = 100;         // 0..100
let distanceMeters = 0;
let carX = 2.55;
let steerAngle = 0;
let charmAngle = 0;
let charmVel = 0;

let cameraMode = 0;
const CAMERA_NAMES = ['KOKPİT', 'DIŞ TAKİP', 'SİNEMATİK'];

let headlightMode = 1;
let headlightFlickerTimer = 0;
let shakeIntensity = 0;

const keys = {};

// =========================================================================
// PARANORMAL GERİ BİLDİRİMLER
// =========================================================================
const entities = createEntitiesManager(scene, audio, world, {
  onEventStart(message, tone) {
    eventText.textContent = message;
    eventBanner.classList.remove('hidden');
    if (tone === 'cold') {
      paranormalOverlay.classList.add('cold');
    } else {
      paranormalOverlay.classList.remove('cold');
    }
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
// RADYO KONTROLÜ
// =========================================================================
function selectRadioChannel(ch) {
  audio.init();
  audio.setRadioChannel(ch);

  radioBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.ch) === ch);
  });

  if (ch === -1) {
    radioStationName.textContent = 'RADYO KAPALI — SADECE V8 VE GECE';
    impala.radioScreenMat.color.setHex(0x0c1410);
    radioSignal.textContent = '○ KAPALI';
    radioSignal.classList.remove('static');
    eqBars.classList.add('off');
  } else {
    const st = RADIO_STATIONS[ch];
    radioStationName.textContent = st.name;
    dialNeedle.style.left = st.needlePos;
    impala.radioDialNeedle.position.x = -0.04 + ch * 0.065;
    impala.radioScreenMat.color.setHex(0x267546);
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

// =========================================================================
// FAR & KAMERA KONTROLÜ
// =========================================================================
function cycleHeadlights() {
  headlightMode = (headlightMode + 1) % 3;
  const labels = ['FAR: KAPALI [H]', 'FAR: KISA [H]', 'FAR: UZUN [H]'];
  headlightVal.textContent = labels[headlightMode];
}

function cycleCamera() {
  cameraMode = (cameraMode + 1) % 3;
  cameraVal.textContent = CAMERA_NAMES[cameraMode];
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

  if (code === 'KeyR') cycleRadio();
  if (code === 'KeyC') cycleCamera();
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
  if (gameStarted) return;
  gameStarted = true;
  audio.init();
  selectRadioChannel(0);
  speedMps = 18;
  startScreen.classList.add('fade-out');
  hud.classList.remove('hidden');
}

startBtn.addEventListener('click', startGame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =========================================================================
// ANA OYUN DÖNGÜSÜ
// =========================================================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (!gameStarted) {
    impala.driverGroup.visible = true;
    world.update(dt, 10, elapsed);
    const angle = elapsed * 0.28;
    camera.position.set(
      carX + Math.sin(angle) * 5.6,
      1.65 + Math.sin(elapsed * 0.6) * 0.15,
      Math.cos(angle) * 5.6
    );
    camera.lookAt(carX, 0.95, -0.3);
    renderer.render(scene, camera);
    return;
  }

  // --- 1. HIZ, GAZ, FREN & HELLFIRE TURBO (SHIFT) ---
  const accelInput = keys['KeyW'] || keys['ArrowUp'];
  const brakeInput = keys['KeyS'] || keys['ArrowDown'];
  const shiftPressed = keys['ShiftLeft'] || keys['ShiftRight'];
  const turboActive = Boolean(shiftPressed && turboFuel > 1 && !brakeInput);

  if (turboActive) {
    turboFuel = Math.max(0, turboFuel - 26 * dt);
    speedMps += 42 * dt;
  } else {
    turboFuel = Math.min(100, turboFuel + 20 * dt);
    if (accelInput) {
      speedMps += 18 * dt;
    } else if (brakeInput) {
      speedMps -= 30 * dt;
    } else {
      speedMps -= 3.2 * dt;
    }
  }

  const maxCap = turboActive ? TURBO_MAX_SPEED : BASE_MAX_SPEED;
  if (!turboActive && speedMps > BASE_MAX_SPEED) {
    // Turbo bırakılınca hız yumuşakça normal sınıra süzülür
    speedMps = Math.max(BASE_MAX_SPEED, speedMps - 18 * dt);
  } else {
    speedMps = THREE.MathUtils.clamp(speedMps, 0, maxCap);
  }
  distanceMeters += speedMps * dt;

  // --- 2. DİREKSİYON & ŞERİT KONTROLÜ ---
  const leftInput = keys['KeyA'] || keys['ArrowLeft'];
  const rightInput = keys['KeyD'] || keys['ArrowRight'];
  const targetSteer = (leftInput ? 1 : 0) - (rightInput ? 1 : 0);
  steerAngle += (targetSteer - steerAngle) * Math.min(1, dt * 8.5);

  const steerEffectiveness = Math.min(1, speedMps / 8);
  carX -= steerAngle * 8.2 * steerEffectiveness * dt;
  carX = THREE.MathUtils.clamp(carX, -4.15, 4.15);

  impala.root.position.x = carX;

  impala.bodyGroup.rotation.z = THREE.MathUtils.lerp(
    impala.bodyGroup.rotation.z,
    -steerAngle * 0.045 * steerEffectiveness,
    dt * 6
  );
  impala.root.rotation.y = THREE.MathUtils.lerp(
    impala.root.rotation.y,
    steerAngle * 0.05 * steerEffectiveness,
    dt * 7
  );

  // Turbo ve asfalt titreşimi
  const boostVib = turboActive ? 0.0055 : 0;
  const vib =
    (Math.sin(elapsed * 42) * (0.002 + boostVib) + Math.cos(elapsed * 27) * 0.0015) *
    (0.4 + speedMps / TURBO_MAX_SPEED);
  impala.bodyGroup.position.y = vib;

  // --- 3. İÇ MEKAN & TURBO EGZOZ ALEVİ ANİMASYONLARI ---
  impala.steeringWheelGroup.rotation.z = steerAngle * 0.72;

  const speedRatio = Math.min(1, speedMps / TURBO_MAX_SPEED);
  impala.speedNeedlePivot.rotation.z = 2.1 - speedRatio * 4.3;
  const rpmWave = turboActive ? 0.96 + Math.sin(elapsed * 32) * 0.04 : 0.22 + ((speedRatio * 3.2) % 0.78);
  impala.rpmNeedlePivot.rotation.z = 2.1 - rpmWave * 3.8;

  // Sallanan gotik haç
  const charmForce = -charmAngle * 22 - steerAngle * 4.5 * steerEffectiveness;
  charmVel += charmForce * dt;
  charmVel *= Math.pow(0.18, dt);
  charmAngle += charmVel * dt;
  impala.charmPivot.rotation.z = charmAngle;

  // İskelet göz ateşi & arka egzoz turbo alevleri
  impala.skullFireLight.intensity = (turboActive ? 2.4 : 0.85) + Math.sin(elapsed * 22) * 0.35;
  impala.skullGroup.rotation.y = steerAngle * 0.22;

  for (const flame of impala.turboFlames) {
    flame.visible = turboActive;
    if (turboActive) {
      const flicker = 0.85 + Math.random() * 0.55;
      flame.scale.set(1, 1, flicker);
    }
  }
  impala.turboLight.intensity = turboActive ? 5.5 + Math.random() * 2.5 : 0;

  // Tekerlek dönüşü
  for (const w of impala.wheels) {
    w.rotation.x -= speedMps * dt * 2.4;
  }

  // --- 4. FARLAR & PARANORMAL TİTREME ---
  let flickerMult = 1;
  if (headlightFlickerTimer > 0) {
    headlightFlickerTimer -= dt;
    flickerMult = Math.sin(elapsed * 46) > -0.25 ? 0.12 : 1.15;
  }

  const baseIntensity = headlightMode === 2 ? 32 : headlightMode === 1 ? 18 : 0;
  const baseDist = headlightMode === 2 ? 155 : headlightMode === 1 ? 95 : 1;
  impala.headlights.forEach((hl) => {
    hl.intensity = baseIntensity * flickerMult;
    hl.distance = baseDist;
  });
  impala.roadFillLight.intensity = (headlightMode === 0 ? 0 : 2.2) * flickerMult;
  impala.headlightMat.color.setHex(
    headlightMode === 0 || flickerMult < 0.5 ? 0x332c20 : 0xfff0d0
  );

  // --- 5. DÜNYA, PARANORMAL OLAYLAR & SES ---
  world.update(dt, speedMps, elapsed);
  entities.update(dt, speedMps, carX);
  audio.update(dt, speedRatio, turboActive);

  // --- 6. KAMERA & DİNAMİK TURBO FOV ---
  const targetFov = turboActive ? 82 : 64 + (speedMps / BASE_MAX_SPEED) * 4;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }

  if (shakeIntensity > 0) {
    shakeIntensity = Math.max(0, shakeIntensity - dt * 0.65);
  }
  const turboShake = turboActive ? 0.032 : 0;
  const totalShake = shakeIntensity + turboShake;
  const shakeX = (Math.random() - 0.5) * totalShake;
  const shakeY = (Math.random() - 0.5) * totalShake;

  if (cameraMode === 0) {
    impala.driverGroup.visible = false;
    camera.position.set(
      carX - 0.44 + shakeX * 0.4,
      1.18 + vib + shakeY * 0.4,
      0.24
    );
    camera.lookAt(carX - 0.44 - steerAngle * 0.45, 1.05, -24);
  } else if (cameraMode === 1) {
    impala.driverGroup.visible = true;
    const zPull = turboActive ? 6.85 : 6.2;
    camera.position.lerp(
      new THREE.Vector3(carX * 0.85 + shakeX, 2.15 + shakeY, zPull),
      Math.min(1, dt * 8)
    );
    camera.lookAt(carX, 1.05, -14);
  } else {
    impala.driverGroup.visible = true;
    camera.position.set(carX - 1.95 + shakeX, 1.38 + shakeY, -3.45);
    camera.lookAt(carX - 0.35, 1.15, 0.35);
  }

  // --- 7. HUD GÜNCELLEMESİ ---
  speedVal.textContent = Math.round(speedMps * 3.6);
  distanceVal.textContent = `${(distanceMeters / 1000).toFixed(2)} KM`;
  turboFill.style.width = `${Math.round(turboFuel)}%`;
  turboPct.textContent = `${Math.round(turboFuel)}%`;
  speedCluster.classList.toggle('boosting', turboActive);
  turboOverlay.style.opacity = turboActive ? '0.85' : '0';

  if (audio.getCurrentChannel() !== -1) {
    if (audio.isInterfered()) {
      radioSignal.textContent = '▲ PARAZİT';
      radioSignal.classList.add('static');
    } else {
      radioSignal.textContent = '● SİNYAL GÜÇLÜ';
      radioSignal.classList.remove('static');
    }
  }

  renderer.render(scene, camera);
}

animate();
