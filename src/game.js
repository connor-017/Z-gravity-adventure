import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COYOTE_TEX, COYOTE_GEO, COYOTE_SCALE } from './coyote_assets.js';

/* =====================================================================
   GRAVITY FLIGHT — config
   ===================================================================== */
const V3 = THREE.Vector3;
const SECTOR_LEN = 900, SECTORS = 6, TOTAL = SECTOR_LEN * SECTORS;
const GATES_PER = 7, CRYSTALS_PER = 12, GATE_R = 7;
const BOUND_X = 46, BOUND_Y = 28;
const SUN_DIR = new V3(0.55, 0.42, -0.72).normalize();
const BH_DIR = new V3(-0.4, 0.06, -0.91).normalize();

const SECTOR_INFO = [
  { name: 'Vành đai Khí Khổng Lồ', a: 0x3a3226, b: 0x1c2433, base: 0x010103 },
  { name: 'Bên kia Hố Giun',       a: 0x2a3552, b: 0x4a3826, base: 0x010104 },
  { name: 'Hành tinh Đại Dương',   a: 0x1e3442, b: 0x2b2a36, base: 0x010204 },
  { name: 'Hành tinh Băng Giá',    a: 0x36424c, b: 0x252a3a, base: 0x020305 },
  { name: 'Chân trời Sự Kiện',     a: 0x4a3018, b: 0x2a1a10, base: 0x020101 },
  { name: 'Lõi Hố Đen Kép',        a: 0x40301a, b: 0x1a1a2a, base: 0x010101 },
];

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
];

/* =====================================================================
   helpers
   ===================================================================== */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function pathAt(d) {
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
  uTime: { value: 0 },
};
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform vec3 uA,uB,uBase; uniform float uTime; varying vec3 vDir; ${NOISE}
  void main(){
    vec3 d = normalize(vDir);
    float n1 = fbm(d*2.2 + vec3(0.0,0.0,uTime*0.004));
    float n2 = fbm(d*4.6 + n1*1.6 + 3.1);
    float neb = smoothstep(0.38, 0.86, n1);
    vec3 col = uBase;
    col += uA * pow(neb, 1.7) * 0.7;
    col += uB * smoothstep(0.45, 0.92, n2) * neb * 0.6;
    float bandD = dot(d, normalize(vec3(0.35, 1.0, 0.15)));
    float band = exp(-bandD*bandD*14.0);
    col += vec3(0.55,0.5,0.45) * band * (0.05 + 0.12*fbm(d*9.0 + 5.0));
    col *= 0.5 + 0.5*smoothstep(0.22, 0.62, fbm(d*7.0 + 11.0));
    vec3 sp = d*340.0; vec3 id = floor(sp); float h = hash(id);
    float star = step(0.976 - band*0.02, h);
    float dist = length(fract(sp)-0.5);
    vec3 sc = mix(vec3(0.7,0.8,1.0), vec3(1.0,0.86,0.7), hash(id+3.3));
    col += star * smoothstep(0.38, 0.0, dist) * (0.4 + 1.2*hash(id+1.7)) * sc;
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
const PLANET_VS = `varying vec3 vP; varying vec3 vN; varying vec3 vWP;
void main(){ vP = position; vN = normalize(mat3(modelMatrix)*normal); vec4 wp = modelMatrix*vec4(position,1.0); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`;
const PLANET_FS = `uniform vec3 uC1,uC2,uC3,uLight; uniform float uType,uSeed,uAlpha; varying vec3 vP; varying vec3 vN; varying vec3 vWP; ${NOISE}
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
  vec3 n = normalize(vN);
  float diff = max(dot(n, normalize(uLight)), 0.0);
  vec3 V = normalize(cameraPosition - vWP);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 c = col*(0.05 + 1.15*diff) + uC1*rim*0.35*(0.2+diff);
  gl_FragColor = vec4(c, uAlpha);
}`;
const ATM_FS = `uniform vec3 uCol,uLight; uniform float uAlpha; varying vec3 vP; varying vec3 vN; varying vec3 vWP;
void main(){ vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vWP);
  float f = pow(1.0 - max(dot(n,V),0.0), 3.5); float diff = max(dot(n, normalize(uLight)), 0.0);
  gl_FragColor = vec4(uCol * f * (0.15 + diff) * 1.6 * uAlpha, 1.0); }`;
const RING_FS = `uniform vec3 uCol; uniform float uIn,uOut,uAlpha; varying vec3 vP; varying vec3 vN; varying vec3 vWP; ${NOISE}
void main(){ float r = length(vP.xy); float t = (r-uIn)/(uOut-uIn);
  float bands = 0.45 + 0.55*noise(vec3(t*38.0, 0.0, 0.0)); bands *= 0.6 + 0.4*noise(vec3(t*120.0, 3.0, 0.0));
  float a = bands * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.88, t) * 0.75 * uAlpha;
  gl_FragColor = vec4(uCol * a, a); }`;

function makePlanet({ r, c1, c2, c3, type = 0, seed = 1, atm, ring, ringCol, fade = false }) {
  const g = new THREE.Group();
  const mats = [];
  const m = new THREE.ShaderMaterial({
    uniforms: { uC1: { value: new THREE.Color(c1) }, uC2: { value: new THREE.Color(c2) }, uC3: { value: new THREE.Color(c3) },
      uLight: { value: SUN_DIR }, uType: { value: type }, uSeed: { value: seed }, uAlpha: { value: 1 } },
    vertexShader: PLANET_VS, fragmentShader: PLANET_FS, transparent: fade,
  });
  mats.push(m);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), m));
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

const BH_DISK_FS = `uniform float uIn,uOut,uTime,uGain; varying vec3 vP; varying vec3 vN; varying vec3 vWP; ${NOISE}
void main(){ float r = length(vP.xy); float t = clamp((r-uIn)/(uOut-uIn),0.0,1.0); float a = atan(vP.y, vP.x);
  float a2 = a + uTime*0.5/(t+0.3);
  float s = fbm(vec3(cos(a2)*4.0, sin(a2)*4.0, t*9.0));
  float I = pow(1.0-t, 2.2) * (0.25 + 1.2*s) * smoothstep(0.0, 0.04, t) * (1.0 + 0.55*sin(a));
  vec3 col = mix(vec3(1.0,0.5,0.18), vec3(1.0,0.92,0.8), pow(1.0-t, 2.5));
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
    uniforms: { uIn: { value: r * 1.55 }, uOut: { value: r * outer }, uTime: { value: 0 }, uGain: { value: 1.35 * gain } },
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
const BACKDROPS = [
  { dir: [0.62, -0.2, -0.76], r: 230, c1: 0xc9b48a, c2: 0x8a7354, c3: 0xefe2c4, type: 0, seed: 7, atm: 0xe8d2a0, ring: true, ringCol: 0xd8c8a4 },
  null,
  { dir: [0.6, -0.15, -0.78], r: 190, c1: 0x3e6a86, c2: 0x2a4458, c3: 0xd6e0e8, type: 1, seed: 21, atm: 0x9ab8d0 },
  { dir: [0.58, -0.1, -0.8], r: 170, c1: 0xdfe6ec, c2: 0x9aa8b8, c3: 0xffffff, type: 1, seed: 31, atm: 0xe0f0ff },
  null,
  null,
];
const backdropMeshes = BACKDROPS.map((b) => {
  if (!b) return null;
  const p = makePlanet({ ...b, fade: true });
  p.position.set(...b.dir).normalize().multiplyScalar(850);
  p.visible = false; p.userData.alpha = 0;
  sky.add(p);
  return p;
});
function setBackdropAlpha(p, a) {
  if (!p) return;
  p.userData.alpha = a; p.visible = a > 0.01;
  p.userData.mats.forEach((m) => { m.uniforms.uAlpha.value = a; });
}

const BH_SIZES = [26, 34, 44, 56, 78, 98];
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
  g.userData = { engines, flames, glow: new THREE.Color(cfg.glow), hullMat, matGlow, flameMat, coyote: true };
  return g;
}
let skinIdx = clamp(parseInt(store('gf_skin') || '0', 10) || 0, 0, 3);
function applySkin() {
  const c = SHIPS[3], m = shipModels[3], sk = c.skins[skinIdx];
  m.userData.hullMat.map = coyTex(sk.id); m.userData.hullMat.emissive.set(sk.emis); m.userData.hullMat.needsUpdate = true;
  m.userData.glow.set(sk.glow); m.userData.matGlow.color.copy(hdr(sk.glow, 1.1)); m.userData.flameMat.color.copy(hdr(sk.glow, 0.7));
}
function renderSkins() {
  const box = $('sSkins'), has = !!cfg().skins;
  box.classList.toggle('hidden', !has); $('bSkin').classList.toggle('hidden', !has);
  if (!has) return;
  box.innerHTML = cfg().skins.map((k, i) => `<button class="sk${i === skinIdx ? ' on' : ''}" data-i="${i}" style="--c:#${new THREE.Color(k.glow).getHexString()}">${k.name}</button>`).join('');
}
function cycleSkin(d) {
  if (!cfg().skins) return;
  skinIdx = (skinIdx + d + 4) % 4; store('gf_skin', String(skinIdx)); applySkin(); renderSkins();
  if (state !== 'menu') toast('Skin: ' + cfg().skins[skinIdx].name);
}

const shipRoot = new THREE.Group(); scene.add(shipRoot);
const shipModels = SHIPS.map((c, i) => { const m = c.model === 'coyote' ? buildCoyote(c) : buildShip(c, i); m.visible = false; shipRoot.add(m); return m; });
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
let finishGate, wormhole;
const WORM_D = 862, WORM_R = 16;
const binary = { d: 5 * SECTOR_LEN + 470, rad: 30, w: 0.55, list: [] };

function updateBinary(t) {
  for (const b of binary.list) {
    const a = t * binary.w + b.phase;
    b.x = binary.cx + Math.cos(a) * binary.rad; b.y = binary.cy + Math.sin(a) * binary.rad * 0.8;
    b.grp.position.set(b.x, b.y, b.z);
  }
}
function buildCourse() {
  const r = mulberry32(20261217);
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
      scene.add(grp);
      gates.push({ grp, mat, inner, x: p.x, y: p.y, z: -d, state: 0, anim: 0 });
    }
    for (let k = 0; k < CRYSTALS_PER; k++) {
      const d = start + 50 + k * (SECTOR_LEN - 90) / CRYSTALS_PER + r() * 12;
      if (s === 0 && d < 70) continue;
      if (Math.abs(d - WORM_D) < 34) continue;
      const p = pathAt(d); const repair = k === 6;
      const m = new THREE.Mesh(crystalGeo, repair ? repairMat : crystalMat);
      const x = p.x + (r() * 2 - 1) * 4, y = p.y + (r() * 2 - 1) * 3;
      m.position.set(x, y, -d); scene.add(m);
      crystals.push({ m, x, y, z: -d, repair, alive: true });
    }
  }
  // planets, black holes, wormhole
  const P = [
    { s: 0, at: 430, x: 84, y: -8, r: 34, c1: 0xc9b48a, c2: 0x8a7354, c3: 0xefe2c4, type: 0, seed: 2, atm: 0xe8d2a0, ring: true, ringCol: 0xd8c8a4 },
    { s: 2, at: 430, x: 80, y: 4, r: 36, c1: 0x2f5068, c2: 0x4a7a96, c3: 0xe2eaf0, type: 1, seed: 6, atm: 0x9ac0d8 },
    { s: 3, at: 300, x: -76, y: -4, r: 30, c1: 0xdfe6ec, c2: 0x9aa8b8, c3: 0xffffff, type: 1, seed: 8, atm: 0xe0f0ff },
  ];
  P.forEach((q) => {
    const g = makePlanet(q); const z = -(q.s * SECTOR_LEN + q.at);
    g.position.set(q.x, q.y, z); scene.add(g);
    bodies.push({ grp: g, kind: 'planet', x: q.x, y: q.y, z, r: q.r, killR: q.r, mass: 62 * q.r * q.r, slung: false });
  });
  const BH = [
    { s: 1, at: 470, x: -58, y: 6, r: 9, mass: 52000 },
    { s: 3, at: 690, x: 60, y: -6, r: 8, mass: 46000 },
    { s: 4, at: 480, x: -72, y: -22, r: 24, mass: 150000, tilt: -0.37 },
  ];
  BH.forEach((q) => {
    const g = makeBlackHole(q.r, 1, 4.4, q.tilt ?? 0.2); const z = -(q.s * SECTOR_LEN + q.at);
    g.position.set(q.x, q.y, z); scene.add(g);
    bodies.push({ grp: g, kind: 'bh', x: q.x, y: q.y, z, r: q.r, killR: q.r * 1.5, mass: q.mass, slung: false });
  });
  const bp = pathAt(binary.d); binary.cx = bp.x; binary.cy = bp.y;
  for (let k = 0; k < 2; k++) {
    const g = makeBlackHole(8.5); scene.add(g);
    const b = { grp: g, kind: 'bh', x: 0, y: 0, z: -binary.d, r: 8.5, killR: 8.5 * 1.5, mass: 38000, slung: false, phase: k * Math.PI };
    bodies.push(b); binary.list.push(b);
  }
  updateBinary(0);
  const wp = pathAt(WORM_D);
  wormhole = makeWormhole(WORM_R); wormhole.position.set(wp.x, wp.y, -WORM_D); scene.add(wormhole);
  wormhole.userData.x = wp.x; wormhole.userData.y = wp.y; wormhole.userData.z = -WORM_D; wormhole.userData.used = false;

  // asteroids
  const counts = [12, 48, 22, 28, 30, 38];
  for (let s = 0; s < SECTORS; s++) {
    let made = 0, guard = 0;
    while (made < counts[s] && guard++ < 2000) {
      const d = s * SECTOR_LEN + 40 + r() * (SECTOR_LEN - 40);
      if (d < 140) continue;
      const p = pathAt(d);
      const near = r() < 0.55;
      const x = near ? p.x + (r() * 2 - 1) * 13 : (r() * 2 - 1) * BOUND_X;
      const y = near ? p.y + (r() * 2 - 1) * 9 : (r() * 2 - 1) * BOUND_Y;
      const size = (s === 1 ? 1.4 + r() * 3.8 : 1.2 + r() * 3.0);
      const z = -d;
      if (gates.some((g) => Math.abs(g.z - z) < 16 && Math.hypot(g.x - x, g.y - y) < GATE_R + size + 1.5)) continue;
      if (bodies.some((b) => Math.hypot(b.x - x, b.y - y, b.z - z) < b.killR + size + 6)) continue;
      if (Math.abs(z + binary.d) < 70 || Math.abs(z + WORM_D) < 40) continue;
      if (Math.hypot(x - p.x, y - p.y) < size + 2.5) continue;
      const m = new THREE.Mesh(rockGeos[Math.floor(r() * 5)], rockMats[Math.floor(r() * 3)]);
      m.scale.set(size * (0.8 + r() * 0.4), size * (0.8 + r() * 0.4), size * (0.8 + r() * 0.4));
      m.rotation.set(r() * 6, r() * 6, r() * 6); m.position.set(x, y, z); scene.add(m);
      const moving = s >= 3 && r() < 0.35;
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
  scene.add(finishGate);
}
buildCourse();

/* =====================================================================
   audio (synthesised, no files)
   ===================================================================== */
const Sfx = {
  ctx: null, muted: store('gf_muted') === '1',
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.5; this.master.connect(c.destination);
    this.eF = c.createBiquadFilter(); this.eF.type = 'lowpass'; this.eF.frequency.value = 300; this.eF.Q.value = 3;
    this.eG = c.createGain(); this.eG.gain.value = 0;
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o1.frequency.value = 46;
    this.o2 = c.createOscillator(); this.o2.type = 'sawtooth'; this.o2.frequency.value = 69.3;
    this.o1.connect(this.eF); this.o2.connect(this.eF); this.eF.connect(this.eG); this.eG.connect(this.master);
    this.o1.start(); this.o2.start();
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nb = buf;
    this.ns = c.createBufferSource(); this.ns.buffer = buf; this.ns.loop = true;
    this.nF = c.createBiquadFilter(); this.nF.type = 'bandpass'; this.nF.frequency.value = 900; this.nF.Q.value = 0.7;
    this.nG = c.createGain(); this.nG.gain.value = 0;
    this.ns.connect(this.nF); this.nF.connect(this.nG); this.nG.connect(this.master); this.ns.start();
  },
  engine(on, sp, boost) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.eG.gain.setTargetAtTime(on ? 0.06 : 0, t, 0.25);
    this.o1.frequency.setTargetAtTime(38 + sp * 0.22, t, 0.15);
    this.o2.frequency.setTargetAtTime(57 + sp * 0.33, t, 0.15);
    this.eF.frequency.setTargetAtTime(180 + sp * 3.2 + (boost ? 700 : 0), t, 0.12);
    this.nG.gain.setTargetAtTime(on && boost ? 0.05 : 0, t, 0.1);
  },
  tone(f, dur, { type = 'sine', vol = 0.2, to = null, delay = 0 } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, freq) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.nb; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  gate(m) { const b = 620 * Math.pow(2, (m - 1) * 2 / 12); this.tone(b, 0.16, { type: 'triangle', vol: 0.16 }); this.tone(b * 1.26, 0.16, { type: 'triangle', vol: 0.14, delay: 0.06 }); this.tone(b * 1.5, 0.32, { type: 'triangle', vol: 0.13, delay: 0.12 }); },
  crystal() { this.tone(1320, 0.12, { vol: 0.1, to: 1980 }); this.tone(2640, 0.18, { vol: 0.04, delay: 0.05 }); },
  repair() { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.2, { vol: 0.1, delay: i * 0.05 })); },
  hit() { this.noise(0.45, 0.5, 800); this.tone(120, 0.35, { type: 'square', vol: 0.12, to: 40 }); },
  smash() { this.noise(0.22, 0.28, 1800); this.tone(240, 0.15, { type: 'square', vol: 0.05, to: 90 }); },
  sling() { this.tone(160, 0.75, { type: 'sawtooth', vol: 0.09, to: 1300 }); this.tone(320, 0.75, { vol: 0.07, to: 2400, delay: 0.05 }); },
  miss() { this.tone(300, 0.22, { type: 'square', vol: 0.05, to: 170 }); },
  roll() { this.noise(0.3, 0.12, 3000); },
  warp() { this.tone(90, 1.6, { type: 'sawtooth', vol: 0.1, to: 900 }); this.tone(1800, 1.4, { vol: 0.05, to: 300, delay: 0.2 }); this.noise(1.2, 0.2, 2500); },
  count(go) { this.tone(go ? 880 : 440, go ? 0.45 : 0.14, { type: 'square', vol: 0.07 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.45, { type: 'triangle', vol: 0.14, delay: i * 0.12 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', vol: 0.12, delay: i * 0.16 })); },
  setMuted(m) { this.muted = m; store('gf_muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.5; },
};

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
let best = parseInt(store('gf_best') || '0', 10) || 0;
const K = { left: false, right: false, up: false, down: false, boost: false };
const touchV = { x: 0, y: 0 }; let touchBoost = false;

function cfg() { return SHIPS[shipIdx]; }

function resetCourse() {
  gates.forEach((g) => { g.state = 0; g.anim = 0; g.mat.color.copy(GATE_COL.idle); g.mat.opacity = 1; g.grp.scale.setScalar(1); g.grp.visible = true; });
  crystals.forEach((c) => { c.alive = true; c.m.visible = true; c.m.position.set(c.x, c.y, c.z); });
  rocks.forEach((k) => { k.alive = true; k.m.visible = true; });
  bodies.forEach((b) => { b.slung = false; });
  if (wormhole) wormhole.userData.used = false;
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
    ge.querySelector('span').textContent = `${gBody.kind === 'bh' ? 'HỐ ĐEN' : 'HẤP DẪN'} ${Math.min(100, Math.round(pct * 100))}%`;
    ge.classList.toggle('hot', pct > 0.5);
  } else ge.style.display = 'none';
  $('vignette').style.opacity = Math.min(1, flash).toFixed(2);
  $('warp').style.opacity = Math.min(1, warpFlash).toFixed(2);
}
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
  banner('Tinh vực 1', SECTOR_INFO[0].name);
}
function toMenu() {
  state = 'menu'; resetRun(); speed = 0;
  show('hud', false); show('end', false); show('pause', false); show('touch', false); show('menu', true);
  $('count').textContent = '';
  updateBest();
  Sfx.engine(false, 0, false);
}
function updateBest() { $('bestLbl').innerHTML = best > 0 ? `Kỷ lục: <b>★ ${best}</b>` : ''; }
function pause(on) {
  if (on && (state === 'playing' || state === 'countdown')) { pausedFrom = state; state = 'paused'; show('pause', true); Sfx.engine(false, 0, false); }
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
  $('eSub').textContent = success ? 'Bạn đã vượt qua sáu tinh vực' : `Dừng lại ở tinh vực ${curSector + 1} · ${SECTOR_INFO[curSector].name}`;
  let stars = 0;
  if (success) { stars = 1; if (gatesPassed >= 28) stars = 2; if (gatesPassed >= 38) stars = 3; }
  $('eStars').innerHTML = [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
  $('eScore').textContent = score; $('eGates').textContent = `${gatesPassed}/42`; $('eCrys').textContent = crystalsGot;
  $('eSling').textContent = slings; $('eSmash').textContent = smashed;
  const s = Math.round(flightTime); $('eTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const nb = score > best && !free; show('eBest', nb);
  if (nb) { best = score; store('gf_best', String(best)); }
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
    const la = a * latD / d; if (la > gMax) { gMax = la; gBody = b; }
    // collision: keep the ship outside the body (slide around it)
    const kr = b.killR + 1.4;
    if (d < kr && state !== 'dying') {
      if (Math.abs(dz) < kr) {
        const need = Math.sqrt(kr * kr - dz * dz) + 0.2;
        const ux = -dx / latD, uy = -dy / latD;
        P.x = b.x + ux * need; P.y = b.y + uy * need;
        const vin = Vel.x * -ux + Vel.y * -uy; if (vin > 0) { Vel.x += ux * vin * 1.6; Vel.y += uy * vin * 1.6; }
      }
      damage(b.kind === 'bh' ? 55 : 35, b.kind === 'bh' ? 'Chạm chân trời sự kiện!' : 'Va chạm hành tinh!');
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
      else damage(20 + a.r * 2, 'Va chạm thiên thạch!');
    }
  }
  // slingshots
  for (const b of bodies) {
    if (b.slung || !(prevZ > b.z && P.z <= b.z)) continue;
    b.slung = true;
    const surf = Math.hypot(b.x - P.x, b.y - P.y) - b.killR;
    if (surf > 0 && surf < (b.kind === 'bh' ? 34 : 26)) {
      const pts = b.kind === 'bh' ? 600 : 300;
      slings++; score += pts; slingBoost = 48; energy = Math.min(100, energy + 35); shake = Math.max(shake, 0.35);
      toast(`Gravity slingshot +${pts}`, 'sling'); Sfx.sling();
    }
  }
  // wormhole transit
  const wu = wormhole.userData;
  if (!wu.used && prevZ > wu.z && P.z <= wu.z) {
    wu.used = true;
    if (Math.hypot(P.x - wu.x, P.y - wu.y) < WORM_R) {
      score += 500; slingBoost = 40; energy = 100; warpFlash = 1;
      toast('Xuyên hố giun +500', 'sling'); Sfx.warp();
    }
  }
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
  bodies.forEach((b) => { if (b.kind === 'planet') b.grp.rotation.y += dt * 0.03; });
  updateBinary(simTime);
  for (const h of lensedHoles) {
    h.userData.halo.quaternion.copy(camera.quaternion);
    h.userData.disk.uniforms.uTime.value = simTime; h.userData.haloMat.uniforms.uTime.value = simTime;
  }
  wormhole.userData.mat.uniforms.uTime.value = simTime;
  wormhole.rotation.y += dt * 0.05;
  const hs = BH_SIZES[curSector]; skyHoleSize += (hs - skyHoleSize) * Math.min(1, dt * 0.6);
  skyHole.scale.setScalar(skyHoleSize);
  finishGate.rotation.z += dt * 0.3;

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
function toggleSound() { Sfx.setMuted(!Sfx.muted); $('bSound').classList.toggle('off', Sfx.muted); }

addEventListener('keydown', (e) => {
  const k = KEYMAP[e.code];
  if (k) { K[k] = true; e.preventDefault(); }
  if (e.repeat) return;
  switch (e.code) {
    case 'Space': e.preventDefault(); doRoll(); break;
    case 'KeyV': cycleShip(1); break;
    case 'KeyB': cycleSkin(1); break;
    case 'KeyF': toggleFree(); break;
    case 'KeyP': case 'Escape': if (state === 'paused') pause(false); else pause(true); break;
    case 'KeyR': if (state !== 'menu') startGame(); break;
    case 'KeyM': toggleSound(); break;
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
$('sPrev').onclick = () => cycleShip(-1); $('sNext').onclick = () => cycleShip(1);
$('bFree').onclick = toggleFree; $('bShip').onclick = () => cycleShip(1); $('bSkin').onclick = () => cycleSkin(1);
$('sSkins').addEventListener('click', (e) => { const b = e.target.closest('.sk'); if (b) { skinIdx = +b.dataset.i - 1; cycleSkin(1); } });
$('bSound').onclick = toggleSound; $('bQual').onclick = toggleQuality;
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
applySkin();
selectShip(shipIdx, false);
resetRun();
updateBest();
$('bSound').classList.toggle('off', Sfx.muted);
renderer.compile(scene, camera);
requestAnimationFrame((t) => { last = t; loop(t); });
setTimeout(() => { const l = $('loading'); l.style.opacity = '0'; setTimeout(() => l.remove(), 650); }, 250);

// test hooks
window.GF = { scene, sky, THREE, render: () => composer.render(),
  get state() { return state; },
  stop() { running = false; },
  step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) tick(dt); },
  start: startGame,
  keys: K,
  info: () => ({ state, score, dist: -P.z, hull, gatesPassed, speed, sector: curSector, slings, crystalsGot }),
  warp(d) { P.z = -d; nextGate = gates.findIndex((g) => g.z < P.z); if (nextGate < 0) nextGate = gates.length; },
  setPos(x, y) { P.x = x; P.y = y; },
  fast(v) { skipRender = v; },
  pilot() { const g = gates[nextGate]; return g ? { dx: g.x - P.x, dy: g.y - P.y, dz: P.z - g.z } : null; },
};
