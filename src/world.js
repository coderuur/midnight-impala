import * as THREE from 'three';

/**
 * Kasvetli Gotik Gece Dünyası:
 * - Sonsuz dümdüz 2 şeritli asfalt yol (prosedürel doku)
 * - Devasa soluk/kanlı dolunay + gece yıldızları + sis
 * - Yol kenarı ölü ağaçlar, titreyen sokak lambaları, mezarlık çitleri, mezar taşları, kilise siluetleri
 * - Uçuşan gece yağmuru / kül parçacıkları
 */
export function createGothicWorld(scene) {
  // --- GÖKYÜZÜ & SİS ---
  const normalFogColor = new THREE.Color(0x07080f);
  const bloodFogColor = new THREE.Color(0x24070b);
  const coldFogColor = new THREE.Color(0x09131c);

  scene.background = normalFogColor.clone();
  const fog = new THREE.FogExp2(normalFogColor.getHex(), 0.0155);
  scene.fog = fog;

  // Gece ay ışığı (hafif soğuk mavi-gümüş)
  const ambientLight = new THREE.AmbientLight(0x222a3d, 0.72);
  scene.add(ambientLight);

  const moonLight = new THREE.DirectionalLight(0x7c93b8, 0.85);
  moonLight.position.set(18, 42, -65);
  scene.add(moonLight);

  // --- DOLUNAY & YILDIZLAR (Kamera/Araba ile sonsuz takip eder) ---
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);

  const moonMat = new THREE.MeshBasicMaterial({
    color: 0xdce4f2,
    fog: false,
  });
  const moon = new THREE.Mesh(new THREE.CircleGeometry(14, 32), moonMat);
  moon.position.set(22, 46, -180);
  skyGroup.add(moon);

  // Ay halesi
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hCtx = haloCanvas.getContext('2d');
  const grad = hCtx.createRadialGradient(64, 64, 10, 64, 64, 64);
  grad.addColorStop(0, 'rgba(180, 200, 235, 0.45)');
  grad.addColorStop(0.5, 'rgba(100, 125, 170, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  const moonHaloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.scale.set(68, 68, 1);
  moonHalo.position.set(22, 46, -181);
  skyGroup.add(moonHalo);

  // Yıldızlar
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 420; i++) {
    const x = (Math.random() - 0.5) * 360;
    const y = 18 + Math.random() * 110;
    const z = -90 - Math.random() * 180;
    starPos.push(x, y, z);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xbac8e0,
    size: 0.7,
    transparent: true,
    opacity: 0.75,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  skyGroup.add(stars);

  // --- PROSEDÜREL ASFALT YOL DOKUSU ---
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const ctx = roadCanvas.getContext('2d');

  // Koyu eski asfalt tabanı
  ctx.fillStyle = '#121318';
  ctx.fillRect(0, 0, 512, 512);

  // Asfalt pütürleri & çatlak hissi
  for (let i = 0; i < 6500; i++) {
    const shade = 14 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Lastik izleri (hafif koyu parıltılı şeritler)
  ctx.fillStyle = 'rgba(5, 6, 9, 0.45)';
  ctx.fillRect(92, 0, 52, 512);
  ctx.fillRect(180, 0, 52, 512);
  ctx.fillRect(280, 0, 52, 512);
  ctx.fillRect(368, 0, 52, 512);

  // Kenar beyaz çizgiler
  ctx.fillStyle = 'rgba(180, 180, 175, 0.55)';
  ctx.fillRect(26, 0, 10, 512);
  ctx.fillRect(476, 0, 10, 512);

  // Orta kesikli sarı çizgi
  ctx.fillStyle = 'rgba(205, 155, 55, 0.75)';
  ctx.fillRect(250, 30, 12, 190);
  ctx.fillRect(250, 290, 12, 190);

  const roadTexture = new THREE.CanvasTexture(roadCanvas);
  roadTexture.wrapS = THREE.RepeatWrapping;
  roadTexture.wrapT = THREE.RepeatWrapping;
  roadTexture.repeat.set(1, 24);
  roadTexture.anisotropy = 8;

  const roadWidth = 10.5;
  const roadLength = 340;
  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roadWidth, roadLength),
    new THREE.MeshStandardMaterial({
      map: roadTexture,
      roughness: 0.52,
      metalness: 0.18,
    })
  );
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -110);
  scene.add(roadMesh);

  // Yol dışı karanlık toprak/çayır zemin
  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(260, roadLength),
    new THREE.MeshStandardMaterial({
      color: 0x090b0d,
      roughness: 0.96,
      metalness: 0.04,
    })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, -0.04, -110);
  scene.add(groundMesh);

  // =========================================================================
  // PROSEDÜREL GOTİK DIŞ MEKAN OBJELERİ (SONSUZ GERİ DÖNÜŞÜMLÜ HAVUZ)
  // =========================================================================
  const propsGroup = new THREE.Group();
  scene.add(propsGroup);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x151212, roughness: 0.95 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, metalness: 0.7, roughness: 0.5 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.9 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffc97a });
  const churchMat = new THREE.MeshStandardMaterial({ color: 0x0d0e14, roughness: 0.9 });

  const recycledProps = [];
  const flickeringLamps = [];

  function createDeadTree() {
    const g = new THREE.Group();
    const h = 4.5 + Math.random() * 4.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.34, h, 7), barkMat);
    trunk.position.y = h / 2;
    trunk.rotation.z = (Math.random() - 0.5) * 0.18;
    g.add(trunk);

    // Eğri büğrü kuru dallar
    const branchCount = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < branchCount; i++) {
      const bLen = 1.6 + Math.random() * 2.2;
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.11, bLen, 5), barkMat);
      const yPos = h * (0.48 + Math.random() * 0.42);
      const side = i % 2 === 0 ? 1 : -1;
      branch.position.set(side * bLen * 0.35, yPos, (Math.random() - 0.5) * 0.6);
      branch.rotation.z = -side * (0.65 + Math.random() * 0.55);
      branch.rotation.y = Math.random() * Math.PI;
      g.add(branch);
    }
    return g;
  }

  function createStreetLamp(side) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 6.2, 8), ironMat);
    pole.position.y = 3.1;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.08), ironMat);
    arm.position.set(-side * 0.8, 6.05, 0);
    g.add(arm);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.25, 8), ironMat);
    head.position.set(-side * 1.55, 5.95, 0);
    g.add(head);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), lampBulbMat.clone());
    bulb.position.set(-side * 1.55, 5.82, 0);
    g.add(bulb);

    // Sadece bazı lambalara gerçek PointLight (performans için optimize)
    const light = new THREE.PointLight(0xffb45c, 4.5, 22, 1.6);
    light.position.set(-side * 1.55, 5.5, 0);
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
    // Demir çit parçası
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5.2), ironMat);
    railTop.position.set(0, 1.35, 0);
    g.add(railTop);
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5.2), ironMat);
    railBot.position.set(0, 0.35, 0);
    g.add(railBot);

    for (let z = -2.4; z <= 2.4; z += 0.6) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 5), ironMat);
      bar.position.set(0, 0.78, z);
      g.add(bar);
    }

    // 2-3 eğik mezar taşı / haç
    for (let i = 0; i < 3; i++) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9 + Math.random() * 0.5, 0.55), stoneMat);
      stone.position.set(1.5 + Math.random() * 2.2, 0.45, (i - 1) * 1.6);
      stone.rotation.z = (Math.random() - 0.5) * 0.25;
      stone.rotation.y = (Math.random() - 0.5) * 0.4;
      g.add(stone);
    }
    return g;
  }

  function createGothicChurchSilhouette() {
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

    // Kulede soluk kırmızı/amber gotik pencere ışığı
    const winMat = new THREE.MeshBasicMaterial({ color: 0x9c321c });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.2), winMat);
    win.position.set(1.82, 10.5, -4);
    win.rotation.y = Math.PI / 2;
    g.add(win);

    return g;
  }

  function createRoadSign() {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6), ironMat);
    post.position.y = 1.25;
    g.add(post);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.85 })
    );
    board.position.y = 2.3;
    board.rotation.z = (Math.random() - 0.5) * 0.15;
    g.add(board);
    return g;
  }

  // Yol boyunca objeleri yerleştir (Z: +20 ile -240 arası)
  const SPAN = 260;
  for (let i = 0; i < 42; i++) {
    const z = 20 - (i / 42) * SPAN;
    const side = i % 2 === 0 ? -1 : 1;

    // Ölü ağaçlar
    const tree = createDeadTree();
    tree.position.set(side * (7.8 + Math.random() * 14), 0, z);
    propsGroup.add(tree);
    recycledProps.push(tree);

    // Her 5 adımda bir sokak lambası
    if (i % 5 === 0) {
      const lamp = createStreetLamp(side);
      lamp.position.set(side * 6.4, 0, z);
      propsGroup.add(lamp);
      recycledProps.push(lamp);
    }

    // Arada mezarlık çiti ve taşları
    if (i % 7 === 2) {
      const grave = createGraveyardCluster();
      grave.position.set(side * 8.2, 0, z);
      if (side === -1) grave.scale.x = -1;
      propsGroup.add(grave);
      recycledProps.push(grave);
    }

    // Arada eski yol tabelası
    if (i % 13 === 4) {
      const sign = createRoadSign();
      sign.position.set(6.0, 0, z);
      propsGroup.add(sign);
      recycledProps.push(sign);
    }
  }

  // Uzak gotik kilise siluetleri (2 adet, döngüsel)
  for (let i = 0; i < 2; i++) {
    const church = createGothicChurchSilhouette();
    const side = i === 0 ? -1 : 1;
    church.position.set(side * 34, 0, -80 - i * 130);
    if (side === 1) church.rotation.y = Math.PI;
    propsGroup.add(church);
    recycledProps.push(church);
  }

  // --- GECE YAĞMURU / UÇUŞAN KÜL PARÇACIKLARI ---
  const particleCount = 650;
  const pGeo = new THREE.BufferGeometry();
  const pArr = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pArr[i * 3] = (Math.random() - 0.5) * 34;
    pArr[i * 3 + 1] = Math.random() * 14;
    pArr[i * 3 + 2] = 6 - Math.random() * 58;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0x9aa8be,
    size: 0.085,
    transparent: true,
    opacity: 0.42,
  });
  const rainParticles = new THREE.Points(pGeo, pMat);
  scene.add(rainParticles);

  // Atmosfer durumu (normal | blood | cold)
  let mood = 'normal';

  function setMood(newMood) {
    mood = newMood;
  }

  function update(dt, speedMps, elapsed) {
    // 1. Asfalt dokusunu hıza göre kaydır
    roadTexture.offset.y += (speedMps * dt) / (roadLength / 24);

    // 2. Yol kenarı objelerini arabaya doğru kaydır ve arkada kalanları öne ışınla
    const dz = speedMps * dt;
    for (let i = 0; i < recycledProps.length; i++) {
      const p = recycledProps[i];
      p.position.z += dz;
      if (p.position.z > 28) {
        p.position.z -= SPAN;
      }
    }

    // 3. Titreyen sokak lambaları
    for (let i = 0; i < flickeringLamps.length; i++) {
      const item = flickeringLamps[i];
      if (item.isFlicker) {
        const wave = Math.sin(elapsed * 11 + item.phase) * Math.sin(elapsed * 29 + item.phase);
        const on = wave > -0.55;
        item.light.intensity = on ? 4.5 : 0.4;
        item.bulb.material.color.setHex(on ? 0xffc97a : 0x3b2a16);
      }
    }

    // 4. Gece yağmuru / kül hareketi
    const pos = pGeo.attributes.position.array;
    for (let i = 0; i < particleCount; i++) {
      pos[i * 3 + 1] -= dt * 7.5;
      pos[i * 3 + 2] += dz * 0.95 + dt * 4;
      if (pos[i * 3 + 1] < 0 || pos[i * 3 + 2] > 10) {
        pos[i * 3] = (Math.random() - 0.5) * 34;
        pos[i * 3 + 1] = 10 + Math.random() * 6;
        pos[i * 3 + 2] = -4 - Math.random() * 52;
      }
    }
    pGeo.attributes.position.needsUpdate = true;

    // 5. Atmosfer rengi geçişi (Kanlı Ay / Soğuk Hayalet / Normal Gotik)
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
  }

  return {
    update,
    setMood,
  };
}
