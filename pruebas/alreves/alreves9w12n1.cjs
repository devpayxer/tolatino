// Prueba al revés del encargo 9w-12n1 (6 dic; dos líneas de LAUNCH «→ 9w-12»): el pago a un repartidor con varias transferencias en Stripe se resuelve con
// «Revertir lo que sobra» y el servidor decide con lo que Stripe contesta (pagoVariosSeRevierte); y la ida programada de un Mandao espera a la verificación
// del pago de su vuelta, que, vencida, cancela solo la vuelta (idaEsperaVerificacionVuelta). Solo textos (sin base): cada caso siembra el defecto de una
// clase cazada y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Lo que pasa con dinero, de punta a punta en pruebas/e2e/din9w12n1.cjs.
// Uso: node pruebas/alreves/alreves9w12n1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RV = 'apps/web/lib/revision-pasarela.ts', RD = 'apps/web/lib/repartidor-dinero.ts', K = 'apps/web/lib/consulta-pasarela.ts', PA = 'apps/web/lib/pagos/pasarela.ts';
const CO = 'apps/web/lib/conciliacion.ts', AC = 'apps/web/app/admin/acciones-reparto.ts', V = 'apps/web/app/admin/Reparto9w.tsx', M = 'apps/web/lib/mandao-cliente.ts';
const MIG = 'packages/db/migrations/0302_reversiones_por_transferencia_y_vuelta_verificada.sql';
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');   // 9w-12o1 · despacho_programados la redefine 0304
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) Se decide con lo que Stripe contesta al pulsar.
  ['pagoVariosSeRevierte', 'decide sin volver a preguntar a Stripe (con lo que enseñó la pantalla)', RV, 'const resultado = await K.consultar({ tabla: "driver_payouts"', 'const resultado: string = "varios"; void ({ tabla: "driver_payouts"', true],
  ['pagoVariosSeRevierte', 'pregunta a Stripe antes de mirar si es su persona', RV, '  if (await esSuPersona(db(), s.id, p.u)) return { ok: false, msg: E2("Ese pago es de tu cuenta', '  if (false) return { ok: false, msg: E2("Ese pago es de tu cuenta', true],
  // (2) Cuál vale.
  ['pagoVariosSeRevierte', 'decide aunque Stripe ya no diga «varios»', RV, '  if (resultado !== "varios") return { ok: false', '  if (resultado === "sin_respuesta") return { ok: false', true],
  ['pagoVariosSeRevierte', 'vale cualquiera (la última), no la primera con el monto', RV, 'const vale = H.find((h) => h.centavos === p.monto);', 'const vale = H[H.length - 1];', true],
  ['pagoVariosSeRevierte', 'sin el orden de creación', RV, 'const H = K.enOrden(det.hallados);', 'const H = det.hallados;', true],
  // (3) Una sola decisión y una reversión por transferencia.
  ['pagoVariosSeRevierte', 'el pago sin tomar (dos decisiones a la vez)', RV, "status = 'created' and transfer_id is null for update`, [pago]);", "status = 'created' and transfer_id is null`, [pago]);", true],
  ['pagoVariosSeRevierte', 'la misma transferencia se puede revertir dos veces', MIG, "transfer_id        text not null unique check (transfer_id ~ '^tr_", "transfer_id        text not null check (transfer_id ~ '^tr_", true],
  ['pagoVariosSeRevierte', 'sin «on conflict» (la segunda decisión lanza a medias)', RV, '$7::uuid, $8) on conflict (transfer_id) do nothing returning id::text`', '$7::uuid, $8) returning id::text`', true],
  // (4) Revertida solo con el trr_ de Stripe; «sin respuesta» no es «no».
  ['pagoVariosSeRevierte', 'revertida sin el id de Stripe', RV, 'if (x.ok && x.id) return (await cerrarReversionVarios(r, x.id, false))', 'if (x.ok || x.id) return (await cerrarReversionVarios(r, x.id ?? "trr_sin", false))', true],
  ['pagoVariosSeRevierte', '«sin respuesta» la deja fallida', RV, '  if (SIN_RESPUESTA.has(codigo) || codigo === "modo" || codigo === "apagado") {', '  if (codigo === "modo" || codigo === "apagado") {', true],
  ['pagoVariosSeRevierte', 'el dato buscable no se anota antes de ir a Stripe', RV, "set gateway_ref = case when sent_at is null then 'driver_payout_extra_reversals:' || id else gateway_ref end, sent_at = coalesce(sent_at, now())", "set sent_at = coalesce(sent_at, now())", true],
  ['pagoVariosSeRevierte', 'la base deja «hecha» sin el trr_', MIG, "constraint driver_payout_extra_reversals_hecha check ((status = 'done') = (done_at is not null and stripe_reversal_id is not null))", "constraint driver_payout_extra_reversals_hecha check ((status = 'done') = (done_at is not null))", true],
  ['pagoVariosSeRevierte', 'la base deja borrar', MIG, "raise exception 'driver_payout_extra_reversals: nada se borra (estados)'", "return old", true],
  // (5) El barrido, la consulta y la conciliación.
  ['pagoVariosSeRevierte', 'el barrido no termina las reversiones', 'apps/web/lib/barrido.ts', '        ["reversionesVarios", async () => (await import("./revision-pasarela")).barrerReversionesVarios()],\n', '', true],
  ['pagoVariosSeRevierte', 'la consulta las busca como devolución de un cobro', K, '|| x.tabla === "driver_payout_extra_reversals" ? "reversal" : "refund"', ' ? "reversal" : "refund"', true],
  ['pagoVariosSeRevierte', 'la pasarela no las deja buscar', PA, '|driver_payout_reversals|driver_payout_extra_reversals):\\d{1,18}$/;', '|driver_payout_reversals):\\d{1,18}$/;', true],
  ['pagoVariosSeRevierte', 'la conciliación no ve su reversión', CO, "       -- 9w-12n1 · Y su reversión hecha (driver_payout_extra_reversals).\n       union all select stripe_reversal_id, amount_cents, null::text, city_id, to_char(done_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') from driver_payout_extra_reversals",
    "       -- 9w-12n1 · Y su reversión hecha (driver_payout_extra_reversals).\n       union all select stripe_reversal_id, amount_cents, null::text, city_id, to_char(done_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') from driver_payout_reversals", true],
  // Revisión de Sonnet (6 dic): la transferencia de más en el libro sin filtro de estado y del día en que Stripe la creó.
  ['pagoVariosSeRevierte', 'la conciliación deja fuera la transferencia de más si su reversión falló', CO, "        where (coalesce(stripe_created_at, created_at) >= $1::timestamptz", "        where status <> 'failed' and (coalesce(stripe_created_at, created_at) >= $1::timestamptz", true],
  ['pagoVariosSeRevierte', 'la conciliación la cuenta el día de la decisión, no el de Stripe', CO, "to_char(coalesce(stripe_created_at, created_at) at time zone 'UTC'", "to_char(created_at at time zone 'UTC'", true],
  ['pagoVariosSeRevierte', 'no se guarda cuándo la creó Stripe', RV, 'det.check, s.id, n, h.creado ?? null])', 'det.check, s.id, n, null])', true],
  // (6) El botón.
  ['pagoVariosSeRevierte', 'la acción sin el permiso del dinero', AC, '  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero."', '  if (!s) return no(E2("Tu rol no decide sobre dinero."', true],
  ['pagoVariosSeRevierte', 'el botón también sobre su propia persona', V, 'acts: dinero && !p.suya ? [{ l: E2("Revertir lo que sobra"', 'acts: dinero ? [{ l: E2("Revertir lo que sobra"', true],
  ['pagoVariosSeRevierte', 'control: otro texto en el mensaje de «listo»', RV, 'hacia su banco. Se revierten', 'hacia su banco; se revierten', false],
  // La ida programada espera a la verificación de su vuelta.
  ['idaEsperaVerificacionVuelta', 'el despacho abre la ida con la verificación de la vuelta viva', archivoUltimaFn('despacho_programados'), "              and not exists (select 1 from delivery_legs v join leg_charges c on c.leg_id = v.id\n", "              and not exists (select 1 from delivery_legs v join leg_charges c on c.leg_id = v.id and false\n", true],
  ['idaEsperaVerificacionVuelta', 'sin el margen de 2 minutos (la ida sale antes de que el barrido cancele la vuelta)', archivoUltimaFn('despacho_programados'), "a.expires_at > now() - interval '2 minutes'))\n              and not (s.service", "a.expires_at > now()))\n              and not (s.service", true],
  ['idaEsperaVerificacionVuelta', 'vencida, se cancela el Mandao entero (la ida con su dinero también)', M, '(uno.s === "scheduled" || uno.s === "waiting_counterpart")\n        && (await c.query(', '(uno.s === "no_driver")\n        && (await c.query(', true],
  ['idaEsperaVerificacionVuelta', 'cancela la ida en vez de la vuelta', M, "      const vuelta = suyo.id;\n", "      const vuelta = uno.id;\n", true],
  ['idaEsperaVerificacionVuelta', 'cancela la vuelta aunque tenga su retención', M, "[suyo.id])).rowCount === 0) {\n      const vuelta = suyo.id;", "[suyo.id])).rowCount >= 0) {\n      const vuelta = suyo.id;", true],
  ['idaEsperaVerificacionVuelta', 'control: otro comentario en la migración', MIG, 'Confirmada, la ida\n--     sale en la siguiente vuelta del despacho', 'Ya confirmada, la ida\n--     sale en la siguiente vuelta del despacho', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
