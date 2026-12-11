// Prueba al revés de drivePanelNegocio (9dd-6, revisión · BP y plan doordash-drive.md §1.3 y §4.7): lo sensible de DoorDash en el panel del negocio.
// «Cancelar DoorDash» cancela SOLO la entrega (el pedido sigue con el equipo), una vez (turno del pedido y la entrega viva), del pedido de ESE negocio, con
// permiso de dueño y auditoría; el cierre con el pedido vivo no devuelve nada al cliente; y las leyes de comida las exige el servidor (Entrega y el alta).
// Cada caso mete el defecto (los primeros, tal como se hallaron en eecc05ae) y el guardián tiene que fallar con SU mensaje; después se restaura y los
// guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ;
const G = 'drivePanelNegocio';
const ST = 'apps/web/lib/drive-staff.ts', AC = 'apps/web/app/panel/acciones-drive.ts', K = 'apps/web/lib/drive-dinero-calculo.ts',
  PL = 'apps/web/app/(app)/publica/logica.ts', PA = 'apps/web/app/(app)/publica/acciones.ts', PN = 'apps/web/lib/drive-panel.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // Los defectos tal como llegaron en eecc05ae: «Cancelar DoorDash» cancelaba también el PEDIDO (y, antes del «aceptar» de DoorDash, sin devolución: el
  // despacho no cierra una entrega que no se aceptó) y avisaba al cliente; la aceptación de las leyes se miraba fuera de la transacción de la regla.
  [ST, 'cancelaPedido: false, motivo: x.motivo });\n  });', 'cancelaPedido: true, motivo: x.motivo });\n  });', 'cancelaPedido: false'],
  [ST, "    if (r.ok) await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'drive_cancelada_negocio'",
    "    if (r.ok) await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business', updated_at = now() where id = $1::bigint and status = 'confirmed'`, [o.id]);\n    if (r.ok) await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'drive_cancelada_negocio'",
    'el pedido NO se cancela'],
  [AC, '  if (!r.ok) return { ok: false, mensaje: r.msg };\n  return { ok: true };\n}', '  if (!r.ok) return { ok: false, mensaje: r.msg };\n  await avisarPedido(String(numero), "ord_no");\n  return { ok: true };\n}', 'no avisa al cliente'],
  [AC, 'await faltaLeyes(a.negocio.id, c)', 'await faltaLeyes(a.negocio.id)', 'lo exige el servidor dentro de la transacción'],
  // Cancelar dos veces, a la vez, el pedido de otro, sin auditoría, sin permiso de dueño.
  [ST, "    if (!(await db().query(`select 1 from drive_deliveries where operation_id = $1::bigint and status not in ('delivered', 'returned', 'cancelled', 'quote_rejected')`, [o.id])).rowCount)\n      return { ok: false as const, msg: SIN_VIVA, soporte: false };\n", '', 'no se cancela dos veces'],
  [ST, 'const k = await unaCancelacion(o.id, async () => {', 'const k = await sinCandado(o.id, async () => {', 'con el turno del pedido'],
  [ST, 'const k = await unaCancelacion(x.opId, async () => await cancelarEntregaDrive(', 'const k = await sinCandado(x.opId, async () => await cancelarEntregaDrive(', 'el mismo turno del pedido'],
  [ST, " and (not (details ? 'drive_cx') or (details->'drive_cx'->>'hasta')::timestamptz < now())`, [opId, marca]);", "`, [opId, marca]);", 'respeta uno vigente'],
  [ST, "where id = $1::bigint and details->'drive_cx'->>'m' = $2`, [opId, marca])", "where id = $1::bigint`, [opId, marca])", 'lo suelta solo quien lo tomó'],
  [ST, 'from operations where business_id = $1 and number = $2 and kind in', 'from operations where $1::text is not null and number = $2 and kind in', 'nunca cancela el pedido de otro'],
  [ST, "'drive.cancelar_negocio', 'operation'", "'drive.cancelar', 'operation'", 'auditoría (drive.cancelar_negocio)'],
  [AC, '  if (!(a.kind === "owner" || a.partes.includes("all"))) return no(', '  if (false) return no(', 'ser el dueño'],
  [AC, '  const a = await entrar(id, "ord");\n  if (!a) return SIN_ACCESO;\n  if (!(a.kind', '  const a = await entrar(id, "dlv");\n  if (!a) return SIN_ACCESO;\n  if (!(a.kind', 'ser el dueño'],
  // El dinero: con el pedido vivo, el cliente no recibe devolución.
  [K, '    if (!d.cancelaPedido) { if (cierre === "cancela_negocio") recobrar(queda, d.restante); else if (queda) { plan.absorbe = queda; plan.libro.push({ kind: "absorbed", centavos: queda }); } return plan; }\n', '', 'no devuelve nada al cliente'],
  // Las leyes de comida.
  [AC, '      if (falta && leyes !== true) throw Object.assign(new Error("drive: falta aceptar las leyes de comida"), { hint: "drive_leyes" });\n', '', 'tiene que aceptar las leyes de comida'],
  [AC, '      if (falta) await auditar(c, a, "negocio.leyes_comida", null,', '      if (falta && false) await auditar(c, a, "negocio.leyes_comida", null,', 'la aceptación queda en la auditoría'],
  [PN, "and not exists (select 1 from audit_entries a where a.action = 'negocio.leyes_comida'", "and not exists (select 1 from audit_entries a where a.action = 'negocio.leyes_comida_x'", 'faltaLeyes'],
  [PL, '  if (cocinaCasa(d) && d.leyes !== true) return false;\n', '', 'locOk'],
  [PA, '    if (cocinaCasa(d)) await c.query(`insert into audit_entries', '    await c.query(`insert into audit_entries', 'solo anota'],
];
const correr = () => {
  try { if (process.env.ALREVES_SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
if (!process.env.ALREVES_SOLO_TEXTOS) LOTE.preparar([G], R);
try {
  for (const [f, a, b, msg] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
    const l = lineas.find((x) => x.includes(msg));
    caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
  }
} finally { LOTE.cerrar(); }
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
