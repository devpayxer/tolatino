// Imágenes NEUTRAS para las pruebas de papeles: licencias, seguros, registros y constancias inventados (texto y formas generadas aquí, ningún dato ni foto
// real), y escenas abstractas. Siempre las mismas para el mismo número. Las usan papel-retenido.cjs y su calibración.
const path = require('path');
const ENT = require('./entorno.cjs');
const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
const azar = (semilla) => { let s = (semilla * 2654435761) >>> 0 || 1; return (a = 1, b = 0) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return a + (s / 4294967296) * ((b || a) - (b ? a : 0)) - (b ? 0 : a); }; };
const entre = (r, a, b) => a + r(1) * (b - a), ent = (r, a, b) => Math.floor(entre(r, a, b + 1)), uno = (r, L) => L[ent(r, 0, L.length - 1)];
const color = (r, claro) => `hsl(${ent(r, 0, 359)},${ent(r, 20, 70)}%,${claro ? ent(r, 78, 94) : ent(r, 22, 50)}%)`;
const letras = (r, n) => Array.from({ length: n }, () => String.fromCharCode(65 + ent(r, 0, 25))).join('');
const renglones = (r, x, y, n, alto, ancho) => Array.from({ length: n }, (_, i) => `<text x="${x}" y="${y + i * alto}" font-size="${Math.round(alto * 0.62)}" font-family="sans-serif" fill="#1b1b1b">${letras(r, ent(r, 4, Math.max(5, Math.floor(ancho / (alto * 0.45)))))}</text>`).join('');
const TIPOS = ['licencia', 'seguro', 'registro', 'constancia', 'blanco', 'oscuro'];
/* Un papel por número: su tipo, sus datos, el fondo donde se fotografió, su giro, su luz y su tamaño cambian. `plantilla`: el mismo diseño con otros datos. */
async function papel(n, { tipo = TIPOS[n % TIPOS.length], plantilla = null } = {}) {
  const r = azar(n + 1), t = azar(plantilla ?? n * 7 + 3);
  const W = 1200, H = tipo === 'licencia' ? 760 : tipo === 'seguro' ? 700 : 1550, fondo = tipo === 'blanco' ? '#f7f7f5' : color(t, true), tinta = color(t, false);
  let d = `<rect width="${W}" height="${H}" rx="${tipo === 'licencia' ? 40 : 0}" fill="${fondo}"/>`;
  if (tipo === 'blanco') d += renglones(r, 90, 120, ent(r, 2, 6), 70, 700);
  else {
    d += `<rect width="${W}" height="${ent(t, 80, 190)}" fill="${tinta}"/><text x="60" y="80" font-size="58" font-family="sans-serif" fill="#fff">${letras(t, 14)}</text>`;
    if (tipo === 'licencia') { const izq = t(1) < 0.7, x = izq ? 60 : 820; d += `<rect x="${x}" y="230" width="320" height="400" fill="${color(r, true)}"/><circle cx="${x + 160}" cy="${ent(r, 340, 390)}" r="${ent(r, 70, 100)}" fill="${color(r, false)}"/><ellipse cx="${x + 160}" cy="610" rx="${ent(r, 110, 150)}" ry="${ent(r, 90, 140)}" fill="${color(r, false)}"/>` + renglones(r, izq ? 430 : 60, 270, 8, 58, 650); }
    else { const filas = tipo === 'seguro' ? 8 : 20; d += renglones(r, 60, 270, filas, tipo === 'seguro' ? 52 : 60, 520) + renglones(r, 660, 270, Math.floor(filas * 0.7), tipo === 'seguro' ? 52 : 60, 420);
      if (tipo === 'constancia') d += `<circle cx="${ent(t, 250, 950)}" cy="1330" r="120" fill="none" stroke="${tinta}" stroke-width="26"/>`; if (t(1) > 0.5) d += `<rect x="60" y="${H - 210}" width="${ent(t, 300, 1000)}" height="110" fill="${tinta}" opacity=".5"/>`; }
  }
  const g = entre(r, -9, 9), mx = ent(r, 60, 420), my = ent(r, 60, 420), T = W + mx * 2, A = H + my * 2, mesa = tipo === 'oscuro' ? '#0c0c0e' : color(r, r(1) > 0.5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${A}"><defs><linearGradient id="l" x1="${r(1).toFixed(2)}" y1="0" x2="${r(1).toFixed(2)}" y2="1"><stop offset="0" stop-color="#000" stop-opacity="${entre(r, 0, tipo === 'oscuro' ? 0.4 : 0.2).toFixed(2)}"/><stop offset="1" stop-color="#000" stop-opacity="${entre(r, 0.05, tipo === 'oscuro' ? 0.85 : 0.35).toFixed(2)}"/></linearGradient></defs><rect width="${T}" height="${A}" fill="${mesa}"/><g transform="translate(${mx + ent(r, -40, 40)} ${my + ent(r, -40, 40)}) rotate(${g.toFixed(2)} ${W / 2} ${H / 2})">${d}</g><rect width="${T}" height="${A}" fill="url(#l)"/></svg>`;
  const ancho = ent(r, 1500, 3400);
  return sharp(Buffer.from(svg)).resize({ width: ancho }).jpeg({ quality: ent(r, 78, 94) }).toBuffer();
}
/* Una escena abstracta (manchas de color): lo que hace de contenido retenido en las pruebas. */
async function escena(n, ancho = 2400, alto = 1800) {
  const r = azar(n * 31 + 17);
  const f = Array.from({ length: 26 }, () => `<ellipse cx="${ent(r, 0, 1200)}" cy="${ent(r, 0, 900)}" rx="${ent(r, 40, 330)}" ry="${ent(r, 40, 260)}" fill="${color(r, r(1) > 0.5)}" opacity="${entre(r, 0.5, 1).toFixed(2)}" transform="rotate(${ent(r, 0, 180)} 600 450)"/>`).join('');
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="${color(r, true)}"/>${f}</svg>`)).jpeg({ quality: 93 }).toBuffer();
}
/* Lo que hace el teléfono antes de subir una foto normal (lib/subir-foto.ts › reducir): 1600 px y JPEG. */
const achicada = (b, lado = 1600, quality = 82) => sharp(b).rotate().resize({ width: lado, height: lado, fit: 'inside', withoutEnlargement: true, kernel: 'linear' }).jpeg({ quality }).toBuffer();
module.exports = { papel, escena, achicada, TIPOS, sharp };
