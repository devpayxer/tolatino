// Prueba al revés de operacionEnVivoDelEquipo, toqueTrasHidratar, expedienteDeLaDisputaDelTramo y listasDelRepartoConCursor (9w-12i4: «Cancelar» y «Volver a buscar» del Super Admin, el
// expediente de la disputa de un tramo, las listas del reparto con cursor y «VIAJES · N» de Ganancias). Se inyecta cada defecto, el guardián debe fallar con SU
// mensaje; se restaura. Uso: node pruebas/alreves/alreves9w12i4.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const VV = 'apps/web/lib/reparto-admin-vivo.ts', AV = 'apps/web/app/admin/acciones-reparto-vivo.ts', V = 'apps/web/app/admin/Reparto9w.tsx', LA = 'apps/web/lib/admin-reparto-9w.ts';
const LD = 'apps/web/lib/admin-disputas.ts', PD = 'apps/web/app/admin/transacciones/disputas/[id]/page.tsx', DT = 'apps/web/app/admin/DisputasTx.tsx', R3 = 'apps/web/app/admin/Repartidor360.tsx';
const GA = 'apps/web/lib/repartidor-ganancias.ts', CB = 'apps/web/app/repartidor/cuenta-bloques.ts';
const casos = [
  // 1 · Cancelar y volver a buscar: sin dinero propio, con permiso, motivo y auditoría.
  ['operacionEnVivoDelEquipo', VV, '      if (enPie.some((t) => !PASOS_CANCELABLES.has(t.s))) return RECOGIDO;', '      if (false) return RECOGIDO;', 'se cancela un tramo que ya se recogió'],
  // Revisión de Opus (9w-12i4): con el repartidor en camino, el candado, lo capturado de otro tramo y volver a buscar un Mandao.
  ['operacionEnVivoDelEquipo', VV, '      if (enPie.some((t) => PASOS_EN_CAMINO.has(t.s))) return EN_CAMINO;', '      if (false) return EN_CAMINO;', 'bajo el candado, el equipo cancela gratis con el repartidor que acaba de aceptar'],
  ['operacionEnVivoDelEquipo', 'apps/web/lib/reparto-comun.ts', '"offered", "no_driver"]);', '"offered", "accepted", "at_pickup", "no_driver"]);', 'el equipo cancela gratis con el repartidor en camino'],
  ['operacionEnVivoDelEquipo', VV, 'where l.operation_id = $1::bigint order by l.id for update`', 'where l.operation_id = $1::bigint order by l.id`', 'cancelar mira los tramos sin candado (un repartidor acepta en medio)'],
  ['operacionEnVivoDelEquipo', VV, 'for (const id of r.ids) {', 'for (const id of [...r.ids, ...e.tramos.map((t) => t.id)]) {', 'se suelta lo retenido de un tramo que esta acción no canceló'],
  ['operacionEnVivoDelEquipo', VV, 'count(*) filter (where c.leg_id = any($1::bigint[]))::int as n', 'count(*)::int as n', 'lo capturado de la ida entregada se manda a devolver'],
  ['operacionEnVivoDelEquipo', VV, '  if (l.conCobros) return CON_TARJETA;', '  if (false) return CON_TARJETA;', 'se vuelve a buscar un Mandao, cuyo dinero se suelta solo'],
  ['operacionEnVivoDelEquipo', VV, 'from delivery_legs l where l.id = $1::bigint for update`', 'from delivery_legs l where l.id = $1::bigint`', 'volver a buscar mira el tramo sin candado'],
  ['operacionEnVivoDelEquipo', VV, '  if (l.estado !== "no_driver") return no(', '  if (false) return no(', 'se vuelve a buscar un viaje que sí tiene repartidor'],
  ['operacionEnVivoDelEquipo', VV, '  const k = (await db()', '  await (await import("./repartidor-dinero")).devolverTramo(s, "1", 1, m, "k");\n  const k = (await db()', 'cancelar devuelve dinero por su cuenta'],
  ['operacionEnVivoDelEquipo', VV, "'cancelled', $2::uuid, 'admin', null, $3)).status`, [t.id, s.id, m])", "'cancelled', null, 'system', null, $3)).status`, [t.id, m])", 'cancelar con el papel del sistema, sin quién'],
  ['operacionEnVivoDelEquipo', VV, '...conLlave, cancelados: enPie.length }, reason: m });', '...conLlave, cancelados: enPie.length }, reason: null });', 'la auditoría de cancelar sin el motivo'],
  ['operacionEnVivoDelEquipo', VV, '  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela envíos."', '  if (false) return no("Tu rol no cancela envíos."', 'cancelar sin pedir «Transacciones › aprobar»'],
  ['operacionEnVivoDelEquipo', VV, 'const TERMINADO = new Set', "const _cobra = \"select 1 from leg_charges where kind = 'cancel'\";\nconst TERMINADO = new Set", 'el equipo cobra la cancelación con repartidor en camino'],
  ['operacionEnVivoDelEquipo', AV, 'cancelarEnvioEquipo(s, String(numero ?? ""), String(motivo ?? ""), llave)', 'cancelarEnvioEquipo(s, String(numero ?? ""), "Cancelado", llave)', 'la acción manda un motivo fijo'],
  ['operacionEnVivoDelEquipo', AV, 'if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no vuelve a buscar repartidor."', 'if (!s) return no(E2("Tu rol no vuelve a buscar repartidor."', '«Volver a buscar» sin «Transacciones › aprobar»'],
  ['operacionEnVivoDelEquipo', V, 'hacer: (m, x) => envioCancelar(e.numero, m,', 'hacer: (m, x) => envioCancelar(e.numero, "Cancelado",', 'la pantalla cancela sin el motivo que escribió la persona'],
  ['operacionEnVivoDelEquipo', V, 'icon: "search", onClick: () => rebuscar(t)', 'icon: "search", onClick: () => tramoRebuscar(t.id, "x")', 'la pantalla vuelve a buscar sin confirmación ni motivo'],
  // Revisión de Opus · El primer toque de cada pantalla espera a que esté hidratada (la inestable de adm9w12h3).
  // inest2 (9 dic, CI 48248898324): compa7f «Todo bien» y el envío de un mensaje caían en el HTML del servidor.
  ['toqueTrasHidratar', 'pruebas/e2e/compa7f.cjs', "await (await hidratado(pa.getByRole('button', { name: 'Todo bien' }))).click();", "await pa.getByRole('button', { name: 'Todo bien' }).click();", 'compa7f: «Todo bien» se toca antes de que React conecte la página'],
  ['toqueTrasHidratar', 'pruebas/e2e/compa7f.cjs', "await hidratado(caja(pmD)); await caja(pmD).fill(Q); await (await hidratado(pmD.getByRole('button', { name: 'Enviar' }))).click();", "await caja(pmD).fill(Q); await pmD.getByRole('button', { name: 'Enviar' }).click();", 'compa7f: se escribe y se envía antes de hidratar'],
  ['toqueTrasHidratar', 'pruebas/e2e/adm9w12h3.cjs', "await (await hidratado(pg.getByRole('button', { name: 'Minutos de búsqueda +' }))).click();", "await pg.getByRole('button', { name: 'Minutos de búsqueda +' }).click();", 'Tarifas: el «+» se toca antes de que React conecte la página'],
  ['toqueTrasHidratar', 'pruebas/e2e/adm9w12i4.cjs', "await (await hidratado(pg.getByRole('button', { name: 'Cancelar el envío' }).first())).click();", "await pg.getByRole('button', { name: 'Cancelar el envío' }).first().click();", 'el detalle del envío: «Cancelar» se toca antes de hidratar'],
  ['toqueTrasHidratar', 'pruebas/e2e/rec1j.cjs', "await hidratado(v.locator('text=SIN RECLAMAR').first()); ", "", 'rec1j: desplazar a «SIN RECLAMAR» antes de que React conecte la página (main rojo, CI 50772768633)'],
  // 2 · El expediente de la disputa de un tramo.
  ['expedienteDeLaDisputaDelTramo', LD, '  if (!s.puede("tx", "ver") || !/^[0-9]{1,18}$/.test(String(disputa ?? ""))) return null;', '  if (!/^[0-9]{1,18}$/.test(String(disputa ?? ""))) return null;', 'el expediente sin «Transacciones › ver»'],
  ['expedienteDeLaDisputaDelTramo', LD, 'where d.id = $1::bigint and (cardinality($2::text[]) = 0 or d.city_id = any($2::text[]))', 'where d.id = $1::bigint', 'el expediente de otra ciudad'],
  ['expedienteDeLaDisputaDelTramo', LD, 'c.kind as clase, c.amount_cents as "cobroMonto"', 'c.kind as clase, o.phone as telefono, c.amount_cents as "cobroMonto"', 'el expediente trae un teléfono'],
  ['expedienteDeLaDisputaDelTramo', LD, 'join leg_charges c on c.id = d.leg_charge_id', 'join leg_charges c on c.id = d.id', 'el expediente no parte del cobro del tramo'],
  ['expedienteDeLaDisputaDelTramo', LD, 'order by e.id limit 40', 'order by e.id', 'los pasos del expediente sin tope'],
  ['expedienteDeLaDisputaDelTramo', V, 'window.open(`/api/entrega/foto/${x.foto}`, "_blank", "noopener")', 'window.open(`/medios/${x.foto}`, "_blank", "noopener")', 'la foto se abre por /medios, sin auditoría'],
  ['expedienteDeLaDisputaDelTramo', V, 'items: x.pruebas.length ? x.pruebas.map((p) => filaPrueba(E2, cuando, PR, p, x.puedeFotos))', 'items: x.pruebas.length ? x.pruebas.map((p) => ({ key: p.id, t: p.tipo }))', 'el expediente no enseña las fotos por la ruta privada'],
  ['expedienteDeLaDisputaDelTramo', PD, 'requerir("tx", "ver")', 'requerir("plan", "ver")', 'la página del expediente con otro permiso'],
  ['expedienteDeLaDisputaDelTramo', DT, 'router.push(`/admin/transacciones/disputas/${x.id}`)', 'router.push("/admin/transacciones/disputas")', 'la disputa de un tramo no lleva a su expediente'],
  // 3 · Listas con cursor y el total de viajes.
  ['listasDelRepartoConCursor', LA, 'and ($2::text is null or p.week < $2::text)', 'and ($2::text is null or p.week <= $2::text)', 'las corridas repiten la última semana de la página anterior'],
  ['listasDelRepartoConCursor', LA, 'group by p.week order by p.week desc limit 9`', 'group by p.week order by p.week desc limit 8`', 'las corridas sin su fila de más: nunca saben si hay otra página'],
  ['listasDelRepartoConCursor', LA, 'and ($3::bigint is null or t.id < $3::bigint)', 'and ($3::bigint is null or t.id <= $3::bigint)', 'los términos repiten el último de la página anterior'],
  ['listasDelRepartoConCursor', LA, 'group by 1 order by 1 desc limit 15', 'group by 1 order by 1 desc limit 14', 'los cobros por día sin su fila de más'],
  ['listasDelRepartoConCursor', V, 'E2("Ver más semanas", "See more weeks")', 'E2("Ver más", "See more")', 'las corridas sin su «Ver más semanas»'],
  ['listasDelRepartoConCursor', R3, 'E2("Ver más términos", "See more terms")', 'E2("Ver más", "See more")', 'los términos sin su «Ver más términos»'],
  ['listasDelRepartoConCursor', GA, '    viajesContados(userId),\n', '    Promise.resolve(0),\n', 'Ganancias no cuenta los viajes aparte'],
  ['listasDelRepartoConCursor', CB, '${g.viajesTotal}', '${g.viajes.length}', '«VIAJES · N» cuenta solo los que se muestran'],
  ['listasDelRepartoConCursor', GA, "where d.user_id = $1::uuid and l.status in ('delivered', 'returned') and coalesce(l.returned_at, l.delivered_at) >= now() - interval '90 days'`, [userId])).rows[0]?.n", "where d.user_id = $1::uuid and l.status in ('delivered', 'returned') and coalesce(l.returned_at, l.delivered_at) >= now() - interval '30 days'`, [userId])).rows[0]?.n", 'el total de viajes mide otra ventana que la lista'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
