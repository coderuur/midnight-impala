import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createFlameShaderMaterial, createVolumetricBeamMaterial } from './shaders.js';

/**
 * Yumuşak duman dokusu (sol elde sigara dumanı için)
 */
function createSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(215, 220, 228, 0.72)');
  g.addColorStop(0.5, 'rgba(170, 178, 190, 0.28)');
  g.addColorStop(1, 'rgba(120, 125, 135, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * Gerçek 3D 1967 Chevrolet Impala (.glb) + Ghost Rider Sürücü (GPU Flame Shader)
 * + Gerçek Direksiyon Üzerinde Sol & Sağ İskelet Eller (Sigara & Viski Şişesi)
 * + Gölgeli Farlar, Fresnel Volumetrik Hüzmeler, Egzoz Turbo Alevleri
 */
export function createImpala(onLoaded, onProgress) {
  const car = new THREE.Group();
  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  // Gerçek GLB Model Ölçüleri (rotation.y = PI, scale = 8.70, yOffset = +0.348):
  // - Direksiyon (DonutDrive_LP): x = -0.357, y = 0.844, z = -0.322, r ≈ 0.21
  // - Dikiz Aynası (BviewMirror_LP): x = 0, y = 1.183, z = -0.391
  // - Sürücü Gözü (Kokpit): x = -0.36, y = 1.08, z = 0.14
  // - Farlar (LampBulb_LP): x = ±0.71, y = 0.56, z = -2.20
  // - Stoplar (BackChromelamp_LP): x = ±0.76, y = 0.70, z = +2.68
  // - Egzoz (Exhaust_LP): x = -0.71, y = 0.41, z = +2.54
  const MODEL_SCALE = 8.70;
  const MODEL_Y_OFFSET = 0.348;

  const STEER_CENTER = new THREE.Vector3(-0.357, 0.844, -0.322);
  const STEER_TILT_X = -0.36;

  // Ortak malzemeler
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2eb, metalness: 0.96, roughness: 0.10 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe6d8be, roughness: 0.54, metalness: 0.08 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x110e10, roughness: 0.88, metalness: 0.08 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x141215, roughness: 0.60, metalness: 0.26 });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6418 });

  // Dinamik referanslar (GLB yüklenince bağlanır)
  let glbSteeringPivot = null;
  let glbLampMaterials = [];
  let glbWiperNodes = [];

  // =========================================================================
  // 1. GERÇEK 1967 CHEVROLET IMPALA GLB MODELİNİ YÜKLE
  // =========================================================================
  const modelHolder = new THREE.Group();
  bodyGroup.add(modelHolder);

  const loader = new GLTFLoader();
  const modelUrl = './models/chevrolet_impala_1967.glb?v=141';

  function loadModel(attempt = 1) {
    loader.load(
      modelUrl,
      (gltf) => {
        const root = gltf.scene;
        root.scale.setScalar(MODEL_SCALE);
        root.rotation.y = Math.PI;
        root.position.set(0, MODEL_Y_OFFSET, 0);

        let donutNode = null;

        root.traverse((obj) => {
          if (obj.name === 'DonutDrive_LP') donutNode = obj;
          if (obj.name === 'Wcleaner_LP') glbWiperNodes.push(obj);

          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;

            const mat = obj.material;
            if (!mat) return;

            if (mat.name === 'Window_M' || obj.name.includes('Glass')) {
              mat.transparent = true;
              mat.opacity = 0.24;
              mat.depthWrite = false;
              mat.roughness = 0.08;
              mat.metalness = 0.15;
              obj.castShadow = false;
            }

            if (mat.name === 'UpCar_M1') {
              mat.metalness = Math.max(mat.metalness ?? 0.5, 0.72);
              mat.roughness = Math.min(mat.roughness ?? 0.4, 0.24);
            }

            if (mat.name === 'Chrome_M' || mat.name === 'FrontChromes_M') {
              mat.metalness = 0.92;
              mat.roughness = 0.16;
            }

            if (obj.name.includes('LampBulb')) {
              const bulbMat = mat.clone();
              bulbMat.emissive = new THREE.Color(0xffe6b8);
              bulbMat.emissiveIntensity = 3.2;
              obj.material = bulbMat;
              glbLampMaterials.push(bulbMat);
            }
          }
        });

        modelHolder.add(root);
        root.updateMatrixWorld(true);

        if (donutNode && donutNode.parent) {
          const box = new THREE.Box3().setFromObject(donutNode);
          const worldCenter = new THREE.Vector3();
          box.getCenter(worldCenter);

          const pivot = new THREE.Group();
          bodyGroup.attach(pivot);
          pivot.position.copy(bodyGroup.worldToLocal(worldCenter.clone()));
          pivot.rotation.x = STEER_TILT_X;
          bodyGroup.updateMatrixWorld(true);
          pivot.attach(donutNode);
          glbSteeringPivot = pivot;
        }

        if (onLoaded) onLoaded();
      },
      (xhr) => {
        if (onProgress && xhr.total > 0) {
          onProgress(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
        }
      },
      (err) => {
        console.error('Impala GLB yüklenemedi (deneme ' + attempt + '):', err);
        if (attempt < 3) {
          setTimeout(() => loadModel(attempt + 1), 800);
        } else if (onLoaded) {
          onLoaded(err);
        }
      }
    );
  }
  loadModel();

  // =========================================================================
  // 2. ARKA STOPLAR, EGZOZ TURBO ALEVLERİ & KOKPİT IŞIKLARI
  // =========================================================================
  // Arka stop kırmızı ışık parıltıları (GLB BackChromelamp_LP hizası: z = +2.68)
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff1c1c });
  [-0.76, -0.58, -0.40, 0.40, 0.58, 0.76].forEach((tx) => {
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), taillightMat);
    tail.position.set(tx, 0.70, 2.66);
    bodyGroup.add(tail);
  });

  const tailGlow = new THREE.PointLight(0xff1a1a, 2.2, 7.5);
  tailGlow.position.set(0, 0.70, 2.95);
  bodyGroup.add(tailGlow);

  // Hellfire Turbo Egzoz Alevleri (GLSL Procedural Flame Shader — gerçek Exhaust_LP konumunda!)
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

  const turboLight = new THREE.PointLight(0xff6818, 0, 15);
  turboLight.position.set(0, 0.48, 3.25);
  bodyGroup.add(turboLight);

  // Kokpit içi loş gösterge ışığı (Gerçek Desktop_LP & Cloks_LP'yi gece aydınlatır!)
  const dashLight = new THREE.PointLight(0x55d87e, 0.95, 1.75);
  dashLight.position.set(-0.30, 0.88, -0.42);
  bodyGroup.add(dashLight);

  const cabinFireGlow = new THREE.PointLight(0xff5514, 0.85, 2.4);
  cabinFireGlow.position.set(-0.36, 1.18, 0.12);
  bodyGroup.add(cabinFireGlow);

  // Gerçek Dikiz Aynası (BviewMirror_LP: 0, 1.183, -0.391) altına sallanan krom zincir haç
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
  // 3. İSKELET ELLER (GERÇEK IMPALA DİREKSİYONUNA HİZALI — SOL ELDE SİGARA & VİSKİ)
  // =========================================================================
  const handsMount = new THREE.Group();
  handsMount.position.copy(STEER_CENTER);
  handsMount.rotation.x = STEER_TILT_X;
  bodyGroup.add(handsMount);

  function createSkeletonHandMesh(side) {
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.024), boneMat);
    hand.add(palm);

    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0048, 0.048, 6), boneMat);
      finger.position.set(-0.018 + i * 0.012, 0.027, -0.015);
      finger.rotation.x = Math.PI / 2.2;
      hand.add(finger);
    }

    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0048, 0.034, 6), boneMat);
    thumb.position.set(-side * 0.030, 0.01, -0.006);
    thumb.rotation.z = side * 0.7;
    hand.add(thumb);

    // Ön kol kemikleri
    const bone1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0085, 0.25, 6), boneMat);
    bone1.position.set(side * 0.011, -0.10, 0.11);
    bone1.rotation.x = Math.PI / 2.6;
    hand.add(bone1);

    const bone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0075, 0.25, 6), boneMat);
    bone2.position.set(-side * 0.011, -0.10, 0.11);
    bone2.rotation.x = Math.PI / 2.6;
    hand.add(bone2);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.15, 10), jacketMat);
    cuff.position.set(0, -0.16, 0.20);
    cuff.rotation.x = Math.PI / 2.6;
    hand.add(cuff);

    return hand;
  }

  // Sağ el gerçek direksiyonun sağında (2 yönü) sabit dönüyor
  const rightHand = createSkeletonHandMesh(1);
  rightHand.position.set(0.185, 0.070, 0.02);
  rightHand.rotation.z = 0.45;
  handsMount.add(rightHand);

  // Sol el bağımsız rig (normalde 10 yönünde direksiyonda; F: sigara, G: viski!)
  const leftHandRig = new THREE.Group();
  bodyGroup.add(leftHandRig);

  const leftHand = createSkeletonHandMesh(-1);
  leftHandRig.add(leftHand);

  // --- SOL ELDEKİ YANAN SİGARA ---
  const cigGroup = new THREE.Group();
  cigGroup.position.set(0.018, 0.040, -0.030);
  cigGroup.rotation.set(0.45, 0.2, -0.35);

  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.024, 8),
    new THREE.MeshStandardMaterial({ color: 0xc98944, roughness: 0.85 })
  );
  cigFilter.rotation.z = Math.PI / 2;
  cigGroup.add(cigFilter);

  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.056, 8),
    new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.9 })
  );
  cigPaper.rotation.z = Math.PI / 2;
  cigPaper.position.x = 0.040;
  cigGroup.add(cigPaper);

  const cigEmberMat = new THREE.MeshBasicMaterial({ color: 0xff5212 });
  const cigEmber = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 8, 8), cigEmberMat);
  cigEmber.position.x = 0.070;
  cigGroup.add(cigEmber);

  const cigLight = new THREE.PointLight(0xff4c12, 0.4, 0.5);
  cigLight.position.set(0.072, 0, 0);
  cigGroup.add(cigLight);
  leftHand.add(cigGroup);

  // --- SOL ELDEKİ VİSKİ ŞİŞESİ ---
  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(0.015, 0.035, -0.02);
  bottleGroup.rotation.set(0.25, 0, 0.15);
  bottleGroup.visible = false;

  const amberGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8a3d0c,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.84,
  });

  const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.155, 14), amberGlassMat);
  bottleBody.position.y = -0.01;
  bottleGroup.add(bottleBody);

  const bottleShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.036, 0.048, 14), amberGlassMat);
  bottleShoulder.position.y = 0.092;
  bottleGroup.add(bottleShoulder);

  const bottleNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.062, 12), amberGlassMat);
  bottleNeck.position.y = 0.146;
  bottleGroup.add(bottleNeck);

  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0385, 0.039, 0.072, 14, 1, true, -1.1, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xdccaa5, roughness: 0.85 })
  );
  label.position.y = -0.005;
  bottleGroup.add(label);
  leftHand.add(bottleGroup);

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
      p.sprite.position.x += (Math.random() - 0.5) * (bigExhale ? 0.08 : 0.015);
      p.sprite.position.y += (Math.random() - 0.5) * 0.02;
      p.life = 0;
      p.maxLife = bigExhale ? 1.8 + Math.random() * 0.8 : 0.9 + Math.random() * 0.5;
      p.vx = (Math.random() - 0.35) * (bigExhale ? 0.14 : 0.04);
      p.vy = bigExhale ? 0.16 + Math.random() * 0.08 : 0.09 + Math.random() * 0.04;
      p.vz = bigExhale ? -0.35 - Math.random() * 0.18 : -0.03;
      const startScale = bigExhale ? 0.09 : 0.024;
      p.sprite.scale.set(startScale, startScale, 1);
      p.sprite.material.opacity = bigExhale ? 0.52 : 0.28;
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
      p.sprite.material.opacity = (1 - t) * 0.48;
    }
  }

  // =========================================================================
  // 4. GHOST RIDER SÜRÜCÜ (GERÇEK IMPALA KOLTUĞUNA TAM OTURTULMUŞ!)
  // =========================================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.36, 0.56, 0.16);
  driverGroup.scale.setScalar(0.86); // Gerçek 1.35m Impala tavanının içine mükemmel sığar!
  bodyGroup.add(driverGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.24), jacketMat);
  torso.position.y = 0.16;
  torso.castShadow = true;
  driverGroup.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.10, 10, 1, true), jacketMat);
  collar.position.set(0, 0.41, 0.02);
  driverGroup.add(collar);

  // Göğüste çapraz Ghost Rider zinciri
  for (let i = 0; i < 8; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 6, 10), chromeMat);
    const t = i / 7;
    link.position.set(-0.18 + t * 0.36, 0.35 - t * 0.32, -0.13);
    link.rotation.y = (i % 2) * (Math.PI / 2);
    driverGroup.add(link);
  }

  [-0.22, 0.22].forEach((ox) => {
    for (let s = 0; s < 3; s++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.04, 6), chromeMat);
      spike.position.set(ox, 0.40, -0.06 + s * 0.06);
      driverGroup.add(spike);
    }
  });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.11, 8), boneMat);
  neck.position.y = 0.42;
  driverGroup.add(neck);

  const skullGroup = new THREE.Group();
  skullGroup.position.set(0, 0.54, -0.02);
  driverGroup.add(skullGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.116, 18, 16), boneMat);
  cranium.scale.set(0.92, 1.05, 1.04);
  cranium.castShadow = true;
  skullGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.082, 0.122), boneMat);
  jaw.position.set(0, -0.08, -0.022);
  skullGroup.add(jaw);

  const socketMat = new THREE.MeshBasicMaterial({ color: 0x090404 });
  [-0.042, 0.042].forEach((ex) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), socketMat);
    socket.position.set(ex, 0.012, -0.095);
    skullGroup.add(socket);

    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), emberMat);
    ember.position.set(ex, 0.012, -0.109);
    skullGroup.add(ember);
  });

  // Ghost Rider GPU Procedural Flame Shader
  const skullFlameShaderMat = createFlameShaderMaterial({
    color: new THREE.Vector3(1.85, 0.82, 0.22),
    speed: 1.85,
    flameHeight: 1.15,
    smokeAmount: 0.32,
  });

  for (let i = 0; i < 3; i++) {
    const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.48), skullFlameShaderMat);
    fPlane.position.set(0, 0.13, 0.01);
    fPlane.rotation.y = (i * Math.PI) / 3;
    skullGroup.add(fPlane);
  }

  const skullEmbers = [];
  const emberSparkMat = new THREE.MeshBasicMaterial({ color: 0xffae34, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 5), emberSparkMat.clone());
    skullGroup.add(sp);
    skullEmbers.push({
      mesh: sp,
      angle: Math.random() * Math.PI * 2,
      radius: 0.08 + Math.random() * 0.08,
      phase: Math.random() * Math.PI * 2,
      speed: 1.9 + Math.random() * 1.8,
      maxH: 0.30 + Math.random() * 0.22,
    });
  }

  const skullFireLight = new THREE.PointLight(0xff5212, 2.8, 5.2);
  skullFireLight.position.set(0, 0.12, -0.04);
  skullGroup.add(skullFireLight);

  // Siyah Kovboy Şapkası
  const cowboyHat = new THREE.Group();
  cowboyHat.position.set(0, 0.09, 0.01);
  cowboyHat.rotation.x = 0.08;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.018, 24), hatMat);
  brim.scale.set(0.95, 1, 1.16);
  cowboyHat.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.126, 0.13, 18), hatMat);
  crown.position.y = 0.065;
  cowboyHat.add(crown);

  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.122, 0.126, 0.025, 18),
    new THREE.MeshStandardMaterial({ color: 0x6e1c14, roughness: 0.55 })
  );
  hatBand.position.y = 0.02;
  cowboyHat.add(hatBand);
  skullGroup.add(cowboyHat);

  // =========================================================================
  // 5. FAR SPOTLIGHT'LARI & FRESNEL VOLUMETRİK HÜZMELER (GERÇEK LAMPBULB HİZASI!)
  // =========================================================================
  const leftHeadlight = new THREE.SpotLight(0xffe6bd, 26, 115, Math.PI / 5.0, 0.55, 1.2);
  leftHeadlight.position.set(-0.71, 0.58, -2.28);
  leftHeadlight.castShadow = true;
  leftHeadlight.shadow.mapSize.width = 1024;
  leftHeadlight.shadow.mapSize.height = 1024;
  leftHeadlight.shadow.camera.near = 1;
  leftHeadlight.shadow.camera.far = 90;
  const leftTarget = new THREE.Object3D();
  leftTarget.position.set(-0.85, 0.0, -32);
  car.add(leftTarget);
  leftHeadlight.target = leftTarget;
  car.add(leftHeadlight);

  const rightHeadlight = new THREE.SpotLight(0xffe6bd, 26, 115, Math.PI / 5.0, 0.55, 1.2);
  rightHeadlight.position.set(0.71, 0.58, -2.28);
  rightHeadlight.castShadow = true;
  rightHeadlight.shadow.mapSize.width = 1024;
  rightHeadlight.shadow.mapSize.height = 1024;
  rightHeadlight.shadow.camera.near = 1;
  rightHeadlight.shadow.camera.far = 90;
  const rightTarget = new THREE.Object3D();
  rightTarget.position.set(0.85, 0.0, -32);
  car.add(rightTarget);
  rightHeadlight.target = rightTarget;
  car.add(rightHeadlight);

  const beamMat = createVolumetricBeamMaterial();
  const headlightBeams = [];
  [-0.71, 0.71].forEach((bx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.1, 26, 22, 1, true), beamMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(bx, 0.56, -15.3);
    car.add(cone);
    headlightBeams.push(cone);
  });

  const roadFillLight = new THREE.PointLight(0xffdca8, 2.8, 19);
  roadFillLight.position.set(0, 0.58, -3.1);
  car.add(roadFillLight);

  // =========================================================================
  // YARDIMCI GÜNCELLEME FONKSİYONLARI
  // =========================================================================
  function setSteeringAngle(rotZ) {
    handsMount.rotation.z = rotZ;
    if (glbSteeringPivot) {
      glbSteeringPivot.rotation.z = rotZ;
    }
  }

  function setHeadlightEmissive(on) {
    for (const m of glbLampMaterials) {
      m.emissiveIntensity = on ? 3.2 : 0.0;
    }
  }

  function updateGhostRiderFlames(elapsed, turboActive) {
    const boost = turboActive ? 1.55 : 1.0;
    skullFlameShaderMat.uniforms.uTime.value = elapsed;
    skullFlameShaderMat.uniforms.uBoost.value = boost;
    exhaustFlameMat.uniforms.uTime.value = elapsed;
    exhaustFlameMat.uniforms.uBoost.value = turboActive ? 1.65 : 0.0;
    beamMat.uniforms.uTime.value = elapsed;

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
      f.mesh.material.opacity = (1 - cycle) * 0.95;
    }
    const flicker = Math.sin(elapsed * 26) * 0.35 + Math.cos(elapsed * 17) * 0.2;
    skullFireLight.intensity = (turboActive ? 4.0 : 2.6) + flicker;
    cabinFireGlow.intensity = (turboActive ? 1.4 : 0.8) + flicker * 0.25;
  }

  return {
    root: car,
    bodyGroup,
    steeringWheelGroup: handsMount,
    setSteeringAngle,
    setHeadlightEmissive,
    steerCenter: STEER_CENTER,
    steerTiltX: STEER_TILT_X,
    leftHandRig,
    leftHand,
    cigGroup,
    cigEmberMat,
    cigLight,
    bottleGroup,
    spawnSmokePuff,
    updateSmoke,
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
