import * as THREE from "three";
import {
  createEarthGlobeTexture,
  createGlowSpriteTexture,
  createPlanetProceduralTexture,
  createSaturnRingTexture,
  NASA_PLANET_IMAGE_MAP,
} from "../lib/skyTextures";
import { SOLAR_SYSTEM_BODIES, type SolarBodySpec } from "../lib/solarSystemNav";

export interface SolarSystem3DBundle {
  group: THREE.Group;
  sunLight: THREE.PointLight;
  bodyGroups: Map<string, THREE.Group>;
  updateBodies: (
    positions: Record<string, { x: number; y: number; z: number }>,
    shipPos: THREE.Vector3,
    dt: number,
  ) => void;
  setAsteroidBeltVisible: (visible: boolean) => void;
  dispose: () => void;
}

function createUranusRingTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0.0, "rgba(125,211,252,0)");
  grad.addColorStop(0.35, "rgba(165,243,252,0.22)");
  grad.addColorStop(0.55, "rgba(103,232,249,0.42)");
  grad.addColorStop(0.75, "rgba(165,243,252,0.18)");
  grad.addColorStop(1.0, "rgba(125,211,252,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOrbitLine(spec: SolarBodySpec): THREE.Line {
  const pts: THREE.Vector3[] = [];
  const segs = 128;
  const inc = (spec.orbitInclinationDeg * Math.PI) / 180;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(
      new THREE.Vector3(
        Math.cos(a) * spec.orbitUnits,
        Math.sin(a) * Math.sin(inc) * spec.orbitUnits,
        Math.sin(a) * spec.orbitUnits,
      ),
    );
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(spec.color),
    transparent: true,
    opacity: spec.id === "earth" ? 0.36 : 0.2,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

/**
 * Floating-origin 3D explorable Solar System rendered directly in Fly Mode:
 * - Sun with emissive surface, additive corona glow, and point light casting realistic crescents
 * - All 8 planets + Moon (orbiting Earth) + Pluto with procedural & NASA textures, axial tilts, and rings
 * - Subtle orbital ecliptic rings + main asteroid belt between Mars & Jupiter
 */
export function buildSolarSystem3D(): SolarSystem3DBundle {
  const group = new THREE.Group();
  group.visible = false;

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];
  const bodyGroups = new Map<string, THREE.Group>();
  const spinMeshes: { mesh: THREE.Mesh; speed: number }[] = [];
  const orbitRings: THREE.Line[] = [];
  const moonOrbitGroup = new THREE.Group();
  const texLoader = new THREE.TextureLoader();

  const sunLight = new THREE.PointLight(0xfff4d6, 3.6, 0, 0);
  group.add(sunLight);

  const sharedSphereGeo = new THREE.SphereGeometry(1, 48, 32);
  disposableGeos.push(sharedSphereGeo);

  const sunGlowTex = createGlowSpriteTexture("#fff7c2", "#f59e0b");
  const saturnRingTex = createSaturnRingTexture();
  const uranusRingTex = createUranusRingTexture();
  const earthTex = createEarthGlobeTexture();
  disposableTex.push(sunGlowTex, saturnRingTex, uranusRingTex, earthTex);

  for (const spec of SOLAR_SYSTEM_BODIES) {
    // Add orbital ring around Sun (Moon's ring attaches to Earth).
    if (spec.id !== "sun" && spec.id !== "moon") {
      const orbitLine = createOrbitLine(spec);
      disposableGeos.push(orbitLine.geometry);
      disposableMats.push(orbitLine.material as THREE.Material);
      orbitRings.push(orbitLine);
      group.add(orbitLine);
    }

    const holder = new THREE.Group();
    holder.userData.bodyId = spec.id;
    holder.userData.tilt = (spec.axialTiltDeg * Math.PI) / 180;

    if (spec.id === "sun") {
      const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff5c0 });
      const sunTex = texLoader.load(NASA_PLANET_IMAGE_MAP.sun!, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        sunMat.map = t;
        sunMat.color.setHex(0xffffff);
        sunMat.needsUpdate = true;
      });
      disposableTex.push(sunTex);
      disposableMats.push(sunMat);

      const sunMesh = new THREE.Mesh(sharedSphereGeo, sunMat);
      sunMesh.scale.setScalar(spec.visualRadius);
      holder.add(sunMesh);
      spinMeshes.push({ mesh: sunMesh, speed: 0.03 });

      const coronaMat = new THREE.SpriteMaterial({
        map: sunGlowTex,
        color: 0xffd166,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposableMats.push(coronaMat);
      const corona = new THREE.Sprite(coronaMat);
      corona.scale.setScalar(spec.visualRadius * 5.2);
      holder.add(corona);
    } else {
      const procTex = spec.id === "earth" ? earthTex : createPlanetProceduralTexture(spec.id);
      if (spec.id !== "earth") disposableTex.push(procTex);

      const mat = new THREE.MeshStandardMaterial({
        map: procTex,
        roughness: spec.id === "jupiter" || spec.id === "saturn" ? 0.65 : 0.82,
        metalness: 0.04,
        emissive: new THREE.Color(spec.color),
        emissiveIntensity: 0.14, // Keep night side subtly readable during flybys.
      });
      disposableMats.push(mat);

      const nasaUrl = NASA_PLANET_IMAGE_MAP[spec.id];
      if (nasaUrl && spec.id !== "earth") {
        texLoader.load(
          nasaUrl,
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            disposableTex.push(t);
            mat.map = t;
            mat.needsUpdate = true;
          },
          undefined,
          () => {
            // Keep procedural texture if image unavailable.
          },
        );
      }

      const planetMesh = new THREE.Mesh(sharedSphereGeo, mat);
      planetMesh.scale.setScalar(spec.visualRadius);
      planetMesh.rotation.z = (spec.axialTiltDeg * Math.PI) / 180;
      holder.add(planetMesh);
      spinMeshes.push({
        mesh: planetMesh,
        speed: spec.id === "jupiter" || spec.id === "saturn" ? 0.22 : spec.id === "earth" ? 0.14 : 0.08,
      });

      // Subtle atmospheric Fresnel glow on Earth, Venus, Mars, Neptune.
      if (spec.id === "earth" || spec.id === "venus" || spec.id === "neptune") {
        const atmoGeo = new THREE.SphereGeometry(spec.visualRadius * 1.07, 32, 24);
        const rimColor =
          spec.id === "earth"
            ? new THREE.Color(0x38bdf8)
            : spec.id === "venus"
              ? new THREE.Color(0xfcd34d)
              : new THREE.Color(0x60a5fa);
        const atmoMat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: rimColor } },
          vertexShader: /* glsl */ `
            varying vec3 vNormal;
            varying vec3 vViewPos;
            void main() {
              vNormal = normalize(normalMatrix * normal);
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vViewPos = -mv.xyz;
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: /* glsl */ `
            uniform vec3 uColor;
            varying vec3 vNormal;
            varying vec3 vViewPos;
            void main() {
              float rim = 1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewPos)));
              float glow = pow(rim, 3.0);
              gl_FragColor = vec4(uColor * glow * 1.25, glow * 0.72);
            }
          `,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        });
        disposableGeos.push(atmoGeo);
        disposableMats.push(atmoMat);
        holder.add(new THREE.Mesh(atmoGeo, atmoMat));
      }

      if (spec.hasRing === "saturn") {
        const rGeo = new THREE.RingGeometry(spec.visualRadius * 1.32, spec.visualRadius * 2.55, 72);
        rGeo.rotateX(-Math.PI / 2);
        const pos = rGeo.attributes.position as THREE.BufferAttribute;
        const uv = rGeo.attributes.uv as THREE.BufferAttribute;
        const inner = spec.visualRadius * 1.32;
        const outer = spec.visualRadius * 2.55;
        for (let i = 0; i < pos.count; i++) {
          const r = Math.hypot(pos.getX(i), pos.getZ(i));
          uv.setXY(i, (r - inner) / (outer - inner), 0.5);
        }
        const rMat = new THREE.MeshBasicMaterial({
          map: saturnRingTex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        disposableGeos.push(rGeo);
        disposableMats.push(rMat);
        const ringMesh = new THREE.Mesh(rGeo, rMat);
        ringMesh.rotation.z = (spec.axialTiltDeg * Math.PI) / 180;
        holder.add(ringMesh);
      } else if (spec.hasRing === "uranus") {
        const rGeo = new THREE.RingGeometry(spec.visualRadius * 1.45, spec.visualRadius * 2.1, 64);
        rGeo.rotateX(-Math.PI / 2);
        const rMat = new THREE.MeshBasicMaterial({
          map: uranusRingTex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
        });
        disposableGeos.push(rGeo);
        disposableMats.push(rMat);
        const ringMesh = new THREE.Mesh(rGeo, rMat);
        ringMesh.rotation.z = (spec.axialTiltDeg * Math.PI) / 180;
        holder.add(ringMesh);
      }

      if (spec.id === "earth") {
        const mSpec = SOLAR_SYSTEM_BODIES.find((b) => b.id === "moon")!;
        const mOrbit = createOrbitLine({ ...mSpec, orbitUnits: mSpec.orbitUnits });
        disposableGeos.push(mOrbit.geometry);
        disposableMats.push(mOrbit.material as THREE.Material);
        moonOrbitGroup.add(mOrbit);
        group.add(moonOrbitGroup);
      }
    }

    bodyGroups.set(spec.id, holder);
    group.add(holder);
  }

  // Main Asteroid Belt between Mars (215) and Jupiter (340) as a single fast Points draw call.
  const beltCount = 720;
  const beltPos = new Float32Array(beltCount * 3);
  for (let i = 0; i < beltCount; i++) {
    const t = (i * 0.6180339887) % 1;
    const angle = i * 2.3999632;
    const radius = 258 + t * 44;
    const y = (Math.sin(i * 19.7) * 0.5 + Math.cos(i * 7.3) * 0.5) * 6.5;
    beltPos[i * 3] = Math.cos(angle) * radius;
    beltPos[i * 3 + 1] = y;
    beltPos[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const beltGeo = new THREE.BufferGeometry();
  beltGeo.setAttribute("position", new THREE.BufferAttribute(beltPos, 3));
  const beltMat = new THREE.PointsMaterial({
    color: 0xa8a29e,
    size: 1.15,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.62,
  });
  const asteroidBelt = new THREE.Points(beltGeo, beltMat);
  group.add(asteroidBelt);
  disposableGeos.push(beltGeo);
  disposableMats.push(beltMat);

  return {
    group,
    sunLight,
    bodyGroups,
    updateBodies: (positions, shipPos, dt) => {
      // Floating origin keeps camera at (0,0,0) with zero float precision jitter.
      group.position.set(-shipPos.x, -shipPos.y, -shipPos.z);
      for (const spec of SOLAR_SYSTEM_BODIES) {
        const g = bodyGroups.get(spec.id);
        const pos = positions[spec.id];
        if (!g || !pos) continue;
        g.position.set(pos.x, pos.y, pos.z);
      }
      const earthPos = positions.earth;
      if (earthPos) {
        moonOrbitGroup.position.set(earthPos.x, earthPos.y, earthPos.z);
      }
      sunLight.position.set(0, 0, 0);
      for (const sm of spinMeshes) {
        sm.mesh.rotation.y += sm.speed * dt;
      }
      asteroidBelt.rotation.y += 0.0025 * dt;
    },
    setAsteroidBeltVisible: (visible: boolean) => {
      asteroidBelt.visible = visible;
    },
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((t) => t.dispose());
    },
  };
}
