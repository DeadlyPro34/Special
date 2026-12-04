import * as THREE from 'three';

const WIND_GLSL = /* glsl */ `
  vec3 applyWind(vec3 pos, float swayWeight, float time, float windStrength) {
    if (swayWeight <= 0.0 || windStrength <= 0.0) {
      return pos;
    }

    // 1. Slow graceful whole-bouquet sway anchored near the lower stems
    float slowT = time * 0.92;
    float stemCurve = pow(clamp((pos.y + 3.15) / 5.9, 0.0, 1.0), 1.6);
    float baseSwayX = (sin(slowT + pos.z * 0.35) * 0.13 + sin(slowT * 0.55 + 1.2) * 0.055) * stemCurve;
    float baseSwayZ = cos(slowT * 0.8 + pos.x * 0.3) * 0.095 * stemCurve;

    // 2. Traveling organic ripple wave across petals, leaves & hairs
    float wavePhase = pos.x * 1.15 + pos.y * 0.85 - time * 1.85;
    float ripplePhase = pos.x * 2.1 - pos.y * 1.4 + time * 2.55;

    float flutter = max(0.0, swayWeight - 0.15);
    float waveX = sin(wavePhase) * 0.05 * swayWeight + cos(ripplePhase) * 0.022 * flutter;
    float waveY = sin(wavePhase * 1.3 + 0.7) * 0.038 * flutter;
    float waveZ = cos(wavePhase * 0.9 + pos.x * 0.8) * 0.08 * swayWeight + sin(ripplePhase * 1.2) * 0.032 * flutter;

    return pos + vec3(baseSwayX + waveX, waveY - abs(baseSwayX) * 0.08, baseSwayZ + waveZ);
  }
`;

export function createMeshMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aSway;

      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;

      uniform float uTime;
      uniform float uWindStrength;

      ${WIND_GLSL}

      void main() {
        vColor = color;
        vec3 displaced = applyWind(position, aSway, uTime, uWindStrength);
        vWorldPos = displaced;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 N = normalize(vNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(vViewPos);

        // Botanical key light + warm bounce + velvety sheen & organic grain
        vec3 L1 = normalize(vec3(-0.38, 0.76, 0.68));
        vec3 L2 = normalize(vec3(0.55, -0.25, 0.52));
        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
        float grain = 0.90 + 0.18 * hash31(floor(vWorldPos * 185.0));

        float lighting = 0.48 + 0.56 * diff1 + 0.16 * diff2 + 0.24 * fresnel;
        vec3 lit = vColor * lighting * grain;

        gl_FragColor = vec4(lit, 1.0);
      }
    `,
    vertexColors: true,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
  });
}

export function createPointMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      attribute float aSway;

      varying vec3 vColor;
      varying float vAlpha;

      uniform float uTime;
      uniform float uWindStrength;
      uniform float uPointScale;
      uniform float uPixelRatio;

      ${WIND_GLSL}

      void main() {
        vColor = color;
        vAlpha = aAlpha;

        vec3 displaced = applyWind(position, aSway, uTime, uWindStrength);
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float dist = max(1.0, -mvPosition.z);
        // Fine crisp micro-dots matching high-definition botanical stippling
        gl_PointSize = clamp(aSize * uPointScale * uPixelRatio * (18.5 / dist), 1.0, 9.5 * uPixelRatio);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 cxy = 2.0 * gl_PointCoord - 1.0;
        float r2 = dot(cxy, cxy);
        if (r2 > 1.0) discard;

        float falloff = smoothstep(1.0, 0.22, r2);
        float alpha = falloff * vAlpha;
        if (alpha < 0.16) discard;

        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    vertexColors: true,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

export function createLineMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      attribute float aSway;

      varying vec3 vColor;
      varying float vAlpha;

      uniform float uTime;
      uniform float uWindStrength;

      ${WIND_GLSL}

      void main() {
        vColor = color;
        vAlpha = aAlpha;

        vec3 displaced = applyWind(position, aSway, uTime, uWindStrength);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      uniform float uLineOpacity;

      void main() {
        float alpha = clamp(vAlpha * uLineOpacity, 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    vertexColors: true,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
}
