// Prueba al revés del guardián pedidoSinCallejon (23 dic, A-1: todo pedido con envío tiene salida y ninguna cobra o devuelve de más).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([pedidoSinCallejon]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pedidoSinCallejon';
const L = 'apps/web/lib/', NE = L + 'encargo-no-entregado.ts', NC = L + 'encargo-no-entregado-comun.ts', NA = L + 'nadie-abre.ts', PC = L + 'pedido-cancelar.ts', MC = L + 'mercado.ts', TC = L + 'entrega-tarde-comun.ts',
  ET = L + 'entrega-tarde.ts', AY = L + 'ayuda.ts', AC = L + 'ayuda-cita.ts', BA = L + 'barrido.ts', AP = L + 'apartados.ts', PE = L + 'pedidos.ts', AR = 'apps/web/app/repartidor/acciones.ts', M65 = 'packages/db/migrations/0565_llamada_que_sono.sql', PN = 'apps/web/app/panel/';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (1) El orden de bloqueo.
  [NE, "  if (candado) await c.query(`select 1 from payments where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id for update`, [op]);\n", '', 'cuentaDe:'],
  [NE, 'const p = await cuentaDe(c, o0.id, true);', 'const p = await cuentaDe(c, o0.id, false);', 'noEntregado: cobros por id'],
  [NE, 'if (o.status !== "confirmed" || o.stage !== "on_the_way") return no(', 'if (o.status !== "confirmed") return no(', 'noEntregado: cobros por id'],
  [NE, 'if (!an.ok) throw new Alto(an.msg);', 'if (!an.ok) continue;', 'noEntregado: cobros por id'],
  [NE, '      h.refs.push(an.id);\n', '      h.refs.push(an.id); await ejecutarDevolucionPago(an.id, { nadieMira: true });\n', 'noEntregado: nada habla con la pasarela'],
  [NE, 'const d = h.hecho ? await trasCerrar(o0.id) : await comoVa(o0.id);', 'const d = await comoVa(o0.id);', 'noEntregado: con el commit hecho'],
  [PC, "      await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [o.id]);\n      await c.query(`select 1 from operations o where o.id = $1::bigint for update of o`, [o.id]);\n",
    "      await c.query(`select 1 from operations o where o.id = $1::bigint for update of o`, [o.id]);\n      await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [o.id]);\n", 'cancelar: cobros por id'],
  [PC, 'const p2 = z ? porQueNo({ ...o, status: z.status, stage: z.stage,', 'const p2 = z ? porQueNo({ ...o, stage: z.stage,', 'cancelar: cobros por id'],
  [PC, 'for (const d of await porDevolverCancelado(c, o.id)) await anota(d);', 'for (const d of await porDevolverCancelado(c, o.id)) await anota(d); await dineroDelCancelado(o.id, m);', 'cancelar: nada habla con la pasarela'],
  [MC, "kind in ('full', 'extra') order by payments.id for update`, [opId])).rows;", "kind in ('full', 'extra')`, [opId])).rows;", 'tomarCobros:'],
  [MC, '  if (o?.status !== "cancelled") return L;\n', '', 'porDevolverCancelado:'],
  [MC, 'if (a.ok && a.estado === "pending") nuevas.push(a.id);', 'if (a.ok && a.estado === "pending") await ejecutarDevolucionPago(a.id, { nadieMira: true });', 'devolverCancelado:'],
  [NE, 'await tomarCobros(c, op); if (await yaLaResolvio', 'if (await yaLaResolvio', 'devolverTarde:'],
  [NE, 'if (sola) await deber(c, ', 'if (false) await deber(c, ', 'deja escrita la deuda'],
  // (2) El monto.
  [NE, 'if (Number(x.visto) !== monto) return {', 'if (Number(x.visto) < 0) return {', 'el monto se recalcula'],
  [NE, 'const monto = vuelve(m, { cobrado: p.cobrado + p.retenido, devuelto: p.devuelto,', 'const monto = vuelve(m, { cobrado: p.cobrado, devuelto: p.devuelto,', 'el monto se recalcula'],
  [PN + 'acciones-mercado.ts', 'userId: a.yo.id, motivo, visto });', 'userId: a.yo.id, motivo, visto: 0 });', 'mercNoEntregado:'],
  [PN + 'acciones-apartados.ts', 'userId: x.yo.id, motivo, visto });', 'userId: x.yo.id, motivo, visto: 0 });', 'apartadoNoEntregado:'],
  [PN + 'acciones-pedidos.ts', 'numero: String(numero), userId: a.yo.id, motivo, visto });', 'numero: String(numero), userId: a.yo.id, motivo, visto: 0 });', 'pedidoNoEntregado:'],
  // (3) Las tres pruebas.
  [NE, 'if (pruebas.faltan.length) {', 'if (pruebas.faltan.length > 2) {', 'pide las tres pruebas'],
  [NA, '  if (!r?.espera) faltan.push("espera");\n', '', 'que esperó'],
  [NA, '  if (!r || ll.cuentan < LLAMADAS_NADIE) faltan.push("llamadas");\n', '', 'que llamó'],
  [NA, '  if (!(r?.foto || r?.nueva)) faltan.push("foto");\n', '', 'que dejó la foto'],
  [NA, '    if (p.faltan.length) {', '    if (p.faltan.length > 2) {', 'nadieAbre: avisar'],
  // (4) «No pudimos llevarlo» devuelve todo.
  [NC, 'return m === "enc_no_llevado" ? queda :', 'return m === "enc_no_llevado" ? queda - x.envio :', 'vuelve:'],
  [NE, 'const L = z.pago ? await saldarCierre(op, z) : [];', 'const L: DevCancelar[] = [];', 'trasCerrar:'],
  [MC, 'let queda = NADIE_ABRIO(o) ? o.viaje : 0;', 'let queda = o.viaje;', 'solo «nadie abrió» deja algo cobrado'],
  [MC, '  await saldarSalida(opId, motivo);\n', '  await soltarRetencion(opId, motivo);\n', 'suelta sus dos retenciones'],
  [MC, '["confirmed", "done"].includes(o.status) || (', '["confirmed", "done", "cancelled"].includes(o.status) || (', 'liquidarMercado:'],
  [AP, " and o.status in ('confirmed', 'done')\n", '\n', 'cobrarApartado:'],
  // (5) «No me llegó».
  [TC, 'export const CAMINO_AVISO_HORAS = 1;', 'export const CAMINO_AVISO_HORAS = 12;', 'CAMINO_AVISO_HORAS'],
  [TC, "o.kind in ('order', 'market_order', 'hold') and o.mode = 'delivery'", "o.kind in ('order', 'market_order') and o.mode = 'delivery'", 'SIN_LLEGAR_SQL:'],
  [TC, "interval '${AYUDA_DIAS} days')`", "interval '1 day')`", 'NO_ENTREGADO_SQL:'],
  [AY, 'const NO_LLEGO = `(${SIN_LLEGAR_SQL} or ', 'const NO_LLEGO = `(', 'Comida: «No me llegó»'],
  [AC, 'e.sinLlegar ? ["nollego"] :', 'e.sinLlegar ? [] :', 'está entre los motivos'],
  [AC, 'const motivo2 = sinEntregar ? null : ', 'const motivo2 = ', 'puede pedir ayuda'],
  [AC, 'if ((!o.ok && !sinEntregar) || ', 'if (!o.ok || ', 'puede pedir ayuda'],
  // (6) El barrido y la alarma.
  [BA, '["noEntregados", async () => (await import("./encargo-no-entregado")).barrerNoEntregados()],', '', 'termina el dinero y los avisos'],
  [BA, '["entregasTarde", async () => (await import("./entrega-tarde")).barrerEntregasTarde()],', '', 'vigila lo que lleva demasiado'],
  [BA, '...(await (await import("./mercado")).negociosPorDevolver())', '', 'cancelado y cobrado sin su devolución'],
  [NE, 'avisarNormal(x.id, await trasCerrar(x.id), true)', 'avisarNormal(x.id, await comoVa(x.id), true)', 'barrerNoEntregados:'],
  [ET, 'if (x.equipo && !x.alerta) await', 'if (x.equipo && !x.alerta && x.total < 0) await', 'barrerEntregasTarde:'],
  [ET, 'cerrarAlertaSola("entrega_stuck", x.s,', 'cerrarAlertaSola("encargo_stuck", x.s,', 'se cierra sola'],
  [ET, 'const llaveAviso =', 'const cerrar = (id: string) => db().query(`update operations set stage = \'delivered\' where id = $1::bigint`, [id]);\nconst llaveAviso =', 'la alarma solo avisa'],
  // (7) Quien reparte no cierra.
  [AR, 'export async function repNadieAbre(', 'export const repCerrar = async (n: string) => (await import("@/lib/encargo-no-entregado")).noEntregado({ negocio: "", numero: n, userId: "", motivo: "enc_nadie", visto: 0 });\nexport async function repNadieAbre(', 'quien reparte no cierra'],
  [L + 'repartidor.ts', 'export async function ', 'export const devuelve = async (op: string) => (await import("./mercado")).devolverCancelado(op);\nexport async function ', 'quien reparte no cierra'],
  [ET, 'export async function vaTarde(', 'export const cierra = async (x: never) => (await import("./encargo-no-entregado")).noEntregado(x);\nexport async function vaTarde(', 'solo desde las acciones del panel'],
  [NA, "    await c.query(`insert into operation_events", "    await c.query(`update operations set status = 'cancelled' where id = $1::bigint`, [o.id]);\n    await c.query(`insert into operation_events", '«Nadie abre» avisa'],
  [AR, 'avisarNegocio(r.aviso.negocio, "biz_dlv_issue"', 'avisarNegocio(r.aviso.negocio, "biz_otro"', 'repNadieAbre:'],
  // (8) Quién, motivo y aviso.
  [NE, "cancelled_by = 'business', cancel_reason = $2,", "cancelled_by = 'business',", 'queda quién lo cerró'],
  [NE, "'not_delivered', 'member', $2, $3::jsonb)`, [o0.id, x.userId,", "'not_delivered', 'member', $2, $3::jsonb)`, [o0.id, null,", 'queda quién lo cerró'],
  [NE, 'if (h.hecho) await avisarNormal(o0.id, d);', '', 'recibe el aviso al cerrarse'],
  [NE, 'if (o.drv) await A.avisar(o.drv, o.salio ? "drv_devuelve" : "drv_cx",', 'if (!o.drv) await A.avisar(o.uid, "drv_cx",', 'avisarNormal:'],
  [PC, 'const ETAPAS = ["accepted", "preparing", "ready"];', 'const ETAPAS = ["accepted", "preparing", "ready", "on_the_way"];', 'lo que ya salió'],
  [AP, " and stage is distinct from 'on_the_way'`, [x.op]);", '`, [x.op]);', 'no se cancela ni vence'],
  [AP, "(ready_at < now() and stage is distinct from 'on_the_way')", 'ready_at < now()', 'no se cancela ni vence'],
  [PE, '    if (o.status !== "pending") return { ok: false, msg: o.status === "confirmed"', '    if (o.status === "done") return { ok: false, msg: o.status === "confirmed"', 'pedidos.ts — quien pidió cancela'],
  [MC, '    if (!x || x.status !== "pending") return null;\n    await c.query(`update operations set status = \'cancelled\'', '    if (!x) return null;\n    await c.query(`update operations set status = \'cancelled\'', 'mercado.ts — quien pidió cancela'],
  // (9) Qué llamada cuenta.
  [M65, ">= coalesce(cfg_int('nadie_llamada_min_seg'), 20) then 'si'", ">= 0 then 'si'", 'llamada_sono:'],
  [M65, "or k.end_reason is not distinct from 'sin_aviso') then 'sin_dato'", ") then 'sin_dato'", 'llamada_sono:'],
  [M65, "p_que in ('colgada_salida', 'colgada_contestada') and p_seg is not null", 'p_seg is not null', 'solo la pata que sale'],
  [M65, "(old.ring_sec is not null or new.status", "(new.status", 'se escribe una vez'],
  [M65, "('nadie_llamada_separa_seg', 60,", "('nadie_llamada_separa_seg', 0,", 'viven en Configuración'],
  [L + 'llamada.ts', 'e.direccion === "outgoing" ? "colgada_salida" : "colgada"', '"colgada_salida"', 'se dice aparte'],
  [NC, 'if (antes !== null && k.ini - antes < separa)', 'if (antes === -1)', 'contarLlamadas:'],
  // (10) DoorDash.
  [PC, 'llevado: z.llevado, disputa: z.disputa, tarde: z.tarde }, q)', 'disputa: z.disputa, tarde: z.tarde }, q)', 'lo que DoorDash recogió'],
  [PC, '  if (o.llevado) return {', '  if (o.llevado && o.merc) return {', 'lo que DoorDash recogió'],
  [PC, '    if (hecho) await avisarCierreSinCancelar(o.id);\n', '', 'el pedido vivo'],
  [BA, '["cierreSinCancelar", async () => (await import("./pedido-cancelar")).avisarCierreSinCancelar()],', '', 'el pedido vivo'],
  // (11) La comisión, lo que no se anota, una llave y las notas.
  [MC, '  await comisionDeNadie(opId);\n', '', 'sin comisión, y solo entonces'],
  [MC, "    const r = await pasarela.devolverComision(p.pi).catch(() => ({ ok: false, codigo: \"error\" }));", '    const r = { ok: true, codigo: "" };', 'sin comisión, y solo entonces'],
  [MC, 'if (!va || !NO_LA_BASE(e)) throw e;', 'if (!va) throw e;', 'un corte de la base se reintenta'],
  [MC, "and a.subject_id = 'cancelacion:mcx-' || o.id || '-p' || p.id)", "and a.subject_id = 'x')", 'sale del barrido'],
  [NE, "               and not exists (select 1 from refund_dues d where d.operation_id = o.id)\n", '', 'la termina (y alerta) barrerDeudas'],
  [NE, "               and not exists (select 1 from refund_dues d where d.operation_id = o.id)\n", "               and not exists (select 1 from refund_dues d where d.operation_id = o.id)\n               and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck')\n", 'una alerta no saca nada del barrido'],
  ['apps/web/lib/cobro-revisado.ts', "a.kind in ('refund_stuck', 'hold_stuck') and a.subject_id in (${sujetos})", "a.subject_id in (${sujetos})", 'solo la alerta que el equipo resolvió'],
  ['apps/web/lib/cobro-revisado.ts', "limit 1) in ('resuelta', 'resuelta_a_mano'))`;", "limit 1) in ('resuelta', 'resuelta_a_mano', 'resuelta_sola'))`;", 'solo la alerta que el equipo resolvió'],
  ['apps/web/lib/salida-tienda.ts', "limit 1) in ('resuelta', 'resuelta_a_mano'))`;", "limit 1) in ('resuelta', 'resuelta_a_mano', 'resuelta_sola'))`;", 'solo la alerta que el equipo resolvió'],
  [NE, "               and not ${RESUELTA_SQL(\"case when o.kind = 'hold' then 'anx-' else 'pcx-' end || o.id\")}\n", '', 'un cierre viejo que el equipo ya resolvió'],
  ['apps/web/lib/encargos.ts', "        and not ${RESUELTA_SQL(\"'ccx-' || o.id\")}\n", '', 'un encargo viejo que el equipo ya resolvió'],
  ['apps/web/lib/encargos.ts', ' && !esNoEntrega(o.motivo) && o.motivo !== "no_recogido")', ')', 'no es su segundo toque'],
  [NE, " and o.pay_status in ('held', 'captured', 'partially_refunded')", '', 'de lo viejo, solo'],
  [NE, 'idem: llaveSegun(o0.id, o0.kind, o0.enc)', 'idem: llaveSegun(o0.id, o0.kind)', 'una sola llave'],
  [MC, 'case when $2::boolean and note is not null then note else', 'case when note is not null then note else', 'las notas de la historia'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
