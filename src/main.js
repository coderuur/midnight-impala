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
impala.root.position.set(2.55, 0, 0); // Sağ şeritte başla
scene.add(impala.root);

const audio = createAudioEngine();

// =========================================================================
// UI ELEMANLARI
// =========================================================================
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const speedVal = document.getElementById('speed-val');
const distanceVal = document.getElementById('distance-val');
const cameraVal = document.getElementById('camera-val');
const headlightVal = document.getElementById('headlight-val');
const eventBanner = document.getElementById('event-banner');
const eventText = document.getElementById('event-text');
const paranormalOverlay = document.getElementById('paranormal-overlay');
const damageOverlay = document.getElementById('damage-overlay');
const dialNeedle = document.getElementById('dial-needle');
const radioStationName = document.getElementById('radio-station-name');
const radioSignal = document.getElementById('radio-signal');
const radioBtns = document.querySelectorAll('.radio-btn');

// =========================================================================
// OYUN DURUMU
// =========================================================================
let gameStarted = false;
let speedMps = 0; // metre / saniye (max ~45 m/s ≈ 162 km/h)
const MAX_SPEED = 45;
let distanceMeters = 0;
let carX = 2.55;
let steerAngle = 0;
let charmAngle = 0;
let charmVel = 0;

// Kamera modları: 0 = Kokpit (1. Şahıs), 1 = Dış Takip (3. Şahıs), 2 = Sinematik Ön/Yan
let cameraMode = 0;
const CAMERA_NAMES = ['KOKPİT', 'DIŞ TAKİP', 'SİNEMATİK'];

// Far modu: 1 = Kısa Far, 2 = Uzun Far, 0 = Kapalı
let headlightMode = 1;
let headlightFlickerTimer = 0;
let shakeIntensity = 0;

// Tuş durumları
const keys = {};

// =========================================================================
// PARANORMAL & TRAFİK GERİ BİLDİRİMLERİ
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
  onTrafficCrash() {
    speedMps *= 0.38;
    shakeIntensity = 0.28;
    damageOverlay.style.opacity = '0.9';
    setTimeout(() => {
      damageOverlay.style.opacity = '0';
    }, 320);
  },
});

// =========================================================================
// RADYO KONTROLÜ
// =========================================================================
function selectRadioChannel(ch) {
  audio.setRadioChannel(ch);

  radioBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.ch) === ch);
  });

  if (ch === -1) {
    radioStationName.textContent = 'RADYO KAPALI — SADECE V8 VE GECE';
    impala.radioScreenMat.color.setHex(0x0c1410);
    radioSignal.textContent = '○ KAPALI';
    radioSignal.classList.remove('static');
  } else {
    const st = RADIO_STATIONS[ch];
    radioStationName.textContent = st.name;
    dialNeedle.style.left = st.needlePos;
    // 3D göğüsteki radyo ibresini de kaydır!
    impala.radioDialNeedle.position.x = -0.04 + ch * 0.065;
    impala.radioScreenMat.color.setHex(0x267546);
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
  speedMps = 18; // Tatlı bir gece seyir hızıyla başla (~65 km/h)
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
    // Başlangıç ekranında siyah Impala ve kovboy şapkalı iskelet etrafında sinematik dönüş!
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

  // --- 1. HIZ & GAZ / FREN FİZİĞİ ---
  const accelInput = keys['KeyW'] || keys['ArrowUp'];
  const brakeInput = keys['KeyS'] || keys['ArrowDown'];

  if (accelInput) {
    speedMps += 18 * dt;
  } else if (brakeInput) {
    speedMps -= 28 * dt;
  } else {
    // Hafif motor freni (ancak gece gezintisi için tamamen 0'a çakılmaz, yavaşlar)
    speedMps -= 3.2 * dt;
  }
  speedMps = THREE.MathUtils.clamp(speedMps, 0, MAX_SPEED);
  distanceMeters += speedMps * dt;

  // --- 2. DİREKSİYON & ŞERİT KONTROLÜ ---
  const leftInput = keys['KeyA'] || keys['ArrowLeft'];
  const rightInput = keys['KeyD'] || keys['ArrowRight'];
  const targetSteer = (leftInput ? 1 : 0) - (rightInput ? 1 : 0);
  steerAngle += (targetSteer - steerAngle) * Math.min(1, dt * 8.5);

  const steerEffectiveness = Math.min(1, speedMps / 8);
  carX -= steerAngle * 7.8 * steerEffectiveness * dt;
  carX = THREE.MathUtils.clamp(carX, -4.15, 4.15);

  impala.root.position.x = carX;

  // Araba gövdesi şerit değiştirirken hafif yatar (classic Impala süspansiyonu!)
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

  // Motor ve asfalt titreşimi
  const vib = (Math.sin(elapsed * 42) * 0.002 + Math.cos(elapsed * 27) * 0.0015) * (0.4 + speedMps / MAX_SPEED);
  impala.bodyGroup.position.y = vib;

  // --- 3. İÇ MEKAN ANİMASYONLARI (DİREKSİYON, İSKELET ELLER, GÖSTERGELER, KOLYE) ---
  impala.steeringWheelGroup.rotation.z = steerAngle * 0.72;

  const speedRatio = speedMps / MAX_SPEED;
  // Gösterge ibreleri (saat yönünde dönüş)
  impala.speedNeedlePivot.rotation.z = 2.1 - speedRatio * 4.1;
  const rpmWave = 0.22 + ((speedRatio * 3.2) % 0.78);
  impala.rpmNeedlePivot.rotation.z = 2.1 - rpmWave * 3.8;

  // Dikiz aynasından sallanan gotik haç fiziği
  const charmForce = -charmAngle * 22 - steerAngle * 4.5 * steerEffectiveness;
  charmVel += charmForce * dt;
  charmVel *= Math.pow(0.18, dt);
  charmAngle += charmVel * dt;
  impala.charmPivot.rotation.z = charmAngle;

  // İskelet kafası ve göz ateşi hafif titreşimi
  impala.skullFireLight.intensity = 0.8 + Math.sin(elapsed * 18) * 0.25;
  impala.skullGroup.rotation.y = steerAngle * 0.22;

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

  // --- 5. DÜNYA, TRAFİK, PARANORMAL OLAYLAR & SES GÜNCELLEMESİ ---
  world.update(dt, speedMps, elapsed);
  entities.update(dt, speedMps, carX);
  audio.update(dt, speedRatio);

  // --- 6. KAMERA KONUMLANDIRMA ---
  if (shakeIntensity > 0) {
    shakeIntensity = Math.max(0, shakeIntensity - dt * 0.65);
  }
  const shakeX = (Math.random() - 0.5) * shakeIntensity;
  const shakeY = (Math.random() - 0.5) * shakeIntensity;

  if (cameraMode === 0) {
    // 1. ŞAHIS KOKPİT KAMERASI (İskelet eller direksiyonda, göğüs, radyo, dikiz aynası ve uzun Impala kaputu)
    impala.driverGroup.visible = false;
    camera.position.set(
      carX - 0.44 + shakeX * 0.4,
      1.18 + vib + shakeY * 0.4,
      0.24
    );
    camera.lookAt(carX - 0.44 - steerAngle * 0.45, 1.05, -24);
  } else if (cameraMode === 1) {
    // 3. ŞAHIS DIŞ TAKİP (Siyah 1967 Impala + Kovboy şapkalı iskelet sürücü arkadan görünür)
    impala.driverGroup.visible = true;
    camera.position.lerp(
      new THREE.Vector3(carX * 0.85 + shakeX, 2.15 + shakeY, 6.2),
      Math.min(1, dt * 8)
    );
    camera.lookAt(carX, 1.05, -14);
  } else {
    // SİNEMATİK ÖN/YAN AÇI (Kovboy şapkalı iskelet sürücüyü ve alevli gözlerini ön camdan gör!)
    impala.driverGroup.visible = true;
    camera.position.set(carX - 1.95 + shakeX, 1.38 + shakeY, -3.45);
    camera.lookAt(carX - 0.35, 1.15, 0.35);
  }

  // --- 7. HUD GÜNCELLEMESİ ---
  speedVal.textContent = Math.round(speedMps * 3.6);
  distanceVal.textContent = `${(distanceMeters / 1000).toFixed(2)} KM`;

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
