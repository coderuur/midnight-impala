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
 * Gerçek 3D 1967 Chevrolet Impala (.glb)
 * + Tüm Direksiyon (Simit + Göbek/Kollar) & 4 Tekerlek (Dönme + Ön Direksiyon Açısı)
 * + TAM VÜCUT GERÇEK 3D GHOST RIDER (.fbx rigged — Hem FPS Kokpitte Hem Dış Kamerada!)
 *   - 2-Kemikli Analitik IK ile eller döner direksiyon simidini milimetrik kavrar!
 *   - Gerçek 3D sigara sol el işaret-yüzük parmağı arasında konumlanır ve 8 nefeste kısalıp biter!
 *   - White Horse Viski Şişesi sol avuçta tam kavrama animasyonlu!
 */
export function createImpala(onLoaded, onProgress) {
  const car = new THREE.Group();
  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  const MODEL_SCALE = 8.70;
  const MODEL_Y_OFFSET = 0.348;
  // Node.js ile DonutDrive_LP geometrisinden milimetrik ölçülmüş gerçek direksiyon eğimi (-26.6°)
  const STEER_TILT_X = -0.4640;
  const STEER_RADIUS = 0.174;
  const WHEEL_RADIUS = 0.3165;

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2eb, metalness: 0.94, roughness: 0.12 });
  const hatMat = new THREE.MeshLambertMaterial({ color: 0x120f11 });

  let glbSteeringPivot = null;
  let leftRimMarker = null;
  let leftWristMarker = null;
  let rightRimMarker = null;
  let rightWristMarker = null;

  // 4 Tekerlek pivotları (FL/FR hem döner hem direksiyonla sağa-sola çevrilir; RL/RR ileri döner)
  const wheelRig = {
    FL: null,
    FR: null,
    RL: null,
    RR: null,
  };
  let wheelSpinAngle = 0;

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
  const modelUrl = './models/chevrolet_impala_1967.glb?v=210';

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

        root.traverse((obj) => {
          if (obj.name === 'DonutDrive_LP') donutNode = obj;
          if (obj.name === 'BracketDrive_LP') bracketNode = obj;
          if (obj.isMesh && obj.name === 'Wheel_LP_wheel_M_0') wheelMesh = obj;
          if (obj.isMesh && obj.name === 'Bolt_LP_wheel_M_0') boltMesh = obj;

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

        // --- A) DİREKSİYON SİMİDİ + ORTA GÖBEK/KOLLAR (DonutDrive_LP + BracketDrive_LP) ---
        if (donutNode && donutNode.parent) {
          const box = new THREE.Box3().setFromObject(donutNode);
          const worldCenter = new THREE.Vector3();
          box.getCenter(worldCenter);

          const pivot = new THREE.Group();
          bodyGroup.add(pivot);
          pivot.position.copy(bodyGroup.worldToLocal(worldCenter.clone()));
          pivot.rotation.x = STEER_TILT_X;
          bodyGroup.updateMatrixWorld(true);

          // Hem dış simidi hem de orta göbek/korna kollarını aynı pivota bağla!
          pivot.attach(donutNode);
          if (bracketNode && bracketNode.parent) {
            pivot.attach(bracketNode);
          }

          // Direksiyon simidi üzerindeki 9:30 ve 2:30 el/bilek hedef işaretçileri (direksiyonla birlikte döner!)
          const gripAng = 0.18;
          const gx = Math.cos(gripAng) * STEER_RADIUS;
          const gy = Math.sin(gripAng) * STEER_RADIUS;

          leftRimMarker = new THREE.Object3D();
          leftRimMarker.position.set(-gx, gy, 0);
          pivot.add(leftRimMarker);

          leftWristMarker = new THREE.Object3D();
          leftWristMarker.position.set(-(gx + 0.042), gy - 0.022, 0.085);
          pivot.add(leftWristMarker);

          rightRimMarker = new THREE.Object3D();
          rightRimMarker.position.set(gx, gy, 0);
          pivot.add(rightRimMarker);

          rightWristMarker = new THREE.Object3D();
          rightWristMarker.position.set(gx + 0.042, gy - 0.022, 0.085);
          pivot.add(rightWristMarker);

          glbSteeringPivot = pivot;
        }

        // --- B) 4 TEKERLEK VE BİJONLARI AYRI PİVOTLARA BÖL (FL, FR, RL, RR) ---
        const dynamicWheelNodes = new Set();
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

              // Orijinal mesh'in dünya matrisini koruyarak spinPivot'a bağla
              wheelMesh.parent.add(part.mesh);
              part.mesh.updateMatrixWorld(true);
              spinPivot.attach(part.mesh);
              dynamicWheelNodes.add(part.mesh);

              if (splitBolts && splitBolts[key]) {
                const boltPart = splitBolts[key];
                boltMesh.parent.add(boltPart.mesh);
                boltPart.mesh.updateMatrixWorld(true);
                spinPivot.attach(boltPart.mesh);
                dynamicWheelNodes.add(boltPart.mesh);
              }

              dynamicWheelNodes.add(steerPivot);
              dynamicWheelNodes.add(spinPivot);
              wheelRig[key] = { steerPivot, spinPivot };
            }

            wheelMesh.visible = false;
            if (boltMesh) boltMesh.visible = false;
          }
        }

        // Statik gövde parçalarının matrislerini dondur (yüksek FPS), hareketli direksiyon ve tekerlekleri serbest bırak!
        root.traverse((obj) => {
          const isSteerPart =
            obj === donutNode ||
            obj === bracketNode ||
            (donutNode && donutNode.children.includes(obj)) ||
            (bracketNode && bracketNode.children.includes(obj));
          if (!isSteerPart && !dynamicWheelNodes.has(obj)) {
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
  // 2. ARKA STOP IŞIĞI, EGZOZ TURBO ALEVLERİ, KOKPİT IŞIĞI & DİKİZ AYNASI HAÇI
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

  // Kokpit içi sıcak/yeşil loş ışık — direksiyon, eller, sigara ve şişe FPS'de net seçilsin!
  const dashLight = new THREE.PointLight(0xcbeed8, 1.85, 2.6);
  dashLight.position.set(-0.34, 1.05, -0.18);
  bodyGroup.add(dashLight);

  const charmPivot = new THREE.Group();
  charmPivot.position.set(0, 1.155, -0.392);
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
  // 3. GERÇEK 3D SİGARA (İŞARET-YÜZÜK PARMAĞI ARASI + 8 NEFESTE KISALMA) & WHITE HORSE VİSKİ
  // =========================================================================
  const cigFilterTex = texLoader.load('./models/cig/filter.jpg');
  cigFilterTex.colorSpace = THREE.SRGBColorSpace;
  const cigTobaccoTex = texLoader.load('./models/cig/tobacco.jpg');
  cigTobaccoTex.colorSpace = THREE.SRGBColorSpace;
  const emberGlowTex = createEmberGlowTexture();

  // LeftHand lokal ölçeği (1.90 * 0.393701) -> 1/scale ile tam gerçek metre boyutu!
  const HAND_INV_SCALE = 1 / (1.90 * 0.393701);

  // --- SOL EL İŞARET & YÜZÜK PARMAĞI ARASINDA 3D SİGARA ---
  // LeftHand lokali: Index2=[0.179,-0.075,-0.007], Ring2=[0.183,+0.016,-0.012], +Z = elin üstü (FPS kameraya doğru YUKARI!)
  const cigGroup = new THREE.Group();
  // İşaret ile yüzük parmağının tam arasına sıkıştırılmış konum:
  cigGroup.position.set(0.168, -0.028, 0.006);
  // Sigara ekseni (lokal +X) elin üstüne (+Z) ve hafifçe dışa-öne doğru uzanır -> FPS'de 100% net görünür!
  cigGroup.rotation.set(0.18, -1.28, -0.12);
  cigGroup.scale.setScalar(HAND_INV_SCALE);

  const CIG_RADIUS = 0.0062;
  const CIG_FILTER_LEN = 0.030;
  const CIG_PAPER_MAX_LEN = 0.078;

  // 1) Dokulu mantar filtre (x: -0.022 .. +0.008 -> tam parmak arasında sıkıştırılan kısım)
  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS, CIG_RADIUS, CIG_FILTER_LEN, 14),
    new THREE.MeshStandardMaterial({ map: cigFilterTex, color: 0xe6a154, roughness: 0.72, metalness: 0.04 })
  );
  cigFilter.rotation.z = Math.PI / 2;
  cigFilter.position.x = -0.007;
  cigGroup.add(cigFilter);

  // 2) İnce altın filtre şeridi (x = +0.008)
  const cigGoldBand = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS * 1.02, CIG_RADIUS * 1.02, 0.0025, 14),
    new THREE.MeshStandardMaterial({ color: 0xd9b252, metalness: 0.8, roughness: 0.25 })
  );
  cigGoldBand.rotation.z = Math.PI / 2;
  cigGoldBand.position.x = 0.0085;
  cigGroup.add(cigGoldBand);

  // 3) Beyaz sigara kağıdı (pivot x = +0.010 noktasında, scale.x ile 8 nefes boyunca kısalır!)
  const cigPaperPivot = new THREE.Group();
  cigPaperPivot.position.x = 0.010;
  cigGroup.add(cigPaperPivot);

  const cigPaperGeo = new THREE.CylinderGeometry(CIG_RADIUS, CIG_RADIUS, CIG_PAPER_MAX_LEN, 14);
  cigPaperGeo.rotateZ(-Math.PI / 2);
  cigPaperGeo.translate(CIG_PAPER_MAX_LEN / 2, 0, 0); // 0..CIG_PAPER_MAX_LEN arası!
  const cigPaper = new THREE.Mesh(
    cigPaperGeo,
    new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.85, metalness: 0.02 })
  );
  cigPaperPivot.add(cigPaper);

  // 4) Yanan uç grubu (kül + kömürleşmiş tütün + parlak kor + kor halosu) -> her nefeste kağıt ucuna kayar!
  const cigTipGroup = new THREE.Group();
  cigTipGroup.position.x = 0.010 + CIG_PAPER_MAX_LEN;
  cigGroup.add(cigTipGroup);

  const cigCharBand = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS * 0.99, CIG_RADIUS * 1.01, 0.0035, 12),
    new THREE.MeshLambertMaterial({ color: 0x1a1412 })
  );
  cigCharBand.rotation.z = Math.PI / 2;
  cigCharBand.position.x = 0.0015;
  cigTipGroup.add(cigCharBand);

  const cigAsh = new THREE.Mesh(
    new THREE.CylinderGeometry(CIG_RADIUS * 0.86, CIG_RADIUS * 0.98, 0.009, 12),
    new THREE.MeshStandardMaterial({ map: cigTobaccoTex, color: 0x626268, roughness: 0.95 })
  );
  cigAsh.rotation.z = Math.PI / 2;
  cigAsh.position.x = 0.0075;
  cigTipGroup.add(cigAsh);

  const cigEmberMat = new THREE.MeshBasicMaterial({ color: 0xff5a14 });
  const cigEmber = new THREE.Mesh(new THREE.SphereGeometry(CIG_RADIUS * 1.12, 10, 10), cigEmberMat);
  cigEmber.scale.set(1.15, 0.92, 0.92);
  cigEmber.position.x = 0.0125;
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
  cigEmberGlow.scale.set(0.036, 0.036, 1);
  cigEmberGlow.position.x = 0.0135;
  cigTipGroup.add(cigEmberGlow);

  let currentCigPuffs = 8;

  /**
   * 8 nefeslik sigara kısalma mekaniği:
   * - puffsLeft: 8 -> 1 arası kağıt boyu 1/8 oranında kısalır, kül ve kor ucu filtreye yaklaşır.
   * - puffsLeft <= 0: sigara biter ve gizlenir.
   */
  function setCigaretteProgress(puffsLeft, maxPuffs = 8) {
    currentCigPuffs = Math.max(0, puffsLeft);
    if (currentCigPuffs <= 0) {
      cigGroup.visible = false;
      return;
    }
    const frac = THREE.MathUtils.clamp(currentCigPuffs / maxPuffs, 0.10, 1.0);
    cigPaperPivot.scale.x = frac;
    cigTipGroup.position.x = 0.010 + CIG_PAPER_MAX_LEN * frac;
    cigGroup.visible = !bottleGroup.visible;
  }

  // --- GERÇEK GHOST RIDER SOL AVUÇ İÇİNE TAKILACAK WHITE HORSE VİSKİ ŞİŞESİ ---
  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(0.115, -0.042, -0.048);
  bottleGroup.rotation.set(Math.PI / 2, 0, 0);
  bottleGroup.scale.setScalar(HAND_INV_SCALE);
  bottleGroup.visible = false;

  // Yan koltukta duran White Horse şişesi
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

        const handModel = sceneObj.clone();
        handModel.scale.set(0.064, 0.075, 0.064);
        handModel.position.set(0, 0.015, 0);
        bottleGroup.add(handModel);

        const seatModel = sceneObj.clone();
        seatModel.scale.set(0.085, 0.092, 0.085);
        seatModel.position.set(0, 0.092, 0);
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

  // --- ÖN GÖĞÜS ÜSTÜNDE DOKULU 3D SİGARA PAKETİ ---
  (function buildTexturedCigarettePack() {
    const packGroup = new THREE.Group();
    packGroup.position.set(-0.04, 0.972, -0.56);
    packGroup.rotation.set(0, -0.42, 0);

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
      new THREE.BoxGeometry(0.062, 0.072, 0.026),
      [caseMat, caseMat, innerMat, caseMat, stickerMat, caseMat]
    );
    boxBody.position.y = 0.036;
    packGroup.add(boxBody);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.063, 0.024, 0.027), caseMat);
    lid.position.set(0, 0.082, 0.012);
    lid.rotation.x = -0.78;
    packGroup.add(lid);

    for (let i = 0; i < 4; i++) {
      const cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.035, 8), filtMat);
      cMesh.position.set(-0.018 + i * 0.012, 0.076 + (i === 1 ? 0.012 : 0), -0.002);
      packGroup.add(cMesh);
    }

    const spareCig = new THREE.Group();
    spareCig.position.set(0.056, 0.006, 0.018);
    spareCig.rotation.y = 0.55;
    const scF = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.026, 8), filtMat);
    scF.rotation.z = Math.PI / 2;
    spareCig.add(scF);
    const scP = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.062, 8), innerMat);
    scP.rotation.z = Math.PI / 2;
    scP.position.x = 0.044;
    spareCig.add(scP);
    const scT = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.004, 8), tobMat);
    scT.rotation.z = Math.PI / 2;
    scT.position.x = 0.076;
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
  // 4. TAM VÜCUT GERÇEK 3D GHOST RIDER + 2-KEMİKLİ ANALİTİK DİREKSİYON IK
  // =========================================================================
  const driverGroup = new THREE.Group();
  // z = -0.02: Koltukta tam oturur ve her iki kol tam direksiyon kilidinde (0.000m hata!) simide uzanır!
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
    const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.44), skullFlameShaderMat);
    fPlane.position.set(0, 0.12, 0.0);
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

  // Siyah Kovboy Şapkası
  const cowboyHat = new THREE.Group();
  cowboyHat.position.set(0, 0.095, -0.01);
  cowboyHat.rotation.x = 0.06;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.016, 18), hatMat);
  brim.scale.set(0.95, 1, 1.15);
  cowboyHat.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.116, 0.118, 14), hatMat);
  crown.position.y = 0.060;
  cowboyHat.add(crown);

  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.114, 0.117, 0.022, 14),
    new THREE.MeshLambertMaterial({ color: 0x7a1f16 })
  );
  hatBand.position.y = 0.018;
  cowboyHat.add(hatBand);
  skullGroup.add(cowboyHat);

  // Kemik & Poz Referansları
  let ghostBones = null;
  let ghostPoses = null;
  let leftFingerBones = [];
  let leftFingerRestQuats = [];
  let rightFingerBones = [];
  let rightFingerRestQuats = [];

  // Sıfır-Allocation 2-Kemikli IK & Bilek Hizalama Yardımcıları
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
  const _xCur = new THREE.Vector3();
  const _zCur = new THREE.Vector3();
  const _zDes = new THREE.Vector3();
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

  function orientHandToRim(handBone, knuckleBone, rimPointWorld, backOfHandWorldDir, zSign) {
    handBone.getWorldPosition(_pA);
    _tgtDir.subVectors(rimPointWorld, _pA);
    aimBoneWorld(handBone, knuckleBone, _tgtDir);

    const m = handBone.matrixWorld;
    _xCur.setFromMatrixColumn(m, 0).normalize();
    _zCur.setFromMatrixColumn(m, 2).multiplyScalar(zSign).normalize();
    _zDes.copy(backOfHandWorldDir).addScaledVector(_xCur, -backOfHandWorldDir.dot(_xCur));
    if (_zDes.lengthSq() > 1e-5) {
      _zDes.normalize();
      _qDeltaW.setFromUnitVectors(_zCur, _zDes);
      handBone.parent.getWorldQuaternion(_qParentW);
      _qLocal.copy(_qParentW).invert().multiply(_qDeltaW).multiply(_qParentW);
      handBone.quaternion.premultiply(_qLocal);
      handBone.updateMatrixWorld(true);
    }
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

        // Bozuk FBX boneInverses matrisini gerçek geometriyle %100 eşitle!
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

        // 1. OTURMA POZU (Bacaklar pedallara, koltukta tam oturur)
        rotateBoneWorld(driverGroup, bones.LeftUpLeg, new THREE.Vector3(1, 0, 0), 1.45);
        rotateBoneWorld(driverGroup, bones.RightUpLeg, new THREE.Vector3(1, 0, 0), 1.45);
        rotateBoneWorld(driverGroup, bones.LeftLeg, new THREE.Vector3(1, 0, 0), -1.55);
        rotateBoneWorld(driverGroup, bones.RightLeg, new THREE.Vector3(1, 0, 0), -1.55);

        // 2. Temel kol başlangıç pozu (sonra her karede direksiyon simidi IK ile kilitlenecek)
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(0, 0, 1), -0.72);
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(0, 1, 0), -1.28);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.18);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.15);

        rotateBoneWorld(driverGroup, bones.RightArm, new THREE.Vector3(0, 0, 1), 0.72);
        rotateBoneWorld(driverGroup, bones.RightArm, new THREE.Vector3(0, 1, 0), 1.28);
        rotateBoneWorld(driverGroup, bones.RightForeArm, new THREE.Vector3(0, 1, 0), 0.18);
        rotateBoneWorld(driverGroup, bones.RightForeArm, new THREE.Vector3(1, 0, 0), 0.15);

        // Sol & Sağ parmak kemiklerini kaydet
        const leftFingerNames = [
          'LeftHandIndex1', 'LeftHandIndex2', 'LeftHandMiddle1', 'LeftHandMiddle2',
          'LeftHandRing1', 'LeftHandRing2', 'LeftHandPinky1', 'LeftHandPinky2',
          'LeftHandThumb1', 'LeftHandThumb2',
        ];
        leftFingerBones = leftFingerNames.map((n) => bones[n]).filter(Boolean);
        leftFingerRestQuats = leftFingerBones.map((b) => b.quaternion.clone());

        const rightFingerNames = [
          'RightHandIndex1', 'RightHandIndex2', 'RightHandMiddle1', 'RightHandMiddle2',
          'RightHandRing1', 'RightHandRing2', 'RightHandPinky1', 'RightHandPinky2',
          'RightHandThumb1', 'RightHandThumb2',
        ];
        rightFingerBones = rightFingerNames.map((n) => bones[n]).filter(Boolean);
        rightFingerRestQuats = rightFingerBones.map((b) => b.quaternion.clone());

        // Sağ el parmaklarını direksiyon simidini kavrayacak şekilde kıvır
        const qR = new THREE.Quaternion();
        const eR = new THREE.Euler();
        for (let i = 0; i < rightFingerBones.length; i++) {
          const b = rightFingerBones[i];
          const curl = b.name.includes('Thumb') ? 0.35 : 0.78;
          eR.set(0, 0, curl);
          qR.setFromEuler(eR);
          b.quaternion.copy(rightFingerRestQuats[i]).multiply(qR);
        }

        // Sigara & White Horse Viski Şişesini DOĞRUDAN GERÇEK Ghost Rider LeftHand kemiğine bağla!
        if (bones.LeftHand) {
          bones.LeftHand.add(cigGroup);
          bones.LeftHand.add(bottleGroup);
        }

        // Kafa aksesuarını (kovboy şapkası + GPU alev) gerçek Head kemiğine hizala!
        if (bones.Head) {
          driverGroup.updateMatrixWorld(true);
          const headW = new THREE.Vector3();
          bones.Head.getWorldPosition(headW);
          skullGroup.position.copy(driverGroup.worldToLocal(headW));
        }

        // --- SOL KOL SİGARA & VİSKİ ANİMASYON POZLARI ---
        const snapLeft = () => ({
          arm: bones.LeftArm.quaternion.clone(),
          fore: bones.LeftForeArm.quaternion.clone(),
          hand: bones.LeftHand.quaternion.clone(),
        });
        const applyLeft = (p) => {
          bones.LeftArm.quaternion.copy(p.arm);
          bones.LeftForeArm.quaternion.copy(p.fore);
          bones.LeftHand.quaternion.copy(p.hand);
        };

        const basePose = snapLeft();

        // SMOKE POSE: El ağza yükselir, filtre ağıza bakar, kor ucu kameranın sol-önünde parlar!
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(1, 0, 0), 0.22);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -1.12);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.58);
        rotateBoneWorld(driverGroup, bones.LeftHand, new THREE.Vector3(0, 0, 1), -0.42);
        rotateBoneWorld(driverGroup, bones.LeftHand, new THREE.Vector3(1, 0, 0), 0.25);
        const smokePose = snapLeft();

        // DRINK GRAB POSE: Koltuğa uzanıp şişeyi alma
        applyLeft(basePose);
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(1, 0, 0), -0.45);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.55);
        const drinkGrabPose = snapLeft();

        // DRINK RAISE POSE: Şişeyi dik kaldırma
        applyLeft(basePose);
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(1, 0, 0), 0.14);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.72);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.36);
        const drinkRaisePose = snapLeft();

        // DRINK SIP POSE: Şişeyi ağza yaklaştırıp yudumlama
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.45);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.30);
        rotateBoneWorld(driverGroup, bones.LeftHand, new THREE.Vector3(1, 0, 0), -0.85);
        const drinkSipPose = snapLeft();

        applyLeft(basePose);

        ghostBones = bones;
        ghostPoses = {
          smoke: smokePose,
          drinkGrab: drinkGrabPose,
          drinkRaise: drinkRaisePose,
          drinkSip: drinkSipPose,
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
  // DİREKSİYON, 4 TEKERLEK, FPS KAFA GİZLEME & GERÇEK IK EL ANİMASYONU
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

  /**
   * 4 Tekerleği araç hızına göre fiziksel olarak döndürür (v / r)
   * ve 2 ön tekerleği (FL, FR) direksiyon açısına göre sağa/sola çevirir!
   */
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
    if (wheelRig.RL) {
      wheelRig.RL.spinPivot.rotation.x = wheelSpinAngle;
    }
    if (wheelRig.RR) {
      wheelRig.RR.spinPivot.rotation.x = wheelSpinAngle;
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

  function applyLeftFingerGrip(mode) {
    // mode: 'wheelCig' | 'wheelBare' | 'smoke' | 'bottle'
    for (let i = 0; i < leftFingerBones.length; i++) {
      const b = leftFingerBones[i];
      b.quaternion.copy(leftFingerRestQuats[i]);
      const name = b.name;
      let curl = 0.72;
      if (mode === 'wheelCig') {
        // Direksiyonu kavrarken işaret & yüzük parmakları sigarayı arasında sıkıca tutar!
        if (name.includes('Index') || name.includes('Ring')) curl = 0.34;
        else if (name.includes('Middle')) curl = 0.62;
        else if (name.includes('Thumb')) curl = 0.40;
        else curl = 0.82;
      } else if (mode === 'wheelBare') {
        curl = name.includes('Thumb') ? 0.38 : 0.78;
      } else if (mode === 'smoke') {
        // Nefes çekerken işaret & yüzük düzleşir, sigarayı netçe ağza uzatır!
        if (name.includes('Index') || name.includes('Ring')) curl = 0.12;
        else if (name.includes('Middle')) curl = 0.42;
        else if (name.includes('Thumb')) curl = 0.25;
        else curl = 0.95;
      } else if (mode === 'bottle') {
        curl = name.includes('Thumb') ? 0.55 : 0.84;
      }
      tmpEuler.set(0, 0, -curl);
      tmpFingerQ.setFromEuler(tmpEuler);
      b.quaternion.multiply(tmpFingerQ);
    }
  }

  let idleSmokeAccum = 0;

  /**
   * Gerçek Ghost Rider kollarını 2-Kemikli IK ile döner direksiyon simidine kilitler
   * ve Sigara (F) / Viski (G) aksiyonlarında sol kolu pürüzsüzce animasyonlar!
   */
  function updateDriverArms(dt, steerAngle, action, tNorm) {
    if (!ghostBones || !ghostPoses || !glbSteeringPivot) return;

    bodyGroup.updateMatrixWorld(true);

    // Dirsek pole vektörlerini ve el-üstü yönlerini araç dünya koordinatına dönüştür
    _lPoleW.set(-0.92, 0.52, -0.06).applyMatrix4(bodyGroup.matrixWorld);
    _rPoleW.set(0.20, 0.52, -0.06).applyMatrix4(bodyGroup.matrixWorld);
    _lBackW.set(-0.48, 0.82, 0.30).transformDirection(bodyGroup.matrixWorld);
    _rBackW.set(0.48, 0.82, 0.30).transformDirection(bodyGroup.matrixWorld);

    // 1) SAĞ KOL: Her zaman direksiyon simidini (2:30) gerçek IK ile sıkıca kavrar!
    rightWristMarker.getWorldPosition(_rWriW);
    rightRimMarker.getWorldPosition(_rRimW);
    solveTwoBoneIK(ghostBones.RightArm, ghostBones.RightForeArm, ghostBones.RightHand, _rWriW, _rPoleW);
    orientHandToRim(ghostBones.RightHand, ghostBones.RightHandMiddle1, _rRimW, _rBackW, -1);

    // 2) SOL KOL: Önce güncel direksiyon açısı için anlık direksiyon kavrama pozunu IK ile çöz!
    leftWristMarker.getWorldPosition(_lWriW);
    leftRimMarker.getWorldPosition(_lRimW);
    solveTwoBoneIK(ghostBones.LeftArm, ghostBones.LeftForeArm, ghostBones.LeftHand, _lWriW, _lPoleW);
    orientHandToRim(ghostBones.LeftHand, ghostBones.LeftHandMiddle1, _lRimW, _lBackW, 1);

    if (action === 'idle') {
      applyLeftFingerGrip(currentCigPuffs > 0 ? 'wheelCig' : 'wheelBare');
      cigEmberMat.color.setHex(0xff5a14);
      cigEmberGlowMat.opacity = 0.65;
      cigEmberGlow.scale.set(0.034, 0.034, 1);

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
      // Anlık direksiyon tutuş quaternion'unu kaydet -> direksiyondan kalkıp tekrar DÖNER direksiyona tam otursun!
      _tmpQuatL.arm.copy(ghostBones.LeftArm.quaternion);
      _tmpQuatL.fore.copy(ghostBones.LeftForeArm.quaternion);
      _tmpQuatL.hand.copy(ghostBones.LeftHand.quaternion);

      if (action === 'smoke') {
        applyLeftFingerGrip('smoke');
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
        const gs = inhaling ? 0.056 : 0.035;
        cigEmberGlow.scale.set(gs, gs, 1);
      } else if (action === 'drink') {
        applyLeftFingerGrip('bottle');
        if (tNorm < 0.16) {
          slerpLeftPose(_tmpQuatL, ghostPoses.drinkGrab, smoothstep01(tNorm / 0.16));
        } else if (tNorm < 0.38) {
          slerpLeftPose(ghostPoses.drinkGrab, ghostPoses.drinkRaise, smoothstep01((tNorm - 0.16) / 0.22));
        } else if (tNorm < 0.72) {
          const sipArc = Math.sin(((tNorm - 0.38) / 0.34) * Math.PI);
          slerpLeftPose(ghostPoses.drinkRaise, ghostPoses.drinkSip, sipArc);
        } else if (tNorm < 0.88) {
          slerpLeftPose(ghostPoses.drinkRaise, ghostPoses.drinkGrab, smoothstep01((tNorm - 0.72) / 0.16));
        } else {
          slerpLeftPose(ghostPoses.drinkGrab, _tmpQuatL, smoothstep01((tNorm - 0.88) / 0.12));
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
