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
const DLV = 'pruebas/e2e/dlv9w7.cjs', REP = 'pruebas/e2e/rep9w1.cjs', ENV = 'pruebas/lib/entorno.cjs', BE = 'pruebas/lib/base-explicita.cjs', EP = 'pruebas/lib/envios-prueba.cjs';
const KP = '{ k: E2("GANAS", "YOU EARN"), v: o.pago, bg: "var(--tl-ink)", fg: "var(--tl-white)" }, ';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  ['ofertaDiceCuantoPaga', 'la oferta sin el pago', T, KP, '', true],
  ['ofertaDiceCuantoPaga', 'la oferta sin las millas', T, '{ k: E2("MILLAS", "MILES"), v: o.millas }', '', true],
  ['ofertaDiceCuantoPaga', 'la oferta sin la zona', T, '{ k: E2("ZONA", "AREA"), v: o.zona }, ', '', true],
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
  ['viajeSoloDelRepartidor', 'al fijo, la cotización en vez de lo acordado', TU, ') else ${PAGO_SQL} end', ') else q.driver_pay_cents end', true],
  ['viajeSoloDelRepartidor', 'el Viaje vuelve a llevar la cotización', TU, 'const { pagoCents: _cotizacion, ...vista } = v;', 'const vista = v;', true],
  ['viajeSoloDelRepartidor', '«entra a tu saldo» también al fijo', T, 'deTL = v.pago.de === "tolatino";', 'deTL = true;', true],
  ['viajeSoloDelRepartidor', 'control: otro texto de «ya no está»', T, 'E2("Vuelve a tu turno.", "Go back to your shift.")', 'E2("Regresa a tu turno.", "Go back to your shift.")', false],
  // B1 · punto 7 de la revisión: (a) la base de otro, (b) commit en el finally, (c) DDL confirmado.
  ['pruebaConfirmaSoloEnSuBase', '(b) dlv9w7 confirma en su finally', DLV, 'if (X) await X.cerrar().catch(', "if (X) await X.C.query('commit'); if (X) await X.cerrar().catch(", true],
  ['pruebaConfirmaSoloEnSuBase', '(b) dlv9w7 sin X.cerrar() en su finally', DLV, 'if (X) await X.cerrar().catch(', 'if (X) await X.C.end().catch(', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) una prueba se conecta con process.env.DATABASE_URL', REP, 'new Client({ connectionString: ENT.DBURL })', 'new Client({ connectionString: process.env.DATABASE_URL })', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) entorno.cjs copia la DATABASE_URL de la salida por defecto en un worktree', ENV, " && !(k === 'DATABASE_URL' && EN_WORKTREE && SALIDA_POR_DEFECTO)", '', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) urlDeLaBase deja pasar el puerto de la base de siempre', BE, 'if (enWorktree && cont !== POR_DEFECTO && puerto === PUERTO_POR_DEFECTO) {', 'if (false) {', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) urlDeLaBase sin PRUEBAS_DB_CONT en un worktree', BE, '    contenedorDeLaBase(env, enWorktree);   // lanza', '    return url;   // lanza', true],
  ['pruebaConfirmaSoloEnSuBase', '(a) servir.sh vuelve a :3100 en un worktree', 'pruebas/servir/servir.sh', '--sh --servir)" || exit 2', '--sh)" || exit 2', true],
  ['pruebaConfirmaSoloEnSuBase', '(c) preparar() reemplaza driver_indep_requisitos y confirma', EP, "  await C.query(`create or replace function driver_indep_requisitos", "  await C.query('commit');\n  await C.query(`create or replace function driver_indep_requisitos", true],
  ['pruebaConfirmaSoloEnSuBase', '(c) una prueba crea una función y no la quita', REP, 'new Client({ connectionString: ENT.DBURL });', "new Client({ connectionString: ENT.DBURL });\n  const nueva = () => C.query(`create or replace function tl_prueba_9w7b() returns int language sql as $$ select 1 $$`);", true],
  ['pruebaConfirmaSoloEnSuBase', '(c) apaga un trigger y no lo prende', 'pruebas/e2e/com5g.cjs', ' alter table coupon_redemptions enable trigger coupon_redemptions_guardia;`', '`', true],
  ['pruebaConfirmaSoloEnSuBase', 'control: el finally comenta el commit', DLV, 'if (X) await X.cerrar().catch(', "// X.C.query('commit') nunca aquí\n    if (X) await X.cerrar().catch(", false],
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
