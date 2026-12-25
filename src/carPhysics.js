import * as THREE from 'three';

/**
 * Arcade Car Physics Engine — Ported & adapted from Saarg/Arcade_Car_Physics (MIT License)
 * (WheelVehicle.cs & Suspension.cs concepts: torque curve, diff gearing, 4-speed gearbox,
 *  drift force/slip angle, downforce, suspension pitch/roll spring-damper, boost)
 */
export function createCarPhysics() {
  // Tork eğrisi (x: km/h, y: normalize tork) — klasik 1967 327/427 V8 karakteristiği
  function evaluateMotorTorque(speedKmh) {
    if (speedKmh < 0) return 0.9;
    if (speedKmh < 55) {
      // 0 -> 55 km/h: yüksek alt devir torku 0.85 -> 1.25
      return 0.85 + (speedKmh / 55) * 0.40;
    }
    if (speedKmh < 140) {
      // 55 -> 140 km/h: güçlü orta devir 1.25 -> 0.55
      return 1.25 - ((speedKmh - 55) / 85) * 0.70;
    }
    if (speedKmh < 195) {
      // 140 -> 195 km/h: üst devir sönümü 0.55 -> 0.0
      return Math.max(0, 0.55 * (1 - (speedKmh - 140) / 55));
    }
    return 0;
  }

  // Direksiyon giriş eğrisi (hafif yumuşak merkez, keskin uçlar)
  function evaluateTurnCurve(input) {
    const sign = Math.sign(input);
    const mag = Math.abs(input);
    return sign * (mag * 0.55 + mag * mag * 0.45);
  }

  const state = {
    speedMps: 18,          // ileri hız (m/s)
    speedKmh: 65,
    x: 2.55,               // yol üzerindeki yatay pozisyon
    lateralVel: 0,         // yanal kayma / drift hızı
    steerAngle: 0,         // mevcut direksiyon açısı (-1..1)
    driftAngle: 0,         // arka savrulma / drift yaw açısı
    isDrifting: false,
    gear: 2,               // 1..4 ileri vites
    rpm: 0.35,             // normalize devir (0.15..1.0)
    turboFuel: 100,
    turboActive: false,

    // Süspansiyon yay-amortisör durumu (pitch: öne/arkaya, roll: sağa/sola)
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    prevSpeedMps: 18,
  };

  const DIFF_GEARING = 4.2;
  const BRAKE_FORCE = 34.0;
  const BOOST_FORCE = 42.0;
  const MAX_TURBO_MPS = 78.0; // ~280 km/h
  const DRIFT_INTENSITY = 1.15;

  function step(dt, input, drunkSway = 0) {
    const { throttle, brake, steerRaw, boost, handbrake } = input;
    state.speedKmh = state.speedMps * 3.6;

    // --- 1. BOOST / HELLFIRE TURBO ---
    state.turboActive = Boolean(boost && state.turboFuel > 1 && !brake && !handbrake);
    if (state.turboActive) {
      state.turboFuel = Math.max(0, state.turboFuel - 25 * dt);
    } else {
      state.turboFuel = Math.min(100, state.turboFuel + 20 * dt);
    }

    // --- 2. MOTOR TORKU, FREN VE AERODİNAMİK SÜRÜKLEME ---
    let accel = 0;
    if (handbrake) {
      accel -= BRAKE_FORCE * 0.85;
    } else if (brake > 0) {
      accel -= brake * BRAKE_FORCE;
    } else if (throttle > 0) {
      const torque = evaluateMotorTorque(state.speedKmh);
      accel += throttle * torque * DIFF_GEARING * 4.4;
    }

    if (state.turboActive) {
      accel += BOOST_FORCE;
    }

    // Doğal hava direnci + lastik yuvarlanma direnci (downforce ile orantılı)
    const aeroDrag = 0.0042 * state.speedMps * state.speedMps;
    const rollingDrag = state.speedMps > 0.2 ? 1.8 : 0;
    accel -= aeroDrag + rollingDrag;

    state.speedMps = THREE.MathUtils.clamp(state.speedMps + accel * dt, 0, MAX_TURBO_MPS);
    if (!state.turboActive && state.speedMps > 54) {
      state.speedMps = Math.max(54, state.speedMps - 14 * dt);
    }
    state.speedKmh = state.speedMps * 3.6;

    // --- 3. 4 İLERİ V8 ŞANZIMAN & RPM HESABI ---
    const gearThresholds = [0, 52, 102, 156, 290];
    let gear = 1;
    for (let g = 1; g <= 4; g++) {
      if (state.speedKmh >= gearThresholds[g - 1]) gear = g;
    }
    state.gear = gear;
    const gMin = gearThresholds[gear - 1];
    const gMax = gearThresholds[gear];
    const gearProgress = THREE.MathUtils.clamp((state.speedKmh - gMin) / (gMax - gMin), 0, 1);
    const targetRpm = state.turboActive
      ? Math.min(1, 0.72 + gearProgress * 0.28)
      : 0.18 + gearProgress * 0.76;
    state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 10);

    // --- 4. DİREKSİYON & DRİFT FİZİĞİ (WheelVehicle.cs driftForce & driftTorque uyarlaması) ---
    const curvedSteer = evaluateTurnCurve(steerRaw);
    const steerLerp = Math.min(1, dt * 8.5);
    state.steerAngle += (curvedSteer - state.steerAngle) * steerLerp;

    const speedFactor = Math.min(1, state.speedMps / 9);
    const highSpeedDrift =
      (handbrake && state.speedMps > 12 && Math.abs(state.steerAngle) > 0.2) ||
      (state.speedMps > 24 && Math.abs(state.steerAngle) > 0.72);
    state.isDrifting = highSpeedDrift;

    // Yanal hız & drift açısı
    const lateralTarget = -(state.steerAngle * 9.2 + drunkSway) * speedFactor * (state.isDrifting ? 1.24 : 1.0);
    const lateralGrip = state.isDrifting ? 3.4 : 8.8;
    state.lateralVel += (lateralTarget - state.lateralVel) * Math.min(1, dt * lateralGrip);

    state.x += state.lateralVel * dt;
    // Yol kenarı korkuluklarına çarpma/sürtme sınırı
    if (state.x < -4.2) {
      state.x = -4.2;
      state.lateralVel = Math.max(0, state.lateralVel * -0.25);
    } else if (state.x > 4.2) {
      state.x = 4.2;
      state.lateralVel = Math.min(0, state.lateralVel * -0.25);
    }

    const targetDriftAngle = state.isDrifting
      ? state.steerAngle * 0.16 * DRIFT_INTENSITY
      : state.steerAngle * 0.045 * speedFactor;
    state.driftAngle += (targetDriftAngle - state.driftAngle) * Math.min(1, dt * 5.5);

    // --- 5. YAY-AMORTİSÖR SÜSPANSİYON (Suspension.cs pitch & roll) ---
    const longAccel = (state.speedMps - state.prevSpeedMps) / Math.max(dt, 0.001);
    state.prevSpeedMps = state.speedMps;

    // Gaza/Turboya yüklenince burun kalkar (+pitch), frende öne dalar (-pitch)
    const targetPitch = THREE.MathUtils.clamp(longAccel * 0.0022, -0.055, 0.062);
    const pitchForce = (targetPitch - state.pitch) * 42 - state.pitchVel * 7.5;
    state.pitchVel += pitchForce * dt;
    state.pitch += state.pitchVel * dt;

    // Virajda / driftte gövde ters yöne yatar (body roll)
    const targetRoll = THREE.MathUtils.clamp(
      -state.steerAngle * (0.048 + (state.isDrifting ? 0.032 : 0)) * speedFactor,
      -0.09,
      0.09
    );
    const rollForce = (targetRoll - state.roll) * 38 - state.rollVel * 6.8;
    state.rollVel += rollForce * dt;
    state.roll += state.rollVel * dt;

    return state;
  }

  return {
    state,
    step,
  };
}
