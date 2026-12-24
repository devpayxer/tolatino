// 9b (30 nov · LAUNCH 9b «Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto» y «Barrido de huérfanas: lo que queda «sin
// explicar» con su fila viva») · La carrera de verdad entre publicar una foto retenida y volver a ocultarla por reportes (capa 3), con lib/fotos-revision.ts
// REAL (pruebas/lib/ts-servidor.cjs) en DOS procesos de mentira: cada uno con su propia db.ts (su propio pool: otras conexiones a la base), contra la
// base de la corrida y el almacén de verdad (Garage). Un envoltorio del almacén tiene puntos de espera: la prueba para a uno de los dos justo antes de
// una lectura, una escritura o un borrado y, mientras, corre el otro entero o hasta donde llega; después lo suelta. Nada de la base se deshace: las filas
// de la prueba quedan purgadas al final (nada se borra) y sus archivos salen del almacén.
//   A · la capa 3 entera mientras el que publicó está entre su commit y el borrado de la copia de revisión: antes, ese borrado tardío se llevaba la
//       copia que la capa 3 acababa de escribir (la pública ya no estaba): la foto quedaba sin ninguna copia;
//   B · la capa 3 llega mientras ese borrado está a punto de salir: con el arreglo lo tiene bajo el candado de la copia y la capa 3 espera; antes, la
//       capa 3 escribía la copia y el borrado se la llevaba;
//   C · al revés: la capa 3 tiene el candado (escribiendo la copia) y llega el borrado: no espera y no borra;
//   E · sin carrera: publicada, la copia de revisión sobra y sale;
//   F · la otra mitad de la misma clase: la capa 3 la oculta y se para justo antes de sacar la pública; mientras, la segunda opinión la aprueba y la
//       vuelve a publicar (y su copia de revisión sale). Antes, el borrado tardío de la pública dejaba la foto publicada sin maestra y sin copia;
//   G · la copia de revisión que sobra de una foto publicada (lo que el barrido de huérfanas saca: sacarCopiaRevision): sale si la maestra está entera;
//       sin maestra, de otro tamaño, o del mismo tamaño con otro contenido (otro ETag), no se borra la única que queda; una foto oculta la usa; una de
//       destino privado publicada, igual que la pública;
//   I · (revisión de Fable de 8f52880, importante 1) la foto de la galería con su copia en una novedad que el negocio QUITÓ ('autor', la misma url, sin
//       rev_llave): la capa 3 la oculta y su pública sale igual (antes la copia quitada la retenía y la foto oculta, y después rechazada, seguía servida);
//   J · devolver a visible una quitada (devolverQuitada: Negocios 360° › Restaurar y la apelación de una foto que quitó el equipo): con otra fila oculta o
//       rechazada por la revisión, no vuelve; sin maestra pública pero con su copia de revisión, la maestra vuelve de ella; sin ninguna, no vuelve;
//   L · (revisión de Fable de 377d59e, 1) la foto rechazada se purga con la cuenta de quien la subió (deja de nombrar su copia): su copia quitada por el
//       equipo no repone el contenido rechazado (lo último que se decidió de esa foto manda), y esa copia de revisión sale (la purga y el barrido);
//   M · (2) restaurar con el id de una foto que quitó su dueño, o de otro negocio: «no_esta» y nada se escribe en el almacén;
//   N · (tercera revisión de Fable, de efc63cf, 1 y 2) lo decidido de OTRA foto con el mismo contenido, con la precedencia de memoriaDe: una persona aprobó A
//       y la capa 1 rechaza después la copia que sube otra cuenta (C): A vuelve y su copia de revisión se guarda (antes, «oculta» y la copia salía); mientras la
//       capa 3 tiene oculta por reportes otra foto con ese contenido, no vuelve («en_revision», cuarta revisión: temporal) y vuelve cuando la segunda
//       opinión la publica; lo que una PERSONA rechazó no vuelve por otra foto con ese contenido: «rechazada», con su porqué en español y en inglés (antes,
//       «oculta» y su texto mandaba a Medios marcados o a la apelación, que no existen para esa foto), y la copia de revisión de esa otra foto se guarda
//       (cuarta revisión, 3: lo de OTRA foto se puede levantar); (cuarta revisión, 2) la capa 3 oculta la reportada y su copia, y una persona levanta la
//       apelación de la COPIA: antes, el «ocultar» de la reportada sin veredicto después sobre ella bloqueaba ese contenido para siempre;
//   H · (M3) moverAPrivada (F3) lee una retenida; antes de su update una persona la publica: antes la movía con lo viejo y borraba n/ (la foto publicada
//       sin ningún archivo); ahora vuelve a leer la fila bajo candado y no toca nada;
//   K · Negocios 360° › Restaurar foto, la acción de verdad en el navegador (servidor de la corrida, 1360): una quitada sin su archivo no vuelve y lo dice
//       («La foto ya no está en el almacén…»); una con el contenido que una persona rechazó, tampoco («Ese contenido fue rechazado u ocultado…»); con su
//       archivo, vuelve.
//   O · (0261, LAUNCH 9b «Fotos: la lectura por contenido de `bloqueo` sin tope») bloqueo lee del contenido solo lo que usa: los bordes de ese predicado
//       con 300 «publicar» de la capa 1 después de lo que decide (lo de una persona, también su «publicar», manda; un rechazo de un modelo vale sin
//       persona; la memoria, la capa 4 y «retener» no cuentan; lo oculto ahora por la capa 3, tampoco vuelve) y, en la base servida, la CTE lee las 2
//       filas que cuentan (no 302) por photo_reviews_bloqueo_idx.
// Uso: node pruebas/e2e/revcopia9b.cjs (DATABASE_URL y la llave de Garage de $PRUEBAS_SECRETOS, como las demás; el servidor de la corrida solo para K).
// Guardián copiaRevisionBajoCandado; al revés: alrevesCopiaRevision.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar } = require('../lib/ts-servidor.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.MEDIOS_S3_URL = process.env.MEDIOS_S3_URL || `http://127.0.0.1:${process.env.PRUEBAS_S3_PUERTO || 3900}`;

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
// Nada espera para siempre: un candado que no se suelta es una falla con su nombre, no una prueba colgada.
const conTope = (p, ms, que) => Promise.race([p, dormir(ms).then(() => { throw new Error(`${que}: no terminó en ${ms / 1000} s`); })]);

// ── El almacén de verdad, con puntos de espera ──
const MR = cargar('apps/web/lib/medios.ts');
const pausas = new Map();
/** Para el próximo `op` (leer | guardar | borrar) de la llave `k`: `llego` se cumple cuando el código llega ahí; sigue cuando la prueba llama a `soltar`. */
const pausa = (op, k) => {
  let llego, soltar;
  const a = new Promise((r) => { llego = r; }), s = new Promise((r) => { soltar = r; });
  pausas.set(`${op} ${k}`, { llego, sigue: s });
  return { llego: conTope(a, 20_000, `nadie llegó a «${op} ${k}»`), soltar };
};
const punto = async (op, k) => { const p = pausas.get(`${op} ${k}`); if (!p) return; pausas.delete(`${op} ${k}`); p.llego(); await p.sigue; };
const W = {
  ...MR,
  leerObjeto: async (k) => { await punto('leer', k); return MR.leerObjeto(k); },
  guardarObjeto: async (k, b, t) => { await punto('guardar', k); return MR.guardarObjeto(k, b, t); },
  borrarObjeto: async (k) => { await punto('borrar', k); return MR.borrarObjeto(k); },
};

// ── Dos procesos: cada uno con su db.ts (su pool) y sus módulos, el mismo almacén ──
const REGLAS = { foto1: { on: true, p: { duda_pct: 60, rechazo_pct: 85 } }, foto2: { on: false, p: { espera_s: 3, intentos: 5 } }, foto3: { on: true, p: { reportes: 3, edad_h: 0 } }, foto4: { on: false, p: {} } };
const PUBLICAR = { estado: 'respuesta', json: { veredicto: 'publicar', motivo: '' }, modelo: 'simulador', costo: 0, tokens: { entrada: 0, salida: 0 }, ms: 1 };
const RECHAZAR = { ...PUBLICAR, json: { veredicto: 'rechazar', motivo: 'desnudez' } };
let SEGUNDA = PUBLICAR;   // lo que dice la segunda opinión de mentira en cada caso
let DESNUDEZ = 0.01;      // lo que dice la capa 1 de mentira (0.99: la rechaza)
const FD = cargar('apps/web/lib/fotos-decision.ts');
const COPIA = 'apps/web/lib/fotos-revision-copia.ts', hayCopia = fs.existsSync(path.join(ENT.RAIZ, COPIA));
const proceso = () => {
  const D = cargar('apps/web/lib/db.ts');
  const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': D, './medios': W });
  const FP = cargar('apps/web/lib/fotos-privadas.ts', { './db': D, './medios': W, './fotos-variantes': V });
  const FC = hayCopia ? cargar(COPIA, { './derechos-retencion': cargar('apps/web/lib/derechos-retencion.ts', {}), './db': D, './medios': W, './fotos-privadas': FP, './fotos-variantes': V }) : null;
  const FR = cargar('apps/web/lib/fotos-revision.ts', { './foto-propia': { COL_DE: 'foto_destino, foto_envio, foto_orden, foto_total', valoresDe: () => [null, null, null, null] },
    './motivos-plantilla': { MOTIVO_VOLVIO: { es: 'Ya se ve otra vez.', en: 'Visible again.' } }, './apelaciones': { cerrarApelacionesDe: async () => [] },
    './avisos': { avisar: async () => true }, './db': D, './fotos-privadas': FP, './fotos-variantes': V, './fotos-decision': FD, './medios': W,
    './fotos-segunda-opinion': { segundaOpinion: async () => SEGUNDA }, './moderacion': { reglasMod: async () => REGLAS },
    './moderacion-img': { revisarImagen: async () => ({ desnudez: DESNUDEZ }) }, ...(FC ? { './fotos-revision-copia': FC } : {}),
  });
  return { D, FR, FC, FP };
};
const P1 = proceso();   // el que publica (el barrido, o una persona del equipo)
const P2 = proceso();   // el que la oculta por reportes (reportarFoto → revisarReportes)
const q = (s, v = []) => P1.D.db().query(s, v), q1 = async (s, v = []) => (await q(s, v)).rows[0];

const jpg = (semilla) => {
  const w = 400, h = 300, b = Buffer.alloc(w * h * 3); let x = semilla * 7919 + 13;
  for (let i = 0; i < b.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; b[i] = 60 + ((x >> 16) % 140); }
  return sharp(b, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 85 }).toBuffer();
};
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const creadas = [], llaves = new Set();
let RECH = null;   // N2 · el contenido que una persona rechazó (K lo usa en el navegador)
let U0 = null, REP = [];
const persona = async (nombre) => (await q1(
  `insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test, created_at) values ($1, now(), $2, 'Revcopia', 'hzl', true, now() - interval '30 days') returning id::text`,
  [`+1${telefonoLibre('570555', null)}`, nombre])).id;
/** Una foto retenida por la revisión (capa 2, no segura): su maestra SOLO en la llave privada, como la deja guardarNoPublicada. `datos`: el mismo contenido
 *  que otra (otra cuenta que sube la misma imagen); `de`: quien la sube. */
const retenida = async (o = {}) => {
  const id = crypto.randomUUID(), datos = o.datos ?? await jpg(crypto.randomInt(1, 1e9)), K = `privado/rev/${id}.jpg`, privada = !!o.privada;
  const url = privada ? `/api/medios/privada/${id}` : `/medios/n/${id}.jpg`, N = privada ? `privado/o/${id}.jpg` : `n/${id}.jpg`;
  await MR.guardarObjeto(K, datos, 'image/jpeg'); llaves.add(K); llaves.add(N);
  await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_nota, rev_llave, rev_intentos, rev_siguiente, private, rev_sin_c2)
           values ($1, 'user', $2::text, $3, 400, 300, $2::uuid, 'review', $4, $5, now(), 'c2', 'no_segura', 'En revisión antes de publicarse.', $6, 0, now(), $7, $7)`,
    [id, o.de ?? U0, url, datos.length, sha(datos), K, privada]);
  creadas.push(id);
  return { id, K, N, url, datos, bytes: datos.length };
};
/** Una publicada cuya copia de revisión sobró (su borrado al publicar falló). */
const sobra = async (o = {}) => {
  const y = await retenida(o);
  await conTope(P1.FR.revisarRetenida(y.id), 20_000, 'publicar');
  await MR.guardarObjeto(y.K, y.datos, 'image/jpeg');
  return y;
};
const reportes = (id) => q(`insert into photo_reports (media_id, reporter_user_id, reason) select $1::uuid, x, 'inapropiado' from unnest ($2::uuid[]) as x on conflict do nothing`, [id, REP]);
const estado = async (x) => ({ fila: await q1(`select status, rev_llave, rev_capa from media where id = $1`, [x.id]), n: await MR.tamanoObjeto(x.N), k: await MR.tamanoObjeto(x.K) });
// La foto conserva al menos una copia entera: publicada con su maestra, u oculta con su copia privada (la que su fila dice).
const conCopia = (e, x) => (e.fila.status === 'visible' && e.n === x.bytes) || (e.fila.status !== 'visible' && e.fila.rev_llave === x.K && e.k === x.bytes);
const dice = (e) => `fila ${e.fila.status}${e.fila.rev_llave ? ' con su copia privada' : ''}, pública ${e.n ?? 'NO ESTÁ'}, copia de revisión ${e.k ?? 'NO ESTÁ'}`;

(async () => {
  try {
    if (!hayCopia) console.log(`  · sin ${COPIA}: el código de antes del arreglo (esta prueba tiene que fallar)`);
    U0 = await persona('Sube'); REP = [await persona('Reporta1'), await persona('Reporta2'), await persona('Reporta3')];
    const RC2 = { ...(await P1.FR.reglasFotos()), c2: { on: true, esperaMs: 3000, intentos: 5 } };

    // ── A ──
    console.log('A · La capa 3 entera mientras el que publicó está entre su commit y el borrado de la copia de revisión (antes de su candado)');
    {
      const x = await retenida();
      const pA = pausa('leer', x.N);                 // despuesDePublicar lee la maestra pública (las variantes) antes de sacar la copia: ahí se para
      const pub = P1.FR.revisarRetenida(x.id);
      await pA.llego;
      const e0 = await estado(x);
      ok(e0.fila.status === 'visible' && !e0.fila.rev_llave && e0.n === x.bytes && e0.k === x.bytes, `publicada (el commit ya salió) y su copia de revisión todavía en el almacén: ${dice(e0)}`);
      await reportes(x.id);
      const r3 = await conTope(P2.FR.revisarReportes(x.id), 20_000, 'la capa 3');
      const e1 = await estado(x);
      ok(r3 === 'oculta' && e1.fila.status === 'review' && e1.fila.rev_capa === 'c3' && e1.fila.rev_llave === x.K && e1.k === x.bytes && e1.n === null,
        `tres reportes: la capa 3 la oculta, escribe su copia privada y saca la pública (${r3}; ${dice(e1)})`);
      pA.soltar();
      const rp = await conTope(pub, 20_000, 'el que publicó');
      const e2 = await estado(x);
      ok(rp === 'publicada' && conCopia(e2, x),
        `A: el borrado tardío de la copia de revisión ya no se lleva la que escribió la capa 3: la foto oculta conserva su única copia (${dice(e2)})`);
    }

    // ── B ──
    console.log('B · La capa 3 llega mientras el borrado de la copia está a punto de salir');
    {
      const x = await retenida();
      const pB = pausa('borrar', x.K);
      const pub = P1.FR.revisarRetenida(x.id);
      await pB.llego;
      await reportes(x.id);
      const oc = P2.FR.revisarReportes(x.id);
      await dormir(1200);
      const mientras = await estado(x);
      ok(mientras.fila.status === 'visible' && mientras.k === x.bytes,
        `mientras el borrado tiene el candado de la copia, la capa 3 espera: la foto sigue publicada y nadie escribió la copia a medias (${dice(mientras)})`);
      pB.soltar();
      const [rp, r3] = await conTope(Promise.all([pub, oc]), 20_000, 'el borrado y la capa 3');
      const e = await estado(x);
      ok(rp === 'publicada' && r3 === 'oculta' && e.fila.status === 'review' && conCopia(e, x),
        `B: el borrado sale primero (la foto estaba publicada) y DESPUÉS la capa 3 escribe la copia y la oculta: conserva su copia (${r3}; ${dice(e)})`);
    }

    // ── E y F ──
    console.log('E · Sin carrera: publicada, su copia de revisión sobra y sale');
    const x = await retenida();
    {
      const rp = await conTope(P1.FR.revisarRetenida(x.id), 20_000, 'publicar');
      const e = await estado(x);
      ok(rp === 'publicada' && e.fila.status === 'visible' && e.n === x.bytes && e.k === null, `publicada con su maestra en n/ y sin su copia de revisión (${dice(e)})`);
    }
    console.log('F · La capa 3 la oculta y se para antes de sacar la pública; mientras, la segunda opinión la aprueba y la vuelve a publicar');
    {
      const pF = pausa('borrar', x.N);
      await reportes(x.id);
      const oc = P2.FR.revisarReportes(x.id);
      await pF.llego;
      const e0 = await estado(x);
      ok(e0.fila.status === 'review' && e0.fila.rev_llave === x.K && e0.k === x.bytes, `oculta, con su copia privada, y la pública a punto de salir (${dice(e0)})`);
      const pub = P1.FR.revisarRetenida(x.id, RC2);
      await dormir(1200);
      pF.soltar();
      const [r3, rp] = await conTope(Promise.all([oc, pub]), 20_000, 'la capa 3 y la segunda opinión');
      const e = await estado(x);
      ok(r3 === 'oculta' && conCopia(e, x),
        `F: el borrado tardío de la pública no deja sin maestra a la foto que se volvió a publicar (${r3}, ${rp}; ${dice(e)})`);
    }

    // ── C ──
    console.log('C · La capa 3 tiene el candado (escribiendo la copia) y llega el borrado de la copia: no espera y no borra');
    {
      const y = await retenida();
      await conTope(P1.FR.revisarRetenida(y.id), 20_000, 'publicar');
      await MR.guardarObjeto(y.K, y.datos, 'image/jpeg');   // la copia que sobró (su borrado falló)
      const pC = pausa('guardar', y.K);
      await reportes(y.id);
      const oc = P2.FR.revisarReportes(y.id);
      await pC.llego;
      const t0 = Date.now();
      let r = 'sin sacarCopiaRevision (el código de antes)';
      if (P1.FC) r = await conTope(P1.FC.sacarCopiaRevision(y.id), 5000, 'sacarCopiaRevision');
      const ms = Date.now() - t0;
      pC.soltar();
      const r3 = await conTope(oc, 20_000, 'la capa 3');
      const e = await estado(y);
      ok(r === 'ocupada' && ms < 2000 && r3 === 'oculta' && conCopia(e, y) && e.fila.status === 'review',
        `C: el borrado no espera a la capa 3 ni le quita la copia («${r}» en ${ms} ms); la capa 3 termina y la foto queda oculta con su copia (${dice(e)})`);
    }

    // ── G ──
    console.log('G · La copia de revisión que sobra de una foto publicada (lo que saca el barrido de huérfanas)');
    if (!P1.FC) ok(false, 'G: sin sacarCopiaRevision (el código de antes): el barrido no puede sacar la copia de revisión que sobra');
    else {
      const a = await sobra();
      const ra = await P1.FC.sacarCopiaRevision(a.id), ea = await estado(a);
      ok(ra === 'sacada' && ea.k === null && ea.n === a.bytes && ea.fila.status === 'visible', `publicada con su maestra entera: la copia que sobra sale («${ra}»; ${dice(ea)})`);
      const b = await sobra();
      await MR.borrarObjeto(b.N);
      const rb = await P1.FC.sacarCopiaRevision(b.id), eb = await estado(b);
      await MR.guardarObjeto(b.N, Buffer.alloc(10, 1), 'image/jpeg');
      const rb2 = await P1.FC.sacarCopiaRevision(b.id), eb2 = await estado(b);
      ok(rb === 'sin_maestra' && eb.k === b.bytes && rb2 === 'sin_maestra' && eb2.k === b.bytes,
        `publicada SIN su maestra, o con una de otro tamaño: la copia de revisión es la única que queda y no se borra («${rb}», «${rb2}»)`);
      const c = await retenida();
      const rc = await P1.FC.sacarCopiaRevision(c.id), ec = await estado(c);
      ok(rc === 'en_uso' && ec.k === c.bytes, `retenida (su fila usa la copia): no se toca («${rc}»)`);
      const d = await sobra({ privada: true });
      const rd = await P1.FC.sacarCopiaRevision(d.id), ed = await estado(d);
      ok(rd === 'sacada' && ed.k === null && ed.n === d.bytes, `de destino privado, publicada (su maestra en privado/o/): la copia que sobra sale igual («${rd}»)`);
      const g = await sobra();
      const otra = Buffer.from(g.datos); otra[otra.length - 3] ^= 0x5a;   // el mismo tamaño, otro contenido (otro ETag)
      await MR.guardarObjeto(g.N, otra, 'image/jpeg');
      const rg = await P1.FC.sacarCopiaRevision(g.id), eg = await estado(g);
      ok(rg === 'sin_maestra' && eg.k === g.bytes && eg.n === g.bytes, `una maestra del MISMO tamaño con otro contenido (otro ETag) no reemplaza la copia: no se borra («${rg}»)`);
    }

    // ── I ──
    console.log('I · Una copia de la foto quitada sin rev_llave (la novedad que el negocio sacó) no deja servida la foto que la capa 3 oculta');
    {
      const x = await retenida();
      await conTope(P1.FR.revisarRetenida(x.id), 20_000, 'publicar');
      const y = crypto.randomUUID(); creadas.push(y);
      await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, removed_reason, removed_at) values ($1, 'post', '999999999', $2, 400, 300, $3::uuid, 'removed', 'autor', now())`, [y, x.url, U0]);
      await reportes(x.id);
      const r3 = await conTope(P2.FR.revisarReportes(x.id), 20_000, 'la capa 3');
      const e = await estado(x);
      ok(r3 === 'oculta' && e.fila.status === 'review' && e.n === null && e.k === x.bytes,
        `I: la capa 3 la oculta y su pública sale aunque la copia de la novedad (quitada, sin rev_llave) tenga la misma dirección; la copia privada se queda (${dice(e)})`);
      SEGUNDA = RECHAZAR;
      const rr = await conTope(P1.FR.revisarRetenida(x.id, RC2), 20_000, 'la segunda opinión');
      const e2 = await estado(x);
      ok(rr === 'rechazada' && e2.fila.status === 'removed' && e2.fila.rev_llave === x.K && e2.n === null,
        `y rechazada por la segunda opinión, sigue sin servirse (${rr}; ${dice(e2)})`);
      let vs = []; try { vs = (await MR.listarObjetos({ prefijo: `n/${x.id}` })).objetos.map((o) => o.clave); } catch { vs = ['(no se pudo listar)']; }
      ok(vs.length === 0, `ni la maestra ni ninguna variante pública quedan servidas (${vs.join(', ') || 'nada bajo n/'})`);
      SEGUNDA = PUBLICAR;

      // ── J ── (sobre la misma foto: x rechazada por la revisión, y quitada)
      console.log('J · Devolver a visible una foto quitada (devolverQuitada: su fila con su predicado, después prepararVuelta)');
      if (!P1.FC?.devolverQuitada) ok(false, 'J: sin devolverQuitada (el código de antes): una restauración no mira la maestra ni la revisión');
      else {
        const vuelta = (id, negocio = null) => P1.D.tx(async (c) => P1.FC.devolverQuitada(c, { id, negocio }));
        const estadoDe = async (id) => (await q1(`select status from media where id = $1`, [id])).status;
        const quitarOtraVez = (id) => q(`update media set status = 'removed', removed_reason = 'admin', removed_at = now() where id = $1`, [id]);
        await q(`update media set removed_reason = 'admin' where id = $1`, [y]);
        const v1 = await vuelta(y);
        ok(v1 === 'oculta' && (await estadoDe(y)) === 'removed' && (await MR.tamanoObjeto(x.N)) === null, `J: con otra fila de la foto rechazada por la revisión, la quitada no vuelve a servirla («${v1}»)`);

        // ── L ── (revisión de Fable de 377d59e, 1) x, rechazada, se purga con la cuenta de quien la subió: deja de nombrar su copia de revisión
        console.log('L · La foto rechazada se purga con la cuenta de quien la subió; su copia quitada por el equipo apela');
        await q(`update media set status = 'removed', url = 'borrada', rev_llave = null, purged_at = now() where id = $1`, [x.id]);
        const vL = await vuelta(y);
        ok(vL === 'rechazada' && (await estadoDe(y)) === 'removed' && (await MR.tamanoObjeto(x.N)) === null && (await MR.tamanoObjeto(x.K)) === x.bytes,
          `L: la copia quitada de una foto rechazada y purgada no repone el contenido rechazado desde la copia de revisión («${vL}»: lo último que se decidió de esa foto es rechazarla; ya no hay fila oculta que decidir en Medios marcados)`);
        const sL = await P1.FC.sacarCopiaRevision(x.id);
        ok(sL === 'sacada' && (await MR.tamanoObjeto(x.K)) === null, `L: la copia de revisión del contenido rechazado que ninguna fila nombra sale (lo que hacen la purga y el barrido: «${sL}»)`);

        const z = await sobra();   // publicada, con su copia de revisión que sobró
        const w = crypto.randomUUID(); creadas.push(w);
        await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, removed_reason, removed_at, var_widths, var_bytes, var_at) values ($1, 'post', '999999999', $2, 400, 300, $3::uuid, 'removed', 'admin', now(), '{320}', '{1000}', now())`, [w, z.url, U0]);
        const v2 = await vuelta(w), e2 = await estadoDe(w);
        await quitarOtraVez(w); await MR.borrarObjeto(z.N);
        const v3 = await vuelta(w), n3 = await MR.leerObjeto(z.N).catch(() => null), va = await q1(`select status, var_at, var_widths from media where id = $1`, [w]);
        ok(v2 === 'lista' && e2 === 'visible' && v3 === 'repuesta' && va.status === 'visible' && n3 && Buffer.compare(n3, z.datos) === 0 && va.var_at === null && (await MR.tamanoObjeto(`n/${z.id}.w320.webp`)) > 0,
          `J: con su maestra, «${v2}» (visible); sin ella pero con su copia de revisión, la maestra vuelve de la copia (la misma imagen) con sus tamaños, que el barrido de variantes anota («${v3}»)`);
        await quitarOtraVez(w); await MR.borrarObjeto(z.N); await MR.borrarObjeto(z.K);
        const v4 = await vuelta(w);
        ok(v4 === 'sin_maestra' && (await estadoDe(w)) === 'removed' && (await MR.tamanoObjeto(z.N)) === null, `J: sin maestra ni copia, no vuelve: «La foto ya no está en el almacén…» («${v4}»)`);
        const TV = P1.FC.textoVuelta, ES = (a) => a, EN = (a, b) => b;
        ok(!!TV && /^La foto ya no está en el almacén: pídele al negocio que la vuelva a subir\.$/.test(TV('sin_maestra', ES)) && /^The photo is no longer in storage/.test(TV('sin_maestra', EN)),
          'el porqué, en español y en inglés');

        // ── M ── (revisión de Fable de 377d59e, 2) el id de una foto que no se puede devolver así no escribe nada en el almacén
        console.log('M · Restaurar con el id de una foto que no quitó el equipo, o de otro negocio: no toca el almacén');
        const o = await sobra();
        await q(`update media set status = 'removed', removed_reason = 'owner' where id = $1`, [o.id]);
        await MR.borrarObjeto(o.N);
        const vO = await vuelta(o.id);
        ok(vO === 'no_esta' && (await estadoDe(o.id)) === 'removed' && (await MR.tamanoObjeto(o.N)) === null,
          `M: con el id de una foto que quitó su dueño, no se repone su archivo público ni cambia nada («${vO}»)`);
        const g = await sobra(), w2 = crypto.randomUUID(); creadas.push(w2);
        await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, removed_reason, removed_at) values ($1, 'business', 'sabor-dominicano', $2, 400, 300, $3::uuid, 'removed', 'admin', now())`, [w2, g.url, U0]);
        await q(`update media set status = 'removed', removed_reason = 'owner' where id = $1`, [g.id]);
        await MR.borrarObjeto(g.N);
        const vG = await vuelta(w2, 'otro-negocio-que-no-es');
        const nG = await MR.tamanoObjeto(g.N), eG = await estadoDe(w2);
        const vG2 = await vuelta(w2, 'sabor-dominicano');
        ok(vG === 'no_esta' && nG === null && eG === 'removed' && vG2 === 'repuesta' && (await estadoDe(w2)) === 'visible',
          `M: con el id de una quitada de otro negocio, «${vG}» y su archivo no se repone; desde su negocio, «${vG2}»`);

        // ── N ── (tercera revisión de Fable, de efc63cf, 1 y 2) lo decidido de otra foto con el mismo contenido (sha256), con la precedencia de memoriaDe
        console.log('N · Otra foto con el mismo contenido: una persona manda sobre los modelos; lo que rechazó una persona, o lo que la capa 3 tiene oculto ahora, no vuelve');
        const STAFF = await persona('Equipo'), U1 = await persona('OtraCuenta');
        const porPersona = (id, accion) => P1.D.tx((c) => P1.FR.decidirFotoPorPersona(c, id, STAFF, accion, 'revcopia9b'));
        const ultimo = (id) => q1(`select capa, decision from photo_reviews where media_id = $1 order by id desc limit 1`, [id]);
        // N1 · A, retenida, la aprueba una persona; el equipo la quita; otra cuenta sube el mismo contenido (C) y la capa 1 lo rechaza.
        const A = await retenida();
        const pA = await porPersona(A.id, 'lifted');
        await P1.FR.despuesDePersona(A.id);
        await quitarOtraVez(A.id);
        await MR.guardarObjeto(A.K, A.datos, 'image/jpeg');   // su copia de revisión, guardada por si se restaura
        DESNUDEZ = 0.99;
        let C1, rC1;
        try { C1 = await retenida({ datos: A.datos, de: U1 }); rC1 = await conTope(P1.FR.revisarRetenida(C1.id), 20_000, 'la capa 1'); } finally { DESNUDEZ = 0.01; }
        const uA = await ultimo(A.id), uC = await ultimo(C1.id);
        ok(pA && uA.capa === 'persona' && uA.decision === 'publicar' && rC1 === 'rechazada' && uC.capa === 'c1' && uC.decision === 'rechazar',
          `N1: A la aprobó una persona (${uA.capa} ${uA.decision}) y la capa 1 rechaza después el mismo contenido que sube otra cuenta (${rC1}: ${uC.capa} ${uC.decision})`);
        const sA = await P1.FC.sacarCopiaRevision(A.id);
        ok(sA === 'sin_publicar' && (await MR.tamanoObjeto(A.K)) === A.bytes,
          `N1: la copia de revisión de A, quitada por el equipo, se guarda por si se restaura: el rechazo de un modelo a otra foto no manda sobre lo que aprobó una persona («${sA}»)`);
        const vA = await vuelta(A.id);
        ok((vA === 'lista' || vA === 'repuesta') && (await estadoDe(A.id)) === 'visible' && (await MR.tamanoObjeto(A.N)) === A.bytes,
          `N1: restaurar A, aprobada por una persona, la devuelve aunque la capa 1 rechazó después el mismo contenido de otra cuenta («${vA}»)`);
        // N1 · La capa 3 oculta por reportes otra foto con ese contenido (E): mientras se revisa, A no vuelve; cuando la segunda opinión la publica, sí.
        await quitarOtraVez(A.id);
        const E = await retenida({ datos: A.datos, de: U1 });
        const rE = await conTope(P1.FR.revisarRetenida(E.id), 20_000, 'publicar');
        await reportes(E.id);
        const r3E = await conTope(P2.FR.revisarReportes(E.id), 20_000, 'la capa 3');
        const vA3 = await vuelta(A.id);
        ok(rE === 'publicada' && r3E === 'oculta' && vA3 === 'en_revision' && (await estadoDe(A.id)) === 'removed',
          `N1: mientras la capa 3 tiene oculta por reportes otra foto con el mismo contenido, A no vuelve aunque la aprobó una persona («${rE}», «${r3E}» → «${vA3}»)`);
        SEGUNDA = PUBLICAR;
        const r2E = await conTope(P1.FR.revisarRetenida(E.id, RC2), 20_000, 'la segunda opinión');
        const vA4 = await vuelta(A.id);
        ok(r2E === 'publicada' && (vA4 === 'lista' || vA4 === 'repuesta') && (await estadoDe(A.id)) === 'visible',
          `N1: cuando la segunda opinión revisa esa foto y la publica, A vuelve («${r2E}» → «${vA4}»)`);
        // N3 · (cuarta revisión de Fable, de 86d197b, 2) La capa 3 oculta X (la reportada) y su copia P; una persona levanta la apelación de la COPIA:
        // aVisible publica las dos, pero anota «publicar» con el id de P. El «ocultar» de X ya no tiene un veredicto después sobre X: se mira su fila.
        await quitarOtraVez(A.id);
        const X = await retenida({ datos: A.datos, de: U1 });
        const rX = await conTope(P1.FR.revisarRetenida(X.id), 20_000, 'publicar');
        const PC = crypto.randomUUID(); creadas.push(PC);
        await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256) values ($1, 'post', '999999999', $2, 400, 300, $3::uuid, 'visible', $4, $5)`,
          [PC, X.url, U1, X.bytes, sha(A.datos)]);
        await reportes(X.id);
        const r3X = await conTope(P2.FR.revisarReportes(X.id), 20_000, 'la capa 3');
        const eP = await q1(`select status, rev_capa from media where id = $1`, [PC]);
        const vA5 = await vuelta(A.id);
        const pP = await porPersona(PC, 'lifted');
        const eX = await q1(`select status from media where id = $1`, [X.id]), uX = await ultimo(X.id), uP = await ultimo(PC);
        const vA6 = await vuelta(A.id);
        ok(rX === 'publicada' && r3X === 'oculta' && eP.status === 'review' && eP.rev_capa === 'c3' && vA5 === 'en_revision',
          `N3: la capa 3 oculta la reportada (X) y su copia (P): mientras, A no vuelve («${vA5}»)`);
        ok(pP && eX.status === 'visible' && uX.capa === 'c3' && uX.decision === 'ocultar' && uP.capa === 'persona' && uP.decision === 'publicar' && (vA6 === 'lista' || vA6 === 'repuesta') && (await estadoDe(A.id)) === 'visible',
          `N3: una persona levanta la apelación de la COPIA y las dos vuelven (X ${eX.status}; su último veredicto sigue siendo ${uX.capa} ${uX.decision}, el «publicar» quedó en P): A vuelve, ya no queda bloqueada para siempre («${vA6}»)`);
        // N2 · Una persona rechaza el contenido de B (apelación que se mantiene). D, otra foto de un negocio con ese contenido, quitada por el equipo, no vuelve.
        const B = await retenida();
        const pB = await porPersona(B.id, 'upheld');
        const uB = await ultimo(B.id);
        const D = crypto.randomUUID(); creadas.push(D); llaves.add(`n/${D}.jpg`);
        await MR.guardarObjeto(`n/${D}.jpg`, B.datos, 'image/jpeg');
        await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, removed_reason, removed_at) values ($1, 'business', 'sabor-dominicano', $2, 400, 300, $3::uuid, 'removed', $4, $5, 'admin', now())`,
          [D, `/medios/n/${D}.jpg`, U1, B.datos.length, sha(B.datos)]);
        const vD = await vuelta(D, 'sabor-dominicano');
        ok(pB && uB.capa === 'persona' && uB.decision === 'rechazar' && vD === 'rechazada' && (await estadoDe(D)) === 'removed',
          `N2: el contenido que una PERSONA rechazó (en otra foto, ${uB.capa} ${uB.decision}) no vuelve por otra foto suya quitada por el equipo: «${vD}» (no «oculta»: esa foto no tiene caso en Medios marcados ni apelación)`);
        // (cuarta revisión, 3) Lo que una persona decidió de OTRA foto se puede levantar después (su apelación): la copia de revisión de D se guarda.
        llaves.add(`privado/rev/${D}.jpg`);
        await MR.guardarObjeto(`privado/rev/${D}.jpg`, B.datos, 'image/jpeg');
        const sD = await P1.FC.sacarCopiaRevision(D);
        ok(sD === 'sin_publicar' && (await MR.tamanoObjeto(`privado/rev/${D}.jpg`)) === B.datos.length,
          `N2: la copia de revisión de una foto cuyo contenido rechazó una persona en OTRA foto se guarda: solo lo decidido de la foto misma la saca («${sD}»)`);
        RECH = B;
        const TR = P1.FC.textoVuelta;
        ok(!!TR && TR('rechazada', ES) === 'Ese contenido fue rechazado u ocultado: pídele al negocio otra foto.' && TR('rechazada', EN) === 'That content was rejected or hidden: ask the business for another photo.',
          `N2: el porqué de «rechazada», en español y en inglés (${TR ? `«${TR('rechazada', ES)}» / «${TR('rechazada', EN)}»` : 'sin textoVuelta'})`);
        ok(!!TR && TR('en_revision', ES) === 'Esa foto está en revisión: inténtalo cuando se decida.' && TR('en_revision', EN) === 'That photo is under review: try again once it is decided.',
          `N3: el porqué de «en_revision», en español y en inglés (${TR ? `«${TR('en_revision', ES)}» / «${TR('en_revision', EN)}»` : 'sin textoVuelta'})`);

        // ── O ── (0261, LAUNCH 9b «Fotos: la lectura por contenido de `bloqueo` sin tope») bloqueo lee del contenido SOLO lo que usa (de una persona,
        // todo; de las capas 1, 2 y 3, sus rechazos y sus «ocultar») por photo_reviews_bloqueo_idx. Los bordes de ese predicado, cada uno con 300
        // «publicar» de la capa 1 (otras cuentas que suben lo mismo) DESPUÉS de lo que decide, y lo que no cuenta (la memoria, la capa 4, «retener»).
        console.log('O · Lo del contenido, solo lo que cuenta (0261): los «publicar» de los modelos, la memoria y «retener» no cambian lo que se decide');
        /** Un contenido con sus veredictos (en orden; ['c3oculta']: otra foto con ese contenido, oculta AHORA por la capa 3, con su «ocultar») y una foto
         *  de un negocio con ese contenido quitada por el equipo, con su maestra. Los veredictos van a otra foto de otra cuenta (no a la que se restaura). */
        const contenido = async (pasos) => {
          const datos = await jpg(crypto.randomInt(1, 1e9)), s = sha(datos), otra = crypto.randomUUID(); creadas.push(otra);
          await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, removed_reason, removed_at) values ($1, 'user', $2::text, $3, 400, 300, $2::uuid, 'removed', $4, $5, 'owner', now())`,
            [otra, U1, `/medios/n/${otra}.jpg`, datos.length, s]);
          for (const [capa, decision, n = 1] of pasos) {
            let en = otra;
            if (capa === 'c3oculta') {
              en = crypto.randomUUID(); creadas.push(en);
              await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_llave) values ($1, 'user', $2::text, $3, 400, 300, $2::uuid, 'review', $4, $5, now(), 'c3', 'reportes', $6)`,
                [en, U1, `/medios/n/${en}.jpg`, datos.length, s, `privado/rev/${en}.jpg`]);
            }
            await q(`insert into photo_reviews (media_id, sha256, uploader_id, capa, decision, staff_id) select $1::uuid, $2::text, $3::uuid, $4::text, $5::text, case when $4::text = 'persona' then $6::uuid end from generate_series(1, $7::int)`,
              [en, s, U1, capa === 'c3oculta' ? 'c3' : capa, capa === 'c3oculta' ? 'ocultar' : decision, STAFF, n]);
          }
          const D = crypto.randomUUID(); creadas.push(D); llaves.add(`n/${D}.jpg`);
          await MR.guardarObjeto(`n/${D}.jpg`, datos, 'image/jpeg');
          await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, removed_reason, removed_at) values ($1, 'business', 'sabor-dominicano', $2, 400, 300, $3::uuid, 'removed', $4, $5, 'admin', now())`,
            [D, `/medios/n/${D}.jpg`, U1, datos.length, s]);
          return { D, s };
        };
        const O = [
          ['O1: la capa 1 lo rechazó, una persona lo aprobó después y 300 subidas más lo publicaron: vuelve (lo de la persona manda; su «publicar» cuenta aunque sea viejo)',
            [['c1', 'rechazar'], ['persona', 'publicar'], ['c1', 'publicar', 300]], 'lista'],
          ['O2: una persona lo rechazó y después 300 «publicar» de la capa 1 y 100 de la memoria: no vuelve',
            [['persona', 'rechazar'], ['c1', 'publicar', 300], ['memoria', 'publicar', 100]], 'rechazada'],
          ['O3: sin persona, un rechazo de la capa 1 y 300 «publicar» después: no vuelve (un rechazo de un modelo vale aunque sea viejo)',
            [['c1', 'rechazar'], ['c1', 'publicar', 300]], 'rechazada'],
          ['O4: sin persona ni rechazo de la capa 1 o 2, solo 100 «rechazar» de la memoria, 100 «publicar» de la capa 4, 50 «retener» y 300 «publicar»: vuelve (eso no miró la foto)',
            [['memoria', 'rechazar', 100], ['c4', 'publicar', 100], ['c1', 'retener', 50], ['c2', 'retener', 50], ['c1', 'publicar', 300]], 'lista'],
          ['O5: una persona lo aprobó, otra foto con ese contenido está oculta AHORA por la capa 3 y después 300 «publicar»: no vuelve todavía',
            [['persona', 'publicar'], ['c3oculta'], ['c1', 'publicar', 300]], 'en_revision'],
        ];
        let o1 = null;
        for (const [que, pasos, espera] of O) {
          const x = await contenido(pasos); o1 ??= x;
          const v = await vuelta(x.D);
          ok(v === espera && (await estadoDe(x.D)) === (espera === 'lista' ? 'visible' : 'removed'), `${que} («${v}»)`);
        }
        // Y en la base servida, lo de verdad: la CTE de bloqueo lee las 2 filas que cuentan de O1 (no sus 302) por photo_reviews_bloqueo_idx, el índice
        // parcial de la 0261 (con su mismo predicado: si no, el plan no puede usarlo). Sin recorrer la tabla (enable_seqscan off: la de pruebas es chica).
        const SQLB = fs.readFileSync(path.join(ENT.RAIZ, COPIA), 'utf8').match(/\nconst bloqueo = async [\s\S]*?\n\};/)[0].match(/`([^`]*)`/)[1];
        const cx = await P1.D.db().connect();
        let cte = null;
        try {
          await cx.query('begin'); await cx.query('set local enable_seqscan = off');
          const pl = (await cx.query(`explain (analyze, format json) ${SQLB}`, [[o1.D], [o1.s], `/medios/n/${o1.D}.jpg`])).rows[0]['QUERY PLAN'][0].Plan;
          const busca = (n) => { if (n['Subplan Name'] === 'CTE v') cte = n; (n.Plans ?? []).forEach(busca); }; busca(pl);
        } finally { await cx.query('rollback').catch(() => undefined); cx.release(); }
        const idx = []; const junta = (n) => { if (n['Index Name']) idx.push(n['Index Name']); (n.Plans ?? []).forEach(junta); }; if (cte) junta(cte);
        ok(!!cte && cte['Actual Rows'] === 2 && idx.length === 1 && idx[0] === 'photo_reviews_bloqueo_idx',
          `O: la CTE de bloqueo lee solo lo que cuenta, por photo_reviews_bloqueo_idx (${cte ? `${cte['Actual Rows']} filas de 302 por ${idx.join(', ') || 'ningún índice'}` : 'sin la CTE en el plan'})`);
      }
    }

    // ── H ──
    console.log('H · moverAPrivada (F3) con la foto publicada entre su lectura y su transacción');
    {
      // Una de destino «privado» de antes de F3, retenida (rev_sin_c2, sin private, su dirección todavía en n/).
      const x = await retenida();
      await q(`update media set rev_sin_c2 = true, rev_capa = 'c1', rev_motivo = 'privada' where id = $1`, [x.id]);
      llaves.add(`privado/o/${x.id}.jpg`);
      const conPausa = { db: () => { const p = P1.D.db(); return { query: (...a) => p.query(...a), connect: async () => { await punto('conectar', x.id); return p.connect(); } }; }, tx: P1.D.tx };
      const Vm = cargar('apps/web/lib/fotos-variantes.ts', { './db': P1.D, './medios': W });
      const FPm = cargar('apps/web/lib/fotos-privadas.ts', { './db': conPausa, './medios': W, './fotos-variantes': Vm });
      const fila = await q1(`select id::text, url, status, w, var_widths from media where id = $1`, [x.id]);
      const pH = pausa('conectar', x.id);
      const mov = FPm.moverAPrivada(fila);
      await pH.llego;
      const rp = await conTope(P2.FR.revisarRetenida(x.id), 20_000, 'publicar');
      pH.soltar();
      const rm = await conTope(mov, 20_000, 'moverAPrivada');
      const f = await q1(`select status, url, private from media where id = $1`, [x.id]);
      const archivo = f.private ? await MR.tamanoObjeto(`privado/o/${x.id}.jpg`) : await MR.tamanoObjeto(x.N);
      ok(rp === 'publicada' && f.status === 'visible' && archivo === x.bytes,
        `H: la publicada mientras moverAPrivada esperaba conserva su archivo («${rm}»; fila ${f.status}, ${f.private ? 'privada' : 'pública'}, archivo ${archivo ?? 'NO ESTÁ'})`);
    }

    // ── K ──
    console.log('K · Negocios 360° › Restaurar foto (la acción de verdad, en el navegador)');
    {
      const { chromium } = require('playwright');
      const { entrarComo, equipo } = require('../lib/negocio-nuevo.cjs');
      const BIZ = 'sabor-dominicano', nota = `revcopia9b ${crypto.randomBytes(3).toString('hex')}`, datos = await jpg(crypto.randomInt(1, 1e9));
      const sinArchivo = crypto.randomUUID(), conArchivo = crypto.randomUUID(), rechazado = crypto.randomUUID();
      creadas.push(sinArchivo, conArchivo, rechazado); llaves.add(`n/${sinArchivo}.jpg`); llaves.add(`n/${conArchivo}.jpg`); llaves.add(`n/${rechazado}.jpg`);
      await MR.guardarObjeto(`n/${conArchivo}.jpg`, datos, 'image/jpeg');
      for (const [id, n] of [[sinArchivo, `${nota} A`], [conArchivo, `${nota} B`]])
        await q(`insert into media (id, owner_kind, owner_id, url, w, h, status, removed_reason, removed_note, removed_at, sort, bytes) values ($1, 'business', $2, $3, 400, 300, 'removed', 'admin', $4, now(), 99, $5)`,
          [id, BIZ, `/medios/n/${id}.jpg`, n, datos.length]);
      // N2 en el navegador: una foto del negocio con el contenido que una persona rechazó (en otra foto), con su archivo.
      if (RECH) {
        await MR.guardarObjeto(`n/${rechazado}.jpg`, RECH.datos, 'image/jpeg');
        await q(`insert into media (id, owner_kind, owner_id, url, w, h, status, removed_reason, removed_note, removed_at, sort, bytes, sha256) values ($1, 'business', $2, $3, 400, 300, 'removed', 'admin', $4, now(), 99, $5, $6)`,
          [rechazado, BIZ, `/medios/n/${rechazado}.jpg`, `${nota} C`, RECH.datos.length, sha(RECH.datos)]);
      }
      equipo('5705550188');
      const b = await chromium.launch();
      try {
        const p = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
        await entrarComo(p, '5705550188');
        const restaurar = async (n) => {
          await p.goto(ENT.B + `/admin/negocios/${BIZ}?tab=ficha`);
          const fila = p.locator('div, li').filter({ has: p.getByText(`Quitada: ${n}`, { exact: true }) }).filter({ has: p.getByRole('button', { name: 'Restaurar', exact: true }) }).last();
          await fila.getByRole('button', { name: 'Restaurar', exact: true }).click({ timeout: 15_000 });
          await p.getByRole('button', { name: 'No rompe las reglas del barrio', exact: true }).first().click({ timeout: 15_000 });
          await p.getByRole('button', { name: 'Confirmar', exact: true }).last().click({ timeout: 15_000 });
        };
        await restaurar(`${nota} A`);
        const dijo = await p.getByText('La foto ya no está en el almacén: pídele al negocio que la vuelva a subir.', { exact: true }).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
        const fa = await q1(`select status from media where id = $1`, [sinArchivo]);
        ok(dijo && fa.status === 'removed', `K: sin su archivo en el almacén, «Restaurar» no la devuelve y lo dice en pantalla (fila ${fa.status})`);
        if (!RECH) ok(false, 'K: sin el contenido rechazado por una persona (N2 no corrió)');
        else {
          await restaurar(`${nota} C`);
          const dijoC = await p.getByText('Ese contenido fue rechazado u ocultado: pídele al negocio otra foto.', { exact: true }).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
          const fc = await q1(`select status from media where id = $1`, [rechazado]);
          ok(dijoC && fc.status === 'removed', `K: con el contenido que una persona rechazó, «Restaurar» no la devuelve y lo dice en pantalla: «Ese contenido fue rechazado u ocultado…» (fila ${fc.status})`);
        }
        await restaurar(`${nota} B`);
        let fb = null; for (let i = 0; i < 40 && fb?.status !== 'visible'; i++) { fb = await q1(`select status from media where id = $1`, [conArchivo]); if (fb.status !== 'visible') await dormir(250); }
        ok(fb.status === 'visible' && (await MR.tamanoObjeto(`n/${conArchivo}.jpg`)) === datos.length, `K: con su archivo, vuelve a verse (fila ${fb.status})`);
      } finally { await b.close().catch(() => undefined); }
    }
  } catch (e) { ok(false, `excepción: ${e && e.stack || e}`); }
  finally {
    // Nada se borra: las filas de la prueba quedan purgadas y sus reportes cerrados; sus archivos (maestra, variantes, copia) salen del almacén.
    for (const [k] of pausas) pausas.delete(k);
    await q(`update photo_reports set status = 'kept', decided_at = now() where media_id = any ($1::uuid[]) and status = 'open'`, [creadas]).catch(() => undefined);
    await q(`update media set status = 'removed', removed_reason = coalesce(removed_reason, 'Borrada con la cuenta (30 días)'), url = case when private then 'privado/borrada' else 'borrada' end, rev_llave = null, purged_at = now() where id = any ($1::uuid[])`, [creadas]).catch(() => undefined);
    const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': P1.D, './medios': MR });
    for (const k of llaves) for (const v of [k, ...V.clavesVariantes(k, 400, null)]) await MR.borrarObjeto(v).catch(() => undefined);
    await P1.D.db().end().catch(() => undefined); await P2.D.db().end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} revcopia9b: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
