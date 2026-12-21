import * as THREE from 'three';

export function createAtmosphereSystem(scene) {
  const skyUniforms = {
    uSunDir: { value: new THREE.Vector3(220, 320, 140).normalize() },
    uZenithColor: { value: new THREE.Color(0x3a76b8) },
    uHorizonColor: { value: new THREE.Color(0xb8d7ef) },
    uGroundColor: { value: new THREE.Color(0x526576) },
    uSunColor: { value: new THREE.Color(0xfff4d4) },
    uSunGlow: { value: 1.0 },
    uStarIntensity: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      uniform float uSunGlow;
      uniform float uStarIntensity;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        float skyT = pow(clamp(h, 0.0, 1.0), 0.52);
        vec3 col = mix(uHorizonColor, uZenithColor, skyT);
        if (h < 0.0) {
          col = mix(uHorizonColor, uGroundColor, clamp(-h * 4.0, 0.0, 1.0));
        }

        // Espalhamento solar Mie + disco solar suave
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float mie = pow(sunDot, 10.0) * 0.34 * uSunGlow;
        float corona = pow(sunDot, 120.0) * 0.65 * uSunGlow;
        float disc = smoothstep(0.9985, 0.9996, sunDot) * 1.45 * uSunGlow;
        col += uSunColor * (mie + corona + disc);

        // Campo de estrelas para crepúsculo e noite
        if (uStarIntensity > 0.01 && h > 0.04) {
          vec3 grid = floor(dir * 260.0);
          float r = hash31(grid);
          if (r > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + r * 140.0);
            float fade = smoothstep(0.04, 0.28, h);
            col += vec3(0.88, 0.93, 1.0) * uStarIntensity * twinkle * fade * 1.15;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1280, 32, 20), skyMat);
  skyDome.name = 'ceu_atmosferico';
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  // Camada procedural de nuvens suaves em movimento contínuo
  const cloudUniforms = {
    uTime: { value: 0.0 },
    uCloudLight: { value: new THREE.Color(0xffffff) },
    uCloudShadow: { value: new THREE.Color(0xadc2d8) },
    uCloudOpacity: { value: 0.72 },
    uSunDir: { value: new THREE.Vector3(220, 320, 140).normalize() },
  };

  const cloudMat = new THREE.ShaderMaterial({
    uniforms: cloudUniforms,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShadow;
      uniform float uCloudOpacity;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i + vec2(0.0, 0.0)), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        if (d.y < 0.05) discard;
        vec2 uv = d.xz / (d.y + 0.16);
        vec2 drift = vec2(uTime * 0.0085, uTime * 0.0042);
        float n1 = fbm(uv * 1.15 + drift);
        float n2 = fbm(uv * 2.4 - drift * 0.65);
        float density = smoothstep(0.47, 0.78, n1 * 0.72 + n2 * 0.32);
        float horizonFade = smoothstep(0.05, 0.26, d.y);
        float alpha = density * horizonFade * uCloudOpacity;
        if (alpha < 0.01) discard;

        float sunLit = clamp(0.45 + 0.55 * dot(d, normalize(uSunDir)) + (n1 - 0.5) * 0.35, 0.0, 1.0);
        vec3 col = mix(uCloudShadow, uCloudLight, sunLit);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const cloudDome = new THREE.Mesh(
    new THREE.SphereGeometry(1140, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    cloudMat
  );
  cloudDome.name = 'nuvens_procedurais';
  cloudDome.renderOrder = -9;
  scene.add(cloudDome);

  // Luz de preenchimento/contorno oposta ao sol para realçar beirais e relevos 3D
  const rimLight = new THREE.DirectionalLight(0xaac8eb, 0.34);
  rimLight.position.set(-180, 160, -140);
  scene.add(rimLight);

  function setTimePreset(preset) {
    skyUniforms.uSunDir.value.set(preset.sunPos[0], preset.sunPos[1], preset.sunPos[2]).normalize();
    cloudUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
    skyUniforms.uZenithColor.value.setHex(preset.zenith);
    skyUniforms.uHorizonColor.value.setHex(preset.sky);
    skyUniforms.uGroundColor.value.setHex(preset.hemiGround);
    skyUniforms.uSunColor.value.setHex(preset.sunColor);
    skyUniforms.uSunGlow.value = preset.sunGlow;
    skyUniforms.uStarIntensity.value = preset.stars;

    cloudUniforms.uCloudLight.value.setHex(preset.cloudLight);
    cloudUniforms.uCloudShadow.value.setHex(preset.cloudShadow);
    cloudUniforms.uCloudOpacity.value = preset.cloudOpacity;

    rimLight.color.setHex(preset.rimColor);
    rimLight.intensity = preset.rimInt;
  }

  function update(elapsed, centerX = 0, centerZ = 0, centerY = 0) {
    skyUniforms.uTime.value = elapsed;
    cloudUniforms.uTime.value = elapsed;
    skyDome.position.set(centerX, centerY, centerZ);
    cloudDome.position.set(centerX, centerY, centerZ);
  }

  return {
    skyDome,
    cloudDome,
    rimLight,
    setTimePreset,
    update,
  };
}

// Textura radial suave reutilizada em halos de postes e refletores do campo
export function makeLampGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 244, 200, 0.95)');
  grad.addColorStop(0.28, 'rgba(255, 214, 130, 0.46)');
  grad.addColorStop(0.68, 'rgba(255, 190, 96, 0.12)');
  grad.addColorStop(1.0, 'rgba(255, 190, 96, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
