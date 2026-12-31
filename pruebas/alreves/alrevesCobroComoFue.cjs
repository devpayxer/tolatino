// Prueba al revés de cobroComoFue (25 dic; guardianes/fragmentos/cobro-como-fue.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/guardar-con-retencion.cjs, cobro-dicho.cjs y no-se-entrega-sin-cobro.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cobroComoFue', L = 'apps/web/lib/', D = L + 'cobro-dicho.ts', O = L + 'otra-tarjeta.ts', M = L + 'mercado.ts', A = L + 'apartados.ts', B = L + 'barrido.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'viajes.ts', 'await gd.tomar(suya);', '', 'se deja en la guardia'],
  [O, 'await gd.tomar(suya);', '', 'se deja en la guardia'],
  [L + 'envios.ts', 'await cobrarYDecir(opId, () => cobrarOperacion(opId), (d) =>', 'await cobrarOperacion(opId); await (async (f: (d: never) => unknown) => f(null as never))((d) =>', 'va por cobrarYDecir'],
  [L + 'evento-privado.ts', 'await porDecir(c, opId);', '', 'deja la marca porDecir'],
  [D, 'depositoCobrado(p) ? "cobrado" : p === "held" ? "despues"', 'p === "held" || depositoCobrado(p) ? "cobrado" : p === "held" ? "despues"', 'sale de la base'],
  [D, '  if (e === "despues") return;\n', '', 'se dice una vez'],
  [D, 'unaVez = `cobro_si:${o.pid}`', 'unaVez = undefined', 'se dice una vez'],
  [B, '["retencionesVivas", async () => (await import("./cobro-dicho")).vigilarRetenciones()],', '', 'el barrido vigila'],
  [B, '["cobrosPorDecir", async () => (await import("./cobro-dicho")).barrerCobrosPorDecir()],', '', 'el barrido vigila'],
  [M, 'if (falla && !nadie) await quedaPorDecir(opId)', 'if (false) await quedaPorDecir(opId)', 'se dice y se reintenta'],
  [M, 'if (paso === "listo" || paso === "camino" || paso === "entregado") {', 'if (paso === "listo" || paso === "camino") {', 'no pasa a listo ni se entrega'],
  [A, 'if (mu.muerta) return {', 'if (false) return {', 'no se envía'],
  [A, 'if (d.e === "nunca" && (await noSalio(x.op, negocio)))', 'if (false && (await noSalio(x.op, negocio)))', 'no se envía'],
  [D, '    if (!codigo) continue;\n', '', 'no es un «no»'],
  [D, 'if (!r) return void (await enUnRato(x.id));', 'if (!r) return void (await pasarela.liberar(x.pi));', 'no mueve dinero'],
  [D, 'alertarOReabrir("hold_stuck", `cobrar:${p.id}`', 'alertarOReabrir("hold_stuck", `cobrar:${p.pi}`', 'una alerta por cobro'],
  [O, 'if (!v.vale) {', 'if (false) {', 'el monto visto'],
  [O, '      if ((await vieja(p, x.o)).e !== "liberada") { await c.query("rollback"); return EN_REVISION; }\n', '', 'la de antes suelta'],
  [O, "and status = 'held' and stripe_payment_intent = $10`", 'and $10::text is not null`', 'el mismo renglón'],
  [O, '|| M.length !== x.P.length) return no(', ') return no(', 'ninguna retención sigue viva'],
  [O, 'if (!pn.ok) {', 'if (false) {', 'que ya no puede cobrar'],
  [L + 'stripe-eventos.ts', 'if (vivo.rowCount) return null;', '', 'el aviso de Stripe'],
  [L + 'stripe-eventos.ts', "and o.stage = 'delivered' and not", "and (o.stage = 'delivered' or o.stage = 'picked_up') and not", 'se le quita a su barrido'], // se queda retenido y nadie lo pasa a la caja
  [L + 'stripe-eventos.ts', " or ${HECHO_POR_COBRAR_SQL})", ')', 'se le quita a su barrido'], // S-150, el fallo real
  [L + 'stripe-eventos.ts', "or p.kind in ('full', 'extra') and o.kind = 'market_order' and not o.mayoreo", '', 'se le quita a su barrido'],
  [L + 'stripe-eventos.ts', 'if (H) await (await import("@/lib/cobros")).alertarNoSeCobra(', 'if (H) await (async (..._: unknown[]) => 0)(', 'se suelta sin su alerta'],
  [L + 'stripe-eventos.ts', 'if ((await c.query(RENTA_POR_COBRAR_SQL, [String(o.id)])).rowCount) return null;', '', 'la renta con su cierre fijado'],
  [L + 'dinero-alertas.ts', "y.kind = 'hold' and y.status = 'done' and y.stage = 'picked_up'", "y.kind = 'nada' and y.status = 'done' and y.stage = 'picked_up'", 'en la vuelta siguiente'], // el fallo real
  [L + 'dinero-alertas.ts', "z.kind in ('full', 'deposit', 'extra') and z.failure_code in", "z.kind in ('nada') and z.failure_code in", 'se cierra sola al soltarse'],
  [D, "and status = 'held' and stripe_payment_intent = $3`", "and status = 'held' and $3::text is not null`", 'en su propia retención'],
  [L + 'cobros.ts', "where id = $1 and status = 'held' and stripe_payment_intent = $3`", "where id = $1 and $3::text is not null`", 'en su propia retención'],
  [L + 'layaway.ts', "and seq = $2 and status in ('held', 'captured')`, [x.op, s.seq])).rowCount", "and seq = $2 and status = 'held'`, [x.op, s.seq])).rowCount", 'no se cobra otra vez en la tienda'],
  [L + 'estimados.ts', "and not (${NO_MUERTA}) then 'released'", "and false then 'released'", 'no cuenta como retenido'],
  [L + 'estimados.ts', "status = 'held' and ${NO_MUERTA}", "status = 'held'", 'no cuenta como retenido'],
  [L + 'estimados.ts', 'p.viva ? Math.min(resto, p.held) : 0', 'Math.min(resto, p.held)', 'no cuenta como retenido'],
  [L + 'estimados.ts', "o.status = 'confirmed' and (coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL} or exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status = 'pending' and h.sent_at is not null))", "o.status = 'confirmed'", 'no se renueva'],
  [L + 'estimados.ts', '.avisarSinCobro(opId, { pid: p.id, pi: p.pi, monto: p.t })', '.quitarNada(opId)', 'se les dice a los dos'],
  [L + 'renovar-retencion.ts', ' and not ($2::boolean and coalesce(failure_code', ' and not (false and coalesce(failure_code', 'no cuenta como retenido'],
  [L + 'deposito-tope.ts', " and coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL}\n                         and not exists", ' and not exists', 'no cuenta como retenido'],
  [L + 'deposito-tope.ts', " and coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL}\n      and not exists", ' and not exists', 'no cuenta como retenido'],
  [L + 'cita-cuenta-db.ts', "p.kind <> 'deposit' and p.status = 'held' and coalesce(p.failure_code, '') <> all($3::text[])", "p.kind <> 'deposit' and p.status = 'held'", 'no cuenta como retenido'],
  [L + 'inscripciones.ts', '"biz_insc_cx", { dinero: conSin(', '"biz_insc_cx", { dinero: ((x: Bi, _: Bi) => x)(', 'no le llega el monto'],
  [O, 'and ${CON_CARGOS_SQL}`, [x.o.id])).rowCount)', 'and false`, [x.o.id])).rowCount)', 'no pasa a la tienda'],
  [O, 'and ${YA_COBRADO_SQL} limit 1`, [x.o.id])).rowCount)', 'and false limit 1`, [x.o.id])).rowCount)', 'no se cobra en la tienda'],
  [L + 'avisos.ts', 'await avisar(u.id, laDe(u.id, u.cobros), u.cobros ? v : sinCobros(v), {', 'await avisar(u.id, laDe(u.id, u.cobros), v, {', 'no le llega el monto'],
  [L + 'avisos.ts', "array['all', 'pay']) as cobros", "array['all', 'pay', 'ord']) as cobros", 'no le llega el monto'],
  [D, 'sin: { es: " El cobro ya está confirmado."', 'sin: { es: ` Se cobraron ${m}.`', 'no le llega el monto'],
  [D, 'num: deQue(o), dice: { es: `el banco', 'num: o.num, dice: { es: `el banco', 'no le llega el monto'],
  [L + 'noche-reservas.ts', ', sin: { es: " El cobro ya está confirmado.", en: " The payment is confirmed." }', '', 'no le llega el monto'],
  [L + 'inscripciones.ts', '...(r && tpl.endsWith("_din") ? { num: await solicitudDe(o.id) } : {})', '', 'no le llega el monto'],
  [O, 'num: await deQueEs(o.id), dice:', 'num: o.num, dice:', 'no le llega el monto'],
  [A, '.faltaTarjeta({ negocio }, numero) > 0 : false }', '.faltaTarjeta({ negocio }, numero) : 0 }', 'no le llega el monto'],
  ['packages/db/migrations/1378_cobro_dicho.sql', '{"es":"Cobro confirmado"', '{"es":"Cobro de {monto} confirmado"', 'no le llega el monto'],
];
let bien = 0;
for (const [f, a, b, msg, veces = 1] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== veces) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
