// Prueba al revés de falloUnaVez y planSinCuentaNoEsDelBanco (29 nov, LAUNCH 9q, 0249). (1) La clase «lo que un "no" de un cobro fuera de sesión deja
// en su flujo se aplica en un paso aparte, después de rechazar la intención»: cortado en medio, el plan del Hogar anotaba otra intención del mismo mes y
// la cobraba en el acto, sin el fallo ni el aviso; los días tarde perdían su renglón y sus avisos. (2) La clase «lo que no se cobró por algo del negocio
// se le cuenta al cliente como un "no" de su banco» (el plan sin la cuenta de cobro del negocio). Cada caso rompe el código real a propósito y SU guardián
// tiene que fallar con SU mensaje (o, en los de control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe
// archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, F1 = 'falloUnaVez', F2 = 'planSinCuentaNoEsDelBanco';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const CO = 'apps/web/lib/cobro-fuera.ts', PL = 'apps/web/lib/planes.ts', RE = 'apps/web/lib/rentas.ts', M = 'packages/db/migrations/0249_plan_fallo_una_vez_y_sin_cuenta.sql';
const UI = 'apps/web/app/(app)/plan/[num]/PlanEstado.tsx', PN = 'apps/web/app/panel/Citas.tsx', AT = 'apps/web/lib/admin-tx.ts', DA = 'apps/web/lib/dinero-alertas.ts';
const NO = 'rechaza una intención por un «no» sin dejar lo que se debe', DB = 'la base no impone lo debido de un «no»', FP = 'falloPlan: el fallo del mes se cuenta UNA vez';
// [guardián, archivo, texto bueno que se cambia, el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // ── falloUnaVez: el «no» deja lo que se debe en la MISMA sentencia que rechaza la intención ──
  [F1, CO, "fail_step = case when ${DEBE_FALLO_SQL} then 'owed' end where id = $1::bigint and status = 'pending'`, [a.id, codigo, pideTarjeta(a)]", "fail_step = null where id = $1::bigint and status = 'pending'`, [a.id, codigo, pideTarjeta(a)]", NO, 'terminarCobro rechaza el «no» del banco sin lo debido'],
  [F1, CO, "fail_step = case when ${DEBE_FALLO_SQL} then 'owed' end where id = $1::bigint and status = 'pending'`, [id, porque, tarjeta]", "fail_step = null where id = $1::bigint and status = 'pending'`, [id, porque, tarjeta]", NO, 'rechazarSinCobro (no lo confirmó con su banco) sin lo debido'],
  [F1, CO, 'pideTarjeta(a), motivo === "consulta_fallido"]', 'pideTarjeta(a), true]', 'terminarVieja: solo «consulta_fallido»', '«nunca llegó a Stripe» contado como un «no»'],
  [F1, CO, "detail->>'que' in ('tarde', 'dia')))`;", "detail->>'que' in ('tarde')))`;", 'falta DEBE_FALLO_SQL', 'el criterio deja fuera «un día más»'],
  // … la base
  [F1, M, "old.fail_step is null and new.fail_step = 'owed' and old.status = 'pending' and new.status = 'failed'", "old.fail_step is null and new.fail_step = 'owed'", DB, "la base deja 'owed' sin el rechazo (pending → failed)"],
  [F1, M, 'create index if not exists offsession_charges_fallo_idx', 'drop trigger if exists offsession_charges_fallo on offsession_charges;\ncreate index if not exists offsession_charges_fallo_idx', DB, 'una migración quita el disparador'],
  // … el plan: falloPlan, una vez, con el plan y la intención tomados
  [F1, PL, "    if (!(await CF.tomarFallo(c, id))) return;\n    const y = (await c.query<FalloLeido>", "    const y = (await c.query<FalloLeido>", FP, 'falloPlan sin tomar la intención (dos a la vez lo cuentan dos veces)'],
  [F1, PL, 'if (!y || !esperaFallo(y)) { await CF.cerrarFallo(c, id, false); return; }', 'if (!y) return;', FP, 'falloPlan cuenta el «no» aunque el plan ya no espere ese mes (o el cliente cambió la tarjeta)'],
  [F1, PL, '    await c.query(`select 1 from plan_subscriptions where id = $1::bigint for update`, [x.ref]);\n', '', FP, 'falloPlan sin el plan bloqueado antes de la intención'],
  [F1, PL, "unaVez: `plan_fallo:${id}` });", "});", FP, 'el aviso del «no» sin la llave de la intención (quien lo retoma lo repite)'],
  [F1, PL, '  if (r.enCamino) return false;\n  await falloPlan(a.id);', '  if (r.enCamino) return false;\n  await db().query(`update plan_subscriptions set fail_count = fail_count + 1 where id = $1::bigint`, [a.ref]);', 'el fallo del cobro del mes se cuenta en otro lugar que falloPlan', 'como estaba: el fallo contado aparte, después de rechazar'],
  [F1, PL, 'await CF.rechazarSinCobro(a.id, "plan_sin_verificar");\n      await falloPlan(a.id);', 'if ((await CF.rechazarSinCobro(a.id, "plan_sin_verificar")) && espera) await falloPlan(a.id);', 'terminarCobroPlan: después de rechazar la intención', 'el que no se confirmó con su banco, solo si lo rechazó él'],
  [F1, PL, '  if (debidos.length) { for (const id of debidos) await falloPlan(id); return; }\n', '', 'cobrarPeriodo: el «no» de una intención anterior', 'el plan anota otra intención sin aplicar el «no» que quedó debido (cobra el mes en el acto)'],
  // … las rentas: falloRenta
  [F1, RE, '  await falloRenta(a.id, desdeBarrido);\n  return no(r.msg.es, r.msg.en);\n}', '  await db().query(`update rentals set late_cents = 0 where id = $1::bigint`, [x.rid]);\n  return no(r.msg.es, r.msg.en);\n}', 'terminarCobroRenta: lo de un «no» de los días tarde', 'como estaba: los días tarde «sin cobrar» aparte, después de rechazar'],
  [F1, RE, '    if (!(await CF.tomarFallo(c, id))) return;\n    if (d.que === "dia") {', '    if (d.que === "dia") {', 'falloRenta: los días tarde «sin cobrar»', 'falloRenta sin tomar la intención'],
  [F1, RE, 'llave = `renta_tarde_fallo:${id}`', 'llave = `renta_tarde_fallo:${Date.now()}`', 'falloRenta: los días tarde «sin cobrar»', 'los avisos de los días tarde con una llave que no es la intención'],
  // … el barrido
  [F1, CO, "where fail_step = 'owed' and closed_at < now()", "where fail_step = 'owed' and closed_at > now()", 'barrerCobrosFuera no aplica, pasada la gracia', 'el barrido no retoma lo debido pasada la gracia'],
  // Controles: un comentario que cuenta el defecto no es el defecto; un rechazo de lo que nunca se mandó no debe nada.
  [F1, PL, 'export async function falloPlan(id: string): Promise<void> {', '// antes: update plan_subscriptions set fail_count = fail_count + 1 (rechazoPlan, aparte)\nexport async function falloPlan(id: string): Promise<void> {', null, 'control: un comentario con el defecto no es el defecto'],
  [F1, CO, 'export async function anotarIntento(', 'export async function soltarOtra(id: string) {\n  await db().query(`update offsession_charges set status = \'failed\', last_error = \'x\' where id = $1::bigint and status = \'pending\' and sent_at is null`, [id]);\n}\nexport async function anotarIntento(', null, 'control: soltar lo que nunca se mandó no es un «no» (no debe nada)'],
  // ── planSinCuentaNoEsDelBanco: el negocio sin cuenta de cobro no es un «no» del banco del cliente ──
  [F2, PL, 'if (!destino) { await esperaCuenta(subId, s); return; }', 'if (!destino) { await db().query(`update plan_subscriptions set fail_count = fail_count + 1 where id = $1::bigint`, [subId]); return; }', 'cobrarPeriodo cuenta el negocio sin cuenta de cobro', 'como estaba: sin cuenta del negocio, un intento fallido del cliente'],
  [F2, PL, "account_wait_at = now(), updated_at = now() where id = $1::bigint and status = 'active'", "account_wait_at = now(), fail_count = fail_count + 1, updated_at = now() where id = $1::bigint and status = 'active'", 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'la espera cuenta un fallo (al tercero, «cambia la tarjeta»)'],
  [F2, PL, '  if (pasarela.modo() === "apagado") return;\n', '', 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'con la tarjeta de la plataforma apagada, le pide al negocio su cuenta'],
  [F2, PL, "cancel_reason = 'plan_sin_cuenta' where kind = 'appointment'", "cancel_reason = 'plan_sin_cuenta' where kind = 'appointment' and false", 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'la espera deja la visita (la quita en ninguna)'],
  [F2, PL, '  await siguePorCuenta(x, hoy);\n', '', 'no sigue solo cuando el negocio la conecta', 'la espera no termina sola con la cuenta conectada'],
  [F2, PL, '      if (s.espera) return no(PLAN_ESPERA_REANUDAR.es, PLAN_ESPERA_REANUDAR.en);\n', '', 'planCliente: el plan que espera la cuenta del negocio', '«Reanudar» a mano lo saca de la espera'],
  [F2, PL, "and paused_until is null and account_wait_at is null then 'active'", "and paused_until is null then 'active'", 'planCliente: el plan que espera la cuenta del negocio', 'cambiar la tarjeta lo saca de la espera'],
  [F2, UI, 'paused: p.espera ? ["clock"', 'paused: false ? ["clock"', 'el plan del cliente que espera la cuenta del negocio', 'el plan del cliente dice «tu banco» o «en pausa» en vez de «en espera»'],
  [F2, UI, '!p.banco && !p.espera && p.st !== "cancelled" && pago', '!p.banco && p.st !== "cancelled" && pago', 'el plan del cliente que espera la cuenta del negocio', 'la pantalla ofrece «Cambiar la tarjeta» al que espera al negocio'],
  [F2, PN, 'x.espera ? E2("SIN CUENTA DE COBRO", "NO PAYOUT ACCOUNT") : ', '', 'el panel del negocio no dice', 'la fila del panel sin «sin cuenta de cobro»'],
  [F2, AT, "select 'plan:sin_cuenta' from plan_subscriptions ps", "select null from plan_subscriptions ps", 'Super Admin › Transacciones no dice', 'el Super Admin no lo dice'],
  [F2, DA, "then 'pending' else 'cuenta_lista' end where a.kind = 'account_missing'", "then 'pending' else 'pending' end where a.kind = 'account_missing'", 'la alerta account_missing', 'la alerta del equipo no se cierra sola'],
  [F2, M, "('plan_sigue', ", "('plan_sigue_x', ", 'la migración 0249 no trae las plantillas', 'falta la plantilla «tu plan sigue»'],
  // Control: un comentario que cuenta el defecto no es el defecto.
  [F2, PL, 'async function esperaCuenta(', '// antes: if (!destino) { await rechazoPlan(subId, s.op, s.num, s.uid); return; }\nasync function esperaCuenta(', null, 'control: un comentario con el defecto no es el defecto'],
];
for (const [G, f, a, b, msg, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
