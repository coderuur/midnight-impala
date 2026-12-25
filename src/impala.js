import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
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
  g.addColorStop(0, 'rgba(220, 224, 232, 0.78)');
  g.addColorStop(0.5, 'rgba(170, 178, 190, 0.32)');
  g.addColorStop(1, 'rgba(120, 125, 135, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * Kemikleri dünya ekseninde döndürme yardımcısı (Ghost Rider sürüş pozu için)
 */
function rotateBoneWorld(root, bone, axisVec, angleRad) {
  if (!bone || !bone.parent) return;
  root.updateMatrixWorld(true);
  const parentWorldQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQ);
  const qWorld = new THREE.Quaternion().setFromAxisAngle(axisVec.clone().normalize(), angleRad);
  const qLocalDelta = parentWorldQ.clone().invert().multiply(qWorld).multiply(parentWorldQ);
  bone.quaternion.premultiply(qLocalDelta);
}

/**
 * Gerçek 3D 1967 Chevrolet Impala (.glb)
 * + Tam Sürücü Koltuğuna Matematiksel Hizalı Ghost Rider (.fbx rigged + kovboy şapkası + GPU alev)
 * + 1. Şahıs FPS Kokpit Ghost Rider Kolları (Zincirli/Zımbalı Deri Ceket + Yanan Sigara + White Horse Viski)
 * + Ön Göğüs Üstünde Sıfır-Donmalı Dokulu 3D Sigara Paketi
 */
export function createImpala(onLoaded, onProgress) {
  const car = new THREE.Group();
  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  const MODEL_SCALE = 8.70;
  const MODEL_Y_OFFSET = 0.348;
  const STEER_CENTER = new THREE.Vector3(-0.357, 0.844, -0.322);
  const STEER_TILT_X = -0.36;

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2eb, metalness: 0.94, roughness: 0.12 });
  const boneMat = new THREE.MeshLambertMaterial({ color: 0xe6d8be });
  const hatMat = new THREE.MeshLambertMaterial({ color: 0x120f11 });
  const leatherSleeveMat = new THREE.MeshStandardMaterial({ color: 0x181518, roughness: 0.55, metalness: 0.25 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x111013, roughness: 0.65, metalness: 0.18 });

  let glbSteeringPivot = null;
  let glbLampMaterials = [];
  let envReflectiveMats = [];
  let cachedEnvMap = null;

  const texLoader = new THREE.TextureLoader();

  // Tüm ana modellerin yüklenme takibi (oyun başladıktan sonra parse donması olmasın!)
  let pendingLoads = 3; // Impala GLB + Ghost Rider FBX + Whisky DAE
  let carProgress = 0;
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
  const modelUrl = './models/chevrolet_impala_1967.glb?v=180';

  function loadCarModel(attempt = 1) {
    gltfLoader.load(
      modelUrl,
      (gltf) => {
        const root = gltf.scene;
        root.scale.setScalar(MODEL_SCALE);
        root.rotation.y = Math.PI;
        root.position.set(0, MODEL_Y_OFFSET, 0);

        let donutNode = null;

        root.traverse((obj) => {
          if (obj.name === 'DonutDrive_LP') donutNode = obj;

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

        // Statik GLB düğümlerinde her kare matris hesabını dondur (büyük CPU kazancı)
        root.traverse((obj) => {
          if (obj !== donutNode && obj !== glbSteeringPivot) {
            obj.updateMatrix();
            obj.matrixAutoUpdate = false;
          }
        });

        markOneLoaded();
      },
      (xhr) => {
        if (onProgress && xhr.total > 0) {
          carProgress = Math.min(95, Math.round((xhr.loaded / xhr.total) * 95));
          onProgress(carProgress);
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
  // 2. ARKA STOP IŞIĞI, EGZOZ TURBO ALEVLERİ & KOKPİT IŞIKLARI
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

  // Kokpit loş ışığı (direksiyon, Ghost Rider kolları, sigara paketi ve göğüs net görünsün!)
  const dashLight = new THREE.PointLight(0x9be8b0, 1.35, 2.2);
  dashLight.position.set(-0.24, 0.98, -0.26);
  bodyGroup.add(dashLight);

  // Dikiz aynası altında sallanan krom zincir haç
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
  // 3. 1. ŞAHIS FPS GHOST RIDER KOLLARI (ZİNCİRLİ / ZIMBALI DERİ CEKET + SİGARA + VİSKİ)
  // =========================================================================
  const handsMount = new THREE.Group();
  handsMount.position.copy(STEER_CENTER);
  handsMount.rotation.x = STEER_TILT_X;
  bodyGroup.add(handsMount);

  /**
   * 1. Şahıs FPS görünümde direksiyonu tutan gerçekçi Ghost Rider kolu:
   * - Siyah deri eldiven + kemik parmak boğumları
   * - Kalın siyah deri ceket ön kolu (omza kadar uzanan)
   * - Sağ kolda sarılı metal Ghost Rider zinciri, sol kolda metal zımbalı bileklik!
   */
  function createGhostRiderFpsArm(side) {
    const arm = new THREE.Group();

    // Eldivenli el (direksiyon simidini kavrar)
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.068, 0.036), gloveMat);
    arm.add(palm);

    // 4 kavrayan eldivenli + kemik eklemli parmak
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.058, 6), gloveMat);
      f.position.set(-0.024 + i * 0.016, 0.036, -0.022);
      f.rotation.x = Math.PI / 2.1;
      arm.add(f);

      // Parmak boğumunda küçük kemik/metal çıkıntı
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 6), boneMat);
      knuckle.position.set(-0.024 + i * 0.016, 0.024, -0.014);
      arm.add(knuckle);
    }

    // Başparmak
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0085, 0.044, 6), gloveMat);
    thumb.position.set(-side * 0.040, 0.012, -0.010);
    thumb.rotation.z = side * 0.72;
    arm.add(thumb);

    // Kalın siyah deri ceket ön kolu (omza/kameranın altına kadar uzanır — kesik görünmez!)
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.058, 0.44, 10), leatherSleeveMat);
    forearm.position.set(side * 0.025, -0.14, 0.19);
    forearm.rotation.x = Math.PI / 2.55;
    forearm.rotation.z = -side * 0.14;
    arm.add(forearm);

    if (side === 1) {
      // SAĞ KOL: Ghost Rider'ın bileğine sarılı metal zincir halkaları!
      for (let c = 0; c < 4; c++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.009, 6, 12), chromeMat);
        ring.position.set(0.012, -0.045 - c * 0.030, 0.075 + c * 0.036);
        ring.rotation.x = 0.55;
        ring.rotation.y = c * 0.35;
        arm.add(ring);
      }
    } else {
      // SOL KOL: Ghost Rider'ın zımbalı siyah deri bilekliği (prev.png ile birebir!)
      const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.055, 0.12, 10), gloveMat);
      bracer.position.set(-0.015, -0.075, 0.105);
      bracer.rotation.x = Math.PI / 2.55;
      bracer.rotation.z = 0.14;
      arm.add(bracer);

      for (let s = 0; s < 4; s++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.010, 0.028, 6), chromeMat);
        spike.position.set(-0.058, -0.045 - s * 0.024, 0.072 + s * 0.028);
        spike.rotation.z = Math.PI / 2.1;
        arm.add(spike);
      }
    }

    return arm;
  }

  // Sağ Ghost Rider kolu direksiyonun sağında (2 yönü)
  const rightHand = createGhostRiderFpsArm(1);
  rightHand.position.set(0.185, 0.068, 0.02);
  rightHand.rotation.z = 0.42;
  handsMount.add(rightHand);

  // Sol Ghost Rider kolu (normalde direksiyonun 10 yönünde; F: sigara, G: viski!)
  const leftHandRig = new THREE.Group();
  bodyGroup.add(leftHandRig);

  const leftHand = createGhostRiderFpsArm(-1);
  leftHandRig.add(leftHand);

  // --- SOL ELDE NET GÖRÜNEN YANAN SİGARA (İŞARET & ORTA PARMAK ARASINDA DOĞAL TUTUŞ!) ---
  const cigGroup = new THREE.Group();
  // İşaret (i=1) ve orta parmak (i=2) arasında V-tutuşu: filtre elin içine/ağza doğru, kor dışa-yukarı!
  cigGroup.position.set(0.008, 0.044, -0.022);
  cigGroup.rotation.set(0.18, -0.35, 0.42);

  const cigFilterTex = texLoader.load('./models/cig/filter.jpg');
  cigFilterTex.colorSpace = THREE.SRGBColorSpace;
  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0058, 0.0058, 0.030, 10),
    new THREE.MeshLambertMaterial({ map: cigFilterTex, color: 0xd9964c })
  );
  cigFilter.rotation.z = Math.PI / 2;
  cigFilter.position.x = -0.020; // Filtre ucu içe/ağza bakar
  cigGroup.add(cigFilter);

  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0058, 0.0058, 0.068, 10),
    new THREE.MeshLambertMaterial({ color: 0xf4efe6 })
  );
  cigPaper.rotation.z = Math.PI / 2;
  cigPaper.position.x = 0.029;
  cigGroup.add(cigPaper);

  const cigAsh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0056, 0.0058, 0.011, 8),
    new THREE.MeshLambertMaterial({ color: 0x45454a })
  );
  cigAsh.rotation.z = Math.PI / 2;
  cigAsh.position.x = 0.068;
  cigGroup.add(cigAsh);

  const cigEmberMat = new THREE.MeshBasicMaterial({ color: 0xff5a14 });
  const cigEmber = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 8, 8), cigEmberMat);
  cigEmber.position.x = 0.074;
  cigGroup.add(cigEmber);

  const cigLight = { intensity: 0.4 };
  leftHand.add(cigGroup);

  // --- SOL ELDEKİ GERÇEK WHITE HORSE VİSKİ ŞİŞESİ (AVUÇ İÇİNDE DOĞAL KAVRAYIŞ!) ---
  const bottleGroup = new THREE.Group();
  // Şişe parmakların tam avuç içinde dik durur (ağzı +Y yukarı, dibi -Y aşağı)
  bottleGroup.position.set(0.004, 0.026, -0.044);
  bottleGroup.rotation.set(0.08, 0.35, -0.06);
  bottleGroup.visible = false;
  leftHand.add(bottleGroup);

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
      roughness: 0.25,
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
        handModel.scale.set(0.058, 0.068, 0.058);
        handModel.position.set(0, 0.02, 0);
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

  // --- ÖN GÖĞÜS ÜSTÜNDE SIFIR-DONMALI GERÇEK DOKULU 3D SİGARA PAKETİ (y = 0.972 -> TAM ÜSTTE!) ---
  (function buildTexturedCigarettePack() {
    const packGroup = new THREE.Group();
    // Desktop_LP üst yüzeyi y = 0.966 -> 0.972 tam göğsün üstüne oturur, kokpitten net görünür!
    packGroup.position.set(-0.04, 0.972, -0.56);
    packGroup.rotation.set(0, -0.42, 0);

    const caseTex = texLoader.load('./models/cig/case.jpg');
    caseTex.colorSpace = THREE.SRGBColorSpace;
    const stickerTex = texLoader.load('./models/cig/sticker.jpg');
    stickerTex.colorSpace = THREE.SRGBColorSpace;
    const tobaccoTex = texLoader.load('./models/cig/tobacco.jpg');
    tobaccoTex.colorSpace = THREE.SRGBColorSpace;

    const caseMat = new THREE.MeshLambertMaterial({ map: caseTex });
    const stickerMat = new THREE.MeshLambertMaterial({ map: stickerTex });
    const innerMat = new THREE.MeshLambertMaterial({ color: 0xe6e0d4 });
    const filtMat = new THREE.MeshLambertMaterial({ map: cigFilterTex, color: 0xd9964c });
    const tobMat = new THREE.MeshLambertMaterial({ map: tobaccoTex });

    // Ana paket kutusu (6.2cm en x 9.0cm boy x 2.6cm derinlik — yatık veya hafif eğik açık paket!)
    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.062, 0.072, 0.026),
      [caseMat, caseMat, innerMat, caseMat, stickerMat, caseMat]
    );
    boxBody.position.y = 0.036;
    packGroup.add(boxBody);

    // Geriye açılmış üst kapak
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.063, 0.024, 0.027), caseMat);
    lid.position.set(0, 0.082, 0.012);
    lid.rotation.x = -0.78;
    packGroup.add(lid);

    // Paketin içinden dışarı çıkmış 4 adet sigara ucu
    for (let i = 0; i < 4; i++) {
      const cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.035, 8), filtMat);
      cMesh.position.set(-0.018 + i * 0.012, 0.076 + (i === 1 ? 0.012 : 0), -0.002);
      packGroup.add(cMesh);
    }

    // Paketin hemen yanında göğüste duran 1 ekstra sigara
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

  for (let i = 0; i < 20; i++) {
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
      p.sprite.position.x += (Math.random() - 0.5) * (bigExhale ? 0.09 : 0.015);
      p.sprite.position.y += (Math.random() - 0.5) * 0.02;
      p.life = 0;
      p.maxLife = bigExhale ? 1.8 + Math.random() * 0.7 : 0.9 + Math.random() * 0.4;
      p.vx = (Math.random() - 0.35) * (bigExhale ? 0.14 : 0.04);
      p.vy = bigExhale ? 0.16 + Math.random() * 0.08 : 0.09 + Math.random() * 0.04;
      p.vz = bigExhale ? -0.34 - Math.random() * 0.16 : -0.03;
      const startScale = bigExhale ? 0.10 : 0.028;
      p.sprite.scale.set(startScale, startScale, 1);
      p.sprite.material.opacity = bigExhale ? 0.56 : 0.30;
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
  // 4. GERÇEK 3D GHOST RIDER SÜRÜCÜ (NODE-VERIFIED SKİNNED HİZALAMA: TAM KOLTUKTA!)
  // =========================================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.36, 0.56, 0.16);
  bodyGroup.add(driverGroup);

  // Kafa aksesuar grubu (Siyah Kovboy Şapkası + GPU Alev Tacı) — Tam kurukafa merkezinde (0, 0.50, 0)!
  const skullGroup = new THREE.Group();
  skullGroup.position.set(0, 0.50, 0.0);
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

  // Siyah Kovboy Şapkası (Gerçek Ghost Rider kafasının tam üstünde!)
  const cowboyHat = new THREE.Group();
  cowboyHat.position.set(0, 0.088, 0.0);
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

  // Gerçek Ghost Rider FBX yükleyici — Matematiksel Hips & Head Hizalamalı!
  let ghostHeadBone = null;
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
      emissiveIntensity: 2.4,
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
        fbx.traverse((o) => {
          if (o.isBone) bones[o.name] = o;
          if (o.isMesh) {
            if (o.name.includes('Prop_GhostRider_Chain')) {
              o.visible = false;
              return;
            }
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

        ghostHeadBone = bones.Head || null;

        // NODE-VERIFIED %100 KESİN HİZALAMA:
        // Ghost Rider'ın REST skinned mesh'i +X'e bakıyor, omuzları Z ekseninde (-0.63..-0.04),
        // kurukafası [-0.0034, 0.6812, -0.3404].
        // rotation.y = +PI/2 ile yüz TAM -Z (yola doğru) bakar!
        const GR_SCALE = 1.85;
        const grWrap = new THREE.Group();
        grWrap.rotation.y = Math.PI / 2;
        grWrap.scale.setScalar(GR_SCALE);
        grWrap.position.set(0.3404 * GR_SCALE, 0.50 - 0.6812 * GR_SCALE, -0.0034 * GR_SCALE);
        grWrap.add(fbx);
        driverGroup.add(grWrap);

        // Kemikleri doğrudan driverGroup (+Y yukarı, -Z ileri, -X sol, +X sağ) uzayında bük!
        // Böylece ne sol kapıdan dışarı kol sarkar ne kaputtan bacak çıkar!
        rotateBoneWorld(driverGroup, bones.LeftUpLeg, new THREE.Vector3(1, 0, 0), 1.42);
        rotateBoneWorld(driverGroup, bones.RightUpLeg, new THREE.Vector3(1, 0, 0), 1.42);
        rotateBoneWorld(driverGroup, bones.LeftLeg, new THREE.Vector3(1, 0, 0), -1.55);
        rotateBoneWorld(driverGroup, bones.RightLeg, new THREE.Vector3(1, 0, 0), -1.55);

        // Kolları öne (-Z direksiyona) ve aşağı-içe getir (kapıların tam içinde!)
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(0, 1, 0), -1.15);
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(0, 0, 1), 0.52);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.32);

        rotateBoneWorld(driverGroup, bones.RightArm, new THREE.Vector3(0, 1, 0), 1.15);
        rotateBoneWorld(driverGroup, bones.RightArm, new THREE.Vector3(0, 0, 1), -0.52);
        rotateBoneWorld(driverGroup, bones.RightForeArm, new THREE.Vector3(0, 1, 0), 0.32);

        // Kovboy şapkası ve alev tacı tam kurukafa merkezinde (0, 0.50, 0) kilitli!
        skullGroup.position.set(0, 0.50, 0.0);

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
  // YARDIMCI FONKSİYONLAR
  // =========================================================================
  function setEnvMap(tex) {
    cachedEnvMap = tex;
    for (const m of envReflectiveMats) {
      m.envMap = tex;
      m.needsUpdate = true;
    }
  }

  function setSteeringAngle(rotZ) {
    handsMount.rotation.z = rotZ;
    if (glbSteeringPivot) glbSteeringPivot.rotation.z = rotZ;
  }

  function setHeadlightEmissive(on) {
    for (const m of glbLampMaterials) {
      m.emissiveIntensity = on ? 3.5 : 0.0;
    }
  }

  function setSeatBottleVisible(vis) {
    seatBottleGroup.visible = vis;
  }

  function setCockpitHandsVisible(vis) {
    handsMount.visible = vis;
    leftHandRig.visible = vis;
  }

  function setDriverHeadYaw(yaw) {
    skullGroup.rotation.y = yaw;
    if (ghostHeadBone) ghostHeadBone.rotation.y = yaw;
  }

  function updateGhostRiderFlames(elapsed, turboActive) {
    const boost = turboActive ? 1.55 : 1.0;
    skullFlameShaderMat.uniforms.uTime.value = elapsed;
    skullFlameShaderMat.uniforms.uBoost.value = boost;
    exhaustFlameMat.uniforms.uTime.value = elapsed;
    exhaustFlameMat.uniforms.uBoost.value = turboActive ? 1.65 : 0.0;
    beamMat.uniforms.uTime.value = elapsed;

    if (driverGroup.visible) {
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
    steeringWheelGroup: handsMount,
    setEnvMap,
    setSteeringAngle,
    setHeadlightEmissive,
    setSeatBottleVisible,
    setCockpitHandsVisible,
    setDriverHeadYaw,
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
