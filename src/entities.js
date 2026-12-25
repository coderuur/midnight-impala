import * as THREE from 'three';

/**
 * Normal Trafik Arabaları + 6 Çeşit Paranormal Gece Olayı Yöneticisi
 */
export function createEntitiesManager(scene, audio, world, callbacks) {
  const trafficGroup = new THREE.Group();
  const paranormalGroup = new THREE.Group();
  scene.add(trafficGroup);
  scene.add(paranormalGroup);

  const trafficCars = [];
  const activeEvents = [];

  // Şerit merkezleri: Sol (karşı şerit) = -2.55, Sağ (bizim şerit) = +2.55
  const LANE_LEFT = -2.55;
  const LANE_RIGHT = 2.55;

  // =========================================================================
  // 1. NORMAL TRAFİK ARABALARI
  // =========================================================================
  const trafficColors = [0x1c2028, 0x2b1d1c, 0x1a2620, 0x26262a, 0x2e2820];

  function buildTrafficCar(oncoming) {
    const g = new THREE.Group();
    const color = trafficColors[Math.floor(Math.random() * trafficColors.length)];
    const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.8, roughness: 0.2 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.58, 4.35), bodyMat);
    chassis.position.y = 0.56;
    g.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.54, 2.05), glassMat);
    cabin.position.set(0, 1.08, 0.15);
    g.add(cabin);

    // Ön Farlar (-Z yönünde)
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff1cc });
    [-0.65, 0.65].forEach((x) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), headMat);
      f.position.set(x, 0.62, -2.18);
      g.add(f);
    });

    // Arka Stoplar (+Z yönünde)
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xd91818 });
    [-0.65, 0.65].forEach((x) => {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), tailMat);
      t.position.set(x, 0.62, 2.18);
      g.add(t);
    });

    if (oncoming) {
      // Karşıdan gelen araba bize doğru (+Z) dönsün ve far ışığı yaysın
      g.rotation.y = Math.PI;
      const beam = new THREE.PointLight(0xffe7b8, 3.8, 20);
      beam.position.set(0, 0.75, -2.6);
      g.add(beam);
    } else {
      const redGlow = new THREE.PointLight(0xff1e1e, 1.6, 8);
      redGlow.position.set(0, 0.7, 2.6);
      g.add(redGlow);
    }

    return g;
  }

  let trafficSpawnTimer = 3.5;

  function spawnTrafficCar() {
    const oncoming = Math.random() < 0.58;
    const mesh = buildTrafficCar(oncoming);
    const laneX = oncoming ? LANE_LEFT : LANE_RIGHT;
    mesh.position.set(laneX, 0, -185 - Math.random() * 45);
    trafficGroup.add(mesh);

    trafficCars.push({
      mesh,
      oncoming,
      laneX,
      // Kendi şeridinde giden araç ~14-20 m/s, karşıdan gelen ~22-30 m/s
      worldSpeed: oncoming ? -(22 + Math.random() * 8) : 13 + Math.random() * 6,
      hit: false,
      whooshed: false,
    });
  }

  // =========================================================================
  // 2. PARANORMAL OLAYLAR (6 ÇEŞİT)
  // =========================================================================
  let eventTimer = 9.0; // İlk paranormal olay yaklaşık 9 saniye sonra
  let lastEventType = -1;

  function spawnGhostOnRoad() {
    const g = new THREE.Group();
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xb8e6ff,
      transparent: true,
      opacity: 0.72,
    });

    // Uzun süzülen gotik hayalet silueti
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.52, 2.15, 10), ghostMat);
    cloak.position.y = 1.1;
    g.add(cloak);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), ghostMat);
    head.position.y = 2.28;
    g.add(head);

    // Parlayan beyaz gözler
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
      eye.position.set(ex, 2.3, 0.19);
      g.add(eye);
    });

    const aura = new THREE.PointLight(0x80d4ff, 4.2, 16);
    aura.position.set(0, 1.6, 0.3);
    g.add(aura);

    const x = Math.random() < 0.5 ? LANE_RIGHT : 0;
    g.position.set(x, 0, -135);
    paranormalGroup.add(g);

    callbacks.onEventStart('SİSLERİN İÇİNDE BİR SİLUET BELİRDİ...', 'cold');
    audio.triggerParanormalSound('whisper');
    audio.setRadioInterference(0.85, 5.5);
    world.setMood('cold');

    activeEvents.push({
      type: 'ghost_road',
      mesh: g,
      age: 0,
      maxAge: 9,
      vanished: false,
      update(dt, speedMps) {
        this.age += dt;
        g.position.z += speedMps * dt;
        g.position.y = Math.sin(this.age * 3.5) * 0.18;
        // Araba çok yaklaşınca ürpertici şekilde kaybolur!
        if (!this.vanished && g.position.z > -11) {
          this.vanished = true;
          audio.triggerParanormalSound('screech');
          callbacks.onParanormalFlash('cold');
          callbacks.onHeadlightFlicker(1.6);
          world.setMood('normal');
          return true;
        }
        if (g.position.z > 12 || this.age > this.maxAge) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  function spawnRavenFlock() {
    const flock = new THREE.Group();
    const crowMat = new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.7 });
    const birds = [];

    for (let i = 0; i < 14; i++) {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), crowMat);
      body.rotation.x = Math.PI / 2;
      bird.add(body);

      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.18), crowMat);
      wingL.position.x = -0.24;
      bird.add(wingL);

      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.18), crowMat);
      wingR.position.x = 0.24;
      bird.add(wingR);

      bird.position.set(
        (Math.random() - 0.5) * 9,
        1.4 + Math.random() * 3.8,
        (Math.random() - 0.5) * 14
      );
      flock.add(bird);
      birds.push({ bird, wingL, wingR, phase: Math.random() * 10 });
    }

    flock.position.set(0, 0, -95);
    paranormalGroup.add(flock);

    callbacks.onEventStart('KARANLIKTAN KUZGUN SÜRÜSÜ YÜKSELİYOR', 'blood');
    audio.triggerParanormalSound('crows');

    activeEvents.push({
      type: 'crows',
      mesh: flock,
      age: 0,
      update(dt, speedMps) {
        this.age += dt;
        flock.position.z += (speedMps + 18) * dt;
        for (const b of birds) {
          const flap = Math.sin(this.age * 19 + b.phase) * 0.75;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;
          b.bird.position.y += Math.sin(this.age * 4 + b.phase) * dt * 0.8;
        }
        return flock.position.z > 20 || this.age > 8;
      },
    });
  }

  function spawnBloodMoonFog() {
    callbacks.onEventStart('KANLI AY YÜKSELDİ — SİS BASTIRIYOR', 'blood');
    audio.triggerParanormalSound('bell');
    audio.setRadioInterference(0.7, 7.5);
    world.setMood('blood');
    callbacks.onHeadlightFlicker(2.0);

    activeEvents.push({
      type: 'blood_moon',
      mesh: null,
      age: 0,
      update(dt) {
        this.age += dt;
        if (this.age > 8.5) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  function spawnPhantomHitchhiker() {
    const g = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.9 });
    const boneMat = new THREE.MeshBasicMaterial({ color: 0xe6d8c0 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b1f });

    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.55, 8), darkMat);
    coat.position.y = 0.8;
    g.add(coat);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), boneMat);
    skull.position.y = 1.78;
    g.add(skull);

    // Kaldırılmış otostop kolu
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), darkMat);
    arm.position.set(-0.42, 1.45, 0);
    arm.rotation.z = 1.15;
    g.add(arm);

    [-0.06, 0.06].forEach((ex) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
      e.position.set(ex, 1.8, 0.16);
      g.add(e);
    });

    const glow = new THREE.PointLight(0xff3b1f, 3.0, 10);
    glow.position.set(0, 1.7, 0.4);
    g.add(glow);

    g.position.set(5.45, 0, -145);
    paranormalGroup.add(g);

    callbacks.onEventStart('YOL KENARINDA BİR OTOSTOPÇU EL KALDIRIYOR...', 'blood');
    audio.setRadioInterference(0.95, 5.0);
    audio.triggerParanormalSound('whisper');

    activeEvents.push({
      type: 'hitchhiker',
      mesh: g,
      age: 0,
      passed: false,
      update(dt, speedMps) {
        this.age += dt;
        g.position.z += speedMps * dt;
        if (!this.passed && g.position.z > -4) {
          this.passed = true;
          callbacks.onHeadlightFlicker(1.4);
          callbacks.onParanormalFlash('blood');
        }
        return g.position.z > 20 || this.age > 11;
      },
    });
  }

  function spawnGhostCar() {
    const g = new THREE.Group();
    const ghostPaint = new THREE.MeshBasicMaterial({
      color: 0x35e095,
      transparent: true,
      opacity: 0.42,
      wireframe: false,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x85ffd0,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 4.6), ghostPaint);
    chassis.position.y = 0.58;
    g.add(chassis);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.64, 4.64), wireMat).translateY(0.58));

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 2.0), ghostPaint);
    cabin.position.y = 1.12;
    g.add(cabin);

    const eerieLight = new THREE.PointLight(0x38ffaa, 6.0, 22);
    eerieLight.position.set(0, 1.1, 0);
    g.add(eerieLight);

    const laneX = Math.random() < 0.5 ? LANE_RIGHT : LANE_LEFT;
    g.position.set(laneX, 0.15, -175);
    paranormalGroup.add(g);

    callbacks.onEventStart('HAYALET ARAÇ TERS YÖNDEN ÜZERİNE GELİYOR!', 'cold');
    audio.triggerParanormalSound('ghostCar');
    audio.setRadioInterference(0.9, 5.0);
    world.setMood('cold');

    activeEvents.push({
      type: 'ghost_car',
      mesh: g,
      age: 0,
      phased: false,
      update(dt, speedMps, playerX) {
        this.age += dt;
        g.position.z += (speedMps + 28) * dt;
        g.position.y = 0.18 + Math.sin(this.age * 7) * 0.08;

        // Hayalet arabanın içinden geçersek soğuk şok dalgası!
        if (!this.phased && Math.abs(g.position.z) < 3.5 && Math.abs(g.position.x - playerX) < 1.9) {
          this.phased = true;
          callbacks.onParanormalFlash('cold');
          callbacks.onHeadlightFlicker(1.5);
          audio.triggerParanormalSound('screech');
        }
        if (g.position.z > 20 || this.age > 9) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  function spawnShadowPillars() {
    const group = new THREE.Group();
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050208,
      transparent: true,
      opacity: 0.88,
    });
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0x9c1e2e,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });

    const pillars = [];
    const positions = [
      { x: LANE_RIGHT, z: -120 },
      { x: LANE_LEFT, z: -155 },
      { x: 0, z: -188 },
    ];

    positions.forEach((p) => {
      const col = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 5.2, 8), shadowMat);
      mesh.position.y = 2.6;
      col.add(mesh);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.92, 5.25, 8), rimMat);
      rim.position.y = 2.6;
      col.add(rim);
      col.position.set(p.x, 0, p.z);
      group.add(col);
      pillars.push(col);
    });

    paranormalGroup.add(group);
    callbacks.onEventStart('ASFALTTAN KARANLIK GÖLGE SÜTUNLARI YÜKSELİYOR!', 'blood');
    audio.triggerParanormalSound('bell');
    audio.setRadioInterference(0.75, 6.0);

    activeEvents.push({
      type: 'shadow_pillars',
      mesh: group,
      age: 0,
      update(dt, speedMps, playerX) {
        this.age += dt;
        let allPassed = true;
        for (const col of pillars) {
          col.position.z += speedMps * dt;
          col.rotation.y += dt * 1.4;
          if (col.position.z < 18) allPassed = false;
          if (
            !col.userData.hit &&
            Math.abs(col.position.z) < 2.2 &&
            Math.abs(col.position.x - playerX) < 1.35
          ) {
            col.userData.hit = true;
            callbacks.onParanormalFlash('blood');
            callbacks.onHeadlightFlicker(1.2);
            audio.triggerParanormalSound('screech');
          }
        }
        return allPassed || this.age > 14;
      },
    });
  }

  const eventSpawners = [
    spawnGhostOnRoad,
    spawnRavenFlock,
    spawnBloodMoonFog,
    spawnPhantomHitchhiker,
    spawnGhostCar,
    spawnShadowPillars,
  ];

  function triggerRandomParanormalEvent() {
    let idx = Math.floor(Math.random() * eventSpawners.length);
    if (idx === lastEventType) idx = (idx + 1) % eventSpawners.length;
    lastEventType = idx;
    eventSpawners[idx]();
  }

  function update(dt, speedMps, playerX) {
    // --- Trafik Doğurma & Güncelleme ---
    if (speedMps > 4) {
      trafficSpawnTimer -= dt;
      if (trafficSpawnTimer <= 0 && trafficCars.length < 4) {
        spawnTrafficCar();
        trafficSpawnTimer = 3.8 + Math.random() * 4.2;
      }
    }

    for (let i = trafficCars.length - 1; i >= 0; i--) {
      const c = trafficCars[i];
      // Göreli hız: araba bize doğru yaklaşır (speedMps - c.worldSpeed)
      const relSpeed = speedMps - c.worldSpeed;
      c.mesh.position.z += relSpeed * dt;

      // Yanından hızlı geçince rüzgar / whoosh sesi
      if (!c.whooshed && c.mesh.position.z > -3 && c.mesh.position.z < 5 && Math.abs(relSpeed) > 15) {
        c.whooshed = true;
        audio.playPassByWhoosh();
      }

      // Çarpışma kontrolü
      if (
        !c.hit &&
        Math.abs(c.mesh.position.z) < 4.1 &&
        Math.abs(c.mesh.position.x - playerX) < 1.75
      ) {
        c.hit = true;
        audio.playCrash();
        callbacks.onTrafficCrash();
      }

      if (c.mesh.position.z > 32 || c.mesh.position.z < -260) {
        trafficGroup.remove(c.mesh);
        trafficCars.splice(i, 1);
      }
    }

    // --- Paranormal Olay Zamanlayıcısı ---
    if (speedMps > 6 && activeEvents.length === 0) {
      eventTimer -= dt;
      if (eventTimer <= 0) {
        triggerRandomParanormalEvent();
        eventTimer = 11 + Math.random() * 9;
      }
    }

    for (let i = activeEvents.length - 1; i >= 0; i--) {
      const ev = activeEvents[i];
      const done = ev.update(dt, speedMps, playerX);
      if (done) {
        if (ev.mesh) paranormalGroup.remove(ev.mesh);
        activeEvents.splice(i, 1);
        callbacks.onEventEnd();
      }
    }
  }

  return {
    update,
    triggerRandomParanormalEvent,
  };
}
