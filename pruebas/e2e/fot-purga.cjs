// s1 (0311 · LAUNCH «Una foto borrada sigue en el borde de Cloudflare» y «La foto oculta por reportes sigue en el borde de Cloudflare») · La purga del
// borde (lib/borde.ts REAL, por pruebas/lib/ts-servidor.cjs) contra el simulador de la API de Cloudflare (scripts/proveedores-sim/sim.cjs) y la base de la
// corrida (TODO en una transacción que se deshace al final: corre dos veces seguidas sin dejar nada):
//   1. Qué se purga: la maestra y TODAS sus variantes de n/ (lo privado no se anota), en cada servidor por el que se sirve (tolatino.com y su www).
//   2. La purga de una cuenta (datos/purgar.ts › fotosFuera REAL): cada dirección queda anotada ANTES de borrar el archivo y se le pide al borde DESPUÉS.
//   3. sin llave: la cola queda pendiente sin gastar intentos y Sistema › Salud (bordeAdmin) lo dice; con la llave, la próxima vuelta la suelta.
//   4. en lotes de 100 direcciones por pedido (el máximo de la API); idempotente (una pendiente por dirección).
//   5. Un fallo (500) suma un intento y espera; el reintento del barrido (barrerBorde) la suelta. El 429 no gasta intento. Otra llave: 403, rechazada.
//   6. Al tope de intentos queda agotada y se avisa a los Admins una vez (borde_sin_purgar). «Probar» (probarCloudflare). El token nunca se escribe.
//   7. La base: edge_purges no se borra.
// Uso: node pruebas/e2e/fot-purga.cjs   (DATABASE_URL de la corrida, como las demás; no necesita el servidor ni el almacén).
// Guardián bordeSueltaLoBorrado; al revés: alrevesPurgaBorde.
const ENT = require('../lib/entorno.cjs');
require('../lib/base-rota.cjs').devolver();
const { cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
// El entorno de la purga: pruebas (CLOUDFLARE_API_BASE solo vale así y local), el dominio de producción (dos servidores: el raíz y www).
const PUERTO = ENT.P.provCloudflare;
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.CLOUDFLARE_API_BASE = `http://127.0.0.1:${PUERTO}`;
process.env.TOLATINO_URL = 'https://tolatino.com';
delete process.env.CLOUDFLARE_PURGA_TOKEN; delete process.env.CLOUDFLARE_ZONA_ID;
const TOKEN = crypto.randomBytes(30).toString('base64url').slice(0, 40), ZONA = crypto.randomBytes(16).toString('hex'), OTRO = crypto.randomBytes(30).toString('base64url').slice(0, 40);
const conLlave = () => { process.env.CLOUDFLARE_PURGA_TOKEN = TOKEN; process.env.CLOUDFLARE_ZONA_ID = ZONA; };
const sinLlave = () => { delete process.env.CLOUDFLARE_PURGA_TOKEN; delete process.env.CLOUDFLARE_ZONA_ID; };
const uid = () => crypto.randomUUID();
const S = ['https://tolatino.com', 'https://www.tolatino.com'];

(async () => {
  const SIM = await require('../../scripts/proveedores-sim/sim.cjs').iniciar({ cloudflare: PUERTO });
  SIM.aceptar('cloudflare', TOKEN, { zona: ZONA });
  const D = cargar('apps/web/lib/db.ts');
  const c = await D.db().connect();
  try {
    await c.query('begin');
    const q = (s, v = []) => c.query(s, v), q1 = async (s, v = []) => (await c.query(s, v)).rows[0];
    // Una conexión, las consultas en fila (como el pool con varias: un cliente no acepta dos a la vez).
    let fila = Promise.resolve();
    const cli = { query: (...a) => { const r = fila.then(() => c.query(...a)); fila = r.catch(() => undefined); return r; } };
    const base = { db: () => cli, tx: async (fn) => fn(cli) };
    const avisos = [], auditorias = [];
    const B = cargar('apps/web/lib/borde.ts', { './db': base, './avisos': { avisar: async (u, tpl, v, o) => { avisos.push({ u, tpl, v, o }); return true; } },
      './admin': { auditar: async (_c, a) => { auditorias.push(a); } } });
    const urls = (paths) => paths.flatMap((p) => S.map((s) => `${s}${p}`));
    const filas = async (paths) => (await q(`select id::text, path, state, attempts, last_error, hosts, alert_at is not null as avisada from edge_purges e where path = any($1::text[]) order by e.id`, [paths])).rows;
    const purgadas = () => new Set(SIM.purgasCf.flatMap((x) => x.files));

    // ── 1 · Qué se purga ──
    console.log('1 · Qué direcciones: lo público de n/ (la maestra y sus variantes), en cada servidor');
    const U1 = uid();
    const r1 = B.rutasDelBorde([`n/${U1}.jpg`, `n/${U1}.w320.webp`, `n/${U1}.w1200.webp`, `n/${U1}.jpg`, `privado/o/${U1}.jpg`, `privado/o/${U1}.w640.webp`, `privado/rev/${U1}.jpg`, 'n/no-es-uuid.jpg', null]);
    ok(JSON.stringify(r1) === JSON.stringify([`/medios/n/${U1}.jpg`, `/medios/n/${U1}.w320.webp`, `/medios/n/${U1}.w1200.webp`]), `la maestra y sus variantes de n/, sin repetir; lo privado (privado/o, privado/rev) y lo que no es una foto, fuera (${r1.length} rutas)`);
    ok(JSON.stringify(B.servidoresDelBorde('https://tolatino.com')) === JSON.stringify(S) && JSON.stringify(B.servidoresDelBorde('https://pruebas.tolatino.com')) === JSON.stringify(['https://pruebas.tolatino.com'])
      && JSON.stringify(B.servidoresDelBorde('http://127.0.0.1:9503')) === JSON.stringify(['http://127.0.0.1:9503']) && B.servidoresDelBorde('no es url').length === 0,
      'los servidores: tolatino.com y www.tolatino.com (nginx sirve los dos y Cloudflare los guarda aparte); el sandbox, solo el suyo');
    ok(JSON.stringify(await B.encolarBorde([`privado/o/${U1}.jpg`, `privado/m/${U1}.w320.webp`], 'privada')) === '[]', 'una llave privada no se anota (nunca se sirve por /medios/: el borde no la guarda)');

    // ── 2 · La purga de una cuenta (fotosFuera real) + sin llave ──
    console.log('2 · La purga de una cuenta: anotada ANTES de borrar, pedida DESPUÉS; sin llave, la cola espera');
    const fs = require('fs'), path = require('path');
    const MAPA_JSON = JSON.parse(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/mapa-de-datos.json'), 'utf8'));
    const borradas = [], orden = [];
    const medios = {
      mediosListos: () => true, guardarObjeto: async () => undefined, existeObjeto: async () => false, tamanoObjeto: async () => null, leerObjeto: async () => { throw new Error('almacenamiento 404'); },
      borrarObjeto: async (k) => {
        borradas.push(k);
        if (k.startsWith('n/')) {
          const p = `/medios/${k}`;
          const r = await cli.query(`select state from edge_purges where path = $1 order by id desc limit 1`, [p]);
          orden.push({ k, anotada: r.rows[0]?.state === 'pendiente', yaPedida: S.some((s) => purgadas().has(`${s}${p}`)) });
        }
      },
    };
    const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': base, '../../../../packages/db/mapa-de-datos.json': MAPA_JSON });
    const V = cargar('apps/web/lib/fotos-variantes.ts', { './db': base, './medios': medios, './borde': B });
    const FP = cargar('apps/web/lib/fotos-privadas.ts', { './db': base, './medios': medios, './fotos-variantes': V, './borde': B });
    const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': base, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: (p) => `select x.id from dm_messages x where x.sender_user_id = ${p}` },
      '../medios': medios, '../fotos-variantes': V, '../fotos-privadas': FP, '../borde': B });
    const A = uid(), PRIV = uid();
    const fotos = [{ url: `/medios/n/${A}.jpg`, w: 1200, var_widths: [320, 640, 1080, 1200], rev_llave: `privado/rev/${A}.jpg` }, { url: `privado/o/${PRIV}.jpg`, w: 900, var_widths: null, rev_llave: null }];
    const esperadas = [`/medios/n/${A}.jpg`, ...[320, 640, 1080, 1200, 1600].map((w) => `/medios/n/${A}.w${w}.webp`)];
    sinLlave();
    const llamadas0 = SIM.llamadas('cloudflare').length;
    await PG.fotosFuera(fotos.map((f) => ({ ...f })));
    /* espera-sin-comprobar: pausa fija, no espera una condición (espera = dormir) */ await espera(900);
    let F = await filas(esperadas);
    ok(F.length === 6 && esperadas.every((p) => F.some((f) => f.path === p)), `la maestra y TODAS sus variantes (320, 640, 1080, 1200 —el ancho de la maestra— y 1600) quedan anotadas: ${F.length} direcciones`);
    const pub = orden.filter((x) => x.k.includes(A));
    ok(pub.length === 6 && pub.every((x) => x.anotada && !x.yaPedida), `cada archivo público estaba anotado ANTES de salir del almacén y todavía no pedido (${pub.filter((x) => x.anotada).length}/6)`);
    ok(borradas.includes(`privado/rev/${A}.jpg`) && borradas.includes(`privado/o/${PRIV}.jpg`) && (await filas([`/medios/privado/o/${PRIV}.jpg`])).length === 0, 'la copia de revisión y la foto privada salen del almacén sin anotarse para el borde');
    ok(F.every((f) => f.state === 'pendiente' && f.attempts === 0) && SIM.llamadas('cloudflare').length === llamadas0, 'sin llave: la cola queda pendiente, sin gastar intentos y sin llamar a Cloudflare');
    const v0 = await B.purgarBorde();
    const adm0 = await B.bordeAdmin();
    ok(v0.sinLlave && adm0.conLlave === false && adm0.pendientes >= 6 && JSON.stringify(adm0.servidores) === JSON.stringify(S), `la vuelta del barrido sin llave no toma nada y Sistema › Salud lo dice: «sin llave», ${adm0.pendientes} por soltar (no se pierden)`);

    // ── 3 · Con la llave: la vuelta siguiente las suelta ──
    console.log('3 · Con la llave (el token y la zona): la vuelta del barrido las suelta en cada servidor');
    conLlave();
    await q(`update edge_purges set next_at = now() - interval '1 second' where path = any($1::text[])`, [esperadas]);
    const v1 = await B.barrerBorde();
    F = await filas(esperadas);
    ok(v1.sinLlave === false && F.every((f) => f.state === 'hecha' && f.attempts === 1 && JSON.stringify(f.hosts) === JSON.stringify(S)), `las 6 quedan hechas, con los dos servidores anotados (hechas en la vuelta: ${v1.hechas})`);
    ok(urls(esperadas).every((u) => purgadas().has(u)) && SIM.purgasCf.every((x) => x.zona === ZONA), 'Cloudflare recibió las 12 direcciones (6 rutas × tolatino.com y www.tolatino.com), en SU zona');

    // ── 4 · Lotes de 100, idempotente, la purga en el acto ──
    console.log('4 · En lotes de 100 direcciones por pedido; idempotente; la purga en el acto (purgarBordeYa)');
    const M = Array.from({ length: 65 }, uid), claves = M.flatMap((u) => [`n/${u}.jpg`, `n/${u}.w640.webp`]);
    const ids = await B.encolarBorde(claves, 'cuenta');
    const ids2 = await B.encolarBorde(claves.slice(0, 3), 'huerfana');
    const idDe = async (cs) => (await q(`select e.id::text from edge_purges e where e.state = 'pendiente' and e.path = any($1::text[]) order by e.id`, [B.rutasDelBorde(cs)])).rows.map((r) => r.id);
    ok(ids.length === 130 && JSON.stringify([...ids2].sort()) === JSON.stringify((await idDe(claves.slice(0, 3))).sort()) && ids2.every((i) => ids.includes(i)) && (await q1(`select count(*)::int as n from edge_purges where path = any($1::text[])`, [B.rutasDelBorde(claves)])).n === 130,
      'anotar otra vez una dirección pendiente la reusa (una sola pendiente por dirección): 130 filas');
    const pedAntes = SIM.purgasCf.length;
    // Cada borrado que termina pide lo suyo: los 130 del primero y los 3 del segundo (esas 3 tenían dos borrados abiertos).
    B.purgarBordeYa(ids.slice(0, 70)); B.purgarBordeYa(ids.slice(70)); B.purgarBordeYa(ids2);
    /* espera-sin-comprobar: pausa fija, no espera una condición (espera = dormir) */ await espera(1500); await fila;
    const lotes = SIM.purgasCf.slice(pedAntes);
    F = await filas(B.rutasDelBorde(claves));
    ok(lotes.length === 3 && lotes.every((x) => x.files.length <= 100) && lotes.map((x) => x.files.length).join(',') === '100,100,60',
      `en lotes de 100: 130 rutas × 2 servidores = 260 direcciones en ${lotes.length} pedidos (${lotes.map((x) => x.files.length).join(' + ')}), juntando lo que llega en el mismo medio segundo`);
    ok(F.every((f) => f.state === 'hecha'), 'la purga en el acto (sin esperar al barrido) las deja hechas');

    // ── 5 · Fallo, reintento del barrido, 429, otra llave ──
    console.log('5 · Un fallo suma un intento; el reintento del barrido la suelta; el 429 no gasta intento; otra llave: 403');
    const X = uid(), px = [`/medios/n/${X}.jpg`];
    const ix = await B.encolarBorde([`n/${X}.jpg`], 'ocultar');
    SIM.fallarCf(1, 500);
    const v2 = await B.purgarBorde({ ids: ix });
    let fx = (await filas(px))[0];
    const prox = await q1(`select next_at > now() + interval '90 seconds' as tarde from edge_purges where id = $1::bigint`, [ix[0]]);
    ok(v2.fallidas === 1 && fx.state === 'pendiente' && fx.attempts === 1 && fx.last_error === 'http_500:10001' && prox.tarde, `Cloudflare caído (500): sigue pendiente, 1 intento, error «${fx.last_error}», el próximo en 2 minutos`);
    await q(`update edge_purges set next_at = now() - interval '1 second' where id = $1::bigint`, [ix[0]]);
    await B.barrerBorde();
    fx = (await filas(px))[0];
    ok(fx.state === 'hecha' && fx.attempts === 2 && fx.last_error === null && urls(px).every((u) => purgadas().has(u)), 'el reintento del barrido (barrerBorde) la suelta: hecha al segundo intento');
    const Y = uid(), py = [`/medios/n/${Y}.jpg`], iy = await B.encolarBorde([`n/${Y}.jpg`], 'ocultar');
    SIM.fallarCf(1, 429);
    const v3 = await B.purgarBorde({ ids: iy });
    let fy = (await filas(py))[0];
    ok(v3.limite && fy.state === 'pendiente' && fy.attempts === 0 && fy.last_error === 'http_429:10429', `el límite de Cloudflare (429) no gasta intento: espera un minuto (${fy.last_error})`);
    process.env.CLOUDFLARE_PURGA_TOKEN = OTRO;
    const v4 = await B.purgarBorde({ ids: iy });
    fy = (await filas(py))[0];
    ok(v4.fallidas === 1 && fy.attempts === 1 && fy.last_error === 'http_403:10000', `otra llave: Cloudflare contesta 403 (${fy.last_error}) y cuenta como intento`);
    const pr1 = await B.probarCloudflare();
    process.env.CLOUDFLARE_ZONA_ID = crypto.randomBytes(16).toString('hex'); process.env.CLOUDFLARE_PURGA_TOKEN = TOKEN;
    const pr2 = await B.probarCloudflare();
    conLlave();
    const pr3 = await B.probarCloudflare();
    sinLlave();
    const pr4 = await B.probarCloudflare();
    conLlave();
    ok(pr1.resultado === 'rechazada' && !pr1.ok && pr2.resultado === 'zona_no_existe' && pr3.ok && pr3.resultado === 'sirve' && pr4.resultado === 'falta_par_cf',
      `«Probar» (el token y la zona juntos): otra llave «${pr1.resultado}», otra zona «${pr2.resultado}», las buenas «${pr3.resultado}», sin ellas «${pr4.resultado}»`);

    // ── 6 · Agotada, aviso a los Admins, el token nunca se escribe ──
    console.log('6 · Al tope de intentos: agotada y aviso a los Admins una vez');
    await q(`update edge_purges set attempts = $2 - 1 where id = $1::bigint`, [iy[0], B.TOPE_INTENTOS]);
    SIM.fallarCf(1, 500);
    const v5 = await B.purgarBorde({ ids: iy });
    fy = (await filas(py))[0];
    ok(v5.agotadas === 1 && fy.state === 'agotada' && fy.attempts === B.TOPE_INTENTOS, `al intento ${B.TOPE_INTENTOS} queda agotada (no se reintenta sola)`);
    const admins = (await q(`select user_id::text as id from staff_members where role = 'admin' and status = 'active'`)).rows.map((r) => r.id);
    let errAviso = null, avisadas = 0;
    try { avisadas = await B.avisarAgotadas(); } catch (e) { errAviso = e.message; }
    fy = (await filas(py))[0];
    const mios = avisos.filter((a) => a.tpl === 'borde_sin_purgar');
    if (admins.length) ok(avisadas >= 1 && fy.avisada && mios.length === admins.length && mios.every((a) => a.o.href === '/admin/sistema/salud' && /^borde_sin_purgar:\d+:\d+$/.test(a.o.unaVez) && a.v.fotos.es && a.v.fotos.en),
      `se avisa a los ${admins.length} Admins activos (borde_sin_purgar, una vez, con el enlace a Sistema › Salud) y queda marcada`);
    else ok(/no hay ningún Admin activo/.test(String(errAviso)) && !fy.avisada, `sin Admins activos la tarea falla («${errAviso}») y la agotada queda sin marcar para reintentar`);
    const n2 = avisos.length; await B.avisarAgotadas().catch(() => 0);
    ok(avisos.length === n2, 'la vuelta siguiente no vuelve a avisar lo ya avisado');
    const adm = await B.bordeAdmin();
    ok(adm.conLlave && adm.agotadas >= 1 && adm.hechas24h >= 137, `Sistema › Salud: ${adm.agotadas} agotada(s), ${adm.hechas24h} soltadas en 24 h, con llave`);
    const errores = (await q(`select coalesce(string_agg(last_error, ' '), '') as e from edge_purges`)).rows[0].e;
    const registro = JSON.stringify(SIM.registro);
    ok(!errores.includes(TOKEN) && !errores.includes(OTRO) && !registro.includes(TOKEN) && SIM.llamadas('cloudflare', SIM.huella(TOKEN)).length > 0, 'el token nunca se escribe (ni en la base ni en el registro del simulador: solo su huella)');

    // ── 6b · Revisión de 41f2c1c0 ──
    console.log('6b · Lo anotado después de tomarla espera su propia purga; la purga en el acto espera los borrados abiertos; en orden; revivir las agotadas');
    const llamadasDe = (p) => SIM.purgasCf.filter((x) => x.files.includes(`${S[0]}${p}`)).length;
    // (2) Una purga en vuelo (ya tomó la fila) y, mientras Cloudflare contesta, otro borrado del mismo archivo la anota otra vez.
    const Z = uid(), pz = `/medios/n/${Z}.jpg`, iz = await B.encolarBorde([`n/${Z}.jpg`], 'cuenta');
    const fetchReal = globalThis.fetch;
    let otraVez = false;
    globalThis.fetch = async (u, o) => { if (!otraVez && String(u).includes('/purge_cache') && String(o?.body ?? '').includes(Z)) { otraVez = true; await B.encolarBorde([`n/${Z}.jpg`], 'ocultar'); } return fetchReal(u, o); };
    let vz;
    try { vz = await B.purgarBorde({ ids: iz }); } finally { globalThis.fetch = fetchReal; }
    let fz = await q1(`select state, gen, abiertos, attempts from edge_purges where id = $1::bigint`, [iz[0]]);
    ok(otraVez && vz.hechas === 0 && fz.state === 'pendiente' && fz.gen === 2 && fz.abiertos === 1 && fz.attempts === 0 && llamadasDe(pz) === 1,
      `anotada otra vez mientras se pedía: esa purga NO la cierra (sigue pendiente, generación ${fz.gen}, ${fz.abiertos} borrado abierto)`);
    await B.purgarBorde({ ids: iz });
    fz = await q1(`select state, gen, abiertos from edge_purges where id = $1::bigint`, [iz[0]]);
    ok(fz.state === 'hecha' && llamadasDe(pz) === 2, `después de SU borrado, la purga en el acto la vuelve a pedir y la cierra (${llamadasDe(pz)} pedidos a Cloudflare)`);
    // Dos borrados del mismo archivo; el segundo termina primero: la purga en el acto espera al otro.
    const W = uid(), pw = `/medios/n/${W}.jpg`, ia = await B.encolarBorde([`n/${W}.jpg`], 'cuenta'), ib = await B.encolarBorde([`n/${W}.jpg`], 'huerfana');
    const vb = await B.purgarBorde({ ids: ib });
    let fw = await q1(`select state, abiertos from edge_purges where id = $1::bigint`, [ia[0]]);
    ok(ia[0] === ib[0] && vb.pedidos === 0 && fw.state === 'pendiente' && fw.abiertos === 1 && llamadasDe(pw) === 0, 'con otro borrado del mismo archivo todavía abierto, la purga en el acto no la pide (Cloudflare podría volver a guardar lo que aún está)');
    await B.purgarBorde({ ids: ia });
    fw = await q1(`select state, abiertos from edge_purges where id = $1::bigint`, [ia[0]]);
    ok(fw.state === 'hecha' && llamadasDe(pw) === 1, 'al terminar el último borrado, se pide una vez y queda hecha');
    // (3) En orden de ruta.
    const O = Array.from({ length: 6 }, uid), io = await B.encolarBorde(O.map((u) => `n/${u}.jpg`), 'cuenta');
    const po = (await q(`select path from edge_purges where id = any($1::bigint[]) order by id`, [io])).rows.map((r) => r.path);
    ok(JSON.stringify(po) === JSON.stringify([...po].sort()) && po.length === 6, 'encolarBorde anota en orden de ruta (dos purgas de cuenta a la vez toman los candados en el mismo orden)');
    await B.purgarBorde({ ids: io });
    // (1) Revivir las agotadas: la de antes (llave mala) y dos agotadas de una misma dirección.
    const VV = uid(), pv = `/medios/n/${VV}.jpg`;
    const iv1 = await B.encolarBorde([`n/${VV}.jpg`], 'cuenta');
    await q(`update edge_purges set state = 'agotada', attempts = $2 where id = $1::bigint`, [iv1[0], B.TOPE_INTENTOS]);
    const iv2 = await B.encolarBorde([`n/${VV}.jpg`], 'cuenta');
    await q(`update edge_purges set state = 'agotada', attempts = $2 where id = $1::bigint`, [iv2[0], B.TOPE_INTENTOS]);
    const actor = admins[0] ?? uid(), nRev = await B.revivirAgotadas(actor, 'probar');
    fy = await q1(`select state, attempts, alert_at is null as sin_aviso, gen from edge_purges where id = $1::bigint`, [iy[0]]);
    const fv = (await q(`select e.id::text, e.state, e.attempts from edge_purges e where e.path = $1 order by e.id`, [pv])).rows;
    const au = auditorias.find((a) => a.action === 'borde.revivir');
    ok(nRev >= 2 && fy.state === 'pendiente' && fy.attempts === 0 && fy.sin_aviso && fv[0].state === 'agotada' && fv[1].state === 'pendiente' && fv[1].attempts === 0
      && au && au.actor === actor && au.after.porque === 'probar' && au.after.revividas === nRev,
      `con la llave buena, las agotadas reviven (${nRev}: pendiente, intentos en cero, sin aviso; una por dirección) y queda en la auditoría (borde.revivir)`);
    await B.purgarBorde({ ids: [iy[0], fv[1].id] });
    const fv2 = (await q(`select state from edge_purges where path = $1 order by id`, [pv])).rows;
    fy = await q1(`select state from edge_purges where id = $1::bigint`, [iy[0]]);
    ok(fy.state === 'hecha' && fv2.every((x) => x.state === 'hecha'), 'la revivida sale y la otra agotada de la misma dirección queda hecha con ella (la misma purga la soltó)');

    // ── 7 · La base ──
    console.log('7 · La base: la cola no se borra');
    await q('savepoint borrar');
    let errB = null;
    try { await q(`delete from edge_purges where id = $1::bigint`, [ix[0]]); } catch (e) { errB = e.message; }
    await q('rollback to savepoint borrar');
    ok(/no se borra/.test(String(errB)), `borrar una fila de la cola falla («${errB}»): nada se borra (estados)`);
    await fila;
  } catch (e) { ok(false, `la prueba se cayó: ${e.stack}`); }
  finally {
    await c.query('rollback').catch(() => undefined);
    c.release();
    await SIM.cerrar();
    await D.db().end().catch(() => undefined);
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
