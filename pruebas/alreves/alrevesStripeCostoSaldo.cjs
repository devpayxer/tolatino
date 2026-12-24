// Prueba al revés del guardián stripeCostoSaldoCalendario (E1, 10 dic: el costo real de la tarjeta, el saldo negativo de las cuentas conectadas y el calendario
// de pagos en las cuentas que ya existían). Cada caso siembra UN defecto (el calendario sin debit_negative_balances, a mano o con otro día; las cuentas viejas sin
// marca; las sillas fuera del barrido; la conciliación sin el balance_transaction o sin guardarlo; el costo con la comisión de To'Latino; la cancelación con la
// fórmula a mano o preguntando dentro de su transacción; el costo guardado que se puede cambiar; el saldo sin vigilar, leído con la cuenta de la plataforma,
// una cuenta que no contesta tomada por buena, la alerta que no se cierra, la selección que recorre todas las cuentas; las lecturas que se pueden cambiar),
// corre el guardián solo y exige SU renglón; después restaura el archivo (try/finally). No toca la base.
// Uso: node pruebas/alreves/alrevesStripeCostoSaldo.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'stripeCostoSaldoCalendario';
const M2 = 'packages/db/migrations/0322_transferencia_el_lunes.sql', EP = 'apps/web/app/panel/EventosPanel.tsx', EVC = 'apps/web/app/panel/EventosCambios.tsx';
const PA = 'apps/web/lib/pagos/pasarela.ts', CT = 'apps/web/lib/costo-tarjeta.ts', CO = 'apps/web/lib/conciliacion.ts', EC = 'apps/web/lib/evt-cambios.ts',
  SC = 'apps/web/lib/saldo-conectadas.ts', PB = 'apps/web/lib/pagos-banco.ts', BA = 'apps/web/lib/barrido.ts', M = 'packages/db/migrations/0321_stripe_costo_saldo_calendario.sql',
  DA = 'apps/web/lib/dinero-alertas.ts';
// [qué, archivo, buscar, poner]
const casos = [
  ['el calendario sin debit_negative_balances', PA, ', debit_negative_balances: true });', ' });'],
  ['877: el calendario sin delay_days mínimo', PA, 'weekly_anchor: "tuesday", delay_days: "minimum" }', 'weekly_anchor: "tuesday" }'],
  ['el calendario los lunes', PA, 'weekly_anchor: "tuesday", delay_days: "minimum" }, debit_negative_balances', 'weekly_anchor: "monday", delay_days: "minimum" }, debit_negative_balances'],
  ['la cuenta nueva con su calendario a mano', PA, 'settings: { payouts: CALENDARIO(false) },', 'settings: { payouts: { schedule: { interval: "weekly", weekly_anchor: "tuesday" } } },'],
  ['reanudar con su calendario a mano', PA, '{ settings: { payouts: CALENDARIO(pausar) } }', '{ settings: { payouts: { ...CALENDARIO(pausar), debit_negative_balances: false } } }'],
  ['las cuentas viejas de los negocios sin marca', M, 'update stripe_accounts set payouts_sync_at = now() where not simulated and payouts_sync_at is null;\n', ''],
  ['las cuentas viejas de las sillas sin marca', M, 'update member_payout_accounts set payouts_sync_at = now() where not simulated and payouts_sync_at is null;\n', ''],
  ['las sillas marcadas fuera del barrido', PB, '  if (!(await pasarela.cuentaPagos(x.acct, x.paused).catch(() => false))) return false;', '  if (!(await Promise.resolve(true))) return false;'],
  ['la marca de la silla se limpia aunque cambió', PB, 'where member_id = $1::uuid and payouts_sync_at = $2::timestamptz and payouts_paused = $3`', 'where member_id = $1::uuid and $2::text is not null and $3::boolean is not null`'],
  ['la conciliación sin el balance_transaction', PA, '{ expand: ["data.latest_charge.balance_transaction"] }', '{ expand: ["data.latest_charge"] }'],
  ['la conciliación no guarda el costo', CO, '(await import("./costo-tarjeta")).guardarCostos(st.intents)', 'Promise.resolve(st.intents.length)'],
  ['el costo real con la comisión de To\'Latino', PA, 'bt.fee_details!.filter((d) => d && d.type === "stripe_fee")', 'bt.fee_details!.filter((d) => !!d)'],
  ['costoTarjeta sin expandir el balance_transaction', PA, '{ expand: ["latest_charge.balance_transaction"] }', '{ expand: ["latest_charge"] }'],
  ['guardarCostos pisa un costo ya guardado', CT, 'where p.stripe_payment_intent = v.pi and p.stripe_fee_cents is null and', 'where p.stripe_payment_intent = v.pi and'],
  ['la cancelación con la fórmula a mano', EC, 'await CT.costoAbsorbido(c, op, d.total)', '{ centavos: Math.round(d.total * 0.029) + 30, real: false }'],
  ['la cancelación pregunta el costo dentro de su transacción', EC, 'try { CT = await import("./costo-tarjeta"); await CT.leerCostoDeOperacion(op); }', 'try { CT = await import("./costo-tarjeta"); }'],
  ['el estimado calculado aparte en otro archivo', DA, 'import { usd as money, motivoDinero, MOTIVO_DEVOLUCION_MAX } from "./dinero-comun";', 'import { usd as money, motivoDinero, MOTIVO_DEVOLUCION_MAX } from "./dinero-comun";\nexport const costoAparte = (x: number) => Math.round(x * 0.029) + 30;'],
  ['el costo guardado se puede cambiar', M, 'create trigger payments_costo_fijo before update of stripe_fee_cents on payments', 'create trigger payments_costo_otro before update of stripe_fee_cents on payments'],
  ['el barrido sin vigilar el saldo', BA, '["saldoConectadas", async () => (await import("./saldo-conectadas")).vigilarSaldos()],', ''],
  ['el saldo de la cuenta de la plataforma (sin Stripe-Account)', PA, '("GET", "/v1/balance", undefined, { cuenta })', '("GET", "/v1/balance", undefined, {})'],
  ['una cuenta que no contestó se da por buena', SC, '  if (!s.ok) return;\n', ''],
  ['la alerta del saldo no se cierra sola', SC, 'cerrarAlertaSola("connected_negative", abierta, NOTA_CIERRE)', 'Promise.resolve(false)'],
  ['la alerta se abre en cada vuelta', SC, 'total < 0 && !abierta', 'total < 0'],
  ['la selección recorre todas las cuentas', SC, "r.status = 'done' and r.created_at > now() - make_interval(days => $1::int)", "r.status = 'done'"],
  ['abierta = sin ninguna nota de cierre (la reabierta queda «cerrada» y avisa en cada vuelta)', SC, "order by n.at desc, n.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano')", "order by n.at asc, n.id asc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano')"],
  ['el barrido mira la alerta abierta sin la regla de la última nota', SC, "left(a.subject_id, length($1)) = $1 and ${ABIERTA(\"a\")}", "left(a.subject_id, length($1)) = $1 and true"],
  ['la selección sin tope', SC, 'order by c.acct limit ${TANDA}', 'order by c.acct'],
  ['un intento sin respuesta cuenta como mirada (seis horas sin volver a preguntar)', SC, 'case when k.answered then make_interval(hours => $2::int) else make_interval(mins => $6::int) end', 'make_interval(hours => $2::int)'],
  ['la vuelta del saldo sin tope de tiempo', SC, 'if (i > 0 && Date.now() - t0 >= tope) { res.quedan = L.length - i; break; }', ''],
  ['la vuelta del saldo de una en una', SC, 'await Promise.all(L.slice(i, i + LOTE).map(', 'await Promise.all(L.slice(i, i + 1).map('],
  ['lo resuelto por el equipo vuelve a alertar cada día', SC, 'if (r?.calma && !r.repuso && total >= alResolver) { res.calladas++; return; }', ''],
  ['lo resuelto por el equipo calla aunque empeore', SC, 'if (r?.calma && !r.repuso && total >= alResolver) { res.calladas++; return; }', 'if (r?.calma && !r.repuso) { res.calladas++; return; }'],
  ['un desglose sin stripe_fee cae en bt.fee', PA, '  if (det && !det.length) return undefined;\n', ''],
  ['las disputas recientes sin su índice', M, 'create index if not exists disputes_creado_idx on disputes (created_at);\n', ''],
  ['stripe_fee_cents con su CHECK en la columna', M, 'alter table payments add column if not exists stripe_fee_cents integer;', 'alter table payments add column if not exists stripe_fee_cents integer check (stripe_fee_cents >= 0);'],
  ['el costo de la tarjeta tumba la conciliación si su módulo no carga', CO, 'try { await (await import("./costo-tarjeta")).guardarCostos(st.intents); }\n    catch (e) {', 'await (await import("./costo-tarjeta")).guardarCostos(st.intents).catch((e) => {'],
  ['la cancelación sin su try en el import del costo', EC, '    try { CT = await import("./costo-tarjeta"); await CT.leerCostoDeOperacion(op); }\n    catch (e) {', '    CT = await import("./costo-tarjeta"); await CT.leerCostoDeOperacion(op);\n    if (CT === null) {'],
  ['877: la transferencia vuelve al martes (el mismo día que el banco)', M2, 'set def = 1, editable = false,', 'set def = 2, editable = false,'],
  ['877: evt_pago_dia vuelve a editarse', M2, 'set def = 1, editable = false,', 'set def = 1, editable = true,'],
  ['877: pay_on se mueve con el disparador encendido (el update no hace nada)', M2, 'alter table event_settlements disable trigger user;\n', ''],
  ['877: el disparador no se vuelve a encender', M2, 'alter table event_settlements enable trigger user;\n', ''],
  ['877: la base ya no impone la regla', M2, 'if t <> ((b + 5) % 7) + 1 then', 'if false then'],
  ['877: platform_config sin la regla', M2, 'create trigger platform_config_transferencia_antes_del_banco after insert or update or delete on platform_config for each row', 'create trigger platform_config_transferencia_antes_del_banco after insert on platform_config for each row'],
  ['877: la regla vuelve a ser por sentencia (lee la configuración en cada escritura y cuelga cfgcarrera9t)', M2, 'on config_keys for each row execute function config_transferencia_antes_del_banco();', 'on config_keys for each statement execute function config_transferencia_antes_del_banco();'],
  ['877: la regla lee la configuración aunque la fila sea de otra clave', M2, "  if not ((tg_op <> 'DELETE' and new.key in ('evt_pago_dia', 'pagos_banco_dia')) or (tg_op <> 'INSERT' and old.key in ('evt_pago_dia', 'pagos_banco_dia'))) then\n    return null;\n  end if;\n", ''],
  ['877: «a tu banco» con el día de la transferencia', EP, 'A TU BANCO CON EL PAGO DEL ${diaSemana(X.cfg.bancoDia, true).toUpperCase()}', 'A TU BANCO CON EL PAGO DEL ${diaSemana(X.cfg.pagoDia, true).toUpperCase()}'],
  ['877: «te llega a tu banco» con el día de la transferencia', EVC, 'sale a tu banco con el pago del día siguiente (${diaSemana(L.bancoDia, true)};', 'sale a tu banco con el pago del día siguiente (${diaSemana(L.pagoDia, true)};'],
  ['las lecturas del saldo se pueden cambiar', M, 'create trigger connected_balance_checks_no_cambia before update or delete on connected_balance_checks', 'create trigger connected_balance_checks_no_cambia before delete on connected_balance_checks'],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr) + String(e.stdout); }
};
const renglon = (salida) => salida.split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? '';
total++; const limpio = !renglon(correr()); if (limpio) bien++; console.log(`  ${limpio ? '✓' : '✗'} ${G} pasa limpio antes de inyectar`);
for (const [que, rel, buscar, poner] of casos) {
  total++;
  const f = path.join(R, rel), antes = fs.readFileSync(f, 'utf8');
  if (!antes.includes(buscar)) { console.log(`  ✗ ${que}: no encontré el texto a cambiar en ${rel}: ${buscar.slice(0, 80)}`); continue; }
  try {
    fs.writeFileSync(f, antes.replace(buscar, poner));
    const r = renglon(correr());
    if (r) { bien++; console.log(`  ✓ ${que} → ${r.trim().slice(0, 160)}`); } else console.log(`  ✗ ${que}: el guardián no lo vio`);
  } finally { fs.writeFileSync(f, antes); }
}
console.log(`\n${bien === total ? '✓' : '✗'} alrevesStripeCostoSaldo: ${bien}/${total}`);
process.exit(bien === total ? 0 : 1);
