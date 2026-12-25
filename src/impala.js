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
  g.addColorStop(0, 'rgba(220, 224, 232, 0.80)');
  g.addColorStop(0.5, 'rgba(170, 178, 190, 0.34)');
  g.addColorStop(1, 'rgba(120, 125, 135, 0)');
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
 * Gerçek 3D 1967 Chevrolet Impala (.glb)
 * + TAM VÜCUT GERÇEK 3D GHOST RIDER (.fbx rigged — Hem FPS Kokpitte Hem Dış Kamerada!)
 *   - calculateInverses() ile bozuk FBX bindMatrix düzeltildi (milimetrik hizalama!)
 *   - FPS Kokpitte sadece kafa gizlenir; gerçek Ghost Rider kolları, zincirli sağ bilek,
 *     zımbalı sol bilek ve 5 parmaklı gerçek eller direksiyonu kavrar!
 *   - Sigara (F) ve White Horse Viski Şişesi (G) DOĞRUDAN bones.LeftHand kemiğine bağlı
 *     ve gerçek sol kol/dirsek/bilek/parmak kemikleriyle quaternion slerp animasyonlu!
 */
export function createImpala(onLoaded, onProgress) {
  const car = new THREE.Group();
  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  const MODEL_SCALE = 8.70;
  const MODEL_Y_OFFSET = 0.348;
  const STEER_TILT_X = -0.36;

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2eb, metalness: 0.94, roughness: 0.12 });
  const hatMat = new THREE.MeshLambertMaterial({ color: 0x120f11 });

  let glbSteeringPivot = null;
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
  const modelUrl = './models/chevrolet_impala_1967.glb?v=200';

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

  // Kokpit içi sıcak/yeşil loş ışık — gerçek Ghost Rider elleri, sigara ve şişe net görünsün!
  const dashLight = new THREE.PointLight(0xbbe8cc, 1.55, 2.5);
  dashLight.position.set(-0.28, 1.02, -0.18);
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
  // 3. SİGARA, ÖN GÖĞÜS SİGARA PAKETİ & WHITE HORSE VİSKİ ŞİŞESİ
  // (Sigara ve Elde Viski DOĞRUDAN Ghost Rider'ın gerçek bones.LeftHand kemiğine takılacak!)
  // =========================================================================
  const cigFilterTex = texLoader.load('./models/cig/filter.jpg');
  cigFilterTex.colorSpace = THREE.SRGBColorSpace;

  // --- GERÇEK GHOST RIDER SOL ELİNE TAKILACAK SİGARA ---
  // LeftHand lokal ölçeği 0.748 olduğu için 1/0.748 = 1.337 çarpanıyla tam gerçek boyut!
  const HAND_INV_SCALE = 1 / (1.90 * 0.393701);

  const cigGroup = new THREE.Group();
  // LeftHand lokalinde Index2 ([0.17,-0.072,-0.008]) ile Middle2 ([0.18,-0.027,-0.003]) TAM ORTASI!
  cigGroup.position.set(0.165, -0.048, -0.006);
  // Sigara ekseni (+X filtre ucu avuç/ağız yönü -Y, kor ucu dışa-yukarı +Z/+Y)
  cigGroup.rotation.set(0.15, 0.20, -1.25);
  cigGroup.scale.setScalar(HAND_INV_SCALE);

  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0052, 0.0052, 0.028, 10),
    new THREE.MeshLambertMaterial({ map: cigFilterTex, color: 0xd9964c })
  );
  cigFilter.rotation.z = Math.PI / 2;
  cigFilter.position.x = -0.022;
  cigGroup.add(cigFilter);

  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0052, 0.0052, 0.064, 10),
    new THREE.MeshLambertMaterial({ color: 0xf4efe6 })
  );
  cigPaper.rotation.z = Math.PI / 2;
  cigPaper.position.x = 0.024;
  cigGroup.add(cigPaper);

  const cigAsh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0050, 0.0052, 0.010, 8),
    new THREE.MeshLambertMaterial({ color: 0x45454a })
  );
  cigAsh.rotation.z = Math.PI / 2;
  cigAsh.position.x = 0.061;
  cigGroup.add(cigAsh);

  const cigEmberMat = new THREE.MeshBasicMaterial({ color: 0xff5a14 });
  const cigEmber = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 8, 8), cigEmberMat);
  cigEmber.position.x = 0.067;
  cigGroup.add(cigEmber);

  // --- GERÇEK GHOST RIDER SOL AVUÇ İÇİNE TAKILACAK WHITE HORSE VİSKİ ŞİŞESİ ---
  const bottleGroup = new THREE.Group();
  // LeftHand avuç içi: X=0.115 (avuç ortası), Y=-0.040, Z=-0.048 (avuç içi -Z yönü)
  // LeftHand lokal +Z dünya yukarı (+Y) olduğu için şişenin +Y boyunu +Z'ye çeviriyoruz (rotation.x = +PI/2)!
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

        // Sol elde 15 cm gerçekçi şişe (etiket net görünür, avuçta tam durur!)
        const handModel = sceneObj.clone();
        handModel.scale.set(0.064, 0.075, 0.064);
        handModel.position.set(0, 0.015, 0);
        bottleGroup.add(handModel);

        // Yan koltukta 18.5 cm şişe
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
    const tobaccoTex = texLoader.load('./models/cig/tobacco.jpg');
    tobaccoTex.colorSpace = THREE.SRGBColorSpace;

    const caseMat = new THREE.MeshLambertMaterial({ map: caseTex });
    const stickerMat = new THREE.MeshLambertMaterial({ map: stickerTex });
    const innerMat = new THREE.MeshLambertMaterial({ color: 0xe6e0d4 });
    const filtMat = new THREE.MeshLambertMaterial({ map: cigFilterTex, color: 0xd9964c });
    const tobMat = new THREE.MeshLambertMaterial({ map: tobaccoTex });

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
  // 4. TAM VÜCUT GERÇEK 3D GHOST RIDER (calculateInverses + FPS FULL-BODY KOLLAR!)
  // =========================================================================
  const driverGroup = new THREE.Group();
  // z = 0.08 -> gerçek Ghost Rider elleri tam z = -0.32 direksiyon simidinde!
  driverGroup.position.set(-0.36, 0.56, 0.08);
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

  // Kemik & Poz Referansları (Slerp animasyonları için önceden hesaplanmış Quaternion'lar!)
  let ghostBones = null;
  let ghostPoses = null;
  let fingerCurlBones = [];
  let fingerRestQuats = [];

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

        // KRİTİK DÜZELTME: Bozuk FBX boneInverses matrisini gerçek geometriyle %100 eşitle!
        fbx.updateMatrixWorld(true);
        if (mainMesh && mainMesh.skeleton) {
          mainMesh.skeleton.calculateInverses();
          mainMesh.bind(mainMesh.skeleton, mainMesh.matrixWorld);
        }

        // driverGroup içine yerleştir: rotation.y = PI (yüz tam -Z ileri!), scale = 1.90
        const grWrap = new THREE.Group();
        grWrap.rotation.y = Math.PI;
        grWrap.scale.setScalar(1.90);
        grWrap.add(fbx);
        driverGroup.add(grWrap);

        // Hips kemiğini driverGroup lokal (0, 0, 0) noktasına tam oturt!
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

        // 2. DİREKSİYON SÜRÜŞ POZU (Node.js ile doğrulandı: Eller tam direksiyon simidinde!)
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(0, 0, 1), -0.72);
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(0, 1, 0), -1.28);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.18);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.15);

        rotateBoneWorld(driverGroup, bones.RightArm, new THREE.Vector3(0, 0, 1), 0.72);
        rotateBoneWorld(driverGroup, bones.RightArm, new THREE.Vector3(0, 1, 0), 1.28);
        rotateBoneWorld(driverGroup, bones.RightForeArm, new THREE.Vector3(0, 1, 0), 0.18);
        rotateBoneWorld(driverGroup, bones.RightForeArm, new THREE.Vector3(1, 0, 0), 0.15);

        // Sağ el parmaklarını direksiyonu kavrar gibi hafif kıvır
        for (const fn of ['RightHandIndex1','RightHandIndex2','RightHandMiddle1','RightHandMiddle2','RightHandRing1','RightHandRing2','RightHandPinky1','RightHandPinky2']) {
          if (bones[fn]) bones[fn].rotation.y -= 0.45;
        }

        // Sol el parmaklarını kaydet (sigara / şişe tutuşuna göre dinamik kıvrılacak!)
        const leftFingerNames = [
          'LeftHandIndex1','LeftHandIndex2','LeftHandMiddle1','LeftHandMiddle2',
          'LeftHandRing1','LeftHandRing2','LeftHandPinky1','LeftHandPinky2',
          'LeftHandThumb1','LeftHandThumb2'
        ];
        fingerCurlBones = leftFingerNames.map((n) => bones[n]).filter(Boolean);
        fingerRestQuats = fingerCurlBones.map((b) => b.quaternion.clone());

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

        // --- ÖNCEDEN HESAPLANMIŞ SOL KOL ANIMASYON POZLARI (NODE-VERIFIED QUATERNIONLAR!) ---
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

        const drivePose = snapLeft();
        const rightDrivePose = {
          arm: bones.RightArm.quaternion.clone(),
          fore: bones.RightForeArm.quaternion.clone(),
        };

        // SMOKE POSE: LeftHand -> [-0.424, 1.016, -0.018], Index1 -> [-0.328, 0.988, -0.001] (tam ağızda!)
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(1, 0, 0), 0.25);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -1.15);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.55);
        rotateBoneWorld(driverGroup, bones.LeftHand, new THREE.Vector3(0, 0, 1), -0.35);
        const smokePose = snapLeft();

        // DRINK GRAB POSE: Koltuğa uzanıp şişeyi alma
        applyLeft(drivePose);
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(1, 0, 0), -0.45);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.55);
        const drinkGrabPose = snapLeft();

        // DRINK RAISE POSE: Şişeyi dik şekilde kameranın sol-önüne kaldırma [-0.453, 0.998, -0.135]
        applyLeft(drivePose);
        rotateBoneWorld(driverGroup, bones.LeftArm, new THREE.Vector3(1, 0, 0), 0.12);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.70);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.35);
        const drinkRaisePose = snapLeft();

        // DRINK SIP POSE: Şişeyi ağza yaklaştırıp tabanını yukarı kaldırarak yudumlama!
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(0, 1, 0), -0.45);
        rotateBoneWorld(driverGroup, bones.LeftForeArm, new THREE.Vector3(1, 0, 0), 0.30);
        rotateBoneWorld(driverGroup, bones.LeftHand, new THREE.Vector3(1, 0, 0), -0.85);
        const drinkSipPose = snapLeft();

        // Başlangıç pozuna (drivePose) dön
        applyLeft(drivePose);

        ghostBones = bones;
        ghostPoses = {
          drive: drivePose,
          rightDrive: rightDrivePose,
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
  // GERÇEK GHOST RIDER FPS KAFA GİZLEME & SOL KOL / PARMAK ANİMASYON MOTORU
  // =========================================================================
  const tmpTipWorld = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpSteerQ = new THREE.Quaternion();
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

  function setHeadlightEmissive(on) {
    for (const m of glbLampMaterials) m.emissiveIntensity = on ? 3.5 : 0.0;
  }

  function setSeatBottleVisible(vis) {
    seatBottleGroup.visible = vis;
  }

  /**
   * Full-Body First Person Modu:
   * - isFps = true (Kokpit): Gerçek Ghost Rider'ın vücudu + kolları + elleri AÇIK, sadece kafası ve şapkası gizli!
   * - isFps = false (Dış Takip / Sinematik): Kafa + kovboy şapkası + alev tacı AÇIK!
   */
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

  function slerpPose(poseA, poseB, alpha) {
    ghostBones.LeftArm.quaternion.slerpQuaternions(poseA.arm, poseB.arm, alpha);
    ghostBones.LeftForeArm.quaternion.slerpQuaternions(poseA.fore, poseB.fore, alpha);
    ghostBones.LeftHand.quaternion.slerpQuaternions(poseA.hand, poseB.hand, alpha);
  }

  function applyFingerGrip(mode) {
    // mode: 'drive' | 'smoke' | 'bottle'
    for (let i = 0; i < fingerCurlBones.length; i++) {
      const b = fingerCurlBones[i];
      b.quaternion.copy(fingerRestQuats[i]);
      const name = b.name;
      let curl = 0.35;
      if (mode === 'smoke') {
        // İşaret ve orta parmak sigarayı düz tutar, yüzük ve serçe parmak kapalı!
        if (name.includes('Index') || name.includes('Middle')) curl = 0.08;
        else if (name.includes('Thumb')) curl = 0.25;
        else curl = 0.95;
      } else if (mode === 'bottle') {
        // Tüm parmaklar White Horse şişesinin gövdesini sıkıca sarar!
        curl = name.includes('Thumb') ? 0.55 : 0.82;
      }
      tmpEuler.set(0, 0, -curl);
      tmpFingerQ.setFromEuler(tmpEuler);
      b.quaternion.multiply(tmpFingerQ);
    }
  }

  let idleSmokeAccum = 0;

  /**
   * Gerçek Ghost Rider kollarını direksiyon açısı + Sigara (F) / Viski (G) aksiyonuna göre günceller!
   */
  function updateDriverArms(dt, steerAngle, action, tNorm) {
    if (!ghostBones || !ghostPoses) return;

    // Sağ kol her zaman direksiyonda hafifçe direksiyonla birlikte oynar
    ghostBones.RightArm.quaternion.copy(ghostPoses.rightDrive.arm);
    ghostBones.RightForeArm.quaternion.copy(ghostPoses.rightDrive.fore);
    tmpEuler.set(steerAngle * 0.14, 0, -steerAngle * 0.08);
    tmpSteerQ.setFromEuler(tmpEuler);
    ghostBones.RightArm.quaternion.multiply(tmpSteerQ);

    if (action === 'idle') {
      slerpPose(ghostPoses.drive, ghostPoses.drive, 0);
      tmpEuler.set(-steerAngle * 0.14, 0, -steerAngle * 0.08);
      tmpSteerQ.setFromEuler(tmpEuler);
      ghostBones.LeftArm.quaternion.multiply(tmpSteerQ);
      applyFingerGrip('smoke');

      cigEmberMat.color.setHex(0xff5a14);

      // Boşta sürerken gerçek sigara ucundan ince duman süzülür!
      idleSmokeAccum += dt;
      if (idleSmokeAccum > 0.34) {
        idleSmokeAccum = 0;
        cigEmber.getWorldPosition(tmpTipWorld);
        bodyGroup.worldToLocal(tmpTipWorld);
        spawnSmokePuff(tmpTipWorld, 1, false);
      }
    } else if (action === 'smoke') {
      applyFingerGrip('smoke');
      if (tNorm < 0.30) {
        slerpPose(ghostPoses.drive, ghostPoses.smoke, smoothstep01(tNorm / 0.30));
      } else if (tNorm < 0.64) {
        slerpPose(ghostPoses.smoke, ghostPoses.smoke, 1);
      } else {
        slerpPose(ghostPoses.smoke, ghostPoses.drive, smoothstep01((tNorm - 0.64) / 0.36));
      }
      const inhaling = tNorm >= 0.28 && tNorm <= 0.62;
      cigEmberMat.color.setHex(inhaling ? 0xffc838 : 0xff5a14);
    } else if (action === 'drink') {
      applyFingerGrip('bottle');
      if (tNorm < 0.16) {
        slerpPose(ghostPoses.drive, ghostPoses.drinkGrab, smoothstep01(tNorm / 0.16));
      } else if (tNorm < 0.38) {
        slerpPose(ghostPoses.drinkGrab, ghostPoses.drinkRaise, smoothstep01((tNorm - 0.16) / 0.22));
      } else if (tNorm < 0.72) {
        const sipArc = Math.sin(((tNorm - 0.38) / 0.34) * Math.PI);
        slerpPose(ghostPoses.drinkRaise, ghostPoses.drinkSip, sipArc);
      } else if (tNorm < 0.88) {
        slerpPose(ghostPoses.drinkRaise, ghostPoses.drinkGrab, smoothstep01((tNorm - 0.72) / 0.16));
      } else {
        slerpPose(ghostPoses.drinkGrab, ghostPoses.drive, smoothstep01((tNorm - 0.88) / 0.12));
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
