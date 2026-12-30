{
const $ = id => document.getElementById(id);
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (a, b, v) => { const t = lim((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mezcla = (a, b, t) => a + (b - a) * t;
const tramos = (xs, ys, v) => { let i = 1; while (i < xs.length - 1 && v > xs[i]) i++; return mezcla(ys[i - 1], ys[i], suave(xs[i - 1], xs[i], v)); };

const textos = [...document.querySelectorAll('.texto')];
const renglones = $('mensaje').innerHTML.split(/<br\s*\/?>/i).map(s => s.trim());
const mensajeCompleto = renglones.join(' ');

/* ---------- Posición del recorrido: 0 = inicio, 5 = carta ---------- */
let meta = 0, s = 0, abierta = false;
const leerScroll = () => { meta = lim(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) * 5; };
addEventListener('scroll', leerScroll, { passive: true });
leerScroll(); s = meta;

function pintarTextos() {
  textos.forEach((t, i) => {
    let o = (i ? suave(i - .42, i - .08, s) : 1) * (i < 5 ? 1 - suave(i + .4, i + .68, s) : 1);
    if (i === 5 && abierta) o = 0;
    t.style.opacity = o; t.style.visibility = o < .02 && i === 5 && abierta ? 'hidden' : '';
  });
}

let gl;
try { gl = new THREE.WebGLRenderer({ canvas: $('escena'), antialias: true, alpha: true }); } catch { gl = null; }

if (!gl) {
  /* Sin 3D: los textos y la carta siguen funcionando */
  document.documentElement.classList.add('sin-3d');
  const paso = () => { s = meta; pintarTextos(); };
  addEventListener('scroll', paso, { passive: true }); paso();
  const poner = v => { abierta = v; $('mensaje').hidden = !v; $('repetir').hidden = !v; $('lector').textContent = v ? mensajeCompleto : ''; document.documentElement.style.overflow = v ? 'hidden' : ''; paso(); };
  $('abrir').onclick = () => poner(true); $('repetir').onclick = () => poner(false);
} else {

gl.toneMapping = THREE.NeutralToneMapping;
gl.shadowMap.enabled = true;
const escena = new THREE.Scene(), camara = new THREE.PerspectiveCamera(35, 1, .1, 60);
const pmrem = new THREE.PMREMGenerator(gl);
escena.environment = pmrem.fromScene(new THREE.RoomEnvironment(), .04).texture;
escena.environmentIntensity = .42;
const luz = new THREE.DirectionalLight(0xfff0d8, 2.5); luz.position.set(-4, 8, 7); luz.castShadow = true;
luz.shadow.mapSize.set(1024, 1024); luz.shadow.radius = 5; luz.shadow.bias = -.001; luz.shadow.normalBias = .03;
Object.assign(luz.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 25 });
const contraluz = new THREE.DirectionalLight(0xff6a4a, 1.1); contraluz.position.set(6, 3, -6);
escena.add(luz, contraluz);

/* ---------- Tamaño ---------- */
let ancho, alto, vertical, visibleX, visibleY;
function medir() {
  ancho = $('escena').clientWidth; alto = $('escena').clientHeight; vertical = ancho <= alto;
  gl.setPixelRatio(Math.min(devicePixelRatio, vertical ? 1.75 : 2)); gl.setSize(ancho, alto, false);
  camara.aspect = ancho / alto; camara.updateProjectionMatrix();
  visibleY = 2 * 13 * Math.tan(Math.PI * 35 / 360); visibleX = visibleY * camara.aspect;
  leerScroll();
}
addEventListener('resize', medir); medir();

/* ---------- Impresora y piezas principales ---------- */
const mesa = new THREE.Group(), giro = new THREE.Group(), pieza = piezaPrincipal();
escena.add(mesa); mesa.add(giro); giro.add(pieza);

const lienzoMesa = document.createElement('canvas'); lienzoMesa.width = lienzoMesa.height = 512;
{ const c = lienzoMesa.getContext('2d'); c.fillStyle = '#34383c'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#8d8068'; c.lineWidth = 1.5; c.globalAlpha = .6;
  for (let i = 0; i <= 12; i++) { const p = 16 + i * 40; c.beginPath(); c.moveTo(p, 16); c.lineTo(p, 496); c.moveTo(16, p); c.lineTo(496, p); c.stroke(); } }
const texMesa = new THREE.CanvasTexture(lienzoMesa); texMesa.colorSpace = THREE.SRGBColorSpace; texMesa.anisotropy = 8;
const base = malla(new THREE.RoundedBoxGeometry(3.9, .16, 3.9, 3, .06), new THREE.MeshStandardMaterial({ color: 0x3a3f43, roughness: .7 }), 0, -.095);
const tapaMesa = malla(new THREE.PlaneGeometry(3.7, 3.7), new THREE.MeshStandardMaterial({ map: texMesa, roughness: .75 }), 0, -.012); tapaMesa.rotation.x = -Math.PI / 2;
tapaMesa.receiveShadow = true; giro.add(base, tapaMesa);

// relleno interior visible en la capa que se está imprimiendo
const lienzoRelleno = document.createElement('canvas'); lienzoRelleno.width = lienzoRelleno.height = 512;
{ const c = lienzoRelleno.getContext('2d'); c.fillStyle = '#6b5c40'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#fff'; c.lineWidth = 13;
  for (let i = -512; i < 1024; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 512, 512); c.moveTo(i + 512, 0); c.lineTo(i, 512); c.stroke(); }
  c.lineWidth = 34; c.beginPath(); c.arc(256, 256, 240, 0, 7); c.stroke(); }
const texRelleno = new THREE.CanvasTexture(lienzoRelleno); texRelleno.colorSpace = THREE.SRGBColorSpace; texRelleno.anisotropy = 8;
const cortes = pieza.userData.cortes.map((c, i) => {
  const o = malla(new THREE.CircleGeometry(1, 56), new THREE.MeshStandardMaterial({ map: texRelleno, color: c.color, roughness: .6 })); o.rotation.x = -Math.PI / 2; giro.add(o);
  return { ...c, o, sube: i * .0004 };
});
const sombras = [[-.68, 0, .5, 9], [.88, .3, .56, 1.3]].map(([x, z, r, tope]) => { const o = malla(new THREE.CylinderGeometry(r, r, 1, 32), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), x, 0, z); o.castShadow = true; giro.add(o); return { o, tope }; });

const cabezal = boquilla(), destino = new THREE.Vector3(); giro.add(cabezal);
const filamento = malla(new THREE.CylinderGeometry(.045, .045, 9, 12), plastico(COLOR.rojo, { relieve: 0 }), 0, 5.9); cabezal.add(filamento);

/* ---------- Objetos flotantes: [pieza, tramo, x, y, z, tamaño, giro] ---------- */
/* x se mide desde la impresora hacia afuera del texto. */
const flotantes = [
  ['carrete', 0, 2.15, 1.75, -1.6, .85, [.2, -.6, .1]], ['cubo', 0, -2.2, -1.5, .9, .58, [.4, .6, .1]], ['engranaje', 0, 2.3, -1.6, .4, .48, [.3, -.5, 0], COLOR.plomo],
  ['engranaje', 1, 2.1, 1.5, -.8, .85, [.2, -.5, 0]], ['engranaje', 1, -2.0, 2.3, -1.4, .55, [.2, .5, .2], COLOR.rojo, 9], ['florero', 1, 2.25, -1.4, .3, .72, [.25, 0, -.2]], ['panal', 1, -2.45, -1.65, .4, .62, [.4, .5, .2]],
  ['calendario', 2, 2.15, 1.55, -.8, .72, [.1, -.45, .1]], ['reloj', 2, -2.1, -1.2, .6, .68, [.2, 0, .3]], ['panal', 2, 2.35, -1.6, -.2, .52, [.5, -.4, 0]],
  ['luna', 3, 2.05, 1.6, -.8, .85, [.1, -.3, .35]], ['nube', 3, 2.2, -1.35, .4, .78, [.1, -.3, 0]], ['estrella', 3, -2.15, 2.1, -1, .5, [.2, .4, .2]], ['estrella', 3, -2.5, -1.55, .6, .32, [0, .3, -.2], COLOR.arena], ['estrella', 3, .95, 2.5, -2, .28, [0, .3, .3], COLOR.claro],
  ['trompo', 4, 2.0, 1.45, 0, .8, [.15, -.6, .15]], ['patito', 4, 2.1, -1.75, 1.2, .56, [.12, 3.75, 0]], ['aros', 4, -2.2, -1.35, .3, .7, [.25, .2, -.12]], ['estrella', 4, -2.0, 2.2, -1.3, .42, [.1, .3, .2], COLOR.arena],
  // aparecen con la carta abierta (tramo 6); x e y son fracciones de la pantalla
  ['chupete', 6, -.41, .3, 0, .8, [.15, .5, .2]], ['patito', 6, .4, -.31, 0, .82, [.12, 3.75, 0]], ['aros', 6, -.4, -.29, 0, .72, [.25, .2, .12]], ['estrella', 6, .41, .32, 0, .6, [.1, -.4, .2]], ['corazon', 6, .43, 0, 0, .4, [0, -.3, .2]], ['corazon', 6, -.43, 0, 0, .36, [0, .3, -.2], COLOR.arena]
].map(([n, tramo, x, y, z, tam, rot, ...arg], i) => {
  const o = PIEZAS[n](...arg), eje = new THREE.Group(); eje.add(o); escena.add(eje);
  const mats = new Set(); o.traverse(m => { if (m.isMesh) mats.add(m.material); });
  return { eje, o, mats: [...mats], tramo, x, y, z, tam, rot, fase: i * 1.7, giro: 0, vel: 0 };
});
function opacidad(mats, v) { for (const m of mats) { const t = v < .995; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = v; } }

/* ---------- Carta ---------- */
const AN = 4.4, AL = 2.9;
const papel = (c, lado) => { const m = plastico(c, { capas: 13, relieve: .16 }); if (lado) m.side = THREE.DoubleSide; return m; };
const carta = new THREE.Group(), sobre = new THREE.Group(); escena.add(carta); carta.add(sobre);
const poli = pts => { const f = new THREE.Shape(); pts.forEach(([x, y], i) => f[i ? 'lineTo' : 'moveTo'](x, y)); return f; };
const fondo = malla(extruir(poli([[-AN / 2, -AL / 2], [AN / 2, -AL / 2], [AN / 2, AL / 2], [-AN / 2, AL / 2]]), .03, .015), papel(0xb99e6c), 0, 0, -.1);
const lados = malla(extruir(poli([[-AN / 2, -AL / 2], [AN / 2, -AL / 2], [AN / 2, AL / 2], [0, -.15], [-AN / 2, AL / 2]]), .03, .015), papel(0xd3b984), 0, 0, .06);
const frente = malla(extruir(poli([[-AN / 2, -AL / 2], [AN / 2, -AL / 2], [.12, -.02], [-.12, -.02]]), .03, .015), papel(COLOR.arena), 0, 0, .12);
const solapa = new THREE.Group(); solapa.position.set(0, AL / 2, .17);
solapa.add(malla(extruir(poli([[-AN / 2, 0], [AN / 2, 0], [.14, -1.72], [-.14, -1.72]]), .03, .015), papel(0xeed9ae)));
const sello = grupo(malla(torno([[0, .1], [.36, .1], [.4, .13], [.46, .12], [.5, .06], [.5, 0], [0, 0]], 64), plastico(COLOR.rojo, { capas: 30 })));
sello.children[0].rotation.x = Math.PI / 2;
{ const c = PIEZAS.corazon(COLOR.arena, .1); c.scale.setScalar(.2); c.position.z = .13; c.children[0].material = plastico(COLOR.arena, { relieve: 0 }); sello.add(c); }
sello.position.set(0, -1.6, .04); solapa.add(sello);
[frente, sello.children[0], solapa.children[0]].forEach(m => { m.castShadow = m.receiveShadow = true; }); lados.receiveShadow = true;
sobre.add(fondo, lados, frente, solapa);
const matsSobre = []; sobre.traverse(m => { if (m.isMesh) matsSobre.push(m.material); });

/* La hoja: el mensaje se imprime sobre este lienzo */
const LX = 1536, LY = 1000, HX = 4.1, HY = HX * LY / LX;
const nuevoLienzo = () => { const c = document.createElement('canvas'); c.width = LX; c.height = LY; return c; };
const hojaC = nuevoLienzo(), letraC = nuevoLienzo(), hx = hojaC.getContext('2d'), lx = letraC.getContext('2d');
const texHoja = new THREE.CanvasTexture(hojaC); texHoja.colorSpace = THREE.SRGBColorSpace; texHoja.anisotropy = 8;
const hoja = new THREE.Group();
const matHoja = new THREE.MeshStandardMaterial({ map: texHoja, roughness: .85 }), matCanto = new THREE.MeshStandardMaterial({ color: 0xd8c59d, roughness: .9 });
const planoHoja = malla(new THREE.BoxGeometry(HX, HY, .03), [matCanto, matCanto, matCanto, matCanto, matHoja, matCanto]);
hoja.add(planoHoja); carta.add(hoja);
let filas = [];
function prepararLetra() {
  lx.clearRect(0, 0, LX, LY); lx.textAlign = 'center'; lx.textBaseline = 'alphabetic';
  const cap = 330, max = LX * .84, medidas = renglones.map(t => {
    lx.font = '800 100px Unbounded, sans-serif'; const w = lx.measureText(t).width, tam = Math.min(cap, 100 * max / w);
    lx.font = `800 ${tam}px Unbounded, sans-serif`; const b = lx.measureText(t);
    return { t, tam, sube: b.actualBoundingBoxAscent, baja: b.actualBoundingBoxDescent, w: b.width };
  });
  const sep = 80; let total = medidas.reduce((a, m) => a + m.sube + m.baja + sep, -sep);
  const k = Math.min(1, LY * .8 / total); total *= k;
  let y = (LY - total) / 2;
  filas = medidas.map(m => {
    y += m.sube * k; lx.font = `800 ${m.tam * k}px Unbounded, sans-serif`; lx.fillStyle = '#e42104'; lx.fillText(m.t, LX / 2, y);
    const f = { arriba: y - m.sube * k - 6, abajo: y + m.baja * k + 6, izq: LX / 2 - m.w * k / 2 - 10, der: LX / 2 + m.w * k / 2 + 10 };
    y += (m.baja + sep) * k; return f;
  });
  // líneas de capa sobre las letras
  lx.globalCompositeOperation = 'source-atop'; lx.fillStyle = 'rgba(120,8,0,.24)';
  for (let q = 0; q < LY; q += 10) lx.fillRect(0, q, LX, 3);
  lx.globalCompositeOperation = 'source-over';
}
const punto = { x: 0, y: 0 };
let ultimo = -1;
/* avance 0..1: imprime cada renglón de abajo hacia arriba, en zigzag */
function imprimirHoja(avance) {
  if (avance === ultimo) return; ultimo = avance;
  hx.fillStyle = '#f2e6cc'; hx.fillRect(0, 0, LX, LY);
  hx.strokeStyle = '#d9c08c'; hx.lineWidth = 5; hx.strokeRect(34, 34, LX - 68, LY - 68);
  const N = 12, total = avance * N * filas.length;
  filas.forEach((f, i) => {
    const n = lim(total - i * N, 0, N); if (!n) return;
    const alto = (f.abajo - f.arriba) / N, llenas = Math.floor(n), parte = n - llenas, w = f.der - f.izq;
    if (llenas) { const y = f.abajo - llenas * alto; hx.drawImage(letraC, f.izq, y, w, llenas * alto, f.izq, y, w, llenas * alto); }
    if (parte > .001) { const y = f.abajo - (llenas + 1) * alto, x = llenas % 2 ? f.der - parte * w : f.izq; hx.drawImage(letraC, x, y, parte * w, alto + 1, x, y, parte * w, alto + 1); }
    punto.x = llenas % 2 ? f.der - parte * w : f.izq + parte * w; punto.y = f.abajo - Math.min(N, llenas + 1) * alto;
  });
  texHoja.needsUpdate = true;
}
prepararLetra(); imprimirHoja(0);
document.fonts?.load('800 100px Unbounded').then(() => { prepararLetra(); const a = ultimo; ultimo = -1; imprimirHoja(a); }).catch(() => {});

const pluma = boquilla(); pluma.scale.setScalar(.62); pluma.rotation.set(.95, 0, -.5);
pluma.add(malla(new THREE.CylinderGeometry(.045, .045, 9, 12), plastico(COLOR.rojo, { relieve: 0 }), 0, 5.9)); hoja.add(pluma);

/* ---------- Confeti de piezas ---------- */
const NC = 150, conf = [
  [PIEZAS.corazon().children[0].geometry, COLOR.rojo, .13], [new THREE.TorusGeometry(.8, .28, 10, 28), COLOR.arena, .12], [PIEZAS.estrella().children[0].geometry, COLOR.claro, .12]
].map(([g, c, t]) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: .5 }), NC / 3); m.frustumCulled = false; m.visible = false; m.userData.t = t; escena.add(m); return m; });
const azar = (a, b) => a + Math.random() * (b - a);
let trozos = [];
function lanzar() { trozos = Array.from({ length: NC }, () => ({ x: azar(-1, 1), y: azar(-1, .5), z: 1.2, vx: azar(-.62, .62) * visibleX, vy: azar(2, 9.5), vz: azar(-1.5, 2), a: azar(0, 6), va: azar(-5, 5) })); }
const aux = new THREE.Object3D();
function moverConfeti(dt) {
  if (!trozos.length) return; let vivos = 0; const roce = Math.exp(-1.1 * dt);
  trozos.forEach((p, i) => {
    p.vx *= roce; p.vz *= roce; p.vy = Math.max(-2.4, p.vy - 8 * dt); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.va * dt;
    if (p.y > -visibleY) vivos++;
    const m = conf[i % 3]; aux.position.set(p.x, p.y, p.z); aux.rotation.set(p.a, p.a * .7, p.a * .4); aux.scale.setScalar(m.userData.t); aux.updateMatrix(); m.setMatrixAt(i / 3 | 0, aux.matrix);
  });
  conf.forEach(m => { m.visible = vivos > 0; m.instanceMatrix.needsUpdate = true; }); if (!vivos) trozos = [];
}

/* ---------- Abrir y cerrar ---------- */
let t = 0, celebrado = false;               // t: segundos desde que se abrió
const T = { impIni: 3.1, impFin: 8.9 };
function abrir() {
  if (abierta) return; abierta = true; document.body.classList.add('abierta'); t = quieto ? 20 : 0; celebrado = false;
  scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); document.documentElement.style.overflow = 'hidden';
}
function cerrar() {
  abierta = false; document.body.classList.remove('abierta'); t = 0; $('repetir').hidden = true; $('lector').textContent = ''; document.documentElement.style.overflow = ''; trozos = []; conf.forEach(m => m.visible = false);
  imprimirHoja(0); pintarTextos(); $('abrir').focus({ preventScroll: true });
}
$('abrir').addEventListener('click', abrir); $('repetir').addEventListener('click', cerrar);

/* ---------- Cursor: inclina la escena; tocar un objeto lo hace girar ---------- */
const cur = { x: 0, y: 0, sx: 0, sy: 0 }, rayo = new THREE.Raycaster(), v2 = new THREE.Vector2();
const apuntar = e => { v2.set(e.clientX / ancho * 2 - 1, 1 - e.clientY / alto * 2); rayo.setFromCamera(v2, camara); };
const tocaSobre = () => s > 4.8 && !abierta && rayo.intersectObject(sobre, true).length > 0;
const tocado = () => flotantes.find(f => f.eje.visible && rayo.intersectObject(f.eje, true).length);
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return; cur.x = e.clientX / ancho * 2 - 1; cur.y = e.clientY / alto * 2 - 1;
  apuntar(e); document.body.style.cursor = tocaSobre() || tocado() ? 'pointer' : '';
}, { passive: true });
addEventListener('click', e => { if (e.target.closest('a,button')) return; apuntar(e); if (tocaSobre()) return abrir(); const f = tocado(); if (f) f.vel = 13; });

/* ---------- Cuadro a cuadro ---------- */
const CAPAS = 480;
let antes = performance.now(), reloj = 0;
function cuadro(ahora) {
  const dt = lim((ahora - antes) / 1000, 0, .05); antes = ahora; if (!quieto) reloj += dt;
  s = quieto ? meta : mezcla(s, meta, 1 - Math.exp(-7 * dt)); if (Math.abs(s - meta) < .0005) s = meta;
  cur.sx += (cur.x - cur.sx) * (1 - Math.exp(-4 * dt)); cur.sy += (cur.y - cur.sy) * (1 - Math.exp(-4 * dt));
  const m = quieto ? 0 : 1;
  camara.position.set(cur.sx * .7 * m, 1.1 - cur.sy * .4 * m, 13); camara.lookAt(0, 0, 0);
  pintarTextos();

  // muñeca y pelota
  const h = tramos([0, 1.15, 2.15, 3.15, 4.12], [.07, .28, .5, .755, 1], s) * ALTO; impreso.value = h >= ALTO - .002 ? 9 : h;
  const lado = tramos([0, .3, .9, 1.3, 1.9, 2.3, 2.9, 3.3, 3.9, 4.35, 5], [1, 1, -1, -1, 1, 1, -1, -1, 1, 1, 1], s);
  const fuera = suave(4.38, 4.85, s), tam = vertical ? Math.min(.74, visibleX / 5.6) : Math.min(1.12, visibleX / 12);
  const cx = vertical ? 0 : lado * visibleX * .235, cy = vertical ? visibleY * .19 : -.05;
  mesa.position.set(cx, cy - 2.05 * tam - fuera * visibleY * 1.25, 0); mesa.scale.setScalar(tam); mesa.rotation.x = .1; mesa.visible = fuera < 1;
  giro.rotation.y = s * .4 - 1.4;                 // la muñeca mira al frente al final
  const activos = cortes.filter(c => {
    c.ahora = c.f(h); c.o.visible = !!c.ahora; if (!c.ahora) return false;
    const [x, z, rx, rz = rx] = c.ahora; c.o.position.set(x, h - .005 + c.sube, z); c.o.scale.set(Math.max(.001, rx * .985), Math.max(.001, rz * .985), 1); return true;
  });
  sombras.forEach(({ o, tope }) => { o.scale.y = Math.min(h, tope); o.position.y = o.scale.y / 2; });
  // la boquilla salta de una parte a otra dentro de la misma capa
  const listo = suave(4.0, 4.3, s), ang = reloj * 2.6 + s * 5;
  if (activos.length) { const c = activos[Math.floor(reloj / 1.6 + s * 3) % activos.length], [x, z, rx, rz = rx] = c.ahora; destino.set(x + Math.cos(ang) * rx * .95, 0, z + Math.sin(ang) * rz * .95); filamento.material.color.set(c.color); }
  const sigue = quieto ? 1 : 1 - Math.exp(-9 * dt);
  cabezal.position.set(mezcla(cabezal.position.x, destino.x, sigue), h + .02 + listo * 5, mezcla(cabezal.position.z, destino.z, sigue)); cabezal.rotation.y = -giro.rotation.y;
  $('capas').textContent = s > 4.08 ? 'Impresión terminada' : `Capa ${Math.round(h / ALTO * CAPAS)} de ${CAPAS}`;

  // carta abierta: línea de tiempo
  if (abierta) t += dt;
  const flap = abierta ? suave(.15, 1.15, t) : 0, sube = abierta ? suave(1, 2, t) : 0, acerca = abierta ? suave(1.9, 3, t) : 0, imp = abierta ? lim((t - T.impIni) / (T.impFin - T.impIni)) : 0;
  const fin = abierta ? suave(T.impFin, T.impFin + .9, t) : 0;

  // objetos flotantes
  for (const f of flotantes) {
    const c = f.tramo + .17, d = s - c, o = f.tramo === 6 ? fin : (f.tramo ? suave(-.62, -.2, d) : 1) * (1 - suave(.28, .62, d));
    f.eje.visible = o > .004; if (!f.eje.visible) continue;
    f.vel *= Math.exp(-1.8 * dt); f.giro += f.vel * dt; if (f.vel < .05) f.vel = 0;
    const sg = f.tramo % 2 ? -1 : 1, bob = Math.sin(reloj * .9 + f.fase) * .13;
    if (f.tramo === 6) { const arriba = vertical && !f.y; f.eje.position.set(f.x * visibleX * (arriba ? .12 : vertical ? .84 : .96), (arriba ? Math.sign(f.x) * .33 : f.y) * visibleY * (vertical ? .8 : .84) + bob, f.z); f.eje.scale.setScalar(f.tam * (vertical ? .72 : 1.1) * mezcla(.5, 1, o)); }
    else {
      const e = vertical ? .7 : tam;
      f.eje.position.set(cx * (vertical ? 1 : 0) + (vertical ? sg * f.x * visibleX * .165 : sg * visibleX * .235 + sg * f.x * e * 1.05), (vertical ? visibleY * .19 : 0) + f.y * e * (vertical ? .92 : 1.05) + bob + d * (1.6 + f.z * .5), f.z);
      f.eje.scale.setScalar(f.tam * e * mezcla(.72, 1, o));
    }
    f.o.rotation.set(f.rot[0] + Math.sin(reloj * .5 + f.fase) * .16, sg * f.rot[1] + Math.sin(reloj * .4 + f.fase * 2) * .35 + (f.tramo === 6 ? 0 : d * 1.3) + f.giro, sg * f.rot[2]);
    opacidad(f.mats, o);
  }

  // sobre y hoja
  const entra = suave(4.4, 4.95, s); carta.visible = entra > .004;
  if (carta.visible) {
    const k = Math.min(1.12, visibleX * .82 / AN), kf = Math.min(visibleX * (vertical ? .9 : .6) / HX, visibleY * .6 / HY);
    carta.scale.setScalar(k * mezcla(.8, 1, entra)); carta.position.set(0, (1 - entra) * -1.5 + Math.sin(reloj * 1.1) * .07 * (1 - acerca), 0);
    const incl = 1 - sube; carta.rotation.set((-.1 + cur.sy * .16 * m) * incl, ((1 - entra) * 1.6 + cur.sx * .32 * m + Math.sin(reloj * .7) * .07) * incl, 0);
    solapa.rotation.x = -flap * Math.PI; solapa.position.z = mezcla(.17, -.22, suave(.5, 1, flap));
    sobre.position.set(0, -sube * .75 - acerca * 6, 0); sobre.visible = acerca < .995;
    hoja.visible = entra > .98 || abierta; hoja.position.set(0, mezcla(mezcla(-.02, 1.55, sube), .3, acerca), mezcla(0, .5, acerca)); hoja.scale.setScalar(mezcla(1, kf / k, acerca) * .97);
    hoja.rotation.set((cur.sy * .08 * m - .085) * acerca, cur.sx * .14 * acerca * m, 0);
    opacidad(matsSobre, entra);
    imprimirHoja(imp);
    const llega = abierta ? suave(2.5, T.impIni, t) * (1 - suave(T.impFin, T.impFin + .7, t)) : 0; pluma.visible = llega > .001;
    if (imp === 0) { punto.x = filas[0].izq; punto.y = filas[0].abajo; }
    pluma.position.set((punto.x / LX - .5) * HX + (1 - llega) * 3, (.5 - punto.y / LY) * HY + (1 - llega) * 4, .03 + (1 - llega));
    if (abierta && t > T.impFin && !celebrado) { celebrado = true; if (!quieto) lanzar(); $('lector').textContent = mensajeCompleto; }
    if (abierta && t > T.impFin + 2.2 && $('repetir').hidden) $('repetir').hidden = false;
  }
  moverConfeti(dt);
  gl.render(escena, camara); requestAnimationFrame(cuadro);
}
requestAnimationFrame(cuadro);
}
}
