// 9b (29 nov, 0250 · LAUNCH 9b «Purga 0248: la fila de una foto se da por hecha cuando su lista de llaves está completa, no comprobando el almacén») ·
// El barrido de huérfanas del almacén de fotos (lib/almacen-huerfanas.ts REAL, por pruebas/lib/ts-servidor.cjs):
//   1. lib/medios.ts › listarObjetos contra el Garage de la corrida (el almacén de verdad, sin servidor): ListObjectsV2 firmado con su consulta (SigV4),
//      página por página con continuation-token y desde una llave con start-after, en orden, con su tamaño y su fecha; un prefijo sin nada.
//   2. Las ramas, contra la base (TODO en una transacción que se deshace al final: corre dos veces seguidas) y un almacén de mentira con las fechas que
//      elige la prueba: viva (la fila de su nombre, una copia viva de una foto purgada, una privada, la de destino privado, la copia de revisión de una
//      retenida), purgada (la variante del ancho de una foto de una cuenta purgada —el caso (a) de la 0246—, la variante que guardarVariantes dejó en la
//      carrera —el caso (b)—, la copia de revisión de una purgada), su fila de media_deletions hecha sin fila de media, la que espera su purga (la saca
//      sacarAnotadas, no este barrido), la copia de revisión que sobra de una foto ya publicada (sale bajo el candado de la copia; sin su maestra
//      entera, no: es la única que queda; 30 nov), desconocida (sin fila, una fila viva que apunta a otro archivo, un nombre que no es de una foto: NO se borra),
//      demasiado nueva (aunque su foto esté purgada: nunca se toca), el cursor que sigue en la vuelta siguiente, un almacén que no deja sacar (queda
//      «por sacar» y la pasada siguiente la saca), el aviso a los Admins una vez por pasada (sin Admins, o con uno al que no le quedó, no se marca), el
//      cierre de la pasada (lo sin explicar que no volvió a ver ya no está; lo que tuvo su fila, explicado) y la siguiente pasada. Y Sistema › Salud
//      (huerfanasAdmin) lo cuenta.
//   3. De punta a punta contra el Garage de verdad: la variante de una foto purgada sale del almacén y la maestra de una viva se queda.
// Uso: node pruebas/e2e/huerf9b.cjs   (DATABASE_URL y la llave de Garage de $PRUEBAS_SECRETOS, como las demás; no necesita el servidor).
// Guardián almacenSinHuerfanas; al revés: alrevesHuerfanas.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.MEDIOS_S3_URL = process.env.MEDIOS_S3_URL || `http://127.0.0.1:${process.env.PRUEBAS_S3_PUERTO || 3900}`;

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const MR = cargar('apps/web/lib/medios.ts');
// Un uuid con un comienzo propio de la corrida (así sus llaves van juntas en el almacén y se listan solas por prefijo).
const RUN8 = crypto.randomBytes(4).toString('hex');
const uid = (pre = RUN8) => `${pre}${crypto.randomUUID().slice(8)}`;
const H = 3600_000;

(async () => {
  // ── 1 · ListObjectsV2 contra el Garage de la corrida ──
  console.log('1 · lib/medios.ts › listarObjetos contra el almacén de verdad (ListObjectsV2 firmado con su consulta)');
  const L1 = [uid(), uid(), uid()].sort(), PRE1 = `n/${RUN8}`;
  const llaves1 = [`n/${L1[0]}.jpg`, `n/${L1[0]}.w640.webp`, `n/${L1[1]}.jpg`, `n/${L1[2]}.jpg`];
  try {
    for (const [i, k] of llaves1.entries()) await MR.guardarObjeto(k, Buffer.alloc(10 + i, 1), k.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
    const a = await MR.listarObjetos({ prefijo: PRE1, max: 2 });
    const b = await MR.listarObjetos({ prefijo: PRE1, max: 2, token: a.siguiente });
    const c = await MR.listarObjetos({ prefijo: PRE1, despuesDe: a.objetos[1]?.clave, max: 1000 });
    const v = await MR.listarObjetos({ prefijo: `privado/zz-${RUN8}/`, max: 5 });
    const todas = [...a.objetos, ...b.objetos].map((x) => x.clave);
    ok(a.objetos.length === 2 && a.truncada && !!a.siguiente && b.objetos.length === 2 && !b.truncada && b.siguiente === null && JSON.stringify(todas) === JSON.stringify([...llaves1].sort()),
      `ListObjectsV2 por páginas con continuation-token: 2 + 2 llaves, en orden y sin repetir (el token lleva caracteres que la firma codifica: «${String(a.siguiente).slice(0, 12)}…»)`);
    ok(JSON.stringify(c.objetos.map((x) => x.clave)) === JSON.stringify(b.objetos.map((x) => x.clave)), 'desde una llave con start-after (el cursor que guarda el barrido) sigue igual que el token');
    const t = a.objetos[0];
    ok(t.bytes === 10 && t.fecha instanceof Date && Math.abs(Date.now() - t.fecha.getTime()) < 10 * 60_000, `cada llave con su tamaño (${t.bytes} bytes) y su fecha del almacén (LastModified: ${t.fecha.toISOString()})`);
    ok(v.objetos.length === 0 && !v.truncada, 'un prefijo sin nada: lista vacía, sin más páginas');
    const t10 = await MR.tamanoObjeto(llaves1[0]), tNo = await MR.tamanoObjeto(`n/${uid()}.jpg`);
    ok(t10 === 10 && tNo === null, `tamanoObjeto (HEAD): el tamaño de un archivo (${t10} bytes) y null si no está (${tNo})`);
    let malo = 'no lanzó';
    try { await MR.listarObjetos({ prefijo: 'N/Mal Prefijo' }); } catch (e) { malo = e.message; }
    ok(malo === 'prefijo inválido', `un prefijo que no es de nuestras llaves no se pide (${malo})`);
    // Una respuesta cortada (la conexión se cae a mitad) no es una página corta: sin su cierre o sin su IsTruncated, lanza (si no, el barrido daría el
    // prefijo por terminado y marcaría «ya no está» lo que no llegó a ver; revisión de Fable de 415550c).
    const fetchReal = globalThis.fetch, xmlL = (cuerpo) => `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>medios</Name><Prefix>n/</Prefix>${cuerpo}`;
    const conRespuesta = async (texto) => { globalThis.fetch = async () => new Response(texto, { status: 200 }); try { return await MR.listarObjetos({ prefijo: 'n/' }); } catch (e) { return e.message; } finally { globalThis.fetch = fetchReal; } };
    const cortada = await conRespuesta(xmlL('<IsTruncated>false</IsTruncated><Contents><Key>n/a.jpg</Key><LastModified>2026-11-29T10:00:00.000Z</LastModified><Size>3</Size></Contents><Cont'));
    const sinTrunc = await conRespuesta(xmlL('<Contents><Key>n/a.jpg</Key><LastModified>2026-11-29T10:00:00.000Z</LastModified><Size>3</Size></Contents></ListBucketResult>'));
    const entera = await conRespuesta(xmlL('<IsTruncated>false</IsTruncated><Contents><Key>n/a.jpg</Key><LastModified>2026-11-29T10:00:00.000Z</LastModified><Size>3</Size></Contents></ListBucketResult>\n'));
    ok(cortada === 'almacenamiento: la lista llegó cortada (sin su cierre)' && sinTrunc === cortada && entera?.objetos?.length === 1 && entera.truncada === false,
      `una lista cortada (sin </ListBucketResult> o sin IsTruncated) lanza «${cortada}» en vez de pasar por una página corta; la entera sí se lee`);
  } catch (e) { ok(false, `el almacén de la corrida no contestó a ListObjectsV2: ${e.message}`); }
  finally { for (const k of llaves1) await MR.borrarObjeto(k).catch(() => undefined); }

  const c = await db.connect();
  try {
    await c.query('begin');
    const q = (s, v = []) => c.query(s, v), q1 = async (s, v = []) => (await c.query(s, v)).rows[0];
    let sp = 0;
    // Las consultas del barrido se cuentan (por tandas: no una por archivo).
    // (Una detrás de otra, como haría el pool con varias conexiones: un solo cliente no acepta dos a la vez.)
    let fila = Promise.resolve();
    const cuenta = { n: 0 }, cli = { query: (...a) => { cuenta.n++; const r = fila.then(() => c.query(...a)); fila = r.catch(() => undefined); return r; } };
    const baseP = { db: () => cli, tx: async (fn) => { const s = `hz${++sp}`; await c.query(`savepoint ${s}`); try { const r = await fn(cli); await c.query(`release savepoint ${s}`); return r; } catch (e) { await c.query(`rollback to savepoint ${s}`); throw e; } } };
    // El almacén de mentira: llave → { bytes, fecha }, en orden; ListObjectsV2 como el de verdad (prefijo, start-after, token, max).
    const G = new Map(), ROTA = new Set(), borradas = [];
    const falso = { esCopiaAparte: MR.esCopiaAparte,
      mediosListos: () => true, guardarObjeto: async () => undefined, existeObjeto: async (k) => G.has(k), tamanoObjeto: async (k) => (G.has(k) ? G.get(k).bytes : null),
      // 30 nov · HEAD con su ETag (lib/fotos-revision-copia.ts compara tamaño y ETag): el de mentira sale del tamaño, salvo que la prueba ponga otro.
      infoObjeto: async (k) => (G.has(k) ? { bytes: G.get(k).bytes, etag: G.get(k).etag ?? `e${G.get(k).bytes}` } : null), leerObjeto: async () => { throw new Error('almacenamiento 404'); },
      borrarObjeto: async (k) => { if (ROTA.has(k)) throw new Error(`almacenamiento 503: <Error><Code>SlowDown</Code><Key>${k}</Key></Error>`); borradas.push(k); G.delete(k); },
      listarObjetos: async ({ prefijo, despuesDe, token, max = 1000 }) => {
        const desde = token ?? despuesDe ?? '';
        const L = [...G.keys()].filter((k) => k.startsWith(prefijo) && k > desde).sort();
        const pag = L.slice(0, max);
        return { objetos: pag.map((k) => ({ clave: k, bytes: G.get(k).bytes, fecha: G.get(k).fecha })), truncada: L.length > max, siguiente: L.length > max ? pag.at(-1) : null };
      },
    };
    const avisos = [], NO_QUEDA = new Set();
    const avisosF = { avisar: async (u, tpl, v, o) => { if (NO_QUEDA.has(u)) return false; if (!avisos.some((x) => x.u === u && x.o?.unaVez === o?.unaVez)) avisos.push({ u, tpl, v, o }); return true; } };
    const config = { valores: async (...ks) => Object.fromEntries(await Promise.all(ks.map(async (k) => [k, (await q1('select cfg_int($1) as v', [k])).v]))) };
    const mod = (medios, base = baseP) => {
      const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': base, './medios': medios });
      const FP = cargar('apps/web/lib/fotos-privadas.ts', { './db': base, './medios': medios, './fotos-variantes': V });
      // 30 nov · La copia de revisión sale por sacarCopiaRevision (bajo su candado), con la misma base y el mismo almacén.
      const FC = cargar('apps/web/lib/fotos-revision-copia.ts', { './derechos-retencion': { retenidoPor: async () => null, noVuelve: async () => null }, './db': base, './medios': medios, './fotos-privadas': FP, './fotos-variantes': V });
      return cargar('apps/web/lib/almacen-huerfanas.ts', { './config': config, './db': base, './fotos-privadas': FP, './medios': medios, './avisos': avisosF, './fotos-revision-copia': FC });
    };
    const AH = mod(falso);

    // La base: ninguna pasada abierta de antes (dentro de esta transacción) y una cuenta borrada con su corrida de purga.
    // Una pasada nueva empieza como mucho una vez por hora (PASADA_CADA_MIN): para empezar otra, la prueba cierra la abierta y corre dos horas atrás las
    // de la última hora (dentro de esta transacción: se deshace al final).
    // 29 nov (revisión de Fable de 9440fc1, f) · Dos veces salió 42/56 con «la vuelta 1 no abrió su pasada»: una pasada que otra conexión (el barrido
    // del servidor de cada minuto, o el de datos9d por curl) confirmó entre otraPasada() y la vuelta 1 la tapaba (PASADA_CADA_MIN). Así la tabla queda
    // tomada por esta transacción (nadie más abre ni cierra pasadas hasta su rollback; el barrido del servidor espera), y lo de la vuelta se lee por la
    // pasada que la vuelta devolvió, no por «la de id más alta».
    await q(`lock table media_orphan_passes in share row exclusive mode`);
    const otraPasada = async () => { await q(`update media_orphan_passes set finished_at = now() where finished_at is null`); await q(`update media_orphan_passes set started_at = started_at - interval '2 hours' where started_at > now() - interval '2 hours'`); };
    await otraPasada();
    const U = (await q1(`insert into users (phone, first_name, home_city_id, status, is_test) values (null, 'Cuenta borrada', 'hzl', 'deleted', true) returning id::text`)).id;
    const RUNP = (await q1(`insert into purge_runs (user_id, city_id, delete_at, started_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test)
                            values ($1, 'hzl', now() - interval '1 day', now(), 10, 20, 0, 0, 4, true, true) returning id::text`, [U])).id;
    const T0 = Date.now(), viejo = new Date(T0 - 2 * H), nuevo = new Date(T0 - 10 * 60_000);
    const pon = (k, fecha = viejo, bytes = 1000) => G.set(k, { bytes, fecha });
    const foto = async (id, url, o = {}) => q(`insert into media (id, owner_kind, owner_id, url, status, uploaded_by, private, rev_llave, purged_at, w, bytes)
      values ($1, 'user', $2::text, $3, $4, $2::uuid, $5, $6, case when $7 then now() end, $8, $9)`, [id, U, url, o.status ?? (o.purgada ? 'removed' : 'visible'), !!o.privada, o.rev ?? null, !!o.purgada, o.w ?? null, o.bytes ?? null]);
    const cola = async (o) => q(`insert into media_deletions (run_id, media_id, url, w, rev_llave, done_at, next_at) values ($1, $2, $3, $4, $5, case when $6 then now() end, now() + interval '1 day')`,
      [RUNP, o.media ?? null, o.url, o.w ?? null, o.rev ?? null, !!o.hecha]);
    // Las fotos y sus archivos (todas las llaves empiezan por RUN8 salvo las de otros prefijos; el almacén de mentira solo tiene estas).
    const X = {};
    for (const k of ['viva', 'orig', 'copia', 'a', 'b', 'q', 'p', 'm', 'o', 'r', 'rp', 'u1', 'u2', 'u3', 'otra', 'nueva', 'rota', 'oc', 'or', 'os', 'ob', 'oz', 'rv', 'rm', 'ry', 'rs', 'rr']) X[k] = uid();
    await foto(X.viva, `/medios/n/${X.viva}.jpg`); pon(`n/${X.viva}.jpg`); pon(`n/${X.viva}.w640.webp`);
    await foto(X.orig, 'borrada', { purgada: true }); await foto(X.copia, `/medios/n/${X.orig}.jpg`); pon(`n/${X.orig}.jpg`); pon(`n/${X.orig}.w320.webp`);
    // (a) La cuenta purgada con el código de la 0246: la fila hecha y la variante del ancho de la maestra (900) todavía en el almacén.
    await foto(X.a, 'borrada', { purgada: true }); await cola({ media: X.a, url: `/medios/n/${X.a}.jpg`, w: 900, hecha: true }); pon(`n/${X.a}.w900.webp`);
    // (b) La variante que guardarVariantes guardó en la carrera con la purga y no logró sacar (la fila purgada conserva su url, como la retención).
    await foto(X.b, `/medios/n/${X.b}.jpg`, { purgada: true }); pon(`n/${X.b}.w640.webp`);
    await cola({ url: `/medios/n/${X.q}.jpg`, hecha: true }); pon(`n/${X.q}.w1080.webp`);
    await foto(X.p, 'borrada', { purgada: true }); await cola({ media: X.p, url: `/medios/n/${X.p}.jpg`, hecha: false }); pon(`n/${X.p}.w320.webp`);
    await foto(X.m, `privado/m/${X.m}.jpg`, { privada: true }); pon(`privado/m/${X.m}.w640.webp`);
    await foto(X.o, `/api/medios/privada/${X.o}`, { privada: true }); pon(`privado/o/${X.o}.jpg`);
    await foto(X.r, `/medios/n/${X.r}.jpg`, { status: 'review', rev: `privado/rev/${X.r}.jpg` }); pon(`privado/rev/${X.r}.jpg`);
    await foto(X.rp, 'borrada', { purgada: true }); await cola({ media: X.rp, url: `/medios/n/${X.rp}.jpg`, rev: `privado/rev/${X.rp}.jpg`, hecha: true }); pon(`privado/rev/${X.rp}.jpg`);
    pon(`n/${X.u1}.jpg`); pon(`n/${X.u2}.w640.webp`); pon(`n/${X.u3}.jpg`);
    await foto(X.otra, `/api/medios/privada/${X.otra}`, { privada: true }); pon(`n/${X.otra}.w640.webp`);
    pon(`n/${RUN8}-no-es-una-foto.txt`);
    await foto(X.nueva, 'borrada', { purgada: true }); pon(`n/${X.nueva}.w640.webp`, nuevo);
    await foto(X.rota, 'borrada', { purgada: true }); pon(`n/${X.rota}.w640.webp`); ROTA.add(`n/${X.rota}.w640.webp`);
    // Retenidas u ocultas por la revisión automática (su maestra, solo en privado/rev/) cuyo archivo público no salió (quitarDeLoPublico va con .catch):
    // la maestra de una retenida; la variante de una rechazada (quitada) con una copia también oculta; y una sin su copia privada en el almacén.
    await foto(X.oc, `/medios/n/${X.oc}.jpg`, { status: 'review', rev: `privado/rev/${X.oc}.jpg` }); pon(`n/${X.oc}.jpg`); pon(`privado/rev/${X.oc}.jpg`);
    await foto(X.or, `/medios/n/${X.or}.jpg`, { status: 'removed', rev: `privado/rev/${X.or}.jpg`, bytes: 1000 }); await foto(uid(), `/medios/n/${X.or}.jpg`, { status: 'review', rev: `privado/rev/${X.or}.jpg`, bytes: 1000 });
    pon(`n/${X.or}.w640.webp`); pon(`privado/rev/${X.or}.jpg`);
    await foto(X.os, `/medios/n/${X.os}.jpg`, { status: 'review', rev: `privado/rev/${X.os}.jpg` }); pon(`n/${X.os}.jpg`);
    // Revisión de Fable de 6cb921f · La copia privada no basta con que exista: una de otro tamaño que la maestra pública, o de 0 bytes, no la reemplaza.
    await foto(X.ob, `/medios/n/${X.ob}.jpg`, { status: 'review', rev: `privado/rev/${X.ob}.jpg` }); pon(`n/${X.ob}.jpg`, viejo, 1000); pon(`privado/rev/${X.ob}.jpg`, viejo, 10);
    await foto(X.oz, `/medios/n/${X.oz}.jpg`, { status: 'review', rev: `privado/rev/${X.oz}.jpg` }); pon(`n/${X.oz}.jpg`, viejo, 1000); pon(`privado/rev/${X.oz}.jpg`, viejo, 0);
    // 30 nov · La copia de revisión que sobra de una foto YA publicada (visible, ninguna fila la nombra: su borrado al publicar falló): sale por
    // sacarCopiaRevision si su maestra pública mide lo que la copia; si no (aquí, 1000 contra 10), es la única entera que queda y no se borra.
    await foto(X.rv, `/medios/n/${X.rv}.jpg`); pon(`n/${X.rv}.jpg`, viejo, 1000); pon(`privado/rev/${X.rv}.jpg`, viejo, 1000);
    await foto(X.rm, `/medios/n/${X.rm}.jpg`); pon(`n/${X.rm}.jpg`, viejo, 1000); pon(`privado/rev/${X.rm}.jpg`, viejo, 10);
    // 30 nov (revisión de Fable de 8f52880, importante 1) · Oculta por la revisión, con una copia QUITADA sin rev_llave (la de una novedad que el negocio
    // sacó: 'autor', con la misma url): la copia quitada no la retiene; antes la daba por viva y la foto oculta seguía servida para siempre.
    await foto(X.ry, `/medios/n/${X.ry}.jpg`, { status: 'review', rev: `privado/rev/${X.ry}.jpg` }); await foto(uid(), `/medios/n/${X.ry}.jpg`, { status: 'removed' });
    pon(`n/${X.ry}.jpg`, viejo, 1000); pon(`privado/rev/${X.ry}.jpg`, viejo, 1000);
    // 30 nov (revisión de Fable de 377d59e, 1 y 4) · La copia de revisión de una foto que nadie ve ahora (quitada, sin rev_llave): se guarda por si se
    // restaura y no cuenta como sin explicar ni avisa; si lo último que se decidió de esa foto es rechazarla, es contenido rechazado que nadie devuelve: sale.
    await foto(X.rs, `/medios/n/${X.rs}.jpg`, { status: 'removed' }); pon(`privado/rev/${X.rs}.jpg`, viejo, 1000);
    await foto(X.rr, `/medios/n/${X.rr}.jpg`, { status: 'removed' }); pon(`privado/rev/${X.rr}.jpg`, viejo, 1000);
    await q(`insert into photo_reviews (media_id, capa, decision, motivo) values ($1, 'c2', 'rechazar', 'desnudez')`, [X.rr]);
    const total = G.size, enN = [...G.keys()].filter((k) => k.startsWith('n/')).sort();

    // ── 2 · Las ramas ──
    console.log('2 · Cada archivo por sus filas (por tandas contra índices), con su cursor, su margen y su aviso');
    let ultimaPasada = null;
    const pasada = async () => {
      if (!ultimaPasada) console.log('  ! la vuelta no devolvió su pasada; las pasadas que hay: ' + JSON.stringify((await q(`select id::text, started_at, finished_at, now() as ahora from media_orphan_passes order by media_orphan_passes.id desc limit 5`)).rows));
      return q1(`select id::text, prefix, after_key, finished_at is not null as fin, seen_n, live_n, recent_n, pending_n, removed_n, unexplained_n, failed_n, alert_at is not null as avisada, alert_n, run_seen_n
                   from media_orphan_passes where ($1::bigint is null or id = $1::bigint) order by media_orphan_passes.id desc limit 1`, [ultimaPasada]);
    };
    const anot = async (k) => q1(`select state, reason, last_error, removed_at is not null as fuera, first_pass_id::text as p1, last_pass_id::text as p2 from media_orphans where key = $1`, [k]);
    // Cada vuelta; la que encuentra el archivo que el almacén no deja sacar sale con error (después de guardar su cursor): se anota y se sigue.
    const errores = [];
    const vuelta = async (o) => { try { const r = await AH.barrerHuerfanas(o); if (r?.pasada) ultimaPasada = r.pasada; return r; } catch (e) { errores.push(e.message); return null; } };
    // Vuelta 1: tope 5 (las 5 primeras de n/, en orden) → el cursor queda en la quinta.
    await vuelta({ ahora: T0, tope: 5, margenMin: 60 });
    const p1 = await pasada();
    ok(p1.prefix === 'n/' && p1.after_key === enN[4] && p1.seen_n === 5 && !p1.fin && p1.run_seen_n === 5,
      `vuelta 1 con tope 5: revisa las 5 primeras llaves de n/ y el cursor queda en la quinta (${String(p1.after_key).slice(0, 14)}…; ${p1.seen_n} revisadas)`);
    // Vuelta 2: sigue desde ahí (nunca repite las 5 de antes).
    await vuelta({ ahora: T0, tope: 5, margenMin: 60 });
    const p2 = await pasada();
    ok(p2.id === p1.id && p2.after_key === enN[9] && p2.seen_n === 10 && p2.run_seen_n === 5, `el cursor sigue en la vuelta siguiente: 5 más desde la sexta, la misma pasada, ${p2.seen_n} revisadas en total`);
    // Vuelta 3: el resto (los prefijos privados también) y la pasada se cierra. Un archivo que el almacén no deja sacar: la vuelta termina y sale fallida.
    await vuelta({ ahora: T0, tope: 1000, margenMin: 60 });
    const p3 = (await q1(`select id::text, finished_at is not null as fin, seen_n, live_n, recent_n, pending_n, removed_n, unexplained_n, failed_n, alert_at is not null as avisada, alert_n from media_orphan_passes where id = $1`, [p1.id]));
    ok(p3.fin && p3.seen_n === total, `vuelta 3: recorre lo que queda de n/ y los prefijos privados (privado/o/, privado/m/, privado/rev/…) y la pasada se cierra (${p3.seen_n}/${total} archivos)`);
    // Lo que se queda.
    const siguen = (ks) => ks.every((k) => G.has(k));
    ok(siguen([`n/${X.viva}.jpg`, `n/${X.viva}.w640.webp`]), 'viva: la maestra y la variante de una foto viva se quedan');
    ok(siguen([`n/${X.orig}.jpg`, `n/${X.orig}.w320.webp`]), 'viva por su copia: la foto original está purgada pero una copia viva («Repetir evento») comparte su archivo: se queda');
    ok(siguen([`privado/m/${X.m}.w640.webp`, `privado/o/${X.o}.jpg`, `privado/rev/${X.r}.jpg`]), 'viva privada: la variante de una de Mensajes, la maestra de destino privado y la copia de revisión de una retenida se quedan');
    ok(siguen([`n/${X.p}.w320.webp`]) && !(await anot(`n/${X.p}.w320.webp`)), 'la que espera su purga (media_deletions sin hecha) no la toca este barrido ni la anota: la saca sacarAnotadas con sus intentos y su alerta');
    ok(siguen([`n/${X.nueva}.w640.webp`]) && !(await anot(`n/${X.nueva}.w640.webp`)), 'demasiado nueva (10 min, margen 60): no se toca aunque su foto esté purgada (puede estar a mitad de una subida)');
    // Lo que sale.
    const salio = async (k, motivo) => !G.has(k) && borradas.includes(k) && (await anot(k))?.state === 'sacada' && (await anot(k)).reason === motivo && (await anot(k)).fuera;
    ok(await salio(`n/${X.a}.w900.webp`, 'purgada'), 'caso (a): la variante del ancho de la maestra de una cuenta purgada (la fila de 0246 hecha) sale del almacén y queda anotada «sacada»');
    ok(await salio(`n/${X.b}.w640.webp`, 'purgada'), 'caso (b): la variante que guardarVariantes dejó en la carrera con la purga sale del almacén');
    ok(await salio(`n/${X.q}.w1080.webp`, 'cola_hecha'), 'su fila de media_deletions hecha (sin fila de media) la explica: sale, anotada por la cola');
    ok(await salio(`privado/rev/${X.rp}.jpg`, 'purgada'), 'la copia de revisión de una foto purgada sale');
    // Lo desconocido: nunca se borra.
    const sinEx = async (k, motivo) => G.has(k) && !borradas.includes(k) && (await anot(k))?.state === 'sin_explicar' && (await anot(k)).reason === motivo;
    ok(await sinEx(`n/${X.u1}.jpg`, 'sin_fila') && await sinEx(`n/${X.u2}.w640.webp`, 'sin_fila'), 'desconocida (ninguna fila con su nombre): NO se borra; se anota «sin explicar»');
    ok(await sinEx(`n/${X.otra}.w640.webp`, 'otra_llave'), 'desconocida (su fila vive pero apunta a otro archivo: se movió a privado/o/): NO se borra');
    ok(await sinEx(`n/${RUN8}-no-es-una-foto.txt`, 'no_es_foto'), 'un nombre que no es el de una foto bajo n/: NO se borra');
    // Lo público de una foto retenida u oculta: sale (su copia privada se queda); sin copia privada, no se borra la única que queda.
    ok(await salio(`n/${X.oc}.jpg`, 'oculta') && G.has(`privado/rev/${X.oc}.jpg`),
      'la maestra pública de una foto retenida por la revisión (su borrado al ocultarla falló) sale del almacén: ya no es descargable; su copia privada se queda');
    ok(await salio(`n/${X.or}.w640.webp`, 'oculta') && G.has(`privado/rev/${X.or}.jpg`), 'la variante pública de una rechazada (y de su copia, también oculta) sale; su copia privada se queda');
    ok(await sinEx(`n/${X.os}.jpg`, 'oculta_sin_copia'), 'una oculta cuya copia privada NO está en el almacén: su archivo público no se borra (sería la única) y queda «sin explicar» con aviso');
    ok(await sinEx(`n/${X.ob}.jpg`, 'oculta_sin_copia') && await sinEx(`n/${X.oz}.jpg`, 'oculta_sin_copia'),
      'una oculta cuya copia privada no mide lo que su maestra pública (10 bytes contra 1000) o mide 0 bytes: su archivo público no se borra y queda «sin explicar» con aviso');
    ok(await salio(`privado/rev/${X.rv}.jpg`, 'revision_sobra') && G.has(`n/${X.rv}.jpg`),
      'la copia de revisión que sobra de una foto ya publicada (su borrado al publicar falló) sale del almacén, bajo el candado de la copia; su maestra pública se queda');
    ok(await sinEx(`privado/rev/${X.rm}.jpg`, 'revision_sin_maestra') && G.has(`n/${X.rm}.jpg`),
      'la de una foto publicada cuya maestra no mide lo que la copia: es la única entera que queda, no se borra y queda «sin explicar» con aviso');
    ok(G.has(`privado/rev/${X.rs}.jpg`) && (await anot(`privado/rev/${X.rs}.jpg`))?.state === 'sin_explicar' && (await anot(`privado/rev/${X.rs}.jpg`)).reason === 'revision_sin_publicar',
      'la copia de revisión de una foto que nadie ve ahora (quitada) se guarda por si se restaura: anotada con su motivo, sin contar como sin explicar ni avisar');
    ok(await salio(`privado/rev/${X.rr}.jpg`, 'revision_sobra'), 'la de una foto quitada cuyo último veredicto es rechazarla sale: contenido rechazado que nadie puede devolver');
    ok(await salio(`n/${X.ry}.jpg`, 'oculta') && G.has(`privado/rev/${X.ry}.jpg`),
      'la pública de una foto oculta por la revisión sale aunque otra fila suya esté quitada sin rev_llave (la copia que el negocio sacó de una novedad no la deja servida); su copia privada se queda');
    // sacarOculta, la que borra: si al tomar el candado alguna fila ya no está oculta (se aprobó mientras tanto), no saca nada.
    pon(`n/${X.oc}.jpg`);
    await q(`update media set status = 'visible', rev_llave = null where id = $1`, [X.oc]);
    const cambio = await AH.sacarOculta(`n/${X.oc}.jpg`, AH.deLaFoto(`n/${X.oc}.jpg`), 1000);
    ok(cambio === 'cambio' && G.has(`n/${X.oc}.jpg`), `sacarOculta vuelve a mirar sus filas bajo candado: la que se aprobó mientras tanto no pierde su archivo («${cambio}»)`);
    G.delete(`n/${X.oc}.jpg`);
    await q(`update media set status = 'review', rev_llave = $2 where id = $1`, [X.oc, `privado/rev/${X.oc}.jpg`]);
    // El almacén que no deja sacar.
    const ro = await anot(`n/${X.rota}.w640.webp`);
    ok(G.has(`n/${X.rota}.w640.webp`) && ro?.state === 'por_sacar' && ro.last_error === 'almacenamiento 503: se reintenta al volver a verlo' && !/SlowDown|Key/.test(ro.last_error),
      `un almacén que no deja sacar: queda «por sacar» con solo el código del error («${ro?.last_error}», nunca el texto del almacén) y la vuelta sale fallida`);
    ok(p3.failed_n === 1 && errores.length === 1 && new RegExp(`^almacenHuerfanas: 1 de \\d+ fallaron \\(n/${X.rota}\\.w640\\.webp\\)$`).test(errores[0]),
      `la vuelta lo cuenta como fallido y sale con error después de guardar su cursor (la tarea del barrido, en Sistema › Salud: «${String(errores[0]).slice(0, 70)}…»)`);
    ok(p3.removed_n === 9 && p3.unexplained_n === 9 && p3.recent_n === 1 && p3.pending_n === 1 && p3.live_n === 14,
      `las cifras de la pasada: ${p3.removed_n} sacados, ${p3.unexplained_n} sin explicar, ${p3.recent_n} nueva, ${p3.pending_n} en su purga, ${p3.live_n} vivas`);

    // El aviso: una vez por pasada, solo si quedó a todos los Admins.
    const ADM = (await q(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id`)).rows.map((x) => x.id);
    // (Sale en la primera vuelta que encontró algo sin explicar, con lo que llevaba; lo que la pasada suma después no avisa otra vez.)
    const n1 = Number(/^(\d+) archivos?$/.exec(avisos[0]?.v.archivos.es ?? '')?.[1]);
    ok(ADM.length >= 1 && avisos.length === ADM.length && avisos.every((x) => x.tpl === 'almacen_sin_explicar' && x.v.archivos.es === avisos[0].v.archivos.es && /^\d+ files?$/.test(x.v.archivos.en)
      && x.o.href === '/admin/sistema/salud' && x.o.unaVez === `almacen_sin_explicar:${p1.id}`) && p3.avisada && p3.alert_n === n1 && n1 >= 1 && n1 <= 9 && !JSON.stringify(avisos).includes(X.u1),
      `el aviso a los Admins sale UNA vez por pasada aunque lo sin explicar aparezca en varias vueltas (${avisos.length} aviso(s) para ${ADM.length} Admin(s), «${avisos[0]?.v.archivos.es}», con el enlace a Sistema › Salud, sin ninguna llave) y la pasada queda avisada`);
    const antesAv = avisos.length;
    await AH.avisarSinExplicar();
    ok(avisos.length === antesAv, 'avisado: la vuelta siguiente no lo repite');
    // Sin Admins activos, o con uno al que no le quedó: no se marca (lanza y se reintenta).
    {
      await q('savepoint sinadmin');
      await q(`update media_orphan_passes set alert_at = null, alert_n = null where id = $1`, [p1.id]);
      await q(`update staff_members set status = 'removed' where role = 'admin' and status = 'active'`);
      let m1 = 'no lanzó'; try { await AH.avisarSinExplicar(); } catch (e) { m1 = e.message; }
      const a1 = (await q1(`select alert_at is not null as av from media_orphan_passes where id = $1`, [p1.id])).av;
      await q('rollback to savepoint sinadmin');
      ok(/no hay ningún Admin activo/.test(m1) && !a1, `sin ningún Admin activo, la pasada no se marca como avisada y la vuelta sale fallida («${m1.slice(0, 60)}…»)`);
      await q('savepoint unono');
      await q(`update media_orphan_passes set alert_at = null, alert_n = null where id = $1`, [p1.id]);
      avisos.length = 0; NO_QUEDA.add(ADM[0]);
      let m2 = 'no lanzó'; try { await AH.avisarSinExplicar(); } catch (e) { m2 = e.message; }
      const a2 = (await q1(`select alert_at is not null as av from media_orphan_passes where id = $1`, [p1.id])).av;
      NO_QUEDA.clear();
      await q('rollback to savepoint unono');
      ok(/avisos al equipo no quedaron/.test(m2) && !a2, `un Admin cuyo aviso no quedó: la pasada no se marca (se reintenta; unaVez no repite a quien ya lo tiene) («${m2.slice(0, 60)}…»)`);
    }

    // Sistema › Salud (huerfanasAdmin): lo que sacó, lo sin explicar y la última vuelta.
    const S = await AH.huerfanasAdmin();
    ok(S.sacados >= 9 && S.sinExplicar >= 9 && S.guardadas >= 1 && S.porSacar >= 1 && S.pasadaCompleta?.sacados === 9 && S.ultima?.pasada === p1.id && S.ultimas.some((x) => x.key === `n/${X.u1}.jpg` && x.reason === 'sin_fila'),
      `Sistema › Salud (huerfanasAdmin): ${S.sacados} sacados, ${S.sinExplicar} sin explicar, ${S.porSacar} por sacar, la última pasada completa y las últimas sin explicar con su llave`);

    // La pasada siguiente no empieza antes de una hora (PASADA_CADA_MIN): con un almacén chico una pasada cabe en una vuelta y, sin esto, habría una por
    // minuto. Esa vuelta no recorre nada (y Salud dice cuándo empieza la siguiente).
    const espera = await vuelta({ ahora: T0, tope: 1000, margenMin: 60 });
    const S2 = await AH.huerfanasAdmin();
    ok(espera && espera.pasada === null && espera.vistos === 0 && (await q1(`select id::text from media_orphan_passes order by media_orphan_passes.id desc limit 1`)).id === p1.id && !!S2.proxima && new Date(S2.proxima).getTime() > Date.now(),
      `la pasada siguiente no empieza antes de una hora: esa vuelta no recorre nada y Sistema › Salud dice cuándo empieza (${S2.proxima})`);
    await q(`update media_orphan_passes set started_at = started_at - interval '2 hours' where id = $1`, [p1.id]);

    // ── La pasada siguiente: lo que cambió ──
    G.delete(`n/${X.u2}.w640.webp`);                                     // ya no está en el almacén
    await foto(X.u3, `/medios/n/${X.u3}.jpg`);                            // tuvo su fila viva
    ROTA.clear();                                                         // el almacén ya deja
    const u4 = uid(); pon(`n/${u4}.jpg`);                                 // otra desconocida, nueva en esta pasada
    pon(`n/${X.nueva}.w640.webp`, viejo);                                 // la que era nueva ya pasó su margen
    const avAntes = avisos.length;
    const v4 = (await vuelta({ ahora: T0, tope: 1000, margenMin: 60 })) ?? {};
    const p4 = await pasada();
    ok(v4.termino && errores.length === 1 && p4.id !== p1.id && p4.fin, `la vuelta siguiente empieza otra pasada (${p4.id}) y, con tope de sobra, la recorre entera`);
    ok((await anot(`n/${X.u1}.jpg`))?.state === 'sin_explicar' && (await anot(`n/${X.u1}.jpg`)).p1 === p1.id && (await anot(`n/${X.u1}.jpg`)).p2 === p4.id && G.has(`n/${X.u1}.jpg`),
      'la que sigue sin explicar sigue anotada (vista otra vez en esta pasada) y sigue en el almacén');
    ok((await anot(`n/${X.u3}.jpg`))?.state === 'explicada' && G.has(`n/${X.u3}.jpg`), 'la que tuvo su fila viva queda «explicada» y no se toca');
    ok(await salio(`n/${X.rota}.w640.webp`, 'purgada'), 'la que el almacén no dejó sacar sale en la pasada siguiente («por sacar» → «sacada»)');
    ok(await salio(`n/${X.nueva}.w640.webp`, 'purgada'), 'la que era demasiado nueva, ya pasado su margen y con su foto purgada, sale');
    ok((await anot(`n/${X.u2}.w640.webp`))?.state === 'ya_no_esta', 'lo sin explicar que la pasada entera no volvió a ver ya no está en el almacén («ya_no_esta»)');
    ok(p4.unexplained_n === 1 && avisos.length === avAntes + ADM.length && avisos.slice(avAntes).every((x) => x.o.unaVez === `almacen_sin_explicar:${p4.id}` && x.v.archivos.es === '1 archivo'),
      `en la pasada siguiente solo cuenta (y avisa una vez) lo NUEVO sin explicar: «${avisos.at(-1)?.v.archivos.es}»; las que ya estaban no vuelven a avisar`);
    ok(siguen([`n/${X.viva}.jpg`, `n/${X.orig}.w320.webp`, `privado/rev/${X.r}.jpg`, `n/${X.p}.w320.webp`]), 'y lo vivo y lo que espera su purga siguen en su sitio');

    // Por tandas contra índices: 200 archivos vivos más en una vuelta cuestan las mismas consultas que uno (nunca una por archivo).
    {
      const ids = Array.from({ length: 200 }, () => uid());
      await q(`insert into media (id, owner_kind, owner_id, url, status, uploaded_by, private) select x, 'user', $2::text, 'privado/a/' || x::text || '.jpg', 'visible', $2::uuid, true from unnest ($1::uuid[]) as x`, [ids, U]);
      for (const id of ids) pon(`privado/a/${id}.jpg`);
      const una = uid(); await foto(una, `privado/e/${una}.jpg`, { privada: true }); pon(`privado/e/${una}.jpg`);
      const consultas = async (pre) => { await otraPasada(); cuenta.n = 0; const r = await AH.barrerHuerfanas({ prefijos: [pre], ahora: T0, tope: 1000, margenMin: 60 }); return { r, n: cuenta.n }; };
      const [c200, c1] = [await consultas('privado/a/'), await consultas('privado/e/')];
      ok(c200.r.vistos === 200 && c200.r.vivos === 200 && c1.r.vivos === 1 && c200.n === c1.n,
        `por tandas contra índices: una vuelta con 200 archivos vivos hace las mismas consultas a la base que con uno (${c200.n} y ${c1.n}: nunca una por archivo)`);
      for (const id of ids) G.delete(`privado/a/${id}.jpg`);
    }

    // Configuración › Retención: el tope y el margen salen de Configuración (sin pasarlos) y con sus límites.
    const k = (await q(`select key, min, max, def, section from config_keys where key in ('huerfanas_tope_vuelta', 'huerfanas_margen_min') order by key`)).rows;
    ok(k.length === 2 && k.every((x) => x.section === 'retencion') && Number(k.find((x) => x.key === 'huerfanas_margen_min').min) >= 60,
      'Configuración › Retención: huerfanas_tope_vuelta y huerfanas_margen_min con sus límites (el margen, una hora como mínimo)');
    await otraPasada();
    const v5 = await AH.barrerHuerfanas({ ahora: T0 + 100 * H });
    ok(v5.vistos > 0 && v5.vistos <= Number((await q1(`select cfg_int('huerfanas_tope_vuelta') as v`)).v), `sin pasarlos, el tope sale de Configuración (revisó ${v5.vistos})`);

    // ── 2b · La purga de una cuenta no saca un archivo que otra fila viva usa (revisión de Fable de 415550c, punto 5) ──
    // Una novedad del negocio con una foto de SU galería copia la fila (lib/novedades.ts: otra fila de media, owner_kind 'post', con la MISMA url y
    // uploaded_by de quien la publicó). Al purgar a esa persona, fotosDe toma la copia (el mapa vacía las fotos 'post' que subió) y sacarAnotadas
    // borraba el archivo: la foto de la galería del negocio (otra fila, viva, de otra cuenta) quedaba rota. purgar.ts real, almacén de mentira.
    console.log('2b · La purga de una cuenta no saca del almacén un archivo que otra fila viva usa (la galería del negocio copiada en una novedad)');
    {
      await q('savepoint compartida');
      const fsx = require('fs'), path = require('path');
      const MAPA_JSON = JSON.parse(fsx.readFileSync(path.join(ENT.RAIZ, 'packages/db/mapa-de-datos.json'), 'utf8'));
      const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': baseP, '../../../../packages/db/mapa-de-datos.json': MAPA_JSON });
      const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': baseP, './medios': falso });
      const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': baseP, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: `select x.id from dm_messages x where x.sender_user_id = $1::uuid` },
        '../medios': falso, '../fotos-variantes': V, '../fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': baseP, './medios': falso, './fotos-variantes': V }) });
      const tel = `+1${require('../lib/telefono-libre.cjs').telefonoLibre('570555', null)}`;
      const P = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test, delete_at, delete_reason) values ($1, now(), 'Purga', $2, 'hzl', true, now() - interval '1 minute', 'priv') returning id::text`, [tel, `h9b ${RUN8}`])).id;
      const GAL = uid(), COPIA = uid(), SUYA = uid(), gal = `n/${GAL}.jpg`, suya = `n/${SUYA}.jpg`;
      await q(`insert into media (id, owner_kind, owner_id, url, status, w) values ($1, 'business', 'sabor-dominicano', $2, 'visible', 900)`, [GAL, `/medios/${gal}`]);
      await q(`insert into media (id, owner_kind, owner_id, url, status, uploaded_by, w) values ($1, 'post', '999999999', $2, 'visible', $3::uuid, 900)`, [COPIA, `/medios/${gal}`, P]);
      await q(`insert into media (id, owner_kind, owner_id, url, status, uploaded_by, w) values ($1, 'user', $2::text, $3, 'visible', $2::uuid, 900)`, [SUYA, P, `/medios/${suya}`]);
      const vari = (k) => V.clavesVariantes(k, 900, null);
      for (const k of [gal, ...vari(gal), suya, ...vari(suya)]) pon(k);
      const antes = borradas.length;
      const r = await PG.purgarCuenta(P);
      const fuera = borradas.slice(antes);
      const galViva = (await q1(`select status, purged_at is null as viva, url from media where id = $1`, [GAL]));
      ok(r.ok && galViva.viva && galViva.url === `/medios/${gal}` && G.has(gal) && vari(gal).every((k) => G.has(k)) && !fuera.some((k) => k.startsWith(`n/${GAL}`)),
        `la purga de quien publicó la novedad NO saca del almacén la foto de la galería del negocio que la novedad copió: la fila del negocio vive y su archivo y sus variantes siguen (salieron: ${fuera.join(', ') || 'nada'})`);
      const dq = (await q(`select media_id::text as m, done_at is not null as hecha, shared_at is not null as compartida from media_deletions where media_id = any ($1::uuid[]) order by id`, [[COPIA, SUYA]])).rows;
      const dC = dq.find((x) => x.m === COPIA), dS = dq.find((x) => x.m === SUYA);
      ok(dC?.hecha === true && dC.compartida === true && (await q1(`select url from media where id = $1`, [COPIA])).url === 'borrada',
        'la copia de la persona se vacía igual («borrada») y su fila de media_deletions queda hecha con «otra foto viva usa el archivo» (shared_at): no se reintenta');
      ok(dS?.hecha === true && dS.compartida === false && !G.has(suya) && vari(suya).every((k) => !G.has(k)), 'la foto propia de la persona (que nadie más usa) sí sale del almacén con sus variantes');
      const pd = await PG.purgaDe(P);
      ok(pd?.fotos === 2 && pd.fotosEsperan === 0 && pd.fotosCompartidas === 1,
        `Privacidad lo cuenta aparte: de ${pd?.fotos} fotos de la purga, ${pd?.fotosCompartidas} se quedó porque otra foto viva usa su archivo (no cuenta como «fuera del almacén»)`);
      // Y el barrido de huérfanas, después, tampoco la toca: su foto (la del negocio) vive.
      const dec = AH.decidir({ clave: gal, fecha: viejo }, T0, H, [{ id: GAL, url: `/medios/${gal}`, purgada: false, rev_llave: null, status: 'visible' }, { id: COPIA, url: 'borrada', purgada: true, rev_llave: null, status: 'removed' }],
        [{ media_id: COPIA, url: `/medios/${gal}`, rev_llave: null, hecha: true }]);
      ok(dec.d === 'viva', `y el barrido de huérfanas la deja: la fila del negocio vive aunque la de la copia esté purgada y su media_deletions hecha (${dec.d})`);
      for (const k of [gal, ...vari(gal)]) G.delete(k);
      await q('rollback to savepoint compartida');
    }

    // ── 2c · sacarOculta no espera una fila que otra conexión tiene tomada (revisión de Fable de 6cb921f) ──
    // aVisible toma la COPIA (filaRev for update) y su update alcanza a la original; sacarOculta tomaba la original y esperaba la copia: interbloqueo.
    // Con «skip locked», una fila tomada por otro es «cambio» al momento (se mira en la pasada siguiente). Filas de verdad, en otra conexión, porque una
    // misma transacción no se bloquea a sí misma; al final quedan purgadas (nada se borra).
    console.log('2c · sacarOculta con una fila tomada por otra conexión: «cambio», sin esperar y sin error');
    {
      const c2 = await db.connect(), c3 = await db.connect(), ido = uid(), idc = uid(), urlo = `/medios/n/${ido}.jpg`, rev = `privado/rev/${ido}.jpg`;
      const b3 = { db: () => c3, tx: async (fn) => { await c3.query('begin'); try { await c3.query("set local lock_timeout = '3s'"); const r = await fn(c3); await c3.query('commit'); return r; } catch (e) { await c3.query('rollback').catch(() => undefined); throw e; } } };
      const AH3 = mod(falso, b3);
      try {
        await c2.query(`insert into media (id, owner_kind, owner_id, url, status, rev_llave, bytes) values ($1, 'user', 'huerf9b', $2, 'review', $3, 1000), ($4, 'user', 'huerf9b', $2, 'review', $3, 1000)`, [ido, urlo, rev, idc]);
        pon(`n/${ido}.jpg`, viejo, 1000); pon(rev, viejo, 1000);
        await c2.query('begin'); await c2.query(`select 1 from media where id = $1 for update`, [idc]); // «aVisible» tiene la copia
        const t0 = Date.now(); let r = null, err = null;
        try { r = await AH3.sacarOculta(`n/${ido}.jpg`, AH3.deLaFoto(`n/${ido}.jpg`), 1000); } catch (e) { err = e.message; }
        const ms = Date.now() - t0;
        await c2.query('rollback');
        ok(r === 'cambio' && !err && ms < 2000 && G.has(`n/${ido}.jpg`), `con la copia tomada por otra conexión: «${r ?? err}» en ${ms} ms, sin esperar ni error, y el archivo público no se toca (se mira en la pasada siguiente)`);
        const r2 = await AH3.sacarOculta(`n/${ido}.jpg`, AH3.deLaFoto(`n/${ido}.jpg`), 1000);
        ok(r2 === 'sacada' && !G.has(`n/${ido}.jpg`) && G.has(rev), `suelta la fila, la vuelta siguiente sí la saca («${r2}») y la copia privada se queda`);
      } finally {
        await c2.query('rollback').catch(() => undefined);
        await c3.query(`update media set status = 'removed', url = 'borrada', rev_llave = null, purged_at = now() where id = any ($1::uuid[])`, [[ido, idc]]).catch(() => undefined);
        G.delete(rev); c2.release(); c3.release();
      }
    }

    // ── 3 · De punta a punta contra el Garage de verdad ──
    console.log('3 · Contra el almacén de verdad: la variante de una foto purgada sale; la de una viva se queda');
    const AR = mod(cargar('apps/web/lib/medios.ts'));
    const pre3 = crypto.randomBytes(4).toString('hex'), fP = uid(pre3), fV = uid(pre3);
    const kP = `n/${fP}.w640.webp`, kV = `n/${fV}.jpg`;
    try {
      await foto(fP, 'borrada', { purgada: true }); await foto(fV, `/medios/n/${fV}.jpg`);
      await MR.guardarObjeto(kP, Buffer.from('webp'), 'image/webp'); await MR.guardarObjeto(kV, Buffer.from('jpg'), 'image/jpeg');
      await otraPasada();
      const r = await AR.barrerHuerfanas({ prefijos: [`n/${pre3}`], ahora: Date.now() + 2 * H, tope: 100, margenMin: 60 });
      const quedan = (await MR.listarObjetos({ prefijo: `n/${pre3}` })).objetos.map((x) => x.clave);
      ok(r.vistos === 2 && r.sacados === 1 && quedan.length === 1 && quedan[0] === kV && (await anot(kP))?.state === 'sacada',
        `contra Garage: listó ${r.vistos}, sacó la variante de la foto purgada y la maestra de la viva sigue (quedan: ${quedan.join(', ')})`);
      await otraPasada();
      const r2 = await AR.barrerHuerfanas({ prefijos: [`n/${pre3}`], ahora: Date.now(), tope: 100, margenMin: 60 });
      ok(r2.nuevos === 1 && r2.sacados === 0 && (await MR.listarObjetos({ prefijo: `n/${pre3}` })).objetos.length === 1, 'y con su fecha real (recién subida, dentro del margen) no toca nada');
    } finally { for (const x of [kP, kV]) await MR.borrarObjeto(x).catch(() => undefined); }
  } catch (e) { ok(false, `excepción: ${e && e.stack || e}`); }
  finally { await c.query('rollback').catch(() => undefined); c.release(); }
  await db.end().catch(() => undefined);
  console.log(`\n${fallas ? '✗' : '✓'} huerf9b: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
