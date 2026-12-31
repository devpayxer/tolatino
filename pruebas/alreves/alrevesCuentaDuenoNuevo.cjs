// Prueba al revés del guardián cuentaDelDuenoNuevo (1144, 24 dic): una cuenta de cobro por dueño y lo cobrado antes, con la suya.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([cuentaDelDuenoNuevo]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cuentaDelDuenoNuevo', M = 'packages/db/migrations/1144_cuenta_de_cobro_por_dueno.sql', M5 = 'packages/db/migrations/1145_cobro_recuerda_su_cuenta.sql';
const MS = require('../lib/ultima-fn.cjs').archivoUltimaFn('event_settlements_antes'); // la última que la define (hoy la 1333)
const M7 = 'packages/db/migrations/1247_boletos_del_dueno_que_vendio.sql', LQ = 'apps/web/lib/evt-liquidacion.ts', BO = 'apps/web/lib/boletos.ts', BD = 'apps/web/lib/boletos-despues.ts'; // S-72: el boleto es de quien era el dueño al venderse
const M8 = 'packages/db/migrations/1474_dueno_que_se_va.sql'; // S-156
const M9 = 'packages/db/migrations/1475_de_quien_es.sql'; // S-157
const casos = [
  [G, M, "after update of owner_user_id on businesses", "after insert on businesses"],
  [G, M, "    delete from stripe_accounts where business_id = new.id;\n", ""],
  [G, M, "cuenta_que_queda(p.owner_user_id) = cuenta_que_queda(new.owner_user_id) and ", ""],
  [G, M, "new.payouts_paused := true;", "    null;"],
  [G, M, "using ((select acceso_ve_todo())) with check", "using (true) with check"],
  [G, M, "create trigger stripe_accounts_past_no_borra before delete", "create trigger stripe_accounts_past_no_borra before truncate"],
  [G, M5, "create trigger payments_cuenta before insert or", "create trigger payments_cuenta before"],
  [G, M5, "if old.cuenta_cobro is not null then new.cuenta_cobro := old.cuenta_cobro; end if;", ""],
  [G, M5, "    (select c.destination from card_attempts c where c.payment_intent = new.stripe_payment_intent and c.destination is not null order by c.id desc limit 1),\n", ""],
  [G, M7, "o.business_id = p_negocio and o.at <= p_at order", "o.business_id = p_negocio order"],
  [G, M7, "where cuenta_que_queda(a.owner_user_id) = d.uid or not exists", "where true or not exists"],
  [G, MS, "evt_liq_deuda_de(new.business_id, a.stripe_account_id, new.id)", "evt_liq_deuda(new.business_id, new.id)"],
  [G, M7, "where s.business_id = biz and s.destination = acct and", "where s.business_id = biz and"],
  [G, MS, "from evt_tramo_cuenta(new.event_date_id, new.tramo)", "from evt_liq_cuenta(new.event_date_id)"],
  [G, require('../lib/ultima-fn.cjs').archivoUltimaFn('evt_tramo_calc'), "fid and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo)\n  ), viva as", "fid\n  ), viva as"],
  [G, M7, "s.cleared_nuevo and evt_tramo_dueno(biz, s.tramo) is not distinct from k.uid", "s.cleared_nuevo"],
  [G, LQ, "on conflict (event_date_id, tramo)", "on conflict (event_date_id)"],
  [G, LQ, '`select ${MIA("$3")} as mia, s.tramo', "`select false as mia, s.tramo"],
  [G, BO, " cross join lateral (select evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) as hoy) h\n        where o.kind = 'tickets' and o.business_id = $2", " cross join lateral (select true as hoy) h\n        where o.kind = 'tickets' and o.business_id = $2"],
  [G, BO, "case when h.hoy then coalesce((select sum(r.amount_cents)", "case when true then coalesce((select sum(r.amount_cents)"],
  [G, BD, "if (!o.hoy) throw no(", "if (false) throw no("],
  [G, BD, " and evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) and (o.details->>'event_id')", " and (o.details->>'event_id')"],
  [G, "apps/web/lib/datos/exportar.ts", "sum(case when ${SUYO} and not ${DE_DOCTORES} then case when", "sum(case when not ${DE_DOCTORES} then case when"],
  [G, "apps/web/lib/datos/exportar.ts", '${siD("case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end", "total_cents")}', "o.total_cents"],
  [G, "apps/web/lib/datos/exportar.ts", "else not coalesce(operacion_de_dueno_anterior(o.business_id, o.id), false) end)", "else true end)"],
  [G, "apps/web/lib/evt-cambios.ts", "  await avisarAntesCx(cx).catch(() => undefined);\n", ""],
  [G, "apps/web/lib/evt-cambios.ts", " join refunds r on r.payment_id = p.id and r.idem_key = 'evtcx-' || $2 || '-' || o.id and", " join refunds r on r.payment_id = p.id and"],
  [G, "apps/web/lib/evt-cambios.ts", 'avisar(v.uid, "evt_movido_antes"', 'avisar(v.uid, "evt_movido"'],
  [G, "apps/web/lib/evt-cambios.ts", " filter (where $2::boolean or z.hoy), 0)::int as monto", ", 0)::int as monto"],
  [G, "apps/web/lib/evt-cambios.ts", "case when $2::boolean then x.refunded_cents", "case when true then x.refunded_cents"],
  [G, "apps/web/lib/disputas.ts", "const antes = await deAntes(r.op);", "const antes = null;"],
  [G, "apps/web/lib/disputas.ts", "const antes = await deAntes(d.op)", "const antes = null"],
  [G, "apps/web/lib/disputas.ts", "const antes = await deAntes(d.op);", "const antes = null;"], // la corrección de una consulta del banco
  [G, LQ, 'if (d) await avisarDeSuDinero(biz, tramo, "evt_pago_retenido"', 'if (d) await avisarDeSuDinero(biz, "0", "evt_pago_retenido"'],
  [G, BD, "o.pay_mode = 'app' and evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) and t.status", "o.pay_mode = 'app' and t.status"],
  [G, "apps/web/lib/dinero-alertas.ts", "vendioEsosBoletos(db(), s.id, ...(a.ops ?? []))", "Promise.resolve(false)"],
  [G, "apps/web/lib/ayuda-cita.ts", "v where not v.hoy`", "v where false`"],
  [G, "apps/web/app/admin/acciones-colas.ts", "vendioEsosBoletos(c, s.id, q.op)", "Promise.resolve(false)"],
  [G, "apps/web/lib/soporte-equipo.ts", "vendioEsosBoletos(c, s.id, k.operation_id)", "Promise.resolve(false)"],
  [G, "apps/web/app/panel/acciones-cobros.ts", "select stripe_account_id as a from stripe_accounts where business_id = $1 and (owner_user_id is null or cuenta_que_queda(owner_user_id) = cuenta_que_queda($2::uuid))`, [a.negocio.id, a.yo.id]", "select stripe_account_id as a from stripe_accounts where business_id = $1`, [a.negocio.id]"],
  [G, "apps/web/app/admin/acciones-colas.ts", "vendioEsosBoletos(db(), s.id, vd?.op)", "Promise.resolve(false)"],
  [G, "apps/web/app/panel/acciones-cobros.ts", "cuentaCrear(k.clave,", "cuentaCrear(a.negocio.id,"],
  [G, "apps/web/app/panel/acciones-cobros.ts", "if (!(await mismoDueno(c, a.negocio.id, k.dueno))) return null;", ""],
  [G, "apps/web/lib/cuenta-cobro-dueno.ts", " for update`", "`"],
  [G, "apps/web/lib/cuenta-cobro-dueno.ts", "update(r.dueno ?? \"sin-dueno\")", "update(\"\")"],
  [G, "apps/web/lib/rentas.ts", "p.cta ?? (await cuentaDe(db(), p.biz))", "await cuentaDe(db(), p.biz)"],
  [G, "apps/web/lib/rentas.ts", "return s ? (s.cobra ? s.cuenta : null) : cuentaDe(db(), negocio);", "return cuentaDe(db(), negocio);"],
  [G, "apps/web/lib/estimados.ts", "destino: p.cta ?? (t.on ? t.cuenta : null)", "destino: t.on ? t.cuenta : null"],
  [G, "apps/web/lib/estimados.ts", "t = suya ? { on: suya.cobra, cuenta: suya.cuenta } : await tarjetaDe(o.biz)", "t = await tarjetaDe(o.biz)"],
  [G, "apps/web/lib/mercado.ts", "destino: cuenta, pm: p.pm", "destino: T.cuenta, pm: p.pm"],
  [G, "apps/web/lib/drive-dinero.ts", "coalesce(operacion_cuenta_cobro(r.operation_id), (select k.cuenta from negocio_cuenta_cobro(r.business_id) k)) as acct", "(select k.cuenta from negocio_cuenta_cobro(r.business_id) k) as acct"],
  [G, "apps/web/lib/cobros.ts", " and stripe_account_id = $6`", "`"],
  [G, "apps/web/lib/evt-liquidacion.ts", "evt_liq_deuda_de($1, $2) as d`, [biz, dest]", "evt_liq_deuda($1) as d`, [biz]"],
  [G, "apps/web/lib/evt-liquidacion.ts", "exists (select 1 from evt_tramo_cuenta(s.event_date_id, s.tramo) a where evt_tramo_otro_lado(s.event_date_id, a.stripe_account_id, s.tramo)) as modo", "exists (select 1 from stripe_accounts a where a.business_id = s.business_id and evt_liq_otro_lado(s.event_date_id, a.stripe_account_id)) as modo"],
  [G, "apps/web/lib/pagos-banco.ts", " and stripe_account_id = (select a.stripe_account_id from stripe_accounts a where a.business_id = $1::text)", ""],
  [G, "apps/web/lib/conciliacion.ts", "union select stripe_account_id, simulated from stripe_accounts_past where payouts_enabled and restored_at is null", ""],
  [G, "apps/web/lib/pagos/intento-tarjeta.ts", " || (f.destino && f.destino !== (x.destino ?? null))", ""],
  [G, M, "    insert into business_owner_changes (business_id, from_owner, to_owner) values (new.id, old.owner_user_id, new.owner_user_id);\n", "    null;\n"],
  [G, M, "    if cuenta_que_queda(a.owner_user_id) = ", "    if a.owner_user_id is null or cuenta_que_queda(a.owner_user_id) = "],
  [G, "apps/web/lib/evt-liquidacion.ts", " and ($3::boolean or evt_tramo_de_hoy(e.business_id, t.tramo))", " and $3::boolean is not null"],
  [G, "apps/web/lib/cobros.ts", " and not cuenta_de_otra_persona($1, p.cuenta_cobro) order by", " order by"],
  [G, "apps/web/lib/cobros.ts", " and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))", ""],
  [G, "apps/web/lib/pagos/pasarela.ts", "!(await soltarOtraCuenta(x.idem, x.destino, x.usuario.id))", "false"],
  [G, "apps/web/lib/rentas.ts", "a.pm, a.destino]);", "a.pm, null]);"],
  [G, "apps/web/app/panel/acciones-cobros.ts", "if (k.anterior && k.dueno !== a.yo.id) return no(", "if (false) return no("],
  [G, "apps/web/lib/datos/exportar.ts", "cuenta_de_otra_persona($1, p.cuenta_cobro) else", "false else"],
  [G, "apps/web/lib/drive-panel.ts", " and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))", ""],
  [G, "apps/web/lib/reparto-paga.ts", " or not operacion_de_banco_anterior($1, l.operation_id)", " or true"],
  [G, "apps/web/lib/reparto-paga.ts", "operacion_de_banco_anterior", "operacion_de_dueno_anterior"],
  [G, "apps/web/lib/cobros.ts", "operacion_de_banco_anterior", "operacion_de_dueno_anterior"],
  [G, "apps/web/lib/cobros.ts", "and not cuenta_de_dueno_anterior($1, p.cuenta_cobro)`, [negocio]),", "and not cuenta_de_otra_persona($1, p.cuenta_cobro)`, [negocio]),"],
  [G, "apps/web/lib/admin-dinero.ts", "cuenta_de_dueno_anterior", "cuenta_de_otra_persona"],
  [G, "apps/web/lib/drive-panel.ts", "cuenta_de_dueno_anterior", "cuenta_de_otra_persona"],
  [G, "apps/web/lib/cobros.ts", " or not operacion_de_banco_anterior($1, l.operation_id)", " or true"],
  [G, M8, "and o.at > p_at order", "order"], // la regla de la 1147, hoy en la 1474
  [G, M8, ", negocio_ultimo_dueno(p_negocio)))", "))"],
  [G, M8, "after update of owner_user_id on businesses for each row\n  when", "after insert on businesses for each row\n  when"],
  [G, M8, "    insert into business_owner_exits (business_id, owner) values (new.id, old.owner_user_id);\n", "    null;\n"],
  [G, M8, "      insert into business_owner_changes (business_id, from_owner, to_owner) values (new.id, v, new.owner_user_id);\n", "      null;\n"],
  [G, M8, "order by x.at desc, x.id desc limit 1", "order by x.at, x.id limit 1"],
  [G, M8, "using ((select acceso_ve_todo())) with check", "using (true) with check"],
  [G, M8, "business_owner_exits_fija before update or delete", "business_owner_exits_fija before truncate"],
  [G, M8, "     and not exists (select 1 from fogon_liquidaciones l where l.business_id = a.negocio)\n", ""],
  [G, M8, "     and not exists (select 1 from event_settlements s where s.business_id = a.negocio)\n", ""],
  [G, M8, "(not z.limpia or ", "("],
  [G, M9, "\n                    and (cuenta_que_queda(p.owner_user_id) = cuenta_que_queda(b.owner_user_id)) is not true", ""],
  [G, M9, "cuenta_que_queda(b.owner_user_id)) is not true", "cuenta_que_queda(b.owner_user_id)) is false"],
  [G, M9, "then cuenta_de_otra_persona(p_negocio, x.cta)", "then cuenta_de_dueno_anterior(p_negocio, x.cta)"],
  [G, M9, "then cuenta_de_dueno_anterior(p_negocio, x.cta)", "then cuenta_de_otra_persona(p_negocio, x.cta)"],
  [G, M9, " and u.status <> 'deleted' and u.purged_at is null for key share", " and u.status <> 'deleted' for key share"],
  [G, M9, " and u.purged_at is null for key share", " and u.purged_at is null"],
  [G, M9, "if not found then return null; end if;", ""],
  [G, M9, "create trigger notifications_a_quien_esta before insert on notifications for each row execute function notifications_a_quien_esta();", ""],
  [G, "apps/web/lib/avisos.ts", " and u.status <> 'deleted' and u.purged_at is null\n", "\n"],
  [G, M8, "     and not exists (select 1 from negocio_traspasos t where t.business_id = a.negocio and t.status = 'applied')\n", ""],
  [G, M8, "u.purged_at is not null and m.removed_reason = 'left' as limpia", "true as limpia"],
  [G, M8, "  on conflict (business_id) do nothing returning 1)", "  on conflict (business_id) do nothing returning 1), m as (delete from business_owner_dudas)"],
  [G, M8, "negocio_sin_dueno(), negocio_ultimo_dueno(text), negocio_dueno_al", "negocio_sin_dueno(), negocio_dueno_al"],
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
