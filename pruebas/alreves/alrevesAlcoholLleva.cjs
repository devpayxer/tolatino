// Prueba al revés de alcoholLleva (9al-6 · plan alcohol.md §9.2; BQ, CA F2): el alcohol lo lleva solo el repartidor FIJO del negocio con su constancia
// RAMP aprobada y vigente en la fecha de su ciudad (nunca el independiente, ni Drive sin su revisión); la app no escribe la constancia; «Entregado» /
// «Lo recogió» solo con la revisión «ok» de ESE repartidor, reciente, con ubicación y cerca de la dirección (nunca «dejar en la puerta»); la vuelta sin ID
// cierra solo con la revisión que no pasó, su dinero va con llave y el barrido no se traga el error. Cada caso mete el defecto en la última definición
// de lo que cuida (0443, lib/repartidor.ts, lib/repartidor-ofertas.ts, lib/pedidos.ts, lib/alcohol-entrega.ts, lib/barrido.ts) y el guardián tiene que
// fallar con SU mensaje; después se restaura y el guardián vuelve a quedar limpio. De punta a punta: pruebas/e2e/alc9al6.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholLleva) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-entrega.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alcoholLleva';
const MIG = 'packages/db/migrations/0443_alcohol_entrega.sql', RP = 'apps/web/lib/repartidor.ts', OF = 'apps/web/lib/repartidor-ofertas.ts';
const PE = 'apps/web/lib/pedidos.ts', AE = 'apps/web/lib/alcohol-entrega.ts', BA = 'apps/web/lib/barrido.ts';
const integrado = new RegExp(`\\n  ${G}\\(\\) \\{`).test(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-entrega.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez), por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  // Sin RAMP: aceptar la constancia que sigue en revisión.
  [MIG, "       and r.status = 'approved'\n", "       and r.status in ('approved', 'review')\n", 'llevar con la constancia en revisión', 'solo la constancia RAMP aprobada'],
  // Constancia vencida: sin comparar la fecha.
  [MIG, '       and r.expires_on >= fecha_en_ciudad(r.city_id, now())\n', '', 'llevar con la constancia vencida', 'la constancia vence sola'],
  // Independiente con alcohol.
  [MIG, "       and d.status = 'active' and d.kind = 'fixed')\n", "       and d.status = 'active')\n", 'el independiente lleva alcohol', 'solo un repartidor FIJO y activo del negocio'],
  // El negocio escribiendo la constancia (base y servidor).
  [MIG, 'revoke insert, update, delete on driver_alcohol_certs from tolatino_app;', 'revoke delete on driver_alcohol_certs from tolatino_app;', 'la app escribe la constancia', 'la app no escribe driver_alcohol_certs directo'],
  [AE, '`select alcohol_ramp_retirar($1::uuid, $2::bigint) as r`', "`update driver_alcohol_certs set status = 'withdrawn' where id = $2::bigint and user_id = $1::uuid returning true as r`", 'el servidor escribe la constancia', 'el servidor escribe driver_alcohol_certs directo'],
  // La venta a domicilio sin mirar la RAMP.
  [MIG, "                              and repartidor_puede_alcohol(d.user_id, p_business))\n              then 'repartidor' end", "                              )\n              then 'repartidor' end", 'vender sin RAMP', 'alcohol_quien_lleva: la venta a domicilio solo con un repartidor fijo'],
  // Asignar a quien no puede llevarlo.
  [MIG, 'if uid is null or not repartidor_puede_alcohol(uid, new.business_id) then', 'if uid is null then', 'asignar sin RAMP (base)', 'operations_alcohol_repartidor: la base no deja asignar'],
  // Drive sin revisión: sin repartidor del negocio, entregar.
  [MIG, "    if p_driver is null then return 'sin_revision'; end if;\n", '', 'Drive sin revisión', 'sin repartidor del negocio (Drive, Uber) falla cerrada'],
  [MIG, "where d.id = p_driver and d.kind = 'fixed';", 'where d.id = p_driver;', 'entrega el independiente', 'solo el repartidor FIJO del negocio del pedido'],
  // La revisión de otro repartidor (o del equipo) sirve en la puerta.
  [MIG, 'where x.id = alcohol_revision_ok(p_op, uid);', 'where x.id = alcohol_revision_ok(p_op, null);', 'la revisión de otro', 'la revisión «ok» es la de ESE repartidor'],
  // Una revisión vieja sirve.
  [MIG, "make_interval(mins => cfg_int('alcohol_id_vigencia_min')) then return 'vencida'; end if;\n    if c.geo", "make_interval(days => 3650) then return 'vencida'; end if;\n    if c.geo", 'revisión de hace horas', 'la revisión es reciente'],
  // Geo nulo o lejos.
  [MIG, "    if c.geo is null then return 'sin_ubicacion'; end if;\n", '', 'revisión sin ubicación', 'sin la ubicación de la revisión'],
  [MIG, "    if not st_dwithin(c.geo, dest, cfg_int('alcohol_id_radio_m')) then return 'lejos'; end if;\n", '', 'revisión lejos de la dirección', 'la revisión se hizo cerca de la dirección'],
  // «Devuelto» sin la revisión que no pasó.
  [MIG, "if not ((alcohol_revision_ok(new.id, null) is null and exists (select 1 from alcohol_id_checks x where x.operation_id = new.id and x.result <> 'ok'))", 'if not ((true)', 'devolver sin revisión', '«devuelto» solo con una revisión que no pasó'],
  // La vuelta sin ID abre una puerta más ancha en la prueba de entrega (cualquier pedido con alcohol se cierra sin foto ni código).
  [MIG, "  if new.alcohol and new.status_detail is not distinct from 'devuelto' and coalesce(new.stage, '') not in ('delivered', 'picked_up') then\n", '  if new.alcohol then\n', 'saltar la prueba de entrega con alcohol', 'operations_prueba: solo la vuelta sin ID'],
  // Quitar el disparador después de crearlo.
  [MIG, 'alter table operations validate constraint operations_alcohol_en_mano;\n', 'alter table operations validate constraint operations_alcohol_en_mano;\ndrop trigger if exists operations_alcohol_entregado on operations;\n', 'quitar el disparador de la entrega', 'quita o apaga el disparador operations_alcohol_entregado'],
  // Dejar en la puerta (base y lo que ve el repartidor).
  [MIG, "check (not alcohol or coalesce(details->'drop'->>'drop', 'mano') <> 'puerta') not valid;", 'check (true) not valid;', 'dejar en la puerta (base)', 'un pedido con alcohol nunca se deja en la puerta'],
  [RP, '(x.alcohol ? { ...x.det.drop, drop: "mano" } : x.det.drop)', 'x.det.drop', 'dejar en la puerta (repartidor)', 'misEntregas: con alcohol el repartidor ve siempre «en mano»'],
  // Entregar sin revisión (servidor).
  [RP, '    if (o.alcohol) { const m = await (await import("./alcohol-entrega")).motivoEntrega(c, o.id); if (m) return { ok: false, msg: m } as const; }\n', '', 'entregar sin revisión (repartidor)', 'pasoRepartidor: con alcohol, «Entregado» pregunta a la base'],
  [RP, 'if (o.alcohol && (paso === "empezar" || paso === "recogi") && ', 'if (false && o.alcohol && (paso === "empezar" || paso === "recogi") && ', 'salir con la RAMP vencida', 'el alcohol sale de la tienda solo con quien tiene su RAMP vigente hoy'],
  [PE, '      if (m) return { ok: false, msg: m };\n', '', 'lo recogió sin revisión (mostrador)', 'cambiarPaso: «Lo recogió» / «Entregado» con alcohol'],
  [PE, 'if (o.mode === "pickup" && o.stage !== "ready") return', 'if (false) return', 'lo recogió sin estar listo', 'cambiarPaso: «Lo recogió» / «Entregado» con alcohol'],
  // Ofrecer, ver, aceptar y asignar sin RAMP.
  [OF, ' and (not $3::boolean or repartidor_puede_alcohol(user_id, $1))`', '`', 'ofrecer a quien no tiene RAMP', 'ofrecer: un pedido con alcohol solo se ofrece'],
  [OF, '        and (not o.alcohol or repartidor_puede_alcohol($1::uuid, f.business_id))\n', '', 'ver la oferta sin RAMP', 'misOfertas: el repartidor sin RAMP vigente no ve'],
  [OF, 'if (o?.alcohol && !(await', 'if (false && o?.alcohol && !(await', 'aceptar con la RAMP vencida', 'aceptarOferta: al aceptar, la RAMP vigente HOY'],
  [RP, 'if (o.alcohol && !(d.uid && (await', 'if (false && o.alcohol && !(d.uid && (await', 'asignar sin RAMP (servidor)', 'asignarRepartidor: un pedido con alcohol solo a quien'],
  // La vuelta: cerrar sin la revisión, cobrar sin llave, tragarse el error del barrido, sacarlo del barrido central.
  [AE, '    if (!k?.ok) return no(', '    if (false) return no(', 'volver sin la revisión que no pasó', 'devueltoSinId: vuelve a la tienda solo con la revisión que no pasó'],
  [AE, 'idem: `alc-vuelta-${opId}`', 'idem: `alc-vuelta-${opId}-${Date.now()}`', 'devolver sin llave fija', 'la devolución del alcohol va con su llave'],
  [AE, 'dineroDeLaVuelta(p.id, false)', 'dineroDeLaVuelta(p.id)', 'el barrido se traga el error', 'barrerVueltasAlcohol no traga el error'],
  [BA, '        ["alcoholVueltas", async () => (await import("./alcohol-entrega")).barrerVueltasAlcohol()],\n', '', 'sacarlo del barrido central', 'el barrido central termina la vuelta sin ID'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} (entrega propia) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
