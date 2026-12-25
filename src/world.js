import * as THREE from 'three';
import { createNightCloudsSkyMaterial } from './shaders.js';

/**
 * Karanlık Gece Dünyası:
 * - Dinamik gölgelendirme (Ay ışığı + yol/obje gölgeleri)
 * - Islak asfalt dokusu (color + bump + roughness haritaları)
 * - Dolunay, yıldızlar, yoğun sis, gece yağmuru
 * - Yol korkulukları, ahşap telefon direkleri + sarkan teller, ölü ağaçlar, titreyen sokak lambaları, mezarlıklar, kilise siluetleri
 */
export function createGothicWorld(scene) {
  const normalFogColor = new THREE.Color(0x06070d);
  const bloodFogColor = new THREE.Color(0x26070b);
  const coldFogColor = new THREE.Color(0x08131d);

  scene.background = normalFogColor.clone();
  const fog = new THREE.FogExp2(normalFogColor.getHex(), 0.0155);
  scene.fog = fog;

  // Gece ay ışığı & ortam ışığı (gölgelendirme ile)
  const ambientLight = new THREE.AmbientLight(0x1e2638, 0.65);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x3a4d70, 0x0b0a0e, 0.45);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x8aa4cc, 1.05);
  moonLight.position.set(20, 44, -55);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.width = 1024;
  moonLight.shadow.mapSize.height = 1024;
  moonLight.shadow.camera.near = 5;
  moonLight.shadow.camera.far = 150;
  moonLight.shadow.camera.left = -28;
  moonLight.shadow.camera.right = 28;
  moonLight.shadow.camera.top = 28;
  moonLight.shadow.camera.bottom = -28;
  scene.add(moonLight);

  // --- GECE FIRTINA BULUTLARI GÖKYÜZÜ KUBBESİ (clouds2D.shader GLSL port) + DOLUNAY & YILDIZLAR ---
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);

  const skyCloudMat = createNightCloudsSkyMaterial();
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), skyCloudMat);
  skyGroup.add(skyDome);

  const moonMat = new THREE.MeshBasicMaterial({ color: 0xdce4f2, fog: false });
  const moon = new THREE.Mesh(new THREE.CircleGeometry(14, 32), moonMat);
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

  // Yıldızlar
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 460; i++) {
    starPos.push((Math.random() - 0.5) * 360, 18 + Math.random() * 110, -90 - Math.random() * 180);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  skyGroup.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xbac8e0, size: 0.72, transparent: true, opacity: 0.75, fog: false })
    )
  );

  // --- ISLAK GECE ASFALTI (COLOR + BUMP + ROUGHNESS HARİTALARI) ---
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const ctx = roadCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d');

  ctx.fillStyle = '#111217';
  ctx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, 512, 512);

  // Asfalt pütürleri & çatlaklar
  for (let i = 0; i < 8000; i++) {
    const shade = 12 + Math.floor(Math.random() * 24);
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Islak su birikintisi yamaları (düşük roughness = farlarda canlı gece yansıması!)
  for (let i = 0; i < 22; i++) {
    const px = 40 + Math.random() * 432;
    const py = Math.random() * 512;
    const rx = 25 + Math.random() * 55;
    const ry = 40 + Math.random() * 90;
    const pg = rCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    pg.addColorStop(0, '#181818'); // ayna gibi ıslak
    pg.addColorStop(1, '#909090');
    rCtx.fillStyle = pg;
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Lastik izleri
  ctx.fillStyle = 'rgba(4, 5, 8, 0.52)';
  ctx.fillRect(92, 0, 52, 512);
  ctx.fillRect(180, 0, 52, 512);
  ctx.fillRect(280, 0, 52, 512);
  ctx.fillRect(368, 0, 52, 512);

  // Kenar beyaz çizgiler + orta sarı kesikli çizgi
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
  roadTexture.anisotropy = 8;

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
      bumpScale: 0.04,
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
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // =========================================================================
  // DETAYLI YOL KENARI OBJELERİ (GÖLGELİ, SONSUZ DÖNGÜSEL HAVUZ)
  // =========================================================================
  const propsGroup = new THREE.Group();
  scene.add(propsGroup);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x161212, roughness: 0.95 });
  const woodPoleMat = new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 0.92 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x252830, metalness: 0.72, roughness: 0.45 });
  const rustRailMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, metalness: 0.62, roughness: 0.6 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.9 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffc97a });
  const churchMat = new THREE.MeshStandardMaterial({ color: 0x0d0e14, roughness: 0.9 });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x12141a });

  const recycledProps = [];
  const flickeringLamps = [];

  function createDeadTree() {
    const g = new THREE.Group();
    const h = 4.8 + Math.random() * 5.0;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.36, h, 8), barkMat);
    trunk.position.y = h / 2;
    trunk.rotation.z = (Math.random() - 0.5) * 0.18;
    trunk.castShadow = true;
    g.add(trunk);

    const branchCount = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < branchCount; i++) {
      const bLen = 1.6 + Math.random() * 2.4;
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.11, bLen, 6), barkMat);
      const yPos = h * (0.45 + Math.random() * 0.45);
      const side = i % 2 === 0 ? 1 : -1;
      branch.position.set(side * bLen * 0.35, yPos, (Math.random() - 0.5) * 0.6);
      branch.rotation.z = -side * (0.65 + Math.random() * 0.55);
      branch.rotation.y = Math.random() * Math.PI;
      branch.castShadow = true;
      g.add(branch);
    }
    return g;
  }

  function createUtilityPoleWithWires() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 8.8, 8), woodPoleMat);
    pole.position.y = 4.4;
    pole.castShadow = true;
    g.add(pole);

    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), woodPoleMat);
    crossArm.position.y = 8.1;
    g.add(crossArm);

    // Bir sonraki direğe doğru uzanan sarkan elektrik/telefon telleri
    [-0.95, 0.95].forEach((wx) => {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 26, 4), wireMat);
      wire.rotation.x = Math.PI / 2;
      wire.position.set(wx, 7.95, -13);
      g.add(wire);
    });
    return g;
  }

  function createGuardrailSegment() {
    const g = new THREE.Group();
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 6.2), rustRailMat);
    rail.position.y = 0.68;
    rail.castShadow = true;
    rail.receiveShadow = true;
    g.add(rail);

    [-2.5, 0, 2.5].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.85, 0.10), ironMat);
      post.position.set(0.06, 0.42, pz);
      post.castShadow = true;
      g.add(post);
    });
    return g;
  }

  function createStreetLamp(side) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 6.4, 8), ironMat);
    pole.position.y = 3.2;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.08), ironMat);
    arm.position.set(-side * 0.85, 6.25, 0);
    g.add(arm);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.25, 8), ironMat);
    head.position.set(-side * 1.65, 6.12, 0);
    g.add(head);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), lampBulbMat.clone());
    bulb.position.set(-side * 1.65, 5.98, 0);
    g.add(bulb);

    const light = new THREE.PointLight(0xffb45c, 5.2, 24, 1.5);
    light.position.set(-side * 1.65, 5.65, 0);
    g.add(light);

    flickeringLamps.push({
      light,
      bulb,
      phase: Math.random() * 100,
      isFlicker: Math.random() < 0.45,
    });
    return g;
  }

  function createGraveyardCluster() {
    const g = new THREE.Group();
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5.2), ironMat);
    railTop.position.set(0, 1.35, 0);
    g.add(railTop);
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5.2), ironMat);
    railBot.position.set(0, 0.35, 0);
    g.add(railBot);

    for (let z = -2.4; z <= 2.4; z += 0.6) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 5), ironMat);
      bar.position.set(0, 0.78, z);
      bar.castShadow = true;
      g.add(bar);
    }

    for (let i = 0; i < 3; i++) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9 + Math.random() * 0.55, 0.55), stoneMat);
      stone.position.set(1.5 + Math.random() * 2.2, 0.45, (i - 1) * 1.6);
      stone.rotation.z = (Math.random() - 0.5) * 0.25;
      stone.rotation.y = (Math.random() - 0.5) * 0.4;
      stone.castShadow = true;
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

  // Yol kenarı metal korkuluklar (kesintili gerçekçi şeritler)
  for (let i = 0; i < 26; i++) {
    const z = 20 - (i / 26) * SPAN;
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

  // Sağ tarafta telefon direkleri & sarkan teller (her 26 metrede bir)
  for (let i = 0; i < 10; i++) {
    const z = 20 - i * 26;
    const pole = createUtilityPoleWithWires();
    pole.position.set(7.4, 0, z);
    propsGroup.add(pole);
    recycledProps.push(pole);
  }

  // Ölü ağaçlar, sokak lambaları ve mezarlıklar
  for (let i = 0; i < 42; i++) {
    const z = 20 - (i / 42) * SPAN;
    const side = i % 2 === 0 ? -1 : 1;

    const tree = createDeadTree();
    tree.position.set(side * (8.4 + Math.random() * 14), 0, z);
    propsGroup.add(tree);
    recycledProps.push(tree);

    if (i % 5 === 0) {
      const lamp = createStreetLamp(side);
      lamp.position.set(side * 6.5, 0, z);
      propsGroup.add(lamp);
      recycledProps.push(lamp);
    }

    if (i % 7 === 2) {
      const grave = createGraveyardCluster();
      grave.position.set(side * 8.6, 0, z);
      if (side === -1) grave.scale.x = -1;
      propsGroup.add(grave);
      recycledProps.push(grave);
    }
  }

  // Uzak kilise siluetleri
  for (let i = 0; i < 2; i++) {
    const church = createChurchSilhouette();
    const side = i === 0 ? -1 : 1;
    church.position.set(side * 34, 0, -80 - i * 130);
    if (side === 1) church.rotation.y = Math.PI;
    propsGroup.add(church);
    recycledProps.push(church);
  }

  // --- GECE YAĞMURU PARÇACIKLARI ---
  const particleCount = 720;
  const pGeo = new THREE.BufferGeometry();
  const pArr = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pArr[i * 3] = (Math.random() - 0.5) * 34;
    pArr[i * 3 + 1] = Math.random() * 14;
    pArr[i * 3 + 2] = 6 - Math.random() * 58;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
  const rainParticles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: 0x9aa8be, size: 0.085, transparent: true, opacity: 0.44 })
  );
  scene.add(rainParticles);

  // --- DRİFT LASTİK İZLERİ (Arcade_Car_Physics TrailEmitter esintili Skidmarks) ---
  const skidMarks = [];
  const skidGroup = new THREE.Group();
  scene.add(skidGroup);
  const skidGeo = new THREE.PlaneGeometry(0.26, 1.35);
  const skidMat = new THREE.MeshBasicMaterial({
    color: 0x050507,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(skidGeo, skidMat.clone());
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    skidGroup.add(m);
    skidMarks.push({ mesh: m, age: 0 });
  }
  let skidCursor = 0;

  function addSkidMark(carX, driftAngle) {
    [-0.94, 0.94].forEach((offsetX) => {
      const slot = skidMarks[skidCursor];
      skidCursor = (skidCursor + 1) % skidMarks.length;
      slot.mesh.visible = true;
      slot.mesh.position.set(carX + offsetX, 0.015, 1.48);
      slot.mesh.rotation.z = driftAngle;
      slot.mesh.material.opacity = 0.65;
      slot.age = 0;
    });
  }

  let mood = 'normal';
  function setMood(newMood) {
    mood = newMood;
  }

  const normalCloudColor = new THREE.Color(0x2d3a54);
  const bloodCloudColor = new THREE.Color(0x6e181e);
  const coldCloudColor = new THREE.Color(0x244c66);

  function update(dt, speedMps, elapsed) {
    skyCloudMat.uniforms.uTime.value = elapsed;
    const offsetDelta = (speedMps * dt) / (roadLength / 24);
    roadTexture.offset.y += offsetDelta;
    roughTexture.offset.y += offsetDelta;

    const dz = speedMps * dt;

    // Lastik izlerini yolla birlikte kaydır ve zamanla soldur
    for (let i = 0; i < skidMarks.length; i++) {
      const s = skidMarks[i];
      if (!s.mesh.visible) continue;
      s.mesh.position.z += dz;
      s.age += dt;
      s.mesh.material.opacity = Math.max(0, 0.65 * (1 - s.age / 2.2));
      if (s.mesh.position.z > 22 || s.age > 2.2) {
        s.mesh.visible = false;
      }
    }
    for (let i = 0; i < recycledProps.length; i++) {
      const p = recycledProps[i];
      p.position.z += dz;
      if (p.position.z > 28) {
        p.position.z -= SPAN;
      }
    }

    for (let i = 0; i < flickeringLamps.length; i++) {
      const item = flickeringLamps[i];
      if (item.isFlicker) {
        const wave = Math.sin(elapsed * 11 + item.phase) * Math.sin(elapsed * 29 + item.phase);
        const on = wave > -0.55;
        item.light.intensity = on ? 5.2 : 0.4;
        item.bulb.material.color.setHex(on ? 0xffc97a : 0x3b2a16);
      }
    }

    const pos = pGeo.attributes.position.array;
    for (let i = 0; i < particleCount; i++) {
      pos[i * 3 + 1] -= dt * 8.0;
      pos[i * 3 + 2] += dz * 0.95 + dt * 4.5;
      if (pos[i * 3 + 1] < 0 || pos[i * 3 + 2] > 10) {
        pos[i * 3] = (Math.random() - 0.5) * 34;
        pos[i * 3 + 1] = 10 + Math.random() * 6;
        pos[i * 3 + 2] = -4 - Math.random() * 52;
      }
    }
    pGeo.attributes.position.needsUpdate = true;

    const targetFog =
      mood === 'blood' ? bloodFogColor : mood === 'cold' ? coldFogColor : normalFogColor;
    const targetDensity = mood === 'blood' ? 0.025 : mood === 'cold' ? 0.021 : 0.0155;

    fog.color.lerp(targetFog, dt * 1.8);
    scene.background.copy(fog.color);
    fog.density += (targetDensity - fog.density) * dt * 1.8;

    const targetMoonColor =
      mood === 'blood'
        ? new THREE.Color(0xc92a22)
        : mood === 'cold'
        ? new THREE.Color(0x9bd6f0)
        : new THREE.Color(0xdce4f2);
    moonMat.color.lerp(targetMoonColor, dt * 1.8);

    const targetCloud =
      mood === 'blood' ? bloodCloudColor : mood === 'cold' ? coldCloudColor : normalCloudColor;
    skyCloudMat.uniforms.uCloudColor.value.lerp(targetCloud, dt * 1.8);
    skyCloudMat.uniforms.uSkyHorizon.value.copy(fog.color);
  }

  return { update, setMood, addSkidMark };
}
