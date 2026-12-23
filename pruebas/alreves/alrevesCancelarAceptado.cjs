// Prueba al revés de cancelarAceptadoUnaVez (BX · fundador, 12 dic): «el negocio cancela un pedido YA aceptado» devuelve completo, UNA sola vez y solo con
// permiso. Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios. De punta a punta: pcx9bx.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cancelarAceptadoUnaVez';
const AP = 'apps/web/app/panel/acciones-pedidos.ts', PC = 'apps/web/lib/pedido-cancelar.ts', MIG = 'packages/db/migrations/0433_pedido_cancelado_por_negocio.sql';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // Permisos: sin «Cobros» también podría; el actor del cliente; DoorDash sin ser el dueño.
  [AP, '  if (!dueno && !a.partes.includes("pay")) return no(', '  if (false && !a.partes.includes("pay")) return no(', 'exige el dueño, «todo el panel» o «Cobros» ANTES de cancelar'],
  [AP, 'userId: a.yo.id, motivo, texto, puedeDrive: dueno })', 'userId: String(numero), motivo, texto, puedeDrive: dueno })', 'el negocio y el actor son los de la sesión'],
  [AP, 'userId: a.yo.id, motivo, texto, puedeDrive: dueno })', 'userId: a.yo.id, motivo, texto, puedeDrive: true })', 'DoorDash vivo solo con el dueño (puedeDrive: dueno)'],
  // Una vez: sin el turno, sin la fila antes de cancelar, sin mirar si entró, sin el for update.
  [PC, '  if (!k.tomado) return { ok: false, msg: CANCELANDO };\n', '', 'corre en el turno del pedido'],
  ['apps/web/lib/drive-staff.ts', '  return unaCancelacion(opId, fn);\n', '  return fn().then((r) => ({ tomado: true as const, r }));\n', 'corre en el turno del pedido'],
  [PC, '      if (!ins.rowCount) return CANCELANDO;\n', '', 'la fila única ANTES de cancelar (si no entró, nada)'],
  [PC, 'where o.id = $1::bigint for update of o`', 'where o.id = $1::bigint`', 'pedido bloqueado y estado mirado otra vez'],
  [PC, 'on conflict (operation_id) do nothing`', 'on conflict do nothing`', 'la fila única ANTES de cancelar'],
  [PC, "    if (!x.puedeDrive) return no(", "    if (false) return no(", 'con DoorDash vivo, solo con puedeDrive'],
  // Dinero: dos devoluciones (BW), llave que cambia, otro camino.
  [PC, '  if (cierre) return devDelCierre(o, cierre.ent, actorId, motivo); // el cierre de DoorDash ya devolvió (BW): nunca dos devoluciones\n', '', 'si el cierre de DoorDash ya devolvió, no se devuelve otra vez'],
  [PC, 'idem: `pcx-${o.id}`, por: "business" }', 'idem: `pcx-${o.id}-${Date.now()}`, por: "business" }', 'llave fija «pcx-<pedido>»'],
  [PC, 'async function avisar(o: Op', 'async function otra(o: Op) { const C = await import("./cobros"); await C.devolverOperacion(null as never); }\nasync function avisar(o: Op', 'una sola devolución'],
  // Revisión de Fable: la anotación dentro de la transacción (A1), y nunca «hecha» sin fila con el cierre (A3).
  [PC, '        const an = await anotarDevolucionPago(c, { paymentId: pg.pid, centavos: pg.falta, por: "business", actorId: x.userId, motivo: nota, idem: `pcx-${o.id}`, nadieMira: true });\n', '        const an = { ok: true as const };\n', 'se anota DENTRO de la transacción que cancela'],
  [PC, '  if (pend) await ejecutarDevolucionPago(pend.id, { nadieMira: true });\n', '', 'se manda con su misma llave'],
  [PC, '  if (!d && debe > 0) { await cerrarCierreNegocio({ entrega, userId: actorId, motivo }); d = await devDeLaLlave(p.id, llave); }\n', '', 'nunca «hecha» sin la fila de su llave'],
  [PC, '    return d;\n  }\n  if (debe <= 0)', '    return d;\n  }\n  return { e: "hecha", monto: 0 };\n  if (debe <= 0)', 'nunca «hecha» sin la fila de su llave'],
  // Re-revisión de Fable: la devolución del cierre que Stripe rechazó alerta (R1); la anotación que no entró alerta (R2); el cierre no se crea (R4).
  [PC, '    if (d.e === "fallida") await atascada(llave,', '    if (d.e === "nunca") await atascada(llave,', 'si la devolución del cierre de DoorDash quedó «fallida», la alerta refund_stuck'],
  [PC, '        if (!an.ok) sinAnotar = { pid: pg.pid, falta: pg.falta, msg: an.msg };\n', '', 'si anotarDevolucionPago dice que no (otra devolución en camino), se alerta refund_stuck'],
  [PC, '    if (sa) await atascada(`pcx-${o.id}`', '    if (sa) await atascada(`pcx-${o.id}-${Date.now()}`', 'si anotarDevolucionPago dice que no (otra devolución en camino), se alerta refund_stuck'],
  ['apps/web/lib/drive-staff.ts', '  if (!hay) return false;\n', '', 'mira que el cierre (con el pedido cancelado) exista antes de llamar a cerrarDrive'],
  // Quién escribe y quién llama.
  ['apps/web/lib/pedido-cancelar-atajo.ts', null, 'import "server-only";\nimport { db } from "./db";\nexport const x = () => db().query(`insert into order_business_cancellations (operation_id) values (1)`);\n', 'solo lib/pedido-cancelar.ts escribe order_business_cancellations'],
  ['apps/web/app/admin/acciones-cx-atajo.ts', null, '"use server";\nexport async function y() { return (await import("@/lib/pedido-cancelar")).cancelarAceptadoNegocio(null as never); }\n', 'cancelarAceptadoNegocio solo se llama desde la acción del panel'],
  // La base.
  [MIG, 'operation_id  bigint not null unique references operations (id)', 'operation_id  bigint not null references operations (id)', 'operation_id es único'],
  [MIG, 'create trigger order_business_cancellations_no_cambia before update or delete', 'create trigger order_business_cancellations_no_cambia before delete', 'solo de inserción'],
  ['packages/db/migrations/9998_alreves_cx.sql', null, '-- al revés\nbegin;\ndrop trigger if exists order_business_cancellations_no_cambia on order_business_cancellations;\ncommit;\n', 'una migración afloja order_business_cancellations'],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: ${f} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(G); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(f));
    caso(!!l, `${G} al revés (un archivo nuevo: ${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
