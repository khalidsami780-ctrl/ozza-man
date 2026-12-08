import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DEBUG = new URLSearchParams(location.search).has('debug');
const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 760;
const container = document.getElementById('game');
const bootEl = document.getElementById('boot');
const barEl = document.getElementById('bar');

const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
const RECMODE = new URLSearchParams(location.search).has('rec');
const NOMIX = new URLSearchParams(location.search).has('nomix');
const LOWQ = new URLSearchParams(location.search).has('low');
let dprCap = LOWQ ? 0.62 : (isMobile ? 1.4 : 2);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false;
container.appendChild(renderer.domElement);
renderer.domElement.style.touchAction = 'none';
renderer.domElement.addEventListener('touchmove', (e) => { e.preventDefault(); }, { passive: false });
renderer.domElement.addEventListener('touchstart', (e) => { e.preventDefault(); }, { passive: false });
['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange'].forEach((ev) => {
  window.addEventListener(ev, (e) => { e.preventDefault(); }, { passive: false });
});
document.addEventListener('selectionchange', () => {
  const sel = window.getSelection && window.getSelection();
  if (sel && sel.rangeCount) sel.removeAllRanges();
});

const scene = new THREE.Scene();

// night HDRI for image based lighting (CC0, Poly Haven dikhololo_night)
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
new RGBELoader().load('./night.hdr', (hdr) => {
  // dim the sky down so it reads as ambient bounce, not as daylight
  // RGBELoader hands back a DataTexture: the pixel array lives on hdr.image.data
  const d = (hdr.image && hdr.image.data) || hdr.data;
  if (d) { for (let i = 0; i < d.length; i++) d[i] *= 0.12; }
  hdr.needsUpdate = true;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  hdr.dispose();
}, undefined, () => {});
scene.background = new THREE.Color(0x060a18);
scene.fog = new THREE.FogExp2(0x232a3d, 0.0078);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);
camera.position.set(0, 6.2, 9.5);

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(700, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(0x070a14) },
      cMid: { value: new THREE.Color(0x1c2033) },
      cHor: { value: new THREE.Color(0x232a3d) },
      cLow: { value: new THREE.Color(0x5a3f33) }
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'varying vec3 vP; uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cHor; uniform vec3 cLow;',
      'void main(){',
      '  float h = clamp(normalize(vP).y * 1.15 + 0.14, 0.0, 1.0);',
      '  vec3 c = mix(cHor, cMid, smoothstep(0.0, 0.48, h));',
      '  c = mix(cLow, c, smoothstep(0.0, 0.13, h));',
      '  c = mix(c, cTop, smoothstep(0.42, 1.0, h));',
      '  gl_FragColor = vec4(c, 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n')
  })
);
sky.frustumCulled = false;
scene.add(sky);

// stars removed: overcast sky (owner's call)

function radialTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner); grd.addColorStop(0.42, outer); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// moon disc and halo removed: overcast sky (owner's call)

const hemi = new THREE.HemisphereLight(0x34405e, 0x2e2218, 0.7);
scene.add(hemi);
scene.add(new THREE.AmbientLight(0x2a3042, 0.32));

const moon = new THREE.DirectionalLight(0x9db0d8, 0.8);
moon.position.set(-40, 38, -70);
moon.castShadow = false;
moon.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
const shadowCam = moon.shadow.camera;
shadowCam.left = -40; shadowCam.right = 40; shadowCam.top = 40; shadowCam.bottom = -30; shadowCam.near = 1; shadowCam.far = 240;
moon.shadow.bias = -0.0009;
moon.shadow.normalBias = 0.035;
moon.target.position.set(0, 2, -10);
scene.add(moon);
scene.add(moon.target);

const lampLight = new THREE.PointLight(0xffb060, 900, 60, 2);
lampLight.position.set(9, 5.5, -2);
scene.add(lampLight);
const heroFill = new THREE.PointLight(0xffe6c8, 170, 20, 2);
heroFill.position.set(0, 8.4, 2.4);
if (!isMobile) scene.add(heroFill);

function canvasTex(w, h, draw, repeatX, repeatY) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeatX || repeatY) t.repeat.set(repeatX || 1, repeatY || 1);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

const asphaltTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#23252c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 24000; i++) {
    const v = 18 + Math.random() * 42;
    g.fillStyle = 'rgba(' + (v | 0) + ',' + (v | 0) + ',' + ((v + 6) | 0) + ',' + (0.2 + Math.random() * 0.5) + ')';
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(14,14,17,0.22)'; g.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    let x = Math.random() * w, y = Math.random() * h;
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
}, 9, 620);

const concreteTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#3a3a3c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6000; i++) {
    const v = 44 + Math.random() * 36;
    g.fillStyle = 'rgba(' + (v | 0) + ',' + (v | 0) + ',' + ((v - 4) | 0) + ',0.35)';
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  g.strokeStyle = 'rgba(20,20,22,0.55)'; g.lineWidth = 3;
  for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
}, 4, 30);

const SIGN_FONT = '"Noto Kufi Arabic","Cairo","Noto Sans Arabic","Geeza Pro",Tahoma,Arial,sans-serif';
const SIGN_ITEMS = [
  { m: 'مطعم الأسطى حمادة', s: 'كشري • فول • طعمية', bg: '#123a2a', fg: '#ffe9a8', bd: '#ffcf5e' },
  { m: 'بقالة النور', s: 'كل حاجة للبيت', bg: '#3a1220', fg: '#ffd9a0', bd: '#e08a5a' },
  { m: 'كافيه النيل', s: 'شاي • قهوة • عرقسوس', bg: '#10233a', fg: '#bfe8ff', bd: '#5fc8ff' },
  { m: 'صيدلية العائلة', s: '٢٤ ساعة', bg: '#eef0e6', fg: '#0b6b3a', bd: '#0b6b3a' },
  { m: 'حلوان للأدوات المنزلية', s: 'أدوات مطبخ', bg: '#3a2a12', fg: '#ffd9a0', bd: '#d8a24a' },
  { m: 'ورشة الحاج سيد', s: 'سمكرة و دوكو', bg: '#23262b', fg: '#ffb060', bd: '#ff8a30' },
  { m: 'مكتبة الأمل', s: 'أدوات مدرسية', bg: '#0e3330', fg: '#c9ffe8', bd: '#4fd8b0' },
  { m: 'عصير القصب', s: 'قصب طازة', bg: '#4a3a08', fg: '#ffe98a', bd: '#ffe14a' },
  { m: 'محطة مترو حلوان', s: '', bg: '#0d1f4a', fg: '#e8f0ff', bd: '#7fa8ff' },
  { m: 'جامعة حلوان', s: '', bg: '#2a1030', fg: '#ffd06a', bd: '#ffc84d' },
  { m: 'فرن الحلواني', s: 'عيش بلدي', bg: '#3a1d0c', fg: '#ffd9a0', bd: '#e0a050' },
  { m: 'أوزة مان', s: 'بطل حلوان الحقيقي', bg: '#2a0810', fg: '#ffe9a8', bd: '#ffc84d' },
  { m: 'سوبر ماركت المدينة', s: 'كل حاجة و أكتر', bg: '#1d1440', fg: '#ffd9a0', bd: '#9a7aff' },
  { m: 'كشري التحرير', s: 'كشري و مكرونة', bg: '#402a08', fg: '#ffe9a8', bd: '#ffb84a' },
  { m: 'مقهى القلعة', s: 'شيشة و شاي', bg: '#241a10', fg: '#ffcf8a', bd: '#c08a4a' },
  { m: 'حلوان للحديد', s: 'و الأسمنت', bg: '#2b2b2b', fg: '#ffd9a0', bd: '#a0a0a0' },
  { m: 'مخبز الأمانة', s: 'فينو و بيتزا', bg: '#3a2408', fg: '#ffe9a8', bd: '#e0a050' },
  { m: 'عطارة ابن سينا', s: 'أعشاب و توابل', bg: '#1e3a14', fg: '#d8ffb0', bd: '#7fd04a' },
  { m: 'جزارة العم صابر', s: 'لحمة بلدي', bg: '#3c1014', fg: '#ffd0c0', bd: '#e05a5a' },
  { m: 'موبايلات المصرية', s: 'صيانة و شحن', bg: '#101c3a', fg: '#bfe0ff', bd: '#4a9ae0' },
  { m: 'كوافير مروة', s: 'حلاقة و تجميل', bg: '#3a1030', fg: '#ffd0e8', bd: '#e06ab0' },
  { m: 'مكتب البريد', s: 'خدمات حكومية', bg: '#0e2c3a', fg: '#d0f0ff', bd: '#4ab8d8' },
  { m: 'مركز صيانة تك', s: 'لابتوب و موبايل', bg: '#1a1a24', fg: '#c8d8ff', bd: '#6a7ae0' },
  { m: 'بوفيه الشعب', s: 'ساندوتشات و شاي', bg: '#3a2a08', fg: '#ffe9a8', bd: '#ffc84d' },
  { m: 'مغسلة الفارس', s: 'تنظيف بالبخار', bg: '#0e2a2a', fg: '#c9fff0', bd: '#4fd8c0' },
  { m: 'أدوات كهربائية', s: 'لمبات و أسلاك', bg: '#33240a', fg: '#ffdf9a', bd: '#e0b040' },
  { m: 'مطعم سمك بحري', s: 'جمبري و بلطي', bg: '#0c2a3c', fg: '#cfeaff', bd: '#5fb8e0' },
  { m: 'دكان عم رجب', s: 'حلويات و سجاير', bg: '#2a1a10', fg: '#ffd9a0', bd: '#c08a4a' },
  { m: 'ورشة نجارة الأمل', s: 'أثاث و موبيليا', bg: '#2b2010', fg: '#ffcf8a', bd: '#c09a4a' },
  { m: 'مستشفى حلوان', s: 'طوارئ ٢٤ ساعة', bg: '#0e2a1c', fg: '#d8ffe8', bd: '#4ad08a' },
  { m: 'ورد و هدايا', s: 'بوكيهات طازة', bg: '#3a1424', fg: '#ffd8e8', bd: '#e06a9a' },
  { m: 'كشري أبو طارق', s: 'كشري • مكرونة', bg: '#402008', fg: '#ffe9a8', bd: '#ffb84a' },
  { m: 'توكيل بوتاجازات', s: 'صيانة فورية', bg: '#22160e', fg: '#ffcf9a', bd: '#d08a4a' },
  { m: 'سنتر التعليم', s: 'دروس خصوصية', bg: '#141a3a', fg: '#d0e0ff', bd: '#5a7ae0' },
  { m: 'محل جزم و شنط', s: 'أحذية رجالي', bg: '#2a1e12', fg: '#ffd9a0', bd: '#c09a6a' }
];
function fitFont(g, text, maxW, start, weight) {
  let size = start;
  g.font = weight + ' ' + size + 'px ' + SIGN_FONT;
  while (size > 13 && g.measureText(text).width > maxW) { size -= 2; g.font = weight + ' ' + size + 'px ' + SIGN_FONT; }
  return size;
}
// 32 shop fronts on one sheet. Cells are 3:1 so the text is no longer stretched across the
// 4.6 x 1.5 sign quads, and 128 px per cell keeps the sheet at 1 MB.
const SIGN_COLS = 8, SIGN_ROWS = 4, SIGN_CW = 192, SIGN_CH = 64;
const signTex = canvasTex(SIGN_COLS * SIGN_CW, SIGN_ROWS * SIGN_CH, (g, W, H) => {
  g.fillStyle = '#04060b'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < SIGN_ITEMS.length; i++) {
    const it = SIGN_ITEMS[i];
    g.save();
    g.translate((i % SIGN_COLS) * SIGN_CW, Math.floor(i / SIGN_COLS) * SIGN_CH);
    g.fillStyle = it.bg; g.fillRect(0, 0, SIGN_CW, SIGN_CH);
    g.strokeStyle = it.bd; g.lineWidth = 4; g.strokeRect(3, 3, SIGN_CW - 6, SIGN_CH - 6);
    g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = it.bd; g.shadowBlur = 7;
    g.fillStyle = it.fg;
    fitFont(g, it.m, SIGN_CW - 22, 30, '800');
    g.fillText(it.m, SIGN_CW / 2, it.s ? 24 : 32);
    if (it.s) { g.shadowBlur = 4; g.globalAlpha = 0.92; fitFont(g, it.s, SIGN_CW - 26, 17, '600'); g.fillText(it.s, SIGN_CW / 2, 47); g.globalAlpha = 1; }
    g.restore();
  }
});
function signGeoFor(cell, w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  const du = 1 / SIGN_COLS, dv = 1 / SIGN_ROWS;
  const cx0 = (cell % SIGN_COLS) * du, cy0 = 1 - (Math.floor(cell / SIGN_COLS) + 1) * dv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cx0 + 0.003 + uv.getX(i) * (du - 0.006), cy0 + 0.003 + uv.getY(i) * (dv - 0.006));
  uv.needsUpdate = true;
  return g;
}

const flagTex = canvasTex(256, 160, (g, w, h) => {
  g.fillStyle = '#d61f28'; g.fillRect(0, 0, w, h / 3);
  g.fillStyle = '#f2f2ee'; g.fillRect(0, h / 3, w, h / 3);
  g.fillStyle = '#16171a'; g.fillRect(0, 2 * h / 3, w, h / 3);
  g.fillStyle = '#d9b24a';
  g.beginPath(); g.ellipse(w / 2, h / 2, 15, 19, 0, 0, Math.PI * 2); g.fill();
});

// ---------------------------------------------------------------- assets
const MODEL_NAMES = ['building-small-a', 'building-small-b', 'building-small-c', 'building-small-d', 'building-garage',
  'pavement', 'road-straight-lightposts', 'grass-trees', 'grass-trees-tall', 'grass'];
const gltfLoader = new GLTFLoader();
const prefabs = {};
let sharedMat = null;

function loadModel(name) {
  return new Promise((resolve, reject) => {
    gltfLoader.load('./models/' + name + '.glb', resolve, undefined, reject);
  });
}

function toPrefab(gltf) {
  gltf.scene.updateMatrixWorld(true);
  let mesh = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return null;
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const size = new THREE.Vector3();
  bb.getSize(size);
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
  geo.translate(-cx, -bb.min.y, -cz);
  if (!sharedMat) {
    sharedMat = mesh.material;
    if (sharedMat.map) sharedMat.map.colorSpace = THREE.SRGBColorSpace;
    sharedMat.roughness = 0.82;
    sharedMat.metalness = 0.0;
    sharedMat.side = THREE.FrontSide;
    sharedMat.envMapIntensity = 0.35;
    sharedMat.dithering = true;
    // mute Kenney's toy palette toward Helwan plaster and paint
    const img = sharedMat.map && sharedMat.map.image;
    if (img && img.width) {
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const g = cv.getContext('2d');
      g.filter = 'saturate(0.38) brightness(1.10) contrast(1.04)';
      g.drawImage(img, 0, 0);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = sharedMat.map.flipY;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      sharedMat.map = t;
      sharedMat.needsUpdate = true;
    }
  }
  return { geo, size, mat: sharedMat };
}

const ROAD_HALF = 13.2;
const SEG_LEN = 48, SEG_COUNT = 7, WORLD_SPAN = SEG_LEN * SEG_COUNT;
const rnd = (function () { let s = 987654321; return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; })();

// wet road normal map, generated from soft noise blobs
const wetNormalTex = (function () {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {
    const r = 3 + Math.random() * 14;
    const a = 0.05 + Math.random() * 0.12;
    const grd = g.createRadialGradient(Math.random() * S, Math.random() * S, 0, Math.random() * S, Math.random() * S, r);
    grd.addColorStop(0, 'rgba(255,255,255,' + a + ')');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
  }
  const src = g.getImageData(0, 0, S, S).data;
  const out = g.createImageData(S, S);
  const at = (x, y) => src[((y & (S - 1)) * S + (x & (S - 1))) * 4];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) / 255;
      const dy = (at(x, y + 1) - at(x, y - 1)) / 255;
      const i = (y * S + x) * 4;
      out.data[i] = Math.max(0, Math.min(255, 128 - dx * 160));
      out.data[i + 1] = Math.max(0, Math.min(255, 128 - dy * 160));
      out.data[i + 2] = 255;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(26, 120);
  return t;
})();

const roadMat = new THREE.MeshStandardMaterial({
  map: asphaltTex, roughness: 0.06, metalness: 0.85, color: 0xffffff,
  emissive: 0x0b0d14, emissiveIntensity: 1
});
roadMat.normalMap = wetNormalTex;
roadMat.normalScale.set(0.72, 0.72);
roadMat.envMapIntensity = 2.6;
const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 1400, 1, 1), roadMat);
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0, -600);
road.receiveShadow = true;
scene.add(road);

// puddles dropped: at this env-map brightness they read as dark blobs on a dark road, and the wet
// asphalt from the metalness already carries the rain. Revisit only with a brighter reflection source.

const dashMat = new THREE.MeshStandardMaterial({ color: 0x8f8b7c, roughness: 0.85, metalness: 0.0 });
const dashGeo = new THREE.PlaneGeometry(0.42, 3.2);
const dashCount = 90;
const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
const dummy = new THREE.Object3D();
dashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(dashes);
function layoutDashes(off) {
  for (let i = 0; i < dashCount; i++) {
    const z = off - 10 - i * 15;
    const near = z > -9.5;
    dummy.position.set(0, 0.015, z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(near ? 0 : 1, near ? 0 : 1, 1);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  dashes.instanceMatrix.needsUpdate = true;
}
layoutDashes(0);

const pavementMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.9, color: 0xa8a8a8 });
function addPavement(x, w) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, 1400), pavementMat);
  m.position.set(x, 0.21, -600);
  m.receiveShadow = true;
  scene.add(m);
}
addPavement(-(ROAD_HALF + 3.2), 6.4);
addPavement(ROAD_HALF + 3.2, 6.4);

const WATER_Y = -2.6;
let mirror = null;
if (!isMobile) {
  mirror = new Reflector(new THREE.PlaneGeometry(420, 900), {
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0x3a4a63,
    clipBias: 0.004
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(-(ROAD_HALF + 6.4 + 210), WATER_Y, -300);
  scene.add(mirror);
}

const waterOverlay = new THREE.Mesh(
  new THREE.PlaneGeometry(420, 900),
  new THREE.MeshStandardMaterial({
    color: isMobile ? 0x122437 : 0x0a1a2c, transparent: !isMobile, opacity: isMobile ? 1 : 0.62,
    roughness: 0.22, metalness: 0.5, emissive: 0x08121e, emissiveIntensity: isMobile ? 0.85 : 0.6
  })
);
waterOverlay.rotation.x = -Math.PI / 2;
waterOverlay.position.set(-(ROAD_HALF + 6.4 + 210), WATER_Y + 0.02, -300);
scene.add(waterOverlay);

const blockPlacements = [];
const balconyPlacements = [];
const laundryPlacements = [];
const propMeshes = [];
const flagMeshes = [];
const palmGroup = new THREE.Group();
scene.add(palmGroup);

const signMat = new THREE.MeshStandardMaterial({
  map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 1.35, roughness: 0.65, metalness: 0.0
});
const awningMat = new THREE.MeshStandardMaterial({ color: 0x8c1c1c, roughness: 0.85 });
const balconyMat = new THREE.MeshStandardMaterial({ color: 0x9a9689, roughness: 0.9 });
const railMat = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.6, metalness: 0.5 });
const laundryColors = [0xd94f5c, 0xe8e4dc, 0x4b6fd6, 0xe0c04a, 0x3fa38a, 0x9a6fc4];
const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.85, emissive: 0x332211, emissiveIntensity: 0.5 });

// lit windows: one 2x2 atlas of window variants, drawn as instanced quads. Four draw calls for a
// whole street of them. Every cell carries a dark reveal, so mip bleeding between cells only ever
// mixes frame into frame.
const winAtlas = canvasTex(256, 256, (g) => {
  const C = 128;
  for (let v = 0; v < 4; v++) {
    g.save();
    g.translate((v % 2) * C, Math.floor(v / 2) * C);
    g.fillStyle = '#241a12'; g.fillRect(0, 0, C, C);
    g.fillStyle = '#151a22'; g.fillRect(6, 6, C - 12, C - 12);
    const gl = g.createLinearGradient(0, 10, 0, C - 10);
    if (v === 0) { gl.addColorStop(0, '#ffe2ae'); gl.addColorStop(1, '#ffbe78'); }
    else if (v === 1) { gl.addColorStop(0, '#ffd9a8'); gl.addColorStop(1, '#e8975a'); }
    else if (v === 2) { gl.addColorStop(0, '#ffdca4'); gl.addColorStop(1, '#c98a4c'); }
    else { gl.addColorStop(0, '#2a3644'); gl.addColorStop(1, '#0e131a'); }
    g.fillStyle = gl; g.fillRect(10, 10, C - 20, C - 20);
    if (v === 0) {
      g.fillStyle = '#3a2a1a'; g.fillRect(C / 2 - 3, 10, 6, C - 20); g.fillRect(10, C * 0.46, C - 20, 5);
    } else if (v === 1) {
      g.fillStyle = 'rgba(255,240,210,0.55)'; g.fillRect(12, 12, C * 0.34, C - 24);
      g.fillStyle = 'rgba(120,70,30,0.5)'; g.fillRect(12 + C * 0.34, 12, 5, C - 24);
    } else if (v === 2) {
      for (let y = 14; y < C - 12; y += 11) { g.fillStyle = 'rgba(90,52,20,0.5)'; g.fillRect(11, y, C - 22, 5); }
    } else {
      g.strokeStyle = 'rgba(120,150,180,0.35)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(18, C - 22); g.lineTo(C * 0.62, 16); g.stroke();
    }
    g.strokeStyle = '#3a2c1e'; g.lineWidth = 7; g.strokeRect(3.5, 3.5, C - 7, C - 7);
    g.restore();
  }
});
const winMat = new THREE.MeshBasicMaterial({ map: winAtlas, side: THREE.DoubleSide });
const windowPlacements = [];
const windowMeshes = [];

// deterministic value hash: placement detail without touching the rnd() stream that lays out the street
function hash2(a, b) { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }

// floor ledges, AC units and roof clutter all share one instanced box
const ledgePlacements = [];
const ledgeColors = { ledge: 0x7a7568, ac: 0xa8a396, roof: 0x5c584e, tank: 0x8e8a7e };
const LEDGE_C = new THREE.Color();
function pushBox(seg, x, y, z, ry, w, h, d, col) {
  LEDGE_C.setHex(col);
  ledgePlacements.push({ seg, x, y, z, ry, w, h, d, r: LEDGE_C.r, g: LEDGE_C.g, b: LEDGE_C.b });
}

const FACES = [
  { nx: -1, nz: 0, rot: -Math.PI / 2 },
  { nx: 1, nz: 0, rot: Math.PI / 2 },
  { nx: 0, nz: -1, rot: Math.PI },
  { nx: 0, nz: 1, rot: 0 }
];

function addWindows(p, pf) {
  const ext = Math.max(pf.size.x, pf.size.z) || 1;
  const s = p.w / ext;
  const halfX = (pf.size.x * s) / 2, halfZ = (pf.size.z * s) / 2;
  const floorH = pf.size.y * s;
  const c = Math.cos(p.ry), sn = Math.sin(p.ry);
  const floorY = p.y * floorH;
  // every local face whose world normal points at the road (-x) or at the camera (+z)
  for (let f = 0; f < 4; f++) {
    const F = FACES[f];
    const wnx = F.nx * c + F.nz * sn;
    const wnz = -F.nx * sn + F.nz * c;
    if (!(wnx * (p.inward || -1) > 0.35 || wnz > 0.35)) continue;
    const alongHalf = F.nx !== 0 ? halfZ : halfX;
    const outHalf = F.nx !== 0 ? halfX : halfZ;
    const span = alongHalf * 2 - 0.8;
    if (span < 1.3) continue;
    const n = Math.max(2, Math.min(6, Math.round(span / 1.75)));
    const step = span / n;
    const rot = F.rot + p.ry;
    // face centre in world space, used for ledges and AC units
    const fcx = F.nx !== 0 ? F.nx * outHalf : 0;
    const fcz = F.nx !== 0 ? 0 : F.nz * outHalf;
    const fx = p.x + fcx * c + fcz * sn, fz = p.z - fcx * sn + fcz * c;
    // a thin ledge under the floor line: this is what stops a facade reading as a bare box
    if (p.y > 0) {
      pushBox(p.seg, fx + wnx * 0.14, floorY + 0.05, fz + wnz * 0.14, rot,
        alongHalf * 2 - 0.3, 0.16, 0.34, ledgeColors.ledge);
    }
    for (let i = 0; i < n; i++) {
      const t = -alongHalf + 0.4 + step * (i + 0.5);
      const lx = F.nx !== 0 ? F.nx * (outHalf + 0.07) : t;
      const lz = F.nx !== 0 ? t : F.nz * (outHalf + 0.07);
      const wx = p.x + lx * c + lz * sn;
      const wz = p.z - lx * sn + lz * c;
      const hv = hash2(wx * 1.7 + wz * 3.1, p.y * 2.3 + i * 0.7);
      const v = hv < 0.40 ? 3 : hv < 0.58 ? 2 : hv < 0.78 ? 1 : 0;
      windowPlacements.push({
        seg: p.seg, x: wx, y: floorY + floorH * 0.55, z: wz, ry: rot,
        w: Math.min(1.15, step * 0.62), h: Math.min(1.45, floorH * 0.40), v, hv
      });
    }
    // ground floor on the road side: a lit shop window and a doorway under the sign
    if (p.y === 0 && wnx * (p.inward || -1) > 0.35 && span > 3.2) {
      const lx = F.nx !== 0 ? F.nx * (outHalf + 0.09) : 0;
      const lz = F.nx !== 0 ? 0 : F.nz * (outHalf + 0.09);
      const wx = p.x + lx * c + lz * sn, wz = p.z - lx * sn + lz * c;
      windowPlacements.push({
        seg: p.seg, x: wx, y: 1.95, z: wz, ry: rot,
        w: Math.min(3.6, span * 0.62), h: 1.85, v: 0, hv: 0.9, shop: true
      });
      const dOff = Math.min(3.6, span * 0.62) * 0.5 + 0.95;
      const dlx = F.nx !== 0 ? F.nx * (outHalf + 0.07) : dOff;
      const dlz = F.nx !== 0 ? dOff : F.nz * (outHalf + 0.07);
      windowPlacements.push({
        seg: p.seg, x: p.x + dlx * c + dlz * sn, y: 1.35, z: p.z - dlx * sn + dlz * c, ry: rot,
        w: 1.15, h: 2.5, v: 3, hv: 0.2
      });
    }
    // one AC unit per face on about half the floors, tucked below the window line
    const ha = hash2(fx * 2.1, fz * 1.3 + p.y * 0.9);
    if (ha < 0.55 && p.y > 0) {
      const t = -alongHalf + 0.7 + (alongHalf * 2 - 1.4) * hash2(fz * 0.7, fx * 1.9 + p.y);
      const lx = F.nx !== 0 ? F.nx * (outHalf + 0.24) : t;
      const lz = F.nx !== 0 ? t : F.nz * (outHalf + 0.24);
      pushBox(p.seg, p.x + lx * c + lz * sn, floorY + floorH * 0.2, p.z - lx * sn + lz * c, rot,
        0.68, 0.52, 0.4, ha < 0.2 ? ledgeColors.roof : ledgeColors.ac);
    }
  }
  // roof clutter: a water tank and a couple of boxes on the top floor only
  if (p.top) {
    const roofY = floorY + floorH;
    const hx0 = (hash2(p.x, p.z) - 0.5) * halfX * 0.9;
    const hz0 = (hash2(p.z, p.x) - 0.5) * halfZ * 0.9;
    pushBox(p.seg, p.x + hx0, roofY + 0.62, p.z + hz0, p.ry, 1.05, 1.25, 1.05, ledgeColors.tank);
    for (let k = 0; k < 2; k++) {
      const a = hash2(p.x + k * 3.7, p.z - k * 2.3);
      pushBox(p.seg, p.x + (a - 0.5) * halfX * 1.2, roofY + 0.22, p.z + (hash2(p.z + k, p.x) - 0.5) * halfZ * 1.2,
        p.ry + a, 0.7 + a * 0.4, 0.45, 0.6, ledgeColors.roof);
    }
  }
}

const glowTex = (function () {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,220,170,0.55)');
  grd.addColorStop(1, 'rgba(255,180,90,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const glowPlacements = [];
let glowPoints = null;

const streakMat = new THREE.MeshBasicMaterial({
  map: glowTex, color: 0xffb060, transparent: true, opacity: 0.30,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
});

function addGlow(x, y, z, size, color, seg) {
  glowPlacements.push({ seg, x, y, z, size, color: color || 0xffc070, i: glowPlacements.length });
}

// every lamp and sign halo in one Points cloud: one draw call instead of one sprite each
function buildLampStreaks() {
  const geo = new THREE.PlaneGeometry(1.7, 10);
  geo.rotateX(-Math.PI / 2);
  glowPlacements.forEach((g) => {
    if (g.y < 5) return;
    const q = geo.clone();
    _m4.makeRotationY(0);
    _m4.setPosition(g.x, 0.06, g.z + 2.6);
    q.applyMatrix4(_m4);
    staticProps.push({ seg: g.seg, mat: streakMat, geo: q });
  });
}

function buildGlowPoints() {
  const n = glowPlacements.length;
  if (!n) return;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const c = new THREE.Color();
  glowPlacements.forEach((g) => {
    pos[g.i * 3] = g.x; pos[g.i * 3 + 1] = g.y; pos[g.i * 3 + 2] = g.z;
    c.setHex(g.color); col[g.i * 3] = c.r; col[g.i * 3 + 1] = c.g; col[g.i * 3 + 2] = c.b;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  const mat = new THREE.PointsMaterial({
    map: glowTex, size: 6.2, sizeAttenuation: true, transparent: true, opacity: 0.34, fog: false,
    blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true
  });
  glowPoints = new THREE.Points(geo, mat);
  glowPoints.frustumCulled = false;
  scene.add(glowPoints);
}

const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc070, emissiveIntensity: 1.45, roughness: 0.4 });
// P4: a lamp head passing within a couple of units of the camera filled the frame at emissive 3.2 and
// AgX clipped it to a flat white slab. Dim the lit colour by view distance so a close head reads as a
// dark housing; lamps beyond 16 units are untouched.
lampHeadMat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
    'float nearK = mix(0.06, 1.0, smoothstep(2.5, 16.0, length(vViewPosition)));\n  outgoingLight *= nearK;\n  #include <opaque_fragment>');
};
lampHeadMat.customProgramCacheKey = () => 'ozza-lamphead-nearfade';
const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.95 });
const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x1e4a2c, roughness: 0.9, side: THREE.DoubleSide });

// static props are merged per segment + material so the whole street costs a handful of draw calls
const staticProps = [];
const staticMeshes = [];
const _m4 = new THREE.Matrix4();
const _eu = new THREE.Euler();

function addStatic(geo, mat, seg, x, y, z, ry) {
  _m4.makeRotationY(ry || 0);
  _m4.setPosition(x, y, z);
  geo.applyMatrix4(_m4);
  staticProps.push({ seg, mat, geo });
}

function buildStaticProps() {
  const matId = new Map();
  staticProps.forEach((p) => { if (!matId.has(p.mat)) matId.set(p.mat, matId.size); });
  const groups = new Map();
  staticProps.forEach((p) => {
    const key = p.seg + '|' + matId.get(p.mat);
    let g = groups.get(key);
    if (!g) { g = { seg: p.seg, mat: p.mat, geos: [] }; groups.set(key, g); }
    g.geos.push(p.geo);
  });
  groups.forEach((g) => {
    const merged = g.geos.length === 1 ? g.geos[0] : mergeGeometries(g.geos, false);
    if (!merged) return;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, g.mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    staticMeshes.push({ seg: g.seg, mesh });
  });
  staticProps.length = 0;
}

function addPalm(x, y, z, h, seg) {
  addStatic(new THREE.CylinderGeometry(0.16, 0.26, h, 7), palmTrunkMat, seg, x, y + h / 2, z, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const fg = new THREE.ConeGeometry(0.34, 2.6, 4);
    fg.scale(1, 1, 0.3);
    _eu.set(Math.cos(a) * 1.1, -a, Math.sin(a) * 1.1);
    _m4.makeRotationFromEuler(_eu);
    _m4.setPosition(x + Math.cos(a) * 1.0, y + h + 0.1, z + Math.sin(a) * 1.0);
    fg.applyMatrix4(_m4);
    staticProps.push({ seg, mat: palmLeafMat, geo: fg });
  }
}

function makePalm(h) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e4a2c, roughness: 0.9, side: THREE.DoubleSide });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, h, 7), trunkMat);
  trunk.position.y = h / 2;
  trunk.castShadow = true;
  g.add(trunk);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.6, 4), leafMat);
    frond.position.set(Math.cos(a) * 1.0, h + 0.1, Math.sin(a) * 1.0);
    frond.rotation.set(Math.cos(a) * 1.1, -a, Math.sin(a) * 1.1);
    frond.scale.set(1, 1, 0.3);
    frond.castShadow = true;
    g.add(frond);
  }
  return g;
}

function buildSegment(seg) {
  const baseZ = -seg * SEG_LEN;
  let z = baseZ - 6;
  while (z > baseZ - SEG_LEN + 4) {
    const type = 'building-small-' + 'abcd'[Math.floor(rnd() * 4)];
    const w = 9 + rnd() * 4.5;
    const floors = 2 + Math.floor(rnd() * 3);
    const x = ROAD_HALF + 6 + w / 2 + rnd() * 3;
    const ry = (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.1;
    for (let f = 0; f < floors; f++) {
      const pl = { seg, type, x, z, y: f, w, ry, top: f === floors - 1 };
      blockPlacements.push(pl);
      if (prefabs[type]) addWindows(pl, prefabs[type]);
    }
    for (let f = 1; f < Math.min(floors, 4); f++) {
      const by = 3.0 + f * 3.4;
      balconyPlacements.push({ seg, x: x - w / 2 - 0.5, y: by, z: z - 1.2 });
      if (rnd() < 0.7) {
        for (let k = 0; k < 2 + Math.floor(rnd() * 2); k++) {
          laundryPlacements.push({
            seg, x: x - w / 2 - 1.0, y: by + 0.6, z: z - 2.4 + k * 1.1,
            color: laundryColors[Math.floor(rnd() * laundryColors.length)]
          });
        }
      }
    }
    const cell = Math.floor(rnd() * 32);
    addStatic(signGeoFor(cell, 4.6, 1.5), signMat, seg, x - w / 2 - 0.35, 4.15, z - 1.2, -Math.PI / 2);
    // a projecting sign hanging over the pavement, seen edge-on down the street
    const cell2 = Math.floor(hash2(x * 3.3, z * 5.1) * 32);
    addStatic(signGeoFor(cell2, 2.9, 0.95), signMat, seg, x - w / 2 - 1.15, 5.55, z - 2.9, 0);
    addStatic(new THREE.BoxGeometry(2.4, 0.07, 0.07), railMat, seg, x - w / 2 - 1.0, 6.1, z - 2.9, 0);

    addStatic(new THREE.BoxGeometry(1.5, 0.16, 5.2), awningMat, seg, x - w / 2 - 0.75, 3.25, z - 1.2, 0);

    addGlow(x - w / 2 - 0.6, 4.15, z - 1.2, 3.6, 0xffb066, seg);

    z -= 12 + rnd() * 5;
  }
  let z2 = baseZ - 4;
  while (z2 > baseZ - SEG_LEN + 4) {
    const type = 'building-small-' + 'abcd'[Math.floor(rnd() * 4)];
    const floors = 3 + Math.floor(rnd() * 4);
    const x = ROAD_HALF + 26 + rnd() * 22;
    for (let f = 0; f < floors; f++) {
      const pl = { seg, type, x, z: z2, y: f, w: 14, ry: Math.PI * 0.25 * Math.floor(rnd() * 4), top: f === floors - 1 };
      blockPlacements.push(pl);
      if (prefabs[type]) addWindows(pl, prefabs[type]);
    }
    z2 -= 15 + rnd() * 6;
  }
  let z3 = baseZ - 8;
  while (z3 > baseZ - SEG_LEN) {
    const type = 'building-small-' + 'abcd'[Math.floor(rnd() * 4)];
    const floors = 2 + Math.floor(rnd() * 4);
    const x = -(ROAD_HALF + 120 + rnd() * 40);
    for (let f = 0; f < floors; f++) {
      const pl = { seg, type, x, z: z3, y: f, w: 26, ry: rnd() * 6.28, top: f === floors - 1, inward: 1 };
      blockPlacements.push(pl);
      if (prefabs[type]) addWindows(pl, prefabs[type]);
    }
    z3 -= 22;
  }
  for (let i = 0; i < 4; i++) {
    const pz = baseZ - 6 - i * 11 - rnd() * 3;
    addPalm(-(ROAD_HALF + 2.4) + rnd() * 2.2, 0.42, pz, 3.2 + rnd() * 2.2, seg);
  }
  for (let i = 0; i < 2; i++) {
    const fz = baseZ - 12 - i * 24;
    addStatic(new THREE.CylinderGeometry(0.07, 0.07, 6.4, 6), railMat, seg, -(ROAD_HALF + 5.4), 3.6, fz, 0);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.45, 8, 1), flagMat);
    flag.position.set(-(ROAD_HALF + 5.4) + 1.2, 5.6, fz);
    scene.add(flag);
    flagMeshes.push({ mesh: flag, seg, ox: flag.position.x, oy: flag.position.y, oz: flag.position.z, base: flag.position.x });
  }
  const poolTex = radialTex('rgba(255,196,124,0.55)', 'rgba(255,150,60,0.10)');
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 4; i++) {
    const lz = baseZ - 5 - i * 12;
    for (let s = -1; s <= 1; s += 2) {
      addStatic(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 8), railMat, seg, s * (ROAD_HALF - 0.9), 3.8, lz, 0);
      addStatic(new THREE.BoxGeometry(1.6, 0.16, 0.3), railMat, seg, s * (ROAD_HALF - 1.7), 7.45, lz, 0);
      addStatic(new THREE.BoxGeometry(0.34, 0.13, 0.26), lampHeadMat, seg, s * (ROAD_HALF - 2.3), 7.35, lz, 0);
      addGlow(s * (ROAD_HALF - 2.3), 7.3, lz, 2.4, 0xffb268, seg);
      addStatic(new THREE.PlaneGeometry(13, 8).rotateX(-Math.PI / 2), poolMat, seg, s * (ROAD_HALF - 3.4), 0.04, lz + 1.5, 0);
    }
  }
}


// ====================================================================== PATCH P2: street crowd
// Pedestrians on both pavements plus a few figures on right-hand balconies. One InstancedMesh, one draw call,
// no lights, no per-figure materials. Each figure is a flat card from a generated 8x4 atlas
// (8 poses x 4 figure types). Cards are alpha-tested so there is no sorting. Feet sit exactly on the pavement top
// (y = 0.42) so nothing floats. Nothing is ever placed on the road (|x| < 14.4) or above the pavement, and
// nothing moves across the road, so a child never reads a figure as an obstacle.
const CROWD = (function () {
  const COLS = 8, ROWS = 4, CW = 64, CH = 96;
  const N = isMobile ? 30 : 46;          // pavement walkers
  const NB_MAX = 14;                     // balcony figures (taken from balconyPlacements on first update)
  const SPAN = 300;                      // recycle length, fog hides the far end
  const PAVE_TOP = 0.42;
  const H_ADULT = 2.3, H_CHILD = 1.5;    // phone portrait FOV is narrow, so figures are drawn a little large
  // pose columns: 0 idle, 1 idle b, 2 walk a, 3 walk b, 4 look up, 5 point, 6 cheer, 7 wave
  const cv = document.createElement('canvas'); cv.width = COLS * CW; cv.height = ROWS * CH;
  const g = cv.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  function limb(x1, y1, x2, y2, w, col) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  function figure(cx, cy, pose, type, col, dx) {
    // cx, cy = cell origin (top-left); dx shifts the whole figure (used for the warm rim pass)
    const mx = cx + CW / 2 + dx, top = cy;
    const kid = type === 2;
    const sc = kid ? 0.72 : 1.0;
    const feet = top + CH - 4, hipY = feet - 34 * sc, shY = hipY - 26 * sc, headY = shY - 13 * sc - (pose === 4 ? 2 : 0);
    const lean = pose === 4 ? -2 : 0;
    // legs
    const stride = pose === 2 ? 8 : pose === 3 ? -8 : 2;
    limb(mx, hipY, mx - stride * sc, feet, 6 * sc, col);
    limb(mx, hipY, mx + stride * sc, feet, 6 * sc, col);
    // torso
    limb(mx + lean, shY, mx, hipY, 11 * sc, col);
    // arms (hand targets)
    let L = [-9, 22], R = [9, 22];
    if (pose === 2) { L = [-8, 18]; R = [10, 26]; }
    if (pose === 3) { L = [-10, 26]; R = [8, 18]; }
    if (pose === 5) { R = [24, -4]; }
    if (pose === 6) { L = [-17, -20]; R = [17, -20]; }
    if (pose === 7) { R = [15, -22]; }
    if (type === 1 && pose >= 4) { L = [-12, -12]; R = [12, -12]; } // umbrella people raise the umbrella
    const sx = mx + lean;
    limb(sx - 4 * sc, shY + 2, sx - 4 * sc + L[0] * sc, shY + L[1] * sc, 4.5 * sc, col);
    limb(sx + 4 * sc, shY + 2, sx + 4 * sc + R[0] * sc, shY + R[1] * sc, 4.5 * sc, col);
    // head
    g.fillStyle = col; g.beginPath(); g.arc(mx + lean, headY, 7.5 * sc, 0, Math.PI * 2); g.fill();
    if (type === 1) { // umbrella canopy
      const uy = (pose >= 4 ? headY - 12 : headY - 7) * 1;
      g.beginPath(); g.arc(mx, uy, 25, Math.PI, 0); g.closePath(); g.fill();
      limb(mx, uy, mx, shY + 8, 2, col);
    }
    if (type === 3) { // shoulder bag
      g.fillRect(mx + 5, hipY - 12, 11, 13);
    }
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    figure(c * CW, r * CH, c, r, 'rgba(255,176,96,0.55)', 1.6);   // warm rim from the street lamps
    figure(c * CW, r * CH, c, r, '#15161d', 0);                    // dark silhouette
  }
  const atlas = new THREE.CanvasTexture(cv);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.minFilter = THREE.LinearFilter; atlas.generateMipmaps = false; // no bleeding between cells
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const cellAttr = new THREE.InstancedBufferAttribute(new Float32Array((N + NB_MAX) * 2), 2);
  cellAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCell', cellAttr);
  const mat = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = (vMapUv + aCell) * vec2(' + (1 / COLS).toFixed(6) + ', ' + (1 / ROWS).toFixed(6) + ');\n#endif');
  };
  mat.customProgramCacheKey = () => 'ozza-crowd';
  const mesh = new THREE.InstancedMesh(geo, mat, N + NB_MAX);
  mesh.frustumCulled = false;
  mesh.count = N;
  scene.add(mesh);

  const people = [];
  function place(p, first) {
    const left = p.side < 0;
    p.x = (left ? -1 : 1) * (14.6 + Math.random() * 3.6);              // pavement is x 13.2..19.6, edges kept clear
    p.z = first ? 14 - Math.random() * SPAN : -SPAN + 14 - Math.random() * 20;
    p.type = Math.floor(Math.random() * 4);
    p.h = p.type === 2 ? H_CHILD : H_ADULT;
    p.walk = Math.random() < 0.5 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.8); // u/s along the pavement
    p.phase = Math.random() * 10;
    p.trait = Math.random();
    p.hop = 0;
  }
  for (let i = 0; i < N; i++) { const p = { side: i % 2 ? 1 : -1, col: -1 }; place(p, true); people.push(p); }
  // groups of two or three near each other, as people actually stand
  for (let i = 2; i < N; i += 5) { people[i].z = people[i - 1].z - 1.1; people[i].x = people[i - 1].x + (people[i - 1].x > 0 ? 1 : -1) * 0.9; people[i].side = people[i - 1].side; }

  const balc = [];
  let balcReady = false;
  const _o = new THREE.Object3D();

  const C = {
    mesh, people, balc, t: 0, excite: 0, alert: 0,
    // P3 replaces this. Returns a pose column 0..7 to force, or -1 for the default idle/walk loop.
    react: function (p, z) {
      if (C.excite > 0) return (((C.t * 5 + p.phase * 3) | 0) % 2) ? 6 : 7;
      if (C.alert > 0) return p.trait < 0.5 ? 4 : 5;
      if (state !== 'playing') return -1;
      if (z < -45 || z > 22) return -1;
      if (z < -14) return p.trait < 0.55 ? 4 : 5;
      if (z < 8) return p.trait < 0.7 ? 6 : 7;
      return p.trait < 0.5 ? 7 : 6;
    }
  };

  C.update = function (dt, adv) {
    if (C.excite > 0) C.excite = Math.max(0, C.excite - dt);
    if (C.alert > 0) C.alert = Math.max(0, C.alert - dt);
    C.t += dt;
    if (C.excite > 0) C.excite -= dt;
    if (C.alert > 0) C.alert -= dt;
    if (!balcReady && balconyPlacements.length) {
      balcReady = true;
      const step = Math.max(1, Math.floor(balconyPlacements.length / NB_MAX));
      for (let i = 0; i < balconyPlacements.length && balc.length < NB_MAX; i += step) {
        const bp = balconyPlacements[i];
        balc.push({ bp, side: bp.x < 0 ? -1 : 1, type: i % 4 === 1 ? 0 : i % 4, h: H_ADULT * 0.9, phase: (i * 1.7) % 10, trait: ((i * 0.37) % 1), walk: 0, hop: 0, col: -1, balcony: true });
      }
      mesh.count = N + balc.length;
    }
    const all = people.length + balc.length;
    for (let i = 0; i < all; i++) {
      const p = i < N ? people[i] : balc[i - N];
      let x, y, z;
      if (p.balcony) {
        z = p.bp.z + segZ[p.bp.seg]; x = p.bp.x; y = p.bp.y + 0.07; // standing on top of the balcony slab
      } else {
        p.z += adv + p.walk * dt;
        if (p.z > 14) place(p, false);
        else if (p.z < -SPAN + 6) p.z += SPAN - 12;
        x = p.x; z = p.z; y = PAVE_TOP;
      }
      let col = C.react(p, z);
      if (col < 0) {
        const moving = !p.balcony && p.walk !== 0;
        col = moving ? 2 + ((C.t * 4.5 + p.phase) | 0) % 2 : ((C.t * 1.1 + p.phase) | 0) % 2;
      }
      const hop = (col === 6 || col === 7) ? Math.abs(Math.sin(C.t * 9 + p.phase)) * (C.excite > 0 ? 0.22 : 0.1) : 0;
      if (p.col !== col) { p.col = col; cellAttr.setXY(i, col, ROWS - 1 - p.type); cellAttr.needsUpdate = true; }
      let k = 1;                                       // scale in over the first 30 units so nothing pops in
      if (!p.balcony) k = Math.min(1, Math.max(0, (z + SPAN - 6) / 30));
      if (z > 12) k = 0;                               // hidden once behind the camera
      _o.position.set(x, y + hop, z);
      _o.rotation.set(0, -0.6 * Math.sign(x), 0);     // turned a little toward the road
      _o.scale.set(p.h * (CW / CH) * k, p.h * k, 1);
      _o.updateMatrix();
      mesh.setMatrixAt(i, _o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  // balcony figures use p.type directly; type index 0..3 with 1 = umbrella is fine on a balcony too
  return C;
})();
function updateCrowd(dt, adv) { CROWD.update(dt, adv); }
// ====================================================================== end PATCH P2


// ------------------------------------------------------------- the hero
const hero = new THREE.Group();
hero.scale.setScalar(1.75);
let heroTextured = false, heroBones = null;

// contact shadow under the hero: a soft dark blob that spreads and fades with height
const blobTex = (function () {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(0.25, 'rgba(0,0,0,0.40)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  grd.addColorStop(0.75, 'rgba(0,0,0,0.07)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
// Rain: falling streaks in the air over the whole street
const RAIN_VISIBLE = true;
let rainPoints = null, rainVel = null;
if (RAIN_VISIBLE) {
  const N = isMobile ? 1500 : 2600;
  const streakTex = canvasTex(16, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(198,220,255,0)');
    grd.addColorStop(0.45, 'rgba(214,232,255,0.9)');
    grd.addColorStop(1, 'rgba(198,220,255,0)');
    g.fillStyle = grd; g.fillRect(w * 0.38, 0, w * 0.24, h);
  }, 1, 1);
  const rg2 = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  rainVel = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * 24;
    pos[i * 3 + 1] = Math.random() * 24;
    pos[i * 3 + 2] = -Math.random() * 130;
    rainVel[i] = 30 + Math.random() * 22;
  }
  rg2.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  rainPoints = new THREE.Points(rg2, new THREE.PointsMaterial({
    map: streakTex, color: 0xcfe0ff, size: 1.05, transparent: true, opacity: 0.6,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  }));
  rainPoints.frustumCulled = false;
  rainPoints.rotation.z = 0.16;
  scene.add(rainPoints);
}

const heroBlob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.62 }));
heroBlob.rotation.x = -Math.PI / 2;
heroBlob.position.y = 0.05;
heroBlob.renderOrder = 2;
scene.add(heroBlob);
const heroRim = new THREE.PointLight(0xc9d8ff, 195, 14, 2);
heroRim.position.set(0, 3.2, -2.6);
if (true) scene.add(heroRim);
scene.add(hero);
const NAVY = 0x1b2a5e, RED = 0xb3151f, GOLD = 0xf2b93c, SKIN = 0xd9a066;
const matNavy = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.55, metalness: 0.15, emissive: 0x1d2f6e, emissiveIntensity: 0.85 });
const matRed = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.6, metalness: 0.05, emissive: 0x2a0507, emissiveIntensity: 1 });
const matGold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.34, metalness: 0.45, emissive: 0x4a3208, emissiveIntensity: 0.7 });
const matSkin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.75, emissive: 0x2a1a12, emissiveIntensity: 0.35 });
const matHair = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 0.9 });
const capeTex = (function () {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#8f1220'); grd.addColorStop(0.55, '#a3141f'); grd.addColorStop(1, '#6d0d16');
  g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
  // cloth: soft vertical folds, then a weave, so the cape stops reading as a painted cylinder
  for (let i = 0; i < 7; i++) {
    const x = 26 + i * 72 + (i % 2) * 12;
    const w = 34 + (i % 3) * 16;
    const fg = g.createLinearGradient(x - w, 0, x + w, 0);
    fg.addColorStop(0, 'rgba(0,0,0,0)');
    fg.addColorStop(0.42, 'rgba(0,0,0,0.20)');
    fg.addColorStop(0.5, 'rgba(0,0,0,0.28)');
    fg.addColorStop(0.62, 'rgba(255,150,140,0.10)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fg; g.fillRect(x - w, 0, w * 2, 512);
  }
  for (let y = 0; y < 512; y += 3) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, y, 512, 1); }
  for (let x = 0; x < 512; x += 3) { g.fillStyle = 'rgba(255,200,190,0.045)'; g.fillRect(x, 0, 1, 512); }
  // gold hem along the bottom edge
  g.fillStyle = '#c99a2e'; g.fillRect(0, 486, 512, 26);
  g.fillStyle = '#f2c65c'; g.fillRect(0, 486, 512, 6);
  // the O
  g.strokeStyle = '#f2b93c'; g.lineWidth = 17;
  g.beginPath(); g.arc(256, 150, 54, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,236,180,0.55)'; g.lineWidth = 4;
  g.beginPath(); g.arc(256, 150, 54, -2.5, -1.2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const matCape = new THREE.MeshStandardMaterial({ map: capeTex, color: 0xffffff, roughness: 0.74, side: THREE.DoubleSide, emissive: 0x1c0508, emissiveIntensity: 0.45 });

// suit cloth: a fine woven weave, used as both colour modulation and bump, so the body stops
// reading as one smooth tinted surface. Tiles, so it does not depend on the rig's UV layout.
const suitTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(180,186,196,0.55)'; g.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(196,202,212,0.40)'; g.fillRect(x, 0, 1, h); }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = 'rgba(150,156,168,' + (0.1 + Math.random() * 0.25).toFixed(2) + ')';
    g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
  }
}, 6, 6);

// ---- hero rim: a fresnel term patched into the hero's own materials, so his silhouette catches the
// street light from any angle. No extra draw calls and no extra light.
function applyHeroRim(m, strength) {
  if (!m || m.__rim) return m;
  m.__rim = true;
  const u = { uRimWarm: { value: new THREE.Color(0xffc286) }, uRimCool: { value: new THREE.Color(0x93b8ff) }, uRimSt: { value: strength === undefined ? 0.5 : strength } };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRimWarm = u.uRimWarm;
    shader.uniforms.uRimCool = u.uRimCool;
    shader.uniforms.uRimSt = u.uRimSt;
    if (shader.fragmentShader.indexOf('#include <emissivemap_fragment>') < 0) return;
    shader.fragmentShader = 'uniform vec3 uRimWarm;\nuniform vec3 uRimCool;\nuniform float uRimSt;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n' +
      '  vec3 vnR = normalize(vNormal);\n' +
      '  float frR = pow(1.0 - clamp(dot(vnR, normalize(vViewPosition)), 0.0, 1.0), 3.0);\n' +
      '  totalEmissiveRadiance += uRimWarm * frR * uRimSt + uRimCool * frR * max(0.0, vnR.y) * uRimSt * 0.55;\n');
  };
  m.customProgramCacheKey = () => 'ozza-hero-rim';
  m.needsUpdate = true;
  return m;
}
applyHeroRim(matCape, 0.30);
applyHeroRim(matGold, 0.45);
applyHeroRim(matSkin, 0.5);
applyHeroRim(matHair, 0.7);

const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.42, 6, 12), matNavy);
torso.position.y = 0.02; torso.scale.set(1.15, 1, 0.8);
const chest = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 20), matGold);
chest.position.set(0, 0.12, -0.24);
const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14), matGold);
belt.position.y = -0.32; belt.scale.set(1.1, 1, 0.85);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.235, 20, 16), matSkin);
head.position.y = 0.52;
const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), matHair);
hair.position.set(0, 0.56, 0.02);
const mask = new THREE.Mesh(new THREE.SphereGeometry(0.238, 20, 16, 0, Math.PI * 2, 0.85, 0.62), matNavy);
mask.position.y = 0.52;
const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.25 }));
eyeL.position.set(-0.085, 0.545, -0.205);
const eyeR = eyeL.clone(); eyeR.position.x = 0.085;
const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.3 }));
pupilL.position.set(-0.085, 0.545, -0.232);
const pupilR = pupilL.clone(); pupilR.position.x = 0.085;

function limb(r, len, mat) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
}
const armL = limb(0.085, 0.34, matNavy);
const armR = limb(0.085, 0.34, matNavy);
const handL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), matRed);
const handR = handL.clone();
const legL = limb(0.10, 0.40, matNavy);
const legR = limb(0.10, 0.40, matNavy);
const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.28), matRed);
const bootR = bootL.clone();
const capeGeo = new THREE.CylinderGeometry(0.13, 0.26, 0.85, 16, 8, true, -1.05, 2.1);
const cape = new THREE.Mesh(capeGeo, matCape);
cape.position.set(0, -0.12, 0.02);
const capeBase = capeGeo.attributes.position.array.slice();

const heroParts = [torso, chest, belt, head, hair, mask, eyeL, eyeR, pupilL, pupilR, armL, armR, handL, handR, legL, legR, bootL, bootR, cape];
heroParts.forEach(p=>{ p.frustumCulled = false; });
const heroKey = new THREE.PointLight(0xfff4e2, 118, 9, 2);
heroKey.position.set(0, 1.7, 1.6);
hero.add(heroKey);
heroParts.forEach((m) => { m.castShadow = true; m.receiveShadow = false; hero.add(m); });
armL.position.set(-0.38, 0.18, 0); armR.position.set(0.38, 0.18, 0);
handL.position.set(-0.44, -0.05, 0); handR.position.set(0.44, -0.05, 0);
legL.position.set(-0.15, -0.5, 0); legR.position.set(0.15, -0.5, 0);
bootL.position.set(-0.15, -0.74, -0.04); bootR.position.set(0.15, -0.74, -0.04);

// ------------------------------------------------- rigged hero (Soldier.glb, CC/three.js examples)
let heroMixer = null, heroIdle = null, heroRun = null, heroRunW = 0;
const heroRig = new THREE.Group();
hero.add(heroRig);
const HERO_PBR = new URLSearchParams(location.search).get('hero') === 'pbr';
const HERO_URL = HERO_PBR ? './models/Soldier.glb' : './models/Xbot.glb';
// Q1: the damage blink used to hide the whole hero. Keep his materials so a hit can flash him instead.
const heroMats = [];
new GLTFLoader().load(HERO_URL, (gltf) => {
  const root = gltf.scene;
  let textured = false;
  root.traverse((o) => { if (o.isMesh && o.material && o.material.map) textured = true; });
  renderer.toneMappingExposure = textured ? (isMobile ? 0.94 : 1.02) : 1.18;
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
    const m = o.material;
    if (m && textured) {
      // keep the model's own PBR texture set, just tune it for the night street
      o.material = m.clone();
      // navy-steel tint over the model's own texture: keeps PBR detail, drops the chalk-white look
      o.material.color = new THREE.Color(0.36, 0.42, 0.66);
      o.material.envMapIntensity = 0.55;
      o.material.dithering = true;
      if (o.material.roughness !== undefined) o.material.roughness = Math.max(0.52, o.material.roughness);
      return;
    }
    if (m) {
      o.material = m.clone();
      const nm = (m.name || '').toLowerCase();
      if (nm.includes('joint')) {
        o.material.color.setHex(0xb3151f);
        o.material.emissive = new THREE.Color(0x2a0507);
        o.material.emissiveIntensity = 0.6;
      } else {
        o.material.color.setHex(0x1c2757);
        o.material.emissive = new THREE.Color(0x16244c);
        // the flat uniform emissive was what made the body read as plastic: pull it down and let
        // the key light shape him instead
        o.material.emissiveIntensity = 0.2;
        o.material.roughness = 0.66;
        o.material.metalness = 0.12;
        o.material.map = suitTex;
        o.material.bumpMap = suitTex;
        o.material.bumpScale = 0.035;
      }
    }
  });
  root.traverse((o) => { if (o.isMesh && o.material) applyHeroRim(o.material, textured ? 0.45 : 0.58); });
  const seenMats = new Set();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.emissive || seenMats.has(o.material)) return;
    seenMats.add(o.material);
    heroMats.push({ m: o.material, e: o.material.emissive.clone(), i: o.material.emissiveIntensity || 0 });
  });
  const fix = new THREE.Group();
  fix.add(root);
  root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root);
  let size = box.getSize(new THREE.Vector3());
  if (size.z > size.y * 1.4) { fix.rotation.x = -Math.PI / 2; fix.updateMatrixWorld(true); }
  box = new THREE.Box3().setFromObject(fix);
  size = box.getSize(new THREE.Vector3());
  const scl = 1.9 / (size.y || 1);
  fix.scale.setScalar(scl);
  fix.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(fix);
  const c2 = box.getCenter(new THREE.Vector3());
  fix.position.set(-c2.x, -c2.y, -c2.z);
  fix.rotation.y = textured ? 0 : Math.PI;
  heroRig.add(fix);
  // ---- cartoon proportions (chibi): big head, short limbs, small torso
  const B = {};
  root.traverse((o) => { if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o; });
  heroBones = B; heroTextured = textured; window.__bones = B;
  window.__heroBones = Object.keys(B).length;
  window.__heroTextured = textured;
  if (B.Head && !textured) B.Head.scale.setScalar(1.6);
  if (B.Neck) B.Neck.scale.set(0.75, 0.75, 0.75);
  if (!textured) ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']
    .forEach((n) => { if (B[n]) B[n].scale.set(1, 0.68, 1); });
  if (B.Spine) B.Spine.scale.set(0.9, 0.9, 0.9);
  // the chibi bones shorten the figure; scale the rig back up so the hero keeps the
  // approved on-screen size and the cape still sits at the shoulders
  fix.scale.setScalar(textured ? scl : scl * 1.12);
  fix.updateMatrixWorld(true);
  if (B.Head && !textured) {
    const head = B.Head;
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1d120a, roughness: 0.98 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8, emissive: 0x2a1a12, emissiveIntensity: 0.3 });
    // curly hair: cluster of small spheres on top/back of the skull (head-bone space is cm)
    const curls = [];
    const ring = [[0, 26, -3], [-9, 25, -2], [9, 25, -2], [-15, 19, -4], [15, 19, -4], [-7, 29, -7], [7, 29, -7], [0, 23, -12], [-13, 22, -10], [13, 22, -10], [0, 30, 0], [-7, 27, 6], [7, 27, 6], [0, 17, -14], [-6, 19, -15], [6, 19, -15], [0, 12, -10], [-10, 14, -12], [10, 14, -12], [0, 33, -4], [-4, 31, 5], [4, 31, 5]];
    ring.forEach(([x, y, z]) => {
      const c = new THREE.Mesh(new THREE.SphereGeometry(7.6, 9, 7), hairMat);
      c.position.set(x, y, z); c.castShadow = true; c.frustumCulled = false; curls.push(c); head.add(c);
    });
    // face: eyes + smile on the front of the head
    const eyeW = new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.3 });
    const eyeB = new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.4 });
    [-5.2, 5.2].forEach((x) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(3.1, 10, 8), eyeW);
      e.position.set(x, 7.5, 11.2); e.scale.set(1, 1.15, 0.6); e.frustumCulled = false; head.add(e);
      const p = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6), eyeB);
      p.position.set(x, 7.4, 13.4); p.frustumCulled = false; head.add(p);
    });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.9, 8, 16, Math.PI * 0.9), new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: 0.7 }));
    smile.position.set(0, 2.6, 11.4); smile.rotation.z = Math.PI + 0.15; smile.frustumCulled = false; head.add(smile);
    // skin patch so the face is not armour-coloured
    const facePlate = new THREE.Mesh(new THREE.SphereGeometry(11.2, 14, 12, -0.7, 1.4, 0.7, 1.0), skinMat);
    facePlate.position.set(0, 7, 0); facePlate.frustumCulled = false; head.add(facePlate);
  }
  window.__heroRigInfo = { h: +size.y.toFixed(3), scl: +scl.toFixed(3) };
  // hide the primitive body, keep the cape
  heroParts.forEach((m) => { if (m !== cape) m.visible = false; });
  // dress the cape for the new body
  if (textured) {
    const capeBox = new THREE.Box3().setFromObject(fix);
    const capeH = Math.max(1.2, capeBox.max.y - capeBox.min.y);
    const shoulderY = capeBox.min.y + capeH * 0.80;
    const capeLen = capeH * 0.50;
    const capeK = capeLen / 0.85;
    cape.scale.set(capeK * 0.70, capeK, 0.85 * capeK);
    cape.position.set(0, shoulderY - capeLen * 0.46, 0.26);
    window.__capeFit = { h: +capeH.toFixed(2), shoulderY: +shoulderY.toFixed(2), len: +capeLen.toFixed(2) };
  } else {
    cape.scale.set(1.0, 1.0, 0.85);
    cape.position.set(0, 0.36, 0.30);
    window.__capeFit = { chibi: true };
  }
  // gold O emblem on the chest
  const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.024, 10, 24), matGold);
  emblem.position.set(0, 0.34, -0.2);
  emblem.frustumCulled = false;
  hero.add(emblem);
  const beltRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 8, 20), matGold);
  beltRing.rotation.x = Math.PI / 2; beltRing.position.set(0, -0.02, -0.02); beltRing.frustumCulled = false;
  hero.add(beltRing);
  // animation
  heroMixer = new THREE.AnimationMixer(root);
  const clips = gltf.animations || [];
  const pick = (re) => clips.find((c) => re.test(c.name));
  const idleClip = pick(/idle/i) || clips[0];
  const runClip = pick(/run/i) || pick(/walk/i) || clips[0];
  if (idleClip) { heroIdle = heroMixer.clipAction(idleClip); heroIdle.play(); }
  if (runClip) { heroRun = heroMixer.clipAction(runClip); heroRun.play(); heroRun.setEffectiveWeight(0); }
}, undefined, (e) => console.warn('hero rig failed', e));


// ------------------------------------------------------------- entities
const ringGeo = new THREE.TorusGeometry(1.45, 0.17, 10, 36);
const ringMat = new THREE.MeshStandardMaterial({ color: 0xffcf5e, emissive: 0xffa41f, emissiveIntensity: 2.1, roughness: 0.25, metalness: 0.5 });
const rings = [];
// R6: a soft additive halo so a ring reads as a glowing gold target against the night sky, not a
// pale outline. One shared texture + one shared material for all 14 rings.
const ringHaloMat = new THREE.SpriteMaterial({ map: radialTex('rgba(255,206,110,0.85)', 'rgba(255,150,40,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 });
for (let i = 0; i < 14; i++) {
  const m = new THREE.Mesh(ringGeo, ringMat);
  m.castShadow = true;
  m.visible = false;
  const halo = new THREE.Sprite(ringHaloMat);
  halo.scale.set(6.0, 6.0, 1);
  m.add(halo);
  scene.add(m);
  rings.push({ mesh: m, x: 0, y: 0, z: 0, spin: 0, live: false });
}

const droneProto = new THREE.Group();
(function () {
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0x2b2140, roughness: 0.45, metalness: 0.65 }));
  body.castShadow = true;
  droneProto.add(body);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2010, emissiveIntensity: 3.4 }));
  eye.position.set(0, 0, -0.5);
  droneProto.add(eye);
  for (let i = 0; i < 2; i++) {
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x8fa4c8, transparent: true, opacity: 0.55, roughness: 0.4 }));
    rotor.position.set(i ? 0.6 : -0.6, 0.12, 0);
    rotor.name = 'rotor';
    droneProto.add(rotor);
  }
})();
const drones = [];
for (let i = 0; i < 6; i++) {
  const d = droneProto.clone(true);
  d.visible = false;
  scene.add(d);
  drones.push({ obj: d, x: 0, y: 0, z: 0, ph: 0, amp: 1, live: false });
}

// ---- Dr. Zalam himself: the boss at the end of the run
const bossObj = new THREE.Group();
bossObj.visible = false;
scene.add(bossObj);
(function () {
  const robeMat = new THREE.MeshStandardMaterial({ color: 0x2b1440, roughness: 0.75, emissive: 0x24083c, emissiveIntensity: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x6a2fa8, roughness: 0.5, emissive: 0x4a1a7a, emissiveIntensity: 1.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e6, roughness: 0.65 });
  const robe = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.9, 12), robeMat);
  robe.position.y = -0.45; robe.castShadow = true; bossObj.add(robe);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), robeMat);
  chest.position.y = 1.05; bossObj.add(chest);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 14), skinMat);
  head.position.y = 1.85; bossObj.add(head);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.74, 1.15, 14), trimMat);
  hood.position.y = 2.34; bossObj.add(hood);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b7a });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
    e.position.set(sx * 0.18, 1.9, 0.44); bossObj.add(e);
  }
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 8, 16), trimMat);
  badge.position.set(0, 1.12, 0.58); bossObj.add(badge);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(190,90,255,0.85)', 'rgba(120,20,220,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  glow.scale.setScalar(4.8); glow.position.y = 0.5; bossObj.add(glow);
})();
const boss = { live: false, done: false, hp: 0, maxHp: 130, x: 0, y: 6, z: -80, laserCd: 2.6, flash: 0 };
const bossLasers = [];
const laserGeo = new THREE.SphereGeometry(0.3, 10, 8);
const laserMat = new THREE.MeshBasicMaterial({ color: 0xff5fa2, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(laserGeo, laserMat);
  m.visible = false; m.frustumCulled = false; scene.add(m);
  bossLasers.push({ obj: m, live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
}

// relit districts: a warm pool of light that switches on when a block comes back
const relitGlows = [];
const relightGroup = new THREE.Group();
scene.add(relightGroup);
function relightDistrict(x, z) {
  const tex = radialTex('rgba(255,214,140,0.60)', 'rgba(255,160,60,0.14)');
  const m = new THREE.Mesh(new THREE.PlaneGeometry(44, 44).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.set(x, 0.07, z);
  relightGroup.add(m);
  relitGlows.push({ mesh: m, t: 0 });
}
function clearRelit() {
  relitGlows.length = 0;
  while (relightGroup.children.length) relightGroup.remove(relightGroup.children[0]);
}

// Oza's own light power: bolts leave his body, with a charge flash at the chest
const bolts = [];
const boltGeo = new THREE.SphereGeometry(0.34, 10, 8);
const boltMat = new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
for (let i = 0; i < 10; i++) {
  const m = new THREE.Mesh(boltGeo, boltMat);
  m.visible = false; m.frustumCulled = false;
  scene.add(m);
  bolts.push({ obj: m, live: false, x: 0, y: 0, z: 0 });
}
// Zizo power-up feathers: hearts, rapid light, full boost
const pickups = [];
const pickupTex = radialTex('rgba(255,246,200,1)', 'rgba(255,180,60,0.25)');
for (let i = 0; i < 3; i++) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0xffd469, emissive: 0xffb020, emissiveIntensity: 1.1, roughness: 0.35 }));
  g.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: pickupTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  halo.scale.setScalar(2.2);
  g.add(halo);
  g.visible = false;
  scene.add(g);
  pickups.push({ obj: g, core, live: false, x: 0, y: 0, z: 0, kind: 0 });
}
const PICKUP_HINTS = [
  'زيزو: ريشة قلب! خدت قلب زيادة.',
  'زيزو: ريشة سرعة! نورك بقى أسرع.',
  'زيزو: ريشة دفعة! التسريع اتملى.'
];

const chargeSprite = new THREE.Sprite(new THREE.SpriteMaterial({
  map: radialTex('rgba(255,248,214,1)', 'rgba(255,196,92,0.35)'),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
}));
chargeSprite.scale.setScalar(0.1);
chargeSprite.visible = false;
scene.add(chargeSprite);
let chargeT = 0;
// S1: the نور button fills as rings are collected. Full = a screen-clearing light burst.
let superT = 0;
function fireSuper() {
  superT = 0; paintSuper();
  fireCd = 0.5;
  flash = 1.0; shake = 1;
  invuln = Math.max(invuln, 0.9);
  const chestY = hy + (heroTextured ? 0.75 : 0.35);
  chargeSprite.position.set(hx, chestY, 0.2);
  chargeSprite.visible = true; chargeT = 0.55;
  let hits = 0;
  for (let i = 0; i < drones.length; i++) {
    const d = drones[i];
    if (!d.live) continue;
    const dy = d.y + Math.sin(time * 2 + d.ph) * d.amp;
    if (d.z < 2 && d.z > -90) {
      d.live = false; d.obj.visible = false;
      score += 25; burst(d.x, dy, d.z, 22); hits += 1;
    }
  }
  if (boss.live) damageBoss(26);
  if (!honk('gaggle', 0.95, 0.5)) tone(660, 0.3, 'triangle', 0.3, 1400);
  showHint('زيزو: نور عزة! ' + (hits > 0 ? hits + ' درون طاروا' : 'الطريق بقى نور'));
}
function fireBolt() {
  if (state !== 'playing' || fireCd > 0) return;
  if (superT >= 1) { fireSuper(); return; }
  const b = bolts.find((q) => !q.live);
  if (!b) return;
  const chestY = hy + (heroTextured ? 0.75 : 0.35);
  b.live = true; b.x = hx; b.y = chestY; b.z = -1.6;
  b.obj.position.set(b.x, b.y, b.z); b.obj.visible = true;
  chargeSprite.position.set(hx, chestY, 0.2);
  chargeSprite.visible = true; chargeT = 0.22;
  fireCd = rapidT > 0 ? 0.13 : 0.30;
  if (!honk('honk-boost', 1.75, 0.34)) tone(900, 0.12, 'sawtooth', 0.16, 320);
}

function updateBossBar() {
  if (!bossBarEl) return;
  const i = bossBarEl.querySelector('i');
  if (i) i.style.width = Math.round(Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp))) * 100) + '%';
}
function spawnBoss() {
  CROWD.alert = 6;
  boss.live = true; boss.done = false;
  boss.maxHp = 120 + level * 45; boss.hp = boss.maxHp;
  boss.x = 0; boss.y = 6.2; boss.z = -70; boss.laserCd = 2.8; boss.flash = 0;
  bossObj.visible = true; bossObj.position.set(boss.x, boss.y, boss.z);
  if (bossBarEl) bossBarEl.classList.add('on');
  updateBossBar();
  showHint('زيزو: د. ظلام نفسه جه! اضرب بنورك يا عزة!');
  if (!honk('gaggle', 0.82, 0.5)) noiseHit(0.3, 0.5);
  burst(boss.x, boss.y, boss.z, 26);
}
function damageBoss(n) {
  if (!boss.live) return;
  boss.hp -= n; boss.flash = 0.22; updateBossBar();
  burst(boss.x, boss.y, boss.z, 16);
  if (!honk('honk-hit', 1.2, 0.42)) noiseHit(0.2, 0.4);
  if (boss.hp <= 0) defeatBoss();
}
function defeatBoss() {
  if (!boss.live) return;
  boss.live = false; boss.done = true;
  bossObj.visible = false;
  if (bossBarEl) bossBarEl.classList.remove('on');
  bossLasers.forEach((l) => { l.live = false; l.obj.visible = false; });
  score += 500;
  const id = runId + 1;
  for (let i = 0; i < 6; i++) {
    setTimeout(() => {
      if (id !== runId) return;
      burst(boss.x + (Math.random() * 2 - 1) * 3.4, boss.y + (Math.random() * 2 - 1) * 2.2, boss.z, 30);
    }, i * 150);
  }
  endRun(true, 1250);
}

function celebrate() {
  CROWD.excite = 8;
  const id = runId;
  honk('chant', 1.0, 0.85);
  honk('win-announce', 1.0, 0.95, 3.40);
  for (let i = 0; i < 6; i++) {
    setTimeout(() => {
      if (id !== runId) return;
      burst((Math.random() * 2 - 1) * 9, 3 + Math.random() * 6, -6 - Math.random() * 18, 26);
      honk('gaggle', 1.05 + Math.random() * 0.2, 0.3);
    }, i * 260);
  }
}

// feluccas on the Nile
const boatGroup = new THREE.Group();
scene.add(boatGroup);
(function () {
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xd8d4c4, roughness: 0.85, side: THREE.DoubleSide, emissive: 0x2a2620, emissiveIntensity: 0.6 });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 4.4), hullMat);
    hull.castShadow = true;
    g.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 6), hullMat);
    mast.position.set(0, 2.2, -0.3);
    g.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), sailMat);
    sail.position.set(0, 2.4, -1.4);
    sail.rotation.y = Math.PI / 2;
    g.add(sail);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb050, emissiveIntensity: 3 }));
    lantern.position.set(0, 1.2, 1.9);
    g.add(lantern);
    g.position.set(-(ROAD_HALF + 26 + i * 14), WATER_Y + 0.3, -40 - i * 55);
    g.userData.ph = i * 1.7;
    boatGroup.add(g);
  }
})();

// ------------------------------------------------------------- post fx
// G1: bloom used to be desktop-only, which is why the night street looked flat on a phone. Mobile now runs
// the same pass at half resolution with a higher threshold, so only lamps, rings and the hero's light bloom.
// The adaptive ladder still switches it off (degraded >= 2) if frames drop.
let composer = null, bloom = null;
const BLOOM_SCALE = isMobile ? 0.5 : 1;
function sizePostFx(w, h) {
  if (composer) composer.setSize(w, h);
  if (bloom) bloom.setSize(Math.max(1, Math.round(w * BLOOM_SCALE)), Math.max(1, Math.round(h * BLOOM_SCALE)));
}
{
  if (!isMobile) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth * BLOOM_SCALE, window.innerHeight * BLOOM_SCALE),
      0.40, 0.45, 0.92
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
}

// ------------------------------------------------------- instanced city
const segZ = new Float64Array(SEG_COUNT);
const blockMeshes = {};
let balconyMesh = null, railMesh = null, laundryMesh = null, ledgeMesh = null;

function buildInstances() {
  const byType = {};
  blockPlacements.forEach((p) => { (byType[p.type] = byType[p.type] || []).push(p); });
  Object.keys(byType).forEach((type) => {
    const list = byType[type], pf = prefabs[type];
    if (!pf) return;
    const inst = new THREE.InstancedMesh(pf.geo, pf.mat, list.length);
    inst.name = 'bld-' + type;
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;
    const tint = new THREE.Color();
    list.forEach((p, i) => {
      p.idx = i; p.inst = inst;
      const t = 0.66 + Math.random() * 0.42;
      tint.setRGB(t, t * (0.94 + Math.random() * 0.1), t * (0.93 + Math.random() * 0.14));
      inst.setColorAt(i, tint);
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    scene.add(inst);
    blockMeshes[type] = { inst, list };
  });
  if (balconyPlacements.length) {
    balconyMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.14, 4.4), balconyMat, balconyPlacements.length);
    balconyMesh.castShadow = true; balconyMesh.receiveShadow = true;
    balconyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    balconyMesh.frustumCulled = false;
    scene.add(balconyMesh);
    railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.95, 4.4), railMat, balconyPlacements.length);
    railMesh.castShadow = true;
    railMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    railMesh.frustumCulled = false;
    scene.add(railMesh);
  }
  if (laundryPlacements.length) {
    laundryMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.45, 0.62),
      new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, vertexColors: false }), laundryPlacements.length);
    laundryMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    laundryMesh.frustumCulled = false;
    scene.add(laundryMesh);
    const c = new THREE.Color();
    laundryPlacements.forEach((p, i) => { c.setHex(p.color); laundryMesh.setColorAt(i, c); });
    if (laundryMesh.instanceColor) laundryMesh.instanceColor.needsUpdate = true;
  }
  if (windowPlacements.length) {
    for (let v = 0; v < 4; v++) {
      const list = windowPlacements.filter((p) => p.v === v);
      if (!list.length) continue;
      const geo = new THREE.PlaneGeometry(1, 1);
      const uv = geo.attributes.uv;
      const cx = (v % 2) * 0.5, cy = 1 - (Math.floor(v / 2) + 1) * 0.5;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, cx + 0.004 + uv.getX(i) * 0.492, cy + 0.004 + uv.getY(i) * 0.492);
      uv.needsUpdate = true;
      const m = new THREE.InstancedMesh(geo, winMat, list.length);
      m.name = 'win' + v;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      scene.add(m);
      const c = new THREE.Color();
      list.forEach((p, i) => {
        if (p.shop) { const k = 0.95 + p.hv * 0.2; c.setRGB(1.08 * k, 0.94 * k, 0.78 * k); }
        else if (v === 3) { const k = 0.55 + p.hv * 0.55; c.setRGB(0.4 * k, 0.48 * k, 0.6 * k); }
        else { const k = 0.78 + p.hv * 0.36; c.setRGB(k, k * (0.92 + p.hv * 0.1), k * (0.84 + p.hv * 0.16)); }
        m.setColorAt(i, c);
      });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      windowMeshes.push({ mesh: m, list });
    }
  }
  if (ledgePlacements.length) {
    ledgeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }), ledgePlacements.length);
    ledgeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ledgeMesh.name = 'ledges';
    ledgeMesh.frustumCulled = false;
    scene.add(ledgeMesh);
    const c = new THREE.Color();
    ledgePlacements.forEach((p, i) => { c.setRGB(p.r, p.g, p.b); ledgeMesh.setColorAt(i, c); });
    if (ledgeMesh.instanceColor) ledgeMesh.instanceColor.needsUpdate = true;
  }
  if (typeof window !== 'undefined') {
    window.__ozzaCity = { windows: windowPlacements.length, windowCalls: windowMeshes.length, boxes: ledgePlacements.length };
  }
}

function applySegment(seg) {
  const dz = segZ[seg];
  for (const type in blockMeshes) {
    const { inst, list } = blockMeshes[type];
    const pf = prefabs[type];
    const ext = Math.max(pf.size.x, pf.size.z) || 1;
    let dirty = false;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.seg !== seg) continue;
      const s = p.w / ext;
      dummy.position.set(p.x, p.y * pf.size.y * s, p.z + dz);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      inst.setMatrixAt(p.idx, dummy.matrix);
      dirty = true;
    }
    if (dirty) inst.instanceMatrix.needsUpdate = true;
  }
  if (balconyMesh) {
    let dirty = false;
    for (let i = 0; i < balconyPlacements.length; i++) {
      const p = balconyPlacements[i];
      if (p.seg !== seg) continue;
      dummy.position.set(p.x, p.y, p.z + dz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      balconyMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x - 0.48, p.y + 0.5, p.z + dz);
      dummy.updateMatrix();
      railMesh.setMatrixAt(i, dummy.matrix);
      dirty = true;
    }
    if (dirty) { balconyMesh.instanceMatrix.needsUpdate = true; railMesh.instanceMatrix.needsUpdate = true; }
  }
  if (laundryMesh) {
    let dirty = false;
    for (let i = 0; i < laundryPlacements.length; i++) {
      const p = laundryPlacements[i];
      if (p.seg !== seg) continue;
      dummy.position.set(p.x, p.y, p.z + dz);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      laundryMesh.setMatrixAt(i, dummy.matrix);
      dirty = true;
    }
    if (dirty) laundryMesh.instanceMatrix.needsUpdate = true;
  }
  for (let vi = 0; vi < windowMeshes.length; vi++) {
    const wm = windowMeshes[vi];
    let dirty = false;
    for (let i = 0; i < wm.list.length; i++) {
      const p = wm.list[i];
      if (p.seg !== seg) continue;
      dummy.position.set(p.x, p.y, p.z + dz);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.w, p.h, 1);
      dummy.updateMatrix();
      wm.mesh.setMatrixAt(i, dummy.matrix);
      dirty = true;
    }
    if (dirty) wm.mesh.instanceMatrix.needsUpdate = true;
  }
  if (ledgeMesh) {
    let dirty = false;
    for (let i = 0; i < ledgePlacements.length; i++) {
      const p = ledgePlacements[i];
      if (p.seg !== seg) continue;
      dummy.position.set(p.x, p.y, p.z + dz);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.w, p.h, p.d);
      dummy.updateMatrix();
      ledgeMesh.setMatrixAt(i, dummy.matrix);
      dirty = true;
    }
    if (dirty) ledgeMesh.instanceMatrix.needsUpdate = true;
  }
  for (let i = 0; i < propMeshes.length; i++) {
    const p = propMeshes[i];
    if (p.seg === seg) p.mesh.position.z = p.oz + dz;
  }
  for (let i = 0; i < staticMeshes.length; i++) {
    const sm = staticMeshes[i];
    if (sm.seg === seg) sm.mesh.position.z = dz;
  }
  if (glowPoints) {
    const arr = glowPoints.geometry.attributes.position.array;
    let gdirty = false;
    for (let i = 0; i < glowPlacements.length; i++) {
      const g = glowPlacements[i];
      if (g.seg !== seg) continue;
      arr[g.i * 3 + 2] = g.z + dz;
      gdirty = true;
    }
    if (gdirty) glowPoints.geometry.attributes.position.needsUpdate = true;
  }
  for (let i = 0; i < flagMeshes.length; i++) {
    const f = flagMeshes[i];
    if (f.seg === seg) f.mesh.position.z = f.oz + dz;
  }
}

// ------------------------------------------------------------ hud / ui
const style = document.createElement('style');
style.textContent = [
  '.ozza-veil{transition:opacity .28s ease}',
  '.ozza-veil.hidden{opacity:0}',
  '.ozza-hud{transition:opacity .35s ease}',
  '.ozza-hud.hidden{opacity:0}',
  '.ozza-cta em{display:block;font-style:normal;font-size:10px;letter-spacing:.16em;text-transform:uppercase;opacity:.55;margin-top:4px}',
  '.ozza-goalline{font-size:clamp(12px,3.1vw,15px);line-height:1.6;color:#ffe3a6;margin:2px auto 0;max-width:32ch;text-shadow:0 2px 14px rgba(0,0,0,.7)}',
  '*,*::before,*::after{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}',
  'html,body{margin:0;height:100%;overflow:hidden;overscroll-behavior:none;background:#05060c}',
  'canvas{touch-action:none;display:block;-webkit-user-select:none}',
  '.ozza-hud{position:absolute;inset:0;pointer-events:none;color:#fff;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
  '.ozza-top{position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-between;align-items:flex-start;padding:12px 14px;gap:8px}',
  '.ozza-score{font-size:clamp(20px,4.4vw,30px);font-weight:800;text-shadow:0 2px 14px rgba(0,0,0,.65);line-height:1}',
  '.ozza-label{font-size:10px;letter-spacing:.2em;text-transform:uppercase;opacity:.62;margin-top:5px}',
  '.ozza-right{text-align:right}',
  '.ozza-coins{display:flex;align-items:center;gap:4px;margin-top:5px;font-size:12px;font-weight:800;color:#ffd469}',
  '.ozza-coins i{width:10px;height:10px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3c0,#ffb020 70%);box-shadow:0 0 8px rgba(255,180,50,.7)}',
  '.ozza-hearts{font-size:clamp(14px,3vw,18px);letter-spacing:3px;color:#ff4d5e;text-shadow:0 0 14px rgba(255,70,90,.55)}',
  '.ozza-combo{font-size:13px;font-weight:800;color:#ffd06a;margin-top:6px;opacity:0;transition:opacity .18s}',
  '.ozza-combo.on{opacity:1}',
  '.ozza-goal{position:absolute;left:50%;transform:translateX(-50%);top:10px;display:flex;flex-direction:column;align-items:center;gap:5px}',
  '.ozza-blocks{font-size:10px;letter-spacing:.18em;text-transform:uppercase;opacity:.75;text-align:center}',
  '.ozza-bulbs{display:flex;gap:7px;justify-content:center;align-items:flex-end;margin-bottom:3px}',
  '.ozza-bulbs i{width:22px;height:30px;border-radius:50% 50% 42% 42%;background:rgba(255,227,166,.20);box-shadow:inset 0 0 0 1px rgba(255,227,166,.55);transition:background .2s,box-shadow .2s}',
  '.ozza-bulbs i.on{background:radial-gradient(circle at 50% 35%,#fff6d0,#ffc247 62%,#ff9a1f);box-shadow:0 0 14px rgba(255,190,80,.95),inset 0 0 0 1px rgba(255,255,220,.85)}',
  '.ozza-pips{display:flex;gap:5px;justify-content:center;margin-top:5px}',
  '.ozza-pips i{width:12px;height:12px;border-radius:50%;background:rgba(255,227,166,.24);box-shadow:inset 0 0 0 1px rgba(255,227,166,.55)}',
  '.ozza-pips i.on{background:#ffd469;box-shadow:0 0 9px rgba(255,190,80,.9)}',
  '.ozza-blocks b{display:block;font-size:clamp(15px,3.6vw,19px);letter-spacing:.04em;color:#ffe3a6;opacity:1}',
  '.ozza-zalam{position:relative;width:min(46vw,190px);height:7px;border-radius:6px;background:rgba(20,8,30,.62);overflow:hidden;border:1px solid rgba(180,90,255,.35)}',
  '.ozza-zalam i{position:absolute;left:0;top:0;bottom:0;width:0%;background:linear-gradient(90deg,#7b3cff,#ff3b7a);transition:width .25s}',
  '.ozza-zalam em{position:absolute;left:0;right:0;top:9px;font-style:normal;font-size:9px;letter-spacing:.1em;color:#c79bff;opacity:.85;text-align:center}',
  '.ozza-boss{display:none;flex-direction:column;align-items:center;gap:4px;margin-top:12px}',
  '.ozza-boss.on{display:flex}',
  '.ozza-boss b{font-size:10px;letter-spacing:.14em;color:#ffb0d6;text-shadow:0 0 12px rgba(255,60,140,.5)}',
  '.ozza-bosshp{width:min(54vw,230px);height:7px;border-radius:5px;background:rgba(28,6,38,.72);overflow:hidden;border:1px solid rgba(255,90,160,.45)}',
  '.ozza-bosshp i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff3b7a,#a11bff);transition:width .2s}',
  '.ozza-levels{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;pointer-events:auto;margin-top:2px}',
  '.ozza-lv{border:1px solid rgba(255,214,140,.28);background:rgba(8,12,30,.6);color:#ffe3a6;border-radius:999px;padding:6px 12px;font:600 11px/1 ui-sans-serif,system-ui;cursor:pointer;opacity:.72}',
  '.ozza-lv.on{opacity:1;border-color:rgba(255,214,140,.9);background:rgba(255,200,90,.18);box-shadow:0 0 16px rgba(255,180,60,.25)}',
  '.ozza-fire{position:absolute;right:104px;bottom:22px;pointer-events:auto;width:62px;height:62px;border-radius:50%;border:1px solid rgba(255,225,150,.55);' +
  'background:radial-gradient(circle at 50% 35%,rgba(255,240,190,.5),rgba(255,190,80,.22)),linear-gradient(to top,rgba(255,214,120,.85) var(--ch,0%),rgba(255,214,120,0) var(--ch,0%));color:#fff3cf;font:700 12px/1 ui-sans-serif,system-ui;letter-spacing:.06em;transition:box-shadow .2s,transform .12s}',
  '.ozza-fire.full{box-shadow:0 0 22px rgba(255,214,120,.95),0 0 44px rgba(255,170,60,.55);animation:ozzaPulse 1.1s ease-in-out infinite}',
  '@keyframes ozzaPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}',
  '.ozza-hint{position:absolute;left:50%;transform:translateX(-50%);bottom:104px;max-width:86%;text-align:center;' +
  'font-size:clamp(12px,3vw,15px);font-weight:700;color:#ffe3a6;background:rgba(12,10,20,.42);border-radius:12px;' +
  'padding:7px 12px;opacity:0;transition:opacity .35s;pointer-events:none;text-shadow:0 2px 12px rgba(0,0,0,.6)}',
  '.ozza-hint.on{opacity:1}',
  '.ozza-story{font-size:clamp(12px,3vw,15px);line-height:1.6;color:#ffd79a;margin:8px auto 0;max-width:34ch;text-shadow:0 2px 14px rgba(0,0,0,.7)}',
  '.ozza-boost{position:absolute;left:14px;bottom:16px;width:110px}',
  '.ozza-bar{height:6px;border-radius:3px;background:rgba(255,255,255,.16);overflow:hidden}',
  '.ozza-bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ffd469,#ff9436)}',
  '.ozza-boost span{display:block;font-size:9px;letter-spacing:.18em;text-transform:uppercase;opacity:.6;margin-top:6px}',
  '.ozza-boostbtn{position:absolute;right:16px;bottom:16px;pointer-events:auto;width:74px;height:74px;border-radius:50%;',
  '  border:1px solid rgba(255,208,106,.55);background:radial-gradient(circle at 50% 35%,rgba(255,190,80,.34),rgba(255,140,40,.10));',
  '  color:#ffe2a6;font:800 11px/1 ui-sans-serif,system-ui;letter-spacing:.14em;text-transform:uppercase;display:flex;align-items:center;',
  '  justify-content:center;padding:0;cursor:pointer}',
  '.ozza-boostbtn.down{background:radial-gradient(circle at 50% 35%,rgba(255,210,120,.62),rgba(255,150,50,.3));transform:scale(.96)}',
  '.ozza-mute{position:relative;margin-top:9px;pointer-events:auto;width:46px;height:46px;border-radius:14px;',
  '  border:1px solid rgba(255,255,255,.26);background:rgba(8,12,28,.55);color:#eef2fb;',
  '  display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
  '.ozza-mute svg{display:block;width:26px;height:26px}',
  '.ozza-mute.off{opacity:.55}',
  '.ozza-mute2{position:absolute;top:14px;left:14px;width:46px;height:46px;border-radius:14px;border:1px solid rgba(255,255,255,.3);background:rgba(8,12,28,.6);color:#eef2fb;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;pointer-events:auto;z-index:5}',
  '.ozza-mute2 svg{display:block;width:26px;height:26px}',
  '.ozza-mute2.off{opacity:.55}',
  '.ozza-veil{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;',
  '  gap:8px;padding:8% 18px 5.5%;background:linear-gradient(180deg,rgba(3,6,20,.92) 0%,rgba(3,6,20,.42) 30%,rgba(3,6,20,.46) 66%,rgba(3,6,20,.94) 100%);pointer-events:none}',
  '.ozza-veil.hidden{display:none}',
  '.ozza-head{display:flex;flex-direction:column;align-items:center;gap:8px}',
  '.ozza-foot{display:flex;flex-direction:column;align-items:center;gap:10px}',
  '.ozza-title{font-size:clamp(26px,7vw,52px);font-weight:900;letter-spacing:.12em;margin:0;',
  '  background:linear-gradient(180deg,#fff6da,#ffc84d 58%,#c8861a);-webkit-background-clip:text;background-clip:text;color:transparent}',
  '.ozza-sub{font-size:clamp(11px,2.6vw,13px);letter-spacing:.22em;opacity:.9;color:#ffe9c2;margin:0}',
  '.ozza-slogan{direction:rtl;unicode-bidi:isolate;font-family:"Noto Kufi Arabic","Cairo","Noto Sans Arabic","Geeza Pro",Tahoma,"Segoe UI",sans-serif;',
  '  font-size:clamp(15px,4.1vw,21px);font-weight:700;line-height:1.5;color:#ffe3a6;margin:1px 0 0;padding:0 10px;text-shadow:0 2px 16px rgba(255,168,60,.45)}',
  '.ozza-cta{pointer-events:auto;margin-top:8px;border:0;border-radius:999px;padding:13px 30px;cursor:pointer;',
  '  font:800 13px/1 ui-sans-serif,system-ui;letter-spacing:.16em;text-transform:uppercase;color:#2a1a03;',
  '  background:linear-gradient(180deg,#ffe6a8,#ffbe45);box-shadow:0 8px 26px rgba(255,170,50,.32)}',
  '.ozza-tips{font-size:11.5px;line-height:1.75;opacity:.92;color:#e9e4ff;max-width:330px;margin:0;text-shadow:0 1px 10px rgba(0,0,0,.95),0 0 22px rgba(0,0,0,.8)}',
  '.ozza-big{font-size:clamp(34px,10vw,64px);font-weight:900;margin:0}',
  '.ozza-flag{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#ffd06a;opacity:.9;margin:0}'
].join('\n');
document.head.appendChild(style);

const hud = document.createElement('div');
hud.className = 'ozza-hud';
hud.innerHTML = '<div class="ozza-top"><div><div class="ozza-score" data-score>0</div><div class="ozza-label">نقاط</div><div class="ozza-coins"><i></i><span data-coins>0</span></div><button class="ozza-mute" data-mute type="button" aria-label="sound" aria-pressed="false"></button></div>' +
  '<div class="ozza-right"><div class="ozza-hearts" data-hearts>&#9829;&#9829;&#9829;</div><div class="ozza-combo" data-combo>سلسلة ×2</div></div></div>' +
  '<div class="ozza-goal"><div class="ozza-blocks"><span class="ozza-bulbs" data-bulbs></span><span>بلوكات النور</span><span class="ozza-pips" data-pips></span></div>' +
  '<div class="ozza-zalam" dir="rtl"><i data-zalam></i><em>د. ظلام</em></div>' +
  '<div class="ozza-boss" data-boss dir="rtl" lang="ar"><b>د. ظلام</b><div class="ozza-bosshp"><i></i></div></div></div>' +
  '<div class="ozza-hint" dir="rtl" lang="ar" data-hint></div>' +
  '<div class="ozza-boost"><div class="ozza-bar"><i data-fuel></i></div><span>تسريع</span></div>' +
  '<button class="ozza-boostbtn" data-boost type="button">تسريع</button>' +
  '<button class="ozza-fire" data-fire type="button">نور</button>';
container.appendChild(hud);
const veil = document.createElement('div');
veil.className = 'ozza-veil';
container.appendChild(veil);
const scoreEl = hud.querySelector('[data-score]');
const heartsEl = hud.querySelector('[data-hearts]');
const comboEl = hud.querySelector('[data-combo]');
const fuelEl = hud.querySelector('[data-fuel]');
const boostBtn = hud.querySelector('[data-boost]');
const muteBtn = hud.querySelector('[data-mute]');
const hintEl = hud.querySelector('[data-hint]');
const blocksEl = hud.querySelector('[data-blocks]');
const bulbsEl = hud.querySelector('[data-bulbs]');
const pipsEl = hud.querySelector('[data-pips]');
const zalamEl = hud.querySelector('[data-zalam]');
const fireBtn = hud.querySelector('[data-fire]');
const bossBarEl = hud.querySelector('[data-boss]');
const coinsEl = hud.querySelector('[data-coins]');
function paintSuper() {
  if (!fireBtn) return;
  fireBtn.style.setProperty('--ch', Math.round(Math.min(1, superT) * 100) + '%');
  fireBtn.classList.toggle('full', superT >= 1);
}

const SLOGAN = 'أوزة مان — بطل حلوان الحقيقي';
const DISTRICTS = 5, RINGS_PER_BLOCK = 4;
// R4: the first light block is the reward a 6-year-old sees first, so it costs 2 rings, not 4.
const needFor = (b) => (b === 0 ? 2 : 3);
const LEVELS = [
  { ar: 'حلوان الجديدة', mul: 1.0 },
  { ar: 'كورنيش النيل', mul: 1.18 },
  { ar: 'حلوان القديمة', mul: 1.35 }
];
let level = 0;
const ZIZO = [
  'زيزو: خد الحلقات الذهبية يا عزة!',
  'زيزو: درونات د. ظلام جاية، خلي بالك!',
  'زيزو: دوس بوست لو عايز تطير أسرع.',
  'زيزو: كل حلقة بترجّع نور المدينة.',
  'زيزو: قلبك الشجاع هو السلاح.'
];
function showHint(line) {
  window.__hintCalls = (window.__hintCalls || 0) + 1;
  window.__hintElOk = !!hintEl;
  if (!hintEl) return;
  hintEl.textContent = line || ZIZO[Math.floor(Math.random() * ZIZO.length)];
  hintEl.classList.add('on');
  clearTimeout(hintEl._t);
  hintEl._t = setTimeout(() => hintEl.classList.remove('on'), 3600);
}
function showStart() {
  if (hud) hud.classList.add('hidden');
  if (muteBtn) muteBtn.style.display = 'none';
  veil.className = 'ozza-veil';
  veil.innerHTML = '<button class="ozza-mute2" data-mute2 type="button" aria-label="sound"></button>' +
    '<div class="ozza-head"><p class="ozza-sub" dir="rtl" lang="ar">حلوان &middot; طيران ليلي</p><h1 class="ozza-title">OZZA MAN</h1>' +
    '<p class="ozza-slogan" dir="rtl" lang="ar">' + SLOGAN + '</p></div>' +
    '<div class="ozza-foot"><div class="ozza-levels" dir="rtl" lang="ar">' +
    LEVELS.map((L, i) => '<button class="ozza-lv' + (i === level ? ' on' : '') + '" data-lv="' + i + '" type="button">' + (i + 1) + '. ' + L.ar + '</button>').join('') + '</div>' +
    '<button class="ozza-cta" data-start type="button">اضغط للطيران<em>tap to fly</em></button>' +
    '<p class="ozza-goalline" dir="rtl" lang="ar">هدفك: رجّع نور ٥ بلوكات قبل ما مقياس د. ظلام يكتمل.</p>' +
    '<p class="ozza-tips" dir="rtl" lang="ar">اسحب في أي مكان للتحكم · دوس تسريع للطيران السريع · خد الحلقات الذهبية وابعد عن درونات د. ظلام</p>' +
    '<p class="ozza-story" dir="rtl" lang="ar">حلوان نورها انطفى، ود. ظلام بعت دروناته. عزة وزيزو لازم يرجّعوا النور.</p></div>';
  veil.querySelectorAll('[data-lv]').forEach((el) => el.addEventListener('click', (e) => {
    e.stopPropagation();
    level = +el.dataset.lv;
    veil.querySelectorAll('[data-lv]').forEach((q) => q.classList.toggle('on', q === el));
    try { honk('honk-ring', 1.3, 0.3); } catch (err) { }
  }));
  const mb = veil.querySelector('[data-mute2]');
  if (mb) mb.addEventListener('pointerdown', toggleMute);
  paintMute();
  const b = veil.querySelector('[data-start]');
  if (b) b.addEventListener('click', (e) => { e.stopPropagation(); begin(); });
}
function updateGoal() {
  if (blocksEl) blocksEl.textContent = blocks + '/' + DISTRICTS;
  if (bulbsEl) {
    let bh = '';
    for (let i = 0; i < DISTRICTS; i++) bh += '<i class="' + (i < blocks ? 'on' : '') + '"></i>';
    bulbsEl.innerHTML = bh;
  }
  if (pipsEl) {
    let html = '';
    const need = needFor(blocks);
    for (let i = 0; i < need; i++) html += '<i class="' + (i < blockRings ? 'on' : '') + '"></i>';
    pipsEl.innerHTML = html;
  }
  if (zalamEl) {
    zalamEl.style.width = Math.round(Math.min(1, zalam) * 100) + '%';
    const wrap = zalamEl.parentNode;
    if (wrap) wrap.style.opacity = boss.live ? '0' : '1';
  }
}
function endRun(wonNow, delay) {
  const id = ++runId;
  stopLiveSfx();
  state = 'over';
  best = Math.max(best, Math.floor(score));
  try { localStorage.setItem('ozza-best', String(best)); } catch (e) { }
  winPose = wonNow ? 1 : 0;
  if (wonNow) celebrate();
  if (delay > 0) setTimeout(() => { if (id === runId) showOver(wonNow); }, delay);
  else showOver(wonNow);
}
function showOver(wonNow) {
  won = !!wonNow;
  if (hud) hud.classList.add('hidden');
  if (muteBtn) muteBtn.style.display = 'none';
  clearInterval(window.__ozzaHintTimer);
  if (hintEl) hintEl.classList.remove('on');
  veil.className = 'ozza-veil';
  veil.innerHTML = '<div class="ozza-head"><p class="ozza-flag" dir="rtl" lang="ar">' +
    (won ? 'رجّعت النور لحلوان' : 'د. ظلام كسب المرة دي') + '</p><h2 class="ozza-big">' + Math.floor(score) + '</h2>' +
    '<p class="ozza-slogan" dir="rtl" lang="ar">' + SLOGAN + '</p>' +
    '<p class="ozza-story" dir="rtl" lang="ar">' + (won ? 'زيزو: عملتها يا بطل! حلوان كلها نور تاني.' : 'زيزو: قلب شجاع يا عزة — جرّب تاني والنور هيرجع.') + '</p></div>' +
    '<div class="ozza-foot"><p class="ozza-sub" dir="rtl" lang="ar">أفضل نتيجة ' + best + '</p>' +
    '<button class="ozza-cta" data-again type="button">طير تاني</button></div>';
  const b = veil.querySelector('[data-again]');
  if (b) b.addEventListener('click', (e) => { e.stopPropagation(); begin(); });
}
function hideVeil() { veil.className = 'ozza-veil hidden'; veil.innerHTML = ''; }

// ---------------------------------------------------------------- audio
let actx = null, master = null, limiter = null;
let muted = false;
try { muted = localStorage.getItem('ozza-muted') === '1'; } catch (e) { }
function initAudio() {
  if (actx) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    actx = new C();
    master = actx.createGain();
    master.gain.value = muted ? 0 : 1.5;
    limiter = actx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20;
    limiter.attack.value = 0.001; limiter.release.value = 0.25;
    master.connect(limiter); limiter.connect(actx.destination);
    loadSfx();
    startAmbience();
  } catch (e) { actx = null; }
}
function resumeAudio() {
  if (actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) { } }
}
function ensureAudio() { initAudio(); resumeAudio(); }
document.addEventListener('visibilitychange', () => {
  if (actx && !document.hidden) resumeAudio();
});
window.addEventListener('focus', resumeAudio);
window.addEventListener('pageshow', resumeAudio);
let rainNodes = null, windNodes = null;
function startAmbience() {
  if (!actx || rainNodes) return;
  const len = Math.floor(actx.sampleRate * 4);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const rain = actx.createBufferSource();
  rain.buffer = buf; rain.loop = true;
  const hp = actx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1100;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5400;
  const rg = actx.createGain(); rg.gain.value = NOMIX ? 0 : 0.115;
  rain.connect(hp); hp.connect(lp); lp.connect(rg); rg.connect(master);
  rain.start();
  const wind = actx.createBufferSource();
  wind.buffer = buf; wind.loop = true;
  const wlp = actx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 620;
  const wg = actx.createGain(); wg.gain.value = 0.0;
  wind.connect(wlp); wlp.connect(wg); wg.connect(master);
  wind.start();
  rainNodes = { rg }; windNodes = { wg, wlp };
}

const SFX = {};
function loadSfx() {
  if (!actx) return;
  ['honk-ring', 'honk-boost', 'honk-hit', 'gaggle', 'chant', 'win-announce'].forEach((n) => {
    fetch('./audio/' + n + '.mp3')
      .then((r) => {
        const ct = r.headers.get('content-type') || '';
        if (!r.ok) throw new Error('http ' + r.status + ' ct=' + ct);
        return r.arrayBuffer().then((b) => ({ b, ct, len: b.byteLength }));
      })
      .then(({ b, ct, len }) => actx.decodeAudioData(b).then((buf) => {
        SFX[n] = buf; window.__ozzaSfx = Object.keys(SFX);
        (window.__sfxLog = window.__sfxLog || []).push(n + ' ok ' + ct + ' ' + len + 'b ' + buf.duration.toFixed(2) + 's');
      }))
      .catch((e) => { (window.__sfxLog = window.__sfxLog || []).push(n + ' FAIL ' + (e && e.message ? e.message : e)); });
  });
}
let liveSfx = [];
function stopLiveSfx() {
  const list = liveSfx; liveSfx = [];
  list.forEach((s) => { try { s.stop(); } catch (e) { } });
}
function honk(name, rate, vol, when) {
  if (!actx || muted) return false;
  const buf = SFX[name];
  if (!buf) { (window.__sfxMiss = window.__sfxMiss || []).push(name); return false; }
  try {
    const s = actx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate || 1;
    const g = actx.createGain(); g.gain.value = vol == null ? 0.5 : vol;
    s.connect(g); g.connect(master); s.start(when ? actx.currentTime + when : 0);
    liveSfx.push(s);
    s.onended = () => { const i = liveSfx.indexOf(s); if (i >= 0) liveSfx.splice(i, 1); };
    return true;
  } catch (e) { return false; }
}
function tone(freq, dur, type, vol, to) {
  if (!actx || muted) return;
  try {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(30, to), actx.currentTime + dur);
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(vol, actx.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, actx.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(actx.currentTime + dur + 0.02);
  } catch (e) { }
}
function noiseHit(dur, vol) {
  if (!actx || muted) return;
  try {
    const n = Math.floor(actx.sampleRate * dur);
    const buf = actx.createBuffer(1, n, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.2);
    const src = actx.createBufferSource(); src.buffer = buf;
    const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100;
    const g = actx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  } catch (e) { }
}
const SPK_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="M15.6 8.6a4.8 4.8 0 0 1 0 6.8"/><path d="M18.4 5.6a9 9 0 0 1 0 12.8"/></svg>';
const SPK_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5"/><path d="M21 9.5l-5 5"/></svg>';
function paintMute() {
  const all = document.querySelectorAll('[data-mute],[data-mute2]');
  for (let i = 0; i < all.length; i++) {
    const b = all[i];
    b.innerHTML = muted ? SPK_OFF : SPK_ON;
    b.setAttribute('aria-pressed', muted ? 'true' : 'false');
    b.setAttribute('aria-label', muted ? 'sound off' : 'sound on');
    b.className = (b.getAttribute('data-mute2') !== null ? 'ozza-mute2' : 'ozza-mute') + (muted ? ' off' : '');
  }
}
function toggleMute(e) {
  e.preventDefault(); e.stopPropagation();
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 1.5;
  try { localStorage.setItem('ozza-muted', muted ? '1' : '0'); } catch (e) { }
  paintMute();
}

// ---------------------------------------------------------------- state
let state = 'ready';
let runId = 0, spinT = 0, winPose = 0;
let flyTilt = 0;
let dbgYaw = 0;
let hx = 0, hy = 3.6, yaw = 0, pitch = 0, bank = 0;
let stickX = 0, stickY = 0, keyX = 0, keyY = 0;
let speed = 20, dist = 0, score = 0, best = 0, combo = 1, comboTimer = 0;
let coins = 0, rapidT = 0, sincePickup = 0;
let lives = 3, invuln = 0, fuel = 1, shake = 0, flash = 0;
let time = 0, sinceRing = 0, sinceDrone = 0, dashOffset = 0;
let lightsOut = 0, wasBoost = false, hintT = 9;
let blocks = 0, blockRings = 0, zalam = 0, lastBlocks = -1, lastBlockRings = -1, lastZalam = -1, lastBossLive = false, won = false, fireCd = 0;
let camX = 0, camY = 6, camTarget = new THREE.Vector3();
try { const s = localStorage.getItem('ozza-best'); if (s) best = parseInt(s, 10) || 0; } catch (e) { }

const sparkMat = new THREE.PointsMaterial({ color: 0xffd06a, size: 0.34, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
const sparkGeo = new THREE.BufferGeometry();
const SPARKS = isMobile ? 90 : 220;
const sparkPos = new Float32Array(SPARKS * 3);
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
const sparks = new THREE.Points(sparkGeo, sparkMat);
sparks.frustumCulled = false;
scene.add(sparks);
const parts = [];
function burst(x, y, z, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2;
    const s = 3 + Math.random() * 5;
    parts.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s, vz: Math.sin(a) * Math.cos(e) * s + 2, life: 0.45 + Math.random() * 0.4, max: 0.85 });
  }
}

function updateHud() {
  scoreEl.textContent = String(Math.floor(score));
  let h = '';
  for (let i = 0; i < 3; i++) h += i < lives ? '\u2665' : '\u2661';
  heartsEl.textContent = h;
  comboEl.textContent = 'x' + Math.min(combo, 9) + ' chain';
  comboEl.className = 'ozza-combo' + (combo > 1 ? ' on' : '');
  fuelEl.style.width = Math.round(fuel * 100) + '%';
}

function begin() {
  runId += 1;
  stopLiveSfx();
  ensureAudio();
  if (hud) hud.classList.remove('hidden');
  if (muteBtn) muteBtn.style.display = '';
  state = 'playing';
  blocks = 0; blockRings = 0; zalam = 0; won = false; fireCd = 0;
  superT = 0; paintSuper();
  clearRelit(); updateGoal();
  bolts.forEach((b) => { b.live = false; b.obj.visible = false; });
  clearInterval(window.__ozzaHintTimer);
  const hintId = runId;
  setTimeout(() => { if (hintId === runId) showHint(); }, 4200);
  window.__ozzaHintTimer = setInterval(showHint, 13000);
  hideVeil();
  hx = 0; hy = 3.6; yaw = 0; pitch = 0; bank = 0;
  speed = 20; dist = 0; score = 0; combo = 1; comboTimer = 0;
  lives = 3; invuln = 1; fuel = 1; shake = 0; flash = 0;
  parts.length = 0;
  rings.forEach((r) => { r.live = false; r.mesh.visible = false; });
  drones.forEach((d) => { d.live = false; d.obj.visible = false; });
  boss.live = false; boss.done = false; boss.hp = 0; bossObj.visible = false;
  coins = 0; rapidT = 0; sincePickup = 0;
  if (coinsEl) coinsEl.textContent = '0';
  pickups.forEach((q) => { q.live = false; q.obj.visible = false; });
  bossLasers.forEach((l) => { l.live = false; l.obj.visible = false; });
  if (bossBarEl) bossBarEl.classList.remove('on');
  for (let i = 0; i < 9; i++) {
    const r = rings[i];
    // R1: the first three rings sit straight ahead at the hero's own height so a child who has not
    // touched the screen yet still collects one within the first few seconds.
    if (i < 3) { r.x = 0; r.y = hy; r.z = -30 - i * 15; }
    else { r.x = (Math.random() * 2 - 1) * 6; r.y = 2.2 + Math.random() * 5.5; r.z = -40 - i * 20; }
    r.spin = Math.random() * 6.28;
    r.live = true; r.mesh.visible = true;
  }
  sinceRing = 0; sinceDrone = 0;
  updateHud();
  tone(520, 0.18, 'triangle', 0.22, 880);
}

// --------------------------------------------------------------- input
let pointerId = null, startX = 0, startY = 0, btnBoost = false;
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => {
  initAudio();
  if (actx && actx.state === 'suspended') { try { actx.resume(); } catch (err) { } }
  if (state !== 'playing') { begin(); return; }
  if (pointerId !== null) return;
  pointerId = e.pointerId; startX = e.clientX; startY = e.clientY;
  stickX = 0; stickY = 0;
  try { el.setPointerCapture(e.pointerId); } catch (err) { }
  e.preventDefault();
});
el.addEventListener('pointermove', (e) => {
  if (pointerId === null || e.pointerId !== pointerId) return;
  const rect = el.getBoundingClientRect();
  const scale = Math.max(52, Math.min(rect.width, rect.height) * 0.34);
  stickX = Math.max(-1, Math.min(1, (e.clientX - startX) / scale));
  stickY = Math.max(-1, Math.min(1, -(e.clientY - startY) / scale));
  e.preventDefault();
});
function onUp(e) { if (e.pointerId !== pointerId) return; pointerId = null; stickX = 0; stickY = 0; }
el.addEventListener('pointerup', onUp);
el.addEventListener('pointercancel', onUp);

const keys = {};
function refreshKeys() {
  keyX = ((keys['arrowright'] || keys['d']) ? 1 : 0) - ((keys['arrowleft'] || keys['a']) ? 1 : 0);
  keyY = ((keys['arrowup'] || keys['w']) ? 1 : 0) - ((keys['arrowdown'] || keys['s']) ? 1 : 0);
}
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].indexOf(k) >= 0) e.preventDefault();
  if (k === 'enter' && state !== 'playing') { ensureAudio(); begin(); return; }
  if (k === 'f') { ensureAudio(); fireBolt(); return; }
  keys[k] = true; refreshKeys();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; refreshKeys(); });
fireBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); ensureAudio(); fireBolt(); });
boostBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); btnBoost = true; ensureAudio(); boostBtn.classList.add('down'); });
boostBtn.addEventListener('pointerup', (e) => { e.preventDefault(); btnBoost = false; boostBtn.classList.remove('down'); });
boostBtn.addEventListener('pointerleave', () => { btnBoost = false; boostBtn.classList.remove('down'); });
muteBtn.addEventListener('pointerdown', toggleMute);
paintMute();
try {
  if (localStorage.getItem('ozza-muted') === '1') {
    muted = true; paintMute();
  }
} catch (e) { }

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

// ---------------------------------------------------------------- update
let lastScore = -1, lastLives = -1, lastCombo = -1;
let frameAvg = 16, frameCount = 0, frameSum = 0, degraded = 0;
let renderScale = 1, cap30 = false;
let telem = null;
let lastCalls = 0, lastTris = 0;

function update(dt) {
  time += dt;
  const playing = state === 'playing';
  const boostOn = playing && (btnBoost || keys[' ']) && fuel > 0.02;
  if (boostOn && !wasBoost && fuel > 0.2) honk('honk-boost', 1.06, 0.4);
  wasBoost = boostOn;
  if (boostOn) fuel = Math.max(0, fuel - dt * 0.42);
  else fuel = Math.min(1, fuel + dt * 0.16);

  let adv = 0;
  if (playing) {
    const target = Math.min(44, (19 + dist * 0.012) * LEVELS[level].mul);
    speed += (target - speed) * Math.min(1, dt * 0.8);
    adv = speed * (boostOn ? 1.7 : 1) * dt;
    dist += adv;
    score += adv * 0.6;
  } else if (state === 'ready') {
    adv = 6 * dt;
  } else {
    adv = 1.6 * dt;
  }

  // world scroll
  for (let i = 0; i < SEG_COUNT; i++) {
    const baseZ = -i * SEG_LEN;
    if (baseZ + segZ[i] > 70) {
      segZ[i] -= WORLD_SPAN;
      applySegment(i);
    }
  }
  // shift segment content forward
  if (adv > 0) {
    for (let i = 0; i < SEG_COUNT; i++) {
      segZ[i] += adv;
      applySegment(i);
    }
    dashOffset = (dashOffset + adv) % 15;
    layoutDashes(dashOffset);
    asphaltTex.offset.y -= adv / 2.4;
  }

  if (playing) {
    const ix = clamp(stickX + keyX, -1, 1), iy = clamp(stickY + keyY, -1, 1);
    // R5: slower side speed and a narrower lane keep the hero off the wall and keep him upright
    // (a hard thumb drag used to pin him at x=-10.2, where no ring can reach).
    hx = clamp(hx + ix * 13 * dt, -8.6, 8.6);
    hy = clamp(hy + iy * 11 * dt, 1.2, 11);
    yaw += (-ix * 0.14 - yaw) * Math.min(1, dt * 6);
    bank += (-ix * 0.34 - bank) * Math.min(1, dt * 7);
    pitch += ((-iy * 0.16 - 0.05) - pitch) * Math.min(1, dt * 6);
    pitch = clamp(pitch, -0.12, 0.12);
    bank = clamp(bank, -0.20, 0.20);

    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 1; }
    if (invuln > 0) invuln -= dt;

    sinceRing += adv;
    if (sinceRing > 16 + Math.random() * 10) {
      sinceRing = 0;
      const free = rings.filter((r) => !r.live);
      if (free.length) {
        const r = free[0];
        // R1: spawn near the hero's current line, not anywhere across a 16-unit street, so a ring is
        // reachable with one small thumb move.
        r.x = clamp(hx + (Math.random() * 2 - 1) * 5.5, -8.5, 8.5);
        r.y = clamp(hy + (Math.random() * 2 - 1) * 3.0, 1.8, 9.2);
        r.z = -180;
        r.live = true; r.mesh.visible = true;
      }
    }
    if (dist > 120) {
      sinceDrone += adv;
      if (sinceDrone > 80 + Math.random() * 60) {
        sinceDrone = 0;
        const free = drones.filter((d) => !d.live);
        if (free.length) {
          const d = free[0];
          d.x = (Math.random() * 2 - 1) * 8.5;
          d.y = 2 + Math.random() * 7;
          d.z = -230;
          d.ph = Math.random() * 6.28;
          d.amp = 0.6 + Math.random() * 1.6;
          d.live = true; d.obj.visible = true;
        }
      }
    }
  }

  // rings
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    if (!r.live) continue;
    const pz = r.z;
    r.z += adv; r.spin += dt * 2.0;
    // R2 (revised): no positional pull. Rings stay fixed in world space; the hero flies to them.
    // The generous hit radius and the crossing test below are what keep a near miss a hit.
    r.mesh.position.set(r.x, r.y, r.z);
    r.mesh.rotation.set(0, 0, r.spin);
    // R3: pz/r.z crossing test cannot tunnel when a slow frame jumps 5-9 units at once.
    if (playing && pz < 2.8 && r.z > -2.8 && Math.hypot(r.x - hx, r.y - hy) < 2.9) {
      score += 10 * Math.min(combo, 9);
      coins += 1;
      superT = Math.min(1, superT + 0.10); paintSuper();
      if (coinsEl) coinsEl.textContent = String(coins);
      zalam = Math.max(0, zalam - 0.035);
      blockRings += 1;
      if (blockRings >= needFor(blocks)) {
        blockRings = 0; blocks += 1;
        relightDistrict(hx, 0);
        zalam = Math.max(0, zalam - 0.10);
        honk('gaggle', 1.08, 0.34);
        showHint('زيزو: نور بلوك جديد رجع! ' + blocks + '/' + DISTRICTS);
        if (blocks >= DISTRICTS && !boss.live && !boss.done) {
          spawnBoss();
          continue;
        }
      }
      combo = Math.min(9, combo + 1); comboTimer = 3.2;
      burst(r.x, r.y, r.z, 16);
      if (!honk('honk-ring', 1 + Math.min(combo, 6) * 0.05, 0.42)) tone(560 + combo * 70, 0.2, 'triangle', 0.2, 900 + combo * 90);
      r.live = false; r.mesh.visible = false;
      continue;
    }
    if (r.z > 3.5) { r.live = false; r.mesh.visible = false; }
  }
  // Zizo feather pickups
  if (playing) {
    if (rapidT > 0) rapidT = Math.max(0, rapidT - dt);
    sincePickup += adv;
    if (sincePickup > 260 + Math.random() * 90) {
      sincePickup = 0;
      const free = pickups.find((q) => !q.live);
      if (free) {
        free.kind = Math.floor(Math.random() * 3);
        free.x = (Math.random() * 2 - 1) * 7.5;
        free.y = 2.4 + Math.random() * 5.5;
        free.z = -200;
        free.live = true; free.obj.visible = true;
      }
    }
  }
  for (let i = 0; i < pickups.length; i++) {
    const q = pickups[i];
    if (!q.live) continue;
    q.z += adv;
    q.obj.position.set(q.x, q.y + Math.sin(time * 2.4 + i) * 0.25, q.z);
    q.core.rotation.y += dt * 2.2; q.core.rotation.x += dt * 1.3;
    if (playing && Math.abs(q.z) < 2.8 && Math.hypot(q.x - hx, q.y - hy) < 2.3) {
      q.live = false; q.obj.visible = false;
      burst(q.x, q.y, q.z, 18);
      if (!honk('honk-ring', 1.35, 0.45)) tone(760, 0.2, 'triangle', 0.2, 1100);
      if (q.kind === 0) { lives = Math.min(5, lives + 1); }
      else if (q.kind === 1) { rapidT = 8; }
      else { fuel = 1; }
      showHint(PICKUP_HINTS[q.kind]);
      updateHud();
      continue;
    }
    if (q.z > 3.5) { q.live = false; q.obj.visible = false; }
  }

  // drones
  for (let i = 0; i < drones.length; i++) {
    const d = drones[i];
    if (!d.live) continue;
    d.z += adv * 1.1;
    const y = d.y + Math.sin(time * 2 + d.ph) * d.amp;
    d.obj.position.set(d.x, y, d.z);
    d.obj.rotation.y += dt * 1.2;
    if (playing && Math.abs(d.z) < 2.0 && Math.hypot(d.x - hx, y - hy) < 1.7 && invuln <= 0) {
      if (level === 0) { lives = Math.min(5, Math.max(lives, 3)); spinT = 1.15; } else { lives -= 1; }
      invuln = 1.7; shake = 1; flash = 0.7; combo = 1; comboTimer = 0;
      burst(d.x, y, d.z, 22);
      noiseHit(0.34, 0.5);
      if (!honk('honk-hit', 0.88, 0.62)) tone(120, 0.3, 'sine', 0.28, 48);
      lightsOut = 1.5;
      d.live = false; d.obj.visible = false;
      if (lives <= 0) {
        honk('gaggle', 0.96, 0.5);
        endRun(false, 0);
      }
      continue;
    }
    if (d.z > 4) { d.live = false; d.obj.visible = false; }
  }

  // Dr. Zalam himself
  if (boss.live) {
    if (boss.z < -21) boss.z += (adv * 0.5 + 5.5 * dt);
    boss.x = Math.sin(time * 0.75) * 5.2;
    boss.y = 6.0 + Math.sin(time * 1.25) * 1.1;
    bossObj.position.set(boss.x + (boss.flash > 0 ? Math.sin(time * 70) * 0.09 : 0), boss.y, boss.z);
    bossObj.rotation.y = Math.sin(time * 0.5) * 0.16;
    if (boss.flash > 0) boss.flash = Math.max(0, boss.flash - dt);
    if (playing) {
      boss.laserCd -= dt;
      if (boss.laserCd <= 0) {
        boss.laserCd = Math.max(1.2, 2.6 - level * 0.35);
        const l = bossLasers.find((q) => !q.live);
        if (l) {
          l.live = true;
          l.x = boss.x; l.y = boss.y - 0.6; l.z = boss.z + 1.2;
          const dx = hx - l.x, dy = hy - l.y, dz = 0 - l.z;
          const dd = Math.max(0.001, Math.hypot(dx, dy, dz));
          const sp = 30 + level * 6;
          l.vx = dx / dd * sp; l.vy = dy / dd * sp; l.vz = dz / dd * sp;
          l.obj.position.set(l.x, l.y, l.z); l.obj.visible = true;
          if (!honk('honk-boost', 0.7, 0.3)) tone(220, 0.16, 'square', 0.18, 90);
        }
      }
    }
  }
  for (let i = 0; i < bossLasers.length; i++) {
    const l = bossLasers[i];
    if (!l.live) continue;
    l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
    l.obj.position.set(l.x, l.y, l.z);
    l.obj.scale.setScalar(1 + Math.sin(time * 30) * 0.2);
    if (playing && Math.hypot(l.x - hx, l.y - hy, l.z) < 1.6 && invuln <= 0) {
      if (level === 0) { lives = Math.min(5, Math.max(lives, 3)); spinT = 1.15; } else { lives -= 1; }
      invuln = 1.7; shake = 1; flash = 0.7; combo = 1; comboTimer = 0;
      burst(l.x, l.y, l.z, 20); lightsOut = 1.2;
      if (!honk('honk-hit', 0.88, 0.6)) tone(120, 0.3, 'sine', 0.28, 48);
      l.live = false; l.obj.visible = false;
      if (lives <= 0) {
        honk('gaggle', 0.96, 0.5);
        endRun(false, 0);
      }
      continue;
    }
    if (l.z > 14 || Math.abs(l.x) > 30 || l.y < -2 || l.y > 26) { l.live = false; l.obj.visible = false; }
  }

  // Oza's light bolts
  if (fireCd > 0) fireCd = Math.max(0, fireCd - dt);
  for (let i = 0; i < bolts.length; i++) {
    const b = bolts[i];
    if (!b.live) continue;
    b.z -= 62 * dt;
    b.obj.position.set(b.x, b.y, b.z);
    b.obj.scale.setScalar(1 + Math.sin(time * 26) * 0.14);
    for (let j = 0; j < drones.length; j++) {
      const d = drones[j];
      if (!d.live) continue;
      const dy = d.y + Math.sin(time * 2 + d.ph) * d.amp;
      if (Math.abs(d.z - b.z) < 2.4 && Math.hypot(d.x - b.x, dy - b.y) < 2.0) {
        d.live = false; d.obj.visible = false;
        score += 25; burst(d.x, dy, d.z, 18);
        if (!honk('honk-hit', 1.45, 0.4)) noiseHit(0.2, 0.3);
        b.live = false; b.obj.visible = false;
        break;
      }
    }
    if (boss.live && b.live && Math.abs(boss.z - b.z) < 3.4 && Math.hypot(boss.x - b.x, (boss.y - 0.2) - b.y) < 3.6) {
      b.live = false; b.obj.visible = false;
      damageBoss(14 + level * 2);
      continue;
    }
    if (b.z < -120) { b.live = false; b.obj.visible = false; }
  }

  // sparks
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += (p.vz + adv * 0.5) * dt;
    p.vx *= 0.95; p.vy *= 0.95; p.vz *= 0.95;
    p.life -= dt;
    if (p.life <= 0) parts.splice(i, 1);
  }
  const n = Math.min(parts.length, SPARKS);
  for (let i = 0; i < n; i++) {
    const p = parts[i];
    sparkPos[i * 3] = p.x; sparkPos[i * 3 + 1] = p.y; sparkPos[i * 3 + 2] = p.z;
  }
  sparkGeo.setDrawRange(0, n);
  sparkGeo.attributes.position.needsUpdate = true;
  sparkMat.opacity = 0.9;

  if (shake > 0) shake = Math.max(0, shake - dt * 2.2);
  if (spinT > 0) spinT = Math.max(0, spinT - dt * 1.6);
  if (flash > 0) flash = Math.max(0, flash - dt * 3);

  if (glowPoints) {
    const garr = glowPoints.geometry.attributes.position.array;
    let gdirty2 = false;
    for (let i = 0; i < glowPlacements.length; i++) {
      const g = glowPlacements[i];
      const near = Math.abs(garr[g.i * 3 + 2] - camera.position.z) < 12;
      const ty = near ? -90 : g.y;
      if (garr[g.i * 3 + 1] !== ty) { garr[g.i * 3 + 1] = ty; gdirty2 = true; }
    }
    if (gdirty2) glowPoints.geometry.attributes.position.needsUpdate = true;
  }
  if (rainPoints) {
    const rp = rainPoints.geometry.attributes.position;
    const arr = rp.array;
    const cnt = arr.length / 3;
    for (let i = 0; i < cnt; i++) {
      arr[i * 3 + 1] -= rainVel[i] * dt;
      arr[i * 3 + 2] += adv * 0.9;
      if (arr[i * 3 + 1] < 0.15 || arr[i * 3 + 2] > 10) {
        arr[i * 3] = hx + (Math.random() * 2 - 1) * 22;
        arr[i * 3 + 1] = 17 + Math.random() * 9;
        arr[i * 3 + 2] = -Math.random() * 120;
      }
    }
    rp.needsUpdate = true;
  }

  if (windNodes) {
    const steerAmt = Math.abs(clamp(stickX + keyX, -1, 1));
    const wt = NOMIX ? 0 : (playing ? (0.018 + speed * 0.0014 + steerAmt * 0.05 + (boostOn ? 0.055 : 0)) : 0.0);
    windNodes.wg.gain.value += (wt - windNodes.wg.gain.value) * Math.min(1, dt * 4);
    windNodes.wlp.frequency.value = 480 + speed * 26;
  }

  // hero transform + animation
  hero.position.set(hx, hy + 0.55 + Math.sin(time * 2.4) * 0.06, 0);
  heroRim.position.set(hx + 1.0, 3.3, -2.5);
  const blobH = Math.max(0, hy - 1.0);
  heroBlob.position.set(hx, 0.05, 0);
  // he hovers, so this is a soft blob on the ground beneath him: it widens and fades as he rises,
  // and it is never allowed to read as a hard contact patch under floating feet
  const blobR = 1.95 + blobH * 0.42;
  heroBlob.scale.set(blobR, blobR, 1);
  heroBlob.material.opacity = Math.max(0.05, 0.52 - blobH * 0.085);
  flyTilt += (((state === 'playing') ? (heroTextured ? 0.30 : 0.26) : 0) - flyTilt) * Math.min(1, dt * 3);
  if (winPose && state === 'over') {
    hx += (0 - hx) * Math.min(1, dt * 4);
    hy += (4.0 - hy) * Math.min(1, dt * 4);
    hero.position.set(hx, hy + 0.55 + Math.sin(time * 1.6) * 0.05, 0);
    hero.rotation.set(-0.04, 0, 0);
  } else {
    hero.rotation.set(pitch * 0.7 + flyTilt, yaw + dbgYaw + spinT * spinT * 1.2, bank);
  }
  if (heroMixer) {
    const wantRun = state === 'playing' ? 1 : 0;
    heroRunW += (wantRun - heroRunW) * Math.min(1, dt * 4);
    if (heroRun) { heroRun.setEffectiveWeight(heroRunW); heroRun.timeScale = 1 + (speed - 20) * 0.02; }
    if (heroIdle) heroIdle.setEffectiveWeight(1 - heroRunW);
    heroMixer.update(dt);
    if (heroBones) {
      const B = heroBones;
      const fl = Math.sin(time * 7.5) * 0.05;
      const roll = bank * 0.6;
      // superhero tuck: both arms swept forward along the body, hands together ahead of the head
      if (B.LeftArm) { B.LeftArm.rotation.set(0, -1.55 + fl, -0.05 + roll * 0.18); }
      if (B.RightArm) { B.RightArm.rotation.set(0, 1.55 - fl, 0.05 + roll * 0.18); }
      if (B.LeftForeArm) B.LeftForeArm.rotation.set(0, 0, -0.15);
      if (B.RightForeArm) B.RightForeArm.rotation.set(0, 0, 0.15);
      if (B.LeftUpLeg) B.LeftUpLeg.rotation.set(0.32, 0, 0.07);
      if (B.RightUpLeg) B.RightUpLeg.rotation.set(0.32, 0, -0.07);
      if (B.LeftLeg) B.LeftLeg.rotation.set(0.20, 0, 0);
      if (B.RightLeg) B.RightLeg.rotation.set(0.20, 0, 0);
      if (B.Spine) B.Spine.rotation.set(0.18, 0, roll * 0.3);
      if (B.Head) B.Head.rotation.set(-0.32, 0, 0);
      const ov = window.__poseOverride;
      if (ov) for (const k in ov) { const bn = B[k]; if (bn) bn.rotation.set(ov[k][0], ov[k][1], ov[k][2]); }
    }
  }
  const swing = Math.sin(time * 2.2) * 0.1;
  armL.rotation.x = -1.1 + swing; armR.rotation.x = -1.1 - swing;
  armL.rotation.z = 0.5; armR.rotation.z = -0.5;
  legL.rotation.x = -0.3 + swing * 0.5; legR.rotation.x = -0.3 - swing * 0.5;
  // Q1: never hide the hero. A fast emissive pulse reads as damage without him leaving the frame.
  hero.visible = true;
  const hitFlash = invuln > 0 ? 0.55 + 0.45 * Math.sin(time * 26) : 0;
  for (let i = 0; i < heroMats.length; i++) {
    const hm = heroMats[i];
    hm.m.emissive.setRGB(hm.e.r + 0.12 * hitFlash, hm.e.g + 0.02 * hitFlash, hm.e.b + 0.02 * hitFlash);
    hm.m.emissiveIntensity = hm.i + 0.18 * hitFlash;
  }
  // the flash now rides the rim light instead of washing every material: he stays readable and only his edges pop
  heroRim.intensity = 215 + 300 * hitFlash;
  const capePos = capeGeo.attributes.position;
  for (let i = 0; i < capePos.count; i++) {
    const bx = capeBase[i * 3], by = capeBase[i * 3 + 1];
    const t = (by + 0.56) / 1.12;
    const amp = 0.10 + Math.min(0.5, speed * 0.014) + (boostOn ? 0.16 : 0);
    capePos.setZ(i, Math.sin(time * (5.5 + speed * 0.12) - t * 4.5 + bx * 1.6) * amp * (1 - t * 0.55));
    capePos.setX(i, bx * (1 + 0.12 * t));
  }
  capePos.needsUpdate = true;
  capeGeo.computeVertexNormals();

  // flags
  for (let i = 0; i < flagMeshes.length; i++) {
    const f = flagMeshes[i];
    if (Math.abs(f.mesh.position.z) > 140) continue;
    const g = f.mesh.geometry;
    if (!f.baseArr) f.baseArr = g.attributes.position.array.slice();
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const bx = f.baseArr[k * 3];
      const u = (bx + 1.15) / 2.3;
      pos.setZ(k, Math.sin(time * 3.4 + u * 5.5 + f.oz) * 0.22 * u);
    }
    pos.needsUpdate = true;
  }
  // boats bob
  boatGroup.children.forEach((b, i) => {
    b.position.y = WATER_Y + 0.3 + Math.sin(time * 0.9 + i) * 0.12;
    b.rotation.z = Math.sin(time * 0.7 + i) * 0.04;
  });

  // camera
  if (state === 'ready') {
    const a = time * 0.35;
    camera.position.set(hx + Math.sin(a) * 3.4, hy + 1.15, 7.2 + Math.cos(a) * 1.2);
    camTarget.set(hx, hy + 0.25, 0);
    camera.lookAt(camTarget);
  } else {
    // Stage E: the camera follows 62% of the hero's x, so the street reads diagonally and the
    // buildings get a side face, while he stays well inside the frame
    camX += (hx * 0.90 - camX) * Math.min(1, dt * 26);
    camY += ((hy + 1.7) - camY) * Math.min(1, dt * 12);
    const sx = (Math.random() * 2 - 1) * shake * 0.24, sy = (Math.random() * 2 - 1) * shake * 0.24;
    camera.position.set(camX + sx + 0.6, camY + sy, 9.0 + speed * 0.015);
    camTarget.set(camX - 0.62, hy + 0.85, -16);
    camera.lookAt(camTarget);
  }
  sky.position.set(camera.position.x, 0, camera.position.z);
  updateCrowd(dt, adv);
  if (lightsOut > 0) lightsOut = Math.max(0, lightsOut - dt);
  const powerCut = lightsOut > 0 ? 0.22 : 1;
  const relit = 1 + blocks * 0.14;
  lampHeadMat.emissiveIntensity = 3.2 * powerCut * relit;
  lampLight.position.set(9, 5.2, 0);
  lampLight.intensity = (850 + Math.sin(time * 3.1) * 40) * powerCut * relit;
  for (let i = 0; i < relitGlows.length; i++) {
    const g = relitGlows[i];
    g.t += dt;
    g.mesh.material.opacity = Math.min(1, g.t / 0.7) * 0.75;
  }
  if (chargeT > 0) {
    chargeT = Math.max(0, chargeT - dt);
    const k = chargeT / 0.22;
    chargeSprite.visible = k > 0;
    chargeSprite.scale.setScalar(0.6 + (1 - k) * 2.4);
    chargeSprite.material.opacity = k * 0.95;
  }
  if (state === 'playing') {
    const zBase = level === 0 ? (comboTimer > 0 ? 0.0015 : 0.007) : 0.028;
    const zDrift = boss.live ? 0 : zBase;
    zalam = Math.min(level === 0 ? 0.82 : 1, zalam + dt * zDrift);
    if (zalam >= 1) {
      honk('gaggle', 0.86, 0.5);
      endRun(false, 0);
    }
  }
  // R7: the ring pips used to repaint only when the block count or the Zalam meter moved, so within a
  // block the pips never filled. Track blockRings too.
  if (blocks !== lastBlocks || blockRings !== lastBlockRings || Math.abs(zalam - lastZalam) > 0.005 || boss.live !== lastBossLive) {
    lastBlocks = blocks; lastBlockRings = blockRings; lastZalam = zalam; lastBossLive = boss.live; updateGoal();
  }

  if (score !== lastScore || lives !== lastLives || combo !== lastCombo) {
    lastScore = score; lastLives = lives; lastCombo = combo; updateHud();
  }
}

// ---------------------------------------------------------------- loop
function animate(now) {
  requestAnimationFrame(animate);
  if (cap30 && now - (animate.last || 0) < 32) return;
  const dtCap = (typeof RECMODE !== 'undefined' && RECMODE) ? 0.34 : 0.05;
  const dt = Math.min(dtCap, Math.max(0.001, (now - (animate.last || now)) / 1000));
  animate.last = now;
  update(dt);
  if (composer) composer.render(); else renderer.render(scene, camera);
  lastCalls = renderer.info.render.calls;
  lastTris = renderer.info.render.triangles;
  renderer.info.reset();

  frameSum += dt * 1000; frameCount++;
  if (frameCount >= 60) {
    frameAvg = frameSum / frameCount;
    frameSum = 0; frameCount = 0;
    if (frameAvg > 26 && degraded < 1) {
      degraded = 1;
      dprCap = 1;
      renderScale = isMobile ? 0.85 : 1;
      if (!LOWQ) renderer.setPixelRatio(Math.max(0.7, dprCap * renderScale));
      sizePostFx(window.innerWidth, window.innerHeight);
    } else if (frameAvg > 33 && degraded < 2) {
      degraded = 2;
      if (bloom) bloom.enabled = false;
      renderScale = isMobile ? 0.75 : 1;
      if (!LOWQ) renderer.setPixelRatio(Math.max(0.65, dprCap * renderScale));
      sizePostFx(window.innerWidth, window.innerHeight);
    } else if (frameAvg > 30 && degraded >= 2 && !cap30) {
      cap30 = true;
    }
  }
  if (DEBUG && !telem) {
    telem = document.createElement('div');
    telem.style.cssText = 'position:fixed;left:8px;bottom:56px;z-index:9;font:11px/1.35 ui-monospace,monospace;color:#9fe0ff;background:rgba(4,8,18,.55);padding:4px 6px;border-radius:6px;pointer-events:none;letter-spacing:.2px';
    document.body.appendChild(telem);
  }
  if (telem) telem.textContent = Math.round(1000 / frameAvg) + ' fps · ' + frameAvg.toFixed(1) + ' ms · ' + lastCalls + ' calls · ' + renderer.getPixelRatio().toFixed(2) + 'x' + (cap30 ? ' · 30 cap' : '');
  window.__ozzaStats = { fps: Math.round(1000 / frameAvg), ms: +frameAvg.toFixed(1), calls: lastCalls, tris: lastTris, degraded, scale: +renderScale.toFixed(2), hx: +hx.toFixed(2), hy: +hy.toFixed(2), stickX: +stickX.toFixed(2), cap30, tier: isMobile ? 'mobile' : 'desktop', shadows: renderer.shadowMap.enabled, bloom: !!bloom, reflect: !!mirror, dpr: renderer.getPixelRatio() };
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  sizePostFx(w, h);
}
window.addEventListener('resize', resize);

// ------------------------------------------------------------------ boot
async function init() {
  let done = 0;
  await Promise.all(MODEL_NAMES.map(async (n) => {
    try {
      const g = await loadModel(n);
      prefabs[n] = toPrefab(g);
    } catch (e) {
      console.warn('model failed', n, e);
    }
    done++;
    if (barEl) barEl.style.width = Math.round((done / MODEL_NAMES.length) * 100) + '%';
  }));

// ------------------------------------------------------------ street life
// static silhouettes that scroll with the world: no colliders, no animation,
// nothing inside |x| < 13.6, nothing on the road (see spec section B)
let pedMat = null, carMat = null, tankMat = null, dishMat = null, cartMat = null;
function streetMats() {
  if (pedMat) return;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 256);
  const fig = (ox, h, w, umb) => {
    const cx = ox + 128, base = 250;
    g.fillStyle = '#22252f';
    g.fillRect(cx - w * 0.30, base - h * 0.46, w * 0.24, h * 0.46);
    g.fillRect(cx + w * 0.06, base - h * 0.46, w * 0.24, h * 0.46);
    g.beginPath(); g.moveTo(cx - w * 0.44, base - h * 0.44); g.lineTo(cx - w * 0.30, base - h * 0.84);
    g.lineTo(cx + w * 0.30, base - h * 0.84); g.lineTo(cx + w * 0.44, base - h * 0.44); g.closePath(); g.fill();
    g.beginPath(); g.arc(cx, base - h * 0.92, w * 0.21, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,186,110,0.9)'; g.lineWidth = 4; g.stroke();
    if (umb) { g.beginPath(); g.arc(cx, base - h * 1.04, w * 0.8, Math.PI, Math.PI * 2); g.fillStyle = '#22252f'; g.fill(); g.stroke(); }
  };
  fig(0, 1.0, 1.0, false);
  fig(256, 1.0, 1.0, true);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  pedMat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, fog: true });
  carMat = new THREE.MeshLambertMaterial({ color: 0x2f333d });
  tankMat = new THREE.MeshLambertMaterial({ color: 0x3b414d });
  dishMat = new THREE.MeshLambertMaterial({ color: 0x4a4f5a });
  cartMat = new THREE.MeshLambertMaterial({ color: 0x3a2f26 });
}
function buildStreetLife(seg) {
  streetMats();
  const baseZ = -seg * SEG_LEN;
  const PAVE_X = 17.4;
  // pedestrians: 4 per segment, pavement only, facing +z
  for (let i = 0; i < 4; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * (16.2 + rnd() * 2.8);
    const z = baseZ - 4 - rnd() * (SEG_LEN - 8);
    const g = new THREE.PlaneGeometry(0.95, 1.6);
    const cell = rnd() < 0.5 ? 0 : 1;
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (cell * 0.5) + uv.getX(k) * 0.5, uv.getY(k));
    uv.needsUpdate = true;
    addStatic(g, pedMat, seg, x, 0.42 + 0.8, z, 0);
  }
  // parked cars on the kerb, never in the lane
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const x = side * 14.6;
    const z = baseZ - 6 - rnd() * (SEG_LEN - 12);
    const ry = rnd() < 0.5 ? 0 : Math.PI;
    addStatic(new THREE.BoxGeometry(1.7, 0.62, 4.0), carMat, seg, x, 0.62, z, ry);
    addStatic(new THREE.BoxGeometry(1.45, 0.5, 2.1), carMat, seg, x, 1.12, z, ry);
  }
  // rooftop tanks and dishes break the roofline against the haze
  for (let i = 0; i < 3; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * (21 + rnd() * 7);
    const z = baseZ - 4 - rnd() * (SEG_LEN - 8);
    const y = 11 + rnd() * 7;
    addStatic(new THREE.CylinderGeometry(0.7, 0.7, 1.1, 8), tankMat, seg, x, y, z, 0);
    if (rnd() < 0.7) addStatic(new THREE.SphereGeometry(0.45, 8, 6), dishMat, seg, x + 1.6, y - 0.2, z + 1.4, 0);
  }
  // one vendor cart with a warm bulb, sometimes
  if (rnd() < 0.5) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * 17.5, z = baseZ - 8 - rnd() * (SEG_LEN - 16);
    addStatic(new THREE.BoxGeometry(1.3, 0.9, 1.9), cartMat, seg, x, 0.85, z, 0);
    addStatic(new THREE.BoxGeometry(1.5, 0.08, 2.1), cartMat, seg, x, 1.75, z, 0);
    addGlow(x, 1.95, z, 3.0, 0xffa040, seg);
  }
}

  for (let i = 0; i < SEG_COUNT; i++) buildSegment(i);
  for (let i = 0; i < SEG_COUNT; i++) buildStreetLife(i);
  buildLampStreaks();
  buildStaticProps();
  buildGlowPoints();
  buildInstances();
  for (let i = 0; i < SEG_COUNT; i++) applySegment(i);
  resize();
  showStart();
  updateHud();
  requestAnimationFrame(animate);
  window.__ozzaDebug = {
    hero, camera, scene,
    setYaw: (v) => { dbgYaw = v; },
    state: () => state,
    where: () => {
      const v = new THREE.Vector3();
      hero.getWorldPosition(v);
      const p = v.clone().project(camera);
      return { visible: hero.visible, pos: [v.x, v.y, v.z], ndc: [p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2)], cam: [camera.position.x.toFixed(1), camera.position.y.toFixed(1), camera.position.z.toFixed(1)], kids: hero.children.length, t: time.toFixed(1) };
    },
    relight: () => { blocks = Math.min(DISTRICTS, blocks + 1); relightDistrict(hx, 0); updateGoal(); },
    win: () => { blocks = DISTRICTS; celebrate(); state = 'over'; showOver(true); },
    fire: () => { fireCd = 0; fireBolt(); },
    boss: () => ({ live: boss.live, done: boss.done, hp: Math.round(boss.hp), maxHp: boss.maxHp, z: +boss.z.toFixed(1), lasers: bossLasers.filter((l) => l.live).length }),
    spawnBoss, hitBoss: (n) => damageBoss(n || 20), level: (n) => { level = n | 0; },
    audio: () => ({ state: actx && actx.state, muted, gain: master ? master.gain.value : null, live: liveSfx.length, rain: !!rainNodes }),
    audioCtl: { suspend: () => { try { actx.suspend(); } catch (e) { } }, state: () => (actx ? actx.state : 'none') },
    sfx: () => ({ state: actx && actx.state, keys: Object.keys(SFX), log: window.__sfxLog || [], miss: window.__sfxMiss || [] }),
    goal: () => ({ blocks, blockRings, zalam, level, combo, state, runId }),
    coins: () => coins, rapid: () => +rapidT.toFixed(1), super: () => +superT.toFixed(2), superSet: (v) => { superT = Math.max(0, Math.min(1, v)); paintSuper(); return +superT.toFixed(2); },
    drop: (k) => { const q = pickups.find((x) => !x.live); if (!q) return 'busy'; q.kind = k | 0; q.x = hx; q.y = hy; q.z = -6; q.live = true; q.obj.visible = true; return q.kind; }
  };
  if (bootEl) bootEl.classList.add('done');
  setTimeout(() => { if (bootEl && bootEl.parentNode) bootEl.parentNode.removeChild(bootEl); }, 600);
}
init().catch((e) => {
  console.error(e);
  window.__ozzaErr = String((e && e.stack) || e);
  if (bootEl) bootEl.innerHTML = '<div class="fallback">Could not start the game.</div>';
});

