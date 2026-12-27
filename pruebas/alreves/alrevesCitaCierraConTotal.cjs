// Prueba al revés de citaCierraConTotal (22 dic, Citas · dinero D4 y D5; guardianes/fragmentos/cita-cierra-con-total.mjs): un defecto por regla; el guardián tiene que fallar
// con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/cita-total-final.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'citaCierraConTotal', C = 'apps/web/lib/cita-cierre.ts', F = 'apps/web/lib/citas-flujo.ts';
const VIEJA = "await c.query(`update operations set status = 'done', status_detail = 'done', done_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);"; // la línea exacta del fallo real
const ENTREGA = 'if (d !== "ready" || !(await cerrarCita(c, o.id))) return ya;', RECIBI = 'if (o.status !== "confirmed" || o.detail !== "ready" || !(await cerrarCita(c, o.id))) return ya;';
const TERMINA = 'if (!(await cerrarCita(c, o.id, cierre?.final ?? null))) return ya;', SIN = 'pasa una cita a terminada sin guardar su total final';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [F, ENTREGA, 'if (d !== "ready") return ya; ' + VIEJA, SIN],
  [F, ENTREGA, 'if (d !== "ready") return ya; ' + VIEJA, '«entregado» cierra con cerrarCita'],
  [F, RECIBI, 'if (o.status !== "confirmed" || o.detail !== "ready") return ya; ' + VIEJA, '«recibí» cierra con cerrarCita'],
  [F, TERMINA, VIEJA, '«terminada» cierra con cerrarCita'],
  ['apps/web/lib/estimados.ts', 'export async function planLiquidar(c: PoolClient, opId: string, actor: "user" | "member" | "system", actorId: string | null): Promise<void> {',
    'export async function planLiquidar(c: PoolClient, opId: string, actor: "user" | "member" | "system", actorId: string | null): Promise<void> {\n  await c.query(`update operations set done_at = now(), status = \'done\' where id = $1::bigint`, [opId]);', SIN], // un cierre nuevo en otro archivo
  [C, '(case when x.oficio then t.total when', '(case when x.oficio then o.total_cents when', 'el total y el impuesto salen de cita_total_final'],
  [C, 'case when x.oficio then t.tax else', 'case when x.oficio then 0 else', 'el total y el impuesto salen de cita_total_final'],
  [C, "and o.kind = 'appointment' and o.status = 'confirmed'`", "and o.kind = 'appointment'`", 'solo cierra una cita que sigue confirmada'],
  [C, 'done_at = now(), updated_at = now(),\n            (total_cents', 'done_at = now(), updated_at = now(), subtotal_cents = t.total,\n            (total_cents', 'subtotal_cents no se toca'],
  [F, 'if ((rubro === "auto" || rubro === "hogar") && !noTrajo) return no("Esta cita se cierra', 'if (rubro === "auto" && !noTrajo) return no("Esta cita se cierra', 'de Belleza se rechazan en Auto y Hogar'],
  // la excepción es solo «No llegó», en Auto, en el taller y sin urgencia: cada condición por separado
  [F, 'const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det) && !o.det?.emer;', 'const noTrajo = rubro === "auto" && !aDom(o.det) && !o.det?.emer;', 'de Belleza se rechazan en Auto y Hogar'], // otro paso
  [F, 'const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det) && !o.det?.emer;', 'const noTrajo = paso === "nollego" && !aDom(o.det) && !o.det?.emer;', 'de Belleza se rechazan en Auto y Hogar'], // Hogar
  [F, 'const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det) && !o.det?.emer;', 'const noTrajo = paso === "nollego" && rubro === "auto" && !o.det?.emer;', 'de Belleza se rechazan en Auto y Hogar'], // a domicilio
  [F, 'const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det) && !o.det?.emer;', 'const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det);', 'de Belleza se rechazan en Auto y Hogar'], // una urgencia
  ['apps/web/lib/estimados.ts', '  await pasarAEnPersona(opId);\n', '', 'se queda retenido'], // el fallo real
  ['apps/web/lib/estimados.ts', '`update payments set updated_at = now() where id = $1::bigint and status = \'held\'`, [p.id]); continue; }', '`select 1`); }', 'se queda retenido'], // la daría por suelta sin estarlo
  ['apps/web/lib/estimados.ts', '(x) => pasarAEnPersona(x.op)', 'async () => undefined', 'se queda retenido'],
  ['apps/web/lib/estimados.ts', "p.capture_target_cents > 0 and o.kind = 'appointment' and o.status = 'done' and ${YA_NO_SE_COBRA} order by p.id", "p.capture_target_cents > 0 and o.kind = 'appointment' and o.status = 'done' order by p.id", 'se queda retenido'],
  [C, 'if (como !== "unpaid" && monto === falta) {', 'if (false) {', 'la alerta del equipo se queda abierta'],
  [C, 'if (como !== "unpaid" && monto === falta) {', 'if (como !== "unpaid") {', 'la alerta del equipo se queda abierta'], // se cerraría con una parte sin pagar
  [C, '(T.viva || monto < falta)', '(monto < falta)', 'todavía puede faltar lo de la tarjeta'], // el fallo real: la tarjeta se cae después
  [C, '(T.viva || monto < falta)', '(T.viva)', 'todavía puede faltar lo de la tarjeta'], // una parte cuenta como todo
  [C, "(o.local_paid is null or (o.local_paid = 'unpaid' and $2 <> 'unpaid'))", 'true', 'marcarPagoLocal: se anota una vez'],
  [C, 'const n = NOTA[como], m = usd(monto);', 'const n = NOTA[como], m = usd(monto); await c.query(`update payments set status = \'captured\' where operation_id = $1::bigint`, [opId]);', 'no crea pagos ni comisión'],
  [F, 'set late_notice_at = now(), details = details ||', "set late_notice_at = now(), local_paid = 'cash', details = details ||", 'solo lo anota marcarPagoLocal'],
  ['packages/db/migrations/0582_cita_total_final.sql', '+ l.fin, cita_deposito(o.id))::integer', '+ l.fin, 0)::integer', 'nunca es menos que el depósito cobrado'],
  ['packages/db/migrations/0582_cita_total_final.sql', 'revoke execute on function cita_deposito(bigint) from public;', '', 'solo la app la puede llamar'],
  ['apps/web/lib/estimados.ts', 'final = Math.max(piso, r.base', 'final = Math.max(0, r.base', 'ponen el mismo piso'],
  ['packages/db/migrations/0582_cita_total_final.sql', "x.status = 'done' and x.status_detail = 'done' and x.details", "x.status = 'done' and x.details", 'la corrección solo toca citas'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
