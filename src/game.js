import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COYOTE_TEX, COYOTE_GEO, COYOTE_SCALE } from './coyote_assets.js';
import { createAudio } from './audio.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STARFIGHTER_GLB } from './starfighter_asset.js';

/* =====================================================================
   GRAVITY FLIGHT — config
   ===================================================================== */
const V3 = THREE.Vector3;
const SECTOR_LEN = 900;
let SECTORS = 6, TOTAL = SECTOR_LEN * SECTORS, GATE_TOTAL = 42;
const GATES_PER = 7, CRYSTALS_PER = 12, GATE_R = 7;
const BOUND_X = 46, BOUND_Y = 28;
const SUN_DIR = new V3(0.55, 0.42, -0.72).normalize();
const BH_DIR = new V3(-0.4, 0.06, -0.91).normalize();

const L1_SECTORS = [
  { name: 'Vành đai Khí Khổng Lồ', a: 0x3a3226, b: 0x1c2433, base: 0x010103 },
  { name: 'Bên kia Hố Giun',       a: 0x2a3552, b: 0x4a3826, base: 0x010104 },
  { name: 'Hành tinh Đại Dương',   a: 0x1e3442, b: 0x2b2a36, base: 0x010204 },
  { name: 'Hành tinh Băng Giá',    a: 0x36424c, b: 0x252a3a, base: 0x020305 },
  { name: 'Chân trời Sự Kiện',     a: 0x4a3018, b: 0x2a1a10, base: 0x020101 },
  { name: 'Lõi Hố Đen Kép',        a: 0x40301a, b: 0x1a1a2a, base: 0x010101 },
];
let SECTOR_INFO = L1_SECTORS;

const SHIPS = [
  { name: 'Comet X-1',    desc: 'Cân bằng · tốc độ cao',        speed: 72, boost: 136, lat: 33, hull: 100, dmg: 1.0,
    primary: 0xff5a2c, secondary: 0xcfcac2, glow: 0x4fd8ff },
  { name: 'Nebula Wing',  desc: 'Linh hoạt · bẻ lái cực nhanh', speed: 66, boost: 122, lat: 43, hull: 90,  dmg: 1.0,
    primary: 0x21c4e8, secondary: 0x1c2645, glow: 0x8affea },
  { name: 'Titan Hauler', desc: 'Giáp dày · chịu va chạm tốt',  speed: 62, boost: 116, lat: 27, hull: 150, dmg: 0.7,
    primary: 0x8d5cf6, secondary: 0x2b2b38, glow: 0xff7ae0 },
  { name: 'Coyote',       desc: 'Cánh lưỡi liềm · cân bằng, giáp khá', speed: 70, boost: 132, lat: 36, hull: 120, dmg: 0.85,
    glow: 0x8fe6ff, model: 'coyote',
    skins: [
      { id: 'orig',    name: 'Xanh đêm', emis: 0x9fffe0, glow: 0x8fe6ff },
      { id: 'teal',    name: 'Ngọc lam', emis: 0xa0fff0, glow: 0x9afff0 },
      { id: 'amber',   name: 'Hổ phách', emis: 0xffc878, glow: 0xffc070 },
      { id: 'crimson', name: 'Đỏ thẫm',  emis: 0xff8a70, glow: 0xff7a60 },
    ] },
  { name: 'Agile Starfighter', desc: 'Tiêm kích nhanh nhẹn · cánh mở khi tăng tốc', speed: 76, boost: 142, lat: 40, hull: 90, dmg: 1.0,
    glow: 0x7fd4ff, model: 'starfighter', credit: 'Model: Agile Starfighter — Polyfork, CC BY 4.0',
    skins: [
      { name: 'Xanh lam', hue: 0,   glow: 0x7fd4ff },
      { name: 'Đỏ thẫm',  hue: 150, glow: 0xff7a5a },
      { name: 'Hổ phách', hue: 190, glow: 0xffc070 },
      { name: 'Lục bảo',  hue: -80, glow: 0x8affb0 },
    ] },
];

/* =====================================================================
   helpers
   ===================================================================== */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let PATH_PH = 0;
function pathAt(d) {
  d += PATH_PH;
  return {
    x: Math.sin(d * 0.0042) * 22 + Math.sin(d * 0.0113 + 1.3) * 9,
    y: Math.sin(d * 0.0061 + 0.7) * 11 + Math.sin(d * 0.017) * 4,
  };
}
const $ = (id) => document.getElementById(id);
function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

const NOISE = /* glsl */`
float hash(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
`;

function glowTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
/* external image assets (assets/*.jpg) — only over http(s); a page opened from file:// keeps the procedural look */
const CAN_LOAD_ASSETS = /^https?:$/.test(location.protocol);
const assetCache = {};
function loadAsset(name, cb) {
  if (!CAN_LOAD_ASSETS) return;
  if (assetCache[name]) { if (assetCache[name].ready) cb(assetCache[name].tex); else assetCache[name].cbs.push(cb); return; }
  const e = assetCache[name] = { ready: false, cbs: [cb], tex: null };
  new THREE.TextureLoader().load('assets/' + name, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; e.tex = t; e.ready = true; e.cbs.forEach((f) => f(t)); e.cbs = [];
  }, undefined, () => { e.cbs = []; });
}

/* =====================================================================
   renderer / scene
   ===================================================================== */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 4000);
scene.add(camera);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const sunLight = new THREE.DirectionalLight(0xfff0dc, 2.6);
sunLight.position.copy(SUN_DIR).multiplyScalar(100);
scene.add(sunLight);
scene.add(new THREE.HemisphereLight(0x6a86ff, 0x2a1236, 0.55));

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.5, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let quality = store('gf_quality') || 'high';

/* =====================================================================
   sky (follows camera)
   ===================================================================== */
const sky = new THREE.Group(); scene.add(sky);
const skyUniforms = {
  uA: { value: new THREE.Color(SECTOR_INFO[0].a) },
  uB: { value: new THREE.Color(SECTOR_INFO[0].b) },
  uBase: { value: new THREE.Color(SECTOR_INFO[0].base) },
  uTime: { value: 0 }, uNeb: { value: 1 }, uGrid: { value: 0 },
  uMap: { value: null }, uMapAmt: { value: 0 }, uMapGain: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uHue: { value: new THREE.Matrix3() }, uRot: { value: 0 }, uProc: { value: 0.4 },
};
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform vec3 uA,uB,uBase,uTint; uniform float uTime,uNeb,uGrid,uMapAmt,uMapGain,uRot,uProc; uniform sampler2D uMap; uniform mat3 uHue; varying vec3 vDir; ${NOISE}
  void main(){
    vec3 d = normalize(vDir);
    float n1 = fbm(d*2.2 + vec3(0.0,0.0,uTime*0.004));
    float n2 = fbm(d*4.6 + n1*1.6 + 3.1);
    float neb = smoothstep(0.38, 0.86, n1);
    vec3 col = uBase;
    col += uA * pow(neb, 1.7) * 0.7 * uNeb;
    col += uB * smoothstep(0.45, 0.92, n2) * neb * 0.6 * uNeb;
    if (uGrid > 0.0) {
      float lon = atan(d.z, d.x) * 7.6394, lat = asin(clamp(d.y,-1.0,1.0)) * 7.6394;
      float gl = max(smoothstep(0.035, 0.0, abs(fract(lon)-0.5)-0.465), smoothstep(0.035, 0.0, abs(fract(lat)-0.5)-0.465));
      col += mix(uA, uB, 0.5 + 0.5*sin(lon*0.4 + uTime*0.2)) * gl * 0.35 * uGrid;
    }
    float bandD = dot(d, normalize(vec3(0.35, 1.0, 0.15)));
    float band = exp(-bandD*bandD*14.0);
    col += vec3(0.55,0.5,0.45) * band * (0.05 + 0.12*fbm(d*9.0 + 5.0));
    col *= 0.5 + 0.5*smoothstep(0.22, 0.62, fbm(d*7.0 + 11.0));
    vec3 sp = d*340.0; vec3 id = floor(sp); float h = hash(id);
    float star = step(0.976 - band*0.02, h);
    float dist = length(fract(sp)-0.5);
    vec3 sc = mix(vec3(0.7,0.8,1.0), vec3(1.0,0.86,0.7), hash(id+3.3));
    col += star * smoothstep(0.38, 0.0, dist) * (0.4 + 1.2*hash(id+1.7)) * sc;
    if (uMapAmt > 0.001) {
      float cr = cos(uRot), sr = sin(uRot);
      vec3 dr = vec3(cr*d.x - sr*d.z, d.y, sr*d.x + cr*d.z);
      float u = atan(dr.z, dr.x) / 6.2831853 + 0.5, v = asin(clamp(dr.y, -1.0, 1.0)) / 3.14159265 + 0.5;
      float u2 = fract(u + 0.5) - 0.5;
      // pick the longitude parametrisation without a seam here, and give the sampler matching gradients
      float dux = abs(dFdx(u)) < abs(dFdx(u2)) ? dFdx(u) : dFdx(u2);
      float duy = abs(dFdy(u)) < abs(dFdy(u2)) ? dFdy(u) : dFdy(u2);
      vec2 uv = vec2(abs(dFdx(u)) + abs(dFdy(u)) <= abs(dFdx(u2)) + abs(dFdy(u2)) ? u : u2, v);
      vec3 tex = uHue * textureGrad(uMap, uv, vec2(dux, dFdx(v)), vec2(duy, dFdy(v))).rgb * uTint * uMapGain;
      col = mix(col, col * uProc + tex, uMapAmt);
    }
    gl_FragColor = vec4(col, 1.0);
  }`,
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), skyMat);
skyMesh.renderOrder = -10; skyMesh.frustumCulled = false;
sky.add(skyMesh);

const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture([[0, 'rgba(255,255,255,1)'], [0.08, 'rgba(255,245,220,1)'], [0.2, 'rgba(255,200,130,.55)'], [0.5, 'rgba(255,120,60,.12)'], [1, 'rgba(0,0,0,0)']]),
  blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
}));
sunSprite.material.color.setScalar(1.3);
sunSprite.position.copy(SUN_DIR).multiplyScalar(900);
sunSprite.scale.setScalar(180);
sky.add(sunSprite);

/* =====================================================================
   planets
   ===================================================================== */
const PLANET_VS = `varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying vec2 vUv;
void main(){ vUv = uv; vP = position; vN = normalize(mat3(modelMatrix)*normal); vec4 wp = modelMatrix*vec4(position,1.0); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`;
const PLANET_FS = `uniform vec3 uC1,uC2,uC3,uLight; uniform float uType,uSeed,uAlpha,uHasMap,uHasNight; uniform sampler2D uMap,uNight; varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying vec2 vUv; ${NOISE}
void main(){
  vec3 p = normalize(vP); vec3 col;
  if(uType < 0.5){
    float t = p.y*5.0 + fbm(p*2.6 + uSeed)*2.4;
    float b = 0.5 + 0.5*sin(t*3.0);
    col = mix(uC1, uC2, b);
    col = mix(col, uC3, smoothstep(0.58, 0.85, fbm(p*5.0 + uSeed*2.0)));
  } else {
    float h = fbm(p*3.6 + uSeed);
    col = mix(uC1, uC2, smoothstep(0.38, 0.62, h));
    col = mix(col, uC3, smoothstep(0.6, 0.72, h));
    col *= 0.75 + 0.5*fbm(p*16.0 + uSeed);
  }
  if (uHasMap > 0.5) col = texture2D(uMap, vUv).rgb;
  vec3 n = normalize(vN);
  float diff = max(dot(n, normalize(uLight)), 0.0);
  vec3 V = normalize(cameraPosition - vWP);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 c = col*(0.05 + 1.15*diff) + uC1*rim*0.35*(0.2+diff);
  if (uHasNight > 0.5) c += texture2D(uNight, vUv).rgb * (1.0 - smoothstep(0.0, 0.22, diff)) * 1.1;
  gl_FragColor = vec4(c, uAlpha);
}`;
const ATM_FS = `uniform vec3 uCol,uLight; uniform float uAlpha; varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying vec2 vUv;
void main(){ vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vWP);
  float f = pow(1.0 - max(dot(n,V),0.0), 3.5); float diff = max(dot(n, normalize(uLight)), 0.0);
  gl_FragColor = vec4(uCol * f * (0.15 + diff) * 1.6 * uAlpha, 1.0); }`;
const RING_FS = `uniform vec3 uCol; uniform float uIn,uOut,uAlpha; varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying vec2 vUv; ${NOISE}
void main(){ float r = length(vP.xy); float t = (r-uIn)/(uOut-uIn);
  float bands = 0.45 + 0.55*noise(vec3(t*38.0, 0.0, 0.0)); bands *= 0.6 + 0.4*noise(vec3(t*120.0, 3.0, 0.0));
  float a = bands * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.88, t) * 0.75 * uAlpha;
  gl_FragColor = vec4(uCol * a, a); }`;

function makePlanet({ r, c1, c2, c3, type = 0, seed = 1, atm, ring, ringCol, fade = false, map, night }) {
  const g = new THREE.Group();
  const mats = [];
  const m = new THREE.ShaderMaterial({
    uniforms: { uC1: { value: new THREE.Color(c1) }, uC2: { value: new THREE.Color(c2) }, uC3: { value: new THREE.Color(c3) },
      uLight: { value: SUN_DIR }, uType: { value: type }, uSeed: { value: seed }, uAlpha: { value: 1 },
      uMap: { value: null }, uNight: { value: null }, uHasMap: { value: 0 }, uHasNight: { value: 0 } },
    vertexShader: PLANET_VS, fragmentShader: PLANET_FS, transparent: fade,
  });
  mats.push(m);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), m));
  if (map) loadAsset(map, (t) => { m.uniforms.uMap.value = t; m.uniforms.uHasMap.value = 1; });
  if (night) loadAsset(night, (t) => { m.uniforms.uNight.value = t; m.uniforms.uHasNight.value = 1; });
  if (atm) {
    const am = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(atm) }, uLight: { value: SUN_DIR }, uAlpha: { value: 1 } },
      vertexShader: PLANET_VS, fragmentShader: ATM_FS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    mats.push(am);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.035, 48, 32), am));
  }
  if (ring) {
    const rin = r * 1.35, rout = r * 2.3;
    const rm = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(ringCol || c2) }, uIn: { value: rin }, uOut: { value: rout }, uAlpha: { value: 1 } },
      vertexShader: PLANET_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending, premultipliedAlpha: true });
    mats.push(rm);
    const rmesh = new THREE.Mesh(new THREE.RingGeometry(rin, rout, 160, 1), rm);
    rmesh.rotation.set(-1.22, 0.25, 0);
    g.add(rmesh);
  }
  g.userData.mats = mats;
  return g;
}

const BH_DISK_FS = `uniform float uIn,uOut,uTime,uGain,uSpin; uniform vec3 uC1,uC2; varying vec3 vP; varying vec3 vN; varying vec3 vWP; ${NOISE}
void main(){ float r = length(vP.xy); float t = clamp((r-uIn)/(uOut-uIn),0.0,1.0); float a = atan(vP.y, vP.x);
  float a2 = a + uSpin*uTime*0.5/(t+0.3);
  float s = fbm(vec3(cos(a2)*4.0, sin(a2)*4.0, t*9.0));
  float I = pow(1.0-t, 2.2) * (0.25 + 1.2*s) * smoothstep(0.0, 0.04, t) * (1.0 + 0.55*sin(a));
  vec3 col = mix(uC1, uC2, pow(1.0-t, 2.5));
  gl_FragColor = vec4(col * I * uGain, 1.0); }`;
const BH_HALO_FS = `uniform float uTime,uGain; varying vec2 vUv; ${NOISE}
void main(){ vec2 p = (vUv-0.5)*9.0; float rr = length(p); float a = atan(p.y, p.x);
  float ring = smoothstep(1.08, 1.22, rr) * smoothstep(2.15, 1.35, rr) * (0.18 + 0.82*pow(abs(sin(a)), 1.6));
  ring *= 0.55 + 0.7*noise(vec3(a*5.0 + uTime*0.15, rr*5.0, 1.0));
  float photon = exp(-pow((rr-1.04)/0.022, 2.0)) * 1.4;
  float haze = exp(-max(rr-1.0,0.0)*1.6) * 0.1 * step(1.0, rr);
  float I = (ring*0.9 + photon + haze) * (1.0 + 0.35*cos(a));
  vec3 col = mix(vec3(1.0,0.55,0.2), vec3(1.0,0.93,0.82), clamp(photon + ring*0.4, 0.0, 1.0));
  gl_FragColor = vec4(col * I * uGain, 1.0); }`;
const lensedHoles = [];
function makeBlackHole(r, gain = 1, outer = 4.4, tilt = 0.2) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshBasicMaterial({ color: 0x000000 })));
  const diskMat = new THREE.ShaderMaterial({
    uniforms: { uIn: { value: r * 1.55 }, uOut: { value: r * outer }, uTime: { value: 0 }, uGain: { value: 1.35 * gain }, uSpin: { value: 1 },
      uC1: { value: new THREE.Vector3(1.0, 0.5, 0.18) }, uC2: { value: new THREE.Vector3(1.0, 0.92, 0.8) } },
    vertexShader: PLANET_VS, fragmentShader: BH_DISK_FS,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const disk = new THREE.Mesh(new THREE.RingGeometry(r * 1.55, r * outer, 256, 1), diskMat);
  disk.rotation.set(-Math.PI / 2 + tilt, 0, 0.05);
  g.add(disk);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGain: { value: 1.25 * gain } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: BH_HALO_FS,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(r * 9, r * 9), haloMat);
  g.add(halo);
  g.userData = { disk: diskMat, halo, haloMat, bh: true };
  lensedHoles.push(g);
  return g;
}

function makeWormhole(r) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: PLANET_VS,
    fragmentShader: `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vWP; ${NOISE}
    void main(){ vec3 n = normalize(vN); vec3 V = normalize(vWP - cameraPosition);
      float f = 1.0 - abs(dot(n, -V));
      vec3 d = normalize(V + n * 1.8 * (1.0 - f*f));
      float ang = f*2.5 + uTime*0.08; float c = cos(ang), s = sin(ang);
      d.xy = mat2(c,-s,s,c) * d.xy;
      vec3 sp = d*260.0; vec3 id = floor(sp); float h = hash(id);
      float star = step(0.97, h) * smoothstep(0.4, 0.0, length(fract(sp)-0.5)) * (0.5 + hash(id+2.0));
      float gal = fbm(d*2.5 + 7.0);
      vec3 col = vec3(0.01,0.012,0.02) + vec3(0.35,0.28,0.18) * pow(smoothstep(0.5, 0.85, gal), 2.0) * 0.5;
      col += vec3(0.9,0.95,1.0) * star * 1.3;
      col *= smoothstep(1.0, 0.8, f);
      col += vec3(1.0,0.9,0.75) * exp(-pow((f-0.84)/0.03, 2.0)) * 1.2;
      col += vec3(0.6,0.7,0.9) * pow(f, 6.0) * 0.25;
      gl_FragColor = vec4(col, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), m);
  mesh.userData.mat = m;
  return mesh;
}

/* backdrop planets (attached to sky, one per sector) */
const L1_BACKDROPS = [
  { dir: [0.62, -0.2, -0.76], r: 230, c1: 0xc9b48a, c2: 0x8a7354, c3: 0xefe2c4, type: 0, seed: 7, atm: 0xe8d2a0, ring: true, ringCol: 0xd8c8a4 },
  null,
  { dir: [0.6, -0.15, -0.78], r: 190, c1: 0x3e6a86, c2: 0x2a4458, c3: 0xd6e0e8, type: 1, seed: 21, atm: 0x9ab8d0 },
  { dir: [0.58, -0.1, -0.8], r: 170, c1: 0xdfe6ec, c2: 0x9aa8b8, c3: 0xffffff, type: 1, seed: 31, atm: 0xe0f0ff },
  null,
  null,
];
let backdropMeshes = [];
function buildBackdrops(list) {
  backdropMeshes.forEach((m) => { if (m) { sky.remove(m); m.traverse((n) => { n.geometry?.dispose(); n.material?.dispose?.(); }); } });
  backdropMeshes = (list || []).map((b) => {
    if (!b) return null;
    const p = makePlanet({ ...b, fade: true });
    p.position.set(...b.dir).normalize().multiplyScalar(850);
    p.visible = false; p.userData.alpha = 0;
    sky.add(p);
    return p;
  });
}
function setBackdropAlpha(p, a) {
  if (!p) return;
  p.userData.alpha = a; p.visible = a > 0.01;
  p.userData.mats.forEach((m) => { m.uniforms.uAlpha.value = a; });
}

let BH_SIZES = [26, 34, 44, 56, 78, 98];
const skyHole = makeBlackHole(1, 0.9, 6.2, 0.09);
skyHole.position.copy(BH_DIR).multiplyScalar(900);
skyHole.scale.setScalar(BH_SIZES[0]);
sky.add(skyHole);
let skyHoleSize = BH_SIZES[0];

/* =====================================================================
   starfield streaks (infinite via shader wrap)
   ===================================================================== */
const STREAKS = 1800, WRAP = 1600;
const streakGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(STREAKS * 6), end = new Float32Array(STREAKS * 2), br = new Float32Array(STREAKS * 2);
  const r = mulberry32(99);
  for (let i = 0; i < STREAKS; i++) {
    let x, y;
    do { x = (r() * 2 - 1) * 280; y = (r() * 2 - 1) * 170; } while (Math.abs(x) < 8 && Math.abs(y) < 6);
    const z = -r() * WRAP; const b = 0.35 + r() * 0.65;
    pos.set([x, y, z, x, y, z], i * 6); end.set([0, 1], i * 2); br.set([b, b], i * 2);
  }
  streakGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  streakGeo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  streakGeo.setAttribute('aB', new THREE.BufferAttribute(br, 1));
}
const streakMat = new THREE.ShaderMaterial({
  uniforms: { uCamZ: { value: 0 }, uLen: { value: 1 }, uCol: { value: new THREE.Color(0xdcd6cc) } },
  vertexShader: `attribute float aEnd; attribute float aB; uniform float uCamZ, uLen; varying float vA;
    void main(){ vec3 p = position; float wz = uCamZ + 60.0 - mod(uCamZ + 60.0 - p.z, ${WRAP.toFixed(1)});
      p.z = wz + aEnd*uLen; float depth = uCamZ - wz;
      vA = aB * (1.0 - aEnd) * smoothstep(1000.0, 500.0, depth) * smoothstep(-60.0, 0.0, depth);
      gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
  fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol*vA*1.15, 1.0); }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
});
const streaks = new THREE.LineSegments(streakGeo, streakMat);
streaks.frustumCulled = false;
scene.add(streaks);

/* =====================================================================
   particles
   ===================================================================== */
class Particles {
  constructor(max) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.alpha = new Float32Array(max); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.base = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: `attribute float aA; attribute float aS; attribute vec3 color; uniform float uScale; varying vec3 vC; varying float vA;
        void main(){ vC = color; vA = aA; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = aA > 0.0 ? clamp(aS*uScale/max(-mv.z,0.1), 0.0, 220.0) : 0.0; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord-0.5; float r = dot(d,d)*4.0; if(r>1.0) discard; float f = pow(1.0-r, 1.6); gl_FragColor = vec4(vC*f*vA, 1.0); }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }
  emit(x, y, z, vx, vy, vz, color, size, life, drag = 0) {
    const i = this.i; this.i = (i + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.life[i] = life; this.maxLife[i] = life; this.base[i] = size; this.drag[i] = drag;
    this.alpha[i] = 1; this.size[i] = size;
  }
  burst(x, y, z, n, color, speed, size, life) {
    for (let k = 0; k < n; k++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.emit(x, y, z, Math.cos(th) * s * sp, Math.sin(th) * s * sp, u * sp, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), 2.2);
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = 1 - Math.min(1, this.drag[i] * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 1] *= k; this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const a = Math.max(0, this.life[i] / this.maxLife[i]);
      this.alpha[i] = a; this.size[i] = this.base[i] * (0.35 + 0.65 * a);
    }
    const at = this.geo.attributes;
    at.position.needsUpdate = at.color.needsUpdate = at.aA.needsUpdate = at.aS.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
}
const fx = new Particles(2600);
scene.add(fx.points);

/* =====================================================================
   ships (procedural models)
   ===================================================================== */
function wingShape(pts) {
  const s = new THREE.Shape();
  const all = pts.concat(pts.slice().reverse().map(([x, y]) => [-x, y]));
  s.moveTo(all[0][0], all[0][1]);
  for (let i = 1; i < all.length; i++) s.lineTo(all[i][0], all[i][1]);
  return s;
}
function flatPart(shape, depth, mat) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 1 });
  geo.rotateX(Math.PI / 2); geo.translate(0, depth / 2, 0);
  return new THREE.Mesh(geo, mat);
}
function finPart(pts, mat) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([x, y]) => s.lineTo(x, y));
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  geo.translate(0, 0, -0.06); geo.rotateY(-Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}
const LAYOUTS = [
  { L: 6.2, R: 0.82, wing: [[0, -1.2], [1.4, 0.4], [4.3, 1.7], [4.4, 2.35], [1.2, 2.1], [0, 2.4]], wy: -0.25,
    engines: [[-1.35, -0.12, 2.3], [1.35, -0.12, 2.3]], fins: [[0, 0.5, 1.0]], tips: 4.35 },
  { L: 5.2, R: 0.72, wing: [[0, -1.6], [2.2, 0.6], [5.3, 2.0], [5.1, 2.6], [2.0, 2.3], [0, 2.5]], wy: -0.18,
    engines: [[0, 0.15, 2.4], [-2.0, -0.08, 2.2], [2.0, -0.08, 2.2]], fins: [[-1.25, 0.3, 1.1], [1.25, 0.3, 1.1]], tips: 5.2 },
  { L: 6.6, R: 1.1, wing: [[0, -0.6], [1.2, -0.2], [3.3, 0.8], [3.3, 2.3], [1.2, 2.5], [0, 2.7]], wy: -0.35,
    engines: [[-1.75, 0.0, 2.7], [1.75, 0.0, 2.7]], fins: [[-1.75, 0.55, 1.3], [1.75, 0.55, 1.3]], tips: 3.3, boom: true },
];
function buildShip(cfg, li) {
  const lay = LAYOUTS[li];
  const g = new THREE.Group();
  const matP = new THREE.MeshStandardMaterial({ color: cfg.primary, metalness: 0.45, roughness: 0.32 });
  const matS = new THREE.MeshStandardMaterial({ color: cfg.secondary, metalness: 0.55, roughness: 0.38 });
  const matD = new THREE.MeshStandardMaterial({ color: 0x14161f, metalness: 0.8, roughness: 0.45 });
  const matGlass = new THREE.MeshStandardMaterial({ color: 0x0a2540, metalness: 1, roughness: 0.06, emissive: 0x0b3d6e, emissiveIntensity: 0.4 });
  const matGlow = new THREE.MeshBasicMaterial({ color: hdr(cfg.glow, 1.6), toneMapped: false });
  const { L, R } = lay;
  const prof = [[0, -L / 2], [R * 0.72, -L / 2], [R, -L / 2 + L * 0.22], [R * 0.95, 0], [R * 0.62, L * 0.28], [R * 0.2, L * 0.46], [0, L / 2]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const fusGeo = new THREE.LatheGeometry(prof, 28); fusGeo.rotateX(-Math.PI / 2);
  const fus = new THREE.Mesh(fusGeo, li === 0 ? matS : matP); g.add(fus);
  // nose stripe
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(R * 0.86, 0.07, 6, 28), li === 0 ? matP : matS);
  stripe.position.z = -L * 0.12; g.add(stripe);
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(R * 0.62, 24, 14), matGlass);
  cockpit.scale.set(0.95, 0.58, 2.2); cockpit.position.set(0, R * 0.55, -L * 0.1); g.add(cockpit);
  const wing = flatPart(wingShape(lay.wing), 0.16, li === 0 ? matP : matS); wing.position.y = lay.wy; g.add(wing);
  // accent leading edge
  const accent = flatPart(wingShape(lay.wing.map(([x, y]) => [x * 0.98, y + 0.05]).slice(0, 4).concat([[lay.wing[2][0] * 0.6, lay.wing[2][1] - 0.2], [0, 0.3]])), 0.18, li === 0 ? matS : matP);
  accent.position.y = lay.wy + 0.01; accent.scale.set(1, 1, 1); g.add(accent);
  lay.fins.forEach(([x, y, z]) => {
    const f = finPart([[-0.3, 0], [1.6, 0], [2.0, 1.35], [1.25, 1.35]], li === 0 ? matP : matS);
    f.position.set(x, y + R * 0.2, z - 0.6); g.add(f);
  });
  const engines = [], flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: hdr(cfg.glow, 0.9), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  lay.engines.forEach(([x, y, z]) => {
    const big = lay.boom ? 1.25 : 1;
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * big, 0.5 * big, (lay.boom ? 3.2 : 1.7), 18), matD);
    nac.geometry.rotateX(Math.PI / 2); nac.position.set(x, y, z - (lay.boom ? 0.9 : 0)); g.add(nac);
    const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.47 * big, 0.08, 8, 20), li === 0 ? matP : matS);
    cowl.position.set(x, y, z + 0.8); g.add(cowl);
    const noz = new THREE.Mesh(new THREE.CircleGeometry(0.36 * big, 20), matGlow);
    noz.position.set(x, y, z + 0.86); g.add(noz);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.3 * big, 2.4, 14, 1, true), flameMat);
    fl.geometry.rotateX(Math.PI / 2); fl.geometry.translate(0, 0, 1.2);
    fl.position.set(x, y, z + 0.86); g.add(fl);
    flames.push(fl); engines.push(new V3(x, y, z + 1.0));
  });
  // nav lights
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: hdr(0xff3040, 4), toneMapped: false }));
  const navG = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: hdr(0x30ff80, 4), toneMapped: false }));
  const tipZ = lay.wing[3][1] - 0.2;
  navR.position.set(-lay.tips, lay.wy, tipZ); navG.position.set(lay.tips, lay.wy, tipZ);
  g.add(navR, navG);
  g.userData = { engines, flames, glow: new THREE.Color(cfg.glow), navs: [navR, navG] };
  return g;
}
/* ---------- Coyote: real model (OBJ → quantized), 4 skins ---------- */
const texLoader = new THREE.TextureLoader();
const texCache = {};
function coyTex(key, srgb = true) {
  if (texCache[key]) return texCache[key];
  const t = texLoader.load(COYOTE_TEX[key]);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[key] = t);
}
function b64(str, Type) { const bin = atob(str); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
const COY_S = 9.6 / 797, COY_C = new V3(0, -60, 23);
function coyPoint(x, y, z) { return new V3(-x, y, -z).sub(COY_C).multiplyScalar(COY_S); }
function coyGeometry(g) {
  const q = b64(g.p, Int16Array), uq = b64(g.u, Int16Array);
  const pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i += 3) {
    const v = coyPoint(q[i] / 32767 * COYOTE_SCALE, q[i + 1] / 32767 * COYOTE_SCALE, q[i + 2] / 32767 * COYOTE_SCALE);
    pos[i] = v.x; pos[i + 1] = v.y; pos[i + 2] = v.z;
  }
  const uv = new Float32Array(uq.length); for (let i = 0; i < uq.length; i++) uv[i] = uq[i] / 4096;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(b64(g.i, g.i32 ? Uint32Array : Uint16Array), 1));
  geo.computeVertexNormals();
  return geo;
}
function buildCoyote(cfg) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: coyTex('orig'), normalMap: coyTex('normal', false), emissiveMap: coyTex('emis'),
    emissive: new THREE.Color(0x9fffe0), emissiveIntensity: 1.6, metalness: 0.45, roughness: 0.42 });
  const winMat = new THREE.MeshStandardMaterial({ map: coyTex('hcol'), normalMap: coyTex('hnorm', false), emissiveMap: coyTex('hemis'),
    emissive: new THREE.Color(0xffffff), emissiveIntensity: 1.5, metalness: 0.6, roughness: 0.3, alphaTest: 0.3, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(coyGeometry(COYOTE_GEO.Mat_2), hullMat));
  g.add(new THREE.Mesh(coyGeometry(COYOTE_GEO.Mat_1), winMat));
  const matGlow = new THREE.MeshBasicMaterial({ color: hdr(cfg.glow, 1.1), toneMapped: false });
  const flameMat = new THREE.MeshBasicMaterial({ color: hdr(cfg.glow, 0.7), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const engines = [], flames = [];
  [[0, -52, -345, 0.3], [189, -80, -399, 0.23], [-189, -80, -399, 0.23]].forEach(([x, y, z, rad]) => {
    const p = coyPoint(x, y, z);
    const noz = new THREE.Mesh(new THREE.CircleGeometry(rad, 20), matGlow); noz.position.copy(p).add(new V3(0, 0, 0.05)); g.add(noz);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.85, 2.4, 14, 1, true), flameMat);
    fl.geometry.rotateX(Math.PI / 2); fl.geometry.translate(0, 0, 1.2); fl.position.copy(p).add(new V3(0, 0, 0.05)); g.add(fl);
    flames.push(fl); engines.push(p.clone().add(new V3(0, 0, 0.2)));
  });
  g.userData = { engines, flames, glow: new THREE.Color(cfg.glow), hullMat, matGlow, flameMat, coyote: true,
    applySkin(sk) { hullMat.map = coyTex(sk.id); hullMat.emissive.set(sk.emis); hullMat.needsUpdate = true; this.glow.set(sk.glow); matGlow.color.copy(hdr(sk.glow, 1.1)); flameMat.color.copy(hdr(sk.glow, 0.7)); } };
  return g;
}
/* ---------- Agile Starfighter: GLB (CC BY 4.0, Polyfork) with hue-shift skins ---------- */
function hueMat(deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return new THREE.Matrix3().set(
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072);
}
const SF_S = 1.15;
const sfPoint = (x, y, z) => new V3(-x, y - 1.32, -z).multiplyScalar(SF_S);
function buildStarfighter(cfg) {
  const g = new THREE.Group();
  const inner = new THREE.Group(); inner.rotation.y = Math.PI; inner.scale.setScalar(SF_S); inner.position.set(0, -1.32 * SF_S, 0); g.add(inner);
  const hue = { value: new THREE.Matrix3() };
  const wings = {};
  const bin = b64(STARFIGHTER_GLB, Uint8Array).buffer;
  new GLTFLoader().parse(bin, '', (gl) => {
    gl.scene.traverse((o) => {
      if (o.isMesh) {
        const m = o.material.clone(); m.metalness = 0.25; m.roughness = 0.55;
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uHue = hue;
          sh.vertexShader = 'uniform mat3 uHue;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\n vColor.rgb = uHue * vColor.rgb;\n#endif');
        };
        o.material = m;
      }
      if (o.name && o.name.startsWith('wing-fold')) wings[o.name] = o;
    });
    inner.add(gl.scene);
  }, (e) => console.error('GLB', e));
  const matGlow = new THREE.MeshBasicMaterial({ color: hdr(cfg.glow, 1.1), toneMapped: false });
  const flameMat = new THREE.MeshBasicMaterial({ color: hdr(cfg.glow, 0.7), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const engines = [], flames = [];
  [[0.95, 0.75, -3.5], [-0.95, 0.75, -3.5]].forEach(([x, y, z]) => {
    const p = sfPoint(x, y, z);
    const noz = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), matGlow); noz.position.copy(p).add(new V3(0, 0, 0.02)); g.add(noz);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.4, 14, 1, true), flameMat);
    fl.geometry.rotateX(Math.PI / 2); fl.geometry.translate(0, 0, 1.2); fl.position.copy(p).add(new V3(0, 0, 0.02)); g.add(fl);
    flames.push(fl); engines.push(p.clone().add(new V3(0, 0, 0.2)));
  });
  let open = 0;
  g.userData = {
    engines, flames, glow: new THREE.Color(cfg.glow),
    applySkin(sk) { hue.value.copy(hueMat(sk.hue)); this.glow.set(sk.glow); matGlow.color.copy(hdr(sk.glow, 1.1)); flameMat.color.copy(hdr(sk.glow, 0.7)); },
    // S-foils open while boosting (or rolling)
    animate(dt, boosting) {
      open += ((boosting ? 1 : 0) - open) * Math.min(1, dt * 5);
      const u = open * 0.38, l = open * 0.28;
      if (wings['wing-fold-ur']) wings['wing-fold-ur'].rotation.z = -u;
      if (wings['wing-fold-ul']) wings['wing-fold-ul'].rotation.z = u;
      if (wings['wing-fold-lr']) wings['wing-fold-lr'].rotation.z = -l;
      if (wings['wing-fold-ll']) wings['wing-fold-ll'].rotation.z = l;
    },
  };
  return g;
}

/* ---------- skins (any ship with a skins list) ---------- */
let skinSel = {}; try { skinSel = JSON.parse(store('gf_skins') || '{}') || {}; } catch (e) { skinSel = {}; }
if (store('gf_skin') && skinSel[3] === undefined) skinSel[3] = parseInt(store('gf_skin'), 10) || 0;
const skinOf = (i) => clamp(skinSel[i] || 0, 0, (SHIPS[i].skins?.length || 1) - 1);
function applySkin(i = shipIdx) {
  const c = SHIPS[i]; if (!c.skins) return;
  shipModels[i].userData.applySkin(c.skins[skinOf(i)]);
}
function renderSkins() {
  const box = $('sSkins'), has = !!cfg().skins;
  box.classList.toggle('hidden', !has); $('bSkin').classList.toggle('hidden', !has);
  $('sCredit').textContent = cfg().credit || ''; $('sCredit').classList.toggle('hidden', !cfg().credit);
  if (!has) return;
  const cur = skinOf(shipIdx);
  box.innerHTML = cfg().skins.map((k, i) => `<button class="sk${i === cur ? ' on' : ''}" data-i="${i}" style="--c:#${new THREE.Color(k.glow).getHexString()}">${k.name}</button>`).join('');
}
function setSkin(i) {
  const n = cfg().skins.length; skinSel[shipIdx] = (i + n) % n; store('gf_skins', JSON.stringify(skinSel));
  applySkin(); renderSkins();
  if (state !== 'menu') toast('Skin: ' + cfg().skins[skinSel[shipIdx]].name);
}
function cycleSkin(d) { if (cfg().skins) setSkin(skinOf(shipIdx) + d); }

const shipRoot = new THREE.Group(); scene.add(shipRoot);
const shipModels = SHIPS.map((c, i) => { const m = c.model === 'coyote' ? buildCoyote(c) : c.model === 'starfighter' ? buildStarfighter(c) : buildShip(c, i); m.visible = false; shipRoot.add(m); return m; });
const shield = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 16), new THREE.MeshBasicMaterial({ color: hdr(0x5dffa8, 1.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true }));
shipRoot.add(shield);

/* =====================================================================
   course objects
   ===================================================================== */
const gates = [], crystals = [], rocks = [], bodies = [];
const gateGeo = new THREE.TorusGeometry(GATE_R, 0.2, 10, 96);
const gateInnerGeo = new THREE.TorusGeometry(GATE_R - 0.8, 0.04, 6, 96);
const GATE_COL = { idle: hdr(0x8fa3b4, 0.45), next: hdr(0xffe0b0, 1.0), pass: hdr(0xc8ffe4, 0.9), miss: hdr(0xff6a5a, 0.45), fin: hdr(0xffd8a0, 1.4) };
const crystalGeo = new THREE.OctahedronGeometry(1.05, 0); crystalGeo.scale(1, 1.55, 1);
const crystalMat = new THREE.MeshStandardMaterial({ color: 0xffd25a, emissive: 0xffb020, emissiveIntensity: 1.1, metalness: 0.3, roughness: 0.2 });
const repairMat = new THREE.MeshStandardMaterial({ color: 0x5dffa8, emissive: 0x20ff80, emissiveIntensity: 1.1, metalness: 0.3, roughness: 0.2 });
const rockGeos = [1, 2, 3, 4, 5].map((s) => {
  const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; const r = mulberry32(s * 77); const v = new V3();
  const k1 = r() * 9, k2 = r() * 9, k3 = r() * 9;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + 0.24 * Math.sin(v.x * 2.1 + k1) * Math.sin(v.y * 2.6 + k2) * Math.sin(v.z * 1.9 + k3) + 0.1 * Math.sin(v.x * 5.1 + v.y * 4.3 + k2);
    v.multiplyScalar(n); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
});
const rockMats = [0x6e6258, 0x5a524c, 0x7a5a44].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0.05, flatShading: true }));
/* =====================================================================
   LEVELS — course built from per-level configs
   ===================================================================== */
const course = new THREE.Group(); scene.add(course);
const specials = [];          // {update(t,dt), check(prevZ), reset(), zone:{z,r}}
let finishGate = null;
const SHARED = new Set([gateGeo, gateInnerGeo, crystalGeo, crystalMat, repairMat, ...rockGeos, ...rockMats]);

/* ---------- extra materials / geometry for level styles ---------- */
const iceMats = [0xb9d4e8, 0x8fb0cc, 0xd8e6f2].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.1, flatShading: true, emissive: 0x16324a, emissiveIntensity: 0.6 }));
const shardGeos = [0, 1, 2].map((k) => { const g = new THREE.OctahedronGeometry(1, 0); g.scale(0.55 + k * 0.1, 1.8 + k * 0.4, 0.55); return g; });
const shardMats = [0x4ff0e0, 0xc070ff, 0x70a0ff].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.1, flatShading: true, transparent: true, opacity: 0.85 }));
[...iceMats, ...shardGeos, ...shardMats].forEach((x) => SHARED.add(x));

const cloudTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const r = mulberry32(7);
  for (let i = 0; i < 90; i++) {
    const x = 128 + (r() - 0.5) * 150, y = 128 + (r() - 0.5) * 150, rad = 20 + r() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(255,255,255,${0.05 + r() * 0.08})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  const m = g.createRadialGradient(128, 128, 40, 128, 128, 128); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = m; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const softGlow = glowTexture([[0, 'rgba(255,255,255,1)'], [0.15, 'rgba(255,255,255,.6)'], [0.45, 'rgba(255,255,255,.12)'], [1, 'rgba(0,0,0,0)']]);

/* ---------- builders used by level configs ---------- */
const zAt = (s, at) => -(s * SECTOR_LEN + at);
function addBody(grp, o) {
  course.add(grp); grp.position.set(o.x, o.y, o.z);
  const b = { grp, slung: false, ...o }; bodies.push(b); return b;
}
function addPlanet(q) {
  const g = makePlanet(q); const z = zAt(q.s, q.at);
  const b = addBody(g, { kind: 'planet', x: q.x, y: q.y, z, r: q.r, killR: q.r, mass: q.mass ?? 62 * q.r * q.r });
  if (q.orbit) {
    const o = q.orbit; b.update = (t) => { const a = t * o.w + (o.ph || 0); b.x = o.cx + Math.cos(a) * o.rad; b.y = o.cy + Math.sin(a) * o.rad * 0.6; b.grp.position.set(b.x, b.y, b.z); };
  }
  return b;
}
function addBH(q) {
  const g = makeBlackHole(q.r, 1, 4.4, q.tilt ?? 0.2);
  return addBody(g, { kind: 'bh', x: q.x, y: q.y, z: q.z ?? zAt(q.s, q.at), r: q.r, killR: q.r * 1.5, mass: q.mass });
}
const STAR_FS = `uniform vec3 uCol; uniform float uTime, uGain, uHasMap; uniform sampler2D uMap; varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying vec2 vUv; ${NOISE}
void main(){ vec3 p = normalize(vP); vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vWP);
  float g = fbm(p*7.0 + vec3(0.0, uTime*0.06, uTime*0.04)); float spots = smoothstep(0.72, 0.8, fbm(p*3.0 + 9.0));
  float mu = max(dot(n, V), 0.0);
  vec3 base = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb * 1.5 * (0.85 + 0.3*g) : uCol * (0.75 + 0.7*g) * (1.0 - spots*0.5);
  vec3 c = base * (0.35 + 0.65*pow(mu, 0.45));
  gl_FragColor = vec4(c * uGain, 1.0); }`;
function makeStar(r, col, gain = 2.2, corona = 1, map) {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(col) }, uTime: { value: 0 }, uGain: { value: gain }, uHasMap: { value: 0 }, uMap: { value: null } }, vertexShader: PLANET_VS, fragmentShader: STAR_FS });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), mat));
  const cor = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow, color: new THREE.Color(col).multiplyScalar(1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75 * corona }));
  cor.scale.setScalar(r * 4.2); g.add(cor);
  const cor2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow, color: new THREE.Color(col), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3 * corona }));
  cor2.scale.setScalar(r * 9); g.add(cor2);
  g.userData.starMat = mat;
  if (map) loadAsset(map, (t) => { mat.uniforms.uMap.value = t; mat.uniforms.uHasMap.value = 1; });
  return g;
}
function addStar(q) {
  const g = makeStar(q.r, q.col, q.gain, q.corona, q.map);
  const b = addBody(g, { kind: 'star', x: q.x, y: q.y, z: q.z ?? zAt(q.s, q.at), r: q.r, killR: q.r * 1.03, mass: q.mass ?? 40 * q.r * q.r });
  return b;
}
function addWhiteHole(q) {
  const g = new THREE.Group(); const r = q.r;
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.MeshBasicMaterial({ color: hdr(0xe8f2ff, 2.4), toneMapped: false })));
  const diskMat = new THREE.ShaderMaterial({
    uniforms: { uIn: { value: r * 1.3 }, uOut: { value: r * 4.5 }, uTime: { value: 0 }, uGain: { value: 1.2 }, uSpin: { value: -1.6 },
      uC1: { value: new THREE.Vector3(0.45, 0.6, 1.0) }, uC2: { value: new THREE.Vector3(0.95, 0.98, 1.0) } },
    vertexShader: PLANET_VS, fragmentShader: BH_DISK_FS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const disk = new THREE.Mesh(new THREE.RingGeometry(r * 1.3, r * 4.5, 160, 1), diskMat); disk.rotation.set(-Math.PI / 2 + 0.35, 0, 0.2); g.add(disk);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow, color: new THREE.Color(0xbfd8ff).multiplyScalar(1.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  gl.scale.setScalar(r * 7); g.add(gl);
  const b = addBody(g, { kind: 'white', x: q.x, y: q.y, z: q.z ?? zAt(q.s, q.at), r, killR: r * 1.2, mass: -(q.mass ?? 60000) });
  specials.push({ update: (t) => { diskMat.uniforms.uTime.value = t; } });
  return b;
}
function addWormhole(d, R) {
  const wp = pathAt(d), w = makeWormhole(R); w.position.set(wp.x, wp.y, -d); course.add(w);
  const sp = { zone: { z: -d, r: 40 }, used: false,
    update: (t, dt) => { w.userData.mat.uniforms.uTime.value = t; w.rotation.y += dt * 0.05; },
    reset() { this.used = false; },
    check(prevZ) {
      if (this.used || !(prevZ > -d && P.z <= -d)) return; this.used = true;
      if (Math.hypot(P.x - wp.x, P.y - wp.y) < R) { score += 500; slingBoost = 40; energy = 100; warpFlash = 1; toast('Xuyên hố giun +500', 'sling'); Sfx.warp(); }
    } };
  specials.push(sp);
}
function addBinary(d, rad, r, mass) {
  const bp = pathAt(d), list = [];
  for (let k = 0; k < 2; k++) {
    const g = makeBlackHole(r);
    const b = addBody(g, { kind: 'bh', x: bp.x, y: bp.y, z: -d, r, killR: r * 1.5, mass });
    const ph = k * Math.PI;
    b.update = (t) => { const a = t * 0.55 + ph; b.x = bp.x + Math.cos(a) * rad; b.y = bp.y + Math.sin(a) * rad * 0.8; b.grp.position.set(b.x, b.y, b.z); };
    b.update(0); list.push(b);
  }
  specials.push({ zone: { z: -d, r: 70 } });
}
function addPulsar(d, ox, oy) {
  const p = pathAt(d), cx = p.x + ox, cy = p.y + oy, z = -d;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 16), new THREE.MeshBasicMaterial({ color: hdr(0xcfe8ff, 3), toneMapped: false })));
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow, color: new THREE.Color(0x9fd0ff).multiplyScalar(2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  gl.scale.setScalar(26); g.add(gl);
  const beamMat = new THREE.MeshBasicMaterial({ color: hdr(0xa8d8ff, 1.3), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const beams = new THREE.Group();
  [1, -1].forEach((sgn) => { const bg = new THREE.CylinderGeometry(0.5, 3.2, 95, 14, 1, true); bg.translate(0, 47.5, 0); const m = new THREE.Mesh(bg, beamMat); if (sgn < 0) m.rotation.z = Math.PI; beams.add(m); });
  g.add(beams);
  addBody(g, { kind: 'star', x: cx, y: cy, z, r: 2.6, killR: 4, mass: 26000 });
  let ang = 0;
  specials.push({ zone: { z, r: 30 },
    update: (t) => { ang = t * 1.25; beams.rotation.z = ang; },
    check() {
      if (Math.abs(P.z - z) > 3) return;
      const dx = P.x - cx, dy = P.y - cy, dist = Math.hypot(dx, dy); if (dist > 95 || dist < 4) return;
      const beamA = ang + Math.PI / 2; let diff = Math.abs(((Math.atan2(dy, dx) - beamA) % Math.PI + Math.PI) % Math.PI); diff = Math.min(diff, Math.PI - diff);
      if (diff < Math.atan(3.4 / dist) + 0.02) damage(30, 'Trúng tia pulsar!');
    } });
}
const T4 = []; for (let i = 0; i < 16; i++) T4.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
const T4E = []; for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) { const j = i ^ (1 << k); if (j > i) T4E.push([i, j]); }
function addTesseract(s, at, x, y, size, col) {
  const z = zAt(s, at), g = new THREE.Group(); g.position.set(x, y, z); course.add(g);
  const pos = new Float32Array(T4E.length * 6), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: hdr(col, 1.8), toneMapped: false })); lines.frustumCulled = false; g.add(lines);
  const core = new THREE.Mesh(new THREE.BoxGeometry(size * 0.9, size * 0.9, size * 0.9), new THREE.MeshBasicMaterial({ color: hdr(col, 0.35), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  g.add(core);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow, color: new THREE.Color(col), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 })); gl.scale.setScalar(size * 4); g.add(gl);
  const ph = x * 0.1, hitR = size * 1.35; let alive = true, cool = 0;
  const proj = (v, t) => {
    let [a, b, c, w] = v; const r1 = t * 0.7 + ph, r2 = t * 0.45, r3 = t * 0.33;
    [a, w] = [a * Math.cos(r1) - w * Math.sin(r1), a * Math.sin(r1) + w * Math.cos(r1)];
    [b, c] = [b * Math.cos(r2) - c * Math.sin(r2), b * Math.sin(r2) + c * Math.cos(r2)];
    [c, w] = [c * Math.cos(r3) - w * Math.sin(r3), c * Math.sin(r3) + w * Math.cos(r3)];
    const k = size * 0.75 / (2.4 - w * 0.7); return [a * k, b * k, c * k];
  };
  specials.push({ zone: { z, r: 20 },
    update: (t) => {
      let o = 0; for (const [i, j] of T4E) { const A = proj(T4[i], t), B = proj(T4[j], t); pos.set(A, o); pos.set(B, o + 3); o += 6; }
      geo.attributes.position.needsUpdate = true; core.rotation.set(t * 0.3, t * 0.5, 0);
    },
    reset() { alive = true; g.visible = true; },
    check() {
      if (!alive || Math.abs(P.z - z) > hitR + 2) return;
      if (Math.hypot(P.x - x, P.y - y, P.z - z) < hitR + 1.2) {
        if (rollT > 0 || free) { alive = false; g.visible = false; smashed++; score += 150; toast('Phá siêu khối +150', 'gold'); Sfx.smash(); fx.burst(x, y, z, 80, colTmp.set(col).multiplyScalar(2), 22, 0.9, 0.9); }
        else damage(28, 'Va chạm siêu khối!');
      }
    } });
}
function addClouds(sIdx, n, cols, opt = {}) {
  const r = mulberry32(100 + sIdx * 13 + LV * 101);
  const mats = cols.map((c) => new THREE.SpriteMaterial({ map: cloudTex, color: new THREE.Color(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: opt.opacity ?? 0.5 }));
  for (let i = 0; i < n; i++) {
    const d = sIdx * SECTOR_LEN + r() * SECTOR_LEN, p = pathAt(d);
    let x = (r() * 2 - 1) * (opt.spread ?? 160), y = (r() * 2 - 1) * (opt.spreadY ?? 90);
    if (Math.abs(x - p.x) < 24 && Math.abs(y - p.y) < 16) x += x > p.x ? 30 : -30; // keep the flight line readable
    const sp = new THREE.Sprite(mats[Math.floor(r() * mats.length)]);
    const sc = (opt.size ?? 70) * (0.5 + r()); sp.scale.set(sc * (1 + r() * 0.6), sc, 1);
    sp.material.rotation = r() * 6; sp.position.set(x, y, -d); course.add(sp);
  }
}
function addPillars(s, list) {
  const r = mulberry32(55);
  const dark = new THREE.SpriteMaterial({ map: cloudTex, color: 0x140a10, transparent: true, opacity: 0.92, depthWrite: false });
  const rim = new THREE.SpriteMaterial({ map: cloudTex, color: new THREE.Color(0xffa860).multiplyScalar(1.3), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.55, depthWrite: false });
  list.forEach(([at, x, h]) => {
    for (let k = 0; k < h; k++) {
      const y = -60 + k * 16, w = 34 - k * 2.2, z = zAt(s, at) + (r() - 0.5) * 10;
      const rr = new THREE.Sprite(rim); rr.scale.set(w * 1.25, 30, 1); rr.position.set(x + (r() - 0.5) * 3, y + 3, z - 2); course.add(rr);
      const dd = new THREE.Sprite(dark); dd.scale.set(w, 28, 1); dd.position.set(x, y, z); course.add(dd);
    }
  });
}
function addHelixRing(d, R, tube) {
  const p = pathAt(d);
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: PLANET_VS,
    fragmentShader: `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vWP; ${NOISE}
    void main(){ float a = atan(vP.y, vP.x); float rr = length(vP.xy);
      float n = fbm(vec3(cos(a)*3.0, sin(a)*3.0, rr*0.08 + uTime*0.03));
      vec3 col = mix(vec3(0.1,0.85,0.8), vec3(1.0,0.3,0.35), smoothstep(${(R - tube * 0.2).toFixed(1)}, ${(R + tube * 0.8).toFixed(1)}, rr));
      gl_FragColor = vec4(col * (0.25 + 0.9*n) * 0.9, 1.0); }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 24, 160), mat); ring.scale.z = 0.35; ring.position.set(p.x, p.y, -d); course.add(ring);
  const core = makeStar(2.2, 0xdff4ff, 2.6); core.position.set(p.x + R * 0.0, p.y + R * 0.75, -d); course.add(core);
  let used = false;
  specials.push({ zone: { z: -d, r: 20 }, update: (t) => { mat.uniforms.uTime.value = t; core.userData.starMat.uniforms.uTime.value = t; }, reset() { used = false; },
    check(prevZ) { if (!used && prevZ > -d && P.z <= -d) { used = true; score += 300; toast('Xuyên mắt Helix +300', 'sling'); Sfx.sling(); } } });
}
function addGrid(s, y, col) {
  const geo = new THREE.PlaneGeometry(420, SECTOR_LEN, 70, 140); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uCol: { value: hdr(col, 1) } }, wireframe: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime; varying float vA; void main(){ vec3 p = position; float w = sin(p.x*0.05 + uTime*1.3)*cos(p.z*0.04 - uTime*0.9);
      p.y += w * 7.0; vA = 0.25 + 0.5*(w*0.5+0.5); vA *= smoothstep(210.0, 60.0, abs(p.x)); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol*vA*0.55, 1.0); }` });
  const m = new THREE.Mesh(geo, mat); m.position.set(0, y, zAt(s, SECTOR_LEN / 2)); course.add(m);
  specials.push({ update: (t) => { mat.uniforms.uTime.value = t; } });
}
function addMonolith(s, at, x, y, h, col) {
  const g = new THREE.OctahedronGeometry(1, 0); g.scale(h * 0.28, h, h * 0.28);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.05, flatShading: true, transparent: true, opacity: 0.8 }));
  m.position.set(x, y, zAt(s, at)); m.rotation.set(0.3, x * 0.02, 0.15); course.add(m);
  specials.push({ update: (t) => { m.rotation.y += 0.002; } });
}

/* ---------- level definitions ---------- */
const LEVELS = [
  {
    name: 'Hố Đen', desc: 'Xuyên hố giun, né đĩa bồi tụ và bay giữa hai hố đen kép.', tag: '05 hố đen',
    sky: { img: 'sky_stars.jpg', gain: 0.75, proc: 0.45, rot: 0.6 },
    sectors: L1_SECTORS, backdrops: L1_BACKDROPS, skyHole: true, bhSizes: [26, 34, 44, 56, 78, 98], neb: 1, grid: 0,
    sun: [0.55, 0.42, -0.72], tenseFrom: 4, chords: 0, rocks: [12, 48, 22, 28, 30, 38], rockStyle: 'rock',
    build() {
      addPlanet({ s: 0, at: 430, x: 84, y: -8, r: 34, c1: 0xc9b48a, c2: 0x8a7354, c3: 0xefe2c4, type: 0, seed: 2, atm: 0xe8d2a0, ring: true, ringCol: 0xd8c8a4 });
      addPlanet({ s: 2, at: 430, x: 80, y: 4, r: 36, c1: 0x2f5068, c2: 0x4a7a96, c3: 0xe2eaf0, type: 1, seed: 6, atm: 0x9ac0d8 });
      addPlanet({ s: 3, at: 300, x: -76, y: -4, r: 30, c1: 0xdfe6ec, c2: 0x9aa8b8, c3: 0xffffff, type: 1, seed: 8, atm: 0xe0f0ff });
      addBH({ s: 1, at: 470, x: -58, y: 6, r: 9, mass: 52000 });
      addBH({ s: 3, at: 690, x: 60, y: -6, r: 8, mass: 46000 });
      addBH({ s: 4, at: 480, x: -72, y: -22, r: 24, mass: 150000, tilt: -0.37 });
      addBinary(5 * SECTOR_LEN + 470, 30, 8.5, 38000);
      addWormhole(862, 16);
    },
  },
  {
    name: 'Tinh Vân', desc: 'Lướt qua những đám mây khí rực rỡ nơi các ngôi sao ra đời — coi chừng tia pulsar.', tag: 'Tinh vân & pulsar',
    sectors: [
      { name: 'Cột Trụ Sáng Tạo',  a: 0x8a3a8a, b: 0xd88a40, base: 0x050208 },
      { name: 'Lò Sao Orion',      a: 0xd04a7a, b: 0x3a70d8, base: 0x060210 },
      { name: 'Tinh vân Con Cua',  a: 0x3a8ad8, b: 0xd8603a, base: 0x02040c },
      { name: 'Mắt Helix',         a: 0x2ab8a8, b: 0xd8406a, base: 0x020608 },
    ],
    sky: { img: 'sky_milkyway.jpg', gain: 0.95, proc: 0.6, rot: 2.2 },
    backdrops: [], skyHole: false, neb: 2.6, grid: 0, sun: [0.4, 0.5, -0.76], tenseFrom: 2, chords: 1,
    rocks: [10, 18, 16, 16], rockStyle: 'ice',
    build() {
      addClouds(0, 70, [0xd07040, 0x9a3a80, 0xe0a060]); addPillars(0, [[350, -78, 7], [470, 70, 9], [560, -46, 5]]);
      addClouds(1, 80, [0xe05a8a, 0x5a7ae0, 0xf0a0c0]);
      addStar({ s: 1, at: 260, x: 62, y: 10, r: 9, col: 0xbfd8ff }); addStar({ s: 1, at: 520, x: -60, y: -12, r: 12, col: 0xffe0c0 }); addStar({ s: 1, at: 760, x: 56, y: -18, r: 7, col: 0xc8e0ff });
      addClouds(2, 70, [0x4a90e0, 0xe0703a, 0x80c0ff]); addPulsar(2 * SECTOR_LEN + 450, 0, 22);
      addClouds(3, 60, [0x30c0b0, 0xe04a6a, 0x80f0e0]); addHelixRing(3 * SECTOR_LEN + 640, 58, 12);
    },
  },
  {
    name: 'Hệ Mặt Trời', desc: 'Khởi hành sát Mặt Trời rồi bay qua tám hành tinh quen thuộc tới Sao Thổ.', tag: '8 thiên thể',
    sectors: [
      { name: 'Mặt Trời',                a: 0x40220e, b: 0x2a1a10, base: 0x020101 },
      { name: 'Sao Thủy · Sao Kim',      a: 0x2a2418, b: 0x1a1a22, base: 0x010102 },
      { name: 'Trái Đất · Mặt Trăng',    a: 0x16263a, b: 0x1a1a26, base: 0x010103 },
      { name: 'Sao Hỏa',                 a: 0x2e1810, b: 0x1a1420, base: 0x020102 },
      { name: 'Vành đai Tiểu hành tinh', a: 0x22201c, b: 0x18181e, base: 0x010101 },
      { name: 'Sao Mộc · Sao Thổ',       a: 0x2e2416, b: 0x1c1c24, base: 0x010102 },
    ],
    sky: { img: 'sky_stars.jpg', gain: 0.55, proc: 0.2, rot: 0.9 },
    backdrops: [], skyHole: false, neb: 0.5, grid: 0, sun: [-0.45, 0.22, 0.86], tenseFrom: 9, chords: 2,
    rocks: [4, 12, 10, 16, 64, 18], rockStyle: 'rock',
    build() {
      addStar({ s: 0, at: 430, x: -200, y: -10, r: 130, col: 0xffb850, gain: 1.25, mass: 650000, corona: 0.35, map: 'tex_sun.jpg' });
      addPlanet({ s: 1, at: 250, x: 66, y: 6, r: 9, c1: 0x9a958e, c2: 0x5e5a55, c3: 0xc8c2b8, type: 1, seed: 31, map: 'tex_mercury.jpg' });
      addPlanet({ s: 1, at: 660, x: -74, y: -6, r: 18, c1: 0xe6c88a, c2: 0xc9a66b, c3: 0xf6e8c4, type: 0, seed: 32, atm: 0xffe0a0, map: 'tex_venus.jpg' });
      const earth = addPlanet({ s: 2, at: 430, x: 84, y: 0, r: 22, c1: 0x1d4e9e, c2: 0x3f7d3a, c3: 0xf2f6ff, type: 1, seed: 3, atm: 0x6fb0ff, map: 'tex_earth.jpg', night: 'tex_earth_night.jpg' });
      addPlanet({ s: 2, at: 430, x: 84, y: 0, r: 6, c1: 0xb8b4ae, c2: 0x77736e, c3: 0xe0ddd8, type: 1, seed: 34, mass: 4000, map: 'tex_moon.jpg', orbit: { cx: earth.x, cy: earth.y, rad: 44, w: 0.35, ph: 2.6 } });
      addPlanet({ s: 3, at: 450, x: -70, y: 8, r: 15, c1: 0xb5532c, c2: 0x7a3216, c3: 0xf0d0b0, type: 1, seed: 35, atm: 0xff9a70 });
      addPlanet({ s: 4, at: 520, x: 64, y: -10, r: 8, c1: 0x8a847c, c2: 0x55514c, c3: 0xb0aaa0, type: 1, seed: 36 });
      addPlanet({ s: 5, at: 300, x: 165, y: -10, r: 72, c1: 0xd9a066, c2: 0x9c6a44, c3: 0xf2dcc0, type: 0, seed: 37, atm: 0xffd0a0 });
      addPlanet({ s: 5, at: 700, x: -150, y: 10, r: 54, c1: 0xe0c890, c2: 0xb09060, c3: 0xf6ead0, type: 0, seed: 38, atm: 0xffe8b0, ring: true, ringCol: 0xe8d8b0 });
    },
  },
  {
    name: 'Đa Vũ Trụ', desc: 'Một vũ trụ khác: pha lê trôi nổi, biển lượng tử, siêu khối bốn chiều và lỗ trắng đẩy bạn ra xa.', tag: 'Lỗ trắng & siêu khối',
    sectors: [
      { name: 'Vũ trụ Pha Lê',        a: 0x20c8b8, b: 0xa040e0, base: 0x02040a },
      { name: 'Biển Lượng Tử',        a: 0x3060ff, b: 0x20e0a0, base: 0x010208 },
      { name: 'Khối Siêu Lập Phương', a: 0xe040a0, b: 0x4040ff, base: 0x060110 },
      { name: 'Vùng Lỗ Trắng',        a: 0xb0c0ff, b: 0x60a0ff, base: 0x060812 },
    ],
    sky: { img: 'sky_elsewhere.jpg', gain: 1.1, proc: 0.55, rot: 1.0, hue: 130, tint: 0xd8f0ff },
    backdrops: [], skyHole: false, neb: 1.8, grid: 1, sun: [0.3, 0.6, -0.74], tenseFrom: 2, chords: 3,
    rocks: [44, 14, 12, 16], rockStyle: 'crystal',
    build() {
      [[200, -110, 10, 70, 0x40f0e0], [420, 120, -20, 90, 0xc070ff], [650, -130, 30, 60, 0x70a0ff], [800, 100, 20, 50, 0x40f0e0]].forEach(([at, x, y, h, c]) => addMonolith(0, at, x, y, h, c));
      addGrid(1, -34, 0x30a0ff); addGrid(1, 38, 0x20e0a0);
      addClouds(1, 30, [0x3060ff, 0x20e0a0], { opacity: 0.35, size: 60 });
      [[180, 14, 6, 5, 0xff4fd0], [360, -16, -4, 6, 0x4fd0ff], [520, 10, 12, 5, 0xc0ff4f], [700, -8, -10, 7, 0xff4fd0], [820, 18, 0, 5, 0x4fd0ff]].forEach(([at, ox, oy, sz, c]) => {
        const p = pathAt(2 * SECTOR_LEN + at); addTesseract(2, at, p.x + ox, p.y + oy, sz, c);
      });
      addWhiteHole({ s: 3, at: 220, x: 52, y: 8, r: 7, mass: 52000 });
      addWhiteHole({ s: 3, at: 480, x: -50, y: -10, r: 8, mass: 60000 });
      addWhiteHole({ s: 3, at: 720, x: 46, y: -6, r: 6, mass: 45000 });
    },
  },
];
let skyMapTarget = 0;
let LV = clamp(parseInt(store('gf_level') || '0', 10) || 0, 0, LEVELS.length - 1);

function clearCourse() {
  for (const o of course.children.slice()) {
    course.remove(o);
    o.traverse((n) => {
      if (n.geometry && !SHARED.has(n.geometry)) n.geometry.dispose();
      const ms = n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : [];
      ms.forEach((m) => { if (!SHARED.has(m)) m.dispose(); });
    });
  }
  gates.length = crystals.length = rocks.length = bodies.length = specials.length = 0;
  lensedHoles.length = 0; lensedHoles.push(skyHole);
}

function buildCourse() {
  const L = LEVELS[LV];
  const r = mulberry32(20261217 + LV * 7919);
  // gates + crystals
  for (let s = 0; s < SECTORS; s++) {
    const start = s * SECTOR_LEN;
    for (let k = 0; k < GATES_PER; k++) {
      const d = start + (k + 1) * SECTOR_LEN / (GATES_PER + 1);
      const p = pathAt(d);
      const mat = new THREE.MeshBasicMaterial({ color: GATE_COL.idle.clone(), transparent: true, toneMapped: false });
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(gateGeo, mat));
      const inner = new THREE.Mesh(gateInnerGeo, mat); grp.add(inner);
      for (let q = 0; q < 4; q++) {
        const pyl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 0.3), mat);
        const a = q * Math.PI / 2 + Math.PI / 4; pyl.position.set(Math.cos(a) * GATE_R, Math.sin(a) * GATE_R, 0); pyl.rotation.z = a; grp.add(pyl);
      }
      grp.position.set(p.x, p.y, -d);
      course.add(grp);
      gates.push({ grp, mat, inner, x: p.x, y: p.y, z: -d, state: 0, anim: 0 });
    }
  }
  // level-specific bodies, hazards and scenery
  L.build();
  const zones = specials.filter((s) => s.zone).map((s) => s.zone);
  for (let s = 0; s < SECTORS; s++) {
    const start = s * SECTOR_LEN;
    for (let k = 0; k < CRYSTALS_PER; k++) {
      const d = start + 50 + k * (SECTOR_LEN - 90) / CRYSTALS_PER + r() * 12;
      if (s === 0 && d < 70) continue;
      if (zones.some((zn) => Math.abs(-d - zn.z) < zn.r * 0.8)) continue;
      const p = pathAt(d); const repair = k === 6;
      const m = new THREE.Mesh(crystalGeo, repair ? repairMat : crystalMat);
      const x = p.x + (r() * 2 - 1) * 4, y = p.y + (r() * 2 - 1) * 3;
      m.position.set(x, y, -d); course.add(m);
      crystals.push({ m, x, y, z: -d, repair, alive: true });
    }
  }
  // asteroids / ice / crystal shards
  const style = L.rockStyle;
  for (let s = 0; s < SECTORS; s++) {
    let made = 0, guard = 0;
    while (made < L.rocks[s] && guard++ < 3000) {
      const d = s * SECTOR_LEN + 40 + r() * (SECTOR_LEN - 40);
      if (d < 140) continue;
      const p = pathAt(d);
      const near = r() < 0.55;
      const x = near ? p.x + (r() * 2 - 1) * 13 : (r() * 2 - 1) * BOUND_X;
      const y = near ? p.y + (r() * 2 - 1) * 9 : (r() * 2 - 1) * BOUND_Y;
      const big = L.rocks[s] > 40;
      const size = big ? 1.4 + r() * 3.8 : 1.2 + r() * 3.0;
      const z = -d;
      if (gates.some((g) => Math.abs(g.z - z) < 16 && Math.hypot(g.x - x, g.y - y) < GATE_R + size + 1.5)) continue;
      if (bodies.some((b) => Math.hypot(b.x - x, b.y - y, b.z - z) < b.killR + size + 6)) continue;
      if (zones.some((zn) => Math.abs(z - zn.z) < zn.r)) continue;
      if (Math.hypot(x - p.x, y - p.y) < size + 2.5) continue;
      let m;
      if (style === 'crystal') m = new THREE.Mesh(shardGeos[Math.floor(r() * 3)], shardMats[Math.floor(r() * 3)]);
      else m = new THREE.Mesh(rockGeos[Math.floor(r() * 5)], (style === 'ice' ? iceMats : rockMats)[Math.floor(r() * 3)]);
      m.scale.set(size * (0.8 + r() * 0.4), size * (0.8 + r() * 0.4), size * (0.8 + r() * 0.4));
      m.rotation.set(r() * 6, r() * 6, r() * 6); m.position.set(x, y, z); course.add(m);
      const moving = (s >= 3 || style !== 'rock') && r() < 0.35;
      rocks.push({ m, x, y, z, bx: x, by: y, r: size, alive: true, rs: new V3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.6),
        amp: moving ? 6 + r() * 8 : 0, w: 0.4 + r() * 0.6, ph: r() * 6, ax: r() < 0.5 });
      made++;
    }
  }
  // finish gate
  const fp = pathAt(TOTAL);
  const fm = new THREE.MeshBasicMaterial({ color: GATE_COL.fin.clone(), toneMapped: false, transparent: true });
  finishGate = new THREE.Group();
  finishGate.add(new THREE.Mesh(new THREE.TorusGeometry(14, 0.35, 12, 128), fm));
  finishGate.add(new THREE.Mesh(new THREE.TorusGeometry(12.6, 0.12, 6, 96), fm));
  finishGate.position.set(fp.x, fp.y, -TOTAL);
  course.add(finishGate);
}

function loadLevel(i) {
  LV = (i + LEVELS.length) % LEVELS.length; store('gf_level', String(LV));
  const L = LEVELS[LV];
  SECTORS = L.sectors.length; TOTAL = SECTOR_LEN * SECTORS; GATE_TOTAL = SECTORS * GATES_PER;
  SECTOR_INFO = L.sectors; PATH_PH = LV * 1371; BH_SIZES = L.bhSizes || [0];
  skyHole.visible = !!L.skyHole;
  SUN_DIR.set(...L.sun).normalize(); sunLight.position.copy(SUN_DIR).multiplyScalar(100); sunSprite.position.copy(SUN_DIR).multiplyScalar(900);
  skyUniforms.uNeb.value = L.neb; skyUniforms.uGrid.value = L.grid;
  const sk = L.sky || {}; skyMapTarget = 0; skyUniforms.uMapAmt.value = 0;
  skyUniforms.uMapGain.value = sk.gain ?? 1; skyUniforms.uProc.value = sk.proc ?? 0.4; skyUniforms.uRot.value = sk.rot ?? 0;
  skyUniforms.uTint.value.set(sk.tint ?? 0xffffff); skyUniforms.uHue.value.copy(hueMat(sk.hue ?? 0));
  const want = LV;
  if (sk.img) loadAsset(sk.img, (t) => { if (LV !== want) return; t.minFilter = THREE.LinearMipmapLinearFilter; skyUniforms.uMap.value = t; skyMapTarget = 1; });
  buildBackdrops(L.backdrops);
  clearCourse(); buildCourse();
  Sfx.setChords(L.chords);
}

/* =====================================================================
   audio (synthesised, no files)
   ===================================================================== */
const Sfx = createAudio(store);

/* =====================================================================
   game state
   ===================================================================== */
let state = 'menu';         // menu | countdown | playing | paused | dying | over
const DEFAULT_SHIP = 3; // Coyote
const savedShip = parseInt(store('gf_ship') ?? '', 10);
let shipIdx = Number.isNaN(savedShip) ? DEFAULT_SHIP : clamp(savedShip, 0, SHIPS.length - 1);
const P = new V3(), Vel = new V3();
let speed = 0, energy = 100, hull = 100, score = 0, combo = 0, nextGate = 0;
let gatesPassed = 0, crystalsGot = 0, slings = 0, smashed = 0, flightTime = 0;
let invuln = 0, rollT = 0, rollCd = 0, rollDir = 1, slingBoost = 0, shake = 0, flash = 0;
let countdown = 0, lastCount = -1, curSector = 0, free = false, boosting = false, dyingT = 0, pausedFrom = null;
let skyBlend = 1, skyFrom = { a: new THREE.Color(), b: new THREE.Color(), base: new THREE.Color() }, skyTo = SECTOR_INFO[0];
let gMax = 0, gBody = null, simTime = 0, warpFlash = 0;
const bestKey = () => (LV === 0 ? 'gf_best' : 'gf_best_l' + LV);
let best = 0;
const K = { left: false, right: false, up: false, down: false, boost: false };
const touchV = { x: 0, y: 0 }; let touchBoost = false;

function cfg() { return SHIPS[shipIdx]; }

function resetCourse() {
  gates.forEach((g) => { g.state = 0; g.anim = 0; g.mat.color.copy(GATE_COL.idle); g.mat.opacity = 1; g.grp.scale.setScalar(1); g.grp.visible = true; });
  crystals.forEach((c) => { c.alive = true; c.m.visible = true; c.m.position.set(c.x, c.y, c.z); });
  rocks.forEach((k) => { k.alive = true; k.m.visible = true; });
  bodies.forEach((b) => { b.slung = false; });
  specials.forEach((sp) => sp.reset?.());
  nextGate = 0;
}

function resetRun() {
  resetCourse();
  const p0 = pathAt(0);
  P.set(p0.x, p0.y, 0); Vel.set(0, 0, 0);
  speed = 0; energy = 100; hull = cfg().hull; score = 0; combo = 0;
  gatesPassed = crystalsGot = slings = smashed = 0; flightTime = 0;
  invuln = rollT = rollCd = slingBoost = shake = flash = warpFlash = 0; dyingT = 0;
  curSector = 0; setSector(0, true);
  fx.clear();
  shipRoot.visible = true;
}

function selectShip(i, keepHull) {
  const old = cfg();
  shipIdx = (i + SHIPS.length) % SHIPS.length; store('gf_ship', String(shipIdx));
  shipModels.forEach((m, k) => { m.visible = k === shipIdx; });
  if (keepHull) hull = hull / old.hull * cfg().hull; else hull = cfg().hull;
  const c = cfg();
  $('sName').textContent = c.name; $('sDesc').textContent = c.desc;
  $('sSpd').style.setProperty('--w', (c.boost / 140 * 100) + '%');
  $('sHan').style.setProperty('--w', (c.lat / 45 * 100) + '%');
  $('sArm').style.setProperty('--w', (c.hull / c.dmg / 215 * 100) + '%');
  renderSkins();
}

function setSector(s, instant) {
  curSector = s;
  const info = SECTOR_INFO[s];
  skyFrom.a.copy(skyUniforms.uA.value); skyFrom.b.copy(skyUniforms.uB.value); skyFrom.base.copy(skyUniforms.uBase.value);
  skyTo = info; skyBlend = instant ? 1 : 0;
  if (instant) {
    skyUniforms.uA.value.set(info.a); skyUniforms.uB.value.set(info.b); skyUniforms.uBase.value.set(info.base);
    backdropMeshes.forEach((m, i) => setBackdropAlpha(m, i === s ? 1 : 0));
  }
  $('secLbl').textContent = `S${s + 1} / ${info.name}`;
}

/* =====================================================================
   UI helpers
   ===================================================================== */
function toast(text, cls = '') {
  const box = $('toasts');
  const el = document.createElement('div'); el.className = 'toast ' + cls; el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.remove(), 1500);
}
let bannerTimer = 0;
function banner(a, b) { $('bn1').textContent = a; $('bn2').textContent = b; $('banner').classList.add('on'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 2600); }
function show(id, on) { $(id).classList.toggle('hidden', !on); }
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }

function updateHUD() {
  setText('score', String(score));
  const mult = comboMult();
  const ce = $('combo'); if (mult > 1) { setText('combo', 'x' + mult); ce.classList.add('on'); } else ce.classList.remove('on');
  const dist = Math.max(0, -P.z);
  setText('distLbl', `${Math.min(TOTAL, Math.round(dist))} / ${TOTAL} km`);
  $('distBar').style.width = (Math.min(1, dist / TOTAL) * 100).toFixed(2) + '%';
  setText('spd', String(Math.round(speed)));
  $('spdBox').classList.toggle('boost', boosting);
  setText('altLbl', `↕ ${(P.y).toFixed(1)} km`);
  const hb = $('hullBar'); hb.style.width = (hull / cfg().hull * 100).toFixed(1) + '%'; hb.classList.toggle('low', hull / cfg().hull < 0.3);
  $('enBar').style.width = energy.toFixed(1) + '%';
  setText('gates', String(gatesPassed).padStart(2, '0'));
  // gravity indicator
  const ge = $('grav');
  const pct = gBody ? gMax / (cfg().lat * 3.6) : 0;
  if ((state === 'playing' || state === 'countdown') && gBody && pct > 0.12) {
    const t = new V3(gBody.x, gBody.y, gBody.z).project(camera);
    const sp = P.clone().project(camera);
    let dx = t.x - sp.x, dy = t.y - sp.y; if (t.z > 1) { dx = -dx; dy = -dy; }
    const ang = Math.atan2(-dy * innerHeight, dx * innerWidth);
    const sx = (sp.x * 0.5 + 0.5) * innerWidth, sy = (-sp.y * 0.5 + 0.5) * innerHeight;
    const rad = 120;
    ge.style.display = 'flex';
    ge.style.left = (sx + Math.cos(ang) * rad) + 'px'; ge.style.top = (sy + Math.sin(ang) * rad) + 'px';
    ge.querySelector('.ar').style.transform = `rotate(${ang}rad)`;
    ge.querySelector('span').textContent = `${KIND_LABEL[gBody.kind] || 'HẤP DẪN'} ${Math.min(100, Math.round(pct * 100))}%`;
    ge.classList.toggle('hot', pct > 0.5);
  } else ge.style.display = 'none';
  $('vignette').style.opacity = Math.min(1, flash).toFixed(2);
  $('warp').style.opacity = Math.min(1, warpFlash).toFixed(2);
}
const ROCK_MSG = { rock: 'Va chạm thiên thạch!', ice: 'Va chạm khối băng!', crystal: 'Va chạm tinh thể!' };
const KIND_LABEL = { bh: 'HỐ ĐEN', star: 'NGÔI SAO', white: 'LỖ TRẮNG ĐẨY', planet: 'HẤP DẪN' };
const KIND_HIT = { bh: [55, 'Chạm chân trời sự kiện!'], star: [45, 'Quá nhiệt!'], white: [40, 'Va chạm lỗ trắng!'], planet: [35, 'Va chạm hành tinh!'] };
function comboMult() { return combo <= 0 ? 1 : Math.min(5, 1 + Math.floor((combo - 1) / 2)); }

/* =====================================================================
   game flow
   ===================================================================== */
function startGame() {
  Sfx.init();
  resetRun();
  show('menu', false); show('end', false); show('pause', false); show('hud', true);
  show('touch', isTouch);
  state = 'countdown'; countdown = 3.2; lastCount = -1;
  banner(`Màn ${LV + 1} · ${LEVELS[LV].name}`, SECTOR_INFO[0].name);
}
function toMenu() {
  state = 'menu'; resetRun(); speed = 0;
  show('hud', false); show('end', false); show('pause', false); show('touch', false); show('menu', true);
  $('count').textContent = '';
  updateBest();
  Sfx.engine(false, 0, false);
}
function renderLevel() {
  const L = LEVELS[LV];
  $('lName').textContent = L.name; $('lNum').textContent = `Màn ${LV + 1} / ${LEVELS.length}`; $('lDesc').textContent = L.desc;
  $('tagLbl').textContent = `${String(SECTORS).padStart(2, '0')} tinh vực / ${GATE_TOTAL} cổng / ${L.tag}`;
  $('gTot').textContent = ' / ' + GATE_TOTAL;
  $('lDots').innerHTML = LEVELS.map((_, i) => `<i class="${i === LV ? 'on' : ''}"></i>`).join('');
  updateBest();
}
function changeLevel(d) { if (state !== 'menu') return; loadLevel(LV + d); renderLevel(); resetRun(); }
function updateBest() { best = parseInt(store(bestKey()) || '0', 10) || 0; $('bestLbl').innerHTML = best > 0 ? `Kỷ lục màn này: <b>★ ${best}</b>` : ''; }
function pause(on) {
  if (on && (state === 'playing' || state === 'countdown')) { pausedFrom = state; state = 'paused'; show('pause', true); Sfx.engine(false, 0, false); Sfx.gravity(0); }
  else if (!on && state === 'paused') { state = pausedFrom || 'playing'; show('pause', false); }
}
function finish(success) {
  if (success) {
    const bonus = Math.round(hull / cfg().hull * 1000);
    score += bonus; state = 'over'; Sfx.win();
    toast(`Thưởng thân tàu +${bonus}`, 'gold');
    setTimeout(() => showEnd(true), 900);
  } else {
    state = 'dying'; dyingT = 1.6; Sfx.lose();
    const c = new THREE.Color();
    fx.burst(P.x, P.y, P.z, 160, c.set(0xffa040).multiplyScalar(3), 40, 2.2, 1.2);
    fx.burst(P.x, P.y, P.z, 80, c.set(0x8affff).multiplyScalar(3), 25, 1.4, 1.0);
    shipRoot.visible = false; shake = 1.5;
  }
}
function showEnd(success) {
  state = 'over';
  $('eTitle').textContent = success ? 'Hoàn thành!' : 'Tàu bị phá huỷ';
  $('eSub').textContent = success ? `Bạn đã vượt qua màn ${LEVELS[LV].name}` : `Dừng lại ở tinh vực ${curSector + 1} · ${SECTOR_INFO[curSector].name}`;
  let stars = 0;
  if (success) { stars = 1; if (gatesPassed >= GATE_TOTAL * 0.66) stars = 2; if (gatesPassed >= GATE_TOTAL * 0.9) stars = 3; }
  $('eStars').innerHTML = [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
  $('eScore').textContent = score; $('eGates').textContent = `${gatesPassed}/${GATE_TOTAL}`; $('eCrys').textContent = crystalsGot;
  $('eSling').textContent = slings; $('eSmash').textContent = smashed;
  const s = Math.round(flightTime); $('eTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const nb = score > best && !free; show('eBest', nb);
  if (nb) { best = score; store(bestKey(), String(best)); }
  show('bNext', success && LV < LEVELS.length - 1);
  show('end', true); show('touch', false);
  Sfx.engine(false, 0, false);
}

function damage(amount, msg) {
  if (free || invuln > 0 || state !== 'playing') return;
  hull -= amount * cfg().dmg; invuln = 1.1; shake = 0.9; flash = 0.85; combo = 0;
  toast(msg, 'bad'); Sfx.hit();
  if (hull <= 0) { hull = 0; finish(false); }
}

function passGate(g) {
  g.state = 1; g.anim = 1; combo++; gatesPassed++;
  const m = comboMult(), pts = 100 * m; score += pts;
  g.mat.color.copy(GATE_COL.pass);
  toast(m > 1 ? `Cổng +${pts}  ·  x${m}` : `Cổng +${pts}`);
  Sfx.gate(m);
  const c = new THREE.Color(0xffe0b0).multiplyScalar(0.9);
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2;
    fx.emit(g.x + Math.cos(a) * GATE_R, g.y + Math.sin(a) * GATE_R, g.z, Math.cos(a) * 9, Math.sin(a) * 9, -speed * 0.9, c, 0.45, 0.45, 1.5);
  }
}
function missGate(g) {
  g.state = 2; g.mat.color.copy(GATE_COL.miss); g.mat.opacity = 0.5;
  if (combo > 1) toast('Trượt cổng · mất combo', 'bad'); else toast('Trượt cổng', 'bad');
  combo = 0; Sfx.miss();
}

/* =====================================================================
   update
   ===================================================================== */
const tmp = new V3(), tmp2 = new V3();
const colTmp = new THREE.Color();

function updateFlight(dt) {
  const c = cfg();
  const control = state === 'playing';
  let ix = 0, iy = 0;
  if (control) {
    ix = clamp((K.right ? 1 : 0) - (K.left ? 1 : 0) + touchV.x, -1, 1);
    iy = clamp((K.up ? 1 : 0) - (K.down ? 1 : 0) + touchV.y, -1, 1);
  }
  boosting = control && (K.boost || touchBoost) && energy > 0.5;
  energy = boosting ? Math.max(0, energy - 26 * dt) : Math.min(100, energy + 9 * dt);

  let target = state === 'countdown' ? c.speed * 0.3 : (boosting ? c.boost : c.speed);
  if (state === 'dying') target = speed * 0.5;
  target += slingBoost; slingBoost = Math.max(0, slingBoost - 16 * dt);
  speed += (target - speed) * Math.min(1, dt * (boosting ? 3 : 1.6));

  // gravity
  let gx = 0, gy = 0; gMax = 0; gBody = null;
  for (const b of bodies) {
    const dz = b.z - P.z; if (Math.abs(dz) > 340) continue;
    const dx = b.x - P.x, dy = b.y - P.y;
    const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
    const a = b.mass / (d2 + 80);
    const latD = Math.hypot(dx, dy) || 0.001;
    gx += a * dx / d; gy += a * dy / d;
    const la = Math.abs(a) * latD / d; if (la > gMax) { gMax = la; gBody = b; }
    // collision: keep the ship outside the body (slide around it)
    const kr = b.killR + 1.4;
    if (d < kr && state !== 'dying') {
      if (Math.abs(dz) < kr) {
        const need = Math.sqrt(kr * kr - dz * dz) + 0.2;
        const ux = -dx / latD, uy = -dy / latD;
        P.x = b.x + ux * need; P.y = b.y + uy * need;
        const vin = Vel.x * -ux + Vel.y * -uy; if (vin > 0) { Vel.x += ux * vin * 1.6; Vel.y += uy * vin * 1.6; }
      }
      const kh = KIND_HIT[b.kind] || KIND_HIT.planet; damage(kh[0], kh[1]);
    }
  }

  const k = Math.min(1, dt * 3.5);
  Vel.x += (ix * c.lat - Vel.x) * k + gx * dt;
  Vel.y += (iy * c.lat * 0.8 - Vel.y) * k + gy * dt;
  if (rollT > 0) Vel.x += rollDir * 40 * dt;

  P.x += Vel.x * dt; P.y += Vel.y * dt;
  const prevZ = P.z; P.z -= speed * dt;
  const bx = free ? 150 : BOUND_X, by = free ? 100 : BOUND_Y;
  if (P.x > bx) { P.x = bx; Vel.x = Math.min(0, Vel.x); } if (P.x < -bx) { P.x = -bx; Vel.x = Math.max(0, Vel.x); }
  if (P.y > by) { P.y = by; Vel.y = Math.min(0, Vel.y); } if (P.y < -by) { P.y = -by; Vel.y = Math.max(0, Vel.y); }

  if (state === 'dying') return;

  // gates
  while (nextGate < gates.length && P.z <= gates[nextGate].z) {
    const g = gates[nextGate];
    if (Math.hypot(P.x - g.x, P.y - g.y) < GATE_R - 0.5) passGate(g); else missGate(g);
    nextGate++;
  }
  // crystals (with a small magnet)
  for (const cr of crystals) {
    if (!cr.alive) continue;
    const dz = cr.z - P.z; if (dz > 6 || dz < -40) continue;
    const dx = cr.x - P.x, dy = cr.y - P.y, lat = Math.hypot(dx, dy);
    if (lat < 7 && dz < 0) { cr.x -= dx * Math.min(1, dt * 6); cr.y -= dy * Math.min(1, dt * 6); }
    if (Math.hypot(dx, dy, dz) < 3.6) {
      cr.alive = false; cr.m.visible = false; crystalsGot++;
      if (cr.repair) { hull = Math.min(cfg().hull, hull + 25); score += 50; toast('Sửa chữa +25 giáp', 'green'); Sfx.repair(); }
      else { score += 50; energy = Math.min(100, energy + 14); toast('Tinh thể +50', 'gold'); Sfx.crystal(); }
      fx.burst(cr.x, cr.y, cr.z, 26, colTmp.set(cr.repair ? 0x5dffa8 : 0xffd25a).multiplyScalar(1.8), 14, 0.55, 0.5);
    }
  }
  // asteroids
  for (const a of rocks) {
    if (!a.alive) continue;
    const dz = a.z - P.z; if (dz > a.r * 2 + 4 || dz < -a.r * 2 - 4) continue;
    const dist = Math.hypot(a.x - P.x, a.y - P.y, dz);
    if (dist < a.r * 0.88 + 1.3) {
      a.alive = false; a.m.visible = false;
      fx.burst(a.x, a.y, a.z, 40, colTmp.set(0xffa060).multiplyScalar(1.6), 18, 0.8, 0.7);
      fx.burst(a.x, a.y, a.z, 24, colTmp.set(0x9a8a7a), 12, 1.2, 0.9);
      if (rollT > 0 || free) { smashed++; score += 25; toast('Phá đá +25'); Sfx.smash(); }
      else damage(20 + a.r * 2, ROCK_MSG[LEVELS[LV].rockStyle] || 'Va chạm thiên thạch!');
    }
  }
  // slingshots
  for (const b of bodies) {
    if (b.slung || !(prevZ > b.z && P.z <= b.z)) continue;
    b.slung = true;
    const surf = Math.hypot(b.x - P.x, b.y - P.y) - b.killR;
    if (b.kind !== 'white' && surf > 0 && surf < (b.kind === 'bh' ? 34 : b.kind === 'star' ? Math.max(26, b.r * 0.4) : 26)) {
      const pts = b.kind === 'bh' ? 600 : b.kind === 'star' ? 400 : 300;
      slings++; score += pts; slingBoost = 48; energy = Math.min(100, energy + 35); shake = Math.max(shake, 0.35);
      toast(`Gravity slingshot +${pts}`, 'sling'); Sfx.sling();
    }
  }
  // level hazards & bonuses
  for (const sp of specials) sp.check?.(prevZ);
  // sectors / finish
  const dist = -P.z;
  const sec = Math.min(SECTORS - 1, Math.floor(dist / SECTOR_LEN));
  if (sec !== curSector) { setSector(sec, false); banner(`Tinh vực ${sec + 1}`, SECTOR_INFO[sec].name); }
  if (dist >= TOTAL) {
    if (free) { P.z = 0; resetCourse(); setSector(0, false); banner('Vòng mới', 'Bay tự do'); }
    else if (state === 'playing') finish(true);
  }
}

function updateWorld(dt) {
  simTime += dt;
  // gates anim
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    g.inner.rotation.z += dt * (i === nextGate ? 1.6 : 0.4);
    if (g.state === 0) {
      if (i === nextGate && state !== 'menu') { const pulse = 1 + Math.sin(simTime * 6) * 0.035; g.grp.scale.setScalar(pulse); g.mat.color.copy(GATE_COL.next); }
      else { g.grp.scale.setScalar(1); g.mat.color.copy(GATE_COL.idle); }
    } else if (g.state === 1 && g.anim > 0) {
      g.anim = Math.max(0, g.anim - dt * 3.2); g.grp.scale.setScalar(1 + (1 - g.anim) * 0.25); g.mat.opacity = g.anim * g.anim * 0.8;
      if (g.anim === 0) g.grp.visible = false;
    }
  }
  for (const c of crystals) if (c.alive) { c.m.rotation.y += dt * 2; c.m.position.set(c.x, c.y + Math.sin(simTime * 2 + c.z) * 0.3, c.z); }
  for (const a of rocks) {
    if (!a.alive) continue;
    a.m.rotation.x += a.rs.x * dt; a.m.rotation.y += a.rs.y * dt; a.m.rotation.z += a.rs.z * dt;
    if (a.amp) { const o = Math.sin(simTime * a.w + a.ph) * a.amp; if (a.ax) a.x = a.bx + o; else a.y = a.by + o; a.m.position.set(a.x, a.y, a.z); }
  }
  bodies.forEach((b) => { if (b.kind === 'planet') b.grp.rotation.y += dt * 0.03; b.update?.(simTime); if (b.grp.userData.starMat) b.grp.userData.starMat.uniforms.uTime.value = simTime; });
  for (const sp of specials) sp.update?.(simTime, dt);
  for (const h of lensedHoles) {
    h.userData.halo.quaternion.copy(camera.quaternion);
    h.userData.disk.uniforms.uTime.value = simTime; h.userData.haloMat.uniforms.uTime.value = simTime;
  }
  const hs = BH_SIZES[Math.min(curSector, BH_SIZES.length - 1)]; skyHoleSize += (hs - skyHoleSize) * Math.min(1, dt * 0.6);
  skyHole.scale.setScalar(skyHoleSize);
  if (finishGate) finishGate.rotation.z += dt * 0.3;

  // sky blend
  if (skyBlend < 1) {
    skyBlend = Math.min(1, skyBlend + dt * 0.5);
    const t = skyBlend * skyBlend * (3 - 2 * skyBlend);
    skyUniforms.uA.value.copy(skyFrom.a).lerp(colTmp.set(skyTo.a), t);
    skyUniforms.uB.value.copy(skyFrom.b).lerp(colTmp.set(skyTo.b), t);
    skyUniforms.uBase.value.copy(skyFrom.base).lerp(colTmp.set(skyTo.base), t);
    backdropMeshes.forEach((m, i) => {
      if (m) setBackdropAlpha(m, i === curSector ? Math.max(m.userData.alpha, t) : Math.min(m.userData.alpha, 1 - t));
    });
  }
  skyUniforms.uTime.value = simTime;
  skyUniforms.uMapAmt.value += (skyMapTarget - skyUniforms.uMapAmt.value) * Math.min(1, dt * 1.5);
}

function updateShipVisual(dt) {
  const c = cfg(), model = shipModels[shipIdx];
  shipRoot.position.copy(P);
  if (state === 'menu') {
    shipRoot.position.y += Math.sin(simTime * 1.4) * 0.35;
    shipRoot.rotation.set(Math.sin(simTime * 0.9) * 0.05, 0, Math.sin(simTime * 1.1) * 0.08);
  } else {
    let roll = -Vel.x * 0.022, pitch = Vel.y * 0.018;
    if (rollT > 0) { const p = 1 - rollT / 0.6; roll += -rollDir * Math.PI * 2 * (p * p * (3 - 2 * p)); }
    shipRoot.rotation.set(pitch, -Vel.x * 0.006, roll);
  }
  // invulnerability blink / shield
  model.visible = !(invuln > 0 && rollT <= 0 && !free && Math.floor(simTime * 18) % 2 === 0);
  shield.material.opacity = free ? 0.12 + Math.sin(simTime * 4) * 0.04 : (rollT > 0 ? 0.25 : 0);
  shield.visible = shield.material.opacity > 0.01;
  // flames + particles
  const throttle = state === 'menu' ? 0.7 : clamp(speed / c.speed, 0, 1.6);
  const fl = 0.6 + throttle * 0.5 + (boosting ? 0.9 : 0) + Math.random() * 0.15;
  model.userData.flames.forEach((f) => { f.scale.set(1, 1, fl); });
  model.userData.animate?.(dt, boosting || rollT > 0 || (state === 'menu' && Math.sin(simTime * 0.5) > 0.3));
  if (!shipRoot.visible) return;
  shipRoot.updateMatrixWorld(true);
  const n = Math.max(1, Math.round(dt * (boosting ? 300 : 220)));
  const col = colTmp.copy(model.userData.glow).multiplyScalar(boosting ? 1.2 : 0.75);
  const back = state === 'menu' ? 22 : 4 + speed * 0.03;
  for (const e of model.userData.engines) {
    tmp.copy(e).applyMatrix4(model.matrixWorld);
    tmp2.set(0, 0, 1).transformDirection(model.matrixWorld);
    for (let i = 0; i < n; i++) {
      const j = Math.random() * dt;
      fx.emit(tmp.x + tmp2.x * j * back + (Math.random() - 0.5) * 0.2, tmp.y + tmp2.y * j * back + (Math.random() - 0.5) * 0.2, tmp.z + tmp2.z * j * back + j * speed * 0.15,
        tmp2.x * back + (Math.random() - 0.5) * 2, tmp2.y * back + (Math.random() - 0.5) * 2, tmp2.z * back - speed * 0.85,
        col, boosting ? 0.42 : 0.3, boosting ? 0.36 : 0.28, 0);
    }
  }
}

function updateCamera(dt) {
  if (state === 'menu') {
    const a = simTime * 0.16;
    const cx = P.x + Math.sin(a) * 19, cz = P.z + Math.cos(a) * 19, cy = P.y + 3 + Math.sin(simTime * 0.3);
    camera.position.set(cx, cy, cz);
    const right = new V3(Math.cos(a), 0, -Math.sin(a));
    const offset = camera.aspect > 1.1 ? -6.5 : 0;
    camera.lookAt(P.x + right.x * offset, P.y + (camera.aspect > 1.1 ? 0 : -4), P.z + right.z * offset);
    camera.fov = 52; camera.updateProjectionMatrix();
    return;
  }
  const back = 13 + (camera.aspect < 1 ? 10 : 0) + Math.max(0, speed - 70) * 0.035;
  const tx = P.x * 0.82, ty = P.y * 0.82 + 3.4;
  const kk = 1 - Math.exp(-dt * 5);
  camera.position.x += (tx - camera.position.x) * kk;
  camera.position.y += (ty - camera.position.y) * kk;
  camera.position.z = P.z + back;
  camera.lookAt(P.x * 0.92, P.y * 0.92 + 1.2, P.z - 22);
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake * 0.8; camera.position.y += (Math.random() - 0.5) * shake * 0.8;
    shake = Math.max(0, shake - dt * 2);
  }
  const fov = 66 + clamp(speed - 60, 0, 120) * 0.16;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
}

function tick(dt) {
  dt = Math.min(dt, 0.05);
  if (state === 'paused') { composer.render(); return; }

  if (state === 'countdown') {
    countdown -= dt;
    const n = Math.ceil(countdown - 0.2);
    if (n !== lastCount) {
      lastCount = n;
      if (n > 0 && n <= 3) { $('count').textContent = n; Sfx.count(false); }
      else if (n <= 0) { $('count').textContent = ''; state = 'playing'; toast('Cất cánh!', 'gold'); Sfx.count(true); }
    }
  }
  if (state === 'playing' || state === 'countdown' || state === 'dying' || state === 'over') {
    if (state === 'playing') flightTime += dt;
    invuln = Math.max(0, invuln - dt); rollT = Math.max(0, rollT - dt); rollCd = Math.max(0, rollCd - dt);
    flash = Math.max(0, flash - dt * 1.8); warpFlash = Math.max(0, warpFlash - dt * 0.9);
    updateFlight(dt);
    if (state === 'dying') { dyingT -= dt; if (dyingT <= 0) showEnd(false); }
  }
  updateWorld(dt);
  updateShipVisual(dt);
  updateCamera(dt);
  fx.update(dt);

  sky.position.copy(camera.position);
  streakMat.uniforms.uCamZ.value = camera.position.z;
  streakMat.uniforms.uLen.value = state === 'menu' ? 0.6 : speed * (boosting ? 0.14 : 0.07);
  Sfx.engine(state === 'playing' || state === 'countdown', speed, boosting);
  Sfx.gravity(state === 'playing' && gBody ? gMax / (cfg().lat * 3.6) : 0);
  Sfx.musicMode(state === 'menu' ? 'menu' : (curSector >= LEVELS[LV].tenseFrom && state !== 'over') ? 'tense' : 'play');
  if (state !== 'menu') updateHUD();
  if (!skipRender) composer.render();
}

/* =====================================================================
   input
   ===================================================================== */
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ShiftLeft: 'boost', ShiftRight: 'boost' };
function doRoll() {
  if (state !== 'playing' || rollCd > 0) return;
  rollT = 0.6; rollCd = 1.1; rollDir = (K.right || touchV.x > 0.3) ? 1 : (K.left || touchV.x < -0.3) ? -1 : (Math.random() < 0.5 ? 1 : -1);
  Sfx.roll();
}
function toggleFree() {
  if (state === 'menu') return;
  free = !free; show('freeBadge', free); $('bFree').classList.toggle('on', free);
  toast(free ? 'Bay tự do · bất tử' : 'Trở lại chế độ đua', free ? 'green' : '');
}
function cycleShip(d) {
  selectShip(shipIdx + d, state !== 'menu');
  if (state !== 'menu') toast(cfg().name);
}
function toggleQuality() {
  quality = quality === 'high' ? 'low' : 'high'; store('gf_quality', quality); resize();
  toast(quality === 'high' ? 'Đồ hoạ: Cao' : 'Đồ hoạ: Thấp (mượt hơn)');
}
function toggleSound() { Sfx.init(); Sfx.setMuted(!Sfx.muted); $('bSound').classList.toggle('off', Sfx.muted); $('bMusic').classList.toggle('off', !Sfx.musicOn); }
function toggleMusic() { Sfx.init(); Sfx.setMusic(!Sfx.musicOn); $('bMusic').classList.toggle('off', !Sfx.musicOn); toast(Sfx.musicOn ? 'Nhạc nền: bật' : 'Nhạc nền: tắt'); }

addEventListener('keydown', (e) => {
  const k = KEYMAP[e.code];
  if (k) { K[k] = true; e.preventDefault(); }
  if (e.repeat) return;
  switch (e.code) {
    case 'Space': e.preventDefault(); doRoll(); break;
    case 'KeyV': cycleShip(1); break;
    case 'KeyB': cycleSkin(1); break;
    case 'BracketLeft': changeLevel(-1); break;
    case 'BracketRight': changeLevel(1); break;
    case 'KeyF': toggleFree(); break;
    case 'KeyP': case 'Escape': if (state === 'paused') pause(false); else pause(true); break;
    case 'KeyR': if (state !== 'menu') startGame(); break;
    case 'KeyM': toggleSound(); break;
    case 'KeyN': toggleMusic(); break;
    case 'KeyQ': toggleQuality(); break;
    case 'Enter': if (state === 'menu' || state === 'over') startGame(); else if (state === 'paused') pause(false); break;
  }
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) K[k] = false; });
addEventListener('blur', () => { Object.keys(K).forEach((k) => { K[k] = false; }); pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

$('bPlay').onclick = startGame; $('bAgain').onclick = startGame; $('bRestart2').onclick = startGame;
$('bRestart').onclick = () => { if (state !== 'menu') startGame(); };
$('bPause').onclick = () => pause(state !== 'paused'); $('bResume').onclick = () => pause(false);
$('bMenu').onclick = toMenu; $('bMenu2').onclick = toMenu;
$('lPrev').onclick = () => changeLevel(-1); $('lNext').onclick = () => changeLevel(1);
$('bNext').onclick = () => { state = 'menu'; loadLevel(LV + 1); renderLevel(); startGame(); };
$('sPrev').onclick = () => cycleShip(-1); $('sNext').onclick = () => cycleShip(1);
$('bFree').onclick = toggleFree; $('bShip').onclick = () => cycleShip(1); $('bSkin').onclick = () => cycleSkin(1);
$('sSkins').addEventListener('click', (e) => { const b = e.target.closest('.sk'); if (b) setSkin(+b.dataset.i); });
$('bSound').onclick = toggleSound; $('bQual').onclick = toggleQuality; $('bMusic').onclick = toggleMusic;
// browsers only allow audio after a user gesture: start the score on the first click / key
const unlockAudio = () => { Sfx.init(); removeEventListener('pointerdown', unlockAudio, true); removeEventListener('keydown', unlockAudio, true); };
addEventListener('pointerdown', unlockAudio, true); addEventListener('keydown', unlockAudio, true);
document.querySelectorAll('button').forEach((b) => b.addEventListener('mouseup', () => b.blur()));

// touch joystick
(() => {
  const joy = $('joy'), knob = joy.querySelector('i'); let id = null, cx = 0, cy = 0;
  joy.addEventListener('pointerdown', (e) => { id = e.pointerId; const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; joy.setPointerCapture(id); move(e); });
  const move = (e) => { if (e.pointerId !== id) return; let dx = (e.clientX - cx) / 55, dy = (e.clientY - cy) / 55; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } touchV.x = dx; touchV.y = -dy; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; };
  const end = (e) => { if (e.pointerId !== id) return; id = null; touchV.x = touchV.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointermove', move); joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  const tb = $('tBoost');
  tb.addEventListener('pointerdown', () => { touchBoost = true; }); tb.addEventListener('pointerup', () => { touchBoost = false; }); tb.addEventListener('pointerleave', () => { touchBoost = false; });
  $('tRoll').addEventListener('pointerdown', doRoll);
})();

/* =====================================================================
   resize + loop
   ===================================================================== */
function resize() {
  const w = innerWidth, h = innerHeight;
  const pr = quality === 'high' ? Math.min(devicePixelRatio, 1.75) : Math.min(devicePixelRatio, 1) * 0.75;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  bloom.enabled = quality === 'high';
  camera.aspect = w / h; camera.updateProjectionMatrix();
  fx.mat.uniforms.uScale.value = h * pr / (2 * Math.tan(THREE.MathUtils.degToRad(35)));
  $('bQual').classList.toggle('off', quality !== 'high');
}
addEventListener('resize', resize);

let running = true, last = performance.now(), skipRender = false;
function loop(now) {
  if (!running) return;
  requestAnimationFrame(loop);
  const dt = (now - last) / 1000; last = now;
  tick(dt);
}

resize();
SHIPS.forEach((c, i) => applySkin(i));
selectShip(shipIdx, false);
loadLevel(LV);
renderLevel();
resetRun();
updateBest();
$('bSound').classList.toggle('off', Sfx.muted);
renderer.compile(scene, camera);
requestAnimationFrame((t) => { last = t; loop(t); });
setTimeout(() => { const l = $('loading'); l.style.opacity = '0'; setTimeout(() => l.remove(), 650); }, 250);

// test hooks
window.GF = { scene, sky, THREE, Sfx, render: () => composer.render(),
  get state() { return state; },
  stop() { running = false; },
  step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) tick(dt); },
  start: startGame,
  keys: K,
  info: () => ({ state, score, dist: -P.z, hull, gatesPassed, speed, sector: curSector, slings, crystalsGot }),
  warp(d) { P.z = -d; nextGate = gates.findIndex((g) => g.z < P.z); if (nextGate < 0) nextGate = gates.length; },
  setPos(x, y) { P.x = x; P.y = y; },
  fast(v) { skipRender = v; },
  level(i) { loadLevel(i); renderLevel(); resetRun(); },
  pilot() { const g = gates[nextGate]; return g ? { dx: g.x - P.x, dy: g.y - P.y, dz: P.z - g.z } : null; },
};
