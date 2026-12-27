// Prueba al revés de falloUnaVez y planSinCuentaNoEsDelBanco (29 nov, LAUNCH 9q, 0249). (1) La clase «lo que un "no" de un cobro fuera de sesión deja
// en su flujo se aplica en un paso aparte, después de rechazar la intención»: cortado en medio, el plan del Hogar anotaba otra intención del mismo mes y
// la cobraba en el acto, sin el fallo ni el aviso; los días tarde perdían su renglón y sus avisos. (2) La clase «lo que no se cobró por algo del negocio
// se le cuenta al cliente como un "no" de su banco» (el plan sin la cuenta de cobro del negocio). (3) 29 nov (0253) avisoFalloEspaciado: la clase «un aviso
// debido que no queda se reintenta en cada vuelta del barrido, sin espaciar» (lo aplicado de un «no» y la espera del plan). Cada caso rompe el código real a propósito y SU guardián
// tiene que fallar con SU mensaje (o, en los de control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe
// archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, F1 = 'falloUnaVez', F2 = 'planSinCuentaNoEsDelBanco', F3 = 'avisoFalloEspaciado';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const CO = 'apps/web/lib/cobro-fuera.ts', PL = 'apps/web/lib/planes.ts', RE = 'apps/web/lib/rentas.ts', M = 'packages/db/migrations/0249_plan_fallo_una_vez_y_sin_cuenta.sql', M50 = 'packages/db/migrations/0251_fallo_avisa_despues.sql', M53 = 'packages/db/migrations/0253_aviso_fallo_espaciado.sql', M81 = 'packages/db/migrations/0381_plan_cancelado_sin_avisos_debidos.sql';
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
  // … la base (el disparador de la última migración que lo define: desde la 0251, con 'applied' y sus avisos; desde la 0253, con los intentos de sus avisos)
  [F1, M53, "old.fail_step is null and new.fail_step = 'owed' and old.status = 'pending' and new.status = 'failed'", "old.fail_step is null and new.fail_step = 'owed'", DB, "la base deja 'owed' sin el rechazo (pending → failed)"],
  [F1, M50, 'create index if not exists offsession_charges_fallo2_idx', 'drop trigger if exists offsession_charges_fallo on offsession_charges;\ncreate index if not exists offsession_charges_fallo2_idx', DB, 'una migración quita el disparador'],
  [F1, M53, "and old.fail_notice is null and new.fail_notice is not null", "and new.fail_notice is not null", DB, 'los avisos anotados de lo aplicado se pueden cambiar después'],
  // … el plan: falloPlan, una vez, con el plan y la intención tomados
  [F1, PL, "    if (!(await CF.tomarFallo(c, id))) return;\n    const y = (await c.query<FalloLeido>", "    const y = (await c.query<FalloLeido>", FP, 'falloPlan sin tomar la intención (dos a la vez lo cuentan dos veces)'],
  [F1, PL, 'if (!y || !esperaFallo(y)) { await CF.cerrarFallo(c, id, false); return; }', 'if (!y) return;', FP, 'falloPlan cuenta el «no» aunque el plan ya no espere ese mes (o el cliente cambió la tarjeta)'],
  [F1, PL, '    await c.query(`select 1 from plan_subscriptions where id = $1::bigint for update`, [ref]);\n', '', FP, 'falloPlan sin el plan bloqueado antes de la intención'],
  [F1, PL, 'ref: ["plan", y.num], unaVez: `plan_fallo:${id}` }]);', 'ref: ["plan", y.num] }]);', FP, 'el aviso del «no» sin la llave de la intención (quien lo retoma lo repite)'],
  [F1, PL, 'unaVez: `plan_fallo:${id}` },\n', '},\n', FP, 'lo mismo en un plan con registro por mes (KG + JP)'],
  // 29 nov (revisión de Fable de 7e9b28f, 0251) · Como estaba en 7e9b28f: el aviso ANTES de decidir, con lo leído sin candado; o sin mandarlo después.
  [F1, PL, '  if (ref) await tx(async (c) => {', '  await (await import("./avisos")).avisar(String(ref), "plan_rechazo", {}, { unaVez: `plan_fallo:${id}` });\n  if (ref) await tx(async (c) => {', FP, 'el aviso del «no» antes de decidir (prometía un reintento que no se aplicaba)'],
  [F1, PL, '  if (sinCobro) await avisarPerdonadas([sinCobro]);\n  await CF.avisarFallo(id);\n}', '  if (sinCobro) await avisarPerdonadas([sinCobro]);\n}', FP, 'lo aplicado sin mandar su aviso después'],
  [F1, PL, 'const sigue = u.pausa || !u.retry ? SIGUE_PAUSA : sigueReintento(u.retry);', 'const sigue = sigueReintento(String(y.next));', FP, 'el aviso dice otra cosa que lo que se aplicó'],
  [F1, PL, '  if (r.enCamino) return false;\n  await falloPlan(a.id);', '  if (r.enCamino) return false;\n  await db().query(`update plan_subscriptions set fail_count = fail_count + 1 where id = $1::bigint`, [a.ref]);', 'el fallo del cobro del mes se cuenta en otro lugar que falloPlan', 'como estaba: el fallo contado aparte, después de rechazar'],
  [F1, PL, 'await CF.rechazarSinCobro(a.id, "plan_sin_verificar");\n      await falloPlan(a.id);', 'if ((await CF.rechazarSinCobro(a.id, "plan_sin_verificar")) && espera) await falloPlan(a.id);', 'terminarCobroPlan: después de rechazar la intención', 'el que no se confirmó con su banco, solo si lo rechazó él'],
  [F1, PL, '  if (debidos.length) { for (const id of debidos) await falloPlan(id); return; }\n', '', 'cobrarPeriodo: el «no» de una intención anterior', 'el plan anota otra intención sin aplicar el «no» que quedó debido (cobra el mes en el acto)'],
  // … las rentas: falloRenta
  [F1, RE, '  await falloRenta(a.id, desdeBarrido);\n  return no(r.msg.es, r.msg.en);\n}', '  await db().query(`update rentals set late_cents = 0 where id = $1::bigint`, [x.rid]);\n  return no(r.msg.es, r.msg.en);\n}', 'terminarCobroRenta: lo de un «no» de los días tarde', 'como estaba: los días tarde «sin cobrar» aparte, después de rechazar'],
  [F1, RE, '    if (!(await CF.tomarFallo(c, id))) return;\n    const x = (await c.query<Fila>', '    const x = (await c.query<Fila>', 'falloRenta: los días tarde «sin cobrar»', 'falloRenta sin tomar la intención'],
  [F1, RE, '\n  });\n  await CF.avisarFallo(id);\n}', '\n  });\n}', 'falloRenta: los días tarde «sin cobrar»', 'los días tarde aplicados sin mandar sus avisos después'],
  [F1, RE, '  if (a?.kind === "renta" && (d.que === "tarde" || d.que === "dia")) await tx(async (c) => {', '  if (a) await (await import("./avisos")).avisar(a.payer, "renta_devuelta", {}, { unaVez: `renta_tarde_fallo:${id}` });\n  if (a?.kind === "renta" && (d.que === "tarde" || d.que === "dia")) await tx(async (c) => {', 'falloRenta: los días tarde «sin cobrar»', 'el aviso de los días tarde antes de decidir'],
  [F1, RE, 'llave = `renta_tarde_fallo:${id}`', 'llave = `renta_tarde_fallo:${Date.now()}`', 'falloRenta: los días tarde «sin cobrar»', 'los avisos de los días tarde con una llave que no es la intención'],
  // … el barrido
  [F1, CO, "where fail_step in ('owed', 'applied') and closed_at < now()", "where fail_step in ('owed', 'applied') and closed_at > now()", 'barrerCobrosFuera no aplica, pasada la gracia', 'el barrido no retoma lo debido pasada la gracia'],
  [F1, CO, '    if (x.paso === "applied") await avisarFallo(x.id);\n    else if', '    if', 'barrerCobrosFuera no aplica, pasada la gracia', 'el barrido no manda los avisos de lo aplicado (cortado entre confirmar y avisar)'],
  [F1, CO, '  if (!ok && !x.viejo) {\n    await db().query(`update offsession_charges set fail_notice_tries', '  if (false) {\n    await db().query(`update offsession_charges set fail_notice_tries', 'barrerCobrosFuera no aplica, pasada la gracia', "lo aplicado queda 'done' aunque su aviso no haya llegado"],
  // Controles: un comentario que cuenta el defecto no es el defecto; un rechazo de lo que nunca se mandó no debe nada.
  [F1, PL, 'export async function falloPlan(id: string): Promise<void> {', '// antes: update plan_subscriptions set fail_count = fail_count + 1 (rechazoPlan, aparte)\nexport async function falloPlan(id: string): Promise<void> {', null, 'control: un comentario con el defecto no es el defecto'],
  [F1, CO, 'export async function anotarIntento(', 'export async function soltarOtra(id: string) {\n  await db().query(`update offsession_charges set status = \'failed\', last_error = \'x\' where id = $1::bigint and status = \'pending\' and sent_at is null`, [id]);\n}\nexport async function anotarIntento(', null, 'control: soltar lo que nunca se mandó no es un «no» (no debe nada)'],
  // ── planSinCuentaNoEsDelBanco: el negocio sin cuenta de cobro no es un «no» del banco del cliente ──
  [F2, PL, 'if (!destino) { await esperaCuenta(subId, s); return; }', 'if (!destino) { await db().query(`update plan_subscriptions set fail_count = fail_count + 1 where id = $1::bigint`, [subId]); return; }', 'cobrarPeriodo cuenta el negocio sin cuenta de cobro', 'como estaba: sin cuenta del negocio, un intento fallido del cliente'],
  [F2, PL, "account_wait_at = now(), notice_owed = $3::jsonb, updated_at = now() where id = $1::bigint and status = 'active'", "account_wait_at = now(), notice_owed = $3::jsonb, fail_count = fail_count + 1, updated_at = now() where id = $1::bigint and status = 'active'", 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'la espera cuenta un fallo (al tercero, «cambia la tarjeta»)'],
  // 29 nov (revisión de Fable de 7e9b28f, 0251) · Como estaba en 7e9b28f: los avisos de la espera antes de decidirla; el barrido que no los retoma; TOCA_PLAN
  // que toma una cuenta que cuentaDe no acepta; los avisos vaciados aunque otros se anotaran en medio.
  [F2, PL, '  const hecho = await tx(async (c) => {\n    await candadoCitas(c, subId);\n    const n =', '  await (await import("./avisos")).avisar(s.uid, "plan_espera_negocio", {}, { unaVez: `plan_sin_cuenta:${subId}:${s.next}` });\n  const hecho = await tx(async (c) => {\n    await candadoCitas(c, subId);\n    const n =', 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'el aviso de la espera antes de decidirla'],
  [F2, PL, '  await avisosPlan(x.id);\n  // 1. Pausa', '  // 1. Pausa', 'no sigue solo cuando el negocio la conecta', 'el barrido del plan no manda los avisos debidos de su espera'],
  [F2, PL, " and $2::text <> 'apagado' and exists (select 1 from negocio_cuenta_cobro(s.business_id) a where a.cobra", " and exists (select 1 from negocio_cuenta_cobro(s.business_id) a where a.cobra", 'no sigue solo cuando el negocio la conecta', 'TOCA_PLAN toma el plan que espera aunque la tarjeta de la plataforma esté apagada'],
  [F2, PL, "and notice_owed = $2::jsonb`, [subId, JSON.stringify(x.n)]", "`, [subId]", 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'los avisos debidos se vacían aunque se anotaran otros en medio'],
  [F2, PL, '  if (pasarela.modo() === "apagado") return;\n', '', 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'con la tarjeta de la plataforma apagada, le pide al negocio su cuenta'],
  [F2, PL, "scheduled_at > now() and number <> all($2::text[])`, [s.num, await repuestasPagadas(c, s.num)]);", "scheduled_at > now()`, [s.num]);", 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'la espera quita la visita de repuesto, que ya estaba pagada'],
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
  // E2 (10 dic, LAUNCH 9q «0249: lo que queda» (6) y (7)) · Como estaba: «¿hay una abierta?» y anotarla sin el candado del negocio (dos planes a la vez,
  // dos account_missing); la alerta que se reabre o se anuncia aunque ya estuviera; y el plan cancelado que se queda con avisos debidos.
  [F2, PL, "      await c.query(`select pg_advisory_xact_lock(hashtextextended('account_missing:' || $1::text, 0))`, [al.negocio]);\n", '', 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'la alerta del negocio sin su candado (dos planes a la vez abren dos)'],
  [F2, PL, 'return AL.anotarNuevaEnTx(c, "account_missing"', 'return AL.alertarEnTx(c, "account_missing"', 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'la alerta del plan y mes ya resuelta se reabre (alertarEnTx)'],
  [F2, PL, '      if (abierta) return false;\n', '', 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'anota la alerta aunque ya haya una abierta'],
  [F2, PL, 'if (nueva) await AL.avisarAlEquipo("account_missing"', 'await AL.avisarAlEquipo("account_missing"', 'esperaCuenta: el plan espera la cuenta del negocio SIN contar un fallo', 'avisa al equipo aunque la alerta no fuera nueva'],
  [F2, M81, "    new.notice_owed := null; new.notice_tries := 0; new.notice_next_at := null;\n", '', 'un plan que se cancela vacía sus avisos debidos', 'el plan cancelado se queda con sus avisos debidos'],
  [F2, M81, 'create trigger plan_subscriptions_cancelado_sin_avisos before update of status', '-- create trigger plan_subscriptions_cancelado_sin_avisos before update of status', 'un plan que se cancela vacía sus avisos debidos', 'el disparador del cancelado no queda'],
  // Control: un comentario que cuenta el defecto no es el defecto.
  [F2, PL, 'async function esperaCuenta(', '// antes: if (!destino) { await rechazoPlan(subId, s.op, s.num, s.uid); return; }\nasync function esperaCuenta(', null, 'control: un comentario con el defecto no es el defecto'],
  // ── avisoFalloEspaciado (0253): el aviso debido que no queda espera su turno, cada vez más espaciado, hasta las 24 h ──
  [F3, CO, 'export const AVISO_FALLO_ESPERA_MIN = [1, 5, 15, 30];', 'export const AVISO_FALLO_ESPERA_MIN = [0];', 'AVISO_FALLO_ESPERA_MIN no es una espera creciente', 'una espera de 0 min (cada vuelta)'],
  [F3, CO, 'AVISO_FALLO_ESPERA_MIN[Math.min(Math.max(0, n), AVISO_FALLO_ESPERA_MIN.length - 1)]!;', 'AVISO_FALLO_ESPERA_MIN[Math.max(0, n)] ?? 0;', 'esperaAviso:', 'pasada la lista, sin espera'],
  // … como estaba en la 0251: avisarFallo manda en cada llamada y no cuenta nada
  [F3, CO, "fail_step = 'applied' and ${FALLO_TURNO_SQL}`, [id, AVISO_FALLO_HORAS]", "fail_step = 'applied'`, [id, AVISO_FALLO_HORAS]", 'avisarFallo: mira su turno ANTES de mandar', 'avisarFallo manda fuera de su turno (el flujo que llega tarde, cada vuelta)'],
  [F3, CO, '  if (!ok && !x.viejo) {\n    await db().query(`update offsession_charges set fail_notice_tries', '  if (!ok && !x.viejo) return false;\n  if (false) {\n    await db().query(`update offsession_charges set fail_notice_tries', 'avisarFallo: mira su turno ANTES de mandar', 'como estaba: el intento que no quedó no se cuenta'],
  [F3, CO, "and fail_step = 'applied' and fail_notice_tries = $2::int`", "and fail_step = 'applied'`", 'avisarFallo: mira su turno ANTES de mandar', 'dos a la vez cuentan dos intentos'],
  [F3, CO, 'least(now() + make_interval(mins => $3::int), fail_step_at + make_interval(hours => $4::int))', 'now() + make_interval(mins => $3::int)', 'avisarFallo: mira su turno ANTES de mandar', 'el turno pasa de las 24 h (la alerta saldría hasta 30 min tarde)'],
  [F3, CO, '[id, x.n, esperaAviso(x.n), AVISO_FALLO_HORAS]', '[id, x.n, 0, AVISO_FALLO_HORAS]', 'avisarFallo: mira su turno ANTES de mandar', 'el turno siguiente es ya (cada vuelta)'],
  [F3, CO, ' and ${FALLO_TURNO_SQL})) and not (id = any($2::bigint[]))', ')) and not (id = any($2::bigint[]))', 'barrerCobrosFuera toma lo aplicado cuyo aviso no quedó fuera de su turno', 'el barrido toma lo aplicado en cada vuelta'],
  [F3, CO, 'export async function avisarFallo(', 'export async function avisarOtra(id: string) {\n  await mandarAvisos([]);\n}\nexport async function avisarFallo(', 'avisarOtra manda avisos debidos (mandarAvisos) sin mirar su turno', 'otra función que manda avisos debidos sin su turno'],
  // … y en la espera del plan
  [F3, PL, 'and notice_owed is not null and (notice_next_at is null or notice_next_at <= now())`, [subId', 'and notice_owed is not null`, [subId', 'avisosPlan: mira su turno ANTES de mandar', 'avisosPlan manda fuera de su turno (abrir el plan, cada vuelta)'],
  [F3, PL, 'and notice_owed = $2::jsonb and notice_tries = $3::int`', 'and notice_owed = $2::jsonb`', 'avisosPlan: mira su turno ANTES de mandar', 'dos a la vez cuentan dos intentos'],
  [F3, PL, "(notice_owed->>'desde')::timestamptz + make_interval(hours => $5::int))", "now() + make_interval(mins => $4::int))", 'avisosPlan: mira su turno ANTES de mandar', 'el turno pasa de las 24 h'],
  [F3, PL, 'where notice_owed is not null and (notice_next_at is null or notice_next_at <= now())\n', 'where notice_owed is not null\n', 'TOCA_PLAN toma el plan con avisos debidos fuera de su turno', 'TOCA_PLAN: la lista de candidatos toma el plan en cada vuelta'],
  [F3, PL, 'or (s.notice_owed is not null and (s.notice_next_at is null or s.notice_next_at <= now()))', 'or s.notice_owed is not null', 'TOCA_PLAN toma el plan con avisos debidos fuera de su turno', 'TOCA_PLAN: la condición del plan lo toma en cada vuelta'],
  // … la base
  [F3, M53, "if old.fail_step is distinct from 'applied' or new.fail_step is distinct from 'applied' or ", 'if ', 'la base no impone los intentos del aviso de lo aplicado', 'la base deja contar intentos fuera de lo aplicado'],
  [F3, M53, '  elsif new.fail_notice_next_at is distinct from old.fail_notice_next_at then\n', '  elsif false then\n', 'la base no impone los intentos del aviso de lo aplicado', 'el turno cambia sin un intento'],
  [F3, M53, '  if new.notice_owed is distinct from old.notice_owed then new.notice_tries := 0; new.notice_next_at := null; return new; end if;\n', '', 'la base no impone los intentos de los avisos debidos del plan', 'avisos nuevos heredan los intentos de los de antes'],
  [F3, M53, 'create trigger plan_subscriptions_aviso before insert', '-- create trigger plan_subscriptions_aviso before insert', 'la base no impone los intentos de los avisos debidos del plan', 'el disparador del plan no queda'],
  // Control: un comentario que cuenta el defecto no es el defecto.
  [F3, PL, 'export async function avisosPlan(subId: string): Promise<void> {', '// antes: mandarAvisos(x.n.avisos) en cada vuelta, sin turno\nexport async function avisosPlan(subId: string): Promise<void> {', null, 'control: un comentario con el defecto no es el defecto'],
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
