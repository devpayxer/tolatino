// Prueba al revés del encargo 9w-12m1 (6 dic; el dinero del reparto y del Mandao, cierre de lo bajo de 9w-12j1/j2/j4): la propina de «Entregado» se cobra
// después de contestar aunque el asiento del viaje lance (propinaEnSegundoPlano); la alerta asiento-viejo va desde la marca de la última vuelta, no en una
// franja fija (redDelLibroSinHuecos); la propina sin viaje se suelta en la base a los 7 días (propinaSinViajeSeSuelta); el candado de tramo con cupo por
// proceso (candadoDeTramoConCupo); el filtro «repartidor» de las alertas, por índice (alertasDelRepartidorPorIndice); y la vuelta sin pago verificado con la
// ida en marcha se cancela sola (mandaoVueltaSinPagoSeCancela). Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo
// caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa con dinero, de punta
// a punta en pruebas/e2e/din9w12m1.cjs.
// Uso: node pruebas/alreves/alreves9w12m1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RD = 'apps/web/lib/repartidor-dinero.ts', O = 'apps/web/lib/repartidor-ofertas.ts', DA = 'apps/web/lib/dinero-alertas.ts', M = 'apps/web/lib/mandao-cliente.ts';
const MIG = 'packages/db/migrations/0300_reparto_dinero_cierre_12m1.sql';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) Si el asiento del viaje lanza en el toque, la propina no espera al barrido.
  ['propinaEnSegundoPlano', 'asienta ANTES de registrar lo de después (si lanza, la propina espera al barrido)', RD, '  if (o.luego) {\n    o.luego(async () => {', '  if (o.luego) {\n    const n = await asentarSiToca(t);\n    o.luego(async () => {', true],
  ['propinaEnSegundoPlano', 'con `luego` ya no asienta lo capturado al contestar', RD, '    });\n    return asentarSiToca(t);\n  }', '    });\n    return 0;\n  }', true],
  ['propinaEnSegundoPlano', 'control: otro comentario sobre lo de después', RD, 'la propina igual se cobra al contestar (y lo de después', 'la propina se cobra igual al contestar (y lo de después', false],
  // (2) La alerta asiento-viejo desde la marca de la última vuelta.
  ['redDelLibroSinHuecos', 'la franja vuelve a ser fija (con el barrido parado más de 2 días, cruza sin alerta)', RD, "least(coalesce((select m.hasta from reparto_barrido_marca m where m.k = 'asiento_viejo'), now() - interval '16 days'),\n      now() - interval '16 days')", "(now() - interval '16 days')", true],
  ['redDelLibroSinHuecos', 'la marca salta lo que falló (no se vuelve a mirar)', RD, 'catch (e) { if (x.en < marcaHasta) marcaHasta = x.en; throw e; }', 'catch (e) { throw e; }', true],
  ['redDelLibroSinHuecos', 'la marca no se guarda', RD, "update reparto_barrido_marca set hasta = $1::timestamptz where k = 'asiento_viejo'", "select $1::timestamptz", true],
  ['redDelLibroSinHuecos', 'la marca salta al final aunque la vuelta saliera llena', RD, 'let marcaHasta = viejos.length < 50 ? mv.hasta : viejos[viejos.length - 1]!.en;', 'let marcaHasta = mv.hasta;', true],
  ['redDelLibroSinHuecos', 'control: otro tope de la vuelta', RD, "'asiento-viejo:' || c.id) order by c.captured_at, c.id limit 50", "'asiento-viejo:' || c.id) order by c.captured_at, c.id limit 40", false],
  // (3) La propina sin viaje, «released» en la base cuando Stripe ya la soltó.
  ['propinaSinViajeSeSuelta', 'se suelta antes de que Stripe la suelte (decide por el fundador)', RD, 'export const PROPINA_RETENIDA_DIAS = 7;', 'export const PROPINA_RETENIDA_DIAS = 2;', true],
  ['propinaSinViajeSeSuelta', 'se suelta cualquier propina retenida (no solo la sin viaje)', RD, "\n       and exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'propina-sin-viaje:' || c.id)", '', true],
  ['propinaSinViajeSeSuelta', 'la que Stripe no suelta se reintenta en cada vuelta', RD, "set failure_code = 'soltar:dejada' where id = $1::bigint and status = 'held' and failure_code is null`, [x.id]);", "set updated_at = now() where id = $1::bigint`, [x.id]);", true],
  ['propinaSinViajeSeSuelta', 'la alerta no se cierra', RD, 'cerrarAlertaSola("gateway_review", `propina-sin-viaje:${x.id}`', 'alertar("gateway_review", `propina-sin-viaje:${x.id}`', true],
  ['propinaSinViajeSeSuelta', 'se cobra en vez de soltarse', RD, 'if (await soltarCobro(x.id)) {', 'if (await cobrarPropina(x.id, x.id, x.id)) {', true],
  ['propinaSinViajeSeSuelta', 'control: otro texto en la nota de cierre', RD, 'la retención se soltó; la propina no se cobró a nadie.', 'la retención se soltó y la propina no se cobró a nadie.', false],
  // (4) El candado de tramo con cupo (el pool no se agota).
  ['candadoDeTramoConCupo', 'sin tope de llamadas a la vez (10 agotan el pool)', O, 'export const CANDADO_TRAMO_MAX = 3;', 'export const CANDADO_TRAMO_MAX = 10;', true],
  ['candadoDeTramoConCupo', 'sin turno: toma la conexión directo', O, 'if (!(await cupoDeCandado(fin))) {', 'if (!(await Promise.resolve(true))) {', true],
  ['candadoDeTramoConCupo', 'el turno no se devuelve si lanza', O, '  } finally { soltarCupo(); }\n}', '  } finally { }\n  soltarCupo();\n}', true],
  ['candadoDeTramoConCupo', 'el que espera su turno no se despierta', O, '  enEspera.shift()?.();\n', '', true],
  ['candadoDeTramoConCupo', 'la espera del turno sin tope', O, '    if (ms <= 0) return false;\n', '', true],
  ['candadoDeTramoConCupo', 'control: otro texto en el registro', O, 'tramos ya se están soltando hace más de', 'tramos se están soltando hace más de', false],
  // (5) El filtro «repartidor» de las alertas, por índice.
  ['alertasDelRepartidorPorIndice', 'el filtro vuelve tras un parámetro «is false or» (no usa el índice)', DA, '${solo === "repartidor" ? `and ${SOLO_REPARTIDOR}` : ""}', 'and ($6::boolean is false or ${SOLO_REPARTIDOR})', true],
  ['alertasDelRepartidorPorIndice', 'el índice con otra expresión', 'packages/db/migrations/0303_indices_cierre_12n2.sql', "captura-tramo):[0-9]{1,18}$' or (kind", "captura-tramo|otra):[0-9]{1,18}$' or (kind", true],
  ['alertasDelRepartidorPorIndice', 'la expresión cambia y el índice no', DA, "export const SOLO_REPARTIDOR = `(a.subject_id ~ '^(leg_charge_refunds|driver_payout_reversals|captura-tramo):", "export const SOLO_REPARTIDOR = `(a.subject_id ~ '^(leg_charge_refunds|driver_payout_reversals|captura-tramo|otra):", true],
  ['alertasDelRepartidorPorIndice', 'la lista ya no va en el orden del índice', DA, 'order by a.id desc limit $4::int', 'order by a.at desc limit $4::int', true],
  ['alertasDelRepartidorPorIndice', 'control: otro comentario en la migración', MIG, 'recorría TODAS las alertas con una expresión regular', 'recorría todas las alertas con una expresión regular', false],
  // (6) La vuelta sin pago verificado con la ida en marcha.
  ['mandaoVueltaSinPagoSeCancela', 'la vuelta sin pago solo se suelta (queda programada sin dinero)', M, 'IDA_EN_MARCHA.has(uno.s)', 'uno.s === "delivered"', true],
  ['mandaoVueltaSinPagoSeCancela', 'cancela la ida en vez de la vuelta', M, '[suyo.id, NOTA_VUELTA]', '[uno.id, NOTA_VUELTA]', true],
  ['mandaoVueltaSinPagoSeCancela', 'la ida sin repartidor cuenta como en marcha', M, 'new Set<string>(["searching", "offered", "accepted"', 'new Set<string>(["no_driver", "searching", "offered", "accepted"', true],
  ['mandaoVueltaSinPagoSeCancela', 'cancela la vuelta aunque tenga su retención', M, "\n        && !(await c.query(`select 1 from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [suyo.id])).rowCount) {", ') {', true],
  ['mandaoVueltaSinPagoSeCancela', 'no se avisa a quien pidió', M, 'avisar(r.uid, "mandao_vuelta_sin_pago"', 'void (r.uid, "mandao_vuelta_sin_pago"', true],
  ['mandaoVueltaSinPagoSeCancela', 'falta la plantilla del aviso', MIG, "('mandao_vuelta_sin_pago', 'tx'", "('mandao_vuelta_sin_pag0', 'tx'", true],
  ['mandaoVueltaSinPagoSeCancela', 'control: otra nota del tramo', M, 'El banco pidió verificar el pago de la vuelta y no se confirmó', 'El banco pidió confirmar el pago de la vuelta y no se confirmó', false],
  // Revisión de 9w-12m1 (Sonnet): la carrera con quien confirma, la marca entre dos barridos y el aviso que se pierde si el proceso muere.
  ['mandaoVueltaSinPagoSeCancela', 'el cobro pendiente se lee sin tomar su fila (la confirmación en medio deja retenido lo cancelado)', M, "\n        for update of c`, [id, k.op])).rows[0];", "`, [id, k.op])).rows[0];", true],
  ['mandaoVueltaSinPagoSeCancela', 'tras morir el proceso, la vuelta ya cancelada no vuelve a avisar', M, 'suyo.s === "cancelled" && await porEsto(suyo, NOTA_VUELTA)', 'suyo.s === "cancelled" && false', true],
  ['mandaoVueltaSinPagoSeCancela', 'tras morir el proceso, el Mandao ya cancelado no vuelve a avisar', M, 'L.every((l) => l.s === "cancelled") && await porEsto(uno, NOTA)', 'L.every((l) => l.s === "cancelled") && false', true],
  ['mandaoVueltaSinPagoSeCancela', 'la reentrada toma cualquier cancelación por esta (no la de su nota)', M, "e.to_status = 'cancelled' and e.note = $2", "e.to_status = 'cancelled' and $2::text is not null", true],
  ['mandaoVueltaSinPagoSeCancela', 'el aviso de la vuelta va después de soltar (si muere en medio, se pierde)', M,
    '    await avisar(r.uid, "mandao_vuelta_sin_pago", { numero: r.numero }, { href: `/mandao?n=${r.numero}`, unaVez: `mdo-vuelta-verif:${r.op}` }).catch(() => undefined);\n    await soltar(r.tramo).catch(() => null);\n    await soltarCobro(id).catch(() => false);',
    '    await soltar(r.tramo).catch(() => null);\n    await soltarCobro(id).catch(() => false);\n    await avisar(r.uid, "mandao_vuelta_sin_pago", { numero: r.numero }, { href: `/mandao?n=${r.numero}`, unaVez: `mdo-vuelta-verif:${r.op}` }).catch(() => undefined);', true],
  ['mandaoVueltaSinPagoSeCancela', 'control: la reentrada mira con otro tope', M, "e.note = $2 limit 1`", "e.note = $2 limit 2`", false],
  ['redDelLibroSinHuecos', 'la marca se guarda sin compararla con la leída (dos barridos a la vez se la pisan)', RD, " and hasta is not distinct from $2::timestamptz`, [marcaHasta, mv.leida]", "`, [marcaHasta]", true],
  ['redDelLibroSinHuecos', 'la marca leída no se guarda para compararla', RD, "from reparto_barrido_marca m where m.k = 'asiento_viejo') as leida", "from reparto_barrido_marca m where m.k = 'asiento_viejo' limit 0) as leida", true],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
