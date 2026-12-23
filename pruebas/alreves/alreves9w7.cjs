// Prueba al revés del bloque 9w-7 (4 dic; plan repartidor-envios-mandao.md §8 9w-7): la app del Repartidor (turno, oferta, viaje, «Entregado»).
// Solo textos (sin base): cada guardián caza SU defecto sembrado ([guardián] en la salida) y los controles no caen; cada archivo se restaura siempre y
// los guardianes quedan limpios. 9w-7b: ofertaDiceCuantoPaga («GANAS», lo acordado del servidor), viajeSoloDelRepartidor (A1 el tramo de otro por ?v=,
// A2 un monto que no es el del servidor) y pruebaConfirmaSoloEnSuBase (B1: la prueba que confirmó en la base de otro, con commit en su finally y DDL). Los casos de la pantalla de punta a punta (oferta vencida, ya la tomó otro, sin conexión, soltar, código
// malo…) están en pruebas/e2e/dlv9w7.cjs.
// Uso: node pruebas/alreves/alreves9w7.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const T = 'apps/web/app/repartidor/turno-bloques.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx', TU = 'apps/web/app/repartidor/turno.ts', PG = 'apps/web/app/repartidor/page.tsx';
const TS = 'pruebas/lib/ts-servidor.cjs', OFE = 'apps/web/lib/repartidor-ofertas.ts';
const DLV = 'pruebas/e2e/dlv9w7.cjs', REP = 'pruebas/e2e/rep9w1.cjs', ENV = 'pruebas/lib/entorno.cjs', BE = 'pruebas/lib/base-explicita.cjs', EP = 'pruebas/lib/envios-prueba.cjs', DSB = 'pruebas/lib/deshacer-base.cjs';
const KP = '{ k: E2("GANAS", "YOU EARN"), v: o.pago, bg: "var(--tl-ink)", fg: "var(--tl-white)" }, ';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  ['ofertaDiceCuantoPaga', 'la oferta sin el pago', T, KP, '', true],
  ['ofertaDiceCuantoPaga', 'la oferta sin las millas', T, '{ k: E2("MILLAS", "MILES"), v: o.millas }', '', true],
  ['ofertaDiceCuantoPaga', 'la oferta sin la zona', T, '...(o.zona !== o.llevas ? [{ k: E2("ZONA", "AREA"), v: o.zona }] : []), ', '', true],
  ['ofertaDiceCuantoPaga', 'el pago se muestra después de «Aceptar»', T, KP, '', true, 'onClick: a.pedirRechazo }] });\n', `onClick: a.pedirRechazo }] });\n    B.push({ type: "kpis", items: [${KP.replace(/, $/, '')}] });\n`],
  ['ofertaDiceCuantoPaga', 'la pantalla calcula el pago del viaje', T, 'o.pago.cents != null ? money(o.pago.cents) :', 'o.pago.cents != null ? money(Math.round(o.pago.cents * 0.8)) :', true],
  ['ofertaDiceCuantoPaga', 'el pedido del negocio sin lo acordado', T, 'const acordado = o.acordado;', 'const acordado = undefined as number | undefined;', true],
  ['ofertaDiceCuantoPaga', 'lo acordado buscado por el nombre del negocio', T, 'const acordado = o.acordado;', 'const acordado = pagoNeg[o.negocio.nombre];', true],
  ['ofertaDiceCuantoPaga', 'la oferta dice «PAGAS» (el repartidor no paga)', T, 'E2("GANAS", "YOU EARN")', 'E2("PAGAS", "YOU EARN")', true],
  ['ofertaDiceCuantoPaga', 'otro archivo de la app acepta la oferta', PG, '  const s = typeof sp.s', '  if (sp.p) await repTramoAceptar(sp.p);\n  const s = typeof sp.s', true],
  ['ofertaDiceCuantoPaga', 'el pedido del negocio sin millas', T, ' millas: mi(o.mi),', '', true],
  ['ofertaDiceCuantoPaga', 'otra pantalla acepta el viaje por su cuenta', RP, '  const rechazarOferta = (o: OfertaVista)', '  const aceptarRapido = (id: string) => void repTramoAceptar(id);\n  const rechazarOferta = (o: OfertaVista)', true],
  ['ofertaDiceCuantoPaga', 'un botón «Aceptar» propio fuera del pintor', RP, '  const hayFuentes = turno.fuentes.length > 0;', '  const hayFuentes = turno.fuentes.length > 0;\n  const extraAcep = { l: E2("Aceptar", "Accept"), v: "primary" };', true],
  ['ofertaDiceCuantoPaga', 'las ofertas ya no pasan por el pintor', RP, '...bloquesOferta({ E2, o,', '...ofertaPropia({ E2, o,', true],
  ['ofertaDiceCuantoPaga', 'control: la zona con otro separador', T, '`${o.recogida ?? "—"} → ${o.entrega ?? "—"}`', '`${o.recogida ?? "—"} › ${o.entrega ?? "—"}`', false],
  ['ofertaDiceCuantoPaga', 'control: otro título de la oferta', T, 'E2("Nuevo pedido", "New order")', 'E2("Pedido nuevo", "New order")', false],
  ['ofertaDiceCuantoPaga', 'control: un comentario que nombra la llamada', RP, '  const rechazarOferta = (o: OfertaVista)', '  // repTramoAceptar( solo desde aceptarOferta\n  const rechazarOferta = (o: OfertaVista)', false],
  // A1 · el tramo de otro por ?v= (antes: cualquier tramo buscando u ofrecido salía «ENTREGADO · Ganaste»).
  ['viajeSoloDelRepartidor', 'miViaje sin el filtro de SU tramo', TU, 'where d.user_id = $1::uuid and case', 'where $1::uuid is not null and case', true],
  ['viajeSoloDelRepartidor', '?v= da también un tramo buscando', TU, "'returning', 'delivered', 'returned')`;", "'returning', 'delivered', 'returned', 'searching')`;", true],
  ['viajeSoloDelRepartidor', 'otra pantalla pinta un tramo sin comprobar que es suyo', PG, '  const s = typeof sp.s', '  const otro = sp.v ? await tramoDelRepartidor(u.id, sp.v) : null;\n  const s = typeof sp.s', true],
  ['viajeSoloDelRepartidor', 'el «else» vuelve a pintar «Entregado · Ganaste»', T, 't: E2("Ese viaje ya no está", "That trip is no longer there")', 't: E2("ENTREGADO · Ganaste", "DELIVERED · You earned")', true],
  ['viajeSoloDelRepartidor', '«Entregado» para cualquier estado que no está en curso', T, '} else if (v.estado === "delivered" || v.estado === "returned") {', '} else if (v.estado !== "returning") {', true],
  // A2 · un monto del viaje que no sale del criterio del servidor.
  ['viajeSoloDelRepartidor', 'la pantalla muestra la cotización', T, 'const gana = v.pago.cents != null ? money(v.pago.cents) : null;', 'const gana = v.pagoCents != null ? money(v.pagoCents) : null;', true],
  ['viajeSoloDelRepartidor', 'la pantalla calcula el pago', T, 'const gana = v.pago.cents != null ? money(v.pago.cents) : null;', 'const gana = v.pago.cents != null ? money(Math.round(v.pago.cents * 0.8)) : null;', true],
  ['viajeSoloDelRepartidor', 'al fijo, la cotización en vez de lo acordado', TU, 'else ${PAGO_SQL} end`;', 'else q.driver_pay_cents end`;', true],
  ['viajeSoloDelRepartidor', 'el Viaje vuelve a llevar la cotización', TU, 'const { pagoCents: _cotizacion, ...vista } = v;', 'const vista = v;', true],
  ['viajeSoloDelRepartidor', '«entra a tu saldo» también al fijo', T, 'deTL = v.pago.de === "tolatino";', 'deTL = true;', true],
  // Revisión de Fable (9w-7b) · 3: «Ganaste» solo con un monto confirmado (el libro del independiente; lo acordado del fijo).
  ['viajeSoloDelRepartidor', '(3) al independiente, lo retenido o la cotización si no hay libro', TU, "and g.kind in ('delivery_pay', 'return_pay'))\n    else", "and g.kind in ('delivery_pay', 'return_pay'))\n    + coalesce((select sum(c.driver_cents)::int from leg_charges c where c.leg_id = l.id and c.status = 'held'), 0)\n    else", true],
  ['viajeSoloDelRepartidor', '(3) sin monto, una cifra en vez de «Por confirmar»', T, 'v: gana ?? (deTL ? E2("Por confirmar", "To be confirmed")', 'v: gana ?? (deTL ? E2("$4", "$4")', true],
  ['viajeSoloDelRepartidor', '(3) «Ganaste» sin monto del servidor', T, 't: gana ? E2(`Ganaste ${gana}`, `You earned ${gana}`) : dev', 't: gana ? E2(`Ganaste ${gana}`, `You earned ${gana}`) : true ? E2("Ganaste", "You earned") : dev', true],
  ['viajeSoloDelRepartidor', '(2) un envoltorio de tramoDelRepartidor en lib', OFE, 'export const PAGO_SQL', 'export const verTramo = (u: string, l: string) => import("./reparto-envios").then((m) => m.tramoDelRepartidor(u, l));\nexport const PAGO_SQL', true],
  ['viajeSoloDelRepartidor', 'control: otro texto de «ya no está»', T, 'E2("Vuelve a tu turno.", "Go back to your shift.")', 'E2("Regresa a tu turno.", "Go back to your shift.")', false],
  // B1 · punto 7 de la revisión: (a) la base de otro, (b) commit en el finally, (c) DDL confirmado.
  ['pruebaConfirmaSoloEnSuBase', '(b) dlv9w7 confirma en su finally', DLV, 'const r = await X.cerrar().catch(', "await X.C.query('commit'); const r = await X.cerrar().catch(", true],
  ['pruebaConfirmaSoloEnSuBase', '(b) dlv9w7 sin X.cerrar() en su finally', DLV, 'const r = await X.cerrar().catch(', 'const r = await X.C.end().catch(', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) una prueba se conecta con process.env.DATABASE_URL', REP, 'new Client({ connectionString: ENT.DBURL })', 'new Client({ connectionString: process.env.DATABASE_URL })', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) entorno.cjs copia la DATABASE_URL de la salida por defecto en un worktree', ENV, " && !(k === 'DATABASE_URL' && SECRETOS_DE_OTRO)", '', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) urlDeLaBase deja pasar el puerto de la base de siempre', BE, 'if (enWorktree && otro && puerto === PUERTO_POR_DEFECTO) {', 'if (false) {', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) urlDeLaBase sin PRUEBAS_DB_CONT en un worktree', BE, '    contenedorDeLaBase(env, enWorktree);   // lanza', '    return url;   // lanza', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) servir.sh vuelve a :3100 en un worktree', 'pruebas/servir/servir.sh', '--sh --servir)" || exit 2', '--sh)" || exit 2', true],
  ['pruebaConfirmaSoloEnSuBase', '(c) preparar() reemplaza driver_indep_requisitos y confirma', EP, "  await C.query(`create or replace function driver_indep_requisitos", "  await C.query('commit');\n  await C.query(`create or replace function driver_indep_requisitos", true],
  ['pruebaConfirmaSoloEnSuBase', '(c) una prueba crea una función y no la quita', REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const nueva = () => C.query(`create or replace function tl_prueba_9w7b() returns int language sql as $$ select 1 $$`);", true],
  ['pruebaConfirmaSoloEnSuBase', '(c) apaga un trigger y no lo prende', 'pruebas/e2e/com5g.cjs', ' alter table coupon_redemptions enable trigger coupon_redemptions_guardia;`', '`', true],
  // Revisión de Fable (9w-7b) · 1: el corredor pasa siempre PRUEBAS_SALIDA (también la de por defecto) y la db.ts real lee process.env.DATABASE_URL.
  ['pruebaConfirmaSoloEnSuBase', '(1) entorno decide «por defecto» por la variable, no por la ruta', ENV, 'const SECRETOS_DE_OTRO = BASE.secretosDeOtro({ ...process.env, PRUEBAS_SECRETOS: SECRETOS }, EN_WORKTREE);', 'const SECRETOS_DE_OTRO = EN_WORKTREE && !process.env.PRUEBAS_SALIDA && !process.env.PRUEBAS_SECRETOS;', true],
  ['pruebaConfirmaSoloEnSuBase', '(1) secretosPorDefecto por la variable', BE, "const secretosPorDefecto = (env) => secretosDe(env) === path.join(SALIDA_POR_DEFECTO(), 'secretos.env');", 'const secretosPorDefecto = (env) => !env.PRUEBAS_SALIDA && !env.PRUEBAS_SECRETOS;', true],
  ['pruebaConfirmaSoloEnSuBase', '(1) la URL negada se queda en el proceso (llega a la db.ts real)', ENV, 'catch (e) { DBURL_NEGADA = e.message; delete process.env.DATABASE_URL; }', 'catch (e) { DBURL_NEGADA = e.message; }', true],
  ['pruebaConfirmaSoloEnSuBase', '(1) ts-servidor evalúa la db.ts real sin la regla de la base', TS, "  if (rel.replace(/\\\\/g, '/').endsWith('apps/web/lib/db.ts')) require('./entorno.cjs');\n", '', true],
  ['pruebaConfirmaSoloEnSuBase', '(4) urlDeLaBase deja pasar la URL vacía en un worktree', BE, 'if (enWorktree && otro && !env.ALREVES_SOLO_TEXTOS) throw', 'if (false) throw', true],
  // 2: base.sh y servir.sh en un worktree sin salida propia.
  ['pruebaConfirmaSoloEnSuBase', '(2) base.sh sin exigir salida propia', 'pruebas/servir/base.sh', 'node "$RAIZ/pruebas/lib/base-explicita.cjs" --salida-propia || exit 2\n', '', true],
  ['pruebaConfirmaSoloEnSuBase', '(2) servir.sh sin exigir salida propia', 'pruebas/servir/servir.sh', 'node "$RAIZ/pruebas/lib/base-explicita.cjs" --salida-propia || exit 2\n', '', true],
  ['pruebaConfirmaSoloEnSuBase', '(2) servir.sh se niega DESPUÉS de escribir en la salida', 'pruebas/servir/servir.sh', 'node "$RAIZ/pruebas/lib/base-explicita.cjs" --salida-propia || exit 2\n', '', true, 'mkdir -p "$SALIDA/cap"\n', 'mkdir -p "$SALIDA/cap"\nnode "$RAIZ/pruebas/lib/base-explicita.cjs" --salida-propia || exit 2\n'],
  ['pruebaConfirmaSoloEnSuBase', '(2) servir.sh arranca sin comprobar la URL de sus secretos', 'pruebas/servir/servir.sh', ' node "$RAIZ/pruebas/lib/base-explicita.cjs" --url || exit 2', ' true', true],
  ['pruebaConfirmaSoloEnSuBase', '(2) salidaPropia sin mirar Garage', BE, "  if (!env.PRUEBAS_MEDIOS_CONT || env.PRUEBAS_MEDIOS_CONT === MEDIOS_POR_DEFECTO) mal.push", "  if (false) mal.push", true],
  // 5: más formas de leer la URL, de confirmar y de DDL.
  ['pruebaConfirmaSoloEnSuBase', '(5) ENT.env.DATABASE_URL', REP, 'new Client({ connectionString: ENT.DBURL })', 'new Client({ connectionString: ENT.env.DATABASE_URL })', true],
  ['pruebaConfirmaSoloEnSuBase', '(5) const { DATABASE_URL } = process.env', REP, 'new Client({ connectionString: ENT.DBURL });', 'new Client({ connectionString: ENT.DBURL });\n  const { DATABASE_URL } = process.env;', true],
  ['pruebaConfirmaSoloEnSuBase', '(5) commit en .finally(() => …)', REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const fin = (p) => p.finally(() => C.query('commit'));", true],
  ['pruebaConfirmaSoloEnSuBase', "(5) 'COMMIT;' en mayúsculas en un finally", REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const fin2 = async () => { try { await C.query('select 1'); } finally { await C.query('COMMIT;'); } };", true],
  ['pruebaConfirmaSoloEnSuBase', '(5) el DDL en medio del texto', REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const nueva2 = () => C.query(`begin; create or replace function tl_prueba_9w7c() returns int language sql as $$ select 1 $$`);", true],
  ['pruebaConfirmaSoloEnSuBase', 'control: .catch(() => rollback)', REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const fin3 = (p) => p.catch(() => C.query('rollback'));", false],
  ['pruebaConfirmaSoloEnSuBase', 'control: una columna «committed» en una consulta de un finally', REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const fin4 = async () => { try { await C.query('select 1'); } finally { await C.query('select 1 as committed'); } };", false],
  ['pruebaConfirmaSoloEnSuBase', '(6) cerrar() sin deshacer lo confirmado', EP, 'try { r = await DES.deshacer(C, F); }', 'try { r = { distintas: [] }; }', true],
  // Segunda revisión de Fable (4 dic): las tablas con identidad ALWAYS y la base solo de la prueba (de verdad, con base: alrevesDeshacer).
  ['pruebaConfirmaSoloEnSuBase', '(6) reponer sin «overriding system value»', DSB, ') overriding system value values (', ') values (', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) devolver tocando la llave de identidad', DSB, 'pk.includes(c.c) || c.siempre ? null :', 'false ? null :', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) sin el candado de la base', DSB, "pg_try_advisory_lock(hashtext('tolatino.deshacer-base'))", 'pg_try_advisory_lock(1)', true],
  // Tercera vuelta (revisión de Opus): el aviso al servidor, la comprobación después de la foto y la comparación.
  ['pruebaConfirmaSoloEnSuBase', '(6) el deshacer no avisa al servidor (los interruptores siguen encendidos en su memoria)', DSB, "await C.query(`select pg_notify('tl_config', 'deshacer'), pg_notify('ciudades', 'deshacer')`);", '', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) el deshacer avisa por un solo canal', DSB, ", pg_notify('ciudades', 'deshacer')`", '`', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) el servidor escucha un canal que el deshacer no avisa', 'apps/web/lib/cambios-config.ts', 'c.query("listen tl_config; listen ciudades")', 'c.query("listen tl_config; listen ciudades; listen otro")', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) no esperar a quien escribe al tomar la foto', DSB, 'if (!s.n && !otras.length) break;', 'if (true) break;', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) la comparación ciega (la foto contra sí misma)', DSB, 'const [a, b] = [await huella(f.C0, q), await huella(C, q)];', 'const [a, b] = [await huella(f.C0, q), await huella(f.C0, q)];', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) cerrar() calla que otro escribía', EP, 'if (r?.ajenas.length) fallas.push', 'if (false) fallas.push', true],
  ['pruebaConfirmaSoloEnSuBase', '(6) cerrar() no falla si una tabla quedó distinta', EP, 'if (r?.distintas.length) fallas.push', 'if (false) fallas.push', true],
  ['pruebaConfirmaSoloEnSuBase', 'control: el finally comenta el commit', DLV, 'const r = await X.cerrar().catch(', "// X.C.query('commit') nunca aquí\n      const r = await X.cerrar().catch(", false],
  ['pruebaConfirmaSoloEnSuBase', 'control: un texto con DDL que no se ejecuta', REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const NOTA = 'create or replace function tl_prueba_9w7b() es lo que NO se hace';", false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
