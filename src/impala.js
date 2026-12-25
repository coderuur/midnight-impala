import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { createFlameShaderMaterial, createVolumetricBeamMaterial } from './shaders.js';

function createSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(220, 224, 232, 0.82)');
  g.addColorStop(0.5, 'rgba(170, 178, 190, 0.35)');
  g.addColorStop(1, 'rgba(120, 125, 135, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createEmberGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 220, 120, 1.0)');
  g.addColorStop(0.35, 'rgba(255, 95, 20, 0.85)');
  g.addColorStop(0.7, 'rgba(210, 35, 5, 0.25)');
  g.addColorStop(1, 'rgba(180, 15, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function rotateBoneWorld(root, bone, axisVec, angleRad) {
  if (!bone || !bone.parent) return;
  root.updateMatrixWorld(true);
  const parentWorldQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQ);
  const qWorld = new THREE.Quaternion().setFromAxisAngle(axisVec.clone().normalize(), angleRad);
  const qLocalDelta = parentWorldQ.clone().invert().multiply(qWorld).multiply(parentWorldQ);
  bone.quaternion.premultiply(qLocalDelta);
}

function smoothstep01(x) {
  const c = THREE.MathUtils.clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Birleştirilmiş GLB tekerlek mesh'ini (Wheel_LP / Bolt_LP) 4 ayrı kadran (FL, FR, RL, RR)
 * BufferGeometry'sine ayırır (orijinal vertex bufferlarını paylaşır, sıfır ekstra VRAM!).
 */
function splitMeshByQuadrant(mesh, bodyGroup) {
  const geo = mesh.geometry;
  const idx = geo.index;
  const pos = geo.attributes.position;
  if (!idx || !pos) return null;

  mesh.updateMatrixWorld(true);
  bodyGroup.updateMatrixWorld(true);
  const bodyInv = bodyGroup.matrixWorld.clone().invert();
  const toBody = new THREE.Matrix4().multiplyMatrices(bodyInv, mesh.matrixWorld);

  const buckets = { FL: [], FR: [], RL: [], RR: [] };
  const boxes = {
    FL: new THREE.Box3(),
    FR: new THREE.Box3(),
    RL: new THREE.Box3(),
    RR: new THREE.Box3(),
  };

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    v0.fromBufferAttribute(pos, a).applyMatrix4(toBody);
    v1.fromBufferAttribute(pos, b).applyMatrix4(toBody);
    v2.fromBufferAttribute(pos, c).applyMatrix4(toBody);

    const cx = (v0.x + v1.x + v2.x) / 3;
    const cz = (v0.z + v1.z + v2.z) / 3;
    const q = (cz < 0 ? 'F' : 'R') + (cx < 0 ? 'L' : 'R');

    buckets[q].push(a, b, c);
    boxes[q].expandByPoint(v0);
    boxes[q].expandByPoint(v1);
    boxes[q].expandByPoint(v2);
  }

  const out = {};
  for (const key of ['FL', 'FR', 'RL', 'RR']) {
    if (buckets[key].length === 0) continue;
    const subGeo = new THREE.BufferGeometry();
    for (const attrName of Object.keys(geo.attributes)) {
      subGeo.setAttribute(attrName, geo.attributes[attrName]);
    }
    subGeo.setIndex(buckets[key]);
    const subMesh = new THREE.Mesh(subGeo, mesh.material);
    subMesh.castShadow = false;
    subMesh.receiveShadow = false;
    out[key] = { mesh: subMesh, box: boxes[key] };
  }
  return out;
}

/**
 * ArrowClock_LP içindeki 7 ayrı 3D kokpit ibresini bağlı bileşen + yakınlık ile ayırır,
 * her ibreyi kendi kadran merkezi etrafında canlı dönecek pivotlara bağlar!
 */
function splitCockpitNeedles(arrowMesh, bodyGroup) {
  const geo = arrowMesh.geometry;
  const idx = geo.index;
  const pos = geo.attributes.position;
  if (!idx || !pos) return [];

  arrowMesh.updateMatrixWorld(true);
  bodyGroup.updateMatrixWorld(true);
  const bodyInv = bodyGroup.matrixWorld.clone().invert();
  const toBody = new THREE.Matrix4().multiplyMatrices(bodyInv, arrowMesh.matrixWorld);

  // 1) Bağlı bileşenler (Union-Find)
  const parent = new Int32Array(pos.count).fill(-1);
  const find = (i) => {
    while (parent[i] >= 0) i = parent[i];
    return i;
  };
  const union = (a, b) => {
    a = find(a);
    b = find(b);
    if (a !== b) parent[a] = b;
  };

  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    union(a, b);
    union(b, c);
  }

  const rawComps = new Map();
  const v = new THREE.Vector3();
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    const r = find(a);
    if (!rawComps.has(r)) rawComps.set(r, { indices: [], box: new THREE.Box3() });
    const entry = rawComps.get(r);
    entry.indices.push(a, b, c);
    for (const k of [a, b, c]) {
      v.fromBufferAttribute(pos, k).applyMatrix4(toBody);
      entry.box.expandByPoint(v);
    }
  }

  // 2) Her ibrenin gövde + uç parçalarını yakınlığa göre (< 0.018 m) birleştir -> 7 gerçek 3D ibre!
  const merged = [];
  const cA = new THREE.Vector3();
  const cB = new THREE.Vector3();
  for (const comp of rawComps.values()) {
    comp.box.getCenter(cA);
    let target = null;
    for (const m of merged) {
      m.box.getCenter(cB);
      if (cA.distanceTo(cB) < 0.018) {
        target = m;
        break;
      }
    }
    if (target) {
      target.indices.push(...comp.indices);
      target.box.union(comp.box);
    } else {
      merged.push({ indices: [...comp.indices], box: comp.box.clone() });
    }
  }

  // 3) Gece kokpitte net görünen sıcak kehribar/turuncu ışıklı ibre materyali
  const needleMat = new THREE.MeshStandardMaterial({
    color: 0xff8b3d,
    emissive: new THREE.Color(0xff5e18),
    emissiveIntensity: 2.2,
    roughness: 0.35,
    metalness: 0.2,
  });

  const needles = [];
  for (const m of merged) {
    const subGeo = new THREE.BufferGeometry();
    for (const attrName of Object.keys(geo.attributes)) {
      subGeo.setAttribute(attrName, geo.attributes[attrName]);
    }
    subGeo.setIndex(m.indices);
    const subMesh = new THREE.Mesh(subGeo, needleMat);
    subMesh.castShadow = false;
    subMesh.receiveShadow = false;

    const center = new THREE.Vector3();
    m.box.getCenter(center);

    const pivot = new THREE.Group();
    pivot.position.copy(center);
    bodyGroup.add(pivot);
    bodyGroup.updateMatrixWorld(true);

    arrowMesh.parent.add(subMesh);
    subMesh.updateMatrixWorld(true);
    pivot.attach(subMesh);

    // X konumuna göre görev ata:
    // x < -0.55: sol mini göstergeler (yakıt/akü)
    // -0.55..-0.44: sol ana kadran (Hız 1)
    // -0.44..-0.30: orta ana kadran (Ana Hız)
    // -0.30..-0.18: sağ ana kadran (Devir RPM)
    // x > -0.18: sağ mini göstergeler (Turbo / Hararet)
    let role = 'aux';
    if (center.x > -0.55 && center.x <= -0.30) role = 'speed';
    else if (center.x > -0.30 && center.x <= -0.18) role = 'rpm';
    else if (center.x > -0.18 && center.y > 0.82) role = 'turbo';

    needles.push({ pivot, role, mat: needleMat, currentAngle: 0 });
  }

  return needles;
}

/**
 * Gerçek 3D 1967 Chevrolet Impala (.glb)
 * + Tüm Direksiyon (Simit + Göbek), 4 Tekerlek (Dönme + Ön Direksiyon),
 *   Canlı 3D Kokpit Kadran İbreleri (7 İbre + Gösterge Işığı + Gaz/Fren Pedalı + Vites Kolu)
 * + TAM VÜCUT GERÇEK 3D GHOST RIDER (.fbx rigged — Şapkasız Saf Alevli Kafatası!)
 *   - Orthonormal Basis El Hizalaması ile Hem Sol Hem Sağ El Direksiyonu Anatomik Doğru Kavrar!
 *   - 3D Sigara İşaret & Orta Parmağı Arasında, Doğru Yönde (Filtre Ağızda, Kor Dışarıda) ve 8 Nefeste Kısalır!
 *   - White Horse Viski Şişesi Avuç İçinde (Başparmak Yukarı/Boyun, Serçe Aşağı/Taban) Doğru Kavrama & Yudumlama!
 */
export function createImpala(onLoaded, onProgress) {
  const car = new THREE.Group();
  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  const MODEL_SCALE = 8.70;
  const MODEL_Y_OFFSET = 0.348;
  const STEER_TILT_X = -0.4640;
  // DonutDrive_LP tam orta yarıçapı (inner=0.1688, outer=0.1901 => midR=0.1795m, tüp çapı=2.13cm)
  const STEER_RADIUS = 0.1795;
  const WHEEL_RADIUS = 0.3165;

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2eb, metalness: 0.94, roughness: 0.12 });

  let glbSteeringPivot = null;
  let leftRimMarker = null;
  let leftWristMarker = null;
  let rightRimMarker = null;
  let rightWristMarker = null;

  const wheelRig = { FL: null, FR: null, RL: null, RR: null };
  let wheelSpinAngle = 0;

  // Canlı 3D Kokpit Parçaları
  let cockpitNeedles = [];
  let gasPedalPivot = null;
  let brakePedalPivot = null;
  let gearLeverPivot = null;

  let glbLampMaterials = [];
  let envReflectiveMats = [];
  let cachedEnvMap = null;

  const texLoader = new THREE.TextureLoader();

  let pendingLoads = 3; // Impala GLB + Ghost Rider FBX + Whisky DAE
  let loadedFired = false;
  function markOneLoaded() {
    pendingLoads--;
    if (pendingLoads <= 0 && !loadedFired) {
      loadedFired = true;
      if (onLoaded) onLoaded();
    }
  }

  // =========================================================================
  // 1. GERÇEK 1967 CHEVROLET IMPALA GLB MODELİNİ YÜKLE
  // =========================================================================
  const modelHolder = new THREE.Group();
  bodyGroup.add(modelHolder);

  const gltfLoader = new GLTFLoader();
  const modelUrl = './models/chevrolet_impala_1967.glb?v=240';

  function loadCarModel(attempt = 1) {
    gltfLoader.load(
      modelUrl,
      (gltf) => {
        const root = gltf.scene;
        root.scale.setScalar(MODEL_SCALE);
        root.rotation.y = Math.PI;
        root.position.set(0, MODEL_Y_OFFSET, 0);

        let donutNode = null;
        let bracketNode = null;
        let wheelMesh = null;
        let boltMesh = null;
        let arrowClockMesh = null;
        let gasPedalNode = null;
        let brakePedalNode = null;
        let gearLeverNode = null;

        root.traverse((obj) => {
          if (obj.name === 'DonutDrive_LP') donutNode = obj;
          if (obj.name === 'BracketDrive_LP') bracketNode = obj;
          if (obj.name === 'PedalGas_LP') gasPedalNode = obj;
          if (obj.name === 'PedalBrake_LP') brakePedalNode = obj;
          if (obj.name === 'Leaver_LP') gearLeverNode = obj;
          if (obj.isMesh && obj.name === 'Wheel_LP_wheel_M_0') wheelMesh = obj;
          if (obj.isMesh && obj.name === 'Bolt_LP_wheel_M_0') boltMesh = obj;
          if (obj.isMesh && obj.name === 'ArrowClock_LP_Indoor_M_0') arrowClockMesh = obj;

          if (obj.isMesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
            const mat = obj.material;
            if (!mat) return;

            if (mat.name === 'Window_M' || obj.name.includes('Glass')) {
              mat.transparent = true;
              mat.opacity = 0.20;
              mat.depthWrite = false;
              mat.roughness = 0.08;
              mat.metalness = 0.15;
              obj.renderOrder = 2;
            }
            if (mat.name === 'UpCar_M1') {
              mat.metalness = Math.max(mat.metalness ?? 0.5, 0.72);
              mat.roughness = Math.min(mat.roughness ?? 0.4, 0.24);
              if (cachedEnvMap) mat.envMap = cachedEnvMap;
              envReflectiveMats.push(mat);
            }
            if (mat.name === 'Chrome_M' || mat.name === 'FrontChromes_M') {
              mat.metalness = 0.92;
              mat.roughness = 0.16;
              if (cachedEnvMap) mat.envMap = cachedEnvMap;
              envReflectiveMats.push(mat);
            }
            if (obj.name.includes('LampBulb')) {
              const bulbMat = mat.clone();
              bulbMat.emissive = new THREE.Color(0xffe6b8);
              bulbMat.emissiveIntensity = 3.5;
              obj.material = bulbMat;
              glbLampMaterials.push(bulbMat);
            }
            if (obj.name.includes('ColorLamp')) {
              const stopMat = mat.clone();
              stopMat.emissive = new THREE.Color(0xff1818);
              stopMat.emissiveIntensity = 3.0;
              obj.material = stopMat;
            }
          }
        });

        modelHolder.add(root);
        bodyGroup.updateMatrixWorld(true);

        const dynamicNodes = new Set();

        // --- A) DİREKSİYON SİMİDİ + ORTA GÖBEK/KOLLAR ---
        if (donutNode && donutNode.parent) {
          const box = new THREE.Box3().setFromObject(donutNode);
          const worldCenter = new THREE.Vector3();
          box.getCenter(worldCenter);

          const pivot = new THREE.Group();
          bodyGroup.add(pivot);
          pivot.position.copy(bodyGroup.worldToLocal(worldCenter.clone()));
          pivot.rotation.x = STEER_TILT_X;
          bodyGroup.updateMatrixWorld(true);

          pivot.attach(donutNode);
          if (bracketNode && bracketNode.parent) pivot.attach(bracketNode);

          // 9:30 ve 2:30 doğal rahat direksiyon tutuşu:
          // Başparmak simidin ön yüzünde (+Z), 4 parmak yumuşak kavisle simidin arkasından (-Z) sarar (yumruk değil!)
          const gripAng = 0.16;
          const gx = Math.cos(gripAng) * STEER_RADIUS;
          const gy = Math.sin(gripAng) * STEER_RADIUS;

          leftRimMarker = new THREE.Object3D();
          leftRimMarker.position.set(-(gx + 0.024), gy + 0.030, -0.062);
          pivot.add(leftRimMarker);

          leftWristMarker = new THREE.Object3D();
          leftWristMarker.position.set(-(gx + 0.044), gy - 0.054, 0.038);
          pivot.add(leftWristMarker);

          rightRimMarker = new THREE.Object3D();
          rightRimMarker.position.set(gx + 0.024, gy + 0.030, -0.062);
          pivot.add(rightRimMarker);

          rightWristMarker = new THREE.Object3D();
          rightWristMarker.position.set(gx + 0.044, gy - 0.054, 0.038);
          pivot.add(rightWristMarker);

          glbSteeringPivot = pivot;
          dynamicNodes.add(pivot);
        }

        // --- B) 4 TEKERLEK & BİJONLAR (FL, FR, RL, RR) ---
        if (wheelMesh) {
          const splitWheels = splitMeshByQuadrant(wheelMesh, bodyGroup);
          const splitBolts = boltMesh ? splitMeshByQuadrant(boltMesh, bodyGroup) : null;

          if (splitWheels) {
            for (const key of ['FL', 'FR', 'RL', 'RR']) {
              const part = splitWheels[key];
              if (!part) continue;

              const centerLocal = new THREE.Vector3();
              part.box.getCenter(centerLocal);

              const steerPivot = new THREE.Group();
              steerPivot.position.copy(centerLocal);
              bodyGroup.add(steerPivot);

              const spinPivot = new THREE.Group();
              steerPivot.add(spinPivot);
              bodyGroup.updateMatrixWorld(true);

              wheelMesh.parent.add(part.mesh);
              part.mesh.updateMatrixWorld(true);
              spinPivot.attach(part.mesh);
              dynamicNodes.add(part.mesh);

              if (splitBolts && splitBolts[key]) {
                const boltPart = splitBolts[key];
                boltMesh.parent.add(boltPart.mesh);
                boltPart.mesh.updateMatrixWorld(true);
                spinPivot.attach(boltPart.mesh);
                dynamicNodes.add(boltPart.mesh);
              }

              dynamicNodes.add(steerPivot);
              dynamicNodes.add(spinPivot);
              wheelRig[key] = { steerPivot, spinPivot };
            }

            wheelMesh.visible = false;
            if (boltMesh) boltMesh.visible = false;
          }
        }

        // --- C) 7 CANLI 3D KOKPİT KADRAN İBRESİ (ArrowClock_LP) ---
        if (arrowClockMesh) {
          cockpitNeedles = splitCockpitNeedles(arrowClockMesh, bodyGroup);
          for (const n of cockpitNeedles) dynamicNodes.add(n.pivot);
          arrowClockMesh.visible = false;
        }

        // --- D) CANLI GAZ PEDALI, FREN PEDALI & DİREKSİYON KOLONU VİTES KOLU ---
        function attachPartToPivot(node, pivotOffsetY = 0) {
          if (!node || !node.parent) return null;
          const b = new THREE.Box3().setFromObject(node);
          const c = new THREE.Vector3();
          b.getCenter(c);
          const p = new THREE.Group();
          bodyGroup.add(p);
          p.position.copy(bodyGroup.worldToLocal(c));
          p.position.y += pivotOffsetY;
          bodyGroup.updateMatrixWorld(true);
          p.attach(node);
          dynamicNodes.add(p);
          return p;
        }

        gasPedalPivot = attachPartToPivot(gasPedalNode, 0.08);
        brakePedalPivot = attachPartToPivot(brakePedalNode, 0.06);
        gearLeverPivot = attachPartToPivot(gearLeverNode, -0.02);

        // Statik gövde parçalarının matrislerini dondur (yüksek FPS!)
        root.traverse((obj) => {
          if (!dynamicNodes.has(obj)) {
            obj.updateMatrix();
            obj.matrixAutoUpdate = false;
          }
        });

        markOneLoaded();
      },
      (xhr) => {
        if (onProgress && xhr.total > 0) {
          onProgress(Math.min(95, Math.round((xhr.loaded / xhr.total) * 95)));
        }
      },
      (err) => {
        console.error('Impala GLB yüklenemedi (deneme ' + attempt + '):', err);
        if (attempt < 3) setTimeout(() => loadCarModel(attempt + 1), 800);
        else markOneLoaded();
      }
    );
  }
  loadCarModel();

  // =========================================================================
  // 2. ARKA STOP, TURBO ALEVLERİ, KOKPİT GÖSTERGE AYDINLATMASI & DİKİZ HAÇI
  // =========================================================================
  const tailGlow = new THREE.PointLight(0xff1a1a, 2.2, 7.5);
  tailGlow.position.set(0, 0.70, 2.95);
  bodyGroup.add(tailGlow);

  const turboFlames = [];
  const exhaustFlameMat = createFlameShaderMaterial({
    color: new THREE.Vector3(1.15, 0.78, 1.9),
    speed: 3.4,
    flameHeight: 1.25,
    smokeAmount: 0.12,
  });

  [-0.71, 0.71].forEach((ex) => {
    const flameGroup = new THREE.Group();
    for (let r = 0; r < 2; r++) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.65), exhaustFlameMat);
      plane.rotation.x = Math.PI / 2;
      plane.rotation.z = r * (Math.PI / 2);
      plane.position.z = 0.78;
      flameGroup.add(plane);
    }
    flameGroup.position.set(ex, 0.41, 2.58);
    flameGroup.visible = false;
    bodyGroup.add(flameGroup);
    turboFlames.push(flameGroup);
  });

  const turboLight = new THREE.PointLight(0xff6818, 0, 14);
  turboLight.position.set(0, 0.48, 3.25);
  turboLight.visible = false;
  bodyGroup.add(turboLight);

  // 1967 Klasik Zümrüt-Yeşil Kokpit Gösterge Paneli Işığı (kontakla açılıp kapanır!)
  const dashLight = new THREE.PointLight(0x9be2b4, 2.1, 2.2);
  dashLight.position.set(-0.36, 0.86, -0.46);
  bodyGroup.add(dashLight);

  // Kokpit eller/direksiyon hafif üst ortam ışığı
  const cabinFillLight = new THREE.PointLight(0xdccbb4, 0.95, 2.0);
  cabinFillLight.position.set(-0.34, 1.08, -0.14);
  bodyGroup.add(cabinFillLight);

  const charmPivot = new THREE.Group();
  charmPivot.position.set(0, 1.158, -0.389);
  const charmCord = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.095, 6), chromeMat);
  charmCord.position.y = -0.048;
  charmPivot.add(charmCord);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.058, 0.007), chromeMat);
  crossV.position.y = -0.115;
  charmPivot.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.011, 0.007), chromeMat);
  crossH.position.y = -0.102;
  charmPivot.add(crossH);
  bodyGroup.add(charmPivot);

  // =========================================================================
  // 2B. KOKPİT İÇİ ETKİLEŞİMLİ 3D 1967 DELCO TEYP & RADYO ÜNİTESİ (FPS'DE TIKLANABİLİR!)
  // (Desktop_LP düz orta göğüs yuvasına z=-0.651 milimetrik gömülü!)
  // =========================================================================
  const radioInteractables = [];
  const radioPushButtons = [];
  let radioPowerKnob = null;
  let radioTuneKnob = null;
  const cassetteReels = [];
  let hoveredRadioMesh = null;

  const radioScreenCanvas = document.createElement('canvas');
  radioScreenCanvas.width = 512;
  radioScreenCanvas.height = 96;
  const radioScreenCtx = radioScreenCanvas.getContext('2d');
  const radioScreenTex = new THREE.CanvasTexture(radioScreenCanvas);
  radioScreenTex.colorSpace = THREE.SRGBColorSpace;

  const RADIO_LABELS_3D = [
    { ch: 0, freq: '66.6', title: '66.6 FM — MIDNIGHT BLUES', needle: 0.14 },
    { ch: 1, freq: '88.9', title: '88.9 FM — CATHEDRAL DRONE', needle: 0.39 },
    { ch: 2, freq: '101.3', title: '101.3 FM — OUTLAW COUNTRY', needle: 0.65 },
    { ch: 3, freq: '108.0', title: '108.0 FM — ÖLÜ FREKANS', needle: 0.88 },
    { ch: -1, freq: 'OFF', title: 'TEYP KAPALI', needle: 0.06 },
  ];

  const radioScreenMat = new THREE.MeshBasicMaterial({ map: radioScreenTex });
  let lastRadioDrawKey = '';

  function redrawRadioScreen(channel, interfered, engineRunning) {
    const isOff = channel === -1 || !engineRunning;
    const key = `${channel}|${interfered ? 1 : 0}|${engineRunning ? 1 : 0}`;
    if (key === lastRadioDrawKey) return;
    lastRadioDrawKey = key;

    const ctx = radioScreenCtx;
    const w = radioScreenCanvas.width;
    const h = radioScreenCanvas.height;

    // Arka plan: 1967 Delco koyu zümrüt cam (parazitte kan kırmızısı!)
    ctx.fillStyle = isOff ? '#070a09' : interfered ? '#210709' : '#081b12';
    ctx.fillRect(0, 0, w, h);

    // İnce kenar çizgisi
    ctx.strokeStyle = isOff ? '#1d2421' : interfered ? '#d43a30' : '#4ec484';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Üst frekans cetveli
    const freqs = ['66.6', '88.9', '101.3', '108.0'];
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = isOff ? '#283630' : interfered ? '#ff7c72' : '#7ef0b0';
    ctx.textAlign = 'center';
    const xs = [72, 200, 332, 452];
    for (let i = 0; i < freqs.length; i++) {
      ctx.fillText(freqs[i], xs[i], 32);
    }

    // Derece çizgileri
    ctx.strokeStyle = isOff ? '#1a2520' : interfered ? 'rgba(255,95,85,0.45)' : 'rgba(126,240,176,0.35)';
    ctx.lineWidth = 2;
    for (let tx = 28; tx <= w - 28; tx += 16) {
      const tall = tx % 64 === 0 ? 11 : 6;
      ctx.beginPath();
      ctx.moveTo(tx, 42);
      ctx.lineTo(tx, 42 + tall);
      ctx.stroke();
    }

    // Kayan turuncu ibre
    const info = RADIO_LABELS_3D.find((r) => r.ch === channel) || RADIO_LABELS_3D[4];
    const nx = 28 + info.needle * (w - 56);
    if (!isOff) {
      ctx.fillStyle = interfered ? '#ff2a1e' : '#ff6b2b';
      ctx.fillRect(nx - 3, 10, 6, 46);
    }

    // Alt istasyon adı / parazit yazısı
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = isOff ? '#3d4542' : interfered ? '#ff5448' : '#e6dcc8';
    const bottomTxt = isOff
      ? 'DELCO STEREO · KAPALI'
      : interfered
        ? '▲ SİNYAL PARAZİTİ — PARANORMAL'
        : info.title;
    ctx.fillText(bottomTxt, 20, 80);

    radioScreenTex.needsUpdate = true;
  }

  (function buildDashboardTapeDeck() {
    const deckGroup = new THREE.Group();
    // Desktop_LP düz orta göğüs yuvasına (z=-0.651) gömülü, sürücüye hafif dönük!
    deckGroup.position.set(0.035, 0.822, -0.635);
    deckGroup.rotation.set(-0.04, -0.15, 0);

    const fasciaMat = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.58, metalness: 0.28 });
    const slotMat = new THREE.MeshBasicMaterial({ color: 0x050507 });
    const reelMat = new THREE.MeshLambertMaterial({ color: 0xd9d4c8 });

    // 1) Fırçalanmış krom dış çerçeve + siyah ön yüz
    const chromeBezel = new THREE.Mesh(new THREE.BoxGeometry(0.218, 0.088, 0.020), chromeMat);
    deckGroup.add(chromeBezel);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.206, 0.076, 0.022), fasciaMat);
    fascia.position.z = 0.002;
    deckGroup.add(fascia);

    // 2) Arkadan aydınlatmalı cam frekans göstergesi
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.142, 0.026), radioScreenMat);
    screenMesh.position.set(0, 0.020, 0.014);
    deckGroup.add(screenMesh);

    // 3) Kaset teyp yuvası + 2 dönen mini kaset makarası
    const slotMesh = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.015, 0.005), slotMat);
    slotMesh.position.set(0, -0.004, 0.012);
    deckGroup.add(slotMesh);

    const tapeLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.088, 0.011),
      new THREE.MeshBasicMaterial({ color: 0x2a1b12 })
    );
    tapeLabel.position.set(0, -0.004, 0.0148);
    deckGroup.add(tapeLabel);

    [-0.022, 0.022].forEach((rx) => {
      const reel = new THREE.Group();
      reel.position.set(rx, -0.004, 0.0152);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.0022, 0.0044, 8), reelMat);
      reel.add(ring);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0014, 0.0005), reelMat);
      reel.add(spoke);
      deckGroup.add(reel);
      cassetteReels.push(reel);
    });

    // 4) 5 Adet Gerçek Tıklanabilir 3D Krom İstasyon Tuşu ([66.6] [88.9] [101.3] [108.0] [OFF])
    const btnPositions = [-0.056, -0.028, 0.0, 0.028, 0.056];
    for (let i = 0; i < RADIO_LABELS_3D.length; i++) {
      const cfg = RADIO_LABELS_3D[i];
      const bMat = new THREE.MeshStandardMaterial({
        color: cfg.ch === -1 ? 0x6b322e : 0xcdd4de,
        metalness: 0.85,
        roughness: 0.22,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.011, 0.014), bMat);
      btn.position.set(btnPositions[i], -0.024, 0.015);
      btn.userData = {
        radioChannel: cfg.ch,
        radioLabel: cfg.ch === -1 ? 'Teybi Kapat (OFF)' : cfg.title,
        baseZ: 0.015,
      };
      deckGroup.add(btn);
      radioPushButtons.push(btn);
      radioInteractables.push(btn);
    }

    // 5) Sol (Aç/Kapa) ve Sağ (Kanal Değiştir) 3D Döner Krom Düğmeler
    const makeKnob = (xPos, action, label) => {
      const kMat = new THREE.MeshStandardMaterial({
        color: 0xd8dfe8,
        metalness: 0.9,
        roughness: 0.16,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.018, 14), kMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(xPos, -0.004, 0.018);
      knob.userData = { radioAction: action, radioLabel: label };
      // Üstünde dönüşü gösteren çentik
      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(0.0022, 0.004, 0.010),
        new THREE.MeshBasicMaterial({ color: 0xff6b2b })
      );
      notch.position.set(0, 0.0095, -0.004);
      knob.add(notch);
      deckGroup.add(knob);
      radioInteractables.push(knob);
      return knob;
    };

    radioPowerKnob = makeKnob(-0.088, 'toggle', 'Teyp Güç (Aç / Kapa)');
    radioTuneKnob = makeKnob(0.088, 'cycle', 'Sonraki Frekans [R]');

    redrawRadioScreen(0, false, true);
    bodyGroup.add(deckGroup);
  })();

  function setRadioHover(meshOrNull) {
    if (hoveredRadioMesh === meshOrNull) return;
    if (hoveredRadioMesh && hoveredRadioMesh.material && hoveredRadioMesh.material.emissive) {
      hoveredRadioMesh.material.emissive.setHex(0x000000);
      hoveredRadioMesh.material.emissiveIntensity = 0;
    }
    hoveredRadioMesh = meshOrNull;
    if (hoveredRadioMesh && hoveredRadioMesh.material && hoveredRadioMesh.material.emissive) {
      hoveredRadioMesh.material.emissive.setHex(0xd48a46);
      hoveredRadioMesh.material.emissiveIntensity = 0.85;
    }
  }

  function updateDashboardRadio(dt, channel, interfered, engineRunning) {
    redrawRadioScreen(channel, interfered, engineRunning);

    const active = channel !== -1 && engineRunning;
    // Aktif kanalın 3D krom tuşunu fiziksel olarak içeri basılı tut!
    for (const btn of radioPushButtons) {
      const pressed = btn.userData.radioChannel === channel;
      const targetZ = pressed ? btn.userData.baseZ - 0.0055 : btn.userData.baseZ;
      btn.position.z += (targetZ - btn.position.z) * Math.min(1, dt * 16);
    }

    // Döner düğme açıları & kaset makaralarının dönmesi
    if (radioPowerKnob) {
      const targetRot = active ? 0.85 : -0.6;
      radioPowerKnob.rotation.y += (targetRot - radioPowerKnob.rotation.y) * Math.min(1, dt * 10);
    }
    if (radioTuneKnob) {
      const targetTune = (channel + 1) * 0.65;
      radioTuneKnob.rotation.y += (targetTune - radioTuneKnob.rotation.y) * Math.min(1, dt * 10);
    }
    if (active) {
      for (const reel of cassetteReels) {
        reel.rotation.z -= dt * 2.8;
      }
    }
  }

  // =========================================================================
  // 3. 3D SİGARA (İŞARET-ORTA PARMAK V-ARASI + DOĞRU YÖN + 8 NEFES) & WHITE HORSE VİSKİ
  // =========================================================================
  const cigFilterTex = texLoader.load('./models/cig/filter.jpg');
  cigFilterTex.colorSpace = THREE.SRGBColorSpace;
  const cigTobaccoTex = texLoader.load('./models/cig/tobacco.jpg');
  cigTobaccoTex.colorSpace = THREE.SRGBColorSpace;
  const emberGlowTex = createEmberGlowTexture();

  const HAND_INV_SCALE = 1 / (1.90 * 0.393701);

  // --- SOL EL İŞARET (Y=-0.068) İLE ORTA (Y=-0.027) PARMAĞININ TAM V-ARASINDA 3D SİGARA ---
  // Node.js ile doğrulandı:
  // - rotation.y = -PI/2 + 0.15 => Filtre (-X) avuç/ağız (-Z local) yönüne, Kor (+X) el üstü/dış (+Z local) yönüne bakar!
  // - Sürüşte kor yukarı-ileri görünür; nefes çekerken filtre tam ağza, kor dışa bakar (ASLA ters içmez!).
  const cigGroup = new THREE.Group();
  cigGroup.position.set(0.162, -0.048, 0.002);
  cigGroup.rotation.set(0, -Math.PI / 2 + 0.15, 0);
  cigGroup.scale.setScalar(HAND_INV_SCALE);

  const CIG_RADIUS = 0.0058;
  const CIG_FILTER_LEN = 0.028;
  const CIG_PAPER_MAX_LEN = 0.072;

  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS, CIG_RADIUS, CIG_FILTER_LEN, 14),
    new THREE.MeshStandardMaterial({ map: cigFilterTex, color: 0xe6a154, roughness: 0.72, metalness: 0.04 })
  );
  cigFilter.rotation.z = Math.PI / 2;
  cigFilter.position.x = -0.008;
  cigGroup.add(cigFilter);

  const cigGoldBand = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS * 1.02, CIG_RADIUS * 1.02, 0.0025, 14),
    new THREE.MeshStandardMaterial({ color: 0xd9b252, metalness: 0.8, roughness: 0.25 })
  );
  cigGoldBand.rotation.z = Math.PI / 2;
  cigGoldBand.position.x = 0.0065;
  cigGroup.add(cigGoldBand);

  const cigPaperPivot = new THREE.Group();
  cigPaperPivot.position.x = 0.008;
  cigGroup.add(cigPaperPivot);

  const cigPaperGeo = new THREE.CylinderGeometry(CIG_RADIUS, CIG_RADIUS, CIG_PAPER_MAX_LEN, 14);
  cigPaperGeo.rotateZ(-Math.PI / 2);
  cigPaperGeo.translate(CIG_PAPER_MAX_LEN / 2, 0, 0);
  const cigPaper = new THREE.Mesh(
    cigPaperGeo,
    new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.85, metalness: 0.02 })
  );
  cigPaperPivot.add(cigPaper);

  const cigTipGroup = new THREE.Group();
  cigTipGroup.position.x = 0.008 + CIG_PAPER_MAX_LEN;
  cigGroup.add(cigTipGroup);

  const cigCharBand = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS * 0.99, CIG_RADIUS * 1.01, 0.0035, 12),
    new THREE.MeshLambertMaterial({ color: 0x1a1412 })
  );
  cigCharBand.rotation.z = Math.PI / 2;
  cigCharBand.position.x = 0.0015;
  cigTipGroup.add(cigCharBand);

  const cigAsh = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS * 0.86, CIG_RADIUS * 0.98, 0.0085, 12),
    new THREE.MeshStandardMaterial({ map: cigTobaccoTex, color: 0x626268, roughness: 0.95 })
  );
  cigAsh.rotation.z = Math.PI / 2;
  cigAsh.position.x = 0.007;
  cigTipGroup.add(cigAsh);

  const cigEmberMat = new THREE.MeshBasicMaterial({ color: 0xff5a14 });
  const cigEmber = new THREE.Mesh(new THREE.SphereGeometry(CIG_RADIUS * 1.10, 10, 10), cigEmberMat);
  cigEmber.scale.set(1.15, 0.92, 0.92);
  cigEmber.position.x = 0.0115;
  cigTipGroup.add(cigEmber);

  const cigEmberGlowMat = new THREE.SpriteMaterial({
    map: emberGlowTex,
    color: 0xff7824,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const cigEmberGlow = new THREE.Sprite(cigEmberGlowMat);
  cigEmberGlow.scale.set(0.032, 0.032, 1);
  cigEmberGlow.position.x = 0.0125;
  cigTipGroup.add(cigEmberGlow);

  let currentCigPuffs = 8;

  function setCigaretteProgress(puffsLeft, maxPuffs = 8) {
    currentCigPuffs = Math.max(0, puffsLeft);
    if (currentCigPuffs <= 0) {
      cigGroup.visible = false;
      return;
    }
    const frac = THREE.MathUtils.clamp(currentCigPuffs / maxPuffs, 0.10, 1.0);
    cigPaperPivot.scale.x = frac;
    cigTipGroup.position.x = 0.008 + CIG_PAPER_MAX_LEN * frac;
    cigGroup.visible = !bottleGroup.visible;
  }

  // --- SOL AVUÇ İÇİNDE ANATOMİK DOĞRU WHITE HORSE VİSKİ ŞİŞESİ ---
  // LeftHand lokali: -Y = başparmak (ŞİŞE BOYNU YUKARI!), +Y = serçe (ŞİŞE TABANI AŞAĞI!), -Z = avuç içi!
  // rotation.set(0, 0, Math.PI) => şişenin +Y boynu başparmak yönüne (-Y), parmaklar şişeyi yatay sarar!
  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(0.108, -0.020, -0.056);
  bottleGroup.rotation.set(0, 0, Math.PI);
  bottleGroup.scale.setScalar(HAND_INV_SCALE);
  bottleGroup.visible = false;

  // Gerçek 3D White Horse şişe kapağı pivotu (kendi merkezi (0, 0.85, 0) etrafında döner ve sağ el parmaklarını takip eder!)
  let bottleCapPivot = null;
  let handBottleModel = null;
  const bottleCapRestPos = new THREE.Vector3(0, 0.85, 0);
  const bottleCapRestRot = new THREE.Euler(0, 0, 0);
  const _pinchWorld = new THREE.Vector3();
  const _pinchIdxW = new THREE.Vector3();
  const _pinchThmW = new THREE.Vector3();

  const seatBottleGroup = new THREE.Group();
  seatBottleGroup.position.set(0.28, 0.56, 0.02);
  seatBottleGroup.rotation.set(0.05, -0.45, -0.04);
  bodyGroup.add(seatBottleGroup);

  (function loadWhiteHorseWhisky() {
    const daeLoader = new ColladaLoader();
    const wAlbedo = texLoader.load('./models/whisky/albedo.jpg');
    wAlbedo.colorSpace = THREE.SRGBColorSpace;
    const wRough = texLoader.load('./models/whisky/roughness.jpg');
    const wMetal = texLoader.load('./models/whisky/metallic.jpg');

    const whiskyMat = new THREE.MeshStandardMaterial({
      map: wAlbedo,
      roughnessMap: wRough,
      metalnessMap: wMetal,
      roughness: 0.24,
      metalness: 0.18,
    });

    daeLoader.load(
      './models/whisky/whisky.dae',
      (collada) => {
        const sceneObj = collada.scene;
        sceneObj.scale.set(1, 1, 1);
        sceneObj.position.set(0, 0, 0);
        sceneObj.rotation.set(0, 0, 0);
        sceneObj.traverse((o) => {
          if (o.isMesh) {
            o.material = whiskyMat;
            o.castShadow = false;
            o.receiveShadow = false;
          }
        });

        // Sol avuçta 16.5 cm gerçekçi şişe + ayrılabilir gerçek 3D kapak (meshId1: y=0.702..1.000!)
        const handModel = sceneObj.clone();
        handModel.scale.set(0.088, 0.096, 0.088);
        handModel.position.set(0, 0.012, 0);
        handModel.updateMatrixWorld(true);
        handBottleModel = handModel;

        const tmpBox = new THREE.Box3();
        let foundCap = null;
        handModel.traverse((o) => {
          if (o.isMesh && o.geometry) {
            o.geometry.computeBoundingBox();
            tmpBox.copy(o.geometry.boundingBox);
            if (tmpBox.min.y > 0.60) foundCap = o;
          }
        });

        if (foundCap) {
          // Kapağı kendi orta noktası (0, 0.85, 0) etrafında dönecek temiz pivota al!
          const capGeo = foundCap.geometry.clone();
          capGeo.translate(0, -0.85, 0);
          const capMat = whiskyMat.clone();
          capMat.metalness = 0.45;
          capMat.roughness = 0.22;
          const capMeshClean = new THREE.Mesh(capGeo, capMat);
          capMeshClean.castShadow = false;
          capMeshClean.receiveShadow = false;

          bottleCapPivot = new THREE.Group();
          bottleCapPivot.position.copy(bottleCapRestPos);
          bottleCapPivot.add(capMeshClean);
          handModel.add(bottleCapPivot);

          // Orijinal kapak mesh'ini gizle (çift çizim olmasın)
          foundCap.visible = false;
        }

        // Kapak açıldığında şişe ağzının koyu cam boşluğu net görünsün
        const neckHole = new THREE.Mesh(
          new THREE.CircleGeometry(0.092, 12),
          new THREE.MeshBasicMaterial({ color: 0x090503 })
        );
        neckHole.rotation.x = -Math.PI / 2;
        neckHole.position.set(0, 0.705, 0);
        handModel.add(neckHole);

        bottleGroup.add(handModel);

        const seatModel = sceneObj.clone();
        seatModel.scale.set(0.092, 0.100, 0.092);
        seatModel.position.set(0, 0.100, 0);
        seatBottleGroup.add(seatModel);

        markOneLoaded();
      },
      undefined,
      (err) => {
        console.warn('White Horse whisky DAE yüklenemedi:', err);
        markOneLoaded();
      }
    );
  })();

  // --- ÖN GÖĞÜS ÜSTÜNDE TAM YÜZEYE OTURAN 3D SİGARA PAKETİ (Raycast doğrulandı: z=-0.685, y=0.948!) ---
  (function buildTexturedCigarettePack() {
    const packGroup = new THREE.Group();
    packGroup.position.set(-0.06, 0.948, -0.685);
    packGroup.rotation.set(0.09, -0.32, 0);

    const caseTex = texLoader.load('./models/cig/case.jpg');
    caseTex.colorSpace = THREE.SRGBColorSpace;
    const stickerTex = texLoader.load('./models/cig/sticker.jpg');
    stickerTex.colorSpace = THREE.SRGBColorSpace;

    const caseMat = new THREE.MeshLambertMaterial({ map: caseTex });
    const stickerMat = new THREE.MeshLambertMaterial({ map: stickerTex });
    const innerMat = new THREE.MeshLambertMaterial({ color: 0xe6e0d4 });
    const filtMat = new THREE.MeshLambertMaterial({ map: cigFilterTex, color: 0xd9964c });
    const tobMat = new THREE.MeshLambertMaterial({ map: cigTobaccoTex });

    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, 0.066, 0.024),
      [caseMat, caseMat, innerMat, caseMat, stickerMat, caseMat]
    );
    boxBody.position.y = 0.033;
    packGroup.add(boxBody);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.057, 0.022, 0.025), caseMat);
    lid.position.set(0, 0.075, 0.011);
    lid.rotation.x = -0.78;
    packGroup.add(lid);

    for (let i = 0; i < 4; i++) {
      const cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0044, 0.0044, 0.032, 8), filtMat);
      cMesh.position.set(-0.016 + i * 0.011, 0.070 + (i === 1 ? 0.010 : 0), -0.002);
      packGroup.add(cMesh);
    }

    // Yanında ön göğüs yüzeyine sıfır oturan tek yedek sigara
    const spareCig = new THREE.Group();
    spareCig.position.set(0.054, 0.0048, 0.014);
    spareCig.rotation.y = 0.45;
    const scF = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.025, 8), filtMat);
    scF.rotation.z = Math.PI / 2;
    spareCig.add(scF);
    const scP = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.058, 8), innerMat);
    scP.rotation.z = Math.PI / 2;
    scP.position.x = 0.0415;
    spareCig.add(scP);
    const scT = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.004, 8), tobMat);
    scT.rotation.z = Math.PI / 2;
    scT.position.x = 0.072;
    spareCig.add(scT);
    packGroup.add(spareCig);

    bodyGroup.add(packGroup);
  })();

  // --- 3D SİGARA DUMANI PARÇACIKLARI ---
  const smokeTex = createSmokeTexture();
  const smokeParticles = [];
  const smokeGroup = new THREE.Group();
  bodyGroup.add(smokeGroup);

  for (let i = 0; i < 24; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false })
    );
    sp.visible = false;
    sp.renderOrder = 4;
    smokeGroup.add(sp);
    smokeParticles.push({ sprite: sp, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
  }
  let smokeCursor = 0;

  function spawnSmokePuff(originLocal, count = 1, bigExhale = false) {
    for (let i = 0; i < count; i++) {
      const p = smokeParticles[smokeCursor];
      smokeCursor = (smokeCursor + 1) % smokeParticles.length;
      p.sprite.visible = true;
      p.sprite.position.copy(originLocal);
      p.sprite.position.x += (Math.random() - 0.5) * (bigExhale ? 0.09 : 0.014);
      p.sprite.position.y += (Math.random() - 0.5) * 0.018;
      p.life = 0;
      p.maxLife = bigExhale ? 1.85 + Math.random() * 0.7 : 0.95 + Math.random() * 0.4;
      p.vx = (Math.random() - 0.35) * (bigExhale ? 0.14 : 0.035);
      p.vy = bigExhale ? 0.16 + Math.random() * 0.08 : 0.09 + Math.random() * 0.04;
      p.vz = bigExhale ? -0.34 - Math.random() * 0.16 : -0.025;
      const startScale = bigExhale ? 0.10 : 0.026;
      p.sprite.scale.set(startScale, startScale, 1);
      p.sprite.material.opacity = bigExhale ? 0.58 : 0.32;
    }
  }

  function updateSmoke(dt) {
    for (const p of smokeParticles) {
      if (!p.sprite.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = p.sprite.scale.x + dt * 0.22;
      p.sprite.scale.set(sc, sc, 1);
      p.sprite.material.opacity = (1 - t) * 0.52;
    }
  }

  // =========================================================================
  // 4. TAM VÜCUT GERÇEK 3D GHOST RIDER (ŞAPKASIZ SAF ALEVLI KAFATASI + EXACT IK!)
  // =========================================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.36, 0.56, -0.02);
  bodyGroup.add(driverGroup);

  const skullGroup = new THREE.Group();
  skullGroup.position.set(0, 0.473, 0.047);
  driverGroup.add(skullGroup);

  const skullFlameShaderMat = createFlameShaderMaterial({
    color: new THREE.Vector3(1.85, 0.82, 0.22),
    speed: 1.85,
    flameHeight: 1.15,
    smokeAmount: 0.28,
  });

  for (let i = 0; i < 2; i++) {
    const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.42), skullFlameShaderMat);
    fPlane.position.set(0, 0.13, 0.0);
    fPlane.rotation.y = (i * Math.PI) / 2;
    fPlane.renderOrder = 3;
    skullGroup.add(fPlane);
  }

  const skullEmbers = [];
  const emberSparkMat = new THREE.MeshBasicMaterial({ color: 0xffae34, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.011, 4, 4), emberSparkMat);
    skullGroup.add(sp);
    skullEmbers.push({
      mesh: sp,
      angle: Math.random() * Math.PI * 2,
      radius: 0.07 + Math.random() * 0.07,
      phase: Math.random() * Math.PI * 2,
      speed: 2.0 + Math.random() * 1.6,
      maxH: 0.26 + Math.random() * 0.18,
    });
  }

  const skullFireLight = new THREE.PointLight(0xff5212, 3.0, 5.2);
  skullFireLight.position.set(0, 0.12, -0.04);
  skullGroup.add(skullFireLight);

  let ghostBones = null;
  let ghostPoses = null;
  let leftFingerBones = [];
  let leftFingerRestQuats = [];
  let rightFingerBones = [];
  let rightFingerRestQuats = [];

  // Sıfır-Allocation 2-Kemikli IK & Orthonormal Basis El Hizalama
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _pC = new THREE.Vector3();
  const _toTarget = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _poleDir = new THREE.Vector3();
  const _perp = new THREE.Vector3();
  const _elbowPos = new THREE.Vector3();
  const _curDir = new THREE.Vector3();
  const _tgtDir = new THREE.Vector3();
  const _qDeltaW = new THREE.Quaternion();
  const _qParentW = new THREE.Quaternion();
  const _qLocal = new THREE.Quaternion();
  const _fVec = new THREE.Vector3();
  const _bVec = new THREE.Vector3();
  const _colX = new THREE.Vector3();
  const _colY = new THREE.Vector3();
  const _colZ = new THREE.Vector3();
  const _basisMat = new THREE.Matrix4();
  const _targetWorldQ = new THREE.Quaternion();
  const _lRimW = new THREE.Vector3();
  const _lWriW = new THREE.Vector3();
  const _rRimW = new THREE.Vector3();
  const _rWriW = new THREE.Vector3();
  const _lPoleW = new THREE.Vector3();
  const _rPoleW = new THREE.Vector3();
  const _lBackW = new THREE.Vector3();
  const _rBackW = new THREE.Vector3();
  const _tmpQuatL = {
    arm: new THREE.Quaternion(),
    fore: new THREE.Quaternion(),
    hand: new THREE.Quaternion(),
  };
  const _tmpQuatR = {
    arm: new THREE.Quaternion(),
    fore: new THREE.Quaternion(),
    hand: new THREE.Quaternion(),
  };

  function aimBoneWorld(bone, childBone, desiredWorldDir) {
    bone.parent.updateMatrixWorld(true);
    bone.getWorldPosition(_pA);
    childBone.getWorldPosition(_pB);
    _curDir.subVectors(_pB, _pA).normalize();
    _tgtDir.copy(desiredWorldDir).normalize();
    _qDeltaW.setFromUnitVectors(_curDir, _tgtDir);
    bone.parent.getWorldQuaternion(_qParentW);
    _qLocal.copy(_qParentW).invert().multiply(_qDeltaW).multiply(_qParentW);
    bone.quaternion.premultiply(_qLocal);
    bone.updateMatrixWorld(true);
  }

  function solveTwoBoneIK(upper, lower, effector, targetWorld, poleWorld) {
    upper.parent.updateMatrixWorld(true);
    upper.getWorldPosition(_pA);
    lower.getWorldPosition(_pB);
    effector.getWorldPosition(_pC);

    const L1 = _pA.distanceTo(_pB);
    const L2 = _pB.distanceTo(_pC);
    _toTarget.subVectors(targetWorld, _pA);
    const dist = THREE.MathUtils.clamp(_toTarget.length(), Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.992);
    _dir.copy(_toTarget).normalize();
    const cosAlpha = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
    const alpha = Math.acos(cosAlpha);

    _poleDir.subVectors(poleWorld, _pA);
    _perp.copy(_poleDir).addScaledVector(_dir, -_poleDir.dot(_dir));
    if (_perp.lengthSq() < 1e-6) _perp.set(0, -1, 0);
    else _perp.normalize();

    _elbowPos.copy(_pA).addScaledVector(_dir, Math.cos(alpha) * L1).addScaledVector(_perp, Math.sin(alpha) * L1);

    _tgtDir.subVectors(_elbowPos, _pA);
    aimBoneWorld(upper, lower, _tgtDir);
    _tgtDir.subVectors(targetWorld, _elbowPos);
    aimBoneWorld(lower, effector, _tgtDir);
  }

  /**
   * Matematiksel Orthonormal Basis El Hizalayıcı (Node.js ile doğrulandı!):
   * - Sol El: +X parmak yönü, +Z el üstü (başparmak -Y yukarıda!)
   * - Sağ El: -X parmak yönü, -Z el üstü (başparmak +Y yukarıda!)
   * Sağ elin ters/bükük durma hatasını %100 ortadan kaldırır!
   */
  function alignHandWorldBasis(handBone, isRight, desiredFingerWorld, desiredBackWorld) {
    _fVec.copy(desiredFingerWorld).normalize();
    _bVec.copy(desiredBackWorld).addScaledVector(_fVec, -desiredBackWorld.dot(_fVec));
    if (_bVec.lengthSq() < 1e-6) _bVec.set(0, 1, 0);
    else _bVec.normalize();

    if (isRight) {
      _colX.copy(_fVec).negate();
      _colZ.copy(_bVec).negate();
    } else {
      _colX.copy(_fVec);
      _colZ.copy(_bVec);
    }
    _colY.crossVectors(_colZ, _colX).normalize();
    _colZ.crossVectors(_colX, _colY).normalize();

    _basisMat.makeBasis(_colX, _colY, _colZ);
    _targetWorldQ.setFromRotationMatrix(_basisMat);

    handBone.parent.updateMatrixWorld(true);
    handBone.parent.getWorldQuaternion(_qParentW);
    handBone.quaternion.copy(_qParentW.invert().multiply(_targetWorldQ));
    handBone.updateMatrixWorld(true);
  }

  (function loadGhostRiderCharacter() {
    const fbxLoader = new FBXLoader();
    const grDiff = texLoader.load('./models/ghost-rider/diff.jpg');
    grDiff.colorSpace = THREE.SRGBColorSpace;
    const grEmiss = texLoader.load('./models/ghost-rider/emiss.jpg');
    grEmiss.colorSpace = THREE.SRGBColorSpace;

    const bodyMat = new THREE.MeshLambertMaterial({
      map: grDiff,
      emissive: new THREE.Color(0xff5a14),
      emissiveMap: grEmiss,
      emissiveIntensity: 2.2,
    });

    const skullMat = new THREE.MeshLambertMaterial({
      map: grDiff,
      emissive: new THREE.Color(0xff6a1a),
      emissiveMap: grEmiss,
      emissiveIntensity: 3.0,
    });

    fbxLoader.load(
      './models/ghost-rider/ghost_rider.fbx',
      (fbx) => {
        const bones = {};
        let mainMesh = null;

        fbx.traverse((o) => {
          if (o.isBone) bones[o.name] = o;
          if (o.isMesh) {
            if (o.name.includes('Prop_GhostRider_Chain')) {
              o.visible = false;
              return;
            }
            if (o.isSkinnedMesh && o.name.includes('Classic_Mesh')) mainMesh = o;
            o.castShadow = false;
            o.receiveShadow = false;
            o.frustumCulled = false;

            const mapMat = (m) => {
              const n = m?.name || '';
              if (n.includes('Skull') || n.includes('Eyes')) return skullMat;
              return bodyMat;
            };
            o.material = Array.isArray(o.material) ? o.material.map(mapMat) : mapMat(o.material);
          }
        });

        fbx.updateMatrixWorld(true);
        if (mainMesh && mainMesh.skeleton) {
          mainMesh.skeleton.calculateInverses();
          mainMesh.bind(mainMesh.skeleton, mainMesh.matrixWorld);
        }

        const grWrap = new THREE.Group();
        grWrap.rotation.y = Math.PI;
        grWrap.scale.setScalar(1.90);
        grWrap.add(fbx);
        driverGroup.add(grWrap);

        driverGroup.updateMatrixWorld(true);
        if (bones.Hips) {
          const hipsW = new THREE.Vector3();
          bones.Hips.getWorldPosition(hipsW);
          grWrap.position.sub(driverGroup.worldToLocal(hipsW));
          driverGroup.updateMatrixWorld(true);
        }

        // 1. OTURMA POZU
        rotateBoneWorld(driverGroup, bones.LeftUpLeg, new THREE.Vector3(1, 0, 0), 1.45);
        rotateBoneWorld(driverGroup, bones.RightUpLeg, new THREE.Vector3(1, 0, 0), 1.45);
        rotateBoneWorld(driverGroup, bones.LeftLeg, new THREE.Vector3(1, 0, 0), -1.55);
        rotateBoneWorld(driverGroup, bones.RightLeg, new THREE.Vector3(1, 0, 0), -1.55);

        // 2. Sol & Sağ parmak kemiklerini (TÜM 3 EKLEM: 1, 2, 3!) kaydet
        const leftFingerNames = [
          'LeftHandIndex1', 'LeftHandIndex2', 'LeftHandIndex3',
          'LeftHandMiddle1', 'LeftHandMiddle2', 'LeftHandMiddle3',
          'LeftHandRing1', 'LeftHandRing2', 'LeftHandRing3',
          'LeftHandPinky1', 'LeftHandPinky2', 'LeftHandPinky3',
          'LeftHandThumb1', 'LeftHandThumb2', 'LeftHandThumb3',
        ];
        leftFingerBones = leftFingerNames.map((n) => bones[n]).filter(Boolean);
        leftFingerRestQuats = leftFingerBones.map((b) => b.quaternion.clone());

        const rightFingerNames = [
          'RightHandIndex1', 'RightHandIndex2', 'RightHandIndex3',
          'RightHandMiddle1', 'RightHandMiddle2', 'RightHandMiddle3',
          'RightHandRing1', 'RightHandRing2', 'RightHandRing3',
          'RightHandPinky1', 'RightHandPinky2', 'RightHandPinky3',
          'RightHandThumb1', 'RightHandThumb2', 'RightHandThumb3',
        ];
        rightFingerBones = rightFingerNames.map((n) => bones[n]).filter(Boolean);
        rightFingerRestQuats = rightFingerBones.map((b) => b.quaternion.clone());

        // Sigara & White Horse Viski Şişesini doğrudan LeftHand kemiğine bağla
        if (bones.LeftHand) {
          bones.LeftHand.add(cigGroup);
          bones.LeftHand.add(bottleGroup);
        }

        if (bones.Head) {
          driverGroup.updateMatrixWorld(true);
          const headW = new THREE.Vector3();
          bones.Head.getWorldPosition(headW);
          skullGroup.position.copy(driverGroup.worldToLocal(headW));
        }

        // --- 3. NODE.JS İLE DOĞRULANMIŞ EXACT IK SİGARA, VİSKİ & KAPAK AÇMA POZLARI ---
        const savedCarPos = car.position.clone();
        const savedCarRot = car.rotation.clone();
        car.position.set(0, 0, 0);
        car.rotation.set(0, 0, 0);
        car.updateMatrixWorld(true);

        const snapLeft = () => ({
          arm: bones.LeftArm.quaternion.clone(),
          fore: bones.LeftForeArm.quaternion.clone(),
          hand: bones.LeftHand.quaternion.clone(),
        });
        const snapRight = () => ({
          arm: bones.RightArm.quaternion.clone(),
          fore: bones.RightForeArm.quaternion.clone(),
          hand: bones.RightHand.quaternion.clone(),
        });

        // A) SMOKE POSE: Filtre tam ağızda (0.08m), kor dışa-ileri (0.19m) -> ASLA ters içmez!
        solveTwoBoneIK(
          bones.LeftArm,
          bones.LeftForeArm,
          bones.LeftHand,
          new THREE.Vector3(-0.47, 0.95, -0.06),
          new THREE.Vector3(-0.82, 0.62, 0.05)
        );
        alignHandWorldBasis(
          bones.LeftHand,
          false,
          new THREE.Vector3(0.75, 0.55, 0.15),
          new THREE.Vector3(-0.35, 0.15, -0.92)
        );
        const smokePose = snapLeft();

        // B) DRINK GRAB POSE: Yan koltuktaki şişeye uzanma
        solveTwoBoneIK(
          bones.LeftArm,
          bones.LeftForeArm,
          bones.LeftHand,
          new THREE.Vector3(-0.04, 0.68, -0.04),
          new THREE.Vector3(-0.55, 0.58, 0.08)
        );
        alignHandWorldBasis(
          bones.LeftHand,
          false,
          new THREE.Vector3(0.85, -0.15, -0.45),
          new THREE.Vector3(-0.30, 0.25, -0.92)
        );
        const drinkGrabPose = snapLeft();

        // C) DRINK RAISE POSE: Şişe avuç içinde DİM DİK ve FPS kadrajında ortada (kapak açma & içmeye hazır!)
        solveTwoBoneIK(
          bones.LeftArm,
          bones.LeftForeArm,
          bones.LeftHand,
          new THREE.Vector3(-0.42, 0.87, -0.20),
          new THREE.Vector3(-0.82, 0.58, -0.02)
        );
        alignHandWorldBasis(
          bones.LeftHand,
          false,
          new THREE.Vector3(0.55, 0.0, -0.84),
          new THREE.Vector3(-0.84, 0.0, -0.55)
        );
        const drinkRaisePose = snapLeft();

        // Sağ el kapak pozlarını İTERATİF 0.000mm PINCH IK ile hesapla:
        // midpoint(RightHandIndex2, RightHandThumb2) TAM OLARAK şişe kapağı merkezine oturur!
        const capTarget = new THREE.Vector3(-0.3407, 0.9790, -0.2446);
        applyFingerSetCurl(rightFingerBones, rightFingerRestQuats, 'capPinch');

        const solveRightPinchPose = (targetPt, fingerDir, backDir) => {
          const wGuess = targetPt.clone().add(new THREE.Vector3(0.11, 0.03, 0.03));
          for (let iter = 0; iter < 4; iter++) {
            solveTwoBoneIK(
              bones.RightArm,
              bones.RightForeArm,
              bones.RightHand,
              wGuess,
              new THREE.Vector3(0.18, 0.62, 0.02)
            );
            alignHandWorldBasis(bones.RightHand, true, fingerDir, backDir);
            car.updateMatrixWorld(true);
            bones.RightHandIndex2.getWorldPosition(_pinchIdxW);
            bones.RightHandThumb2.getWorldPosition(_pinchThmW);
            _pinchWorld.addVectors(_pinchIdxW, _pinchThmW).multiplyScalar(0.5);
            wGuess.add(targetPt.clone().sub(_pinchWorld));
          }
          return snapRight();
        };

        // 1) Kapağı tam kavramış poz (0.000mm hata: başparmak sağda, işaret parmağı solda kapağı kıstırır!)
        const rightCapGrabPose = solveRightPinchPose(
          capTarget,
          new THREE.Vector3(-0.85, -0.15, -0.50),
          new THREE.Vector3(0.25, 0.92, 0.28)
        );

        // 2) Kapağı bilekle çevirerek dişlerinden yukarı açma pozu
        const rightCapTwistPose = solveRightPinchPose(
          capTarget.clone().add(new THREE.Vector3(0, 0.018, 0)),
          new THREE.Vector3(-0.75, -0.10, -0.65),
          new THREE.Vector3(-0.35, 0.68, 0.65)
        );

        // 3) Kapağı parmaklar arasında şişeden yukarı-sağa çekip ayırma pozu
        const rightCapLiftPose = solveRightPinchPose(
          capTarget.clone().add(new THREE.Vector3(0.11, 0.09, 0.02)),
          new THREE.Vector3(-0.82, -0.18, -0.52),
          new THREE.Vector3(0.18, 0.92, 0.34)
        );

        // D) DRINK SIP POSE: Açık şişe boynu tam ağızda, tabanı yukarı eğilmiş uzun yudumlama!
        solveTwoBoneIK(
          bones.LeftArm,
          bones.LeftForeArm,
          bones.LeftHand,
          new THREE.Vector3(-0.44, 0.95, -0.09),
          new THREE.Vector3(-0.80, 0.70, 0.02)
        );
        alignHandWorldBasis(
          bones.LeftHand,
          false,
          new THREE.Vector3(0.86, 0.38, -0.34),
          new THREE.Vector3(-0.42, 0.88, -0.20)
        );
        const drinkSipPose = snapLeft();

        car.position.copy(savedCarPos);
        car.rotation.copy(savedCarRot);
        car.updateMatrixWorld(true);

        ghostBones = bones;
        ghostPoses = {
          smoke: smokePose,
          drinkGrab: drinkGrabPose,
          drinkRaise: drinkRaisePose,
          drinkSip: drinkSipPose,
          rightCapGrab: rightCapGrabPose,
          rightCapTwist: rightCapTwistPose,
          rightCapLift: rightCapLiftPose,
        };

        markOneLoaded();
      },
      undefined,
      (err) => {
        console.warn('Ghost Rider FBX yüklenemedi:', err);
        markOneLoaded();
      }
    );
  })();

  // =========================================================================
  // 5. FAR SPOTLIGHT'LARI & VOLUMETRİK HÜZMELER
  // =========================================================================
  const leftHeadlight = new THREE.SpotLight(0xffe6bd, 30, 120, Math.PI / 4.8, 0.58, 1.15);
  leftHeadlight.position.set(-0.71, 0.58, -2.28);
  const leftTarget = new THREE.Object3D();
  leftTarget.position.set(-0.85, 0.0, -32);
  car.add(leftTarget);
  leftHeadlight.target = leftTarget;
  car.add(leftHeadlight);

  const rightHeadlight = new THREE.SpotLight(0xffe6bd, 30, 120, Math.PI / 4.8, 0.58, 1.15);
  rightHeadlight.position.set(0.71, 0.58, -2.28);
  const rightTarget = new THREE.Object3D();
  rightTarget.position.set(0.85, 0.0, -32);
  car.add(rightTarget);
  rightHeadlight.target = rightTarget;
  car.add(rightHeadlight);

  const beamMat = createVolumetricBeamMaterial();
  const headlightBeams = [];
  [-0.71, 0.71].forEach((bx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.0, 24, 12, 1, true), beamMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(bx, 0.56, -14.3);
    car.add(cone);
    headlightBeams.push(cone);
  });

  const roadFillLight = { intensity: 0 };

  // =========================================================================
  // DİREKSİYON, 4 TEKERLEK, CANLI 3D KOKPİT & ANATOMİK DOĞRU IK ELLER
  // =========================================================================
  const tmpTipWorld = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpFingerQ = new THREE.Quaternion();

  function setEnvMap(tex) {
    cachedEnvMap = tex;
    for (const m of envReflectiveMats) {
      m.envMap = tex;
      m.needsUpdate = true;
    }
  }

  function setSteeringAngle(rotZ) {
    if (glbSteeringPivot) glbSteeringPivot.rotation.z = rotZ;
  }

  function updateWheels(dt, speedMps, steerAngle) {
    wheelSpinAngle -= (speedMps / WHEEL_RADIUS) * dt;
    const frontSteerRad = steerAngle * 0.42;

    if (wheelRig.FL) {
      wheelRig.FL.steerPivot.rotation.y = frontSteerRad;
      wheelRig.FL.spinPivot.rotation.x = wheelSpinAngle;
    }
    if (wheelRig.FR) {
      wheelRig.FR.steerPivot.rotation.y = frontSteerRad;
      wheelRig.FR.spinPivot.rotation.x = wheelSpinAngle;
    }
    if (wheelRig.RL) wheelRig.RL.spinPivot.rotation.x = wheelSpinAngle;
    if (wheelRig.RR) wheelRig.RR.spinPivot.rotation.x = wheelSpinAngle;
  }

  /**
   * 3D Kokpit Gösterge İbreleri (7 adet), Gösterge Aydınlatması,
   * Gaz/Fren Pedalları ve Direksiyon Vites Kolu canlı animasyonu!
   */
  function updateCockpitInstruments(dt, state) {
    const { speedKmh, rpm, turboFuel, turboActive, engineRunning, throttle, brake, gear, flickerMult = 1 } = state;
    const lerpK = Math.min(1, dt * 10);

    // 1) 7 adet 3D kadran ibresi
    const speedRatio = Math.min(1, speedKmh / 280);
    const rpmRatio = engineRunning ? Math.min(1, rpm) : 0;
    const turboRatio = engineRunning ? Math.min(1, turboFuel / 100) : 0;
    const auxRatio = engineRunning ? 0.65 : 0.0;

    for (const n of cockpitNeedles) {
      let targetAng = 0;
      if (n.role === 'speed') targetAng = -speedRatio * 3.6;
      else if (n.role === 'rpm') targetAng = -rpmRatio * 3.4;
      else if (n.role === 'turbo') targetAng = -turboRatio * 2.2;
      else targetAng = -auxRatio * 1.4;

      n.currentAngle += (targetAng - n.currentAngle) * lerpK;
      n.pivot.rotation.z = n.currentAngle;

      if (engineRunning) {
        n.mat.emissive.setHex(turboActive ? 0xff2e12 : 0xff6218);
        n.mat.emissiveIntensity = (turboActive ? 3.4 : 2.1) * flickerMult;
      } else {
        n.mat.emissiveIntensity = 0.08;
      }
    }

    // 2) Kokpit gösterge paneli ışığı (kontak kapalıysa söner, turboda kızarır!)
    if (engineRunning) {
      dashLight.color.setHex(turboActive ? 0xff7a3d : 0x9be2b4);
      dashLight.intensity = (turboActive ? 2.8 : 2.0) * flickerMult;
    } else {
      dashLight.intensity = 0.15;
    }

    // 3) Gaz & Fren pedalları + direksiyon kolonu vites kolu
    if (gasPedalPivot) {
      const targetGas = throttle > 0 ? -0.32 : 0;
      gasPedalPivot.rotation.x += (targetGas - gasPedalPivot.rotation.x) * Math.min(1, dt * 14);
    }
    if (brakePedalPivot) {
      const targetBrake = brake > 0 ? -0.28 : 0;
      brakePedalPivot.rotation.x += (targetBrake - brakePedalPivot.rotation.x) * Math.min(1, dt * 14);
    }
    if (gearLeverPivot) {
      const gIdx = !engineRunning ? 0 : speedKmh < 1.5 ? 0 : gear;
      const targetLever = -gIdx * 0.09;
      gearLeverPivot.rotation.z += (targetLever - gearLeverPivot.rotation.z) * Math.min(1, dt * 8);
    }
  }

  function setHeadlightEmissive(on) {
    for (const m of glbLampMaterials) m.emissiveIntensity = on ? 3.5 : 0.0;
  }

  function setSeatBottleVisible(vis) {
    seatBottleGroup.visible = vis;
  }

  function setFirstPersonMode(isFps, hideAll = false) {
    driverGroup.visible = !hideAll;
    skullGroup.visible = !isFps && !hideAll;
    if (ghostBones && ghostBones.Head) {
      const s = isFps ? 0.001 : 1.0;
      ghostBones.Head.scale.set(s, s, s);
    }
  }

  function setDriverHeadYaw(yaw) {
    skullGroup.rotation.y = yaw;
    if (ghostBones && ghostBones.Head) {
      ghostBones.Head.rotation.y = yaw;
    }
  }

  function slerpLeftPose(poseA, poseB, alpha) {
    ghostBones.LeftArm.quaternion.slerpQuaternions(poseA.arm, poseB.arm, alpha);
    ghostBones.LeftForeArm.quaternion.slerpQuaternions(poseA.fore, poseB.fore, alpha);
    ghostBones.LeftHand.quaternion.slerpQuaternions(poseA.hand, poseB.hand, alpha);
  }

  function slerpRightPose(poseA, poseB, alpha) {
    ghostBones.RightArm.quaternion.slerpQuaternions(poseA.arm, poseB.arm, alpha);
    ghostBones.RightForeArm.quaternion.slerpQuaternions(poseA.fore, poseB.fore, alpha);
    ghostBones.RightHand.quaternion.slerpQuaternions(poseA.hand, poseB.hand, alpha);
  }

  function applyFingerSetCurl(bonesArr, restArr, mode) {
    // TÜM 3 eklemi (1, 2, 3) avuç içine (-Z) kıvırarak direksiyon simidini gerçek kapalı yumrukla sarar!
    for (let i = 0; i < bonesArr.length; i++) {
      const b = bonesArr[i];
      b.quaternion.copy(restArr[i]);
      const name = b.name;
      const isJ1 = name.endsWith('1');
      const isJ2 = name.endsWith('2');
      const isThumb = name.includes('Thumb');
      const isCigFinger = name.includes('Index') || name.includes('Middle');

      // Doğal, yumuşak sürüş parmak kıvrımı (~85° rahat kavrama, sıkı boks yumruğu değil!)
      let curl = isJ1 ? 0.48 : isJ2 ? 0.65 : 0.42;
      if (mode === 'wheelCig') {
        if (isThumb) curl = isJ1 ? 0.14 : isJ2 ? 0.18 : 0.10;
        else if (isCigFinger) curl = isJ1 ? 0.34 : isJ2 ? 0.46 : 0.32;
      } else if (mode === 'wheelBare') {
        if (isThumb) curl = isJ1 ? 0.14 : isJ2 ? 0.18 : 0.10;
      } else if (mode === 'smoke') {
        if (isThumb) curl = isJ1 ? 0.25 : 0.30;
        else if (isCigFinger) curl = isJ1 ? 0.08 : 0.10;
        else curl = isJ1 ? 1.05 : isJ2 ? 1.25 : 0.95;
      } else if (mode === 'bottle') {
        if (isThumb) curl = isJ1 ? 0.42 : isJ2 ? 0.48 : 0.35;
        else curl = isJ1 ? 0.85 : isJ2 ? 1.05 : 0.85;
      } else if (mode === 'capPinch') {
        if (isThumb) curl = isJ1 ? 0.45 : isJ2 ? 0.55 : 0.35;
        else if (name.includes('Index')) curl = isJ1 ? 0.65 : isJ2 ? 0.90 : 0.65;
        else if (name.includes('Middle')) curl = isJ1 ? 0.72 : isJ2 ? 0.95 : 0.70;
        else curl = isJ1 ? 1.15 : isJ2 ? 1.35 : 1.05;
      }

      tmpEuler.set(0, 0, -curl);
      tmpFingerQ.setFromEuler(tmpEuler);
      b.quaternion.multiply(tmpFingerQ);
    }
  }

  function resetBottleCap() {
    if (!bottleCapPivot) return;
    bottleCapPivot.visible = true;
    bottleCapPivot.position.copy(bottleCapRestPos);
    bottleCapPivot.rotation.copy(bottleCapRestRot);
  }

  function snapCapToRightPinch(spinY = 0) {
    if (!bottleCapPivot || !handBottleModel || !ghostBones) return;
    bodyGroup.updateMatrixWorld(true);
    ghostBones.RightHandIndex2.getWorldPosition(_pinchIdxW);
    ghostBones.RightHandThumb2.getWorldPosition(_pinchThmW);
    _pinchWorld.addVectors(_pinchIdxW, _pinchThmW).multiplyScalar(0.5);
    handBottleModel.worldToLocal(_pinchWorld);
    bottleCapPivot.visible = true;
    bottleCapPivot.position.copy(_pinchWorld);
    bottleCapPivot.rotation.set(0, spinY, 0);
  }

  let idleSmokeAccum = 0;

  function updateDriverArms(dt, steerAngle, action, tNorm) {
    if (!ghostBones || !ghostPoses || !glbSteeringPivot) return;

    bodyGroup.updateMatrixWorld(true);

    _lPoleW.set(-0.94, 0.48, 0.0).applyMatrix4(bodyGroup.matrixWorld);
    _rPoleW.set(0.22, 0.48, 0.0).applyMatrix4(bodyGroup.matrixWorld);
    _lBackW.set(-0.92, 0.30, 0.25).transformDirection(bodyGroup.matrixWorld);
    _rBackW.set(0.92, 0.30, 0.25).transformDirection(bodyGroup.matrixWorld);

    // 1) SAĞ KOL: Direksiyonu sıkıca kavrama IK çözümü (2:30 simit tüpü kapalı yumruğun tam içinde!)
    rightWristMarker.getWorldPosition(_rWriW);
    rightRimMarker.getWorldPosition(_rRimW);
    solveTwoBoneIK(ghostBones.RightArm, ghostBones.RightForeArm, ghostBones.RightHand, _rWriW, _rPoleW);
    _tgtDir.subVectors(_rRimW, _rWriW);
    alignHandWorldBasis(ghostBones.RightHand, true, _tgtDir, _rBackW);
    applyFingerSetCurl(rightFingerBones, rightFingerRestQuats, 'wheelBare');

    // 2) SOL KOL: Direksiyonu sıkıca kavrama IK çözümü (9:30)
    leftWristMarker.getWorldPosition(_lWriW);
    leftRimMarker.getWorldPosition(_lRimW);
    solveTwoBoneIK(ghostBones.LeftArm, ghostBones.LeftForeArm, ghostBones.LeftHand, _lWriW, _lPoleW);
    _tgtDir.subVectors(_lRimW, _lWriW);
    alignHandWorldBasis(ghostBones.LeftHand, false, _tgtDir, _lBackW);

    if (action === 'idle') {
      applyFingerSetCurl(leftFingerBones, leftFingerRestQuats, currentCigPuffs > 0 ? 'wheelCig' : 'wheelBare');
      resetBottleCap();
      cigEmberMat.color.setHex(0xff5a14);
      cigEmberGlowMat.opacity = 0.65;
      cigEmberGlow.scale.set(0.030, 0.030, 1);

      if (currentCigPuffs > 0 && cigGroup.visible) {
        idleSmokeAccum += dt;
        if (idleSmokeAccum > 0.32) {
          idleSmokeAccum = 0;
          cigEmber.getWorldPosition(tmpTipWorld);
          bodyGroup.worldToLocal(tmpTipWorld);
          spawnSmokePuff(tmpTipWorld, 1, false);
        }
      }
    } else {
      _tmpQuatL.arm.copy(ghostBones.LeftArm.quaternion);
      _tmpQuatL.fore.copy(ghostBones.LeftForeArm.quaternion);
      _tmpQuatL.hand.copy(ghostBones.LeftHand.quaternion);

      if (action === 'smoke') {
        applyFingerSetCurl(leftFingerBones, leftFingerRestQuats, 'smoke');
        if (tNorm < 0.30) {
          slerpLeftPose(_tmpQuatL, ghostPoses.smoke, smoothstep01(tNorm / 0.30));
        } else if (tNorm < 0.64) {
          slerpLeftPose(ghostPoses.smoke, ghostPoses.smoke, 1);
        } else {
          slerpLeftPose(ghostPoses.smoke, _tmpQuatL, smoothstep01((tNorm - 0.64) / 0.36));
        }
        const inhaling = tNorm >= 0.26 && tNorm <= 0.62;
        cigEmberMat.color.setHex(inhaling ? 0xffd040 : 0xff5a14);
        cigEmberGlowMat.opacity = inhaling ? 1.0 : 0.68;
        const gs = inhaling ? 0.052 : 0.032;
        cigEmberGlow.scale.set(gs, gs, 1);
      } else if (action === 'drink') {
        // 5.6 SANİYELİK 2-ELLİ KAPAK AÇMA + UZUN YUDUM + KAPAK KAPATMA KOREOGRAFİSİ!
        applyFingerSetCurl(leftFingerBones, leftFingerRestQuats, 'bottle');

        _tmpQuatR.arm.copy(ghostBones.RightArm.quaternion);
        _tmpQuatR.fore.copy(ghostBones.RightForeArm.quaternion);
        _tmpQuatR.hand.copy(ghostBones.RightHand.quaternion);

        // --- SOL EL (Şişeyi al -> Dik tut -> Uzun yudumla -> Dik tut -> Geri koy -> Direksiyon) ---
        if (tNorm < 0.13) {
          slerpLeftPose(_tmpQuatL, ghostPoses.drinkGrab, smoothstep01(tNorm / 0.13));
        } else if (tNorm < 0.25) {
          slerpLeftPose(ghostPoses.drinkGrab, ghostPoses.drinkRaise, smoothstep01((tNorm - 0.13) / 0.12));
        } else if (tNorm < 0.45) {
          // Sağ el kapağı açarken şişeyi dimdik sabit tut!
          slerpLeftPose(ghostPoses.drinkRaise, ghostPoses.drinkRaise, 1);
        } else if (tNorm < 0.53) {
          // Açık şişeyi ağza kaldırıp yatır!
          slerpLeftPose(ghostPoses.drinkRaise, ghostPoses.drinkSip, smoothstep01((tNorm - 0.45) / 0.08));
        } else if (tNorm < 0.66) {
          // Uzun, doya doya yudumlama beklemesi (hafif nefes salınımıyla!)
          const holdWave = 0.90 + Math.sin(((tNorm - 0.53) / 0.13) * Math.PI * 2) * 0.10;
          slerpLeftPose(ghostPoses.drinkRaise, ghostPoses.drinkSip, holdWave);
        } else if (tNorm < 0.74) {
          // Şişeyi tekrar dik konuma indir
          slerpLeftPose(ghostPoses.drinkSip, ghostPoses.drinkRaise, smoothstep01((tNorm - 0.66) / 0.08));
        } else if (tNorm < 0.86) {
          // Sağ el kapağı geri takarken şişeyi dimdik sabit tut!
          slerpLeftPose(ghostPoses.drinkRaise, ghostPoses.drinkRaise, 1);
        } else if (tNorm < 0.93) {
          slerpLeftPose(ghostPoses.drinkRaise, ghostPoses.drinkGrab, smoothstep01((tNorm - 0.86) / 0.07));
        } else {
          slerpLeftPose(ghostPoses.drinkGrab, _tmpQuatL, smoothstep01((tNorm - 0.93) / 0.07));
        }

        // --- SAĞ EL + GERÇEK 3D ŞİŞE KAPAĞI (0mm Parmak Kıstırma + Çevirerek Açma + Parmakta Taşıma + Geri Kapatma!) ---
        if (tNorm >= 0.24 && tNorm < 0.47) {
          applyFingerSetCurl(rightFingerBones, rightFingerRestQuats, 'capPinch');
          if (tNorm < 0.30) {
            // Sağ el kapağın tam üstüne gelir, kapak hâlâ kapalı!
            slerpRightPose(_tmpQuatR, ghostPoses.rightCapGrab, smoothstep01((tNorm - 0.24) / 0.06));
            resetBottleCap();
          } else if (tNorm < 0.39) {
            // Sağ başparmak & işaret parmağı kapağı kavrayıp 2 tur çevirerek yukarı açar!
            const u = smoothstep01((tNorm - 0.30) / 0.09);
            const twistOsc = Math.sin(u * Math.PI * 2.0) * 0.5 + 0.5;
            slerpRightPose(ghostPoses.rightCapGrab, ghostPoses.rightCapTwist, twistOsc);
            if (bottleCapPivot) {
              bottleCapPivot.visible = true;
              bottleCapPivot.position.set(0, bottleCapRestPos.y + u * 0.22, 0);
              bottleCapPivot.rotation.set(0, u * Math.PI * 3.0, 0);
            }
          } else if (tNorm < 0.435) {
            // Kapak pat diye çıkar ve GERÇEKTEN sağ parmakların arasında yukarı-sağa taşınır!
            const u = smoothstep01((tNorm - 0.39) / 0.045);
            slerpRightPose(ghostPoses.rightCapTwist, ghostPoses.rightCapLift, u);
            snapCapToRightPinch(Math.PI * 3.0);
          } else {
            // Sağ el direksiyona geri döner; kapak kenara bırakıldı, şişe AÇIK!
            const u = smoothstep01((tNorm - 0.435) / 0.035);
            slerpRightPose(ghostPoses.rightCapLift, _tmpQuatR, u);
            if (bottleCapPivot) bottleCapPivot.visible = false;
          }
        } else if (tNorm >= 0.47 && tNorm < 0.74) {
          // Yudumlarken şişe kapağı AÇIK, sağ el direksiyonda!
          if (bottleCapPivot) bottleCapPivot.visible = false;
        } else if (tNorm >= 0.74 && tNorm < 0.87) {
          // Yudum bitince sağ el kapağı parmaklarında geri getirip şişenin üstüne çevirerek takar!
          applyFingerSetCurl(rightFingerBones, rightFingerRestQuats, 'capPinch');
          if (tNorm < 0.785) {
            const u = smoothstep01((tNorm - 0.74) / 0.045);
            slerpRightPose(ghostPoses.rightCapLift, ghostPoses.rightCapTwist, u);
            snapCapToRightPinch(Math.PI * 2.0);
          } else if (tNorm < 0.83) {
            const u = smoothstep01((tNorm - 0.785) / 0.045);
            slerpRightPose(ghostPoses.rightCapTwist, ghostPoses.rightCapGrab, u);
            if (bottleCapPivot) {
              bottleCapPivot.visible = true;
              bottleCapPivot.position.set(0, bottleCapRestPos.y + (1 - u) * 0.22, 0);
              bottleCapPivot.rotation.set(0, (1 - u) * Math.PI * 2.0, 0);
            }
          } else {
            const u = smoothstep01((tNorm - 0.83) / 0.04);
            slerpRightPose(ghostPoses.rightCapGrab, _tmpQuatR, u);
            resetBottleCap();
          }
        } else {
          resetBottleCap();
        }
      }
    }

    updateSmoke(dt);
  }

  function updateGhostRiderFlames(elapsed, turboActive) {
    const boost = turboActive ? 1.55 : 1.0;
    skullFlameShaderMat.uniforms.uTime.value = elapsed;
    skullFlameShaderMat.uniforms.uBoost.value = boost;
    exhaustFlameMat.uniforms.uTime.value = elapsed;
    exhaustFlameMat.uniforms.uBoost.value = turboActive ? 1.65 : 0.0;
    beamMat.uniforms.uTime.value = elapsed;

    if (skullGroup.visible) {
      for (const f of skullEmbers) {
        const cycle = (elapsed * f.speed + f.phase) % 1;
        const r = f.radius * (1 + cycle * 0.4);
        f.mesh.position.set(
          Math.cos(f.angle + elapsed * 2.1) * r,
          0.02 + cycle * f.maxH * boost,
          Math.sin(f.angle + elapsed * 2.1) * r + cycle * 0.14
        );
        const s = (1 - cycle * 0.8) * boost;
        f.mesh.scale.setScalar(s);
      }
      const flicker = Math.sin(elapsed * 26) * 0.35 + Math.cos(elapsed * 17) * 0.2;
      skullFireLight.intensity = (turboActive ? 4.2 : 2.8) + flicker;
    }
  }

  return {
    root: car,
    bodyGroup,
    setEnvMap,
    setSteeringAngle,
    updateWheels,
    updateCockpitInstruments,
    updateDashboardRadio,
    setRadioHover,
    radioInteractables,
    setCigaretteProgress,
    setHeadlightEmissive,
    setSeatBottleVisible,
    setFirstPersonMode,
    setDriverHeadYaw,
    updateDriverArms,
    cigGroup,
    bottleGroup,
    spawnSmokePuff,
    charmPivot,
    driverGroup,
    skullGroup,
    skullFireLight,
    updateGhostRiderFlames,
    headlights: [leftHeadlight, rightHeadlight],
    headlightBeams,
    roadFillLight,
    dashLight,
    turboFlames,
    turboLight,
  };
}
