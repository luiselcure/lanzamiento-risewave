/* Piezas 3D: todas se construyen con código, no hay modelos externos. */
const COLOR = { arena: 0xe2c99b, claro: 0xf2e6cc, rojo: 0xff2a0a, plomo: 0x6d747a, oscuro: 0x3a3f43 };

/* Altura hasta la que está impresa la pieza principal (compartida por sus materiales). */
const impreso = { value: 0 };

/* Plástico con líneas de capa. eje: dirección en la que se apilan las capas. */
function plastico(color, { capas = 60, eje = 'y', imprimible = false, relieve = .3 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: 0 });
  m.onBeforeCompile = s => {
    s.uniforms.uImpreso = impreso;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCapa; varying vec3 vEje;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCapa = position.${eje}; vEje = normalize(normalMatrix * vec3(${eje === 'y' ? '0.,1.,0.' : '0.,0.,1.'}));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCapa; varying vec3 vEje; uniform float uImpreso;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${imprimible ? 'if (vCapa > uImpreso) discard;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float fCapa = vCapa * ${(capas * 1).toFixed(1)};
        float nitidez = 1. - smoothstep(.25, .6, fwidth(fCapa));
        float lado = 1. - abs(dot(normal, vEje));
        normal = normalize(normal + vEje * cos(fCapa * 6.2832) * ${relieve.toFixed(2)} * nitidez * lado);`);
  };
  m.customProgramCacheKey = () => [capas, eje, imprimible, relieve].join();
  return m;
}

const malla = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const grupo = (...hijos) => { const g = new THREE.Group(); g.add(...hijos); return g; };
const torno = (puntos, seg = 64) => new THREE.LatheGeometry(puntos.map(p => new THREE.Vector2(p[0], p[1])), seg);
const extruir = (forma, alto, bisel = .03) => {
  const g = new THREE.ExtrudeGeometry(forma, { depth: alto, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 3, curveSegments: 28 });
  g.translate(0, 0, -alto / 2); return g;
};
const hueco = (f, x, y, r) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); f.holes.push(h); };

/* ---------- Piezas principales: una muñeca y una pelota, se imprimen durante todo el recorrido ---------- */
const ALTO = 3.8;

/* Cuerpo hecho de anillos horizontales, como en una impresora real.
   anillo(t) con t de 0 a 1 devuelve [x, z, radioX, radioZ] a la altura y0 + t * (y1 - y0). */
function pila(y0, y1, anillo, material, filas = 48, seg = 56) {
  const pos = [], uv = [], ind = [];
  for (let i = 0; i <= filas; i++) {
    const t = (1 - Math.cos(i / filas * Math.PI)) / 2, [x, z, rx, rz = rx] = anillo(t), y = y0 + t * (y1 - y0);
    for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2; pos.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz); uv.push(j / seg, t); }
  }
  for (let i = 0; i < filas; i++) for (let j = 0; j < seg; j++) { const k = i * (seg + 1) + j, l = k + seg + 1; ind.push(k, l, k + 1, k + 1, l, l + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
  // une las normales de la costura
  const n = g.attributes.normal;
  for (let i = 0; i <= filas; i++) { const k = i * (seg + 1), l = k + seg, v = [n.getX(k) + n.getX(l), n.getY(k) + n.getY(l), n.getZ(k) + n.getZ(l)], m = Math.hypot(...v) || 1; n.setXYZ(k, v[0] / m, v[1] / m, v[2] / m); n.setXYZ(l, v[0] / m, v[1] / m, v[2] / m); }
  const o = malla(g, material);
  o.userData.corte = h => h <= y0 || h >= y1 ? null : anillo((h - y0) / (y1 - y0)); // forma de la capa a la altura h
  return o;
}
const bola = t => 2 * Math.sqrt(Math.max(0, t * (1 - t)));           // perfil de esfera
const elipsoide = (x, y, z, rx, ry, rz, m) => pila(y - ry, y + ry, t => [x, z, rx * bola(t), rz * bola(t)], m, 28, 40);
const perfil = (pts, t) => { let i = 1; while (i < pts.length - 1 && t > pts[i][0]) i++; const [a, r] = pts[i - 1], [b, q] = pts[i], k = (t - a) / (b - a); return r + (q - r) * k; };

/* Dibujo de pentágonos y hexágonos de la pelota */
function texturaPelota() {
  const f = (1 + Math.sqrt(5)) / 2, caras = [], uno = v => { const m = Math.hypot(...v); return v.map(c => c / m); };
  for (const a of [1, -1]) for (const b of [f, -f]) for (const v of [[0, a, b], [a, b, 0], [b, 0, a]]) caras.push([uno(v), 2.327, true]);
  for (const a of [1, -1]) for (const b of [1, -1]) { for (const c of [1, -1]) caras.push([uno([a, b, c]), 2.267, false]); for (const v of [[0, a / f, b * f], [a / f, b * f, 0], [b * f, 0, a / f]]) caras.push([uno(v), 2.267, false]); }
  const W = 768, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), im = x.createImageData(W, H), ca = Math.cos(.5), sa = Math.sin(.5);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = 1 - 2 * (j + .5) / H, r = Math.sqrt(1 - y * y), a = i / W * Math.PI * 2, dx = Math.cos(a) * r, dz = Math.sin(a) * r, dy = y * ca - dz * sa, ez = y * sa + dz * ca;
    let m1 = 0, m2 = 0, pent = false;
    for (const [n, d, p] of caras) { const v = (n[0] * dx + n[1] * dy + n[2] * ez) / d; if (v > m1) { m2 = m1; m1 = v; pent = p; } else if (v > m2) m2 = v; }
    const col = pent ? [43, 46, 49] : m1 - m2 < .0065 ? [120, 104, 76] : [242, 230, 204]; im.data.set([...col, 255], (j * W + i) * 4);
  }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function piezaPrincipal() {
  const op = { capas: 16, imprimible: true, relieve: .2 }, tinta = c => plastico(c, op);
  const piel = tinta(COLOR.arena), rojo = tinta(COLOR.rojo), claro = tinta(COLOR.claro), oscuro = tinta(0x23262a);
  const M = -.68, g = new THREE.Group(), cortes = [], capa = (o, color) => { g.add(o); cortes.push({ f: o.userData.corte, color }); };
  // pelota
  const cuero = tinta(0xffffff); cuero.map = texturaPelota();
  capa(pila(0, 1.36, t => [.88, .3, .68 * bola(t)], cuero, 64, 80), COLOR.claro);
  // muñeca, de los zapatos al pelo
  for (const l of [-1, 1]) {
    capa(pila(0, .3, t => [M + l * .24, .1 * (1 - t), .19 * Math.sqrt(1 - t * t * .55), .3 * Math.sqrt(1 - t * t * .75)], rojo, 16), COLOR.rojo);
    capa(pila(.28, .95, () => [M + l * .24, 0, .125], piel, 4), COLOR.arena);
    capa(elipsoide(M + l * .88, 1.36, .04, .135, .15, .135, piel), COLOR.arena);
    capa(pila(1.4, 1.95, t => [M + l * (.86 - .33 * t), .04 * (1 - t), .1], piel, 8), COLOR.arena);
    capa(pila(1.82, 2.3, t => [M + l * (.62 - .34 * t), 0, .19 * Math.sqrt(1 - .75 * t * t)], rojo, 16), COLOR.rojo);
    capa(pila(2.28, 3.2, t => [M + l * (.8 - .1 * t), -.1, .27 * Math.pow(bola(t), .8) * (.75 + .35 * (1 - t))], rojo, 32), COLOR.rojo);
    g.add(elipsoide(M + l * .21, 3.03, .565, .062, .085, .05, oscuro), elipsoide(M + l * .37, 2.86, .43, .085, .06, .07, rojo));
  }
  const falda = t => perfil([[0, .84], [.12, .8], [.35, .62], [.6, .39], [.72, .35], [.86, .37], [.95, .27], [1, .16]], t);
  capa(pila(.82, 2.46, t => [M, 0, falda(t)], claro, 72), COLOR.claro);
  g.add(pila(.8, .96, t => [M, 0, falda(t * .098) + .02], rojo, 6), pila(1.76, 1.92, t => [M, 0, falda(.573 + t * .098) + .025], rojo, 6));
  capa(elipsoide(M, 3.02, -.1, .67, .74, .62, rojo), COLOR.rojo);
  capa(elipsoide(M, 2.98, 0, .62, .62, .62, piel), COLOR.arena);
  const risa = new THREE.TorusGeometry(.17, .022, 10, 32, Math.PI * .8); risa.rotateZ(Math.PI * 1.1); risa.translate(M, 2.93, .588); g.add(malla(risa, oscuro));
  g.userData.cortes = cortes; return g;
}

/* ---------- Boquilla de impresora (la punta queda en el origen) ---------- */
function boquilla() {
  const laton = new THREE.MeshStandardMaterial({ color: 0xd9b46a, metalness: .75, roughness: .3 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa1a6, metalness: .7, roughness: .38 });
  const g = grupo(
    malla(torno([[0, 0], [.045, 0], [.17, .2], [.17, .24]], 32), laton),
    malla(new THREE.CylinderGeometry(.22, .22, .15, 6), laton, 0, .31),
    malla(new THREE.RoundedBoxGeometry(.72, .34, .5, 3, .04), plastico(COLOR.rojo, { relieve: 0 }), .08, .55),
    malla(new THREE.CylinderGeometry(.08, .08, .2, 16), metal, 0, .8));
  for (let i = 0; i < 6; i++) g.add(malla(new THREE.CylinderGeometry(.27, .27, .05, 32), metal, 0, .92 + i * .1));
  g.add(malla(new THREE.CylinderGeometry(.12, .12, .62, 20), metal, 0, 1.17));
  return g;
}

/* ---------- Objetos flotantes ---------- */
const PIEZAS = {
  carrete() {
    const ala = new THREE.Shape(); ala.absarc(0, 0, 1, 0, Math.PI * 2); hueco(ala, 0, 0, .27);
    for (let i = 0; i < 6; i++) hueco(ala, Math.cos(i * 1.0472) * .62, Math.sin(i * 1.0472) * .62, .17);
    const p = plastico(COLOR.plomo, { eje: 'z' }), a = malla(extruir(ala, .06, .015), p, 0, 0, .36), b = a.clone(); b.position.z = -.36;
    const filas = [[.3, -.33]]; for (let i = 0; i <= 88; i++) filas.push([.82 + Math.abs(Math.sin(i / 88 * Math.PI * 11)) * .035, -.33 + i / 88 * .66]); filas.push([.3, .33]);
    const hilo = malla(torno(filas, 64), plastico(COLOR.rojo, { relieve: 0 })); hilo.rotation.x = Math.PI / 2;
    return grupo(a, b, hilo);
  },
  cubo() {
    const g = grupo(malla(new THREE.RoundedBoxGeometry(1, 1, 1, 3, .05), plastico(COLOR.arena, { capas: 22 })));
    const r = plastico(COLOR.rojo, { relieve: 0 });
    for (const [x, z, ry] of [[0, .5, 0], [.5, 0, Math.PI / 2], [0, -.5, 0], [-.5, 0, Math.PI / 2]])
      for (const s of [1, -1]) { const b = malla(new THREE.BoxGeometry(.13, .74, .06), r, x, 0, z); b.rotation.set(0, ry, s * .62, 'YXZ'); g.add(b); }
    return g;
  },
  engranaje(color = COLOR.arena, n = 12) {
    const f = new THREE.Shape(), paso = Math.PI * 2 / n;
    for (let i = 0; i < n; i++) for (const [d, r] of [[-.27, .78], [-.17, 1], [.17, 1], [.27, .78]]) {
      const a = (i + d) * paso, x = Math.cos(a) * r, y = Math.sin(a) * r; i || d > -.27 ? f.lineTo(x, y) : f.moveTo(x, y);
    }
    hueco(f, 0, 0, .2); for (let i = 0; i < 5; i++) hueco(f, Math.cos(i * 1.2566) * .48, Math.sin(i * 1.2566) * .48, .13);
    return grupo(malla(extruir(f, .26), plastico(color, { eje: 'z', capas: 18 })));
  },
  florero() {
    const g = new THREE.CylinderGeometry(1, 1, 2, 120, 60, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = (y + 1) / 2, a = Math.atan2(p.getZ(i), p.getX(i)) + t * 1.5;
      const r = (.42 + .24 * Math.sin(t * 4.4 + .5)) * (1 + .09 * Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 9));
      p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
    }
    g.computeVertexNormals();
    const m = plastico(COLOR.rojo, { capas: 18 }); m.side = THREE.DoubleSide; return grupo(malla(g, m));
  },
  panal() {
    const hex = (f, x, y, r) => { for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; f[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } return f; };
    const f = hex(new THREE.Shape(), 0, 0, 1);
    for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2)
      f.holes.push(hex(new THREE.Path(), (q + r / 2) * .345, r * .3, .145));
    return grupo(malla(extruir(f, .2, .015), plastico(COLOR.plomo, { eje: 'z', capas: 22 })));
  },
  reloj() {
    const a = plastico(COLOR.arena), r = plastico(COLOR.rojo, { capas: 24 }), g = grupo(
      malla(new THREE.CylinderGeometry(.62, .62, .13, 48), a, 0, 1), malla(new THREE.CylinderGeometry(.62, .62, .13, 48), a, 0, -1),
      malla(torno([[.44, -.93], [.46, -.7], [.36, -.35], [.07, 0], [.36, .35], [.46, .7], [.44, .93]]), r));
    for (let i = 0; i < 3; i++) g.add(malla(new THREE.CylinderGeometry(.045, .045, 1.9, 16), a, Math.cos(i * 2.094) * .54, 0, Math.sin(i * 2.094) * .54));
    return g;
  },
  calendario() { // nueve fichas; una por mes
    const g = grupo(malla(new THREE.RoundedBoxGeometry(1.7, 1.7, .16, 3, .07), plastico(COLOR.plomo, { capas: 20 })));
    for (let i = 0; i < 9; i++) g.add(malla(new THREE.RoundedBoxGeometry(.4, .4, .2, 3, .05), plastico(i < 8 ? COLOR.arena : COLOR.rojo, { capas: 20 }), (i % 3 - 1) * .5, (1 - Math.floor(i / 3)) * .5, .12));
    return g;
  },
  luna() {
    const f = new THREE.Shape(); f.absarc(0, 0, 1, .75, Math.PI * 2 - .75, false);
    f.absarc(.55, 0, .706, -1.31, 1.31, true); // borde interior
    return grupo(malla(extruir(f, .26, .06), plastico(COLOR.arena, { eje: 'z', capas: 16 })));
  },
  estrella(color = COLOR.rojo) {
    const f = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? .5 : 1; f[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    return grupo(malla(extruir(f, .22, .08), plastico(color, { eje: 'z', capas: 16 })));
  },
  nube() {
    const m = plastico(COLOR.claro, { capas: 14 });
    return grupo(...[[0, .12, .55], [-.6, -.05, .4], [.6, -.03, .43], [.2, -.12, .44], [-.25, -.14, .42]].map(([x, y, r]) => malla(new THREE.SphereGeometry(r, 40, 28), m, x, y, 0)));
  },
  trompo() {
    const g = grupo(malla(torno([[0, -1], [.06, -.95], [.12, -.72], [.5, -.35], [.86, .02]]), plastico(COLOR.arena)), malla(torno([[.86, .02], [.92, .1], [.92, .24], [.86, .32]]), plastico(COLOR.rojo)),
      malla(torno([[.86, .32], [.5, .5], [.16, .58], [.11, .7], [.11, 1.05], [.15, 1.12], [.1, 1.2], [0, 1.21]]), plastico(COLOR.claro)));
    return g;
  },
  chupete() {
    const f = new THREE.Shape();
    for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2, x = Math.cos(a) * .95, y = Math.sin(a) * (.62 - .12 * Math.exp(-((Math.cos(a) / .35) ** 2))); f[i ? 'lineTo' : 'moveTo'](x, y); }
    hueco(f, -.62, 0, .1); hueco(f, .62, 0, .1);
    const teta = malla(torno([[.24, 0], [.2, .22], [.22, .42], [.33, .62], [.32, .82], [.2, .98], [0, 1.03]], 48), plastico(COLOR.claro, { capas: 18 }));
    teta.rotation.x = -Math.PI / 2; teta.position.z = -.08;
    const boton = malla(new THREE.CylinderGeometry(.3, .34, .16, 48), plastico(COLOR.arena), 0, 0, .15); boton.rotation.x = Math.PI / 2;
    const aro = malla(new THREE.TorusGeometry(.44, .085, 20, 64), plastico(COLOR.arena), 0, -.36, .3); aro.rotation.x = -.35;
    return grupo(malla(extruir(f, .12, .05), plastico(COLOR.rojo, { eje: 'z', capas: 20 })), teta, boton, aro);
  },
  aros() {
    const g = grupo(malla(new THREE.CylinderGeometry(.85, .9, .16, 64), plastico(COLOR.plomo), 0, -.95), malla(new THREE.CylinderGeometry(.12, .14, 1.9, 24), plastico(COLOR.claro)));
    [.58, .51, .44, .37, .3].forEach((r, i) => { const t = malla(new THREE.TorusGeometry(r, .19, 24, 64), plastico(i % 2 ? COLOR.arena : COLOR.rojo, { eje: 'z', capas: 18 }), 0, -.69 + i * .35); t.rotation.x = Math.PI / 2; g.add(t); });
    g.add(malla(new THREE.SphereGeometry(.24, 32, 24), plastico(COLOR.arena), 0, 1.08)); return g;
  },
  patito() {
    const a = plastico(COLOR.arena, { capas: 16 }), n = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: .3 });
    const esfera = (r, x, y, z, sx = 1, sy = 1, sz = 1, m = a) => { const g = new THREE.SphereGeometry(r, 40, 28); g.scale(sx, sy, sz); return malla(g, m, x, y, z); };
    const cola = malla(new THREE.ConeGeometry(.3, .6, 32), a, -.82, .12); cola.rotation.z = .85;
    const pico = esfera(.2, .98, .6, 0, 1.15, .42, .95, plastico(COLOR.rojo, { capas: 24 }));
    const g = grupo(esfera(.8, 0, -.25, 0, 1.1, .72, .85), cola, esfera(.48, .48, .62, 0), pico);
    for (const s of [1, -1]) { g.add(esfera(.4, -.12, -.12, s * .62, 1.1, .62, .35)); g.add(esfera(.065, .8, .76, s * .29, 1, 1, 1, n)); }
    return g;
  },
  corazon(color = COLOR.rojo, alto = .22) {
    const f = new THREE.Shape(); f.moveTo(0, -.85);
    f.bezierCurveTo(-.5, -.4, -1, -.05, -1, .38); f.bezierCurveTo(-1, .95, -.25, 1, 0, .48);
    f.bezierCurveTo(.25, 1, 1, .95, 1, .38); f.bezierCurveTo(1, -.05, .5, -.4, 0, -.85);
    return grupo(malla(extruir(f, alto, .07), plastico(color, { eje: 'z', capas: 16 })));
  }
};
