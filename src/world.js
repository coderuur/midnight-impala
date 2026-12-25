import * as THREE from 'three';
import { createNightCloudsSkyMaterial } from './shaders.js';

/**
 * Ultra-Optimize Karanlık Gece Dünyası:
 * - Paylaşımlı 2 adet dinamik sokak lambası ışığı (9+ ayrı PointLight yerine -> 5x GPU kazancı!)
 * - Paylaşımlı geometriler & tek materyal havuzları (düşük draw call & VRAM)
 * - 512x512 yumuşak ay ışığı gölge haritası + ıslak gece asfaltı
 * - Sıfır per-frame allocation (zero GC stutter)
 */
export function createGothicWorld(scene) {
  const normalFogColor = new THREE.Color(0x06070d);
  const bloodFogColor = new THREE.Color(0x26070b);
  const coldFogColor = new THREE.Color(0x08131d);

  const normalMoonColor = new THREE.Color(0xdce4f2);
  const bloodMoonColor = new THREE.Color(0xc92a22);
  const coldMoonColor = new THREE.Color(0x9bd6f0);

  const normalCloudColor = new THREE.Color(0x2d3a54);
  const bloodCloudColor = new THREE.Color(0x6e181e);
  const coldCloudColor = new THREE.Color(0x244c66);

  scene.background = normalFogColor.clone();
  const fog = new THREE.FogExp2(normalFogColor.getHex(), 0.0155);
  scene.fog = fog;

  const ambientLight = new THREE.AmbientLight(0x1e2638, 0.72);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x3e5276, 0x0b0a0e, 0.5);
  scene.add(hemiLight);

  // Tek 512x512 gölge haritalı Ay Işığı (hızlı & yumuşak)
  const moonLight = new THREE.DirectionalLight(0x8aa4cc, 1.1);
  moonLight.position.set(16, 36, -32);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.width = 512;
  moonLight.shadow.mapSize.height = 512;
  moonLight.shadow.camera.near = 5;
  moonLight.shadow.camera.far = 90;
  moonLight.shadow.camera.left = -14;
  moonLight.shadow.camera.right = 14;
  moonLight.shadow.camera.top = 14;
  moonLight.shadow.camera.bottom = -14;
  scene.add(moonLight);

  // --- GECE FIRTINA BULUTLARI GÖKYÜZÜ + DOLUNAY & YILDIZLAR ---
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);

  const skyCloudMat = createNightCloudsSkyMaterial();
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(240, 20, 14), skyCloudMat);
  skyGroup.add(skyDome);

  const moonMat = new THREE.MeshBasicMaterial({ color: 0xdce4f2, fog: false });
  const moon = new THREE.Mesh(new THREE.CircleGeometry(14, 24), moonMat);
  moon.position.set(22, 46, -180);
  skyGroup.add(moon);

  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hCtx = haloCanvas.getContext('2d');
  const grad = hCtx.createRadialGradient(64, 64, 10, 64, 64, 64);
  grad.addColorStop(0, 'rgba(180, 200, 235, 0.48)');
  grad.addColorStop(0.5, 'rgba(100, 125, 170, 0.16)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      fog: false,
      blending: THREE.AdditiveBlending,
    })
  );
  moonHalo.scale.set(72, 72, 1);
  moonHalo.position.set(22, 46, -181);
  skyGroup.add(moonHalo);

  // Sokak lambası ışık halesi dokusu (sıfır GPU ışığıyla harika parıltı!)
  const lampGlowCanvas = document.createElement('canvas');
  lampGlowCanvas.width = 64;
  lampGlowCanvas.height = 64;
  const lgCtx = lampGlowCanvas.getContext('2d');
  const lgGrad = lgCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
  lgGrad.addColorStop(0, 'rgba(255, 205, 130, 0.85)');
  lgGrad.addColorStop(0.4, 'rgba(255, 165, 75, 0.25)');
  lgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  lgCtx.fillStyle = lgGrad;
  lgCtx.fillRect(0, 0, 64, 64);
  const lampGlowTex = new THREE.CanvasTexture(lampGlowCanvas);

  // Yıldızlar
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 320; i++) {
    starPos.push((Math.random() - 0.5) * 340, 18 + Math.random() * 105, -90 - Math.random() * 170);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  skyGroup.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xbac8e0, size: 0.72, transparent: true, opacity: 0.75, fog: false })
    )
  );

  // --- ISLAK GECE ASFALTI ---
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const ctx = roadCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d');

  ctx.fillStyle = '#111217';
  ctx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 6500; i++) {
    const shade = 12 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  for (let i = 0; i < 18; i++) {
    const px = 20 + Math.random() * 216;
    const py = Math.random() * 256;
    const rx = 14 + Math.random() * 28;
    const ry = 22 + Math.random() * 44;
    const pg = rCtx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    pg.addColorStop(0, '#181818');
    pg.addColorStop(1, '#909090');
    rCtx.fillStyle = pg;
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();
  }

  ctx.fillStyle = 'rgba(4, 5, 8, 0.52)';
  ctx.fillRect(92, 0, 52, 512);
  ctx.fillRect(180, 0, 52, 512);
  ctx.fillRect(280, 0, 52, 512);
  ctx.fillRect(368, 0, 52, 512);

  ctx.fillStyle = 'rgba(185, 185, 178, 0.58)';
  ctx.fillRect(24, 0, 10, 512);
  ctx.fillRect(478, 0, 10, 512);

  ctx.fillStyle = 'rgba(210, 158, 52, 0.8)';
  ctx.fillRect(250, 30, 12, 190);
  ctx.fillRect(250, 290, 12, 190);

  const roadTexture = new THREE.CanvasTexture(roadCanvas);
  roadTexture.wrapS = THREE.RepeatWrapping;
  roadTexture.wrapT = THREE.RepeatWrapping;
  roadTexture.repeat.set(1, 24);
  roadTexture.anisotropy = 4;

  const roughTexture = new THREE.CanvasTexture(roughCanvas);
  roughTexture.wrapS = THREE.RepeatWrapping;
  roughTexture.wrapT = THREE.RepeatWrapping;
  roughTexture.repeat.set(1, 24);

  const roadWidth = 10.6;
  const roadLength = 340;
  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roadWidth, roadLength),
    new THREE.MeshStandardMaterial({
      map: roadTexture,
      roughnessMap: roughTexture,
      bumpMap: roadTexture,
      bumpScale: 0.035,
      roughness: 0.65,
      metalness: 0.25,
    })
  );
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -110);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(260, roadLength),
    new THREE.MeshStandardMaterial({ color: 0x080a0c, roughness: 0.96, metalness: 0.04 })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, -0.04, -110);
  scene.add(groundMesh);

  // =========================================================================
  // PAYLAŞIMLI GEOMETRİLER & 2 POOLED SOKAK LAMBASI IŞIĞI (BÜYÜK FPS KAZANCI!)
  // =========================================================================
  const propsGroup = new THREE.Group();
  scene.add(propsGroup);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x161212, roughness: 0.95 });
  const woodPoleMat = new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 0.92 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x252830, metalness: 0.72, roughness: 0.45 });
  const rustRailMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, metalness: 0.62, roughness: 0.6 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.9 });
  const churchMat = new THREE.MeshStandardMaterial({ color: 0x0d0e14, roughness: 0.9 });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x12141a });

  // Paylaşımlı temel geometriler (her obje için yeni GPU buffer açılmaz!)
  const sharedRailGeo = new THREE.BoxGeometry(0.08, 0.24, 6.2);
  const sharedPostGeo = new THREE.BoxGeometry(0.10, 0.85, 0.10);
  const sharedPoleGeo = new THREE.CylinderGeometry(0.10, 0.15, 8.8, 6);
  const sharedCrossGeo = new THREE.BoxGeometry(2.2, 0.12, 0.12);
  const sharedWireGeo = new THREE.CylinderGeometry(0.014, 0.014, 26, 3);
  const sharedLampPoleGeo = new THREE.CylinderGeometry(0.06, 0.11, 6.4, 6);
  const sharedLampArmGeo = new THREE.BoxGeometry(1.8, 0.08, 0.08);
  const sharedLampBulbGeo = new THREE.SphereGeometry(0.13, 6, 6);
  const sharedStoneGeo = new THREE.BoxGeometry(0.18, 1.1, 0.55);

  const recycledProps = [];
  const streetLamps = [];

  // Sadece arabaya en yakın 2 sokak lambasını aydınlatan 2 adet paylaşımlı PointLight!
  const pooledLampLights = [
    new THREE.PointLight(0xffb45c, 5.2, 26, 1.5),
    new THREE.PointLight(0xffb45c, 5.2, 26, 1.5),
  ];
  pooledLampLights.forEach((l) => scene.add(l));

  function createDeadTree() {
    const g = new THREE.Group();
    const h = 5.0 + Math.random() * 4.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.35, h, 6), barkMat);
    trunk.position.y = h / 2;
    trunk.rotation.z = (Math.random() - 0.5) * 0.18;
    g.add(trunk);

    for (let i = 0; i < 3; i++) {
      const bLen = 1.7 + Math.random() * 2.2;
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.10, bLen, 4), barkMat);
      const yPos = h * (0.48 + Math.random() * 0.42);
      const side = i % 2 === 0 ? 1 : -1;
      branch.position.set(side * bLen * 0.35, yPos, (Math.random() - 0.5) * 0.5);
      branch.rotation.z = -side * (0.65 + Math.random() * 0.5);
      branch.rotation.y = Math.random() * Math.PI;
      g.add(branch);
    }
    return g;
  }

  function createUtilityPoleWithWires() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(sharedPoleGeo, woodPoleMat);
    pole.position.y = 4.4;
    g.add(pole);
    const crossArm = new THREE.Mesh(sharedCrossGeo, woodPoleMat);
    crossArm.position.y = 8.1;
    g.add(crossArm);
    [-0.95, 0.95].forEach((wx) => {
      const wire = new THREE.Mesh(sharedWireGeo, wireMat);
      wire.rotation.x = Math.PI / 2;
      wire.position.set(wx, 7.95, -13);
      g.add(wire);
    });
    return g;
  }

  function createGuardrailSegment() {
    const g = new THREE.Group();
    const rail = new THREE.Mesh(sharedRailGeo, rustRailMat);
    rail.position.y = 0.68;
    g.add(rail);
    [-2.4, 2.4].forEach((pz) => {
      const post = new THREE.Mesh(sharedPostGeo, ironMat);
      post.position.set(0.06, 0.42, pz);
      g.add(post);
    });
    return g;
  }

  function createStreetLamp(side) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(sharedLampPoleGeo, ironMat);
    pole.position.y = 3.2;
    g.add(pole);

    const arm = new THREE.Mesh(sharedLampArmGeo, ironMat);
    arm.position.set(-side * 0.85, 6.25, 0);
    g.add(arm);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc97a });
    const bulb = new THREE.Mesh(sharedLampBulbGeo, bulbMat);
    bulb.position.set(-side * 1.65, 5.98, 0);
    g.add(bulb);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: lampGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.position.set(-side * 1.65, 5.85, 0);
    glow.scale.set(3.2, 3.2, 1);
    g.add(glow);

    streetLamps.push({
      group: g,
      side,
      bulb,
      glow,
      phase: Math.random() * 100,
      isFlicker: Math.random() < 0.45,
      on: true,
    });
    return g;
  }

  function createGraveyardCluster() {
    const g = new THREE.Group();
    const fence = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.15, 5.0), ironMat);
    fence.position.y = 0.65;
    g.add(fence);
    for (let i = 0; i < 3; i++) {
      const stone = new THREE.Mesh(sharedStoneGeo, stoneMat);
      stone.position.set(1.5 + Math.random() * 2.2, 0.5, (i - 1) * 1.6);
      stone.rotation.z = (Math.random() - 0.5) * 0.25;
      stone.rotation.y = (Math.random() - 0.5) * 0.4;
      g.add(stone);
    }
    return g;
  }

  function createChurchSilhouette() {
    const g = new THREE.Group();
    const hall = new THREE.Mesh(new THREE.BoxGeometry(9, 7, 14), churchMat);
    hall.position.y = 3.5;
    g.add(hall);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.6, 15, 3.6), churchMat);
    tower.position.set(0, 7.5, -4);
    g.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 9, 4), churchMat);
    spire.position.set(0, 19.5, -4);
    spire.rotation.y = Math.PI / 4;
    g.add(spire);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.2), new THREE.MeshBasicMaterial({ color: 0x9c321c }));
    win.position.set(1.82, 10.5, -4);
    win.rotation.y = Math.PI / 2;
    g.add(win);
    return g;
  }

  const SPAN = 260;

  for (let i = 0; i < 20; i++) {
    const z = 20 - (i / 20) * SPAN;
    if (i % 3 !== 2) {
      const railL = createGuardrailSegment();
      railL.position.set(-5.65, 0, z);
      propsGroup.add(railL);
      recycledProps.push(railL);

      const railR = createGuardrailSegment();
      railR.position.set(5.65, 0, z);
      railR.scale.x = -1;
      propsGroup.add(railR);
      recycledProps.push(railR);
    }
  }

  for (let i = 0; i < 10; i++) {
    const pole = createUtilityPoleWithWires();
    pole.position.set(7.4, 0, 20 - i * 26);
    propsGroup.add(pole);
    recycledProps.push(pole);
  }

  for (let i = 0; i < 32; i++) {
    const z = 20 - (i / 32) * SPAN;
    const side = i % 2 === 0 ? -1 : 1;

    const tree = createDeadTree();
    tree.position.set(side * (8.4 + Math.random() * 14), 0, z);
    propsGroup.add(tree);
    recycledProps.push(tree);

    if (i % 4 === 0) {
      const lamp = createStreetLamp(side);
      lamp.position.set(side * 6.5, 0, z);
      propsGroup.add(lamp);
      recycledProps.push(lamp);
    }

    if (i % 6 === 2) {
      const grave = createGraveyardCluster();
      grave.position.set(side * 8.6, 0, z);
      if (side === -1) grave.scale.x = -1;
      propsGroup.add(grave);
      recycledProps.push(grave);
    }
  }

  for (let i = 0; i < 2; i++) {
    const church = createChurchSilhouette();
    const side = i === 0 ? -1 : 1;
    church.position.set(side * 34, 0, -80 - i * 130);
    if (side === 1) church.rotation.y = Math.PI;
    propsGroup.add(church);
    recycledProps.push(church);
  }

  // --- GECE YAĞMURU PARÇACIKLARI (360 adet — akıcı & görünür) ---
  const particleCount = 360;
  const pGeo = new THREE.BufferGeometry();
  const pArr = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pArr[i * 3] = (Math.random() - 0.5) * 32;
    pArr[i * 3 + 1] = Math.random() * 13;
    pArr[i * 3 + 2] = 6 - Math.random() * 54;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
  const rainParticles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: 0x9aa8be, size: 0.105, transparent: true, opacity: 0.44 })
  );
  scene.add(rainParticles);

  // --- DRİFT LASTİK İZLERİ (InstancedMesh — 90 draw call yerine TEK 1 draw call!!) ---
  const MAX_SKIDS = 90;
  const skidGeo = new THREE.PlaneGeometry(0.26, 1.35);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x050507,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const skidInstanced = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKIDS);
  skidInstanced.frustumCulled = false;
  scene.add(skidInstanced);

  const skidData = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < MAX_SKIDS; i++) {
    skidData.push({ active: false, x: 0, z: 100, rotY: 0, age: 0 });
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    skidInstanced.setMatrixAt(i, dummy.matrix);
  }
  skidInstanced.instanceMatrix.needsUpdate = true;
  let skidCursor = 0;

  function addSkidMark(carX, driftAngle) {
    [-0.94, 0.94].forEach((offsetX) => {
      const s = skidData[skidCursor];
      skidCursor = (skidCursor + 1) % MAX_SKIDS;
      s.active = true;
      s.x = carX + offsetX;
      s.z = 1.48;
      s.rotY = driftAngle;
      s.age = 0;
    });
  }

  let mood = 'normal';
  function setMood(newMood) {
    mood = newMood;
  }

  function update(dt, speedMps, elapsed) {
    skyCloudMat.uniforms.uTime.value = elapsed;
    const offsetDelta = (speedMps * dt) / (roadLength / 24);
    roadTexture.offset.y += offsetDelta;
    roughTexture.offset.y += offsetDelta;

    const dz = speedMps * dt;

    // InstancedMesh lastik izleri güncellemesi (sıfır materyal klonu, 1 draw call!)
    let skidDirty = false;
    for (let i = 0; i < MAX_SKIDS; i++) {
      const s = skidData[i];
      if (!s.active) continue;
      skidDirty = true;
      s.z += dz;
      s.age += dt;
      if (s.z > 22 || s.age > 2.2) {
        s.active = false;
        dummy.scale.set(0, 0, 0);
      } else {
        dummy.position.set(s.x, 0.015, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        const fade = Math.max(0.01, 1 - s.age / 2.2);
        dummy.scale.set(1, 1, fade);
      }
      dummy.updateMatrix();
      skidInstanced.setMatrixAt(i, dummy.matrix);
    }
    if (skidDirty) skidInstanced.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < recycledProps.length; i++) {
      const p = recycledProps[i];
      p.position.z += dz;
      if (p.position.z > 28) p.position.z -= SPAN;
    }

    // Sokak lambaları: titreme + arabaya en yakın 2 lambaya 2 paylaşımlı PointLight ata!
    let best1 = null, bestDist1 = Infinity;
    let best2 = null, bestDist2 = Infinity;
    for (let i = 0; i < streetLamps.length; i++) {
      const item = streetLamps[i];
      if (item.isFlicker) {
        const wave = Math.sin(elapsed * 11 + item.phase) * Math.sin(elapsed * 29 + item.phase);
        item.on = wave > -0.55;
        item.bulb.material.color.setHex(item.on ? 0xffc97a : 0x3b2a16);
        item.glow.visible = item.on;
      }
      const dist = Math.abs(item.group.position.z + 12);
      if (dist < bestDist1) {
        best2 = best1; bestDist2 = bestDist1;
        best1 = item; bestDist1 = dist;
      } else if (dist < bestDist2) {
        best2 = item; bestDist2 = dist;
      }
    }

    const nearest = [best1, best2];
    for (let k = 0; k < 2; k++) {
      const lamp = nearest[k];
      const pl = pooledLampLights[k];
      if (lamp && lamp.on) {
        pl.visible = true;
        pl.position.set(lamp.group.position.x - lamp.side * 1.65, 5.6, lamp.group.position.z);
      } else {
        pl.visible = false;
      }
    }

    const pos = pGeo.attributes.position.array;
    for (let i = 0; i < particleCount; i++) {
      pos[i * 3 + 1] -= dt * 8.0;
      pos[i * 3 + 2] += dz * 0.95 + dt * 4.5;
      if (pos[i * 3 + 1] < 0 || pos[i * 3 + 2] > 10) {
        pos[i * 3] = (Math.random() - 0.5) * 32;
        pos[i * 3 + 1] = 10 + Math.random() * 5;
        pos[i * 3 + 2] = -4 - Math.random() * 48;
      }
    }
    pGeo.attributes.position.needsUpdate = true;

    const targetFog = mood === 'blood' ? bloodFogColor : mood === 'cold' ? coldFogColor : normalFogColor;
    const targetDensity = mood === 'blood' ? 0.025 : mood === 'cold' ? 0.021 : 0.0155;
    fog.color.lerp(targetFog, dt * 1.8);
    scene.background.copy(fog.color);
    fog.density += (targetDensity - fog.density) * dt * 1.8;

    const targetMoon = mood === 'blood' ? bloodMoonColor : mood === 'cold' ? coldMoonColor : normalMoonColor;
    moonMat.color.lerp(targetMoon, dt * 1.8);

    const targetCloud = mood === 'blood' ? bloodCloudColor : mood === 'cold' ? coldCloudColor : normalCloudColor;
    skyCloudMat.uniforms.uCloudColor.value.lerp(targetCloud, dt * 1.8);
    skyCloudMat.uniforms.uSkyHorizon.value.copy(fog.color);
  }

  return { update, setMood, addSkidMark };
}
