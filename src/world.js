import * as THREE from 'three';

/**
 * 1 Kez Pişirilmiş (Baked) Gece Fırtına Bulutlu Gökyüzü Dokusu (150+ FPS!)
 */
function createBakedNightCloudsTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#04060d');
  grad.addColorStop(0.45, '#090e1b');
  grad.addColorStop(0.75, '#111828');
  grad.addColorStop(1.0, '#06070d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 68; i++) {
    const x = Math.random() * 512;
    const y = 18 + Math.random() * 145;
    const rx = 28 + Math.random() * 75;
    const ry = 10 + Math.random() * 26;
    const alpha = 0.05 + Math.random() * 0.12;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, rx);
    rg.addColorStop(0, `rgba(95, 118, 165, ${alpha})`);
    rg.addColorStop(1, 'rgba(10, 14, 24, 0)');
    ctx.fillStyle = rg;
    ctx.save();
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(x, y * (rx / ry), rx, 0, Math.PI * 2);
    ctx.fill();
    if (x + rx > 512) {
      ctx.beginPath();
      ctx.arc(x - 512, y * (rx / ry), rx, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Yüksek Detaylı Kraterli Dolunay Dokusu (512x512):
 * Gerçekçi koyu bazalt denizler (Maria), gölgeli çarpma kraterleri, Tycho ışınları ve küresel kenar kararması!
 */
function createDetailedMoonTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, R = 246;

  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();

  // 1) Ana ay yüzeyi (hafif sıcak gümüş-kemik tonu + 3D küresel ışık gradyanı)
  const baseGrad = ctx.createRadialGradient(210, 195, 25, 256, 256, R);
  baseGrad.addColorStop(0.0, '#f4f0e4');
  baseGrad.addColorStop(0.55, '#d5d4cc');
  baseGrad.addColorStop(0.84, '#9b9fa6');
  baseGrad.addColorStop(1.0, '#5a606c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // 2) Büyük koyu ay denizleri (Mare Imbrium, Tranquillitatis, Procellarum, Serenitatis)
  const maria = [
    { x: 188, y: 176, rx: 86, ry: 72, rot: -0.3, a: 0.34 },
    { x: 295, y: 205, rx: 72, ry: 58, rot: 0.4, a: 0.30 },
    { x: 325, y: 278, rx: 62, ry: 50, rot: -0.2, a: 0.28 },
    { x: 158, y: 268, rx: 68, ry: 88, rot: 0.25, a: 0.32 },
    { x: 242, y: 142, rx: 52, ry: 36, rot: 0.1, a: 0.24 },
    { x: 256, y: 295, rx: 46, ry: 32, rot: -0.4, a: 0.20 },
  ];
  for (const m of maria) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.rot);
    ctx.scale(1, m.ry / m.rx);
    const mg = ctx.createRadialGradient(0, 0, 6, 0, 0, m.rx);
    mg.addColorStop(0, `rgba(62, 68, 80, ${m.a})`);
    mg.addColorStop(0.7, `rgba(74, 80, 92, ${m.a * 0.55})`);
    mg.addColorStop(1, 'rgba(74, 80, 92, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, m.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3) Yüzey toz & kayaç pürüzü
  for (let i = 0; i < 650; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * R;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    const sz = 2 + Math.random() * 9;
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(65,70,82,0.08)' : 'rgba(255,252,240,0.08)';
    ctx.beginPath();
    ctx.arc(px, py, sz, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4) Tycho krateri parlak çarpma ışınları (alt kısım)
  const tx = 238, ty = 372;
  ctx.strokeStyle = 'rgba(248, 245, 232, 0.22)';
  for (let r = 0; r < 9; r++) {
    const a = -2.6 + r * 0.34;
    ctx.lineWidth = 2 + (r % 3);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(a) * (120 + (r % 3) * 55), ty + Math.sin(a) * (120 + (r % 3) * 55));
    ctx.stroke();
  }

  // 5) Gölgeli & parlak kenarlı 38 adet çarpma krateri
  const craters = [
    { x: 238, y: 372, r: 19 }, // Tycho
    { x: 185, y: 245, r: 22 }, // Copernicus
    { x: 132, y: 220, r: 15 },
    { x: 318, y: 165, r: 18 },
    { x: 274, y: 122, r: 14 },
    { x: 356, y: 248, r: 16 },
    { x: 298, y: 332, r: 15 },
    { x: 164, y: 334, r: 17 },
  ];
  for (let i = 0; i < 30; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (R - 22);
    craters.push({ x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad, r: 4 + Math.random() * 11 });
  }

  for (const cr of craters) {
    // Dış parlak krater dudak halkası (sol üstten güneş ışığı!)
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.35)';
    ctx.lineWidth = Math.max(1.2, cr.r * 0.14);
    ctx.beginPath();
    ctx.arc(cr.x + cr.r * 0.08, cr.y + cr.r * 0.08, cr.r, -0.4, 2.3);
    ctx.stroke();

    // Krater çukuru iç gölgesi
    const cg = ctx.createRadialGradient(cr.x - cr.r * 0.25, cr.y - cr.r * 0.25, cr.r * 0.1, cr.x, cr.y, cr.r);
    cg.addColorStop(0, 'rgba(42, 46, 56, 0.42)');
    cg.addColorStop(0.75, 'rgba(72, 76, 86, 0.22)');
    cg.addColorStop(1, 'rgba(240, 238, 228, 0.05)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cr.x, cr.y, cr.r * 0.94, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6) Küresel kenar kararması (3D derinlik!)
  const limb = ctx.createRadialGradient(232, 226, R * 0.58, 256, 256, R);
  limb.addColorStop(0, 'rgba(0,0,0,0)');
  limb.addColorStop(0.82, 'rgba(10,14,26,0.22)');
  limb.addColorStop(1, 'rgba(6,8,16,0.68)');
  ctx.fillStyle = limb;
  ctx.fillRect(0, 0, 512, 512);

  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1967 Yol Kenarı Retro Tabela / Neon Motel Tabelası Dokuları (1 kez üretilir!)
 */
function createSignTexture(bg, border, line1, line2, accentColor = '#e6c88a') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.textAlign = 'center';
  ctx.fillStyle = accentColor;
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText(line1, 128, 58);

  ctx.fillStyle = '#ddd3be';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(line2, 128, 96);

  // Hafif pas / eskime lekeleri
  ctx.fillStyle = 'rgba(42, 20, 10, 0.22)';
  for (let i = 0; i < 18; i++) {
    ctx.fillRect(Math.random() * 240, Math.random() * 116, 4 + Math.random() * 14, 2 + Math.random() * 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 140+ FPS Karanlık Route 666 Gece Dünyası:
 * - Yüksek Detaylı Kraterli Dolunay + Süzülen Ay Bulutu
 * - Zengin Yol Kenarı Çeşitliliği: Neon Motel 66, Route 666 Tabelaları, Terkedilmiş Benzinlik/Ahır,
 *   Paslı Eski Araba Enkazı, Kedi Gözü Reflektör Babaları, Çam + Kuru Ağaçlar, Mezarlıklar, Kilise!
 */
export function createGothicWorld(scene) {
  const normalFogColor = new THREE.Color(0x06070d);
  const bloodFogColor = new THREE.Color(0x28060a);
  const coldFogColor = new THREE.Color(0x071420);

  const normalMoonColor = new THREE.Color(0xeef2fa);
  const bloodMoonColor = new THREE.Color(0xd63226);
  const coldMoonColor = new THREE.Color(0x9ad8f4);

  const normalSkyTint = new THREE.Color(0xffffff);
  const bloodSkyTint = new THREE.Color(0xff5a52);
  const coldSkyTint = new THREE.Color(0x88d4ff);

  scene.background = normalFogColor.clone();
  const fog = new THREE.FogExp2(normalFogColor.getHex(), 0.0152);
  scene.fog = fog;

  const ambientLight = new THREE.AmbientLight(0x222b40, 0.78);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x465c85, 0x0d0c12, 0.55);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x95b2db, 1.32);
  moonLight.position.set(16, 36, -32);
  scene.add(moonLight);

  // --- BAKED GECE GÖKYÜZÜ + DETAYLI KRATERLİ DOLUNAY ---
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);

  const skyCloudTex = createBakedNightCloudsTexture();
  const skyCloudMat = new THREE.MeshBasicMaterial({
    map: skyCloudTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  skyGroup.add(new THREE.Mesh(new THREE.SphereGeometry(240, 14, 10), skyCloudMat));

  // Detaylı 512x512 Kraterli Ay
  const moonTex = createDetailedMoonTexture();
  const moonMat = new THREE.MeshBasicMaterial({
    map: moonTex,
    color: 0xeef2fa,
    transparent: true,
    fog: false,
  });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), moonMat);
  moon.position.set(22, 47, -180);
  skyGroup.add(moon);

  // Ayın önünden yavaşça geçen ince gece bulut tülü
  const wispCanvas = document.createElement('canvas');
  wispCanvas.width = 256;
  wispCanvas.height = 128;
  const wCtx = wispCanvas.getContext('2d');
  for (let i = 0; i < 12; i++) {
    const rx = 25 + Math.random() * 48;
    const g = wCtx.createRadialGradient(40 + i * 18, 64 + (Math.random() - 0.5) * 32, 4, 40 + i * 18, 64, rx);
    g.addColorStop(0, 'rgba(10, 14, 24, 0.38)');
    g.addColorStop(1, 'rgba(10, 14, 24, 0)');
    wCtx.fillStyle = g;
    wCtx.fillRect(0, 0, 256, 128);
  }
  const moonWispTex = new THREE.CanvasTexture(wispCanvas);
  moonWispTex.wrapS = THREE.RepeatWrapping;
  const moonWisp = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 22),
    new THREE.MeshBasicMaterial({ map: moonWispTex, transparent: true, opacity: 0.72, depthWrite: false, fog: false })
  );
  moonWisp.position.set(22, 45, -177);
  skyGroup.add(moonWisp);

  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hCtx = haloCanvas.getContext('2d');
  const grad = hCtx.createRadialGradient(64, 64, 14, 64, 64, 64);
  grad.addColorStop(0, 'rgba(190, 210, 242, 0.44)');
  grad.addColorStop(0.45, 'rgba(105, 130, 175, 0.16)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 128, 128);
  const moonHaloMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(haloCanvas),
    color: 0xdce6f8,
    transparent: true,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.scale.set(84, 84, 1);
  moonHalo.position.set(22, 47, -182);
  skyGroup.add(moonHalo);

  // Sokak lambası ışık halesi dokusu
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
  for (let i = 0; i < 240; i++) {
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

  ctx.fillStyle = '#14161c';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    const shade = 14 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  ctx.fillStyle = 'rgba(5, 6, 10, 0.52)';
  ctx.fillRect(92, 0, 52, 512);
  ctx.fillRect(180, 0, 52, 512);
  ctx.fillRect(280, 0, 52, 512);
  ctx.fillRect(368, 0, 52, 512);
  ctx.fillStyle = 'rgba(185, 185, 178, 0.62)';
  ctx.fillRect(24, 0, 10, 512);
  ctx.fillRect(478, 0, 10, 512);
  ctx.fillStyle = 'rgba(215, 162, 54, 0.85)';
  ctx.fillRect(250, 30, 12, 190);
  ctx.fillRect(250, 290, 12, 190);

  const roadTexture = new THREE.CanvasTexture(roadCanvas);
  roadTexture.wrapS = THREE.RepeatWrapping;
  roadTexture.wrapT = THREE.RepeatWrapping;
  roadTexture.repeat.set(1, 24);
  roadTexture.anisotropy = 2;

  const roadWidth = 10.6;
  const roadLength = 340;
  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roadWidth, roadLength),
    new THREE.MeshPhongMaterial({
      map: roadTexture,
      specular: new THREE.Color(0x3a4862),
      shininess: 46,
    })
  );
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -110);
  scene.add(roadMesh);

  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(260, roadLength),
    new THREE.MeshLambertMaterial({ color: 0x080a0c })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(0, -0.04, -110);
  scene.add(groundMesh);

  // =========================================================================
  // ZENGİN 1967 ROUTE 666 YOL KENARI PROPLARI (140+ FPS)
  // =========================================================================
  const propsGroup = new THREE.Group();
  scene.add(propsGroup);

  const barkMat = new THREE.MeshLambertMaterial({ color: 0x181414 });
  const pineMat = new THREE.MeshLambertMaterial({ color: 0x0c1712 });
  const woodPoleMat = new THREE.MeshLambertMaterial({ color: 0x241b15 });
  const ironMat = new THREE.MeshLambertMaterial({ color: 0x2a2e38 });
  const rustRailMat = new THREE.MeshLambertMaterial({ color: 0x423a36 });
  const rustBodyMat = new THREE.MeshLambertMaterial({ color: 0x3b251c });
  const barnMat = new THREE.MeshLambertMaterial({ color: 0x1a1311 });
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x2e313a });
  const churchMat = new THREE.MeshLambertMaterial({ color: 0x0e0f16 });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x151820 });
  const reflectorAmberMat = new THREE.MeshBasicMaterial({ color: 0xff9a2e });
  const reflectorRedMat = new THREE.MeshBasicMaterial({ color: 0xff3426 });

  const motelTex = createSignTexture('#16080b', '#e63b2e', 'MOTEL 66', 'NO VACANCY · VACANT', '#ff543d');
  const routeTex = createSignTexture('#191713', '#c8b896', 'ROUTE 666', 'LAST GAS 66 MI', '#f0e2c2');
  const warnTex = createSignTexture('#241a08', '#d99a26', 'TURN BACK', 'DEAD ROAD AHEAD', '#ffbe3d');

  const sharedRailGeo = new THREE.BoxGeometry(0.08, 0.24, 6.2);
  const sharedPostGeo = new THREE.BoxGeometry(0.10, 0.85, 0.10);
  const sharedPoleGeo = new THREE.CylinderGeometry(0.10, 0.15, 8.8, 5);
  const sharedCrossGeo = new THREE.BoxGeometry(2.2, 0.12, 0.12);
  const sharedWireGeo = new THREE.CylinderGeometry(0.014, 0.014, 26, 3);
  const sharedLampPoleGeo = new THREE.CylinderGeometry(0.06, 0.11, 6.4, 5);
  const sharedLampArmGeo = new THREE.BoxGeometry(1.8, 0.08, 0.08);
  const sharedLampBulbGeo = new THREE.SphereGeometry(0.13, 6, 6);
  const sharedStoneGeo = new THREE.BoxGeometry(0.18, 1.1, 0.55);

  const recycledProps = [];
  const streetLamps = [];
  const flickeringNeons = [];

  const pooledLampLights = [
    new THREE.PointLight(0xffb45c, 5.2, 26, 1.5),
    new THREE.PointLight(0xffb45c, 5.2, 26, 1.5),
  ];
  pooledLampLights.forEach((l) => scene.add(l));

  function createDeadTree() {
    const g = new THREE.Group();
    const h = 5.0 + Math.random() * 4.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.35, h, 5), barkMat);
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

  function createDarkPineTree() {
    const g = new THREE.Group();
    const scale = 0.85 + Math.random() * 0.55;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 5), barkMat);
    trunk.position.y = 1.1;
    g.add(trunk);
    for (let tier = 0; tier < 3; tier++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1 - tier * 0.48, 3.6 - tier * 0.5, 6), pineMat);
      cone.position.y = 3.1 + tier * 2.0;
      g.add(cone);
    }
    g.scale.setScalar(scale);
    return g;
  }

  function createNeonMotelSign() {
    const g = new THREE.Group();
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 5.2, 5), ironMat);
    postL.position.set(-1.3, 2.6, 0);
    g.add(postL);
    const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 5.2, 5), ironMat);
    postR.position.set(1.3, 2.6, 0);
    g.add(postR);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 0.22), ironMat);
    frame.position.y = 4.4;
    g.add(frame);

    const faceMat = new THREE.MeshBasicMaterial({ map: motelTex });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.5), faceMat);
    face.position.set(0, 4.4, 0.12);
    g.add(face);

    flickeringNeons.push({ mat: faceMat, phase: Math.random() * 50 });
    return g;
  }

  function createHighwayBillboard(tex) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.4, 0.12), woodPoleMat);
    post.position.y = 1.7;
    g.add(post);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.15, 0.08),
      [woodPoleMat, woodPoleMat, woodPoleMat, woodPoleMat, new THREE.MeshLambertMaterial({ map: tex }), woodPoleMat]
    );
    board.position.y = 2.95;
    g.add(board);
    return g;
  }

  function createAbandonedGasStation() {
    const g = new THREE.Group();
    // Ana kulübe
    const shack = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 5.4), barnMat);
    shack.position.y = 1.8;
    g.add(shack);
    // Sundurma tavanı + 2 sütun
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.28, 4.2), ironMat);
    canopy.position.set(0, 3.55, 3.8);
    g.add(canopy);
    [-2.8, 2.8].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.5, 0.18), ironMat);
      col.position.set(px, 1.75, 5.4);
      g.add(col);
    });
    // 2 Eski paslı benzin pompası
    [-1.0, 1.0].forEach((px) => {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.45), rustBodyMat);
      pump.position.set(px, 0.78, 3.9);
      g.add(pump);
    });
    // Sundurma altında tek titreyen loş ampul
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffb85c });
    const bulb = new THREE.Mesh(sharedLampBulbGeo, bulbMat);
    bulb.position.set(0, 3.32, 3.8);
    g.add(bulb);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: lampGlowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    glow.position.set(0, 3.2, 3.8);
    glow.scale.set(4.2, 4.2, 1);
    g.add(glow);
    flickeringNeons.push({ mat: bulbMat, glow, phase: Math.random() * 50 });
    return g;
  }

  function createRustedCarWreck() {
    const g = new THREE.Group();
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.62, 4.2), rustBodyMat);
    lower.position.y = 0.45;
    g.add(lower);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.52, 1.9), rustBodyMat);
    roof.position.set(0, 0.98, 0.1);
    g.add(roof);
    g.rotation.set(0.06, 0.42 + Math.random() * 0.5, -0.09);
    return g;
  }

  function createReflectorBollard(isRed) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.85, 0.09), ironMat);
    post.position.y = 0.42;
    g.add(post);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.10), isRed ? reflectorRedMat : reflectorAmberMat);
    eye.position.y = 0.72;
    g.add(eye);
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
    glow.scale.set(3.4, 3.4, 1);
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

  // Bariyerler & Kedi Gözü Reflektör Babaları
  for (let i = 0; i < 18; i++) {
    const z = 20 - (i / 18) * SPAN;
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
    } else {
      const bL = createReflectorBollard(false);
      bL.position.set(-5.55, 0, z);
      propsGroup.add(bL);
      recycledProps.push(bL);

      const bR = createReflectorBollard(true);
      bR.position.set(5.55, 0, z);
      propsGroup.add(bR);
      recycledProps.push(bR);
    }
  }

  for (let i = 0; i < 10; i++) {
    const pole = createUtilityPoleWithWires();
    pole.position.set(7.4, 0, 20 - i * 26);
    propsGroup.add(pole);
    recycledProps.push(pole);
  }

  // Çeşitlendirilmiş ağaçlar (çam + kuru ağaç), sokak lambaları, mezarlıklar, tabelalar!
  for (let i = 0; i < 32; i++) {
    const z = 20 - (i / 32) * SPAN;
    const side = i % 2 === 0 ? -1 : 1;

    const tree = i % 3 === 0 ? createDarkPineTree() : createDeadTree();
    tree.position.set(side * (9.2 + Math.random() * 14), 0, z);
    propsGroup.add(tree);
    recycledProps.push(tree);

    if (i % 4 === 0) {
      const lamp = createStreetLamp(side);
      lamp.position.set(side * 6.5, 0, z);
      propsGroup.add(lamp);
      recycledProps.push(lamp);
    }

    if (i % 8 === 2) {
      const grave = createGraveyardCluster();
      grave.position.set(side * 8.6, 0, z);
      if (side === -1) grave.scale.x = -1;
      propsGroup.add(grave);
      recycledProps.push(grave);
    }
  }

  // Özel 1967 Route 666 Yol Kenarı Noktaları (Neon Motel, Tabelalar, Benzinlik, Eski Araba Enkazları, Kiliseler)
  const motel1 = createNeonMotelSign();
  motel1.position.set(-9.2, 0, -45);
  motel1.rotation.y = 0.25;
  propsGroup.add(motel1);
  recycledProps.push(motel1);

  const motel2 = createNeonMotelSign();
  motel2.position.set(9.4, 0, -175);
  motel2.rotation.y = -0.25;
  propsGroup.add(motel2);
  recycledProps.push(motel2);

  const sign1 = createHighwayBillboard(routeTex);
  sign1.position.set(7.2, 0, -24);
  sign1.rotation.y = -0.18;
  propsGroup.add(sign1);
  recycledProps.push(sign1);

  const sign2 = createHighwayBillboard(warnTex);
  sign2.position.set(-7.3, 0, -118);
  sign2.rotation.y = 0.18;
  propsGroup.add(sign2);
  recycledProps.push(sign2);

  const gasStation = createAbandonedGasStation();
  gasStation.position.set(-15.5, 0, -96);
  gasStation.rotation.y = Math.PI / 2;
  propsGroup.add(gasStation);
  recycledProps.push(gasStation);

  const wreck1 = createRustedCarWreck();
  wreck1.position.set(7.8, 0, -68);
  propsGroup.add(wreck1);
  recycledProps.push(wreck1);

  const wreck2 = createRustedCarWreck();
  wreck2.position.set(-8.1, 0, -210);
  propsGroup.add(wreck2);
  recycledProps.push(wreck2);

  for (let i = 0; i < 2; i++) {
    const church = createChurchSilhouette();
    const side = i === 0 ? -1 : 1;
    church.position.set(side * 34, 0, -80 - i * 130);
    if (side === 1) church.rotation.y = Math.PI;
    propsGroup.add(church);
    recycledProps.push(church);
  }

  // --- GECE YAĞMURU PARÇACIKLARI ---
  const particleCount = 200;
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
    new THREE.PointsMaterial({ color: 0x9aa8be, size: 0.11, transparent: true, opacity: 0.44 })
  );
  scene.add(rainParticles);

  // --- DRİFT LASTİK İZLERİ ---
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
    skyCloudTex.offset.x = (elapsed * 0.0045) % 1;
    moonWispTex.offset.x = (elapsed * 0.012) % 1;
    roadTexture.offset.y += (speedMps * dt) / (roadLength / 24);

    const dz = speedMps * dt;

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

    // Neon motel & benzinlik titremesi
    for (let i = 0; i < flickeringNeons.length; i++) {
      const fn = flickeringNeons[i];
      const on = Math.sin(elapsed * 17 + fn.phase) * Math.sin(elapsed * 37 + fn.phase) > -0.62;
      if (fn.glow) fn.glow.visible = on;
      fn.mat.color.setHex(on ? 0xffffff : 0x4a2c24);
    }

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
    const targetDensity = mood === 'blood' ? 0.026 : mood === 'cold' ? 0.022 : 0.0152;
    fog.color.lerp(targetFog, dt * 1.8);
    scene.background.copy(fog.color);
    fog.density += (targetDensity - fog.density) * dt * 1.8;

    const targetMoon = mood === 'blood' ? bloodMoonColor : mood === 'cold' ? coldMoonColor : normalMoonColor;
    moonMat.color.lerp(targetMoon, dt * 1.8);
    moonHaloMat.color.lerp(targetMoon, dt * 1.8);

    const targetTint = mood === 'blood' ? bloodSkyTint : mood === 'cold' ? coldSkyTint : normalSkyTint;
    skyCloudMat.color.lerp(targetTint, dt * 1.8);
  }

  return { update, setMood, addSkidMark };
}
