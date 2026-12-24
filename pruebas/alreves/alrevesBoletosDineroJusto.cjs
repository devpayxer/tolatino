// Prueba al revés de boletosDineroJusto (23 dic; guardianes/fragmentos/boletos-dinero-justo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo
// queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/evt-equipo-dinero.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'boletosDineroJusto', L = 'apps/web/lib/', A = 'apps/web/app/', MG = 'packages/db/migrations/', LIQ = require('../lib/ultima-fn.cjs').archivoUltimaFn('evt_liq_calc');
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'boletos.ts', '    if (p) await (await import("./cobros")).dejarPredeterminada(c, p.uid, p.pm);', '', 'queda predeterminada'], // el fallo real (EVT-11)
  [L + 'boletos.ts', '    if (p) await (await import("./cobros")).dejarPredeterminada(c, p.uid, p.pm);', '    if (p) await c.query(`update payment_methods set is_default = (stripe_pm_id = $2) where user_id = $1`, [p.uid, p.pm]);', 'una sola copia'],
  [L + 'boletos-admin.ts', 'count(o.id)::int as ordenes', 'coalesce(sum(p.fee_cents), 0)::int as otra, count(o.id)::int as ordenes', 'sale del libro'], // el fallo real (EVT-8)
  [LIQ, 'where v.payment_id = p.id and not v.keep_transfer and v.lines_of is null', 'where v.payment_id = p.id and v.lines_of is null', "y no la cortesía de To'Latino"],
  [LIQ, 'exists (select 1 from viva v where v.id = r.id or v.lines_of = r.id)', 'exists (select 1 from viva v where v.id = r.id)', 'también con su devolución de otra vez'],
  [LIQ, 'least(case when sobra then amt else sin_saldo end, amt - dev0 - lost2)', '0', 'anulados sin saldo'],
  [LIQ, 'case when lost > 0 then lost + nuestro else 0 end', 'lost', 'con una disputa perdida'],
  [LIQ, "t.status in ('valid', 'used') and d.status = 'cancelled')", "t.status in ('valid', 'used') and (d.status = 'cancelled' or e.status = 'cancelled'))", 'la FECHA cancelada, no el evento'],
  [LIQ, "d.id = fid and d.status = 'cancelled') as cx", "d.id = fid and d.status <> 'live') as cx", 'la FECHA cancelada, no el evento'],
  [L + 'boletos-devolucion-equipo.ts', 'p.st === "confirmed" && !p.disp && !p.duda && p.resto > 0', 'p.st === "confirmed" && p.resto > 0', 'no puede estar en disputa'],
  [L + 'boletos-devolucion-equipo.ts', '  if (mios.length > 1 && mios.some((p) => p.disp)) return { planes: [], aviso: NADA_DISPUTA };\n', '', 'no puede estar en disputa'],
  [L + 'boletos-devolucion-equipo.ts', '${QUEDA_EQUIPO} as resto', '(p.amount_cents - p.refunded_cents)::int as resto', 'la misma cuenta'],
  [L + 'boletos-despues.ts', 'x.por === "admin" ? EN_CAMINO : DEVUELTO_EN_DUDA', 'EN_CAMINO', 'que Stripe pudo hacer ya'],
  [L + 'boletos-ventana.ts', '`(cobro_en_duda(p.id) is not null)`', '`false`', 'que Stripe pudo hacer ya'],
  [L + 'boletos-ventana.ts', '`cobro_tope_equipo(p.id)`', '`p.amount_cents`', 'que Stripe pudo hacer ya'],
  [L + 'boletos-despues.ts', '    if (o.pid) await c.query(\n      `insert into ticket_refund_lines', '    if (o.pid) void (\n      `insert into refund_lines', 'su línea en $0'],
  [L + 'boletos-devolucion-equipo.ts', "where r.id = $1::bigint and r.status = 'done' limit 1", 'where r.id = $1::bigint limit 1', 'solo cuando el dinero salió'],
  [L + 'cobros.ts', '  if (h.caso && !equipo) await', '  if (h.caso) await', 'se avisa una vez'],
  [L + 'cobros.ts', "stripe_pm_id = $2 and status = 'active')`, [userId, pm]", 'stripe_pm_id = $2)`, [userId, pm]', 'solo una tarjeta viva'],
  [MG + '0818_boletos_quien_paga_la_devolucion.sql', "if new.initiated_by <> 'admin' or new.actor_id is null then", 'if new.actor_id is null then', 'solo la pide una persona del equipo'],
  [L + 'boletos-devolucion-equipo.ts', 'await mirar(c, opId, true)', 'await mirar(c, opId, false)', 'con las órdenes y sus cobros bloqueados'],
  [L + 'boletos-devolucion-equipo.ts', 'p.k === e.modo && p.huella === e.huella', 'p.k === e.modo', 'con las órdenes y sus cobros bloqueados'],
  [L + 'boletos-devolucion-equipo.ts', 'conservar: plan.k === "cortesia"', 'conservar: plan.k !== "normal"', "solo la cortesía la paga"],
  [L + 'boletos-devolucion-equipo.ts', ' || centavos > plan.monto', '', 'no pasa de lo que queda cobrado'],
  [L + 'boletos-devolucion-equipo.ts', 'if (!rep || rep.iguales) {', 'if (mios.length) {', 'es el repetido'],
  [L + 'boletos-devolucion-equipo.ts', 'num: o.num, que: d.que }', 'num: o.num, que: "" }', 'la misma frase'],
  [A + 'admin/acciones-colas.ts', '    if (q.okind === "tickets") {', '    if (q.okind === "tickets" && elec) {', 'Colas: una orden de boletos'], // el fallo real (el dinero del organizador, sin mirar)
  [L + 'soporte-equipo.ts', '        if (deBoletos && !elec) return', '        if (deBoletos && cents < 0) return', 'Soporte: una orden de boletos'],
  [L + 'boletos-ventana.ts', 'coalesce(min(z.starts_at), d.starts_at)', 'coalesce(max(z.starts_at), d.starts_at)', 'el primero de SUS días'],
  [L + 'boletos-despues.ts', 'const CANCELAR_HASTA = `${INICIO_BOLETO} - ', 'const CANCELAR_HASTA = `d.starts_at - ', 'desde la fecha de la orden'], // el fallo real (S-61)
  [L + 'boletos-despues.ts', '      if (tarde) throw no(', '      if (tarde && !sel.length) throw no(', 'el plazo de CADA boleto elegido'],
  [L + 'boletos-despues.ts', '$9, ${TRANSFERIR_HASTA} from tickets t', '$9, d.starts_at from tickets t', 'transferir mira el plazo del boleto'],
  [L + 'boletos-ventana.ts', "`(cobro_en_duda(p.id) is not distinct from 'camino')`", '`false`', 'que Stripe pudo hacer ya'], // qué es estar en duda lo cuida unaSolaCuentaDeLoDevuelto (0612)
  [L + 'boletos-despues.ts', '  if (cobro?.duda && !cobro.disp', '  if (false && cobro?.duda && !cobro.disp', 'que Stripe pudo hacer ya'], // el fallo real: se contaba dos veces y a la persona le volvía de menos
  [L + 'boletos-devolucion-equipo.ts', '  if (L.some((p) => p.op === opId && p.duda && !p.disp)) return { planes: [], aviso: EN_DUDA };\n', '', 'que Stripe pudo hacer ya'],
  [L + 'cobros.ts', 'return !!(await qAcceso({ sistema: "cobros" }, `select 1 from refunds r join payments p', 'return !!(await db().query(`select 1 from refunds r join payments p', 'declarando quién'], // el fallo real: con el rol de la app siempre decía que no
  [L + 'boletos-devolucion-equipo.ts', 'const vale = (p: Cobro) => p.st === "confirmed" && p.validos > 0;', 'const vale = (p: Cobro) => p.resto > 0;', 'sigue valiendo'],
  [L + 'boletos-devolucion-equipo.ts', '${vale(p) ? " y el boleto sigue valiendo" : ""}', ' y el boleto sigue valiendo', 'sigue valiendo'],
  [A + 'admin/Colas.tsx', ', c.elegir?.items.find((x) => x.k === elegido)?.dice].filter', '].filter', 'antes de confirmar'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
