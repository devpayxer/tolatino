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
//       sin maestra, o de otro tamaño, no se borra la única que queda; una foto oculta la usa; una de destino privado publicada, igual que la pública.
// Uso: node pruebas/e2e/revcopia9b.cjs (DATABASE_URL y la llave de Garage de $PRUEBAS_SECRETOS, como las demás; no necesita el servidor).
// Guardián copiaRevisionBajoCandado; al revés: alrevesCopiaRevision.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar } = require('../lib/ts-servidor.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
if (!process.env.DATABASE_URL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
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
const FD = cargar('apps/web/lib/fotos-decision.ts');
const COPIA = 'apps/web/lib/fotos-revision-copia.ts', hayCopia = fs.existsSync(path.join(ENT.RAIZ, COPIA));
const proceso = () => {
  const D = cargar('apps/web/lib/db.ts');
  const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': D, './medios': W });
  const FP = cargar('apps/web/lib/fotos-privadas.ts', { './db': D, './medios': W, './fotos-variantes': V });
  const FC = hayCopia ? cargar(COPIA, { './db': D, './medios': W, './fotos-privadas': FP }) : null;
  const FR = cargar('apps/web/lib/fotos-revision.ts', {
    './avisos': { avisar: async () => true }, './db': D, './fotos-privadas': FP, './fotos-variantes': V, './fotos-decision': FD, './medios': W,
    './fotos-segunda-opinion': { segundaOpinion: async () => PUBLICAR }, './moderacion': { reglasMod: async () => REGLAS },
    './moderacion-img': { revisarImagen: async () => ({ desnudez: 0.01 }) }, ...(FC ? { './fotos-revision-copia': FC } : {}),
  });
  return { D, FR, FC };
};
const P1 = proceso();   // el que publica (el barrido, o una persona del equipo)
const P2 = proceso();   // el que la oculta por reportes (reportarFoto → revisarReportes)
const q = (s, v = []) => P1.D.db().query(s, v), q1 = async (s, v = []) => (await q(s, v)).rows[0];

const jpg = (semilla) => {
  const w = 400, h = 300, b = Buffer.alloc(w * h * 3); let x = semilla * 7919 + 13;
  for (let i = 0; i < b.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; b[i] = 60 + ((x >> 16) % 140); }
  return sharp(b, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 85 }).toBuffer();
};
const creadas = [], llaves = new Set();
let U0 = null, REP = [];
const persona = async (nombre) => (await q1(
  `insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test, created_at) values ($1, now(), $2, 'Revcopia', 'hzl', true, now() - interval '30 days') returning id::text`,
  [`+1${telefonoLibre('570555', null)}`, nombre])).id;
/** Una foto retenida por la revisión (capa 2, no segura): su maestra SOLO en la llave privada, como la deja guardarNoPublicada. */
const retenida = async (o = {}) => {
  const id = crypto.randomUUID(), datos = await jpg(crypto.randomInt(1, 1e9)), K = `privado/rev/${id}.jpg`, privada = !!o.privada;
  const url = privada ? `/api/medios/privada/${id}` : `/medios/n/${id}.jpg`, N = privada ? `privado/o/${id}.jpg` : `n/${id}.jpg`;
  await MR.guardarObjeto(K, datos, 'image/jpeg'); llaves.add(K); llaves.add(N);
  await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, bytes, sha256, rev_at, rev_capa, rev_motivo, rev_nota, rev_llave, rev_intentos, rev_siguiente, private, rev_sin_c2)
           values ($1, 'user', $2::text, $3, 400, 300, $2::uuid, 'review', $4, $5, now(), 'c2', 'no_segura', 'En revisión antes de publicarse.', $6, 0, now(), $7, $7)`,
    [id, U0, url, datos.length, crypto.createHash('sha256').update(datos).digest('hex'), K, privada]);
  creadas.push(id);
  return { id, K, N, url, datos, bytes: datos.length };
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
      const sobra = async (o = {}) => {
        const y = await retenida(o);
        await conTope(P1.FR.revisarRetenida(y.id), 20_000, 'publicar');
        await MR.guardarObjeto(y.K, y.datos, 'image/jpeg');
        return y;
      };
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
