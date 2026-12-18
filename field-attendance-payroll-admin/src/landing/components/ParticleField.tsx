import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';

interface ParticleFieldProps {
  progressRef: MutableRefObject<number>;
  maskRef: MutableRefObject<number>;
}

const POINT_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  uniform float uAspect;
  uniform float uMask;
  attribute vec3 aScatter;
  attribute float aSeed;
  attribute float aMix;
  attribute float aScale;
  varying float vAlpha;
  varying float vMix;
  varying float vHot;

  void main() {
    // Staggered per-particle morph: scattered field crews -> organised network
    float m = clamp((uMorph - aSeed * 0.4) / 0.6, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);

    vec3 drift = vec3(
      sin(uTime * 0.23 + aSeed * 43.0),
      cos(uTime * 0.19 + aSeed * 29.0),
      sin(uTime * 0.15 + aSeed * 61.0)
    ) * 0.12;
    vec3 scattered = aScatter + drift * (1.0 - m);
    vec3 organized = position + vec3(
      sin(uTime * 0.9 + aSeed * 20.0),
      cos(uTime * 0.7 + aSeed * 14.0),
      sin(uTime * 0.8 + aSeed * 9.0)
    ) * 0.008;
    vec3 p = mix(scattered, organized, m);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    vec2 ndc = gl_Position.xy / gl_Position.w;
    vec2 diff = (ndc - uPointer) * vec2(uAspect, 1.0);
    float d = length(diff);
    float force = smoothstep(0.36, 0.0, d);
    gl_Position.xy += (diff / (d + 0.0001)) * force * 0.06 * gl_Position.w / vec2(uAspect, 1.0);

    float size = uSize * aScale * mix(1.35, 0.92, m) * (1.0 + force * 0.9);
    gl_PointSize = size * uPixelRatio * (3.4 / -mv.z);

    float cd = length(ndc * vec2(uAspect * 0.5, 1.55));
    float clear = mix(1.0, smoothstep(0.08, 0.5, cd) * 0.92 + 0.08, uMask);

    vAlpha = mix(0.72, 1.0, m) * (0.55 + aSeed * 0.45) * clear;
    vHot = force;
    vMix = aMix;
  }
`;

const POINT_FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vAlpha;
  varying float vMix;
  varying float vHot;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c) * 2.0;
    if (r > 1.0) discard;
    float glow = pow(1.0 - r, 2.0);
    vec3 col = mix(uColorA, uColorB, vMix);
    col = mix(col, vec3(1.0), vHot * 0.4 + smoothstep(0.4, 0.0, r) * 0.45);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

const LINE_VERT = /* glsl */ `
  attribute float aMix;
  varying float vMix;
  varying vec2 vNdc;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vNdc = gl_Position.xy / gl_Position.w;
    vMix = aMix;
  }
`;

const LINE_FRAG = /* glsl */ `
  uniform float uMorph;
  uniform float uOpacity;
  uniform vec2 uPointer;
  uniform float uAspect;
  uniform float uMask;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vMix;
  varying vec2 vNdc;

  void main() {
    float a = smoothstep(0.28, 0.95, uMorph) * uOpacity;
    vec2 diff = (vNdc - uPointer) * vec2(uAspect, 1.0);
    a *= 0.45 + smoothstep(0.45, 0.0, length(diff)) * 1.4;
    float cd = length(vNdc * vec2(uAspect * 0.5, 1.55));
    a *= mix(1.0, smoothstep(0.08, 0.5, cd) * 0.9 + 0.1, uMask);
    gl_FragColor = vec4(mix(uColorA, uColorB, vMix), a);
  }
`;

const HUB_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;
  uniform float uHubSize;
  uniform float uAspect;
  uniform float uMask;
  attribute float aSeed;
  attribute float aMix;
  varying float vAlpha;
  varying float vMix;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uHubSize * uPixelRatio * (3.4 / -mv.z);
    vec2 ndc = gl_Position.xy / gl_Position.w;
    float cd = length(ndc * vec2(uAspect * 0.5, 1.55));
    float clear = mix(1.0, smoothstep(0.08, 0.5, cd) * 0.9 + 0.1, uMask);
    vAlpha = smoothstep(0.45, 1.0, uMorph) * (0.55 + 0.45 * sin(uTime * 1.6 + aSeed * 30.0)) * clear;
    vMix = aMix;
  }
`;

const HUB_FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vAlpha;
  varying float vMix;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c) * 2.0;
    if (r > 1.0) discard;
    float core = smoothstep(0.34, 0.0, r);
    float ring = smoothstep(0.1, 0.0, abs(r - 0.78)) * 0.6;
    gl_FragColor = vec4(mix(uColorA, uColorB, vMix), (core + ring) * vAlpha);
  }
`;

const PACKET_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uPixelRatio;
  uniform float uPacketSize;
  attribute vec3 aEnd;
  attribute float aOffset;
  attribute float aSpeed;
  varying float vAlpha;
  varying float vMix;

  void main() {
    float t = fract(uTime * aSpeed + aOffset);
    vec3 p = mix(position, aEnd, t);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPacketSize * uPixelRatio * (3.4 / -mv.z);
    vAlpha = smoothstep(0.6, 1.0, uMorph) * sin(t * 3.14159);
    vMix = aOffset;
  }
`;

const PACKET_FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vAlpha;
  varying float vMix;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c) * 2.0;
    if (r > 1.0) discard;
    float glow = pow(1.0 - r, 1.6);
    vec3 col = mix(mix(uColorA, uColorB, vMix), vec3(1.0), 0.6);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Interactive 3D particle mesh.
 * Scattered "field crews" (blob cloud) morph into an organised hub-and-edge
 * network sphere. Morph is driven by scroll progress and cursor movement.
 */
export default function ParticleField({ progressRef, maskRef }: ParticleFieldProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setFailed(true);
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.innerWidth < 768;
    const rand = mulberry32(20261216);

    const HUB_COUNT = mobile ? 72 : 116;
    const CLUSTER = mobile ? 14 : 24;
    const EDGE_K = mobile ? 2 : 3;
    const EDGE_DOTS = mobile ? 6 : 10;
    const BLOB_COUNT = mobile ? 30 : 46;
    const R = 1.75;

    // --- hubs on a Fibonacci sphere -------------------------------------
    const hubs: THREE.Vector3[] = [];
    for (let i = 0; i < HUB_COUNT; i++) {
      const y = 1 - (i / (HUB_COUNT - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * Math.PI * (3 - Math.sqrt(5));
      hubs.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
    }
    const hubMix = hubs.map((h) => 0.5 + 0.5 * h.y);

    // --- edges between nearest hubs --------------------------------------
    const edges: [number, number][] = [];
    const seen = new Set<string>();
    for (let i = 0; i < hubs.length; i++) {
      const near = hubs
        .map((h, j) => ({ j, d: h.distanceTo(hubs[i]) }))
        .filter((o) => o.j !== i)
        .sort((a, b) => a.d - b.d);
      for (let k = 0; k < EDGE_K; k++) {
        const j = near[k].j;
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push([i, j]);
        }
      }
    }

    // --- scattered "crew" blobs ------------------------------------------
    const blobs: THREE.Vector3[] = [];
    for (let i = 0; i < BLOB_COUNT; i++) {
      blobs.push(new THREE.Vector3((rand() * 2 - 1) * 3.5, (rand() * 2 - 1) * 2.05, (rand() * 2 - 1) * 2.4));
    }
    const randomUnit = () => {
      const u = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      return new THREE.Vector3(s * Math.cos(a), s * Math.sin(a), u);
    };

    const targets: number[] = [];
    const scatters: number[] = [];
    const seeds: number[] = [];
    const mixes: number[] = [];
    const scales: number[] = [];
    const push = (target: THREE.Vector3, seed: number, mix: number, scale: number) => {
      const blob = blobs[Math.floor(rand() * blobs.length)];
      const spread = 0.16 + rand() * rand() * 0.8;
      const s = blob.clone().add(randomUnit().multiplyScalar(spread));
      targets.push(target.x * R, target.y * R, target.z * R);
      scatters.push(s.x, s.y, s.z);
      seeds.push(seed);
      mixes.push(mix);
      scales.push(scale);
    };

    for (let i = 0; i < hubs.length; i++) {
      for (let k = 0; k < CLUSTER; k++) {
        const t = hubs[i].clone().add(randomUnit().multiplyScalar(0.028 + rand() * 0.05));
        push(t, rand(), hubMix[i] + (rand() - 0.5) * 0.25, 0.55 + rand() * 1.1);
      }
    }
    for (const [a, b] of edges) {
      for (let k = 0; k < EDGE_DOTS; k++) {
        const t = rand();
        const p = hubs[a].clone().lerp(hubs[b], t).add(randomUnit().multiplyScalar(0.012));
        push(p, rand(), (hubMix[a] + hubMix[b]) / 2, 0.4 + rand() * 0.6);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(targets, 3));
    geometry.setAttribute('aScatter', new THREE.Float32BufferAttribute(scatters, 3));
    geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
    geometry.setAttribute('aMix', new THREE.Float32BufferAttribute(mixes, 1));
    geometry.setAttribute('aScale', new THREE.Float32BufferAttribute(scales, 1));

    // --- edges -------------------------------------------------------------
    const linePos: number[] = [];
    const lineMix: number[] = [];
    for (const [a, b] of edges) {
      const pa = hubs[a].clone().multiplyScalar(R);
      const pb = hubs[b].clone().multiplyScalar(R);
      linePos.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
      const m = (hubMix[a] + hubMix[b]) / 2;
      lineMix.push(m, m);
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    lineGeo.setAttribute('aMix', new THREE.Float32BufferAttribute(lineMix, 1));

    // --- hubs --------------------------------------------------------------
    const hubPos: number[] = [];
    const hubSeeds: number[] = [];
    const hubMixes: number[] = [];
    for (let i = 0; i < hubs.length; i++) {
      const p = hubs[i].clone().multiplyScalar(R);
      hubPos.push(p.x, p.y, p.z);
      hubSeeds.push(rand());
      hubMixes.push(hubMix[i]);
    }
    const hubGeo = new THREE.BufferGeometry();
    hubGeo.setAttribute('position', new THREE.Float32BufferAttribute(hubPos, 3));
    hubGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(hubSeeds, 1));
    hubGeo.setAttribute('aMix', new THREE.Float32BufferAttribute(hubMixes, 1));

    // --- data packets travelling along edges -------------------------------
    const pkStart: number[] = [];
    const pkEnd: number[] = [];
    const pkOffset: number[] = [];
    const pkSpeed: number[] = [];
    for (const [a, b] of edges) {
      const pa = hubs[a].clone().multiplyScalar(R);
      const pb = hubs[b].clone().multiplyScalar(R);
      for (let k = 0; k < 2; k++) {
        pkStart.push(pa.x, pa.y, pa.z);
        pkEnd.push(pb.x, pb.y, pb.z);
        pkOffset.push(rand());
        pkSpeed.push(0.12 + rand() * 0.22);
      }
    }
    const packetGeo = new THREE.BufferGeometry();
    packetGeo.setAttribute('position', new THREE.Float32BufferAttribute(pkStart, 3));
    packetGeo.setAttribute('aEnd', new THREE.Float32BufferAttribute(pkEnd, 3));
    packetGeo.setAttribute('aOffset', new THREE.Float32BufferAttribute(pkOffset, 1));
    packetGeo.setAttribute('aSpeed', new THREE.Float32BufferAttribute(pkSpeed, 1));

    // --- scene -------------------------------------------------------------
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.set(0, 0, 5.2);

    const shared = {
      uTime: { value: 0 },
      uMorph: { value: 0.16 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAspect: { value: 1 },
      uMask: { value: 1 },
      uColorA: { value: new THREE.Vector3(0.133, 0.902, 1.0) },
      uColorB: { value: new THREE.Vector3(0.545, 0.361, 1.0) },
    };

    const additive = {
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    } as const;

    const pointsMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uSize: { value: mobile ? 5.8 : 7.0 } },
      vertexShader: POINT_VERT,
      fragmentShader: POINT_FRAG,
      ...additive,
    });
    const lineMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uOpacity: { value: 0.42 } },
      vertexShader: LINE_VERT,
      fragmentShader: LINE_FRAG,
      ...additive,
    });
    const hubMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uHubSize: { value: mobile ? 16 : 20 } },
      vertexShader: HUB_VERT,
      fragmentShader: HUB_FRAG,
      ...additive,
    });
    const packetMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uPacketSize: { value: mobile ? 7 : 9 } },
      vertexShader: PACKET_VERT,
      fragmentShader: PACKET_FRAG,
      ...additive,
    });

    const group = new THREE.Group();
    const points = new THREE.Points(geometry, pointsMat);
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    const hubPoints = new THREE.Points(hubGeo, hubMat);
    const packets = new THREE.Points(packetGeo, packetMat);
    for (const o of [points, lines, hubPoints, packets]) o.frustumCulled = false;
    group.add(lines, points, hubPoints, packets);
    scene.add(group);

    renderer.setPixelRatio(shared.uPixelRatio.value);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'block h-full w-full';
    container.appendChild(renderer.domElement);

    const resize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 56 : 45;
      camera.updateProjectionMatrix();
      shared.uAspect.value = aspect;
      group.scale.setScalar(aspect < 1 ? Math.max(0.6, aspect * 1.08) : 1);
    };
    resize();

    // --- interaction ---------------------------------------------------------
    const pointerTarget = new THREE.Vector2(0, 0);
    let charge = 0;
    let lastMoveAt = 0;
    let lastX = -9999;
    let lastY = -9999;
    let touch = false;

    const onMove = (e: PointerEvent) => {
      pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      if (e.pointerType === 'touch') {
        touch = true;
        return;
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (dx * dx + dy * dy > 9) {
        charge = Math.min(1, charge + 0.14);
        lastX = e.clientX;
        lastY = e.clientY;
        lastMoveAt = performance.now();
      }
    };

    let visible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 },
    );
    observer.observe(container);

    const onVisibility = () => {
      visible = document.visibilityState === 'visible' && visible;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);

    let raf = 0;
    let last = performance.now();
    let time = 0;
    let morph = 0.14;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || document.visibilityState !== 'visible') return;
      time += dt;

      if (now - lastMoveAt > 1400) charge = Math.max(0, charge - dt * 0.42);

      const p = progressRef.current;
      const scrollMorph = smooth(0.03, 0.6, p);
      const idle = touch
        ? 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(time * 0.4))
        : 0.14 + 0.1 * (0.5 + 0.5 * Math.sin(time * 0.5));
      const target = Math.max(scrollMorph, idle + charge * 0.66);
      morph += (target - morph) * (1 - Math.exp(-dt * 3.4));

      shared.uTime.value = reduced ? 0 : time;
      shared.uMorph.value = morph;
      shared.uMask.value = maskRef.current;
      shared.uPointer.value.lerp(pointerTarget, 1 - Math.exp(-dt * 7));

      if (!reduced) {
        group.rotation.y = time * 0.06 + p * 1.7;
        group.rotation.x = 0.26 + shared.uPointer.value.y * 0.1 - p * 0.2;
        group.rotation.z = shared.uPointer.value.x * 0.05;
      }

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      geometry.dispose();
      lineGeo.dispose();
      hubGeo.dispose();
      packetGeo.dispose();
      pointsMat.dispose();
      lineMat.dispose();
      hubMat.dispose();
      packetMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [progressRef, maskRef]);

  if (failed) {
    return (
      <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(34,230,255,0.22),rgba(139,92,255,0.12)_45%,transparent_70%)] blur-2xl" />
      </div>
    );
  }

  return <div ref={containerRef} className="absolute inset-0" aria-hidden="true" />;
}