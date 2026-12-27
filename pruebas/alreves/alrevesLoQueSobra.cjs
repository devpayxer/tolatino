// Prueba al revés de loQueSobraVuelve (23 dic, Hogar H-1a; guardianes/fragmentos/lo-que-sobra-vuelve.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/deposito-sobra.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'loQueSobraVuelve', L = 'apps/web/lib/', D = L + 'deposito-sobra.ts', E = L + 'estimados.ts', S = L + 'citas-salidas.ts', M = 'packages/db/migrations/0587_deposito_que_sobra.sql', MT = 'packages/db/migrations/0733_minimo_la_visita.sql', Q = 'packages/db/migrations/0617_devolver_con_disputa.sql'; // MT: la última cita_total_final
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [MT, "case when coalesce(o.details->>'rubro', '') in ('auto', 'hogar') then 0 else cita_deposito(o.id) end)::integer", 'cita_deposito(o.id))::integer', 'el total no sube hasta el depósito'], // el fallo real
  [E, 'piso = oficio ? 0 : Number(', 'piso = Number(', 'el mismo piso que cita_total_final'],
  [Q, "case when h.agreed_state = 'agreed' then h.agreed_cents", "case when h.agreed_state = 'agreed' then 0", 'no cuenta la parte de la rebaja'],
  [Q, 'coalesce(sum(greatest(0, p.amount_cents - cobro_devuelto(p.id))), 0) - p_total', 'coalesce(sum(p.amount_cents), 0) - p_total', 'ni lo que ya va de vuelta'],
  [M, "and old.status is distinct from 'done' and coalesce", 'and coalesce', 'se anota una vez, al cerrar'],
  [L + 'ayuda-acuerdo.ts', 'greatest(0, coalesce((select sum(cobro_queda(p.id))', 'greatest(0, coalesce((select sum(p.amount_cents)', 'la rebaja descuenta lo que ya va en camino'],
  [D, 'o.surplus_cents - ${PERDIDO} as sobra', 'o.surplus_cents as sobra', 'espera a la devolución en camino y a la disputa'],
  [E, '+ v.due - v.perdido)', '+ v.due)', 'no prometen nada'],
  [L + 'cita-cierre.ts', "set status = 'done', status_detail = 'done', done_at", "set surplus_cents = 0, status = 'done', status_detail = 'done', done_at", 'la escribe solo la base'],
  [D, 'Math.min(o.sobra, o.ya + Math.max(0, o.libre))', 'o.sobra', 'nunca más de lo que queda cobrado'],
  [D, 'idem: `dsb-${opId}`', 'idem: `dsb-${opId}-${n}`', 'con la llave de la cita'],
  [D, " and d.status in ('needs_response', 'under_review'))`", " and d.status = 'lost')`", 'espera a la devolución en camino y a la disputa'],
  [E, '  await devolverSobra(opId).catch(', '  if (opId === "") await devolverRebaja(opId).catch(', 'aunque no quede nada por cobrar'],
  [L + 'barrido.ts', '["depositoSobra", async () => (await import("./deposito-sobra")).barrerSobras()],', '', 'las que se cortaron a la mitad'],
  [S, "h.operation_id = o.id and h.status <> 'resolved' and not (h.status = 'answered'", "h.operation_id = o.id and h.status = 'nunca' and not (h.status = 'answered'", 'sin una Ayuda abierta'],
  [S, "not (h.status = 'answered' and ${AVISADA} and h.close_notice_at < now() - ${ESPERA_H}))`", "not (h.status = 'answered'))`", 'sin una Ayuda abierta'], // contestada: sin aviso ni plazo
  [S, "o.status_detail = 'ready' and ${DOM_SQL}`", "o.status_detail = 'ready'`", 'solo a domicilio'],
  [S, 'h.close_notice_at > greatest(h.reply_at, ${LISTA_EN})', 'h.close_notice_at > ${LISTA_EN}', 'posterior a la respuesta'],
  [S, "\n                        and exists (select 1 from notif_once n where n.key = $2 || ':' || h.user_id::text)", '', 'un aviso que sí le quedó'],
  [S, 'const LISTA = `${ES_LISTA} and ${RECIENTE} and', 'const LISTA = `${ES_LISTA} and', 'de más de 60 días no se cierra'],
  [S, "    const ayuda = !!(await c.query(`select 1 from help_requests where operation_id = $1::bigint and status <> 'resolved' for update`, [x.id])).rowCount;", '    const ayuda = false;', 'como los demás cierres'],
  [L + 'ayuda-acuerdo.ts', "    if (!h.rowCount) return null;\n    if (persona", '    if (persona', 'vale una sola vez'],
  [S, '    await planLiquidar(c, x.id, "system", null);\n    await (await', '    await (await', 'como los demás cierres'],
  // Seguridad · S-112
  [L + 'citas-no-atendida.ts', ' and not cita_en_disputa(operation_id)', '', 'un reclamo se cierra solo'],
  [L + 'cita-no-llego.ts', ' and not cita_en_disputa(operation_id)', '', 'un reclamo se cierra solo'],
  [S, 'and not ${AYUDA_FRENA} and not ${DISPUTA_ABIERTA}`;', 'and not ${AYUDA_FRENA}`;', 'con una disputa abierta'],
  [S, '${VENCIO_SIN_MARCAR} and not ${DISPUTA_ABIERTA} and not exists', '${VENCIO_SIN_MARCAR} and not exists', 'con una disputa abierta'],
  ['packages/db/migrations/0629_cita_en_disputa.sql', "\n      or exists (select 1 from payments p where p.operation_id = p_op and cobro_en_disputa(p.id))", '', 'con una disputa abierta'],
  [S, "(h.reason = 'noatendio' or o.status_detail = 'live')", "h.reason = 'noatendio'", 'cualquier Ayuda sin contestar'],
  [L + 'ayuda-cita.ts', 'hogar: ["win", "more", ', 'hogar: ["win", "inseguro", "more", ', 'el negocio lo notaría'],
  // Seguridad · S-128
  [E, '.rows[0]?.d !== false) {', '.rows[0]?.d === null) {', 'cobra lo acordado con una disputa abierta'],
  [E, '`select cita_en_disputa($1::bigint) as d`', '`select $1::bigint is null as d`', 'cobra lo acordado con una disputa abierta'],
  [S, ' and ${EQUIPO_RESOLVIO} and not ${DISPUTA_ABIERTA})', ' and ${EQUIPO_RESOLVIO})', 'que el equipo ya resolvió se cierra'],
  [E, " and exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'disputa:' || o.id::text)", '', 'solo cuando el equipo ya tiene su alerta'],
  [L + 'dinero-alertas.ts', "z.status in ('held', 'released') and z.capture_target_cents > 0", "z.status = 'held' and z.capture_target_cents > 0", 'con la retención vencida y sin cobrar'],
  [L + 'cita-silencio.ts', "\n        and not exists (select 1 from money_alerts m where m.kind = 'visit_stuck' and m.subject_id = 'disputa:' || o.id)", '', 'espera al banco'],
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
