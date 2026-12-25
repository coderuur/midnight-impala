# MIDNIGHT IMPALA '67

Siyah 1967 Chevrolet Impala ile karanlık bir gece yolunda alevli kovboy şapkalı Ghost Rider sürücüsü olarak ilerlediğin, özel GLSL shader'lı, Arcade Car Physics tabanlı ve paranormal olaylı 3D gece sürüş oyunu.

## Özellikler
- **Ghost Rider & GPU Alev Shader'ı**: `URP/Flame.shader` tekniğinden GLSL'e uyarlanan Simplex-FBM prosedürel alev shader'ı, yükselen köz kıvılcımları, siyah kovboy şapkası ve zincirli deri ceket.
- **Arcade Car Physics (`Saarg/Arcade_Car_Physics` MIT uyarlaması)**: V8 motor tork eğrisi, 4 ileri şanzıman & canlı RPM, yay-amortisör süspansiyon (gazda burun kalkması, frende dalma, virajda yatma), drift & el freni (`X`), yolda lastik izleri (skidmarks) ve Hellfire Turbo (`SHIFT`).
- **Özel GLSL Shader'lar & HDR Post-Processing (`Unity3D-CG-programming` uyarlamaları)**:
  - `clouds2D.shader` tabanlı hareketli gece fırtına bulutları gökyüzü kubbesi (Kanlı Ay'da kızıla döner).
  - `VolumeSpotLight.shader` esintili Fresnel + sis akışlı hacimsel far hüzmeleri.
  - `EffectComposer` + `UnrealBloomPass` (HDR ışık taşması) + `radial_blur_2k18` tabanlı Turbo Radial Motion Blur, Chromatic Aberration ve sinematik film greni.
- **Detaylı Siyah 1967 Impala Kokpiti & Sol El Etkileşimleri**: Gerçek rakamlı analog göstergeler, direksiyonda iskelet eller, sol elde sigara (`F`) + 3D duman üfleme ve viski şişesi (`G`) içme animasyonları, çalışan silecekler, dikiz aynasında alevli yansıma.
- **4 Kanallı Klasik Delco Radyo + V8 Motor Sesi**: 4 vitesli RPM'e bağlı V8 motor, supercharger ıslığı, drift lastik sesi, sigara/içki ses efektleri ve 4 çalışan radyo istasyonu.

## Çalıştırma
```bash
npm install
npm run dev
```
veya canlı sürüm: https://coderuur.github.io/midnight-impala/
