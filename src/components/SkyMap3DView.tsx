import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type {
  AstrologicalAngles,
  LayerVisibility,
  ObserverLocation,
  RetrogradeInfo,
  SelectedObject,
  SkyConstellation,
  SkyDso,
  SkySettings,
  SkyStar,
  SolarSystemPosition,
  FlightControlInput,
  FlightNavTarget,
  FlightTelemetry,
  VehicleMode,
} from "../types";
import {
  getEclipticPoints,
  getSolarSystemPositions,
  meanSiderealTime,
  raDecToAltAz,
} from "../lib/astronomy";
import { eclipticToRaDec, getCalendarSegments } from "../lib/astrology";
import { estimateMagneticDeclinationDeg } from "../lib/events";
import {
  createCalendarBandTexture,
  createGlowSpriteTexture,
  createPlanetProceduralTexture,
  createSaturnRingTexture,
  detectSoftwareWebGL,
  EARTH_GROUND_HDRI_URL,
  GAIA_HDRI_ASSET_URL,
  getConstellationArtUrl,
  NASA_PLANET_IMAGE_MAP,
} from "../lib/skyTextures";
import {
  AIRPLANE_CEILING_KM,
  computeGravityG,
  FLIGHT_MILESTONES,
  FlightAudioEngine,
  getFlightZone,
  KARMAN_ALT_KM,
  loadFlightRecord,
  saveFlightRecord,
} from "../lib/flight";
import {
  buildCraftRigs,
  buildEarthGlobeRig,
  buildFlightBeacons,
  buildWarpStreaks,
} from "./flightRig3d";
import { buildSolarSystem3D } from "./solarSystem3d";
import {
  computeSolarBodyPositions,
  formatNavDistanceKm,
  getSolarBodySpec,
  loadExploredBodies,
  saveExploredBodies,
  SOLAR_KM_PER_UNIT,
  SOLAR_SYSTEM_BODIES,
} from "../lib/solarSystemNav";

interface SkyMap3DViewProps {
  stars: SkyStar[];
  constellations: SkyConstellation[];
  dsos: SkyDso[];
  solarSystem: SolarSystemPosition[];
  retrogradeMap: Record<string, RetrogradeInfo>;
  angles: AstrologicalAngles;
  location: ObserverLocation;
  time: Date;
  isPlaying: boolean;
  timeSpeed: "10m" | "6h" | "1d";
  layers: LayerVisibility;
  settings: SkySettings;
  trackedObject: SelectedObject | null;
  focusTarget: { ra: number; dec: number; key: number } | null;
  onSelectObject: (obj: SelectedObject) => void;
  onStopTracking: () => void;
  onViewTelemetry?: (alt: number, az: number, fov: number) => void;
  flyMode?: boolean;
  vehicleMode?: VehicleMode;
  flightControlRef?: React.MutableRefObject<FlightControlInput>;
  onFlightTelemetry?: (t: FlightTelemetry) => void;
  onFlightMilestone?: (message: string, points: number) => void;
  onRequestSwitchVehicle?: (vehicle: VehicleMode) => void;
  onExitFlyMode?: () => void;
  navTarget?: FlightNavTarget | null;
  navAutopilot?: boolean;
  navMarkerRef?: React.RefObject<HTMLDivElement | null>;
  onToggleAutopilot?: () => void;
  onDisengageAutopilot?: () => void;
}

const SKY_RADIUS = 100;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

// Pre-allocated scratch objects to eliminate GC inside the render loop.
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _lookDir = new THREE.Vector3(0, 0, -1);
const _prevLookDir = new THREE.Vector3(0, 0, -1);
const _cameraUp = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3();
const _trueUp = new THREE.Vector3();
const _targetDir = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _lookMat = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _deltaQuat = new THREE.Quaternion();
const _hdriQuat = new THREE.Quaternion();
const _proj = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

const DSO_COLORS: Record<string, string> = {
  galaxy: "#f9a8d4",
  open_cluster: "#fde68a",
  globular_cluster: "#fcd34d",
  diffuse_nebula: "#67e8f9",
  planetary_nebula: "#5eead4",
  supernova_remnant: "#fb923c",
  other: "#c4b5fd",
};

function getSimRateMsPerSec(speed: "10m" | "6h" | "1d"): number {
  if (speed === "1d") return 86400_000 / 0.18;
  if (speed === "6h") return 21600_000 / 0.12;
  return 600_000 / 0.12;
}

function raDecToEqVec(raDeg: number, decDeg: number, radius = SKY_RADIUS, out = new THREE.Vector3()): THREE.Vector3 {
  const ra = raDeg * DEG_TO_RAD;
  const dec = decDeg * DEG_TO_RAD;
  return out.set(
    radius * Math.cos(ra) * Math.cos(dec),
    radius * Math.sin(ra) * Math.cos(dec),
    radius * Math.sin(dec),
  );
}

function altAzToWorldVec(altDeg: number, azDeg: number, radius = SKY_RADIUS, out = new THREE.Vector3()): THREE.Vector3 {
  const alt = altDeg * DEG_TO_RAD;
  const az = azDeg * DEG_TO_RAD;
  const cosAlt = Math.cos(alt);
  return out.set(
    radius * cosAlt * Math.sin(az),
    radius * Math.sin(alt),
    -radius * cosAlt * Math.cos(az),
  );
}

function vecToAltAz(dir: THREE.Vector3): { alt: number; az: number } {
  const len = dir.length() || 1;
  const alt = Math.asin(Math.max(-1, Math.min(1, dir.y / len))) * RAD_TO_DEG;
  const az = ((Math.atan2(dir.x, -dir.z) * RAD_TO_DEG) + 360) % 360;
  return { alt, az };
}

function setEquatorialQuaternion(lstDeg: number, latDeg: number, target: THREE.Quaternion): void {
  const b1 = raDecToAltAz(0, 0, lstDeg, latDeg);
  const b2 = raDecToAltAz(90, 0, lstDeg, latDeg);
  const b3 = raDecToAltAz(0, 90, lstDeg, latDeg);
  altAzToWorldVec(b1.alt, b1.az, 1, _v1);
  altAzToWorldVec(b2.alt, b2.az, 1, _v2);
  altAzToWorldVec(b3.alt, b3.az, 1, _v3);
  _mat.makeBasis(_v1, _v2, _v3);
  target.setFromRotationMatrix(_mat);
}

// Per-pixel NDC fullscreen sky-ray equirectangular HDRI shader.
// Eliminates sphere chord distortion, pole triangle-fan pinching, and seam artifacts at any FOV or aspect ratio.
const HDRI_VERT = /* glsl */ `
  varying vec2 vNdc;
  void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 0.999999, 1.0);
  }
`;

const HDRI_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uGroundMap;
  uniform mat4 uInvProj;
  uniform mat3 uViewToEq;
  uniform mat3 uViewToWorld;
  uniform float uExposure;
  uniform float uOpacity;
  uniform float uHasMap;
  uniform float uGalaxyEnabled;
  uniform float uHasGround;
  uniform float uGroundExposure;
  uniform float uGroundPresence;
  uniform float uEarthSkyBlend;
  uniform float uGroundVScale;
  uniform int uFrameMode;
  uniform float uLonOffset;
  uniform float uFlipX;
  uniform float uFlipY;
  uniform float uVScale;
  varying vec2 vNdc;

  const float PI = 3.14159265359;
  const float TWO_PI = 6.28318530718;

  void main() {
    vec3 skyBg = vec3(0.0009, 0.0018, 0.0045);
    vec4 viewPos = uInvProj * vec4(vNdc, -1.0, 1.0);
    vec3 viewDir = normalize(viewPos.xyz / max(abs(viewPos.w), 1e-6));

    // Galaxy HDR sample (sky-weighted, anchored in Galactic or Equatorial frame).
    vec3 skyCol = skyBg;
    if (uHasMap > 0.5 && uGalaxyEnabled > 0.5) {
      vec3 eq = normalize(uViewToEq * viewDir);
      float lon;
      float lat;
      if (uFrameMode == 1) {
        lon = length(eq.xy) > 1e-5 ? atan(eq.y, eq.x) : 0.0;
        lat = asin(clamp(eq.z, -1.0, 1.0));
      } else {
        // Exact IAU 1958 / J2000 Equatorial -> Galactic orthogonal rotation matrix.
        vec3 gal = vec3(
          -0.0548755604 * eq.x - 0.8734370902 * eq.y - 0.4838350155 * eq.z,
           0.4941094279 * eq.x - 0.4448296299 * eq.y + 0.7469822445 * eq.z,
          -0.8676661490 * eq.x - 0.1980763734 * eq.y + 0.4559837762 * eq.z
        );
        lon = length(gal.xy) > 1e-5 ? atan(gal.y, gal.x) : 0.0;
        lat = asin(clamp(gal.z, -1.0, 1.0));
      }
      float uSign = uFlipX > 0.5 ? 1.0 : -1.0;
      float u = fract(0.5 + uSign * (lon / TWO_PI) + uLonOffset);
      float vSign = uFlipY > 0.5 ? -1.0 : 1.0;
      float v = clamp(0.5 + vSign * (lat / PI) * uVScale, 0.001, 0.999);
      vec3 texCol = texture2D(uMap, vec2(u, v)).rgb;
      skyCol = mix(skyBg, texCol * uExposure, uOpacity);
    }

    // Earth Surface HDR sample (ground-weighted, anchored in local horizontal alt/az frame).
    if (uHasGround > 0.5 && uGroundPresence > 0.002) {
      vec3 worldDir = normalize(uViewToWorld * viewDir);
      float gAz = length(worldDir.xz) > 1e-5 ? atan(worldDir.x, -worldDir.z) : 0.0;
      float gAlt = asin(clamp(worldDir.y, -1.0, 1.0));
      float gu = fract(0.5 - gAz / TWO_PI);
      float gv = clamp(0.5 + (gAlt / PI) * uGroundVScale, 0.001, 0.999);
      vec3 groundTex = texture2D(uGroundMap, vec2(gu, gv)).rgb * uGroundExposure;

      // Galaxy image carries sky weight above horizon; Earth surface carries ground weight below.
      float bandTop = max(0.03, uEarthSkyBlend * 0.34);
      float skyWeight = smoothstep(-0.04, bandTop, worldDir.y);
      float groundWeight = (1.0 - skyWeight) * uGroundPresence;
      float sw = mix(1.0, skyWeight, uGroundPresence);

      // Subtle twilight atmospheric glow along the horizon seam while near Earth.
      float rim = exp(-abs(worldDir.y - 0.015) * 14.0) * uGroundPresence;
      vec3 twilightRim = vec3(0.11, 0.16, 0.30) * rim * 0.45;
      // Keep deep zenith clear for stars by slightly darkening upper twilight portion of ground HDR.
      vec3 finalCol = (skyCol * sw + groundTex * groundWeight) / max(groundWeight + sw, 1e-4) + twilightRim;
      gl_FragColor = vec4(finalCol, 1.0);
    } else {
      gl_FragColor = vec4(skyCol, 1.0);
    }

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aSeed;
  uniform float uSizeScale;
  uniform float uPixelRatio;
  uniform float uTime;
  varying vec3 vColor;
  varying float vSeed;
  varying float vWorldY;
  void main() {
    vColor = aColor;
    vSeed = aSeed;
    float twinkle = 0.88 + 0.12 * sin(uTime * 1.9 + aSeed * 37.0);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldY = worldPos.y / 100.0;
    vec4 mvPos = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(aSize * uSizeScale * uPixelRatio * twinkle * 2.25, 1.6, 38.0);
  }
`;

const STAR_FRAG = /* glsl */ `
  uniform int uMode;
  uniform float uGroundFade;
  varying vec3 vColor;
  varying float vSeed;
  varying float vWorldY;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float horizonVis = mix(1.0, smoothstep(-0.04, 0.045, vWorldY), uGroundFade);
    if (horizonVis < 0.01) discard;
    float alpha = 0.0;
    if (uMode == 0) {
      alpha = exp(-d * d * 5.2) * 0.95 + exp(-d * d * 1.8) * 0.25;
    } else if (uMode == 1) {
      float core = exp(-d * d * 9.0);
      float spikeX = exp(-abs(p.y) * 26.0) * (1.0 - smoothstep(0.0, 0.5, abs(p.x)));
      float spikeY = exp(-abs(p.x) * 26.0) * (1.0 - smoothstep(0.0, 0.5, abs(p.y)));
      alpha = clamp(core + (spikeX + spikeY) * 0.65, 0.0, 1.0);
    } else if (uMode == 2) {
      alpha = smoothstep(1.0, 0.45, d) * 0.72 + exp(-d * d * 6.0) * 0.35;
    } else {
      alpha = pow(max(0.0, 1.0 - d), 1.7) * 0.95;
    }
    vec3 col = mix(vColor, vec3(1.0), smoothstep(0.55, 0.0, d) * 0.55);
    gl_FragColor = vec4(col, alpha * horizonVis);
  }
`;

const SHADER_MODE_INDEX: Record<SkySettings["starShader"], number> = {
  optical: 0,
  diffraction: 1,
  bokeh: 2,
  corona: 3,
};

function buildEclipticBandGeometry(radius: number, halfLatDeg = 12, lonSegs = 120, latSegs = 6): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lonSegs; i++) {
    const uFrac = i / lonSegs;
    const lonDeg = uFrac * 360;
    const u = 1.0 - uFrac;
    for (let j = 0; j <= latSegs; j++) {
      const vFrac = j / latSegs;
      const latDeg = -halfLatDeg + vFrac * (halfLatDeg * 2);
      const eq = eclipticToRaDec(lonDeg, latDeg);
      const p = raDecToEqVec(eq.ra, eq.dec, radius);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, vFrac);
    }
  }

  const stride = latSegs + 1;
  for (let i = 0; i < lonSegs; i++) {
    for (let j = 0; j < latSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

interface LabelEntry {
  key: string;
  text: string;
  kind: "indicator" | "azimuth" | "angle" | "planet" | "retro" | "star" | "constellation" | "dso" | "calendar";
  worldPos: THREE.Vector3;
  isEquatorial: boolean;
  planetId?: string;
  el?: HTMLDivElement;
  color: string;
}

export function SkyMap3DView({
  stars,
  constellations,
  dsos,
  solarSystem,
  retrogradeMap,
  angles,
  location,
  time,
  isPlaying,
  timeSpeed,
  layers,
  settings,
  trackedObject,
  focusTarget,
  onSelectObject,
  onStopTracking,
  onViewTelemetry,
  flyMode = false,
  vehicleMode = "airplane",
  flightControlRef,
  onFlightTelemetry,
  onFlightMilestone,
  onRequestSwitchVehicle,
  onExitFlyMode,
  navTarget = null,
  navAutopilot = false,
  navMarkerRef,
  onToggleAutopilot,
  onDisengageAutopilot,
}: SkyMap3DViewProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const labelLayerRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const propsRef = useRef({
    stars,
    constellations,
    dsos,
    solarSystem,
    retrogradeMap,
    angles,
    location,
    time,
    isPlaying,
    timeSpeed,
    layers,
    settings,
    trackedObject,
    onSelectObject,
    onStopTracking,
    onViewTelemetry,
    flyMode,
    vehicleMode,
    flightControlRef,
    onFlightTelemetry,
    onFlightMilestone,
    onRequestSwitchVehicle,
    onExitFlyMode,
    navTarget,
    navAutopilot,
    navMarkerRef,
    onToggleAutopilot,
    onDisengageAutopilot,
  });
  propsRef.current = {
    stars,
    constellations,
    dsos,
    solarSystem,
    retrogradeMap,
    angles,
    location,
    time,
    isPlaying,
    timeSpeed,
    layers,
    settings,
    trackedObject,
    onSelectObject,
    onStopTracking,
    onViewTelemetry,
    flyMode,
    vehicleMode,
    flightControlRef,
    onFlightTelemetry,
    onFlightMilestone,
    onRequestSwitchVehicle,
    onExitFlyMode,
    navTarget,
    navAutopilot,
    navMarkerRef,
    onToggleAutopilot,
    onDisengageAutopilot,
  };

  // Continuous visual simulation clock so planets/stars/tracking glide smoothly at 60fps.
  const visualTimeMsRef = useRef<number>(time.getTime());
  const wasPlayingRef = useRef<boolean>(isPlaying);

  // Camera orientation state + synchronous tracking lock flags to eliminate fight/jitter.
  const camStateRef = useRef({
    az: 180,
    alt: 32,
    targetAz: 180,
    targetAlt: 32,
    fov: 72,
    targetFov: 72,
  });
  const trackingDisengagedRef = useRef(false);
  const trackingSettledRef = useRef(false);
  const lastTrackedIdRef = useRef<string | null>(null);

  // Own visualTimeMsRef continuously during playback so React setInterval jitter never snaps the camera or sky.
  useEffect(() => {
    const ms = time.getTime();
    const enteringPlay = !wasPlayingRef.current && isPlaying;
    wasPlayingRef.current = isPlaying;
    if (!isPlaying || enteringPlay) {
      visualTimeMsRef.current = ms;
      return;
    }
    // Only snap during playback if the user performed a genuine manual jump (Step / Reset / DatePicker).
    const hugeJump = getSimRateMsPerSec(timeSpeed) * 2.5;
    if (Math.abs(ms - visualTimeMsRef.current) > hugeJump) {
      visualTimeMsRef.current = ms;
    }
  }, [time, isPlaying, timeSpeed]);

  // Re-engage tracking cleanly whenever a new object is chosen.
  useEffect(() => {
    const nextId = trackedObject?.id ?? null;
    if (nextId !== lastTrackedIdRef.current) {
      lastTrackedIdRef.current = nextId;
      trackingDisengagedRef.current = false;
      trackingSettledRef.current = false;
    }
  }, [trackedObject]);

  // Trigger smooth focus jump on search / locate requests.
  useEffect(() => {
    if (!focusTarget) return;
    trackingDisengagedRef.current = true;
    const lst = meanSiderealTime(new Date(visualTimeMsRef.current), propsRef.current.location.lon);
    const { alt, az } = raDecToAltAz(focusTarget.ra, focusTarget.dec, lst, propsRef.current.location.lat);
    camStateRef.current.targetAlt = Math.max(-88, Math.min(88, alt));
    camStateRef.current.targetAz = az;
    camStateRef.current.targetFov = Math.min(camStateRef.current.fov, 60);
  }, [focusTarget]);

  const rebuildHooksRef = useRef<{
    updatePlanets?: () => void;
    updateTrails?: () => void;
    updateHdri?: () => void;
    updateSepiaOverlay?: () => void;
    updateConstellationArt?: () => void;
    updateMaterials?: () => void;
    updateLabels?: () => void;
    updateLayerVisibility?: () => void;
  }>({});

  useEffect(() => {
    rebuildHooksRef.current.updateLayerVisibility?.();
  }, [layers]);

  useEffect(() => {
    // During playback, tick() smoothly owns planet and label positions every frame without DOM thrashing.
    if (isPlaying) return;
    rebuildHooksRef.current.updatePlanets?.();
    rebuildHooksRef.current.updateLabels?.();
  }, [solarSystem, retrogradeMap, isPlaying]);

  useEffect(() => {
    rebuildHooksRef.current.updateTrails?.();
  }, [retrogradeMap, layers.retrogradeTrails]);

  useEffect(() => {
    rebuildHooksRef.current.updateSepiaOverlay?.();
    if (!isPlaying) rebuildHooksRef.current.updateLabels?.();
  }, [settings.sepiaOverlay, settings.calendarSystem, settings.sepiaOpacity, angles.ayanamsaDeg, isPlaying]);

  useEffect(() => {
    rebuildHooksRef.current.updateMaterials?.();
    rebuildHooksRef.current.updateHdri?.();
    rebuildHooksRef.current.updateConstellationArt?.();
    rebuildHooksRef.current.updateLabels?.();
  }, [
    settings.starSize,
    settings.planetScale,
    settings.dsoSize,
    settings.starShader,
    settings.planetShader,
    settings.planetTexture,
    settings.constellationArtOpacity,
    settings.hdriEnabled,
    settings.hdriExposure,
    settings.hdriFrame,
    settings.hdriOffsetDeg,
    settings.hdriFlipX,
    settings.hdriFlipY,
    settings.customHdriUrl,
    settings.customHdriIsHdr,
    settings.earthGroundEnabled,
    settings.earthGroundExposure,
    settings.earthSkyBlend,
    settings.customGroundUrl,
    settings.customGroundIsHdr,
    settings.labelOpacity,
    settings.fontScale,
    settings.fontFamily,
  ]);

  useEffect(() => {
    rebuildHooksRef.current.updateConstellationArt?.();
  }, [layers.constellationArt]);

  useEffect(() => {
    rebuildHooksRef.current.updateLabels?.();
  }, [layers.labels, layers.indicators, layers.horizon, layers.constellations, layers.deepSky, layers.planets, layers.stars]);

  // Single-mount Three.js lifecycle.
  useEffect(() => {
    const mount = mountRef.current;
    const labelLayer = labelLayerRef.current;
    if (!mount || !labelLayer) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 960, mount.clientHeight || 600);
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050a);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      camStateRef.current.fov,
      (mount.clientWidth || 960) / (mount.clientHeight || 600),
      0.15,
      4000,
    );
    camera.position.set(0, 0, 0);

    const keyLight = new THREE.DirectionalLight(0xfff4dd, 2.2);
    keyLight.position.set(30, 50, 40);
    scene.add(keyLight);
    const hemiLight = new THREE.HemisphereLight(0x7aa2f7, 0x1e1b2e, 0.7);
    scene.add(hemiLight);

    // Root equatorial group rotated by LST + latitude in a single quaternion update.
    const eqGroup = new THREE.Group();
    scene.add(eqGroup);

    // Horizon & cardinal ring (stays in horizontal observer frame).
    const horizonGroup = new THREE.Group();
    scene.add(horizonGroup);
    let flatGroundMesh: THREE.Mesh;
    {
      const ringGeo = new THREE.RingGeometry(SKY_RADIUS * 0.992, SKY_RADIUS * 0.998, 128);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      horizonGroup.add(new THREE.Mesh(ringGeo, ringMat));

      const groundGeo = new THREE.SphereGeometry(SKY_RADIUS * 0.999, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      const groundMat = new THREE.MeshBasicMaterial({
        color: 0x04090f,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      flatGroundMesh = new THREE.Mesh(groundGeo, groundMat);
      horizonGroup.add(flatGroundMesh);

      const tickPts: number[] = [];
      for (let az = 0; az < 360; az += 15) {
        const major = az % 45 === 0;
        const p1 = altAzToWorldVec(major ? -2.2 : -1.2, az, SKY_RADIUS * 0.99);
        const p2 = altAzToWorldVec(major ? 2.2 : 1.2, az, SKY_RADIUS * 0.99);
        tickPts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      }
      const tickGeo = new THREE.BufferGeometry();
      tickGeo.setAttribute("position", new THREE.Float32BufferAttribute(tickPts, 3));
      horizonGroup.add(
        new THREE.LineSegments(
          tickGeo,
          new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.5 }),
        ),
      );
    }

    // Zenith / Nadir indicator markers.
    const indicatorsGroup = new THREE.Group();
    scene.add(indicatorsGroup);
    {
      const zGeo = new THREE.RingGeometry(2.2, 2.7, 32);
      zGeo.rotateX(Math.PI / 2);
      const zMesh = new THREE.Mesh(
        zGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
      );
      zMesh.position.set(0, SKY_RADIUS * 0.98, 0);
      indicatorsGroup.add(zMesh);

      const nMesh = zMesh.clone();
      nMesh.material = new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, transparent: true, opacity: 0.55 });
      nMesh.position.set(0, -SKY_RADIUS * 0.98, 0);
      indicatorsGroup.add(nMesh);
    }

    // Dual-HDR Sky + Earth Surface Background using an exact per-pixel NDC fullscreen ray shader.
    const hdriGeo = new THREE.PlaneGeometry(2, 2);
    const hdriMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null },
        uGroundMap: { value: null },
        uInvProj: { value: new THREE.Matrix4() },
        uViewToEq: { value: new THREE.Matrix3() },
        uViewToWorld: { value: new THREE.Matrix3() },
        uExposure: { value: 0.75 },
        uOpacity: { value: 0.94 },
        uHasMap: { value: 0 },
        uGalaxyEnabled: { value: 1 },
        uHasGround: { value: 0 },
        uGroundExposure: { value: 1.05 },
        uGroundPresence: { value: 1 },
        uEarthSkyBlend: { value: 0.48 },
        uGroundVScale: { value: 1 },
        uFrameMode: { value: 0 },
        uLonOffset: { value: 0 },
        uFlipX: { value: 0 },
        uFlipY: { value: 0 },
        uVScale: { value: 1 },
      },
      vertexShader: HDRI_VERT,
      fragmentShader: HDRI_FRAG,
      depthTest: false,
      depthWrite: false,
      transparent: false,
    });
    const hdriMesh = new THREE.Mesh(hdriGeo, hdriMat);
    hdriMesh.frustumCulled = false;
    hdriMesh.renderOrder = -1000;
    scene.add(hdriMesh);

    const texLoader = new THREE.TextureLoader();
    const hdrLoader = new HDRLoader();
    let loadedHdriKey = "";
    let loadedGroundKey = "";

    const updateHdri = () => {
      const s = propsRef.current.settings;
      hdriMat.uniforms.uGalaxyEnabled.value = s.hdriEnabled ? 1 : 0;
      hdriMesh.visible = s.hdriEnabled || s.earthGroundEnabled;
      // Scale exposure cleanly so the Milky Way sits richly behind crisp stars without washing out.
      hdriMat.uniforms.uExposure.value = Math.max(0.12, Math.min(2.2, s.hdriExposure * 0.65));
      hdriMat.uniforms.uFrameMode.value = s.hdriFrame === "equatorial" ? 1 : 0;
      hdriMat.uniforms.uLonOffset.value = s.hdriOffsetDeg / 360;
      hdriMat.uniforms.uFlipX.value = s.hdriFlipX ? 1 : 0;
      hdriMat.uniforms.uFlipY.value = s.hdriFlipY ? 1 : 0;
      hdriMat.uniforms.uGroundExposure.value = Math.max(0.2, Math.min(2.5, s.earthGroundExposure));
      hdriMat.uniforms.uEarthSkyBlend.value = Math.max(0.1, Math.min(1.0, s.earthSkyBlend));

      const nextKey = s.customHdriUrl ? `${s.customHdriUrl}|${s.customHdriIsHdr}` : GAIA_HDRI_ASSET_URL;
      if (nextKey !== loadedHdriKey) {
        loadedHdriKey = nextKey;

        const applyTex = (tex: THREE.Texture, isHdr: boolean) => {
          const old = hdriMat.uniforms.uMap.value as THREE.Texture | null;
          if (old && old !== tex) old.dispose();
          // Disable mipmaps to prevent the vertical 1px seam at u = 0 / u = 1 wrap.
          tex.generateMipmaps = false;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.colorSpace = isHdr ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
          tex.needsUpdate = true;

          const img = tex.image as { width?: number; height?: number } | undefined;
          const aspect = img?.width && img?.height ? img.width / img.height : 2.0;
          hdriMat.uniforms.uVScale.value =
            aspect >= 1.9 && aspect <= 2.1 ? 1.0 : Math.min(1.0, aspect / 2.0);

          hdriMat.uniforms.uMap.value = tex;
          hdriMat.uniforms.uHasMap.value = 1;
        };

        if (s.customHdriUrl && s.customHdriIsHdr) {
          hdrLoader.load(s.customHdriUrl, (tex) => applyTex(tex, true));
        } else {
          texLoader.load(s.customHdriUrl ?? GAIA_HDRI_ASSET_URL, (tex) => applyTex(tex, false));
        }
      }

      const nextGroundKey = s.customGroundUrl
        ? `${s.customGroundUrl}|${s.customGroundIsHdr}`
        : EARTH_GROUND_HDRI_URL;
      if (nextGroundKey !== loadedGroundKey) {
        loadedGroundKey = nextGroundKey;

        const applyGroundTex = (tex: THREE.Texture, isHdr: boolean) => {
          const old = hdriMat.uniforms.uGroundMap.value as THREE.Texture | null;
          if (old && old !== tex) old.dispose();
          tex.generateMipmaps = false;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.colorSpace = isHdr ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
          tex.needsUpdate = true;

          const img = tex.image as { width?: number; height?: number } | undefined;
          const aspect = img?.width && img?.height ? img.width / img.height : 2.0;
          hdriMat.uniforms.uGroundVScale.value =
            aspect >= 1.9 && aspect <= 2.1 ? 1.0 : Math.min(1.0, aspect / 2.0);

          hdriMat.uniforms.uGroundMap.value = tex;
          hdriMat.uniforms.uHasGround.value = 1;
        };

        if (s.customGroundUrl && s.customGroundIsHdr) {
          hdrLoader.load(s.customGroundUrl, (tex) => applyGroundTex(tex, true));
        } else {
          texLoader.load(s.customGroundUrl ?? EARTH_GROUND_HDRI_URL, (tex) => applyGroundTex(tex, false));
        }
      }
    };
    updateHdri();

    // Gamified Fly Mode 3D rigs (craft silhouettes, receding Earth globe, warp streaks, beacon rings).
    const craftRigs = buildCraftRigs();
    scene.add(craftRigs.root);
    const earthGlobe = buildEarthGlobeRig();
    scene.add(earthGlobe.group);
    const warpStreaks = buildWarpStreaks(140);
    scene.add(warpStreaks.lines);
    const beaconsBundle = buildFlightBeacons();
    scene.add(beaconsBundle.group);
    const solarRig = buildSolarSystem3D();
    scene.add(solarRig.group);
    const audioEngine = new FlightAudioEngine();

    const initRecord = loadFlightRecord();
    const exploredBodies = loadExploredBodies();
    const solarPositions: Record<string, { x: number; y: number; z: number }> = {};
    const shipPos = new THREE.Vector3();
    const _navTargetWorld = new THREE.Vector3();
    const _navDelta = new THREE.Vector3();

    const flightState = {
      active: false,
      inSolarSpace: false,
      altKm: 0.25,
      distanceKm: 0,
      speedKms: 0.22,
      throttle: 0.55,
      pitchDeg: 10,
      headingDeg: 180,
      rollDeg: 0,
      score: 0,
      beaconsCollected: 0,
      atCeiling: false,
      ceilingWarned: false,
      bestAltitudeKm: initRecord.bestAltitudeKm,
      bestScore: initRecord.bestScore,
      achieved: new Set<string>(),
      arrivedTargetId: null as string | null,
      lastTelemetryAt: 0,
    };

    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      keysDown.add(e.code);
      if (!propsRef.current.flyMode) return;
      if (e.code === "KeyV") {
        const next: VehicleMode = propsRef.current.vehicleMode === "airplane" ? "starship" : "airplane";
        propsRef.current.onRequestSwitchVehicle?.(next);
      } else if (e.code === "KeyG") {
        propsRef.current.onToggleAutopilot?.();
      } else if (e.code === "KeyF") {
        propsRef.current.onExitFlyMode?.();
      } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    // True 3D Transparent Sepia Alternate-Calendar Overlay (curves directly around the real 3D sky dome).
    const sepiaOverlayGroup = new THREE.Group();
    sepiaOverlayGroup.renderOrder = 4;
    eqGroup.add(sepiaOverlayGroup);

    const sepiaBandGeo = buildEclipticBandGeometry(SKY_RADIUS * 0.96, 12.5, 120, 6);
    const sepiaBandMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: propsRef.current.settings.sepiaOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sepiaBandMesh = new THREE.Mesh(sepiaBandGeo, sepiaBandMat);
    sepiaOverlayGroup.add(sepiaBandMesh);

    const sepiaGridGroup = new THREE.Group();
    sepiaOverlayGroup.add(sepiaGridGroup);
    let currentSepiaKey = "";
    let sepiaBandTex: THREE.CanvasTexture | null = null;

    const updateSepiaOverlay = () => {
      const s = propsRef.current.settings;
      const ayanamsa = propsRef.current.angles.ayanamsaDeg;
      sepiaOverlayGroup.visible = s.sepiaOverlay;
      sepiaBandMat.opacity = Math.max(0.1, Math.min(1, s.sepiaOpacity));
      if (!s.sepiaOverlay) return;

      const key = `${s.calendarSystem}|${Math.round(ayanamsa * 10)}`;
      if (key === currentSepiaKey) return;
      currentSepiaKey = key;

      if (sepiaBandTex) sepiaBandTex.dispose();
      sepiaBandTex = createCalendarBandTexture(s.calendarSystem, ayanamsa);
      sepiaBandMat.map = sepiaBandTex;
      sepiaBandMat.needsUpdate = true;

      while (sepiaGridGroup.children.length > 0) {
        const ch = sepiaGridGroup.children.pop() as THREE.LineSegments | THREE.Line;
        ch.geometry.dispose();
        (ch.material as THREE.Material).dispose();
      }

      // Ecliptic latitude parallels (±30°, ±60°)
      const parPts: number[] = [];
      for (const lat of [-60, -30, 30, 60]) {
        for (let lon = 0; lon < 360; lon += 6) {
          const p1 = eclipticToRaDec(lon, lat);
          const p2 = eclipticToRaDec(lon + 6, lat);
          const v1 = raDecToEqVec(p1.ra, p1.dec, SKY_RADIUS * 0.965);
          const v2 = raDecToEqVec(p2.ra, p2.dec, SKY_RADIUS * 0.965);
          parPts.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
        }
      }
      // Ecliptic longitude meridians at exact divisions of the chosen alternate calendar
      const segs = getCalendarSegments(s.calendarSystem, ayanamsa);
      for (const seg of segs) {
        for (let lat = -84; lat < 84; lat += 6) {
          const p1 = eclipticToRaDec(seg.startDeg, lat);
          const p2 = eclipticToRaDec(seg.startDeg, lat + 6);
          const v1 = raDecToEqVec(p1.ra, p1.dec, SKY_RADIUS * 0.965);
          const v2 = raDecToEqVec(p2.ra, p2.dec, SKY_RADIUS * 0.965);
          parPts.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
        }
      }
      const gridGeo = new THREE.BufferGeometry();
      gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(parPts, 3));
      sepiaGridGroup.add(
        new THREE.LineSegments(
          gridGeo,
          new THREE.LineBasicMaterial({
            color: 0xe6c17e,
            transparent: true,
            opacity: Math.max(0.18, s.sepiaOpacity * 0.45),
            depthWrite: false,
          }),
        ),
      );

      // Highlighted precession comparison arc connecting 0° Tropical Aries -> 0° Sidereal Aries
      const arcPts: number[] = [];
      for (let d = 0; d <= ayanamsa; d += 1) {
        const eq = eclipticToRaDec(d, 0);
        arcPts.push(...raDecToEqVec(eq.ra, eq.dec, SKY_RADIUS * 0.945).toArray());
      }
      const arcGeo = new THREE.BufferGeometry();
      arcGeo.setAttribute("position", new THREE.Float32BufferAttribute(arcPts, 3));
      sepiaGridGroup.add(
        new THREE.Line(
          arcGeo,
          new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92 }),
        ),
      );
    };
    updateSepiaOverlay();

    // Equatorial RA/Dec Grid.
    const gridGroup = new THREE.Group();
    eqGroup.add(gridGroup);
    {
      const gPts: number[] = [];
      for (let ra = 0; ra < 360; ra += 30) {
        for (let dec = -80; dec < 80; dec += 6) {
          const a = raDecToEqVec(ra, dec, SKY_RADIUS * 1.02);
          const b = raDecToEqVec(ra, dec + 6, SKY_RADIUS * 1.02);
          gPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
      for (let dec = -60; dec <= 60; dec += 30) {
        for (let ra = 0; ra < 360; ra += 6) {
          const a = raDecToEqVec(ra, dec, SKY_RADIUS * 1.02);
          const b = raDecToEqVec(ra + 6, dec, SKY_RADIUS * 1.02);
          gPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPts, 3));
      gridGroup.add(
        new THREE.LineSegments(
          gGeo,
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16 }),
        ),
      );
    }

    // Ecliptic plane line.
    const eclipticGroup = new THREE.Group();
    eqGroup.add(eclipticGroup);
    {
      const pts = getEclipticPoints(120).map((p) => raDecToEqVec(p.ra, p.dec, SKY_RADIUS * 0.99));
      const eGeo = new THREE.BufferGeometry().setFromPoints(pts);
      eclipticGroup.add(
        new THREE.Line(
          eGeo,
          new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.45 }),
        ),
      );
    }

    // Constellations (single batched LineSegments draw call).
    const conLineGroup = new THREE.Group();
    eqGroup.add(conLineGroup);
    {
      const cPts: number[] = [];
      for (const con of propsRef.current.constellations) {
        for (const poly of con.lines) {
          for (let i = 0; i < poly.length - 1; i++) {
            const a = raDecToEqVec(poly[i]!.ra, poly[i]!.dec, SKY_RADIUS * 1.0);
            const b = raDecToEqVec(poly[i + 1]!.ra, poly[i + 1]!.dec, SKY_RADIUS * 1.0);
            cPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
        }
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute("position", new THREE.Float32BufferAttribute(cPts, 3));
      conLineGroup.add(
        new THREE.LineSegments(
          cGeo,
          new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.36 }),
        ),
      );
    }

    // Constellation Art Plates (lazy-loaded on toggle).
    const conArtGroup = new THREE.Group();
    eqGroup.add(conArtGroup);
    let artInitialized = false;
    const artMaterials: THREE.MeshBasicMaterial[] = [];

    const updateConstellationArt = () => {
      const show = propsRef.current.layers.constellationArt;
      conArtGroup.visible = show;
      const op = propsRef.current.settings.constellationArtOpacity;
      for (const m of artMaterials) {
        m.opacity = op;
      }
      if (!show || artInitialized) return;
      artInitialized = true;
      const plateGeo = new THREE.PlaneGeometry(24, 24);
      for (const con of propsRef.current.constellations) {
        const mat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: op,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          color: 0xd8c8a8,
        });
        texLoader.load(
          getConstellationArtUrl(con.id),
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            mat.map = tex;
            mat.needsUpdate = true;
          },
          undefined,
          () => {
            mat.visible = false;
          },
        );
        artMaterials.push(mat);
        const mesh = new THREE.Mesh(plateGeo, mat);
        mesh.position.copy(raDecToEqVec(con.ra, con.dec, SKY_RADIUS * 1.06));
        mesh.lookAt(0, 0, 0);
        conArtGroup.add(mesh);
      }
    };

    // Real 3,186 Stars (single ShaderMaterial Points draw call).
    const starCount = propsRef.current.stars.length;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starSeeds = new Float32Array(starCount);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const st = propsRef.current.stars[i]!;
      const p = raDecToEqVec(st.ra, st.dec, SKY_RADIUS * 1.01, _v1);
      starPos[i * 3] = p.x;
      starPos[i * 3 + 1] = p.y;
      starPos[i * 3 + 2] = p.z;
      tmpColor.set(st.color || "#ffffff");
      starColors[i * 3] = tmpColor.r;
      starColors[i * 3 + 1] = tmpColor.g;
      starColors[i * 3 + 2] = tmpColor.b;
      starSizes[i] = Math.max(0.9, st.size || 1.2);
      starSeeds[i] = (i * 0.6180339887) % 1;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("aColor", new THREE.BufferAttribute(starColors, 3));
    starGeo.setAttribute("aSize", new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute("aSeed", new THREE.BufferAttribute(starSeeds, 1));

    const starMat = new THREE.ShaderMaterial({
      uniforms: {
        uSizeScale: { value: propsRef.current.settings.starSize },
        uPixelRatio: { value: renderer.getPixelRatio() },
        uTime: { value: 0 },
        uMode: { value: SHADER_MODE_INDEX[propsRef.current.settings.starShader] },
        uGroundFade: { value: 1.0 },
      },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    eqGroup.add(starPoints);

    // Deep Sky Objects.
    const dsoCount = propsRef.current.dsos.length;
    const dsoPos = new Float32Array(dsoCount * 3);
    const dsoCol = new Float32Array(dsoCount * 3);
    for (let i = 0; i < dsoCount; i++) {
      const d = propsRef.current.dsos[i]!;
      const p = raDecToEqVec(d.ra, d.dec, SKY_RADIUS * 0.995, _v1);
      dsoPos[i * 3] = p.x;
      dsoPos[i * 3 + 1] = p.y;
      dsoPos[i * 3 + 2] = p.z;
      tmpColor.set(DSO_COLORS[d.shape] ?? "#c4b5fd");
      dsoCol[i * 3] = tmpColor.r;
      dsoCol[i * 3 + 1] = tmpColor.g;
      dsoCol[i * 3 + 2] = tmpColor.b;
    }
    const dsoGeo = new THREE.BufferGeometry();
    dsoGeo.setAttribute("position", new THREE.BufferAttribute(dsoPos, 3));
    dsoGeo.setAttribute("color", new THREE.BufferAttribute(dsoCol, 3));
    const dsoSpriteTex = createGlowSpriteTexture("rgba(255,255,255,0.9)", "rgba(180,220,255,0.35)");
    const dsoMat = new THREE.PointsMaterial({
      size: 4.5 * propsRef.current.settings.dsoSize,
      map: dsoSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dsoPoints = new THREE.Points(dsoGeo, dsoMat);
    eqGroup.add(dsoPoints);

    // Retrograde & Direct Motion Loop Trails.
    const trailsGroup = new THREE.Group();
    eqGroup.add(trailsGroup);
    const progradeMat = new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55 });
    const retrogradeMat = new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.95 });

    const updateTrails = () => {
      while (trailsGroup.children.length > 0) {
        const child = trailsGroup.children.pop() as THREE.LineSegments;
        child.geometry.dispose();
      }
      if (!propsRef.current.layers.retrogradeTrails) return;
      const proPts: number[] = [];
      const retroPts: number[] = [];
      for (const info of Object.values(propsRef.current.retrogradeMap)) {
        const trail = info.trail;
        if (!trail || trail.length < 2) continue;
        for (let i = 0; i < trail.length - 1; i++) {
          const a = raDecToEqVec(trail[i]!.ra, trail[i]!.dec, SKY_RADIUS * 0.93, _v1);
          const b = raDecToEqVec(trail[i + 1]!.ra, trail[i + 1]!.dec, SKY_RADIUS * 0.93, _v2);
          if (trail[i]!.retrograde || trail[i + 1]!.retrograde) {
            retroPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          } else {
            proPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
        }
      }
      if (proPts.length > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(proPts, 3));
        trailsGroup.add(new THREE.LineSegments(g, progradeMat));
      }
      if (retroPts.length > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(retroPts, 3));
        trailsGroup.add(new THREE.LineSegments(g, retrogradeMat));
      }
    };
    updateTrails();

    // Solar System 3D Meshes.
    const planetsGroup = new THREE.Group();
    eqGroup.add(planetsGroup);
    const planetMeshes = new Map<string, { group: THREE.Group; sphere: THREE.Mesh; baseRadius: number; color: string; retroRing: THREE.Mesh }>();
    const procTextures = new Map<string, THREE.Texture>();
    const nasaTextures = new Map<string, THREE.Texture>();
    const sunGlowTex = createGlowSpriteTexture("rgba(255,244,170,1)", "rgba(251,146,60,0.45)");
    const saturnRingTex = createSaturnRingTexture();
    const sphereGeo = new THREE.SphereGeometry(1, isSoftwareGl ? 18 : 28, isSoftwareGl ? 14 : 20);
    const ringGeo = new THREE.RingGeometry(1.4, 2.35, 48);
    ringGeo.rotateX(Math.PI / 2.4);
    const retroRingGeo = new THREE.RingGeometry(1.45, 1.72, 32);

    const buildPlanetMaterial = (bodyId: string, colorHex: string): THREE.Material => {
      const s = propsRef.current.settings;
      const isSun = bodyId === "sun";
      let map: THREE.Texture | null = null;
      if (s.planetTexture === "procedural") {
        if (!procTextures.has(bodyId)) procTextures.set(bodyId, createPlanetProceduralTexture(bodyId));
        map = procTextures.get(bodyId)!;
      } else if (s.planetTexture === "nasa" && NASA_PLANET_IMAGE_MAP[bodyId]) {
        if (!nasaTextures.has(bodyId)) {
          const t = texLoader.load(NASA_PLANET_IMAGE_MAP[bodyId]!);
          t.colorSpace = THREE.SRGBColorSpace;
          nasaTextures.set(bodyId, t);
        }
        map = nasaTextures.get(bodyId)!;
      }

      if (s.planetShader === "wireframe") {
        return new THREE.MeshBasicMaterial({ color: colorHex, wireframe: true });
      }
      if (s.planetShader === "emissive" || isSun) {
        return new THREE.MeshBasicMaterial({ map: map ?? undefined, color: map ? 0xffffff : colorHex });
      }
      if (s.planetShader === "brass") {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(colorHex).lerp(new THREE.Color("#d4a45a"), 0.55),
          metalness: 0.9,
          roughness: 0.22,
          clearcoat: 0.6,
        });
      }
      return new THREE.MeshStandardMaterial({
        map: map ?? undefined,
        color: map ? 0xffffff : colorHex,
        roughness: bodyId === "moon" || bodyId === "mercury" ? 0.92 : 0.65,
        metalness: 0.05,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 0.22,
      });
    };

    const updatePlanetsFromBodies = (bodies: SolarSystemPosition[]) => {
      const scaleMult = propsRef.current.settings.planetScale;
      for (const body of bodies) {
        let entry = planetMeshes.get(body.id);
        if (!entry) {
          const g = new THREE.Group();
          const sphere = new THREE.Mesh(sphereGeo, buildPlanetMaterial(body.id, body.color));
          g.add(sphere);

          if (body.id === "saturn") {
            g.add(
              new THREE.Mesh(
                ringGeo,
                new THREE.MeshBasicMaterial({
                  map: saturnRingTex,
                  side: THREE.DoubleSide,
                  transparent: true,
                  opacity: 0.85,
                  depthWrite: false,
                }),
              ),
            );
          }

          if (body.isSun) {
            const corona = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: sunGlowTex,
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              }),
            );
            corona.scale.set(9.5, 9.5, 1);
            g.add(corona);
          }

          const retroRing = new THREE.Mesh(
            retroRingGeo,
            new THREE.MeshBasicMaterial({
              color: 0xfb7185,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.85,
              depthWrite: false,
            }),
          );
          retroRing.visible = false;
          g.add(retroRing);

          planetsGroup.add(g);
          entry = { group: g, sphere, baseRadius: Math.max(0.7, body.radiusPx * 0.21), color: body.color, retroRing };
          planetMeshes.set(body.id, entry);
        }

        raDecToEqVec(body.ra, body.dec, SKY_RADIUS * 0.91, entry.group.position);
        const r = entry.baseRadius * scaleMult;
        entry.group.scale.setScalar(r / Math.max(0.7, body.radiusPx * 0.21));
        entry.sphere.scale.setScalar(Math.max(0.7, body.radiusPx * 0.21));

        const info = propsRef.current.retrogradeMap[body.id];
        entry.retroRing.visible = info?.status === "retrograde" || info?.status === "stationary";
        entry.retroRing.lookAt(0, 0, 0);
      }
    };
    updatePlanetsFromBodies(propsRef.current.solarSystem);

    const updateMaterials = () => {
      starMat.uniforms.uSizeScale.value = propsRef.current.settings.starSize;
      starMat.uniforms.uMode.value = SHADER_MODE_INDEX[propsRef.current.settings.starShader];
      dsoMat.size = 4.5 * propsRef.current.settings.dsoSize;
      for (const [id, entry] of planetMeshes.entries()) {
        const old = entry.sphere.material as THREE.Material;
        entry.sphere.material = buildPlanetMaterial(id, entry.color);
        old.dispose();
      }
      updatePlanetsFromBodies(propsRef.current.solarSystem);
    };

    const updateLayerVisibility = () => {
      const l = propsRef.current.layers;
      starPoints.visible = l.stars;
      conLineGroup.visible = l.constellations;
      conArtGroup.visible = l.constellationArt;
      dsoPoints.visible = l.deepSky;
      planetsGroup.visible = l.planets;
      trailsGroup.visible = l.retrogradeTrails;
      gridGroup.visible = l.grid;
      eclipticGroup.visible = l.ecliptic;
      horizonGroup.visible = l.horizon;
      indicatorsGroup.visible = l.indicators;
    };
    updateLayerVisibility();

    // DOM-projected labels pool.
    let labelEntries: LabelEntry[] = [];
    const planetLabelMap = new Map<string, LabelEntry>();
    const angleLabelMap = new Map<string, LabelEntry>();

    const buildLabels = () => {
      labelLayer.innerHTML = "";
      labelEntries = [];
      planetLabelMap.clear();
      angleLabelMap.clear();
      const p = propsRef.current;
      const l = p.layers;

      const addLabel = (entry: Omit<LabelEntry, "el">) => {
        const div = document.createElement("div");
        div.style.position = "absolute";
        div.style.left = "0";
        div.style.top = "0";
        div.style.transform = "translate3d(-9999px,-9999px,0)";
        div.style.whiteSpace = "nowrap";
        div.style.willChange = "transform";
        div.style.color = entry.color;
        div.style.opacity = String(p.settings.labelOpacity);
        div.style.fontFamily = entry.kind === "calendar" ? '"Cinzel", Georgia, serif' : "var(--app-font-family)";
        div.style.pointerEvents = "none";
        div.style.textShadow = "0 1px 4px rgba(0,0,0,0.95)";
        const basePx =
          entry.kind === "indicator" || entry.kind === "azimuth"
            ? 12
            : entry.kind === "planet" || entry.kind === "retro" || entry.kind === "calendar"
              ? 12
              : entry.kind === "angle"
                ? 11.5
                : 10.5;
        div.style.fontSize = `${Math.round(basePx * p.settings.fontScale)}px`;
        div.style.fontWeight =
          entry.kind === "azimuth" || entry.kind === "indicator" || entry.kind === "planet" || entry.kind === "retro" || entry.kind === "angle" || entry.kind === "calendar"
            ? "600"
            : "500";
        if (entry.kind === "constellation") {
          div.style.letterSpacing = "0.08em";
          div.textContent = entry.text.toUpperCase();
        } else {
          div.textContent = entry.text;
        }
        labelLayer.appendChild(div);
        const full: LabelEntry = { ...entry, el: div };
        labelEntries.push(full);
        if (entry.planetId) planetLabelMap.set(entry.planetId, full);
        if (entry.kind === "angle" && (entry.key === "asc" || entry.key === "dsc" || entry.key === "mc" || entry.key === "ic")) {
          angleLabelMap.set(entry.key, full);
        }
      };

      if (l.indicators) {
        addLabel({ key: "zenith", text: "ZENITH (+90°)", kind: "indicator", worldPos: new THREE.Vector3(0, SKY_RADIUS * 0.96, 0), isEquatorial: false, color: "#7dd3fc" });
        addLabel({ key: "nadir", text: "NADIR (−90°)", kind: "indicator", worldPos: new THREE.Vector3(0, -SKY_RADIUS * 0.96, 0), isEquatorial: false, color: "#fda4af" });
        const angs = p.angles;
        addLabel({ key: "asc", text: `ASC ${Math.round(angs.asc.lon)}°`, kind: "angle", worldPos: raDecToEqVec(angs.asc.ra, angs.asc.dec, SKY_RADIUS * 0.95), isEquatorial: true, color: "#fcd34d" });
        addLabel({ key: "dsc", text: `DSC ${Math.round(angs.dsc.lon)}°`, kind: "angle", worldPos: raDecToEqVec(angs.dsc.ra, angs.dsc.dec, SKY_RADIUS * 0.95), isEquatorial: true, color: "#fcd34d" });
        addLabel({ key: "mc", text: `MC ${Math.round(angs.mc.lon)}°`, kind: "angle", worldPos: raDecToEqVec(angs.mc.ra, angs.mc.dec, SKY_RADIUS * 0.95), isEquatorial: true, color: "#f59e0b" });
        addLabel({ key: "ic", text: `IC ${Math.round(angs.ic.lon)}°`, kind: "angle", worldPos: raDecToEqVec(angs.ic.ra, angs.ic.dec, SKY_RADIUS * 0.95), isEquatorial: true, color: "#f59e0b" });
        addLabel({ key: "vernal", text: "0° ♈ Vernal Eq.", kind: "angle", worldPos: raDecToEqVec(0, 0, SKY_RADIUS * 0.96), isEquatorial: true, color: "#fde68a" });
      }

      if (p.settings.sepiaOverlay) {
        const sidZero = eclipticToRaDec(p.angles.ayanamsaDeg, -14.5);
        addLabel({
          key: "sid-zero",
          text: `Sidereal 0° ♈ (Δ +${p.angles.ayanamsaDeg.toFixed(1)}°)`,
          kind: "calendar",
          worldPos: raDecToEqVec(sidZero.ra, sidZero.dec, SKY_RADIUS * 0.94),
          isEquatorial: true,
          color: "#7dd3fc",
        });
      }

      if (l.horizon) {
        const cardinals = [
          ["N · 0°", 0], ["NE · 45°", 45], ["E · 90°", 90], ["SE · 135°", 135],
          ["S · 180°", 180], ["SW · 225°", 225], ["W · 270°", 270], ["NW · 315°", 315],
        ] as const;
        for (const [text, az] of cardinals) {
          addLabel({
            key: `az-${az}`,
            text,
            kind: "azimuth",
            worldPos: altAzToWorldVec(0, az, SKY_RADIUS * 0.95),
            isEquatorial: false,
            color: text.startsWith("NE") || text.startsWith("SE") || text.startsWith("SW") || text.startsWith("NW") ? "#6ee7b7" : "#34d399",
          });
        }
      }

      if (l.labels && l.planets) {
        for (const body of p.solarSystem) {
          const info = p.retrogradeMap[body.id];
          const isRetro = info?.status === "retrograde";
          const isStat = info?.status === "stationary";
          const suffix = isRetro ? " ℞ Retro" : isStat ? " S" : info && !body.isSun && !body.isMoon ? " D" : "";
          addLabel({
            key: `pl-${body.id}`,
            text: `${body.name}${suffix}`,
            kind: isRetro ? "retro" : "planet",
            worldPos: raDecToEqVec(body.ra, body.dec, SKY_RADIUS * 0.9),
            isEquatorial: true,
            planetId: body.id,
            color: isRetro ? "#fda4af" : body.isSun ? "#fef08a" : "#fde68a",
          });
        }
      }

      if (l.labels && l.constellations) {
        for (const con of p.constellations) {
          addLabel({
            key: `con-${con.id}`,
            text: con.name,
            kind: "constellation",
            worldPos: raDecToEqVec(con.ra, con.dec, SKY_RADIUS * 1.0),
            isEquatorial: true,
            color: "#93c5fd",
          });
        }
      }

      if (l.labels && l.stars) {
        for (const st of p.stars) {
          if (!st.name || st.size < 3) continue;
          addLabel({
            key: `st-${st.id}`,
            text: st.name,
            kind: "star",
            worldPos: raDecToEqVec(st.ra, st.dec, SKY_RADIUS * 1.01),
            isEquatorial: true,
            color: "#e2e8f0",
          });
        }
      }

      if (l.labels && l.deepSky) {
        for (const d of p.dsos) {
          if (!d.id.startsWith("m")) continue;
          addLabel({
            key: `dso-${d.id}`,
            text: d.name,
            kind: "dso",
            worldPos: raDecToEqVec(d.ra, d.dec, SKY_RADIUS * 0.995),
            isEquatorial: true,
            color: DSO_COLORS[d.shape] ?? "#c4b5fd",
          });
        }
      }
    };
    buildLabels();

    rebuildHooksRef.current = {
      updatePlanets: () => updatePlanetsFromBodies(propsRef.current.solarSystem),
      updateTrails,
      updateHdri,
      updateSepiaOverlay,
      updateConstellationArt,
      updateMaterials,
      updateLabels: buildLabels,
      updateLayerVisibility,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer / Touch drag (true 1:1 grab-the-sky navigation) + pinch zoom + click-to-select.
    const drag = { active: false, x: 0, y: 0, moved: false };
    const pointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag.active = true;
        drag.x = e.clientX;
        drag.y = e.clientY;
        drag.moved = false;
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        lastPinchDist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      }
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        if (lastPinchDist > 0) {
          camStateRef.current.targetFov = THREE.MathUtils.clamp(
            camStateRef.current.targetFov - (dist - lastPinchDist) * 0.16,
            20,
            115,
          );
        }
        lastPinchDist = dist;
        return;
      }
      if (!drag.active) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 3) {
        drag.moved = true;
        // Release tracking synchronously so camera NEVER fights the user for even one frame.
        if (!trackingDisengagedRef.current && propsRef.current.trackedObject) {
          trackingDisengagedRef.current = true;
          trackingSettledRef.current = false;
          // Anchor target angle directly to current view direction before applying drag delta.
          camStateRef.current.targetAz = camStateRef.current.az;
          camStateRef.current.targetAlt = camStateRef.current.alt;
          propsRef.current.onStopTracking();
        }
      }
      drag.x = e.clientX;
      drag.y = e.clientY;

      // Exact vertical-FOV degrees/pixel so dragging grabs the sky 1:1.
      const vDegPerPx = camStateRef.current.fov / Math.max(mount.clientHeight || 600, 200);
      const cosAlt = Math.max(0.22, Math.cos(camStateRef.current.targetAlt * DEG_TO_RAD));
      // Drag RIGHT (dx > 0) pulls sky rightward (camera looks LEFT -> azimuth DECREASES).
      // Drag DOWN (dy > 0) pulls upper sky downward (camera tilts UP -> altitude INCREASES).
      camStateRef.current.targetAz = (camStateRef.current.targetAz - (dx * vDegPerPx) / cosAlt + 360) % 360;
      camStateRef.current.targetAlt = THREE.MathUtils.clamp(
        camStateRef.current.targetAlt + dy * vDegPerPx,
        -88,
        88,
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = 0;
      const wasClick = drag.active && !drag.moved && pointers.size === 0;
      drag.active = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (!wasClick) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      let best: { obj: SelectedObject; score: number } | null = null;
      const liveBodies = propsRef.current.isPlaying
        ? getSolarSystemPositions(new Date(visualTimeMsRef.current))
        : propsRef.current.solarSystem;

      const checkCandidates = (
        items: { id: string; name: string; ra: number; dec: number; type: string; prio: number }[],
      ) => {
        for (const item of items) {
          raDecToEqVec(item.ra, item.dec, SKY_RADIUS, _v4).applyQuaternion(eqGroup.quaternion);
          _proj.copy(_v4).project(camera);
          if (_proj.z > 1) continue;
          const sx = (_proj.x * 0.5 + 0.5) * rect.width;
          const sy = (-_proj.y * 0.5 + 0.5) * rect.height;
          const dist = Math.hypot(cx - sx, cy - sy);
          if (dist < 28) {
            const score = dist - item.prio * 4;
            if (!best || score < best.score) {
              best = { obj: { id: item.id, name: item.name, ra: item.ra, dec: item.dec, type: item.type }, score };
            }
          }
        }
      };

      const p = propsRef.current;
      checkCandidates(
        liveBodies.map((b) => ({
          id: b.id, name: b.name, ra: b.ra, dec: b.dec,
          type: b.isSun ? "star" : b.isMoon ? "moon" : "planet", prio: 5,
        })),
      );
      checkCandidates(p.stars.filter((s) => s.name).map((s) => ({ id: s.id, name: s.name, ra: s.ra, dec: s.dec, type: "star", prio: 3 })));
      checkCandidates(p.dsos.map((d) => ({ id: d.id, name: d.name, ra: d.ra, dec: d.dec, type: d.shape, prio: 2 })));
      checkCandidates(p.constellations.map((c) => ({ id: c.id, name: c.name, ra: c.ra, dec: c.dec, type: "constellation", prio: 1 })));
      if (best) {
        p.onSelectObject((best as { obj: SelectedObject }).obj);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camStateRef.current.targetFov = THREE.MathUtils.clamp(
        camStateRef.current.targetFov + (e.deltaY > 0 ? 5.5 : -5.5),
        20,
        115,
      );
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    const sensorRef = {
      hasData: false,
      alpha: 0,
      beta: 0,
      gamma: 0,
      webkitCompassHeading: null as number | null,
    };
    const onDeviceOrientation = (ev: DeviceOrientationEvent) => {
      if (ev.alpha === null && ev.beta === null && ev.gamma === null) return;
      sensorRef.hasData = true;
      if (ev.alpha !== null) sensorRef.alpha = ev.alpha;
      if (ev.beta !== null) sensorRef.beta = ev.beta;
      if (ev.gamma !== null) sensorRef.gamma = ev.gamma;
      const webkit = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      sensorRef.webkitCompassHeading = typeof webkit === "number" ? webkit : null;
    };
    if (typeof window !== "undefined" && "DeviceOrientationEvent" in window) {
      window.addEventListener("deviceorientation", onDeviceOrientation);
    }
    const _rollQuat = new THREE.Quaternion();

    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth || 960;
      const h = mount.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(mount);

    let frameId = 0;
    let lastTime = performance.now();
    let telemetryTimer = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      const p = propsRef.current;

      // Advance continuous 60fps simulated time when playing so rotation & tracking never step/jitter.
      if (p.isPlaying) {
        visualTimeMsRef.current += dt * getSimRateMsPerSec(p.timeSpeed);
      }
      const frameTime = new Date(visualTimeMsRef.current);
      const lst = meanSiderealTime(frameTime, p.location.lon);
      setEquatorialQuaternion(lst, p.location.lat, _quat);
      eqGroup.quaternion.copy(_quat);

      const frameBodies = p.isPlaying ? getSolarSystemPositions(frameTime) : p.solarSystem;
      if (p.isPlaying) {
        updatePlanetsFromBodies(frameBodies);
        for (const body of frameBodies) {
          const entry = planetLabelMap.get(body.id);
          if (entry) {
            raDecToEqVec(body.ra, body.dec, SKY_RADIUS * 0.9, entry.worldPos);
            const info = p.retrogradeMap[body.id];
            const isRetro = info?.status === "retrograde";
            const isStat = info?.status === "stationary";
            const suffix = isRetro ? " ℞ Retro" : isStat ? " S" : info && !body.isSun && !body.isMoon ? " D" : "";
            const nextText = `${body.name}${suffix}`;
            if (entry.el && entry.text !== nextText) {
              entry.text = nextText;
              entry.el.textContent = nextText;
              entry.el.style.color = isRetro ? "#fda4af" : body.isSun ? "#fef08a" : "#fde68a";
            }
          }
        }
        // Update ASC/DSC/MC/IC angle labels in-place without rebuilding DOM nodes.
        const angs = p.angles;
        const pairs: [string, { ra: number; dec: number; lon: number }, string][] = [
          ["asc", angs.asc, "ASC"],
          ["dsc", angs.dsc, "DSC"],
          ["mc", angs.mc, "MC"],
          ["ic", angs.ic, "IC"],
        ];
        for (const [k, v, tag] of pairs) {
          const ae = angleLabelMap.get(k);
          if (!ae) continue;
          raDecToEqVec(v.ra, v.dec, SKY_RADIUS * 0.95, ae.worldPos);
          const nextText = `${tag} ${Math.round(v.lon)}°`;
          if (ae.el && ae.text !== nextText) {
            ae.text = nextText;
            ae.el.textContent = nextText;
          }
        }
      }

      const st = camStateRef.current;
      const flying = Boolean(p.flyMode);
      const vehicle: VehicleMode = p.vehicleMode ?? "airplane";

      if (flying && !flightState.active) {
        flightState.active = true;
        flightState.inSolarSpace = false;
        flightState.altKm = 0.25;
        flightState.distanceKm = 0;
        flightState.throttle = 0.58;
        flightState.speedKms = vehicle === "airplane" ? 0.24 : 1.2;
        flightState.pitchDeg = 10;
        flightState.headingDeg = st.az;
        flightState.rollDeg = 0;
        flightState.score = 0;
        flightState.beaconsCollected = 0;
        flightState.atCeiling = false;
        flightState.ceilingWarned = false;
        flightState.arrivedTargetId = null;
        flightState.achieved.clear();
        beaconsBundle.reset();
        computeSolarBodyPositions(frameBodies, visualTimeMsRef.current, solarPositions);
        if (solarPositions.earth) {
          shipPos.set(solarPositions.earth.x, solarPositions.earth.y, solarPositions.earth.z + 6.2);
        }
        audioEngine.start();
      } else if (!flying && flightState.active) {
        flightState.active = false;
        flightState.inSolarSpace = false;
        audioEngine.stop();
        craftRigs.root.visible = false;
        earthGlobe.group.visible = false;
        warpStreaks.lines.visible = false;
        beaconsBundle.group.visible = false;
        solarRig.group.visible = false;
        updateLayerVisibility();
        const markerEl = p.navMarkerRef?.current;
        if (markerEl) markerEl.style.display = "none";
        st.targetFov = 72;
      }

      if (flying) {
        computeSolarBodyPositions(frameBodies, visualTimeMsRef.current, solarPositions);
        const earthPos = solarPositions.earth ?? { x: 148, y: 0, z: 0 };

        const ctrl = p.flightControlRef?.current;
        const manualPitch =
          (keysDown.has("KeyW") || keysDown.has("ArrowUp") || ctrl?.pitchUp ? 1 : 0) -
          (keysDown.has("KeyS") || keysDown.has("ArrowDown") || ctrl?.pitchDown ? 1 : 0);
        const manualTurn =
          (keysDown.has("KeyD") || keysDown.has("ArrowRight") || ctrl?.turnRight ? 1 : 0) -
          (keysDown.has("KeyA") || keysDown.has("ArrowLeft") || ctrl?.turnLeft ? 1 : 0);
        const throttleInput =
          (keysDown.has("KeyE") || ctrl?.throttleUp ? 1 : 0) -
          (keysDown.has("KeyQ") || ctrl?.throttleDown ? 1 : 0);
        const boosting =
          keysDown.has("ShiftLeft") ||
          keysDown.has("ShiftRight") ||
          keysDown.has("Space") ||
          Boolean(ctrl?.boost);

        const activeNav = p.navTarget ?? null;
        const navSpec = activeNav ? getSolarBodySpec(activeNav.id) : undefined;
        let autopilot = Boolean(p.navAutopilot && activeNav && vehicle === "starship");

        // Disengage autopilot gently if user deliberately steers manually.
        if (autopilot && (manualPitch !== 0 || manualTurn !== 0)) {
          autopilot = false;
          p.onDisengageAutopilot?.();
        }

        // Resolve navigation target position in Solar System floating-origin space.
        let hasNavVec = false;
        let navDistUnits = 0;
        let navDistKm: number | null = null;
        let navArrived = false;
        let navEtaSec: number | null = null;

        if (activeNav) {
          if (navSpec && solarPositions[navSpec.id]) {
            const tp = solarPositions[navSpec.id]!;
            _navTargetWorld.set(tp.x, tp.y, tp.z);
            hasNavVec = true;
          } else if (activeNav.ra !== undefined && activeNav.ra !== null && activeNav.dec !== undefined && activeNav.dec !== null) {
            raDecToEqVec(activeNav.ra, activeNav.dec, 1200, _navTargetWorld).applyQuaternion(eqGroup.quaternion).add(shipPos);
            hasNavVec = true;
          }
          if (hasNavVec) {
            _navDelta.subVectors(_navTargetWorld, shipPos);
            navDistUnits = _navDelta.length();
            if (navSpec) {
              const surfaceGap = Math.max(0, navDistUnits - navSpec.visualRadius);
              navDistKm =
                navSpec.id === "moon" && !flightState.inSolarSpace
                  ? 384_400
                  : navSpec.id === "earth" && !flightState.inSolarSpace
                    ? flightState.altKm
                    : surfaceGap * SOLAR_KM_PER_UNIT;
              navArrived = navDistUnits <= navSpec.arriveRadius * 1.05 && flightState.inSolarSpace;
            } else {
              navDistKm = navDistUnits * SOLAR_KM_PER_UNIT;
            }
          }
        }

        // If Starship autopilot engages while still in atmosphere, lift straight into Solar System space.
        if (autopilot && !flightState.inSolarSpace) {
          flightState.altKm = Math.max(flightState.altKm, KARMAN_ALT_KM + 12);
          flightState.inSolarSpace = true;
        }

        // Vehicle-dependent physics & gravity escape logic.
        let warpFactor = 0;
        const gravG = computeGravityG(flightState.altKm);
        let pitchInput = manualPitch;
        let turnInput = manualTurn;

        if (vehicle === "airplane") {
          flightState.inSolarSpace = false;
          flightState.throttle = THREE.MathUtils.clamp(
            flightState.throttle + throttleInput * 0.65 * dt + (boosting ? 0.45 * dt : 0),
            0.1,
            1.0,
          );
          flightState.headingDeg = (flightState.headingDeg + turnInput * 56 * dt + 360) % 360;
          flightState.pitchDeg = THREE.MathUtils.clamp(flightState.pitchDeg + pitchInput * 44 * dt, -78, 86);
          const targetRoll = THREE.MathUtils.clamp(-turnInput * 28, -32, 32);
          flightState.rollDeg = THREE.MathUtils.lerp(flightState.rollDeg, targetRoll, 1 - Math.exp(-8 * dt));

          const maxSpd = boosting ? 1.05 : 0.62;
          const targetSpd = Math.max(0.08, flightState.throttle * maxSpd);
          flightState.speedKms = THREE.MathUtils.lerp(flightState.speedKms, targetSpd, 1 - Math.exp(-3.5 * dt));

          const sinPitch = Math.sin(flightState.pitchDeg * DEG_TO_RAD);
          const liftFactor = THREE.MathUtils.clamp(1 - Math.max(0, flightState.altKm - 12) / (AIRPLANE_CEILING_KM - 12), 0, 1);
          const climbRate = flightState.speedKms * sinPitch * (0.4 + 0.9 * liftFactor);
          flightState.altKm = Math.max(0.08, flightState.altKm + climbRate * dt * 12);

          if (flightState.altKm >= AIRPLANE_CEILING_KM - 0.15) {
            flightState.altKm = Math.min(AIRPLANE_CEILING_KM, flightState.altKm);
            flightState.atCeiling = true;
            if (flightState.pitchDeg > -4) {
              flightState.pitchDeg = Math.max(-6, flightState.pitchDeg - 26 * dt);
            }
            if (!flightState.ceilingWarned) {
              flightState.ceilingWarned = true;
              audioEngine.playChime("ceiling");
            }
          } else {
            flightState.atCeiling = false;
            if (flightState.altKm < AIRPLANE_CEILING_KM - 2.5) flightState.ceilingWarned = false;
          }
          shipPos.set(earthPos.x, earthPos.y, earthPos.z + 6.2);
          warpFactor = boosting ? 0.25 : 0;
          st.targetFov = boosting ? 82 : 74;
        } else {
          flightState.atCeiling = false;
          flightState.ceilingWarned = false;
          flightState.throttle = THREE.MathUtils.clamp(
            flightState.throttle + throttleInput * 0.65 * dt + (boosting ? 0.45 * dt : 0),
            0.08,
            1.0,
          );

          // Autopilot smoothly steers heading & pitch directly onto navTarget (twist-free).
          if (autopilot && hasNavVec && navDistUnits > 0.01) {
            _targetDir.copy(_navDelta).normalize();
            const desiredAA = vecToAltAz(_targetDir);
            let dAz = (desiredAA.az - flightState.headingDeg + 540) % 360 - 180;
            const dAlt = desiredAA.alt - flightState.pitchDeg;
            const steerEase = 1 - Math.exp(-4.5 * dt);
            flightState.headingDeg = (flightState.headingDeg + dAz * steerEase + 360) % 360;
            flightState.pitchDeg = THREE.MathUtils.clamp(flightState.pitchDeg + dAlt * steerEase, -84, 84);
            flightState.rollDeg = THREE.MathUtils.lerp(
              flightState.rollDeg,
              THREE.MathUtils.clamp(-dAz * 0.55, -26, 26),
              1 - Math.exp(-6 * dt),
            );
          } else {
            flightState.headingDeg = (flightState.headingDeg + turnInput * 60 * dt + 360) % 360;
            flightState.pitchDeg = THREE.MathUtils.clamp(flightState.pitchDeg + pitchInput * 48 * dt, -82, 84);
            const targetRoll = THREE.MathUtils.clamp(-turnInput * 28, -32, 32);
            flightState.rollDeg = THREE.MathUtils.lerp(flightState.rollDeg, targetRoll, 1 - Math.exp(-8 * dt));
          }

          if (!flightState.inSolarSpace) {
            // Atmospheric climb phase until Kármán line (100 km).
            const sinPitch = Math.sin(flightState.pitchDeg * DEG_TO_RAD);
            const targetSpd = flightState.throttle * 26 * (boosting ? 3.2 : 1.0);
            flightState.speedKms = THREE.MathUtils.lerp(flightState.speedKms, targetSpd, 1 - Math.exp(-3.2 * dt));
            const verticalDelta = flightState.speedKms * (Math.abs(sinPitch) < 0.08 ? 0.2 : sinPitch) * dt;
            flightState.altKm = Math.max(0.08, flightState.altKm + verticalDelta);
            warpFactor = boosting ? 0.55 : 0.12;
            st.targetFov = THREE.MathUtils.clamp(74 + warpFactor * 16, 72, 92);

            if (flightState.altKm >= KARMAN_ALT_KM) {
              flightState.inSolarSpace = true;
              shipPos.set(earthPos.x, earthPos.y + 4.5, earthPos.z + 11.5);
            }
          } else {
            // Explorable 3D Solar System space! Forward thrust moves shipPos physically along lookDir.
            altAzToWorldVec(flightState.pitchDeg, flightState.headingDeg, 1, _lookDir).normalize();

            let speedUnits = 0;
            if (autopilot && hasNavVec) {
              if (navArrived) {
                speedUnits = 0;
                if (flightState.arrivedTargetId !== activeNav!.id) {
                  flightState.arrivedTargetId = activeNav!.id;
                  audioEngine.playChime("milestone");
                  p.onFlightMilestone?.(`Arrived in orbit around ${activeNav!.name}!`, 0);
                }
              } else {
                const gap = navSpec ? Math.max(0, navDistUnits - navSpec.arriveRadius) : navDistUnits;
                // Smooth cruise & exponential braking on approach so you settle cleanly into orbit.
                speedUnits = THREE.MathUtils.clamp(gap * 0.65, 3.0, boosting ? 260 : 125);
              }
            } else {
              speedUnits = flightState.throttle * (boosting ? 185 : 58);
              if (flightState.arrivedTargetId && navDistUnits > (navSpec?.arriveRadius ?? 12) * 1.4) {
                flightState.arrivedTargetId = null;
              }
            }

            shipPos.addScaledVector(_lookDir, speedUnits * dt);

            // Prevent clipping inside any planet or the Sun.
            for (const spec of SOLAR_SYSTEM_BODIES) {
              const bp = solarPositions[spec.id];
              if (!bp) continue;
              const dx = shipPos.x - bp.x;
              const dy = shipPos.y - bp.y;
              const dz = shipPos.z - bp.z;
              const dist = Math.hypot(dx, dy, dz);
              const minSafe = spec.visualRadius * 1.38;
              if (dist < minSafe && dist > 1e-4) {
                const push = minSafe / dist;
                shipPos.set(bp.x + dx * push, bp.y + dy * push, bp.z + dz * push);
              }
            }

            flightState.speedKms = speedUnits * SOLAR_KM_PER_UNIT;
            const earthDistUnits = Math.hypot(
              shipPos.x - earthPos.x,
              shipPos.y - earthPos.y,
              shipPos.z - earthPos.z,
            );
            flightState.altKm = Math.max(KARMAN_ALT_KM + 1, Math.max(0, earthDistUnits - 4.5) * SOLAR_KM_PER_UNIT);

            if (hasNavVec && speedUnits > 0.5 && navDistUnits > 0) {
              const gap = navSpec ? Math.max(0, navDistUnits - navSpec.arriveRadius) : navDistUnits;
              navEtaSec = gap / speedUnits;
            }

            warpFactor = THREE.MathUtils.clamp((speedUnits / 130) + (boosting ? 0.35 : 0), 0, 1);
            st.targetFov = THREE.MathUtils.clamp(74 + warpFactor * 26, 72, 102);
          }
        }

        // Sync camera pose with craft heading, pitch, and gentle roll bank.
        st.az = flightState.headingDeg;
        st.alt = flightState.pitchDeg;
        st.targetAz = st.az;
        st.targetAlt = st.alt;
        const fovDamp = isSoftwareGl ? 1 : 1 - Math.exp(-9 * dt);
        st.fov = THREE.MathUtils.lerp(st.fov, st.targetFov, fovDamp);
        camera.fov = st.fov;
        camera.updateProjectionMatrix();

        altAzToWorldVec(st.alt, st.az, 1, _lookDir).normalize();
        _prevLookDir.copy(_lookDir);
        _right.crossVectors(_lookDir, _worldUp);
        if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0);
        else _right.normalize();
        _trueUp.crossVectors(_right, _lookDir).normalize();
        _deltaQuat.setFromAxisAngle(_lookDir, flightState.rollDeg * DEG_TO_RAD);
        _right.applyQuaternion(_deltaQuat).normalize();
        _trueUp.applyQuaternion(_deltaQuat).normalize();
        _lookMat.makeBasis(_right, _trueUp, _v4.copy(_lookDir).negate());
        camera.quaternion.setFromRotationMatrix(_lookMat);

        // Toggle between near-Earth HDR/globe & full floating-origin Solar System space!
        solarRig.group.visible = flightState.inSolarSpace;
        if (flightState.inSolarSpace) {
          solarRig.updateBodies(solarPositions, shipPos, dt);
          earthGlobe.group.visible = false;
          planetsGroup.visible = false;
          trailsGroup.visible = false;
          horizonGroup.visible = false;
          indicatorsGroup.visible = false;
        } else {
          earthGlobe.update(flightState.altKm, dt);
          planetsGroup.visible = p.layers.planets;
          trailsGroup.visible = p.layers.retrogradeTrails;
          horizonGroup.visible = p.layers.horizon;
          indicatorsGroup.visible = p.layers.indicators;
        }

        // Update 3D craft rig anchored to camera.
        craftRigs.root.visible = true;
        craftRigs.root.quaternion.copy(camera.quaternion);
        craftRigs.airplane.visible = vehicle === "airplane";
        craftRigs.starship.visible = vehicle === "starship";
        const glowAlpha = 0.35 + flightState.throttle * 0.45 + warpFactor * 0.2;
        for (const tm of craftRigs.thrusterMaterials) {
          tm.opacity = Math.min(1, glowAlpha);
        }

        warpStreaks.update(warpFactor, dt, camera.quaternion);

        // Check Solar System discovery rewards & nearest world.
        let nearestBodyName: string | null = null;
        let nearestBodyDistKm: number | null = null;
        if (flightState.inSolarSpace) {
          let bestGap = Infinity;
          for (const spec of SOLAR_SYSTEM_BODIES) {
            const bp = solarPositions[spec.id];
            if (!bp) continue;
            const d = Math.hypot(shipPos.x - bp.x, shipPos.y - bp.y, shipPos.z - bp.z);
            const gap = Math.max(0, d - spec.visualRadius);
            if (gap < bestGap) {
              bestGap = gap;
              nearestBodyName = spec.name;
              nearestBodyDistKm = gap * SOLAR_KM_PER_UNIT;
            }
            if (d <= spec.arriveRadius * 1.18 && !exploredBodies.has(spec.id)) {
              exploredBodies.add(spec.id);
              saveExploredBodies(exploredBodies);
              flightState.score += spec.points;
              audioEngine.playChime("milestone");
              p.onFlightMilestone?.(
                `Discovered ${spec.name}! +${spec.points} pts (${exploredBodies.size}/${SOLAR_SYSTEM_BODIES.length})`,
                spec.points,
              );
            }
          }
        }

        // 60fps direct-DOM Flight Navigation Waypoint Reticle (screen-space & off-screen clamped!).
        const markerEl = p.navMarkerRef?.current;
        if (markerEl) {
          if (activeNav && hasNavVec) {
            _v4.copy(_navTargetWorld).sub(shipPos);
            const w = mount.clientWidth || 960;
            const h = mount.clientHeight || 600;
            _proj.copy(_v4).project(camera);
            let nx = _proj.x;
            let ny = _proj.y;
            if (_proj.z > 1) {
              nx = -nx;
              ny = -ny;
            }
            const len = Math.hypot(nx, ny);
            if (_proj.z > 1 || Math.abs(nx) > 0.9 || Math.abs(ny) > 0.9) {
              const s = len > 1e-4 ? 0.88 / len : 0.88;
              nx *= s;
              ny *= s;
            }
            const sx = Math.max(46, Math.min(w - 92, (nx * 0.5 + 0.5) * w));
            const sy = Math.max(106, Math.min(h - 90, (-ny * 0.5 + 0.5) * h));
            markerEl.style.display = "flex";
            markerEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
            const nameNode = markerEl.querySelector("[data-nav-name]");
            const distNode = markerEl.querySelector("[data-nav-dist]");
            if (nameNode) nameNode.textContent = activeNav.name;
            if (distNode) {
              distNode.textContent = navArrived
                ? "IN ORBIT"
                : navDistKm !== null
                  ? formatNavDistanceKm(navDistKm)
                  : "—";
            }
          } else {
            markerEl.style.display = "none";
          }
        }

        // Beacon ring captures near Earth atmosphere.
        beaconsBundle.group.visible = !flightState.inSolarSpace;
        if (beaconsBundle.group.visible) {
          for (const b of beaconsBundle.beacons) {
            if (b.collected) continue;
            b.mesh.rotation.z += dt * 1.4;
            const dAz = (b.azDeg - st.az + 540) % 360 - 180;
            const dAlt = b.altDeg - st.alt;
            if (Math.hypot(dAz, dAlt) < 7.5 && flightState.altKm > 1.5) {
              b.collected = true;
              b.mesh.visible = false;
              flightState.beaconsCollected += 1;
              flightState.score += 250;
              audioEngine.playChime("beacon");
              p.onFlightMilestone?.(`Sky Beacon Captured! +250 pts (${flightState.beaconsCollected}/8)`, 250);
            }
          }
        }

        // Altitude milestones & persistent record.
        for (const m of FLIGHT_MILESTONES) {
          if (flightState.altKm >= m.altitudeKm && !flightState.achieved.has(m.id)) {
            flightState.achieved.add(m.id);
            flightState.score += m.points;
            audioEngine.playChime("milestone");
            const msg = m.vehicleHint ? `${m.label} — ${m.vehicleHint}` : `${m.label} (+${m.points} pts)`;
            p.onFlightMilestone?.(msg, m.points);
          }
        }
        if (flightState.altKm > flightState.bestAltitudeKm || flightState.score > flightState.bestScore) {
          flightState.bestAltitudeKm = Math.max(flightState.bestAltitudeKm, flightState.altKm);
          flightState.bestScore = Math.max(flightState.bestScore, flightState.score);
          saveFlightRecord({
            bestAltitudeKm: flightState.bestAltitudeKm,
            bestScore: flightState.bestScore,
          });
        }

        audioEngine.update(p.settings.flightAudioEnabled, vehicle, flightState.throttle, warpFactor);
        flightState.distanceKm += flightState.speedKms * dt;

        let nearestBeaconDistKm: number | null = null;
        if (beaconsBundle.group.visible) {
          let bestAng = Infinity;
          for (const b of beaconsBundle.beacons) {
            if (b.collected) continue;
            const dAz = (b.azDeg - st.az + 540) % 360 - 180;
            const dAlt = b.altDeg - st.alt;
            const ang = Math.hypot(dAz, dAlt);
            if (ang < bestAng) bestAng = ang;
          }
          if (bestAng < Infinity) nearestBeaconDistKm = Math.round(bestAng * 2) / 10;
        }

        if (now - flightState.lastTelemetryAt > 95) {
          flightState.lastTelemetryAt = now;
          p.onFlightTelemetry?.({
            active: true,
            vehicle,
            altitudeKm: flightState.altKm,
            speedKms: flightState.speedKms,
            throttle: flightState.throttle,
            pitchDeg: flightState.pitchDeg,
            headingDeg: flightState.headingDeg,
            rollDeg: flightState.rollDeg,
            gravityG: gravG,
            zoneName: flightState.inSolarSpace
              ? nearestBodyName && nearestBodyDistKm !== null && nearestBodyDistKm < 25_000_000
                ? `${nearestBodyName} Vicinity`
                : "Solar System"
              : getFlightZone(flightState.altKm),
            escapedGravity: flightState.altKm >= KARMAN_ALT_KM,
            atCeiling: flightState.atCeiling,
            score: flightState.score,
            bestAltitudeKm: flightState.bestAltitudeKm,
            bestScore: flightState.bestScore,
            beaconsCollected: flightState.beaconsCollected,
            totalBeacons: beaconsBundle.beacons.length,
            nearestBeaconDistKm,
            distanceTravelledKm: flightState.distanceKm,
            warpFactor,
            navTargetId: activeNav?.id ?? null,
            navTargetName: activeNav?.name ?? null,
            navDistanceKm: navDistKm,
            navEtaSec,
            navAutopilot: autopilot,
            navArrived,
            exploredCount: exploredBodies.size,
            totalBodies: SOLAR_SYSTEM_BODIES.length,
            exploredIds: Array.from(exploredBodies),
            nearestBodyName,
            nearestBodyDistKm,
          });
        }
      } else {
        const fovDamp = isSoftwareGl ? 1 : 1 - Math.exp(-12 * dt);
        st.fov = THREE.MathUtils.lerp(st.fov, st.targetFov, fovDamp);
        camera.fov = st.fov;
        camera.updateProjectionMatrix();

        // Exact lock-on vector tracking with twist-free parallel-transport camera.up (eliminates zenith/nadir wobble).
        const activeTrack = p.trackedObject && !trackingDisengagedRef.current ? p.trackedObject : null;
        if (activeTrack && activeTrack.ra !== null && activeTrack.dec !== null) {
          const liveBody = frameBodies.find((b) => b.id === activeTrack.id);
          const ra = liveBody ? liveBody.ra : activeTrack.ra;
          const dec = liveBody ? liveBody.dec : activeTrack.dec;
          raDecToEqVec(ra, dec, 1, _targetDir).applyQuaternion(eqGroup.quaternion).normalize();

          if (trackingSettledRef.current || isSoftwareGl) {
            _lookDir.copy(_targetDir);
          } else {
            const angDiff = _lookDir.angleTo(_targetDir);
            if (angDiff < 0.0025) {
              trackingSettledRef.current = true;
              _lookDir.copy(_targetDir);
            } else {
              const ease = 1 - Math.exp(-10 * dt);
              _lookDir.lerp(_targetDir, ease).normalize();
            }
          }

          _deltaQuat.setFromUnitVectors(_prevLookDir, _lookDir);
          _cameraUp.applyQuaternion(_deltaQuat).normalize();
          const polarFactor = Math.abs(_lookDir.y);
          if (polarFactor < 0.85) {
            const levelBlend = (1 - Math.exp(-4.5 * dt)) * (1 - polarFactor / 0.85);
            _cameraUp.lerp(_worldUp, levelBlend).normalize();
          }
          _right.crossVectors(_lookDir, _cameraUp);
          if (_right.lengthSq() < 1e-6) {
            _right.set(1, 0, 0);
          } else {
            _right.normalize();
          }
          _trueUp.crossVectors(_right, _lookDir).normalize();
          _cameraUp.copy(_trueUp);
          _prevLookDir.copy(_lookDir);

          _lookMat.makeBasis(_right, _trueUp, _v4.copy(_lookDir).negate());
          camera.quaternion.setFromRotationMatrix(_lookMat);

          const aa = vecToAltAz(_lookDir);
          st.alt = aa.alt;
          st.az = aa.az;
          st.targetAlt = st.alt;
          st.targetAz = st.az;
        } else {
          let sensorRollRad = 0;
          if (p.settings.trackingMode === "auto" && sensorRef.hasData && !drag.active) {
            const magDec = p.settings.useMagneticCorrection
              ? estimateMagneticDeclinationDeg(p.location.lat, p.location.lon)
              : 0;
            const rawAz =
              sensorRef.webkitCompassHeading !== null
                ? sensorRef.webkitCompassHeading
                : (360 - sensorRef.alpha) % 360;
            const signedAz = p.settings.reverseMagneticZ ? (360 - rawAz) % 360 : rawAz;
            st.targetAz =
              (signedAz + magDec + p.settings.manualCompassAdjustmentDeg + 360) % 360;
            // Standard mode points through back camera (beta 90° = horizon); pointer mode uses top edge.
            const pitchOffset = p.settings.viewingDirection === "pointer" ? 0 : -90;
            st.targetAlt = THREE.MathUtils.clamp(sensorRef.beta + pitchOffset, -88, 88);
            if (!p.settings.autoLevelHorizon) {
              sensorRollRad = THREE.MathUtils.clamp(sensorRef.gamma, -45, 45) * DEG_TO_RAD;
            }
          }

          let dAz = (st.targetAz - st.az) % 360;
          if (dAz > 180) dAz -= 360;
          if (dAz < -180) dAz += 360;

          let dampRate = 14;
          if (p.settings.trackingMode === "auto" && sensorRef.hasData && !drag.active) {
            const speedMul =
              p.settings.sensorSpeed === "fast"
                ? 1.5
                : p.settings.sensorSpeed === "slow"
                  ? 0.55
                  : 1.0;
            const baseDamp =
              p.settings.sensorDamping === "low"
                ? 18
                : p.settings.sensorDamping === "medium"
                  ? 11
                  : p.settings.sensorDamping === "high"
                    ? 6.5
                    : 4.0;
            dampRate = baseDamp * speedMul * (p.settings.disableGyro ? 0.65 : 1.0);
          }

          const damp = isSoftwareGl || drag.active ? 1 : 1 - Math.exp(-dampRate * dt);
          st.az = (st.az + dAz * damp + 360) % 360;
          st.alt = THREE.MathUtils.lerp(st.alt, st.targetAlt, damp);
          altAzToWorldVec(st.alt, st.az, 1, _lookDir).normalize();
          _prevLookDir.copy(_lookDir);
          _cameraUp.copy(_worldUp);
          _right.crossVectors(_lookDir, _worldUp).normalize();
          _trueUp.crossVectors(_right, _lookDir).normalize();
          _lookMat.makeBasis(_right, _trueUp, _v4.copy(_lookDir).negate());
          camera.quaternion.setFromRotationMatrix(_lookMat);
          if (Math.abs(sensorRollRad) > 0.001) {
            _rollQuat.setFromAxisAngle(_lookDir, sensorRollRad);
            camera.quaternion.premultiply(_rollQuat);
          }
        }
      }

      if (scene.background instanceof THREE.Color) {
        scene.background.setHex(p.settings.showSkyGradient ? 0x070a14 : 0x000000);
      }

      // Fade Earth surface HDR cleanly as you climb past the atmosphere into orbit.
      const groundPresence = p.settings.earthGroundEnabled
        ? flying
          ? 1 - THREE.MathUtils.smoothstep(flightState.altKm, 4, 48)
          : 1
        : 0;
      hdriMat.uniforms.uGroundPresence.value = groundPresence;
      starMat.uniforms.uGroundFade.value = hdriMat.uniforms.uHasGround.value > 0.5 ? groundPresence : 0;
      const groundLoaded = hdriMat.uniforms.uHasGround.value > 0.5;
      flatGroundMesh.visible = !(p.settings.earthGroundEnabled && groundLoaded && groundPresence > 0.25);

      // Sync exact per-pixel dual-HDR ray uniforms (world -> equatorial + local horizontal, zero GC).
      if (hdriMesh.visible) {
        _hdriQuat.copy(eqGroup.quaternion).invert().multiply(camera.quaternion);
        _mat.makeRotationFromQuaternion(_hdriQuat);
        hdriMat.uniforms.uViewToEq.value.setFromMatrix4(_mat);
        _mat.makeRotationFromQuaternion(camera.quaternion);
        hdriMat.uniforms.uViewToWorld.value.setFromMatrix4(_mat);
        hdriMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      }

      starMat.uniforms.uTime.value = now * 0.001;
      renderer.render(scene, camera);

      // Update GPU-composited DOM labels.
      const w = mount.clientWidth || 960;
      const h = mount.clientHeight || 600;
      for (let i = 0; i < labelEntries.length; i++) {
        const entry = labelEntries[i]!;
        const el = entry.el;
        if (!el) continue;
        _v4.copy(entry.worldPos);
        if (entry.isEquatorial) _v4.applyQuaternion(eqGroup.quaternion);
        _proj.copy(_v4).project(camera);
        if (_proj.z > 1 || _proj.x < -1.08 || _proj.x > 1.08 || _proj.y < -1.08 || _proj.y > 1.08) {
          el.style.transform = "translate3d(-9999px,-9999px,0)";
          continue;
        }
        if (
          flying &&
          flightState.inSolarSpace &&
          (entry.kind === "planet" ||
            entry.kind === "retro" ||
            entry.kind === "indicator" ||
            entry.kind === "azimuth" ||
            entry.kind === "angle")
        ) {
          el.style.transform = "translate3d(-9999px,-9999px,0)";
          continue;
        }
        if (entry.kind === "dso" && st.fov > 85) {
          el.style.transform = "translate3d(-9999px,-9999px,0)";
          continue;
        }
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        const offsetX = entry.kind === "planet" || entry.kind === "retro" ? 12 : entry.kind === "star" ? 8 : 0;
        el.style.transform = `translate3d(${(sx + offsetX).toFixed(1)}px, ${(sy - 8).toFixed(1)}px, 0)${offsetX === 0 ? " translateX(-50%)" : ""}`;
      }

      telemetryTimer += dt;
      if (telemetryTimer > 0.25) {
        telemetryTimer = 0;
        if (Number.isFinite(st.alt) && Number.isFinite(st.az) && Number.isFinite(st.fov)) {
          p.onViewTelemetry?.(st.alt, st.az, st.fov);
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      if (typeof window !== "undefined" && "DeviceOrientationEvent" in window) {
        window.removeEventListener("deviceorientation", onDeviceOrientation);
      }
      audioEngine.dispose();
      craftRigs.dispose();
      earthGlobe.dispose();
      warpStreaks.dispose();
      beaconsBundle.dispose();
      solarRig.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      envTex.dispose();
      starGeo.dispose();
      starMat.dispose();
      dsoGeo.dispose();
      dsoMat.dispose();
      dsoSpriteTex.dispose();
      sphereGeo.dispose();
      ringGeo.dispose();
      retroRingGeo.dispose();
      hdriGeo.dispose();
      hdriMat.dispose();
      const map = hdriMat.uniforms.uMap.value as THREE.Texture | null;
      if (map) map.dispose();
      const gMap = hdriMat.uniforms.uGroundMap.value as THREE.Texture | null;
      if (gMap) gMap.dispose();
      sepiaBandGeo.dispose();
      sepiaBandMat.dispose();
      if (sepiaBandTex) sepiaBandTex.dispose();
      sunGlowTex.dispose();
      saturnRingTex.dispose();
      for (const t of procTextures.values()) t.dispose();
      for (const t of nasaTextures.values()) t.dispose();
      renderer.dispose();
    };
  }, []);

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sm text-slate-300">
        WebGL context paused — switch to 2D view or reload to restore 3D rendering.
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#03050a]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" style={{ touchAction: "none" }} />
      {settings.sepiaOverlay && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 50%, rgba(186,142,76,${(settings.sepiaOpacity * 0.08).toFixed(3)}) 0%, rgba(92,62,28,${(settings.sepiaOpacity * 0.22).toFixed(3)}) 100%)`,
          }}
        />
      )}
      <div ref={labelLayerRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  );
}
