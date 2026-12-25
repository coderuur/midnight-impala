import * as THREE from 'three';
import { createFlameShaderMaterial, createVolumetricBeamMaterial } from './shaders.js';

/**
 * Canvas dokulu gerçekçi analog gösterge (Hız veya Devir)
 */
function createGaugeTexture(type) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Koyu kadran tabanı
  const bg = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  bg.addColorStop(0, '#122118');
  bg.addColorStop(0.85, '#09110c');
  bg.addColorStop(1, '#040605');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  // Dış halka
  ctx.strokeStyle = '#3c8a56';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Çizgiler ve rakamlar
  const startAng = Math.PI * 0.78;
  const endAng = Math.PI * 2.22;
  const steps = type === 'speed' ? 14 : 8;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = startAng + t * (endAng - startAng);
    const isMajor = type === 'speed' ? i % 2 === 0 : true;
    const rOut = 108;
    const rIn = isMajor ? 88 : 96;

    ctx.strokeStyle = type === 'rpm' && i >= 6 ? '#ff4a28' : '#7ef0a2';
    ctx.lineWidth = isMajor ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(ang) * rIn, 128 + Math.sin(ang) * rIn);
    ctx.lineTo(128 + Math.cos(ang) * rOut, 128 + Math.sin(ang) * rOut);
    ctx.stroke();

    if (isMajor) {
      const val = type === 'speed' ? String(i * 20) : String(i);
      ctx.fillStyle = type === 'rpm' && i >= 6 ? '#ff6b4a' : '#b4f5c7';
      ctx.font = 'bold 17px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val, 128 + Math.cos(ang) * 70, 128 + Math.sin(ang) * 70);
    }
  }

  ctx.fillStyle = '#85cfa0';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(type === 'speed' ? 'KM/H' : 'RPM x1000', 128, 184);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Plaka dokusu (666-IMP)
 */
function createPlateTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181410';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#c49654';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#e8c488';
  ctx.font = 'bold 52px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('666-IMP', 128, 70);
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = '#b57b42';
  ctx.fillText('ROUTE 666', 128, 26);
  return new THREE.CanvasTexture(c);
}

/**
 * Yumuşak duman dokusu (sigara dumanı için)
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
 * 1967 Siyah Chevrolet Impala — Detaylı Dış Gövde + Komplike Kokpit
 * + Alevli Ghost Rider Sürücü + Sol Elde Sigara & Viski Şişesi
 */
export function createImpala() {
  const car = new THREE.Group();

  // --- MALZEMELER ---
  const blackPaint = new THREE.MeshStandardMaterial({
    color: 0x08080c,
    metalness: 0.84,
    roughness: 0.18,
  });

  const matteInterior = new THREE.MeshStandardMaterial({
    color: 0x131217,
    metalness: 0.18,
    roughness: 0.82,
  });

  const woodTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2e170d,
    metalness: 0.25,
    roughness: 0.45,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1b1516,
    metalness: 0.12,
    roughness: 0.68,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce2eb,
    metalness: 0.96,
    roughness: 0.10,
  });

  const darkGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101822,
    metalness: 0.12,
    roughness: 0.06,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xe4d7bf,
    roughness: 0.58,
    metalness: 0.08,
  });

  const hatMat = new THREE.MeshStandardMaterial({
    color: 0x110e10,
    roughness: 0.88,
    metalness: 0.08,
  });

  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x141215,
    roughness: 0.62,
    metalness: 0.24,
  });

  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6218 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.92 });

  const bodyGroup = new THREE.Group();
  car.add(bodyGroup);

  // =========================================================================
  // 1. DETAYLI DIŞ GÖVDE (1967 CHEVROLET IMPALA)
  // =========================================================================
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 5.05), matteInterior);
  floorPan.position.set(0, 0.34, 0);
  floorPan.castShadow = true;
  floorPan.receiveShadow = true;
  bodyGroup.add(floorPan);

  // Uzun kaslı ön kaput
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.44, 1.92), blackPaint);
  hood.position.set(0, 0.66, -1.62);
  hood.castShadow = true;
  hood.receiveShadow = true;
  bodyGroup.add(hood);

  // Kaput ortası kaslı kabartı + çift hava girişi
  const hoodBulge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.075, 1.78), blackPaint);
  hoodBulge.position.set(0, 0.90, -1.58);
  hoodBulge.castShadow = true;
  bodyGroup.add(hoodBulge);

  [-0.22, 0.22].forEach((vx) => {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.28), chromeMat);
    vent.position.set(vx, 0.945, -1.12);
    bodyGroup.add(vent);
  });

  // Kaput ön ucunda krom arma
  const hoodOrnament = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.18), chromeMat);
  hoodOrnament.position.set(0, 0.95, -2.44);
  bodyGroup.add(hoodOrnament);

  // Çamurluk üst çizgileri (Impala'nın karakteristik geniş omuzları)
  [-0.96, 0.96].forEach((sx) => {
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 1.85), blackPaint);
    frontFender.position.set(sx, 0.68, -1.62);
    frontFender.castShadow = true;
    bodyGroup.add(frontFender);

    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.50, 1.56), blackPaint);
    rearFender.position.set(sx, 0.69, 1.74);
    rearFender.castShadow = true;
    bodyGroup.add(rearFender);
  });

  // Arka bagaj
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 1.52), blackPaint);
  trunk.position.set(0, 0.66, 1.76);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  bodyGroup.add(trunk);

  // Yan kapılar + krom kapı kolları + krom yan aynalar
  [-1, 1].forEach((side) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.54, 1.86), blackPaint);
    door.position.set(side * 0.93, 0.68, 0.14);
    door.castShadow = true;
    door.receiveShadow = true;
    bodyGroup.add(door);

    // Krom kapı kolu
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.18), chromeMat);
    handle.position.set(side * 1.01, 0.80, 0.42);
    bodyGroup.add(handle);

    // Krom yan şerit
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 4.85), chromeMat);
    trim.position.set(side * 1.03, 0.72, 0.02);
    bodyGroup.add(trim);

    // Dış yan ayna (kokpitten sol ayna net görünür!)
    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), chromeMat);
    mirrorStem.position.set(side * 1.04, 0.98, -0.58);
    bodyGroup.add(mirrorStem);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.05), chromeMat);
    mirrorHousing.position.set(side * 1.12, 1.01, -0.58);
    bodyGroup.add(mirrorHousing);
  });

  // Tavan & Fastback direkler
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 1.68), blackPaint);
  roof.position.set(0, 1.49, 0.24);
  roof.castShadow = true;
  bodyGroup.add(roof);

  const pillarGeo = new THREE.BoxGeometry(0.075, 0.64, 0.085);
  [-1, 1].forEach((side) => {
    const aPillar = new THREE.Mesh(pillarGeo, blackPaint);
    aPillar.position.set(side * 0.84, 1.20, -0.64);
    aPillar.rotation.x = 0.42;
    aPillar.rotation.z = side * 0.14;
    bodyGroup.add(aPillar);

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.66, 0.28), blackPaint);
    cPillar.position.set(side * 0.84, 1.19, 1.14);
    cPillar.rotation.x = -0.48;
    cPillar.rotation.z = side * 0.14;
    bodyGroup.add(cPillar);
  });

  // Ön ve arka camlar + silecekler
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.64), darkGlassMat);
  windshield.position.set(0, 1.21, -0.64);
  windshield.rotation.x = -0.42;
  bodyGroup.add(windshield);

  const rearWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.66), darkGlassMat);
  rearWindow.position.set(0, 1.20, 1.16);
  rearWindow.rotation.x = 0.48;
  bodyGroup.add(rearWindow);

  // Silecekler (kokpitten camın altında görünür!)
  const wipers = [];
  [-0.38, 0.22].forEach((wx) => {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, 0.94, -0.78);
    wPivot.rotation.x = -0.42;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.015), matteInterior);
    blade.position.x = 0.20;
    wPivot.add(blade);
    bodyGroup.add(wPivot);
    wipers.push(wPivot);
  });

  // Krom Tamponlar & Ön Izgara Çıtaları
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.19, 0.24), chromeMat);
  frontBumper.position.set(0, 0.45, -2.58);
  frontBumper.castShadow = true;
  bodyGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.19, 0.24), chromeMat);
  rearBumper.position.set(0, 0.45, 2.54);
  rearBumper.castShadow = true;
  bodyGroup.add(rearBumper);

  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(1.82, 0.24, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x111116, metalness: 0.75, roughness: 0.35 })
  );
  grille.position.set(0, 0.66, -2.55);
  bodyGroup.add(grille);

  for (let i = -3; i <= 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.014, 0.095), chromeMat);
    slat.position.set(0, 0.66 + i * 0.032, -2.55);
    bodyGroup.add(slat);
  }

  // Plakalar (666-IMP)
  const plateTex = createPlateTexture();
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4, metalness: 0.3 });
  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), plateMat);
  rearPlate.position.set(0, 0.47, 2.67);
  bodyGroup.add(rearPlate);

  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), plateMat);
  frontPlate.position.set(0, 0.47, -2.71);
  frontPlate.rotation.y = Math.PI;
  bodyGroup.add(frontPlate);

  // Çift Krom Egzoz Boruları
  [-0.56, 0.56].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.32, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.34, 2.56);
    bodyGroup.add(pipe);
  });

  // Çift Yuvarlak Ön Farlar (4 adet)
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0 });
  [-0.78, -0.58, 0.58, 0.78].forEach((x) => {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.05, 16), chromeMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(x, 0.66, -2.55);
    bodyGroup.add(bezel);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 16), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, 0.66, -2.56);
    bodyGroup.add(lamp);
  });

  // İkonik Üçlü Yuvarlak Kırmızı Stop Lambaları (6 adet)
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xd81414 });
  [-0.78, -0.60, -0.42, 0.42, 0.60, 0.78].forEach((x) => {
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 16), taillightMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(x, 0.66, 2.52);
    bodyGroup.add(tail);
  });

  const tailGlow = new THREE.PointLight(0xff1a1a, 1.8, 6.5);
  tailGlow.position.set(0, 0.65, 2.8);
  bodyGroup.add(tailGlow);

  // Hellfire Turbo Egzoz Alevleri (GLSL Procedural Flame Shader — URP/Flame.shader port)
  const turboFlames = [];
  const exhaustFlameMat = createFlameShaderMaterial({
    color: new THREE.Vector3(1.1, 0.78, 1.85), // Mavi-turuncu cehennem nitrosu
    speed: 3.2,
    flameHeight: 1.25,
    smokeAmount: 0.12,
  });

  [-0.56, 0.56].forEach((ex) => {
    const flameGroup = new THREE.Group();
    // Çapraz iki düzlemle her açıdan hacimli görünen GPU alev jeti
    for (let r = 0; r < 2; r++) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.55), exhaustFlameMat);
      plane.rotation.x = Math.PI / 2;
      plane.rotation.z = r * (Math.PI / 2);
      plane.position.z = 0.72;
      flameGroup.add(plane);
    }
    flameGroup.position.set(ex, 0.34, 2.66);
    flameGroup.visible = false;
    bodyGroup.add(flameGroup);
    turboFlames.push(flameGroup);
  });

  const turboLight = new THREE.PointLight(0xff6818, 0, 14);
  turboLight.position.set(0, 0.45, 3.2);
  bodyGroup.add(turboLight);

  // Tekerlekler (4 adet detaylı krom jantlı)
  const wheels = [];
  [
    [-0.96, 0.34, -1.52],
    [0.96, 0.34, -1.52],
    [-0.96, 0.34, 1.48],
    [0.96, 0.34, 1.48],
  ].forEach(([x, y, z]) => {
    const wGroup = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 22), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wGroup.add(tire);

    const hubcap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.26, 18), chromeMat);
    hubcap.rotation.z = Math.PI / 2;
    wGroup.add(hubcap);

    wGroup.position.set(x, y, z);
    car.add(wGroup);
    wheels.push(wGroup);
  });

  // =========================================================================
  // 2. KOMPLİKE İÇ MEKAN (KOKPİT MODELLEMESİ)
  // =========================================================================
  const interior = new THREE.Group();
  bodyGroup.add(interior);

  // Ön Göğüs (Dashboard) + Ahşap Kaplama Şerit + Krom Çerçeve
  const dashMain = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.34, 0.48), matteInterior);
  dashMain.position.set(0, 0.84, -0.62);
  dashMain.receiveShadow = true;
  interior.add(dashMain);

  const dashWood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 0.025), woodTrimMat);
  dashWood.position.set(0, 0.84, -0.375);
  interior.add(dashWood);

  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.018, 0.032), chromeMat);
  dashTrim.position.set(0, 0.885, -0.375);
  interior.add(dashTrim);

  // Gösterge Paneli Siperliği (Hooded Instrument Cluster)
  const gaugeHood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.20, 0.14), matteInterior);
  gaugeHood.position.set(-0.44, 0.91, -0.41);
  interior.add(gaugeHood);

  // Gerçek Rakamlı Analog Kadranlar (Hız + Devir)
  const speedDial = new THREE.Mesh(
    new THREE.CircleGeometry(0.072, 28),
    new THREE.MeshBasicMaterial({ map: createGaugeTexture('speed') })
  );
  speedDial.position.set(-0.54, 0.90, -0.338);
  interior.add(speedDial);

  const rpmDial = new THREE.Mesh(
    new THREE.CircleGeometry(0.072, 28),
    new THREE.MeshBasicMaterial({ map: createGaugeTexture('rpm') })
  );
  rpmDial.position.set(-0.34, 0.90, -0.338);
  interior.add(rpmDial);

  // Kadran İbreleri
  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff5a22 });
  const speedNeedlePivot = new THREE.Group();
  speedNeedlePivot.position.set(-0.54, 0.90, -0.334);
  const speedNeedleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.058, 0.004), needleMat);
  speedNeedleMesh.position.y = 0.022;
  speedNeedlePivot.add(speedNeedleMesh);
  interior.add(speedNeedlePivot);

  const rpmNeedlePivot = new THREE.Group();
  rpmNeedlePivot.position.set(-0.34, 0.90, -0.334);
  const rpmNeedleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.058, 0.004), needleMat);
  rpmNeedleMesh.position.y = 0.022;
  rpmNeedlePivot.add(rpmNeedleMesh);
  interior.add(rpmNeedlePivot);

  // 3D Klasik Delco Araba Radyosu
  const radioHousing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.06), chromeMat);
  radioHousing.position.set(0.07, 0.84, -0.385);
  interior.add(radioHousing);

  const radioScreenMat = new THREE.MeshBasicMaterial({ color: 0x267546 });
  const radioScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.052), radioScreenMat);
  radioScreen.position.set(0.07, 0.855, -0.352);
  interior.add(radioScreen);

  const radioDialNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.05, 0.005), needleMat);
  radioDialNeedle.position.set(0.0, 0.855, -0.348);
  interior.add(radioDialNeedle);

  [-0.08, 0.22].forEach((kx) => {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.032, 12), chromeMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, 0.82, -0.35);
    interior.add(knob);
  });

  // Torpido Gözü + Krom Kilidi + Orta Konsol & Vites Kolu
  const glovebox = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.16, 0.02), matteInterior);
  glovebox.position.set(0.56, 0.82, -0.37);
  interior.add(glovebox);
  const gloveLock = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 10), chromeMat);
  gloveLock.rotation.x = Math.PI / 2;
  gloveLock.position.set(0.56, 0.86, -0.355);
  interior.add(gloveLock);

  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.86), matteInterior);
  centerConsole.position.set(0.02, 0.50, -0.18);
  interior.add(centerConsole);

  // Krom Vites Kolu + Siyah Topuz
  const shifterStick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.28, 8), chromeMat);
  shifterStick.position.set(0.02, 0.72, -0.24);
  shifterStick.rotation.x = 0.18;
  interior.add(shifterStick);
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), new THREE.MeshStandardMaterial({
    color: 0x0d0c10, roughness: 0.25, metalness: 0.5
  }));
  shifterKnob.position.set(0.02, 0.86, -0.21);
  interior.add(shifterKnob);

  // Kokpit kadran ışığı + Ghost Rider kafasından tavana vuran sıcak ateş yansıması
  const dashLight = new THREE.PointLight(0x55d87e, 0.55, 1.45);
  dashLight.position.set(-0.22, 0.92, -0.20);
  interior.add(dashLight);

  const cabinFireGlow = new THREE.PointLight(0xff5514, 0.75, 2.2);
  cabinFireGlow.position.set(-0.44, 1.32, 0.18);
  interior.add(cabinFireGlow);

  // Koltuklar
  const frontBench = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 0.56), leatherMat);
  frontBench.position.set(0, 0.52, 0.22);
  interior.add(frontBench);

  const frontBackrest = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.54, 0.16), leatherMat);
  frontBackrest.position.set(0, 0.84, 0.48);
  frontBackrest.rotation.x = -0.14;
  interior.add(frontBackrest);

  // Dikiz Aynası — Ghost Rider'ın alevli göz & ateş yansıması + Sallanan Zincir Haç
  const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), chromeMat);
  mirrorArm.position.set(0, 1.41, -0.52);
  interior.add(mirrorArm);

  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.08, 0.024), matteInterior);
  mirrorFrame.position.set(0, 1.35, -0.52);
  interior.add(mirrorFrame);

  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.27, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x221d24, metalness: 0.94, roughness: 0.06 })
  );
  mirrorGlass.position.set(0, 1.35, -0.506);
  interior.add(mirrorGlass);

  // Aynada alevli kurukafa silueti & yanan gözler
  const mirrorFireHalo = new THREE.Mesh(
    new THREE.CircleGeometry(0.024, 12),
    new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.42 })
  );
  mirrorFireHalo.position.set(-0.04, 1.354, -0.504);
  interior.add(mirrorFireHalo);

  [-0.050, -0.030].forEach((mx) => {
    const mEye = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 8), emberMat);
    mEye.position.set(mx, 1.352, -0.503);
    interior.add(mEye);
  });

  // Sallanan Krom Zincir / Haç
  const charmPivot = new THREE.Group();
  charmPivot.position.set(0, 1.31, -0.51);
  const charmCord = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.11, 6), chromeMat);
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
  // 3. DİREKSİYON + SAĞ İSKELET EL + SOL İSKELET EL (SİGARA & VİSKİ RİGİ!)
  // =========================================================================
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.36, 12), matteInterior);
  steeringColumn.position.set(-0.44, 0.84, -0.30);
  steeringColumn.rotation.x = Math.PI / 2 - 0.32;
  interior.add(steeringColumn);

  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(-0.44, 0.90, -0.16);
  steeringWheelGroup.rotation.x = -0.32;
  interior.add(steeringWheelGroup);

  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.014, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0x161418, metalness: 0.32, roughness: 0.38 })
  );
  steeringWheelGroup.add(wheelRim);

  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.032, 16), chromeMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheelGroup.add(wheelHub);

  [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang) => {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.17, 0.01), chromeMat);
    spoke.position.set(Math.sin(ang) * 0.085, Math.cos(ang) * 0.085, 0);
    spoke.rotation.z = -ang;
    steeringWheelGroup.add(spoke);
  });

  function createSkeletonHandMesh(side) {
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.056, 0.025), boneMat);
    hand.add(palm);

    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.05, 6), boneMat);
      finger.position.set(-0.02 + i * 0.013, 0.029, -0.015);
      finger.rotation.x = Math.PI / 2.2;
      hand.add(finger);
    }

    // Başparmak
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.036, 6), boneMat);
    thumb.position.set(-side * 0.032, 0.01, -0.006);
    thumb.rotation.z = side * 0.7;
    hand.add(thumb);

    // Ön kol kemikleri (ulna & radius)
    const bone1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.25, 6), boneMat);
    bone1.position.set(side * 0.012, -0.10, 0.11);
    bone1.rotation.x = Math.PI / 2.6;
    hand.add(bone1);

    const bone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.25, 6), boneMat);
    bone2.position.set(-side * 0.012, -0.10, 0.11);
    bone2.rotation.x = Math.PI / 2.6;
    hand.add(bone2);

    // Deri ceket kol manşeti + metal zımba şerit
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.044, 0.15, 10), jacketMat);
    cuff.position.set(0, -0.16, 0.20);
    cuff.rotation.x = Math.PI / 2.6;
    hand.add(cuff);

    return hand;
  }

  // Sağ el direksiyonda sabit
  const rightHand = createSkeletonHandMesh(1);
  rightHand.position.set(0.165, 0.065, 0.02);
  rightHand.rotation.z = 0.45;
  steeringWheelGroup.add(rightHand);

  // Sol el bağımsız rig (normalde direksiyonda; F'de sigara, G'de viski şişesi kaldırır!)
  const leftHandRig = new THREE.Group();
  interior.add(leftHandRig);

  const leftHand = createSkeletonHandMesh(-1);
  leftHandRig.add(leftHand);

  // --- SOL ELDEKİ SİGARA (HER ZAMAN PARMAKLAR ARASINDA YANAR!) ---
  const cigGroup = new THREE.Group();
  cigGroup.position.set(0.018, 0.042, -0.032);
  cigGroup.rotation.set(0.45, 0.2, -0.35);

  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.024, 8),
    new THREE.MeshStandardMaterial({ color: 0xc98944, roughness: 0.85 })
  );
  cigFilter.rotation.z = Math.PI / 2;
  cigGroup.add(cigFilter);

  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.056, 8),
    new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.9 })
  );
  cigPaper.rotation.z = Math.PI / 2;
  cigPaper.position.x = 0.040;
  cigGroup.add(cigPaper);

  const cigEmberMat = new THREE.MeshBasicMaterial({ color: 0xff4810 });
  const cigEmber = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 8, 8), cigEmberMat);
  cigEmber.position.x = 0.070;
  cigGroup.add(cigEmber);

  const cigLight = new THREE.PointLight(0xff4c12, 0.35, 0.45);
  cigLight.position.set(0.072, 0, 0);
  cigGroup.add(cigLight);

  leftHand.add(cigGroup);

  // --- SOL ELDEKİ VİSKİ / ALKOL ŞİŞESİ (G TUŞUYLA GÖRÜNÜR & KALKAR!) ---
  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(0.015, 0.035, -0.02);
  bottleGroup.rotation.set(0.25, 0, 0.15);
  bottleGroup.visible = false;

  const amberGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8a3d0c,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.82,
  });

  const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.040, 0.16, 14), amberGlassMat);
  bottleBody.position.y = -0.01;
  bottleGroup.add(bottleBody);

  const bottleShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.038, 0.05, 14), amberGlassMat);
  bottleShoulder.position.y = 0.095;
  bottleGroup.add(bottleShoulder);

  const bottleNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.065, 12), amberGlassMat);
  bottleNeck.position.y = 0.152;
  bottleGroup.add(bottleNeck);

  // Eskitilmiş viski etiketi
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0405, 0.041, 0.075, 14, 1, true, -1.1, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xdccaa5, roughness: 0.85 })
  );
  label.position.y = -0.005;
  bottleGroup.add(label);

  leftHand.add(bottleGroup);

  // --- 3D SİGARA DUMANI PARÇACIK HAVUZU (KOKPİT İÇİNDE YÜKSELEN DUMAN) ---
  const smokeTex = createSmokeTexture();
  const smokeParticles = [];
  const smokeGroup = new THREE.Group();
  interior.add(smokeGroup);

  for (let i = 0; i < 24; i++) {
    const smMat = new THREE.SpriteMaterial({
      map: smokeTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(smMat);
    sp.visible = false;
    smokeGroup.add(sp);
    smokeParticles.push({
      sprite: sp,
      life: 0,
      maxLife: 1,
      vx: 0,
      vy: 0,
      vz: 0,
    });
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
      const startScale = bigExhale ? 0.09 : 0.025;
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
  // 4. GHOST RIDER SÜRÜCÜ (ALEVLİ KURUKAFA + KOVBOY ŞAPKASI + ZİNCİRLİ CEKET)
  // =========================================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.44, 0.72, 0.24);
  bodyGroup.add(driverGroup);

  // Siyah deri ceket + kalkık yaka + çapraz metal zincir
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.50, 0.25), jacketMat);
  torso.position.y = 0.16;
  torso.castShadow = true;
  driverGroup.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.10, 10, 1, true), jacketMat);
  collar.position.set(0, 0.42, 0.02);
  driverGroup.add(collar);

  // Göğüste çapraz Ghost Rider zinciri (halkalar)
  for (let i = 0; i < 8; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 6, 10), chromeMat);
    const t = i / 7;
    link.position.set(-0.18 + t * 0.36, 0.36 - t * 0.34, -0.135);
    link.rotation.y = (i % 2) * (Math.PI / 2);
    driverGroup.add(link);
  }

  // Omuz metal zımbaları
  [-0.22, 0.22].forEach((ox) => {
    for (let s = 0; s < 3; s++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.04, 6), chromeMat);
      spike.position.set(ox, 0.41, -0.06 + s * 0.06);
      driverGroup.add(spike);
    }
  });

  // Boyun omuru
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.12, 8), boneMat);
  neck.position.y = 0.43;
  driverGroup.add(neck);

  // Alevli Kurukafa
  const skullGroup = new THREE.Group();
  skullGroup.position.set(0, 0.55, -0.02);
  driverGroup.add(skullGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 16), boneMat);
  cranium.scale.set(0.92, 1.06, 1.04);
  cranium.castShadow = true;
  skullGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.085, 0.125), boneMat);
  jaw.position.set(0, -0.082, -0.022);
  skullGroup.add(jaw);

  // Göz çukurları & yanan ateş gözler
  const socketMat = new THREE.MeshBasicMaterial({ color: 0x090404 });
  [-0.042, 0.042].forEach((ex) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), socketMat);
    socket.position.set(ex, 0.012, -0.096);
    skullGroup.add(socket);

    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), emberMat);
    ember.position.set(ex, 0.012, -0.110);
    skullGroup.add(ember);
  });

  // Ghost Rider GPU Procedural Flame Shader (URP/Flame.shader port) + Yükselen Köz Kıvılcımları
  const skullFlameShaderMat = createFlameShaderMaterial({
    color: new THREE.Vector3(1.85, 0.82, 0.22),
    speed: 1.85,
    flameHeight: 1.15,
    smokeAmount: 0.32,
  });

  // Kafatasını 3 açıdan saran akışkan GPU alev katmanları (her kameradan dolgun görünür!)
  for (let i = 0; i < 3; i++) {
    const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.52), skullFlameShaderMat);
    fPlane.position.set(0, 0.14, 0.01);
    fPlane.rotation.y = (i * Math.PI) / 3;
    skullGroup.add(fPlane);
  }

  // Kafatasından uçuşan sıcak köz kıvılcımları (14 adet ince kıvılcım)
  const skullEmbers = [];
  const emberSparkMat = new THREE.MeshBasicMaterial({ color: 0xffae34, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 5), emberSparkMat.clone());
    skullGroup.add(sp);
    skullEmbers.push({
      mesh: sp,
      angle: Math.random() * Math.PI * 2,
      radius: 0.08 + Math.random() * 0.09,
      phase: Math.random() * Math.PI * 2,
      speed: 1.9 + Math.random() * 1.8,
      maxH: 0.34 + Math.random() * 0.26,
    });
  }

  const skullFireLight = new THREE.PointLight(0xff5212, 2.6, 4.8);
  skullFireLight.position.set(0, 0.12, -0.04);
  skullGroup.add(skullFireLight);

  // Siyah Kovboy Şapkası
  const cowboyHat = new THREE.Group();
  cowboyHat.position.set(0, 0.092, 0.01);
  cowboyHat.rotation.x = 0.08;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.018, 24), hatMat);
  brim.scale.set(0.95, 1, 1.16);
  brim.castShadow = true;
  cowboyHat.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.128, 0.135, 18), hatMat);
  crown.position.y = 0.068;
  crown.castShadow = true;
  cowboyHat.add(crown);

  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.124, 0.128, 0.026, 18),
    new THREE.MeshStandardMaterial({ color: 0x6e1c14, roughness: 0.55 })
  );
  hatBand.position.y = 0.022;
  cowboyHat.add(hatBand);

  skullGroup.add(cowboyHat);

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
        Math.sin(f.angle + elapsed * 2.1) * r + cycle * 0.16
      );
      const s = (1 - cycle * 0.8) * boost;
      f.mesh.scale.setScalar(s);
      f.mesh.material.opacity = (1 - cycle) * 0.95;
    }
    const flicker = Math.sin(elapsed * 26) * 0.35 + Math.cos(elapsed * 17) * 0.2;
    skullFireLight.intensity = (turboActive ? 3.8 : 2.4) + flicker;
    cabinFireGlow.intensity = (turboActive ? 1.35 : 0.72) + flicker * 0.25;
  }

  // =========================================================================
  // 5. FAR IŞIKLARI (GÖLGELİ SPOTLIGHT + VOLUMETRİK FAR HÜZMELERİ!)
  // =========================================================================
  const leftHeadlight = new THREE.SpotLight(0xffe6bd, 24, 110, Math.PI / 5.0, 0.55, 1.2);
  leftHeadlight.position.set(-0.68, 0.68, -2.58);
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

  const rightHeadlight = new THREE.SpotLight(0xffe6bd, 24, 110, Math.PI / 5.0, 0.55, 1.2);
  rightHeadlight.position.set(0.68, 0.68, -2.58);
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

  // Volumetrik Far Hüzmeleri (GLSL Fresnel + Sis Akışı — VolumeSpotLight.shader esintili)
  const beamMat = createVolumetricBeamMaterial();
  const headlightBeams = [];
  [-0.68, 0.68].forEach((bx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 26, 22, 1, true), beamMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(bx, 0.64, -15.6);
    car.add(cone);
    headlightBeams.push(cone);
  });

  const roadFillLight = new THREE.PointLight(0xffdca8, 2.6, 18);
  roadFillLight.position.set(0, 0.6, -3.2);
  car.add(roadFillLight);

  return {
    root: car,
    bodyGroup,
    steeringWheelGroup,
    leftHandRig,
    leftHand,
    cigGroup,
    cigEmberMat,
    cigLight,
    bottleGroup,
    spawnSmokePuff,
    updateSmoke,
    speedNeedlePivot,
    rpmNeedlePivot,
    radioDialNeedle,
    radioScreenMat,
    charmPivot,
    driverGroup,
    skullGroup,
    skullFireLight,
    updateGhostRiderFlames,
    wipers,
    wheels,
    headlights: [leftHeadlight, rightHeadlight],
    headlightBeams,
    roadFillLight,
    headlightMat,
    dashLight,
    turboFlames,
    turboLight,
  };
}
