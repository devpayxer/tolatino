// Prueba al revés de controlAdminConLector, driveProgramadoASuHora y driveMercadoDevuelto (9dd-10 · LAUNCH, revisión del triángulo 13 dic): el control muerto
// del tope de DoorDash en Márgenes, el pedido programado que va a DoorDash a su hora (y el mercado pesado temprano, a su franja) y el mercado que DoorDash
// devuelve a la tienda (cerrado como devuelto, cobrado lo real antes del cierre del dinero). Dinero: cada defecto de la clase se siembra y su guardián lo
// caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Lo que pasa de verdad, con la base: pruebas/e2e/dlv9dd10.cjs (simulador de DoorDash) y pruebas/e2e/din9sf-cargos.cjs (Márgenes).
// Uso: node pruebas/alreves/alrevesDriveProgramado.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const MA = 'apps/web/app/admin/Margenes.tsx', LM = 'apps/web/lib/margenes.ts', DS = 'apps/web/lib/drive-despacho.ts', ME = 'apps/web/lib/mercado.ts',
  EST = 'apps/web/app/(app)/mercado/[num]/MercadoEstado.tsx', MC = 'apps/web/lib/mi-cuenta.ts', MP = 'apps/web/app/panel/MercadoPanel.tsx',
  RA = 'apps/web/lib/repartidor-auto.ts', MG = 'packages/db/migrations/0437_mercado_devuelto_avisos.sql';
const C = 'controlAdminConLector', P = 'driveProgramadoASuHora', D = 'driveMercadoDevuelto';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, reemplazo, debe caer]
  // 1 · Ningún control del admin sin lector.
  [C, 'vuelve el «Preparado:» en una pantalla del admin', MA, 'E2("LO QUE RIGE AHORA", "WHAT APPLIES NOW")', 'E2("Preparado: se conecta con Drive", "Prepared: connects with Drive")', true],
  [C, 'un control del admin dice «se conecta con …»', MA, 'E2("LO QUE RIGE AHORA", "WHAT APPLIES NOW")', 'E2("Lo que rige (se conecta con Drive)", "What applies (connects with Drive)")', true],
  [C, 'el tope de DoorDash vuelve a lo que se edita en Márgenes', LM, 'pequenoBajo: number; pequenoCargo: number };', 'pequenoBajo: number; pequenoCargo: number; driveTope: number };', true],
  [C, 'la regla nueva pone el tope en 0 en vez de copiar el de la anterior', LM, 'v.pequenoBajo, v.pequenoCargo, a.drive_tope, aTreinta', 'v.pequenoBajo, v.pequenoCargo, 0, aTreinta', true],
  [C, 'control: «Preparado» en un comentario no cuenta', MA, 'E2("LO QUE RIGE AHORA", "WHAT APPLIES NOW")', '/* Preparado: nada */ E2("LO QUE RIGE AHORA", "WHAT APPLIES NOW")', false],
  [C, 'control: otro texto del grupo', MA, 'E2("LO QUE RIGE AHORA", "WHAT APPLIES NOW")', 'E2("LO QUE APLICA HOY", "WHAT APPLIES TODAY")', false],
  // 2 · El programado, a su hora (los tres caminos: barrido, respaldoDrive, y por él la oferta sola y «Está listo»).
  [P, 'el barrido manda lo programado sin esperar su hora', DS, '        and ${A_SU_HORA}\n', '', true],
  [P, 'el barrido vuelve a mirar ready_at para el mercado (el pesado temprano se va horas antes)', DS, '        and ${A_SU_HORA}\n', "        and (o.scheduled_at is null or o.ready_at <= now() + interval '20 minutes')\n", true],
  [P, 'RECOGER usa ready_at también para el mercado (su ready_at es el de «Está listo»)', DS, "(case when o.kind = 'market_order' and o.scheduled_at is not null then o.scheduled_at + make_interval(mins => o.extra_min) else o.ready_at end)", 'o.ready_at', true],
  [P, 'A_SU_HORA a 60 minutos', DS, 'export const A_SU_HORA_MIN = 20;', 'export const A_SU_HORA_MIN = 60;', true],
  [P, 'driveASuHora no mira la hora (siempre sí)', DS, 'where o.id = $1::bigint and ${A_SU_HORA}`, [opId])).rowCount;', 'where o.id = $1::bigint`, [opId])).rowCount;', true],
  [P, 'respaldoDrive manda sin mirar la hora (la oferta sola a 30 min y «Está listo» lo mandan ya)', DS, '  if (!(await driveASuHora(db(), op.id))) return true;\n', '', true],
  [P, 'respaldoDrive mira la hora después de mandar', DS, '  if (!(await driveASuHora(db(), op.id))) return true;\n  const m = await mandarDrive(op.id, razon);', '  const m = await mandarDrive(op.id, razon);\n  if (!(await driveASuHora(db(), op.id))) return true;', true],
  [P, '«Está listo» del mercado manda a DoorDash por fuera de respaldoDrive', ME, '.respaldoDrive(negocio, numero, "nadie_en_linea")', '.mandarDrive(o.id, "nadie_en_linea").then((m) => m.ok)', true],
  [P, 'la oferta sola manda a DoorDash por fuera de respaldoDrive', RA, '.respaldoDrive(biz, numero, razon)', '.mandarDrive(biz, razon).then((m) => m.ok)', true],
  [P, 'la hora de recogida no va a DoorDash', DS, "case when ${RECOGER} > now() + interval '10 minutes' then to_char(${RECOGER} at time zone 'UTC'", "case when false then to_char(o.ready_at at time zone 'UTC'", true],
  [P, 'el mercado manda a DoorDash la hora de «Está listo», no la de su franja', DS, "case when ${RECOGER} > now() + interval '10 minutes' then to_char(${RECOGER} at time zone 'UTC'", "case when o.ready_at > now() + interval '10 minutes' then to_char(o.ready_at at time zone 'UTC'", true],
  [P, 'control: otro aviso cuando no hay repartidor', ME, 'avisar(numero, "merc_listo", {})', 'avisar(numero, "merc_listo", { x: 1 })', false],
  // 3 · El mercado devuelto (y entregado): se cierra y se cobra en cerrarSiFalta, también desde el barrido.
  [D, 'efectos «returned» no cierra (ni el mercado ni el dinero)', DS, '    // El cierre del pedido del mercado y su cobro van DENTRO de cerrarSiFalta (antes de cerrarDrive): un solo camino, también para el barrido.\n    await cerrarSiFalta(entrega);\n', '', true],
  [D, 'cerrarSiFalta no cierra el mercado devuelto (si el proceso cae, queda «en camino» y se suelta sin cobrar)', DS, '    if (d.status === "returned") await M.devueltoPorDoorDash(d.op).catch(() => undefined);\n    else if', '    if', true],
  [D, 'cerrarSiFalta no cierra el mercado entregado', DS, '    else if (await M.entregadoPorDoorDash(d.op).catch(() => false)) await (await import("./avisos")).avisarEntregado(d.op).catch(() => undefined);\n', '', true],
  [D, 'el cierre del mercado después de la salida temprana (con el cierre del dinero hecho o en soporte no se cobra)', DS, '  if (!d || d.cerrada || !d.aceptada || d.soporte) return;\n  // Cancelada DESPUÉS', '  // Cancelada DESPUÉS', true],
  [D, 'el devuelto se marca «Entregado»', ME, "set status = 'done', status_detail = 'devuelto', done_at = now()", "set status = 'done', status_detail = 'devuelto', stage = 'delivered', done_at = now()", true],
  [D, 'el devuelto no cobra lo real', ME, 'avisar(n, "biz_merc_devuelto", {}).catch(() => undefined); }\n  await liquidarMercado(opId).catch(() => undefined);\n', 'avisar(n, "biz_merc_devuelto", {}).catch(() => undefined); }\n', true],
  [D, 'el devuelto no avisa al cliente', ME, 'await avisar(n, "merc_devuelto", {}).catch(() => undefined); ', '', true],
  [D, 'el devuelto no avisa al negocio', ME, ' await avisar(n, "biz_merc_devuelto", {}).catch(() => undefined);', '', true],
  [D, 'se cierra sin que DoorDash diga «returned»', ME, "and d.status = 'returned')`, [opId]);", ")`, [opId]);", true],
  [D, 'se cierra aunque tenga repartidor propio', ME, "status = 'confirmed' and driver_id is null\n                                 and exists (select 1 from drive_deliveries d where d.operation_id = $1::bigint and d.status = 'returned')", "status = 'confirmed'\n                                 and exists (select 1 from drive_deliveries d where d.operation_id = $1::bigint and d.status = 'returned')", true],
  [D, 'la tienda marca «Entregado» un pedido que DoorDash devolvió', ME, "status = 'returned'`, [o.id])).rowCount) return no(", "status = 'returnedx'`, [o.id])).rowCount) return no(", true],
  [D, 'la plantilla del aviso al negocio no está', MG, "('biz_merc_devuelto', 'biz'", "('biz_merc_devueltox', 'biz'", true],
  [D, 'la pantalla del cliente dice «Entregado» al devuelto', EST, 'v.st === "done" && D === "devuelto" ?', 'v.st === "done" && D === "devueltox" ?', true],
  [D, 'la pantalla dice «Se cobraron $0.00» antes de cobrar', EST, 't.cobrado > 0 && !t.pendiente ? E2(`Se cobraron', 'true ? E2(`Se cobraron', true],
  [D, 'Mis pedidos dice «Entregado» al devuelto', MC, "when o.status = 'done' and o.status_detail = 'devuelto' then 'dev' ", '', true],
  [D, 'el panel del mercado dice «Entregado» al devuelto', MP, 'x.detalle === "devuelto" ? E2("DEVUELTO A LA TIENDA"', 'x.detalle === "devueltox" ? E2("DEVUELTO A LA TIENDA"', true],
  [D, 'control: otro texto del rastro', ME, 'DoorDash no pudo entregarlo y lo devolvió a la tienda', 'DoorDash lo devolvió a la tienda', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [g, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { total++; console.log(`  ✗ ${forma}: el texto a cambiar no está una sola vez en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
