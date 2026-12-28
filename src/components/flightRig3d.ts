import * as THREE from "three";
import { createEarthGlobeTexture } from "../lib/skyTextures";

export interface CraftRigBundle {
  root: THREE.Group;
  airplane: THREE.Group;
  starship: THREE.Group;
  thrusterMaterials: THREE.MeshBasicMaterial[];
  dispose: () => void;
}

/**
 * Multi-part procedural 3D cockpit/nose craft silhouettes mounted gently at the lower camera edge
 * so Fly Mode feels grounded and clearly differentiates Airplane vs Starship (Vehicle Mode).
 */
export function buildCraftRigs(): CraftRigBundle {
  const root = new THREE.Group();
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const track = <G extends THREE.BufferGeometry>(g: G): G => {
    disposableGeos.push(g);
    return g;
  };
  const trackM = <M extends THREE.Material>(m: M): M => {
    disposableMats.push(m);
    return m;
  };

  // --- AIRPLANE (10 parts: fuselage, nose, wings, struts, intakes, nav lights, canopy glass) ---
  const airplane = new THREE.Group();
  airplane.position.set(0, -0.58, -1.65);

  const hullPaint = trackM(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.25 }),
  );
  const darkTrim = trackM(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.35 }),
  );
  const amberAccent = trackM(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.65 }),
  );
  const canopyMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  );

  // Nose & fuselage
  const fuselage = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.28, 1.35, 16)), hullPaint);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, -0.1, -0.05);
  airplane.add(fuselage);

  const noseCone = new THREE.Mesh(track(new THREE.ConeGeometry(0.16, 0.48, 16)), amberAccent);
  noseCone.rotation.x = -Math.PI / 2;
  noseCone.position.set(0, -0.1, -0.96);
  airplane.add(noseCone);

  const antiGlare = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.05, 0.9)), darkTrim);
  antiGlare.position.set(0, 0.07, -0.2);
  airplane.add(antiGlare);

  // Swept left & right wings visible in lower corners
  const wingGeo = track(new THREE.BoxGeometry(1.45, 0.045, 0.42));
  const leftWing = new THREE.Mesh(wingGeo, hullPaint);
  leftWing.position.set(-0.92, -0.16, -0.05);
  leftWing.rotation.y = 0.24;
  leftWing.rotation.z = -0.04;
  airplane.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, hullPaint);
  rightWing.position.set(0.92, -0.16, -0.05);
  rightWing.rotation.y = -0.24;
  rightWing.rotation.z = 0.04;
  airplane.add(rightWing);

  // Wingtip nav lights (red port, green starboard)
  const navRed = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.032, 8, 8)),
    trackM(new THREE.MeshBasicMaterial({ color: 0xf43f5e })),
  );
  navRed.position.set(-1.62, -0.18, -0.2);
  airplane.add(navRed);

  const navGreen = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.032, 8, 8)),
    trackM(new THREE.MeshBasicMaterial({ color: 0x34d399 })),
  );
  navGreen.position.set(1.62, -0.18, -0.2);
  airplane.add(navGreen);

  // Cockpit frame struts
  const strutGeo = track(new THREE.BoxGeometry(0.035, 0.9, 0.04));
  const leftStrut = new THREE.Mesh(strutGeo, darkTrim);
  leftStrut.position.set(-0.74, 0.34, 0.56);
  leftStrut.rotation.z = -0.45;
  airplane.add(leftStrut);

  const rightStrut = new THREE.Mesh(strutGeo, darkTrim);
  rightStrut.position.set(0.74, 0.34, 0.56);
  rightStrut.rotation.z = 0.45;
  airplane.add(rightStrut);

  const hudGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(0.54, 0.28)), canopyMat);
  hudGlass.position.set(0, 0.22, 0.3);
  hudGlass.rotation.x = -0.35;
  airplane.add(hudGlass);

  // --- STARSHIP (10 parts: delta hull, titanium rails, plasma nacelles, thruster rings, dorsal spine, canopy) ---
  const starship = new THREE.Group();
  starship.position.set(0, -0.56, -1.7);

  const obsidianHull = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.85 }),
  );
  const titaniumRail = trackM(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.95 }),
  );
  const thrusterMatL = trackM(
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.72 }),
  );
  const thrusterMatR = trackM(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }),
  );
  const coreMat = trackM(
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.55 }),
  );

  // Sleek triangular delta nose hull
  const noseShape = new THREE.Shape();
  noseShape.moveTo(0, 0.9);
  noseShape.lineTo(-0.78, -0.55);
  noseShape.lineTo(0, -0.32);
  noseShape.lineTo(0.78, -0.55);
  noseShape.closePath();
  const hullGeo = track(
    new THREE.ExtrudeGeometry(noseShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }),
  );
  hullGeo.rotateX(-Math.PI / 2);
  const mainHull = new THREE.Mesh(hullGeo, obsidianHull);
  mainHull.position.set(0, -0.14, -0.18);
  starship.add(mainHull);

  // Beveled titanium leading-edge rails
  const railGeo = track(new THREE.BoxGeometry(0.055, 0.055, 1.48));
  const railL = new THREE.Mesh(railGeo, titaniumRail);
  railL.position.set(-0.4, -0.05, -0.25);
  railL.rotation.y = -0.49;
  starship.add(railL);

  const railR = new THREE.Mesh(railGeo, titaniumRail);
  railR.position.set(0.4, -0.05, -0.25);
  railR.rotation.y = 0.49;
  starship.add(railR);

  // Dorsal spine & glowing emitter strip
  const spine = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.08, 1.05)), titaniumRail);
  spine.position.set(0, -0.01, -0.24);
  starship.add(spine);

  const emitterStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.02, 0.72)), coreMat);
  emitterStrip.position.set(0, 0.035, -0.32);
  starship.add(emitterStrip);

  // Twin side warp nacelles & glowing plasma rings
  const nacelleGeo = track(new THREE.CylinderGeometry(0.08, 0.11, 0.96, 14));
  const nacL = new THREE.Mesh(nacelleGeo, obsidianHull);
  nacL.rotation.x = Math.PI / 2;
  nacL.position.set(-0.88, -0.08, 0.1);
  starship.add(nacL);

  const nacR = new THREE.Mesh(nacelleGeo, obsidianHull);
  nacR.rotation.x = Math.PI / 2;
  nacR.position.set(0.88, -0.08, 0.1);
  starship.add(nacR);

  const ringGeo = track(new THREE.TorusGeometry(0.115, 0.018, 10, 24));
  const ringL = new THREE.Mesh(ringGeo, thrusterMatL);
  ringL.position.set(-0.88, -0.08, -0.32);
  starship.add(ringL);

  const ringR = new THREE.Mesh(ringGeo, thrusterMatR);
  ringR.position.set(0.88, -0.08, -0.32);
  starship.add(ringR);

  // Panoramic canopy framing bars
  const cBarGeo = track(new THREE.BoxGeometry(0.028, 0.84, 0.03));
  const cBarL = new THREE.Mesh(cBarGeo, titaniumRail);
  cBarL.position.set(-0.82, 0.32, 0.56);
  cBarL.rotation.z = -0.5;
  starship.add(cBarL);

  const cBarR = new THREE.Mesh(cBarGeo, titaniumRail);
  cBarR.position.set(0.82, 0.32, 0.56);
  cBarR.rotation.z = 0.5;
  starship.add(cBarR);

  root.add(airplane);
  root.add(starship);
  root.visible = false;

  return {
    root,
    airplane,
    starship,
    thrusterMaterials: [thrusterMatL, thrusterMatR, coreMat],
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}

export interface EarthGlobeBundle {
  group: THREE.Group;
  update: (altitudeKm: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Curved 3D Earth sphere + blue Fresnel atmospheric glow that smoothly appears below
 * your craft as you climb past the clouds toward orbit and shrinks into deep space.
 */
export function buildEarthGlobeRig(): EarthGlobeBundle {
  const group = new THREE.Group();
  const tex = createEarthGlobeTexture();

  const earthGeo = new THREE.SphereGeometry(1, 48, 32);
  const earthMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.72,
    metalness: 0.08,
    emissive: new THREE.Color(0x0c213d),
    emissiveIntensity: 0.55,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  group.add(earthMesh);

  // Atmospheric Fresnel rim glow
  const atmoGeo = new THREE.SphereGeometry(1.045, 48, 32);
  const atmoMat = new THREE.ShaderMaterial({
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
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float rim = 1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewPos)));
        float glow = pow(rim, 3.2);
        gl_FragColor = vec4(vec3(0.28, 0.62, 1.0) * glow * 1.45, glow * 0.85);
      }
    `,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  group.add(atmoMesh);

  group.visible = false;
  group.renderOrder = -20;

  return {
    group,
    update: (altitudeKm: number, dt: number) => {
      if (altitudeKm < 2) {
        group.visible = false;
        return;
      }
      group.visible = true;
      // Logarithmic visual recession: looks massive filling the horizon in LEO, tiny marble in intergalactic space.
      const rEarth = 34;
      const logAlt = Math.log10(Math.max(1, altitudeKm)); // ~0.3 at 2km -> 19 at 1 Mly
      const distBelow = rEarth + 1.4 + Math.pow(Math.max(0, logAlt - 0.8), 2.1) * 4.2;
      group.scale.setScalar(rEarth);
      group.position.set(0, -distBelow, 0);
      earthMesh.rotation.y += dt * 0.015;
    },
    dispose: () => {
      earthGeo.dispose();
      earthMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      tex.dispose();
    },
  };
}

export interface WarpStreaksBundle {
  lines: THREE.LineSegments;
  update: (warpFactor: number, dt: number, viewQuat: THREE.Quaternion) => void;
  dispose: () => void;
}

/** Radial high-speed warp streak lines streaming past the cockpit during boost/interstellar travel. */
export function buildWarpStreaks(count = 140): WarpStreaksBundle {
  const positions = new Float32Array(count * 6);
  const seeds = new Float32Array(count * 3); // x, y, z in local camera space
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 * 7.31;
    const rad = 1.6 + ((i * 37) % 100) / 14;
    seeds[i * 3] = Math.cos(angle) * rad;
    seeds[i * 3 + 1] = Math.sin(angle) * rad;
    seeds[i * 3 + 2] = -((i * 19) % 40) - 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;

  return {
    lines,
    update: (warpFactor: number, dt: number, viewQuat: THREE.Quaternion) => {
      lines.quaternion.copy(viewQuat);
      const vis = Math.max(0, Math.min(1, warpFactor));
      if (vis < 0.04) {
        lines.visible = false;
        return;
      }
      lines.visible = true;
      mat.opacity = Math.min(0.68, vis * 0.62);
      const speed = 14 + vis * 52;
      const tailLen = 0.55 + vis * 4.4;
      const posArr = geo.attributes.position.array as Float32Array;
      for (let i = 0; i < count; i++) {
        let z = seeds[i * 3 + 2]! + speed * dt;
        if (z > 0.5) z -= 42;
        seeds[i * 3 + 2] = z;
        const x = seeds[i * 3]!;
        const y = seeds[i * 3 + 1]!;
        const o = i * 6;
        posArr[o] = x;
        posArr[o + 1] = y;
        posArr[o + 2] = z;
        posArr[o + 3] = x;
        posArr[o + 4] = y;
        posArr[o + 5] = z - tailLen;
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface FlightBeacon {
  mesh: THREE.Mesh;
  azDeg: number;
  altDeg: number;
  radius: number;
  collected: boolean;
}

export function buildFlightBeacons(): {
  group: THREE.Group;
  beacons: FlightBeacon[];
  reset: () => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geo = new THREE.TorusGeometry(3.2, 0.34, 12, 32);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  const coords: [number, number][] = [
    [180, 12],
    [196, 26],
    [212, 42],
    [168, 56],
    [140, 28],
    [245, 34],
    [95, 48],
    [320, 62],
  ];
  const beacons: FlightBeacon[] = coords.map(([azDeg, altDeg]) => {
    const mesh = new THREE.Mesh(geo, mat);
    const alt = (altDeg * Math.PI) / 180;
    const az = (azDeg * Math.PI) / 180;
    const r = 62;
    mesh.position.set(r * Math.cos(alt) * Math.sin(az), r * Math.sin(alt), -r * Math.cos(alt) * Math.cos(az));
    mesh.lookAt(0, 0, 0);
    group.add(mesh);
    return { mesh, azDeg, altDeg, radius: r, collected: false };
  });
  group.visible = false;
  return {
    group,
    beacons,
    reset: () => {
      for (const b of beacons) {
        b.collected = false;
        b.mesh.visible = true;
      }
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
