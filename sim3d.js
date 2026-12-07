/* 아이온 3D 화면 (three.js)
   sim.html의 지도, 아이온 상태(R), 블록 실행은 그대로 쓰고 화면만 3D로 그린다.
   3D를 켤 수 없는 컴퓨터에서는 이 파일이 멈추고 2D 화면이 그대로 남는다. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const D2R = Math.PI / 180;
const V = THREE.Vector3;
const wrapEl = document.getElementById('stageWrap');
const cv2 = document.getElementById('stage');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};

/* ── 렌더러 ── */
let renderer = null;
const glTest = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
if (!glTest) console.warn('이 컴퓨터에서는 3D 화면을 켤 수 없어 2D 화면으로 보여요.');
else try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
catch (e) { console.warn('이 컴퓨터에서는 3D 화면을 켤 수 없어 2D 화면으로 보여요.'); }
if (renderer) {
  try { main(); }
  catch (e) {
    console.warn('3D 화면을 준비하지 못해 2D 화면으로 보여요.', e);
    try { renderer.domElement.remove(); const b = document.getElementById('v3bar'); if (b) b.remove(); wrapEl.classList.remove('v3on'); } catch (e2) {}
    window.V3 = undefined;
  }
}
function main() {
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
const glc = renderer.domElement;
glc.id = 'stage3d';
wrapEl.insertBefore(glc, cv2);
let glOK = true;
glc.addEventListener('webglcontextlost', e => { e.preventDefault(); glOK = false; glc.style.display = 'none'; wrapEl.classList.remove('v3on'); const b = document.getElementById('v3bar'); if (b) b.hidden = true; });

const css = document.createElement('style');
css.textContent = '#stage3d{position:absolute;inset:0;width:100%;height:100%;display:block}'
  + '#stageWrap.v3on{background:radial-gradient(ellipse at 50% 28%,#f6f8fb 0%,#dde5ef 55%,#c2cddb 100%)}'
  + '#v3bar{position:absolute;left:8px;top:8px;z-index:6;display:flex;background:rgba(255,255,255,.94);border:1px solid #c6d0dc;border-radius:999px;padding:3px;box-shadow:0 2px 8px rgba(0,0,0,.14)}'
  + '#v3bar[hidden]{display:none}'
  + '#v3bar button{border:0;background:transparent;font:800 14px "Malgun Gothic","맑은 고딕",sans-serif;color:#33475b;padding:6px 13px;border-radius:999px;cursor:pointer}'
  + '#v3bar button.on{background:#1f3a5f;color:#fff}'
  + '#v3tip{position:absolute;left:10px;top:50px;z-index:6;background:rgba(31,58,95,.9);color:#fff;font:700 13px "Malgun Gothic","맑은 고딕",sans-serif;padding:7px 11px;border-radius:10px;pointer-events:none;transition:opacity .8s;max-width:70%}';
document.head.appendChild(css);

/* ── 장면, 빛 ── */
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(30, 1.5, 5, 40000);
camera.layers.enable(1);
const hemi = new THREE.HemisphereLight(0xffffff, 0xd5dbe4, 0.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3e2, 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.8;
scene.add(sun, sun.target);

/* ── 공통 그림 ── */
const EMO = {};
function emo(e) {
  if (EMO[e]) return EMO[e];
  const S = 320, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.font = '236px ' + EMOJI; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(e, S / 2, S / 2 + 12);
  const d = g.getImageData(0, 0, S, S).data;
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (d[(y * S + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = 40; y0 = 40; x1 = S - 40; y1 = S - 40; }
  const p = 3, w = x1 - x0 + 1 + p * 2, h = y1 - y0 + 1 + p * 2;
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  t.getContext('2d').drawImage(c, x0 - p, y0 - p, w, h, 0, 0, w, h);
  const tx = new THREE.CanvasTexture(t); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; tx.userData.keep = true;
  return (EMO[e] = { tex: tx, asp: w / h });
}
let GLOW = null;
function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  GLOW = new THREE.CanvasTexture(c); GLOW.userData.keep = true; return GLOW;
}
const NOTE_TX = {};
function noteTex(ch, col) {
  const k = ch + col; if (NOTE_TX[k]) return NOTE_TX[k];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.font = 'bold 104px "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.strokeStyle = '#ffffff'; g.strokeText(ch, 64, 70); g.fillStyle = col; g.fillText(ch, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true; return (NOTE_TX[k] = t);
}
const MATS = {};
function pmat(col, rough) { rough = rough === undefined ? 0.36 : rough; const k = col + '_' + rough; if (!MATS[k]) MATS[k] = new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: 0, envMapIntensity: 0.85 }); return MATS[k]; }
const COL = { white: 0xf3f3ef, dark: 0x51565d, darker: 0x2c2f33, yellow: 0xffc417, lgrey: 0xa9aeb4 };

/* ── 아이온 (레고 바퀴띠 로봇, 단위 cm, 앞쪽 +x, 오른쪽 +z, 위 +y) ── */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new V(), _s = new V(1, 1, 1), _e = new THREE.Euler();
function rbox(x0, x1, y0, y1, z0, z1, col, r) {
  const g = new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, r === undefined ? 0.12 : r);
  const ms = new THREE.Mesh(g, pmat(col)); ms.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); ms.castShadow = true; return ms;
}
function gearGeo(r0, r1, teeth, depth) {
  const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = (i % 4 < 2) ? r1 : r0, x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g;
}
function makeAion() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const TR = { yc: 2.25, r: 1.95, x0: -2.95, x1: 2.95, zc: 4.45, wz: 2.4, cl: 0.3 };
  /* 바퀴띠 몸통 */
  const sh = new THREE.Shape();
  sh.moveTo(TR.x0, TR.yc - TR.r); sh.lineTo(TR.x1, TR.yc - TR.r); sh.absarc(TR.x1, TR.yc, TR.r, -Math.PI / 2, Math.PI / 2, false);
  sh.lineTo(TR.x0, TR.yc + TR.r); sh.absarc(TR.x0, TR.yc, TR.r, Math.PI / 2, Math.PI * 1.5, false);
  const tg = new THREE.ExtrudeGeometry(sh, { depth: TR.wz - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2, curveSegments: 20 });
  tg.translate(0, 0, -(TR.wz - 0.2) / 2);
  for (const sd of [-1, 1]) { const t = new THREE.Mesh(tg, pmat(COL.darker, 0.75)); t.position.z = sd * TR.zc; t.castShadow = true; body.add(t); }
  /* 바퀴띠 마디 (움직일 때 돈다) */
  const N = 30, rm = TR.r + TR.cl / 2, Ls = TR.x1 - TR.x0, P = 2 * Ls + 2 * Math.PI * rm;
  const cleats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, TR.cl, TR.wz + 0.16), pmat(0x24272b, 0.8), N * 2);
  cleats.castShadow = true; cleats.frustumCulled = false; body.add(cleats);
  function pathAt(s) {
    s = ((s % P) + P) % P; const A = Math.PI * rm;
    if (s < Ls) return [TR.x0 + s, TR.yc - rm, -Math.PI / 2];
    s -= Ls; if (s < A) { const th = -Math.PI / 2 + s / rm; return [TR.x1 + rm * Math.cos(th), TR.yc + rm * Math.sin(th), th]; }
    s -= A; if (s < Ls) return [TR.x1 - s, TR.yc + rm, Math.PI / 2];
    s -= Ls; const th = Math.PI / 2 + s / rm; return [TR.x0 + rm * Math.cos(th), TR.yc + rm * Math.sin(th), th];
  }
  function setCleats(tl, tr) {
    let i = 0;
    for (const [sd, tv] of [[-1, tl], [1, tr]]) for (let j = 0; j < N; j++) {
      const a = pathAt(j * P / N - tv); _p.set(a[0], a[1], sd * TR.zc); _e.set(0, 0, a[2] - Math.PI / 2); _q.setFromEuler(_e); _m.compose(_p, _q, _s); cleats.setMatrixAt(i++, _m);
    }
    cleats.instanceMatrix.needsUpdate = true;
  }
  /* 바퀴 덮개 */
  const hubG = new THREE.CylinderGeometry(1.45, 1.45, 0.22, 30); hubG.rotateX(Math.PI / 2);
  const midG = new THREE.CylinderGeometry(0.85, 0.85, 0.2, 24); midG.rotateX(Math.PI / 2);
  const inG = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 20); inG.rotateX(Math.PI / 2);
  const holeG = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12); holeG.rotateX(Math.PI / 2);
  const xa = new THREE.BoxGeometry(0.78, 0.2, 0.36), xb = new THREE.BoxGeometry(0.2, 0.78, 0.36);
  const hubs = [];
  for (const sd of [-1, 1]) {
    for (const [hx, hy, big] of [[TR.x0, TR.yc, 1], [TR.x1, TR.yc, 1], [0, TR.yc - 0.75, 0]]) {
      const hg = new THREE.Group(); hg.position.set(hx, hy, sd * (TR.zc + TR.wz / 2 + 0.06));
      hg.add(new THREE.Mesh(big ? hubG : midG, pmat(COL.lgrey, 0.42)));
      const inn = new THREE.Mesh(inG, pmat(COL.dark)); inn.position.z = sd * 0.05; hg.add(inn);
      const c1 = new THREE.Mesh(xa, pmat(COL.darker)), c2 = new THREE.Mesh(xb, pmat(COL.darker)); c1.position.z = c2.position.z = sd * 0.1; hg.add(c1, c2);
      if (big) for (let k = 0; k < 6; k++) { const h = new THREE.Mesh(holeG, pmat(COL.dark)); const an = k * Math.PI / 3; h.position.set(Math.cos(an) * 0.98, Math.sin(an) * 0.98, sd * 0.05); hg.add(h); }
      body.add(hg); hubs.push({ g: hg, sd: sd, r: big ? TR.r : 0.85 });
    }
  }
  /* 몸통 블록 */
  body.add(rbox(-4.9, 3.7, 1.0, 3.45, -3.05, 3.05, COL.dark, 0.15));
  body.add(rbox(-4.75, -3.7, 3.4, 4.6, -2.95, 2.95, COL.white));
  body.add(rbox(-3.7, -0.2, 3.4, 4.6, -2.95, 2.95, COL.dark));
  body.add(rbox(-0.2, 1.6, 3.4, 4.6, -2.95, 2.95, COL.white));
  body.add(rbox(1.6, 3.6, 3.4, 4.6, -2.95, 2.95, COL.dark));
  body.add(rbox(-2.0, -0.2, 4.6, 5.75, -1.85, 1.85, COL.yellow));
  /* 돌기 */
  const studG = new THREE.CylinderGeometry(0.29, 0.29, 0.2, 18);
  function studs(col, list, y) { const im = new THREE.InstancedMesh(studG, pmat(col), list.length); list.forEach(([x, z], i) => { _m.makeTranslation(x, y + 0.1, z); im.setMatrixAt(i, _m); }); im.castShadow = true; body.add(im); }
  const Z6 = [-2.4, -1.44, -0.48, 0.48, 1.44, 2.4], sw = [], sd = [], sy = [];
  Z6.forEach(z => { sw.push([-4.22, z]); sd.push([-3.22, z], [-2.4, z]); if (Math.abs(z) > 2) sd.push([-1.55, z], [-0.65, z]); if (Math.abs(z) > 1) sw.push([0.25, z], [1.15, z]); sd.push([2.05, z]); if (Math.abs(z) < 0.6) sd.push([3.05, z]); });
  [-1.55, -0.65].forEach(x => [-1.38, -0.46, 0.46, 1.38].forEach(z => sy.push([x, z])));
  studs(COL.white, sw, 4.6); studs(COL.dark, sd, 4.6); studs(COL.yellow, sy, 5.75);
  /* 앞쪽 노란 판과 홈 */
  for (const s of [-1, 1]) {
    body.add(rbox(2.35, 3.55, 4.6, 4.86, s > 0 ? 0.9 : -2.75, s > 0 ? 2.75 : -0.9, COL.yellow, 0.06));
    for (const gx of [2.75, 3.15]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.45), pmat(COL.darker)); sl.position.set(gx, 4.88, s * 1.82); body.add(sl); }
    const fs = new THREE.Shape();
    fs.moveTo(1.55, s * 3.1); fs.lineTo(3.45, s * 3.1); fs.lineTo(3.45, s * 4.6); fs.lineTo(2.55, s * 5.75); fs.lineTo(1.55, s * 5.75); fs.closePath();
    const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
    fg.rotateX(Math.PI / 2); fg.translate(0, 5.05, 0);
    const fm = new THREE.Mesh(fg, pmat(COL.yellow)); fm.castShadow = true; body.add(fm);
  }
  /* 앞 톱니바퀴와 이름판 */
  const gg = gearGeo(0.84, 1.08, 12, 0.6), axG = new THREE.CylinderGeometry(0.34, 0.34, 0.9, 16); axG.rotateX(Math.PI / 2);
  const gears = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(4.25, 2.3, s * 1.9);
    const gm = new THREE.Mesh(gg, pmat(COL.dark, 0.5)); gm.castShadow = true; g.add(gm);
    g.add(new THREE.Mesh(axG, pmat(COL.lgrey)));
    const c1 = new THREE.Mesh(xa, pmat(COL.darker)), c2 = new THREE.Mesh(xb, pmat(COL.darker)); c1.position.z = c2.position.z = s * 0.42; g.add(c1, c2);
    body.add(g); gears.push(g);
  }
  body.add(rbox(3.55, 4.05, 1.3, 3.7, -0.85, 0.85, COL.lgrey, 0.1));
  { const lc = document.createElement('canvas'); lc.width = 256; lc.height = 96; const lg = lc.getContext('2d');
    lg.fillStyle = '#a9aeb4'; lg.fillRect(0, 0, 256, 96); lg.fillStyle = '#26292d'; lg.font = 'bold 66px Arial, sans-serif'; lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.fillText('AION', 128, 52);
    const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 4;
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.5 })); lp.rotation.y = Math.PI / 2; lp.position.set(4.06, 2.5, 0); body.add(lp); }
  /* LED */
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.12, transparent: true, opacity: 0.9, emissive: 0x000000 });
  const led = new THREE.Group(); led.position.set(0.7, 4.6, 0);
  const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.42, 24), ledMat); l1.position.y = 0.21;
  const l2 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), ledMat); l2.position.y = 0.42;
  led.add(l1, l2); body.add(led);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  glow.scale.set(4, 4, 1); glow.position.set(0.7, 5.15, 0); glow.visible = false; glow.layers.set(1); body.add(glow);
  const pl = new THREE.PointLight(0xffffff, 0, 30, 0); pl.position.set(0.7, 7, 0); body.add(pl);
  const gglow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3, toneMapped: false }));
  gglow.rotation.x = -Math.PI / 2; gglow.scale.set(15, 15, 1); gglow.position.set(0.7, 0.12, 0); gglow.visible = false; gglow.layers.set(1); root.add(gglow);
  /* 앞쪽 표시 화살표 */
  const as = new THREE.Shape(); as.moveTo(6.9, 0); as.lineTo(5.8, 0.9); as.lineTo(5.8, -0.9); as.closePath();
  const ag = new THREE.ShapeGeometry(as); ag.rotateX(-Math.PI / 2);
  const arrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, toneMapped: false, depthWrite: false })); arrow.position.y = 0.1; arrow.layers.set(1); root.add(arrow);
  /* 악기 (모양 탭) */
  const inst = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, toneMapped: false }));
  inst.center.set(0.5, 0.05); inst.visible = false; body.add(inst);
  setCleats(0, 0);
  return { root, body, TR, hubs, gears, setCleats, ledMat, glow, pl, gglow, inst, tl: 0, tr: 0, lift: 0, instE: '', instAsp: 1 };
}
const A = makeAion();
scene.add(A.root);

/* ── 지도 바닥과 꾸밈 ── */
const texCv = document.createElement('canvas'), texG = texCv.getContext('2d');
let tex = null, texT = 0, world = null;
const Wd = { key: null, w: 0, h: 0, T: 0 };
let deco = { bb: [], places: [], pulses: [], hTop: 0, hTopZ: 0 };
const notes = [];
const SIDE = { stage9: 0x8a5a2e, street9: 0x8f97a3, book10: 0xe9dfc8 };
const bbGeo = new THREE.PlaneGeometry(1, 1); bbGeo.translate(0, 0.5, 0);
const wx = x => x - Wd.w / 2, wz = y => y - Wd.h / 2;
function drawTex() { texG.setTransform(1, 0, 0, 1, 0, 0); texG.clearRect(0, 0, texCv.width, texCv.height); try { mapTex(texG); } catch (e) { console.warn(e); } }
function disposeMat(mt) { for (const k of ['map', 'alphaMap']) { const t = mt[k]; if (t && !t.userData.keep) t.dispose(); } mt.dispose(); }
function disposeTree(o) {
  o.traverse(n => {
    if (n.geometry && n.geometry !== bbGeo) n.geometry.dispose();
    if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach(disposeMat);
    if (n.customDepthMaterial) n.customDepthMaterial.dispose();
  });
}
function billboard(e, size, x, y) {
  const t = emo(e);
  const mt = new THREE.MeshBasicMaterial({ map: t.tex, alphaTest: 0.45, side: THREE.DoubleSide, toneMapped: false });
  const ms = new THREE.Mesh(bbGeo, mt); ms.scale.set(size * t.asp, size, 1); ms.position.set(wx(x), 0, wz(y)); ms.castShadow = true;
  ms.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t.tex, alphaTest: 0.45 });
  world.add(ms); const b = { ms, e, size, hop: 0, vis: false }; deco.bb.push(b); return b;
}
function bbSet(b, e) { if (b.e === e) return; const t = emo(e); b.e = e; b.ms.material.map = t.tex; b.ms.customDepthMaterial.map = t.tex; b.ms.material.needsUpdate = true; b.ms.customDepthMaterial.needsUpdate = true; b.ms.scale.set(b.size * t.asp, b.size, 1); }
function build() {
  if (world) { scene.remove(world); disposeTree(world); }
  if (tex) { tex.dispose(); tex = null; }
  const m = M(); Wd.key = curMap; Wd.w = m.w; Wd.h = m.h;
  const T = Wd.T = (curMap === 'stage9' ? 0.05 : 0.022) * m.w;
  world = new THREE.Group(); scene.add(world);
  texCv.width = m.w; texCv.height = m.h; drawTex(); texT = performance.now();
  tex = new THREE.CanvasTexture(texCv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const side = new THREE.MeshStandardMaterial({ color: SIDE[curMap] || 0xece7dc, roughness: 0.85 });
  const top = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const mat = new THREE.Mesh(new THREE.BoxGeometry(m.w, T, m.h), [side, side, top, side, side, side]);
  mat.position.y = -T / 2; mat.castShadow = true; world.add(mat);
  const shm = new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false });
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(m.w, m.h), shm); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.6; sh.receiveShadow = true; world.add(sh);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(Math.max(m.w, m.h) * 1.4, 56), new THREE.ShadowMaterial({ opacity: 0.14, depthWrite: false }));
  fl.rotation.x = -Math.PI / 2; fl.position.y = -T - 0.5; fl.receiveShadow = true; world.add(fl);
  const S = Math.max(m.w, m.h);
  sun.position.set(-0.42 * m.w, 1.25 * S, 0.9 * m.h); sun.target.position.set(0, 0, 0);
  const sc = sun.shadow.camera; sc.left = -0.9 * S; sc.right = 0.9 * S; sc.top = 0.9 * S; sc.bottom = -0.9 * S; sc.near = 10; sc.far = 5 * S; sc.updateProjectionMatrix();
  deco = { bb: [], places: [], pulses: [], hTop: 0, hTopZ: 0 };
  if (curMap === 'stage9') decoStage(m); else if (curMap === 'street9') decoStreet(m); else if (curMap === 'book10') decoBook(m);
  CAM.dirty = true; CAM.snap = true; prev = null;
}
function decoStage(m) {
  const CW = 1024, CH = 205, H = m.w * CH / CW;
  const c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d');
  for (let x = 0; x < CW; x += 48) { const gr = g.createLinearGradient(x, 0, x + 48, 0); gr.addColorStop(0, '#6a0c14'); gr.addColorStop(0.5, '#cb2a3b'); gr.addColorStop(1, '#6a0c14'); g.fillStyle = gr; g.fillRect(x, 0, 48, CH); }
  const vg = g.createLinearGradient(0, 0, 0, CH); vg.addColorStop(0, 'rgba(0,0,0,.25)'); vg.addColorStop(0.4, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = vg; g.fillRect(0, 0, CW, CH);
  g.fillStyle = '#8f1720'; g.fillRect(0, 0, CW, 62); for (let x = 0; x < CW; x += 64) { g.beginPath(); g.arc(x + 32, 62, 32, 0, Math.PI); g.fill(); }
  g.fillStyle = '#e0b04a'; g.fillRect(0, 4, CW, 6); for (let x = 0; x < CW; x += 64) { g.beginPath(); g.arc(x + 32, 92, 5, 0, Math.PI * 2); g.fill(); }
  g.font = 'bold 40px "Malgun Gothic", "맑은 고딕", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(70,10,14,.8)'; g.strokeText('우리 동네 작은 음악회', CW / 2, 38); g.fillStyle = '#ffe7a3'; g.fillText('우리 동네 작은 음악회', CW / 2, 38);
  const ct = new THREE.CanvasTexture(c); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
  const cur = new THREE.Mesh(new THREE.PlaneGeometry(m.w, H), new THREE.MeshBasicMaterial({ map: ct, toneMapped: false }));
  cur.position.set(0, H / 2, -m.h / 2 - 2); world.add(cur);
  for (const s of [-1, 1]) {
    const dr = new THREE.Mesh(new RoundedBoxGeometry(70, H + 40, 70, 2, 12), pmat(0x9e1b26, 0.7)); dr.position.set(s * (m.w / 2 - 35), (H + 40) / 2, -m.h / 2 + 35); dr.castShadow = true; world.add(dr);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(40, 7, 10, 24), pmat(0xe0b04a, 0.35)); tie.rotation.x = Math.PI / 2; tie.position.set(s * (m.w / 2 - 35), H * 0.45, -m.h / 2 + 35); world.add(tie);
  }
  const bc = document.createElement('canvas'); bc.width = 4; bc.height = 128; const bg = bc.getContext('2d'); const gr = bg.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.15, '#aaaaaa'); gr.addColorStop(1, '#262626'); bg.fillStyle = gr; bg.fillRect(0, 0, 4, 128);
  const bt = new THREE.CanvasTexture(bc);
  const beamM = new THREE.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.13, alphaMap: bt, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const cg = new THREE.ConeGeometry(135, 1, 40, 1, true); cg.translate(0, -0.5, 0);
  const tgt = new V(0, 0, wz(420));
  for (const s of [-1, 1]) {
    const apex = new V(s * 0.36 * m.w, H + 120, -m.h / 2 + 70);
    const dir = tgt.clone().sub(apex); const L = dir.length(); dir.normalize();
    const b = new THREE.Mesh(cg, beamM); b.position.copy(apex); b.quaternion.setFromUnitVectors(new V(0, -1, 0), dir); b.scale.set(1, L, 1); b.layers.set(1); world.add(b);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(22, 30, 46, 20), pmat(0x30343a, 0.4)); lamp.position.copy(apex); lamp.quaternion.copy(b.quaternion); world.add(lamp);
  }
  deco.hTop = H + 150; deco.hTopZ = 40;
}
function decoStreet(m) {
  [['🏠', 330], ['🍞', 630], ['🎠', 930], ['🏫', 1230]].forEach(([e, x]) => billboard(e, 200, x, 184));
  [120, 470, 800, 1100, 1420].forEach(x => billboard('🌳', 120, x, 684));
  billboard('🚩', 110, ST9.finish + 40, 256);
  deco.hTop = 200; deco.hTopZ = 184;
}
function decoBook(m) {
  [[300, 300], [600, 600], [900, 300], [1200, 600], [1200, 300], [300, 600]].forEach(([x, y]) => billboard('🌳', 100, x, y + 30));
  deco.places = [0, 1, 2, 3].map(() => billboard('⭐', 150, 0, 0));
  deco.hTop = 150; deco.hTopZ = 40;
}
function spawnPulse(n) {
  const ms = new THREE.Mesh(new THREE.RingGeometry(26, 44, 40), new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  ms.rotation.x = -Math.PI / 2; ms.position.set(wx(300 + n * 100), 2, wz(725)); ms.layers.set(1); world.add(ms); deco.pulses.push({ ms, t0: performance.now() });
}
const NOTE_COL = ['#e8590c', '#7048e8', '#1c7ed6', '#2b8a3e', '#d6336c'];
function spawnNotes(sc) {
  for (let i = 0; i < 2; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex(Math.random() < 0.5 ? '♪' : '♫', NOTE_COL[(Math.random() * NOTE_COL.length) | 0]), transparent: true, depthWrite: false, toneMapped: false }));
    const p = new V(0, 8.5, (i ? 1 : -1) * 2.2); A.root.localToWorld(p);
    sp.position.copy(p); sp.layers.set(1); scene.add(sp);
    notes.push({ sp, t0: performance.now(), vx: (Math.random() - 0.5) * 2.5 * sc, vy: (5 + Math.random() * 2) * sc, s: 3.2 * sc });
  }
}

/* ── 카메라 ── */
const CAM = { mode: store.get('aion3d', '3d'), yaw: 0, pitch: 54 * D2R, zoom: 1, fyaw: 0, fp: 24 * D2R, fz: 1, dirty: true, snap: true, ft: new V(), fd: 1000, look: new V() };
if (!['3d', 'follow', '2d'].includes(CAM.mode)) CAM.mode = '3d';
const tmpCam = new THREE.PerspectiveCamera(30, 1.5, 5, 40000);
function placeCam(c, t, d, yaw, pitch) {
  c.position.set(t.x + d * Math.sin(yaw) * Math.cos(pitch), t.y + d * Math.sin(pitch), t.z + d * Math.cos(yaw) * Math.cos(pitch));
  c.lookAt(t); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
}
const _v = new V();
function ndcBounds(c, pts) {
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9, behind = false;
  for (const p of pts) { _v.copy(p).applyMatrix4(c.matrixWorldInverse); if (_v.z > -1) behind = true; _v.applyMatrix4(c.projectionMatrix); x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); }
  return { x0, x1, y0, y1, behind, max: Math.max(-x0, x1, -y0, y1) };
}
function fitView() {
  const pts = [], hw = Wd.w / 2, hh = Wd.h / 2;
  for (const x of [-hw, hw]) for (const z of [-hh, hh]) { pts.push(new V(x, 0, z), new V(x, -Wd.T, z)); }
  if (deco.hTop) for (const x of [-hw, hw]) pts.push(new V(x, deco.hTop, -hh + deco.hTopZ));
  tmpCam.fov = camera.fov; tmpCam.aspect = camera.aspect; tmpCam.updateProjectionMatrix();
  const t = new V(0, 0, 0); let d = 1000; const R0 = Math.max(Wd.w, Wd.h);
  for (let it = 0; it < 5; it++) {
    let lo = R0 * 0.2, hi = R0 * 14;
    for (let k = 0; k < 34; k++) { const mid = (lo + hi) / 2; placeCam(tmpCam, t, mid, CAM.yaw, CAM.pitch); const b = ndcBounds(tmpCam, pts); if (b.behind || b.max > 0.92) lo = mid; else hi = mid; }
    d = hi; placeCam(tmpCam, t, d, CAM.yaw, CAM.pitch);
    const b = ndcBounds(tmpCam, pts), cxn = (b.x0 + b.x1) / 2, cyn = (b.y0 + b.y1) / 2;
    const hH = d * Math.tan(tmpCam.fov * D2R / 2), hW = hH * tmpCam.aspect;
    const right = new V().setFromMatrixColumn(tmpCam.matrixWorld, 0), up = new V().setFromMatrixColumn(tmpCam.matrixWorld, 1);
    t.addScaledVector(right, cxn * hW).addScaledVector(up, cyn * hH);
  }
  CAM.ft.copy(t); CAM.fd = d; CAM.dirty = false;
}
const camGoal = new V(), lookGoal = new V();
function updateCam(dt, sc) {
  if (CAM.mode === 'follow') {
    const Lw = ROBOT_L * sc, h = R.h * D2R + CAM.fyaw, fx = Math.cos(h), fz = Math.sin(h);
    const rx = wx(R.x), rz = wz(R.y), dist = 5.2 * Lw / CAM.fz;
    camGoal.set(rx - fx * dist * Math.cos(CAM.fp), dist * Math.sin(CAM.fp) + 1.2 * Lw, rz - fz * dist * Math.cos(CAM.fp));
    lookGoal.set(rx + fx * 1.6 * Lw, 0.35 * Lw, rz + fz * 1.6 * Lw);
  } else {
    if (CAM.dirty) fitView();
    const t = CAM.ft, d = CAM.fd / CAM.zoom;
    camGoal.set(t.x + d * Math.sin(CAM.yaw) * Math.cos(CAM.pitch), t.y + d * Math.sin(CAM.pitch), t.z + d * Math.cos(CAM.yaw) * Math.cos(CAM.pitch));
    lookGoal.copy(t);
  }
  if (CAM.snap) { camera.position.copy(camGoal); CAM.look.copy(lookGoal); CAM.snap = false; }
  else { const a = 1 - Math.exp(-dt * (CAM.mode === 'follow' ? 4.5 : 9)); camera.position.lerp(camGoal, a); CAM.look.lerp(lookGoal, a); }
  camera.lookAt(CAM.look);
}

/* ── 보기 버튼 ── */
const bar = document.createElement('div'); bar.id = 'v3bar';
bar.innerHTML = '<button type="button" data-v="3d" title="지도 전체를 3D로 봐요">3D</button><button type="button" data-v="follow" title="아이온 뒤에서 따라가며 봐요">따라가기</button><button type="button" data-v="2d" title="위에서 내려다본 평면 그림으로 봐요">2D</button>';
wrapEl.appendChild(bar);
let tipEl = null;
function setView(v, noSave) {
  CAM.mode = v; if (!noSave) store.set('aion3d', v);
  bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  const on = v !== '2d' && glOK; glc.style.display = on ? '' : 'none'; wrapEl.classList.toggle('v3on', on); CAM.snap = true; CAM.dirty = true;
  if (on && !tipEl) {
    let seen = false; try { seen = sessionStorage.getItem('aion3dtip') === '1'; sessionStorage.setItem('aion3dtip', '1'); } catch (e) {}
    if (!seen) { tipEl = document.createElement('div'); tipEl.id = 'v3tip'; tipEl.textContent = '빈 곳을 끌면 화면이 돌아가요. 두 번 누르면 처음 모습으로 돌아와요.'; wrapEl.appendChild(tipEl); setTimeout(() => { tipEl.style.opacity = '0'; }, 6000); setTimeout(() => { tipEl.remove(); }, 7000); }
  }
}
bar.querySelectorAll('button').forEach(b => b.onclick = () => setView(b.dataset.v));

/* ── 마우스로 돌려 보기 ── */
let ORB = null;
cv2.addEventListener('pointerdown', e => {
  if (!active() || e.button !== 0 || dragBot || BKDRAG || drawing) return;
  ORB = { x: e.clientX, y: e.clientY, yaw: CAM.yaw, pitch: CAM.pitch, fyaw: CAM.fyaw, fp: CAM.fp };
  try { cv2.setPointerCapture(e.pointerId); } catch (err) {}
});
cv2.addEventListener('pointermove', e => {
  if (!ORB) return; const dx = e.clientX - ORB.x, dy = e.clientY - ORB.y;
  if (CAM.mode === 'follow') { CAM.fyaw = ORB.fyaw - dx * 0.008; CAM.fp = clamp(ORB.fp + dy * 0.005, 6 * D2R, 70 * D2R); }
  else { CAM.yaw = ORB.yaw - dx * 0.006; CAM.pitch = clamp(ORB.pitch + dy * 0.005, 16 * D2R, 89 * D2R); CAM.dirty = true; }
  cv2.style.cursor = 'grabbing';
});
const orbUp = () => { if (ORB) { ORB = null; cv2.style.cursor = ''; } };
cv2.addEventListener('pointerup', orbUp); cv2.addEventListener('pointercancel', orbUp);
cv2.addEventListener('wheel', e => {
  if (!active()) return; e.preventDefault(); const f = Math.exp(-e.deltaY * 0.0012);
  if (CAM.mode === 'follow') CAM.fz = clamp(CAM.fz * f, 0.45, 3); else CAM.zoom = clamp(CAM.zoom * f, 0.8, 4);
}, { passive: false });
cv2.addEventListener('dblclick', () => { if (!active()) return; CAM.yaw = 0; CAM.pitch = 54 * D2R; CAM.zoom = 1; CAM.fyaw = 0; CAM.fp = 24 * D2R; CAM.fz = 1; CAM.dirty = true; });

/* ── 화면 좌표를 지도 좌표로 ── */
let lastGP = null;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new V(0, 1, 0), 0);
function toMap3(clientX, clientY) {
  const r = glc.getBoundingClientRect();
  ndc.set((clientX - r.left) / r.width * 2 - 1, -(clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const p = new V(); const hitG = ray.ray.intersectPlane(ground, p);
  let gp;
  if (hitG) { gp = { x: p.x + Wd.w / 2, y: p.z + Wd.h / 2 }; if (dragBot || BKDRAG) lastGP = gp; }
  else gp = (dragBot || BKDRAG) && lastGP ? lastGP : { x: -1e6, y: -1e6 };
  if (!dragBot && !BKDRAG && ray.intersectObject(A.root, true).length) {
    if (Math.hypot(gp.x - R.x, gp.y - R.y) < ROBOT_W * pxcm() * 0.5) return gp;
    return { x: R.x, y: R.y };
  }
  return gp;
}

/* ── 매 화면 ── */
let prev = null, lastT = performance.now(), lastNoteU = 0;
const Q = { low: false, acc: 0, n: 0, t0: performance.now() + 4000, warned: false };
const colTmp = new THREE.Color(), WHITE = new THREE.Color(0xffffff);
function active() { return glOK && CAM.mode !== '2d' && curMap !== 'sumo'; }
function frame() {
  const now = performance.now(); let dt = (now - lastT) / 1000; lastT = now; dt = clamp(dt, 0, 0.1);
  /* 크기 */
  const wr = wrapEl.getBoundingClientRect(); const W = Math.max(10, Math.round(wr.width)), H = Math.max(10, Math.round(wr.height));
  const sz = renderer.getSize(new THREE.Vector2());
  if (sz.x !== W || sz.y !== H) { renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); CAM.dirty = true; }
  if (Wd.key !== curMap || Wd.w !== M().w || Wd.h !== M().h) build();
  /* 바닥 그림 */
  const busy = RUN || R.v || R.w || BKDRAG || dragBot || now < NOTEF.until + 300;
  if (now - texT > (busy ? (Q.low ? 110 : 60) : 450)) { drawTex(); tex.needsUpdate = true; texT = now; }
  /* 아이온 */
  const k = pxcm(), sc = k * (mode === 'block' ? LOOK.size / 100 : 1);
  A.root.position.set(wx(R.x), 0, wz(R.y)); A.root.rotation.y = -R.h * D2R; A.root.scale.setScalar(sc);
  if (prev && prev.map === curMap) {
    const dx = R.x - prev.x, dy = R.y - prev.y; let dh = R.h - prev.h; dh = ((dh + 540) % 360) - 180;
    if (Math.hypot(dx, dy) / k < 4 && Math.abs(dh) < 45 && !dragBot) {
      const th = prev.h * D2R, ds = (dx * Math.cos(th) + dy * Math.sin(th)) / k, dr = dh * D2R * A.TR.zc;
      A.tl += ds + dr; A.tr += ds - dr;
    }
  }
  prev = { x: R.x, y: R.y, h: R.h, map: curMap };
  A.setCleats(A.tl, A.tr);
  for (const hb of A.hubs) hb.g.rotation.z = -(hb.sd < 0 ? A.tl : A.tr) / hb.r;
  for (const g of A.gears) g.rotation.z = -(A.tl + A.tr) / 2 / 1.0;
  const moving = !!(R.v || R.w);
  A.lift += ((dragBot ? 2.4 : 0) - A.lift) * Math.min(1, dt * 12);
  A.body.position.y = A.lift + (moving ? 0.045 * Math.sin(now * 0.05) : 0);
  /* LED */
  const ledOn = !!R.led && (!R.blink || Math.floor(now / 300) % 2 === 0);
  if (ledOn) {
    colTmp.set(R.led); A.ledMat.color.copy(colTmp).lerp(WHITE, 0.3); A.ledMat.emissive.copy(colTmp); A.ledMat.emissiveIntensity = 1.8;
    A.glow.material.color.copy(colTmp); A.glow.visible = true; A.gglow.material.color.copy(colTmp); A.gglow.visible = true;
    A.pl.color.copy(colTmp); A.pl.intensity = 2.2; A.pl.distance = 24 * sc;
  } else {
    A.ledMat.color.set(0xf2f2f2); A.ledMat.emissive.set(0x000000); A.glow.visible = false; A.gglow.visible = false; A.pl.intensity = 0;
  }
  /* 악기 */
  const L = LOOKS.find(x => x.k === LOOK.k), showI = mode === 'block' && L && L.ic;
  if (showI) {
    if (A.instE !== L.ic) { const t = emo(L.ic); A.inst.material.map = t.tex; A.inst.material.needsUpdate = true; A.instAsp = t.asp; A.instE = L.ic; }
    const play = now < NOTEF.until, bob = play ? Math.abs(Math.sin(now * 0.018)) : 0, s = 8.4 * (1 + 0.16 * bob);
    A.inst.scale.set(s * A.instAsp, s, 1); A.inst.position.set(3.7, 3.3 + 0.9 * bob, -5.3);
  }
  A.inst.visible = !!showI;
  /* 음표, 건반 빛 */
  if (NOTEF.until !== lastNoteU && NOTEF.until > now && (NOTEF.n || NOTEF.fx) && mode === 'block') {
    lastNoteU = NOTEF.until; spawnNotes(sc); if (curMap === 'stage9' && NOTEF.n) spawnPulse(+NOTEF.n);
  }
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i], age = (now - n.t0) / 1400;
    if (age >= 1) { scene.remove(n.sp); n.sp.material.dispose(); notes.splice(i, 1); continue; }
    n.sp.position.x += n.vx * dt; n.sp.position.y += n.vy * dt; n.sp.material.opacity = 1 - age * age; const s = n.s * (0.7 + 0.5 * Math.min(1, age * 4)); n.sp.scale.set(s, s, 1);
  }
  for (let i = deco.pulses.length - 1; i >= 0; i--) {
    const p = deco.pulses[i], age = (now - p.t0) / 700;
    if (age >= 1) { world.remove(p.ms); p.ms.geometry.dispose(); p.ms.material.dispose(); deco.pulses.splice(i, 1); continue; }
    p.ms.scale.setScalar(1 + 1.7 * age); p.ms.material.opacity = 0.9 * (1 - age);
  }
  /* 그림책 장소 */
  if (deco.places.length) {
    const ps = bkPlaces();
    for (const p of ps) {
      const b = deco.places[p.i]; if (!b) continue; bbSet(b, p.ic || '⭐');
      const dr = BKDRAG && BKDRAG.i === p.i, x = dr ? BKDRAG.x : p.x, y = dr ? BKDRAG.y : p.y;
      const vis = !!visited[p.key]; if (vis && !b.vis) b.hop = now; b.vis = vis;
      const hop = b.hop && now - b.hop < 900 ? Math.sin((now - b.hop) / 900 * Math.PI) * 60 : 0;
      b.ms.position.set(wx(x), (dr ? 40 : 0) + hop, wz(y - 64));
    }
  }
  /* 카메라 */
  updateCam(dt, sc);
  for (const b of deco.bb) b.ms.rotation.y = Math.atan2(camera.position.x - b.ms.position.x, camera.position.z - b.ms.position.z);
  renderer.render(scene, camera);
  overlays(now);
  /* 느린 컴퓨터 */
  if (now > Q.t0) { Q.acc += dt; Q.n++; if (now - Q.t0 > 4000) { const avg = Q.acc / Q.n;
    if (avg > 0.05 && !Q.low) { Q.low = true; renderer.setPixelRatio(1); sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    else if (avg > 0.06 && Q.low && !Q.warned) { Q.warned = true; toast('화면이 느리면 왼쪽 위 [2D] 버튼을 눌러요.', 5000); }
    Q.t0 = now; Q.acc = 0; Q.n = 0; } }
}

/* ── 말풍선과 음 이름 (2D 캔버스 위) ── */
function project(v) { _v.copy(v).project(camera); return { x: (_v.x + 1) / 2 * cv2.width, y: (1 - _v.y) / 2 * cv2.height, ok: _v.z < 1 }; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function overlays(now) {
  const g = cx, dpr = window.devicePixelRatio || 1; g.setTransform(1, 0, 0, 1, 0, 0);
  const top = new V(0, 10, 0); A.root.localToWorld(top); const p = project(top); if (!p.ok) return;
  if (SAY.t && now <= SAY.until && mode === 'block') {
    const fs = Math.round(20 * dpr); g.font = 'bold ' + fs + 'px "Malgun Gothic", sans-serif';
    const tw = g.measureText(SAY.t).width, w = tw + fs * 1.4, h = fs * 1.9;
    let x = p.x - w / 2, y = p.y - h - fs * 0.9; x = clamp(x, 6, cv2.width - w - 6); y = clamp(y, 6, cv2.height - h - 6);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#7c3aed'; g.lineWidth = Math.max(3, fs * 0.14);
    rrect(g, x, y, w, h, fs * 0.5); g.fill(); g.stroke();
    const tx = clamp(p.x, x + fs, x + w - fs); g.beginPath(); g.moveTo(tx - fs * 0.45, y + h - 1); g.lineTo(tx, y + h + fs * 0.7); g.lineTo(tx + fs * 0.45, y + h - 1); g.closePath(); g.fill(); g.stroke();
    g.fillRect(tx - fs * 0.42, y + h - g.lineWidth, fs * 0.84, g.lineWidth * 1.2);
    g.fillStyle = '#3b1f74'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SAY.t, x + w / 2, y + h / 2);
  }
  if ((NOTEF.n || NOTEF.fx) && now <= NOTEF.until && mode === 'block') {
    const fs = Math.round(30 * dpr), t = NOTEF.n ? ('♪ ' + NN[NOTEF.n]) : ('♪ ' + NOTEF.fx);
    const a = 1 - Math.max(0, (now - (NOTEF.until - 750)) / 750);
    g.save(); g.globalAlpha = Math.max(0.15, a); g.font = 'bold ' + fs + 'px "Malgun Gothic", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const x = clamp(p.x + 26 * dpr, 6, cv2.width - g.measureText(t).width - 6), y = clamp(p.y - (1 - a) * fs, fs, cv2.height - fs);
    g.lineWidth = fs * 0.22; g.strokeStyle = '#ffffff'; g.strokeText(t, x, y); g.fillStyle = '#d9480f'; g.fillText(t, x, y); g.restore();
  }
}

function snap() {
  const c = document.createElement('canvas'); c.width = glc.width; c.height = glc.height; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, '#f3f6fa'); gr.addColorStop(1, '#c9d4e1'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  renderer.render(scene, camera); g.drawImage(glc, 0, 0); g.drawImage(cv2, 0, 0, c.width, c.height); return c;
}
window.V3 = { active, frame, snap, toMap: toMap3, setView, get mode() { return CAM.mode; }, renderer, scene, camera, A };
setView(CAM.mode);
}
