import * as THREE from 'three';

/**
 * Paranormal Gece Olayları Yöneticisi (11 Çeşit Paranormal Olay + Gerçek Sürüş Etkileri!)
 * Her olay direksiyon çekmesi, hız yavaşlatma/ani fırlama, EMP motor kesintisi veya çarpışma sarsıntısı üretir!
 */
export function createEntitiesManager(scene, audio, world, callbacks) {
  const paranormalGroup = new THREE.Group();
  scene.add(paranormalGroup);

  const activeEvents = [];
  const LANE_LEFT = -2.55;
  const LANE_RIGHT = 2.55;

  let eventTimer = 7.0;
  let lastEventType = -1;

  // Sıfır-GC sürüş etki nesnesi (main.js her kare okur ve fiziğe uygular)
  const drivingEffect = {
    steerPull: 0,      // -1..+1 direksiyonu sola/sağa çeken hayalet kuvvet
    speedDrag: 0,      // 0..1 yoğun sis / buz / yerçekimi frenleme etkisi
    speedBoost: 0,     // 0..1 cehennem yarığı ani hızlanma darbesi
    engineStall: false,// EMP plazma küresi kısa süreli motor/far kesintisi
    suspendBounce: 0,  // yerçekimi / tazı çarpması süspansiyon sallantısı
    shake: 0,          // ek kamera/gövde sarsıntısı
  };

  // --- 1. SİSLERİN İÇİNDEKİ HAYALET SİLUET (Direksiyonu kendine çeker, çarpmazsan sıyrılırsın) ---
  function spawnGhostOnRoad() {
    const g = new THREE.Group();
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0xb8e6ff, transparent: true, opacity: 0.72 });
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.52, 2.15, 10), ghostMat);
    cloak.position.y = 1.1;
    g.add(cloak);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), ghostMat);
    head.position.y = 2.28;
    g.add(head);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeMat);
      eye.position.set(ex, 2.3, 0.19);
      g.add(eye);
    });
    const aura = new THREE.PointLight(0x80d4ff, 4.2, 16);
    aura.position.set(0, 1.6, 0.3);
    g.add(aura);

    const x = Math.random() < 0.5 ? LANE_RIGHT : LANE_LEFT;
    g.position.set(x, 0, -135);
    paranormalGroup.add(g);

    callbacks.onEventStart('SİSLERİN İÇİNDE BİR SİLUET YOLU KESTİ — KAÇ!', 'cold');
    audio.triggerParanormalSound('whisper');
    audio.setRadioInterference(0.85, 5.5);
    world.setMood('cold');

    activeEvents.push({
      mesh: g,
      age: 0,
      hit: false,
      update(dt, speedMps, playerX, fx) {
        this.age += dt;
        g.position.z += speedMps * dt;
        g.position.y = Math.sin(this.age * 3.5) * 0.18;

        // Yaklaşırken direksiyonu hafifçe hayaletin olduğu şeride doğru çeker!
        if (g.position.z > -45 && g.position.z < -4) {
          fx.steerPull += Math.sign(playerX - g.position.x) * 0.32;
        }
        if (!this.hit && Math.abs(g.position.z) < 4.0 && Math.abs(g.position.x - playerX) < 1.8) {
          this.hit = true;
          fx.speedDrag = 0.75;
          fx.shake = 0.22;
          audio.triggerParanormalSound('screech');
          callbacks.onParanormalFlash('cold');
          callbacks.onHeadlightFlicker(2.0);
        }
        if (g.position.z > 14 || this.age > 9.5) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  // --- 2. KUZGUN SÜRÜSÜ (Ön cama dalış + direksiyon rüzgar savurması) ---
  function spawnRavenFlock() {
    const flock = new THREE.Group();
    const crowMat = new THREE.MeshLambertMaterial({ color: 0x050507 });
    const birds = [];
    for (let i = 0; i < 16; i++) {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 5), crowMat);
      body.rotation.x = Math.PI / 2;
      bird.add(body);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.18), crowMat);
      wingL.position.x = -0.24;
      bird.add(wingL);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.18), crowMat);
      wingR.position.x = 0.24;
      bird.add(wingR);
      bird.position.set((Math.random() - 0.5) * 9, 1.2 + Math.random() * 3.2, (Math.random() - 0.5) * 14);
      flock.add(bird);
      birds.push({ bird, wingL, wingR, phase: Math.random() * 10 });
    }
    flock.position.set(0, 0, -95);
    paranormalGroup.add(flock);

    callbacks.onEventStart('KARANLIKTAN KUZGUN SÜRÜSÜ ÖN CAMA DALIYOR', 'blood');
    audio.triggerParanormalSound('crows');

    activeEvents.push({
      mesh: flock,
      age: 0,
      update(dt, speedMps, _px, fx) {
        this.age += dt;
        flock.position.z += (speedMps + 18) * dt;
        for (const b of birds) {
          const flap = Math.sin(this.age * 19 + b.phase) * 0.75;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;
          b.bird.position.y += Math.sin(this.age * 4 + b.phase) * dt * 0.8;
        }
        if (flock.position.z > -18 && flock.position.z < 6) {
          fx.steerPull += Math.sin(this.age * 14) * 0.52;
          fx.shake = 0.08;
        }
        return flock.position.z > 20 || this.age > 8;
      },
    });
  }

  // --- 3. KANLI AY TUTULMASI & LANETLİ SİS (Aracı ağırlaştırır, hızı keser) ---
  function spawnBloodMoonFog() {
    callbacks.onEventStart('KANLI AY TUTULMASI — SİS MOTORU BOĞUYOR', 'blood');
    audio.triggerParanormalSound('bell');
    audio.setRadioInterference(0.75, 8.0);
    world.setMood('blood');
    callbacks.onHeadlightFlicker(2.2);

    activeEvents.push({
      mesh: null,
      age: 0,
      update(dt, _s, _px, fx) {
        this.age += dt;
        fx.speedDrag = 0.30;
        fx.steerPull += Math.sin(this.age * 2.4) * 0.28;
        if (this.age > 8.5) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  // --- 4. KARANLIK OTOSTOPÇU (Direksiyonu sağ kenara doğru çeker!) ---
  function spawnPhantomHitchhiker() {
    const g = new THREE.Group();
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x0a0a0e });
    const boneMat = new THREE.MeshBasicMaterial({ color: 0xe6d8c0 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b1f });
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.55, 8), darkMat);
    coat.position.y = 0.8;
    g.add(coat);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), boneMat);
    skull.position.y = 1.78;
    g.add(skull);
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

    callbacks.onEventStart('YOL KENARINDAKİ OTOSTOPÇU DİREKSİYONU ÇEKİYOR', 'blood');
    audio.setRadioInterference(0.95, 5.5);
    audio.triggerParanormalSound('whisper');

    activeEvents.push({
      mesh: g,
      age: 0,
      passed: false,
      update(dt, speedMps, _px, fx) {
        this.age += dt;
        g.position.z += speedMps * dt;
        // Yaklaştıkça sağ yol kenarına doğru güçlü çekim (sola karşı koymalısın!)
        if (g.position.z > -55 && g.position.z < 2) {
          fx.steerPull += -0.68; // sağa çeker
        }
        if (!this.passed && g.position.z > -4) {
          this.passed = true;
          callbacks.onHeadlightFlicker(1.4);
          callbacks.onParanormalFlash('blood');
        }
        return g.position.z > 20 || this.age > 11;
      },
    });
  }

  // --- 5. HAYALET ARAÇ (Ters şeritten üzerine gelir — kaçmazsan sert savurma!) ---
  function spawnGhostCar() {
    const g = new THREE.Group();
    const ghostPaint = new THREE.MeshBasicMaterial({ color: 0x35e095, transparent: true, opacity: 0.42 });
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x85ffd0, wireframe: true, transparent: true, opacity: 0.55 });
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

    callbacks.onEventStart('HAYALET ARAÇ ŞERİDİNE GİRDİ — ŞERİT DEĞİŞTİR!', 'cold');
    audio.triggerParanormalSound('ghostCar');
    audio.setRadioInterference(0.9, 5.0);
    world.setMood('cold');

    activeEvents.push({
      mesh: g,
      age: 0,
      phased: false,
      knockTimer: 0,
      knockDir: 1,
      update(dt, speedMps, playerX, fx) {
        this.age += dt;
        g.position.z += (speedMps + 28) * dt;
        g.position.y = 0.18 + Math.sin(this.age * 7) * 0.08;

        if (!this.phased && Math.abs(g.position.z) < 3.8 && Math.abs(g.position.x - playerX) < 1.95) {
          this.phased = true;
          this.knockTimer = 1.1;
          this.knockDir = playerX >= g.position.x ? -1 : 1;
          callbacks.onParanormalFlash('cold');
          callbacks.onHeadlightFlicker(2.0);
          audio.triggerParanormalSound('screech');
        }
        if (this.knockTimer > 0) {
          this.knockTimer -= dt;
          fx.steerPull += this.knockDir * 1.15;
          fx.speedDrag = 0.65;
          fx.shake = 0.24;
        }
        if (g.position.z > 20 || this.age > 9) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  // --- 6. KARANLIK GÖLGE SÜTUNLARI (Slalom engelleri — çarparsan sert fren & savrulma!) ---
  function spawnShadowPillars() {
    const group = new THREE.Group();
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x050208, transparent: true, opacity: 0.88 });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x9c1e2e, wireframe: true, transparent: true, opacity: 0.35 });
    const pillars = [];
    [
      { x: LANE_RIGHT, z: -120 },
      { x: LANE_LEFT, z: -155 },
      { x: 0, z: -188 },
    ].forEach((p) => {
      const col = new THREE.Group();
      col.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 5.2, 8), shadowMat).translateY(2.6));
      col.add(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.92, 5.25, 8), rimMat).translateY(2.6));
      col.position.set(p.x, 0, p.z);
      group.add(col);
      pillars.push(col);
    });

    paranormalGroup.add(group);
    callbacks.onEventStart('GÖLGE SÜTUNLARI YÜKSELDİ — ARALARINDAN GEÇ!', 'blood');
    audio.triggerParanormalSound('bell');
    audio.setRadioInterference(0.75, 6.0);

    activeEvents.push({
      mesh: group,
      age: 0,
      joltTimer: 0,
      joltDir: 1,
      update(dt, speedMps, playerX, fx) {
        this.age += dt;
        let allPassed = true;
        for (const col of pillars) {
          col.position.z += speedMps * dt;
          col.rotation.y += dt * 1.4;
          if (col.position.z < 18) allPassed = false;
          if (!col.userData.hit && Math.abs(col.position.z) < 2.3 && Math.abs(col.position.x - playerX) < 1.4) {
            col.userData.hit = true;
            this.joltTimer = 0.85;
            this.joltDir = Math.random() < 0.5 ? 1 : -1;
            callbacks.onParanormalFlash('blood');
            callbacks.onHeadlightFlicker(1.4);
            audio.triggerParanormalSound('screech');
          }
        }
        if (this.joltTimer > 0) {
          this.joltTimer -= dt;
          fx.steerPull += this.joltDir * 0.95;
          fx.speedDrag = 0.6;
          fx.shake = 0.22;
        }
        return allPassed || this.age > 14;
      },
    });
  }

  // --- 7. YENİ: CEHENNEM TAZILARI (İki kapının yanında koşup araca yanlardan çarpar!) ---
  function spawnHellhounds() {
    const pack = new THREE.Group();
    const furMat = new THREE.MeshLambertMaterial({ color: 0x090507 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e14 });
    const hounds = [];

    [-1, 1].forEach((side) => {
      const h = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 1.35), furMat);
      torso.position.y = 0.68;
      h.add(torso);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 0.45), furMat);
      head.position.set(0, 0.86, -0.78);
      h.add(head);
      [-0.08, 0.08].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), eyeMat);
        eye.position.set(ex, 0.90, -1.01);
        h.add(eye);
      });
      const glow = new THREE.PointLight(0xff2214, 2.6, 8);
      glow.position.set(0, 0.9, -0.8);
      h.add(glow);
      h.position.set(side * 4.2, 0, -40);
      pack.add(h);
      hounds.push({ mesh: h, side, lungePhase: side > 0 ? 0 : Math.PI });
    });

    paranormalGroup.add(pack);
    callbacks.onEventStart('CEHENNEM TAZILARI İKİ YANDAN ARACA SALDIRIYOR!', 'blood');
    audio.triggerParanormalSound('crows');
    audio.setRadioInterference(0.85, 7.0);
    world.setMood('blood');

    activeEvents.push({
      mesh: pack,
      age: 0,
      update(dt, _speedMps, playerX, fx) {
        this.age += dt;
        for (const h of hounds) {
          // Tazılar arabanın iki yanına yetişip kapılara hamle yapar!
          const targetZ = this.age < 6.2 ? -0.4 + Math.sin(this.age * 3 + h.lungePhase) * 1.4 : 26;
          h.mesh.position.z += (targetZ - h.mesh.position.z) * Math.min(1, dt * 2.5);
          const lunge = Math.max(0, Math.sin(this.age * 3.8 + h.lungePhase));
          const targetX = playerX + h.side * (2.6 - lunge * 1.05);
          h.mesh.position.x += (targetX - h.mesh.position.x) * Math.min(1, dt * 6);
          h.mesh.position.y = Math.abs(Math.sin(this.age * 16 + h.lungePhase)) * 0.24;

          if (lunge > 0.92 && Math.abs(h.mesh.position.z) < 2.2) {
            fx.steerPull += h.side * 0.85; // araca yandan çarpıp karşı yöne iter!
            fx.suspendBounce = 0.055 * h.side;
            fx.shake = 0.14;
          }
        }
        if (this.age > 7.8) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  // --- 8. YENİ: EMP PLAZMA KÜRESİ (Motoru kısa süre stop ettirir, farları & teybi keser!) ---
  function spawnEmpOrb() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xd8f4ff })
    );
    g.add(core);
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.55, 1),
      new THREE.MeshBasicMaterial({ color: 0x38b6ff, wireframe: true, transparent: true, opacity: 0.72 })
    );
    g.add(shell);
    const orbLight = new THREE.PointLight(0x4ec8ff, 9.0, 32);
    g.add(orbLight);

    g.position.set(0, 2.8, -145);
    paranormalGroup.add(g);

    callbacks.onEventStart('EMP PLAZMA KÜRESİ — ELEKTRİK & MOTOR KESİLİYOR!', 'cold');
    audio.triggerParanormalSound('ghostCar');
    audio.setRadioInterference(1.0, 6.5);
    world.setMood('cold');

    activeEvents.push({
      mesh: g,
      age: 0,
      empTriggered: false,
      stallTimer: 0,
      update(dt, speedMps, _px, fx) {
        this.age += dt;
        g.position.z += (speedMps * 0.85) * dt;
        g.position.x = Math.sin(this.age * 2.8) * 2.8;
        g.position.y = 2.6 + Math.cos(this.age * 4.0) * 0.45;
        shell.rotation.y += dt * 3.5;
        shell.rotation.x += dt * 2.2;

        if (!this.empTriggered && g.position.z > -18) {
          this.empTriggered = true;
          this.stallTimer = 2.0;
          callbacks.onParanormalFlash('cold');
          callbacks.onHeadlightFlicker(2.3);
          audio.triggerParanormalSound('screech');
        }
        if (this.stallTimer > 0) {
          this.stallTimer -= dt;
          fx.engineStall = true;
          fx.speedDrag = 0.42;
          fx.shake = 0.12;
        }
        if (g.position.z > 22 || this.age > 10) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  // --- 9. YENİ: YERÇEKİMİ ANOMALİSİ / HAVALANAN KAYALAR (Süspansiyonu sallar & aracı ağırlaştırır!) ---
  function spawnGravityAnomaly() {
    const group = new THREE.Group();
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x22202b });
    const rocks = [];
    for (let i = 0; i < 14; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + Math.random() * 0.35, 0), rockMat);
      rock.position.set(
        (Math.random() - 0.5) * 10,
        0.5 + Math.random() * 3.5,
        -60 - Math.random() * 90
      );
      group.add(rock);
      rocks.push({ mesh: rock, phase: Math.random() * 10 });
    }
    paranormalGroup.add(group);

    callbacks.onEventStart('YERÇEKİMİ BOZULDU — ENKAZ HAVALANIYOR', 'cold');
    audio.triggerParanormalSound('bell');
    audio.setRadioInterference(0.8, 7.5);
    world.setMood('cold');

    activeEvents.push({
      mesh: group,
      age: 0,
      update(dt, speedMps, _px, fx) {
        this.age += dt;
        let activeCount = 0;
        for (const r of rocks) {
          r.mesh.position.z += speedMps * dt;
          r.mesh.position.y += Math.sin(this.age * 2.5 + r.phase) * dt * 0.9;
          r.mesh.rotation.x += dt * 1.6;
          r.mesh.rotation.y += dt * 1.1;
          if (r.mesh.position.z < 16) activeCount++;
        }
        if (this.age > 0.8 && this.age < 6.5) {
          fx.speedDrag = 0.36;
          fx.suspendBounce = Math.sin(this.age * 6.5) * 0.048;
          fx.steerPull += Math.cos(this.age * 3.2) * 0.35;
        }
        if (activeCount === 0 || this.age > 9) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  // --- 10. YENİ: GÖRÜNMEZ YOLCU — DİREKSİYONU ANİDEN KAVRAYIP ÇEKER! ---
  function spawnWheelGrab() {
    const pullSide = Math.random() < 0.5 ? 1 : -1;
    callbacks.onEventStart(
      pullSide > 0
        ? 'YAN KOLTUKTA BİRİ VAR — DİREKSİYONU SOLA ÇEKİYOR!'
        : 'YAN KOLTUKTA BİRİ VAR — DİREKSİYONU SAĞA ÇEKİYOR!',
      'cold'
    );
    audio.triggerParanormalSound('whisper');
    audio.setRadioInterference(1.0, 4.5);
    callbacks.onParanormalFlash('cold');
    callbacks.onHeadlightFlicker(1.6);
    world.setMood('cold');

    activeEvents.push({
      mesh: null,
      age: 0,
      update(dt, _s, _px, fx) {
        this.age += dt;
        // 2.6 saniye boyunca güçlü direksiyon çekişi — oyuncu A/D ile direksiyona karşı koymalı!
        if (this.age < 2.8) {
          const env = Math.sin((this.age / 2.8) * Math.PI);
          fx.steerPull += pullSide * 1.10 * env;
          fx.shake = 0.07 * env;
        }
        if (this.age > 3.6) {
          world.setMood('normal');
          return true;
        }
        return false;
      },
    });
  }

  // --- 11. YENİ: CEHENNEM YARIĞI (Yolun yarısında alev çatlağı — üstünden geçersen ani ateş fırlaması!) ---
  function spawnHellfireRift() {
    const g = new THREE.Group();
    const laneX = Math.random() < 0.5 ? LANE_RIGHT : LANE_LEFT;
    const riftMat = new THREE.MeshBasicMaterial({ color: 0xff4a12, transparent: true, opacity: 0.92 });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffcc44 });
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12.0), riftMat);
    crack.rotation.x = -Math.PI / 2;
    crack.position.y = 0.04;
    g.add(crack);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 10.5), coreMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.06;
    g.add(inner);
    const light = new THREE.PointLight(0xff4e12, 8.5, 22);
    light.position.set(0, 1.5, 0);
    g.add(light);

    g.position.set(laneX, 0, -145);
    paranormalGroup.add(g);

    callbacks.onEventStart('ASFALTTA CEHENNEM YARIĞI AÇILDI!', 'blood');
    audio.triggerParanormalSound('bell');
    audio.setRadioInterference(0.8, 5.5);
    world.setMood('blood');

    activeEvents.push({
      mesh: g,
      age: 0,
      boostTimer: 0,
      update(dt, speedMps, playerX, fx) {
        this.age += dt;
        g.position.z += speedMps * dt;
        light.intensity = 7.5 + Math.sin(this.age * 28) * 2.5;

        if (Math.abs(g.position.z) < 6.0 && Math.abs(g.position.x - playerX) < 2.2) {
          this.boostTimer = 1.4;
          callbacks.onParanormalFlash('blood');
        }
        if (this.boostTimer > 0) {
          this.boostTimer -= dt;
          fx.speedBoost = 0.85;
          fx.shake = 0.16;
        }
        if (g.position.z > 22 || this.age > 10) {
          world.setMood('normal');
          return true;
        }
        return false;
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
    spawnHellhounds,
    spawnEmpOrb,
    spawnGravityAnomaly,
    spawnWheelGrab,
    spawnHellfireRift,
  ];

  function triggerRandomParanormalEvent() {
    let idx = Math.floor(Math.random() * eventSpawners.length);
    if (idx === lastEventType) idx = (idx + 1) % eventSpawners.length;
    lastEventType = idx;
    eventSpawners[idx]();
  }

  function disposeObject(obj) {
    if (!obj) return;
    obj.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  }

  function update(dt, speedMps, playerX) {
    // Her kare sürüş etkilerini sıfırla ve aktif paranormal olaylardan topla
    drivingEffect.steerPull = 0;
    drivingEffect.speedDrag = 0;
    drivingEffect.speedBoost = 0;
    drivingEffect.engineStall = false;
    drivingEffect.suspendBounce = 0;
    drivingEffect.shake = 0;

    if (speedMps > 5 && activeEvents.length === 0) {
      eventTimer -= dt;
      if (eventTimer <= 0) {
        triggerRandomParanormalEvent();
        // Olaylar arası tempo biraz daha canlı (7.5 - 13 sn)
        eventTimer = 7.5 + Math.random() * 5.5;
      }
    }

    for (let i = activeEvents.length - 1; i >= 0; i--) {
      const ev = activeEvents[i];
      const done = ev.update(dt, speedMps, playerX, drivingEffect);
      if (done) {
        if (ev.mesh) {
          paranormalGroup.remove(ev.mesh);
          disposeObject(ev.mesh);
        }
        activeEvents.splice(i, 1);
        callbacks.onEventEnd();
      }
    }

    return drivingEffect;
  }

  return {
    update,
    triggerRandomParanormalEvent,
  };
}
