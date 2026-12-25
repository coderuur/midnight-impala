import * as THREE from 'three';

/**
 * GLSL Shader Kütüphanesi — przemyslawzaworski/Unity3D-CG-programming
 * reposundaki CG/HLSL shader'larının Three.js WebGL GLSL uyarlamaları:
 * 1. URP/Flame.shader        -> Procedural Simplex-FBM Flame Shader
 * 2. clouds2D.shader         -> Gece Fırtına Bulutları Gökyüzü Kubbesi Shader'ı
 * 3. VolumeSpotLight.shader  -> Fresnel + Sis Akışlı Hacimsel Far Hüzmesi Shader'ı
 * 4. radial_blur_2k18.shader -> Turbo Radial Motion Blur + Film Grain + Chromatic Aberration Post Pass
 */

// ============================================================================
// 1. PROCEDURAL FLAME SHADER (Adapted from URP/Flame.shader)
// ============================================================================
export function createFlameShaderMaterial(options = {}) {
  const {
    color = new THREE.Vector3(1.55, 0.72, 0.18),
    speed = 1.65,
    flameHeight = 1.05,
    smokeAmount = 0.35,
  } = options;

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: speed },
      uColor: { value: color.clone() },
      uFlameHeight: { value: flameHeight },
      uSmokeAmount: { value: smokeAmount },
      uBoost: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uBoost;
      void main() {
        vUv = uv;
        vec3 pos = position;
        // Rüzgar ve ısı dalgalanması
        float sway = sin(uTime * 10.0 + pos.y * 8.0) * 0.035 * uv.y * uBoost;
        pos.x += sway;
        pos.z += uv.y * 0.08 * uBoost;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uSpeed;
      uniform vec3 uColor;
      uniform float uFlameHeight;
      uniform float uSmokeAmount;
      uniform float uBoost;

      vec2 hash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453123) * 2.0 - 1.0;
      }

      float simplexNoise(vec2 p) {
        const float SKEW = 0.366025404;
        const float UNSKEW = 0.211324865;
        vec2 cell = floor(p + (p.x + p.y) * SKEW);
        vec2 localPos = p - cell + (cell.x + cell.y) * UNSKEW;
        vec2 simplexOffset = (localPos.x > localPos.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec2 c1 = localPos - simplexOffset + UNSKEW;
        vec2 c2 = localPos - 1.0 + 2.0 * UNSKEW;
        vec3 att = max(0.5 - vec3(dot(localPos, localPos), dot(c1, c1), dot(c2, c2)), 0.0);
        att *= att;
        att *= att;
        vec3 grad = vec3(
          dot(localPos, hash2(cell)),
          dot(c1, hash2(cell + simplexOffset)),
          dot(c2, hash2(cell + 1.0))
        );
        return dot(att * grad, vec3(70.0));
      }

      float fbm(vec2 uv) {
        const mat2 rot = mat2(1.6, 1.2, -1.2, 1.6);
        float value = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          value += amp * simplexNoise(uv);
          uv = rot * uv;
          amp *= 0.5;
        }
        return value * 0.5 + 0.5;
      }

      void main() {
        vec2 localUV = vec2(vUv.x - 0.5, vUv.y - 0.20);
        float timeOffset = uTime * uSpeed * (2.6 + uBoost * 0.9);
        float flameNoise = fbm(localUV * 2.8 - vec2(0.0, timeOffset));

        // URP/Flame.shader distance field & tapering
        vec2 flameShape = localUV * vec2(2.35 + localUV.y * 1.8, 0.92);
        float distField = length(flameShape) - flameNoise * max(0.0, localUV.y + 0.32) * 0.72;
        float flameMask = clamp(1.0 - 5.2 * pow(max(0.0, distField), 1.15), 0.0, 1.0);

        float intensity = clamp(
          flameNoise * flameMask * (uFlameHeight - pow(max(0.0, 1.15 * vUv.y), 3.0)),
          0.0,
          1.4
        );

        // Sıcak çekirdek (beyaz-sarı) -> turuncu -> koyu kızıl uçlar
        vec3 col = vec3(
          uColor.r * intensity * 1.4,
          uColor.g * pow(intensity, 1.35) * 1.25,
          uColor.b * pow(intensity, 2.6) * 1.8
        );

        float secNoise = fbm(localUV * 3.6 - vec2(0.0, timeOffset * 1.2));
        vec3 smokeCol = vec3(0.18, 0.06, 0.03) * secNoise * secNoise;
        col = mix(col, smokeCol, clamp(uSmokeAmount * vUv.y * 0.8, 0.0, 0.6));

        float alpha = clamp(flameMask * smoothstep(1.0, 0.15, vUv.y) * smoothstep(0.0, 0.18, vUv.y), 0.0, 1.0);
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col * uBoost, alpha * 0.92);
      }
    `,
  });
}

// ============================================================================
// 2. GECE FIRTINA BULUTLARI GÖKYÜZÜ SHADER'I (Adapted from clouds2D.shader)
// ============================================================================
export function createNightCloudsSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSkyTop: { value: new THREE.Color(0x04060d) },
      uSkyHorizon: { value: new THREE.Color(0x0b101d) },
      uCloudColor: { value: new THREE.Color(0x2d3a54) },
      uMoonDir: { value: new THREE.Vector3(0.12, 0.25, -0.96).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uCloudColor;
      uniform vec3 uMoonDir;

      const mat2 m = mat2(1.6, 1.2, -1.2, 1.6);

      vec2 hash(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
      }

      float noise(vec2 p) {
        const float K1 = 0.366025404;
        const float K2 = 0.211324865;
        vec2 i = floor(p + (p.x + p.y) * K1);
        vec2 a = p - i + (i.x + i.y) * K2;
        vec2 o = (a.x > a.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec2 b = a - o + K2;
        vec2 c = a - 1.0 + 2.0 * K2;
        vec3 h = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
        vec3 n = h * h * h * h * vec3(dot(a, hash(i)), dot(b, hash(i + o)), dot(c, hash(i + 1.0)));
        return dot(n, vec3(70.0));
      }

      float fbm(vec2 n) {
        float total = 0.0;
        float amp = 0.35;
        for (int i = 0; i < 5; i++) {
          total += noise(n) * amp;
          n = m * n;
          amp *= 0.45;
        }
        return total;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uSkyHorizon, uSkyTop, pow(elev, 0.65));

        if (dir.y > 0.02) {
          // Gökyüzü düzlem projeksiyonu (clouds2D.shader uyarlaması)
          vec2 p = dir.xz / (dir.y + 0.22);
          float t = uTime * 0.028;
          float q = fbm(p * 0.65);

          float r = 0.0;
          vec2 uv = p * 0.85 - q - vec2(t, t * 0.6);
          float w = 0.65;
          for (int i = 0; i < 4; i++) {
            r += abs(w * noise(uv));
            uv = m * uv + t;
            w *= 0.65;
          }

          float f = fbm(p * 1.15 - q + vec2(t * 1.4, -t * 0.8)) * 0.5 + 0.5;
          float cloudMask = clamp((f * 0.65 + r * 0.55) * smoothstep(0.02, 0.28, dir.y), 0.0, 1.0);

          // Ay ışığının bulut kenarlarını gümüş/kanlı aydınlatması
          float moonGlow = pow(max(dot(dir, uMoonDir), 0.0), 6.0);
          vec3 litCloud = uCloudColor * (0.45 + 0.75 * f) + uCloudColor * moonGlow * 1.65;

          sky = mix(sky, litCloud, cloudMask * 0.72);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

// ============================================================================
// 3. HACİMSEL FAR HÜZMESİ SHADER'I (Adapted from VolumeSpotLight.shader)
// ============================================================================
export function createVolumetricBeamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffe1ad) },
      uIntensity: { value: 0.22 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;

      void main() {
        // Fresnel yumuşak kenar erimesi (sert koni kenarı yok!)
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 1.65);

        // Fardan uzaklaştıkça (uv.y: 1 -> 0) karesel ışık zayıflaması
        float longitudinal = pow(clamp(vUv.y, 0.0, 1.0), 1.85) * smoothstep(1.0, 0.88, vUv.y);

        // Sis içinde hafif akan ışık tozları
        float mist = 0.82 + 0.18 * sin(vUv.y * 18.0 - uTime * 3.5 + vUv.x * 12.0);

        float alpha = fresnel * longitudinal * mist * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

// ============================================================================
// 4. POST-PROCESSING SHADER (radial_blur_2k18.shader + Film Grain + Chromatic)
// ============================================================================
export const CinematicPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uBlurStrength: { value: 0.0 },   // Turbo açılınca artar (radial_blur_2k18)
    uDrunkAmount: { value: 0.0 },    // Viski içince hafif dalga & renk kayması
    uGrainIntensity: { value: 0.045 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uBlurStrength;
    uniform float uDrunkAmount;
    uniform float uGrainIntensity;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;

      // Viski sarhoşluk dalgalanması
      if (uDrunkAmount > 0.01) {
        uv.x += sin(uv.y * 9.0 + uTime * 2.8) * 0.006 * uDrunkAmount;
        uv.y += cos(uv.x * 7.0 + uTime * 2.1) * 0.004 * uDrunkAmount;
      }

      vec2 center = vec2(0.5, 0.5);
      vec2 dir = uv - center;
      float dist = length(dir);

      vec3 col = vec3(0.0);

      // radial_blur_2k18 tarzı merkezden dışa hız bulanıklığı (Turbo aktifken)
      if (uBlurStrength > 0.005) {
        const int SAMPLES = 10;
        float weightSum = 0.0;
        for (int i = 0; i < SAMPLES; i++) {
          float fi = float(i) / float(SAMPLES);
          vec2 sampleUv = clamp(uv - dir * fi * uBlurStrength * dist * 0.16, 0.001, 0.999);
          float w = 1.0 - fi * 0.55;
          col += texture2D(tDiffuse, sampleUv).rgb * w;
          weightSum += w;
        }
        col /= weightSum;

        // Turbo kenar chromatic aberration (hafif kırmızı-mavi ayrışma)
        float ca = uBlurStrength * dist * 0.008;
        col.r = mix(col.r, texture2D(tDiffuse, clamp(uv + dir * ca, 0.001, 0.999)).r, 0.55);
        col.b = mix(col.b, texture2D(tDiffuse, clamp(uv - dir * ca, 0.001, 0.999)).b, 0.55);
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      // İnce sinematik gece film greni
      float grain = (rand(uv * 320.0 + fract(uTime)) - 0.5) * uGrainIntensity;
      col += grain;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
