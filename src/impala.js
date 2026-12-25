import * as THREE from 'three';

/**
 * 1967 Siyah Chevrolet Impala — Dış Gövde + Detaylı İç Mekan (Kokpit)
 * + Kovboy Şapkalı, Ateşli Gözlü İskelet Sürücü (Ghost Rider esintili)
 */
export function createImpala() {
  const car = new THREE.Group();

  // --- MALZEMELER ---
  const blackPaint = new THREE.MeshStandardMaterial({
    color: 0x09090d,
    metalness: 0.78,
    roughness: 0.22,
  });

  const matteInterior = new THREE.MeshStandardMaterial({
    color: 0x141318,
    metalness: 0.15,
    roughness: 0.85,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1d1717,
    metalness: 0.1,
    roughness: 0.72,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde5,
    metalness: 0.95,
    roughness: 0.12,
  });

  const darkGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101822,
    metalness: 0.1,
    roughness: 0.08,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xe3d8c3,
    roughness: 0.65,
    metalness: 0.05,
  });

  const hatMat = new THREE.MeshStandardMaterial({
    color: 0x120f10,
    roughness: 0.9,
    metalness: 0.05,
  });

  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x171416,
    roughness: 0.78,
    metalness: 0.12,
  });

  const emberMat = new THREE.MeshBasicMaterial({
    color: 0xff5a18,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0e,
    roughness: 0.92,
  });

  // =========================================================================
  // 1. DIŞ GÖVDE (1967 CHEVROLET IMPALA SILUETİ)
  // =========================================================================
  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  // Alt şasi tabanı
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 4.95), matteInterior);
  floorPan.position.set(0, 0.34, 0);
  bodyGroup.add(floorPan);

  // Uzun kaslı ön kaput (kokpitten net görünür!)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 1.85), blackPaint);
  hood.position.set(0, 0.66, -1.62);
  bodyGroup.add(hood);

  // Kaput ortasında hafif yükselti (muscle car çizgisi)
  const hoodBulge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 1.72), blackPaint);
  hoodBulge.position.set(0, 0.90, -1.58);
  bodyGroup.add(hoodBulge);

  // Kaput ön ucunda krom süs / arma
  const hoodOrnament = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.16), chromeMat);
  hoodOrnament.position.set(0, 0.94, -2.42);
  bodyGroup.add(hoodOrnament);

  // Arka bagaj (uzun klasik Impala arkası)
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 1.48), blackPaint);
  trunk.position.set(0, 0.66, 1.76);
  bodyGroup.add(trunk);

  // Sol & Sağ yan kapılar (içi oyuk kabin için ayrı paneller)
  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 1.82), blackPaint);
  leftDoor.position.set(-0.92, 0.68, 0.14);
  bodyGroup.add(leftDoor);

  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 1.82), blackPaint);
  rightDoor.position.set(0.92, 0.68, 0.14);
  bodyGroup.add(rightDoor);

  // Kapı yan krom şeritleri
  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 4.7), chromeMat);
  leftTrim.position.set(-0.98, 0.72, 0.02);
  bodyGroup.add(leftTrim);

  const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 4.7), chromeMat);
  rightTrim.position.set(0.98, 0.72, 0.02);
  bodyGroup.add(rightTrim);

  // Tavan (Roof)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 1.65), blackPaint);
  roof.position.set(0, 1.48, 0.25);
  bodyGroup.add(roof);

  // A-Sütunları (Ön cam direkleri — kokpit görüşünü çerçeveler)
  const pillarGeo = new THREE.BoxGeometry(0.07, 0.62, 0.08);
  const aPillarL = new THREE.Mesh(pillarGeo, blackPaint);
  aPillarL.position.set(-0.84, 1.20, -0.64);
  aPillarL.rotation.x = 0.42;
  aPillarL.rotation.z = -0.14;
  bodyGroup.add(aPillarL);

  const aPillarR = new THREE.Mesh(pillarGeo, blackPaint);
  aPillarR.position.set(0.84, 1.20, -0.64);
  aPillarR.rotation.x = 0.42;
  aPillarR.rotation.z = 0.14;
  bodyGroup.add(aPillarR);

  // C-Sütunları (Arka direkler)
  const cPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.64, 0.22), blackPaint);
  cPillarL.position.set(-0.84, 1.19, 1.12);
  cPillarL.rotation.x = -0.46;
  cPillarL.rotation.z = -0.14;
  bodyGroup.add(cPillarL);

  const cPillarR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.64, 0.22), blackPaint);
  cPillarR.position.set(0.84, 1.19, 1.12);
  cPillarR.rotation.x = -0.46;
  cPillarR.rotation.z = 0.14;
  bodyGroup.add(cPillarR);

  // Ön Cam (hafif şeffaf)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.64), darkGlassMat);
  windshield.position.set(0, 1.21, -0.64);
  windshield.rotation.x = -0.42;
  bodyGroup.add(windshield);

  // Arka Cam
  const rearWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.64), darkGlassMat);
  rearWindow.position.set(0, 1.20, 1.15);
  rearWindow.rotation.x = 0.48;
  bodyGroup.add(rearWindow);

  // Ön & Arka Krom Tamponlar
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.18, 0.22), chromeMat);
  frontBumper.position.set(0, 0.45, -2.56);
  bodyGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.18, 0.22), chromeMat);
  rearBumper.position.set(0, 0.45, 2.52);
  bodyGroup.add(rearBumper);

  // Ön Izgara (Krom çerçeveli klasik Impala ızgarası)
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.08), new THREE.MeshStandardMaterial({
    color: 0x16161c, metalness: 0.7, roughness: 0.4
  }));
  grille.position.set(0, 0.65, -2.53);
  bodyGroup.add(grille);

  // Çift Yuvarlak Ön Farlar (4 adet — klasik '67 Impala!)
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0 });
  const headlightMeshes = [];
  [-0.78, -0.58, 0.58, 0.78].forEach((x) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, 0.66, -2.55);
    bodyGroup.add(lamp);
    headlightMeshes.push(lamp);
  });

  // İkonik Üçlü Yuvarlak Kırmızı Stop Lambaları (6 adet!)
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xcc1414 });
  [-0.78, -0.60, -0.42, 0.42, 0.60, 0.78].forEach((x) => {
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 16), taillightMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(x, 0.66, 2.50);
    bodyGroup.add(tail);
  });

  // Arka stop kırmızı parıltı ışığı
  const tailGlow = new THREE.PointLight(0xff1a1a, 1.4, 5.5);
  tailGlow.position.set(0, 0.65, 2.75);
  bodyGroup.add(tailGlow);

  // Çift Egzoz & Hellfire Turbo Alevleri (Shift basılınca parlar!)
  const turboFlames = [];
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff5a14,
    transparent: true,
    opacity: 0.88,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0x62d4ff,
    transparent: true,
    opacity: 0.92,
  });

  [-0.56, 0.56].forEach((ex) => {
    const flameGroup = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.15, 10), flameOuterMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.z = 0.58;
    flameGroup.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.72, 8), flameInnerMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.z = 0.36;
    flameGroup.add(inner);

    flameGroup.position.set(ex, 0.34, 2.58);
    flameGroup.visible = false;
    bodyGroup.add(flameGroup);
    turboFlames.push(flameGroup);
  });

  const turboLight = new THREE.PointLight(0xff6818, 0, 12);
  turboLight.position.set(0, 0.42, 3.1);
  bodyGroup.add(turboLight);

  // Tekerlekler (4 adet klasik krom jantlı teker)
  const wheels = [];
  const wheelPositions = [
    [-0.94, 0.34, -1.52],
    [0.94, 0.34, -1.52],
    [-0.94, 0.34, 1.48],
    [0.94, 0.34, 1.48],
  ];
  wheelPositions.forEach(([x, y, z]) => {
    const wGroup = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 20), tireMat);
    tire.rotation.z = Math.PI / 2;
    wGroup.add(tire);

    const hubcap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.25, 16), chromeMat);
    hubcap.rotation.z = Math.PI / 2;
    wGroup.add(hubcap);

    wGroup.position.set(x, y, z);
    car.add(wGroup);
    wheels.push(wGroup);
  });

  // =========================================================================
  // 2. İÇ MEKAN (KOKPİT MODELLEMESİ)
  // =========================================================================
  const interior = new THREE.Group();
  bodyGroup.add(interior);

  // Ön Göğüs (Dashboard)
  const dashMain = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.32, 0.46), matteInterior);
  dashMain.position.set(0, 0.84, -0.62);
  interior.add(dashMain);

  // Göğüs üstü krom şerit
  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.025, 0.03), chromeMat);
  dashTrim.position.set(0, 0.86, -0.38);
  interior.add(dashTrim);

  // Gösterge Paneli Yuvası (Sürücü tarafı)
  const gaugeBezel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.17, 0.06), new THREE.MeshStandardMaterial({
    color: 0x0b0b0f, metalness: 0.4, roughness: 0.5
  }));
  gaugeBezel.position.set(-0.44, 0.90, -0.39);
  interior.add(gaugeBezel);

  // 2 Analog Gösterge (Hız ve Devir) — yumuşak yeşil/amber kadran ışığı
  const dialFaceMat = new THREE.MeshBasicMaterial({ color: 0x162a1d });
  const speedDial = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), dialFaceMat);
  speedDial.position.set(-0.54, 0.90, -0.358);
  interior.add(speedDial);

  const rpmDial = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), dialFaceMat);
  rpmDial.position.set(-0.34, 0.90, -0.358);
  interior.add(rpmDial);

  // Gösterge İbreleri (Canlı dönecek!)
  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff6228 });
  const speedNeedlePivot = new THREE.Group();
  speedNeedlePivot.position.set(-0.54, 0.90, -0.354);
  const speedNeedleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.055, 0.004), needleMat);
  speedNeedleMesh.position.y = 0.022;
  speedNeedlePivot.add(speedNeedleMesh);
  interior.add(speedNeedlePivot);

  const rpmNeedlePivot = new THREE.Group();
  rpmNeedlePivot.position.set(-0.34, 0.90, -0.354);
  const rpmNeedleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.055, 0.004), needleMat);
  rpmNeedleMesh.position.y = 0.022;
  rpmNeedlePivot.add(rpmNeedleMesh);
  interior.add(rpmNeedlePivot);

  // 3D Klasik Araba Radyosu (Göğsün ortasında parlayan panel!)
  const radioHousing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.06), chromeMat);
  radioHousing.position.set(0.06, 0.84, -0.39);
  interior.add(radioHousing);

  const radioScreenMat = new THREE.MeshBasicMaterial({ color: 0x267546 });
  const radioScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.05), radioScreenMat);
  radioScreen.position.set(0.06, 0.855, -0.358);
  interior.add(radioScreen);

  const radioDialNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.048, 0.005), needleMat);
  radioDialNeedle.position.set(0.0, 0.855, -0.355);
  interior.add(radioDialNeedle);

  // Radyo 3D krom düğmeleri
  [-0.08, 0.20].forEach((kx) => {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 12), chromeMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, 0.82, -0.355);
    interior.add(knob);
  });

  // Kokpit içi hafif atmosfer ışığı (göstergeler ve iskelet eller loş parlasın)
  const dashLight = new THREE.PointLight(0x55d87e, 0.55, 1.35);
  dashLight.position.set(-0.22, 0.92, -0.22);
  interior.add(dashLight);

  // Koltuklar (Klasik tek parça Impala bank koltukları)
  const frontBench = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 0.56), leatherMat);
  frontBench.position.set(0, 0.52, 0.22);
  interior.add(frontBench);

  const frontBackrest = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.54, 0.16), leatherMat);
  frontBackrest.position.set(0, 0.84, 0.48);
  frontBackrest.rotation.x = -0.14;
  interior.add(frontBackrest);

  // Dikiz Aynası + Sallanan Gotik Kurukafa/Haç Süsü
  const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), chromeMat);
  mirrorArm.position.set(0, 1.40, -0.52);
  interior.add(mirrorArm);

  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.022), matteInterior);
  mirrorFrame.position.set(0, 1.34, -0.52);
  interior.add(mirrorFrame);

  // Ayna camı (hafif yansımalı koyu ayna)
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.055),
    new THREE.MeshStandardMaterial({ color: 0x262933, metalness: 0.92, roughness: 0.08 })
  );
  mirrorGlass.position.set(0, 1.34, -0.507);
  interior.add(mirrorGlass);

  // Dikiz aynasında iskelet sürücünün küçük parlayan göz yansıması (kokpitteyken ürpertici detay!)
  const mirrorEyeL = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 8), emberMat);
  mirrorEyeL.position.set(-0.045, 1.344, -0.505);
  interior.add(mirrorEyeL);
  const mirrorEyeR = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 8), emberMat);
  mirrorEyeR.position.set(-0.025, 1.344, -0.505);
  interior.add(mirrorEyeR);

  // Sallanan Gotik Haç Kolye (araba döndükçe sallanır)
  const charmPivot = new THREE.Group();
  charmPivot.position.set(0, 1.30, -0.51);
  const charmCord = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.11, 6), chromeMat);
  charmCord.position.y = -0.055;
  charmPivot.add(charmCord);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.065, 0.008), chromeMat);
  crossV.position.y = -0.13;
  charmPivot.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.008), chromeMat);
  crossH.position.y = -0.115;
  charmPivot.add(crossH);
  interior.add(charmPivot);

  // =========================================================================
  // 3. DİREKSİYON VE İSKELET ELLER (KOKPİTTE DÖNEN KEMİK ELLER!)
  // =========================================================================
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.36, 12), matteInterior);
  steeringColumn.position.set(-0.44, 0.84, -0.30);
  steeringColumn.rotation.x = Math.PI / 2 - 0.32;
  interior.add(steeringColumn);

  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(-0.44, 0.90, -0.16);
  steeringWheelGroup.rotation.x = -0.32;
  interior.add(steeringWheelGroup);

  // Direksiyon simidi
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.014, 12, 32), new THREE.MeshStandardMaterial({
    color: 0x161418, metalness: 0.3, roughness: 0.4
  }));
  steeringWheelGroup.add(wheelRim);

  // Direksiyon göbeği & 3 krom kol
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 16), chromeMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheelGroup.add(wheelHub);

  [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang) => {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.17, 0.01), chromeMat);
    spoke.position.set(Math.sin(ang) * 0.085, Math.cos(ang) * 0.085, 0);
    spoke.rotation.z = -ang;
    steeringWheelGroup.add(spoke);
  });

  // İskelet Eller (Direksiyona bağlı, 10 ve 2 pozisyonunda kavrıyor!)
  function createSkeletonHand(side) {
    const hand = new THREE.Group();
    // El tarak kemikleri
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.025), boneMat);
    hand.add(palm);

    // 4 Kemik Parmak (simidi saran)
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.048, 6), boneMat);
      finger.position.set(-0.02 + i * 0.013, 0.028, -0.015);
      finger.rotation.x = Math.PI / 2.2;
      hand.add(finger);
    }

    // Kemik bilek + ön kol (ulna & radius kemikleri)
    const bone1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.24, 6), boneMat);
    bone1.position.set(side * 0.012, -0.10, 0.11);
    bone1.rotation.x = Math.PI / 2.6;
    hand.add(bone1);

    const bone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.24, 6), boneMat);
    bone2.position.set(-side * 0.012, -0.10, 0.11);
    bone2.rotation.x = Math.PI / 2.6;
    hand.add(bone2);

    // Siyah deri ceket kolu manşeti
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.14, 10), jacketMat);
    cuff.position.set(0, -0.16, 0.20);
    cuff.rotation.x = Math.PI / 2.6;
    hand.add(cuff);

    return hand;
  }

  const leftHand = createSkeletonHand(-1);
  leftHand.position.set(-0.165, 0.065, 0.02);
  leftHand.rotation.z = -0.45;
  steeringWheelGroup.add(leftHand);

  const rightHand = createSkeletonHand(1);
  rightHand.position.set(0.165, 0.065, 0.02);
  rightHand.rotation.z = 0.45;
  steeringWheelGroup.add(rightHand);

  // =========================================================================
  // 4. KOVBOY ŞAPKALI İSKELET SÜRÜCÜ (GHOST RIDER ESİNTİLİ)
  // (3. şahıs ve dış kameralarda net görünür; 1. şahıs kokpitte kamera önünde engel olmasın diye gizlenir)
  // =========================================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.44, 0.72, 0.24);
  bodyGroup.add(driverGroup);

  // Gövde (Siyah deri ceket + yakası)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), jacketMat);
  torso.position.y = 0.16;
  driverGroup.add(torso);

  // Boyun omuru
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.12, 8), boneMat);
  neck.position.y = 0.42;
  driverGroup.add(neck);

  // Kurukafa (Kafatası + Çene + Göz çukurları)
  const skullGroup = new THREE.Group();
  skullGroup.position.set(0, 0.54, -0.02);
  driverGroup.add(skullGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), boneMat);
  cranium.scale.set(0.92, 1.05, 1.02);
  skullGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.12), boneMat);
  jaw.position.set(0, -0.08, -0.02);
  skullGroup.add(jaw);

  // Karanlık göz çukurları + parlayan köz alev gözler
  const socketMat = new THREE.MeshBasicMaterial({ color: 0x090505 });
  [-0.042, 0.042].forEach((ex) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), socketMat);
    socket.position.set(ex, 0.01, -0.095);
    skullGroup.add(socket);

    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), emberMat);
    ember.position.set(ex, 0.01, -0.108);
    skullGroup.add(ember);
  });

  // Kafatasından hafif çıkan gotik köz / hayalet alevi parıltısı
  const skullFireLight = new THREE.PointLight(0xff4c12, 0.9, 2.2);
  skullFireLight.position.set(0, 0.06, -0.04);
  skullGroup.add(skullFireLight);

  // Siyah Kovboy Şapkası!
  const cowboyHat = new THREE.Group();
  cowboyHat.position.set(0, 0.085, 0.01);
  cowboyHat.rotation.x = 0.08; // Hafif öne eğik karizmatik duruş

  // Geniş kıvrık şapka kenarı (brim)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.018, 24), hatMat);
  brim.scale.set(0.95, 1, 1.15);
  cowboyHat.add(brim);

  // Şapka tepesi (crown)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.13, 18), hatMat);
  crown.position.y = 0.065;
  cowboyHat.add(crown);

  // Şapka kemeri (koyu bronz/kırmızı gotik şerit)
  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.122, 0.126, 0.024, 18),
    new THREE.MeshStandardMaterial({ color: 0x5c1a14, roughness: 0.6 })
  );
  hatBand.position.y = 0.02;
  cowboyHat.add(hatBand);

  skullGroup.add(cowboyHat);

  // =========================================================================
  // 5. FAR IŞIKLARI (GERÇEK YOLU AYDINLATAN SPOTLIGHT'LAR)
  // =========================================================================
  const leftHeadlight = new THREE.SpotLight(0xffe6bd, 18, 95, Math.PI / 5.2, 0.55, 1.25);
  leftHeadlight.position.set(-0.68, 0.68, -2.56);
  const leftTarget = new THREE.Object3D();
  leftTarget.position.set(-0.85, 0.0, -30);
  car.add(leftTarget);
  leftHeadlight.target = leftTarget;
  car.add(leftHeadlight);

  const rightHeadlight = new THREE.SpotLight(0xffe6bd, 18, 95, Math.PI / 5.2, 0.55, 1.25);
  rightHeadlight.position.set(0.68, 0.68, -2.56);
  const rightTarget = new THREE.Object3D();
  rightTarget.position.set(0.85, 0.0, -30);
  car.add(rightTarget);
  rightHeadlight.target = rightTarget;
  car.add(rightHeadlight);

  // Farların hemen önündeki hafif zemin parlaması
  const roadFillLight = new THREE.PointLight(0xffdca8, 2.2, 16);
  roadFillLight.position.set(0, 0.6, -3.2);
  car.add(roadFillLight);

  return {
    root: car,
    bodyGroup,
    steeringWheelGroup,
    speedNeedlePivot,
    rpmNeedlePivot,
    radioDialNeedle,
    radioScreenMat,
    charmPivot,
    driverGroup,
    skullGroup,
    skullFireLight,
    wheels,
    headlights: [leftHeadlight, rightHeadlight],
    roadFillLight,
    headlightMat,
    dashLight,
    turboFlames,
    turboLight,
  };
}
