// Prueba al revés del encargo 9w-12a (5 dic; LAUNCH «→ 9w-12»): el cierre del dinero del repartidor independiente. Solo textos (sin base): cada caso siembra
// el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes
// quedan limpios. Las clases: un pago que Stripe rechaza se queda «creado» (pagoRechazadoNoQuedaCreado); payout.failed después de paid se pierde
// (pagadoLuegoFallido); dos reglas del asiento (asientoUnaRegla); el dinero que pasa la llave sin preguntarle a Stripe (consultaDineroRepartidor); el lunes
// que calcula el monto antes del candado (pagoRepartidorUnaVez); el cobro de un tramo que no existe (libroRepartidorSoloInsercion, cobroAtadoAlDueno) y la
// propina medida sobre sí misma (gananciasSoloDelLibro); la consulta que no puede anotar lo que halló en el sandbox (0279). Lo que pasa con dinero, de punta a punta en pruebas/e2e/din9w12a.cjs.
// Uso: node pruebas/alreves/alreves9w12a.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RD = 'apps/web/lib/repartidor-dinero.ts', PB = 'apps/web/lib/pagos-banco.ts', K = 'apps/web/lib/consulta-pasarela.ts', PS = 'apps/web/lib/pagos/pasarela.ts', DA = 'apps/web/lib/dinero-alertas.ts';
const M78 = 'packages/db/migrations/0278_dinero_repartidor_cierre.sql', M79 = 'packages/db/migrations/0279_consulta_ids_del_sandbox.sql';
const PA = archivoUltimaFn('driver_payouts_antes'), PY = archivoUltimaFn('payouts_antes'), DS = archivoUltimaFn('driver_payout_desde_stripe');
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) Un pago rechazado no se queda «creado» (5804).
  ['pagoRechazadoNoQuedaCreado', 'un «no» definitivo deja el pago creado para siempre', RD, "const f = await db().query(`update driver_payouts set status = 'failed', attempts", "const f = await db().query(`update driver_payouts set status = 'created', attempts", true],
  ['pagoRechazadoNoQuedaCreado', 'el fallido sin avisar ni revertir', RD, '      if (f.rowCount) await pagoFallido(id);\n', '', true],
  ['pagoRechazadoNoQuedaCreado', 'el «sin respuesta» como definitivo', RD, 'if (!SIN_RESPUESTA.has(c) && c !== "modo"', 'if (c !== "modo"', true],
  ['pagoRechazadoNoQuedaCreado', 'la llave rota en cada intento (sin esperar la hora)', RD, "coalesce(key_from, sent_at) <= now() - interval '1 hour' then key_n + 1 else key_n end", "true then key_n + 1 else key_n end", true],
  ['pagoRechazadoNoQuedaCreado', 'cualquier «no» rota la llave', RD, '[id, c, SIN_SALDO.has(c)]', '[id, c, true]', true],
  ['pagoRechazadoNoQuedaCreado', 'la base deja rotar sin esperar', PA, "and new.key_from >= coalesce(old.key_from, old.sent_at) + interval '1 hour'", "and new.key_from >= coalesce(old.key_from, old.sent_at)", true],
  ['pagoRechazadoNoQuedaCreado', 'la base deja saltar llaves', PA, 'new.key_n <> old.key_n + 1', 'new.key_n <= old.key_n', true],
  // (2) payout.failed después de paid (5801).
  ['pagadoLuegoFallido', 'el libro de pagos al banco no deja pagado → fallido', PY, "if old.status = 'paid' and new.status not in ('paid', 'failed') then raise exception", "if old.status = 'paid' and new.status <> 'paid' then raise exception", true],
  ['pagadoLuegoFallido', 'el pago del repartidor no pasa de pagado a fallido', PA, "    or (old.status = 'paid' and new.status = 'failed')\n", '', true],
  ['pagadoLuegoFallido', 'el estado de Stripe no llega al pago pagado', DS, "\n          or (d.status = 'paid' and s.status in ('failed', 'canceled'))", '', true],
  ['pagadoLuegoFallido', 'registrarPayout deja pagado como terminal', PB, "when payouts.status = 'paid' and excluded.status <> 'failed' then payouts.status", "when payouts.status = 'paid' then payouts.status", true],
  ['pagadoLuegoFallido', 'registrarPayout deja volver un fallido', PB, "status = case when payouts.status in ('failed', 'canceled') then payouts.status", "status = case when payouts.status in ('canceled') then payouts.status", true],
  // (3) Una sola regla del asiento (6024) y la red que no se atasca (6020 m3).
  ['asientoUnaRegla', 'vuelve asentarCobros (otra regla) para la cancelación', RD, '  await asentarSiToca(String(x.tramo));\n  return { ok: true, cobro: r.cobro, monto: r.monto };',
    "  await asentarCobros(String(x.tramo));\n  return { ok: true, cobro: r.cobro, monto: r.monto };\n}\nasync function asentarCobros(tramo: string): Promise<number> {\n  return (await db().query(`insert into driver_ledger (idempotency_key) select 'cargo:' || c.id from leg_charges c where c.leg_id = $1::bigint`, [tramo])).rowCount ?? 0;", true],
  ['asientoUnaRegla', 'asentarSiToca sin mirar el tramo', RD, "        and (c.kind in ('cancel', 'return') or l.status in ('delivered', 'returned')) order by c.id", '        order by c.id', true],
  ['asientoUnaRegla', 'el viaje cobrado de un tramo cancelado, sin alerta', RD, "alertar(\"gateway_review\", `tramo-cancelado:${x.id}`", "alertar(\"gateway_review\", `tramo:${x.id}`", true],
  ['asientoUnaRegla', 'la red vuelve a tomar lo que falló hace un minuto', RD, "        and (c.ledger_tried_at is null or c.ledger_tried_at < now() - make_interval(mins => $1::int))\n", '', true],
  ['asientoUnaRegla', 'la red no anota el intento que falló', RD, '      await db().query(`update leg_charges set ledger_tried_at = now()', '      await db().query(`select now()', true],
  // (4) La consulta a Stripe del dinero del repartidor (5780, 5811).
  ['consultaDineroRepartidor', 'la devolución vieja se vuelve a mandar con su llave', RD, '    return (await resolverDevolucionTramo(r.id, { origen: "barrido" })).st;', '    return "pending";', true],
  ['consultaDineroRepartidor', 'la reversión vieja sin consulta', RD, '    return (await resolverReversionRepartidor(r.id, { origen: "barrido" })).st === "done";', '    return false;', true],
  ['consultaDineroRepartidor', '«no llegó» con la misma llave', RD, "const u = await db().query(`update leg_charge_refunds set key_n = key_n + 1, key_from = now()", "const u = await db().query(`update leg_charge_refunds set last_error = 'no_llego'", true],
  ['consultaDineroRepartidor', 'la consulta dentro de una transacción', RD, '  const resultado = await K.consultar({ tabla: "driver_payouts", id, monto: p.monto, ciudad: p.ciudad, negocio: null, grupo: `drvpago-${id}`, medio: p.tr', '  const resultado = await tx(async () => K.consultar({ tabla: "driver_payouts", id, monto: p.monto, ciudad: p.ciudad, negocio: null, grupo: `drvpago-${id}`, medio: p.tr', true,
    'objeto: p.acct }, o, det);\n  const v = await K.veredicto("driver_payouts", id);', 'objeto: p.acct }, o, det));\n  const v = await K.veredicto("driver_payouts", id);'],
  ['consultaDineroRepartidor', 'la consulta del pago frenado, dentro de una transacción', RD, '  const resultado = await K.consultar({ tabla: "driver_payouts", id, monto: p.monto, ciudad: p.ciudad, negocio: null, grupo: `drvpago-${id}`, medio: "transfer", objeto: p.acct }, { origen: "barrido" }, det);', '  const resultado = await tx(async () => K.consultar({ tabla: "driver_payouts", id, monto: p.monto, ciudad: p.ciudad, negocio: null, grupo: `drvpago-${id}`, medio: "transfer", objeto: p.acct }, { origen: "barrido" }, det));', true],
  ['consultaDineroRepartidor', 'el pago frenado se pregunta en cada vuelta', RD, '  if (!(await K.tocaConsultar("driver_payouts", id))) return;\n', '', true],
  ['consultaDineroRepartidor', 'el barrido pregunta en cada vuelta', RD, '  if (o.origen === "barrido" && !(await K.tocaConsultar("leg_charges", id))) return { resultado: null, quedo: "sigue" };\n', '', true],
  ['consultaDineroRepartidor', 'la retención pendiente de hace días se vuelve a mandar', RD, '      if (ya.estado === "pending" && ya.vieja) throw new Error("vieja");\n', '', true],
  ['consultaDineroRepartidor', 'nadie pregunta por las retenciones sin respuesta', RD, '(x) => resolverCobroTramo(x.id, { origen: "barrido" })', '(x) => Promise.resolve(x.id)', true],
  ['consultaDineroRepartidor', 'la pasarela no busca el pago de un repartidor', PS, '|hold_renewals|leg_charges|driver_payouts):', '|hold_renewals|leg_charges):', true],
  ['consultaDineroRepartidor', '«Preguntar a Stripe ahora» no llega al pago', DA, "                          union all select 'driver_payouts', z.id, z.status = 'created' from driver_payouts z", "                          union all select 'driver_payouts_x', z.id, z.status = 'created' from driver_payouts z", true],
  ['consultaDineroRepartidor', 'la alerta reabierta sobre lo que el equipo resolvió', DA, '    if (ult !== "resuelta_sola") return false;\n', '', true],
  ['preguntarALaPasarela', '«no llegó» de la retención sin esperar la llave', K, "\"(g.result = 'no_hallado' and g.at >= z.created_at + make_interval(hours => $3::int))\"", "\"(g.result = 'no_hallado')\"", true],
  // (5) El lunes con el monto de la base (5808).
  ['pagoRepartidorUnaVez', 'el servidor vuelve a calcular el monto del lunes', RD, "values ($1::uuid, null, 'weekly', $2, 0, null,", "values ($1::uuid, null, 'weekly', $2, (select driver_disponible($1::uuid))::int, null,", true],
  ['pagoRepartidorUnaVez', 'la base pone el monto antes de tomar el saldo', PA, '    perform 1 from driver_balances b where b.user_id = new.user_id for update;\n', '', true,
    "      if new.amount_cents <= 0 then return null; end if;\n", "      if new.amount_cents <= 0 then return null; end if;\n      perform 1 from driver_balances b where b.user_id = new.user_id for update;\n"],
  ['pagoRepartidorUnaVez', 'la llave del pago se marca sin su dato buscable', RD, "set sent_at = coalesce(sent_at, now()), gateway_ref = coalesce(gateway_ref, 'driver_payouts:' || id)", 'set sent_at = coalesce(sent_at, now())', true],
  // (6) El tramo existe (5777, 5858) y la propina por el tramo (5907).
  ['libroRepartidorSoloInsercion', 'sin la llave foránea del cobro', M78, 'alter table leg_charges add constraint leg_charges_tramo_fk foreign key (leg_id) references delivery_legs (id) not valid;', 'alter table leg_charges add constraint leg_charges_tramo_fk check (leg_id > 0) not valid;', true],
  ['libroRepartidorSoloInsercion', 'una migración quita la llave del libro', M78, '-- Lo que la llave no puede validar', 'alter table driver_ledger drop constraint if exists driver_ledger_tramo_fk;\n-- Lo que la llave no puede validar', true],
  ['cobroAtadoAlDueno', 'vuelve el atajo del tramo que no existe', M78, "if l.id is null then raise exception 'leg_charges: el tramo % no existe', new.leg_id; end if;", 'if l.id is null then return new; end if;', true],
  ['gananciasSoloDelLibro', 'los 5 minutos otra vez sobre la propina', RD, "c.pi is not null and l.status_at < now() - interval '5 minutes'", "c.pi is not null and c.updated_at < now() - interval '5 minutes'", true],
  ['gananciasSoloDelLibro', 'la propina que el otro ya cobró, como alerta', RD, '  if (e && ["captured", "partially_refunded", "refunded"].includes(e.st) && e.drv === drv) return true;\n', '', true],
  ['gananciasSoloDelLibro', 'la alerta del asiento ya no se reabre', RD, 'await (await import("./dinero-alertas")).alertarOReabrir("gateway_review", sujeto, ', 'await (await import("./dinero-alertas")).alertar("gateway_review", sujeto, ', true],
  // (7) La consulta anota lo que halló en el sandbox (0279): los ids del simulador llevan «-».
  ['consultaDineroRepartidor', 'el id de lo hallado otra vez sin «-»', M79, "(e->>'id') !~ '^[a-z]{2,4}_[A-Za-z0-9_-]{3,200}$'", "(e->>'id') !~ '^[a-z]{2,4}_[A-Za-z0-9_]{3,200}$'", true],
  ['revisionPreguntaOtraVez', 'la migración quita el check de la forma y no lo vuelve a poner', M79, "alter table gateway_checks add constraint gateway_checks_found_forma check (gateway_checks_found_ok(found));\n", '', true],
  // Controles: no deben caer.
  ['pagoRechazadoNoQuedaCreado', 'control: otro texto en la alerta del pago que no sale', RD, 'The sweep keeps trying; the money stays set aside from their balance.', 'The sweep keeps trying; the money stays reserved from their balance.', false],
  ['consultaDineroRepartidor', 'control: otro texto de lo que quedó', DA, 'otra_llave: ["nunca llegó a Stripe: se manda otra vez con otra llave", "it never reached Stripe: it is sent again with another key"]', 'otra_llave: ["nunca llegó a Stripe: va otra vez con otra llave", "it never reached Stripe: it is sent again with another key"]', false],
  ['asientoUnaRegla', 'control: un comentario que nombra asentarCobros', RD, '/* Asienta lo capturado de un tramo SOLO si ya toca', '// (antes, asentarCobros: otra regla)\n/* Asienta lo capturado de un tramo SOLO si ya toca', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
