// Prueba al revés de 0266 (2 dic) · El martes del organizador espera una devolución de boletos fallida sin resolver, y «Devuelta por fuera» (guardián
// martesMiraFallidas; y devolverOtraVezUnaVez, que ahora lee evt_liq_calc de la 0266). Cada caso deshace un arreglo a propósito y el guardián tiene que
// fallar con SU mensaje; después se restaura y los guardianes quedan limpios:
//   la base: evt_liq_fallidas sin cada regla, el trigger que no deja pasar a 'paying' (flojo o sin crear), refunds_por_fuera sin cada regla, evt_liq_calc
//   que no cuenta la devuelta por fuera (ni su comisión cedida, ni la de otra vez);
//   la app: liquidar que no mira las fallidas o no retiene por 'devolucion', el motivo sin ES/EN o sin el Super Admin, otro camino que pasa a 'paying' o
//   transfiere al organizador (la clase), devueltaPorFuera sin su «una vez» o sobre lo suyo, devolucionesDe que sigue diciendo «fallida».
//   (Revisión de Fable de 4481db6) «Resuelta» a secas que cierra una de boletos sin resolver (servidor y pantalla), «Soltar» una 'devolucion', la carrera de
//   liquidar que tumba la tarea, la disputa perdida que no resuelve (o sin auditoría, o lo del banco que cambia), y la antigüedad sin el Inicio.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const NF = 'packages/db/migrations/0611_consulta_no_es_perdida.sql', MG = 'packages/db/migrations/0266_martes_espera_devolucion_fallida.sql', MC = 'packages/db/migrations/0994_evento_frenado_por_seguridad.sql' /* la última evt_liq_calc */, LQ = 'apps/web/lib/evt-liquidacion.ts', DA = 'apps/web/lib/dinero-alertas.ts';
// S-72: el libro, las fallidas y su trigger, por dueño que vendió (hoy la 1372, la 1247 y la 1333)
const UF = require('../lib/ultima-fn.cjs').archivoUltimaFn, MT = UF('evt_tramo_calc'), MTF = UF('evt_tramo_fallidas'), MTT = UF('event_settlements_antes');
const CB = 'apps/web/lib/cobros.ts', BD = 'apps/web/lib/boletos-despues.ts', LA = 'apps/web/app/admin/Liquidaciones.tsx', PL = 'apps/web/app/admin/Planes.tsx', IN = 'apps/web/app/admin/page.tsx';
const M = 'martesMiraFallidas', O = 'devolverOtraVezUnaVez';
const casos = [
  // La base
  [M, MG, "r.status = 'failed' and r.manual_at is null and r.outside_at is null and r.chargeback_at is null\n", "r.status = 'failed' and r.manual_at is null and r.outside_at is null\n", 'sin resolver: ni a mano, ni por fuera, ni por el banco'],
  [M, MG, "                    and not exists (select 1 from refunds y where y.retry_of = r.id)\n", "", 'de cada cadena de «otra vez», solo la última'],
  [M, MTF, "(o.details->>'event_date_id')::bigint = fid and r.status = 'failed' and evt_liq_fallida_abierta(r.id)", "(o.details->>'event_date_id')::bigint = fid and r.status = 'failed' and r.manual_at is null", 'con LA regla (evt_liq_fallida_abierta)'],
  // La disputa perdida o aceptada (el banco ya devolvió)
  [M, MG, "or (tg_op = 'UPDATE' and old.status in ('lost', 'accepted'))", "", 'disputes_devuelve_fallidas'],
  [M, 'packages/db/migrations/0471_rls_tanda2_pagos.sql', "    exit when usado + r.amount_cents > tope;\n", "", 'refunds_al_banco: resuelve por SUMA'],
  [M, 'packages/db/migrations/0471_rls_tanda2_pagos.sql', "    usado := usado + r.amount_cents; n := n + 1;", "    n := n + 1;", 'refunds_al_banco: resuelve por SUMA'],
  [M, 'packages/db/migrations/0471_rls_tanda2_pagos.sql', "  select p.city_id into ciudad from payments p where p.id = pid for update;", "  select p.city_id into ciudad from payments p where p.id = pid;", 'refunds_al_banco: resuelve por SUMA'],
  [M, 'packages/db/migrations/0471_rls_tanda2_pagos.sql', "    values ('system', null, 'dinero.devolucion.devuelta_por_el_banco',", "    values ('system', null, 'dinero.devolucion.otra_cosa',", 'refunds_al_banco: resuelve por SUMA'],
  [M, MG, "  perform refunds_al_banco(new.payment_id);\n  return new;\nend $$;\ndrop trigger if exists disputes_devuelve_fallidas", "  return new;\nend $$;\ndrop trigger if exists disputes_devuelve_fallidas", 'al pasar la devolución a'],
  [M, MG, "create trigger refunds_fallida_al_banco after insert or update of status on refunds for each row when (new.status = 'failed') execute function refunds_fallida_al_banco();\n", "", 'al pasar la devolución a'],
  [M, NF, "  if old.status in ('won', 'lost', 'accepted') and new.status is distinct from old.status then", "  if old.status in ('won') and new.status is distinct from old.status then", 'disputes_terminal'],
  [M, MG, "create trigger disputes_terminal before update of status on disputes for each row execute function disputes_terminal();\n", "", 'disputes_terminal'],
  [M, MG, "create trigger disputes_devuelve_fallidas after insert or update of status on disputes for each row execute function disputes_devuelve_fallidas();\n", "", 'disputes_devuelve_fallidas'],
  [M, NF, "    if (new.chargeback_at, new.chargeback_dispute_id) is distinct from (old.chargeback_at, old.chargeback_dispute_id) then raise exception", "    if new.chargeback_at is distinct from old.chargeback_at then raise exception", 'lo del banco no cambia'],
  [M, NF, "    if new.retry_of is not null and exists (select 1 from refunds f where f.id = new.retry_of and f.chargeback_at is not null) then\n", "    if false then\n", 'una que devolvió el banco no se devuelve otra vez'],
  [M, NF, "x.chargeback_at is not null and x.id <> old.id) + old.amount_cents", "x.chargeback_at is not null and x.id <> old.id) * 0", 'sin pasar de lo que suman las disputas'],
  [M, MTT, 'evt_tramo_fallidas(new.event_date_id, new.tramo) > 0 then', 'evt_tramo_fallidas(new.event_date_id, new.tramo) > 99 then', "la base no deja pasar a 'paying'"],
  [M, MG, 'create trigger event_settlements_fallidas before update on event_settlements for each row execute function event_settlements_fallidas();\n', '', 'sin el trigger event_settlements_fallidas'],
  [M, NF, "    if new.retry_of is not null and exists (select 1 from refunds f where f.id = new.retry_of and f.outside_at is not null) then\n", "    if false then\n", 'una devuelta por fuera no se devuelve otra vez'],
  [M, NF, "    if exists (select 1 from refunds x where x.retry_of = old.id) then raise exception", "    if false then raise exception", 'solo la última de la cadena'],
  [M, NF, "    if (new.outside_at, new.outside_by, new.outside_note) is distinct from (old.outside_at, old.outside_by, old.outside_note) then raise exception", "    if new.outside_at is distinct from old.outside_at then raise exception", 'lo de por fuera no cambia'],
  [M, NF, '    new.outside_at := now();\n', '    new.outside_at := coalesce(new.outside_at, now());\n', 'la hora la pone la base'],
  [M, MT, "(r.status in ('pending', 'done') or (r.status = 'failed' and r.outside_at is not null))", "r.status in ('pending', 'done')", 'una devuelta por fuera cuenta como devuelta'],
  [M, MT, "(y.status = 'failed' and y.outside_at is not null)", 'false', 'la comisión cedida de una devuelta por fuera'],
  [O, MT, "exists (select 1 from refunds y where y.lines_of = r.id and (y.status in ('pending', 'done')", "exists (select 1 from refunds y where y.lines_of = r.id and (false", 'la comisión cedida en unos boletos cuenta también con su devolución de otra vez'],
  // La app
  [M, LQ, 'evt_tramo_fallidas(s.event_date_id, s.tramo) as fall', '0 as fall', 'mira las devoluciones de boletos fallidas'],
  [M, LQ, 's.fall > 0 ? "devolucion" : ', '', "retiene por 'devolucion'"],
  [M, LQ, "s.hold_kind in ('disputa', 'cuenta', 'devolucion')", "s.hold_kind in ('disputa', 'cuenta')", "retiene por 'devolucion'"],
  [M, LQ, '  devolucion: { es: "La devolución', '  devol: { es: "La devolución', "MOTIVO_HOLD: el motivo 'devolucion'"],
  [M, LA, 'devolucion: "Una devolución de boletos falló', 'devol: "Una devolución de boletos falló', "Liquidaciones: el motivo 'devolucion'"],
  // La clase: otro camino que paga al organizador
  [M, DA, 'export const MINUTOS_ENVIO_MANO = 10;', "export const MINUTOS_ENVIO_MANO = 10;\nexport const PAGAR_YA = \"update event_settlements set status = 'paying' where id = $1::bigint\";", "pasa una liquidación a 'paying' fuera de liquidar"],
  [M, DA, 'export const MINUTOS_ENVIO_MANO = 10;', 'export const MINUTOS_ENVIO_MANO = 10;\nexport const pagarYa = async (p: { transferir: (x: unknown) => Promise<unknown> }) => { const pasarela = p; return pasarela.transferir({}); };', 'le transfiere al organizador fuera'],
  // «Devuelta por fuera» en la app
  [M, DA, "where id = $1::bigint and status = 'failed' and outside_at is null`, [a.sujeto, s.id, n]", "where id = $1::bigint and status = 'failed'`, [a.sujeto, s.id, n]", 'devueltaPorFuera: marca una vez'],
  [M, DA, 'if (await esSuPersona(db(), s.id, a.quien, a.cliente)) return { ok: false, msg: E2("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: lo marca', 'if (a.quien === "nadie") return { ok: false, msg: E2("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: lo marca', 'nadie del equipo lo hace sobre lo suyo'],
  [M, CB, "r.manual_at is null and r.outside_at is null and r.chargeback_at is null and not exists (select 1 from refunds y where y.retry_of = r.id)), 0)::int as fallida", "r.manual_at is null and r.outside_at is null and not exists (select 1 from refunds y where y.retry_of = r.id)), 0)::int as fallida", 'devolucionesDe'],
  // (Revisión de Fable de 4481db6) Lo que dejaría el martes retenido para siempre (o lo soltaría mintiendo)
  [M, DA, 'if (accion === "resuelta" && a.kind === "refund_failed" && ', 'if (accion === "resuelta" && a.kind === "gateway_review_x" && ', '«resuelta» a secas'],
  [M, PL, '...(a.revisar || a.suyoNeg || a.sinResolver || a.estado === "resuelta" ? [] :', '...(a.revisar || a.suyoNeg || a.estado === "resuelta" ? [] :', 'Planes: sin «Resuelta»'],
  [M, PL, 'acts: dinero && (a.estado !== "resuelta" || a.sinResolver) ?', 'acts: dinero && a.estado !== "resuelta" ?', 'Planes: sin «Resuelta»'],
  [M, DA, `select f.amount_cents from refunds f where f.id = a.subject_id::bigint and f.status = 'failed' and evt_liq_fallida_abierta(f.id)\n`, `select f.amount_cents from refunds f where f.id = a.subject_id::bigint and f.status = 'failed' and f.outside_at is null\n`, 'con LA regla (evt_liq_fallida_abierta)'],
  // (Revisión de Fable de d46aac2) Las reglas: M1, «Devuelta por fuera» no se marca con una disputa abierta en el cobro (la base, la alerta, la pantalla);
  // M2, refunds_al_banco salta la que alguien resolvió mientras esperaba su fila; M3 (y revisión de c6b39c6, a y b), quien cambia una devolución
  // (fallida, hecha o por fuera) toma el cobro ANTES que la devolución, el orden de refunds_al_banco, y al cerrar una de pagos el caso antes que el cobro.
  [M, NF, "    if exists (select 1 from disputes d where d.payment_id = old.payment_id and d.status in ('needs_response', 'under_review')) then\n", "    if false then\n", 'con una disputa abierta en el cobro'],
  [M, DA, "\n                 and not exists (select 1 from disputes d where d.payment_id = f.payment_id and d.status in ('needs_response', 'under_review'))) end as \"porFuera\"", ') end as "porFuera"', 'no se ofrece con una disputa abierta'],
  [M, DA, 'else false end as "porFueraEspera"', 'else null end as "porFueraEspera_x"', 'no se ofrece con una disputa abierta'],
  [M, PL, '${a.porFueraEspera ? ` · ${E2(', '${false ? ` · ${E2(', 'no se ofrece con una disputa abierta'],
  [M, 'packages/db/migrations/0471_rls_tanda2_pagos.sql', 'where id = r.id and outside_at is null and manual_at is null and chargeback_at is null;', 'where id = r.id;', 'salta la que alguien resolvió'],
  [M, 'packages/db/migrations/0471_rls_tanda2_pagos.sql', '    continue when not found;\n', '', 'salta la que alguien resolvió'],
  [M, CB, "    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [r.id]);\n", '', 'fallarDevolucionPago: toma el candado del cobro ANTES'],
  [M, CB, "    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.status = 'done' and r.stripe_refund_id = $1) for update`, [stripeRefundId]);\n", '', 'devolucionFallidaEnStripe: toma el candado del cobro ANTES'],
  [M, DA, "      await c.query(`select 1 from payments p where p.id = (select f.payment_id from refunds f where f.id = $1::bigint) for update`, [a.sujeto]);\n", '', 'devueltaPorFuera: toma el candado del cobro ANTES'],
  [M, CB, "    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [id]);\n", '', 'cerrarDevolucionPago: toma el candado del cobro ANTES'],
  [M, CB, "    if (k) await bloquearCaso(c, k.idem);\n    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [id]);\n", "    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [id]);\n", 'cerrarDevolucionPago: el candado del caso'],
  [M, CB, "    if (k) await bloquearCaso(c, k.idem);\n    // (Revisión de Fable de d46aac2, M3) Después el cobro", "    // (Revisión de Fable de d46aac2, M3) Después el cobro", 'devolucionFallidaEnStripe: el candado del caso'],
  [M, CB, "  if (sq) { await c.query(`select 1 from help_requests h where h.id = (select q.subject_id::bigint from queue_items q where q.id = $1::bigint and q.subject_kind = 'help_request') for update`, [sq[1]]); return; }", '  if (sq) return;', 'el candado del caso (Soporte, Ayuda con la cita, la de la cola)'],
  [M, CB, "if (ay) { await c.query(`select 1 from help_requests where id = $1::bigint for update`, [ay[1]]); return; }", 'if (ay) return;', 'el candado del caso (Soporte, Ayuda con la cita, la de la cola) antes'],
  [M, BD, "    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [refundId]);\n", '', 'cerrarDevolucionBoletos: toma el candado del cobro ANTES'],
  [M, BD, "    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [refundId]);\n    const r = ", '    const r = ', 'fallarDevolucionBoletos: toma el candado del cobro ANTES'],
  [M, LQ, '    if (x.hk === "devolucion") return E2(', '    if (x.hk === "devolucion_x") return E2(', "soltarLiquidacion: una retención 'devolucion' no se suelta a mano"],
  [M, LQ, '      await retenerAuto(s.id, "devolucion"); retenidas++;\n      return;\n', '      return;\n', 'la tarea no sale fallida'],
  [M, IN, '(await import("@/lib/evt-liquidacion")).retenidasPorDevolucion(s)', 'null', 'sale en el Inicio del Super Admin'],
  [M, LQ, "        and (cardinality($1::text[]) = 0 or s.city_id = any($1::text[]))`, [s.cities])", "`, [s.cities])", 'sale en el Inicio del Super Admin'],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
const informe = (g, que, msg, lineas) => {
  total++;
  const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${g} al revés (${que}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : lineas.length ? ' → otro mensaje: ' + lineas[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
};
for (const [G, f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { informe(G, path.basename(f), msg, correr(G)); } finally { fs.writeFileSync(ruta, orig); }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
