// Prueba al revés del encargo 9w-12o2 (6 dic; dos líneas de LAUNCH «→ 9w-12», de 9w-12n1): la transferencia de un pago a un repartidor se fecha con la hora de
// Stripe y la conciliación cuenta ese día (transferenciaConFechaStripe); y la reversión de la transferencia de un pago fallido distingue el «no» definitivo de
// Stripe del «sin respuesta»: definitivo, fallida con su alerta en la misma transacción y lo retenido sigue retenido hasta que el equipo decida desde la alerta
// (reversionRepartidorDefinitiva). Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida);
// los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa con dinero, de punta a punta en pruebas/e2e/din9w12o2.cjs.
// Uso: node pruebas/alreves/alreves9w12o2.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RV = 'apps/web/lib/revision-pasarela.ts', RD = 'apps/web/lib/repartidor-dinero.ts', PA = 'apps/web/lib/pagos/pasarela.ts', CO = 'apps/web/lib/conciliacion.ts';
const DA = 'apps/web/lib/dinero-alertas.ts', MIG = 'packages/db/migrations/0305_fecha_stripe_y_reversion_fallida_12o2.sql', M78 = 'packages/db/migrations/0278_dinero_repartidor_cierre.sql';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La transferencia con la hora de Stripe.
  ['transferenciaConFechaStripe', 'el envío anota la transferencia sin la hora de Stripe', RD, 'set transfer_id = $2, stripe_transferred_at = $3::timestamptz where id = $1::bigint and transfer_id is null`, [id, t.id, t.creado ?? null]', 'set transfer_id = $2 where id = $1::bigint and transfer_id is null`, [id, t.id]', true],
  ['transferenciaConFechaStripe', 'la consulta la anota sin la hora de Stripe', RD, "update driver_payouts set transfer_id = $2, stripe_transferred_at = $3::timestamptz where id = $1::bigint and status = 'created' and transfer_id is null`, [id, v.stripe, creado]", "update driver_payouts set transfer_id = $2 where id = $1::bigint and status = 'created' and transfer_id is null`, [id, v.stripe]", true],
  ['transferenciaConFechaStripe', 'la consulta la fecha con la hora del servidor', RD, 'const creado = det.hallados.find((h) => h.id === v.stripe)?.creado ?? null;', 'const creado = new Date().toISOString();', true],
  ['transferenciaConFechaStripe', '«Revertir lo que sobra» deja la que vale sin su hora', RV, '[pago, vale.id, vale.creado ?? null]', '[pago, vale.id, null]', true],
  ['transferenciaConFechaStripe', 'el simulador no devuelve cuándo la creó', PA, '{ ok: true, id, creado: t.creado }', '{ ok: true, id }', true],
  ['transferenciaConFechaStripe', 'Stripe de verdad no devuelve cuándo la creó', PA, 'return { ok: true, id: t.id, creado: creadoDe(t.created) };', 'return { ok: true, id: t.id };', true],
  ['transferenciaConFechaStripe', 'la conciliación la cuenta el día del servidor', CO, "to_char(coalesce(stripe_transferred_at, transferred_at) at time zone 'UTC'", "to_char(transferred_at at time zone 'UTC'", true],
  ['transferenciaConFechaStripe', 'la conciliación la busca por el día del servidor', CO, '((coalesce(stripe_transferred_at, transferred_at) >= $1::timestamptz and coalesce(stripe_transferred_at, transferred_at) < $2::timestamptz)', '((transferred_at >= $1::timestamptz and transferred_at < $2::timestamptz)', true],
  ['transferenciaConFechaStripe', 'la base deja reescribir la fecha de Stripe', MIG, 'if old.stripe_transferred_at is not null and new.stripe_transferred_at is distinct from old.stripe_transferred_at then', 'if old.stripe_transferred_at is null and false then', true],
  ['transferenciaConFechaStripe', 'la base la deja escribir después (rellenar el pasado)', MIG, 'if not (old.transfer_id is null and new.transfer_id is not null) then', 'if new.transfer_id is null then', true],
  ['transferenciaConFechaStripe', 'sin el trigger', MIG, 'create trigger driver_payouts_fecha_stripe before insert or update on driver_payouts', 'create trigger driver_payouts_fecha_stripe before insert on driver_payouts', true],
  ['transferenciaConFechaStripe', 'control: otro comentario en la migración', MIG, 'no perderla vale más que su fecha', 'perderla vale menos que su fecha', false],
  // (2) La reversión: definitivo contra sin respuesta.
  ['reversionRepartidorDefinitiva', 'un «no» definitivo se reintenta para siempre con la misma llave', RD, '    await fallarReversionRepartidor(r, codigo);\n    return false;', '    return false;', true],
  ['reversionRepartidorDefinitiva', 'cualquier «no» que no sea «sin respuesta» la da por fallida (la llave que falta, 401/403, un 5xx)', RD, 'const definitivo = typeof x.http === "number" && x.http >= 400 && x.http < 500 && REVERSION_DEFINITIVA.has(codigo);', 'const definitivo = !SIN_RESPUESTA.has(codigo);', true],
  ['reversionRepartidorDefinitiva', 'cualquier código con un 4xx es definitivo', RD, ' && x.http < 500 && REVERSION_DEFINITIVA.has(codigo);', ' && x.http < 500;', true],
  ['reversionRepartidorDefinitiva', 'un error de la llave en la lista de rechazos', RD, 'new Set(["amount_too_large", "balance_insufficient", "insufficient_funds"]);', 'new Set(["amount_too_large", "balance_insufficient", "insufficient_funds", "authentication_error"]);', true],
  ['reversionRepartidorDefinitiva', 'la pasarela no dice el estado HTTP del «no»', PA, ', http: e instanceof ErrorStripe ? e.estado : 0 }; }', ' }; }', true],
  ['reversionRepartidorDefinitiva', 'la fallida que Stripe sí hizo no se cierra (retenida para siempre)', RD, '(r.st === "pending" || r.st === "failed") && !r.mano && (await cerrarReversionRepartidor(r, stripe))', 'r.st === "pending" && !r.mano && (await cerrarReversionRepartidor(r, stripe))', true],
  ['reversionRepartidorDefinitiva', 'el cierre solo desde pendiente', RD, "stripe_reversal_id = $2, last_error = null where id = $1::bigint and status in ('pending', 'failed') and manual_at is null`", "stripe_reversal_id = $2, last_error = null where id = $1::bigint and status = 'pending' and manual_at is null`", true],
  ['reversionRepartidorDefinitiva', 'la base no deja pasar de fallida a hecha', MIG, "or (old.status = 'failed' and new.status = 'done' and old.manual_at is null and new.manual_at is null))", "or false)", true],
  ['reversionRepartidorDefinitiva', 'fallida sin su alerta en la transacción', RD, '    return A.alertarEnTx(c, "transfer_reversal_stuck"', '    return true; void A.alertarEnTx(c, "transfer_reversal_stuck"', true],
  ['reversionRepartidorDefinitiva', 'fallida aunque ya se resolvió a mano', RD, "update driver_payout_reversals set status = 'failed', attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`", "update driver_payout_reversals set status = 'failed', attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`", true],
  ['reversionRepartidorDefinitiva', 'al fallar se suelta lo retenido a mano (el pago «devuelto»)', RD, '    if (!u.rowCount) return null;\n    await c.query(`insert into audit_entries', "    if (!u.rowCount) return null;\n    await c.query(`update driver_payouts set status = 'reversed' where id = $1::bigint`, [r.pago]);\n    await c.query(`insert into audit_entries", true],
  ['reversionRepartidorDefinitiva', 'la alerta en otra conexión (fuera de la transacción)', DA, '  const n = (await c.query<{ id: string }>(\n    `insert into money_alerts', '  const n = (await db().query<{ id: string }>(\n    `insert into money_alerts', true],
  ['reversionRepartidorDefinitiva', 'la base no deja resolver a mano la fallida', MIG, "if old.status <> 'pending' and not (tg_table_name = 'driver_payout_reversals' and old.status = 'failed') then", "if old.status <> 'pending' then", true],
  ['reversionRepartidorDefinitiva', 'la acción no deja resolver a mano la fallida', DA, ' : t === "driver_payout_reversals" ? "status in (\'pending\', \'failed\')"', '', true],
  ['reversionRepartidorDefinitiva', 'la alerta no ofrece «Resolver a mano» sobre la fallida', DA, "driver_payout_reversals z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.manual_at is null\n                                                          and (z.status = 'failed' or (z.status = 'pending'", "driver_payout_reversals z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.manual_at is null\n                                                          and (z.status = 'pending' or (z.status = 'pending'", true],
  ['reversionRepartidorDefinitiva', '«Resolver a mano» no pregunta antes por la fallida', RD, '(t === "driver_payout_reversals" && r.st === "failed")', 'false', true],
  ['reversionRepartidorDefinitiva', 'fallida suelta lo retenido sola (sin decisión del equipo)', 'packages/db/migrations/1350_pagos_repartidor_decidir_revision.sql', 'and not exists (select 1 from driver_payout_reversals v where v.payout_id = p.id and v.manual_at is not null)), 0)', "and not exists (select 1 from driver_payout_reversals v where v.payout_id = p.id and (v.manual_at is not null or v.status = 'failed'))), 0)", true],
  ['reversionRepartidorDefinitiva', 'control: otro texto en la alerta', RD, 'la reversión queda fallida y no se vuelve a mandar', 'la reversión quedó fallida y no se vuelve a mandar', false],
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
