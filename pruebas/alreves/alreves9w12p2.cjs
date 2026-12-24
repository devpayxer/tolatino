// Prueba al revés del encargo 9w-12p2 (6 dic; tres líneas de LAUNCH «→ 9w-12»): «Cancelar» del equipo devuelve lo ya cobrado en la misma acción y por el
// camino de «Devolver al cliente» (cancelarDevuelveMismoCamino); una alerta que todavía retiene el dinero de un repartidor no se marca «resuelta» a secas
// (resueltaNoSueltaLoRetenido); y una prueba que atrasa la transferencia en el simulador atrasa también su pago y comprueba la hora de Stripe
// (pruebaAtrasaConSuPago). Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida); los
// controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa con dinero, de punta a punta en pruebas/e2e/din9w12p2.cjs.
// Uso: node pruebas/alreves/alreves9w12p2.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RD = 'apps/web/lib/repartidor-dinero.ts', VI = 'apps/web/lib/reparto-admin-vivo.ts', AC = 'apps/web/app/admin/acciones-reparto-vivo.ts', UI = 'apps/web/app/admin/Reparto9w.tsx';
const DC = 'apps/web/lib/devolucion-consulta.ts', AR = 'apps/web/lib/admin-reparto-9w.ts', DA = 'apps/web/lib/dinero-alertas.ts', PL = 'apps/web/app/admin/Planes.tsx', MIG = 'packages/db/migrations/0307_alerta_resuelta_no_suelta_lo_retenido_12p2.sql';
const N1 = 'pruebas/e2e/din9w12n1.cjs', SE = 'apps/web/lib/reparto-envios.ts';
const M1005 = 'packages/db/migrations/1005_pagos_repartidor_en_revision.sql'; // dinero_alerta_retiene vive ahora aquí
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) «Cancelar con devolución» por el mismo camino.
  ['cancelarDevuelveMismoCamino', 'cancelar devuelve con su propia sentencia (otro camino)', VI, '        for (const k of C) {', "        await c.query(`insert into leg_charge_refunds (charge_id, city_id, amount_cents, reason, idem_key, created_by) values ($1::bigint, null, 1, $2, $3, $4::uuid)`, [ids[0], m, 'x', s.id]);\n        for (const k of C) {", true],
  ['cancelarDevuelveMismoCamino', 'el cobro se bloquea en la misma consulta que suma lo devuelto (resto viejo tras esperar)', RD, '  await c.query(`select 1 from leg_charges where id = $1::bigint for update`, [cobro]);\n', '', true],
  ['cancelarDevuelveMismoCamino', 'otro archivo escribe una devolución de tramo', SE, 'import "server-only";', 'import "server-only";\nconst _otra = "insert into leg_charge_refunds (charge_id) values (1)";', true],
  ['cancelarDevuelveMismoCamino', 'la devolución fuera de la transacción que cancela', VI, '  const devuelto = devolver ? await mandarDevoluciones(r.devs) : null;', '  const devuelto = devolver ? await mandarDevoluciones(r.devs) : null;\n  void (await import("./repartidor-dinero")).intencionDevolucionTramo;', false],
  ['cancelarDevuelveMismoCamino', 'la devolución después de la auditoría de cancelar', VI, '      const ids = enPie.map((t) => t.id), devs: string[] = [];', '      const ids = enPie.map((t) => t.id), devs: string[] = [];\n      await auditar(c, { actor: s.id, action: "reparto.cancelar", targetKind: "operation", targetId: e.op, after: {}, reason: m });', true],
  ['cancelarDevuelveMismoCamino', 'una devolución que no se puede no deshace la cancelación', VI, '          if (x && "ok" in x) throw new NoDevuelve(x);', '          if (x && "ok" in x) continue;', true],
  ['cancelarDevuelveMismoCamino', 'devuelve lo cobrado de un tramo que sí se hizo (todo el envío)', VI, "k.leg_id = any($1::bigint[]) and k.status in ('captured', 'partially_refunded')", "k.operation_id = $2::bigint and k.status in ('captured', 'partially_refunded')", true],
  ['cancelarDevuelveMismoCamino', 'la misma llave otra vez cancela o devuelve de nuevo', VI, "a.after->>'llave' = $2", "a.after->>'llave' = $2 and false", true],
  ['cancelarDevuelveMismoCamino', 'cada devolución no va a Stripe por la función de siempre', VI, 'const e = await RD.ejecutarDevolucionTramo(id).catch(() => "pending" as const);', 'const e = "pending" as const;', true],
  ['cancelarDevuelveMismoCamino', 'la intención sin el candado del cobro', RD, '      where c.id = $1::bigint for update of c`, [cobro])).rows[0];\n  if ("devuelveNegocio" in s) {', '      where c.id = $1::bigint`, [cobro])).rows[0];\n  if ("devuelveNegocio" in s) {', true],
  ['cancelarDevuelveMismoCamino', 'la intención no mira a quien se le cobró (su persona)', RD, 'esSuPersona(c, s.id, t.pide, t.usuario, t.cobra)', 'esSuPersona(c, s.id, t.pide, t.usuario)', true],
  ['cancelarDevuelveMismoCamino', 'la intención no mira la ciudad del rol', RD, ' || (s.cities.length && !s.cities.includes(t.ciudad))) return no("Ese cobro ya no está."', ') return no("Ese cobro ya no está."', true],
  ['cancelarDevuelveMismoCamino', 'la intención sin su auditoría', RD, '  if (ins) await auditar(c, { actor: s.id, action: "repartidor.devolver_tramo"', '  if (ins && false) await auditar(c, { actor: s.id, action: "repartidor.devolver_tramo"', true],
  ['cancelarDevuelveMismoCamino', '«lo que falta» vuelve a ofrecer lo que está en camino', RD, "where r.charge_id = c.id and r.status not in ('failed', 'rejected')), 0)::int as resto", "where r.charge_id = c.id and r.status = 'done'), 0)::int as resto", true],
  ['cancelarDevuelveMismoCamino', '«Devolver al cliente» por otro camino', RD, '      const x = await intencionDevolucionTramo(c, s, cobro, centavos, m, `dev-${llave}`, visto);', '      const x = await intencionDevolucionTramo(c, s, cobro, centavos, m, `devolver-${llave}`, visto);', true],
  ['cancelarDevuelveMismoCamino', 'la acción manda un monto en vez de la llave', AC, 'String(devolver ?? "") || null;', 'String(devolver ?? "") ? "resto" : null;', true],
  ['cancelarDevuelveMismoCamino', 'la hoja no ofrece devolver', UI, ', ini: "devolver" } } : {}),', ', ini: "no" } } : {}),', true],
  ['cancelarDevuelveMismoCamino', 'la hoja cuenta lo cobrado menos lo hecho (no lo que dice el servidor)', UI, '.reduce((n, c) => n + (c.porDevolver ?? 0), 0)', '.reduce((n, c) => n + (c.monto - c.devuelto), 0)', true],
  ['cancelarDevuelveMismoCamino', '«Devolver al cliente» vuelve a ofrecer lo que va en camino', UI, 'resto = c.porDevolver;', 'resto = c.monto - c.devuelto;', true],
  ['cancelarDevuelveMismoCamino', 'el detalle cuenta como «por devolver» lo que va en camino', AR, "r.charge_id = c.id and r.status not in ('failed', 'rejected')), 0))::int else 0 end as \"porDevolver\"", "r.charge_id = c.id and r.status = 'done'), 0))::int else 0 end as \"porDevolver\"", true],
  ['cancelarDevuelveMismoCamino', 'control: otro texto en la hoja', UI, 'Cancelar sin devolver', 'Cancelar y no devolver', false],
  // (2) «Resuelta» a secas no suelta lo retenido.
  ['resueltaNoSueltaLoRetenido', 'la base no ve la fallida como retenida', M1005, "z.manual_at is null and z.status in ('pending', 'failed'))", "z.manual_at is null and z.status = 'pending')", true],
  ['resueltaNoSueltaLoRetenido', 'la base no mira la gateway_review de la reversión', M1005, "when k in ('transfer_reversal_stuck', 'gateway_review') and sujeto", "when k in ('transfer_reversal_stuck') and sujeto", true],
  ['resueltaNoSueltaLoRetenido', 'la base deja la nota «resuelta»', MIG, '  if a.id is not null and dinero_alerta_retiene(a.kind, a.subject_id) then\n    raise exception', '  if a.id is not null and false then\n    raise exception', true],
  ['resueltaNoSueltaLoRetenido', 'sin el trigger', MIG, 'create trigger money_alert_notes_resuelta_retiene before insert on money_alert_notes', 'create trigger money_alert_notes_resuelta_retiene after update on money_alert_notes', true],
  ['resueltaNoSueltaLoRetenido', 'la acción marca «resuelta» sobre lo que retiene', DA, '  if (accion === "resuelta" && (await db().query<{ x: boolean }>(`select dinero_alerta_retiene($1, $2) as x`, [a.kind, a.sujeto])).rows[0]?.x)\n    return { ok: false, msg: RETIENE(E2) };\n', '', true],
  ['resueltaNoSueltaLoRetenido', 'la lista ofrece «Resuelta» sobre lo que retiene', DA, '            dinero_alerta_retiene(a.kind, a.subject_id)\n              or coalesce(a.kind', '            coalesce(a.kind', true],
  ['resueltaNoSueltaLoRetenido', 'la gateway_review de la reversión nunca se cierra sola', DA, "from driver_payout_reversals z where a.kind = 'gateway_review' and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$'", "from driver_payout_reversals z where a.kind = 'gateway_reviewx' and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$'", true],
  ['resueltaNoSueltaLoRetenido', 'Planes ofrece «Resuelta» aunque esté sin resolver', PL, '...(a.revisar || a.suyoNeg || a.sinResolver || a.estado === "resuelta" ? [] : [{ l: E2("Resuelta", "Resolved")', '...(a.revisar || a.suyoNeg || a.estado === "resuelta" ? [] : [{ l: E2("Resuelta", "Resolved")', true],
  // (Revisión de Sonnet de a35a8c14) Lo que retiene siempre tiene salida; la misma llave a la vez.
  ['resueltaNoSueltaLoRetenido', 'sin «Resolver a mano» desde la gateway_review', DA, ' && !(a.kind === "gateway_review" && drv)', '', true],
  ['resueltaNoSueltaLoRetenido', 'la lista no ofrece «Resolver a mano» en la gateway_review', DA, "when a.kind in ('transfer_reversal_stuck', 'gateway_review') and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$' then exists (select 1 from driver_payout_reversals z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.manual_at is null\n", "when a.kind = 'transfer_reversal_stuck' and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$' then exists (select 1 from driver_payout_reversals z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.manual_at is null\n", true],
  ['resueltaNoSueltaLoRetenido', '«varios» manda al dinero del repartidor a «Elegir cuál vale» (que no tiene)', DC, 'if (resultado === "varios" && !drv) return', 'if (resultado === "varios") return', true],
  // (Revisión de Sonnet de 81856180) Entre «varias», a mano solo si TODAS fallaron.
  ['resueltaNoSueltaLoRetenido', 'varias y una hecha: se marca a mano (el dinero dos veces)', DC, 'if (hecha || !det.hallados.length || det.hallados.some((h) => h.estado !== "fallido")) return', 'if (false) return', true],
  ['resueltaNoSueltaLoRetenido', 'varias y una en curso: se marca a mano', DC, '    if (curso) return { sigue: false', '    if (false) return { sigue: false', true],
  ['resueltaNoSueltaLoRetenido', 'varias: sigue a mano sin mirar lo hallado', DC, '    if (curso) return { sigue: false', '    return { sigue: true as const };\n    if (curso) return { sigue: false', true],
  ['resueltaNoSueltaLoRetenido', 'la consulta sin su detalle (no ve lo hallado)', DC, 'objeto: r.obj }, o, det);', 'objeto: r.obj }, o);', true],
  ['resueltaNoSueltaLoRetenido', 'la base deja a mano con una en curso', MIG, "f->>'estado' in ('hecho', 'en_curso')) then", "f->>'estado' in ('hecho')) then", true],
  ['resueltaNoSueltaLoRetenido', 'la base no mira la devolución de un tramo', MIG, 'create trigger leg_charge_refunds_a_mano_stripe before update of manual_at on leg_charge_refunds', 'create trigger leg_charge_refunds_a_mano_stripe before update of status on leg_charge_refunds', true],
  ['resueltaNoSueltaLoRetenido', 'la hermana no se cierra con lo resuelto a mano desde la otra', DA, "union all select case when z.manual_at is not null then 'manual' when z.status = 'done' then 'reversal_done' else 'pending' end from driver_payout_reversals z where a.kind = 'transfer_reversal_stuck'", "union all select case when z.status = 'done' then 'reversal_done' else 'pending' end from driver_payout_reversals z where a.kind = 'transfer_reversal_stuck'", true],
  ['cancelarDevuelveMismoCamino', 'la misma llave a la vez: la segunda dice «ya terminó»', VI, '  if (!r.ok) return (await yaConLlave()) ?? r;', '  if (!r.ok) return r;', true],
  ['resueltaNoSueltaLoRetenido', 'control: otro comentario en la migración', MIG, 'Nada se borra: la nota «resuelta» de antes se queda.', 'Nada se borra: la nota «resuelta» anterior se queda.', false],
  // (3) La prueba que atrasa la transferencia atrasa su pago.
  ['pruebaAtrasaConSuPago', 'din9w12n1 atrasa la transferencia sin atrasar su pago', N1, 'update driver_payouts set created_at = least(created_at', 'update driver_payouts set sent_at = least(created_at', true],
  ['pruebaAtrasaConSuPago', 'din9w12n1 no comprueba la hora de Stripe del pago', N1, '    const hv = await v1(`select p.stripe_transferred_at is not null as hay, p.stripe_transferred_at = date_trunc', '    const hv = await v1(`select p.transferred_at is not null as hay, p.transferred_at = date_trunc', false],
  ['pruebaAtrasaConSuPago', 'control: otro texto en din9w12n1', N1, 'El pago nació ANTES que su transferencia', 'El pago nació antes que su transferencia', false],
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
