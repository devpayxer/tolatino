// Prueba al revés de los guardianes de 9k (dinero real listo: conciliación diaria, 3-D Secure, la huella de la tarjeta, las alertas del dinero, las
// disputas con evidencia, los pagos al banco del martes, devolver repartido y el simulador en un solo lugar). Se inyecta el defecto, el guardián debe
// fallar con SU mensaje ([nombre]); se restaura. «crear»: se crea el archivo, se corre y se borra.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const M = 'packages/db/migrations/0141_conciliacion.sql', BA = 'apps/web/lib/barrido.ts', CO = 'apps/web/lib/conciliacion.ts', PA = 'apps/web/lib/pagos/pasarela.ts',
  VE = 'apps/web/lib/pagos/verificacion.ts', PE = 'apps/web/lib/pedir.ts', CB = 'apps/web/lib/cobros.ts', SU = 'apps/web/lib/suscripcion.ts', AL = 'apps/web/lib/dinero-alertas.ts',
  DI = 'apps/web/lib/disputas.ts', BO = 'apps/web/lib/boletos.ts', BD = 'apps/web/lib/boletos-despues.ts', LQ = 'apps/web/lib/evt-liquidacion.ts', WH = 'apps/web/lib/stripe-eventos.ts',
  AC = 'apps/web/app/(app)/pago/acciones.ts', PG = 'apps/web/app/(app)/n/[id]/pagar/Pagar.tsx', TX = 'apps/web/app/admin/acciones-tx.ts', HO = 'apps/web/app/admin/page.tsx',
  CF = 'apps/web/lib/admin-confianza.ts', MAPA = 'packages/db/mapa-de-datos.json', CS = 'scripts/contrato-stripe/correr.sh', CP = 'scripts/contrato-stripe/prueba.cjs',
  MG39 = 'packages/db/migrations/0239_aviso_que_no_llego.sql', M561 = 'packages/db/migrations/0561_entregas_sin_callejon.sql', PLT = 'apps/web/app/admin/Planes.tsx',
  ATX = 'apps/web/lib/admin-tx.ts', UITX = 'apps/web/app/admin/Transacciones.tsx',
  DEQ = 'apps/web/lib/devolver-equipo.ts', ACO = 'apps/web/lib/admin-colas.ts', CLA = 'apps/web/app/admin/acciones-colas.ts', SEQ = 'apps/web/lib/soporte-equipo.ts';
// La última migración que define money_alerts_kind_check (la que lee alertasDelDinero).
const ULTIMO_CHECK_ALERTAS = 'packages/db/migrations/' + fs.readdirSync(path.join(R, 'packages/db/migrations')).filter((f) => f.endsWith('.sql')).sort()
  .filter((f) => /add constraint money_alerts_kind_check/.test(fs.readFileSync(path.join(R, 'packages/db/migrations', f), 'utf8'))).pop();
const casos = [
  // conciliacionDiaria: el barrido deja de conciliar ayer, o el vigilante no corre
  ['conciliacionDiaria', BA, '["conciliacion", async () => (await import("./conciliacion")).conciliarAyer()], ', ''],
  ['conciliacionDiaria', BA, ' ["conciliacionVigilar", async () => (await import("./conciliacion")).vigilarConciliacion()],', ''],
  // … la conciliación deja de mirar las retenciones sueltas o los payouts de Stripe
  ['conciliacionDiaria', CO, 'if (i.estado === "requires_capture") { dif({ kind: "hold_orphan"', 'if (i.estado === "requires_capture") { dif({ kind: "payment_intent"'],
  ['conciliacionDiaria', CO, '  for (const p of st.payouts) {', '  for (const p of [] as LadoStripe["payouts"]) {'],
  // … una diferencia sin dueño ya no avisa al instante
  ['conciliacionDiaria', CO, 'if (r.sinDueno > 0 || r.estado === "fallo") await (await import("./dinero-alertas")).alertar(', 'if (false) await (await import("./dinero-alertas")).alertar('],
  // … las diferencias dejan de ser de solo inserción, o la base deja de revisar el número de diferencias
  ['conciliacionDiaria', M, 'create trigger recon_diffs_no_cambia before update or delete on recon_diffs for each row execute function dinero_solo_insercion();', ''],
  ['conciliacionDiaria', M, 'create constraint trigger recon_runs_cuadra after insert on recon_runs deferrable initially deferred', 'create constraint trigger recon_runs_cuadra after update on recon_runs deferrable initially deferred'],
  // … el Inicio deja de decir «el dinero no cuadra»
  ['conciliacionDiaria', HO, 'EL DINERO NO CUADRA', 'DIFERENCIAS'],
  // tresDSecure: la pasarela deja de reusar la verificación (cobraría otra vez), o el simulador da por retenido un «requires_action»
  ['tresDSecure', PA, '    const v = await this.verificacionPrevia(x.idem, !!x.usuario, x.centavos);\n    if (v && "r" in v) return v.r;\n    const I = await empezarIntento(x, v?.idem ?? x.idem, mirarIntento);', '    const I = await empezarIntento(x, x.idem, mirarIntento);'],
  ['tresDSecure', PA, '      if (ya && ya.status !== "requires_action") return ya.status === "failed" ? { ok: false, codigo: "card_declined", mensaje: traducir("card_declined"), definitivo: true } : { ok: true, pi: ya.id, estado: "retenido"', '      if (ya) return ya.status === "failed" ? { ok: false, codigo: "card_declined", mensaje: traducir("card_declined"), definitivo: true } : { ok: true, pi: ya.id, estado: "retenido"'],
  // … el pedido vuelve a soltar el cobro y pedir otra tarjeta, o la pantalla deja de abrir la hoja
  ['tresDSecure', PE, 'const v = (await import("./pagos/verificacion")).pideVerificar(ret);', 'const v = null as null | { verificar: never };'],
  ['tresDSecure', PG, '      {V.hoja}\n', ''],
  // … otra persona podría completar la verificación, o el servidor le cree a la pantalla
  ['tresDSecure', VE, 'if (!a || a.user_id !== userId) return { ok: false, msg: { es: "Esa verificación no existe.", en: "That verification does not exist." }, fin: true };', 'if (!a) return { ok: false, msg: { es: "Esa verificación no existe.", en: "That verification does not exist." }, fin: true };'],
  // … la renovación de Pro cobra otra vez sin mirar la verificación vieja
  ['tresDSecure', SU, '  if (await soltarVerificaciones(s.business_id)) return { ok: true };\n', ''],
  // … retenerPedido deja de pasar quien paga
  ['tresDSecure', CB, ', usuario: { id: x.userId, negocio: x.negocio } });', ' });'],
  // huellaDeTarjeta: guardar una tarjeta sin su huella; el máximo de boletos sin la huella; la purga deja la huella
  ['huellaDeTarjeta', AC, 'insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, card_fingerprint) values ($1, $2, $3, $4, $5, $6, $7, $8)', 'insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, $3, $4, $5, $6, $7)'],
  ['huellaDeTarjeta', BO, 'entradasDe(c, h.fid, userId, dev, pm, holdId, await pasarela.huella(pm))', 'entradasDe(c, h.fid, userId, dev, pm, holdId)'],
  ['huellaDeTarjeta', MAPA, '"is_default": "false", "card_fingerprint": "null" }', '"is_default": "false" }'],
  ['huellaDeTarjeta', CF, "tarjetas_en_varias_cuentas(cfg_int('tarjeta_cuentas_senal'), 90)", 'tarjetas_en_varias_cuentas(3, 90)'],
  // alertasDelDinero: sin la alerta de la devolución atascada; la alerta se repite; el reintento vuelve a pedir a Stripe lo resuelto a mano
  ['alertasDelDinero', AL, 'if (await alertar("refund_stuck", r.id,', 'if (r.id === "" && await alertar("refund-stuck", r.id,'],
  ['alertasDelDinero', AL, 'on conflict (kind, subject_id) do nothing returning id::text', 'returning id::text'],
  ['alertasDelDinero', BD, '  if (r.mano) return false;\n', ''],
  ['alertasDelDinero', LQ, "status = 'pending' and manual_at is null and created_at", "status = 'pending' and created_at"],
  ['alertasDelDinero', M, "create trigger refunds_a_mano before update on refunds for each row execute function dinero_a_mano();", ''],
  // 28 nov (0239, LAUNCH 9q «Las alertas de un aviso que no llegó salen como «una retención atascada»») · Cada alerta se nombra por lo que pasó: un tipo
  // que la app no nombra (o que la base no deja), sin rótulo o con el de antes en Super Admin, «retención atascada» en el aviso al equipo o desde lib/;
  // la base que abre otra alerta del mismo aviso con el otro tipo (o dos a la vez), la migración que mueve las resueltas, rompe (kind, subject_id) o deja
  // apagado el disparador de solo inserción; y cerrarAlertaSola que anota detrás de lo que el equipo resolvió.
  ['alertasDelDinero', AL, '| "extra_refund_stuck" | "notice_stuck" | "account_missing"\n', '| "extra_refund_stuck" | "account_missing"\n'],
  // 29 nov (0249) · El check que cuenta es el de la ÚLTIMA migración que lo define: ahí se quita notice_stuck. 4 dic (tanda 9w) · Se busca sola (era
  // 0249, luego 0267, ahora 0269 con connect_cost): una migración nueva que lo vuelve a definir no deja este caso sembrando donde el guardián ya no mira.
  ['alertasDelDinero', ULTIMO_CHECK_ALERTAS, "'hold_stuck', 'extra_refund_stuck', 'notice_stuck',\n", "'hold_stuck', 'extra_refund_stuck',\n"],
  // 23 dic (A-1, 0561) · Una migración que amplía la lista desde su definición viva: el tipo que añade cuenta (en la app y en la base) y no la reescribe a ciegas.
  ['alertasDelDinero', AL, '| "entrega_stuck"\n', '\n'],
  ['alertasDelDinero', AL, '| "sin_recoger";', ';'], // TIE-0 · S8 (0930)
  ['alertasDelDinero', M561, "tipo_nuevo constant text := 'entrega_stuck';", "tipo_nuevo constant text := 'entrega_otra';"],
  ['alertasDelDinero', M561, 'select pg_get_constraintdef(oid) into de_hoy from', 'select null::text into de_hoy from'],
  ['alertasDelDinero', M561, "then raise exception 'money_alerts_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;", 'then return; end if;'],
  ['alertasDelDinero', PLT, 'const ALERTA = (E2: EF): Record<TipoAlerta, string> => ({', 'const ALERTA = (E2: EF): Record<string, string> => ({'],
  ['alertasDelDinero', PLT, ', notice_stuck: E2("Un aviso que no llegó", "A notice that didn’t arrive")', ''],
  ['alertasDelDinero', PLT, 'hold_stuck: E2("Retención atascada", "Stuck hold")', 'hold_stuck: E2("Retención renovada sin respuesta", "Renewed hold with no answer")'],
  ['alertasDelDinero', AL, 'notice_stuck: { es: "un aviso que no llegó", en: "a notice that did not arrive" },', 'notice_stuck: { es: "una retención atascada", en: "a stuck hold" },'],
  ['alertasDelDinero', CB, 'alertar("notice_stuck", `aviso:${p.id}`', 'alertar("hold_stuck", `aviso:${p.id}`'],
  ['alertasDelDinero', MG39, "    perform pg_advisory_xact_lock(hashtextextended('money_alerts:' || new.subject_id, 0));\n", ''],
  ['alertasDelDinero', MG39, "if exists (select 1 from money_alerts a where a.kind in ('hold_stuck', 'notice_stuck') and a.subject_id = new.subject_id) then return null;", "if exists (select 1 from money_alerts a where a.kind = new.kind and a.subject_id = new.subject_id) then return null;"],
  ['alertasDelDinero', MG39, "create trigger money_alerts_un_aviso before insert on money_alerts for each row execute function money_alerts_un_aviso();", ''],
  ['alertasDelDinero', MG39, "   and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola')\n", ''],
  ['alertasDelDinero', MG39, "\n   and not exists (select 1 from money_alerts b where b.kind = 'notice_stuck' and b.subject_id = a.subject_id)", ''],
  ['alertasDelDinero', MG39, "alter table money_alerts enable trigger money_alerts_no_cambia;\n", ''],
  ['alertasDelDinero', AL, 'if (ult === "resuelta_sola" || ult === "resuelta" || ult === "resuelta_a_mano") return false;', 'if (ult === "resuelta_sola") return false;'],
  // disputaConEvidencia: la cola vuelve a 168 h; responder sin subir los archivos; un archivo que no sube y se envía igual; evidencia que se cambia
  ['disputaConEvidencia', 'apps/web/lib/colas.ts', 'icon: "card", sla: 120,', 'icon: "card", sla: 168,'],
  ['disputaConEvidencia', DI, 'archivos: { recibo: archivos.recibo, conversacion: archivos.conversacion, entrega: archivos.entrega, otro: archivos.foto_entrega } });', '});'],
  ['disputaConEvidencia', DI, '      if (!up.ok) return { ok: false, msg: "Stripe no aceptó un archivo de la evidencia. No se envió nada; inténtalo otra vez." };\n', ''],
  ['disputaConEvidencia', M, "raise exception 'de la evidencia solo cambia, una vez, su archivo en Stripe y cuándo se envió';", 'return new;'],
  // pagoAlBancoMartes: la cuenta nueva sin el martes; el webhook sin payouts; la Configuración se puede cambiar
  ['pagoAlBancoMartes', PA, '      settings: { payouts: CALENDARIO(false) },\n', ''],
  ['pagoAlBancoMartes', PA, 'weekly_anchor: "tuesday", delay_days: "minimum" }, debit_negative_balances', 'weekly_anchor: "monday", delay_days: "minimum" }, debit_negative_balances'],
  ['pagoAlBancoMartes', WH, '    case "payout.paid":\n', ''],
  ['pagoAlBancoMartes', M, `    false, '{"es":"Fijo los martes por decisión del fundador.","en":"Fixed on Tuesdays by founder decision."}', null, 950),`, `    true, null, null, 950),`],
  // devolverRepartido: una sola llave para todas las partes; Transacciones vuelve a devolver de un solo cobro
  ['devolverRepartido', CB, 'idem: `${x.idem}-p${p.id}`, ...(x.visto', 'idem: x.idem, ...(x.visto'], // 9dd-2: la llamada a devolverPago lleva «conservar»
  ['devolverRepartido', TX, 'const r = await devolverOperacion({ opId: o.id, centavos: cents, kinds: KINDS[o.kind]!, por: "admin", actorId: s.id, motivo: mo.m, idem: `adm-${clave}`, visto: { devuelto: visto } },', 'const r = await devolverUna({ opId: o.id, centavos: cents, kinds: KINDS[o.kind]!, por: "admin", actorId: s.id, motivo: mo.m, idem: `adm-${clave}`, visto: { devuelto: visto } },'],
  // devolverDiceLoQueQueda (24 dic): la cuenta sin lo que va en camino; el tope, la pantalla, los cobros, la disputa, el botón, el monto o los tipos por otro lado
  ['devolverDiceLoQueQueda', DEQ, ' and not cobro_en_disputa(p.id) then cobro_tope_equipo(p.id) else 0 end`;', ' then cobro_tope_equipo(p.id) else 0 end`;'],
  ['devolverDiceLoQueQueda', DEQ, 'then cobro_tope_equipo(p.id) else 0 end`;', 'then p.amount_cents - p.refunded_cents else 0 end`;'],
  ['devolverDiceLoQueQueda', ATX, 'sum(${QUEDA_COBRO})', 'sum(p.amount_cents)'],
  ['devolverDiceLoQueQueda', ATX, 'sum(coalesce((p.fee_cents::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")}) / nullif(p.amount_cents, 0) - ', 'sum(coalesce((p.fee_cents::bigint - '], // HGR-63
  ['devolverDiceLoQueQueda', 'apps/web/lib/admin-dinero.ts', 'coalesce((p.fee_cents::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")}) / nullif(p.amount_cents, 0) - coalesce(p.service_cents, 0)::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")}) / nullif(p.amount_cents, 0))::int, 0) as comision', 'p.fee_cents as comision'],
  ['devolverDiceLoQueQueda', CB, 'as quien, p.amount_cents as monto, (p.fee_cents::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")})', 'as quien, p.amount_cents as monto, (p.fee_cents::bigint * (p.amount_cents - 0)'],
  ['devolverDiceLoQueQueda', ATX, '($2::jsonb -> o.kind) ? p.kind and', "p.kind = 'deposit' and"],
  ['devolverDiceLoQueQueda', TX, 'kinds: KINDS[o.kind]!', 'kinds: ["deposit"]'],
  ['devolverDiceLoQueQueda', ATX, 'p2.operation_id = o.id and cobro_en_disputa(p2.id)) as frena', "p2.operation_id = o.id and p2.kind = 'deposit' and cobro_en_disputa(p2.id)) as frena"],
  ['devolverDiceLoQueQueda', ATX, 'dev: devs.get(x.num) ?? null, ', ''],
  ['devolverDiceLoQueQueda', UITX, '!!x.dev && x.dev.queda > 0 && !x.dev.frena && !x.dev.camino ?', 'x.pago === "captured" ?'],
  ['devolverDiceLoQueQueda', UITX, 'x.dev.queda > 0 && !x.dev.frena && !x.dev.camino ?', 'x.dev.queda > 0 && !x.dev.camino ?'],
  ['devolverDiceLoQueQueda', UITX, 'x.dev.queda > 0 && !x.dev.frena && !x.dev.camino ?', 'x.dev.queda > 0 && !x.dev.frena ?'],
  ['devolverDiceLoQueQueda', UITX, '${dineroTx(E2, x)}', ''],
  ['devolverDiceLoQueQueda', UITX, 'const resto = x.dev!.queda;', 'const resto = x.dep - x.devuelto;'],
  ['devolverDiceLoQueQueda', UITX, '`Hasta ${money(d.queda)}', '`Hasta ${money(d.cobrado)}'],
  ['devolverDiceLoQueQueda', DEQ, ' party: ["deposit"],', ''],
  ['devolverDiceLoQueQueda', DEQ, "p.kind in ('deposit', 'estimate', 'extra', 'visit')", "p.kind in ('deposit')"],
  ['devolverDiceLoQueQueda', ACO, 'case when o.kind = \'appointment\' then ${QUEDA_CITA}', 'case when o.kind = \'appointment\' then 0'],
  ['devolverDiceLoQueQueda', 'apps/web/app/admin/acciones-colas.ts', "case when o.kind = 'market_order' and ${TOPE_COBRO_SQL} < $2::int then ${TOPE_COBRO_SQL} end desc nulls last, ", ''],
  ['devolverDiceLoQueQueda', ACO, 'then (select max(${TOPE_COBRO_SQL}) from payments p', 'then (select sum(${TOPE_COBRO_SQL}) from payments p'],
  ['devolverDiceLoQueQueda', ACO, "jsonb_set(${YA_DEL_CASO}, '{sigue}', 'false')", 'null'],
  ['devolverDiceLoQueQueda', SEQ, '(x.disputa ? 0 : x.queda)', 'x.queda'],
  ['devolverDiceLoQueQueda', CLA, 'if (q.k === "appointment") {', 'if (q.k === "nunca") {'],
  ['devolverDiceLoQueQueda', SEQ, 'if (op?.k === "appointment" && !previa)', 'if (op?.k === "nunca" && !previa)'],
  ['devolverDiceLoQueQueda', SEQ, 'if (otras.faltan) {', 'if (false) {'],
  ['devolverDiceLoQueQueda', CB, 'kind = any($2::text[]) order by id for update`, [x.opId, x.kinds]);', 'kind = any($2::text[])`, [x.opId, x.kinds]);'],
  ['devolverDiceLoQueQueda', CB, 'kind = any($2::text[]) order by id for update`, [x.opId, x.kinds]);', 'kind = any($2::text[]) order by id desc for update`, [x.opId, x.kinds]);'],
  ['devolverDiceLoQueQueda', CB, 'sq = /^sop-q(\\d{1,18})(?:-p\\d{1,18})?$/', 'sq = /^sop-q(\\d{1,18})$/'],
  ['devolverDiceLoQueQueda', CB, 'idem: `${x.idem}-p${p.id}`, total: n },', 'idem: `${x.idem}-p${p.id}` },'],
  ['devolverDiceLoQueQueda', 'apps/web/app/admin/acciones-colas.ts', "filter (where status = 'done' or manual_at is not null), 0)::int as salio", "filter (where status <> 'failed'), 0)::int as salio"],
  ['devolverDiceLoQueQueda', 'apps/web/app/admin/acciones-colas.ts', '    if (va) return no(', '    if (false) return no('],
  ['devolverDiceLoQueQueda', 'apps/web/lib/soporte-equipo.ts', '  if (mal && !st) return no(', '  if (false) return no('],
  ['devolverDiceLoQueQueda', 'apps/web/lib/ayuda-etapa.ts', 'await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [opId]);\n', ''],
  ['devolverDiceLoQueQueda', 'apps/web/lib/deposito-tope.ts', 'await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [opId]);\n', ''],
  ['devolverDiceLoQueQueda', 'apps/web/lib/deposito-tope.ts', "    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || o.business_id)) from operations o where o.id = $1::bigint`, [opId]);\n", ''],
  // La llave tras un rechazo, la etiqueta, el total del caso en la hoja y en el mensaje.
  ['devolverDiceLoQueQueda', CB, 'r.key_n + ${LLAVES_GASTADAS} as kn', 'r.key_n as kn'],
  // SOP-1
  ['devolverDiceLoQueQueda', SEQ, '  if (fila?.status === "failed") return no(', '  if (fila?.status === "nunca") return no('],
  ['devolverDiceLoQueQueda', SEQ, 'anota");\n        if (!previa) await conLlavePropia();\n', 'anota");\n'],
  ['devolverDiceLoQueQueda', SEQ, 'anota");\n          if (!previa) await conLlavePropia();\n', 'anota");\n'], // la otra vía: con elección
  ['devolverDiceLoQueQueda', SEQ, '[k.id, p.id, `tk-${randomUUID()}`, cents, s.id]', '[k.id, p.id, idem, cents, s.id]'],
  ['devolverDiceLoQueQueda', SEQ, 'if (P.some((x) => x.status !== "done")) return no(YA_VA(E2, mandado));', ''],
  ['devolverDiceLoQueQueda', CB, 'msg: NO_SALIO, otra: true }', 'msg: otroMonto(h.monto) }'],
  ['devolverDiceLoQueQueda', CB, 'msg: STRIPE_NO, otra: true }', 'msg: STRIPE_NO }'],
  ['devolverDiceLoQueQueda', 'apps/web/lib/drive-staff.ts', " and r.status <> 'failed' and starts_with", ' and starts_with'],
  ['devolverDiceLoQueQueda', 'apps/web/lib/repartidor-dinero.ts', 'if (ya?.estado === "failed" && centavos', 'if (ya?.estado === "nunca" && centavos'],
  ['devolverDiceLoQueQueda', 'apps/web/lib/llave-pantalla.ts', ' || (r as { otra?: unknown }).otra)', ')'],
  // Seguridad · S-124
  ['devolverDiceLoQueQueda', CB, '  if (r.sinsaber) return aRevision(r);\n', ''],
  ['devolverDiceLoQueQueda', CB, '  if (m.skn === null && r.gast > 0) return aRevision(r);', ''],
  ['devolverDiceLoQueQueda', CB, 'r.sent_key_n is null and ${LLAVES_GASTADAS} > 0', 'r.sent_key_n is null and false'],
  ['devolverDiceLoQueQueda', 'apps/web/lib/devolucion-consulta.ts', '  if (v?.noLlego && r.sinsaber && !persona) return "sigue";\n', ''],
  ['devolverDiceLoQueQueda', 'apps/web/lib/devolucion-consulta.ts', ' and not ${LLAVE_SIN_SABER}) as igual', ') as igual'],
  ['devolverDiceLoQueQueda', 'apps/web/app/admin/acciones-colas.ts', ' && !vivas.some((x) => x.antes)', ''],
  ['devolverDiceLoQueQueda', DEQ, " and not bool_or(r.idem_key = 'sop-q' || $3::text)", ''],
  ['devolverDiceLoQueQueda', 'packages/db/migrations/0774_soporte_devuelve_varios_cobros.sql', "select 'refund_stuck', s.sujeto,", "select 'refund_failed', s.sujeto,"],
  ['devolverDiceLoQueQueda', 'packages/db/migrations/0774_soporte_devuelve_varios_cobros.sql', 'and (old.sent_at is not null or new.sent_at is null)', 'and false'],
  ['devolverDiceLoQueQueda', CB, "x.id < r.id and x.status = 'failed'", "x.id < r.id"],
  ['devolverDiceLoQueQueda', UITX, 'const yaTx = (d: DevTx) => d.devuelto - d.camino;', 'const yaTx = (d: DevTx) => d.devuelto;'],
  ['devolverDiceLoQueQueda', 'apps/web/app/admin/Colas.tsx', 'ini: (totalCaso / 100).toFixed(2)', 'ini: (h.pago / 100).toFixed(2)'],
  ['devolverDiceLoQueQueda', SEQ, 'monto: money(amt + sinDecir)', 'monto: money(amt)'],
  // contratoCubreLaPasarela (ampliado): el contrato vuelve a correr sin el doble de la base, o deja de probar la huella
  ['contratoCubreLaPasarela', CS, 'const clientes = new Map<string, string | null>();', 'const otros = new Map<string, string | null>();'],
  ['contratoCubreLaPasarela', CP, "const hu = await pasarela.huella('pm_card_visa_123');", "const hu = null;"],
  // dineroDelServidor (ampliado): verificar el pago recibe un monto desde la pantalla
  ['dineroDelServidor', AC, 'export async function verificarPago(pi: string)', 'export async function verificarPago(pi: string, monto_cents: number)'],
];
const crear = [
  // conciliacionDiaria: otra parte de la app escribe la conciliación
  ['conciliacionDiaria', 'apps/web/lib/zz9kconc.ts', 'import { db } from "./db";\nexport const x = () => db().query(`update recon_diffs set diff_cents = 0 where id = 1`);\n'],
  // simuladorDeDinero: otra parte de la app lee el «Stripe» del sandbox
  ['simuladorDeDinero', 'apps/web/lib/zz9ksim.ts', 'import { db } from "./db";\nexport const x = () => db().query(`select sum(amount_cents) from sim_payouts`);\n'],
];
let bien = 0, total = 0;
const correr = (g, env = {}) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe', env: { ...process.env, ...env } }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b, env] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g, env); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
for (const [g, f, c] of crear) {
  const ruta = path.join(R, f), dir = path.dirname(ruta), nuevo = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ruta, c);
  let r; try { r = correr(g); } finally { fs.unlinkSync(ruta); if (nuevo) try { fs.rmdirSync(dir); } catch { /* no vacía */ } }
  informe(g, `crear ${f.split('/').pop()}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
