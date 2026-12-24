// Prueba al revés de planUnMesUnPago (24 dic, KG + JP pieza 1; guardianes/fragmentos/plan-un-mes-un-pago.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/plan-meses-base.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const B = 'apps/web/lib/plan-botones.ts', CF = 'apps/web/lib/citas-flujo.ts', S5 = 'packages/db/migrations/1274_plan_meses_botones.sql', ES = 'apps/web/app/(app)/cita/[num]/Estado.tsx', PE = 'apps/web/app/(app)/plan/[num]/PlanEstado.tsx';
const AP = 'apps/web/lib/ayuda-plan.ts', AC = 'apps/web/lib/ayuda-cita.ts', COL = 'apps/web/app/admin/acciones-colas.ts';
const R = ENT.RAIZ, G = 'planUnMesUnPago', S = 'packages/db/migrations/1270_plan_meses.sql', S2 = 'packages/db/migrations/1271_plan_meses_partes.sql', P = 'apps/web/lib/planes.ts', PV = 'apps/web/lib/partes-vivas.ts', T = 'apps/web/lib/plan-meses.ts', I = 'scripts/datos/plan-meses-en-seco.mjs', S3 = 'packages/db/migrations/1272_plan_meses_revisar.sql', CO = 'apps/web/lib/cobros.ts', DI = 'apps/web/lib/disputas.ts', SE = 'apps/web/lib/stripe-eventos.ts', S4 = 'packages/db/migrations/1273_plan_meses_cobro.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [S, 'constraint plan_months_un_mes unique (plan_id, month)', 'constraint plan_months_un_mes unique (id, month)', 'perdió una llave'],
  [S, "create unique index if not exists plan_months_un_pago_un_mes", "create index if not exists plan_months_un_pago_un_mes", 'perdió una llave'],
  [S, "check (state not in ('paid', 'refunded') or payment_id is not null)", "check (state not in ('refunded') or payment_id is not null)", 'perdió una llave'],
  [S, "if p.op is distinct from s.op or p.kind is distinct from 'plan' then", "if p.op is distinct from s.op then", 'pago de otro plan'],
  [S, "if new.state = 'paid' and p.status not in ('captured', 'partially_refunded') then", 'if false then', 'pago de otro plan'],
  [S, 'create trigger plan_months_no_borra before delete on plan_months for each row execute function plan_months_no_borra();', '', 'falta el disparador plan_months_no_borra'],
  [S, "and not (old.state = 'review' and new.motivo = 'equipo')", "and old.state <> 'review'", 'vuelve a cobrarse solo'],
  [T, "update plan_months set state = 'paid', payment_id = $2::bigint, motivo = 'credito'", "update plan_months set state = 'open', payment_id = $2::bigint, motivo = 'credito'", "la app pone un mes en 'open'"],
  [S4, "m.state = 'open' and coalesce(m.counted_on, d.dia) is not null", "m.state in ('open', 'review') and coalesce(m.counted_on, d.dia) is not null", 'no está abierta'],
  [S4, "greatest(coalesce(m.counted_on, d.dia), m.charge_from)", 'coalesce(m.counted_on, d.dia)', 'antes de lo anunciado'],
  [S, "(p_det->>'reponeDe')::date, ", '', 'en el mes en que cae'],
  [S5, "case when p_det ? 'repuestaPor' then 'fuera'\n              when", 'case when', 'además de su repuesta'],
  [T, 'const v = await mesDeVisita(c, cita);\n  if (!v) return null;', 'const v = { plan: cita, mes: cita };\n  if (!v) return null;', 'no mira la fila'],
  [T, 'if (duda) return { ok: false, porque: duda };', '', 'sin mirar sus devoluciones'],
  [T, "  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [planId]); // el de cobro-fuera", '  //', 'sin mirar sus devoluciones'],
  [T, "status in ('pending', 'done') and left(purpose, 16) = $2", "status = 'pending' and left(purpose, 16) = $2", 'un cobro en camino o hecho'],
  [T, 'left(purpose, 16) = $2', 'purpose = $2', 'un cobro en camino o hecho'],
  [T, 'f.estado === "open" && !(await conCobro(c, planId, f.mes))', 'f.estado === "open"', 'un cobro en camino o hecho'],
  [S, "and r.status = 'pending') then 'devolucion_en_camino'", "and false) then 'devolucion_en_camino'", 'pasa por limpio'],
  [S, "  perform acceso_exigir_ve_todo('plan_meses_calcular');", '', 'parecería sin pagar'],
  [S, 'x.contada, x.estado, x.pago, x.desde, x.motivo from plan_subscriptions s', "x.contada, 'open', x.pago, x.desde, x.motivo from plan_subscriptions s", 'no inserta exactamente'],
  [I, 'begin transaction isolation level repeatable read read only', 'begin', 'el informe en seco escribe'],
  // Pieza 2 (1271): «¿está pagada?» por la fila de su mes.
  [S2, "select m.state = 'paid' from plan_months m", "select m.state in ('paid', 'open') from plan_months m", 'plan_mes_pagado: pagado es'],
  [S2, 'coalesce(plan_mes_pagado(s.id, x.mes), s.charges_ok', '(s.charges_ok', 'la dice la fila del mes de la original'],
  [S2, 'plan_mes_de_visita(det, new.scheduled_at, c.timezone)', "date_trunc('month', new.scheduled_at)::date", 'la dice la fila del mes de la original'],
  [S2, 'not negocio_se_fue(new.business_id) and persona_recibe(new.user_id)\n', 'persona_recibe(new.user_id)\n', 'solo en un mes abierto de un plan activo'],
  [S2, "m.month = x.mes and m.state = 'open'", "m.month = x.mes and m.state in ('open', 'review')", 'solo en un mes abierto de un plan activo'],
  [S2, "coalesce(plan_mes_pagado(s.id, date_trunc('month', s.next_visit_on::timestamp)::date), s.charges_ok > 0", '(s.charges_ok > 0', 'no mantiene vivo su plan'],
  [P, 'return (await estaPagada(c, cita)) ?? (await deHoy());', 'return (await deHoy()) || !!(await estaPagada(c, cita));', 'en más de un sitio'],
  [P, 'return pagadaSegun(c, cita, () => pagadaDeHoy(c, cita));', 'return pagadaDeHoy(c, cita);', 'no pasa por la fila de su mes'],
  [P, 'await pagadaSegun(c, v.num, async () => v.de !== null && (pagado ??= await mesPagado(c, plan))(v.de))', 'v.de !== null && (pagado ??= await mesPagado(c, plan))(v.de)', 'no pasa por la fila de su mes'],
  [P, "(s.pause_reason = 'servicio' or not ${PAGADA})", "(s.pause_reason = 'servicio' or s.charges_ok = 0)", 'quita una visita pagada'],
  [PV, "coalesce(plan_mes_pagado(s.id, date_trunc('month', s.next_visit_on::timestamp)::date), s.charges_ok > 0 and s.next_visit_on < s.next_charge_on)", 's.charges_ok > 0 and s.next_visit_on < s.next_charge_on', 'frenarPlan no mira la fila'],
  // Pieza 3 (1272): el estado de la fila sigue a su pago.
  [T, 'let a: { estado: "paid" | "refunded" | "review"; motivo', 'let a: { estado: EstadoMes; motivo', "la app pone un mes en 'open'"],
  [T, "from payments where id = $1::bigint and kind = 'plan' for update", "from payments where id = $1::bigint and kind = 'plan'", 'el pago tomado, después su fila'],
  [T, "m.estado === \"review\" && !q.amano", 'm.estado === "review"', 'vuelve a pagado sin que se vaya la duda'],
  [T, 'else if (m.estado === "review" && !DUDAS_DEL_PAGO.includes(m.motivo)) a = null;\n', '', 'vuelve a pagado sin que se vaya la duda'],
  [T, 'if (a.estado === "review" || a.motivo === "devuelto_con_visita")', 'if (a.estado === "review")', 'sale gratis sin que lo vea el equipo'],
  [T, 'if (p.st === "refunded") { if (m.motivo !== "dos_pagos" && ', 'if (p.st === "refunded") { if (', 'vuelve a pagado sin que se vaya la duda'],
  [T, "from plan_months m join plan_subscriptions s on s.id = m.plan_id where m.payment_id = $1::bigint and m.state in ('paid', 'refunded', 'review') order by m.state = 'review', m.id limit 1 for update of m", "from plan_months m join plan_subscriptions s on s.id = m.plan_id where m.payment_id = $1::bigint and m.state in ('paid', 'refunded', 'review') order by m.state = 'review', m.id limit 1 for update of m, s", 'solo el pago y su fila'],
  [CO, '  await mesDelCobro(c, p.id, { sinVisita: x.sinVisita });', '', 'anotarDevolucionPago cambia el dinero'],
  [CO, '    await mesDelCobro(c, u.pid);\n    await evento(c, l.op, "refunded"', '    await evento(c, l.op, "refunded"', 'cerrarDevolucionPago cambia el dinero'],
  [CO, '      await mesDelCobro(c, u.pid);\n      await evento(c, u.op, "refund_failed"', '      await evento(c, u.op, "refund_failed"', 'fallarDevolucionPago cambia el dinero'],
  [CO, '    await mesDelCobro(c, r.pid);\n', '', 'devolucionFallidaEnStripe cambia el dinero'],
  [DI, '    await mesDeLaDisputa(c, d.id);', '', 'registrarDisputaEn cambia el dinero'],
  [DI, '  await mesDeLaDisputa(c, x.id);', '', 'efectosCierreEn cambia el dinero'],
  [DI, '      await mesDeLaDisputa(c, disputa);', '', 'aceptarDisputa cambia el dinero'],
  [CO, "kind = 'plan'`, [pago])).rows.length) await", "kind = 'full'`, [pago])).rows.length) await", 'ya no llevan el cobro del plan'],
  [SE, 'if (p?.kind === "plan") await (await import("@/lib/plan-meses")).mesSegunPago(c, p.id);', '', 'charge.refunded cambia el dinero'],
  [P, '(await enRevision(c, v.num)) || await pagadaSegun(', 'await pagadaSegun(', 'quita la visita de un mes en revisión'],
  [P, '(await enRevision(c, v.num)) || await visitaYaPagada(', 'await visitaYaPagada(', 'quita la visita de un mes en revisión'],
  [P, ' and not ${EN_REVISION}\n', '\n', 'quita la visita de un mes en revisión'],
  [P, 'todas ? await enRevisionPorVenir(c, numero) : [', 'todas ? [] : [', 'quita la visita de un mes en revisión'],
  [P, 'revisar: r.que === "duda" || r.equipo', 'revisar: r.que === "duda"', 'devuelve solo un mes en revisión'],
  [P, 'if (x.equipo) { await fin("equipo"); return { que: "nada" }; }', '', 'devuelve solo un mes en revisión'],
  [P, 'idem, nadieMira: true, sinVisita: true }', 'idem, nadieMira: true }', 'devuelve solo un mes en revisión'],
  ['packages/db/migrations/1334_caso_partes_mes_de_plan.sql', 'cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;\n    else desconocido', 'negocios := negocios || x.business_id;\n    else desconocido', 'de quién es el caso'],
  // Pieza 4 (1273): el cobro por mes, el día de cada visita.
  [S4, "not in ('fuera', 'perdida', 'sin_marcar')", "not in ('fuera', 'perdida')", 'sin su visita o antes'],
  [S4, 'new.next_charge_on := (select d.dia from plan_dia_de_cobro(new.id) d);', 'new.next_charge_on := new.next_charge_on;', 'se escribe a mano'],
  [S4, 'create trigger plan_subs_copia_cobro before update on plan_subscriptions for each row execute function plan_subs_copia_cobro();', '', 'falta el disparador plan_subs_copia_cobro'],
  [S4, 'create trigger plan_visita_cambia after update of scheduled_at, status on operations', 'create trigger plan_visita_cambia after update of status on operations', 'falta el disparador plan_visita_cambia'],
  [P, 'if (!o.meses) await abrirMes(c, sub);', '', 'nace sin su primer mes'],
  [P, 'if (await tx((c) => mesesAlDia(c, x, entorno))) { await cobrarMes(x.id, hoy); await volverRepuestas(x); return; }', 'await tx((c) => mesesAlDia(c, x, entorno));', 'con las cuentas de antes'],
  [P, 'const ya = await mesLibre(c, subId, d.mes);', 'const ya = null as string | null;', 'sin otro cobro'],
  [P, 'if (!d || d.dia > hoy) {', 'if (!d) {', 'sin otro cobro'],
  [T, "  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [planId]);\n  return conCobro", '  return conCobro', 'sin otro cobro'],
  [P, 'const dev = r === "devolver" ? await devolverMes(', 'const dev = r === "suelto" ? await devolverMes(', 'se queda con el cobro'],
  [T, "    await mesSegunPago(c, pago);\n    await recalcular", '    await recalcular', 'no deja juntos el pago y su mes'],
  ['apps/web/lib/cobros.ts', '...x, centavos: p.queda', '...x, centavos: 100', 'se queda con el cobro'],
  ['apps/web/lib/cobros.ts', '  if (!(await hayAcceso(c))) await ponerAcceso(c, quien);\n  const p =', '  const p =', 'se queda con el cobro'],
  [T, 'if (ult?.st === "expired") await cerrarFila(c, f.id, "review", "visita_sin_marcar");\n      else if', 'if', 'se da por hecha o por perdida'],
  [T, "s where m.id = $1::bigint and m.state = 'open' and s.id", 's where m.id = $1::bigint and s.id', 'se cierra solo desde otro estado'],
  [P, 'if (v.curso || (await', 'if ((await', 'quita la que ya va en camino'],
  [P, '...(p.mes ? { mes: p.mes } : {}), ', '', 'nace sin su mes'],
  [P, '    await visitaDelMes(c, s!.id, n);', '', 'nace sin su mes'],
  // Pieza 5 (1274): los botones.
  [B, '  const r = await pasarPago(c, p.id, v.mes);\n  if (r.ok) {', '  const r = { ok: true as const, a: v.mes };\n  if (r.ok) {', 'se quita sin que su pago pase'],
  [B, 'else { trabados.push(d); await c.query("rollback to savepoint devolver_mes"); }', 'else trabados.push(d);', 'se quita sin que su pago pase'],
  [B, 'if (!dev) { await c.query("rollback to savepoint devolver_visita"); return REVISA; }', '', 'se quita sin que su pago pase'],
  [B, 'v.estado !== "paid" && v.estado !== "review") await quitar(', 'v.estado !== "paid") await quitar(', 'cancelar el plan devuelve'],
  [B, 'if (!q.dada && !q.vencida) D.push(', 'D.push(', 'cancelar el plan devuelve'],
  [B, 'v = (await vivas(c, p)).find((x) => !x.detail && x.futura);\n  if (p.st', 'v = (await vivas(c, p))[0];\n  if (p.st', '(S-110)'],
  [B, "in ('dada', 'sin_marcar', 'perdida') or", "in ('sin_marcar', 'perdida') or", '(S-110)'],
  [B, 'if (visto !== (si ? "repone" : "cuenta"))', 'if (false)', 'no dice antes si se repone'],
  [B, 'if (v.tarde || !v.futura) return no(`Faltan menos de ${v.cxh} h: ya no se puede pasar al mes que viene.`, `Less than ${v.cxh} h to go: it can no longer move to next month.`);\n    if (v.estado', 'if (v.estado', 'no dice antes si se repone'],
  [B, 'if (v.tarde) return no("Ya es tarde', 'if (false) return no("Ya es tarde', 'con su cobro en camino'],
  [CF, ' if (delPlan) return delPlan; }', ' }', 'con su cobro en camino'],
  [P, 'const dev = f?.estado === "paid" ? await devolverMes(', 'const dev = f?.estado === "moved" ? await devolverMes(', 'se queda con el dinero'],
  [P, 'await AVISOS.negocio(numero, "biz_plan_no_repone", { sigue });', '', 'se queda con el dinero'],
  [P, 'if (s.fallos >= 3) {', 'if (s.fallos >= 9) {', 'por las cuentas de antes'],
  [T, 'if (f.estado === "paid" && f.mes < mesDe(next) &&', 'if (f.estado === "open" && f.mes < mesDe(next) &&', 'queda atrás sin visita'],
  [S5, "when p_st = 'cancelled' and p_det ? 'cuenta' then 'dada'", "when p_st = 'cancelled' and p_det ? 'cuenta' then 'fuera'", 'al cancelarla tarde no se cobra'],
  [S5, "m.state = 'paid' and plan_pago_en_duda(m.payment_id) is null", "m.state = 'paid'", 'queda atrás sin visita'],
  [T, "m.month = $2::date and m.state = 'paid' and s.id", "m.month = $2::date and s.id", 'nadie más cambia el estado'],
  [P, 'if (que === "saltar" && s.meses?.length) {', 'if (false) {', 'se puede saltar una visita'],
  [B, 'if (p.fijos) return { ok: false, msg: FIJA_NO_SALTA };', '', 'se puede saltar una visita'],
  [PE, '...(p.meses?.length ? (fija ? [', '...(false ? (fija ? [', 'se puede saltar una visita'],
  [B, 'typeof v.det.dia0 === "string" ? v.det.dia0 : v.dia', 'v.dia', 'más de 60 días'],
  [B, 'if (ymd > A.hasta) return no(', 'if (false) return no(', 'más de 60 días'],
  [S5, "if not new.details ? 'dia0' then", 'if true then', 'más de 60 días'],
  [ES, 'const dev = devPlan ? devPlan : ', 'const dev = ', 'sin mirar'],
  [PE, 'B?.pagada && B.cita && !B.tarde ? setPagado(que)', 'false ? setPagado(que)', 'sin mirar'],
  // S-111 · la ayuda de una visita de plan ya dada
  [AP, 'm.month = plan_mes_de_visita(o.details, o.scheduled_at, ci.timezone)', "m.month = date_trunc('month', o.scheduled_at)::date", 'no sale del cobro de su mes'],
  [AP, 'cobro_queda(p.id) as queda', 'p.amount_cents as queda', 'no sale del cobro de su mes'],
  [AP, 'if (v.filas) return { que: "no_se_sabe" };', '', 'no sale del cobro de su mes'],
  [P, 'x?.esta && x.n === 1 ? p.pid : null', 'x?.esta ? p.pid : null', 'que pudo pagar otra visita'],
  [AP, 'p.mal === "disputa" ? "disputa"', 'false ? "disputa"', 'con otra devolución en camino se devuelve'],
  [AP, 'm?.que === "cobrado" && !m.no ? m.pago : null', 'm?.que === "cobrado" ? m.pago : null', 'con otra devolución en camino se devuelve'],
  [COL, 'mes?.que === "cobrado" && (mes.no === "disputa" || mes.no === "camino")', 'false', 'con otra devolución en camino se devuelve'],
  [AP, ' for update of s`', '`', 'no toma todo en orden'],
  [AP, 'return pagoDeVisita(c, cita); // otra vez', 'return m; // otra vez', 'no toma todo en orden'],
  [AC, 'if (devuelve && pagoQueVuelve(mes) !== pagoQueVuelve(ahora)) throw', 'if (false) throw', 'puede salir dos veces'],
  [AC, "where id = $1::bigint and status = 'answered' and decision = 'alt'`, [h.id])).rowCount) return null;\n    const a = await cobros", "where id = $1::bigint`, [h.id])).rowCount) return null;\n    const a = await cobros", 'puede salir dos veces'],
  [AC, 'const alEquipo = sinMes && (', 'const alEquipo = false && (', 'promete un monto'],
  [AC, 'if (sinMes && dec === "alt") return', 'if (false) return', 'promete un monto'],
  ['apps/web/app/admin/Colas.tsx', 'const t = hayDelMes(h.mes, "equipo");', 'const t = { es: "", en: "" };', 'no sale de lo cobrado de verdad'],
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
