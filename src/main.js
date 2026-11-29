// Emeğin Yürüyüşü — 3D scroll-driven sunum
// Derleme: npm run build  →  assets/js/app.js
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* =========================================================
   Yardımcılar
   ========================================================= */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * ((seed - 1) / 2147483646); };
function hash(x, y) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 5; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }

const ERA = { a: new THREE.Color('#ffb547'), b: new THREE.Color('#5ad8ff'), c: new THREE.Color('#ff5c8a') };
const STATION_ERA = ['a', 'a', 'a', 'a', 'b', 'b', 'b', 'c', 'c', 'c'];
const isMobile = matchMedia('(max-width: 900px)').matches;

/* =========================================================
   DOM: kartlar, kaydırma, navigasyon (WebGL olmasa da çalışır)
   ========================================================= */
const cards = [...document.querySelectorAll('.card')];
const N = cards.length;
const scroller = document.getElementById('scroller');
const counter = document.getElementById('counter');
const hint = document.getElementById('hint');
const fill = document.querySelector('.tl-fill');
const ticksEl = document.querySelector('.tl-ticks');
const help = document.getElementById('help');

const chFirst = {}; // bölüm -> ilk adım
cards.forEach((c, i) => { const ch = c.dataset.ch; if (ch && chFirst[ch] === undefined) chFirst[ch] = i; });

const YEARS = ['1990', '1991', '1994–95', '1995', '2009–10', '2015', '2017–18', '2022', '2025–26', '2026'];
YEARS.forEach((y, k) => {
  const li = document.createElement('li');
  li.style.left = (chFirst[k + 1] / (N - 1) * 100) + '%';
  li.dataset.era = STATION_ERA[k];
  li.dataset.ch = k + 1;
  li.title = cards[chFirst[k + 1]].querySelector('h2')?.textContent || y;
  li.innerHTML = `<span>${y}</span>`;
  li.addEventListener('click', () => goTo(chFirst[k + 1]));
  ticksEl.appendChild(li);
});
const ticks = [...ticksEl.children];

let VH = innerHeight, VW = innerWidth;
const SH = () => (isMobile ? VH : innerHeight);
function layout() { scroller.style.height = (N * SH()) + 'px'; }
layout();

let sTarget = 0, sm = 0, current = -1, lastScrollT = 0, navLock = 0, onStep = null, tAcc = 0;
const FREEZE = new URLSearchParams(location.search).get('shot'); // test: ?shot=N (kaydırmadan adım N)
const readScroll = () => { sTarget = clamp(scrollY / SH(), 0, N - 1); };
addEventListener('scroll', () => { readScroll(); lastScrollT = performance.now(); hint.classList.add('hide'); }, { passive: true });

function goTo(i, instant = false) {
  i = clamp(Math.round(i), 0, N - 1);
  navLock = performance.now() + 900;
  scrollTo({ top: i * SH(), behavior: instant ? 'instant' : 'smooth' });
  hint.classList.add('hide');
}
const step = (d) => goTo(Math.round(sTarget) + d);

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (!help.hidden && (k === 'Escape' || k === 'h' || k === 'H')) { help.hidden = true; return; }
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); step(e.shiftKey && k === ' ' ? -1 : 1); }
  else if (['ArrowUp', 'ArrowLeft', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); step(-1); }
  else if (k === 'Home') { e.preventDefault(); goTo(0); }
  else if (k === 'End') { e.preventDefault(); goTo(N - 1); }
  else if (/^[0-9]$/.test(k)) { const ch = k === '0' ? 10 : +k; goTo(chFirst[ch]); }
  else if (k === 'f' || k === 'F') toggleFull();
  else if (k === 'h' || k === 'H' || k === '?') help.hidden = !help.hidden;
});
if (isMobile) {
  hint.innerHTML = 'Yukarı kaydır <span>· sonraki adım</span>';
  if (!document.documentElement.requestFullscreen) document.getElementById('btn-full').style.display = 'none';
}
function toggleFull() { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }
document.getElementById('btn-full').addEventListener('click', toggleFull);
document.getElementById('btn-help').addEventListener('click', () => { help.hidden = !help.hidden; });
help.addEventListener('click', (e) => { if (e.target === help || e.target.classList.contains('help-close')) help.hidden = true; });
document.querySelectorAll('[data-goto]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); goTo(+a.dataset.goto); }));
document.querySelectorAll('[data-goto-ch]').forEach((a) => a.addEventListener('click', () => goTo(chFirst[a.dataset.gotoCh])));

// Sayı animasyonu
const fmt = new Intl.NumberFormat('tr-TR');
function countUp(card) {
  card.querySelectorAll('.num').forEach((el) => {
    const to = +el.dataset.to, suf = el.dataset.suffix || '', t0 = performance.now(), dur = 1400;
    const tick = (now) => {
      const t = clamp((now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - t, 3)));
      el.textContent = fmt.format(v) + suf;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function setActive(i) {
  if (i === current) return;
  const prev = cards[current];
  if (prev) prev.classList.remove('active');
  current = i;
  const c = cards[i];
  c.classList.add('active', 'shown');
  countUp(c);
  document.body.dataset.era = c.dataset.era || 'a';
  counter.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(N).padStart(2, '0');
  const ch = +c.dataset.ch || 0;
  ticks.forEach((t, k) => {
    t.classList.toggle('current', k + 1 === ch);
    t.classList.toggle('passed', chFirst[k + 1] <= i);
  });
  history.replaceState(null, '', '#adim-' + i);
  if (onStep) onStep(i);
}

function updateCards() {
  const vh = innerHeight / 100;
  for (let i = 0; i < N; i++) {
    const c = cards[i], d = sm - i, ad = Math.abs(d);
    if (ad > 0.8) { if (c._vis) { c.style.visibility = 'hidden'; c._vis = false; } continue; }
    if (!c._vis) { c.style.visibility = 'visible'; c._vis = true; }
    const o = 1 - smooth(0.16, 0.52, ad);
    const center = c.dataset.side === 'center';
    const ty = -d * 26 * vh;
    const sc = 1 - ad * 0.05;
    c.style.opacity = o.toFixed(3);
    c.style.transform = center
      ? `translate3d(-50%, calc(-50% + ${ty}px), 0) scale(${sc})`
      : (isMobile ? `translate3d(0, ${ty}px, 0) scale(${sc})` : `translate3d(0, calc(-50% + ${ty}px), 0) scale(${sc})`);
  }
  fill.style.width = (sm / (N - 1) * 100) + '%';
  setActive(clamp(Math.round(sm), 0, N - 1));
}

// Başlangıç adımı: #adim-N veya ?s=N
(function initialStep() {
  const q = new URLSearchParams(location.search).get('s');
  const h = location.hash.match(/adim-(\d+)/);
  const i = q !== null ? +q : h ? +h[1] : 0;
  if (i > 0) { scrollTo(0, i * SH()); sTarget = sm = i; hint.classList.add('hide'); }
})();

/* =========================================================
   3D Dünya
   ========================================================= */
const canvas = document.getElementById('scene');
let renderer, scene, camera, composer, bloom, grainPass, world = null;
const glowMats = [];
let FOG = 0.0065;

function initGL() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.25 : 1.6));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#1d2542');
  scene.fog = new THREE.FogExp2('#262f4d', FOG);
  camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 5000);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.45, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grainPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
      float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); c.rgb += (r(vUv*1000.) - .5) * .035; gl_FragColor = c; }`,
  });
  composer.addPass(grainPass);
}

/* ---------- dokular ---------- */
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function makeWindowTex(lit = 0.35, warm = true) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const cols = 8, rows = 10;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const on = rnd() < lit;
      g.fillStyle = on ? (warm ? (rnd() < 0.8 ? '#ffcf8a' : '#bfe3ff') : '#cfe9ff') : '#0b0f18';
      g.globalAlpha = on ? rnd(0.55, 1) : 1;
      g.fillRect(x * w / cols + 6, y * h / rows + 6, w / cols - 12, h / rows - 10);
    }
    g.globalAlpha = 1;
  });
}
function textTexture(lines, { font = '900 220px "Big Shoulders Display"', color = '#fff', lineH = 1.0, pad = 40, glow = 0, stroke = null } = {}) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  g.font = font;
  const size = parseFloat(font.match(/(\d+)px/)[1]);
  const w = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width)) + pad * 2);
  const h = Math.ceil(size * lineH * lines.length + pad * 2);
  cv.width = w; cv.height = h;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    const y = pad + size * lineH * (i + 0.5);
    if (glow) { g.shadowColor = color; g.shadowBlur = glow; }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 6; g.strokeText(l, w / 2, y); }
    g.fillStyle = color; g.fillText(l, w / 2, y);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { tex: t, aspect: w / h };
}
function textPlane(lines, height, opts = {}) {
  const { tex, aspect } = textTexture(Array.isArray(lines) ? lines : [lines], opts);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1, 1, 1).multiplyScalar(Math.min(opts.bright || 1, 1.12)) }));
  m.renderOrder = 5;
  return m;
}
const radialTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

/* ---------- malzemeler & geometriler ---------- */
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0.08, flatShading: true, ...o });
const glowM = (c, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
let MAT, GEO;
const PERSON_T = { value: 0 };
// Düşük poligonlu insan: bacak, gövde, kollar, baş, saç; poz: stand | fist | sit | hold; isteğe bağlı baret
function personGeo(pose = 'stand', helmet = false, longHair = false) {
  const parts = [];
  const add = (geo, color, tint = 1, arm = 0) => {
    geo = geo.index ? geo.toNonIndexed() : geo;
    if (geo.attributes.uv) geo.deleteAttribute('uv');
    const n = geo.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n).fill(tint), 1));
    geo.setAttribute('arm', new THREE.BufferAttribute(new Float32Array(n).fill(arm), 1));
    parts.push(geo);
  };
  const B = (w, h, d, x, y, z, rx = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z);
  const C = (rt, rb, h, x, y, z, rx = 0, rz = 0, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg).rotateX(rx).rotateZ(rz).translate(x, y, z);
  const S = (r, x, y, z, sx = 1, sy = 1, sz = 1, det = 1) => new THREE.IcosahedronGeometry(r, det).scale(sx, sy, sz).translate(x, y, z);
  const skin = '#c99b78', pants = '#2b303c', shoe = '#141416', hair = longHair ? '#3b2619' : '#1d1a19';
  const sit = pose === 'sit', b = sit ? -0.42 : 0;
  if (sit) {
    for (const sx of [-0.1, 0.1]) { add(C(0.085, 0.078, 0.5, sx, 0.14, 0.24, Math.PI / 2), pants, 0); add(B(0.12, 0.09, 0.22, sx, 0.05, 0.56), shoe, 0); }
  } else {
    for (const sx of [-0.1, 0.1]) { add(C(0.085, 0.068, 0.8, sx, 0.44, 0), pants, 0); add(B(0.12, 0.08, 0.25, sx, 0.04, 0.04), shoe, 0); }
  }
  add(B(0.34, 0.17, 0.21, 0, 0.88 + b, 0), pants, 0);
  add(new THREE.CylinderGeometry(0.205, 0.165, 0.58, 8).scale(1, 1, 0.64).translate(0, 1.15 + b, 0), '#ffffff', 1);
  for (const sx of [-0.2, 0.2]) add(S(0.095, sx, 1.4 + b, 0, 1, 0.75, 1, 0), '#ffffff', 1);
  add(C(0.05, 0.055, 0.1, 0, 1.49 + b, 0), skin, 0);
  add(S(0.128, 0, 1.62 + b, 0.005, 0.95, 1.08, 1), skin, 0);
  if (helmet) {
    add(new THREE.SphereGeometry(0.158, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.66 + b, 0), '#e6b31e', 0);
    add(C(0.2, 0.2, 0.02, 0, 1.665 + b, 0.02, 0, 0, 12), '#d9a514', 0);
    add(B(0.07, 0.06, 0.05, 0, 1.73 + b, 0.15), '#fff4d0', 0);
  } else {
    add(S(0.136, 0, 1.68 + b, -0.02, 1, 0.62, 1.03), hair, 0);
    if (longHair) add(B(0.25, 0.36, 0.08, 0, 1.52 + b, -0.1), hair, 0);
  }
  const armDown = (sx) => { add(C(0.055, 0.045, 0.6, sx * 0.27, 1.1 + b, 0.02, 0, sx * -0.1), '#ffffff', 1); add(S(0.048, sx * 0.3, 0.79 + b, 0.03, 1, 1, 1, 0), skin, 0); };
  if (pose === 'fist') {
    armDown(-1);
    add(C(0.055, 0.05, 0.62, 0.27, 1.72, 0.02), '#ffffff', 1, 1);
    add(S(0.066, 0.27, 2.06, 0.02, 1, 1, 1, 0), skin, 0, 1);
  } else if (pose === 'hold') {
    for (const sx of [-0.24, 0.24]) { add(C(0.055, 0.05, 0.6, sx, 1.68, 0.1, -0.2), '#ffffff', 1); add(S(0.05, sx * 0.4, 1.97, 0.16, 1, 1, 1, 0), skin, 0); }
  } else if (sit) {
    for (const sx of [-0.25, 0.25]) add(C(0.055, 0.045, 0.5, sx, 0.72, 0.16, -0.6), '#ffffff', 1);
  } else { armDown(-1); armDown(1); }
  return mergeGeometries(parts);
}
function personMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = PERSON_T;
    sh.vertexShader = 'uniform float uTime;\nattribute float tint;\nattribute float arm;\n' + sh.vertexShader
      .replace('#include <color_vertex>', `vColor = vec4(1.0);
        #ifdef USE_COLOR
          vColor.rgb *= color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, tint);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71;
        #endif
        transformed.x += sin(uTime * 1.3 + ph) * 0.03 * transformed.y;
        transformed.y += arm * (0.5 + 0.5 * sin(uTime * 4.5 + ph)) * 0.16;`);
  };
  return m;
}
function initMaterials() {
  GEO = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
    cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
    cone: new THREE.ConeGeometry(1, 1, 7),
    pyr: new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4),
    sph: new THREE.IcosahedronGeometry(1, 1),
    plane: new THREE.PlaneGeometry(1, 1),
  };
  GEO.person = personGeo('stand'); GEO.fist = personGeo('fist'); GEO.sit = personGeo('sit'); GEO.hold = personGeo('hold');
  GEO.personL = personGeo('stand', false, true); GEO.fistL = personGeo('fist', false, true); GEO.sitL = personGeo('sit', false, true); GEO.holdL = personGeo('hold', false, true);
  GEO.miner = personGeo('stand', true); GEO.minerFist = personGeo('fist', true); GEO.minerHold = personGeo('hold', true);
  const ts = new THREE.Shape(); ts.moveTo(-1, 0); ts.lineTo(1, 0); ts.lineTo(0, 1.25); ts.closePath();
  GEO.tent = new THREE.ExtrudeGeometry(ts, { depth: 2, bevelEnabled: false }).translate(0, 0, -1);
  MAT = {
    dark: std('#2a3142'), steel: std('#465063', { metalness: 0.55, roughness: 0.45 }), coal: std('#101216', { roughness: 1 }),
    brick: std('#4a2a22'), concrete: std('#565c69'), stone: std('#8a8a86'), snow: std('#6f7c93', { roughness: 1 }),
    wood: std('#5a3b22'), road: std('#1b1f29', { roughness: 0.7 }), plaza: std('#363b49'),
    person: personMaterial(), red: std('#8a2a20'), orange: std('#d9801c'), cardboard: std('#8a6a42'),
    building: new THREE.MeshStandardMaterial({ color: '#2a3246', emissive: '#ffffff', emissiveMap: makeWindowTex(0.38), emissiveIntensity: 1.05, roughness: 0.8, flatShading: true }),
    school: new THREE.MeshStandardMaterial({ color: '#2c2a2f', emissive: '#ffffff', emissiveMap: makeWindowTex(0.7), emissiveIntensity: 0.95, roughness: 0.8, flatShading: true }),
  };
}
function mesh(parent, geo, mat, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.scale.set(...s); m.rotation.set(...r);
  parent.add(m); return m;
}
const boxAt = (parent, mat, x, z, w, h, d, y0 = 0, ry = 0) => mesh(parent, GEO.box, mat, [x, y0 + h / 2, z], [w, h, d], [0, ry, 0]);
const dummy = new THREE.Object3D();
function instanced(parent, geo, mat, items) {
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    dummy.position.set(...it.p); dummy.scale.set(...(it.s || [1, 1, 1])); dummy.rotation.set(...(it.r || [0, 0, 0]));
    dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    if (it.c) im.setColorAt(i, it.c);
  });
  im.instanceMatrix.needsUpdate = true;
  parent.add(im); return im;
}

/* ---------- parıltı noktaları (lamba, mum, yıldız, kıvılcım) ---------- */
function glowMaterial({ twinkle = 0, fog = true, mul = 1 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uTw: { value: twinkle }, uFog: { value: fog ? FOG : 0 }, uMul: { value: mul } },
    vertexShader: `attribute float size; attribute float phase; attribute vec3 acol;
      uniform float uTime, uScale, uTw, uFog; varying vec3 vC; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); float d = -mv.z;
        float tw = 1. - uTw * (.5 + .5 * sin(uTime * (2.5 + phase * 4.) + phase * 40.));
        vC = acol; vA = tw * exp(-uFog * uFog * d * d) * smoothstep(1.2, 7., d);
        gl_PointSize = clamp(size * uScale / max(d, .1), 0., 46.); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uMul; varying vec3 vC; varying float vA;
      void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard;
        float a = exp(-r * r * 4.5) * .8 + exp(-r * r * 30.) * .9; gl_FragColor = vec4(vC * a * vA * uMul, 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  m.userData.fog = fog;
  glowMats.push(m); return m;
}
function glowPoints(parent, pts, opts = {}) {
  const n = pts.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n);
  pts.forEach((p, i) => {
    pos.set(p.p, i * 3); const c = p.c || new THREE.Color(1, 1, 1);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; size[i] = p.s || 0.5; ph[i] = Math.random();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('acol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const pnt = new THREE.Points(g, glowMaterial(opts));
  pnt.frustumCulled = false;
  parent.add(pnt); return pnt;
}
function pool(parent, x, z, r, color, op = 0.5) {
  const m = mesh(parent, GEO.plane, new THREE.MeshBasicMaterial({ map: radialTex, color: new THREE.Color(color).multiplyScalar(op), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    [x, 0.06, z], [r * 2, r * 2, 1], [-Math.PI / 2, 0, 0]);
  m.renderOrder = 2; return m;
}
const CLOTHES = ['#3b4a6b', '#5a4636', '#2e3b33', '#6b3b3b', '#444a55', '#7a6a55', '#2c3448', '#55505a'].map((c) => new THREE.Color(c));
// Durak kurulurken kalabalıklar ertelenir; sonunda engellere (pankart, çadır, bina, yol) ve birbirlerine çarpmayacak şekilde yerleştirilir
let PEND = null;
const block = (x, z, r) => { if (PEND) PEND.blocks.push({ x, z, r }); };
const blockRect = (x0, x1, z0, z1) => { if (PEND) PEND.blocks.push({ x0, x1, z0, z1 }); };
function crowd(parent, spots, opts = {}) {
  if (PEND && parent === PEND.g) { PEND.crowds.push([spots, opts]); return; }
  makeCrowd(parent, spots, opts);
}
function flushCrowds() {
  const P = PEND; PEND = null;
  const blocked = (x, z) => Math.abs(x) < 3.9 || P.blocks.some((q) => q.r !== undefined ? Math.hypot(x - q.x, z - q.z) < q.r : (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1));
  const grid = new Map(), CELL = 0.7, key = (i, j) => i * 100003 + j;
  const free = (x, z) => {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const l = grid.get(key(i + a, j + c)); if (l) for (const [px, pz] of l) if (Math.hypot(px - x, pz - z) < 0.66) return false; }
    return true;
  };
  const put = (x, z) => { const k = key(Math.floor(x / CELL), Math.floor(z / CELL)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, z]); };
  P.crowds.sort((a, b) => (a[1].sit ? 1 : 0) - (b[1].sit ? 1 : 0));
  for (const [spots, opts] of P.crowds) {
    const ok = spots.filter(([x, z]) => { if (blocked(x, z) || !free(x, z)) return false; put(x, z); return true; });
    makeCrowd(P.g, ok, { placards: P.placards, ...opts });
  }
}
function makeCrowd(parent, spots, { lamps = 0, lampColor = '#ffd9a0', lampSize = 0.45, twinkle = 0.25, fist = 0.22, sit = false, placards = null, nPlac = null } = {}) {
  const lc = new THREE.Color(lampColor).multiplyScalar(1.4);
  const A = [], F = [], H = [];
  spots.forEach(([x, z, ry = rnd(0, 6.28)]) => {
    const it = { p: [x, 0, z], s: [1, rnd(0.93, 1.07), 1], r: [0, ry, 0], c: CLOTHES[(rnd() * CLOTHES.length) | 0], long: rnd() < 0.4 };
    (!sit && rnd() < fist ? F : A).push(it);
  });
  if (placards && !sit) {
    const n = nPlac ?? clamp(Math.round(spots.length / 22), 2, 14);
    for (let k = 0; k < n && A.length > 3; k++) {
      const it = A.splice((rnd() * A.length) | 0, 1)[0]; H.push(it);
      placard(parent, placards[k % placards.length], k, it.p[0], it.p[2], it.r[1]);
    }
  }
  const put2 = (list, gS, gL) => {
    const a = list.filter((i) => !i.long), b = list.filter((i) => i.long);
    if (a.length) instanced(parent, gS, MAT.person, a);
    if (b.length) instanced(parent, gL, MAT.person, b);
  };
  put2(A, sit ? GEO.sit : GEO.person, sit ? GEO.sitL : GEO.personL);
  put2(F, GEO.fist, GEO.fistL);
  put2(H, GEO.hold, GEO.holdL);
  if (lamps) {
    const pts = [];
    spots.forEach(([x, z]) => { if (rnd() < lamps) pts.push({ p: [x, sit ? 1.38 : 1.86, z], c: lc, s: lampSize }); });
    glowPoints(parent, pts, { twinkle });
  }
}
/* ---------- elde taşınan dövizler ---------- */
const placards = [], plCache = {};
function placardMat(text, j) {
  const k = text + '#' + (j % 3);
  if (plCache[k]) return plCache[k];
  const bgs = ['#f4f0e6', '#ffd23f', '#b3121b'], fgs = ['#b3121b', '#1a1a1a', '#fff3e6'];
  const t = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = bgs[j % 3]; g.fillRect(0, 0, w, h);
    g.strokeStyle = fgs[j % 3]; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    const lines = text.split('|'); let size = lines.length > 1 ? 118 : 150;
    g.fillStyle = fgs[j % 3]; g.textAlign = 'center'; g.textBaseline = 'middle';
    const setF = () => { g.font = `800 ${size}px "Big Shoulders Display"`; };
    setF(); while (Math.max(...lines.map((l) => g.measureText(l).width)) > w - 70 && size > 30) { size -= 4; setF(); }
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 0.98));
  });
  return (plCache[k] = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.36, roughness: 0.9 }));
}
function placard(parent, text, j, x, z, ry) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; parent.add(grp);
  const sw = new THREE.Group(); sw.position.set(0, 1.95, 0.16); grp.add(sw);
  mesh(sw, GEO.cyl, MAT.wood, [0, 0.35, 0], [0.022, 0.9, 0.022]);
  const m = placardMat(text, j);
  mesh(sw, GEO.plane, m, [0, 0.95, 0.018], [1.0, 0.62, 1]);
  mesh(sw, GEO.plane, m, [0, 0.95, -0.018], [1.0, 0.62, 1], [0, Math.PI, 0]);
  sw.userData.ph = rnd(0, 6); placards.push(sw);
  return grp;
}
function updatePlacards(t) {
  for (const sw of placards) { const ph = sw.userData.ph; sw.rotation.z = Math.sin(t * 1.4 + ph) * 0.08; sw.position.y = 1.95 + Math.abs(Math.sin(t * 2.2 + ph)) * 0.05; }
}
/* ---------- pankartlar: dalgalanan kumaş + taşıyıcılar ---------- */
const banners = [];
function bannerTex(text, { sub = null, bg = '#f1ece1', fg = '#b3121b', w = 1024, h = 256 } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.fillRect(0, 0, w, h * 0.06); g.fillRect(0, h * 0.94, w, h * 0.06);
    let size = h * (sub ? 0.46 : 0.6);
    const setF = () => { g.font = `800 ${size}px "Big Shoulders Display"`; };
    setF(); while (g.measureText(text).width > w * 0.92 && size > 20) { size -= 3; setF(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
    g.fillText(text, w / 2, h * (sub ? 0.42 : 0.53));
    if (sub) {
      let ss = h * 0.13; g.font = `600 ${ss}px "JetBrains Mono"`;
      while (g.measureText(sub).width > w * 0.9 && ss > 10) { ss -= 1; g.font = `600 ${ss}px "JetBrains Mono"`; }
      g.globalAlpha = 0.85; g.fillText(sub, w / 2, h * 0.76); g.globalAlpha = 1;
    }
  });
}
function banner(parent, text, { w = 6, sub = null, red = false, x = 0, z = 0, ry = 0, carriers = true, carrierRy = 0, tex = null } = {}) {
  const h = w / 4, y = 1.55;
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; parent.add(grp);
  if (PEND && parent === PEND.g) for (let k = -w / 2 - 0.4; k <= w / 2 + 0.4; k += 0.6) block(x + Math.cos(ry) * k, z - Math.sin(ry) * k, 0.9);
  const t = tex || bannerTex(text, red ? { sub, bg: '#b3121b', fg: '#fff3e6' } : { sub });
  const geo = new THREE.PlaneGeometry(w, h, 24, 4);
  const mat = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.38, side: THREE.DoubleSide, roughness: 0.9 });
  mesh(grp, geo, mat, [0, y + h / 2, 0]);
  const top = y + h + 0.15;
  for (const sx of [-1, 1]) mesh(grp, GEO.cyl, MAT.wood, [sx * (w / 2 + 0.05), (0.95 + top) / 2, -0.02], [0.035, top - 0.95, 0.035]);
  if (carriers) instanced(grp, GEO.hold, MAT.person, [-1, 1].map((sx) => ({ p: [sx * (w / 2 + 0.05), 0, -0.3], r: [0, carrierRy, 0], c: CLOTHES[(rnd() * CLOTHES.length) | 0] })));
  const b = { grp, mat, geo, base: geo.attributes.position.array.slice(), w, ph: rnd(0, 6) };
  banners.push(b); return b;
}
function updateBanners(t) {
  for (const b of banners) {
    if (!b.grp.visible || (b.grp.parent && !b.grp.parent.visible)) continue;
    const a = b.geo.attributes.position.array, base = b.base;
    for (let i = 0; i < a.length; i += 3) {
      const x = base[i], y = base[i + 1], k = 0.35 + 0.65 * Math.abs(x) / (b.w / 2);
      a[i + 2] = Math.sin(x * 1.5 + t * 2.6 + b.ph) * 0.12 * k + Math.sin(t * 1.7 + b.ph + y * 2) * 0.05;
    }
    b.geo.attributes.position.needsUpdate = true;
  }
}
function scatter(n, fn) { const out = []; let guard = 0; while (out.length < n && guard++ < n * 30) { const p = fn(); if (p) out.push(p); } return out; }

/* ---------- yol (zaman çizgisi) ---------- */
const roadX = (z) => 28 * Math.sin(z / 150) + 10 * Math.sin(z / 57);
let curve, L, LUTN = 4096, LP, LT;
const STATION_D = [];
function buildPath() {
  const pts = [];
  for (let z = 120; z >= -1260; z -= 20) pts.push(new THREE.Vector3(roadX(z), 0, z));
  curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  curve.arcLengthDivisions = 2000;
  L = curve.getLength();
  LP = new Float32Array(LUTN * 2); LT = new Float32Array(LUTN * 2);
  for (let i = 0; i < LUTN; i++) {
    const u = i / (LUTN - 1), p = curve.getPointAt(u), t = curve.getTangentAt(u);
    LP[i * 2] = p.x; LP[i * 2 + 1] = p.z; LT[i * 2] = t.x; LT[i * 2 + 1] = t.z;
  }
  for (let k = 0; k < 10; k++) STATION_D.push(150 + k * 105);
}
// d (yay uzunluğu) → konum, ileri yön, sağ yön
function at(d, P = new THREE.Vector3(), F = new THREE.Vector3(), R = new THREE.Vector3()) {
  const f = clamp(d / L) * (LUTN - 1), i = Math.min(LUTN - 2, Math.floor(f)), t = f - i;
  P.set(lerp(LP[i * 2], LP[i * 2 + 2], t), 0, lerp(LP[i * 2 + 1], LP[i * 2 + 3], t));
  F.set(lerp(LT[i * 2], LT[i * 2 + 2], t), 0, lerp(LT[i * 2 + 1], LT[i * 2 + 3], t)).normalize();
  R.set(-F.z, 0, F.x);
  return P;
}
function eraColorAt(d, out = new THREE.Color()) {
  const D = STATION_D, ab = (D[3] + D[4]) / 2, bc = (D[6] + D[7]) / 2;
  if (d < ab - 30) return out.copy(ERA.a);
  if (d < ab + 30) return out.copy(ERA.a).lerp(ERA.b, (d - ab + 30) / 60);
  if (d < bc - 30) return out.copy(ERA.b);
  if (d < bc + 30) return out.copy(ERA.b).lerp(ERA.c, (d - bc + 30) / 60);
  return out.copy(ERA.c);
}

function buildRoad() {
  const seg = Math.ceil(L / 2), W = 3.6;
  const mk = (o0, o1, y, colorFn) => {
    const pos = [], col = [], idx = [], P = new THREE.Vector3(), F = new THREE.Vector3(), R = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i <= seg; i++) {
      const d = i / seg * L; at(d, P, F, R);
      pos.push(P.x + R.x * o0, y, P.z + R.z * o0, P.x + R.x * o1, y, P.z + R.z * o1);
      if (colorFn) { colorFn(d, c); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
      if (i < seg) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  scene.add(new THREE.Mesh(mk(-W, W, 0.03), MAT.road));
  const edgeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const edgeCol = (d, c) => eraColorAt(d, c).multiplyScalar(1.15);
  scene.add(new THREE.Mesh(mk(-W - 0.08, -W + 0.1, 0.05, edgeCol), edgeMat));
  scene.add(new THREE.Mesh(mk(W - 0.1, W + 0.08, 0.05, edgeCol), edgeMat));
  // orta şerit kesikli ışıklar
  const pts = [], P = new THREE.Vector3(), c = new THREE.Color();
  for (let d = 2; d < L; d += 4) { at(d, P); pts.push({ p: [P.x, 0.12, P.z], c: eraColorAt(d, c).clone().multiplyScalar(0.55), s: 0.35 }); }
  glowPoints(scene, pts);
}

function buildTerrain() {
  const geo = new THREE.PlaneGeometry(1100, 1600, 220, 320).rotateX(-Math.PI / 2).translate(0, 0, -560);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const st = STATION_D.map((d) => at(d).clone());
  const lo = new THREE.Color('#212a42'), hi = new THREE.Color('#4f5e80'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const dr = Math.abs(x - roadX(z));
    let mask = smooth(9, 70, dr);
    let amp = 34;
    for (let k = 0; k < st.length; k++) {
      const dd = Math.hypot(x - st[k].x, z - st[k].z);
      mask *= smooth(30, 62, dd);
      if (k === 0) amp += 40 * (1 - smooth(60, 220, dd)); // Zonguldak dağları
    }
    const n = fbm(x * 0.011 + 3.1, z * 0.011 - 1.7);
    const ridge = 1 - Math.abs(vnoise(x * 0.006, z * 0.006) * 2 - 1);
    const h = Math.max(-1, ((n - 0.32) * amp + ridge * ridge * amp * 0.6) * mask);
    pos.setY(i, h - 0.04);
    c.copy(lo).lerp(hi, clamp(h / 40)); col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const solid = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  scene.add(solid);
  const wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#9fb2dc', wireframe: true, transparent: true, opacity: 0.05, depthWrite: false }));
  scene.add(wire);
}

function buildSky() {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; void main(){ float h = vP.y;
      vec3 top = vec3(.035,.06,.15), hor = vec3(.16,.16,.27), glow = vec3(.85,.42,.3);
      vec3 c = mix(hor, top, smoothstep(0., .5, h)); c += glow * exp(-abs(h) * 9.) * .42; gl_FragColor = vec4(c, 1.); }`,
  }));
  scene.add(sky);
  const stars = [];
  for (let i = 0; i < 1800; i++) {
    const th = rnd(0, Math.PI * 2), y = rnd(0.05, 1), r = Math.sqrt(1 - y * y);
    const k = rnd(0.25, 1);
    stars.push({ p: [Math.cos(th) * r * 2600, y * 2600, Math.sin(th) * r * 2600 - 500], c: new THREE.Color(k, k, k * 1.1), s: rnd(5, 13) });
  }
  glowPoints(scene, stars, { fog: false, twinkle: 0.5 });
}

/* ---------- yürüyen kalabalık: "emeğin yürüyüşü" ---------- */
let walkers;
function buildWalkers() {
  const n = isMobile ? 240 : 460;
  const im = new THREE.InstancedMesh(GEO.person, MAT.person, n);
  const data = [];
  for (let i = 0; i < n; i++) {
    data.push({ d0: rnd(0, L), lat: rnd(-2.9, 2.9), sp: rnd(0.9, 1.35), ph: rnd(0, 6.28), sc: rnd(0.9, 1.08) });
    im.setColorAt(i, CLOTHES[i % CLOTHES.length]);
  }
  im.frustumCulled = false;
  scene.add(im);
  const pts = data.map(() => ({ p: [0, 0, 0], s: 0.42 }));
  const lamps = glowPoints(scene, pts, { twinkle: 0.15 });
  walkers = { im, data, lamps, P: new THREE.Vector3(), F: new THREE.Vector3(), R: new THREE.Vector3(), c: new THREE.Color() };
}
function updateWalkers(t) {
  const { im, data, lamps, P, F, R, c } = walkers;
  const lp = lamps.geometry.attributes.position.array, lc = lamps.geometry.attributes.acol.array;
  for (let i = 0; i < data.length; i++) {
    const w = data[i], d = (w.d0 + t * w.sp) % L;
    let inSt = false; for (let k = 0; k < 10; k++) if (Math.abs(d - STATION_D[k]) < 50) { inSt = true; break; }
    if (inSt) { dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); lp[i * 3 + 1] = -100; continue; }
    at(d, P, F, R);
    const x = P.x + R.x * w.lat, z = P.z + R.z * w.lat, bob = Math.abs(Math.sin(t * 5.5 * w.sp + w.ph)) * 0.07;
    dummy.position.set(x, bob, z); dummy.rotation.set(0, Math.atan2(F.x, F.z), 0); dummy.scale.setScalar(w.sc);
    dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    lp[i * 3] = x + F.x * 0.25; lp[i * 3 + 1] = 1.72 * w.sc + bob; lp[i * 3 + 2] = z + F.z * 0.25;
    eraColorAt(d, c).multiplyScalar(1.3); lc[i * 3] = c.r; lc[i * 3 + 1] = c.g; lc[i * 3 + 2] = c.b;
  }
  im.instanceMatrix.needsUpdate = true;
  lamps.geometry.attributes.position.needsUpdate = true;
  lamps.geometry.attributes.acol.needsUpdate = true;
}

/* =========================================================
   DURAKLAR — her biri yolun etrafında kurulan sembolik sahne
   Yerel eksen: x = sağ, y = yukarı, -z = ileri (yol z ekseni boyunca)
   ========================================================= */
const stations = [];
function beacon(color) {
  const g = new THREE.CylinderGeometry(1.4, 1.4, 220, 24, 1, true).translate(0, 110, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: color.clone() }, uI: { value: 0.4 } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vD = length(mv.xyz); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uI; varying float vY; varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){ float f = pow(abs(dot(vN, vV)), 2.); float a = pow(1. - vY, 3.) * f * uI * smoothstep(30., 110., vD); gl_FragColor = vec4(uC * a * 2.2, 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  return new THREE.Mesh(g, m);
}

const PLAC = [
  ['OCAKLAR|KAPANMASIN', "ANKARA'YA|YÜRÜYORUZ", 'GENEL|MADEN-İŞ'],
  ['GENEL|EYLEM', '2821-2822|KALDIRILSIN', 'TÜRK-İŞ'],
  ['SIFIR ZAM|KABUL DEĞİL', 'ÖZELLEŞTİRMEYE|HAYIR', 'KAMU|İŞÇİSİ'],
  ['SENDİKA|HAKKI', 'TOPLU|SÖZLEŞME', 'GREV|HAKKI'],
  ["4/C'YE|HAYIR", 'KADRO|İSTİYORUZ', 'TEKEL|İŞÇİSİ'],
  ['SENDİKA İÇİ|DEMOKRASİ', 'İŞÇİ|KOMİTESİ', 'METAL|İŞÇİSİ'],
  ['GREV|HAKTIR', '%3,2 KABUL|DEĞİL', 'METAL|İŞÇİSİ'],
  ['SİGORTA|HAKKI', 'İŞ|GÜVENLİĞİ', 'KONTAK|KAPATTIK'],
  ['İNSANCA|ÜCRET', 'ENFLASYON|KORUMASI', 'METAL|İŞÇİSİ'],
  ['GÜVENLİ|OKUL', 'ŞİDDETE|HAYIR', 'YAŞAM|NÖBETİ'],
];
function addStation(k, build) {
  const d = STATION_D[k], P = new THREE.Vector3(), F = new THREE.Vector3(), R = new THREE.Vector3();
  at(d, P, F, R);
  const g = new THREE.Group();
  const B = new THREE.Vector3(-F.x, 0, -F.z);
  g.matrixAutoUpdate = false;
  g.matrix.makeBasis(R, new THREE.Vector3(0, 1, 0), B).setPosition(P);
  g.matrixWorldNeedsUpdate = true;
  scene.add(g);
  const era = STATION_ERA[k], col = ERA[era];
  // işaret ışığı + zemin halkası + yıl etiketi
  const bc = beacon(col); bc.position.set(-11, 0, -2); g.add(bc);
  const ring = mesh(g, new THREE.RingGeometry(2.2, 2.6, 48), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide }), [-11, 0.08, -2], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  const yr = textPlane(YEARS[k], 4.2, { color: '#' + col.getHexString(), glow: 18, bright: 1.6 });
  yr.position.set(-11, 8, -2); g.add(yr);
  PEND = { g, crowds: [], blocks: [], placards: PLAC[k] };
  const upd = build(g, col) || (() => {});
  flushCrowds();
  g.updateMatrixWorld(true);
  stations.push({ g, k, upd, bc, ring, yr, yrW: yr.getWorldPosition(new THREE.Vector3()), matrix: g.matrix });
}

/* ---- 1 · 1990 Zonguldak: maden kuyusu kulesi, kömür, kafa lambalı madenciler ---- */
function stZonguldak(g, col) {
  mesh(g, new THREE.CircleGeometry(40, 48), std('#2a2c33', { roughness: 1 }), [0, 0.01, -4], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  const hf = new THREE.Group(); hf.position.set(12, 0, -4); g.add(hf);
  for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) mesh(hf, GEO.box, MAT.steel, [x, 7.2, z], [0.38, 14.4, 0.38]);
  for (let y = 1.5; y < 14; y += 2.6) {
    mesh(hf, GEO.box, MAT.steel, [0, y, -1.7], [3.6, 0.18, 0.18]); mesh(hf, GEO.box, MAT.steel, [0, y, 1.7], [3.6, 0.18, 0.18]);
    mesh(hf, GEO.box, MAT.steel, [-1.7, y, 0], [0.18, 0.18, 3.6]); mesh(hf, GEO.box, MAT.steel, [1.7, y, 0], [0.18, 0.18, 3.6]);
    mesh(hf, GEO.box, MAT.steel, [0, y + 1.3, -1.7], [0.14, 3.6, 0.14], [0, 0, 0.78]);
  }
  mesh(hf, GEO.box, MAT.steel, [5.2, 7.4, 0], [0.5, 16.5, 0.5], [0, 0, 0.42]);
  mesh(hf, GEO.box, MAT.steel, [5.2, 7.4, 1.4], [0.3, 16.5, 0.3], [0, 0, 0.42]);
  mesh(hf, GEO.box, MAT.dark, [0, 14.6, 0], [4.6, 0.45, 4.6]);
  const wheel = new THREE.Group(); wheel.position.set(0, 16.9, 0); hf.add(wheel);
  mesh(wheel, new THREE.TorusGeometry(2.3, 0.16, 6, 36), MAT.steel);
  for (let i = 0; i < 6; i++) mesh(wheel, GEO.box, MAT.steel, [0, 0, 0], [4.6, 0.13, 0.13], [0, 0, i * Math.PI / 6]);
  mesh(hf, GEO.box, MAT.steel, [0, 15.8, 0], [0.5, 2.2, 0.5]);
  const red = mesh(hf, GEO.sph, glowM('#ff3030', 5), [0, 19.5, 0], [0.28, 0.28, 0.28]);
  boxAt(g, MAT.brick, 20, -3, 6, 5, 8); boxAt(g, MAT.dark, 20, -3, 6.6, 0.5, 8.6, 5);
  mesh(g, GEO.box, glowM('#ffb060', 1.6), [16.95, 2.6, -3], [0.05, 1.4, 4]);
  for (const [x, z, s] of [[-11, -6, 5], [-17, 4, 4], [19, 10, 3.6], [-21, -15, 6.5], [9, 14, 2.6]]) mesh(g, GEO.cone, MAT.coal, [x, s * 0.42, z], [s, s * 0.84, s]);
  // ocak girişi
  mesh(g, GEO.box, MAT.dark, [-13, 3, -26], [14, 7, 8]);
  mesh(g, GEO.box, glowM('#ffa040', 2.2), [-13, 1.7, -21.95], [3, 3.4, 0.1]);
  pool(g, -13, -20, 9, '#ffa040', 0.55); pool(g, 12, -4, 10, '#ffb547', 0.25);
  // yürüyüşe çıkan madenciler
  // Büyük Ankara Yürüyüşü: baretli madenciler yola koyuluyor
  const LOOP = 46, work = ['#2c3a55', '#3a3f4c', '#4a3b2e', '#33402f'].map((c) => new THREE.Color(c));
  const mw = [];
  for (const lx of [-2.6, -1.75, -0.88, 0, 0.88, 1.75, 2.6]) for (let z0 = rnd(0, 1.2); z0 < LOOP - 1; z0 += rnd(1.9, 2.4)) {
    if (Math.abs(z0 - 14) < 2.2 || Math.abs(z0 - 30) < 2.2) continue;
    mw.push({ x: lx + rnd(-0.1, 0.1), z0, sc: rnd(0.94, 1.06), kind: rnd() < 0.22 ? 1 : 0 });
  }
  const NM = mw.length;
  for (let k = 0, n = 0; n < 7 && k < NM; k += 5) if (mw[k].kind === 0) { mw[k].kind = 2; mw[k].pl = placard(g, PLAC[0][n % 3], n, 0, 0, Math.PI); n++; }
  const meshes = [GEO.miner, GEO.minerFist, GEO.minerHold].map((geo) => new THREE.InstancedMesh(geo, MAT.person, NM));
  const [mA, mF, mH] = meshes;
  mw.forEach((m, i) => meshes.forEach((me) => me.setColorAt(i, work[i % work.length])));
  meshes.forEach((m) => { m.frustumCulled = false; g.add(m); });
  const mLamps = glowPoints(g, mw.map(() => ({ p: [0, -9, 0], c: new THREE.Color(2.2, 2, 1.5), s: 0.42 })), { twinkle: 0.1 });
  const lead = banner(g, 'BÜYÜK ANKARA YÜRÜYÜŞÜ', { w: 5.6, sub: 'ZONGULDAK → ANKARA · 4 OCAK 1991', carrierRy: Math.PI });
  const lead2 = banner(g, 'GENEL MADEN-İŞ', { w: 4.4, red: true, sub: 'MADENCİLER VE AİLELERİ', carrierRy: Math.PI });
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  return (t) => {
    red.visible = (t % 1.6) < 0.8; wheel.rotation.z = t * 0.06;
    const lp = mLamps.geometry.attributes.position.array;
    mw.forEach((m, i) => {
      const z = 6 - ((m.z0 + t * 1.05) % LOOP), bob = Math.abs(Math.sin(t * 5.6 + i)) * 0.06;
      dummy.position.set(m.x, bob, z); dummy.rotation.set(0, Math.PI, 0); dummy.scale.setScalar(m.sc); dummy.updateMatrix();
      meshes.forEach((me, k) => me.setMatrixAt(i, k === m.kind ? dummy.matrix : hide));
      if (m.pl) m.pl.position.set(m.x, bob, z);
      lp.set([m.x, 1.72 * m.sc + bob, z - 0.17], i * 3);
    });
    meshes.forEach((me) => { me.instanceMatrix.needsUpdate = true; });
    mLamps.geometry.attributes.position.needsUpdate = true;
    lead.grp.position.z = 6 - ((14 + t * 1.05) % LOOP); lead2.grp.position.z = 6 - ((30 + t * 1.05) % LOOP);
  };
}

/* ---- 2 · 1991 Genel Eylem: ışık denizi, susmuş fabrikalar ---- */
function stGenelEylem(g, col) {
  const spots = [];
  for (const side of [-1, 1]) for (let x = 6; x < 44; x += 1.55) for (let z = -36; z < 24; z += 1.55) {
    if (rnd() < 0.12) continue;
    spots.push([side * (x + rnd(-0.4, 0.4)), z + rnd(-0.4, 0.4), rnd(0, 6.28)]);
  }
  crowd(g, spots, { lamps: 0.45, lampColor: '#ffcf80', lampSize: 0.5, twinkle: 0.45 });
  for (const sx of [-1, 1]) {
    const fx = sx * 30, fz = -52;
    boxAt(g, MAT.concrete, fx, fz, 22, 7, 12);
    for (let i = 0; i < 4; i++) mesh(g, GEO.box, MAT.concrete, [fx - 8.25 + i * 5.5, 8.2, fz], [5.2, 0.3, 12.4], [0, 0, 0.42]);
    for (let i = 0; i < 2; i++) {
      mesh(g, GEO.cyl, MAT.brick, [fx + sx * (6 + i * 5), 12, fz - 9], [1.1, 24, 1.1]);
      const l = mesh(g, GEO.sph, glowM('#ff3030', 4), [fx + sx * (6 + i * 5), 24.4, fz - 9], [0.3, 0.3, 0.3]);
      l.userData.blink = i * 0.7;
    }
  }
  // kemer: 3 OCAK 1991
  for (const x of [-5.5, 5.5]) boxAt(g, MAT.dark, x, -26, 0.9, 9, 0.9);
  boxAt(g, MAT.dark, 0, -26, 12.4, 1.6, 0.9, 8.2);
  const t1 = textPlane(['3 OCAK 1991'], 1.25, { color: '#ffcf80', glow: 10, bright: 1.8, font: '800 140px "Big Shoulders Display"' });
  t1.position.set(0, 9.0, -25.5); g.add(t1);
  const t2 = textPlane(['GENEL EYLEM'], 0.8, { color: '#ffffff', bright: 1.2, font: '700 110px "Big Shoulders Display"' });
  t2.position.set(0, 7.4, -25.5); g.add(t2);
  pool(g, 0, -26, 9, '#ffb547', 0.4);
  banner(g, 'TÜRK-İŞ', { w: 4.4, sub: '3 OCAK 1991 · GENEL EYLEM', x: -11, z: 4, ry: 0.35 });
  banner(g, 'ÖZELLEŞTİRMEYE HAYIR', { w: 5.2, red: true, x: 12, z: -2, ry: -0.3 });
  const blinks = []; g.traverse((o) => { if (o.userData.blink !== undefined) blinks.push(o); });
  return (t) => { blinks.forEach((b) => { b.visible = ((t + b.userData.blink) % 1.4) < 0.7; }); };
}

/* ---- 3 · 1994–95 Kamu grevleri: duran tren, şeker fabrikası, kırılan "sıfır" ---- */
function stKamu(g, col) {
  const RZ = -8;
  mesh(g, GEO.box, MAT.steel, [0, 0.16, RZ - 0.75], [140, 0.14, 0.14]);
  mesh(g, GEO.box, MAT.steel, [0, 0.16, RZ + 0.75], [140, 0.14, 0.14]);
  const sl = []; for (let x = -70; x <= 70; x += 1.2) sl.push({ p: [x, 0.06, RZ], s: [0.35, 0.12, 2.4] });
  instanced(g, GEO.box, MAT.wood, sl);
  // lokomotif + vagonlar
  const loco = new THREE.Group(); loco.position.set(17, 0, RZ); g.add(loco);
  boxAt(loco, std('#8c2c20'), 0, 0, 12, 2.6, 2.6, 0.9);
  boxAt(loco, std('#8c2c20'), -4.2, 0, 3.2, 1.4, 2.6, 3.5);
  boxAt(loco, std('#d9d2c0'), 0, 0, 12.1, 0.35, 2.65, 2.1);
  for (let x = -4.5; x <= 4.5; x += 3) for (const z of [-1.1, 1.1]) mesh(loco, GEO.cyl, MAT.dark, [x, 0.6, z], [0.55, 0.3, 0.55], [Math.PI / 2, 0, 0]);
  mesh(loco, GEO.cyl, glowM('#30363f', 1), [-6.05, 2.3, 0], [0.35, 0.1, 0.35], [0, 0, Math.PI / 2]);
  for (let w = 0; w < 3; w++) boxAt(loco, std('#3b4552'), 13.5 + w * 12.5, 0, 11.5, 3, 2.8, 0.9);
  // sinyal: kırmızı
  boxAt(g, MAT.dark, 7, RZ + 2.6, 0.25, 5, 0.25);
  const sig = mesh(g, GEO.sph, glowM('#ff2a2a', 5), [7, 5.2, RZ + 2.6], [0.32, 0.32, 0.32]);
  pool(g, 7, RZ + 2.6, 5, '#ff2a2a', 0.35);
  // şeker fabrikası
  boxAt(g, MAT.concrete, -28, -26, 16, 8, 12);
  for (let i = 0; i < 3; i++) mesh(g, GEO.cyl, std('#7d8391'), [-17 - i * 0 , 7, -34 + i * 5.2], [2.3, 14, 2.3]);
  mesh(g, GEO.cyl, MAT.brick, [-34, 13, -30], [1.1, 26, 1.1]);
  // kırık sıfır
  const zero = new THREE.Group(); zero.position.set(-9, 8, -14); g.add(zero);
  const zm = std('#ffb547', { emissive: '#ff8a00', emissiveIntensity: 0.22, metalness: 0.5, roughness: 0.35 });
  const tg = new THREE.TorusGeometry(3.4, 0.85, 10, 28, Math.PI);
  const hL = mesh(zero, tg, zm, [0, 0, 0], [1, 1.32, 1], [0, 0, Math.PI / 2]);
  const hR = mesh(zero, tg, zm, [0, 0, 0], [1, 1.32, 1], [0, 0, -Math.PI / 2]);
  const crack = glowPoints(zero, Array.from({ length: 40 }, () => ({ p: [rnd(-0.4, 0.4), rnd(-4.6, 4.6), rnd(-0.5, 0.5)], c: new THREE.Color(2.5, 1.4, 0.5), s: rnd(0.2, 0.55) })), { twinkle: 0.8 });
  const pct = textPlane('%', 5, { color: '#ffb547', glow: 14, bright: 1.6 }); pct.position.set(-6.8, 0.3, 0); zero.add(pct);
  pool(g, -9, -14, 10, '#ffb547', 0.35);
  banner(g, 'SIFIR ZAMMA HAYIR', { w: 5, sub: 'KAMU İŞÇİLERİ · 1995', x: -6, z: 4, ry: 0.25 });
  crowd(g, scatter(60, () => [rnd(-12, -4), rnd(0, 8)]).map(([x, z]) => [x, z, rnd(-0.4, 0.4)]), { fist: 0.4 });
  return (t, a, local) => {
    const open = 0.15 + smooth(0.3, 1.6, local) * 1.4;
    hL.position.x = -open + Math.sin(t * 1.3) * 0.05; hR.position.x = open - Math.sin(t * 1.3) * 0.05;
    hL.rotation.y = -open * 0.08; hR.rotation.y = open * 0.08;
    zero.rotation.y = Math.sin(t * 0.3) * 0.15;
    sig.visible = (t % 1.2) < 0.75;
  };
}

/* ---- 4 · 1995 Kızılay: oturma eylemi, Anayasa md. 53 ---- */
function stKizilay(g, col) {
  mesh(g, new THREE.CircleGeometry(30, 56), MAT.plaza, [0, 0.015, -12], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  mesh(g, new THREE.RingGeometry(29.6, 30, 64), glowM('#ffb547', 0.9), [0, 0.03, -12], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  const bl = [];
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + rnd(-0.08, 0.08), r = rnd(38, 52), x = Math.cos(a) * r, z = Math.sin(a) * r - 12;
    if (Math.abs(x) < 10) continue;
    const h = rnd(10, 34), w = rnd(7, 12), dd = rnd(7, 12);
    bl.push({ p: [x, h / 2, z], s: [w, h, dd], r: [0, -a, 0] });
  }
  instanced(g, GEO.box, MAT.building, bl);
  const spots = scatter(1000, () => {
    const a = rnd(0, 6.28), r = Math.sqrt(rnd(0.04, 1)) * 24, x = Math.cos(a) * r + 2, z = Math.sin(a) * r - 12;
    if (Math.abs(x) < 3.6 || Math.hypot(x - 11, z + 14) < 5) return null;
    return [x, z, Math.atan2(11 - x, -14 - z)];
  });
  crowd(g, spots, { sit: true, lamps: 0.15, lampColor: '#ffe2b0', lampSize: 0.36, twinkle: 0.4 });
  banner(g, 'GREVLİ TOPLU SÖZLEŞMELİ SENDİKA HAKKI', { w: 7, sub: 'KAMU ÇALIŞANLARI · KIZILAY · HAZİRAN 1995', x: -9, z: -3, ry: 0.5 });
  banner(g, 'KÇSP', { w: 3.6, red: true, sub: 'KAMU ÇALIŞANLARI SENDİKALARI PLATFORMU', x: 16, z: -2, ry: -0.6 });
  crowd(g, scatter(70, () => [rnd(-17, -5), rnd(-8, 5)]).map(([x, z]) => [x, z, rnd(-0.4, 0.4)]), { fist: 0.3 });
  block(11, -14, 5);
  const mon = new THREE.Group(); mon.position.set(11, 0, -14); mon.rotation.y = -0.35; g.add(mon);
  boxAt(mon, MAT.stone, 0, 0, 7, 1.1, 4);
  boxAt(mon, std('#a29d92'), 0, 0, 4.6, 8.4, 1.1, 1.1);
  const tx = textPlane(['ANAYASA', 'MADDE 53', '23.07.1995'], 4.6, { color: '#2a2114', bright: 1, lineH: 1.05, font: '800 120px "Big Shoulders Display"' });
  tx.position.set(0, 5.6, 0.57); mon.add(tx);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 5, 34, 32, 1, true).translate(0, 17, 0), new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color('#ffd9a0') } },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uC; varying float vY; void main(){ gl_FragColor = vec4(uC * pow(1. - vY, 2.) * .07, 1.); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  }));
  beam.position.set(11, 0, -14); g.add(beam);
  pool(g, 11, -14, 8, '#ffd9a0', 0.5);
}

/* ---- 5 · 2009 Tekel: karda çadır kenti, ateş varilleri, 78 gün ---- */
function stTekel(g, col) {
  mesh(g, new THREE.CircleGeometry(40, 56), MAT.snow, [0, 0.012, -8], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  const tents = [], doors = [];
  const blue = new THREE.Color('#2f63b8'), white = new THREE.Color('#d9dee8');
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let z = -40; z < 14; z += rnd(4.2, 5.4)) {
    const x = side * (6.5 + row * 5.2 + rnd(-0.5, 0.5));
    if (side < 0 && row === 0 && z > -30) continue; // 78 çubuk alanı
    const s = rnd(1.8, 2.4);
    tents.push({ p: [x, 0, z], s: [s * 0.95, s * 0.95, s * 1.05], r: [0, rnd(-0.12, 0.12), 0], c: rnd() < 0.55 ? blue : white });
    doors.push({ p: [x, 0.5, z + s * 1.08], c: new THREE.Color(2.2, 1.3, 0.6), s: 0.8 });
    block(x, z, s * 1.4);
  }
  instanced(g, GEO.tent, std('#ffffff', { roughness: 0.6 }), tents);
  banner(g, "4/C'YE HAYIR", { w: 4.8, sub: 'DİRENEN TEKEL İŞÇİLERİ', x: 4.6, z: -14, ry: -0.5 });
  banner(g, 'TEK GIDA-İŞ', { w: 4, red: true, sub: 'SAKARYA CADDESİ · ANKARA', x: 13, z: 2, ry: -0.4 });
  crowd(g, scatter(70, () => [rnd(4, 12), rnd(-12, -2)]).map(([x, z]) => [x, z, rnd(-0.6, 0.6)]), { fist: 0.35, lamps: 0.3, lampColor: '#bfeeff', lampSize: 0.35 });
  glowPoints(g, doors, { twinkle: 0.3 });
  // ateş varilleri
  const barrels = [[10, -6], [-4.8, -34], [11, -24], [16, 6], [21, -14]];
  const fires = [];
  barrels.forEach(([x, z]) => {
    block(x, z, 1.3);
    mesh(g, GEO.cyl, std('#3b2a22'), [x, 0.55, z], [0.45, 1.1, 0.45]);
    pool(g, x, z, 5, '#ff8a3a', 0.6);
    for (let i = 0; i < 14; i++) fires.push({ p: [x + rnd(-0.25, 0.25), 1.2 + rnd(0, 0.5), z + rnd(-0.25, 0.25)], c: new THREE.Color(3, rnd(1, 1.6), 0.35), s: rnd(0.5, 0.9) });
  });
  glowPoints(g, fires, { twinkle: 0.9 });
  const fl = new THREE.PointLight('#ff8a3a', 60, 30, 2); fl.position.set(10, 2.2, -6); g.add(fl);
  // kıvılcımlar
  const NE = 160, emb = glowPoints(g, Array.from({ length: NE }, () => ({ p: [0, -10, 0], c: new THREE.Color(2.6, 1.2, 0.3), s: 0.16 })), {});
  const eb = Array.from({ length: NE }, () => ({ b: (rnd() * barrels.length) | 0, life: rnd(0, 3), vx: 0, vz: 0, y: 0, x: 0, z: 0 }));
  // kar
  const NS = isMobile ? 900 : 2200, snowPts = [];
  for (let i = 0; i < NS; i++) snowPts.push({ p: [rnd(-40, 40), rnd(0, 40), rnd(-50, 30)], c: new THREE.Color(0.45, 0.5, 0.6), s: rnd(0.1, 0.18) });
  const snow = glowPoints(g, snowPts, {});
  // 78 gün çetelesi
  const tally = [], TX = -5.6;
  let z = 12;
  for (let i = 0; i < 78; i++) {
    const inG = i % 5;
    if (inG === 4) tally.push({ p: [TX, 0.9, z + 0.55 * 2.0], s: [0.07, 2.1, 0.07], r: [1.05, 0, 0] });
    else tally.push({ p: [TX, 0.8, z], s: [0.07, 1.6, 0.07] });
    if (inG === 4) z -= 0.9; else if (inG < 3 || i === 77) z -= 0.42; else z -= 0.42;
  }
  // grup içindeki çapraz çizgiyi doğru yere oturt
  for (let i = 4; i < 78; i += 5) { const z0 = tally[i - 4].p[2], z3 = tally[i - 1].p[2]; tally[i].p[2] = (z0 + z3) / 2; }
  const tallyMesh = instanced(g, GEO.cyl6, new THREE.MeshBasicMaterial({ color: '#ffffff' }), tally.map((t) => ({ ...t, c: new THREE.Color(0.15, 0.18, 0.22) })));
  const tl = textPlane(['78 GÜN'], 2.2, { color: '#5ad8ff', glow: 14, bright: 1.7 });
  tl.position.set(TX - 3.5, 3.6, -14); tl.rotation.y = 0.35; g.add(tl);
  const on = new THREE.Color(0.3, 1.15, 1.45), off = new THREE.Color(0.15, 0.18, 0.22);
  let lastLit = -1;
  return (t, a, local, dt) => {
    fl.intensity = 50 + Math.sin(t * 13) * 10 + Math.sin(t * 7.3) * 8;
    const sp = snow.geometry.attributes.position.array;
    for (let i = 0; i < NS; i++) { sp[i * 3 + 1] -= dt * 2.2; sp[i * 3] += Math.sin(t + i) * dt * 0.3; if (sp[i * 3 + 1] < 0) sp[i * 3 + 1] += 40; }
    snow.geometry.attributes.position.needsUpdate = true;
    const ep = emb.geometry.attributes.position.array;
    for (let i = 0; i < NE; i++) {
      const e = eb[i]; e.life -= dt;
      if (e.life <= 0) { const [bx, bz] = barrels[e.b]; e.x = bx; e.z = bz; e.y = 1.3; e.vx = rnd(-0.3, 0.3); e.vz = rnd(-0.3, 0.3); e.life = rnd(1.5, 3); }
      e.y += dt * 1.6; e.x += e.vx * dt; e.z += e.vz * dt;
      ep[i * 3] = e.x; ep[i * 3 + 1] = e.y; ep[i * 3 + 2] = e.z;
    }
    emb.geometry.attributes.position.needsUpdate = true;
    const lit = Math.round(78 * smooth(-0.6, 1.4, local));
    if (lit !== lastLit) { for (let i = 0; i < 78; i++) tallyMesh.setColorAt(i, i < lit ? on : off); tallyMesh.instanceColor.needsUpdate = true; lastLit = lit; }
  };
}

/* ---- 6 · 2015 Metal Fırtınası: duran montaj hattı, fırtına ---- */
function stMetal(g, col) {
  const HX = 14, HZ = -14;
  blockRect(HX - 11.5, HX + 11.6, HZ - 18.8, HZ + 18.5);
  mesh(g, GEO.box, MAT.plaza, [HX, 0.05, HZ], [22, 0.1, 36]);
  boxAt(g, MAT.concrete, HX + 10.8, HZ, 0.6, 9, 36);
  boxAt(g, MAT.concrete, HX, HZ - 18, 22, 9, 0.6);
  const cols = []; for (let z = HZ - 17; z <= HZ + 17; z += 4.25) { cols.push({ p: [HX - 10.6, 4.5, z], s: [0.4, 9, 0.4] }); cols.push({ p: [HX + 3, 4.5, z], s: [0.3, 9, 0.3] }); }
  instanced(g, GEO.box, MAT.steel, cols);
  const roof = []; for (let z = HZ - 15.75; z <= HZ + 16; z += 4.5) roof.push({ p: [HX, 10, z], s: [22, 0.3, 4.9], r: [0.42, 0, 0] });
  instanced(g, GEO.box, std('#2a3140'), roof);
  const strips = []; for (let z = HZ - 15; z <= HZ + 15; z += 6) strips.push({ p: [HX, 8.6, z], s: [18, 0.08, 0.25] });
  instanced(g, GEO.box, glowM('#bfeeff', 2.2), strips);
  mesh(g, GEO.box, MAT.dark, [HX - 1, 0.45, HZ], [2.4, 0.9, 32]);
  const carCols = ['#c9ced6', '#3c5a8a', '#9a2b2b', '#c9ced6', '#5b6270', '#d9d4c7'].map((c) => new THREE.Color(c));
  const bodies = [], cabs = [];
  for (let i = 0; i < 6; i++) { const z = HZ - 13 + i * 5.4; const c = carCols[i]; bodies.push({ p: [HX - 1, 1.45, z], s: [1.9, 0.95, 4.2], c }); cabs.push({ p: [HX - 1, 2.25, z + 0.2], s: [1.65, 0.7, 2.3], c }); }
  instanced(g, GEO.box, std('#ffffff', { metalness: 0.6, roughness: 0.35 }), bodies);
  instanced(g, GEO.box, std('#ffffff', { metalness: 0.6, roughness: 0.35 }), cabs);
  for (let i = 0; i < 5; i++) {
    const z = HZ - 11 + i * 5.4, sx = i % 2 ? 1 : -1, arm = new THREE.Group(); arm.position.set(HX - 1 + sx * 3.2, 0, z); arm.rotation.y = sx > 0 ? Math.PI : 0; g.add(arm);
    mesh(arm, GEO.cyl, MAT.orange, [0, 0.6, 0], [0.55, 1.2, 0.55]);
    mesh(arm, GEO.box, MAT.orange, [0.6, 2.2, 0], [0.4, 2.6, 0.4], [0, 0, -0.5]);
    mesh(arm, GEO.box, MAT.orange, [1.7, 3.1, 0], [2.0, 0.32, 0.32], [0, 0, -0.35]);
  }
  pool(g, HX, HZ, 16, '#9fe6ff', 0.22);
  const wheels = []; bodies.forEach((b) => { for (const dx of [-0.95, 0.95]) for (const dz of [-1.3, 1.3]) wheels.push({ p: [b.p[0] + dx, 0.98, b.p[2] + dz], s: [0.36, 0.22, 0.36], r: [0, 0, Math.PI / 2] }); });
  instanced(g, GEO.cyl, std('#111318'), wheels);
  banner(g, 'TEMSİLCİMİZİ BİZ SEÇECEĞİZ', { w: 5.6, sub: 'METAL İŞÇİLERİ · MAYIS 2015', x: -7, z: -4, ry: 0.4 });
  banner(g, 'SENDİKA İÇİ DEMOKRASİ', { w: 4.8, red: true, x: 4.8, z: 6, ry: -0.3 });
  crowd(g, scatter(90, () => [rnd(-14, -5), rnd(-12, 4)]).map(([x, z]) => [x, z, rnd(-0.5, 0.5)]), { fist: 0.45, lamps: 0.2, lampColor: '#bfeeff', lampSize: 0.35 });
  // fırtına bulutları
  const cloudMat = std('#1a2030', { emissive: '#000000' });
  const clouds = []; for (let i = 0; i < 46; i++) clouds.push({ p: [rnd(-55, 65), rnd(34, 46), rnd(-70, 30)], s: [rnd(8, 16), rnd(2.5, 4.5), rnd(7, 14)] });
  instanced(g, GEO.sph, cloudMat, clouds);
  const flash = new THREE.PointLight('#cfe6ff', 0, 260, 1.4); flash.position.set(5, 40, -14); g.add(flash);
  const boltGeo = new THREE.BufferGeometry(); boltGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 64), 3));
  const bolt = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 3.6, 4.5), fog: false }));
  bolt.visible = false; g.add(bolt);
  const makeBolt = () => {
    const a = boltGeo.attributes.position.array; let x = rnd(-30, 40), y = 40, z = rnd(-50, 0), n = 0;
    const tgt = [x + rnd(-10, 10), 0, z + rnd(-8, 8)];
    while (y > 0 && n < 30) {
      const nx = x + rnd(-2.5, 2.5) + (tgt[0] - x) * 0.08, ny = y - rnd(1.5, 3), nz = z + rnd(-2.5, 2.5);
      a.set([x, y, z, nx, Math.max(0, ny), nz], n * 6); x = nx; y = ny; z = nz; n++;
    }
    boltGeo.setDrawRange(0, n * 2); boltGeo.attributes.position.needsUpdate = true;
  };
  // yağmur
  const NR = isMobile ? 500 : 1300, rp = new Float32Array(NR * 6);
  for (let i = 0; i < NR; i++) { const x = rnd(-40, 50), y = rnd(0, 36), z = rnd(-50, 25); rp.set([x, y, z, x - 0.1, y - 1.1, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#6f8fb8', transparent: true, opacity: 0.45 }));
  rain.frustumCulled = false; g.add(rain);
  let next = 2, flashT = 0;
  return (t, a, local, dt) => {
    for (let i = 0; i < NR; i++) { let y = rp[i * 6 + 1] - dt * 28; if (y < 0) y += 36; rp[i * 6 + 1] = y; rp[i * 6 + 4] = y - 1.1; }
    rg.attributes.position.needsUpdate = true;
    if (t > next) { next = t + rnd(2.5, 6); flashT = 0.35; makeBolt(); }
    if (flashT > 0) {
      flashT -= dt; const k = flashT > 0 && (Math.sin(flashT * 60) > -0.2) ? 1 : 0;
      flash.intensity = k * 26000 * a; bolt.visible = k > 0 && a > 0.01;
      cloudMat.emissive.setRGB(0.12 * k, 0.16 * k, 0.24 * k);
    } else { flash.intensity = 0; bolt.visible = false; cloudMat.emissive.setRGB(0, 0, 0); }
  };
}

/* ---- 7 · 2017–18 MESS: grev yasağı bariyeri, %3,2 → %24–25 ---- */
function stMess17(g, col) {
  const stripe = canvasTex(256, 32, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f2f2f2' : '#d62828'; c.fillRect(i * w / 8, 0, w / 8, h); } });
  boxAt(g, MAT.dark, -4.8, -4, 0.7, 1.6, 0.7);
  const piv = new THREE.Group(); piv.position.set(-4.8, 1.35, -4); g.add(piv);
  mesh(piv, GEO.box, new THREE.MeshStandardMaterial({ map: stripe, emissive: '#ffffff', emissiveMap: stripe, emissiveIntensity: 0.35 }), [4.9, 0, 0], [9.8, 0.28, 0.22]);
  const sg = textPlane(['GREV ERTELEMESİ · 60 GÜN'], 0.9, { color: '#ff5050', glow: 10, bright: 1.6, font: '800 110px "Big Shoulders Display"' });
  sg.position.set(0, 4.6, -4); g.add(sg);
  for (const x of [-5.6, 5.6]) boxAt(g, MAT.dark, x, -4, 0.25, 5.2, 0.25);
  mesh(g, GEO.box, MAT.dark, [0, 5.2, -4.05], [11.4, 1.3, 0.1]);
  pool(g, 0, -4, 7, '#ff4040', 0.3);
  const BX1 = -13, BX2 = -7.5, BZ = -17;
  block(5.6, -4, 1.2); block(-5.6, -4, 1.2);
  const b1 = mesh(g, GEO.box, std('#5f6776'), [BX1, 0.88, BZ], [3.2, 1.76, 3.2]);
  const b2 = mesh(g, GEO.box, std('#5ad8ff', { emissive: '#2aa6d8', emissiveIntensity: 0.9 }), [BX2, 1, BZ], [3.2, 2, 3.2]);
  const l1 = textPlane('%3,2', 1.6, { color: '#cfd6e2', bright: 1.3 }); l1.position.set(BX1, 3, BZ + 1.7); g.add(l1);
  const l2 = textPlane('%24–25', 1.9, { color: '#5ad8ff', glow: 14, bright: 1.8 }); l2.position.set(BX2, 3, BZ + 1.7); g.add(l2);
  pool(g, BX2, BZ, 8, '#5ad8ff', 0.4);
  const spots = scatter(320, () => [rnd(5, 24), rnd(-28, 6), rnd(2.5, 3.8) + Math.PI]);
  crowd(g, spots, { lamps: 0.3, lampColor: '#bfeeff', lampSize: 0.4, fist: 0.35 });
  banner(g, 'GREV YASAKLARINA HAYIR', { w: 5.4, red: true, sub: 'MESS GRUP TİS · OCAK 2018', x: 9, z: 3, ry: -0.35 });
  return (t, a, local) => {
    const lift = smooth(1.2, 2.1, local);
    piv.rotation.z = lift * 1.3;
    const h = lerp(1.76, 13.5, smooth(0.5, 1.6, local));
    b2.scale.y = h; b2.position.y = h / 2; l2.position.y = h + 1.3;
  };
}

/* ---- 8 · 2022 Kuryeler: kontak kapatan konvoy, uygulama pinleri, depo ---- */
function stKurye(g, col) {
  const RC = [-16, -12];
  const bl = [];
  for (let x = -46; x <= 46; x += 11) for (let z = -52; z <= 26; z += 11) {
    const px = x + rnd(-1.5, 1.5), pz = z + rnd(-1.5, 1.5);
    if (Math.abs(px) < 10 || Math.hypot(px - RC[0], pz - RC[1]) < 15 || Math.hypot(px - 19, pz + 30) < 14) continue;
    const h = rnd(8, 30), sx = rnd(6, 9), sz = rnd(6, 9); bl.push({ p: [px, h / 2, pz], s: [sx, h, sz] }); blockRect(px - sx / 2 - 0.6, px + sx / 2 + 0.6, pz - sz / 2 - 0.6, pz + sz / 2 + 0.6);
  }
  instanced(g, GEO.box, MAT.building, bl);
  mesh(g, new THREE.RingGeometry(5, 10, 48), MAT.road, [RC[0], 0.03, RC[1]], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  mesh(g, new THREE.CircleGeometry(4.6, 40), MAT.plaza, [RC[0], 0.05, RC[1]], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  mesh(g, new THREE.RingGeometry(4.5, 4.8, 48), glowM('#ff5c8a', 2), [RC[0], 0.08, RC[1]], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  mesh(g, GEO.box, MAT.road, [(RC[0] - 3.6) / 2 - 1, 0.03, RC[1]], [Math.abs(RC[0]) - 9, 1, 4.5].map((v, i) => i === 1 ? 0.02 : v));
  // motosikletler
  const NB = 16;
  const mBody = new THREE.InstancedMesh(GEO.box, std('#1d222c', { metalness: 0.5 }), NB);
  const mBox = new THREE.InstancedMesh(GEO.box, std('#ff5c8a', { emissive: '#ff2f6d', emissiveIntensity: 0.45 }), NB);
  const mRider = new THREE.InstancedMesh(GEO.person, MAT.person, NB);
  for (let i = 0; i < NB; i++) mRider.setColorAt(i, CLOTHES[i % CLOTHES.length]);
  [mBody, mBox, mRider].forEach((m) => { m.frustumCulled = false; g.add(m); });
  const lights = glowPoints(g, Array.from({ length: NB * 2 }, (_, i) => ({ p: [0, 0, 0], c: i % 2 ? new THREE.Color(3, 0.3, 0.3) : new THREE.Color(3, 3, 2.6), s: i % 2 ? 0.35 : 0.8 })), {});
  // pinler
  const pinMat = glowM('#ff5c8a', 2.4), pins = [];
  for (let i = 0; i < 12; i++) {
    const b = bl[(i * 7) % bl.length]; if (!b) continue;
    const pg = new THREE.Group(); pg.position.set(b.p[0], b.s[1] + rnd(5, 9), b.p[2]); g.add(pg);
    mesh(pg, GEO.cone, pinMat, [0, 0, 0], [0.8, 1.8, 0.8], [Math.PI, 0, 0]);
    mesh(pg, GEO.sph, pinMat, [0, 1.25, 0], [0.95, 0.95, 0.95]);
    mesh(pg, GEO.sph, glowM('#ffffff', 2), [0, 1.25, 0.6], [0.35, 0.35, 0.35]);
    pg.userData.y0 = pg.position.y; pg.userData.ph = rnd(0, 6); pins.push(pg);
  }
  // depo
  const DX = 19, DZ = -30;
  blockRect(DX - 8.6, DX + 8.6, DZ - 10.6, DZ + 9.6); block(RC[0], RC[1], 10.8);
  const depo = std('#4d576c');
  boxAt(g, depo, DX, DZ - 5, 16, 8, 10);
  boxAt(g, depo, DX + 7.7, DZ + 4, 0.6, 8, 10);
  boxAt(g, depo, DX, DZ + 4, 16, 0.5, 10, 7.6);
  mesh(g, GEO.box, glowM('#ffe2c0', 1.3), [DX, 7.2, DZ + 4], [12, 0.1, 6]);
  const crates = []; for (let i = 0; i < 46; i++) crates.push({ p: [DX + rnd(-6, 6), 0, DZ + rnd(-3, 7)], s: [1.1, 1, 1.1], r: [0, rnd(-0.3, 0.3), 0] });
  crates.forEach((c, i) => { c.p[1] = 0.5 + (i % 3) * 1.0; });
  instanced(g, GEO.box, MAT.cardboard, crates);
  mesh(g, GEO.box, glowM('#ff8fb0', 2), [DX, 7.4, DZ + 0.5], [14, 0.12, 0.25]);
  pool(g, DX, DZ + 2, 11, '#ff5c8a', 0.35); pool(g, RC[0], RC[1], 12, '#ff5c8a', 0.28);
  const mWheel = new THREE.InstancedMesh(GEO.cyl, std('#0e1014'), NB * 2); mWheel.frustumCulled = false; g.add(mWheel);
  banner(g, 'KONTAK KAPATTIK', { w: 4.6, red: true, sub: 'KURYELER · OCAK 2022', x: -5.5, z: 3, ry: 0.5 });
  banner(g, 'ESNAF KURYE MODELİNE HAYIR', { w: 5.6, sub: 'SİGORTA · KIDEM · SENDİKA HAKKI', x: 11, z: -18, ry: -0.2 });
  crowd(g, scatter(80, () => [rnd(6, 16), rnd(-24, -12)]).map(([x, z]) => [x, z, rnd(-0.5, 0.5)]), { fist: 0.35, lamps: 0.3, lampColor: '#ffc2d4', lampSize: 0.35 });
  return (t) => {
    const lp = lights.geometry.attributes.position.array;
    for (let i = 0; i < NB; i++) {
      const ang = t * 0.42 + i / NB * Math.PI * 2, r = 7.4 + (i % 2) * 1.3;
      const x = RC[0] + Math.cos(ang) * r, z = RC[1] + Math.sin(ang) * r, ry = -ang;
      const fx = -Math.sin(ang), fz = Math.cos(ang);
      dummy.rotation.set(0, ry, 0); dummy.scale.set(0.5, 0.7, 1.7); dummy.position.set(x, 0.6, z); dummy.updateMatrix(); mBody.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(0.9, 0.8, 0.9); dummy.position.set(x - fx * 0.7, 1.55, z - fz * 0.7); dummy.updateMatrix(); mBox.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(0.9, 0.62, 0.9); dummy.position.set(x - fx * 0.1, 0.75, z - fz * 0.1); dummy.updateMatrix(); mRider.setMatrixAt(i, dummy.matrix);
      lp.set([x + fx * 0.95, 0.9, z + fz * 0.95], i * 6); lp.set([x - fx * 1.0, 0.85, z - fz * 1.0], i * 6 + 3);
      for (const [k, o] of [[0, 0.62], [1, -0.62]]) { dummy.rotation.set(0, ry, Math.PI / 2); dummy.scale.set(0.32, 0.12, 0.32); dummy.position.set(x + fx * o, 0.32, z + fz * o); dummy.updateMatrix(); mWheel.setMatrixAt(i * 2 + k, dummy.matrix); }
    }
    mBody.instanceMatrix.needsUpdate = mBox.instanceMatrix.needsUpdate = mRider.instanceMatrix.needsUpdate = mWheel.instanceMatrix.needsUpdate = true;
    lights.geometry.attributes.position.needsUpdate = true;
    pins.forEach((p) => { p.position.y = p.userData.y0 + Math.sin(t * 1.4 + p.userData.ph) * 0.6; p.rotation.y = t * 0.8 + p.userData.ph; });
  };
}

/* ---- 9 · 2025–26 MESS: çelik iskelet, erimiş metal, yükselen dönemler ---- */
function stMess26(g, col) {
  const SX = -14, SZ = -12;
  blockRect(SX - 7, SX + 7, SZ - 7, SZ + 7); blockRect(5, 21, -16.5, -11.5);
  const beams = [];
  for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) beams.push({ p: [SX + x, 7, SZ + z], s: [0.7, 14, 0.7] });
  for (const y of [6, 13.5]) { beams.push({ p: [SX, y, SZ - 6], s: [12.7, 0.6, 0.6] }); beams.push({ p: [SX, y, SZ + 6], s: [12.7, 0.6, 0.6] }); beams.push({ p: [SX - 6, y, SZ], s: [0.6, 0.6, 12.7] }); beams.push({ p: [SX + 6, y, SZ], s: [0.6, 0.6, 12.7] }); }
  instanced(g, GEO.box, MAT.steel, beams);
  mesh(g, GEO.box, MAT.dark, [SX, 12.6, SZ], [1.2, 1.2, 1.2]);
  mesh(g, GEO.cyl, std('#3a2c26'), [SX + 2, 1.2, SZ + 2], [1.6, 2.4, 1.6]);
  mesh(g, new THREE.CircleGeometry(2.6, 32), glowM('#ff7a1a', 3.2), [SX + 2, 0.05, SZ + 2], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  mesh(g, new THREE.CircleGeometry(1.45, 24), glowM('#ffb347', 3.5), [SX + 2, 2.42, SZ + 2], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  pool(g, SX + 2, SZ + 2, 12, '#ff7a1a', 0.8);
  const fl = new THREE.PointLight('#ff8a30', 120, 40, 2); fl.position.set(SX + 2, 4, SZ + 2); g.add(fl);
  // kıvılcım fıskiyesi
  const NSP = isMobile ? 200 : 520, sp = Array.from({ length: NSP }, () => ({ p: [0, -10, 0], c: new THREE.Color(3, rnd(1.3, 2), 0.4), s: rnd(0.1, 0.22) }));
  const sparks = glowPoints(g, sp, {});
  const sd = Array.from({ length: NSP }, () => ({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: rnd(0, 1.5) }));
  // dört dönem sütunu
  const H = [12.4, 6.8, 8.4, 7.6], LB = ['%31,15', '%13', 'ENF.+1,5', 'ENF.'], cols = [];
  H.forEach((h, i) => {
    const x = 7 + i * 4.2, z = -14;
    const m = mesh(g, GEO.box, std('#ff5c8a', { emissive: '#ff2f6d', emissiveIntensity: 0.35 + (i === 0 ? 0.6 : 0) }), [x, h / 2, z], [3, h, 3]);
    const lb = textPlane(LB[i], i === 0 ? 1.4 : 1.1, { color: i === 0 ? '#ff8fb0' : '#ffd5e2', glow: i === 0 ? 12 : 0, bright: 1.6 });
    lb.position.set(x, h + 1.1, z + 1.6); g.add(lb);
    const per = textPlane(`${i + 1}. 6 AY`, 0.6, { color: '#c9cfdc', font: '600 90px "JetBrains Mono"', bright: 1.1 });
    per.position.set(x, 0.6, z + 1.6); g.add(per);
    cols.push({ m, lb, h });
  });
  const wage = textPlane(['≈ 79.500 TL'], 2.6, { color: '#ffffff', glow: 16, bright: 1.7 });
  wage.position.set(13.3, 17.5, -14); g.add(wage);
  pool(g, 13, -14, 12, '#ff5c8a', 0.35);
  banner(g, 'İNSANCA ÜCRET', { w: 4.6, red: true, sub: 'ENFLASYONA KARŞI METAL İŞÇİLERİ · 2026', x: 2, z: 2, ry: 0.3 });
  crowd(g, scatter(90, () => [rnd(-6, 3), rnd(-2, 10)]).map(([x, z]) => [x < -3.6 || x > 3.6 ? x : x + 7.5, z, rnd(-0.5, 0.5)]), { fist: 0.45, lamps: 0.25, lampColor: '#ffc2d4', lampSize: 0.35 });
  return (t, a, local, dt) => {
    fl.intensity = 110 + Math.sin(t * 9) * 25;
    const p = sparks.geometry.attributes.position.array;
    for (let i = 0; i < NSP; i++) {
      const s = sd[i]; s.life -= dt;
      if (s.life <= 0) { s.x = SX + 2; s.y = 2.5; s.z = SZ + 2; const an = rnd(0, 6.28), v = rnd(2, 6); s.vx = Math.cos(an) * v; s.vz = Math.sin(an) * v; s.vy = rnd(4, 10); s.life = rnd(0.8, 1.8); }
      s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y < 0.05) { s.y = 0.05; s.vy *= -0.3; s.vx *= 0.6; s.vz *= 0.6; }
      p[i * 3] = s.x; p[i * 3 + 1] = s.y; p[i * 3 + 2] = s.z;
    }
    sparks.geometry.attributes.position.needsUpdate = true;
    const grow = smooth(-0.8, 1.2, local);
    cols.forEach((c, i) => {
      const h = Math.max(0.2, c.h * clamp(grow * 1.6 - i * 0.18));
      c.m.scale.y = h; c.m.position.y = h / 2; c.lb.position.y = h + 1.1;
    });
    const w = smooth(1.3, 2.0, local);
    wage.material.opacity = w; wage.visible = w > 0.01;
  };
}

/* ---- 10 · 2026 Eğitim: okul, kara tahta, boş sıralar, yaşam nöbeti ---- */
function stEgitim(g, col) {
  const SX = -15, SZ = -22;
  blockRect(SX - 15, SX + 15, SZ - 5, SZ + 7.5); block(9.5, -12, 4.6); blockRect(4.8, 15, -2.2, 10.4);
  boxAt(g, MAT.school, SX, SZ, 28, 10, 9);
  boxAt(g, std('#3a3640'), SX, SZ, 29, 0.6, 10, 10);
  boxAt(g, std('#4a4550'), SX, SZ + 5, 6, 4, 2.4);
  mesh(g, GEO.box, glowM('#ffd9a0', 1.6), [SX, 1.6, SZ + 6.25], [2.6, 3.2, 0.05]);
  mesh(g, GEO.cyl, std('#e8e2d0'), [SX, 8, SZ + 4.6], [1.1, 0.2, 1.1], [Math.PI / 2, 0, 0]);
  mesh(g, new THREE.CircleGeometry(40, 48), std('#2e313c', { roughness: 1 }), [0, 0.012, -10], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  // kara tahta
  const board = new THREE.Group(); board.position.set(9.5, 0, -12); board.rotation.y = -0.45; g.add(board);
  boxAt(board, MAT.wood, 0, 0, 8.2, 5, 0.35, 1.4);
  for (const x of [-3.6, 3.6]) boxAt(board, MAT.wood, x, 0, 0.3, 1.5, 0.3);
  const chalk = canvasTex(1024, 600, (c, w, h) => {
    c.fillStyle = '#16302a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1200; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
    c.fillStyle = 'rgba(240,244,240,.95)'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 150px "Big Shoulders Display"'; c.fillText('GÜVENLİ OKUL', w / 2, h * 0.38);
    c.font = '800 150px "Big Shoulders Display"'; c.fillText('HAKTIR', w / 2, h * 0.68);
    c.strokeStyle = 'rgba(255,92,138,.9)'; c.lineWidth = 8; c.beginPath(); c.moveTo(w * 0.3, h * 0.86); c.quadraticCurveTo(w * 0.5, h * 0.92, w * 0.7, h * 0.85); c.stroke();
  });
  mesh(board, GEO.plane, new THREE.MeshBasicMaterial({ map: chalk, color: new THREE.Color(1.1, 1.1, 1.1) }), [0, 3.9, 0.18], [7.6, 4.4, 1]);
  pool(g, 9.5, -11, 7, '#ffffff', 0.18);
  // boş sıralar
  const desks = [], chairs = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const x = 6 + c * 2.6, z = -1 + r * 2.6;
    desks.push({ p: [x, 0.72, z], s: [1.4, 0.08, 0.7] }); desks.push({ p: [x, 0.36, z - 0.25], s: [1.3, 0.72, 0.06] });
    chairs.push({ p: [x, 0.42, z + 0.7], s: [0.55, 0.06, 0.5] }); chairs.push({ p: [x, 0.75, z + 0.95], s: [0.55, 0.6, 0.06] });
  }
  instanced(g, GEO.box, std('#8a6a48'), desks);
  instanced(g, GEO.box, std('#2f4a6b'), chairs);
  // yaşam nöbeti: mumlar
  const candles = [], flames = [];
  for (let i = 0; i < 300; i++) {
    const a = rnd(0, 6.28), r = Math.sqrt(rnd()) * 8.5, x = -10 + Math.cos(a) * r, z = -3 + Math.sin(a) * r * 0.8;
    if (Math.abs(x) < 3.8) continue;
    candles.push({ p: [x, 0.15, z], s: [0.06, 0.3, 0.06] });
    flames.push({ p: [x, 0.38, z], c: new THREE.Color(3, 1.7, 0.6), s: rnd(0.25, 0.4) });
  }
  instanced(g, GEO.cyl6, std('#f0ead8'), candles);
  glowPoints(g, flames, { twinkle: 0.7 });
  pool(g, -10, -3, 11, '#ffb060', 0.5);
  const spots = scatter(220, () => { const a = rnd(0, 6.28), r = rnd(9.5, 15); const x = -10 + Math.cos(a) * r, z = -3 + Math.sin(a) * r * 0.8; return Math.abs(x) < 3.8 ? null : [x, z, Math.atan2(-10 - x, -3 - z)]; });
  crowd(g, spots, { lamps: 0.5, lampColor: '#ffd08a', lampSize: 0.35, twinkle: 0.6, fist: 0.12 });
  banner(g, 'GÜVENLİ OKUL HAKTIR', { w: 5.6, red: true, sub: 'EĞİTİM EMEKÇİLERİ · NİSAN 2026', x: -10, z: 9, ry: 0.15 });
  banner(g, 'EĞİTİMDE ŞİDDETE HAYIR', { w: 5, sub: 'YAŞAM NÖBETİ', x: -19, z: -9, ry: 0.5 });
}

/* =========================================================
   Kamera çekimleri (durak yerel koordinatları)
   ========================================================= */
const SHOTS = {
  '1a': [[-6, 7, 27], [6, 6, -4]], '1b': [[-1.6, 2.3, 13], [1, 1.8, -14]], '1c': [[23, 2.2, 10], [11, 11, -4]],
  '2a': [[-12, 34, 46], [0, 0, -8]], '2b': [[-7, 2.1, 7], [-22, 2.5, -14]], '2c': [[0, 4, 11], [0, 7.6, -26]],
  '3a': [[5, 4.5, 24], [14, 2.4, -8]], '3b': [[-2, 7, 9], [-9, 8, -14]], '3c': [[-38, 13, 16], [-17, 5, -15]],
  '4a': [[-18, 19, 22], [5, 2, -12]], '4b': [[2.5, 3.6, 2], [11, 5.4, -14]], '4c': [[25, 2.2, 3], [9, 3, -17]],
  '5a': [[-8, 10, 30], [2, 1, -10]], '5b': [[5, 2.3, 4], [10, 1.4, -6]], '5c': [[-1.2, 2.6, 18], [-5.6, 1, -4]],
  '6a': [[-17, 7, 24], [10, 6, -12]], '6b': [[6, 3.2, 5], [13, 1.8, -18]], '6c': [[-7, 2.2, 12], [5, 26, -30]],
  '7a': [[1, 3, 18], [0, 2.4, -4]], '7b': [[5, 7, 8], [-9, 6, -17]], '7c': [[-26, 5, 4], [-9, 7, -16]],
  '8a': [[-3, 5, 15], [-15, 1, -12]], '8b': [[11, 17, 19], [0, 13, -22]], '8c': [[8, 3.2, -9], [19, 3, -30]],
  '9a': [[-2, 5, 19], [12, 6, -14]], '9b': [[-3, 3.4, 5], [-12, 2.6, -9]], '9c': [[29, 6, 8], [13, 9, -15]],
  '10a': [[7, 6, 25], [-10, 4, -16]], '10b': [[2.5, 3, 3], [9.5, 3.4, -12]], '10c': [[3, 2.6, 13], [-9, 0.5, -3]],
};

let Ps = [], Ts = [], Shift = [], VShift = [], FogArr = [];
const stationFirst = [];
function buildShots() {
  const P = new THREE.Vector3(), F = new THREE.Vector3(), R = new THREE.Vector3(), Q = new THREE.Vector3();
  const world = (k, v) => new THREE.Vector3(...v).applyMatrix4(stations[k].matrix);
  const mid = at(L * 0.5).clone();
  cards.forEach((c, i) => {
    const key = c.dataset.shot; let p, t, fog = 0.0065;
    if (SHOTS[key]) { const k = +key.replace(/[a-z]/g, '') - 1; p = world(k, SHOTS[key][0]); t = world(k, SHOTS[key][1]); if (stationFirst[k] === undefined) stationFirst[k] = i; }
    else if (key === 'hero') { at(6, P, F, R); p = P.clone().addScaledVector(R, -1.4).setY(2.6); t = at(70, Q).clone().setY(3.2); fog = 0.0058; }
    else if (key === 'map') { at(30, P, F, R); p = P.clone().addScaledVector(R, -55).setY(62); t = at(330, Q).clone(); fog = 0.0028; }
    else if (key === 'era') { p = mid.clone().add(new THREE.Vector3(-600, 480, 70)); t = mid.clone().add(new THREE.Vector3(0, -60, 0)); fog = 0.0011; }
    else if (key === 'end') { at(L - 60, P, F, R); p = P.clone().addScaledVector(R, 3).setY(7); t = at(L - 420, Q).clone().setY(2); fog = 0.0024; }
    else if (key === 'ref') { at(L * 0.7, P, F, R); p = P.clone().addScaledVector(R, 260).setY(190); t = at(L * 0.45, Q).clone(); fog = 0.0014; }
    Ps.push(p); Ts.push(t); FogArr.push(fog);
    const side = c.dataset.side;
    Shift.push(isMobile ? 0 : side === 'left' ? 0.2 : side === 'right' ? -0.2 : 0);
    VShift.push(isMobile && side !== 'center' ? 0.2 : 0);
  });
}

/* =========================================================
   Kortej: bazı slaytlarda pankartlar kameranın önünden yavaşça geçer
   ========================================================= */
const PASSES = {
  '3a': [['SIFIR ZAMMA HAYIR', 'KAMU İŞÇİLERİ · EYLÜL 1995'], ['ÖZELLEŞTİRMEYE HAYIR', 'DEMİRYOLU · ŞEKER · LİMAN · ENERJİ']],
  '5c': [["4/C'YE HAYIR", 'DİRENEN TEKEL İŞÇİLERİ'], ['TEK GIDA-İŞ', 'SAKARYA CADDESİ · 78 GÜN']],
  '6a': [['TEMSİLCİMİZİ BİZ SEÇECEĞİZ', 'METAL İŞÇİLERİ · BURSA 2015'], ['SENDİKA İÇİ DEMOKRASİ', 'OYAK RENAULT · TOFAŞ · FORD OTOSAN']],
  '8a': [['KONTAK KAPATTIK', 'KURYE VE DEPO İŞÇİLERİ · 2022'], ['ESNAF KURYE MODELİNE HAYIR', 'SİGORTA · KIDEM · SENDİKA HAKKI']],
  '10a': [['GÜVENLİ OKUL HAKTIR', 'EĞİTİM EMEKÇİLERİ · NİSAN 2026'], ['EĞİTİMDE ŞİDDETE HAYIR', 'YAŞAM NÖBETİ']],
};
let parade = null;
function buildParade() {
  const grp = new THREE.Group(); grp.matrixAutoUpdate = false; grp.visible = false; scene.add(grp);
  const b1 = banner(grp, ' ', { w: 4.4, carrierRy: Math.PI / 2 });
  const b2 = banner(grp, ' ', { w: 3.8, x: -6.2, z: -0.5, carrierRy: Math.PI / 2 });
  const fol = [];
  for (let x = -2.6; x > -15; x -= 0.95) fol.push({ p: [x + rnd(-0.1, 0.1), 0, (fol.length % 2 ? -1.3 : -2.25) + rnd(-0.1, 0.1)], r: [0, Math.PI / 2, 0], s: [1, rnd(0.93, 1.06), 1], c: CLOTHES[(rnd() * CLOTHES.length) | 0] });
  instanced(grp, GEO.fist, MAT.person, fol.filter((_, i) => i % 2 === 0));
  instanced(grp, GEO.personL, MAT.person, fol.filter((_, i) => i % 2 === 1));
  const tex = {};
  for (const [k, arr] of Object.entries(PASSES)) tex[k] = arr.map(([t, sub], j) => bannerTex(t, j ? { sub, bg: '#b3121b', fg: '#fff3e6' } : { sub }));
  parade = { grp, b1, b2, tex, step: -1, t0: 0, basis: new THREE.Matrix4(), A: new THREE.Vector3(), R: new THREE.Vector3() };
}
function paradeStart(i) {
  const key = cards[i].dataset.shot;
  if (!parade || !PASSES[key] || parade.step === i) return;
  const p = parade, P = Ps[i], T = Ts[i];
  const f = new THREE.Vector3().subVectors(T, P).setY(0).normalize();
  p.R.set(-f.z, 0, f.x); p.A.copy(P).addScaledVector(f, 5.6).setY(0);
  p.basis.makeBasis(p.R, new THREE.Vector3(0, 1, 0), f.clone().negate());
  [p.b1, p.b2].forEach((b, j) => { b.mat.map = b.mat.emissiveMap = p.tex[key][j]; });
  p.step = i; p.t0 = tAcc + 1.2;
}
function updateParade() {
  const p = parade; if (!p) return;
  const el = tAcc - p.t0;
  if (p.step < 0 || el < 0 || el > 22 || Math.abs(sm - p.step) > 0.55) { p.grp.visible = false; if (Math.abs(sm - p.step) > 0.55) p.step = -1; return; }
  const x = -9 + el * 1.5;
  p.grp.matrix.copy(p.basis).setPosition(p.A.x + p.R.x * x, 0, p.A.z + p.R.z * x);
  p.grp.matrixWorldNeedsUpdate = true; p.grp.visible = true;
}
/* ---------- kayan bulutlar ---------- */
let clouds = [];
function buildClouds() {
  const mat = new THREE.SpriteMaterial({ map: radialTex, color: '#a7b2d6', transparent: true, opacity: 0.13, depthWrite: false, fog: false });
  for (let i = 0; i < 70; i++) {
    const s = new THREE.Sprite(mat), P = at(rnd(0, L)).clone();
    s.position.set(P.x + rnd(-320, 320), rnd(70, 150), P.z + rnd(-120, 120)); s.scale.set(rnd(140, 280), rnd(28, 60), 1);
    s.userData.v = rnd(1.5, 4); scene.add(s); clouds.push(s);
  }
}

/* =========================================================
   Kurulum & döngü
   ========================================================= */
const camP = new THREE.Vector3(), camT = new THREE.Vector3(), mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; });
let camLight;

async function build() {
  try { await Promise.race([Promise.all([document.fonts.load('800 100px "Big Shoulders Display"'), document.fonts.load('600 40px "JetBrains Mono"')]), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* yazı tipi yoksa da devam */ }
  initGL();
  initMaterials();
  buildPath();
  scene.add(new THREE.HemisphereLight('#a9bce8', '#2c2b36', 2.3));
  const sun = new THREE.DirectionalLight('#ffc79c', 1.7); sun.position.set(0.8, 0.55, -1); scene.add(sun);
  const moon = new THREE.DirectionalLight('#aebfff', 0.8); moon.position.set(-1, 1.6, 0.6); scene.add(moon);
  camLight = new THREE.PointLight('#ffe6c8', 130, 55, 2); scene.add(camLight);
  buildSky();
  buildTerrain();
  buildRoad();
  [stZonguldak, stGenelEylem, stKamu, stKizilay, stTekel, stMetal, stMess17, stKurye, stMess26, stEgitim].forEach((fn, k) => addStation(k, fn));
  buildWalkers();
  buildShots();
  buildParade();
  buildClouds();
  onStep = paradeStart; if (current >= 0) paradeStart(current);
  world = true;
  onResize();
}

function onResize() {
  if (isMobile && (innerWidth !== VW || Math.abs(innerHeight - VH) > VH * 0.3)) { VW = innerWidth; VH = innerHeight; }
  layout(); readScroll();
  if (!world) return;
  camera.aspect = innerWidth / innerHeight;
  if (isMobile) camera.fov = camera.aspect < 1 ? 68 : 56;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  const sc = renderer.getPixelRatio() * innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  glowMats.forEach((m) => { m.uniforms.uScale.value = sc; });
}
addEventListener('resize', onResize);

let last = performance.now(), frames = 0, perfChecked = false, perfT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; tAcc += dt;

  // yumuşak takip + yakın adıma oturma
  if (FREEZE !== null) { sTarget = sm = +FREEZE; lastScrollT = now; }
  sm += (sTarget - sm) * (1 - Math.exp(-dt * 5.5));
  if (Math.abs(sTarget - sm) < 0.0005) sm = sTarget;
  if (now - lastScrollT > 220 && now > navLock) {
    const r = Math.round(sTarget);
    if (Math.abs(sTarget - r) > 0.004 && Math.abs(sTarget - r) < 0.5) goTo(r);
  }
  updateCards();
  if (!world) return;

  // kamera
  const i = clamp(Math.floor(sm), 0, N - 2), f = clamp(sm - i), e = ease(f);
  camP.lerpVectors(Ps[i], Ps[i + 1], e);
  camT.lerpVectors(Ts[i], Ts[i + 1], e);
  const dist = Ps[i].distanceTo(Ps[i + 1]);
  if (dist > 30) { const hop = Math.sin(Math.PI * e) * Math.min(55, dist * 0.2); camP.y += hop; camT.y += hop * 0.35; }
  mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
  camP.x += Math.sin(tAcc * 0.23) * 0.5 + mouse.sx * 0.9;
  camP.y += Math.sin(tAcc * 0.31) * 0.25 - mouse.sy * 0.5;
  camP.z += Math.cos(tAcc * 0.19) * 0.5;
  camera.position.copy(camP); camera.lookAt(camT);
  const sh = lerp(Shift[i], Shift[i + 1], e);
  const vsh = lerp(VShift[i], VShift[i + 1], e);
  camera.setViewOffset(innerWidth, innerHeight, -sh * innerWidth, vsh * innerHeight, innerWidth, innerHeight);
  FOG = lerp(FogArr[i], FogArr[i + 1], e);
  scene.fog.density = FOG;
  glowMats.forEach((m) => { m.uniforms.uTime.value = tAcc; if (m.userData.fog) m.uniforms.uFog.value = FOG; });
  camLight.position.copy(camT).add(new THREE.Vector3(0, 9, 0)).lerp(camP, 0.35);

  // duraklar
  stations.forEach((s) => {
    const first = stationFirst[s.k], local = sm - first;
    const a = 1 - clamp(Math.max(0, -local, local - 2) / 1.3);
    s.bc.material.uniforms.uI.value = 0.32 + a * 0.9;
    const yo = smooth(22, 45, camP.distanceTo(s.yrW)); s.yr.material.opacity = yo; s.yr.visible = yo > 0.01;
    s.upd(tAcc, a, local, dt);
  });
  updateWalkers(tAcc);
  PERSON_T.value = tAcc;
  updateParade();
  updateBanners(tAcc);
  updatePlacards(tAcc);
  for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 420) c.position.x -= 840; }
  grainPass.uniforms.uTime.value = tAcc % 10;
  composer.render();

  // performans uyarlaması (ilk ~3 sn)
  if (!perfChecked) {
    frames++; perfT += dt;
    if (frames > 150) {
      perfChecked = true;
      if (perfT / frames > 1 / 40) { renderer.setPixelRatio(1); bloom.strength = 0.8; onResize(); }
    }
  }
}

build().then(() => {
  requestAnimationFrame(() => { document.getElementById('loader').classList.add('done'); });
}).catch((err) => {
  console.error(err);
  document.getElementById('loader').classList.add('done');
  world = null;
});
updateCards();
requestAnimationFrame(loop);
