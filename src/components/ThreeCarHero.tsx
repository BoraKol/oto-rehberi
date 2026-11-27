import { useEffect, useRef, useState } from 'react';
import { Gauge } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ThemeThreeScenePalette } from '../domain/themes';
import { useTheme } from '../hooks/useTheme';

function detectWebGLSupport(): { supported: boolean; isSoftware: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftware: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      supported: true,
      isSoftware: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    };
  } catch {
    return { supported: false, isSoftware: true };
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.4)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildProceduralCoupe(bodyPaintHex: number): {
  carGroup: THREE.Group;
  wheels: THREE.Group[];
  bodyPaintMat: THREE.MeshPhysicalMaterial;
} {
  const carGroup = new THREE.Group();
  const wheels: THREE.Group[] = [];

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: bodyPaintHex,
    metalness: 0.72,
    roughness: 0.28,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });

  const trimCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x161d2b,
    metalness: 0.28,
    roughness: 0.72,
  });

  const glassCanopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.2,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const wireSteelMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.75,
  });

  const wireAmberMat = new THREE.LineBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.92,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    metalness: 0.05,
    roughness: 0.88,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.9,
    roughness: 0.2,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    metalness: 0.4,
    roughness: 0.3,
  });

  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const drlAmberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.15, 0.24);
  hullShape.lineTo(2.14, 0.22);
  hullShape.quadraticCurveTo(2.28, 0.34, 2.2, 0.54);
  hullShape.quadraticCurveTo(1.74, 0.68, 1.04, 0.74);
  hullShape.lineTo(0.28, 0.78);
  hullShape.lineTo(-1.32, 0.8);
  hullShape.quadraticCurveTo(-1.92, 0.76, -2.14, 0.66);
  hullShape.lineTo(-2.18, 0.38);
  hullShape.closePath();

  const bodyWidth = 1.66;
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 16,
  });
  hullGeo.translate(0, 0, -bodyWidth / 2);

  const hullMesh = new THREE.Mesh(hullGeo, bodyPaintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  carGroup.add(hullMesh);

  const hullEdges = new THREE.EdgesGeometry(hullGeo, 18);
  carGroup.add(new THREE.LineSegments(hullEdges, wireSteelMat));

  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.54, 0.76);
  cabinShape.lineTo(0.96, 0.74);
  cabinShape.quadraticCurveTo(0.45, 1.18, 0.05, 1.26);
  cabinShape.quadraticCurveTo(-0.55, 1.3, -1.04, 1.1);
  cabinShape.quadraticCurveTo(-1.35, 0.94, -1.54, 0.76);
  cabinShape.closePath();

  const cabinWidth = 1.28;
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: cabinWidth,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 16,
  });
  cabinGeo.translate(0, 0, -cabinWidth / 2);

  carGroup.add(new THREE.Mesh(cabinGeo, glassCanopyMat));
  carGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(cabinGeo, 15), wireAmberMat));

  const roofCrest = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.74), bodyPaintMat);
  roofCrest.position.set(-0.34, 1.29, 0);
  roofCrest.rotation.z = 0.04;
  carGroup.add(roofCrest);

  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(4.44, 0.08, 1.84), trimCarbonMat);
  floorPan.position.set(-0.02, 0.2, 0);
  carGroup.add(floorPan);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 1.48), trimCarbonMat);
  diffuser.position.set(-2.16, 0.28, 0);
  carGroup.add(diffuser);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 1.58), trimCarbonMat);
  wing.position.set(-2.1, 0.86, 0);
  wing.rotation.z = -0.18;
  carGroup.add(wing);

  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.08, 0.22);
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(mirrorGeo, bodyPaintMat);
    mirror.position.set(0.54, 0.88, side * 0.94);
    mirror.rotation.y = side * -0.22;
    carGroup.add(mirror);
  }

  const headlightGeo = new THREE.BoxGeometry(0.2, 0.06, 0.44);
  const drlGeo = new THREE.BoxGeometry(0.22, 0.026, 0.48);
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(headlightGeo, headlightMat);
    lamp.position.set(2.16, 0.58, side * 0.58);
    lamp.rotation.y = side * -0.18;
    carGroup.add(lamp);

    const drl = new THREE.Mesh(drlGeo, drlAmberMat);
    drl.position.set(2.17, 0.52, side * 0.59);
    drl.rotation.y = side * -0.18;
    carGroup.add(drl);
  }

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 1.66), taillightMat);
  tailBar.position.set(-2.24, 0.66, 0);
  carGroup.add(tailBar);

  const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.27, 28);
  tireGeo.rotateX(Math.PI / 2);

  const rimGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.285, 20);
  rimGeo.rotateX(Math.PI / 2);

  const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.3, 12);
  hubGeo.rotateX(Math.PI / 2);

  const spokeGeo = new THREE.BoxGeometry(0.44, 0.038, 0.295);
  const caliperGeo = new THREE.BoxGeometry(0.12, 0.2, 0.11);

  const wheelPositions: [number, number, number][] = [
    [1.32, 0.37, 0.92],
    [1.32, 0.37, -0.92],
    [-1.32, 0.37, 0.92],
    [-1.32, 0.37, -0.92],
  ];

  for (const [wx, wy, wz] of wheelPositions) {
    const wheelHolder = new THREE.Group();
    wheelHolder.position.set(wx, wy, wz);

    const rotatingAssembly = new THREE.Group();
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    rotatingAssembly.add(tireMesh);
    rotatingAssembly.add(new THREE.Mesh(rimGeo, rimMat));
    rotatingAssembly.add(new THREE.Mesh(hubGeo, trimCarbonMat));

    for (let s = 0; s < 3; s += 1) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.z = (s * Math.PI) / 3;
      rotatingAssembly.add(spoke);
    }

    wheelHolder.add(rotatingAssembly);
    wheels.push(rotatingAssembly);

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    const sideSign = wz > 0 ? 1 : -1;
    caliper.position.set(wx > 0 ? -0.1 : 0.1, 0.04, sideSign * 0.075);
    wheelHolder.add(caliper);

    carGroup.add(wheelHolder);
  }

  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.22, 0.54, 0),
    new THREE.Vector3(1.1, 0.8, 0),
    new THREE.Vector3(0.05, 1.33, 0),
    new THREE.Vector3(-1.05, 1.17, 0),
    new THREE.Vector3(-2.15, 0.88, 0),
  ]);
  const spineGeo = new THREE.BufferGeometry().setFromPoints(spineCurve.getPoints(32));
  carGroup.add(new THREE.Line(spineGeo, wireAmberMat));

  return { carGroup, wheels, bodyPaintMat };
}

function buildTelemetryPlatform(
  gridCenterHex: number,
  gridOuterHex: number,
  shadowOpacity: number,
): {
  platformGroup: THREE.Group;
  outerRing: THREE.LineLoop;
  innerRing: THREE.LineLoop;
  orbitRing: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  polarGrid: THREE.PolarGridHelper;
} {
  const platformGroup = new THREE.Group();

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.CircleGeometry(2.7, 36);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: shadowOpacity,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.015;
  platformGroup.add(shadowPlane);

  const polarGrid = new THREE.PolarGridHelper(3.45, 16, 6, 64, gridCenterHex, gridOuterHex);
  polarGrid.position.y = 0.0;
  platformGroup.add(polarGrid);

  const outerPts: THREE.Vector3[] = [];
  const innerPts: THREE.Vector3[] = [];
  const segs = 72;
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    outerPts.push(new THREE.Vector3(Math.cos(a) * 3.18, 0.03, Math.sin(a) * 3.18));
    innerPts.push(new THREE.Vector3(Math.cos(a) * 2.55, 0.035, Math.sin(a) * 2.55));
  }

  const outerRing = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(outerPts),
    new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.65 }),
  );
  platformGroup.add(outerRing);

  const innerRing = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(innerPts),
    new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.7 }),
  );
  platformGroup.add(innerRing);

  const orbitRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.9, 0.014, 8, 96),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.45,
    }),
  );
  orbitRing.rotation.x = Math.PI / 2 - 0.14;
  orbitRing.position.y = 0.72;
  platformGroup.add(orbitRing);

  return { platformGroup, outerRing, innerRing, orbitRing, shadowMat, polarGrid };
}

/**
 * Deduplicated WebGL resource disposal to avoid double-free warnings and GPU leaks.
 */
function disposeSceneResources(scene: THREE.Scene): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  scene.traverse((obj) => {
    if ('geometry' in obj && obj.geometry instanceof THREE.BufferGeometry) {
      geometries.add(obj.geometry);
    }
    if ('material' in obj && obj.material) {
      const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of matList) {
        if (m instanceof THREE.Material) {
          materials.add(m);
          if ('map' in m && m.map instanceof THREE.Texture) {
            textures.add(m.map);
          }
        }
      }
    }
  });

  textures.forEach((tex) => tex.dispose());
  materials.forEach((mat) => mat.dispose());
  geometries.forEach((geo) => geo.dispose());
}

interface SceneThemeHandles {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  hemiLight: THREE.HemisphereLight;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  platformGroup: THREE.Group;
  polarGrid: THREE.PolarGridHelper;
}

export function ThreeCarHero() {
  const { themeDef } = useTheme();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<SceneThemeHandles | null>(null);
  const initialPaletteRef = useRef<{
    palette: ThemeThreeScenePalette;
    isLight: boolean;
  }>({
    palette: themeDef.threeScene,
    isLight: themeDef.colorScheme === 'light',
  });
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Live zero-flicker scene palette sync whenever user toggles theme (no WebGL teardown)
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    const p = themeDef.threeScene;
    const isLight = themeDef.colorScheme === 'light';

    h.scene.background = new THREE.Color(p.backgroundHex);
    h.scene.fog = new THREE.FogExp2(p.fogHex, 0.052);
    h.renderer.toneMappingExposure = p.exposure;
    h.hemiLight.color.setHex(p.hemiSkyHex);
    h.hemiLight.groundColor.setHex(p.hemiGroundHex);
    h.bodyPaintMat.color.setHex(p.bodyPaintHex);
    h.shadowMat.opacity = isLight ? 0.34 : 0.72;

    // Replace polar grid cleanly and dispose old GPU buffers immediately
    h.platformGroup.remove(h.polarGrid);
    h.polarGrid.geometry.dispose();
    const oldMats = Array.isArray(h.polarGrid.material)
      ? h.polarGrid.material
      : [h.polarGrid.material];
    oldMats.forEach((m) => m.dispose());

    const nextGrid = new THREE.PolarGridHelper(3.45, 16, 6, 64, p.gridCenterHex, p.gridOuterHex);
    nextGrid.position.y = 0.0;
    h.platformGroup.add(nextGrid);
    h.polarGrid = nextGrid;

    h.renderer.render(h.scene, h.camera);
  }, [themeDef]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftware } = detectWebGLSupport();
    if (!supported) {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, 260);
    const { palette: initPalette, isLight: initLight } = initialPaletteRef.current;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initPalette.backgroundHex);
    scene.fog = new THREE.FogExp2(initPalette.fogHex, 0.052);

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 80);
    camera.position.set(4.45, 2.08, 4.95);
    camera.lookAt(0, 0.56, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftware,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initPalette.exposure;
    renderer.shadowMap.enabled = !isSoftware;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.replaceChildren(renderer.domElement);

    const roomEnvironment = new RoomEnvironment();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
    scene.environment = envTarget.texture;
    roomEnvironment.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(
      initPalette.hemiSkyHex,
      initPalette.hemiGroundHex,
      1.35,
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.8);
    keyLight.position.set(5.5, 7.5, 4.5);
    if (!isSoftware) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.85);
    rimLight.position.set(-5.5, 3.2, -4.0);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x60a5fa, 0.9);
    fillLight.position.set(-3.0, 2.4, 5.2);
    scene.add(fillLight);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const { carGroup, wheels, bodyPaintMat } = buildProceduralCoupe(initPalette.bodyPaintHex);
    stageGroup.add(carGroup);

    const { platformGroup, outerRing, innerRing, orbitRing, shadowMat, polarGrid } =
      buildTelemetryPlatform(
        initPalette.gridCenterHex,
        initPalette.gridOuterHex,
        initLight ? 0.34 : 0.72,
      );
    stageGroup.add(platformGroup);

    handlesRef.current = {
      scene,
      camera,
      renderer,
      hemiLight,
      bodyPaintMat,
      shadowMat,
      platformGroup,
      polarGrid,
    };

    if (!isSoftware) {
      renderer.compile(scene, camera);
    }

    let pointerX = 0;
    let pointerY = 0;
    let smoothParallaxX = 0;
    let smoothParallaxY = 0;
    let baseYaw = -0.52;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };

    const onPointerLeave = () => {
      pointerX = 0;
      pointerY = 0;
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };

    container.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave, { passive: true });
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w < 100 || h < 100) continue;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    let disposed = false;
    let isTabVisible = document.visibilityState === 'visible';
    let isInViewport = true;
    let rafId = 0;
    let timeoutId = 0;
    let lastTime = performance.now();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cancelScheduledFrame = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (timeoutId) {
        window.clearTimeout(timeoutId);
        timeoutId = 0;
      }
    };

    const scheduleNext = () => {
      if (disposed || !isTabVisible || !isInViewport) return;
      if (isSoftware) {
        timeoutId = window.setTimeout(tick, 90);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    function tick() {
      if (disposed || !isTabVisible || !isInViewport) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (!prefersReducedMotion) {
        baseYaw += dt * 0.22;
        outerRing.rotation.y -= dt * 0.14;
        innerRing.rotation.y += dt * 0.18;
        orbitRing.rotation.z += dt * 0.16;
        for (let i = 0; i < wheels.length; i += 1) {
          wheels[i].rotation.z -= dt * 0.95;
        }
      }

      smoothParallaxX = THREE.MathUtils.damp(smoothParallaxX, pointerX * 0.28, 4.5, dt);
      smoothParallaxY = THREE.MathUtils.damp(smoothParallaxY, pointerY * 0.12, 4.5, dt);

      stageGroup.rotation.y = baseYaw + smoothParallaxX;
      camera.position.y = 2.08 - smoothParallaxY * 0.65;
      camera.lookAt(0, 0.56, 0);

      renderer.render(scene, camera);
      if (mountRef.current) {
        mountRef.current.dataset.threeReady = 'true';
      }

      scheduleNext();
    }

    const resumeIfActive = () => {
      if (!disposed && isTabVisible && isInViewport && !rafId && !timeoutId) {
        lastTime = performance.now();
        tick();
      }
    };

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState === 'visible';
      if (!isTabVisible) {
        cancelScheduledFrame();
      } else {
        resumeIfActive();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isInViewport = entries.some((entry) => entry.isIntersecting);
        if (!isInViewport) {
          cancelScheduledFrame();
        } else {
          resumeIfActive();
        }
      },
      { threshold: 0.05 },
    );
    intersectionObserver.observe(container);

    tick();

    return () => {
      disposed = true;
      handlesRef.current = null;
      cancelScheduledFrame();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      disposeSceneResources(scene);
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-[280px] sm:h-[380px] lg:h-[480px] rounded-xl overflow-hidden cockpit-panel">
      {webglUnavailable ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-gradient-to-b from-[#121824] to-[#080C15]">
          <div className="w-14 h-14 rounded-2xl cockpit-well flex items-center justify-center text-[#F5B038]">
            <Gauge className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-[#F8FAFC]">
              OtoKarne Dijital Kokpit Radarı
            </div>
            <p className="text-xs text-[#94A3B8] max-w-xs">
              Periyodik bakım, TÜVTÜRK muayene, sigorta ve parça ömürlerini tek ekranda izleyin.
            </p>
          </div>
        </div>
      ) : (
        <div
          ref={mountRef}
          data-testid="three-car-canvas"
          className="w-full h-full touch-pan-y cursor-grab active:cursor-grabbing"
          aria-label="OtoKarne 3D araç teşhis silüeti"
        />
      )}
      <div className="pointer-events-none absolute inset-x-3 sm:inset-x-4 bottom-3 flex flex-wrap items-center justify-between gap-1.5 text-[10px] sm:text-[11px] font-mono tabular-nums text-[#94A3B8] bg-[#080C15]/85 backdrop-blur-md border border-white/[0.1] shadow-lg rounded-lg px-3 py-2">
        <span>AKILLI BAKIM &amp; ÖNGÖRÜ RADARI</span>
        <span className="text-[#FBBF24]">PERİYODİK · MUAYENE · SİGORTA</span>
      </div>
    </div>
  );
}
