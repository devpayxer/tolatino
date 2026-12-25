// Prueba al revés de 0267 (3 dic) · El webhook de Stripe que falla se vuelve a procesar (guardián webhookSeReprocesa; LAUNCH 9t «el webhook de Stripe que
// falla no se vuelve a procesar», revisión de Fable de 546e024). Cada caso deshace un arreglo a propósito y el guardián tiene que fallar con SU mensaje;
// después se restaura y los guardianes quedan limpios:
//   la ruta que responde 200 a «ocupado» o a «error»; procesarEvento que vuelve a «returning id» / «repetido» sin reclamar; el reclamo sin mirar
//   processed_at, sin tomar el de un proceso que murió, que no suelta al fallar o que dice «aplicado»; el barrido solo de los que anotaron error, sin su
//   tope o sin su fin, y fuera del barrido central; las verificaciones ya 'verificada' que no siguen (los dos eventos); la devolución fallida repetida
//   que no vuelve a mirar su alerta, o la alerta que se traga su error; webhook_stuck sin su cierre, su nombre, la base o la ayuda.
//   Revisión de Fable de e59d2ad: soltar y marcar sin mirar el reclamo propio (M3); el barrido sin su espera creciente, con los apartados o que deja la
//   tarea roja por uno ya alertado (M5, M2); la migración sin el corte (M2); y la clase M1/M4 (guardián eventoViejoNoPisa): un `case` sin clasificar o en
//   las dos listas, el objeto sin tomar o sin mirar si ya hay uno más nuevo; el aviso de la disputa o del cobro de Pro sin su llave o sin decir si quedó.
//   Tercera revisión de Fable (77a3e27): el candado de sesión en otra conexión o aplicarEstado fuera de la transacción (B1); el cierre de una disputa que
//   no está en el libro procesado sin hacer nada (m1); el exponente sin acotar (m2); lo permanente del aviso sin distinguir (m5); el apartado sin cerrar (m6).
//   Menores de la tercera revisión: applied_at sin haber escrito nada o la existencia mirada después del estado (n1); el aviso del resultado de la
//   disputa sin su llave, que se traga su error o que el reintento no vuelve a pedir (n2); aplicar() que corre los de estado sin candado (n3).
//   Revisión de Fable de c4a281c: los efectos del cierre que no corren si un updated dejó la disputa final (m1); la alerta del aviso por evento y no por
//   disputa (m2); el «superado» / «sin aplicar» que cierra su alerta como aplicado o cuenta en el barrido (m3); «aplicado: true» escrito a mano (m5).
// Con la base: pruebas/e2e/webhook9t.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const RO = 'apps/web/app/api/stripe/webhook/route.ts', L = 'apps/web/lib/stripe-eventos.ts', BA = 'apps/web/lib/barrido.ts', CB = 'apps/web/lib/cobros.ts';
const DA = 'apps/web/lib/dinero-alertas.ts', PL = 'apps/web/app/admin/Planes.tsx', MG = 'packages/db/migrations/0267_webhook_se_reprocesa.sql', DOC = 'docs/ayuda/admin-conciliacion.md';
const DI = 'apps/web/lib/disputas.ts', SU = 'apps/web/lib/suscripcion.ts';
const G = 'webhookSeReprocesa', G2 = 'eventoViejoNoPisa';
// La última migración que define money_alerts_kind_check (la que lee webhookSeReprocesa: «money_alerts acepta webhook_stuck en su último check»).
const ULTIMO_CHECK_ALERTAS = 'packages/db/migrations/' + fs.readdirSync(path.join(R, 'packages/db/migrations')).filter((f) => f.endsWith('.sql')).sort()
  .filter((f) => /add constraint money_alerts_kind_check/.test(fs.readFileSync(path.join(R, 'packages/db/migrations', f), 'utf8'))).pop();
const casos = [
  // La ruta: 200 solo con el evento aplicado (o ya aplicado).
  [RO, "if (r === \"ocupado\") return new NextResponse(\"ocupado\", { status: 409 });", "if (r === \"ocupado\") return NextResponse.json({ ok: true, repetido: true });", "el webhook responde 200 solo cuando el evento quedó aplicado"],
  [RO, "if (r === \"error\") return new NextResponse(\"error\", { status: 500 });", "if (r === \"error\") return NextResponse.json({ ok: true });", "el webhook responde 200 solo cuando el evento quedó aplicado"],
  // Anotar y reclamar (el defecto de antes: «on conflict do nothing returning id» y 200 «repetido» sin mirar processed_at).
  [L, "on conflict (id) do nothing`,\n", "on conflict (id) do nothing returning id`,\n", "procesarEvento: anota el evento una vez y SIEMPRE pasa por el reclamo"],
  [L, "  return reclamarYAplicar(ev);\n}", "  return \"repetido\";\n}", "procesarEvento: anota el evento una vez y SIEMPRE pasa por el reclamo"],
  [L, "where id = $1 and processed_at is null and (claimed_at is null or", "where id = $1 and (claimed_at is null or", "reclamarYAplicar: reclama con un update atómico"],
  [L, "(claimed_at is null or claimed_at < now() - make_interval(mins => $2::int)) returning attempts as intentos", "(claimed_at is null) returning attempts as intentos", "reclamarYAplicar: reclama con un update atómico"],
  [L, "return e?.hecho ? \"repetido\" : \"ocupado\";", "return \"repetido\";", "reclamarYAplicar: reclama con un update atómico"],
  [L, "update stripe_events set error = $2, claimed_at = null where id = $1 and claimed_at = $3::timestamptz and processed_at is null", "update stripe_events set error = $2 where id = $1", "reclamarYAplicar: reclama con un update atómico"],
  [L, "    return \"error\";\n  }", "    return \"aplicado\";\n  }", "reclamarYAplicar: reclama con un update atómico"],
  // M3 · Soltar y marcar, solo con el reclamo propio (si pasó de RECLAMO_MIN y otro lo tomó, no se le quita).
  [L, "claimed_at = null where id = $1 and claimed_at = $3::timestamptz and processed_at is null", "claimed_at = null where id = $1 and processed_at is null", "soltar y marcar, solo con su reclamo"],
  [L, "where id = $1 and claimed_at = $2::timestamptz and processed_at is null`, [id, reclamo, nota]", "where id = $1 and processed_at is null`, [id, reclamo, nota]", "soltar y marcar, solo con su reclamo"],
  // El barrido: los pendientes (no solo los que anotaron un error: un proceso que murió no anota nada), su tope y su alerta; la tarea en el barrido central.
  [L, "where processed_at is null and received_at <", "where error is not null and processed_at is null and received_at <", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [L, "if ((e?.intentos ?? 0) >= TOPE_INTENTOS) {", "if ((e?.intentos ?? 0) >= TOPE_INTENTOS * 1000) {", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  // M5 · La espera creciente; el que ya tiene su alerta no deja la tarea roja. M2 · Los apartados no entran.
  [L, " and (tried_at is null or tried_at < now() - make_interval(mins => least($4::float8, $1::float8 * power(2, least(greatest(attempts - 1, 0), 10)))::int))", "", "su espera creciente"],
  // m2 · El exponente acotado: sin él, power(2, …) desborda pasados ~1025 intentos y tumba el barrido entero.
  [L, "power(2, least(greatest(attempts - 1, 0), 10))", "power(2, greatest(attempts - 1, 0))", "con el exponente acotado"],
  [L, "        and parked_at is null and (tried_at", "        and (tried_at", "sin los apartados"],
  [L, "      return;\n    }\n    throw new Error(`no se aplicó", "    }\n    throw new Error(`no se aplicó", "ya no deja la tarea roja"],
  [L, "  B.fin();\n  return n;", "  return n;", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [L, "      order by attempts, received_at, id limit 50`", "      order by received_at, id limit 50`", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [L, "        and not (id = any($3::text[]))\n", "", "barrerEventos: los pendientes de más de ESPERA_MIN minutos"],
  [BA, "        [\"stripeEventos\", async () => { await (await import(\"./stripe-eventos\")).barrerEventos(); }],\n", "", "el barrido central no aplica los eventos de Stripe pendientes"],
  // aplicar idempotente: la verificación que una entrega anterior dejó 'verificada' sigue igual.
  [L, "select biz, kind from u union all\n           select business_id, kind from payment_actions where pi = $1::text and status = 'verificada' and kind in ('renovacion', 'renta', 'plan', 'patrocinio') limit 1", "select biz, kind from u", "aplicar (payment_intent.succeeded)"],
  [L, "select kind from u union all select kind from payment_actions where pi = $1::text and status = 'verificada' and kind in ('en_sesion', 'renta') limit 1", "select kind from u", "aplicar (payment_intent.amount_capturable_updated)"],
  // La devolución fallida repetida: vuelve a mirar su alerta; y la alerta no se traga su error.
  [CB, "    await avisarFallida({ ...ya, bol: await boletosDeFallida(db(), ya.lineas) }, why, true);\n", "", "devolucionFallidaEnStripe: la entrega repetida de una devolución ya fallida"],
  [CB, "} });\n    // 0209 · Era la devolución de otra vez", "} }).catch(() => false);\n    // 0209 · Era la devolución de otra vez", "no se traga su error"],
  [CB, "it is still owed, refund it again.` } });", "it is still owed, refund it again.` } }).catch(() => undefined);", "no se traga su error"],
  [CB, "check it in Stripe.` } });\n  return \"fuera\";", "check it in Stripe.` } }).catch(() => undefined);\n  return \"fuera\";", "no se traga su error"],
  // La alerta webhook_stuck: su tipo, su nombre, su cierre sola (en el acto y en el barrido de las alertas), la base y la ayuda.
  [DA, "case when e.processed_at is not null and (e.applied_at is not null or e.error is null) then 'evento_aplicado'", "case when e.error is null then 'evento_aplicado'", "la alerta webhook_stuck con su nombre y su cierre sola"],
  // Quinta revisión (m2) · El barrido con otra regla que el acto: un evento aplicado y después «superado» al reintentarse se cerraba como «sin aplicar».
  [DA, "e.processed_at is not null and (e.applied_at is not null or e.error is null) then 'evento_aplicado'", "e.processed_at is not null and e.error is null then 'evento_aplicado'", "la alerta webhook_stuck con su nombre y su cierre sola"],
  // m3 · El procesado «superado» / «sin aplicar» que el barrido de las alertas cierra diciendo que se aplicó; o sin su nota.
  [DA, "case when e.processed_at is not null and (e.applied_at is not null or e.error is null) then 'evento_aplicado'", "case when e.processed_at is not null then 'evento_aplicado'", "la alerta webhook_stuck con su nombre y su cierre sola"],
  [DA, "  evento_sin_aplicar: { es:", "  evento_otro: { es:", "la alerta webhook_stuck con su nombre y su cierre sola"],
  [DA, "'refund_failed', 'webhook_stuck', 'notice_stuck'", "'refund_failed', 'notice_stuck'", "la alerta webhook_stuck con su nombre y su cierre sola"],
  [DA, "  webhook_stuck: { es: \"un evento de Stripe que no se pudo aplicar\", en: \"a Stripe event that could not be applied\" },\n", "", "la alerta webhook_stuck con su nombre y su cierre sola"],
  [L, "  if (r.intentos > 1 || r.apartado) await (await import(\"@/lib/dinero-alertas\")).cerrarAlertaSola(\"webhook_stuck\", ev.id, quedo ? CERRADA_EVENTO : CERRADA_SIN_APLICAR).catch(() => false);\n", "", "cierra su alerta webhook_stuck en el acto"],
  // m3 · En el acto: el que no se aplicó cierra su alerta como aplicado, devuelve «aplicado» o el barrido lo cuenta.
  [L, "quedo ? CERRADA_EVENTO : CERRADA_SIN_APLICAR", "CERRADA_EVENTO", "cierra su alerta webhook_stuck en el acto"],
  [L, "  return quedo ? \"aplicado\" : \"sin_aplicar\";", "  return \"aplicado\";", "m3 · el evento que termina «superado» o «sin aplicar»"],
  [L, "      quedo = aplicadoYa;\n", "", "m3 · el evento que termina «superado» o «sin aplicar»"],
  // Quinta revisión (m3) · applied_at leído fuera de la transacción (después de marcarlo procesado, dentro del try).
  [L, "        const ap = !!(await c.query<{ a: boolean }>(`select applied_at is not null as a from stripe_events where id = $1`, [ev.id])).rows[0]?.a;\n        return { despues: d, nota: n, aplicadoYa: ap };", "        return { despues: d, nota: n, aplicadoYa: true };", "m3 · el evento que termina «superado» o «sin aplicar»"],
  [L, "    if (r === \"aplicado\") { n++; return; }", "    if (r === \"aplicado\" || r === \"sin_aplicar\") { n++; return; }", "m3 · el evento que termina «superado» o «sin aplicar»"],
  // m6 · La alerta de un evento apartado (0 intentos: al aplicarse queda en 1) también se cierra en el acto.
  [L, "if (r.intentos > 1 || r.apartado) await", "if (r.intentos > 1) await", "el que tenía su alerta (o estaba apartado) la cierra al aplicarse"],
  [PL, ", webhook_stuck: E2(\"Evento de Stripe sin aplicar\", \"Unapplied Stripe event\")", "", "la alerta webhook_stuck sin su nombre en el Super Admin"],
  // 4 dic (tanda 9w) · El check que cuenta es el de la ÚLTIMA migración que lo define (0269 lo volvió a definir con connect_cost): se busca sola.
  [ULTIMO_CHECK_ALERTAS, "'webhook_stuck'", "'hold_stuck'", "stripe_events con su reclamo (claimed_at, attempts"],
  [MG, "on stripe_events (received_at, id) where processed_at is null;", "on stripe_events (received_at, id);", "stripe_events con su reclamo (claimed_at, attempts"],
  [MG, "alter table stripe_events add column if not exists claimed_at timestamptz;\n", "", "stripe_events con su reclamo (claimed_at, attempts"],
  // M2 · El corte: los pendientes de antes, apartados con su alerta.
  [MG, "    update stripe_events set parked_at = now() where processed_at is null;\n", "", "los pendientes de antes, apartados (parked_at) con su alerta"],
  [MG, "from stripe_events e where e.parked_at is not null and e.processed_at is null", "from stripe_events e where false", "los pendientes de antes, apartados (parked_at) con su alerta"],
  [DOC, "quedó sin aplicar desde antes del 3 dic", "quedó sin aplicar", "ni el corte de los de antes del 3 dic"],
  [DOC, "**Unapplied Stripe event**", "**Unapplied event**", "la ayuda del equipo no explica la alerta"],
  // M1 (guardián eventoViejoNoPisa) · El evento viejo no pisa el estado más nuevo de su objeto: cada `case` clasificado, el objeto tomado, superado.
  [L, "new Set([\"account.updated\", \"charge.dispute.created\"", "new Set([\"charge.dispute.created\"", "aplicar escucha account.updated y no está en UNA", G2],
  [L, "\"payout.canceled\"]);", "\"payout.canceled\", \"payment_intent.succeeded\"]);", "aplicar escucha payment_intent.succeeded y no está en UNA", G2],
  [L, "new Set([\"payment_intent.canceled\", ", "new Set([", "aplicar escucha payment_intent.canceled y no está en UNA", G2],
  [L, "if (await superado(c, ev, obj)) {", "if (false) {", "con su objeto tomado", G2],
  [L, "        await c.query(`select pg_advisory_xact_lock(hashtext('stripe-objeto:' || $1))`, [obj]);\n", "", "con su objeto tomado", G2],
  // B1 · El candado de sesión (en una conexión aparte) vaciaba el pool con 10 a la vez; aplicarEstado fuera de la conexión de la transacción, igual.
  [L, "pg_advisory_xact_lock(hashtext('stripe-objeto:' || $1))", "pg_advisory_lock(hashtext('stripe-objeto:' || $1))", "con su objeto tomado", G2],
  [L, "registrarPayout(ev.account, o, c)", "registrarPayout(ev.account, o)", "con su objeto tomado", G2],
  [L, "      const m = (await c.query(`update member_payout_accounts set", "      const m = (await db().query(`update member_payout_accounts set", "con su objeto tomado", G2],
  [L, "        if (!d) await marcar(c, ev.id, r.reclamo, n);\n", "", "con su objeto tomado", G2],
  // m1 · El cierre de una disputa que todavía no está en el libro no puede quedar procesado sin hacer nada.
  [DI, "throw new Error(\"la disputa todavía no está en el libro (el cierre llegó antes)\");", "return null;", "cerrarDisputaEn: el cierre de una disputa que todavía no está en el libro lanza", G2],
  // n1 · La existencia, ANTES que el estado (si no, un cierre con un estado desconocido de una disputa que no está devuelve null y queda «aplicado»).
  [DI, "    if (!x) throw new Error(\"la disputa todavía no está en el libro (el cierre llegó antes)\");\n    const st = ESTADO_STRIPE[status] ?? status;\n    if (![\"won\", \"lost\", \"accepted\", \"under_review\", \"needs_response\"].includes(st)) return null;\n",
    "    const st = ESTADO_STRIPE[status] ?? status;\n    if (![\"won\", \"lost\", \"accepted\", \"under_review\", \"needs_response\"].includes(st)) return null;\n    if (!x) throw new Error(\"la disputa todavía no está en el libro (el cierre llegó antes)\");\n",
    "ANTES de mirar su estado", G2],
  // n1 · applied_at solo si el handler escribió su estado: marcarlo siempre, o que un handler diga «aplicado» sin escribir, deja que «supere» a los viejos.
  [L, "          if (a.aplicado) await c.query(`update stripe_events set applied_at", "          await c.query(`update stripe_events set applied_at", "con su objeto tomado", G2],
  // m4 · now() (el comienzo de la transacción) en vez de clock_timestamp(): el orden de applied_at deja de ser el de la aplicación.
  [L, "coalesce(applied_at, clock_timestamp())", "coalesce(applied_at, now())", "con su objeto tomado", G2],
  // m5 · «aplicado» escrito a mano (no del resultado de su escritura).
  [L, "aplicado: n + m + h > 0,", "aplicado: true,", "n1 · aplicarEstado dice si escribió su estado", G2],
  [L, "aplicado: d.cambio || d.yaEstaba, despues: avisoDeCierre", "aplicado: true, despues: avisoDeCierre", "n1 · aplicarEstado dice si escribió su estado", G2],
  [L, "aplicado: d.escrito, despues: async", "aplicado: true, despues: async", "n1 · aplicarEstado dice si escribió su estado", G2],
  // Quinta revisión (m4) · Las tautologías: `!!d.id` (una fila devuelta siempre tiene id) y el «escrito» o el «cambio» sin el rowCount de su escritura.
  [L, "aplicado: d.escrito, despues: async", "aplicado: !!d.id, despues: async", "n1 · aplicarEstado dice si escribió su estado", G2],
  [L, "aplicado: d.cambio || d.yaEstaba, despues: avisoDeCierre", "aplicado: !!d.id, despues: avisoDeCierre", "n1 · aplicarEstado dice si escribió su estado", G2],
  [DI, "escrito: (dq.rowCount ?? 0) > 0 };", "escrito: true };", "n1 · aplicarEstado dice si escribió su estado", G2],
  [DI, "return { ...x, st, cambio: (u.rowCount ?? 0) > 0, yaEstaba };", "return { ...x, st, cambio: true, yaEstaba };", "n1 · aplicarEstado dice si escribió su estado", G2],
  // Quinta revisión (m1) · Colas › Disputas: el caso cerrado después de la transacción de la disputa (un evento en medio lo cerraba como «sistema»).
  ["apps/web/app/admin/acciones-colas.ts", "  if (!r.ok) return no(r.msg);\n  listo();", "  if (!r.ok) return no(r.msg);\n  await tx(async (c) => {\n    const q2 = await abrir(c, s, id);\n    if (typeof q2 === \"string\") return;\n    await cerrar(c, q2, s, accion, m);\n  });\n  listo();", "decidirDisputa cierra el caso con la decisión del equipo en la transacción de la disputa", "disputaCierraSuCaso"],
  ["apps/web/app/admin/acciones-colas.ts", "    if (typeof q2 !== \"string\") await cerrar(c, q2, s, accion, m);\n", "", "decidirDisputa cierra el caso con la decisión del equipo en la transacción de la disputa", "disputaCierraSuCaso"],
  [L, "if (!d) return { aplicado: false, motivo: `estado desconocido", "if (!d) return { aplicado: true, motivo: `estado desconocido", "n1 · aplicarEstado dice si escribió su estado", G2],
  [L, "return { aplicado: !!ev.account && (await (await import(\"@/lib/pagos-banco\")).registrarPayout(ev.account, o, c)),", "return { aplicado: !!ev.account,", "n1 · aplicarEstado dice si escribió su estado", G2],
  ["apps/web/lib/pagos-banco.ts", "  return !!(await (c ?? db()).query(", "  await (c ?? db()).query(", "n1 · aplicarEstado dice si escribió su estado", G2],
  // n2 · El aviso del resultado de la disputa: sin su llave, tragándose el error, sin volver a pedirlo en el reintento (la ya cerrada devuelve null) o en
  // el cierre «superado», o sin hacer fallar el evento si no quedó.
  [DI, ", unaVez: `disputa-fin-${d.id}` }).catch(() => false);", " }).catch(() => false);", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [DI, ", unaVez: `disputa-fin-${d.id}` }).catch(() => false);", ", unaVez: `disputa-fin-${d.id}` }).catch(() => undefined);", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [DI, "/cobros`, unaVez: `disputa-fin-${d.id}` }", "/cobros`, unaVez: `dsp-fin-${d.id}` }", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [DI, "href: \"/soporte\", unaVez: `disputa-fin-${d.id}` }", "href: \"/soporte\" }", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [DI, "CITA_FIN, { resultado }, `disputa-fin-${d.id}`)", "CITA_FIN, { resultado }, `dsp-fin-${d.id}`)", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [DI, "return { ...x, st: x.antes, cambio: false, yaEstaba };", "return null;", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [L, "if ((await avisarCierreDisputa(d)) === false) await avisoQueNoQuedo(", "if ((await avisarCierreDisputa(d)) === null) await avisoQueNoQuedo(", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [L, "    return avisoDeCierre(ev, x);", "    return null;", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  // m1 · Los efectos del cierre de una disputa que un updated dejó final: en el cierre «superado», en el que la encuentra ya final y en el propio updated.
  [L, "    await efectosCierreEn(c, { id: x.id, city: x.city, antes: x.st }, x.st);\n", "", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [DI, "      await efectosCierreEn(c, x, x.antes);\n", "", "los efectos del cierre corren también si un updated la dejó final", "disputaCierraSuCaso"],
  [DI, "    await efectosCierreEn(c, { id: d.id, city: d.city, antes: antes ?? \"needs_response\" }, d.st);\n", "", "los efectos del cierre corren también si un updated la dejó final", "disputaCierraSuCaso"],
  [DI, "where id = $1::bigint and closed_at is null`", "where id = $1::bigint`", "los efectos del cierre corren también si un updated la dejó final", "disputaCierraSuCaso"],
  [DI, "and failure_code is distinct from 'dispute_won'`", "`", "los efectos del cierre corren también si un updated la dejó final", "disputaCierraSuCaso"],
  // m2 · La alerta del aviso de la disputa que no quedó: una por disputa, no por evento.
  [L, "d.biz, `disputa-fin:${d.id}`);", "d.biz);", "n2 · el aviso del resultado de la disputa va con su llave", G2],
  [L, "d.biz, `disputa:${d.id}`);", "d.biz);", "avisoQueNoQuedo: el aviso que no quedó lanza", G2],
  // n3 · aplicar() con un evento de estado: sin la guarda corre aplicarEstado sin candado ni «superado» (el defecto de antes).
  [L, "  if (ESTADO_POR_OBJETO.has(ev.type)) throw new Error(`aplicar no corre ${ev.type}: dice el estado de un objeto y va por reclamarYAplicar (con el objeto tomado)`);\n", "", "n3 · aplicar() no corre los de ESTADO_POR_OBJETO", G2],
  [L, "    case \"payout.canceled\":\n      throw new Error(`aplicar no corre ${ev.type}: va por reclamarYAplicar`);", "    case \"payout.canceled\": {\n      const d = (await tx((c) => aplicarEstado(c, ev))).despues;\n      if (d) await d();\n      return;\n    }", "n3 · aplicar() no corre los de ESTADO_POR_OBJETO", G2],
  [L, "applied_at is not null and stripe_created > $2::bigint", "applied_at is not null and stripe_created >= $2::bigint", "superado: otro evento del mismo objeto", G2],
  // El orden con applied_at (escrito con el estado): con processed_at, el más nuevo que espera su aviso no contaba (los dos a la vez: ganaba el viejo).
  [L, "where object_id = $1 and applied_at is not null and stripe_created", "where object_id = $1 and processed_at is not null and stripe_created", "superado: otro evento del mismo objeto", G2],
  [L, "          if (a.aplicado) await c.query(`update stripe_events set applied_at = coalesce(applied_at, clock_timestamp()) where id = $1`, [ev.id]);\n          else n = `sin aplicar: ${a.motivo}`;\n", "          if (!a.aplicado) n = `sin aplicar: ${a.motivo}`;\n", "con su objeto tomado", G2],
  [L, "          d = await avisoDeEstado(c, ev);\n", "          d = null;\n", "con su objeto tomado", G2],
  [MG, "alter table stripe_events add column if not exists applied_at timestamptz;\n", "", "stripe_events.applied_at", G2],
  [L, "insert into stripe_events (id, type, account, payload, object_id, stripe_created) values ($1, $2, $3, $4::jsonb, $5, $6::bigint)", "insert into stripe_events (id, type, account, payload) values ($1, $2, $3, $4::jsonb)", "procesarEvento anota el objeto y el created", G2],
  // M4 · Lo que sale después del commit, con su llave y diciendo si quedó.
  [DI, ", unaVez: `disputa-${r.id}` }).catch(() => false);", " }).catch(() => false);", "avisarDisputa: el aviso al negocio va con su llave", G2],
  [DI, "  if (!r.biz || !r.op) return undefined;", "  if (!r.biz || !r.op || !r.nuevo) return undefined;", "avisarDisputa: el aviso al negocio va con su llave", G2],
  [L, "if ((await avisarDisputa(d, monto)) === false) await avisoQueNoQuedo(", "if ((await avisarDisputa(d, monto)) === null) await avisoQueNoQuedo(", "avisarDisputa: el aviso al negocio va con su llave", G2],
  // m5 · Lo permanente (falta la plantilla) alerta y sigue; lo pasajero lanza.
  [L, "if (!(await (await import(\"@/lib/avisos\")).plantillaFalta(tpl))) throw new Error(", "if (false) throw new Error(", "avisoQueNoQuedo: el aviso que no quedó lanza", G2],
  [L, "alertar(\"notice_stuck\", sujeto ?? `webhook:${ev.id}`, ", "alertar(\"notice_stuck\", ev.id, ", "avisoQueNoQuedo: el aviso que no quedó lanza", G2],
  [L, "=== false)\n          await avisoQueNoQuedo(ev, \"pro_charged\"", "=== null)\n          await avisoQueNoQuedo(ev, \"pro_charged\"", "completarRenovacion: con el cobro ya anotado", G2],
  [SU, "\n    `pro-cobrado-${hecho.idem}`).catch(() => false);", ").catch(() => false);", "completarRenovacion: con el cobro ya anotado", G2],
  [SU, "  return quedo;\n}", "  return true;\n}", "completarRenovacion: con el cobro ya anotado", G2],
  [SU, "      return y?.hasta ? { monto: y.monto, hasta: y.hasta, pm: s.card_pm, payer: s.payer_user_id, idem: a.idem } : null;", "      return null;", "completarRenovacion: con el cobro ya anotado", G2],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
const informe = (que, msg, lineas, g = G) => {
  total++;
  const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${g} al revés (${que}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : lineas.length ? ' → otro mensaje: ' + lineas[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
};
for (const [f, a, b, msg, g = G] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b)); // todas las veces que aparece (la ayuda nombra la alerta en más de una fila)
  try { informe(path.basename(f), msg, correr(g), g); } finally { fs.writeFileSync(ruta, orig); }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
