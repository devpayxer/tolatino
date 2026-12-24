// Prueba al revés del guardián apartadoPagado (22 dic, Productos P-1: pagar en línea lo que se recoge en la tienda).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([apartadoPagado]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'apartadoPagado';
const A = 'apps/web/lib/apartados.ts', P = 'apps/web/app/panel/acciones-apartados.ts', RT = 'apps/web/app/panel/acciones-retail.ts', M = 'packages/db/migrations/0540_tiendas_pago_recoger.sql', M1 = 'packages/db/migrations/0541_avisos_pago_recoger.sql';
const casos = [
  // Quién lo ofrece: sin su interruptor, sin su ciudad, sin la tarjeta; aceptar «pago» sin que se ofrezca; combinado con envío.
  [G, A, " and r.pay_pickup and flag_en_ciudad('tiendas.pago_recoger', b.city_id)", " and flag_en_ciudad('tiendas.pago_recoger', b.city_id)"],
  [G, A, " and flag_en_ciudad('tiendas.pago_recoger', b.city_id)", ''],
  [G, A, 'return !!r && (await (await import("./cobros")).tarjetaDe(negocio)).on;', 'return !!r;'],
  // Sin el candado por persona: dos toques a la vez con la misma clave.
  [G, A, "    await c.query(`select pg_advisory_xact_lock(hashtextextended('apartar:' || $1::text, 0))`, [userId]);\n", ''],
  [G, A, 'if (conPago && !o.pagoLinea) return no(', 'if (false) return no('],
  [G, A, 'if (conPago && ship) return no(', 'if (false) return no('],
  // Un importe del teléfono; más de 6 días; el total visto sin comparar.
  [G, A, 'pago?: { pm: string } | null;', 'pago?: { pm: string; total: number } | null;'],
  [G, A, 'export const RETENCION_MAX_DIAS = 6;', 'export const RETENCION_MAX_DIAS = 9;'],
  [G, A, 'if (conPago && !retencionCabe(cuando!.seg)) return no(', 'if (false) return no('],
  [G, A, 'if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };', ''],
  [G, A, '    if (!vio.vale) { await ponerAcceso(c, { usuario: userId }); await (await import("./cobros")).soltarVerificacionVieja(c, userId, f.clave); }', ''],
  [G, A, '{ total: cta.total, ...(cuo', '{ total: Number(f.visto), ...(cuo'],
  // El cobro: antes de entregar o ya en la caja; más de lo retenido; lo incierto como un «no»; sin alerta.
  [G, A, "\n          and not (coalesce(o.details->>'como', '') = 'pagado' and (o.pay_mode is distinct from 'app' or o.status <> 'done' or o.stage <> 'picked_up'))`", '`'],
  [G, A, 'const monto = Math.min(p.tot, p.held);', 'const monto = p.held;'],
  [G, A, 'cob.capturaSinRespuesta({ ok: false, codigo }) ? "sin_respuesta" : "rechazado"', '"rechazado"'],
  [G, A, 'if (!mostrador && cob.CAPTURA_TERMINAL.has(codigo)) await cob.alertarNoSeCobra(opId, p.id, monto, codigo);', ''],
  // El barrido cobra lo que ya se paga en la caja; reintenta sin fin.
  [G, A, "(o.pay_mode is distinct from 'local' and (o.stage in ('on_the_way', 'delivered') or (o.stage = 'picked_up' and o.status = 'done'))) as cobra", "(o.stage in ('on_the_way', 'delivered') or o.stage = 'picked_up') as cobra"],
  [G, A, "o.status in ('confirmed', 'done') and (o.pay_mode is distinct", "(o.pay_mode is distinct"],
  [G, A, "a.subject_id = 'cobrar:' || p.id::text", "a.subject_id = 'otra:' || p.id::text"],
  // Entregar: sin candado, sin código, sin tope, sin contar, con identificación a cualquier hora, por el camino de la caja, cobrar sin entregar.
  [G, A, "and pay_mode = 'app' and details->>'como' = 'pagado' for update`", "and pay_mode = 'app' and details->>'como' = 'pagado'`"],
  [G, A, 'select cliente, intentos as n from delivery_codes where operation_id = $1::bigint for update', 'select cliente, intentos as n from delivery_codes where operation_id = $1::bigint'],
  [G, A, 'if (!codigo) return no(', 'if (false) return no('],
  [G, A, 'if (!k || k.n >= max) return', 'if (!k) return'],
  [G, A, 'set intentos = intentos + 1', 'set intentos = intentos'],
  [G, A, 'if (!o.ya) return no(', 'if (false) return no('],
  [G, A, 'if (a?.que === "recogio" && x.pagado) return entregarPagado(', 'if (a?.que === "recogio" && x.pagado && x.caja) return entregarPagado('],
  [G, A, "mode = 'pickup' and not (coalesce(details->>'como', '') = 'pagado' and pay_mode = 'app')`", "mode = 'pickup'`"],
  // A la caja: con cualquier «no» o sin mirar si resultó cobrada; sin releer el cobro; sin condición.
  [G, A, 'if (q.r === "rechazado") {', 'if (q.r !== "cobrado") {'],
  [G, A, 'if (s.e !== "cobrada") await pasarACaja(', 'await pasarACaja('],
  [G, A, "and kind = 'full' order by id desc limit 1 for update`, [op]", "and kind = 'full' order by id desc limit 1`, [op]"],
  [G, A, "and (status = 'done' and stage = 'picked_up' or status = 'confirmed' and $2 = 'released') and pay_mode = 'app' and details->>'como' = 'pagado'\n        returning", 'returning'],
  // El candado del cobro, antes que el de la operación (el interbloqueo del 22 dic), al entregar un apartado y un encargo.
  [G, A, "await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by id for update`, [x.op]);", ""],
  [G, 'apps/web/lib/apartados-encargo.ts', "await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by id for update`, [x.op]);", ""],
  [G, 'apps/web/lib/encargos.ts', 'await tomarCobro(c, numero);', ''],
  [G, 'apps/web/lib/encargos.ts', 'await tomarCobro(c, x.numero);', ''],
  // Lo retenido ya soltado se entrega como pagado; el barrido se cruza con el mostrador o reabre lo que ya se llevaron; el barrido central no lo busca.
  [G, A, 'if (!pg || pg.st === "released") { suelta = true;', 'if (!pg) { suelta = true;'],
  [G, A, 'if (q.r === "ya") await pasarACaja(', 'if (false) await pasarACaja('],
  [G, A, "o.done_at > now() - interval '2 minutes')", 'false)'],
  [G, A, 'if (x.tarde) await cob.alertarNoSeCobra(', 'if (false) await cob.alertarNoSeCobra('],
  [G, 'apps/web/lib/barrido.ts', "where o.kind = 'hold' and o.status = 'done' and o.pay_mode = 'app'", "where o.kind = 'gift' and o.status = 'done' and o.pay_mode = 'app'"],
  // El código: para cualquiera, en la lectura que comparte el panel, en el panel, en un evento, en la auditoría, en una plantilla.
  [G, A, "where o.id = $1::bigint and o.user_id = $2::uuid and o.kind = 'hold'", "where o.id = $1::bigint and $2::uuid is not null and o.kind = 'hold'"],
  [G, A, 'o.stage as etapa,\n', "o.stage as etapa, (select dc.cliente from delivery_codes dc where dc.operation_id = o.id) as codigo,\n"],
  [G, A, 'cliente: x.cliente ?? "Cliente", recoger };', 'cliente: x.cliente ?? "Cliente", recoger, codigo: await codigoDelCliente(x.op, x.uid) };'],
  [G, A, '{ es: "Lo recogió · con su código · pagado en línea"', '{ es: `Lo recogió · con su código ${codigo} · pagado en línea`'],
  [G, P, '...(a.que === "recogio" && a.identificacion === true ? { con: "identificacion" } : {})', '...(a.que === "recogio" ? { con: a.codigo } : {})'],
  [G, P, 'await accesoPanel(id, "ord")', 'await accesoPanel(id)'],
  [G, M1, 'Tu código para recogerlo está en la app.', 'Tu código es {codigo}.'],
  // El impuesto: del artículo, de una sola ciudad, recalculado sin la marca; la función pisada o con un valor supuesto.
  [G, A, 'tasa_articulo(i.id, coalesce(', 'coalesce(i.tax_pct, coalesce('],
  [G, A, "a.id = $3::uuid and a.user_id = $4::uuid and a.removed_at is null), b.city_id)", "a.id = $3::uuid and a.removed_at is null and $4::uuid is null), b.city_id)"],
  [G, A, "case when coalesce((x.details->>'imp')::boolean, false) then", 'case when true then'],
  [G, A, 'a.city_id is null and a.state <> bc.state) then 0', 'a.city_id is null and false) then 0'],
  [G, 'apps/web/lib/mercado.ts', 'tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id))::float as tax', 'i.tax_pct::float as tax'],
  [G, 'apps/web/lib/pedir.ts', 'tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id))::float as tax', 'i.tax_pct::float as tax'],
  [G, M, 'create function tasa_articulo(', 'create or replace function tasa_articulo('],
  [G, M, "if t is null then raise exception 'tasa_articulo: sin tasa de impuesto para el artículo % en la ciudad %', p_item, p_city using hint = 'sin_tasa'; end if;", 'if t is null then t := 6; end if;'],
  // La base y el panel.
  // La última versión del disparador está en la 0549 (P-2, encargos de Tiendas).
  [G, 'packages/db/migrations/0549_encargos_tiendas_codigo.sql', "elsif new.kind = 'hold' and new.details->>'como' = 'pagado' and new.pay_mode = 'app' and new.status = 'confirmed' then", "elsif new.kind = 'gift' then"],
  [G, M, "legal_entorno() = 'pruebas', true, 'P-1", "true, true, 'P-1"],
  [G, RT, 'if (p.payPickup && h.payPickupFalta === "tarjeta") return no(', 'if (false) return no('],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
