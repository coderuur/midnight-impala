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
  g.addColorStop(0, 'rgba(215, 220, 228, 0.72)');
  g.addColorStop(0.5, 'rgba(170, 178, 190, 0.28)');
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
 * + Gerçek 3D Ghost Rider (.fbx rigged, sürüş pozunda, kovboy şapkalı & GPU Flame Shader'lı)
 * + Gerçek 3D White Horse Viski Şişesi (.dae, sol elde içme + yan koltukta durma)
 * + Gerçek 3D Sigara Paketi (.fbx, ön göğüs üstünde + sol elde yanan sigara & duman)
 */
export function createImpala(onLoaded, onProgress) {
  const car = new THREE.Group();
  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  const MODEL_SCALE = 8.70;
  const MODEL_Y_OFFSET = 0.348;
  const STEER_CENTER = new THREE.Vector3(-0.357, 0.844, -0.322);
  const STEER_TILT_X = -0.36;

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2eb, metalness: 0.96, roughness: 0.10 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe6d8be, roughness: 0.54, metalness: 0.08 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x110e10, roughness: 0.88, metalness: 0.08 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x141215, roughness: 0.60, metalness: 0.26 });

  let glbSteeringPivot = null;
  let glbLampMaterials = [];

  const texLoader = new THREE.TextureLoader();

  // =========================================================================
  // 1. GERÇEK 1967 CHEVROLET IMPALA GLB MODELİNİ YÜKLE
  // =========================================================================
  const modelHolder = new THREE.Group();
  bodyGroup.add(modelHolder);

  const gltfLoader = new GLTFLoader();
  const modelUrl = './models/chevrolet_impala_1967.glb?v=150';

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
            // Sadece ana dış gövde gölge düşürsün (69 alt parçanın tamamını shadow map'e çizmek yerine dev performans artışı!)
            obj.castShadow = obj.name.includes('CarUP') || obj.name.includes('Wheel');
            obj.receiveShadow = true;

            const mat = obj.material;
            if (!mat) return;

            if (mat.name === 'Window_M' || obj.name.includes('Glass')) {
              mat.transparent = true;
              mat.opacity = 0.22;
              mat.depthWrite = false;
              mat.roughness = 0.08;
              mat.metalness = 0.15;
              obj.castShadow = false;
              obj.renderOrder = 2;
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

            // Gerçek arka stop camları (ColorLamp_LP) kırmızı parlasın — havada asılı sahte küre yok!
            if (obj.name.includes('ColorLamp')) {
              const stopMat = mat.clone();
              stopMat.emissive = new THREE.Color(0xff1414);
              stopMat.emissiveIntensity = 2.6;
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

        if (onLoaded) onLoaded();
      },
      (xhr) => {
        if (onProgress && xhr.total > 0) {
          onProgress(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
        }
      },
      (err) => {
        console.error('Impala GLB yüklenemedi (deneme ' + attempt + '):', err);
        if (attempt < 3) setTimeout(() => loadCarModel(attempt + 1), 800);
        else if (onLoaded) onLoaded(err);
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

  // Hellfire Turbo Egzoz Alevleri (GLSL Procedural Flame Shader)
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

  // Kokpit loş gösterge ışığı (tek birleştirilmiş kabin ışığı — GPU light sayısını azaltır)
  const dashLight = new THREE.PointLight(0x7ae096, 1.0, 1.9);
  dashLight.position.set(-0.26, 0.92, -0.35);
  bodyGroup.add(dashLight);

  const cabinFireGlow = { intensity: 0 }; // skullFireLight ile birleştirildi (ekstra PointLight yok!)

  // Gerçek Dikiz Aynası altına sallanan krom zincir haç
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
  // 3. İSKELET ELLER (KOKPİTTE DİREKSİYON + SOL ELDE SİGARA & GERÇEK WHITE HORSE VİSKİ)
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

  const rightHand = createSkeletonHandMesh(1);
  rightHand.position.set(0.185, 0.070, 0.02);
  rightHand.rotation.z = 0.45;
  handsMount.add(rightHand);

  const leftHandRig = new THREE.Group();
  bodyGroup.add(leftHandRig);

  const leftHand = createSkeletonHandMesh(-1);
  leftHandRig.add(leftHand);

  // Sol eldeki yanan sigara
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

  const cigLight = { intensity: 0.4 }; // Gereksiz ekstra PointLight kaldırıldı, kor Bloom ile parlar!
  leftHand.add(cigGroup);

  // Sol eldeki White Horse Viski Şişesi konteyneri (tam 22 cm gerçek şişe boyutu!)
  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(0.012, 0.025, -0.022);
  bottleGroup.rotation.set(0.22, 0, 0.12);
  bottleGroup.visible = false;
  leftHand.add(bottleGroup);

  // Yan koltukta/orta konsolda duran White Horse Viski Şişesi
  const seatBottleGroup = new THREE.Group();
  seatBottleGroup.position.set(0.22, 0.61, -0.08);
  seatBottleGroup.rotation.set(0.06, -0.45, -0.04);
  bodyGroup.add(seatBottleGroup);

  // --- GERÇEK 3D WHITE HORSE VİSKİ ŞİŞESİNİ YÜKLE (ColladaLoader — doğru ölçekleme!) ---
  (function loadWhiteHorseWhisky() {
    const daeLoader = new ColladaLoader();
    const wAlbedo = texLoader.load('./models/whisky/albedo.jpg');
    wAlbedo.colorSpace = THREE.SRGBColorSpace;
    const wNormal = texLoader.load('./models/whisky/normal.jpg');
    const wRough = texLoader.load('./models/whisky/roughness.jpg');
    const wMetal = texLoader.load('./models/whisky/metallic.jpg');
    const wAo = texLoader.load('./models/whisky/ao.jpg');

    const whiskyMat = new THREE.MeshStandardMaterial({
      map: wAlbedo,
      normalMap: wNormal,
      roughnessMap: wRough,
      metalnessMap: wMetal,
      aoMap: wAo,
      roughness: 0.25,
      metalness: 0.15,
    });

    daeLoader.load(
      './models/whisky/whisky.dae',
      (collada) => {
        const sceneObj = collada.scene;
        sceneObj.traverse((o) => {
          if (o.isMesh) {
            o.material = whiskyMat;
            o.castShadow = false;
            o.receiveShadow = true;
          }
        });

        // DİKKAT: ColladaLoader kendi unit ölçeğini (0.01) sceneObj.scale'e koyar;
        // scale.setScalar ile EZMEK yerine wrapper grubunu ölçekliyoruz!
        sceneObj.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(sceneObj);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const handScale = 0.22 / maxDim; // Elde 22 cm gerçekçi viski şişesi!
        const seatScale = 0.25 / maxDim; // Koltukta 25 cm gerçekçi şişe!

        const wrapHand = new THREE.Group();
        const handModel = sceneObj.clone();
        handModel.position.set(-center.x, -center.y, -center.z);
        wrapHand.add(handModel);
        wrapHand.scale.setScalar(handScale);
        wrapHand.position.y = 0.04;
        bottleGroup.add(wrapHand);

        const wrapSeat = new THREE.Group();
        const seatModel = sceneObj.clone();
        seatModel.position.set(-center.x, -box.min.y, -center.z);
        wrapSeat.add(seatModel);
        wrapSeat.scale.setScalar(seatScale);
        seatBottleGroup.add(wrapSeat);
      },
      undefined,
      (err) => console.warn('White Horse whisky DAE yüklenemedi:', err)
    );
  })();

  // --- GERÇEK 3D SİGARA PAKETİNİ ÖN GÖĞÜS ÜSTÜNE YÜKLE (FBXLoader) ---
  const cigPackMount = new THREE.Group();
  cigPackMount.position.set(-0.02, 0.89, -0.58);
  cigPackMount.rotation.set(0, -0.45, 0);
  bodyGroup.add(cigPackMount);

  (function loadCigarettePack() {
    const fbxLoader = new FBXLoader();
    const caseTex = texLoader.load('./models/cig/case.jpg');
    caseTex.colorSpace = THREE.SRGBColorSpace;
    const stickerTex = texLoader.load('./models/cig/sticker.jpg');
    stickerTex.colorSpace = THREE.SRGBColorSpace;
    const filterTex = texLoader.load('./models/cig/filter.jpg');
    filterTex.colorSpace = THREE.SRGBColorSpace;
    const tobaccoTex = texLoader.load('./models/cig/tobacco.jpg');
    tobaccoTex.colorSpace = THREE.SRGBColorSpace;

    const matMap = {
      Case_base: new THREE.MeshStandardMaterial({ map: caseTex, roughness: 0.45, metalness: 0.1 }),
      Sticker: new THREE.MeshStandardMaterial({ map: stickerTex, roughness: 0.5 }),
      Cig_filter: new THREE.MeshStandardMaterial({ map: filterTex, roughness: 0.75 }),
      tobaco: new THREE.MeshStandardMaterial({ map: tobaccoTex, roughness: 0.9 }),
      Cig_base: new THREE.MeshStandardMaterial({ color: 0xede8df, roughness: 0.85 }),
      Inside_white: new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.7 }),
      elastic: new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.8 }),
      plastic: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        roughness: 0.1,
        depthWrite: false,
      }),
    };

    fbxLoader.load(
      './models/cig/cig.fbx',
      (fbx) => {
        fbx.traverse((o) => {
          if (o.isMesh) {
            // Paketten uzakta uçan tek sigarayı ve içteki görünmeyen 16 sigarayı gizle
            if (o.name === 'cigarettepCylinder1' || o.name.match(/^pCylinder([5-9]|1[0-9]|20)$/)) {
              o.visible = false;
              o.geometry?.dispose();
              return;
            }
            const assign = (m) => matMap[m?.name] || new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.6 });
            o.material = Array.isArray(o.material) ? o.material.map(assign) : assign(o.material);
            o.castShadow = false;
            o.receiveShadow = true;
          }
        });

        fbx.updateMatrixWorld(true);
        const box = new THREE.Box3();
        fbx.traverse((o) => {
          if (o.isMesh && o.visible) box.expandByObject(o);
        });
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const s = 0.095 / maxDim; // ~9.5 cm gerçek sigara paketi boyutu
        const wrapCig = new THREE.Group();
        fbx.position.set(-center.x, -box.min.y, -center.z);
        wrapCig.add(fbx);
        wrapCig.scale.setScalar(s);
        cigPackMount.add(wrapCig);
      },
      undefined,
      (err) => console.warn('Cigarette FBX yüklenemedi:', err)
    );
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
  // 4. GERÇEK 3D GHOST RIDER SÜRÜCÜ (FBX RIGGED + KOVBOY ŞAPKASI + GPU ALEV)
  // =========================================================================
  const driverGroup = new THREE.Group();
  // Hips tam sürücü koltuğuna oturacak şekilde konumlandırıldı
  driverGroup.position.set(-0.36, 0.62, 0.20);
  bodyGroup.add(driverGroup);

  // Kafa aksesuar grubu (Siyah Kovboy Şapkası + GPU Flame Shader + Köz Kıvılcımları)
  // Ghost Rider Head kemiği Hips'in +(0.677-0.428)*1.92 = +0.478m üstünde!
  const skullGroup = new THREE.Group();
  skullGroup.position.set(0, 0.485, 0.02);
  driverGroup.add(skullGroup);

  // Ghost Rider GPU Procedural Flame Shader
  const skullFlameShaderMat = createFlameShaderMaterial({
    color: new THREE.Vector3(1.85, 0.82, 0.22),
    speed: 1.85,
    flameHeight: 1.15,
    smokeAmount: 0.30,
  });

  for (let i = 0; i < 3; i++) {
    const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.46), skullFlameShaderMat);
    fPlane.position.set(0, 0.12, 0.01);
    fPlane.rotation.y = (i * Math.PI) / 3;
    fPlane.renderOrder = 3;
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
      maxH: 0.28 + Math.random() * 0.20,
    });
  }

  const skullFireLight = new THREE.PointLight(0xff5212, 3.0, 5.4);
  skullFireLight.position.set(0, 0.12, -0.04);
  skullGroup.add(skullFireLight);

  // Siyah Kovboy Şapkası (Gerçek Ghost Rider kurukafasının tam üstünde!)
  const cowboyHat = new THREE.Group();
  cowboyHat.position.set(0, 0.095, 0.01);
  cowboyHat.rotation.x = 0.07;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.235, 0.017, 24), hatMat);
  brim.scale.set(0.95, 1, 1.16);
  cowboyHat.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.118, 0.122, 18), hatMat);
  crown.position.y = 0.062;
  cowboyHat.add(crown);

  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.118, 0.024, 18),
    new THREE.MeshStandardMaterial({ color: 0x6e1c14, roughness: 0.55 })
  );
  hatBand.position.y = 0.019;
  cowboyHat.add(hatBand);
  skullGroup.add(cowboyHat);

  // Gerçek 3D Ghost Rider FBX yükleyici + kemikleri sürüş pozuna sokma
  let ghostHeadBone = null;
  (function loadGhostRiderCharacter() {
    const fbxLoader = new FBXLoader();
    const grDiff = texLoader.load('./models/ghost-rider/diff.jpg');
    grDiff.colorSpace = THREE.SRGBColorSpace;
    const grNorm = texLoader.load('./models/ghost-rider/norm.jpg');
    const grEmiss = texLoader.load('./models/ghost-rider/emiss.jpg');
    grEmiss.colorSpace = THREE.SRGBColorSpace;
    const chDiff = texLoader.load('./models/ghost-rider/chain_diff.jpg');
    chDiff.colorSpace = THREE.SRGBColorSpace;
    const chNorm = texLoader.load('./models/ghost-rider/chain_norm.jpg');

    const bodyMat = new THREE.MeshStandardMaterial({
      map: grDiff,
      normalMap: grNorm,
      emissive: new THREE.Color(0xff5a14),
      emissiveMap: grEmiss,
      emissiveIntensity: 2.5,
      roughness: 0.52,
      metalness: 0.22,
    });

    const metalMat = new THREE.MeshStandardMaterial({
      map: grDiff,
      normalMap: grNorm,
      roughness: 0.28,
      metalness: 0.85,
    });

    const skullMat = new THREE.MeshStandardMaterial({
      map: grDiff,
      normalMap: grNorm,
      emissive: new THREE.Color(0xff6418),
      emissiveMap: grEmiss,
      emissiveIntensity: 3.0,
      roughness: 0.42,
      metalness: 0.1,
    });

    const chainMat = new THREE.MeshStandardMaterial({
      map: chDiff,
      normalMap: chNorm,
      roughness: 0.30,
      metalness: 0.88,
    });

    fbxLoader.load(
      './models/ghost-rider/ghost_rider.fbx',
      (fbx) => {
        const bones = {};
        fbx.traverse((o) => {
          if (o.isBone) bones[o.name] = o;
          if (o.isMesh) {
            // Elindeki 2.3 metrelik sallanan zincir silahı arabadan dışarı taşmasın diye gizle
            // (ceketin üstündeki çapraz zincirler GhostRider_Classic_Mesh içinde zaten duruyor!)
            if (o.name.includes('Prop_GhostRider_Chain')) {
              o.visible = false;
              return;
            }
            o.castShadow = false;
            o.receiveShadow = true;
            o.frustumCulled = false;

            const mapMat = (m) => {
              const n = m?.name || '';
              if (n.includes('Prop_GhostRider')) return chainMat;
              if (n.includes('Skull') || n.includes('Eyes')) return skullMat;
              if (n.includes('Metal')) return metalMat;
              return bodyMat;
            };
            o.material = Array.isArray(o.material) ? o.material.map(mapMat) : mapMat(o.material);
          }
        });

        // Kemikleri doğrulanmış sürüş pozuna sok (koltukta oturur, eller direksiyona uzanır!)
        rotateBoneWorld(fbx, bones.LeftUpLeg, new THREE.Vector3(1, 0, 0), -1.45);
        rotateBoneWorld(fbx, bones.RightUpLeg, new THREE.Vector3(1, 0, 0), -1.45);
        rotateBoneWorld(fbx, bones.LeftLeg, new THREE.Vector3(1, 0, 0), 1.35);
        rotateBoneWorld(fbx, bones.RightLeg, new THREE.Vector3(1, 0, 0), 1.35);

        rotateBoneWorld(fbx, bones.LeftArm, new THREE.Vector3(0, 1, 0), -1.15);
        rotateBoneWorld(fbx, bones.LeftArm, new THREE.Vector3(0, 0, 1), -0.35);
        rotateBoneWorld(fbx, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.25);

        rotateBoneWorld(fbx, bones.RightArm, new THREE.Vector3(0, 1, 0), 1.15);
        rotateBoneWorld(fbx, bones.RightArm, new THREE.Vector3(0, 0, 1), 0.35);
        rotateBoneWorld(fbx, bones.RightForeArm, new THREE.Vector3(0, 1, 0), 0.25);

        ghostHeadBone = bones.Head || null;

        // Hips offsetini (-0.159, -0.428, +0.17) sıfırla, öne (-Z) çevir ve 1.92 ölçekle!
        const GR_SCALE = 1.92;
        const grWrap = new THREE.Group();
        grWrap.rotation.y = Math.PI;
        grWrap.scale.setScalar(GR_SCALE);
        fbx.position.set(-0.159, -0.428, 0.170);
        grWrap.add(fbx);
        driverGroup.add(grWrap);
      },
      undefined,
      (err) => console.warn('Ghost Rider FBX yüklenemedi:', err)
    );
  })();

  // =========================================================================
  // 5. FAR SPOTLIGHT'LARI (SHADOW-MAP KAPALI: 3x FPS ARTIŞI!) & VOLUMETRİK HÜZMELER
  // =========================================================================
  const leftHeadlight = new THREE.SpotLight(0xffe6bd, 28, 115, Math.PI / 5.0, 0.58, 1.2);
  leftHeadlight.position.set(-0.71, 0.58, -2.28);
  leftHeadlight.castShadow = false;
  const leftTarget = new THREE.Object3D();
  leftTarget.position.set(-0.85, 0.0, -32);
  car.add(leftTarget);
  leftHeadlight.target = leftTarget;
  car.add(leftHeadlight);

  const rightHeadlight = new THREE.SpotLight(0xffe6bd, 28, 115, Math.PI / 5.0, 0.58, 1.2);
  rightHeadlight.position.set(0.71, 0.58, -2.28);
  rightHeadlight.castShadow = false;
  const rightTarget = new THREE.Object3D();
  rightTarget.position.set(0.85, 0.0, -32);
  car.add(rightTarget);
  rightHeadlight.target = rightTarget;
  car.add(rightHeadlight);

  const beamMat = createVolumetricBeamMaterial();
  const headlightBeams = [];
  [-0.71, 0.71].forEach((bx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.1, 26, 14, 1, true), beamMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(bx, 0.56, -15.3);
    car.add(cone);
    headlightBeams.push(cone);
  });

  const roadFillLight = { intensity: 0 }; // İki SpotLight yolu yeterince aydınlatıyor (ekstra PointLight yok!)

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

  function setSeatBottleVisible(vis) {
    seatBottleGroup.visible = vis;
  }

  function setDriverHeadYaw(yaw) {
    skullGroup.rotation.y = yaw;
    if (ghostHeadBone) {
      ghostHeadBone.rotation.y = yaw;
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
    skullFireLight.intensity = (turboActive ? 4.2 : 2.8) + flicker;
    cabinFireGlow.intensity = (turboActive ? 1.45 : 0.85) + flicker * 0.25;
  }

  return {
    root: car,
    bodyGroup,
    steeringWheelGroup: handsMount,
    setSteeringAngle,
    setHeadlightEmissive,
    setSeatBottleVisible,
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
