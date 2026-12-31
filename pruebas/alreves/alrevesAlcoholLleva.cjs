// Prueba al revés de alcoholLleva (9al-6 · plan alcohol.md §9.2; BQ, CA F2): el alcohol lo lleva solo el repartidor FIJO del negocio con su constancia
// RAMP aprobada y vigente en la fecha de su ciudad (nunca el independiente, ni Drive sin su revisión); la app no escribe la constancia; «Entregado» /
// «Lo recogió» solo con la revisión «ok» de ESE repartidor, reciente, con ubicación y cerca de la dirección (nunca «dejar en la puerta»); la vuelta sin ID
// cierra solo con la revisión que no pasó (pedido activo, con alcohol, sin tocar el estado de las líneas), la confirma solo el equipo del negocio con
// pedidos tras el aviso de su repartidor, su dinero va con llave (de lo cobrado, nunca conservar, nunca en efectivo) y el barrido no se traga el error
// (a los 7 días, su alerta). La constancia: solo el equipo de la ciudad, nadie la suya, rechazada no se aprueba, RLS cerrada, nada a public. Cada caso mete el defecto en la última definición
// de lo que cuida (0443, 0451, lib/repartidor.ts, lib/repartidor-ofertas.ts, lib/pedidos.ts, lib/alcohol-entrega.ts, lib/barrido.ts) y el guardián tiene que
// fallar con SU mensaje; después se restaura y el guardián vuelve a quedar limpio. De punta a punta: pruebas/e2e/alc9al6.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholLleva) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-entrega.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alcoholLleva';
const MIG = 'packages/db/migrations/0443_alcohol_entrega.sql', IDX = 'packages/db/migrations/0446_alcohol_devueltos_idx.sql', RP = 'apps/web/lib/repartidor.ts', OF = 'apps/web/lib/repartidor-ofertas.ts';
// 14 dic · driver_alcohol_certs_antes se redefinió en 0451 (purga S-08): sus casos apuntan a la última definición.
const M451 = 'packages/db/migrations/0451_ramp_retencion_y_tope.sql', M469 = 'packages/db/migrations/0469_acceso_verificado.sql';
const PE = 'apps/web/lib/pedidos.ts', AE = 'apps/web/lib/alcohol-entrega.ts', BA = 'apps/web/lib/barrido.ts';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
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
  [MIG, 'if not (exists (select 1 from alcohol_vuelta_de(new.id, null))', 'if not (true', 'devolver sin revisión', '«devuelto» solo con una revisión que no pasó'],
  [MIG, "d.operation_id = new.id and d.status = 'returned')) then", 'd.operation_id = new.id)) then', '«devuelto» con cualquier entrega de Drive (sin returned)', '«devuelto» solo con una revisión que no pasó'],
  [MIG, "    if old.status <> 'confirmed' or new.status <> 'done' or ", "    if new.status <> 'done' or ", 'cerrar como devuelto un pedido que no está activo (base)', 'solo un pedido ACTIVO se cierra como devuelto'],
  [MIG, "  if old.status = 'done' and old.status_detail is not distinct from 'devuelto' then\n", "  if false then\n", 'reabrir o entregar un devuelto', '«devuelto» es final'],
  [MIG, "  elsif new.status = 'done' and old.status is distinct from 'done' then\n    m := alcohol_entrega_motivo(new.id, new.mode, new.driver_id, new.details);", "  elsif new.status = 'done' and old.status is distinct from 'done' then\n    m := null;", 'done sin etapa salta la revisión', 'cerrar (done) sin etapa también pasa por la revisión'],
  [MIG, 'before update of status, stage, status_detail on operations', 'before update of status, stage on operations', 'el disparador no mira status_detail', 'falta el disparador operations_alcohol_entregado'],
  [MIG, "     and alcohol_revision_ok(p_op, null) is null\n", '', 'la vuelta sin mirar el «ok» posterior', 'alcohol_vuelta_de: el «no» cuenta solo si no hay un «ok» después'],
  [IDX, "create index concurrently if not exists operations_alcohol_devueltos on operations (done_at) where alcohol and status = 'done' and status_detail = 'devuelto';", "create index concurrently if not exists operations_alcohol_devueltos on operations (done_at);", 'sin el índice parcial del barrido', 'falta el índice parcial del barrido'],
  // La constancia: otra ciudad, la suya, el que no es del negocio, rechazada → aprobada, RLS abierta, public, sin quién, revocar.
  [MIG, "(cardinality(s.cities) = 0 or r.city_id = any(s.cities))) then\n    raise exception 'alcohol_ramp: la revisa", "true) then\n    raise exception 'alcohol_ramp: la revisa", 'el equipo de otra ciudad la aprueba', 'la revisa el equipo activo de la ciudad del negocio'],
  [MIG, "  if r.user_id = p_staff then raise exception 'alcohol_ramp: nadie aprueba su propia constancia' using errcode = '42501'; end if;\n", '', 'el del equipo aprueba la suya', 'nadie aprueba su propia constancia'],
  [MIG, "if es_su_negocio(p_staff, array[r.business_id]) or r.user_id = p_staff then", 'if es_su_negocio(p_staff, array[r.business_id]) then', 'el del equipo revoca la suya', 'alcohol_ramp_revocar: el equipo de la ciudad'],
  [MIG, "          or exists (select 1 from business_members m where m.business_id = d.business_id and m.user_id = p_by and m.status = 'active')) then", "          or true) then", 'quien no es del negocio la sube', 'alcohol_ramp_subir: la sube la persona'],
  [M451, "(old.status = 'review' and new.status in ('approved', 'rejected', 'withdrawn'))", "(old.status in ('review', 'rejected') and new.status in ('approved', 'rejected', 'withdrawn'))", 'rechazada → aprobada', 'solo review → approved | rejected | withdrawn'],
  [M451, "  if new.status = 'withdrawn' and new.ended_by is null then\n", "  if false then\n", 'retirarla sin decir quién', 'la constancia retirada dice quién la retiró'],
  // La política vigente (0469; 0443 fue la primera).
  [M469, ' to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));\ndrop policy if exists acceso on alcohol_id_checks;', ' to tolatino_app using (true) with check (true);\ndrop policy if exists acceso on alcohol_id_checks;', 'RLS abierta (using (true))', 'RLS forzada con la política «persona»'],
  [MIG, 'alcohol_entrega_motivo(bigint, text, bigint, jsonb), alcohol_vuelta_de(bigint, uuid) to tolatino_app;', 'alcohol_entrega_motivo(bigint, text, bigint, jsonb), alcohol_vuelta_de(bigint, uuid) to public;', 'grant … to public', '0443 no da nada a public'],
  [MIG, "  ('alcohol_id_radio_m', 50, 1000, 200,", "  ('alcohol_id_radio_m', 50, 50000, 20000,", 'radio de fábrica absurdo', 'config_keys alcohol_id_radio_m'],
  // Asignar: reasignar sin comprobar, o ponerle alcohol después; quien_lleva_op sin la RAMP del asignado.
  [MIG, "(tg_op = 'INSERT' or new.driver_id is distinct from old.driver_id or new.alcohol is distinct from old.alcohol)", "(tg_op = 'INSERT')", 'reasignar sin comprobar la RAMP', 'se revisa al asignar, al REASIGNAR'],
  [MIG, "  return case when uid is not null and repartidor_puede_alcohol(uid, p_business) then 'repartidor' end;", "  return case when uid is not null then 'repartidor' end;", 'alcohol_quien_lleva_op sin la RAMP del asignado', 'alcohol_quien_lleva_op: con repartidor asignado'],
  // La vuelta sin ID abre una puerta más ancha en la prueba de entrega (cualquier pedido con alcohol se cierra sin foto ni código).
  [require('../lib/ultima-fn.cjs').archivoUltimaFn('operations_prueba'), "  if new.alcohol and new.status_detail is not distinct from 'devuelto' and coalesce(new.stage, '') not in ('delivered', 'picked_up') then\n", '  if new.alcohol then\n', 'saltar la prueba de entrega con alcohol', 'operations_prueba: solo la vuelta sin ID'],
  // Quitar el disparador después de crearlo.
  [MIG, 'alter table operations validate constraint operations_alcohol_en_mano;\n', 'alter table operations validate constraint operations_alcohol_en_mano;\ndrop trigger if exists operations_alcohol_entregado on operations;\n', 'quitar el disparador de la entrega', 'quita o apaga el disparador operations_alcohol_entregado'],
  // Dejar en la puerta (base y lo que ve el repartidor).
  [MIG, "check (not alcohol or coalesce(details->'drop'->>'drop', 'mano') <> 'puerta') not valid;", 'check (true) not valid;', 'dejar en la puerta (base)', 'un pedido con alcohol nunca se deja en la puerta'],
  [RP, '(x.alcohol ? { ...x.det.drop, drop: "mano" } : x.det.drop)', 'x.det.drop', 'dejar en la puerta (repartidor)', 'misEntregas: con alcohol el repartidor ve siempre «en mano»'],
  // Entregar sin revisión (servidor).
  [RP, '    if (o.alcohol) { const m = await (await import("./alcohol-entrega")).motivoEntrega(c, o.id); if (m) return { ok: false, msg: m } as const; }\n', '', 'entregar sin revisión (repartidor)', 'pasoRepartidor: con alcohol, «Entregado» pregunta a la base'],
  [RP, 'if (o.alcohol && (paso === "empezar" || paso === "recogi") && ', 'if (false && o.alcohol && (paso === "empezar" || paso === "recogi") && ', 'salir con la RAMP vencida', 'el alcohol sale de la tienda solo con quien tiene su RAMP vigente hoy'],
  [PE, '.motivoEntrega(c, o.id);\n      if (m) return { ok: false, msg: m };\n', '.motivoEntrega(c, o.id);\n', 'lo recogió sin revisión (mostrador)', 'cambiarPaso: «Lo recogió» / «Entregado» con alcohol'],
  [PE, 'if (o.mode === "pickup" && o.stage !== "ready") return', 'if (false) return', 'lo recogió sin estar listo', 'cambiarPaso: «Lo recogió» / «Entregado» con alcohol'],
  // Ofrecer, ver, aceptar y asignar sin RAMP.
  [OF, ' and (not $3::boolean or repartidor_puede_alcohol(user_id, $1))`', '`', 'ofrecer a quien no tiene RAMP', 'ofrecer: un pedido con alcohol solo se ofrece'],
  [OF, '        and (not o.alcohol or repartidor_puede_alcohol($1::uuid, f.business_id))\n', '', 'ver la oferta sin RAMP', 'misOfertas: el repartidor sin RAMP vigente no ve'],
  [OF, 'if (o?.alcohol && !(await', 'if (false && o?.alcohol && !(await', 'aceptar con la RAMP vencida', 'aceptarOferta: al aceptar, la RAMP vigente HOY'],
  [RP, 'if (o.alcohol && !(d.uid && (await', 'if (false && o.alcohol && !(d.uid && (await', 'asignar sin RAMP (servidor)', 'asignarRepartidor: un pedido con alcohol solo a quien'],
  // La vuelta: cerrar sin la revisión, cobrar sin llave, tragarse el error del barrido, sacarlo del barrido central.
  [AE, '    if (!k?.ok) return no(', '    if (false) return no(', 'volver sin la revisión que no pasó', 'devueltoSinId: vuelve a la tienda solo con la revisión que no pasó'],
  [AE, '    if (o.status !== "confirmed") return no(', '    if (false) return no(', 'cerrar un pedido que no está activo (servidor)', 'devueltoSinId: solo un pedido activo'],
  [AE, 'update operation_lines l set returned_at = now()\n', "update operation_lines l set returned_at = now(), status = 'removed'\n", 'cambiar el estado de la línea (choca con 0442)', 'nunca cambia el estado de una línea'],
  [AE, ' and coalesce(x.alcohol_class, i.alcohol_class) is not null`, [o.id]);', '`, [o.id]);', 'devolver líneas que no son alcohol', 'solo marca returned_at en las líneas de ALCOHOL'],
  [AE, '    if (!L.rowCount) return no(', '    if (false) return no(', 'cerrar sin líneas de alcohol', 'sin líneas de alcohol que devolver'],
  [AE, "where o.number = $2 and d.user_id = $1::uuid and d.status = 'active'", "where o.number = $2 and d.status = 'active'", 'cualquier repartidor declara la vuelta de otro', 'volverConAlcohol: solo SU repartidor'],
  [AE, 'from operations o where o.business_id = $1 and o.number = $2 and o.alcohol', 'from operations o where o.number = $2 and o.alcohol', '«Volvió» de otro negocio', 'volvioALaTienda: la confirma solo el equipo de ESE negocio'],
  [AE, "equipo_hoy_puede(o.business_id, $3::uuid, array['ord']) as puede,\n", "true as puede,\n", '«Volvió» sin «Hoy y pedidos»', 'volvioALaTienda: la confirma solo el equipo de ESE negocio'],
  [AE, '  if (!o.puede || o.cli === actorId) return no(', '  if (o.cli === actorId && false) return no(', 'el cliente confirma la vuelta', 'volvioALaTienda: la confirma solo el equipo de ESE negocio'],
  [AE, '  if (o.mode === "delivery" && o.drv && !o.vuelta && !o.vieja) return no(', '  if (false) return no(', 'el negocio cierra sin el aviso del repartidor', 'a domicilio, después del aviso de SU repartidor'],
  [AE, "v.checked_at < now() - make_interval(mins => cfg_int('alcohol_vuelta_espera_min'))", 'true', 'cerrar sin aviso sin esperar (atajo)', 'a domicilio, después del aviso de SU repartidor'],
  [AE, "d.business_id = o.business_id and d.status = 'active' and d.kind = 'fixed') as drv,", "d.business_id = o.business_id) as drv,", 'el repartidor dado de baja sigue «asignado»', 'a domicilio, después del aviso de SU repartidor'],
  [MIG, "  ('alcohol_vuelta_espera_min', 15, 240, 45,", "  ('alcohol_vuelta_espera_min', 0, 240, 0,", 'espera de fábrica absurda (0 min)', 'config_keys alcohol_vuelta_espera_min'],
  [AE, 'kinds: ["full", "extra"], por: "policy", actorId: null,', 'kinds: ["full", "extra"], conservar: true, por: "policy", actorId: null,', 'conservar la comisión (conservar: true)', 'nunca conserva la comisión'],
  [AE, '  if (!o?.ok || o.pay !== "app") return 0;', '  if (!o?.ok) return 0;', 'devolver en efectivo lo que no se cobró', 'dineroDeLaVuelta: solo el pedido con alcohol cerrado como devuelto'],
  [AE, '    const m = Math.min(n, t.neto);', '    const m = n;', 'devolver más de lo cobrado', 'después vuelve el alcohol de lo cobrado'],
  [AE, ' - Math.max(0, reposicion));', '));', 'ignorar la reposición', 'cuentaDeLaVuelta: el precio y el impuesto enteros'],
  [AE, '  if (!L.length) return 0;\n  const base =', '  if (!L.length) return 0;\n  const desc = 260; L = L.map((x) => ({ ...x, total: x.total - desc }));\n  const base =', 'el cupón rebaja lo que vuelve del alcohol', 'la vuelta del alcohol no lleva descuento'],
  [AE, "o.kind = 'market_order' as merc, cfg_int", "o.kind = 'market_order' as merc, o.discount_cents as d, cfg_int", 'la vuelta lee el descuento del pedido', 'la vuelta del alcohol no lleva descuento'],
  [AE, ': impuestoDeGrupo(G);', ': Math.round(L.reduce((a, x) => a + (x.total * x.tax) / 100, 0));', 'el impuesto con otra cuenta', 'cuentaDeLaVuelta: el precio y el impuesto enteros'],
  [AE, 'tasa_de_linea(l)::float8 as tax', 'l.tax_pct::float8 as tax', 'la vuelta con la tasa de dos decimales', 'alcoholDevuelto: solo las líneas de alcohol devueltas'],
  [AE, 'const toca = hecho ?? (x.pay === "app" ? await alcoholDevuelto(opId) : 0);', 'const toca = hecho ?? 0;', 'el aviso dice «no se te cobra» a quien pagó con tarjeta', 'el aviso al cliente sale por la forma de pago'],
  [AE, '      await avisarVuelta(opId, null);', '      await avisarVuelta(opId, devuelto);', 'el aviso por lo que salió de la pasarela', 'el aviso al cliente sale por la forma de pago'],
  [AE, " else if (!d.ok && !(await yaDevuelto(opId, m))) throw", " else if (!d.ok && false) throw", 'N8 · alc_dinero aunque la devolución falló', 'alc_dinero solo después de devolver bien'],
  [AE, " else if (!d.ok && !(await yaDevuelto(opId, m))) throw", " else if (!d.ok) throw", 'carrera: quien pierde da error sin releer las llaves', 'alc_dinero solo después de devolver bien'],
  [AE, "'-p%' and r.status in ('pending', 'done')`, [opId])).rows[0]!.n;", "'-p%'`, [opId])).rows[0]!.n;", 'releer contando las devoluciones fallidas', 'alc_dinero solo después de devolver bien'],
  [AE, "o.done_at limit 100`)).rows;", "o.done_at`)).rows;", 'N19 · barrido sin tope', 'tope de 100 con las ya alertadas al final'],
  [AE, "order by exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'alc-vuelta:' || o.id), o.done_at", "order by o.done_at", 'las ya alertadas tapan a las nuevas', 'tope de 100 con las ya alertadas al final'],
  [AE, '      if (m > 0) await avisarVuelta(p.id, m);', '', 'el barrido devuelve y no avisa', 'tope de 100 con las ya alertadas al final'],
  [MIG, "          or exists (select 1 from business_members m where m.business_id = r.business_id and m.user_id = p_by and m.status = 'active')) then", "          or true) then", 'N21 · retira la constancia quien no es del negocio', 'alcohol_ramp_retirar: la retira la persona declarada'],
  [AE, "o.done_at <= now() - interval '7 days' as viejo", "o.done_at <= now() - interval '7000 days' as viejo", 'ventana del barrido absurda', 'reintenta 7 días lo que no terminó'],
  [AE, 'alertar("refund_stuck", `alc-vuelta:${p.id}`', 'alertar("refund_stuck", `alc-vuelta:${p.id}:${Date.now()}`', 'el barrido abre una alerta por vuelta (sin sujeto fijo)', 'reintenta 7 días lo que no terminó'],
  [RP, "`select (kind = 'market_order' and alcohol and status = 'done' and status_detail = 'devuelto') as ok from operations where id = $1::bigint`", "`select true as ok from operations where id = $1::bigint`", 'liquidarVueltaMercado: puerta trasera de mercadoConRepartidor', 'liquidarVueltaMercado: solo liquida el pedido del mercado con alcohol'],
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
